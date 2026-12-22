import React, { useState, useMemo } from 'react';
import {
  X, Armchair, User, Phone, MessageSquare,
  RefreshCw, UserMinus, UserPlus, Calendar,
  ArrowLeft, FileText, AlertCircle,
  Lock, Unlock, ZoomIn, Eye, History, ArrowUpDown, Copy, Check,
  Users, ChevronDown, ChevronUp, Search, Activity, Edit3, Printer
} from 'lucide-react';
import { Seat, Booking, FlexibleBooking, User as UserType, SeatStatus, Role } from '../../types';
import { Badge, AppTheme } from '../../UI';
import { MockDb } from '../../services/mockDb';
import { useBackHandler } from '../utils/navigationManager';
import { openStudentPhotoLightbox } from './StudentPhotoLightboxModal';
import { convertGoogleDriveUrlToDirect } from '../utils/studentPhotoHelper';
import {
  buildFormalPrintDocument,
  printHtmlDocumentDirect,
  escapePrintHtml,
  PrintPaperFormat
} from '../utils/directPrintHelper';
import {
  formatExpiryOutreachMessage,
  resolveAppPortalLink
} from '../utils/expiryOutreachHelper';


interface DedicatedSeatModalProps {
  isOpen: boolean;
  onClose: () => void;
  seat: Seat | null;
  bookings: Booking[];
  flexibleBookings?: FlexibleBooking[];
  users: UserType[];
  theme: AppTheme;
  currentUser?: any;
  onShiftClick: (seat: Seat) => void;
  onAssignClick: (seat: Seat) => void;
  onDirectAdmissionClick?: (seat: Seat) => void;
  onRenewClick?: (user: UserType, seat: Seat) => void;
  onVacateClick: (seat: Seat) => void;
  onLockToggle?: (seat: Seat, isLocked: boolean, reason?: string) => Promise<void>;
  onRefresh?: () => Promise<void>;
}

