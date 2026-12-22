import React, { useState, useMemo, useRef, useDeferredValue } from 'react';
import { 
  FileText, Download, Printer, RefreshCw, Search, 
  CheckCircle2, Phone, MessageSquare, ExternalLink,
  Calendar, User, Shield, Layers, Clock,
  Eye, Check, Copy, Building2, UserPlus, Info,
  ShieldCheck, Award, PenTool, CheckCircle, Smartphone,
  SlidersHorizontal, ChevronRight, Hash, ArrowUpRight, X,
  ArrowUpDown, FileSpreadsheet, Sparkles, Filter, AlertTriangle, Send, Zap, ChevronDown, Users, Tag, IndianRupee,
  AlertCircle, CalendarClock, History, Armchair
} from 'lucide-react';
import { User as UserType, Seat, Booking, SeatStatus, AppSettings, SeatHistory } from './types';
import { MockDb } from './services/mockDb';
import { AppTheme, Button, formatIST } from './UI';

import { exportVacancyAndExpiryAuditExcel } from './src/utils/vacancyAuditExcelHelper';
import { VacancyWhatsAppModal, AuditMemberRecord } from './src/components/VacancyWhatsAppModal';
import { TemporaryPassDetailModal } from './src/components/TemporaryPassDetailModal';
import { convertGoogleDriveUrlToDirect } from './src/utils/studentPhotoHelper';
import { openStudentPhotoLightbox } from './src/components/StudentPhotoLightboxModal';
import { useIncrementalBatchList } from './src/hooks/useIncrementalBatchList';
import { LoadNextBatchBar } from './src/components/LoadNextBatchBar';
import {
  buildMemberRenewalIndex,
  toISTDateStr,
  isBookingCancelledOrRejected
} from './src/utils/bookingHelper';
import { printHtmlElementDirect } from './src/utils/directPrintHelper';

export type SequenceSortOption = 
  | 'SEAT_ASC' 
  | 'SEAT_DESC' 
  | 'EXPIRY_URGENT' 
  | 'EXPIRY_LATEST' 
  | 'NAME_ASC' 
  | 'NAME_DESC' 
  | 'TEMP_FIRST' 
  | 'PERM_FIRST';

export const SEQUENCE_OPTIONS: { id: SequenceSortOption; label: string; short: string }[] = [
  { id: 'SEAT_ASC', label: 'Seat Number: Low to High (1 → 100)', short: 'Seat # (1→100)' },
  { id: 'SEAT_DESC', label: 'Seat Number: High to Low (100 → 1)', short: 'Seat # (100→1)' },
  { id: 'EXPIRY_URGENT', label: 'Urgency: Expired / Soonest First', short: '⚡ Urgent Expiry' },
  { id: 'EXPIRY_LATEST', label: 'Expiry: Furthest Expiry First', short: 'Latest Expiry' },
  { id: 'NAME_ASC', label: 'Member Name: A to Z', short: 'Name (A→Z)' },
  { id: 'NAME_DESC', label: 'Member Name: Z to A', short: 'Name (Z→A)' },
  { id: 'TEMP_FIRST', label: 'Type: Temporary Members First (अस्थाई पहले)', short: '🏷️ Temp First' },
  { id: 'PERM_FIRST', label: 'Type: Permanent Members First (स्थाई पहले)', short: '🛡️ Perm First' },
];

interface VacancyAuditReportDashboardProps {
  theme: AppTheme;
  users: UserType[];
  seats: Seat[];
  bookings: Booking[];
  appSettings?: AppSettings;
  currentUser: UserType;
  onRefresh?: () => Promise<void>;
  onOpenAdmission?: (seat?: Seat) => void;
  onOpenActivation?: (user: UserType) => void;
  onRenewMembership?: (user: UserType) => void;
}

