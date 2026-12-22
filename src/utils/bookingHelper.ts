import { Booking, FeeInstallmentItem, Seat, User } from '../../types';

/**
 * Returns today's date string (YYYY-MM-DD) in IST (Asia/Kolkata, UTC+5:30).
 */
export const getTodayISTStr = (): string => {
  try {
    const nowIST = new Date(Date.now() + 5.5 * 60 * 60 * 1000);
    return nowIST.toISOString().split('T')[0];
  } catch {
    return new Date().toISOString().split('T')[0];
  }
};

/**
 * Normalizes any raw date string (ISO, YYYY-MM-DD, DD-MM-YYYY, DD/MM/YYYY) into YYYY-MM-DD (IST-aware).
 */
export const toISTDateStr = (val?: string | Date | null): string => {
  if (!val) return '';
  if (val instanceof Date) {
    if (isNaN(val.getTime())) return '';
    const ist = new Date(val.getTime() + 5.5 * 60 * 60 * 1000);
    return ist.toISOString().split('T')[0];
  }
  const s = String(val).trim();
  if (!s) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const dmyMatch = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
  if (dmyMatch) {
    return `${dmyMatch[3]}-${dmyMatch[2].padStart(2, '0')}-${dmyMatch[1].padStart(2, '0')}`;
  }
  if (/^\d{4}-\d{2}-\d{2}T/.test(s)) {
    const parsed = new Date(s);
    if (!isNaN(parsed.getTime())) {
      const ist = new Date(parsed.getTime() + 5.5 * 60 * 60 * 1000);
      return ist.toISOString().split('T')[0];
    }
    return s.split('T')[0];
  }
  const parsed = new Date(s);
  if (!isNaN(parsed.getTime())) {
    const ist = new Date(parsed.getTime() + 5.5 * 60 * 60 * 1000);
    return ist.toISOString().split('T')[0];
  }
  return '';
};

/**
 * Extracts normalized last-10-digit Indian phone number for reliable cross-record member matching.
 */
export const normalizePhone10 = (phone?: string | null): string => {
  if (!phone) return '';
  const digits = String(phone).replace(/\D/g, '');
  if (digits.length >= 10) return digits.slice(-10);
  return '';
};

/**
 * Returns true if a booking is cancelled or rejected.
 */
export const isBookingCancelledOrRejected = (b?: Booking | null): boolean => {
  if (!b) return true;
  const st = String(b.status || '').toUpperCase().trim();
  if (st === 'CANCELLED' || st === 'REJECTED') return true;
  const rs = String((b as any).recieptstatus || (b as any).receiptstatus || '').toLowerCase().trim();
  if (rs === 'cancel' || rs === 'cancelled') return true;
  return false;
};

interface MemberRenewalState {
  maxActiveEndDate: string;
  hasFutureBooking: boolean;
  hasPendingRenewal: boolean;
  latestBooking?: Booking;
}

export interface MemberRenewalIndex {
  todayStr: string;
  isMemberRenewedOrActive: (opts: {
    userId?: string;
    phone?: string;
    expiredEndDate?: string;
    /** When true (default for past expiries), endDate === todayStr counts as active/renewed. Set false for "expiring today" checks so today-only bookings are still flagged unless renewed beyond today. */
    includeTodayAsActive?: boolean;
  }) => boolean;
  isSeatActiveOrUpcoming: (seatId?: string, seatNumber?: number | string) => boolean;
  getMemberCanonicalKey: (userId?: string, phone?: string) => string;
  getLatestBookingForMember: (userId?: string, phone?: string) => Booking | undefined;
}

/**
 * Single-pass O(N) member renewal & active-occupancy index.
 * Matches across BOTH userId and normalized 10-digit phone number so members who renewed
 * (same seat, shifted seat, future/coming-soon booking, or duplicate user profile) are
 * strictly excluded from Expired lists, Interactive Grid expired badges, and Audit Reports.
 */