export const DedicatedSeatModal: React.FC<DedicatedSeatModalProps> = React.memo(({
  isOpen,
  onClose,
  seat,
  bookings,
  flexibleBookings = [],
  users,
  theme,
  currentUser,
  onShiftClick,
  onAssignClick,
  onDirectAdmissionClick,
  onRenewClick,
  onVacateClick,
  onLockToggle,
  onRefresh
}) => {
  useBackHandler(isOpen && !!seat, onClose, 35, 'dedicatedSeatModal');

  const [activeTab, setActiveTab] = useState<'OVERVIEW' | 'LOGS' | 'CALENDAR'>('OVERVIEW');
  const [logSearch, setLogSearch] = useState('');
  const [logActionFilter, setLogActionFilter] = useState<'ALL' | 'ASSIGNED' | 'SWAPPED' | 'EXPIRED' | 'VACATED'>('ALL');
  const [logSortOrder, setLogSortOrder] = useState<'NEWEST' | 'OLDEST'>('NEWEST');
  const [expandedLogId, setExpandedLogId] = useState<string | null>(null);
  const [copiedAudit, setCopiedAudit] = useState(false);
  const [isLocking, setIsLocking] = useState(false);
  const [showLockReasonInput, setShowLockReasonInput] = useState(false);
  const [lockReason, setLockReason] = useState('Admin Reserved');

  const isLuxury = theme === 'LUXURY';
  const isRoyal = theme === 'ROYAL';
  const isDark = theme === 'DARK' || theme === 'LUXURY' || theme === 'ROYAL';
  const isAdminOrAbove = currentUser?.role === Role.ADMIN || currentUser?.role === Role.OWNER || currentUser?.role === Role.MASTER;

  // Flexible user lookup (matches ID, trimmed ID, phone, or username)
  const findUserById = (userId?: string | null, fallbackName?: string | null, fallbackPhone?: string | null): UserType | null => {
    if (!users || users.length === 0) return null;
    if (userId) {
      const target = String(userId).trim();
      const targetLower = target.toLowerCase();
      const byId = users.find(u => u && (String(u.id || '').trim() === target || String(u.id || '').trim().toLowerCase() === targetLower));
      if (byId) return byId;
      const byPhone = users.find(u => u && u.phone && String(u.phone).trim() === target);
      if (byPhone) return byPhone;
      const byUsername = users.find(u => u && u.username && String(u.username).trim().toLowerCase() === targetLower);
      if (byUsername) return byUsername;
    }
    if (fallbackPhone && fallbackPhone !== 'N/A') {
      const cleanP = String(fallbackPhone).replace(/\D/g, '');
      if (cleanP.length >= 6) {
        const byFallbackPhone = users.find(u => u && u.phone && String(u.phone).replace(/\D/g, '') === cleanP);
        if (byFallbackPhone) return byFallbackPhone;
      }
    }
    if (fallbackName && fallbackName.trim() && fallbackName.trim().toLowerCase() !== 'unknown member') {
      const targetName = fallbackName.trim().toLowerCase();
      const byName = users.find(u => u && u.name && u.name.trim().toLowerCase() === targetName);
      if (byName) return byName;
    }
    return null;
  };

  // All history logs strictly for THIS seat (always computed when seat is selected for accurate badge counts & expired fallback)
  const rawSeatHistoryLogs = useMemo(() => {
    if (!seat) return [];
    const sId = String(seat.id || '').trim().toLowerCase();
    const sNum = String(seat.seatNumber || '').trim().toLowerCase();
    const history = MockDb.getSeatHistory() || [];
    return history
      .filter(h => {
        if (!h) return false;
        const hSeatId = String(h.seatId || '').trim().toLowerCase();
        const hSeatNum = String(h.seatNumber || '').trim().toLowerCase();
        return (hSeatId && (hSeatId === sId || (sNum && hSeatId === sNum))) ||
               (hSeatNum && (hSeatNum === sId || (sNum && hSeatNum === sNum)));
      })
      .sort((a, b) => new Date(b.timestamp || 0).getTime() - new Date(a.timestamp || 0).getTime());
  }, [seat?.id, seat?.seatNumber, isOpen]);

  // Filter bookings strictly for THIS seat only (require non-empty seatId so vacated/shifted bookings never match)
  const targetSeatBookings = useMemo(() => {
    if (!seat || !bookings) return [];
    const sId = String(seat.id || '').trim().toLowerCase();
    const sNum = String(seat.seatNumber || '').trim().toLowerCase();
    return bookings.filter(b => {
      if (!b || !b.seatId) return false;
      if (b.status === 'CANCELLED' || b.status === 'REJECTED') return false;
      if (b.memberstypetp === 'TEMPORARY' || b.bookingType === 'TEMPORARY') return false;
      const bSeatId = String(b.seatId).trim().toLowerCase();
      const bSeatNum = String((b as any).seatNumber || '').trim().toLowerCase();
      return bSeatId === sId || (sNum && (bSeatId === sNum || bSeatNum === sNum));
    });
  }, [seat?.id, seat?.seatNumber, bookings]);

  const futureBookingInfo = useMemo(() => {
    if (!seat || targetSeatBookings.length === 0) return null;
    const todayStr = MockDb.getISTDate ? MockDb.getISTDate().split('T')[0] : new Date().toISOString().split('T')[0];

    const bk = targetSeatBookings.find(b => 
      b && (b.status === 'COMING_SOON' || (b.status === 'APPROVED' && ((b.startDate || '').split('T')[0] > todayStr)))
    );
    if (!bk) return null;
    const u = findUserById(bk.userId, (bk as any).userName, (bk as any).userPhone);
    return { booking: bk, user: u };
  }, [seat, targetSeatBookings, users]);

  // Instant Single Seat Details computation (with robust expired member dossier fallback via bookings & SeatHistory)
  const seatDetails = useMemo(() => {
    if (!seat) return null;

    const sorted = [...targetSeatBookings].sort((a, b) => new Date(b.endDate || b.timestamp || 0).getTime() - new Date(a.endDate || a.timestamp || 0).getTime());
    const latestB = sorted[0] || null;

    const now = new Date();
    const todayStr = MockDb.getISTDate ? MockDb.getISTDate().split('T')[0] : now.toISOString().split('T')[0];
    const activeBooking = sorted.find(b => {
      if (b.status !== 'APPROVED') return false;
      const sStr = b.startDate ? b.startDate.split('T')[0] : '';
      const eStr = b.endDate ? b.endDate.split('T')[0] : '';
      return sStr <= todayStr && eStr >= todayStr;
    }) || null;

    const expiredBookings = sorted.filter(b => {
      const eStr = b.endDate ? b.endDate.split('T')[0] : '';
      return Boolean(eStr && eStr < todayStr) || b.status === 'EXPIRED';
    });
    const latestExpiredB = expiredBookings[0] || null;

    // SeatHistory fallback for expired / vacated seats (even if seat.currentUserId or b.seatId was cleared)
    const latestSeatLog = rawSeatHistoryLogs.find(h => {
      const act = String(h.action || '').toUpperCase();
      return (act === 'EXPIRED' || act === 'VACATED' || act === 'MANUAL_VACATED' || act === 'ASSIGNED' || act === 'MANUAL_ASSIGNED') &&
             (h.userId || (h.userName && h.userName.toLowerCase() !== 'system'));
    }) || null;

    const latestExpiryOrVacateLog = rawSeatHistoryLogs.find(h => {
      const act = String(h.action || '').toUpperCase();
      return act === 'EXPIRED' || act === 'VACATED' || act === 'MANUAL_VACATED';
    }) || null;

    const latestExpiredLog = rawSeatHistoryLogs.find(h => String(h.action || '').toUpperCase() === 'EXPIRED') || null;

    const hasExplicitSeatOccupant = Boolean(seat.currentUserId || seat.seattemporaryuserid);
    const isLogEndDatePast = Boolean(latestExpiryOrVacateLog?.endDate && String(latestExpiryOrVacateLog.endDate).split('T')[0] < todayStr);
    const shouldShowExpiredDossier =
      !activeBooking &&
      !hasExplicitSeatOccupant &&
      Boolean(
        latestExpiredB ||
        (seat.status as string) === 'EXPIRED' ||
        (latestExpiryOrVacateLog && (String(latestExpiryOrVacateLog.action || '').toUpperCase() === 'EXPIRED' || isLogEndDatePast)) ||
        latestExpiredLog
      );

    // Resolve occupant ID: explicit occupant -> active booking -> expired booking -> history fallback when seat has expired record
    const fallbackExpiredUserId = latestExpiredB?.userId || latestExpiredLog?.userId || latestExpiryOrVacateLog?.userId || latestSeatLog?.userId;
    const fallbackExpiredName = (latestExpiredB as any)?.userName || latestExpiredLog?.userName || latestExpiryOrVacateLog?.userName || latestSeatLog?.userName || seat.tempUserName;
    const fallbackExpiredPhone = (latestExpiredB as any)?.userPhone || (latestExpiredB as any)?.phone || (latestExpiredLog as any)?.userPhone || (latestExpiryOrVacateLog as any)?.userPhone || (seat as any).tempUserPhone;

    const occupantId =
      seat.currentUserId ||
      seat.seattemporaryuserid ||
      activeBooking?.userId ||
      (shouldShowExpiredDossier ? fallbackExpiredUserId : undefined);

    let occupantUser = (occupantId || (shouldShowExpiredDossier && (fallbackExpiredName || fallbackExpiredPhone)))
      ? findUserById(occupantId, shouldShowExpiredDossier ? fallbackExpiredName : undefined, shouldShowExpiredDossier ? fallbackExpiredPhone : undefined)
      : null;

    // If user exists in bookings via userId even without matching seatId (e.g. seatId cleared on auto-expiry), find their latest booking
    let matchedUserExpiredBooking: Booking | null = latestExpiredB;
    if (!matchedUserExpiredBooking && shouldShowExpiredDossier && (occupantUser?.id || occupantId)) {
      const uid = occupantUser?.id || occupantId;
      matchedUserExpiredBooking = (bookings || [])
        .filter(b => b && b.userId === uid && b.status !== 'CANCELLED' && b.status !== 'REJECTED' && b.memberstypetp !== 'TEMPORARY' && b.bookingType !== 'TEMPORARY')
        .sort((a, b) => new Date(b.endDate || b.timestamp || 0).getTime() - new Date(a.endDate || a.timestamp || 0).getTime())[0] || null;
    }

    // Fallback: Reconstruct member profile from booking/history/seat metadata so Expired Member Dossier never shows 'Unknown Member' if a name exists
    const bestResolvedName =
      occupantUser?.name ||
      (shouldShowExpiredDossier ? fallbackExpiredName : seat.tempUserName) ||
      (matchedUserExpiredBooking as any)?.userName;
    const bestResolvedPhone =
      occupantUser?.phone ||
      (shouldShowExpiredDossier ? fallbackExpiredPhone : (seat as any).tempUserPhone) ||
      (matchedUserExpiredBooking as any)?.userPhone ||
      (matchedUserExpiredBooking as any)?.phone ||
      'N/A';

    if (!occupantUser && bestResolvedName && String(bestResolvedName).trim().toLowerCase() !== 'unknown member') {
      occupantUser = {
        id: occupantId || 'expired-member',
        name: String(bestResolvedName).trim(),
        phone: bestResolvedPhone,
        role: Role.USER,
        status: shouldShowExpiredDossier ? 'INACTIVE' : 'ACTIVE',
        username: 'member',
        pin: '',
        password: ''
      } as UserType;
    }

    let daysRemaining = 0;
    let statusText = 'Vacant Node';
    let percentage = 0;
    let isExpired = false;
    let daysExpired = 0;

    let referenceBooking: Booking | null = activeBooking || matchedUserExpiredBooking || latestB;

    // Synthesize date metadata from history log if booking record had no dates or seatId cleared
    if (!referenceBooking && shouldShowExpiredDossier && (latestExpiredLog || latestExpiryOrVacateLog)) {
      const hRef = latestExpiredLog || latestExpiryOrVacateLog!;
      if (hRef.endDate || hRef.timestamp) {
        referenceBooking = {
          id: hRef.id,
          userId: occupantUser?.id || hRef.userId || '',
          seatId: seat.id,
          bookingType: 'NEW',
          startDate: hRef.startDate || hRef.timestamp || '',
          endDate: hRef.endDate || hRef.timestamp || '',
          status: 'EXPIRED',
          amount: 0,
          paymentMode: 'N/A',
          timestamp: hRef.timestamp
        } as unknown as Booking;
      }
    }

    if (referenceBooking && (referenceBooking.endDate || referenceBooking.startDate)) {
      const endStr = referenceBooking.endDate || referenceBooking.startDate;
      const startStr = referenceBooking.startDate || referenceBooking.endDate;
      const end = new Date(endStr);
      const start = new Date(startStr);
      
      if (!isNaN(end.getTime()) && !isNaN(start.getTime())) {
        const diffTime = end.getTime() - now.getTime();
        const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
        daysRemaining = diffDays;

        const totalDuration = end.getTime() - start.getTime();
        const elapsed = now.getTime() - start.getTime();

        if (totalDuration > 0) {
          percentage = Math.max(0, Math.min(100, Math.round(((totalDuration - elapsed) / totalDuration) * 100)));
        }

        if (end < now || referenceBooking.status === 'EXPIRED' || shouldShowExpiredDossier) {
          isExpired = true;
          statusText = 'Plan Expired';
          daysExpired = Math.max(0, Math.abs(diffDays));
        } else {
          statusText = 'Plan Active';
        }
      }
    } else if (shouldShowExpiredDossier) {
      isExpired = true;
      statusText = 'Plan Expired';
    }

    const hasExpiredRecord = !hasExplicitSeatOccupant && (isExpired || shouldShowExpiredDossier || (seat.status as string) === 'EXPIRED' || Boolean(latestExpiredB && !activeBooking));

    return {
      activeBooking,
      latestExpiredB: matchedUserExpiredBooking,
      booking: referenceBooking,
      user: occupantUser,
      daysRemaining,
      daysExpired,
      statusText,
      percentage,
      isExpired,
      hasExpiredRecord,
      bookingsCount: targetSeatBookings.length
    };
  }, [seat, targetSeatBookings, rawSeatHistoryLogs, bookings, users]);

  // Unified Audit Timeline (SeatHistory) with member & booking enrichment
  const unifiedAuditTimeline = useMemo(() => {
    if (!seat) return [];
    const sId = String(seat.id || '').trim().toLowerCase();
    const sNum = String(seat.seatNumber || '').trim().toLowerCase();

    type AuditTimelineEntry = {
      id: string;
      kind: 'SEAT_LOG';
      action: string;
      actionCategory: 'ASSIGNED' | 'SWAPPED' | 'EXPIRED' | 'VACATED';
      timestamp: string;
      userId?: string;
      userName: string;
      userPhone: string;
      userObj: UserType | null;
      actionByName: string;
      notes: string;
      startDate?: string;
      endDate?: string;
      amount?: number;
      receiptNo?: string;
    };

    const entries: AuditTimelineEntry[] = [];

    rawSeatHistoryLogs.forEach(h => {
      const actUpper = String(h.action || 'EVENT').toUpperCase();
      const userObj = findUserById(h.userId, h.userName, (h as any).userPhone);
      const matchedBk = (bookings || []).find(b => {
        if (!b || b.status === 'CANCELLED' || b.status === 'REJECTED') return false;
        const bUid = String(b.userId || '').trim();
        const targetUid = String(userObj?.id || h.userId || '').trim();
        if (!bUid || !targetUid || bUid !== targetUid) return false;
        const bEnd = (b.endDate || '').split('T')[0];
        const hEnd = (h.endDate || '').split('T')[0];
        if (hEnd && bEnd && bEnd === hEnd) return true;
        const bSeat = String(b.seatId || '').trim().toLowerCase();
        return bSeat === sId || (sNum && bSeat === sNum);
      });

      const resolvedName =
        userObj?.name ||
        (h.userName && h.userName.trim().toLowerCase() !== 'unknown member' ? h.userName : '') ||
        (matchedBk as any)?.userName ||
        'System Action';

      const resolvedPhone =
        userObj?.phone ||
        (h as any).userPhone ||
        (matchedBk as any)?.userPhone ||
        '';

      let actionCategory: AuditTimelineEntry['actionCategory'] = 'VACATED';
      if (actUpper.includes('ASSIGN')) actionCategory = 'ASSIGNED';
      else if (actUpper.includes('SWAP') || actUpper.includes('SHIFT') || actUpper.includes('CHANG')) actionCategory = 'SWAPPED';
      else if (actUpper.includes('EXPIRED')) actionCategory = 'EXPIRED';
      else actionCategory = 'VACATED';

      entries.push({
        id: h.id || `log-${h.timestamp}-${actUpper}`,
        kind: 'SEAT_LOG',
        action: actUpper,
        actionCategory,
        timestamp: h.timestamp || h.startDate || h.endDate || new Date().toISOString(),
        userId: userObj?.id || h.userId,
        userName: resolvedName,
        userPhone: resolvedPhone,
        userObj,
        actionByName: h.actionByName || (h as any).performedByName || 'Admin / System',
        notes: String((h as any).notes || ''),
        startDate: h.startDate || matchedBk?.startDate,
        endDate: h.endDate || matchedBk?.endDate,
        amount: matchedBk?.amount ? Number(matchedBk.amount) : undefined,
        receiptNo: matchedBk?.receiptNo
      });
    });

    return entries.sort((a, b) => {
      const ta = new Date(a.timestamp || 0).getTime();
      const tb = new Date(b.timestamp || 0).getTime();
      return logSortOrder === 'NEWEST' ? tb - ta : ta - tb;
    });
  }, [seat, rawSeatHistoryLogs, bookings, users, logSortOrder]);

  const auditSummaryStats = useMemo(() => {
    const uniqueMemberKeys = new Set<string>();
    let assignedCount = 0;
    let swappedCount = 0;
    let expiredCount = 0;
    let vacatedCount = 0;

    unifiedAuditTimeline.forEach(entry => {
      if (entry.kind === 'SEAT_LOG' && entry.userName && entry.userName !== 'System Action') {
        uniqueMemberKeys.add(entry.userId || entry.userName.toLowerCase());
      }
      if (entry.actionCategory === 'ASSIGNED') assignedCount++;
      else if (entry.actionCategory === 'SWAPPED') swappedCount++;
      else if (entry.actionCategory === 'EXPIRED') expiredCount++;
      else if (entry.actionCategory === 'VACATED') vacatedCount++;
    });

    const totalRevenue = targetSeatBookings.reduce((sum, b) => sum + (Number(b.amount) || 0), 0);

    return {
      totalEvents: unifiedAuditTimeline.length,
      uniqueMembers: uniqueMemberKeys.size,
      assignedCount,
      swappedCount,
      expiredCount,
      vacatedCount,
      totalRevenue
    };
  }, [unifiedAuditTimeline, targetSeatBookings]);

  const seatLogs = useMemo(() => {
    if (!seat) return [];
    let list = unifiedAuditTimeline;
    if (logActionFilter !== 'ALL') {
      list = list.filter(e => e.actionCategory === logActionFilter);
    }
    if (!logSearch.trim()) return list;
    const q = logSearch.toLowerCase().trim();
    return list.filter(l =>
      String(l.action || '').toLowerCase().includes(q) ||
      String(l.actionByName || '').toLowerCase().includes(q) ||
      String(l.userName || '').toLowerCase().includes(q) ||
      String(l.userPhone || '').toLowerCase().includes(q) ||
      String(l.notes || '').toLowerCase().includes(q) ||
      String(l.receiptNo || '').toLowerCase().includes(q)
    );
  }, [seat, unifiedAuditTimeline, logActionFilter, logSearch]);

  // 35-Day Availability projection calendar (Lazy evaluation on tab view for zero modal lag)
  const thirtyFiveDays = useMemo(() => {
    if (!seat || activeTab !== 'CALENDAR') return [];
    const days: Array<{ date: Date; dayNum: number; isBooked: boolean; isToday: boolean; dateStr: string }> = [];
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    for (let i = 0; i < 35; i++) {
      const d = new Date(today);
      d.setDate(today.getDate() + i);
      const dateStr = d.toISOString().split('T')[0];

      const isPermBooked = (bookings || []).some(b => {
        if (!b || (b.seatId !== seat.id && b.seatId !== seat.seatNumber) || b.status !== 'APPROVED') return false;
        if (!b.startDate || !b.endDate) return false;
        const s = new Date(b.startDate);
        const e = new Date(b.endDate);
        if (isNaN(s.getTime()) || isNaN(e.getTime())) return false;
        s.setHours(0, 0, 0, 0);
        e.setHours(23, 59, 59, 999);
        return d >= s && d <= e;
      });

      const isFlexBooked = (flexibleBookings || []).some(fb => {
        if (!fb || (fb.seatId !== seat.id && fb.seatId !== seat.seatNumber) || fb.status !== 'APPROVED') return false;
        const dates = Array.isArray(fb.selectedDates) 
          ? fb.selectedDates 
          : (typeof fb.selectedDates === 'string' ? (fb.selectedDates as string).split(',').map(x => x.trim()) : []);
        return dates.includes(dateStr);
      });

      days.push({
        date: d,
        dayNum: d.getDate(),
        isBooked: isPermBooked || isFlexBooked,
        isToday: i === 0,
        dateStr
      });
    }
    return days;
  }, [seat, activeTab, bookings, flexibleBookings]);

  if (!isOpen || !seat) return null;

  const isOccupied = seat.status === SeatStatus.BOOKED || 
                     seat.status === SeatStatus.TEMPORARY_BOOKED || 
                     seat.status === SeatStatus.FLEXIBLE_BOOKED ||
                     !!seat.currentUserId || 
                     !!seat.seattemporaryuserid;

  const occupant = seatDetails?.user || null;
  const occupantName =
    occupant?.name ||
    (seatDetails?.booking as any)?.userName ||
    (seat.tempUserName && seat.tempUserName.toLowerCase() !== 'unknown member' ? seat.tempUserName : '') ||
    'Previous Member';
  const occupantPhone = occupant?.phone || (seatDetails?.booking as any)?.userPhone || 'N/A';

  const isCurrentlyActive = Boolean(isOccupied && !seatDetails?.isExpired && (seat.status as string) !== 'EXPIRED');
  const isExpiredSeat = Boolean(seatDetails?.hasExpiredRecord || seatDetails?.isExpired || (seat.status as string) === 'EXPIRED' || (seatDetails?.latestExpiredB && !isCurrentlyActive));

  const handleOpenPhotoFullscreen = (userObj?: UserType | null, customPhoto?: string) => {
    const targetPhoto = customPhoto || userObj?.photoUrl || occupant?.photoUrl;
    openStudentPhotoLightbox({
      photoUrl: targetPhoto || '',
      studentName: userObj?.name || occupantName,
      studentPhone: userObj?.phone || occupantPhone,
      seatNumber: seat.seatNumber,
      cabinId: seat.cabinId,
      status: seatDetails?.statusText || seat.status,
      expiryDate: seatDetails?.booking?.endDate,
      paidAmount: seatDetails?.booking?.amount ? Number(seatDetails.booking.amount) : undefined,
      user: userObj || occupant || null,
      booking: seatDetails?.booking || null,
      seat: seat
    });
  };


  const handlePrintSeatDossier = (format: PrintPaperFormat = 'COMPACT_A5') => {
    const cfg = MockDb.getSettings();
    const libName = cfg?.app_name || 'SUPER 100 SMART LIBRARY';
    const libAddress = (cfg as any)?.address || '';
    const libPhone = cfg?.owner_contact_phone || '';
    const nowStr = new Date().toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });

    const statusBadgeClass = isCurrentlyActive
      ? 'tag-ok'
      : isExpiredSeat
        ? 'tag-warn'
        : seat.isLocked
          ? 'tag-bad'
          : 'tag-neutral';

    const statusSummary = isCurrentlyActive
      ? 'ACTIVE OCCUPIED'
      : isExpiredSeat
        ? 'EXPIRED RECORD'
        : seat.isLocked
          ? 'LOCKED BY ADMIN'
          : futureBookingInfo
            ? 'FUTURE RESERVED'
            : 'VACANT & AVAILABLE';

    const bk = seatDetails?.booking;
    const recentLogs = unifiedAuditTimeline.slice(0, format === 'A4' ? 14 : 6);

    const logRowsHtml = recentLogs.length
      ? recentLogs
          .map((l, idx) => {
            const dt = l.timestamp ? new Date(l.timestamp) : null;
            const dtStr = dt && !isNaN(dt.getTime())
              ? dt.toLocaleString('en-IN', { day: '2-digit', month: 'short', year: '2-digit', hour: '2-digit', minute: '2-digit' })
              : '—';
            const tagCls =
              l.actionCategory === 'ASSIGNED'
                ? 'tag-ok'
                : l.actionCategory === 'EXPIRED'
                  ? 'tag-warn'
                  : l.actionCategory === 'VACATED'
                    ? 'tag-bad'
                    : 'tag-neutral';
            return `
              <tr>
                <td class="c num">${idx + 1}</td>
                <td class="num">${escapePrintHtml(dtStr)}</td>
                <td><span class="tag ${tagCls}">${escapePrintHtml(l.action)}</span></td>
                <td>
                  <strong>${escapePrintHtml(l.userName)}</strong>
                  ${l.userPhone && l.userPhone !== 'N/A' ? `<div class="sub num">${escapePrintHtml(l.userPhone)}</div>` : ''}
                </td>
                <td>${escapePrintHtml(l.actionByName)}</td>
                <td class="num">${l.startDate ? escapePrintHtml(String(l.startDate).split('T')[0]) : '—'} → ${l.endDate ? escapePrintHtml(String(l.endDate).split('T')[0]) : '—'}</td>
              </tr>
            `;
          })
          .join('')
      : `<tr><td colspan="6" class="c sub" style="padding:10px;">No audit events recorded for this seat.</td></tr>`;

    const bodyHtml = `
      <div class="s100-kpi-grid">
        <div class="s100-kpi">
          <div class="s100-kpi-label">Seat Number</div>
          <div class="s100-kpi-value">#${escapePrintHtml(seat.seatNumber)}</div>
        </div>
        <div class="s100-kpi">
          <div class="s100-kpi-label">Cabin / Section</div>
          <div class="s100-kpi-value">${escapePrintHtml(seat.cabinId || 'General')}</div>
        </div>
        <div class="s100-kpi ${isCurrentlyActive ? 's100-kpi-ok' : isExpiredSeat ? 's100-kpi-warn' : ''}">
          <div class="s100-kpi-label">Status</div>
          <div class="s100-kpi-value" style="font-size:11px;">${escapePrintHtml(statusSummary)}</div>
        </div>
        <div class="s100-kpi">
          <div class="s100-kpi-label">Base Rate</div>
          <div class="s100-kpi-value">₹${escapePrintHtml(seat.price || 0)}</div>
        </div>
      </div>

      <table class="s100-table">
        <thead>
          <tr>
            <th colspan="4">Seat Occupant &amp; Subscription Details</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td style="width:22%;font-weight:700;background:#f8fafc;">Member Name</td>
            <td style="width:28%;"><strong>${escapePrintHtml((isCurrentlyActive || isExpiredSeat) ? occupantName : 'Vacant Seat')}</strong></td>
            <td style="width:22%;font-weight:700;background:#f8fafc;">Mobile Number</td>
            <td style="width:28%;" class="num">${escapePrintHtml((isCurrentlyActive || isExpiredSeat) ? occupantPhone : '—')}</td>
          </tr>
          <tr>
            <td style="font-weight:700;background:#f8fafc;">Member ID</td>
            <td class="num">${escapePrintHtml(occupant?.id || '—')}</td>
            <td style="font-weight:700;background:#f8fafc;">Seat Status Tag</td>
            <td><span class="tag ${statusBadgeClass}">${escapePrintHtml(seat.status)}</span></td>
          </tr>
          <tr>
            <td style="font-weight:700;background:#f8fafc;">Plan Validity</td>
            <td class="num">${bk?.startDate ? escapePrintHtml(String(bk.startDate).split('T')[0]) : '—'} to ${bk?.endDate ? escapePrintHtml(String(bk.endDate).split('T')[0]) : '—'}</td>
            <td style="font-weight:700;background:#f8fafc;">Receipt &amp; Amount</td>
            <td class="num">${bk ? `₹${escapePrintHtml(bk.amount || 0)} (${escapePrintHtml(bk.paymentMode || 'N/A')}) · #${escapePrintHtml(bk.receiptNo || 'N/A')}` : '—'}</td>
          </tr>
          ${seat.isLocked ? `
          <tr>
            <td style="font-weight:700;background:#fffbeb;">Admin Lock Reason</td>
            <td colspan="3" class="warn">${escapePrintHtml(seat.lockedReason || 'Reserved by Admin')} (Locked by: ${escapePrintHtml(seat.lockedBy || 'Admin')})</td>
          </tr>` : ''}
          ${futureBookingInfo ? `
          <tr>
            <td style="font-weight:700;background:#f8fafc;">Future Booking</td>
            <td colspan="3">${escapePrintHtml(futureBookingInfo.user?.name || 'Member')} · Starts ${escapePrintHtml(String(futureBookingInfo.booking.startDate || '').split('T')[0])}</td>
          </tr>` : ''}
        </tbody>
      </table>

      <div style="font-size:10px;font-weight:800;text-transform:uppercase;letter-spacing:0.04em;color:#334155;margin:10px 0 5px;">
        Recent Seat Audit History (${recentLogs.length} of ${unifiedAuditTimeline.length} events)
      </div>
      <table class="s100-table">
        <thead>
          <tr>
            <th class="c" style="width:5%;">#</th>
            <th style="width:19%;">Date &amp; Time</th>
            <th style="width:15%;">Action</th>
            <th style="width:24%;">Member</th>
            <th style="width:16%;">Performed By</th>
            <th style="width:21%;">Validity Range</th>
          </tr>
        </thead>
        <tbody>
          ${logRowsHtml}
        </tbody>
      </table>
    `;

    const fullHtml = buildFormalPrintDocument({
      title: `Seat_${seat.seatNumber}_Dossier`,
      format,
      letterhead: {
        libraryName: libName,
        tagline: 'Seat Verification & Allocation Dossier',
        address: libAddress,
        phone: libPhone,
        documentTitle: `SEAT #${seat.seatNumber} DOSSIER`,
        documentSubtitle: `Cabin ${seat.cabinId || 'General'} · ${seat.type || 'Standard'}`,
        metaRight: [`Printed: ${nowStr}`, `Format: ${format === 'A4' ? 'A4 Formal' : 'Compact A5'}`],
        footerLeft: `${libName} · Seat Audit Record`,
        footerRight: `Seat #${seat.seatNumber} · Verified Copy`,
        showSignature: format === 'A4'
      },
      bodyHtml
    });

    printHtmlDocumentDirect(fullHtml, format);
  };

  const buildWhatsappLink = (mode: 'ACTIVE' | 'EXPIRED' | 'HISTORY', targetName: string, targetPhone: string) => {
    const cleanPhone = String(targetPhone || '').replace(/\D/g, '').slice(-10);
    const cfg = MockDb.getSettings();
    const libName = cfg?.app_name || 'Super 100 Smart Library';
    const appLink = resolveAppPortalLink(cfg);

    if (mode === 'EXPIRED') {
      const endDateStr = seatDetails?.booking?.endDate
        ? String(seatDetails.booking.endDate).split('T')[0]
        : 'Recent';
      const todayStr = MockDb.getISTDate ? MockDb.getISTDate().split('T')[0] : new Date().toISOString().split('T')[0];
      const msg = formatExpiryOutreachMessage({
        templateId: 'EXPIRY_POLITE',
        memberName: targetName,
        seatLabel: `Seat #${seat.seatNumber}${seat.cabinId ? ` (Cabin ${seat.cabinId})` : ''}`,
        endDateStr,
        isExpiredToday: endDateStr === todayStr,
        appName: libName,
        upiId: cfg?.owner_upi_id || 'super100@upi',
        planAmount: Number(seatDetails?.booking?.amount || seat.price || 0),
        appLink,
        phone: cleanPhone,
        receiptNo: seatDetails?.booking?.receiptNo
      });
      return `https://wa.me/91${cleanPhone}?text=${encodeURIComponent(msg)}`;
    }

    const baseMsg =
      mode === 'ACTIVE'
        ? `नमस्ते *${targetName} जी*,\n*${libName}* में आपकी *Seat #${seat.seatNumber}${seat.cabinId ? ` (Cabin ${seat.cabinId})` : ''}* सक्रिय है।${seatDetails?.booking?.endDate ? `\nवैधता तिथि: ${String(seatDetails.booking.endDate).split('T')[0]}` : ''}${appLink ? `\n\n🔗 *App Portal Link:*\n${appLink}` : ''}`
        : `नमस्ते *${targetName} जी*,\n*${libName}* (Seat #${seat.seatNumber}) के संबंध में संपर्क।${appLink ? `\n\n🔗 *App Portal Link:*\n${appLink}` : ''}`;

    return `https://wa.me/91${cleanPhone}?text=${encodeURIComponent(baseMsg)}`;
  };

  const modalSurface = isRoyal
    ? 'bg-[#001845] border-[#D4AF37]/30 text-[#FFF8E7]'
    : isLuxury
      ? 'bg-neutral-950 border-amber-500/25 text-amber-50'
      : isDark
        ? 'bg-slate-900 border-slate-700/80 text-white'
        : 'bg-white border-slate-200 text-slate-900';

  const headerSurface = isRoyal
    ? 'bg-[#001233] border-[#D4AF37]/20'
    : isLuxury
      ? 'bg-black/80 border-amber-500/20'
      : isDark
        ? 'bg-slate-950/80 border-slate-800'
        : 'bg-slate-50 border-slate-200';

  const panelSurface = isRoyal
    ? 'bg-[#002159]/70 border-[#D4AF37]/20'
    : isLuxury
      ? 'bg-neutral-900/80 border-amber-500/15'
      : isDark
        ? 'bg-slate-950/60 border-slate-800'
        : 'bg-slate-50/90 border-slate-200';

  const mutedText = isRoyal
    ? 'text-[#E5D7B3]/75'
    : isLuxury
      ? 'text-neutral-400'
      : isDark
        ? 'text-slate-400'
        : 'text-slate-500';

  const controlBtnSurface = isRoyal
    ? 'bg-[#002868] hover:bg-[#003380] text-[#FFF8E7] border-[#D4AF37]/25'
    : isLuxury
      ? 'bg-neutral-900 hover:bg-neutral-800 text-amber-100 border-amber-500/25'
      : isDark
        ? 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700'
        : 'bg-white hover:bg-slate-100 text-slate-700 border-slate-300';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-1.5 sm:p-4 bg-slate-950/80 backdrop-blur-md animate-in fade-in duration-200">
      <div className={`w-full max-w-4xl max-h-[95dvh] rounded-2xl sm:rounded-3xl shadow-2xl flex flex-col overflow-hidden border ${modalSurface}`}>
        <div className={`h-1 w-full shrink-0 ${
          isRoyal || isLuxury
            ? 'bg-gradient-to-r from-amber-500 via-yellow-400 to-amber-600'
            : 'bg-gradient-to-r from-teal-500 via-cyan-500 to-indigo-500'
        }`} />

        {/* HEADER */}
        <div className={`p-3 sm:p-4 border-b flex flex-wrap justify-between items-center gap-2.5 ${headerSurface}`}>
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={onClose}
              className={`min-h-[40px] px-3 py-2 rounded-xl border transition-colors flex items-center gap-1.5 text-xs font-bold cursor-pointer shrink-0 whitespace-nowrap ${controlBtnSurface}`}
            >
              <ArrowLeft className="w-4 h-4" />
              <span className="hidden xs:inline">Grid</span>
            </button>

            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className={`text-lg sm:text-2xl font-black tracking-tight font-mono tabular-nums ${
                  isRoyal || isLuxury ? 'text-amber-400' : 'text-teal-600 dark:text-teal-400'
                }`}>
                  Seat #{seat.seatNumber}
                </span>
                <Badge status={seat.status} />
              </div>
              <p className={`text-[11px] font-medium mt-0.5 truncate tabular-nums ${mutedText}`}>
                Cabin {seat.cabinId || 'General'} · ₹{seat.price || 0} · {seat.type || 'Regular'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => handlePrintSeatDossier('COMPACT_A5')}
              className={`min-h-[40px] px-3 py-2 rounded-xl border text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap shrink-0 ${controlBtnSurface}`}
              title="Print Seat Verification Slip"
            >
              <Printer className="w-4 h-4" />
              <span className="hidden sm:inline">Print Slip</span>
            </button>

            {isOccupied && (
              <button
                type="button"
                onClick={() => onVacateClick(seat)}
                className="min-h-[40px] px-3 py-2 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 border border-rose-500/30 text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap shrink-0"
              >
                <UserMinus className="w-4 h-4" />
                <span>Vacate</span>
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              aria-label="Close seat details"
              className={`min-h-[40px] min-w-[40px] p-2 rounded-xl border flex items-center justify-center transition-colors cursor-pointer shrink-0 ${controlBtnSurface}`}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* NAVIGATION TABS */}
        <div className={`flex overflow-x-auto no-scrollbar border-b px-3 sm:px-5 gap-1 text-xs font-bold ${headerSurface}`}>
          <button
            type="button"
            onClick={() => setActiveTab('OVERVIEW')}
            className={`min-h-[44px] py-2.5 px-3.5 border-b-2 transition-colors cursor-pointer flex items-center gap-2 shrink-0 whitespace-nowrap ${
              activeTab === 'OVERVIEW'
                ? (isRoyal || isLuxury
                    ? 'border-amber-400 text-amber-400'
                    : 'border-teal-600 dark:border-teal-400 text-teal-700 dark:text-teal-400')
                : `border-transparent ${mutedText} hover:opacity-100`
            }`}
          >
            <Armchair className="w-4 h-4" />
            <span>Seat Overview</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('LOGS')}
            className={`min-h-[44px] py-2.5 px-3.5 border-b-2 transition-colors cursor-pointer flex items-center gap-2 shrink-0 whitespace-nowrap ${
              activeTab === 'LOGS'
                ? (isRoyal || isLuxury
                    ? 'border-amber-400 text-amber-400'
                    : 'border-teal-600 dark:border-teal-400 text-teal-700 dark:text-teal-400')
                : `border-transparent ${mutedText} hover:opacity-100`
            }`}
          >
            <History className="w-4 h-4" />
            <span className="tabular-nums">Audit History ({unifiedAuditTimeline.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('CALENDAR')}
            className={`min-h-[44px] py-2.5 px-3.5 border-b-2 transition-colors cursor-pointer flex items-center gap-2 shrink-0 whitespace-nowrap ${
              activeTab === 'CALENDAR'
                ? (isRoyal || isLuxury
                    ? 'border-amber-400 text-amber-400'
                    : 'border-teal-600 dark:border-teal-400 text-teal-700 dark:text-teal-400')
                : `border-transparent ${mutedText} hover:opacity-100`
            }`}
          >
            <Calendar className="w-4 h-4" />
            <span>35-Day Calendar</span>
          </button>
        </div>

        {/* MODAL BODY */}
        <div className="flex-1 overflow-y-auto p-3.5 sm:p-5 space-y-4 sm:space-y-5">
          {activeTab === 'OVERVIEW' && (
            !seatDetails ? (
              <div className="space-y-4">
                <div className={`p-5 rounded-2xl border ${panelSurface} space-y-4`}>
                  <div className="flex items-center gap-4">
                    <div className="w-20 h-24 rounded-xl bg-slate-500/15 shrink-0" />
                    <div className="space-y-2 flex-1">
                      <div className="w-48 h-5 bg-slate-500/15 rounded" />
                      <div className="w-32 h-4 bg-slate-500/15 rounded" />
                    </div>
                  </div>
                </div>
              </div>
            ) : (
            <div className="space-y-5">
              {/* ACTIVE MEMBER OCCUPANCY */}
              {isCurrentlyActive ? (
                <div className={`p-4 sm:p-5 rounded-2xl border space-y-4 ${
                  isDark
                    ? 'bg-emerald-950/20 border-emerald-500/30'
                    : 'bg-emerald-50/60 border-emerald-200'
                }`}>
                  <div className="flex items-center justify-between gap-2 text-xs font-semibold">
                    <span className="text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
                      <User className="w-4 h-4" />
                      Active Member · सक्रिय सदस्य
                    </span>
                    <span className={`font-mono text-[11px] font-bold uppercase ${mutedText}`}>
                      {seat.status}
                    </span>
                  </div>

                  <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                    <div className="flex items-center gap-3.5 sm:gap-4 min-w-0">
                      <button
                        type="button"
                        onClick={() => handleOpenPhotoFullscreen(occupant)}
                        className="relative group cursor-pointer shrink-0 text-left"
                        title="Click to view full photo & edit member"
                      >
                        <div className="w-20 h-26 sm:w-24 sm:h-30 rounded-xl overflow-hidden bg-slate-900 border-2 border-emerald-500/50 shadow-sm relative transition-transform duration-200 group-hover:scale-[1.03]">
                          {occupant?.photoUrl ? (
                            <img
                              src={convertGoogleDriveUrlToDirect(occupant.photoUrl)}
                              alt={occupantName}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover select-none"
                            />
                          ) : (
                            <div className="w-full h-full flex flex-col items-center justify-center p-2 text-center bg-emerald-950/30 text-emerald-400">
                              <User className="w-7 h-7 mb-1 opacity-60" />
                              <span className="text-lg font-black text-white">{(occupantName || 'U').charAt(0).toUpperCase()}</span>
                            </div>
                          )}
                        </div>
                        {occupant?.photoUrl && (
                          <span className="absolute -bottom-1 -right-1 p-1 bg-emerald-600 text-white rounded-lg shadow border border-white/30">
                            <ZoomIn className="w-3 h-3" />
                          </span>
                        )}
                      </button>

                      <div className="space-y-1 min-w-0">
                        <h4 className="text-lg sm:text-xl font-black tracking-tight truncate">
                          {occupantName}
                        </h4>
                        <p className="text-xs sm:text-sm font-mono font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                          {occupantPhone}
                        </p>
                        {occupant?.id && (
                          <p className={`text-[11px] font-mono tabular-nums ${mutedText}`}>
                            ID: {occupant.id}{occupant.pin ? ` · PIN: ${occupant.pin}` : ''}
                          </p>
                        )}
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          {occupant?.photoUrl && (
                            <button
                              type="button"
                              onClick={() => handleOpenPhotoFullscreen(occupant)}
                              className="min-h-[32px] px-2.5 py-1 rounded-lg border border-teal-500/30 bg-teal-500/10 text-teal-700 dark:text-teal-300 text-[11px] font-bold flex items-center gap-1 cursor-pointer hover:bg-teal-500/20"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              <span>Full Photo</span>
                            </button>
                          )}
                          {occupant && (
                            <button
                              type="button"
                              onClick={() => {
                                onClose();
                                window.dispatchEvent(new CustomEvent('OPEN_MEMBER_EDIT_MODAL', { detail: occupant }));
                              }}
                              className="min-h-[32px] px-2.5 py-1 rounded-lg bg-indigo-500/15 hover:bg-indigo-500/25 text-indigo-700 dark:text-indigo-300 border border-indigo-500/30 text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-colors"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                              <span>Edit Member</span>
                            </button>
                          )}
                        </div>
                      </div>
                    </div>

                    {occupantPhone && occupantPhone !== 'N/A' && (
                      <div className="flex gap-2 w-full sm:w-auto shrink-0">
                        <a
                          href={`tel:${occupantPhone}`}
                          className="flex-1 sm:flex-initial min-h-[42px] px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                        >
                          <Phone className="w-4 h-4" />
                          <span>Call</span>
                        </a>
                        <a
                          href={buildWhatsappLink('ACTIVE', occupantName, occupantPhone)}
                          target="_blank"
                          rel="noreferrer"
                          className="flex-1 sm:flex-initial min-h-[42px] px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                        >
                          <MessageSquare className="w-4 h-4" />
                          <span>WhatsApp</span>
                        </a>
                      </div>
                    )}
                  </div>

                  {seatDetails?.booking && (
                    <div className={`p-3.5 rounded-xl border space-y-2 ${panelSurface}`}>
                      <div className="flex flex-wrap justify-between items-center gap-2 text-xs font-bold tabular-nums">
                        <span>
                          Plan: ₹{Number(seatDetails.booking.amount || 0).toLocaleString('en-IN')} · {seatDetails.booking.paymentMode || 'N/A'} · Rec #{seatDetails.booking.receiptNo || 'N/A'}
                        </span>
                        <span className="text-emerald-600 dark:text-emerald-400 font-extrabold">
                          {seatDetails.daysRemaining} Days Left
                        </span>
                      </div>

                      <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                        <div
                          className="h-full transition-all duration-300 bg-emerald-500 rounded-full"
                          style={{ width: `${seatDetails.percentage}%` }}
                        />
                      </div>

                      <div className={`flex justify-between text-[11px] font-mono tabular-nums ${mutedText}`}>
                        <span>Start: {seatDetails.booking.startDate ? String(seatDetails.booking.startDate).split('T')[0] : 'N/A'}</span>
                        <span>End: {seatDetails.booking.endDate ? String(seatDetails.booking.endDate).split('T')[0] : 'N/A'}</span>
                      </div>
                    </div>
                  )}
                </div>
              ) : isExpiredSeat ? (
                /* EXPIRED MEMBER DOSSIER */
                <div className={`p-4 sm:p-5 rounded-2xl border space-y-4 ${
                  isDark
                    ? 'bg-amber-950/25 border-amber-500/40'
                    : 'bg-amber-50/80 border-amber-300'
                }`}>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold">
                    <span className="text-amber-700 dark:text-amber-400 flex items-center gap-1.5">
                      <AlertCircle className="w-4 h-4" />
                      Expired Member · सदस्यता समाप्त
                    </span>
                    <span className="text-rose-600 dark:text-rose-400 font-mono text-[11px] font-extrabold tabular-nums">
                      {seatDetails?.daysExpired ? `${seatDetails.daysExpired} Days Overdue` : 'EXPIRED'}
                    </span>
                  </div>

                  <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                    <div className="flex items-center gap-3.5 sm:gap-4 min-w-0">
                      <button
                        type="button"
                        onClick={() => handleOpenPhotoFullscreen(occupant)}
                        className="relative group cursor-pointer shrink-0 text-left"
                        title="Click to view full photo"
                      >
                        <div className="w-20 h-26 sm:w-24 sm:h-30 rounded-xl overflow-hidden bg-slate-900 border-2 border-amber-500/50 shadow-sm relative transition-transform duration-200 group-hover:scale-[1.03]">
                          {occupant?.photoUrl ? (
                            <img
                              src={convertGoogleDriveUrlToDirect(occupant.photoUrl)}
                              alt={occupantName}
                              className="w-full h-full object-cover select-none"
                              referrerPolicy="no-referrer"
                            />
                          ) : (
                            <div className="w-full h-full flex flex-col items-center justify-center p-2 text-center bg-amber-950/30 text-amber-400">
                              <User className="w-7 h-7 mb-1 opacity-60" />
                              <span className="text-lg font-black text-white">{(occupantName || 'E').charAt(0).toUpperCase()}</span>
                            </div>
                          )}
                        </div>
                        {occupant?.photoUrl && (
                          <span className="absolute -bottom-1 -right-1 p-1 bg-amber-600 text-white rounded-lg shadow border border-white/25">
                            <ZoomIn className="w-3 h-3" />
                          </span>
                        )}
                      </button>

                      <div className="space-y-1 min-w-0">
                        <h4 className="text-lg sm:text-xl font-black tracking-tight truncate">{occupantName}</h4>
                        <p className="text-xs sm:text-sm font-mono font-bold text-amber-700 dark:text-amber-300 tabular-nums">
                          {occupantPhone}
                        </p>
                        {occupant?.id && (
                          <p className={`text-[11px] font-mono tabular-nums ${mutedText}`}>
                            ID: {occupant.id}{occupant.pin ? ` · PIN: ${occupant.pin}` : ''}
                          </p>
                        )}
                        {occupant?.photoUrl && (
                          <button
                            type="button"
                            onClick={() => handleOpenPhotoFullscreen(occupant)}
                            className="text-[11px] font-bold text-amber-700 dark:text-amber-400 hover:underline flex items-center gap-1 pt-0.5 cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>View Full Photo</span>
                          </button>
                        )}
                      </div>
                    </div>

                    {occupantPhone && occupantPhone !== 'N/A' && (
                      <div className="flex gap-2 w-full sm:w-auto shrink-0">
                        <a
                          href={`tel:${occupantPhone}`}
                          className="flex-1 sm:flex-initial min-h-[44px] px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                        >
                          <Phone className="w-4 h-4" />
                          <span>Call</span>
                        </a>
                        <a
                          href={buildWhatsappLink('EXPIRED', occupantName, occupantPhone)}
                          target="_blank"
                          rel="noreferrer"
                          className="flex-1 sm:flex-initial min-h-[44px] px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                          title="Send WhatsApp Expiry Reminder with App Link"
                        >
                          <MessageSquare className="w-4 h-4" />
                          <span>WhatsApp + Link</span>
                        </a>
                      </div>
                    )}
                  </div>

                  {seatDetails?.booking && (
                    <div className={`p-3.5 rounded-xl border space-y-1.5 text-xs ${panelSurface}`}>
                      <div className="flex flex-wrap justify-between items-center gap-2 font-bold tabular-nums">
                        <span>
                          Plan: ₹{Number(seatDetails.booking.amount || 0).toLocaleString('en-IN')} · {seatDetails.booking.paymentMode || 'N/A'} · Rec #{seatDetails.booking.receiptNo || 'N/A'}
                        </span>
                        <span className="text-rose-600 dark:text-rose-400 font-extrabold">
                          Expired: {seatDetails.booking.endDate ? String(seatDetails.booking.endDate).split('T')[0] : 'N/A'}
                        </span>
                      </div>
                      <p className={`text-[11px] font-mono tabular-nums ${mutedText}`}>
                        Started: {seatDetails.booking.startDate ? String(seatDetails.booking.startDate).split('T')[0] : 'N/A'}
                      </p>
                    </div>
                  )}

                  {onRenewClick && occupant && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onRenewClick(occupant, seat);
                      }}
                      className="w-full min-h-[44px] py-2.5 px-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer transition-colors"
                    >
                      <RefreshCw className="w-4 h-4" />
                      <span>Renew Member Plan (रिन्यू करें)</span>
                    </button>
                  )}
                </div>
              ) : null}

              {/* VACANT / FUTURE BOOKING BANNER */}
              {!isCurrentlyActive && (
                <div className={`p-4 sm:p-5 rounded-2xl border ${
                  futureBookingInfo
                    ? 'bg-indigo-500/10 border-indigo-500/30'
                    : panelSurface
                }`}>
                  {futureBookingInfo ? (
                    <div className="flex flex-col sm:flex-row items-center gap-4 text-center sm:text-left">
                      {futureBookingInfo.user?.photoUrl && (
                        <button
                          type="button"
                          onClick={() => handleOpenPhotoFullscreen(futureBookingInfo.user)}
                          className="relative group cursor-pointer shrink-0"
                        >
                          <div className="w-16 h-20 rounded-xl overflow-hidden border-2 border-indigo-500/40">
                            <img
                              src={convertGoogleDriveUrlToDirect(futureBookingInfo.user.photoUrl)}
                              alt={futureBookingInfo.user.name}
                              className="w-full h-full object-cover"
                              referrerPolicy="no-referrer"
                            />
                          </div>
                        </button>
                      )}
                      <div>
                        <h4 className="text-sm font-black text-indigo-600 dark:text-indigo-300">
                          Reserved for Future Booking (फ्यूचर बुकिंग)
                        </h4>
                        <p className="text-xs font-medium mt-1">
                          Booked by <strong>{futureBookingInfo.user?.name || 'Member'}</strong> · Starts {new Date(futureBookingInfo.booking.startDate).toLocaleDateString('en-IN')}
                        </p>
                        <p className={`text-[11px] mt-1 ${mutedText}`}>
                          You can shift an active member into this seat or directly assign below.
                        </p>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center gap-3.5">
                      <div className="w-11 h-11 rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                        <Armchair className="w-5 h-5" />
                      </div>
                      <div>
                        <h4 className="text-sm font-black text-emerald-700 dark:text-emerald-400">
                          Seat Available & Ready (सीट खाली है)
                        </h4>
                        <p className={`text-xs mt-0.5 ${mutedText}`}>
                          Seat #{seat.seatNumber} is open for direct admission, member assignment, or seat shift.
                        </p>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* SEAT OPERATIONS */}
              <div className="space-y-3">
                <p className={`text-[11px] font-bold uppercase tracking-wider ${mutedText}`}>
                  Seat Operations · सीट प्रबंधन
                </p>

                {isOccupied && seatDetails?.isExpired && (
                  <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-rose-700 dark:text-rose-300">
                    <div className="flex items-center gap-2.5">
                      <AlertCircle className="w-5 h-5 shrink-0" />
                      <div>
                        <p className="font-bold text-xs">Membership Expired (सदस्यता समाप्त)</p>
                        <p className="text-[11px] opacity-90">Renew this member&apos;s plan or vacate the seat.</p>
                      </div>
                    </div>
                    {onRenewClick && occupant && (
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onRenewClick(occupant, seat);
                        }}
                        className="min-h-[40px] px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        <span>Renew Plan</span>
                      </button>
                    )}
                  </div>
                )}

                {seat.isLocked && (
                  <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/35 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-amber-700 dark:text-amber-300 font-bold text-xs">
                        <Lock className="w-4 h-4" />
                        <span>Seat Locked by Admin (सीट लॉक है)</span>
                      </div>
                      <span className="text-[11px] font-mono font-bold text-amber-700 dark:text-amber-300">LOCKED</span>
                    </div>
                    <p className="text-sm font-semibold">
                      Reason: {seat.lockedReason || 'Reserved / Locked by Admin'}
                    </p>
                    <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2 pt-2 border-t border-amber-500/20 text-[11px]">
                      <span className={mutedText}>
                        Locked by {seat.lockedBy || 'Admin'}{seat.lockedAt ? ` · ${new Date(seat.lockedAt).toLocaleDateString('en-IN')}` : ''}
                      </span>
                      {onLockToggle && (
                        <button
                          type="button"
                          disabled={isLocking}
                          onClick={async () => {
                            setIsLocking(true);
                            try {
                              await onLockToggle(seat, false);
                            } finally {
                              setIsLocking(false);
                            }
                          }}
                          className="min-h-[40px] py-2 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors"
                        >
                          <Unlock className="w-4 h-4" />
                          <span>{isLocking ? 'Unlocking...' : 'Unlock Seat (अनलॉक करें)'}</span>
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {!seat.isLocked && showLockReasonInput && (
                  <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                        <Lock className="w-3.5 h-3.5" /> Lock Seat #{seat.seatNumber}
                      </span>
                      <button
                        type="button"
                        onClick={() => setShowLockReasonInput(false)}
                        className={`text-xs font-semibold cursor-pointer ${mutedText} hover:underline`}
                      >
                        Cancel
                      </button>
                    </div>
                    <input
                      type="text"
                      value={lockReason}
                      onChange={e => setLockReason(e.target.value)}
                      placeholder="Reason for locking (e.g., VIP Reserve, Admin Hold)..."
                      className={`w-full min-h-[42px] px-3 py-2 rounded-xl text-xs font-semibold border outline-none ${
                        isDark ? 'bg-slate-900 border-slate-700 text-white' : 'bg-white border-slate-300 text-slate-900'
                      }`}
                    />
                    <div className="flex gap-1.5 flex-wrap">
                      {['Admin Reserve', 'VIP Hold', 'Cleaning / Inspection', 'Payment Dispute'].map(r => (
                        <button
                          key={r}
                          type="button"
                          onClick={() => setLockReason(r)}
                          className="px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-amber-500/15 text-amber-800 dark:text-amber-200 border border-amber-500/30 hover:bg-amber-500/25 cursor-pointer"
                        >
                          {r}
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      disabled={isLocking}
                      onClick={async () => {
                        if (onLockToggle) {
                          setIsLocking(true);
                          try {
                            await onLockToggle(seat, true, lockReason);
                            setShowLockReasonInput(false);
                          } finally {
                            setIsLocking(false);
                          }
                        }
                      }}
                      className="w-full min-h-[44px] py-2.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-bold text-xs flex items-center justify-center gap-2 cursor-pointer transition-colors"
                    >
                      <Lock className="w-4 h-4" />
                      <span>{isLocking ? 'Locking...' : 'Confirm Lock Seat (सीट लॉक करें)'}</span>
                    </button>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {isOccupied ? (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          onShiftClick(seat);
                          onClose();
                        }}
                        className="min-h-[46px] px-4 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs flex items-center justify-center gap-2 cursor-pointer transition-colors"
                      >
                        <RefreshCw className="w-4 h-4" />
                        <span>Shift Member (सीट बदलें)</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => onVacateClick(seat)}
                        className="min-h-[46px] px-4 py-3 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs flex items-center justify-center gap-2 cursor-pointer transition-colors"
                      >
                        <UserMinus className="w-4 h-4" />
                        <span>Vacate Seat (सीट खाली करें)</span>
                      </button>
                    </>
                  ) : (
                    <>
                      {!seat.isLocked && onDirectAdmissionClick && (
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onDirectAdmissionClick(seat);
                          }}
                          className={`min-h-[46px] px-4 py-3 rounded-xl font-bold text-xs flex items-center justify-center gap-2 cursor-pointer transition-colors sm:col-span-2 ${
                            isRoyal || isLuxury
                              ? 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                              : 'bg-teal-600 hover:bg-teal-500 text-white'
                          }`}
                        >
                          <FileText className="w-4 h-4" />
                          <span>Direct Admission Form (नया एडमिशन)</span>
                        </button>
                      )}

                      {!seat.isLocked && (
                        <button
                          type="button"
                          onClick={() => {
                            onAssignClick(seat);
                            onClose();
                          }}
                          className="min-h-[46px] px-4 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center justify-center gap-2 cursor-pointer transition-colors"
                        >
                          <UserPlus className="w-4 h-4" />
                          <span>Assign Active Member (आवंटित करें)</span>
                        </button>
                      )}

                      {!seat.isLocked && (
                        <button
                          type="button"
                          onClick={() => {
                            onShiftClick(seat);
                            onClose();
                          }}
                          className="min-h-[46px] px-4 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs flex items-center justify-center gap-2 cursor-pointer transition-colors"
                        >
                          <RefreshCw className="w-4 h-4" />
                          <span>Shift Member Here (यहाँ शिफ्ट करें)</span>
                        </button>
                      )}

                      {onLockToggle && (
                        <button
                          type="button"
                          onClick={() => {
                            if (seat.isLocked) {
                              onLockToggle(seat, false);
                            } else {
                              setShowLockReasonInput(!showLockReasonInput);
                            }
                          }}
                          className={`min-h-[44px] px-4 py-2.5 rounded-xl font-bold text-xs flex items-center justify-center gap-2 cursor-pointer transition-colors sm:col-span-2 border ${
                            seat.isLocked
                              ? 'bg-emerald-600 hover:bg-emerald-500 text-white border-emerald-500'
                              : 'bg-amber-500/15 hover:bg-amber-500/25 text-amber-700 dark:text-amber-300 border-amber-500/35'
                          }`}
                        >
                          {seat.isLocked ? (
                            <>
                              <Unlock className="w-4 h-4" />
                              <span>Unlock Seat (सीट अनलॉक करें)</span>
                            </>
                          ) : (
                            <>
                              <Lock className="w-4 h-4" />
                              <span>Lock Seat (सीट लॉक करें)</span>
                            </>
                          )}
                        </button>
                      )}
                    </>
                  )}
                </div>
              </div>
            </div>
            )
          )}

          {activeTab === 'LOGS' && (
            <div className="space-y-4 min-w-0">
              {/* Audit KPI Summary */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className={`p-3 rounded-xl border ${panelSurface}`}>
                  <span className={`text-[10px] font-bold uppercase tracking-wider block ${mutedText}`}>Total Events</span>
                  <div className="flex items-baseline justify-between mt-1">
                    <span className="text-lg font-black tabular-nums">{auditSummaryStats.totalEvents}</span>
                    <Activity className="w-4 h-4 text-teal-500" />
                  </div>
                </div>
                <div className={`p-3 rounded-xl border ${panelSurface}`}>
                  <span className={`text-[10px] font-bold uppercase tracking-wider block ${mutedText}`}>Unique Members</span>
                  <div className="flex items-baseline justify-between mt-1">
                    <span className="text-lg font-black tabular-nums text-emerald-600 dark:text-emerald-400">{auditSummaryStats.uniqueMembers}</span>
                    <Users className="w-4 h-4 text-emerald-500" />
                  </div>
                </div>
                <div className={`p-3 rounded-xl border ${panelSurface}`}>
                  <span className={`text-[10px] font-bold uppercase tracking-wider block ${mutedText}`}>Expiries / Vacates</span>
                  <div className="flex items-baseline justify-between mt-1">
                    <span className="text-lg font-black tabular-nums text-amber-600 dark:text-amber-400">
                      {auditSummaryStats.expiredCount + auditSummaryStats.vacatedCount}
                    </span>
                    <AlertCircle className="w-4 h-4 text-amber-500" />
                  </div>
                </div>
                <div className={`p-3 rounded-xl border ${panelSurface}`}>
                  <span className={`text-[10px] font-bold uppercase tracking-wider block ${mutedText}`}>Seat Revenue</span>
                  <div className="flex items-baseline justify-between mt-1">
                    <span className="text-lg font-black tabular-nums text-indigo-600 dark:text-indigo-400">
                      ₹{auditSummaryStats.totalRevenue.toLocaleString('en-IN')}
                    </span>
                    <FileText className="w-4 h-4 text-indigo-500" />
                  </div>
                </div>
              </div>

              {/* Search, Sort & Copy */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="relative flex-1 min-w-0">
                  <Search className={`w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 ${mutedText}`} />
                  <input
                    type="text"
                    placeholder="Search member, phone, action, receipt..."
                    value={logSearch}
                    onChange={e => setLogSearch(e.target.value)}
                    className={`w-full min-h-[42px] pl-9 pr-8 py-2 rounded-xl text-xs outline-none border font-medium ${
                      isDark ? 'bg-slate-950 border-slate-700 text-white focus:border-teal-500' : 'bg-white border-slate-300 text-slate-900 focus:border-teal-500'
                    }`}
                  />
                  {logSearch && (
                    <button
                      type="button"
                      onClick={() => setLogSearch('')}
                      className={`absolute right-2.5 top-1/2 -translate-y-1/2 cursor-pointer ${mutedText}`}
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setLogSortOrder(prev => prev === 'NEWEST' ? 'OLDEST' : 'NEWEST')}
                    className={`min-h-[42px] px-3 py-2 rounded-xl text-xs font-bold border flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap ${controlBtnSurface}`}
                  >
                    <ArrowUpDown className="w-3.5 h-3.5" />
                    <span>{logSortOrder === 'NEWEST' ? 'Newest' : 'Oldest'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      const summaryText = [
                        `Seat ${seat.seatNumber} (Cabin ${seat.cabinId}) - Audit Summary`,
                        `Total Events: ${auditSummaryStats.totalEvents} | Unique Members: ${auditSummaryStats.uniqueMembers} | Revenue: ₹${auditSummaryStats.totalRevenue}`,
                        '---',
                        ...seatLogs.slice(0, 30).map(l =>
                          `${l.timestamp ? new Date(l.timestamp).toLocaleString() : 'N/A'} | [${l.action}] ${l.userName}${l.userPhone ? ` (${l.userPhone})` : ''} | By: ${l.actionByName}${l.notes ? ` | ${l.notes}` : ''}`
                        )
                      ].join('\n');
                      navigator.clipboard?.writeText(summaryText).then(() => {
                        setCopiedAudit(true);
                        setTimeout(() => setCopiedAudit(false), 2000);
                      }).catch(() => {});
                    }}
                    className={`min-h-[42px] px-3 py-2 rounded-xl text-xs font-bold border flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap ${
                      copiedAudit ? 'bg-emerald-600 border-emerald-500 text-white' : controlBtnSurface
                    }`}
                  >
                    {copiedAudit ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedAudit ? 'Copied' : 'Copy Log'}</span>
                  </button>
                </div>
              </div>

              {/* Filter Buttons */}
              <div className="flex flex-wrap items-center gap-1.5">
                {([
                  { id: 'ALL', label: 'All', count: auditSummaryStats.totalEvents },
                  { id: 'ASSIGNED', label: 'Assigned', count: auditSummaryStats.assignedCount },
                  { id: 'SWAPPED', label: 'Shifted', count: auditSummaryStats.swappedCount },
                  { id: 'EXPIRED', label: 'Expired', count: auditSummaryStats.expiredCount },
                  { id: 'VACATED', label: 'Vacated', count: auditSummaryStats.vacatedCount }
                ] as const).map(flt => (
                  <button
                    key={flt.id}
                    type="button"
                    onClick={() => setLogActionFilter(flt.id)}
                    className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors cursor-pointer flex items-center gap-1.5 tabular-nums ${
                      logActionFilter === flt.id
                        ? (isRoyal || isLuxury
                            ? 'bg-amber-500 border-amber-400 text-slate-950'
                            : 'bg-slate-900 dark:bg-white border-slate-900 dark:border-white text-white dark:text-slate-950')
                        : controlBtnSurface
                    }`}
                  >
                    <span>{flt.label}</span>
                    <span className="opacity-75">({flt.count})</span>
                  </button>
                ))}
              </div>

              {/* Audit Feed */}
              {seatLogs.length === 0 ? (
                <div className={`p-8 text-center text-xs font-medium border border-dashed rounded-2xl ${panelSurface} ${mutedText}`}>
                  No audit events match this filter for Seat #{seat.seatNumber}.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {seatLogs.map(l => {
                    const isExpanded = expandedLogId === l.id;
                    const statusColor =
                      l.actionCategory === 'ASSIGNED' ? 'text-emerald-600 dark:text-emerald-400' :
                      l.actionCategory === 'SWAPPED' ? 'text-indigo-600 dark:text-indigo-400' :
                      l.actionCategory === 'EXPIRED' ? 'text-amber-600 dark:text-amber-400' :
                      'text-rose-600 dark:text-rose-400';

                    const parsedTime = l.timestamp ? new Date(l.timestamp) : null;
                    const validTime = parsedTime && !isNaN(parsedTime.getTime()) ? parsedTime : null;

                    return (
                      <div key={l.id} className={`p-3.5 rounded-xl border space-y-2 ${panelSurface}`}>
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                          <div className="flex items-center gap-3 min-w-0">
                            {l.userObj?.photoUrl ? (
                              <button
                                type="button"
                                onClick={() => handleOpenPhotoFullscreen(l.userObj)}
                                className="w-10 h-10 rounded-lg overflow-hidden border border-slate-400/30 shrink-0 cursor-pointer"
                                title="View Member Photo"
                              >
                                <img
                                  src={convertGoogleDriveUrlToDirect(l.userObj.photoUrl)}
                                  alt={l.userName}
                                  className="w-full h-full object-cover"
                                  referrerPolicy="no-referrer"
                                />
                              </button>
                            ) : (
                              <div className={`w-10 h-10 rounded-lg border flex items-center justify-center font-black text-sm shrink-0 ${controlBtnSurface}`}>
                                {(l.userName || 'S').charAt(0).toUpperCase()}
                              </div>
                            )}

                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-2 flex-wrap text-xs">
                                <span className={`font-extrabold uppercase tracking-wide ${statusColor}`}>
                                  {l.action}
                                </span>
                                {l.receiptNo && (
                                  <span className={`font-mono text-[11px] ${mutedText}`}>· Rec #{l.receiptNo}</span>
                                )}
                                {typeof l.amount === 'number' && l.amount > 0 && (
                                  <span className="font-mono text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
                                    · ₹{l.amount.toLocaleString('en-IN')}
                                  </span>
                                )}
                              </div>
                              <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                                <span className="text-sm font-bold truncate">{l.userName}</span>
                                {l.userPhone && l.userPhone !== 'N/A' && (
                                  <span className={`text-xs font-mono tabular-nums ${mutedText}`}>· {l.userPhone}</span>
                                )}
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center justify-between sm:justify-end gap-2 shrink-0">
                            <div className={`text-left sm:text-right text-[11px] font-mono tabular-nums ${mutedText}`}>
                              <span className="block font-semibold">By {l.actionByName}</span>
                              <span className="block">
                                {validTime ? validTime.toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : 'N/A'}
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => setExpandedLogId(isExpanded ? null : l.id)}
                              className={`min-h-[36px] min-w-[36px] p-1.5 rounded-lg border flex items-center justify-center cursor-pointer transition-colors ${controlBtnSurface}`}
                              title="Show/Hide Member Details"
                            >
                              {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                            </button>
                          </div>
                        </div>

                        {(l.startDate || l.endDate || l.notes) && (
                          <div className={`flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-black/5 dark:border-white/5 text-[11px] ${mutedText}`}>
                            <p className="font-medium break-words flex-1 min-w-0">{l.notes || ''}</p>
                            {(l.startDate || l.endDate) && (
                              <span className="font-mono font-semibold shrink-0 tabular-nums">
                                {l.startDate ? String(l.startDate).split('T')[0] : '—'} → {l.endDate ? String(l.endDate).split('T')[0] : '—'}
                              </span>
                            )}
                          </div>
                        )}

                        {isExpanded && (
                          <div className="pt-2.5 border-t border-dashed border-black/10 dark:border-white/10 flex flex-wrap items-center justify-between gap-2">
                            <div className={`text-[11px] font-mono tabular-nums ${mutedText}`}>
                              {[
                                l.userObj?.id ? `ID: ${l.userObj.id}` : '',
                                l.userObj?.status ? `Status: ${l.userObj.status}` : '',
                                l.userObj?.pin && isAdminOrAbove ? `PIN: ${l.userObj.pin}` : ''
                              ].filter(Boolean).join(' · ')}
                            </div>
                            <div className="flex items-center gap-1.5 flex-wrap">
                              {l.userPhone && l.userPhone !== 'N/A' && (
                                <>
                                  <a
                                    href={`tel:${l.userPhone}`}
                                    className="min-h-[36px] px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold flex items-center gap-1"
                                  >
                                    <Phone className="w-3.5 h-3.5" /> Call
                                  </a>
                                  <a
                                    href={buildWhatsappLink('HISTORY', l.userName, l.userPhone)}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="min-h-[36px] px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1"
                                  >
                                    <MessageSquare className="w-3.5 h-3.5" /> WhatsApp
                                  </a>
                                </>
                              )}
                              {onRenewClick && l.userObj && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    onClose();
                                    onRenewClick(l.userObj!, seat);
                                  }}
                                  className="min-h-[36px] px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold flex items-center gap-1 cursor-pointer"
                                >
                                  <RefreshCw className="w-3.5 h-3.5" /> Renew
                                </button>
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {activeTab === 'CALENDAR' && (
            <div className="space-y-4">
              <div className="flex flex-wrap justify-between items-center gap-2">
                <h5 className="text-xs font-bold uppercase tracking-wider">
                  35-Day Availability Projection
                </h5>
                <div className={`flex gap-4 text-xs font-semibold ${mutedText}`}>
                  <span className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-xs bg-emerald-500"></span> Free
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-xs bg-rose-500"></span> Booked
                  </span>
                </div>
              </div>

              <div className={`grid grid-cols-7 gap-1.5 sm:gap-2 p-3 sm:p-4 rounded-2xl border ${panelSurface}`}>
                {thirtyFiveDays.map((d, i) => (
                  <div
                    key={i}
                    className={`p-2 rounded-xl border text-center font-mono tabular-nums ${
                      d.isBooked
                        ? 'bg-rose-500/15 border-rose-500/30 text-rose-600 dark:text-rose-400 font-bold'
                        : 'bg-emerald-500/10 border-emerald-500/25 text-emerald-700 dark:text-emerald-300 font-semibold'
                    } ${d.isToday ? 'ring-2 ring-teal-500' : ''}`}
                  >
                    <span className="text-[9px] opacity-70 block uppercase">
                      {d.date.toLocaleDateString('en-US', { weekday: 'short' })}
                    </span>
                    <span className="text-sm font-black">{d.dayNum}</span>
                    <span className="text-[8px] uppercase block opacity-80 mt-0.5">
                      {d.isBooked ? 'Booked' : 'Free'}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* FOOTER */}
        <div className={`p-3 sm:p-4 border-t flex flex-wrap justify-between items-center gap-2 ${headerSurface}`}>
          <button
            type="button"
            onClick={onClose}
            className={`min-h-[42px] px-4 py-2 rounded-xl border text-xs font-bold cursor-pointer transition-colors ${controlBtnSurface}`}
          >
            Close (बंद करें)
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => handlePrintSeatDossier('COMPACT_A5')}
              className={`min-h-[42px] px-3.5 py-2 rounded-xl border text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap ${controlBtnSurface}`}
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Compact Slip</span>
            </button>
            <button
              type="button"
              onClick={() => handlePrintSeatDossier('A4')}
              className={`min-h-[42px] px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap ${
                isRoyal || isLuxury
                  ? 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                  : 'bg-slate-900 hover:bg-slate-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white'
              }`}
            >
              <Printer className="w-3.5 h-3.5" />
              <span>A4 Dossier</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
});
