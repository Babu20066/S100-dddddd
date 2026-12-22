/**
 * Utility helper for formatting and cleaning seat identifiers across the application.
 * Filters out raw database timestamps and hash prefixes, e.g.:
 * - 's1770624007668-B-3' -> 'B-3'
 * - '1770624007668-B-3'  -> 'B-3'
 * - 's1787998452978-C-320-c1rlzs' -> 'C-320'
 * - 's1770624007668-42' -> '42'
 */

export interface MinimalSeat {
  id: string;
  seatNumber: string;
  cabinId?: string;
}

export const formatCleanSeatNumber = (
  seatVal?: string | number | null,
  seatsList?: MinimalSeat[]
): string => {
  if (seatVal === undefined || seatVal === null) return '';
  const raw = String(seatVal).trim();
  if (!raw || raw === 'N/A' || raw === 'null' || raw === 'undefined' || raw === 'NO_SEAT') return '';

  // 1. If seats list is available, try looking up the seat
  if (seatsList && seatsList.length > 0) {
    const matched = seatsList.find(s => s.id === raw || s.seatNumber === raw);
    if (matched && matched.seatNumber && matched.seatNumber !== raw) {
      return formatCleanSeatNumber(matched.seatNumber);
    }
  }

  let cleaned = raw;

  // 2. Strip timestamp prefix like 's1770624007668-' or '1770624007668-' or 'seat-s1770624007668-'
  // Matches: optional 'seat-', optional 's', 9 or more digits (timestamp), followed by '-'
  cleaned = cleaned.replace(/^(?:seat-)?s?\d{9,}-/i, '');

  // 3. Strip legacy random hash suffix if present (e.g. '-c1rlzs' from 'C-320-c1rlzs')
  cleaned = cleaned.replace(/-(?:[a-z0-9]{4,8})$/i, (match) => {
    const before = cleaned.slice(0, -match.length);
    if (before && /[a-zA-Z0-9]/.test(before)) {
      return '';
    }
    return match;
  });

  return cleaned.trim() || raw;
};

export interface ResolvedMemberSeatInfo {
  seatNumber: string;
  cabinId: string;
  display: string;
  fullDisplay: string;
  source: 'CURRENT' | 'SEAT_HISTORY' | 'BOOKING' | 'USER_RECORD' | 'PM_HISTORY' | 'NONE';
  isHistorical: boolean;
  historyAction?: string;
  historyTimestamp?: string;
  hasSeat: boolean;
}

/**
 * Resolves a member's seat with fallback to Seat History sheet.
 * Perfect for Expired Members whose seats have been vacated or re-assigned.
 */