export const buildMemberRenewalIndex = (
  users: User[] = [],
  bookings: Booking[] = [],
  seats: Seat[] = [],
  todayStrOverride?: string
): MemberRenewalIndex => {
  const todayStr = todayStrOverride || getTodayISTStr();

  const userById = new Map<string, User>();
  const userIdsByPhone = new Map<string, Set<string>>();

  for (let i = 0; i < users.length; i++) {
    const u = users[i];
    if (!u || !u.id) continue;
    userById.set(u.id, u);
    const p10 = normalizePhone10(u.phone);
    if (p10) {
      let set = userIdsByPhone.get(p10);
      if (!set) {
        set = new Set<string>();
        userIdsByPhone.set(p10, set);
      }
      set.add(u.id);
    }
  }

  const stateByKey = new Map<string, MemberRenewalState>();
  const activeSeatIds = new Set<string>();
  const activeSeatNumbers = new Set<string>();

  const getOrCreateState = (key: string): MemberRenewalState => {
    let st = stateByKey.get(key);
    if (!st) {
      st = {
        maxActiveEndDate: '',
        hasFutureBooking: false,
        hasPendingRenewal: false,
      };
      stateByKey.set(key, st);
    }
    return st;
  };

  const compareBookingsPriority = (a: Booking, b: Booking): number => {
    const aStatus = String(a.status || '').toUpperCase();
    const bStatus = String(b.status || '').toUpperCase();
    const aEnd = toISTDateStr(a.endDate);
    const bEnd = toISTDateStr(b.endDate);
    const aStart = toISTDateStr(a.startDate);
    const bStart = toISTDateStr(b.startDate);

    const aActiveBeyond = aStatus !== 'EXPIRED' && aStatus !== 'MOVED' && (aEnd > todayStr || aStart > todayStr || aStatus === 'COMING_SOON');
    const bActiveBeyond = bStatus !== 'EXPIRED' && bStatus !== 'MOVED' && (bEnd > todayStr || bStart > todayStr || bStatus === 'COMING_SOON');
    if (aActiveBeyond && !bActiveBeyond) return 1;
    if (!aActiveBeyond && bActiveBeyond) return -1;

    if (aEnd !== bEnd) return aEnd.localeCompare(bEnd);
    if (aStart !== bStart) return aStart.localeCompare(bStart);

    const aTs = new Date((a as any).createdAt || a.timestamp || 0).getTime() || 0;
    const bTs = new Date((b as any).createdAt || b.timestamp || 0).getTime() || 0;
    return aTs - bTs;
  };

  for (let i = 0; i < bookings.length; i++) {
    const b = bookings[i];
    if (!b || isBookingCancelledOrRejected(b)) continue;

    const statusUpper = String(b.status || '').toUpperCase().trim();
    const startStr = toISTDateStr(b.startDate);
    const endStr = toISTDateStr(b.endDate);

    const isFuture =
      statusUpper === 'COMING_SOON' ||
      String(b.bookingType || '').toUpperCase() === 'FUTURE' ||
      (Boolean(startStr) && startStr > todayStr && statusUpper !== 'EXPIRED');

    const isRenewalTag =
      String(b.bookingType || '').toUpperCase() === 'RENEWAL' ||
      Boolean((b as any).isExtension) ||
      String(b.id || '').startsWith('b-ext-');

    const isApprovedOrActive =
      statusUpper === 'APPROVED' || statusUpper === 'ACTIVE' || statusUpper === 'COMING_SOON';

    const isPendingRenewal =
      statusUpper === 'PENDING' && isRenewalTag && (!endStr || endStr >= todayStr);

    // Track currently occupied / upcoming seats from valid approved/coming-soon bookings
    if (isApprovedOrActive && ((endStr && endStr >= todayStr) || isFuture)) {
      if (b.seatId) activeSeatIds.add(String(b.seatId));
      if (b.seatNumber !== undefined && b.seatNumber !== null && String(b.seatNumber).trim() !== '') {
        activeSeatNumbers.add(String(b.seatNumber));
      }
    }

    // Collect all member keys (userId + phone from booking + phone from user record + sibling userIds sharing phone)
    const keys: string[] = [];
    const uid = b.userId ? String(b.userId).trim() : '';
    const uRec = uid ? userById.get(uid) : undefined;
    const p10 =
      normalizePhone10((b as any).userPhone || (b as any).phone) ||
      normalizePhone10(uRec?.phone);

    if (uid) keys.push(`uid:${uid}`);
    if (p10) {
      keys.push(`ph:${p10}`);
      const linkedIds = userIdsByPhone.get(p10);
      if (linkedIds) {
        linkedIds.forEach((otherId) => {
          if (otherId !== uid) keys.push(`uid:${otherId}`);
        });
      }
    }

    for (let k = 0; k < keys.length; k++) {
      const st = getOrCreateState(keys[k]);

      if (isApprovedOrActive && endStr && endStr > st.maxActiveEndDate) {
        st.maxActiveEndDate = endStr;
      }
      if (isFuture && (isApprovedOrActive || statusUpper === 'PENDING')) {
        st.hasFutureBooking = true;
      }
      if (isPendingRenewal) {
        st.hasPendingRenewal = true;
      }
      if (
        statusUpper === 'APPROVED' ||
        statusUpper === 'ACTIVE' ||
        statusUpper === 'COMING_SOON' ||
        statusUpper === 'EXPIRED' ||
        statusUpper === 'MOVED'
      ) {
        if (!st.latestBooking || compareBookingsPriority(b, st.latestBooking) > 0) {
          st.latestBooking = b;
        }
      }
    }
  }

  // Also cross-check Seat records where currentUserId has an active non-expired seat booking
  for (let i = 0; i < seats.length; i++) {
    const s = seats[i];
    if (!s) continue;
    const sEnd = toISTDateStr((s as any).endDate || (s as any).tempEndDate);
    if (s.status === 'BOOKED' && sEnd && sEnd >= todayStr) {
      if (s.id) activeSeatIds.add(String(s.id));
      if (s.seatNumber !== undefined && s.seatNumber !== null) {
        activeSeatNumbers.add(String(s.seatNumber));
      }
      const occupantId = s.currentUserId ? String(s.currentUserId).trim() : '';
      if (occupantId) {
        const uRec = userById.get(occupantId);
        const p10 = normalizePhone10(uRec?.phone);
        const stUid = getOrCreateState(`uid:${occupantId}`);
        if (sEnd > stUid.maxActiveEndDate) stUid.maxActiveEndDate = sEnd;
        if (p10) {
          const stPh = getOrCreateState(`ph:${p10}`);
          if (sEnd > stPh.maxActiveEndDate) stPh.maxActiveEndDate = sEnd;
        }
      }
    }
  }

  const collectStates = (userId?: string, phone?: string): MemberRenewalState[] => {
    const out: MemberRenewalState[] = [];
    const uid = userId ? String(userId).trim() : '';
    if (uid) {
      const st = stateByKey.get(`uid:${uid}`);
      if (st) out.push(st);
      const u = userById.get(uid);
      const up10 = normalizePhone10(u?.phone);
      if (up10) {
        const stp = stateByKey.get(`ph:${up10}`);
        if (stp) out.push(stp);
      }
    }
    const p10 = normalizePhone10(phone);
    if (p10) {
      const stp = stateByKey.get(`ph:${p10}`);
      if (stp) out.push(stp);
    }
    return out;
  };

  return {
    todayStr,

    isMemberRenewedOrActive: ({ userId, phone, expiredEndDate, includeTodayAsActive = true }) => {
      const states = collectStates(userId, phone);
      if (states.length === 0) return false;

      const refEnd = toISTDateStr(expiredEndDate);

      for (let i = 0; i < states.length; i++) {
        const st = states[i];
        if (st.hasFutureBooking || st.hasPendingRenewal) return true;
        if (st.maxActiveEndDate) {
          // Strictly active into the future (> today) ALWAYS means renewed/active
          if (st.maxActiveEndDate > todayStr) return true;
          // If reference booking was already expired in the past (< today), an active booking covering today means renewed
          if (includeTodayAsActive && st.maxActiveEndDate >= todayStr) {
            if (!refEnd || refEnd < todayStr || st.maxActiveEndDate > refEnd) {
              return true;
            }
          }
          // If member has a newer active booking ending strictly after the checked booking's end date
          if (refEnd && st.maxActiveEndDate > refEnd && st.maxActiveEndDate >= todayStr) {
            return true;
          }
        }
      }
      return false;
    },

    isSeatActiveOrUpcoming: (seatId?: string, seatNumber?: number | string) => {
      if (seatId && activeSeatIds.has(String(seatId))) return true;
      if (seatNumber !== undefined && seatNumber !== null && activeSeatNumbers.has(String(seatNumber))) {
        return true;
      }
      return false;
    },

    getMemberCanonicalKey: (userId?: string, phone?: string) => {
      const uid = userId ? String(userId).trim() : '';
      const uRec = uid ? userById.get(uid) : undefined;
      const p10 = normalizePhone10(phone) || normalizePhone10(uRec?.phone);
      if (p10) return `ph:${p10}`;
      if (uid) return `uid:${uid}`;
      return '';
    },

    getLatestBookingForMember: (userId?: string, phone?: string) => {
      const states = collectStates(userId, phone);
      let best: Booking | undefined;
      for (let i = 0; i < states.length; i++) {
        const cand = states[i].latestBooking;
        if (cand && (!best || compareBookingsPriority(cand, best) > 0)) {
          best = cand;
        }
      }
      return best;
    },
  };
};