export const VacancyAuditReportDashboard: React.FC<VacancyAuditReportDashboardProps> = ({
  theme,
  users = [],
  seats = [],
  bookings = [],
  appSettings,
  currentUser,
  onRefresh,
  onOpenAdmission,
  onOpenActivation,
  onRenewMembership
}) => {
  const reportRef = useRef<HTMLDivElement>(null);

  // Helper to open Membership Renewal for the specific member clicked
  const handleRenewMember = (item: AuditMemberRecord) => {
    const cleanPhone = (item.memberPhone || '').replace(/\D/g, '');
    const last10 = cleanPhone.slice(-10);

    let targetUser = users.find(u => 
      (item.memberId && u.id === item.memberId) ||
      (item.userId && u.id === item.userId) ||
      (last10 && u.phone && u.phone.replace(/\D/g, '').slice(-10) === last10) ||
      (item.memberName && item.memberName.trim().length > 1 && u.name.trim().toLowerCase() === item.memberName.trim().toLowerCase())
    );

    if (!targetUser) {
      targetUser = {
        id: item.memberId || item.userId || `u-${Date.now()}`,
        name: item.memberName || 'Member',
        phone: last10 || '',
        email: '',
        role: 'USER' as any,
        status: 'ACTIVE',
        memberstypetp: item.memberType
      } as unknown as UserType;
    }

    if (onOpenActivation) {
      onOpenActivation(targetUser);
    } else if (onRenewMembership) {
      onRenewMembership(targetUser);
    } else if (onOpenAdmission) {
      const matchedSeat = seats.find(s => s.id === item.seatId || s.seatNumber === item.seatNumber);
      onOpenAdmission(matchedSeat);
    }
  };

  // Filters
  const [selectedCabin, setSelectedCabin] = useState<string>('ALL');
  const [daysFilter, setDaysFilter] = useState<number>(3);
  const [expiryTimelineMode, setExpiryTimelineMode] = useState<'EXPIRED' | 'UPCOMING' | 'ALL'>('EXPIRED');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const deferredSearchQuery = useDeferredValue(searchQuery);
  const [memberTypeFilter, setMemberTypeFilter] = useState<'ALL' | 'TEMPORARY' | 'PERMANENT' | 'VACANT'>('ALL');
  const [sequenceFilter, setSequenceFilter] = useState<SequenceSortOption>('SEAT_ASC');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'EXPIRED' | 'EXPIRING_TODAY' | 'EXPIRING_SOON'>('ALL');
  const [whatsAppModalMember, setWhatsAppModalMember] = useState<AuditMemberRecord | null>(null);
  const [selectedPassDetailMember, setSelectedPassDetailMember] = useState<AuditMemberRecord | null>(null);

  const [isPrinting, setIsPrinting] = useState<boolean>(false);
  const [printToastMsg, setPrintToastMsg] = useState<string | null>(null);
  const [copiedSummary, setCopiedSummary] = useState<boolean>(false);
  const [copiedPhone, setCopiedPhone] = useState<string | null>(null);
  
  // View mode: MOBILE_CARDS is mobile-first, DOCUMENT is the printable PDF preview
  const [activeTab, setActiveTab] = useState<'MOBILE_CARDS' | 'DOCUMENT'>('MOBILE_CARDS');

  // Normalize Cabin Identifier
  const normalizeCabinKey = (rawId?: string): string => {
    if (!rawId) return 'CABIN-A';
    const upper = rawId.toUpperCase().trim();
    if (upper.includes('CABIN A') || upper === 'A' || upper === 'CABIN-A' || upper === 'CABIN-1') return 'CABIN-A';
    if (upper.includes('CABIN B') || upper === 'B' || upper === 'CABIN-B' || upper === 'CABIN-2') return 'CABIN-B';
    if (upper.includes('CABIN C') || upper === 'C' || upper === 'CABIN-C' || upper === 'CABIN-3') return 'CABIN-C';
    if (upper.includes('CABIN D') || upper === 'D' || upper === 'CABIN-D' || upper === 'CABIN-4') return 'CABIN-D';
    return upper;
  };

  const getCabinDisplayName = (rawId?: string): string => {
    const key = normalizeCabinKey(rawId);
    if (key === 'CABIN-A') return 'Cabin A';
    if (key === 'CABIN-B') return 'Cabin B';
    if (key === 'CABIN-C') return 'Cabin C';
    if (key === 'CABIN-D') return 'Cabin D';
    return rawId || 'Cabin A';
  };

  // Cabins List Extraction
  const cabinsList = useMemo(() => {
    const uniqueMap = new Map<string, { id: string; name: string }>();
    
    uniqueMap.set('CABIN-A', { id: 'CABIN-A', name: 'Cabin A' });
    uniqueMap.set('CABIN-B', { id: 'CABIN-B', name: 'Cabin B' });
    uniqueMap.set('CABIN-C', { id: 'CABIN-C', name: 'Cabin C' });
    uniqueMap.set('CABIN-D', { id: 'CABIN-D', name: 'Cabin D' });

    seats.forEach(s => {
      if (s.cabinId) {
        const key = normalizeCabinKey(s.cabinId);
        if (!uniqueMap.has(key)) {
          uniqueMap.set(key, { id: key, name: getCabinDisplayName(s.cabinId) });
        }
      }
    });

    return Array.from(uniqueMap.values()).sort((a, b) => a.name.localeCompare(b.name));
  }, [seats]);

  // Expiry Threshold calculation
  const thresholdDate = useMemo(() => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() - daysFilter);
    return d;
  }, [daysFilter]);

  // Shared O(N) member renewal index: strictly hides renewed/active/future members across ALL audit sections
  const renewalIndex = useMemo(
    () => buildMemberRenewalIndex(users, bookings, seats),
    [users, bookings, seats]
  );

  // 10-Day Expiry & Recent Vacated Seats calculation
  const { recentlyExpiredSeatIds, recentlyVacatedDetails, totalTemporaryCount, totalPermanentCount } = useMemo(() => {
    const seatHistory = MockDb.getSeatHistory ? MockDb.getSeatHistory() : [];
    const latestLogBySeat: Record<string, SeatHistory> = {};

    const sortedHistory = [...seatHistory].sort(
      (a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()
    );

    sortedHistory.forEach(log => {
      if (log.seatId) {
        latestLogBySeat[log.seatId] = log;
      }
    });

    const expSet = new Set<string>();
    const detailsList: Array<AuditMemberRecord & {
      vacatedDate: string;
      vacatedDateObj: Date;
      daysAgoNum: number;
      statusText: string;
    }> = [];

    const now = new Date();
    const nowTime = now.getTime();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
    const todayStartTime = todayStart.getTime();

    // Check all seats that are currently VACANT (ACTIVE and not locked)
    seats.forEach(seat => {
      const isVacant = seat.status === SeatStatus.ACTIVE && !seat.isLocked;
      if (!isVacant) return;

      // 1. Check if this SEAT itself has an active approved booking, future booking, or renewal
      const seatHasActiveOrFuture = bookings.some(b => {
        if (b.seatId !== seat.id && b.seatId !== seat.seatNumber) return false;
        if (b.status === 'CANCELLED' || b.status === 'REJECTED') return false;

        // Future booking
        if (b.bookingType === 'FUTURE' || b.status === 'COMING_SOON') return true;
        if (b.startDate && new Date(b.startDate).getTime() > nowTime) return true;

        // Current approved booking
        if (b.status === 'APPROVED') {
          if (!b.endDate) return true;
          if (new Date(b.endDate).getTime() >= todayStartTime) return true;
        }

        // Renewal / Extension booking
        if (b.bookingType === 'RENEWAL' || b.id.startsWith('b-ext-') || (b as any).isExtension) {
          if (b.status === 'APPROVED' || b.status === 'PENDING') {
            if (!b.endDate || new Date(b.endDate).getTime() >= todayStartTime) return true;
          }
        }
        return false;
      });

      if (seatHasActiveOrFuture) return;

      const log = latestLogBySeat[seat.id] || latestLogBySeat[seat.seatNumber];
      
      // Also look for past bookings of this seat
      const seatBookings = bookings.filter(b => b.seatId === seat.id || b.seatId === seat.seatNumber);
      const latestBooking = seatBookings.sort(
        (a, b) => new Date(b.endDate || b.startDate).getTime() - new Date(a.endDate || a.startDate).getTime()
      )[0];

      let isExpiredWithinDays = false;
      let expDate: Date | null = null;
      let memberName = '';
      let memberPhone = '';
      let candidateUserId = '';
      let actionType = 'EXPIRED';

      if (log && (log.action === 'EXPIRED' || log.action === 'VACATED')) {
        const logDate = new Date(log.timestamp);
        if (logDate >= thresholdDate) {
          isExpiredWithinDays = true;
          expDate = logDate;
          actionType = log.action;
          if (log.userName) memberName = log.userName;
          if (log.userId) candidateUserId = log.userId;
        }
      } else if (latestBooking && latestBooking.endDate) {
        const bEndDate = new Date(latestBooking.endDate);
        if (bEndDate >= thresholdDate && bEndDate <= now) {
          isExpiredWithinDays = true;
          expDate = bEndDate;
          if (latestBooking.userId) candidateUserId = latestBooking.userId;
        }
      }

      if (!isExpiredWithinDays || !expDate) return;

      // Find user details in users database
      let matchedUser: UserType | undefined = undefined;
      if (candidateUserId) {
        matchedUser = users.find(u => u.id === candidateUserId || u.phone === candidateUserId || u.username === candidateUserId);
      }
      if (!matchedUser && memberName) {
        const cleanN = memberName.toLowerCase().trim();
        matchedUser = users.find(u => u.name && u.name.toLowerCase().trim() === cleanN);
      }

      if (matchedUser) {
        if (matchedUser.name) memberName = matchedUser.name;
        if (matchedUser.phone) memberPhone = matchedUser.phone;
      } else if (!memberName) {
        memberName = candidateUserId ? `Member #${candidateUserId.slice(-4)}` : 'Ex-Member';
      }

      // Collect user identifiers to check for renewal, future booking, or currently approved membership
      const userKeys = new Set<string>();
      if (candidateUserId) userKeys.add(candidateUserId);
      if (latestBooking?.userId) userKeys.add(latestBooking.userId);
      if (matchedUser?.id) userKeys.add(matchedUser.id);
      if (matchedUser?.phone) userKeys.add(matchedUser.phone);

      const cleanCandidateDigits = memberPhone ? memberPhone.replace(/\D/g, '') : '';
      if (cleanCandidateDigits.length >= 10) {
        userKeys.add(cleanCandidateDigits);
        users.forEach(u => {
          if (u.phone && u.phone.replace(/\D/g, '') === cleanCandidateDigits) {
            userKeys.add(u.id);
            userKeys.add(u.phone);
          }
        });
      }

      // 2. EXCLUSION CHECK:
      // "un logo ki details mat show karna jinki membership renewed hai ya future Booking hai ya current me approved hai Membership"
      let isExcluded = false;

      // A) Check if member is currently occupying ANY seat in the library
      if (userKeys.size > 0) {
        const isOccupyingSeat = seats.some(s => {
          const isBooked = s.status === SeatStatus.BOOKED || s.status === SeatStatus.TEMPORARY_BOOKED || s.status === SeatStatus.FLEXIBLE_BOOKED;
          if (!isBooked) return false;
          return (s.currentUserId && userKeys.has(s.currentUserId)) ||
                 (s.seattemporaryuserid && userKeys.has(s.seattemporaryuserid));
        });
        if (isOccupyingSeat) {
          isExcluded = true;
        }
      }

      // B) Check all bookings for renewed membership, future booking, or current approved membership
      if (!isExcluded && userKeys.size > 0) {
        for (const b of bookings) {
          if (b.status === 'CANCELLED' || b.status === 'REJECTED') continue;

          const bUid = b.userId || '';
          const bDigits = bUid.replace(/\D/g, '');
          const isUserMatch = userKeys.has(bUid) || (cleanCandidateDigits.length >= 10 && bDigits === cleanCandidateDigits);

          if (isUserMatch) {
            // Future Booking?
            if (b.bookingType === 'FUTURE' || b.status === 'COMING_SOON') {
              isExcluded = true;
              break;
            }
            if (b.startDate && new Date(b.startDate).getTime() > nowTime) {
              isExcluded = true;
              break;
            }

            // Current Approved Membership?
            if (b.status === 'APPROVED') {
              if (!b.endDate) {
                isExcluded = true;
                break;
              }
              const bEnd = new Date(b.endDate).getTime();
              if (bEnd >= todayStartTime) {
                isExcluded = true;
                break;
              }
            }

            // Renewed Membership?
            if (b.bookingType === 'RENEWAL' || b.id.startsWith('b-ext-') || (b as any).isExtension) {
              if (b.status === 'APPROVED' || b.status === 'PENDING') {
                if (!b.endDate || new Date(b.endDate).getTime() >= todayStartTime) {
                  isExcluded = true;
                  break;
                }
              }
            }

            // Booking extending past the expired date
            if (expDate && b.id !== latestBooking?.id) {
              const bEnd = b.endDate ? new Date(b.endDate).getTime() : 0;
              if (bEnd > expDate.getTime() && (b.status === 'APPROVED' || b.status === 'PENDING')) {
                isExcluded = true;
                break;
              }
            }
          }
        }
      }

      // Unified Renewal Check via shared index (matches userId + 10-digit phone + future/extension/active bookings)
      if (
        !isExcluded &&
        (renewalIndex.isSeatActiveOrUpcoming(seat.id, seat.seatNumber) ||
          renewalIndex.isMemberRenewedOrActive({
            userId: candidateUserId || latestBooking?.userId || matchedUser?.id,
            phone: memberPhone || matchedUser?.phone,
            expiredEndDate: toISTDateStr(expDate),
            includeTodayAsActive: true
          }))
      ) {
        isExcluded = true;
      }

      // Exclude if membership is renewed, future booking exists, or current approved membership exists
      if (isExcluded) return;

      expSet.add(seat.id);
      expSet.add(seat.seatNumber);

      const diffMs = now.getTime() - expDate.getTime();
      const diffDays = Math.max(0, Math.floor(diffMs / (1000 * 60 * 60 * 24)));
      let daysAgoText = 'Today';
      if (diffDays === 1) daysAgoText = '1d ago';
      else if (diffDays > 1) daysAgoText = `${diffDays}d ago`;

      const formattedDateStr = expDate.toLocaleDateString('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric'
      });

      let cleanPhone = '-';
      if (memberPhone && memberPhone.trim() && memberPhone !== '-') {
        const digits = memberPhone.replace(/\D/g, '');
        if (memberPhone.startsWith('+')) {
          cleanPhone = memberPhone;
        } else if (digits.length === 10) {
          cleanPhone = `+91 ${digits}`;
        } else if (digits.length > 0) {
          cleanPhone = digits;
        }
      }

      const finalMemberName = memberName.trim() || 'Ex-Member';
      const isTempBooking = latestBooking && (
        String((latestBooking as any).memberstypetp || (latestBooking as any)['memberstypetp'] || latestBooking.bookingType || '').trim().toUpperCase() === 'TEMPORARY' ||
        String((latestBooking as any).memberstypetp).trim().toUpperCase() === 'TEMP'
      );
      const determinedType: 'PERMANENT' | 'TEMPORARY' = isTempBooking ? 'TEMPORARY' : 'PERMANENT';

      // Determine pass type detail and category
      let passTypeDetail = determinedType === 'TEMPORARY' ? 'Temporary Pass' : 'Monthly Permanent Pass (1M)';
      let passCategory = determinedType === 'TEMPORARY' ? 'DAILY' : 'PERMANENT_1M';
      let durationDays = 30;
      let checkInTime = '';
      let startDateStr = '';
      if (latestBooking?.startDate && latestBooking?.endDate) {
        const sD = new Date(latestBooking.startDate);
        const eD = new Date(latestBooking.endDate);
        if (!isNaN(sD.getTime()) && !isNaN(eD.getTime())) {
          durationDays = Math.max(1, Math.round((eD.getTime() - sD.getTime()) / (1000 * 60 * 60 * 24)));
        }
        checkInTime = sD.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
        startDateStr = checkInTime;
      }

      if (determinedType === 'TEMPORARY') {
        const slot = (latestBooking as any)?.slotName || (latestBooking as any)?.planType || '';
        if (/daily|day pass|24h/i.test(slot) || durationDays <= 1) {
          passCategory = 'DAILY';
          passTypeDetail = 'Daily Pass (11 PM)';
        } else if (durationDays >= 2 && durationDays <= 5) {
          passCategory = 'MULTI_DAY';
          passTypeDetail = `${durationDays}-Day Short Pass`;
        } else if (durationDays >= 6 && durationDays <= 10) {
          passCategory = 'WEEKLY';
          passTypeDetail = 'Weekly Pass (7-Day)';
        } else if (durationDays >= 25 && durationDays <= 35) {
          passCategory = 'MONTHLY_1M';
          passTypeDetail = '1-Month Temp Pass';
        } else if (durationDays >= 50 && durationDays <= 70) {
          passCategory = 'MONTHLY_2M';
          passTypeDetail = '2-Month Temp Pass';
        } else if (durationDays >= 80 && durationDays <= 100) {
          passCategory = 'MONTHLY_3M';
          passTypeDetail = 'Quarterly Temp Pass (3M)';
        } else if (durationDays > 100) {
          passCategory = 'MULTI_MONTH';
          passTypeDetail = `${Math.round(durationDays / 30)}-Month Temp Pass`;
        } else {
          passTypeDetail = slot || 'Temporary Pass';
        }
      } else {
        const slot = (latestBooking as any)?.slotName || (latestBooking as any)?.planType || (latestBooking as any)?.plan || '';
        const months = Math.max(1, Math.round(durationDays / 30));
        if (durationDays >= 25 && durationDays <= 35) {
          passCategory = 'PERMANENT_1M';
          passTypeDetail = 'Monthly Permanent Pass (1 Month)';
        } else if (durationDays >= 50 && durationDays <= 70) {
          passCategory = 'PERMANENT_2M';
          passTypeDetail = 'Bi-Monthly Pass (2 Months)';
        } else if (durationDays >= 80 && durationDays <= 100) {
          passCategory = 'PERMANENT_3M';
          passTypeDetail = 'Quarterly Permanent Pass (3 Months)';
        } else if (durationDays >= 160 && durationDays <= 200) {
          passCategory = 'PERMANENT_6M';
          passTypeDetail = 'Half-Yearly Permanent Pass (6 Months)';
        } else if (durationDays >= 340 && durationDays <= 380) {
          passCategory = 'PERMANENT_12M';
          passTypeDetail = 'Annual Permanent Pass (12 Months)';
        } else if (slot) {
          passCategory = 'PERMANENT_CUSTOM';
          passTypeDetail = `${slot} (Permanent Pass)`;
        } else {
          passCategory = 'PERMANENT_CUSTOM';
          passTypeDetail = `${months}-Month Permanent Pass (${durationDays} Days)`;
        }
      }

      const totalFee = Number((latestBooking as any)?.totalFeeAmount || (latestBooking as any)?.totalAmount || (latestBooking as any)?.amountPaid || (latestBooking as any)?.amount || (determinedType === 'PERMANENT' ? 800 : 250));
      const paidFee = Number((latestBooking as any)?.amountPaid || (latestBooking as any)?.paidAmount || totalFee);
      const dueFee = (latestBooking as any)?.dueAmount !== undefined ? Number((latestBooking as any).dueAmount) : Math.max(0, totalFee - paidFee);

      detailsList.push({
        id: `vacated-${seat.id}`,
        seatId: seat.id,
        seatNumber: seat.seatNumber,
        cabinId: seat.cabinId || 'CABIN-A',
        cabinName: getCabinDisplayName(seat.cabinId),
        memberType: determinedType,
        memberName: finalMemberName,
        memberPhone: cleanPhone,
        userId: latestBooking?.userId || seat.currentUserId,
        memberId: latestBooking?.userId || seat.currentUserId,
        isFloatingMembership: false,
        vacatedDate: formattedDateStr,
        vacatedDateObj: expDate,
        expiryDateStr: formattedDateStr,
        expiryDateObj: expDate,
        diffDays: diffDays,
        diffHours: diffDays * 24,
        daysAgoText,
        daysAgoNum: diffDays,
        urgencyStatus: diffDays === 0 ? 'EXPIRING_TODAY' : 'EXPIRED',
        statusBadgeText: determinedType === 'TEMPORARY' ? 'EXPIRED (TEMP PASS)' : 'VACATED (READY FOR ALLOTMENT)',
        statusText: determinedType === 'TEMPORARY' ? 'EXPIRED (TEMP PASS)' : 'VACATED (READY FOR ALLOTMENT)',
        action: actionType,
        amount: paidFee,
        paidAmount: paidFee,
        totalAmount: totalFee,
        dueAmount: dueFee,
        paymentMode: latestBooking?.paymentMode || 'CASH',
        shiftType: (latestBooking as any)?.planType || (latestBooking as any)?.shift || 'Full Day',
        isCurrentlyOccupying: false,
        passTypeDetail,
        passCategory,
        durationDays,
        shiftDetail: (latestBooking as any)?.planType || (latestBooking as any)?.shift || 'Full Day',
        isGuestOnPermanent: false,
        checkInTime,
        startDateStr,
        receiptNo: latestBooking?.receiptNo,
        upiReference: (latestBooking as any)?.upiReference,
        cashAmount: latestBooking?.cashAmount,
        onlineAmount: latestBooking?.onlineAmount,
        fatherName: matchedUser?.fatherName,
        photoUrl: matchedUser?.photoUrl || (matchedUser as any)?.drivePhotoUrl || (matchedUser as any)?.profilePhoto,
        expiryTimeFormatted: determinedType === 'TEMPORARY' ? '11:00 PM Cutoff' : 'End of Day'
      });
    });

    // =========================================================================
    // 2. ACTIVE & RECENT TEMPORARY MEMBERS (Tracking temporary member expiries)
    // =========================================================================
    seats.forEach(seat => {
      const isTempSeat = seat.status === SeatStatus.TEMPORARY_BOOKED || !!seat.seattemporaryuserid || !!seat.tempExpiry;
      if (!isTempSeat) return;

      // Resolve expiry date for temporary member
      let tempExpDate: Date | null = null;
      if (seat.tempExpiry) {
        const d = new Date(seat.tempExpiry);
        if (!isNaN(d.getTime())) tempExpDate = d;
      }

      // Check bookings for latest temporary booking on this seat
      const tempBookings = bookings.filter(b => 
        (b.seatId === seat.id || b.seatId === seat.seatNumber) &&
        (
          String((b as any).memberstypetp || (b as any)['memberstypetp'] || b.bookingType || '').trim().toUpperCase() === 'TEMPORARY' ||
          String((b as any).memberstypetp).trim().toUpperCase() === 'TEMP' ||
          (b.status as string) === 'TEMPORARY_APPROVED' ||
          (b.status as string) === 'TEMPORARY_EXPIRED'
        ) &&
        b.status !== 'CANCELLED' && b.status !== 'REJECTED'
      );
      const latestTempB = tempBookings.sort((a, b) => 
        new Date(b.endDate || b.startDate).getTime() - new Date(a.endDate || a.startDate).getTime()
      )[0];

      if (!tempExpDate && latestTempB && latestTempB.endDate) {
        const d = new Date(latestTempB.endDate);
        if (!isNaN(d.getTime())) tempExpDate = d;
      }

      // Fallback: End of today
      if (!tempExpDate) {
        tempExpDate = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59);
      }

      const diffMs = tempExpDate.getTime() - now.getTime();
      const diffHours = Math.round(diffMs / (1000 * 60 * 60));
      const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));

      let urgency: 'EXPIRED' | 'EXPIRING_TODAY' | 'EXPIRING_SOON' | 'ACTIVE' = 'ACTIVE';
      let daysAgoText = '';
      let badgeText = '';

      if (diffMs <= 0) {
        urgency = 'EXPIRED';
        const pastDays = Math.abs(diffDays);
        daysAgoText = pastDays === 0 ? 'Expired Today' : pastDays === 1 ? 'Expired 1d ago' : `Expired ${pastDays}d ago`;
        badgeText = 'EXPIRED (TEMPORARY PASS)';
      } else if (diffHours <= 24) {
        urgency = 'EXPIRING_TODAY';
        daysAgoText = diffHours <= 1 ? 'Expires in <1 hr' : `Expires in ${diffHours} hrs`;
        badgeText = 'EXPIRING TODAY (TEMPORARY)';
      } else if (diffDays <= 3) {
        urgency = 'EXPIRING_SOON';
        daysAgoText = `Expires in ${diffDays}d`;
        badgeText = 'EXPIRING SOON (TEMPORARY)';
      } else {
        urgency = 'ACTIVE';
        daysAgoText = `In ${diffDays}d`;
        badgeText = 'ACTIVE (TEMPORARY)';
      }

      // Check window: Include if expired after thresholdDate OR expiring within next daysFilter days
      const isWithinWindow = (diffMs <= 0 && tempExpDate >= thresholdDate) || (diffMs > 0 && diffDays <= daysFilter);
      if (!isWithinWindow) return;

      // Extract temporary user details
      let memberName = seat.tempUserName || (latestTempB as any)?.userName || '';
      let memberPhone = seat.seattemporaryuserid || (latestTempB as any)?.userPhone || (latestTempB as any)?.userId || '';

      if (!memberName && memberPhone) {
        const matched = users.find(u => u.phone === memberPhone || u.id === memberPhone);
        if (matched) {
          memberName = matched.name;
          if (!memberPhone && matched.phone) memberPhone = matched.phone;
        }
      }

      if (!memberName) memberName = 'Temporary Member';

      let cleanPhone = '-';
      if (memberPhone && memberPhone.trim() && memberPhone !== '-') {
        const digits = memberPhone.replace(/\D/g, '');
        if (memberPhone.startsWith('+')) cleanPhone = memberPhone;
        else if (digits.length === 10) cleanPhone = `+91 ${digits}`;
        else if (digits.length > 0) cleanPhone = digits;
      }

      const formattedDateStr = tempExpDate.toLocaleDateString('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric'
      });

      // Strictly exclude renewed members in Section 2 (Active/Recent Temp Seats)
      const tempUserId = seat.seattemporaryuserid || latestTempB?.userId || '';
      if (
        urgency === 'EXPIRED' &&
        renewalIndex.isMemberRenewedOrActive({
          userId: tempUserId,
          phone: memberPhone,
          expiredEndDate: toISTDateStr(tempExpDate),
          includeTodayAsActive: true
        })
      ) {
        return;
      }

      // Highlight expired temporary seats in Cabin Matrix
      if (urgency === 'EXPIRED') {
        expSet.add(seat.id);
        if (seat.seatNumber) expSet.add(seat.seatNumber);
      }

      // Avoid duplicates if seat already listed
      if (!detailsList.some(d => d.seatId === seat.id)) {
        // Compute detailed temporary pass parameters
        let passTypeDetail = 'Temporary Pass';
        let passCategory = 'DAILY';
        let durationDays = 1;
        let checkInTime = '';
        let expiryTimeFormatted = '';
        let isGuestOnPermanent = false;
        let hostMemberName = '';

        if (latestTempB?.startDate && latestTempB?.endDate) {
          const sD = new Date(latestTempB.startDate);
          const eD = new Date(latestTempB.endDate);
          if (!isNaN(sD.getTime()) && !isNaN(eD.getTime())) {
            durationDays = Math.max(1, Math.round((eD.getTime() - sD.getTime()) / (1000 * 60 * 60 * 24)));
          }
          checkInTime = sD.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' });
        } else if (seat.temporarytimestamp) {
          const tsDate = new Date(seat.temporarytimestamp);
          if (!isNaN(tsDate.getTime())) {
            checkInTime = `${tsDate.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' })} • ${tsDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
          }
        }

        if (seat.currentUserId && seat.seattemporaryuserid && seat.currentUserId !== seat.seattemporaryuserid) {
          isGuestOnPermanent = true;
          const hostUser = users.find(u => u.id === seat.currentUserId || u.phone === seat.currentUserId);
          hostMemberName = hostUser?.name || 'Permanent Member';
        }

        const customSlot = (latestTempB as any)?.slotName || (latestTempB as any)?.planType || '';
        if (/daily|day pass|24h/i.test(customSlot) || durationDays <= 1) {
          passCategory = 'DAILY';
          passTypeDetail = 'Daily Pass (11 PM Expiry)';
        } else if (durationDays >= 2 && durationDays <= 5) {
          passCategory = 'MULTI_DAY';
          passTypeDetail = `${durationDays}-Day Short Pass`;
        } else if (durationDays >= 6 && durationDays <= 10) {
          passCategory = 'WEEKLY';
          passTypeDetail = 'Weekly Pass (7-Day)';
        } else if (durationDays >= 25 && durationDays <= 35) {
          passCategory = 'MONTHLY_1M';
          passTypeDetail = '1-Month Temporary Pass';
        } else if (durationDays >= 50 && durationDays <= 70) {
          passCategory = 'MONTHLY_2M';
          passTypeDetail = '2-Month Temporary Pass';
        } else if (durationDays >= 80 && durationDays <= 100) {
          passCategory = 'MONTHLY_3M';
          passTypeDetail = 'Quarterly Temp Pass (3M)';
        } else if (durationDays > 100) {
          passCategory = 'MULTI_MONTH';
          passTypeDetail = `${Math.round(durationDays / 30)}-Month Temp Pass`;
        } else if (seat.temporarytimestamp && !latestTempB) {
          passCategory = 'HOURLY';
          passTypeDetail = 'Daily Guest Pass (7H Protocol)';
        } else {
          passCategory = 'CUSTOM';
          passTypeDetail = customSlot || 'Temporary Pass';
        }

        if (seat.tempExpiry) {
          const te = new Date(seat.tempExpiry);
          if (!isNaN(te.getTime())) {
            expiryTimeFormatted = te.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
          }
        } else {
          expiryTimeFormatted = '11:00 PM (Daily Cutoff)';
        }

        const totalFee = Number((latestTempB as any)?.totalFeeAmount || (latestTempB as any)?.totalAmount || (latestTempB as any)?.amountPaid || (latestTempB as any)?.amount || appSettings?.temporarypricet || 250);
        const paidFee = Number((latestTempB as any)?.amountPaid || (latestTempB as any)?.paidAmount || totalFee);
        const dueFee = (latestTempB as any)?.dueAmount !== undefined ? Number((latestTempB as any).dueAmount) : Math.max(0, totalFee - paidFee);
        const matchedTempUser = users.find(u => (latestTempB?.userId && u.id === latestTempB.userId) || (u.phone && memberPhone && u.phone.replace(/\D/g, '').slice(-10) === memberPhone.replace(/\D/g, '').slice(-10)));

        detailsList.push({
          id: `active-temp-${seat.id}`,
          seatId: seat.id,
          seatNumber: seat.seatNumber,
          cabinId: seat.cabinId || 'CABIN-A',
          cabinName: getCabinDisplayName(seat.cabinId),
          memberType: 'TEMPORARY',
          memberName: memberName.trim(),
          memberPhone: cleanPhone,
          userId: seat.seattemporaryuserid || latestTempB?.userId,
          memberId: seat.seattemporaryuserid || latestTempB?.userId,
          isFloatingMembership: false,
          vacatedDate: formattedDateStr,
          vacatedDateObj: tempExpDate,
          expiryDateStr: formattedDateStr,
          expiryDateObj: tempExpDate,
          diffDays: Math.abs(diffDays),
          diffHours,
          daysAgoText,
          daysAgoNum: Math.abs(diffDays),
          urgencyStatus: urgency,
          statusBadgeText: badgeText,
          statusText: badgeText,
          action: 'TEMP_EXPIRY',
          amount: paidFee,
          paidAmount: paidFee,
          totalAmount: totalFee,
          dueAmount: dueFee,
          paymentMode: latestTempB?.paymentMode || 'CASH',
          shiftType: (latestTempB as any)?.planType || (seat as any).shift || 'Flexible Roaming',
          isCurrentlyOccupying: true,
          passTypeDetail,
          passCategory,
          durationDays,
          shiftDetail: (latestTempB as any)?.planType || (seat as any).shift || 'Flexible Roaming',
          hostMemberName,
          isGuestOnPermanent,
          checkInTime,
          startDateStr: checkInTime,
          receiptNo: (latestTempB as any)?.receiptNo,
          upiReference: (latestTempB as any)?.upiReference,
          cashAmount: (latestTempB as any)?.cashAmount,
          onlineAmount: (latestTempB as any)?.onlineAmount,
          fatherName: matchedTempUser?.fatherName,
          photoUrl: matchedTempUser?.photoUrl || (matchedTempUser as any)?.drivePhotoUrl || (matchedTempUser as any)?.profilePhoto,
          expiryTimeFormatted
        });
      }
    });

    // =========================================================================
    // 3. TEMPORARY MEMBERS AUDIT (Checking bookings sheet 'memberstypetp' column)
    // "Temporary members me allready expired membership pata karne k liye 
    // bookings sheet say memberstypetp column check kar lena uske base pe show kar dena details"
    // =========================================================================
    const isTempBookingRecord = (b: any): boolean => {
      if (!b) return false;
      const mType = String(
        b.memberstypetp || 
        b['memberstypetp'] || 
        b['membersTypeTp'] || 
        b['Membership Type'] || 
        b.membershipType || 
        b.userType || 
        b.bookingType || 
        ''
      ).trim().toUpperCase();
      return (
        mType === 'TEMPORARY' || 
        mType === 'TEMP' || 
        mType.includes('TEMP') ||
        (b.status as string) === 'TEMPORARY_APPROVED' ||
        (b.status as string) === 'TEMPORARY_EXPIRED'
      );
    };

    const tempBookingsFromSheet = bookings.filter(b => 
      isTempBookingRecord(b) &&
      b.status !== 'CANCELLED' && 
      b.status !== 'REJECTED'
    );

    tempBookingsFromSheet.forEach(tb => {
      // 1. Resolve Expiry / End Date
      let tempExpDate: Date | null = null;
      if (tb.endDate) {
        const d = new Date(tb.endDate);
        if (!isNaN(d.getTime())) tempExpDate = d;
      }
      if (!tempExpDate && (tb as any).temporarytimestamp) {
        const d = new Date((tb as any).temporarytimestamp);
        if (!isNaN(d.getTime())) {
          // Daily pass expires at 11:00 PM cutoff of that day
          tempExpDate = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 0, 0);
        }
      }
      if (!tempExpDate && tb.startDate) {
        const d = new Date(tb.startDate);
        if (!isNaN(d.getTime())) {
          tempExpDate = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 0, 0);
        }
      }
      if (!tempExpDate && (tb as any).timestamp) {
        const d = new Date((tb as any).timestamp);
        if (!isNaN(d.getTime())) {
          tempExpDate = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 0, 0);
        }
      }
      if (!tempExpDate) return;

      // 2. Compute Expiry & Urgency Status (Detecting already expired temporary memberships)
      const diffMs = tempExpDate.getTime() - now.getTime();
      const isAlreadyExpired = diffMs <= 0 || (tb.status as string) === 'EXPIRED';
      const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));
      const diffHours = Math.round(diffMs / (1000 * 60 * 60));
      const pastDays = Math.max(0, Math.floor(Math.abs(diffMs) / (1000 * 60 * 60 * 24)));

      // Check window: Include if expired after thresholdDate (within daysFilter) OR expiring within next daysFilter days
      const isWithinWindow = (isAlreadyExpired && tempExpDate >= thresholdDate) || (!isAlreadyExpired && diffDays <= daysFilter);
      if (!isWithinWindow) return;

      let urgency: 'EXPIRED' | 'EXPIRING_TODAY' | 'EXPIRING_SOON' | 'ACTIVE' = 'ACTIVE';
      let daysAgoText = '';
      let badgeText = '';

      if (isAlreadyExpired) {
        urgency = 'EXPIRED';
        daysAgoText = pastDays === 0 ? 'Expired Today' : pastDays === 1 ? 'Expired 1d ago' : `Expired ${pastDays}d ago`;
        badgeText = 'EXPIRED (TEMPORARY PASS)';
      } else if (diffHours <= 24) {
        urgency = 'EXPIRING_TODAY';
        daysAgoText = diffHours <= 1 ? 'Expires in <1 hr' : `Expires in ${diffHours} hrs`;
        badgeText = 'EXPIRING TODAY (TEMPORARY)';
      } else if (diffDays <= 3) {
        urgency = 'EXPIRING_SOON';
        daysAgoText = `Expires in ${diffDays}d`;
        badgeText = 'EXPIRING SOON (TEMPORARY)';
      } else {
        urgency = 'ACTIVE';
        daysAgoText = `In ${diffDays}d`;
        badgeText = 'ACTIVE (TEMPORARY PASS)';
      }

      // 3. Strict Renewal Exclusion via shared renewalIndex (userId + 10-digit phone + future/active/extension bookings)
      const tbPhone = (tb as any).userPhone;
      const cleanPhoneDigits = tbPhone ? String(tbPhone).replace(/\D/g, '').slice(-10) : '';
      const preMatchedUser = users.find(u =>
        (tb.userId && u.id === tb.userId) ||
        (cleanPhoneDigits && u.phone && u.phone.replace(/\D/g, '').slice(-10) === cleanPhoneDigits)
      );
      const effectivePhone = String(tbPhone || preMatchedUser?.phone || '');

      const hasActiveRenewal = renewalIndex.isMemberRenewedOrActive({
        userId: tb.userId || preMatchedUser?.id,
        phone: effectivePhone,
        expiredEndDate: toISTDateStr(tempExpDate),
        includeTodayAsActive: isAlreadyExpired
      });
      if (hasActiveRenewal && (isAlreadyExpired || urgency === 'EXPIRING_TODAY')) return;

      // 4. Duplicate Check
      const alreadyInListIdx = detailsList.findIndex(d => 
        d.id === `temp-bk-${tb.id}` ||
        (tb.seatId && d.seatId === tb.seatId && d.memberType === 'TEMPORARY')
      );
      if (alreadyInListIdx !== -1) return;

      // If Section 1 added a generic seat record for this seat, remove that generic entry so this authentic temporary booking replaces it
      if (tb.seatId) {
        const genericSeatIdx = detailsList.findIndex(d => d.seatId === tb.seatId && d.id.startsWith('vacated-'));
        if (genericSeatIdx !== -1) {
          detailsList.splice(genericSeatIdx, 1);
        }
      }

      // 5. Seat & Cabin Resolution (Checks if assigned to a specific seat or floating)
      const linkedSeat = tb.seatId ? seats.find(s => s.id === tb.seatId || s.seatNumber === tb.seatId) : undefined;
      let seatId = 'NO_SEAT';
      let seatNumber = 'No Seat (Floating)';
      let cabinId = 'NO_CABIN';
      let cabinName = 'No Cabin (General)';
      let isFloating = true;

      if (linkedSeat) {
        seatId = linkedSeat.id;
        seatNumber = linkedSeat.seatNumber;
        cabinId = linkedSeat.cabinId || 'CABIN-A';
        cabinName = getCabinDisplayName(linkedSeat.cabinId);
        isFloating = false;
      } else if (tb.seatId && String(tb.seatId).trim() !== '' && String(tb.seatId).trim().toUpperCase() !== 'NO_SEAT' && String(tb.seatId).trim().toUpperCase() !== 'FLOATING') {
        seatId = String(tb.seatId);
        seatNumber = String(tb.seatId).startsWith('s-') ? String(tb.seatId).replace('s-', '') : String(tb.seatId);
        cabinId = 'NO_CABIN';
        cabinName = 'Assigned Seat';
        isFloating = false;
      }

      if (isAlreadyExpired && !isFloating) {
        if (seatId && seatId !== 'NO_SEAT') expSet.add(seatId);
        if (seatNumber && seatNumber !== 'No Seat (Floating)') expSet.add(seatNumber);
      }

      // 6. User Profile Resolution
      const matchedUser = users.find(u => 
        (tb.userId && u.id === tb.userId) || 
        (cleanPhoneDigits && u.phone && u.phone.replace(/\D/g, '').slice(-10) === cleanPhoneDigits)
      );
      const memberName = (tb as any).userName || matchedUser?.name || 'Temporary Member';
      const rawPhone = (tb as any).userPhone || matchedUser?.phone || '-';
      let cleanPhone = '-';
      if (rawPhone && rawPhone.trim() && rawPhone !== '-') {
        const digits = rawPhone.replace(/\D/g, '');
        if (rawPhone.startsWith('+')) cleanPhone = rawPhone;
        else if (digits.length === 10) cleanPhone = `+91 ${digits}`;
        else if (digits.length > 0) cleanPhone = digits;
      }

      // 7. Pass Duration & Type Details
      let durationDays = 1;
      let checkInTime = '';
      if (tb.startDate && tb.endDate) {
        const sD = new Date(tb.startDate);
        const eD = new Date(tb.endDate);
        if (!isNaN(sD.getTime()) && !isNaN(eD.getTime())) {
          durationDays = Math.max(1, Math.round((eD.getTime() - sD.getTime()) / (1000 * 60 * 60 * 24)));
        }
        checkInTime = sD.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' });
      } else if ((tb as any).temporarytimestamp) {
        const tsDate = new Date((tb as any).temporarytimestamp);
        if (!isNaN(tsDate.getTime())) {
          checkInTime = tsDate.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' });
        }
      }

      let passTypeDetail = isFloating ? 'Temporary Pass (Floating)' : 'Temporary Pass (Assigned Seat)';
      let passCategory = 'DAILY';
      const slot = (tb as any).slotName || (tb as any).planType || (tb as any).shift || '';
      if (/daily|day pass|24h/i.test(slot) || durationDays <= 1) {
        passCategory = 'DAILY';
        passTypeDetail = isFloating ? 'Daily Pass (11 PM Cutoff)' : 'Daily Seat Pass (11 PM)';
      } else if (durationDays >= 2 && durationDays <= 5) {
        passCategory = 'MULTI_DAY';
        passTypeDetail = `${durationDays}-Day Pass`;
      } else if (durationDays >= 6 && durationDays <= 10) {
        passCategory = 'WEEKLY';
        passTypeDetail = 'Weekly Pass (7-Day)';
      } else if (durationDays >= 25 && durationDays <= 35) {
        passCategory = 'MONTHLY_1M';
        passTypeDetail = '1-Month Temp Pass';
      } else if (durationDays >= 50 && durationDays <= 70) {
        passCategory = 'MONTHLY_2M';
        passTypeDetail = '2-Month Temp Pass';
      } else if (durationDays >= 80 && durationDays <= 100) {
        passCategory = 'MONTHLY_3M';
        passTypeDetail = 'Quarterly Temp Pass (3M)';
      } else if (durationDays > 100) {
        passCategory = 'MULTI_MONTH';
        passTypeDetail = `${Math.round(durationDays / 30)}-Month Temp Pass`;
      } else {
        passTypeDetail = slot || 'Temporary Pass';
      }

      const totalFee = Number((tb as any)?.totalFeeAmount || (tb as any)?.totalAmount || (tb as any)?.amountPaid || (tb as any)?.amount || appSettings?.temporarypricet || 250);
      const paidFee = Number((tb as any)?.amountPaid || (tb as any)?.paidAmount || totalFee);
      const dueFee = (tb as any)?.dueAmount !== undefined ? Number((tb as any).dueAmount) : Math.max(0, totalFee - paidFee);

      detailsList.push({
        id: `temp-bk-${tb.id}`,
        seatId,
        seatNumber,
        cabinId,
        cabinName,
        memberType: 'TEMPORARY',
        memberName: memberName.trim(),
        memberPhone: cleanPhone,
        userId: tb.userId,
        memberId: tb.userId,
        vacatedDate: tempExpDate.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }),
        vacatedDateObj: tempExpDate,
        expiryDateStr: tempExpDate.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }),
        expiryDateObj: tempExpDate,
        diffDays: Math.abs(diffDays),
        diffHours,
        daysAgoText,
        daysAgoNum: Math.abs(diffDays),
        urgencyStatus: urgency,
        statusBadgeText: badgeText,
        statusText: badgeText,
        action: 'TEMP_EXPIRY',
        amount: paidFee,
        paidAmount: paidFee,
        totalAmount: totalFee,
        dueAmount: dueFee,
        paymentMode: tb.paymentMode || 'CASH',
        shiftType: slot || 'Flexible Roaming',
        isCurrentlyOccupying: !isAlreadyExpired,
        passTypeDetail,
        passCategory,
        durationDays,
        shiftDetail: slot || 'Flexible Roaming',
        hostMemberName: undefined,
        isGuestOnPermanent: false,
        checkInTime,
        startDateStr: checkInTime,
        receiptNo: tb.receiptNo,
        upiReference: (tb as any)?.upiReference,
        cashAmount: tb.cashAmount,
        onlineAmount: tb.onlineAmount,
        fatherName: matchedUser?.fatherName,
        photoUrl: matchedUser?.photoUrl || (matchedUser as any)?.drivePhotoUrl || (matchedUser as any)?.profilePhoto,
        expiryTimeFormatted: '11:00 PM Cutoff',
        isFloatingMembership: isFloating
      });
    });

    // =========================================================================
    // 4. ACTIVE PERMANENT MEMBERS WITH EXPIRING MEMBERSHIP OR OVERDUE RENEWAL
    // =========================================================================
    seats.forEach(seat => {
      const isBooked = seat.status === SeatStatus.BOOKED || seat.status === SeatStatus.FLEXIBLE_BOOKED;
      if (!isBooked) return;
      if (seat.seattemporaryuserid) return; // handled in temporary
      
      const seatBookings = bookings.filter(b => 
        (b.seatId === seat.id || b.seatId === seat.seatNumber) &&
        b.status === 'APPROVED' &&
        b.bookingType !== 'TEMPORARY' &&
        (b as any).memberstypetp !== 'TEMPORARY'
      );
      const latestB = seatBookings.sort((a, b) => 
        new Date(b.endDate || b.startDate).getTime() - new Date(a.endDate || a.startDate).getTime()
      )[0];

      if (!latestB || !latestB.endDate) return;
      const bEndDate = new Date(latestB.endDate);
      if (isNaN(bEndDate.getTime())) return;

      const diffMs = bEndDate.getTime() - nowTime;
      const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));
      const diffHours = Math.round(diffMs / (1000 * 60 * 60));

      const isWithinWindow = (diffMs <= 0 && bEndDate >= thresholdDate) || (diffMs > 0 && diffDays <= daysFilter);
      if (!isWithinWindow) return;

      const alreadyInList = detailsList.some(d => 
        d.seatId === seat.id || 
        d.id === `perm-exp-${seat.id}` || 
        (latestB.userId && (d.userId === latestB.userId || d.memberId === latestB.userId))
      );
      if (alreadyInList) return;

      const matchedUser = users.find(u => String(u.id || '') === String(latestB.userId || '') || (latestB.userId && u.phone && String(u.phone).includes(String(latestB.userId))));
      const memberName = (latestB as any).userName || matchedUser?.name || 'Permanent Member';
      const rawPhone = String((latestB as any).userPhone || matchedUser?.phone || '-');

      // Strictly exclude member if they already renewed on ANY seat/booking (including future/coming-soon/extension)
      const permEndStr = toISTDateStr(bEndDate);
      if (
        diffMs <= 0 &&
        renewalIndex.isMemberRenewedOrActive({
          userId: latestB.userId || matchedUser?.id,
          phone: rawPhone,
          expiredEndDate: permEndStr,
          includeTodayAsActive: permEndStr < renewalIndex.todayStr
        })
      ) {
        return;
      }

      // Highlight overdue expired permanent seats in Cabin Matrix!
      if (diffMs <= 0) {
        expSet.add(seat.id);
        if (seat.seatNumber) expSet.add(seat.seatNumber);
      }

      let cleanPhone = '-';
      if (rawPhone && rawPhone.trim() && rawPhone !== '-') {
        const digits = rawPhone.replace(/\D/g, '');
        if (rawPhone.startsWith('+')) cleanPhone = rawPhone;
        else if (digits.length === 10) cleanPhone = `+91 ${digits}`;
        else if (digits.length > 0) cleanPhone = digits;
      }

      let urgency: 'EXPIRED' | 'EXPIRING_TODAY' | 'EXPIRING_SOON' | 'ACTIVE' = 'ACTIVE';
      let daysAgoText = '';
      let badgeText = '';

      if (diffMs <= 0) {
        urgency = 'EXPIRED';
        const pastDays = Math.abs(diffDays);
        daysAgoText = pastDays === 0 ? 'Expired Today' : pastDays === 1 ? 'Expired 1d ago' : `Expired ${pastDays}d ago`;
        badgeText = 'OVERDUE (EXPIRED)';
      } else if (diffHours <= 24) {
        urgency = 'EXPIRING_TODAY';
        daysAgoText = diffHours <= 1 ? 'Expires in <1 hr' : `Expires in ${diffHours} hrs`;
        badgeText = 'EXPIRING TODAY';
      } else if (diffDays <= 3) {
        urgency = 'EXPIRING_SOON';
        daysAgoText = `Expires in ${diffDays}d`;
        badgeText = 'EXPIRING SOON';
      } else {
        urgency = 'ACTIVE';
        daysAgoText = `In ${diffDays}d`;
        badgeText = 'EXPIRING (ADVANCE)';
      }

      const formattedDateStr = bEndDate.toLocaleDateString('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric'
      });

      let durationDays = 30;
      let checkInTime = '';
      let startDateStr = '';
      if (latestB.startDate) {
        const sD = new Date(latestB.startDate);
        if (!isNaN(sD.getTime())) {
          durationDays = Math.max(1, Math.round((bEndDate.getTime() - sD.getTime()) / (1000 * 60 * 60 * 24)));
          checkInTime = sD.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
          startDateStr = checkInTime;
        }
      }

      const slot = (latestB as any)?.slotName || (latestB as any)?.planType || (latestB as any)?.plan || '';
      let passTypeDetail = 'Monthly Permanent Pass (1 Month)';
      let passCategory = 'PERMANENT_1M';
      const months = Math.max(1, Math.round(durationDays / 30));
      if (durationDays >= 25 && durationDays <= 35) {
        passCategory = 'PERMANENT_1M';
        passTypeDetail = 'Monthly Permanent Pass (1 Month)';
      } else if (durationDays >= 50 && durationDays <= 70) {
        passCategory = 'PERMANENT_2M';
        passTypeDetail = 'Bi-Monthly Pass (2 Months)';
      } else if (durationDays >= 80 && durationDays <= 100) {
        passCategory = 'PERMANENT_3M';
        passTypeDetail = 'Quarterly Permanent Pass (3 Months)';
      } else if (durationDays >= 160 && durationDays <= 200) {
        passCategory = 'PERMANENT_6M';
        passTypeDetail = 'Half-Yearly Permanent Pass (6 Months)';
      } else if (durationDays >= 340 && durationDays <= 380) {
        passCategory = 'PERMANENT_12M';
        passTypeDetail = 'Annual Permanent Pass (12 Months)';
      } else if (slot) {
        passCategory = 'PERMANENT_CUSTOM';
        passTypeDetail = `${slot} (Permanent Pass)`;
      } else {
        passCategory = 'PERMANENT_CUSTOM';
        passTypeDetail = `${months}-Month Permanent Pass (${durationDays} Days)`;
      }

      const totalFee = Number((latestB as any)?.totalFeeAmount || (latestB as any)?.totalAmount || (latestB as any)?.amountPaid || (latestB as any)?.amount || 800);
      const paidFee = Number((latestB as any)?.amountPaid || (latestB as any)?.paidAmount || totalFee);
      const dueFee = (latestB as any)?.dueAmount !== undefined ? Number((latestB as any).dueAmount) : Math.max(0, totalFee - paidFee);

      detailsList.push({
        id: `perm-exp-${seat.id}`,
        seatId: seat.id,
        seatNumber: seat.seatNumber,
        cabinId: seat.cabinId || 'CABIN-A',
        cabinName: getCabinDisplayName(seat.cabinId),
        memberType: 'PERMANENT',
        memberName: memberName.trim(),
        memberPhone: cleanPhone,
        userId: latestB.userId,
        memberId: latestB.userId,
        vacatedDate: formattedDateStr,
        vacatedDateObj: bEndDate,
        expiryDateStr: formattedDateStr,
        expiryDateObj: bEndDate,
        diffDays: Math.abs(diffDays),
        diffHours,
        daysAgoText,
        daysAgoNum: Math.abs(diffDays),
        urgencyStatus: urgency,
        statusBadgeText: badgeText,
        statusText: badgeText,
        action: diffMs <= 0 ? 'EXPIRED' : 'UPCOMING_EXPIRY',
        amount: paidFee,
        paidAmount: paidFee,
        totalAmount: totalFee,
        dueAmount: dueFee,
        paymentMode: latestB.paymentMode || 'CASH',
        shiftType: (latestB as any)?.planType || (seat as any).shift || 'Full Day',
        isCurrentlyOccupying: true,
        passTypeDetail,
        passCategory,
        durationDays,
        shiftDetail: (latestB as any)?.planType || (seat as any).shift || 'Full Day',
        isGuestOnPermanent: false,
        checkInTime,
        startDateStr,
        receiptNo: latestB.receiptNo,
        upiReference: (latestB as any)?.upiReference,
        cashAmount: latestB.cashAmount,
        onlineAmount: latestB.onlineAmount,
        fatherName: matchedUser?.fatherName,
        photoUrl: matchedUser?.photoUrl || (matchedUser as any)?.drivePhotoUrl || (matchedUser as any)?.profilePhoto,
        expiryTimeFormatted: 'End of Day',
        isFloatingMembership: false
      });
    });

    // Final strict sweep: remove any expired entry whose member has renewed + dedup by canonical member key
    const seenExpiredMemberKeys = new Set<string>();
    const cleanDetailsList = detailsList.filter(item => {
      if (item.urgencyStatus === 'EXPIRED') {
        const expDateStr = toISTDateStr(item.expiryDateObj || item.vacatedDateObj);
        if (
          renewalIndex.isMemberRenewedOrActive({
            userId: item.userId || item.memberId,
            phone: item.memberPhone,
            expiredEndDate: expDateStr,
            includeTodayAsActive: expDateStr < renewalIndex.todayStr
          })
        ) {
          return false;
        }
        const canonKey = renewalIndex.getMemberCanonicalKey(item.userId || item.memberId, item.memberPhone);
        if (canonKey) {
          if (seenExpiredMemberKeys.has(canonKey)) return false;
          seenExpiredMemberKeys.add(canonKey);
        }
      }
      return true;
    });

    cleanDetailsList.sort((a, b) => a.vacatedDateObj.getTime() - b.vacatedDateObj.getTime());

    const tempCount = cleanDetailsList.filter(d => d.memberType === 'TEMPORARY').length;
    const permCount = cleanDetailsList.filter(d => d.memberType === 'PERMANENT').length;

    return {
      recentlyExpiredSeatIds: expSet,
      recentlyVacatedDetails: cleanDetailsList,
      totalTemporaryCount: tempCount,
      totalPermanentCount: permCount
    };
  }, [seats, bookings, users, thresholdDate, daysFilter, renewalIndex]);

  // Categorized Cabins Data for Section 1 (includes BOTH Vacant Seats + Overdue Expired Seats for unmistakable highlighting)
  const cabinsOverviewData = useMemo(() => {
    let targetCabins = cabinsList;
    if (selectedCabin !== 'ALL') {
      targetCabins = cabinsList.filter(c => c.id === selectedCabin);
    }

    return targetCabins.map(cabin => {
      const cabinSeats = seats.filter(s => normalizeCabinKey(s.cabinId) === cabin.id);
      
      const sortedCabinSeats = [...cabinSeats].sort((a, b) => {
        const numA = (a.seatNumber || '').replace(/\D/g, '');
        const numB = (b.seatNumber || '').replace(/\D/g, '');
        if (numA && numB && !isNaN(Number(numA)) && !isNaN(Number(numB))) {
          return Number(numA) - Number(numB);
        }
        return (a.seatNumber || '').localeCompare(b.seatNumber || '', undefined, { numeric: true, sensitivity: 'base' });
      });

      const nowTime = new Date().getTime();
      const todayStart = new Date();
      todayStart.setHours(0, 0, 0, 0);
      const todayStartTime = todayStart.getTime();

      const vacantSeats = sortedCabinSeats.filter(s => {
        if (s.status !== SeatStatus.ACTIVE || s.isLocked) return false;
        // Exclude seats that have a currently approved booking or future booking
        const hasActiveOrFuture = bookings.some(b => 
          (b.seatId === s.id || b.seatId === s.seatNumber) &&
          !isBookingCancelledOrRejected(b) &&
          (
            (b.status === 'APPROVED' && (!b.endDate || new Date(b.endDate).getTime() >= todayStartTime)) ||
            b.bookingType === 'FUTURE' ||
            b.status === 'COMING_SOON' ||
            (b.startDate && new Date(b.startDate).getTime() > nowTime)
          )
        );
        return !hasActiveOrFuture;
      });

      // Also include overdue booked/temp seats that have EXPIRED and NOT renewed so they are visibly highlighted in the Cabin Matrix
      const vacantIdSet = new Set(vacantSeats.map(s => s.id));
      const expiredOverdueSeats = sortedCabinSeats.filter(s => {
        if (vacantIdSet.has(s.id)) return false;
        return recentlyExpiredSeatIds.has(s.id) || (Boolean(s.seatNumber) && recentlyExpiredSeatIds.has(s.seatNumber));
      });

      const matrixSeats = [...vacantSeats, ...expiredOverdueSeats].sort((a, b) => {
        const aExp = recentlyExpiredSeatIds.has(a.id) || (Boolean(a.seatNumber) && recentlyExpiredSeatIds.has(a.seatNumber));
        const bExp = recentlyExpiredSeatIds.has(b.id) || (Boolean(b.seatNumber) && recentlyExpiredSeatIds.has(b.seatNumber));
        if (aExp && !bExp) return -1;
        if (!aExp && bExp) return 1;
        return (a.seatNumber || '').localeCompare(b.seatNumber || '', undefined, { numeric: true, sensitivity: 'base' });
      });

      const expiredCount = matrixSeats.filter(
        s => recentlyExpiredSeatIds.has(s.id) || (Boolean(s.seatNumber) && recentlyExpiredSeatIds.has(s.seatNumber))
      ).length;

      const bookedSeats = sortedCabinSeats.filter(
        s => s.status === SeatStatus.BOOKED || s.status === SeatStatus.TEMPORARY_BOOKED || s.status === SeatStatus.FLEXIBLE_BOOKED
      );
      const lockedSeats = sortedCabinSeats.filter(s => s.isLocked);

      return {
        cabinId: cabin.id,
        cabinName: cabin.name,
        totalSeats: sortedCabinSeats.length,
        vacantSeats,
        matrixSeats,
        expiredCount,
        vacantCount: vacantSeats.length,
        bookedCount: bookedSeats.length,
        lockedCount: lockedSeats.length
      };
    });
  }, [cabinsList, seats, selectedCabin, bookings, recentlyExpiredSeatIds]);

  // Overall Scope Metrics
  const scopeMetrics = useMemo(() => {
    let totalVacant = 0;
    let totalRecentlyVacated = 0;

    cabinsOverviewData.forEach(c => {
      totalVacant += c.vacantCount;
    });

    let scopedRecentlyVacated = recentlyVacatedDetails;
    if (selectedCabin !== 'ALL') {
      scopedRecentlyVacated = recentlyVacatedDetails.filter(
        d => normalizeCabinKey(d.cabinId) === selectedCabin
      );
    }
    const nowT = new Date().getTime();
    if (expiryTimelineMode === 'EXPIRED') {
      scopedRecentlyVacated = scopedRecentlyVacated.filter(d => d.urgencyStatus === 'EXPIRED' || d.vacatedDateObj.getTime() <= nowT);
    } else if (expiryTimelineMode === 'UPCOMING') {
      scopedRecentlyVacated = scopedRecentlyVacated.filter(d => d.urgencyStatus !== 'EXPIRED' && d.vacatedDateObj.getTime() > nowT);
    }
    totalRecentlyVacated = scopedRecentlyVacated.length;
    const totalTemporary = scopedRecentlyVacated.filter(d => d.memberType === 'TEMPORARY').length;
    const totalPermanent = scopedRecentlyVacated.filter(d => d.memberType === 'PERMANENT').length;

    const scopeTitle = selectedCabin === 'ALL' ? 'All Cabins' : getCabinDisplayName(selectedCabin);
    const scopeSubtitle = selectedCabin === 'ALL' ? '4 Sectors (A, B, C, D)' : `${scopeTitle} (Filtered sector audit)`;
    const currentSeqOption = SEQUENCE_OPTIONS.find(o => o.id === sequenceFilter);
    const sequenceLabel = currentSeqOption ? currentSeqOption.label : 'Seat Number Ascending (1 → 100)';

    return {
      totalVacant,
      totalRecentlyVacated,
      totalTemporary,
      totalPermanent,
      scopeTitle,
      scopeSubtitle,
      sequenceLabel
    };
  }, [cabinsOverviewData, selectedCabin, recentlyVacatedDetails, sequenceFilter, expiryTimelineMode]);

  // Dynamic Expired vs Upcoming Count for Timeline Switch
  const { expiredCount, upcomingCount } = useMemo(() => {
    let exp = 0;
    let up = 0;
    const nowT = new Date().getTime();

    recentlyVacatedDetails.forEach(item => {
      if (selectedCabin !== 'ALL' && normalizeCabinKey(item.cabinId) !== selectedCabin) return;
      if (memberTypeFilter === 'TEMPORARY' && item.memberType !== 'TEMPORARY') return;
      if (memberTypeFilter === 'PERMANENT' && item.memberType !== 'PERMANENT') return;

      const isExp = item.urgencyStatus === 'EXPIRED' || item.vacatedDateObj.getTime() <= nowT;
      if (isExp) {
        exp++;
      } else {
        up++;
      }
    });

    return { expiredCount: exp, upcomingCount: up };
  }, [recentlyVacatedDetails, selectedCabin, memberTypeFilter]);

  // Natural Sequence Sorting Function
  const sortAuditRecords = <T extends { seatNumber: string; vacatedDateObj: Date; memberName: string; memberType?: 'PERMANENT' | 'TEMPORARY' }>(
    items: T[],
    option: SequenceSortOption
  ): T[] => {
    return [...items].sort((a, b) => {
      switch (option) {
        case 'SEAT_ASC': {
          const sA = String(a.seatNumber ?? '');
          const sB = String(b.seatNumber ?? '');
          const numA = parseInt(sA.replace(/\D/g, ''), 10);
          const numB = parseInt(sB.replace(/\D/g, ''), 10);
          if (!isNaN(numA) && !isNaN(numB) && numA !== numB) return numA - numB;
          return sA.localeCompare(sB, undefined, { numeric: true, sensitivity: 'base' });
        }
        case 'SEAT_DESC': {
          const sA = String(a.seatNumber ?? '');
          const sB = String(b.seatNumber ?? '');
          const numA = parseInt(sA.replace(/\D/g, ''), 10);
          const numB = parseInt(sB.replace(/\D/g, ''), 10);
          if (!isNaN(numA) && !isNaN(numB) && numA !== numB) return numB - numA;
          return sB.localeCompare(sA, undefined, { numeric: true, sensitivity: 'base' });
        }
        case 'EXPIRY_URGENT': {
          return a.vacatedDateObj.getTime() - b.vacatedDateObj.getTime();
        }
        case 'EXPIRY_LATEST': {
          return b.vacatedDateObj.getTime() - a.vacatedDateObj.getTime();
        }
        case 'NAME_ASC': {
          return String(a.memberName ?? '').localeCompare(String(b.memberName ?? ''), undefined, { sensitivity: 'base' });
        }
        case 'NAME_DESC': {
          return String(b.memberName ?? '').localeCompare(String(a.memberName ?? ''), undefined, { sensitivity: 'base' });
        }
        case 'TEMP_FIRST': {
          if (a.memberType !== b.memberType) {
            return a.memberType === 'TEMPORARY' ? -1 : 1;
          }
          const sA = String(a.seatNumber ?? '');
          const sB = String(b.seatNumber ?? '');
          const numA = parseInt(sA.replace(/\D/g, ''), 10);
          const numB = parseInt(sB.replace(/\D/g, ''), 10);
          if (!isNaN(numA) && !isNaN(numB) && numA !== numB) return numA - numB;
          return sA.localeCompare(sB, undefined, { numeric: true });
        }
        case 'PERM_FIRST': {
          if (a.memberType !== b.memberType) {
            return a.memberType === 'PERMANENT' ? -1 : 1;
          }
          const sA = String(a.seatNumber ?? '');
          const sB = String(b.seatNumber ?? '');
          const numA = parseInt(sA.replace(/\D/g, ''), 10);
          const numB = parseInt(sB.replace(/\D/g, ''), 10);
          if (!isNaN(numA) && !isNaN(numB) && numA !== numB) return numA - numB;
          return sA.localeCompare(sB, undefined, { numeric: true });
        }
        default:
          return a.vacatedDateObj.getTime() - b.vacatedDateObj.getTime();
      }
    });
  };

  // Filtered & Sequenced List of Audited Members (Takes all filters into account)
  const sequencedAuditList = useMemo(() => {
    let list = recentlyVacatedDetails;

    // 1. Cabin Filter
    if (selectedCabin !== 'ALL') {
      list = list.filter(d => normalizeCabinKey(d.cabinId) === selectedCabin);
    }

    // 2. Member Type Filter
    if (memberTypeFilter === 'TEMPORARY') {
      list = list.filter(d => d.memberType === 'TEMPORARY');
    } else if (memberTypeFilter === 'PERMANENT') {
      list = list.filter(d => d.memberType === 'PERMANENT');
    }

    // 3. Expiry Timeline Mode Filter (EXPIRED vs UPCOMING vs ALL)
    const nowT = new Date().getTime();
    if (expiryTimelineMode === 'EXPIRED') {
      list = list.filter(d => d.urgencyStatus === 'EXPIRED' || d.vacatedDateObj.getTime() <= nowT);
    } else if (expiryTimelineMode === 'UPCOMING') {
      list = list.filter(d => d.urgencyStatus !== 'EXPIRED' && d.vacatedDateObj.getTime() > nowT);
    }

    // 4. Status / Urgency Filter
    if (statusFilter !== 'ALL') {
      list = list.filter(d => d.urgencyStatus === statusFilter);
    }

    // 5. Search Filter (Optimized with useDeferredValue for 60fps instant typing responsiveness)
    if (deferredSearchQuery.trim()) {
      const q = deferredSearchQuery.toLowerCase().trim();
      list = list.filter(
        d =>
          String(d.seatNumber ?? '').toLowerCase().includes(q) ||
          String(d.memberName ?? '').toLowerCase().includes(q) ||
          String(d.memberPhone ?? '').toLowerCase().includes(q) ||
          String(d.cabinName ?? '').toLowerCase().includes(q) ||
          String(d.memberType ?? '').toLowerCase().includes(q)
      );
    }

    // 6. Sequence Ordering
    return sortAuditRecords(list, sequenceFilter);
  }, [recentlyVacatedDetails, selectedCabin, memberTypeFilter, expiryTimelineMode, statusFilter, deferredSearchQuery, sequenceFilter]);

  // Filtered members for Mobile Cards view
  const mobileFilteredMembers = sequencedAuditList;

  const vacancyBatch = useIncrementalBatchList(mobileFilteredMembers, {
    batchSize: 10,
    searchQuery: searchQuery || deferredSearchQuery,
    resetKey: `${selectedCabin}|${memberTypeFilter}|${expiryTimelineMode}|${statusFilter}|${sequenceFilter}|${daysFilter}`
  });

  // Group Details by Date for Section 2 (Respecting sequence & filters)
  const groupedVacatedByDate = useMemo(() => {
    const groupsMap = new Map<string, {
      dateHeader: string;
      daysAgoLabel: string;
      items: typeof recentlyVacatedDetails;
    }>();

    const nowT = new Date().getTime();

    sequencedAuditList.forEach(item => {
      const diffDays = item.daysAgoNum;
      const isPast = item.vacatedDateObj.getTime() <= nowT;
      let daysLabel = '(TODAY)';
      if (isPast) {
        if (diffDays === 1) daysLabel = '(1 DAY AGO)';
        else if (diffDays > 1) daysLabel = `(${diffDays} DAYS AGO)`;
      } else {
        if (diffDays === 0) daysLabel = '(EXPIRES TODAY)';
        else if (diffDays === 1) daysLabel = '(IN 1 DAY)';
        else if (diffDays > 1) daysLabel = `(IN ${diffDays} DAYS)`;
      }

      const dateHeaderStr = item.vacatedDate.toUpperCase();
      const groupKey = `${dateHeaderStr}_${daysLabel}`;

      if (!groupsMap.has(groupKey)) {
        groupsMap.set(groupKey, {
          dateHeader: dateHeaderStr,
          daysAgoLabel: daysLabel,
          items: []
        });
      }
      groupsMap.get(groupKey)!.items.push(item);
    });

    return Array.from(groupsMap.values());
  }, [sequencedAuditList]);


  const handlePrint = async () => {
    if (isPrinting) return;
    setIsPrinting(true);
    setPrintToastMsg('Preparing crisp A4 print document...');

    try {
      // Ensure the Official Document tab is active so all DOM elements are mounted
      if (activeTab !== 'DOCUMENT') {
        setActiveTab('DOCUMENT');
        await new Promise((resolve) => setTimeout(resolve, 260));
      }

      const ok = printHtmlElementDirect('official-vacancy-report-pdf', {
        title: `${appSettings?.app_name || 'Super 100'} - Daily Vacancy & Expiry Audit Report`,
        format: 'A4',
        inkSafe: true,
        extraCss: `
          .export-hide, .print-hide, .print\\:hidden, button, nav { display: none !important; }
          #official-vacancy-report-pdf { width: 100% !important; max-width: 100% !important; border: none !important; padding: 2px !important; }
          #official-vacancy-report-pdf th { background-color: #0f172a !important; color: #ffffff !important; }
          .print-avoid-break, .print-table-row { page-break-inside: avoid !important; break-inside: avoid !important; }
        `
      });

      setPrintToastMsg(ok ? 'A4 print dialog opened.' : 'Could not open print dialog. Please try again.');
    } catch (err: any) {
      console.error('Print failure:', err);
      setPrintToastMsg('Could not open print dialog. Try Direct Print again.');
    } finally {
      setIsPrinting(false);
      setTimeout(() => setPrintToastMsg(null), 3500);
    }
  };

  const handleCopySummary = () => {
    const dateFormatted = formatIST(new Date(), { dateOnly: true });

    let text = `*📊 ${appSettings?.app_name || 'SUPER 100'} — DAILY VACANCY & EXPIRY AUDIT REPORT*\n`;
    text += `*📅 Date (IST):* ${dateFormatted}\n`;
    text += `*🏢 Scope:* ${scopeMetrics.scopeTitle}\n`;
    text += `*🔢 Sequence:* ${scopeMetrics.sequenceLabel}\n`;
    text += `━━━━━━━━━━━━━━━━━━━━━\n`;
    text += `*🔹 Total Vacant Seats:* ${scopeMetrics.totalVacant}\n`;
    text += `*🔹 Total Expired/Expiring Members:* ${scopeMetrics.totalRecentlyVacated}\n`;
    text += `  • 🏷️ Temporary Members: ${scopeMetrics.totalTemporary}\n`;
    text += `  • 🛡️ Permanent Members: ${scopeMetrics.totalPermanent}\n\n`;

    text += `*📋 VACANT SEATS BREAKDOWN:*\n`;
    cabinsOverviewData.forEach(c => {
      text += `• *${c.cabinName}:* ${c.vacantCount} Vacant Seats\n`;
    });

    if (sequencedAuditList.length > 0) {
      text += `\n*👤 RECENT EXPIRED & TEMPORARY MEMBERS:*\n`;
      sequencedAuditList.slice(0, 10).forEach(item => {
        const typeTag = item.memberType === 'TEMPORARY' ? '[TEMP]' : '[PERM]';
        text += `• Seat ${item.seatNumber} ${typeTag} | ${item.memberName} (${item.memberPhone}) | Exp: ${item.vacatedDate} (${item.daysAgoText})\n`;
      });
      if (sequencedAuditList.length > 10) {
        text += `...and ${sequencedAuditList.length - 10} more members.\n`;
      }
    }

    text += `\n_Generated by Central Management System (IST Verified)_`;

    navigator.clipboard.writeText(text);
    setCopiedSummary(true);
    setTimeout(() => setCopiedSummary(false), 3000);
  };

  // Export to Excel (.xlsx/.csv)
  const handleExportExcel = () => {
    try {
      exportVacancyAndExpiryAuditExcel({
        institutionName: appSettings?.app_name || 'SUPER 100',
        scopeTitle: scopeMetrics.scopeTitle,
        daysFilter,
        sequenceLabel: scopeMetrics.sequenceLabel,
        records: sequencedAuditList.map(item => ({
          seatNumber: item.seatNumber,
          cabinName: item.cabinName,
          memberType: item.memberType,
          memberName: item.memberName,
          memberPhone: item.memberPhone,
          expiryDateStr: item.vacatedDate,
          daysAgoText: item.daysAgoText,
          urgencyStatus: item.urgencyStatus,
          amount: (item as any).amount,
          paymentMode: (item as any).paymentMode,
          shiftType: item.shiftType,
          action: item.action
        })),
        vacantSeats: cabinsOverviewData.flatMap(c => 
          c.vacantSeats.map(s => ({
            seatNumber: s.seatNumber,
            cabinName: c.cabinName,
            status: 'VACANT',
            isRecentlyExpired: recentlyExpiredSeatIds.has(s.id) || recentlyExpiredSeatIds.has(s.seatNumber)
          }))
        ),
        metrics: {
          totalVacant: scopeMetrics.totalVacant,
          totalExpired: scopeMetrics.totalRecentlyVacated,
          totalPermanent: scopeMetrics.totalPermanent,
          totalTemporary: scopeMetrics.totalTemporary
        }
      });
      setPrintToastMsg('Excel spreadsheet generated successfully!');
      setTimeout(() => setPrintToastMsg(null), 3500);
    } catch (err) {
      console.error('Failed to export Excel:', err);
      alert('Error generating Excel file. Please try again.');
    }
  };


  const currentDateFormatted = formatIST(new Date(), { dateOnly: false });


  return (
    <div className="space-y-4 sm:space-y-6 pb-24 font-sans text-slate-900">
      
      {/* Strict Print Stylesheet to guarantee proper A4 pagination, 0 margin clipping and zero bleed */}
      <style>{`
        @media print {
          @page {
            size: A4 portrait;
            margin: 8mm;
          }
          :root, html, html.dark, html.theme-dark, html.theme-royal, html.theme-luxury,
          body, body.dark, .dark body, html.dark body {
            color-scheme: light !important;
            background-color: #ffffff !important;
            background: #ffffff !important;
            color: #0F172A !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
            margin: 0 !important;
            padding: 0 !important;
            height: auto !important;
            min-height: 100% !important;
            overflow: visible !important;
          }
          /* Neutralize all dark mode text variables so white paper text never prints white */
          .dark, .theme-dark, .theme-royal, .theme-luxury {
            --text-primary: #0F172A !important;
            --text-secondary: #1E293B !important;
            --text-muted: #475569 !important;
          }
          /* Ensure parent shell containers do not clip or hide printable content */
          #root, main, #main-app-content-container {
            height: auto !important;
            min-height: auto !important;
            overflow: visible !important;
            padding: 0 !important;
            margin: 0 !important;
            display: block !important;
            background-color: #ffffff !important;
            color: #0F172A !important;
          }
          /* Hide app shell chrome and interactive elements */
          header, nav, aside, footer,
          .print\\:hidden,
          .print-hide,
          .export-hide,
          button {
            display: none !important;
          }
          /* Ensure the report container spans naturally across pages */
          #official-vacancy-report-pdf {
            display: block !important;
            visibility: visible !important;
            position: static !important;
            width: 100% !important;
            max-width: 100% !important;
            min-width: 100% !important;
            margin: 0 !important;
            padding: 0 !important;
            border: none !important;
            box-shadow: none !important;
            border-radius: 0 !important;
            background: #ffffff !important;
            background-color: #ffffff !important;
            color: #0F172A !important;
            color-scheme: light !important;
          }
          #official-vacancy-report-pdf table {
            color: #0F172A !important;
          }
          #official-vacancy-report-pdf th {
            background-color: #0B192C !important;
            color: #FFFFFF !important;
            -webkit-print-color-adjust: exact !important;
          }
          #official-vacancy-report-pdf td {
            color: #0F172A !important;
          }
          .print-avoid-break {
            page-break-inside: avoid !important;
            break-inside: avoid !important;
          }
          .print-table-row {
            page-break-inside: avoid !important;
            break-inside: avoid !important;
          }
        }
      `}</style>
      
      {/* ========================================================================= */}
      {/* TOP CONTROLS & MANAGEMENT BAR (MOBILE OPTIMIZED & DESKTOP COMPLIANT)      */}
      {/* ========================================================================= */}
      <div className="print:hidden bg-slate-950 text-white rounded-2xl p-3.5 sm:p-5 border border-slate-800 shadow-xl">
        
        {/* Header Title + Actions */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 sm:gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-blue-900/60 border border-blue-500/40 flex items-center justify-center text-blue-400 shrink-0">
              <FileText className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-base sm:text-lg font-black tracking-tight text-white">
                  Daily Vacancy & Expiry Audit Report
                </h1>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-blue-500/20 text-blue-300 border border-blue-400/30 flex items-center gap-1">
                  <ShieldCheck className="w-3.5 h-3.5 text-blue-400" />
                  Official Live
                </span>
              </div>
            </div>
          </div>

          {/* Top Quick Actions */}
          <div className="flex items-center gap-2 flex-wrap">
            {/* WhatsApp Summary */}
            <button
              type="button"
              onClick={handleCopySummary}
              className="flex-1 sm:flex-none py-2 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-slate-200 border border-slate-700 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors active:scale-95"
            >
              {copiedSummary ? <Check className="w-3.5 h-3.5 text-blue-400" /> : <Copy className="w-3.5 h-3.5 text-blue-400" />}
              <span>{copiedSummary ? 'Copied!' : 'Share Text'}</span>
            </button>

            {/* Export Excel Button */}
            <button
              type="button"
              onClick={handleExportExcel}
              className="flex-1 sm:flex-none py-2 px-3 rounded-xl bg-emerald-950/80 hover:bg-emerald-900 text-emerald-300 border border-emerald-700/60 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors active:scale-95 shadow-xs"
              title="Export to Excel Spreadsheet (.xlsx / CSV)"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-400" />
              <span>Export Excel</span>
            </button>

            {/* Direct Print Button */}
            <button
              type="button"
              onClick={handlePrint}
              disabled={isPrinting}
              className="flex-1 sm:flex-none min-h-[44px] py-2.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-black text-xs uppercase tracking-wider shadow-lg shadow-blue-600/30 flex items-center justify-center gap-2 cursor-pointer transition-all active:scale-95 disabled:opacity-50"
            >
              {isPrinting ? (
                <RefreshCw className="w-4 h-4 animate-spin text-white" />
              ) : (
                <Printer className="w-4 h-4 text-white" />
              )}
              <span>{isPrinting ? 'Printing...' : 'Direct Print'}</span>
            </button>
          </div>
        </div>

        {/* View Mode Switcher for Mobile & Desktop */}
        <div className="mt-3.5 pt-3 border-t border-slate-800 flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-1 bg-slate-900 p-1 rounded-xl border border-slate-800 w-full sm:w-auto">
            <button
              type="button"
              onClick={() => setActiveTab('MOBILE_CARDS')}
              className={`flex-1 sm:flex-none px-3 py-1.5 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                activeTab === 'MOBILE_CARDS'
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Smartphone className="w-3.5 h-3.5" />
              <span>Mobile Cards (Actions)</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('DOCUMENT')}
              className={`flex-1 sm:flex-none px-3 py-1.5 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                activeTab === 'DOCUMENT'
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Official Print Document View</span>
            </button>
          </div>

          <div className="text-[11px] text-slate-400 flex items-center gap-2 flex-wrap">
            <span>Scope: <strong className="text-blue-300">{scopeMetrics.scopeTitle}</strong></span>
            <span>•</span>
            <span>Vacant: <strong className="text-emerald-400 font-bold">{scopeMetrics.totalVacant}</strong></span>
            <span>•</span>
            <span>Temp: <strong className="text-amber-400 font-bold">{scopeMetrics.totalTemporary}</strong></span>
            <span>•</span>
            <span>Perm: <strong className="text-blue-400 font-bold">{scopeMetrics.totalPermanent}</strong></span>
          </div>
        </div>

        {/* Cabin Scope Filter & Search */}
        <div className="mt-3 pt-3 border-t border-slate-800/80 space-y-2.5">
          {/* Cabin Chips */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none">
            <span className="text-[11px] font-black uppercase text-slate-400 mr-1 shrink-0 flex items-center gap-1">
              <Building2 className="w-3 h-3 text-blue-400" />
              Cabin:
            </span>
            <button
              type="button"
              onClick={() => setSelectedCabin('ALL')}
              className={`px-3 py-1 rounded-lg text-xs font-bold shrink-0 transition-all cursor-pointer ${
                selectedCabin === 'ALL'
                  ? 'bg-blue-600 text-white'
                  : 'bg-slate-900 text-slate-300 hover:bg-slate-800 border border-slate-800'
              }`}
            >
              All Cabins
            </button>
            {cabinsList.map(c => {
              const count = seats.filter(s => normalizeCabinKey(s.cabinId) === c.id && s.status === SeatStatus.ACTIVE && !s.isLocked).length;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setSelectedCabin(c.id)}
                  className={`px-3 py-1 rounded-lg text-xs font-bold shrink-0 transition-all cursor-pointer flex items-center gap-1.5 ${
                    selectedCabin === c.id
                      ? 'bg-blue-600 text-white'
                      : 'bg-slate-900 text-slate-300 hover:bg-slate-800 border border-slate-800'
                  }`}
                >
                  <span>{c.name}</span>
                  <span className={`px-1.5 py-0.2 rounded text-[10px] font-mono ${selectedCabin === c.id ? 'bg-blue-800 text-white' : 'bg-slate-800 text-blue-400'}`}>
                    {count}
                  </span>
                </button>
              );
            })}
          </div>

          {/* USER REQUESTED DEDICATED TIMELINE SWITCH: EXPIRED (एक्सपायर हो चुके) vs UPCOMING (आगे आने वाले) + 1D & 3D WINDOW */}
          <div className="bg-slate-900/90 p-2 sm:p-2.5 rounded-xl border border-slate-800 flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-2.5">
            {/* The 2-Way Audit Switch */}
            <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
              <span className="text-[11px] font-black uppercase tracking-wider text-slate-300 flex items-center gap-1.5 shrink-0">
                <SlidersHorizontal className="w-3.5 h-3.5 text-blue-400" />
                <span>Audit Filter:</span>
              </span>

              <div className="inline-flex p-1 rounded-xl bg-slate-950 border border-slate-800 w-full sm:w-auto shadow-inner">
                {/* Side 1: Already Expired (एक्सपायर हो चुके) */}
                <button
                  type="button"
                  onClick={() => setExpiryTimelineMode('EXPIRED')}
                  className={`flex-1 sm:flex-none px-3.5 py-1.5 rounded-lg text-xs font-black flex items-center justify-center gap-2 transition-all cursor-pointer ${
                    expiryTimelineMode === 'EXPIRED'
                      ? 'bg-rose-600 text-white shadow-md shadow-rose-900/40 ring-1 ring-rose-400/40'
                      : 'text-slate-400 hover:text-white hover:bg-slate-900/60'
                  }`}
                  title="Show members whose membership/pass has already expired"
                >
                  <AlertCircle className={`w-3.5 h-3.5 ${expiryTimelineMode === 'EXPIRED' ? 'text-white' : 'text-rose-400'}`} />
                  <span>Already Expired (एक्सपायर हो चुके)</span>
                  <span className={`px-1.5 py-0.2 rounded text-[10px] font-mono font-black ${
                    expiryTimelineMode === 'EXPIRED' ? 'bg-rose-800 text-white' : 'bg-slate-900 text-rose-300 border border-rose-900/50'
                  }`}>
                    {expiredCount}
                  </span>
                </button>

                {/* Side 2: Upcoming Expirations (आगे आने वाले) */}
                <button
                  type="button"
                  onClick={() => setExpiryTimelineMode('UPCOMING')}
                  className={`flex-1 sm:flex-none px-3.5 py-1.5 rounded-lg text-xs font-black flex items-center justify-center gap-2 transition-all cursor-pointer ${
                    expiryTimelineMode === 'UPCOMING'
                      ? 'bg-amber-600 text-white shadow-md shadow-amber-900/40 ring-1 ring-amber-400/40'
                      : 'text-slate-400 hover:text-white hover:bg-slate-900/60'
                  }`}
                  title="Show members whose membership/pass will expire in upcoming days"
                >
                  <CalendarClock className={`w-3.5 h-3.5 ${expiryTimelineMode === 'UPCOMING' ? 'text-white' : 'text-amber-400'}`} />
                  <span>Upcoming Expirations (आगे आने वाले)</span>
                  <span className={`px-1.5 py-0.2 rounded text-[10px] font-mono font-black ${
                    expiryTimelineMode === 'UPCOMING' ? 'bg-amber-800 text-white' : 'bg-slate-900 text-amber-300 border border-amber-900/50'
                  }`}>
                    {upcomingCount}
                  </span>
                </button>

                {/* Both / All Option */}
                <button
                  type="button"
                  onClick={() => setExpiryTimelineMode('ALL')}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer hidden sm:flex items-center gap-1 ${
                    expiryTimelineMode === 'ALL'
                      ? 'bg-blue-600 text-white shadow-md shadow-blue-900/40'
                      : 'text-slate-400 hover:text-white hover:bg-slate-900/60'
                  }`}
                  title="Show all expired and upcoming records"
                >
                  <span>All</span>
                  <span className="text-[10px] opacity-80">({expiredCount + upcomingCount})</span>
                </button>
              </div>
            </div>

            {/* Expiry Window Selector: 1 Day, 3 Days, 7d, 10d, 15d, 30d */}
            <div className="flex items-center gap-1 overflow-x-auto pb-0.5 scrollbar-none">
              <span className="text-[11px] font-black uppercase text-slate-400 mr-1 shrink-0 flex items-center gap-1">
                <Clock className="w-3 h-3 text-blue-400" />
                Window:
              </span>
              {[1, 3, 7, 10, 15, 30].map(d => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setDaysFilter(d)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-bold shrink-0 transition-all cursor-pointer ${
                    daysFilter === d
                      ? 'bg-blue-600 text-white font-black shadow-xs ring-1 ring-blue-400/40'
                      : 'bg-slate-950 text-slate-300 hover:bg-slate-800 border border-slate-800'
                  }`}
                >
                  {d === 1 ? '1 Day' : d === 3 ? '3 Days' : `${d}d`}
                </button>
              ))}
            </div>
          </div>

          {/* Search Bar */}
          <div className="relative">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Search seat no, member name, mobile, type..."
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              className="w-full bg-slate-900 border border-slate-800 rounded-xl pl-9 pr-8 py-2 text-xs text-white placeholder-slate-400 focus:outline-none focus:border-blue-500"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-white transition-colors"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>

          {/* NEW: Sequence Filter & Member Type Filter Toolbar */}
          <div className="pt-2 border-t border-slate-800/80 grid grid-cols-1 md:grid-cols-12 gap-2 items-center">
            
            {/* Member Type Filter Pills */}
            <div className="md:col-span-7 flex items-center gap-1.5 overflow-x-auto pb-0.5 scrollbar-none">
              <span className="text-[11px] font-black uppercase text-slate-400 mr-1 shrink-0 flex items-center gap-1">
                <Users className="w-3 h-3 text-blue-400" />
                Member:
              </span>
              
              {/* All */}
              <button
                type="button"
                onClick={() => setMemberTypeFilter('ALL')}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold shrink-0 transition-all cursor-pointer flex items-center gap-1 ${
                  memberTypeFilter === 'ALL'
                    ? 'bg-blue-600 text-white'
                    : 'bg-slate-900 text-slate-300 hover:bg-slate-800 border border-slate-800'
                }`}
              >
                <span>All Types</span>
                <span className="text-[10px] opacity-80">({scopeMetrics.totalRecentlyVacated})</span>
              </button>

              {/* Temporary Member View */}
              <button
                type="button"
                onClick={() => setMemberTypeFilter('TEMPORARY')}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold shrink-0 transition-all cursor-pointer flex items-center gap-1.5 ${
                  memberTypeFilter === 'TEMPORARY'
                    ? 'bg-amber-600 text-white shadow-xs'
                    : 'bg-amber-950/30 text-amber-300 hover:bg-amber-950/60 border border-amber-800/50'
                }`}
              >
                <Tag className="w-3 h-3 text-amber-400" />
                <span>Temporary Members</span>
                <span className={`px-1.5 py-0.2 rounded text-[10px] font-black font-mono ${
                  memberTypeFilter === 'TEMPORARY' ? 'bg-amber-800 text-white' : 'bg-amber-900/60 text-amber-200'
                }`}>
                  {scopeMetrics.totalTemporary}
                </span>
              </button>

              {/* Permanent Member View */}
              <button
                type="button"
                onClick={() => setMemberTypeFilter('PERMANENT')}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold shrink-0 transition-all cursor-pointer flex items-center gap-1.5 ${
                  memberTypeFilter === 'PERMANENT'
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'bg-blue-950/30 text-blue-300 hover:bg-blue-950/60 border border-blue-800/50'
                }`}
              >
                <ShieldCheck className="w-3 h-3 text-blue-400" />
                <span>Permanent Members</span>
                <span className={`px-1.5 py-0.2 rounded text-[10px] font-black font-mono ${
                  memberTypeFilter === 'PERMANENT' ? 'bg-blue-800 text-white' : 'bg-blue-900/60 text-blue-200'
                }`}>
                  {scopeMetrics.totalPermanent}
                </span>
              </button>
            </div>

            {/* Sequence Sorting Dropdown */}
            <div className="md:col-span-5 flex items-center gap-2 justify-start md:justify-end">
              <span className="text-[11px] font-black uppercase text-slate-400 shrink-0 flex items-center gap-1">
                <ArrowUpDown className="w-3 h-3 text-blue-400" />
                Sequence:
              </span>
              <div className="relative flex-1 md:max-w-[260px]">
                <select
                  value={sequenceFilter}
                  onChange={(e) => setSequenceFilter(e.target.value as SequenceSortOption)}
                  className="w-full appearance-none bg-slate-900 border border-slate-700 text-slate-200 text-xs font-bold rounded-xl px-3 py-1.5 pr-8 focus:outline-none focus:border-blue-500 cursor-pointer shadow-xs"
                >
                  {SEQUENCE_OPTIONS.map(opt => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label}
                    </option>
                  ))}
                </select>
                <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>
            </div>

          </div>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* TAB 1: DEDICATED MOBILE VIEW (HIGH SPEED ACTION CARDS FOR PHONE USERS)    */}
      {/* ========================================================================= */}
      {activeTab === 'MOBILE_CARDS' && (
        <div className="print:hidden space-y-4">
          
          {/* Quick Stats Grid (Clean Black & Blue Theme) */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div className="p-3.5 rounded-2xl bg-white border border-blue-200 shadow-sm flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-black uppercase tracking-wider text-blue-900">
                  Total Vacant
                </span>
                <Building2 className="w-4 h-4 text-blue-600" />
              </div>
              <div className="mt-2">
                <div className="text-2xl font-black text-slate-900 font-mono">
                  {scopeMetrics.totalVacant}
                </div>
                <div className="text-[11px] text-blue-800 font-medium">
                  Ready for allotment
                </div>
              </div>
            </div>

            <div className="p-3.5 rounded-2xl bg-white border border-blue-200 shadow-sm flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-black uppercase tracking-wider text-blue-900">
                  {expiryTimelineMode === 'EXPIRED' 
                    ? `Expired (≤ ${daysFilter}d)` 
                    : expiryTimelineMode === 'UPCOMING'
                    ? `Expiring (Next ${daysFilter}d)`
                    : `Audited (±${daysFilter}d)`
                  }
                </span>
                <Clock className="w-4 h-4 text-blue-600" />
              </div>
              <div className="mt-2">
                <div className="text-2xl font-black text-slate-900 font-mono">
                  {scopeMetrics.totalRecentlyVacated}
                </div>
                <div className="text-[11px] text-blue-800 font-medium">
                  {expiryTimelineMode === 'EXPIRED' ? 'Follow-up candidates' : expiryTimelineMode === 'UPCOMING' ? 'Advance renewal alerts' : 'Total in audit scope'}
                </div>
              </div>
            </div>

            <div className="p-3.5 rounded-2xl bg-white border border-blue-200 shadow-sm flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-black uppercase tracking-wider text-blue-900">
                  Audited Scope
                </span>
                <Layers className="w-4 h-4 text-blue-600" />
              </div>
              <div className="mt-2">
                <div className="text-2xl font-black text-slate-900 font-mono">
                  {cabinsOverviewData.length}
                </div>
                <div className="text-[11px] text-blue-800 font-medium">
                  {scopeMetrics.scopeTitle}
                </div>
              </div>
            </div>
          </div>

          {/* Mobile Action Section: Recently Vacated / Expired Members */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4">
            <div className="flex items-center justify-between pb-3 mb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <div className="w-2 h-5 bg-blue-700 rounded-full" />
                <h2 className="text-sm font-black uppercase tracking-wide text-slate-900 flex items-center gap-1.5">
                  <User className="w-4 h-4 text-blue-700" />
                  {expiryTimelineMode === 'EXPIRED'
                    ? `Already Expired Members Follow-Up (${mobileFilteredMembers.length})`
                    : expiryTimelineMode === 'UPCOMING'
                    ? `Upcoming Expirations Reminder List (${mobileFilteredMembers.length})`
                    : `All Expired & Expiring Members (${mobileFilteredMembers.length})`
                  }
                </h2>
              </div>
              <span className="text-[11px] text-blue-900 font-bold bg-blue-50 px-2 py-0.5 rounded-md border border-blue-200">
                {expiryTimelineMode === 'UPCOMING' ? `Next ${daysFilter} Days` : `≤ ${daysFilter} Days`}
              </span>
            </div>

            {mobileFilteredMembers.length > 0 ? (
              <div className="space-y-3">
                {vacancyBatch.visibleItems.map((item, idx) => {
                  const memberUser = users.find(u => 
                    (item.userId && u.id === item.userId) || 
                    (item.memberId && u.id === item.memberId) || 
                    (u.phone && item.memberPhone && u.phone.replace(/\D/g, '').slice(-10) === item.memberPhone.replace(/\D/g, '').slice(-10))
                  );
                  const photoUrl = item.photoUrl || memberUser?.photoUrl;

                  return (
                  <div
                    key={item.id || idx}
                    className={`p-3.5 rounded-xl border transition-colors shadow-xs fast-render-card ${
                      item.urgencyStatus === 'EXPIRED'
                        ? 'border-rose-300 bg-rose-50/40 hover:bg-rose-50/70'
                        : item.memberType === 'TEMPORARY'
                        ? 'border-amber-300 bg-amber-50/30 hover:bg-amber-50/50'
                        : 'border-blue-200 bg-blue-50/20 hover:bg-blue-50/40'
                    }`}
                    style={{
                      contentVisibility: 'auto',
                      containIntrinsicSize: '0 140px'
                    }}
                  >
                    {/* Top Row: Seat Badge, Photo, Type Badge, Name & Countdown */}
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        {photoUrl ? (
                          <div
                            onClick={(e) => {
                              e.stopPropagation();
                              openStudentPhotoLightbox({
                                photoUrl,
                                studentName: item.memberName,
                                studentPhone: item.memberPhone,
                                seatNumber: item.seatNumber,
                                cabinId: item.cabinName,
                                user: memberUser || null
                              });
                            }}
                            className="relative shrink-0 cursor-pointer group/avatar"
                            title="Click to view student photo (फोटो देखें)"
                          >
                            <img
                              src={convertGoogleDriveUrlToDirect(photoUrl)}
                              alt={item.memberName}
                              referrerPolicy="no-referrer"
                              className="w-12 h-12 rounded-2xl object-cover shadow-sm border-2 border-blue-400 dark:border-blue-600 transition-transform duration-200 group-hover/avatar:scale-105 active:scale-95"
                            />
                            <div className="absolute -bottom-1 -right-1 p-0.5 rounded-full bg-slate-900 text-white text-[8px] opacity-0 group-hover/avatar:opacity-100 transition-opacity">
                              <Eye className="w-2.5 h-2.5" />
                            </div>
                          </div>
                        ) : null}

                        {item.memberType === 'TEMPORARY' ? (
                          <div className="flex flex-col items-start">
                            {item.isFloatingMembership ? (
                              <>
                                <span className="px-2.5 py-1.5 rounded-lg bg-amber-500 text-slate-950 font-black text-[11px] shadow-xs border border-amber-600 uppercase tracking-tight flex items-center gap-1">
                                  <Zap className="w-3 h-3 text-slate-950" />
                                  No Seat
                                </span>
                                <span className="text-[9px] font-bold text-amber-900 mt-0.5 whitespace-nowrap">
                                  Floating Pass
                                </span>
                              </>
                            ) : (
                              <>
                                <span className="px-2.5 py-1.5 rounded-lg bg-amber-500 text-slate-950 font-mono font-black text-xs shadow-xs border border-amber-600">
                                  #{item.seatNumber}
                                </span>
                                <span className="text-[9px] font-bold text-amber-900 mt-0.5 whitespace-nowrap">
                                  Temp Seat
                                </span>
                              </>
                            )}
                          </div>
                        ) : (
                          <span className="px-2.5 py-1.5 rounded-lg bg-[#0B192C] text-white font-mono font-black text-xs shadow-xs border border-blue-900">
                            #{item.seatNumber}
                          </span>
                        )}
                        <div>
                          <div className="text-sm font-black text-slate-900 flex items-center gap-1.5 flex-wrap">
                            <span>{item.memberName}</span>
                            {/* Member Type Pill */}
                            {item.memberType === 'TEMPORARY' ? (
                              <button
                                type="button"
                                onClick={() => setSelectedPassDetailMember(item)}
                                className="px-2 py-0.5 rounded text-[10px] font-black uppercase bg-amber-100 hover:bg-amber-200 text-amber-950 border border-amber-300 flex items-center gap-1 shadow-2xs transition-colors cursor-pointer"
                                title="Click to view Pass Details"
                              >
                                <Tag className="w-3 h-3 text-amber-700" />
                                {item.passTypeDetail || 'Temporary Pass'}
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setSelectedPassDetailMember(item)}
                                className="px-2 py-0.5 rounded text-[10px] font-black uppercase bg-blue-100 hover:bg-blue-200 text-blue-900 border border-blue-300 flex items-center gap-1 shadow-2xs transition-colors cursor-pointer"
                                title="Click to view Permanent Pass Details"
                              >
                                <ShieldCheck className="w-3 h-3 text-blue-600" />
                                <span>{item.passTypeDetail || 'Permanent Member'}</span>
                              </button>
                            )}
                          </div>
                          <div className="text-[11px] font-bold text-slate-600 flex items-center gap-1 flex-wrap mt-0.5">
                            {item.memberType === 'TEMPORARY' ? (
                              <span className="text-amber-900 font-black flex items-center gap-1">
                                {item.isFloatingMembership ? (
                                  <span>No Cabin (General Roaming Pass)</span>
                                ) : (
                                  <span>{item.cabinName}</span>
                                )}
                              </span>
                            ) : (
                              <span className="text-blue-900 font-black">{item.cabinName}</span>
                            )}
                            <span>•</span>
                            <span>{item.urgencyStatus === 'EXPIRED' ? 'Expired' : 'Expires'}: <strong>{item.vacatedDate}</strong></span>
                            {item.shiftType && (
                              <>
                                <span>•</span>
                                <span className="text-slate-500 font-normal">{item.shiftType}</span>
                              </>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Urgency Badge */}
                      <span className={`px-2 py-0.5 rounded text-[10px] font-black uppercase shrink-0 border ${
                        item.urgencyStatus === 'EXPIRED'
                          ? 'bg-rose-600 text-white border-rose-700'
                          : item.urgencyStatus === 'EXPIRING_TODAY'
                          ? 'bg-rose-100 text-rose-800 border-rose-300'
                          : item.urgencyStatus === 'EXPIRING_SOON'
                          ? 'bg-amber-100 text-amber-900 border-amber-300'
                          : item.memberType === 'TEMPORARY'
                          ? 'bg-amber-100/90 text-amber-900 border-amber-300'
                          : 'bg-blue-100/90 text-blue-900 border-blue-300'
                      }`}>
                        {item.daysAgoText}
                      </span>
                    </div>

                    {/* Temporary Member Guest & Pass Details Strip */}
                    {item.memberType === 'TEMPORARY' && (
                      <div className="mt-2.5 pt-2 border-t border-amber-200/80 space-y-1.5">
                        {item.isGuestOnPermanent && (
                          <div className="p-2 rounded-lg bg-amber-100/70 border border-amber-300 text-[11px] text-amber-950 font-bold flex items-center gap-1.5">
                            <AlertTriangle className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                            <span>Guest on Seat #{item.seatNumber} • Permanent Owner: <u>{item.hostMemberName || 'Registered Member'}</u></span>
                          </div>
                        )}
                        <div className="grid grid-cols-2 gap-2 text-[11px] bg-white/70 p-2 rounded-lg border border-amber-200/60">
                          <div className="flex items-center gap-1 text-slate-700">
                            <Tag className="w-3 h-3 text-amber-600 shrink-0" />
                            <span className="font-semibold truncate">{item.passTypeDetail || 'Daily Pass'}</span>
                          </div>
                          <div className="flex items-center gap-1 text-slate-700">
                            <Clock className="w-3 h-3 text-blue-600 shrink-0" />
                            <span className="truncate">{item.expiryTimeFormatted || '11:00 PM Cutoff'}</span>
                          </div>
                          <div className="flex items-center gap-1 text-slate-700">
                            <IndianRupee className="w-3 h-3 text-emerald-600 shrink-0" />
                            <span className="font-bold text-emerald-800">₹{item.amount || appSettings?.temporarypricet || 250}</span>
                            <span className="text-[10px] text-slate-500">({item.paymentMode || 'CASH'})</span>
                          </div>
                          <div className="flex items-center gap-1 text-slate-700">
                            <Calendar className="w-3 h-3 text-indigo-600 shrink-0" />
                            <span className="truncate">In: {item.checkInTime || 'Today'}</span>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => setSelectedPassDetailMember(item)}
                          className="w-full py-1.5 px-2.5 rounded-lg bg-amber-100/80 hover:bg-amber-200/90 border border-amber-300 text-amber-950 text-[11px] font-black flex items-center justify-center gap-1.5 transition-colors cursor-pointer shadow-2xs"
                        >
                          <Tag className="w-3.5 h-3.5 text-amber-800" />
                          <span>View Temporary Pass Details</span>
                        </button>
                      </div>
                    )}

                    {/* Permanent Member Pass & Seat Details Strip */}
                    {item.memberType === 'PERMANENT' && (
                      <div className="mt-2.5 pt-2 border-t border-blue-200/80 space-y-1.5">
                        <div className="grid grid-cols-2 gap-2 text-[11px] bg-white/80 p-2 rounded-lg border border-blue-200/70 shadow-2xs">
                          <div className="flex items-center gap-1 text-slate-700">
                            <ShieldCheck className="w-3 h-3 text-blue-600 shrink-0" />
                            <span className="font-semibold truncate text-blue-950">{item.passTypeDetail || 'Monthly Pass'}</span>
                          </div>
                          <div className="flex items-center gap-1 text-slate-700">
                            <Armchair className="w-3 h-3 text-indigo-600 shrink-0" />
                            <span className="truncate font-bold text-slate-800">Seat #{item.seatNumber} • {item.cabinName}</span>
                          </div>
                          <div className="flex items-center gap-1 text-slate-700">
                            <IndianRupee className="w-3 h-3 text-emerald-600 shrink-0" />
                            <span className="font-bold text-emerald-800">₹{item.paidAmount !== undefined ? item.paidAmount : (item.amount || 800)}</span>
                            <span className="text-[10px] text-slate-500">({item.paymentMode || 'CASH'})</span>
                            {item.dueAmount && item.dueAmount > 0 ? (
                              <span className="text-[9.5px] font-bold text-rose-600 ml-0.5">Due: ₹{item.dueAmount}</span>
                            ) : null}
                          </div>
                          <div className="flex items-center gap-1 text-slate-700">
                            <Calendar className="w-3 h-3 text-blue-600 shrink-0" />
                            <span className="truncate">Start: {item.checkInTime || item.startDateStr || 'Active Cycle'}</span>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => setSelectedPassDetailMember(item)}
                          className="w-full py-1.5 px-2.5 rounded-lg bg-blue-100/80 hover:bg-blue-200/90 border border-blue-300 text-blue-950 text-[11px] font-black flex items-center justify-center gap-1.5 transition-colors cursor-pointer shadow-2xs"
                        >
                          <ShieldCheck className="w-3.5 h-3.5 text-blue-700" />
                          <span>View Permanent Pass & Seat Details (पास विवरण)</span>
                        </button>
                      </div>
                    )}

                    {/* Phone Number Info & Copy Button */}
                    {item.memberPhone && item.memberPhone !== '-' && (
                      <div className="mt-2.5 pt-2 border-t border-slate-200/80 flex items-center justify-between text-xs text-slate-700">
                        <div className="flex items-center gap-1 font-mono font-bold">
                          <Phone className="w-3 h-3 text-blue-600" />
                          <span>{item.memberPhone}</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard.writeText(item.memberPhone);
                            setCopiedPhone(item.memberPhone);
                            setTimeout(() => setCopiedPhone(null), 2000);
                          }}
                          className="px-2 py-0.5 text-[10.5px] font-bold text-blue-700 hover:text-blue-900 flex items-center gap-1 transition-colors cursor-pointer"
                        >
                          {copiedPhone === item.memberPhone ? (
                            <>
                              <Check className="w-3 h-3 text-emerald-600" />
                              <span className="text-emerald-700 font-bold">Copied!</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3 h-3" />
                              <span>Copy No.</span>
                            </>
                          )}
                        </button>
                      </div>
                    )}

                    {/* Bottom Row: Mobile Direct Action Buttons (min 44px height for mobile accessibility) */}
                    <div className="mt-2.5 pt-2 border-t border-slate-200/80 flex items-center gap-2 flex-wrap">
                      {/* Direct Call Button */}
                      {item.memberPhone && item.memberPhone !== '-' ? (
                        <>
                          <a
                            href={`tel:${item.memberPhone.replace(/\s+/g, '')}`}
                            className="flex-1 min-h-[44px] py-2 px-3 rounded-xl bg-[#0B192C] hover:bg-[#1E3A8A] text-white text-xs font-black uppercase tracking-wider flex items-center justify-center gap-1.5 transition-colors active:scale-95 shadow-xs"
                          >
                            <Phone className="w-4 h-4 text-blue-300" />
                            <span>Call</span>
                          </a>

                          <button
                            type="button"
                            onClick={() => setWhatsAppModalMember(item)}
                            className="flex-1 min-h-[44px] py-2 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black uppercase tracking-wider flex items-center justify-center gap-1.5 transition-colors active:scale-95 shadow-xs cursor-pointer"
                          >
                            <MessageSquare className="w-4 h-4 text-white" />
                            <span>WhatsApp</span>
                          </button>
                        </>
                      ) : (
                        <div className="flex-1 text-[11px] text-slate-400 italic py-2">
                          No phone number logged
                        </div>
                      )}

                      {/* Pass Details Inspector Button for Temporary Members */}
                      {item.memberType === 'TEMPORARY' && (
                        <button
                          type="button"
                          onClick={() => setSelectedPassDetailMember(item)}
                          className="min-h-[44px] py-2 px-3 rounded-xl bg-amber-400 hover:bg-amber-500 text-slate-950 text-xs font-black uppercase tracking-wider flex items-center justify-center gap-1 transition-colors active:scale-95 shadow-xs cursor-pointer"
                          title="View Temporary Pass Details & Validity Breakdown"
                        >
                          <Tag className="w-3.5 h-3.5 text-slate-950" />
                          <span>Pass Details</span>
                        </button>
                      )}

                      {/* Renew Membership Button - Opens renewal for THIS specific member */}
                      <button
                        type="button"
                        onClick={() => handleRenewMember(item)}
                        className="min-h-[44px] py-2 px-3.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black uppercase tracking-wider flex items-center justify-center gap-1.5 transition-all active:scale-95 shadow-xs cursor-pointer"
                        title={`Renew Membership for ${item.memberName} (मेम्बरशिप रिन्यू करें)`}
                      >
                        <RefreshCw className="w-3.5 h-3.5 text-white" />
                        <span>Renew Membership</span>
                      </button>
                    </div>
                  </div>
                );
              })}
              <LoadNextBatchBar
                shownCount={vacancyBatch.shownCount}
                totalCount={vacancyBatch.totalCount}
                remainingCount={vacancyBatch.remainingCount}
                nextBatchSize={vacancyBatch.nextBatchSize}
                hasMore={vacancyBatch.hasMore}
                isSearchBypassActive={vacancyBatch.isSearchBypassActive}
                canCollapse={vacancyBatch.canCollapse}
                batchSize={vacancyBatch.batchSize}
                itemLabel="members"
                theme={theme}
                isDark={false}
                onLoadNext={vacancyBatch.loadNextBatch}
                onCollapse={vacancyBatch.resetToInitial}
              />
            </div>
          ) : (
              <div className="py-8 text-center text-xs text-slate-400 font-medium">
                No matching {memberTypeFilter !== 'ALL' ? memberTypeFilter.toLowerCase() : ''} members found for {scopeMetrics.scopeTitle} within {daysFilter} days.
              </div>
            )}
          </div>

          {/* Mobile Cabin Seat Grids (With Vivid Expired Seat Highlighting) */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4">
            <div className="flex items-center justify-between pb-3 mb-3 border-b border-slate-100 flex-wrap gap-2">
              <div className="flex items-center gap-2">
                <div className="w-2 h-5 bg-rose-600 rounded-full" />
                <h2 className="text-sm font-black uppercase tracking-wide text-slate-900 flex items-center gap-1.5">
                  <Building2 className="w-4 h-4 text-blue-700" />
                  Vacant &amp; Expired Seat Matrix by Cabin
                </h2>
              </div>
              <div className="flex items-center gap-3 text-[11px] font-bold text-slate-600">
                <span className="flex items-center gap-1.5">
                  <span className="w-3 h-3 rounded bg-white border border-emerald-400 inline-block" />
                  <span>Vacant</span>
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-3 h-3 rounded bg-rose-600 border border-rose-700 inline-block" />
                  <span className="text-rose-700 font-black">Expired Highlight</span>
                </span>
              </div>
            </div>

            <div className="space-y-4">
              {cabinsOverviewData.map(cabin => (
                <div key={cabin.cabinId} className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70">
                  <div className="flex items-center justify-between pb-2 mb-2.5 border-b border-slate-200 flex-wrap gap-2">
                    <div className="font-black text-xs text-slate-900 flex items-center gap-1.5">
                      <Building2 className="w-3.5 h-3.5 text-blue-700" />
                      <span>{cabin.cabinName}</span>
                    </div>
                    <div className="flex items-center gap-2 text-[11px] font-bold tabular-nums">
                      {cabin.expiredCount > 0 && (
                        <span className="text-white bg-rose-600 px-2 py-0.5 rounded-md font-black">
                          {cabin.expiredCount} Expired
                        </span>
                      )}
                      <span className="text-blue-900 bg-blue-100/80 border border-blue-200 px-2 py-0.5 rounded-md font-black">
                        {cabin.vacantCount} Vacant / {cabin.totalSeats} Total
                      </span>
                    </div>
                  </div>

                  {cabin.matrixSeats.length > 0 ? (
                    <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                      {cabin.matrixSeats.map(s => {
                        const isExpiredSeat = recentlyExpiredSeatIds.has(s.id) || (Boolean(s.seatNumber) && recentlyExpiredSeatIds.has(s.seatNumber));
                        const isOverdueBooked = isExpiredSeat && s.status !== SeatStatus.ACTIVE;
                        return (
                          <button
                            key={s.id}
                            type="button"
                            onClick={() => onOpenAdmission && onOpenAdmission(s)}
                            className={`min-h-[48px] p-2 rounded-xl text-center text-xs font-mono font-black border transition-all cursor-pointer flex flex-col items-center justify-center gap-0.5 active:scale-95 tabular-nums ${
                              isExpiredSeat
                                ? 'bg-rose-600 text-white border-rose-700 shadow-sm ring-2 ring-rose-300/80 hover:bg-rose-700'
                                : 'bg-white text-slate-900 border-emerald-200 hover:border-emerald-500 hover:bg-emerald-50/60'
                            }`}
                            title={isExpiredSeat ? `Seat #${s.seatNumber} — Expired (${isOverdueBooked ? 'Overdue' : 'Vacated'})` : `Seat #${s.seatNumber} — Tap to Allot`}
                          >
                            <span className="text-xs font-black">#{s.seatNumber}</span>
                            <span className={`text-[9.5px] font-bold uppercase tracking-tight ${isExpiredSeat ? 'text-rose-100' : 'text-emerald-700'}`}>
                              {isExpiredSeat ? (isOverdueBooked ? 'Overdue' : 'Expired') : 'Vacant'}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="text-center py-3 text-xs text-slate-500 font-medium italic">
                      All seats in {cabin.cabinName} are actively occupied (0 vacant, 0 expired).
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 2 & PRINTABLE CONTAINER: OFFICIAL EXECUTIVE BLACK & BLUE PDF REPORT   */}
      {/* ========================================================================= */}
      <div 
        className={`${activeTab === 'DOCUMENT' ? 'block' : 'hidden print:block'}`}
        style={{
          contentVisibility: activeTab === 'DOCUMENT' ? 'visible' : 'hidden'
        }}
      >
        
        {/* On-screen Executive Document Toolbar */}
        <div className="print:hidden mb-3 p-3.5 rounded-2xl bg-white border border-blue-200 shadow-sm flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-200 flex items-center justify-center text-blue-700 shrink-0">
              <FileText className="w-5 h-5" />
            </div>
            <div>
              <div className="text-xs font-black text-slate-900 uppercase tracking-wide flex items-center gap-2">
                <span>Executive Black & Blue Print Document</span>
                <span className="px-2 py-0.5 rounded text-[9.5px] font-black uppercase bg-blue-100 text-blue-800 border border-blue-300">
                  A4 Print Ready
                </span>
              </div>
              <p className="text-[11px] text-slate-500 font-medium">
                Official layout with auto-pagination, crisp typography, and audit verification stamp.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto">
            <button
              type="button"
              onClick={handlePrint}
              disabled={isPrinting}
              className="flex-1 sm:flex-none min-h-[44px] px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-black uppercase tracking-wider flex items-center justify-center gap-2 shadow-sm cursor-pointer transition-all active:scale-95 disabled:opacity-50"
            >
              {isPrinting ? (
                <RefreshCw className="w-3.5 h-3.5 animate-spin text-white" />
              ) : (
                <Printer className="w-3.5 h-3.5 text-white" />
              )}
              <span>{isPrinting ? 'Printing...' : 'Direct Print'}</span>
            </button>
          </div>
        </div>

        {/* Scrollable container on mobile so the A4 proportion never distorts */}
        <div className="overflow-x-auto pb-4">
          <div 
            ref={reportRef}
            id="official-vacancy-report-pdf"
            data-theme="light"
            className="bg-white text-slate-900 shadow-2xl rounded-2xl p-6 sm:p-8 min-w-[780px] max-w-[850px] mx-auto border border-blue-200 print:border-0 print:shadow-none print:p-0 print:m-0 print:max-w-none print:w-full print:min-w-0"
            style={{ 
              fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
              backgroundColor: '#ffffff',
              color: '#0F172A',
              colorScheme: 'light'
            }}
          >
            {/* 1. EXECUTIVE REPORT HEADER BANNER (PROFESSIONAL NAVY & BLUE) */}
            <div 
              className="rounded-2xl p-6 mb-6 text-white flex items-center justify-between gap-4 print-avoid-break"
              style={{ 
                backgroundColor: '#0B192C',
                borderBottom: '3px solid #2563EB',
                pageBreakInside: 'avoid'
              }}
            >
              {/* Left Title & Emblem */}
              <div className="flex items-center gap-4">
                <div 
                  className="w-12 h-12 rounded-xl flex items-center justify-center shrink-0"
                  style={{ backgroundColor: '#1E3A8A', border: '1px solid #3B82F6' }}
                >
                  <Building2 className="w-6 h-6 text-blue-300" />
                </div>
                <div>
                  <h1 
                    className="text-xl font-black tracking-wider uppercase font-mono"
                    style={{ color: '#FFFFFF' }}
                  >
                    {appSettings?.app_name ? appSettings.app_name.toUpperCase() : 'SUPER 100 SEATS MANAGEMENT'}
                  </h1>
                  <p 
                    className="text-xs font-bold mt-1"
                    style={{ color: '#93C5FD' }}
                  >
                    Daily Audit, Vacancy & Fee Renewal Report — {scopeMetrics.scopeTitle}
                  </p>
                </div>
              </div>

              {/* Right Meta Info */}
              <div className="text-right flex flex-col items-end gap-1">
                <div className="text-xs font-medium" style={{ color: '#E2E8F0' }}>
                  <span style={{ color: '#94A3B8' }}>Scope:</span> <strong style={{ color: '#FFFFFF' }}>{scopeMetrics.scopeTitle}</strong>
                </div>
                <div className="text-xs font-medium" style={{ color: '#E2E8F0' }}>
                  <span style={{ color: '#94A3B8' }}>Audit Date:</span> <strong style={{ color: '#FFFFFF' }}>{currentDateFormatted}</strong>
                </div>
                <div className="text-xs font-medium" style={{ color: '#E2E8F0' }}>
                  <span style={{ color: '#94A3B8' }}>Console:</span> <strong style={{ color: '#FFFFFF' }}>{currentUser?.name || 'Authorized Admin'}</strong>
                </div>
                <div className="mt-1">
                  <span 
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-black uppercase tracking-wider"
                    style={{ 
                      backgroundColor: 'rgba(37, 99, 235, 0.25)', 
                      color: '#93C5FD',
                      border: '1px solid #3B82F6'
                    }}
                  >
                    <ShieldCheck className="w-3 h-3" />
                    CERTIFIED OFFICIAL AUDIT
                  </span>
                </div>
              </div>
            </div>

            {/* 2. TOP SUMMARY 3 KPI CARDS (STRICT BLACK & BLUE COLOR SCHEME) */}
            <div className="grid grid-cols-3 gap-3.5 mb-7 print-avoid-break" style={{ pageBreakInside: 'avoid' }}>
              
              {/* Card 1: Total Vacant */}
              <div 
                className="p-4 rounded-xl flex flex-col justify-between"
                style={{ 
                  backgroundColor: '#F8FAFC', 
                  border: '1px solid #BFDBFE' 
                }}
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span 
                      className="text-[10px] font-black uppercase tracking-wider"
                      style={{ color: '#1E40AF' }}
                    >
                      TOTAL VACANT SEATS
                    </span>
                    <Building2 className="w-3.5 h-3.5" style={{ color: '#2563EB' }} />
                  </div>
                  <div 
                    className="text-2xl font-black font-mono mt-1.5"
                    style={{ color: '#0F172A' }}
                  >
                    {scopeMetrics.totalVacant} Seats
                  </div>
                </div>
                <span 
                  className="text-[11px] font-semibold mt-1"
                  style={{ color: '#2563EB' }}
                >
                  {selectedCabin === 'ALL' ? 'All audited sectors' : 'Ready for admission'}
                </span>
              </div>

              {/* Card 2: Audited Scope */}
              <div 
                className="p-4 rounded-xl flex flex-col justify-between"
                style={{ 
                  backgroundColor: '#F8FAFC', 
                  border: '1px solid #BFDBFE' 
                }}
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span 
                      className="text-[10px] font-black uppercase tracking-wider"
                      style={{ color: '#1E40AF' }}
                    >
                      AUDITED SCOPE
                    </span>
                    <Layers className="w-3.5 h-3.5" style={{ color: '#2563EB' }} />
                  </div>
                  <div 
                    className="text-2xl font-black font-mono mt-1.5"
                    style={{ color: '#0F172A' }}
                  >
                    {selectedCabin === 'ALL' ? `${cabinsOverviewData.length} Sectors` : scopeMetrics.scopeTitle}
                  </div>
                </div>
                <span 
                  className="text-[11px] font-semibold mt-1"
                  style={{ color: '#2563EB' }}
                >
                  {selectedCabin === 'ALL' ? 'Cabin A, B, C, D' : 'Sector-specific'}
                </span>
              </div>

              {/* Card 3: Recently Vacated (<= 10 Days) */}
              <div 
                className="p-4 rounded-xl flex flex-col justify-between"
                style={{ 
                  backgroundColor: '#F0F7FF', 
                  border: '1px solid #93C5FD' 
                }}
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span 
                      className="text-[10px] font-black uppercase tracking-wider"
                      style={{ color: '#1E40AF' }}
                    >
                      EXPIRED (≤ {daysFilter} DAYS)
                    </span>
                    <Clock className="w-3.5 h-3.5" style={{ color: '#1D4ED8' }} />
                  </div>
                  <div 
                    className="text-2xl font-black font-mono mt-1.5"
                    style={{ color: '#0F172A' }}
                  >
                    {scopeMetrics.totalRecentlyVacated} Seats
                  </div>
                </div>
                <span 
                  className="text-[11px] font-semibold mt-1"
                  style={{ color: '#1D4ED8' }}
                >
                  Follow-up candidates
                </span>
              </div>
            </div>

            {/* 3. SECTION 1: VACANT SEATS OVERVIEW (KHALI SEATS OVERVIEW) */}
            <div className="mb-7" style={{ pageBreakInside: 'avoid' }}>
              
              {/* Section Header with Blue Accent & Icon */}
              <div 
                className="flex items-center justify-between pb-2 mb-3"
                style={{ borderBottom: '2px solid #DBEAFE' }}
              >
                <div className="flex items-center gap-2">
                  <div 
                    className="w-2 h-5 rounded-full"
                    style={{ backgroundColor: '#1D4ED8' }}
                  />
                  <h2 
                    className="text-sm font-black uppercase tracking-wider font-mono flex items-center gap-1.5"
                    style={{ color: '#0F172A' }}
                  >
                    <Layers className="w-4 h-4" style={{ color: '#1D4ED8' }} />
                    1. VACANT SEATS OVERVIEW {selectedCabin === 'ALL' ? '— ALL CABINS' : `— ${scopeMetrics.scopeTitle.toUpperCase()}`} ({scopeMetrics.totalVacant} VACANCIES)
                  </h2>
                </div>

                {/* Black & Blue Legend */}
                <div className="flex items-center gap-4 text-xs font-bold" style={{ color: '#334155' }}>
                  <div className="flex items-center gap-1.5">
                    <span 
                      className="w-3.5 h-3.5 rounded inline-block" 
                      style={{ backgroundColor: '#FFFFFF', border: '1px solid #93C5FD' }} 
                    />
                    <span style={{ color: '#0F172A' }}>Regular Vacant</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span 
                      className="w-3.5 h-3.5 rounded inline-block" 
                      style={{ backgroundColor: '#DC2626', border: '1px solid #991B1B' }} 
                    />
                    <span style={{ color: '#B91C1C' }}>Expired Seat Highlight (≤ {daysFilter}d)</span>
                  </div>
                </div>
              </div>

              {/* Cabins Grid */}
              <div className={`grid gap-4 ${selectedCabin === 'ALL' ? 'grid-cols-2' : 'grid-cols-1'}`}>
                {cabinsOverviewData.map(cabin => {
                  const isFull = cabin.vacantCount === 0 && cabin.expiredCount === 0;

                  return (
                    <div 
                      key={cabin.cabinId} 
                      className="rounded-xl p-3.5"
                      style={{ 
                        backgroundColor: '#FFFFFF', 
                        border: '1px solid #E2E8F0' 
                      }}
                    >
                      {/* Cabin Sub-header */}
                      <div 
                        className="flex items-center justify-between pb-2 mb-2.5"
                        style={{ borderBottom: '1px solid #F1F5F9' }}
                      >
                        <span 
                          className="text-xs font-black uppercase tracking-wider font-mono flex items-center gap-1"
                          style={{ color: '#0F172A' }}
                        >
                          <Building2 className="w-3.5 h-3.5" style={{ color: '#2563EB' }} />
                          {cabin.cabinName} — {cabin.vacantCount} Vacant{cabin.expiredCount > 0 ? ` · ${cabin.expiredCount} Expired` : ''}
                        </span>
                        <span 
                          className="px-2 py-0.5 rounded text-[10px] font-black uppercase tracking-wider"
                          style={{ 
                            backgroundColor: cabin.expiredCount > 0 ? '#FEF2F2' : isFull ? '#F1F5F9' : '#EFF6FF', 
                            color: cabin.expiredCount > 0 ? '#B91C1C' : isFull ? '#64748B' : '#1E40AF',
                            border: `1px solid ${cabin.expiredCount > 0 ? '#FCA5A5' : isFull ? '#CBD5E1' : '#BFDBFE'}`
                          }}
                        >
                          {cabin.expiredCount > 0 ? `${cabin.expiredCount} EXPIRED` : isFull ? 'FULLY OCCUPIED' : 'READY FOR ALLOTMENT'}
                        </span>
                      </div>

                      {/* Vacant & Expired Highlighted Seat Chips */}
                      {cabin.matrixSeats.length > 0 ? (
                        <div className="flex flex-wrap gap-1.5 mb-2.5">
                          {cabin.matrixSeats.map(s => {
                            const isExpiredRecently = recentlyExpiredSeatIds.has(s.id) || (Boolean(s.seatNumber) && recentlyExpiredSeatIds.has(s.seatNumber));

                            return (
                              <div
                                key={s.id}
                                className="min-w-[46px] py-1 px-2 rounded text-center text-[11px] font-mono font-bold"
                                style={{
                                  backgroundColor: isExpiredRecently ? '#DC2626' : '#F8FAFC',
                                  color: isExpiredRecently ? '#FFFFFF' : '#0F172A',
                                  border: `1.5px solid ${isExpiredRecently ? '#991B1B' : '#BFDBFE'}`
                                }}
                              >
                                #{s.seatNumber}{isExpiredRecently ? ' · EXP' : ''}
                              </div>
                            );
                          })}
                        </div>
                      ) : (
                        <div 
                          className="py-4 text-center text-xs font-medium italic"
                          style={{ color: '#94A3B8' }}
                        >
                          All seats in {cabin.cabinName} are actively occupied. 0 vacancies.
                        </div>
                      )}

                      {/* Cabin bottom text */}
                      <div className="text-[10px] italic" style={{ color: '#64748B' }}>
                        All {cabin.vacantCount} seats inspected and verified for immediate registration.
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* 4. SECTION 2: RECENTLY VACATED SEATS & EX-MEMBER DETAILS (STRICT BLACK & BLUE TABLES) */}
            <div className="mb-7">
              
              {/* Section Header */}
              <div 
                className="pb-2 mb-3 print-avoid-break"
                style={{ borderBottom: '2px solid #DBEAFE', pageBreakInside: 'avoid', breakInside: 'avoid' }}
              >
                <div className="flex items-center gap-2">
                  <div 
                    className="w-2 h-5 rounded-full"
                    style={{ backgroundColor: '#1D4ED8' }}
                  />
                  <h2 
                    className="text-sm font-black uppercase tracking-wider font-mono flex items-center gap-1.5"
                    style={{ color: '#0F172A' }}
                  >
                    <User className="w-4 h-4" style={{ color: '#1D4ED8' }} />
                    {expiryTimelineMode === 'EXPIRED'
                      ? `2. RECENTLY EXPIRED SEATS & EX-MEMBER DETAILS (≤ ${daysFilter} DAYS)`
                      : expiryTimelineMode === 'UPCOMING'
                      ? `2. UPCOMING EXPIRATIONS & ADVANCE NOTICE (NEXT ${daysFilter} DAYS)`
                      : `2. EXPIRED & UPCOMING EXPIRATIONS AUDIT (±${daysFilter} DAYS)`}
                  </h2>
                </div>
                <p className="text-[10.5px] mt-1 font-medium leading-relaxed" style={{ color: '#475569' }}>
                  {expiryTimelineMode === 'EXPIRED'
                    ? `Chronologically arranged records of members whose membership expired within the last ${daysFilter} days. Complete contact numbers provided for immediate re-allotment or fee recovery follow-up. Members with renewed or active memberships are strictly excluded.`
                    : expiryTimelineMode === 'UPCOMING'
                    ? `Members whose membership or temporary pass will expire in the next ${daysFilter} days. Complete contact numbers provided for proactive renewal reminder calls.`
                    : `Comprehensive audit records of members expired in the last ${daysFilter} days or expiring in the next ${daysFilter} days.`}
                </p>
              </div>

              {/* Date Groups & Tables */}
              {groupedVacatedByDate.length > 0 ? (
                <div className="space-y-3.5">
                  {groupedVacatedByDate.map((group, gIdx) => (
                    <div 
                      key={gIdx} 
                      className="rounded-xl overflow-hidden shadow-xs print-avoid-break"
                      style={{ border: '1px solid #BFDBFE', pageBreakInside: 'avoid', breakInside: 'avoid' }}
                    >
                      {/* Date Ribbon in Executive Blue */}
                      <div 
                        className="px-3.5 py-1.5 text-xs font-black uppercase tracking-wider font-mono flex items-center justify-between"
                        style={{ 
                          backgroundColor: '#EFF6FF', 
                          color: '#1E40AF',
                          borderBottom: '1px solid #BFDBFE'
                        }}
                      >
                        <span className="flex items-center gap-1.5">
                          <Calendar className="w-3.5 h-3.5 text-blue-600" />
                          EXPIRY / VACATED DATE: {group.dateHeader} {group.daysAgoLabel}
                        </span>
                        <span>{group.items.length} SEAT{group.items.length !== 1 ? 'S' : ''}</span>
                      </div>

                      {/* Group Table */}
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr style={{ backgroundColor: '#0B192C', color: '#FFFFFF' }}>
                            <th className="py-2.5 px-3.5 font-black tracking-wider uppercase text-[10.5px] w-24">SEAT NO.</th>
                            <th className="py-2.5 px-3.5 font-black tracking-wider uppercase text-[10.5px] w-28">MEMBERSHIP</th>
                            <th className="py-2.5 px-3.5 font-black tracking-wider uppercase text-[10.5px] w-36">EXPIRY / VACATED</th>
                            <th className="py-2.5 px-3.5 font-black tracking-wider uppercase text-[10.5px]">EX-MEMBER NAME</th>
                            <th className="py-2.5 px-3.5 font-black tracking-wider uppercase text-[10.5px] w-52">CONTACT NUMBER</th>
                            <th className="py-2.5 px-3.5 font-black tracking-wider uppercase text-[10.5px] w-40">AUDIT STATUS</th>
                          </tr>
                        </thead>
                        <tbody>
                          {group.items.map((item, idx) => {
                            const memberUser = users.find(u => 
                              (item.userId && u.id === item.userId) || 
                              (item.memberId && u.id === item.memberId) || 
                              (u.phone && item.memberPhone && u.phone.replace(/\D/g, '').slice(-10) === item.memberPhone.replace(/\D/g, '').slice(-10))
                            );
                            const photoUrl = item.photoUrl || memberUser?.photoUrl;
                            return (
                            <tr 
                              key={idx}
                              className="print-table-row"
                              style={{ 
                                backgroundColor: idx % 2 === 0 ? '#FFFFFF' : '#F8FAFC',
                                borderBottom: '1px solid #E2E8F0',
                                pageBreakInside: 'avoid',
                                breakInside: 'avoid'
                              }}
                            >
                              <td 
                                className="py-2.5 px-3.5 font-mono font-black text-xs"
                                style={{ color: '#0F172A' }}
                              >
                                {item.memberType === 'TEMPORARY' ? (
                                  <div>
                                    {item.isFloatingMembership ? (
                                      <>
                                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-100 text-amber-950 border border-amber-300 text-[10px] font-black uppercase">
                                          <Zap className="w-2.5 h-2.5 text-amber-700" />
                                          NO SEAT
                                        </span>
                                        <div className="text-[9.5px] font-semibold text-amber-900 mt-0.5">Floating (No Cabin)</div>
                                      </>
                                    ) : (
                                      <>
                                        <div className="font-mono font-black text-amber-950">#{item.seatNumber}</div>
                                        <div className="text-[9.5px] font-semibold text-amber-900 mt-0.5">{item.cabinName} (Temp)</div>
                                      </>
                                    )}
                                  </div>
                                ) : (
                                  <div>
                                    <div>#{item.seatNumber}</div>
                                    <div className="text-[10px] font-medium text-slate-500">{item.cabinName}</div>
                                  </div>
                                )}
                              </td>
                              <td className="py-2.5 px-3.5 whitespace-nowrap">
                                {item.memberType === 'TEMPORARY' ? (
                                  <div>
                                    <span 
                                      className="inline-block px-2 py-0.5 rounded text-[9.5px] font-black uppercase tracking-wider"
                                      style={{ 
                                        backgroundColor: '#FEF3C7', 
                                        color: '#92400E',
                                        border: '1px solid #FCD34D'
                                      }}
                                    >
                                      TEMPORARY
                                    </span>
                                    <div className="text-[10px] font-bold text-amber-950 mt-0.5 max-w-[130px] truncate" title={item.passTypeDetail}>
                                      {item.passTypeDetail || 'Temporary Pass'}
                                    </div>
                                    <div className="text-[9.5px] text-slate-500 font-medium">
                                      ₹{item.amount || appSettings?.temporarypricet || 250} • {item.shiftType || 'General'}
                                    </div>
                                  </div>
                                ) : (
                                  <div>
                                    <span 
                                      className="inline-block px-2 py-0.5 rounded text-[9.5px] font-black uppercase tracking-wider"
                                      style={{ 
                                        backgroundColor: '#EFF6FF', 
                                        color: '#1E40AF',
                                        border: '1px solid #BFDBFE'
                                      }}
                                    >
                                      PERMANENT
                                    </span>
                                    <div className="text-[10px] font-bold text-blue-950 mt-0.5 max-w-[130px] truncate" title={item.passTypeDetail}>
                                      {item.passTypeDetail || 'Monthly Pass'}
                                    </div>
                                    <div className="text-[9.5px] text-slate-500 font-medium">
                                      ₹{item.paidAmount !== undefined ? item.paidAmount : (item.amount || 800)} • {item.shiftDetail || item.shiftType || 'Full Day'}
                                    </div>
                                  </div>
                                )}
                              </td>
                              <td 
                                className="py-2.5 px-3.5 font-medium text-xs whitespace-nowrap"
                                style={{ color: '#334155' }}
                              >
                                <div>{item.vacatedDate} <span style={{ color: '#64748B' }}>({item.daysAgoText})</span></div>
                                {item.memberType === 'TEMPORARY' && item.expiryTimeFormatted && (
                                  <div className="text-[9.5px] font-mono text-slate-500 mt-0.5">
                                    Cutoff: {item.expiryTimeFormatted}
                                  </div>
                                )}
                              </td>
                              <td 
                                className="py-2.5 px-3.5 font-bold text-xs"
                                style={{ color: '#0F172A' }}
                              >
                                <div className="flex items-center gap-3">
                                  {photoUrl ? (
                                    <div className="relative shrink-0 group">
                                      <img
                                        src={convertGoogleDriveUrlToDirect(photoUrl)}
                                        alt={item.memberName}
                                        className="w-12 h-15 sm:w-14 sm:h-17 rounded-md object-cover border-2 border-blue-800 shadow-md shrink-0 bg-white print:w-11 print:h-14 print:rounded-xs print:border print:shadow-none"
                                        referrerPolicy="no-referrer"
                                      />
                                      <span className="hidden sm:block absolute -bottom-1 left-1/2 -translate-x-1/2 bg-blue-900 text-[8px] text-white px-1 py-0.2 rounded font-mono font-bold uppercase print:hidden">
                                        PHOTO
                                      </span>
                                    </div>
                                  ) : (
                                    <div 
                                      className="w-12 h-15 sm:w-14 sm:h-17 rounded-md flex flex-col items-center justify-center shrink-0 border-2 border-slate-300 bg-slate-100 text-slate-700 shadow-xs print:w-11 print:h-14 print:rounded-xs print:border"
                                    >
                                      <span className="font-black text-sm">{String(item.memberName || '?').charAt(0).toUpperCase()}</span>
                                      <span className="text-[7.5px] uppercase font-bold text-slate-500 mt-0.5">PHOTO</span>
                                    </div>
                                  )}
                                  <div className="min-w-0">
                                    <div className="font-bold text-xs sm:text-sm leading-tight text-slate-900">{item.memberName}</div>
                                    {item.isGuestOnPermanent && (
                                      <div className="text-[9.5px] font-semibold text-amber-900 flex items-center gap-1 mt-0.5">
                                        <span>⚠️ Guest slot (Perm: {item.hostMemberName || 'Active Member'})</span>
                                      </div>
                                    )}
                                    {item.checkInTime && (
                                      <div className="text-[9.5px] font-normal text-slate-500 mt-0.5">
                                        Start: {item.checkInTime}
                                      </div>
                                    )}

                                  </div>
                                </div>
                              </td>
                              <td 
                                className="py-2.5 px-3.5 font-mono font-bold text-xs"
                                style={{ color: '#1E40AF' }}
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <div className="flex items-center gap-1.5 whitespace-nowrap">
                                    <Phone className="w-3 h-3 text-blue-600" />
                                    <span>{item.memberPhone}</span>
                                  </div>
                                  <div className="print:hidden export-hide flex items-center gap-1">
                                    <button
                                      type="button"
                                      onClick={() => setSelectedPassDetailMember(item)}
                                      className={`p-1 rounded transition-colors cursor-pointer ${
                                        item.memberType === 'PERMANENT'
                                          ? 'bg-blue-50 hover:bg-blue-100 text-blue-800'
                                          : 'bg-amber-50 hover:bg-amber-100 text-amber-800'
                                      }`}
                                      title={item.memberType === 'PERMANENT' ? "View Permanent Pass Details" : "View Temporary Pass Details"}
                                    >
                                      {item.memberType === 'PERMANENT' ? (
                                        <ShieldCheck className="w-3 h-3" />
                                      ) : (
                                        <Tag className="w-3 h-3" />
                                      )}
                                    </button>
                                    <a
                                      href={`tel:${item.memberPhone}`}
                                      className="p-1 rounded bg-blue-50 hover:bg-blue-100 text-blue-700 transition-colors cursor-pointer"
                                      title="Call Ex-Member"
                                    >
                                      <Phone className="w-3 h-3" />
                                    </a>
                                    <button
                                      type="button"
                                      onClick={() => setWhatsAppModalMember(item)}
                                      className="p-1 rounded bg-emerald-50 hover:bg-emerald-100 text-emerald-700 transition-colors cursor-pointer"
                                      title="Open WhatsApp Reminder Modal"
                                    >
                                      <MessageSquare className="w-3 h-3" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleRenewMember(item)}
                                      className="p-1 rounded bg-indigo-50 hover:bg-indigo-100 text-indigo-700 transition-colors cursor-pointer"
                                      title={`Renew Membership for ${item.memberName}`}
                                    >
                                      <RefreshCw className="w-3 h-3" />
                                    </button>
                                  </div>
                                </div>
                              </td>
                              <td className="py-2.5 px-3.5 whitespace-nowrap">
                                <span 
                                  className="inline-block px-2.5 py-1 rounded text-[10px] font-black uppercase tracking-wider"
                                  style={{ 
                                    backgroundColor: item.urgencyStatus === 'EXPIRING_TODAY' ? '#FFE4E6' : '#EFF6FF', 
                                    color: item.urgencyStatus === 'EXPIRING_TODAY' ? '#9F1239' : '#1E40AF',
                                    border: `1px solid ${item.urgencyStatus === 'EXPIRING_TODAY' ? '#FDA4AF' : '#93C5FD'}`
                                  }}
                                >
                                  {item.statusText}
                                </span>
                              </td>
                            </tr>
                          );
                          })}
                        </tbody>
                      </table>
                    </div>
                  ))}
                </div>
              ) : (
                <div 
                  className="p-6 text-center rounded-xl text-xs font-medium print-avoid-break"
                  style={{ 
                    border: '1px dashed #CBD5E1', 
                    backgroundColor: '#F8FAFC', 
                    color: '#64748B',
                    pageBreakInside: 'avoid',
                    breakInside: 'avoid'
                  }}
                >
                  No recently expired or vacated seats recorded within the last {daysFilter} days for {scopeMetrics.scopeTitle}. All active/renewed members are verified and filtered out.
                </div>
              )}
            </div>

            {/* 5. SECTION 3: OPERATING INSTRUCTIONS & ADMINISTRATIVE SIGN-OFF */}
            <div 
              className="mt-8 pt-5 flex items-center justify-between gap-6 print-avoid-break"
              style={{ 
                borderTop: '2px solid #E2E8F0',
                pageBreakInside: 'avoid',
                breakInside: 'avoid'
              }}
            >
              {/* Operating Instructions */}
              <div 
                className="p-4 rounded-xl max-w-xl text-xs space-y-1.5"
                style={{ 
                  backgroundColor: '#F8FAFC', 
                  border: '1px solid #BFDBFE',
                  color: '#334155'
                }}
              >
                <div 
                  className="font-black uppercase tracking-wider text-[11px] mb-1 flex items-center gap-1.5"
                  style={{ color: '#0F172A' }}
                >
                  <Award className="w-3.5 h-3.5 text-blue-600" />
                  Administrative Operating Directives:
                </div>
                <div className="flex items-start gap-1.5 text-[11px]">
                  <span style={{ color: '#2563EB', fontWeight: 'bold' }}>•</span>
                  <span>Contact candidates listed under Recently Vacated for immediate renewal or new allotment.</span>
                </div>
                <div className="flex items-start gap-1.5 text-[11px]">
                  <span style={{ color: '#2563EB', fontWeight: 'bold' }}>•</span>
                  <span>Upon fee receipt, issue digital receipt & update member record in management console.</span>
                </div>
              </div>

              {/* Certified Signature Box */}
              <div className="text-right flex flex-col items-end">
                <div 
                  className="text-2xl italic pb-1 select-none"
                  style={{ 
                    fontFamily: "'Brush Script MT', 'Dancing Script', 'Caveat', cursive",
                    color: '#0F172A'
                  }}
                >
                  {currentUser?.name || appSettings?.app_name || 'Authorized Admin'}
                </div>
                <div 
                  className="w-48 h-0.5 my-1"
                  style={{ backgroundColor: '#0B192C' }}
                />
                <div 
                  className="text-xs font-black uppercase tracking-wider font-mono"
                  style={{ color: '#0F172A' }}
                >
                  {(currentUser?.name || appSettings?.app_name || 'AUTHORIZED ADMIN').toUpperCase()}
                </div>
                <div className="text-[10px] font-semibold" style={{ color: '#2563EB' }}>
                  {appSettings?.app_name || 'Super 100'} Central Library • {currentUser?.role || 'Admin'} Sign
                </div>
              </div>
            </div>

            {/* Page Footer */}
            <div 
              className="mt-6 pt-3 flex items-center justify-between text-[10px] font-mono print-avoid-break"
              style={{ 
                borderTop: '1px solid #E2E8F0',
                color: '#64748B',
                pageBreakInside: 'avoid',
                breakInside: 'avoid'
              }}
            >
              <div className="flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-blue-600" />
                <span>{appSettings?.app_name || 'Super 100'} Central Management System • Certified Daily Audit</span>
              </div>
              <div>Page 1 of 1 • Official Certified Document</div>
            </div>

          </div>
        </div>
      </div>

      {/* Floating Print Feedback Toast */}
      {printToastMsg && (
        <div className="fixed bottom-6 right-6 z-50 bg-slate-950 text-white px-4 py-3 rounded-2xl shadow-2xl border border-blue-500/50 flex items-center gap-3 text-xs font-bold transition-all animate-in fade-in slide-in-from-bottom-3">
          <Printer className="w-4 h-4 text-blue-400 animate-pulse shrink-0" />
          <span className="text-slate-200">{printToastMsg}</span>
        </div>
      )}

      {/* Interactive WhatsApp Reminder Modal (Hindi & English Templates) */}
      <VacancyWhatsAppModal
        isOpen={!!whatsAppModalMember}
        onClose={() => setWhatsAppModalMember(null)}
        member={whatsAppModalMember}
        appSettings={appSettings}
      />

      {/* Interactive Temporary Membership Pass Details Modal */}
      <TemporaryPassDetailModal
        isOpen={!!selectedPassDetailMember}
        onClose={() => setSelectedPassDetailMember(null)}
        member={selectedPassDetailMember}
        appSettings={appSettings}
        onOpenWhatsApp={(m) => setWhatsAppModalMember(m)}
        onOpenAdmission={onOpenAdmission}
        onRenewMembership={handleRenewMember}
        seat={selectedPassDetailMember ? seats.find(s => s.id === selectedPassDetailMember.seatId || s.seatNumber === selectedPassDetailMember.seatNumber) : undefined}
      />
    </div>
  );
};

export default VacancyAuditReportDashboard;