export const resolveMemberSeatWithHistory = (
  userId?: string,
  options?: {
    booking?: any;
    user?: any;
    seatsList?: any[];
    seatHistoryList?: any[];
    pmSeatHistoryList?: any[];
  }
): ResolvedMemberSeatInfo => {
  const seats = options?.seatsList || [];
  const histories = options?.seatHistoryList || [];
  const pmHistories = options?.pmSeatHistoryList || [];
  const booking = options?.booking;
  const user = options?.user;
  const targetUserId = userId || booking?.userId || user?.id;

  // 1. Check if user currently occupies an active seat in seats list
  if (targetUserId && seats.length > 0) {
    const activeSeat = seats.find(s => 
      s && (s.currentUserId === targetUserId || s.seattemporaryuserid === targetUserId)
    );
    if (activeSeat) {
      const cleanNum = formatCleanSeatNumber(activeSeat.seatNumber, seats);
      const cabin = activeSeat.cabinId ? String(activeSeat.cabinId) : '';
      const display = cabin ? `Cabin ${cabin} - Seat ${cleanNum}` : `Seat ${cleanNum}`;
      return {
        seatNumber: cleanNum,
        cabinId: cabin,
        display,
        fullDisplay: display,
        source: 'CURRENT',
        isHistorical: false,
        hasSeat: true
      };
    }
  }

  // 2. Check Seat History Sheet for previous seat assignments (The main source for old seats)
  if (targetUserId && histories.length > 0) {
    // Find all seat history records for this member
    const userHistories = histories.filter(h => {
      if (!h || !h.userId) return false;
      return String(h.userId).trim() === String(targetUserId).trim();
    });

    if (userHistories.length > 0) {
      // Sort newest first
      userHistories.sort((a, b) => {
        const tA = a.timestamp ? new Date(a.timestamp).getTime() : 0;
        const tB = b.timestamp ? new Date(b.timestamp).getTime() : 0;
        return tB - tA;
      });

      // Find the most recent record that contains a valid seat identifier
      for (const h of userHistories) {
        const rawSeat = h.seatNumber || h.seatId;
        if (rawSeat && rawSeat !== '0' && rawSeat !== 'NO_SEAT' && rawSeat !== 'EXT-VIRTUAL') {
          const cleanNum = formatCleanSeatNumber(rawSeat, seats);
          // Look up cabin from seats list if possible
          const matchedSeat = seats.find(s => s && (s.id === h.seatId || s.seatNumber === rawSeat || s.seatNumber === cleanNum));
          const cabin = matchedSeat?.cabinId ? String(matchedSeat.cabinId) : (h.cabinId ? String(h.cabinId) : '');
          const display = cabin ? `Cabin ${cabin} - Seat ${cleanNum}` : `Seat ${cleanNum}`;
          
          return {
            seatNumber: cleanNum,
            cabinId: cabin,
            display,
            fullDisplay: `${display} (Purani Seat / Ex-Seat)`,
            source: 'SEAT_HISTORY',
            isHistorical: true,
            historyAction: h.action,
            historyTimestamp: h.timestamp,
            hasSeat: true
          };
        }
      }
    }
  }

  // 3. Check PM Seat History (Legacy sheet for permanent/temporary history)
  if (targetUserId && pmHistories.length > 0) {
    const userPmHistories = pmHistories.filter(h => {
      if (!h) return false;
      const mId = h.permanentmemberid || h.temporarymemberid;
      return mId && String(mId).trim() === String(targetUserId).trim();
    });

    if (userPmHistories.length > 0) {
      userPmHistories.sort((a, b) => {
        const tA = a.timestamp ? new Date(a.timestamp).getTime() : 0;
        const tB = b.timestamp ? new Date(b.timestamp).getTime() : 0;
        return tB - tA;
      });

      const latestPm = userPmHistories[0];
      if (latestPm && latestPm.seatid && latestPm.seatid !== '0' && latestPm.seatid !== 'EXT-VIRTUAL') {
        const cleanNum = formatCleanSeatNumber(latestPm.seatid, seats);
        const matchedSeat = seats.find(s => s && (s.id === latestPm.seatid || s.seatNumber === latestPm.seatid || s.seatNumber === cleanNum));
        const cabin = matchedSeat?.cabinId ? String(matchedSeat.cabinId) : '';
        const display = cabin ? `Cabin ${cabin} - Seat ${cleanNum}` : `Seat ${cleanNum}`;

        return {
          seatNumber: cleanNum,
          cabinId: cabin,
          display,
          fullDisplay: `${display} (Purani Seat / Ex-Seat)`,
          source: 'PM_HISTORY',
          isHistorical: true,
          historyAction: latestPm.status || 'VACATED',
          historyTimestamp: latestPm.timestamp,
          hasSeat: true
        };
      }
    }
  }

  // 4. Check Booking record for seatNumber or seatId
  if (booking) {
    const bookingSeatRaw = booking.seatNumber || (booking.seatId && booking.seatId !== 'EXT-VIRTUAL' ? booking.seatId : '');
    if (bookingSeatRaw) {
      const cleanNum = formatCleanSeatNumber(bookingSeatRaw, seats);
      const matchedSeat = seats.find(s => s && (s.id === booking.seatId || s.seatNumber === bookingSeatRaw || s.seatNumber === cleanNum));
      const cabin = matchedSeat?.cabinId ? String(matchedSeat.cabinId) : (booking.cabinId ? String(booking.cabinId) : '');
      const display = cabin ? `Cabin ${cabin} - Seat ${cleanNum}` : `Seat ${cleanNum}`;

      return {
        seatNumber: cleanNum,
        cabinId: cabin,
        display,
        fullDisplay: `${display} (Purani Seat / Ex-Seat)`,
        source: 'BOOKING',
        isHistorical: true,
        hasSeat: true
      };
    }
  }

  // 5. Check User record for assignedSeat
  if (user?.assignedSeat && user.assignedSeat !== '0' && user.assignedSeat !== 'NO_SEAT') {
    const cleanNum = formatCleanSeatNumber(user.assignedSeat, seats);
    const matchedSeat = seats.find(s => s && (s.id === user.assignedSeat || s.seatNumber === user.assignedSeat || s.seatNumber === cleanNum));
    const cabin = matchedSeat?.cabinId ? String(matchedSeat.cabinId) : (user.cabinId ? String(user.cabinId) : '');
    const display = cabin ? `Cabin ${cabin} - Seat ${cleanNum}` : `Seat ${cleanNum}`;

    return {
      seatNumber: cleanNum,
      cabinId: cabin,
      display,
      fullDisplay: `${display} (Purani Seat / Ex-Seat)`,
      source: 'USER_RECORD',
      isHistorical: true,
      hasSeat: true
    };
  }

  // Fallback: No seat found
  return {
    seatNumber: '',
    cabinId: '',
    display: 'Seat Roaming (No Seat)',
    fullDisplay: 'Seat Roaming / Unassigned',
    source: 'NONE',
    isHistorical: false,
    hasSeat: false
  };
};