/**
 * Safely extracts sorted installment payment entries from a booking.
 */
export const getBookingInstallmentsList = (b?: Booking | null): FeeInstallmentItem[] => {
  if (!b) return [];
  let raw = b.installments;
  if (typeof raw === 'string' && String(raw).trim()) {
    try {
      raw = JSON.parse(raw);
    } catch {
      raw = [];
    }
  }
  if (!Array.isArray(raw) || raw.length === 0) return [];
  return [...raw].sort((a, c) => Number(a?.installmentNumber || 0) - Number(c?.installmentNumber || 0));
};

/**
 * Calculates the total actual collected / paid fee amount for a booking.
 * Automatically sums multiple installments (e.g. 600 + 400 = 1000) even if stale paidAmount/amount only kept one kist.
 */
export const getBookingPaidAmount = (b?: Booking | null): number => {
  if (!b) return 0;

  const insts = getBookingInstallmentsList(b);
  let instSum = 0;
  if (insts.length > 0) {
    for (let i = 0; i < insts.length; i++) {
      const inst = insts[i];
      const val = inst.paidAmount !== undefined && inst.paidAmount !== null && Number(inst.paidAmount) > 0
        ? inst.paidAmount
        : (inst.amount || 0);
      instSum += typeof val === 'number' ? val : Number(val) || 0;
    }
  }

  const p = b.paidAmount;
  const numP = p !== undefined && p !== null ? (typeof p === 'number' ? p : Number(p)) || 0 : 0;

  // If installments exist, cumulative sum across all kists is authoritative (never regress to a single kist).
  if (instSum > 0) {
    return Math.max(instSum, numP);
  }

  if (numP > 0) return numP;

  const amt = b.amount;
  return typeof amt === 'number' ? amt : (Number(amt) || 0);
};

/**
 * Calculates the total full course / membership fee.
 */
export const getBookingTotalFee = (b?: Booking | null): number => {
  if (!b) return 0;
  const paid = getBookingPaidAmount(b);
  const tf = b.totalFeeAmount;
  const numTf = tf !== undefined && tf !== null ? (typeof tf === 'number' ? tf : Number(tf)) || 0 : 0;
  if (numTf > 0) {
    return Math.max(numTf, paid);
  }
  const due = b.dueAmount !== undefined && b.dueAmount !== null ? Math.max(0, Number(b.dueAmount) || 0) : 0;
  const amt = typeof b.amount === 'number' ? b.amount : (Number(b.amount) || 0);
  return Math.max(paid + due, amt);
};

/**
 * Calculates the remaining pending / due amount.
 */
export const getBookingDueAmount = (b?: Booking | null): number => {
  if (!b) return 0;
  const total = getBookingTotalFee(b);
  const paid = getBookingPaidAmount(b);
  if (total > 0 && paid >= total) return 0;
  const d = b.dueAmount;
  if (d !== undefined && d !== null && String(d).trim() !== '') {
    const numD = typeof d === 'number' ? d : Number(d);
    if (!isNaN(numD)) return Math.max(0, total > 0 ? Math.min(numD, Math.max(0, total - paid)) : numD);
  }
  return Math.max(0, total - paid);
};

/**
 * Returns structured breakdown for displaying e.g. "600 + 400" and "₹1,000" across all views.
 */
export const getBookingInstallmentBreakdown = (b?: Booking | null) => {
  const insts = getBookingInstallmentsList(b);
  const amounts = insts
    .map(inst => {
      const val = inst.paidAmount !== undefined && inst.paidAmount !== null && Number(inst.paidAmount) > 0
        ? inst.paidAmount
        : (inst.amount || 0);
      return Number(val) || 0;
    })
    .filter(n => n > 0);

  const totalPaid = getBookingPaidAmount(b);
  const totalFee = getBookingTotalFee(b);
  const dueAmount = getBookingDueAmount(b);
  const isMulti = amounts.length > 1;
  const expression = isMulti ? amounts.map(a => a.toLocaleString('en-IN')).join(' + ') : '';
  const rawExpression = isMulti ? amounts.join(' + ') : '';

  return {
    items: insts,
    amounts,
    expression,
    rawExpression,
    totalPaid,
    totalFee,
    dueAmount,
    isMulti,
    hasInstallments: Boolean(b?.hasInstallments || isMulti || dueAmount > 0 || totalFee > totalPaid)
  };
};

/**
 * Calculates the cash collected for a booking (accumulating across all installments).
 */
export const getBookingCashCollected = (b?: Booking | null): number => {
  if (!b) return 0;
  const insts = getBookingInstallmentsList(b);
  let instCashSum = 0;
  if (insts.length > 0) {
    for (let i = 0; i < insts.length; i++) {
      const inst = insts[i];
      if (inst.cashAmount !== undefined && inst.cashAmount !== null && Number(inst.cashAmount) > 0) {
        instCashSum += Number(inst.cashAmount) || 0;
      } else if (inst.paymentMode === 'CASH') {
        const val = inst.paidAmount !== undefined && inst.paidAmount !== null ? inst.paidAmount : (inst.amount || 0);
        instCashSum += typeof val === 'number' ? val : Number(val) || 0;
      }
    }
  }
  const c = b.cashAmount;
  const numC = c !== undefined && c !== null ? (typeof c === 'number' ? c : Number(c)) || 0 : 0;
  if (instCashSum > 0) return Math.max(instCashSum, numC);
  if (numC > 0) return numC;
  if (b.paymentMode === 'CASH') {
    return getBookingPaidAmount(b);
  }
  return 0;
};

/**
 * Calculates the online collected for a booking (accumulating across all installments).
 */
export const getBookingOnlineCollected = (b?: Booking | null): number => {
  if (!b) return 0;
  const insts = getBookingInstallmentsList(b);
  let instOnlineSum = 0;
  if (insts.length > 0) {
    for (let i = 0; i < insts.length; i++) {
      const inst = insts[i];
      if (inst.onlineAmount !== undefined && inst.onlineAmount !== null && Number(inst.onlineAmount) > 0) {
        instOnlineSum += Number(inst.onlineAmount) || 0;
      } else if (inst.paymentMode === 'ONLINE') {
        const val = inst.paidAmount !== undefined && inst.paidAmount !== null ? inst.paidAmount : (inst.amount || 0);
        instOnlineSum += typeof val === 'number' ? val : Number(val) || 0;
      }
    }
  }
  const o = b.onlineAmount;
  const numO = o !== undefined && o !== null ? (typeof o === 'number' ? o : Number(o)) || 0 : 0;
  if (instOnlineSum > 0) return Math.max(instOnlineSum, numO);
  if (numO > 0) return numO;
  if (b.paymentMode === 'ONLINE') {
    return getBookingPaidAmount(b);
  }
  return 0;
};
