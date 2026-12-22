import React, { useState, useMemo, useEffect, useRef, Suspense } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  Armchair, Calendar as CalendarIcon, Filter, 
  ChevronLeft, ChevronRight, Info, CheckCircle, XCircle, Grid, Hammer, AlertTriangle, RefreshCw, Shield, Zap, Clock,
  UserCheck, UserMinus, UserPlus, ShieldAlert, Search, LayoutGrid, Activity,
  Phone, MessageSquare, ArrowRight, ExternalLink, X, FileText, CheckCircle2,
  Lightbulb, Sparkles, Wind, Wifi, Lock, Unlock, CreditCard, Image as ImageIcon, List
} from 'lucide-react';
import { Seat, Booking, SeatStatus, Role, User, FlexibleBooking } from './types';
import { Card, Badge, AppTheme, Button, AlertDialog, DialogType } from './UI';
import { SeatGridSkeleton } from './src/components/SkeletonLoader';
import { MockDb } from './services/mockDb';
import { DedicatedSeatModal } from './src/components/DedicatedSeatModal';
import { openStudentPhotoLightbox } from './src/components/StudentPhotoLightboxModal';
import { convertGoogleDriveUrlToDirect } from './src/utils/studentPhotoHelper';
import { lazyWithRetry } from './src/utils/lazyWithRetry';
import {
  buildMemberRenewalIndex,
  getTodayISTStr,
  toISTDateStr,
  isBookingCancelledOrRejected,
  getBookingDueAmount
} from './src/utils/bookingHelper';

// Lazy-load secondary modal consoles to keep the interactive seat grid featherweight (<90KB)
const SeatShiftModal = lazyWithRetry(() => import('./src/components/SeatShiftModal').then(m => ({ default: m.SeatShiftModal })));
const SeatAssignModal = lazyWithRetry(() => import('./src/components/SeatAssignModal').then(m => ({ default: m.SeatAssignModal })));
const SeatRegistryAuditConsole = lazyWithRetry(() => import('./src/components/SeatRegistryAuditConsole').then(m => ({ default: m.SeatRegistryAuditConsole })));
import AddMemberModal from './AddMemberModal';



const SEAT_CONTENT_TRANSITION = {
  type: 'spring' as const,
  stiffness: 420,
  damping: 26,
  mass: 0.72,
};

const SEAT_OCCUPY_CARD_TRANSITION = {
  duration: 0.78,
  ease: [0.22, 1, 0.36, 1] as const,
};

const SEAT_IDLE_SPRING = {
  type: 'spring' as const,
  stiffness: 420,
  damping: 30,
};

const SeatOccupancyTransitionFX: React.FC<{ active: boolean; compact?: boolean }> = ({
  active,
  compact = false,
}) => (
  <AnimatePresence>
    {active && (
      <>
        {/* Expanding Emerald-to-Crimson Occupancy Shockwave Ring */}
        <motion.span
          key="occupy-ring"
          initial={{ opacity: 0.92, scale: 0.76 }}
          animate={{ opacity: 0, scale: 1.24 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.82, ease: [0.22, 1, 0.36, 1] }}
          className="pointer-events-none absolute inset-0 rounded-[inherit] border-2 border-red-400/90 z-30"
        />

        {/* Clipped Diagonal Glass Shimmer Sweep */}
        <span className="pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit] z-20">
          <motion.span
            key="occupy-shimmer"
            initial={{ x: '-130%', opacity: 0 }}
            animate={{ x: '165%', opacity: [0, 0.75, 0] }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.92, ease: [0.22, 1, 0.36, 1] }}
            className="absolute inset-y-0 -left-1/3 w-2/3 -skew-x-12 bg-gradient-to-r from-transparent via-white/55 to-transparent"
          />
        </span>

        {/* Crisp Floating Confirmation Pill */}
        <motion.span
          key="occupy-badge"
          initial={{ opacity: 0, y: 6, scale: 0.78 }}
          animate={{
            opacity: [0, 1, 1, 0],
            y: [6, -2, -5, -12],
            scale: [0.78, 1.05, 1, 0.94],
          }}
          exit={{ opacity: 0 }}
          transition={{ duration: 1.35, times: [0, 0.16, 0.72, 1], ease: 'easeOut' }}
          className={`pointer-events-none absolute ${
            compact ? '-top-2' : 'top-1.5'
          } left-1/2 -translate-x-1/2 z-30 px-2 py-0.5 rounded-full bg-red-600 text-white text-[8px] font-black uppercase tracking-wider shadow-lg ring-2 ring-white/80 whitespace-nowrap`}
        >
          Occupied
        </motion.span>
      </>
    )}
  </AnimatePresence>
);

interface SeatAvailabilityProps {
  seats: Seat[];
  bookings: Booking[];
  flexibleBookings?: FlexibleBooking[];
  users: User[];
  theme: AppTheme;
  currentUser?: any;
  onRefresh?: () => Promise<void>;
  onOpenAddMember?: (seat?: Seat) => void;
  onOpenActivationHub?: (member?: User, seat?: Seat) => void;
  setActiveTab?: (tab: string) => void;
}

const SeatAvailability: React.FC<SeatAvailabilityProps> = ({ 
  seats, 
  bookings, 
  flexibleBookings = [], 
  users, 
  theme, 
  currentUser, 
  onRefresh,
  onOpenAddMember,
  onOpenActivationHub,
  setActiveTab
}) => {
  const detailsRef = React.useRef<HTMLDivElement>(null);
  const [selectedCabin, setSelectedCabin] = useState('ALL');
  const [selectedSeat, setSelectedSeat] = useState<Seat | null>(null);
  const [isAddMemberOpen, setIsAddMemberOpen] = useState(false);
  const [targetAdmissionSeat, setTargetAdmissionSeat] = useState<Seat | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const handleOpenAdmissionForSeat = (seat: Seat | null) => {
    setTargetAdmissionSeat(seat);
    if (onOpenAddMember) {
      onOpenAddMember(seat || undefined);
    } else {
      setIsAddMemberOpen(true);
    }
  };

  // Interactive modal states
  const [shiftModalConfig, setShiftModalConfig] = useState<{
    isOpen: boolean;
    seat: Seat | null;
    mode: 'SHIFT_OUT' | 'SHIFT_IN';
  }>({
    isOpen: false,
    seat: null,
    mode: 'SHIFT_OUT'
  });

  const [assignModalConfig, setAssignModalConfig] = useState<{
    isOpen: boolean;
    seat: Seat | null;
  }>({
    isOpen: false,
    seat: null
  });

  // Seat Lock Modal State
  const [lockModalConfig, setLockModalConfig] = useState<{
    isOpen: boolean;
    seat: Seat | null;
    reason: string;
    isSubmitting: boolean;
  }>({
    isOpen: false,
    seat: null,
    reason: 'Admin Reserved',
    isSubmitting: false
  });

  // Controls & filters
  type SeatViewMode = 'GRID' | 'CARDS' | 'PHOTO' | 'DECK';
  const [preferredView, setPreferredViewState] = useState<SeatViewMode>(() => {
    try {
      const saved = localStorage.getItem('super100_seat_grid_view_mode');
      if (saved === 'GRID' || saved === 'CARDS' || saved === 'PHOTO' || saved === 'DECK') return saved;
    } catch {}
    return 'GRID';
  });
  const setPreferredView = (mode: SeatViewMode) => {
    setPreferredViewState(mode);
    try {
      localStorage.setItem('super100_seat_grid_view_mode', mode);
    } catch {}
  };
  const [lifecycleFilter, setLifecycleFilter] = useState<'ALL' | 'VACANT_ALL' | 'BOOKED' | 'PENDING_DUE' | 'LOCKED' | 'VACATED_RECENT' | 'VACANT_LONG'>('ALL');
  const SEATS_PER_PAGE = 30;
  const [seatPage, setSeatPage] = useState<number>(0);

  // Automated high-intensity audit report states
  const [isReportOpen, setIsReportOpen] = useState(false);
  const [reportCabin, setReportCabin] = useState<string>('ALL');
  const [reportIncludeVacant, setReportIncludeVacant] = useState<boolean>(true);
  const [reportIncludeNeverOccupied, setReportIncludeNeverOccupied] = useState<boolean>(true);
  const [reportIncludeRecentVacated, setReportIncludeRecentVacated] = useState<boolean>(true);
  const [reportIncludeAssigned, setReportIncludeAssigned] = useState<boolean>(true);
  const [reportSearchQuery, setReportSearchQuery] = useState<string>('');

  // High performance pre-indexed lookups for instant, lag-free seat rendering (Permanent active seats only)
  const activeApprovedBookingsMap = useMemo(() => {
    const map = new Map<string, Booking>();
    const todayStr = MockDb.getISTDate ? MockDb.getISTDate().split('T')[0] : new Date().toISOString().split('T')[0];
    (bookings || []).forEach(b => {
      if (!b || b.status !== 'APPROVED' || !b.seatId) return;
      if (b.memberstypetp === 'TEMPORARY' || b.bookingType === 'TEMPORARY') return;
      const eStr = (b.endDate || '').split('T')[0];
      if (eStr && eStr < todayStr) return;
      map.set(b.seatId, b);
      const sn = (b as any).seatNumber;
      if (sn) map.set(sn, b);
    });
    return map;
  }, [bookings]);

  // Index active seats that have a pending fee installment / due balance
  const { pendingDueBySeatMap, pendingDueSeatIds, totalPendingDueAmount } = useMemo(() => {
    const map = new Map<string, { dueAmount: number; totalFee: number; paidFee: number; isOverdue: boolean; nextDueDate?: string; booking: Booking }>();
    const seatIdsSet = new Set<string>();
    let totalDueSum = 0;
    const todayStr = MockDb.getISTDate ? MockDb.getISTDate().split('T')[0] : new Date().toISOString().split('T')[0];

    (seats || []).forEach(s => {
      if (!s) return;
      const b = activeApprovedBookingsMap.get(s.id) || (s.seatNumber ? activeApprovedBookingsMap.get(s.seatNumber) : undefined);
      if (!b) return;
      const due = getBookingDueAmount(b);
      if (due > 0) {
        const totalFee = Number(b.totalFeeAmount || b.amount || 0);
        const paidFee = Number(b.paidAmount !== undefined ? b.paidAmount : Math.max(0, totalFee - due));
        const dueDate = b.nextDueDate ? String(b.nextDueDate).split('T')[0] : undefined;
        const isOverdue = Boolean(dueDate && dueDate < todayStr);
        const info = { dueAmount: due, totalFee, paidFee, isOverdue, nextDueDate: dueDate, booking: b };
        map.set(s.id, info);
        if (s.seatNumber) map.set(s.seatNumber, info);
        seatIdsSet.add(s.id);
        totalDueSum += due;
      }
    });

    return { pendingDueBySeatMap: map, pendingDueSeatIds: seatIdsSet, totalPendingDueAmount: totalDueSum };
  }, [seats, activeApprovedBookingsMap]);

  const userByIdMap = useMemo(() => {
    const map = new Map<string, User>();
    (users || []).forEach(u => {
      if (!u) return;
      if (u.id) {
        map.set(u.id, u);
        map.set(String(u.id).trim(), u);
      }
      if (u.phone && !map.has(String(u.phone).trim())) {
        map.set(String(u.phone).trim(), u);
      }
    });
    return map;
  }, [users]);


  const [isSeatDetailModalOpen, setIsSeatDetailModalOpen] = useState(false);

  const handleSeatSelect = (s: Seat) => {
    if (!s) return;
    setSelectedSeat(s);
    setIsSeatDetailModalOpen(true);
  };

  const handleVacateSeat = (seatToVacate?: Seat) => {
    const target = seatToVacate || selectedSeat;
    if (!target) return;

    const occId = target.currentUserId || target.seattemporaryuserid;
    const occupant = occId ? users.find(u => u.id === occId) : null;
    const occName = occupant?.name || target.tempUserName || 'सदस्य (Member)';

    setDialogConfig({
      isOpen: true,
      type: 'CONFIRM',
      title: 'Confirm Seat Vacate (सीट खाली करने की पुष्टि करें)',
      message: `क्या आप वाकई सीट ${target.seatNumber} (सेक्टर ${target.cabinId}) को खाली (Vacate) करना चाहते हैं?\n\nवर्तमान सदस्य: ${occName}\n\nपुष्टि करने पर यह सीट तुरंत खाली (Available) हो जाएगी और इतिहास में दर्ज हो जाएगी।`,
      onConfirm: async () => {
        setIsUpdating(true);
        try {
          await MockDb.releaseSeat(target.id, currentUser?.id || 'ADMIN', target.id, false, true);
          if (onRefresh) await onRefresh();
          
          const updated = MockDb.getSeats().find(s => s.id === target.id);
          if (updated) {
            setSelectedSeat(updated);
          } else {
            setSelectedSeat(null);
          }
          setDialogConfig({
            isOpen: true,
            type: 'SUCCESS',
            title: 'Seat Vacated (सीट खाली की गई)',
            message: `सीट ${target.seatNumber} सफलतापूर्वक खाली कर दी गई है और अब उपलब्ध (Free) है।`
          });
        } catch (e: any) {
          setDialogConfig({
            isOpen: true,
            type: 'ERROR',
            title: 'Vacate Error',
            message: e.message || 'Failed to vacate seat.'
          });
        } finally {
          setIsUpdating(false);
        }
      }
    });
  };
  const [isUpdating, setIsUpdating] = useState(false);
  const [selectedUserForModal, setSelectedUserForModal] = useState<User | null>(null);
  const [seatSearch, setSeatSearch] = useState('');
  const [isSearchFocused, setIsSearchFocused] = useState(false);
  const [viewDate, setViewDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [panelTab, setPanelTab] = useState<'INFO' | 'LOGS'>('INFO');
  const [sideLogSearch, setSideLogSearch] = useState('');
  const [dialogConfig, setDialogConfig] = useState<{ 
      isOpen: boolean, type: DialogType, title: string, message: string, onConfirm?: () => void 
  }>({ isOpen: false, type: 'INFO', title: '', message: '' });

  const isLuxury = theme === 'LUXURY';
  const isDark = theme === 'DARK' || theme === 'LUXURY' || theme === 'ROYAL';
  const isAdminOrAbove = currentUser?.role === Role.ADMIN || currentUser?.role === Role.OWNER || currentUser?.role === Role.MASTER;

  const cabins = useMemo(() => {
    return Array.from(new Set(seats.map(s => s?.cabinId))).sort();
  }, [seats]);

  const normalizeCabinKey = (c: string | undefined | null): string => {
    if (!c) return 'CABIN-1';
    return c.toUpperCase().replace('CABIN-', '').replace('CABIN ', '').replace('CABIN', '').replace('SEC-', '').replace('SECTOR-', '').replace('SECTOR ', '').trim();
  };

  const formatCabinTitle = (c: string | undefined | null): string => {
    if (!c) return 'Cabin 1';
    const trimmed = c.trim();
    const upper = trimmed.toUpperCase();
    if (upper.startsWith('CABIN-') || upper.startsWith('CABIN ')) {
      const suf = trimmed.substring(upper.startsWith('CABIN-') ? 6 : 6).trim();
      return `Cabin ${suf}`;
    }
    if (upper.startsWith('SEC-') || upper.startsWith('SECTOR-') || upper.startsWith('SECTOR ')) {
      const suf = trimmed.replace(/^(SEC-|SECTOR-|SECTOR\s*)/i, '').trim();
      return `Cabin ${suf}`;
    }
    if (/^[A-Za-z0-9]$/i.test(trimmed)) {
      return `Cabin ${trimmed.toUpperCase()}`;
    }
    return trimmed;
  };

  const compareSeatsSequence = (a: Seat, b: Seat): number => {
    // 1. Compare cabin if different
    const cKeyA = normalizeCabinKey(a?.cabinId);
    const cKeyB = normalizeCabinKey(b?.cabinId);
    if (cKeyA !== cKeyB) {
      const cComp = cKeyA.localeCompare(cKeyB, undefined, { numeric: true, sensitivity: 'base' });
      if (cComp !== 0) return cComp;
    }

    // 2. Seat number natural sequence comparison
    const numA = String(a?.seatNumber || a?.id || '').trim();
    const numB = String(b?.seatNumber || b?.id || '').trim();

    const regex = /^([A-Za-z\s_-]*)(\d+)(.*)$/;
    const matchA = numA.match(regex);
    const matchB = numB.match(regex);

    if (matchA && matchB) {
      const prefixA = matchA[1].toUpperCase();
      const prefixB = matchB[1].toUpperCase();
      if (prefixA !== prefixB) {
        return prefixA.localeCompare(prefixB);
      }
      const valA = parseInt(matchA[2], 10);
      const valB = parseInt(matchB[2], 10);
      if (valA !== valB) {
        return valA - valB;
      }
      return matchA[3].localeCompare(matchB[3], undefined, { numeric: true });
    }

    return numA.localeCompare(numB, undefined, { numeric: true, sensitivity: 'base' });
  };

  const cabinsList = useMemo(() => {
    const uniqueCabinMap = new Map<string, { id: string; name: string; total: number; vacant: number; booked: number }>();
    
    seats.forEach(s => {
      const cId = s.cabinId || 'CABIN-1';
      const cKey = normalizeCabinKey(cId);
      if (!uniqueCabinMap.has(cKey)) {
        uniqueCabinMap.set(cKey, {
          id: cId,
          name: formatCabinTitle(cId),
          total: 0,
          vacant: 0,
          booked: 0
        });
      }
      const cInfo = uniqueCabinMap.get(cKey)!;
      cInfo.total += 1;
      if (s.status === SeatStatus.ACTIVE && !s.currentUserId) {
        cInfo.vacant += 1;
      } else if (s.currentUserId || s.status === SeatStatus.BOOKED || s.status === SeatStatus.FLEXIBLE_BOOKED || s.status === SeatStatus.MAINTENANCE) {
        cInfo.booked += 1;
      } else {
        cInfo.vacant += 1;
      }
    });

    return Array.from(uniqueCabinMap.values()).sort((a, b) => 
      String(a.name ?? '').localeCompare(String(b.name ?? ''), undefined, { numeric: true, sensitivity: 'base' })
    );
  }, [seats]);

  // Shared O(N) member renewal index so renewed members NEVER show as expired on Interactive Grid
  const renewalIndex = useMemo(
    () => buildMemberRenewalIndex(users, bookings, seats),
    [users, bookings, seats]
  );

  // High-performance single-pass calculation of expired seat details and recent vacates (strictly excluding renewed members)
  const { expiredSeatsDataMap, vacatedRecentlySeatIds } = useMemo(() => {
    const map = new Map<string, {
      lastUser: User | null;
      lastUserName: string;
      lastUserPhone: string;
      lastBooking?: Booking;
      expiredDate?: string;
      action?: string;
    }>();

    const recentlyExpired = new Set<string>();
    const todayStr = getTodayISTStr();
    const tenDaysAgoTime = Date.now() - 10 * 86400000;

    const cleanValidName = (n?: string | null) => {
      const s = String(n || '').trim();
      if (!s) return '';
      const lower = s.toLowerCase();
      if (lower === 'unknown member' || lower === 'unknown' || lower === 'member' || lower === 'system' || lower === 'system action') {
        return '';
      }
      return s;
    };

    const rawSeatHistory = MockDb.getSeatHistory() || [];
    // Sort once newest first
    const sorted = [...rawSeatHistory].sort((a, b) => {
      const tA = a.timestamp ? new Date(a.timestamp).getTime() : 0;
      const tB = b.timestamp ? new Date(b.timestamp).getTime() : 0;
      return tB - tA;
    });

    // Build fallback index of latest ASSIGNED user per seat in case EXPIRED/VACATED log lacks userName
    const lastAssignedBySeat = new Map<string, { userId?: string; userName?: string }>();
    for (let i = 0; i < sorted.length; i++) {
      const h = sorted[i];
      if (!h) continue;
      const act = String(h.action || '').toUpperCase();
      if (act === 'ASSIGNED' || act === 'MANUAL_ASSIGNED') {
        const sId = String(h.seatId || '').trim();
        const sNum = String(h.seatNumber || '').trim();
        const validN = cleanValidName(h.userName);
        if ((h.userId || validN)) {
          if (sId && !lastAssignedBySeat.has(sId)) lastAssignedBySeat.set(sId, { userId: h.userId, userName: validN });
          if (sNum && !lastAssignedBySeat.has(sNum)) lastAssignedBySeat.set(sNum, { userId: h.userId, userName: validN });
        }
      }
    }

    // Index expired bookings sorted newest first by endDate (strictly skipping renewed members!)
    const expiredBookingsSorted = (bookings || [])
      .filter(b => {
        if (!b || !b.seatId || isBookingCancelledOrRejected(b)) return false;
        if (b.memberstypetp === 'TEMPORARY' || b.bookingType === 'TEMPORARY') return false;
        const eStr = toISTDateStr(b.endDate);
        if (!(b.status === 'EXPIRED' || Boolean(eStr && eStr < todayStr))) return false;
        const u = b.userId ? (userByIdMap.get(b.userId) || userByIdMap.get(String(b.userId).trim())) : undefined;
        const phone = u?.phone || (b as any).userPhone || (b as any).phone || '';
        if (renewalIndex.isMemberRenewedOrActive({
          userId: b.userId,
          phone,
          expiredEndDate: eStr,
          includeTodayAsActive: true
        })) {
          return false;
        }
        return true;
      })
      .sort((a, b) => new Date(b.endDate || b.timestamp || 0).getTime() - new Date(a.endDate || a.timestamp || 0).getTime());

    const expiredBookingBySeat = new Map<string, Booking>();
    for (let i = 0; i < expiredBookingsSorted.length; i++) {
      const b = expiredBookingsSorted[i];
      const sId = String(b.seatId || '').trim();
      const sNum = String((b as any).seatNumber || '').trim();
      if (sId && !expiredBookingBySeat.has(sId)) expiredBookingBySeat.set(sId, b);
      if (sNum && !expiredBookingBySeat.has(sNum)) expiredBookingBySeat.set(sNum, b);
    }

    for (let i = 0; i < sorted.length; i++) {
      const h = sorted[i];
      if (!h || (!h.seatId && !h.seatNumber)) continue;
      const sId = String(h.seatId || '').trim();
      const sNum = String(h.seatNumber || '').trim();
      const action = String(h.action || '').toUpperCase();

      // Skip if this seat already has a live/upcoming booking
      if (renewalIndex.isSeatActiveOrUpcoming(sId, sNum)) continue;

      if ((action === 'EXPIRED' || action === 'VACATED' || action === 'MANUAL_VACATED') && (!map.has(sId) && (!sNum || !map.has(sNum)))) {
        const assignFallback = lastAssignedBySeat.get(sId) || (sNum ? lastAssignedBySeat.get(sNum) : undefined);
        const bkFallback = expiredBookingBySeat.get(sId) || (sNum ? expiredBookingBySeat.get(sNum) : undefined);

        const resolvedUid = h.userId || bkFallback?.userId || assignFallback?.userId || '';
        const u = resolvedUid ? (userByIdMap.get(resolvedUid) || userByIdMap.get(resolvedUid.trim()) || null) : null;
        const phone = u?.phone || (h as any).userPhone || (h as any).phone || (bkFallback as any)?.userPhone || (bkFallback as any)?.phone || '';
        const expDate = toISTDateStr(h.endDate || bkFallback?.endDate || h.timestamp) || todayStr;

        // Strictly skip if this member has ALREADY renewed their membership!
        if (renewalIndex.isMemberRenewedOrActive({
          userId: resolvedUid,
          phone,
          expiredEndDate: expDate,
          includeTodayAsActive: true
        })) {
          continue;
        }

        const name =
          cleanValidName(u?.name) ||
          cleanValidName(h.userName) ||
          cleanValidName((bkFallback as any)?.userName) ||
          cleanValidName(assignFallback?.userName) ||
          'Previous Member';

        const t = h.timestamp ? new Date(h.timestamp).getTime() : 0;
        const endT = expDate ? new Date(expDate).getTime() : 0;
        if ((action === 'EXPIRED' && (t >= tenDaysAgoTime || endT >= tenDaysAgoTime)) || (expDate < todayStr && endT >= tenDaysAgoTime)) {
          if (sId) recentlyExpired.add(sId);
          if (sNum) recentlyExpired.add(sNum);
        }

        const info = {
          lastUser: u,
          lastUserName: name,
          lastUserPhone: phone,
          lastBooking: bkFallback,
          expiredDate: expDate,
          action: h.action
        };
        if (sId) map.set(sId, info);
        if (sNum) map.set(sNum, info);
      }
    }

    // Check expired bookings for any seats not yet indexed in SeatHistory
    for (let i = 0; i < expiredBookingsSorted.length; i++) {
      const b = expiredBookingsSorted[i];
      const sId = String(b.seatId).trim();
      const sNum = String((b as any).seatNumber || '').trim();
      if (renewalIndex.isSeatActiveOrUpcoming(sId, sNum)) continue;

      const eStr = toISTDateStr(b.endDate);
      const endMs = eStr ? new Date(eStr).getTime() : 0;

      if (b.status === 'EXPIRED' || (endMs >= tenDaysAgoTime && eStr < todayStr)) {
        if (sId) recentlyExpired.add(sId);
        if (sNum) recentlyExpired.add(sNum);
      }

      if (!map.has(sId) && (!sNum || !map.has(sNum))) {
        const u = b.userId ? (userByIdMap.get(b.userId) || userByIdMap.get(String(b.userId).trim()) || null) : null;
        const assignFallback = lastAssignedBySeat.get(sId) || (sNum ? lastAssignedBySeat.get(sNum) : undefined);
        const name =
          cleanValidName(u?.name) ||
          cleanValidName((b as any).userName) ||
          cleanValidName(assignFallback?.userName) ||
          'Previous Member';
        const phone = u?.phone || (b as any).userPhone || (b as any).phone || '';
        const info = {
          lastUser: u,
          lastUserName: name,
          lastUserPhone: phone,
          lastBooking: b,
          expiredDate: eStr,
          action: 'EXPIRED'
        };
        if (sId) map.set(sId, info);
        if (sNum) map.set(sNum, info);
      }
    }

    return { expiredSeatsDataMap: map, vacatedRecentlySeatIds: recentlyExpired };
  }, [bookings, userByIdMap, renewalIndex]);

  const filteredSeats = useMemo(() => {
    let res = seats;
    if (selectedCabin !== 'ALL') {
      res = res.filter(s => {
        if (!s?.cabinId) return false;
        const cleanSeatCabin = String(s.cabinId).toUpperCase().replace('CABIN-', '').replace('CABIN ', '').replace('CABIN', '').trim();
        const cleanFilterCabin = String(selectedCabin).toUpperCase().replace('CABIN-', '').replace('CABIN ', '').replace('CABIN', '').trim();
        return String(s.cabinId) === String(selectedCabin) || cleanSeatCabin === cleanFilterCabin;
      });
    }

    // Fast O(1) String-based date availability check (0ms overhead)
    const targetDateStr = viewDate;

    const activePermSeatsSet = new Set<string>();
    if (bookings) {
      for (let i = 0; i < bookings.length; i++) {
        const b = bookings[i];
        if (!b || b.status !== 'APPROVED' || !b.seatId) continue;
        if (b.memberstypetp === 'TEMPORARY' || b.bookingType === 'TEMPORARY') continue;
        const sStr = (b.startDate || '').split('T')[0];
        const eStr = (b.endDate || '').split('T')[0];
        if (sStr && eStr && sStr <= targetDateStr && eStr >= targetDateStr) {
          activePermSeatsSet.add(b.seatId);
          const sn = (b as any).seatNumber;
          if (sn) activePermSeatsSet.add(sn);
        }
      }
    }

    const activeFlexSeatsSet = new Set<string>();
    if (flexibleBookings) {
      for (let i = 0; i < flexibleBookings.length; i++) {
        const fb = flexibleBookings[i];
        if (!fb || fb.status !== 'APPROVED' || !fb.seatId) continue;
        if (fb.selectedDates && fb.selectedDates.includes(targetDateStr)) {
          activeFlexSeatsSet.add(fb.seatId);
          const sn = (fb as any).seatNumber;
          if (sn) activeFlexSeatsSet.add(sn);
        }
      }
    }

    if (seatSearch) {
        const ss = seatSearch.toLowerCase();
        res = res.filter(s => {
            if (String(s.seatNumber ?? '').toLowerCase().includes(ss)) return true;
            const b = activeApprovedBookingsMap.get(s.id) || (s.seatNumber ? activeApprovedBookingsMap.get(s.seatNumber) : undefined);
            const occupantId = s.currentUserId || b?.userId;
            const occupant = occupantId ? userByIdMap.get(occupantId) : null;
            if (occupant && String(occupant.name ?? '').toLowerCase().includes(ss)) return true;
            if (occupant && String(occupant.phone ?? '').includes(ss)) return true;
            const expInfo = expiredSeatsDataMap.get(s.id) || (s.seatNumber ? expiredSeatsDataMap.get(s.seatNumber) : undefined);
            if (expInfo && expInfo.lastUserName && String(expInfo.lastUserName).toLowerCase().includes(ss)) return true;
            if (expInfo && expInfo.lastUserPhone && String(expInfo.lastUserPhone).includes(ss)) return true;
            return false;
        });
    }

    const isToday = viewDate === new Date().toISOString().split('T')[0] || viewDate === new Date().toLocaleDateString('en-CA');

    return res.map(s => {
        const isPermanentlyBooked = activePermSeatsSet.has(s.id) || (s.seatNumber ? activePermSeatsSet.has(s.seatNumber) : false);
        const isFlexBooked = activeFlexSeatsSet.has(s.id) || (s.seatNumber ? activeFlexSeatsSet.has(s.seatNumber) : false);

        let status = s.status;
        if (s.status === SeatStatus.MAINTENANCE) {
            status = SeatStatus.MAINTENANCE;
        } else if (isPermanentlyBooked) {
            status = SeatStatus.BOOKED;
        } else if (isFlexBooked) {
            status = SeatStatus.FLEXIBLE_BOOKED;
        } else if (isToday && s.currentUserId) {
            status = SeatStatus.BOOKED;
        } else {
            // Vacant / Available / Khali (Physical seats are strictly for Permanent members)
            status = SeatStatus.ACTIVE;
        }

        return { ...s, status };
    }).sort((a, b) => String(a.seatNumber ?? '').localeCompare(String(b.seatNumber ?? ''), undefined, { numeric: true }));
  }, [seats, selectedCabin, seatSearch, viewDate, bookings, flexibleBookings, activeApprovedBookingsMap, userByIdMap, expiredSeatsDataMap]);

  // Track smooth Available -> Occupied seat transitions for visual feedback (skipping initial mount & date switches)
  const prevSeatOccupancyRef = useRef<Map<string, 'AVAILABLE' | 'OCCUPIED' | 'OTHER'>>(new Map());
  const prevViewDateRef = useRef<string>(viewDate);
  const hasSeededSeatOccupancyRef = useRef(false);
  const occupancyResetTimersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  const [newlyOccupiedSeatIds, setNewlyOccupiedSeatIds] = useState<Record<string, number>>({});

  useEffect(() => {
    const timersMap = occupancyResetTimersRef.current;
    return () => {
      timersMap.forEach((timerId) => clearTimeout(timerId));
      timersMap.clear();
    };
  }, []);

  useEffect(() => {
    if (!filteredSeats || filteredSeats.length === 0) return;

    const getBucket = (s: Seat): 'AVAILABLE' | 'OCCUPIED' | 'OTHER' => {
      if (s.currentUserId || s.status === SeatStatus.BOOKED || s.status === SeatStatus.FLEXIBLE_BOOKED) {
        return 'OCCUPIED';
      }
      if (!s.isLocked && s.status === SeatStatus.ACTIVE) {
        return 'AVAILABLE';
      }
      return 'OTHER';
    };

    const dateChanged = prevViewDateRef.current !== viewDate;
    if (!hasSeededSeatOccupancyRef.current || dateChanged) {
      prevSeatOccupancyRef.current.clear();
      filteredSeats.forEach((s) => {
        prevSeatOccupancyRef.current.set(s.id, getBucket(s));
      });
      prevViewDateRef.current = viewDate;
      hasSeededSeatOccupancyRef.current = true;
      return;
    }

    const transitionedIds: string[] = [];
    filteredSeats.forEach((s) => {
      const nextState = getBucket(s);
      const prevState = prevSeatOccupancyRef.current.get(s.id);
      if (prevState === 'AVAILABLE' && nextState === 'OCCUPIED') {
        transitionedIds.push(s.id);
      }
      prevSeatOccupancyRef.current.set(s.id, nextState);
    });

    if (transitionedIds.length > 0) {
      const now = Date.now();
      setNewlyOccupiedSeatIds((prev) => {
        const next = { ...prev };
        transitionedIds.forEach((id) => {
          next[id] = now;
        });
        return next;
      });

      transitionedIds.forEach((id) => {
        const existingTimer = occupancyResetTimersRef.current.get(id);
        if (existingTimer) clearTimeout(existingTimer);
        const timer = setTimeout(() => {
          setNewlyOccupiedSeatIds((prev) => {
            if (!(id in prev)) return prev;
            const updated = { ...prev };
            delete updated[id];
            return updated;
          });
          occupancyResetTimersRef.current.delete(id);
        }, 1500);
        occupancyResetTimersRef.current.set(id, timer);
      });
    }
  }, [filteredSeats, viewDate]);

  const tempOccupiedCount = useMemo(() => {
    return (seats || []).filter(s => Boolean(s.seattemporaryuserid || s.status === SeatStatus.TEMPORARY_BOOKED)).length;
  }, [seats]);

  const searchSuggestions = useMemo(() => {
    const q = seatSearch.toLowerCase().trim();
    if (!q) return [];

    const targetDate = new Date(viewDate);
    targetDate.setHours(0, 0, 0, 0);

    const list: Array<{
       seat: Seat;
       occupant: User | null;
       label: string;
       type: 'NAME' | 'SEAT';
    }> = [];

    const isToday = viewDate === new Date().toISOString().split('T')[0] || viewDate === new Date().toLocaleDateString('en-CA');

    seats.forEach(s => {
       const b = bookings.find(bk => {
           if (!bk || !bk.seatId) return false;
           if (bk.memberstypetp === 'TEMPORARY' || bk.bookingType === 'TEMPORARY') return false;
           if ((bk.seatId !== s.id && bk.seatId !== s.seatNumber) || bk.status !== 'APPROVED') return false;
           const start = new Date(bk.startDate);
           const end = new Date(bk.endDate);
           start.setHours(0, 0, 0, 0);
           end.setHours(23, 59, 59, 999);
           return targetDate >= start && targetDate <= end;
       });
       const occupantId = b?.userId || (isToday ? s.currentUserId : null);
       const occupant = occupantId ? users.find(u => u.id === occupantId) : null;

       const seatNumLower = String(s.seatNumber ?? '').toLowerCase();
       const NameLower = occupant ? String(occupant.name ?? '').toLowerCase() : '';

       if (NameLower && NameLower.includes(q)) {
          list.push({
             seat: s,
             occupant,
             label: `${occupant.name} (Seat ${s.seatNumber})`,
             type: 'NAME'
          });
       } else if (seatNumLower.includes(q)) {
          list.push({
             seat: s,
             occupant,
             label: `Seat ${s.seatNumber} (${occupant ? occupant.name : 'Vacant (खाली)'})`,
             type: 'SEAT'
          });
       }
    });

    return list.slice(0, 8);
  }, [seats, bookings, users, seatSearch, viewDate]);

  // Apply Advanced Lifecycle Filters requested by user
  const lifecycleFilteredSeats = useMemo(() => {
    let result = filteredSeats;
    
    if (lifecycleFilter === 'VACANT_ALL') {
      result = result.filter(s => s.status === SeatStatus.ACTIVE && !s.isLocked);
    } else if (lifecycleFilter === 'BOOKED') {
      result = result.filter(s => 
        s.status === SeatStatus.BOOKED || 
        s.status === SeatStatus.FLEXIBLE_BOOKED
      );
    } else if (lifecycleFilter === 'PENDING_DUE') {
      result = result.filter(s =>
        pendingDueBySeatMap.has(s.id) || (s.seatNumber ? pendingDueBySeatMap.has(s.seatNumber) : false)
      );
    } else if (lifecycleFilter === 'LOCKED') {
      result = result.filter(s => s.isLocked);
    } else if (lifecycleFilter === 'VACATED_RECENT') {
      result = result.filter(s => 
        s.status === SeatStatus.ACTIVE && 
        !s.isLocked &&
        (vacatedRecentlySeatIds.has(s.id) || vacatedRecentlySeatIds.has(s.seatNumber))
      );
    } else if (lifecycleFilter === 'VACANT_LONG') {
      result = result.filter(s => 
        s.status === SeatStatus.ACTIVE && 
        !s.isLocked &&
        !(vacatedRecentlySeatIds.has(s.id) || vacatedRecentlySeatIds.has(s.seatNumber))
      );
    }
    
    return result;
  }, [filteredSeats, vacatedRecentlySeatIds, lifecycleFilter, pendingDueBySeatMap]);

  // Reset to page 1 (index 0) whenever active filters or date change
  useEffect(() => {
    setSeatPage(0);
  }, [selectedCabin, seatSearch, lifecycleFilter, viewDate]);

  // Pre-sort full filtered list naturally by Cabin + Seat sequence before windowing 30 seats per page
  const orderedLifecycleSeats = useMemo(() => {
    let base = lifecycleFilteredSeats;
    if (selectedCabin !== 'ALL') {
      base = base.filter(s => normalizeCabinKey(s.cabinId) === normalizeCabinKey(selectedCabin));
    }
    return [...base].sort(compareSeatsSequence);
  }, [lifecycleFilteredSeats, selectedCabin]);

  const totalSeatPages = Math.max(1, Math.ceil(orderedLifecycleSeats.length / SEATS_PER_PAGE));
  const safeSeatPage = Math.min(seatPage, totalSeatPages - 1);
  const pageStartIndex = safeSeatPage * SEATS_PER_PAGE;
  const pageEndIndex = Math.min(orderedLifecycleSeats.length, pageStartIndex + SEATS_PER_PAGE);

  // Strict 30-seat window: switching pages immediately unmounts the previous 30 seats and mounts the next 30
  const paginatedSeats = useMemo(() => {
    return orderedLifecycleSeats.slice(pageStartIndex, pageEndIndex);
  }, [orderedLifecycleSeats, pageStartIndex, pageEndIndex]);

  const handleSeatPageChange = (nextPage: number) => {
    const clamped = Math.max(0, Math.min(totalSeatPages - 1, nextPage));
    setSeatPage(clamped);
    if (typeof document !== 'undefined') {
      document.getElementById('seat-matrix-viewport')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  // Group and sort ONLY the active 30 paginated seats by Cabin
  const groupedSeatsByCabin = useMemo(() => {
    const groups: {
      cabinId: string;
      cabinName: string;
      seats: Seat[];
      totalCount: number;
      vacantCount: number;
      bookedCount: number;
      maintenanceCount: number;
    }[] = [];

    const seenCabinKeys = new Set<string>();

    cabinsList.forEach(c => {
      const cKey = normalizeCabinKey(c.id);
      if (seenCabinKeys.has(cKey)) return;
      seenCabinKeys.add(cKey);

      if (selectedCabin !== 'ALL' && normalizeCabinKey(selectedCabin) !== cKey) {
        return;
      }

      const cabinSeats = paginatedSeats
        .filter(s => normalizeCabinKey(s.cabinId) === cKey)
        .sort(compareSeatsSequence);

      if (cabinSeats.length > 0) {
        const vacantCount = cabinSeats.filter(s => s.status === SeatStatus.ACTIVE).length;
        const bookedCount = cabinSeats.filter(s => s.status === SeatStatus.BOOKED || s.status === SeatStatus.FLEXIBLE_BOOKED).length;
        const maintenanceCount = cabinSeats.filter(s => s.status === SeatStatus.MAINTENANCE).length;

        groups.push({
          cabinId: c.id,
          cabinName: c.name,
          seats: cabinSeats,
          totalCount: cabinSeats.length,
          vacantCount,
          bookedCount,
          maintenanceCount
        });
      }
    });

    // Handle any orphan seats in active page
    const handledSeatIds = new Set(groups.flatMap(g => g.seats.map(s => s.id)));
    const orphanSeats = paginatedSeats.filter(s => !handledSeatIds.has(s.id));
    if (orphanSeats.length > 0) {
      const orphanCabinMap = new Map<string, Seat[]>();
      orphanSeats.forEach(s => {
        const cId = s.cabinId || 'General';
        if (!orphanCabinMap.has(cId)) orphanCabinMap.set(cId, []);
        orphanCabinMap.get(cId)!.push(s);
      });
      orphanCabinMap.forEach((cSeats, cId) => {
        cSeats.sort(compareSeatsSequence);
        const vacantCount = cSeats.filter(s => s.status === SeatStatus.ACTIVE).length;
        const bookedCount = cSeats.filter(s => s.status === SeatStatus.BOOKED || s.status === SeatStatus.TEMPORARY_BOOKED || s.status === SeatStatus.FLEXIBLE_BOOKED).length;
        const maintenanceCount = cSeats.filter(s => s.status === SeatStatus.MAINTENANCE).length;
        groups.push({
          cabinId: cId,
          cabinName: formatCabinTitle(cId),
          seats: cSeats,
          totalCount: cSeats.length,
          vacantCount,
          bookedCount,
          maintenanceCount
        });
      });
    }

    return groups.sort((a, b) => String(a.cabinName ?? '').localeCompare(String(b.cabinName ?? ''), undefined, { numeric: true, sensitivity: 'base' }));
  }, [paginatedSeats, cabinsList, selectedCabin]);

  // Real-time Database compiler for the executive audit report generator
  const reportData = useMemo(() => {
    // 1. Filter seats by reportCabin
    let targetSeats = seats;
    if (reportCabin !== 'ALL') {
      targetSeats = targetSeats.filter(s => s?.cabinId === reportCabin);
    }

    // Sort alphanumerically
    const sortedSeats = [...targetSeats].sort((a, b) => 
      String(a.seatNumber ?? '').localeCompare(String(b.seatNumber ?? ''), undefined, { numeric: true })
    );

    const seatHistory = MockDb.getSeatHistory();
    const tenDaysAgo = new Date();
    tenDaysAgo.setDate(tenDaysAgo.getDate() - 10);

    const logsBySeat = new Map<string, any[]>();
    for (const h of seatHistory) {
      const sId = h.seatId ? String(h.seatId).trim() : '';
      const sNum = h.seatNumber ? String(h.seatNumber).trim() : '';
      if (sId) {
        let arr = logsBySeat.get(sId);
        if (!arr) { arr = []; logsBySeat.set(sId, arr); }
        arr.push(h);
      }
      if (sNum && sNum !== sId) {
        let arr = logsBySeat.get(sNum);
        if (!arr) { arr = []; logsBySeat.set(sNum, arr); }
        arr.push(h);
      }
    }
    logsBySeat.forEach(arr => {
      arr.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
    });

    const vacantList: Array<{ seat: Seat; lastUser?: User; lastBooking?: Booking; lastLog?: any }> = [];
    const neverOccupiedList: Seat[] = [];
    const recentlyVacatedList: Array<{ seat: Seat; lastUser: User; lastBooking?: Booking; lastLog: any }> = [];
    const assignedList: Array<{ seat: Seat; currentUser: User; activeBooking?: Booking; occupantType: 'PERMANENT' | 'TEMPORARY' }> = [];

    sortedSeats.forEach(s => {
      // Find history logs for this seat from the pre-indexed Map (O(1) lookup)
      const logs = logsBySeat.get(s.id) || (s.seatNumber ? logsBySeat.get(s.seatNumber) : null) || [];

      // Check current booking/occupancy (Permanent only)
      const isOccupied = s.status === SeatStatus.BOOKED || 
                         s.status === SeatStatus.FLEXIBLE_BOOKED ||
                         !!s.currentUserId;

      if (isOccupied) {
        // CURRENTLY ASSIGNED SEAT
        const occupantId = s.currentUserId;
        const occUser = occupantId ? users.find(u => u.id === occupantId) : null;
        
        // Find their active permanent booking
        const activeB = bookings.find(b => 
          b.seatId &&
          (b.seatId === s.id || b.seatId === s.seatNumber) &&
          b.userId === occupantId && 
          b.status === 'APPROVED' &&
          b.memberstypetp !== 'TEMPORARY' &&
          b.bookingType !== 'TEMPORARY'
        );

        if (occUser) {
          assignedList.push({
            seat: s,
            currentUser: occUser,
            activeBooking: activeB,
            occupantType: 'PERMANENT'
          });
        }
      } else {
        // VACANT SEAT
        // Let's find latest ASSIGNED action in the logs
        const assignLog = logs.find(h => h.action === 'ASSIGNED');
        let lastUser: User | undefined;
        let lastBooking: Booking | undefined;

        if (assignLog) {
          lastUser = users.find(u => u.id === assignLog.userId);
          if (!lastUser) {
            // Reconstruct fallback user from log
            lastUser = {
              id: assignLog.userId,
              name: assignLog.userName,
              phone: 'N/A',
              role: Role.USER,
              status: 'INACTIVE',
              joinedDate: assignLog.timestamp?.split('T')[0] || ''
            } as any;
          }

          // Find their latest booking for this seat
          lastBooking = bookings
            .filter(b => b.userId === lastUser?.id && b.seatId === s.id)
            .sort((a, b) => new Date(b.endDate).getTime() - new Date(a.endDate).getTime())[0];
        }

        // Determine if recently vacated (exclude members who have already renewed!)
        const lastVacateLog = logs.find(h => h.action === 'VACATED' || h.action === 'EXPIRED');
        const isRecentVacate = lastVacateLog && (new Date(lastVacateLog.timestamp) >= tenDaysAgo);

        if (isRecentVacate && lastVacateLog) {
          const vacateUser = users.find(u => u.id === lastVacateLog.userId) || ({
            id: lastVacateLog.userId,
            name: lastVacateLog.userName,
            phone: 'N/A',
            role: Role.USER,
            status: 'INACTIVE'
          } as User);

          const hasRenewed = renewalIndex.isMemberRenewedOrActive({
            userId: vacateUser.id,
            phone: vacateUser.phone,
            expiredEndDate: lastVacateLog.endDate || lastVacateLog.timestamp,
            includeTodayAsActive: true
          });

          if (!hasRenewed) {
            const vacateBooking = bookings
              .filter(b => b.userId === vacateUser.id && b.seatId === s.id)
              .sort((a, b) => new Date(b.endDate).getTime() - new Date(a.endDate).getTime())[0];

            recentlyVacatedList.push({
              seat: s,
              lastUser: vacateUser,
              lastBooking: vacateBooking,
              lastLog: lastVacateLog
            });
          }
        }

        if (assignLog) {
          vacantList.push({
            seat: s,
            lastUser,
            lastBooking,
            lastLog: assignLog
          });
        } else {
          neverOccupiedList.push(s);
        }
      }
    });

    return {
      vacantList,
      neverOccupiedList,
      recentlyVacatedList,
      assignedList
    };
  }, [seats, bookings, users, reportCabin, renewalIndex]);

  const filteredReportData = useMemo(() => {
    const q = reportSearchQuery.toLowerCase().trim();
    if (!q) return reportData;

    return {
      vacantList: reportData.vacantList.filter(item => 
        String(item.seat?.seatNumber ?? '').toLowerCase().includes(q) ||
        String(item.lastUser?.name ?? '').toLowerCase().includes(q) ||
        String(item.lastUser?.phone ?? '').includes(q)
      ),
      neverOccupiedList: reportData.neverOccupiedList.filter(s => 
        String(s.seatNumber ?? '').toLowerCase().includes(q)
      ),
      recentlyVacatedList: reportData.recentlyVacatedList.filter(item => 
        String(item.seat?.seatNumber ?? '').toLowerCase().includes(q) ||
        String(item.lastUser?.name ?? '').toLowerCase().includes(q) ||
        String(item.lastUser?.phone ?? '').includes(q)
      ),
      assignedList: reportData.assignedList.filter(item => 
        String(item.seat?.seatNumber ?? '').toLowerCase().includes(q) ||
        String(item.currentUser?.name ?? '').toLowerCase().includes(q) ||
        String(item.currentUser?.phone ?? '').includes(q)
      )
    };
  }, [reportData, reportSearchQuery]);

  // High performance single-seat booking pre-filter (Permanent bookings with explicit seatId only)
  const selectedSeatBookings = useMemo(() => {
    if (!selectedSeat || !bookings || bookings.length === 0) return [];
    const sid = selectedSeat.id;
    const snum = selectedSeat.seatNumber;
    return bookings.filter(b => 
      b &&
      b.seatId &&
      b.memberstypetp !== 'TEMPORARY' &&
      b.bookingType !== 'TEMPORARY' &&
      (b.seatId === sid || b.seatId === snum || (b as any).seatNumber === snum) &&
      b.status === 'APPROVED'
    );
  }, [selectedSeat?.id, selectedSeat?.seatNumber, bookings]);

  const selectedSeatFlexBookings = useMemo(() => {
    if (!selectedSeat || !flexibleBookings || flexibleBookings.length === 0) return [];
    const sid = selectedSeat.id;
    const snum = selectedSeat.seatNumber;
    return flexibleBookings.filter(fb => fb && fb.seatId && (fb.seatId === sid || fb.seatId === snum || (fb as any).seatNumber === snum) && fb.status === 'APPROVED');
  }, [selectedSeat?.id, selectedSeat?.seatNumber, flexibleBookings]);

  const availabilityCalendar = useMemo(() => {
    if (!selectedSeat) return [];
    
    const days = [];
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    for (let i = 0; i < 35; i++) {
      const date = new Date(today);
      date.setDate(today.getDate() + i);
      
      const isBooked = selectedSeatBookings.some(b => {
        if (!b.startDate || !b.endDate) return false;
        const start = new Date(b.startDate);
        const end = new Date(b.endDate);
        if (isNaN(start.getTime()) || isNaN(end.getTime())) return false;
        start.setHours(0, 0, 0, 0);
        end.setHours(23, 59, 59, 999);
        return date >= start && date <= end;
      });

      const isFlexBooked = selectedSeatFlexBookings.some(fb => {
        const dateStr = date.toISOString().split('T')[0];
        const dates = Array.isArray(fb.selectedDates) 
          ? fb.selectedDates 
          : (typeof fb.selectedDates === 'string' ? (fb.selectedDates as string).split(',').map(s => s.trim()) : []);
        return dates.includes(dateStr);
      });

      days.push({
        date,
        dayNum: date.getDate(),
        isBooked: isBooked || isFlexBooked,
        isToday: i === 0
      });
    }
    return days;
  }, [selectedSeat, selectedSeatBookings, selectedSeatFlexBookings]);

  const seatDetails = useMemo(() => {
    if (!selectedSeat) return null;
    
    const todayStr = MockDb.getISTDate ? MockDb.getISTDate().split('T')[0] : new Date().toISOString().split('T')[0];
    const sorted = [...selectedSeatBookings].sort((a,b) => new Date(b.endDate || 0).getTime() - new Date(a.endDate || 0).getTime());
    const activeTodayB = sorted.find(b => {
      const sStr = (b.startDate || '').split('T')[0];
      const eStr = (b.endDate || '').split('T')[0];
      return sStr <= todayStr && eStr >= todayStr;
    }) || null;
    const latestB = activeTodayB || (selectedSeat.currentUserId ? sorted.find(b => b.userId === selectedSeat.currentUserId) || sorted[0] : null);

    const occupantId = selectedSeat.currentUserId || activeTodayB?.userId;
    const occupantUser = occupantId ? (users || []).find(u => u && u.id === occupantId) : null;

    let daysRemaining = 0;
    let statusText = 'Vacant Node';
    let percentage = 0;
    let isExpired = false;

    if (latestB && latestB.endDate && latestB.startDate) {
      const now = new Date();
      const end = new Date(latestB.endDate);
      const start = new Date(latestB.startDate);
      
      if (!isNaN(end.getTime()) && !isNaN(start.getTime())) {
        const diffTime = end.getTime() - now.getTime();
        daysRemaining = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
        
        const totalDuration = end.getTime() - start.getTime();
        const elapsed = now.getTime() - start.getTime();
        
        if (totalDuration > 0) {
          percentage = Math.max(0, Math.min(100, Math.round(((totalDuration - elapsed) / totalDuration) * 100)));
        }

        if (end < now) {
          isExpired = true;
          statusText = 'Plan Expired';
          daysRemaining = Math.abs(daysRemaining);
        } else {
          statusText = 'Plan Active';
        }
      }
    }

    return {
      booking: latestB,
      user: occupantUser,
      daysRemaining,
      statusText,
      percentage,
      isExpired,
      bookingsCount: selectedSeatBookings.length
    };
  }, [selectedSeat, selectedSeatBookings, users]);

  const stats = useMemo(() => {
    return {
      total: filteredSeats.length,
      available: filteredSeats.filter(s => s.status === SeatStatus.ACTIVE && !s.isLocked).length,
      permanent: filteredSeats.filter(s => s.status === SeatStatus.BOOKED).length,
      temporary: 0,
      locked: filteredSeats.filter(s => s.isLocked).length,
      maintenance: filteredSeats.filter(s => s.status === SeatStatus.MAINTENANCE).length,
    };
  }, [filteredSeats]);

  const handleToggleSeatLock = async (seat: Seat, isLocked?: boolean, reason?: string) => {
    const nextLockedState = typeof isLocked === 'boolean' ? isLocked : !seat.isLocked;
    setIsUpdating(true);
    try {
      const updated = {
        isLocked: nextLockedState,
        lockedReason: nextLockedState ? (reason || 'Locked by Administrator') : undefined,
        lockedBy: nextLockedState ? (currentUser?.name || 'Admin') : undefined,
        lockedAt: nextLockedState ? new Date().toISOString() : undefined,
      };
      await MockDb.updateSeat(seat.id, updated);
      if (onRefresh) await onRefresh();
      const fresh = MockDb.getSeats().find(s => s.id === seat.id);
      if (fresh) setSelectedSeat(fresh);
      setDialogConfig({
        isOpen: true,
        type: 'SUCCESS',
        title: nextLockedState ? 'Seat Locked (सीट लॉक हो गई)' : 'Seat Unlocked (सीट अनलॉक हो गई)',
        message: nextLockedState 
          ? `Seat ${seat.seatNumber} has been locked (${reason || 'Admin Reserved'}). It will not appear in member admissions.` 
          : `Seat ${seat.seatNumber} is now unlocked and available.`
      });
    } catch (err: any) {
      setDialogConfig({
        isOpen: true,
        type: 'ERROR',
        title: 'Action Failed',
        message: err.message || 'Failed to update seat lock status'
      });
    } finally {
      setIsUpdating(false);
    }
  };

  const handleEvictGuest = async () => {
    if (!selectedSeat || !onRefresh) return;
    setIsUpdating(true);
    try {
        await MockDb.evictTempOccupant(selectedSeat.id);
        await onRefresh();
        const updatedSeat = seats.find(s => s.id === selectedSeat.id);
        if (updatedSeat) setSelectedSeat(updatedSeat);
    } catch (e: any) {
        setDialogConfig({
          isOpen: true,
          type: 'ERROR',
          title: 'Vacate Failed',
          message: e?.message || 'Failed to vacate temporary occupant.'
        });
    } finally {
        setIsUpdating(false);
    }
  };

  const cardClass = `transition-all duration-500 ${
    isLuxury ? 'bg-neutral-900 border-amber-900/30 text-amber-50' : 'bg-white dark:bg-neutral-900 border-slate-200 dark:border-neutral-800 shadow-xl text-slate-900 dark:text-white'
  }`;

  const getSeatColors = (seat: Seat, isSelected: boolean) => {
    // If seat is locked by admin -> Distinct Amber / Warning Lock Look
    if (seat.isLocked) {
      if (isSelected) {
        return isDark
          ? 'bg-amber-600 border-2 border-white text-white scale-110 shadow-lg font-black'
          : 'bg-amber-600 border-2 border-slate-900 text-white scale-110 shadow-md font-black';
      }
      return isDark
        ? 'bg-amber-950/90 border-2 border-amber-500 text-amber-200 hover:bg-amber-900 hover:border-amber-400 font-black shadow-sm'
        : 'bg-amber-100 border-2 border-amber-500 text-amber-900 hover:bg-amber-200 hover:border-amber-600 font-black shadow-sm';
    }

    switch (seat.status) {
      case SeatStatus.BOOKED:
        // Occupied / Bhari (Permanent) -> RED
        if (isSelected) {
          return isDark
            ? 'bg-red-600 border-2 border-white text-white scale-110 shadow-lg font-black'
            : 'bg-red-600 border-2 border-slate-900 text-white scale-110 shadow-md font-black';
        }
        return isDark
          ? 'bg-red-950/80 border-2 border-red-600/80 text-white hover:bg-red-900 hover:border-red-400 font-black shadow-sm'
          : 'bg-red-100 border-2 border-red-400 text-slate-900 hover:bg-red-200 hover:border-red-500 font-black shadow-sm';

      case SeatStatus.TEMPORARY_BOOKED:
        if (isSelected) {
          return isDark
            ? 'bg-blue-600 border-2 border-white text-white scale-110 shadow-lg font-black'
            : 'bg-blue-600 border-2 border-slate-900 text-white scale-110 shadow-md font-black';
        }
        return isDark
          ? 'bg-blue-950/80 border-2 border-blue-600/80 text-white hover:bg-blue-900 hover:border-blue-400 font-black shadow-sm'
          : 'bg-blue-100 border-2 border-blue-400 text-slate-900 hover:bg-blue-200 hover:border-blue-500 font-black shadow-sm';

      case SeatStatus.FLEXIBLE_BOOKED:
        if (isSelected) {
          return isDark
            ? 'bg-purple-600 border-2 border-white text-white scale-110 shadow-lg font-black'
            : 'bg-purple-600 border-2 border-slate-900 text-white scale-110 shadow-md font-black';
        }
        return isDark
          ? 'bg-purple-950/80 border-2 border-purple-600/80 text-white hover:bg-purple-900 hover:border-purple-400 font-black shadow-sm'
          : 'bg-purple-100 border-2 border-purple-400 text-slate-900 hover:bg-purple-200 hover:border-purple-500 font-black shadow-sm';

      case SeatStatus.MAINTENANCE:
        if (isSelected) {
          return isDark
            ? 'bg-zinc-800 border-2 border-white text-white scale-110 shadow-inner font-black'
            : 'bg-zinc-800 border-2 border-slate-900 text-white scale-110 shadow-inner font-black';
        }
        return isDark
          ? 'bg-zinc-900 border-2 border-zinc-700 text-zinc-100 hover:border-zinc-500 hover:text-white font-black shadow-sm'
          : 'bg-zinc-200 border-2 border-zinc-400 text-slate-900 hover:bg-zinc-300 font-black shadow-sm';

      case SeatStatus.ACTIVE:
      default:
        const isVacatedRecent = vacatedRecentlySeatIds.has(seat.id) || vacatedRecentlySeatIds.has(seat.seatNumber);
        if (isVacatedRecent) {
          // Yellow / Amber highlight strictly ONLY for expired in <= 10 days
          if (isSelected) {
            return isDark
              ? 'bg-amber-500 border-2 border-white text-slate-950 scale-110 shadow-lg font-black'
              : 'bg-amber-500 border-2 border-slate-900 text-slate-900 scale-110 shadow-md font-black';
          }
          return isDark
            ? 'bg-amber-950/80 border-2 border-amber-500 text-amber-200 hover:bg-amber-900 hover:text-white font-black shadow-sm'
            : 'bg-amber-100 border-2 border-amber-400 text-slate-900 hover:bg-amber-200 font-black shadow-sm';
        }

        // Generic Vacant (ACTIVE) / Khali -> GREEN
        if (isSelected) {
          return isDark
            ? 'bg-emerald-600 border-2 border-white text-white scale-110 shadow-lg font-black'
            : 'bg-emerald-600 border-2 border-slate-900 text-white scale-110 shadow-md font-black';
        }
        return isDark
          ? 'bg-emerald-950/80 border-2 border-emerald-500 text-white hover:bg-emerald-900 hover:border-emerald-400 font-black shadow-sm'
          : 'bg-emerald-100 border-2 border-emerald-400 text-slate-900 hover:bg-emerald-200 hover:border-emerald-500 font-black shadow-sm';
    }
  };

  if (isLoading) {
    return (
      <div className="space-y-4 sm:space-y-6 animate-in fade-in duration-300">
        <SeatGridSkeleton theme={theme} />
      </div>
    );
  }

  return (
    <div className="w-full max-w-full min-w-0 space-y-3 sm:space-y-4 animate-in fade-in slide-in-from-bottom-4 duration-500 overflow-x-hidden px-0.5 sm:px-0">
      <AlertDialog config={dialogConfig} onClose={() => setDialogConfig({...dialogConfig, isOpen: false})} theme={theme} />
      
      {/* EXECUTIVE KPI STATS CARDS (INTERACTIVE QUICK FILTERS) */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 sm:gap-2.5">
        <Card 
          theme={theme} 
          onClick={() => setLifecycleFilter('ALL')}
          className={`p-2.5 sm:p-3.5 rounded-2xl cursor-pointer transition-all hover:scale-[1.01] active:scale-95 border ${
            lifecycleFilter === 'ALL' 
              ? 'ring-2 ring-brand-500 shadow-md bg-brand-500/10 border-brand-500/40' 
              : 'border-slate-200 dark:border-white/10'
          }`}
        >
           <div className="flex items-center justify-between mb-0.5">
             <p className="text-[9.5px] font-black uppercase tracking-wider text-slate-600 dark:text-slate-400">Total (कुल)</p>
             <span className="text-[10px] opacity-60">💺</span>
           </div>
           <h3 className="text-base sm:text-xl font-black leading-tight text-slate-900 dark:text-white font-mono tabular-nums">{stats.total}</h3>
           <p className="text-[8px] text-slate-500 dark:text-slate-400 mt-0.5 font-semibold">All Library Seats</p>
        </Card>

        <Card 
          theme={theme} 
          onClick={() => setLifecycleFilter('VACANT_ALL')}
          className={`p-2.5 sm:p-3.5 rounded-2xl cursor-pointer transition-all hover:scale-[1.01] active:scale-95 border ${
            lifecycleFilter === 'VACANT_ALL' 
              ? 'ring-2 ring-emerald-500 shadow-md bg-emerald-500/15 border-emerald-500/40' 
              : 'border-slate-200 dark:border-white/10'
          }`}
        >
           <div className="flex items-center justify-between mb-0.5">
             <p className="text-[9.5px] font-black uppercase tracking-wider text-emerald-700 dark:text-emerald-400">Vacant (खाली)</p>
             <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
           </div>
           <h3 className="text-base sm:text-xl font-black text-emerald-700 dark:text-emerald-400 leading-tight font-mono tabular-nums">{stats.available}</h3>
           <p className="text-[8px] text-emerald-700/80 dark:text-emerald-400/75 mt-0.5 font-semibold">Ready for Admission</p>
        </Card>

        <Card 
          theme={theme} 
          onClick={() => setLifecycleFilter('BOOKED')}
          className={`p-2.5 sm:p-3.5 rounded-2xl cursor-pointer transition-all hover:scale-[1.01] active:scale-95 border ${
            lifecycleFilter === 'BOOKED' 
              ? 'ring-2 ring-red-500 shadow-md bg-red-500/15 border-red-500/40' 
              : 'border-slate-200 dark:border-white/10'
          }`}
        >
           <div className="flex items-center justify-between mb-0.5">
             <p className="text-[9.5px] font-black uppercase tracking-wider text-red-700 dark:text-red-400">Occupied (भरी)</p>
             <span className="w-2 h-2 rounded-full bg-red-500"></span>
           </div>
           <h3 className="text-base sm:text-xl font-black text-red-700 dark:text-red-400 leading-tight font-mono tabular-nums">{stats.permanent}</h3>
           <p className="text-[8px] text-red-700/80 dark:text-red-400/75 mt-0.5 font-semibold">Active Members</p>
        </Card>

        <Card 
          theme={theme} 
          onClick={() => setLifecycleFilter('PENDING_DUE')}
          className={`p-2.5 sm:p-3.5 rounded-2xl cursor-pointer transition-all hover:scale-[1.01] active:scale-95 border ${
            lifecycleFilter === 'PENDING_DUE' 
              ? 'ring-2 ring-violet-500 shadow-md bg-violet-500/15 border-violet-500/40' 
              : 'border-slate-200 dark:border-white/10'
          }`}
        >
           <div className="flex items-center justify-between mb-0.5">
             <p className="text-[9.5px] font-black uppercase tracking-wider text-violet-700 dark:text-violet-300 truncate">किश्त बाकी (Due)</p>
             <span className="text-[10px]">💰</span>
           </div>
           <h3 className="text-base sm:text-xl font-black text-violet-700 dark:text-violet-300 leading-tight font-mono tabular-nums">
             {pendingDueSeatIds.size}
           </h3>
           <p className="text-[8px] text-violet-700/85 dark:text-violet-300/80 mt-0.5 font-mono font-bold tabular-nums truncate">
             ₹{totalPendingDueAmount.toLocaleString('en-IN')} बकाया
           </p>
        </Card>

        <Card 
          theme={theme} 
          onClick={() => setLifecycleFilter('LOCKED')}
          className={`p-2.5 sm:p-3.5 rounded-2xl cursor-pointer transition-all hover:scale-[1.01] active:scale-95 border ${
            lifecycleFilter === 'LOCKED' 
              ? 'ring-2 ring-amber-500 shadow-md bg-amber-500/15 border-amber-500/40' 
              : 'border-slate-200 dark:border-white/10'
          }`}
        >
           <div className="flex items-center justify-between mb-0.5">
             <p className="text-[9.5px] font-black uppercase tracking-wider text-amber-700 dark:text-amber-400">Locked (लॉक)</p>
             <span className="text-[10px]">🔒</span>
           </div>
           <h3 className="text-base sm:text-xl font-black text-amber-700 dark:text-amber-400 leading-tight font-mono tabular-nums">{stats.locked}</h3>
           <p className="text-[8px] text-amber-700/80 dark:text-amber-400/75 mt-0.5 font-semibold">Reserved Seat</p>
        </Card>

        <Card 
          theme={theme} 
          onClick={() => setLifecycleFilter('VACATED_RECENT')}
          className={`p-2.5 sm:p-3.5 rounded-2xl cursor-pointer transition-all hover:scale-[1.01] active:scale-95 border ${
            lifecycleFilter === 'VACATED_RECENT' 
              ? 'ring-2 ring-amber-400 shadow-md bg-amber-400/15 border-amber-400/40' 
              : 'border-slate-200 dark:border-white/10'
          }`}
        >
           <div className="flex items-center justify-between mb-0.5">
             <p className="text-[9.5px] font-black uppercase tracking-wider text-amber-700 dark:text-amber-300 truncate">Expired (≤10d)</p>
             <span className="text-[10px]">⚠️</span>
           </div>
           <h3 className="text-base sm:text-xl font-black text-amber-700 dark:text-amber-300 leading-tight font-mono tabular-nums">
             {vacatedRecentlySeatIds.size}
           </h3>
           <p className="text-[8px] text-amber-700/80 dark:text-amber-300/75 mt-0.5 font-semibold">Recent Expired</p>
        </Card>
      </div>

      {/* TOP PRIMARY NAVIGATION & ACTION BAR */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 p-2.5 sm:p-3.5 bg-white dark:bg-zinc-900 rounded-2xl sm:rounded-3xl border border-slate-200 dark:border-white/10 shadow-sm min-w-0 w-full">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl sm:rounded-2xl bg-teal-600 text-white flex items-center justify-center shadow-md shadow-teal-950/20 shrink-0">
            <Armchair className="w-4.5 h-4.5 sm:w-5 sm:h-5" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <h2 className="text-xs sm:text-base font-black uppercase tracking-tight text-slate-900 dark:text-white truncate">
                Seat Availability (सीट उपलब्धता)
              </h2>
              <span className="text-[9.5px] font-bold uppercase text-teal-600 dark:text-teal-400 font-mono">
                · Live Matrix
              </span>
            </div>
            <p className="text-[9.5px] sm:text-xs text-slate-500 dark:text-slate-400 font-medium truncate">
              केबिन अनुसार सीटें, किश्त बकाया (Due) और खाली सीट पर तुरंत एडमिशन या शिफ्ट करें।
            </p>
          </div>
        </div>

        {/* STREAMLINED ACTION BUTTONS & VIEW SWITCHER (NO DUPLICATE OPTIONS) */}
        <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap w-full lg:w-auto">
          {tempOccupiedCount > 0 && isAdminOrAbove && (
            <button
              type="button"
              disabled={isUpdating}
              onClick={async () => {
                setIsUpdating(true);
                try {
                  const res = await MockDb.vacateAllTemporarySeats(currentUser?.id || 'ADMIN');
                  if (onRefresh) await onRefresh();
                  setDialogConfig({
                    isOpen: true,
                    type: 'SUCCESS',
                    title: 'Temporary Seats Vacated',
                    message: `Cleared ${res.clearedSeatsCount} seat(s) held by Temporary memberships. Seats are now strictly Permanent-only.`
                  });
                } catch (err: any) {
                  setDialogConfig({
                    isOpen: true,
                    type: 'ERROR',
                    title: 'Cleanup Failed',
                    message: err?.message || 'Could not clear temporary seats.'
                  });
                } finally {
                  setIsUpdating(false);
                }
              }}
              className="px-2.5 py-2 bg-amber-500/15 hover:bg-amber-500/25 text-amber-800 dark:text-amber-300 font-black uppercase text-[10px] tracking-wider rounded-xl border border-amber-500/30 cursor-pointer flex items-center gap-1.5"
              title="Clear all seats assigned to Temporary memberships"
            >
              <UserMinus className="w-3.5 h-3.5" />
              <span>Clear Temp ({tempOccupiedCount})</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => handleOpenAdmissionForSeat(null)}
            className="px-3 py-2 bg-gradient-to-r from-teal-600 to-emerald-600 hover:brightness-110 text-white font-black uppercase text-[10px] tracking-wider rounded-xl transition-all shadow-sm cursor-pointer flex items-center justify-center gap-1.5 active:scale-95"
            title="Direct Admission / नया एडमिशन फॉर्म"
          >
            <UserPlus className="w-3.5 h-3.5" />
            <span>New Admission</span>
          </button>

          <button
            type="button"
            onClick={() => {
              if (setActiveTab) {
                setActiveTab('VACANCY_AUDIT_REPORT');
              } else {
                setIsReportOpen(true);
              }
            }}
            className="px-3 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-slate-800 dark:text-slate-200 font-bold uppercase text-[10px] tracking-wider rounded-xl transition-all border border-slate-200 dark:border-white/10 cursor-pointer flex items-center justify-center gap-1.5 active:scale-95"
            title="Vacancy & Expiry Audit Report / खाली सीट व एक्सपायरी ऑडिट रिपोर्ट"
          >
            <FileText className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
            <span>Vacancy Audit</span>
          </button>

          {/* 4-Mode View Layout Toggle: Grid / Card View / Photo View / List */}
          <div className="flex flex-wrap p-0.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-100 dark:bg-black/30 w-full sm:w-auto">
            <button 
              type="button"
              onClick={() => setPreferredView('GRID')}
              className={`flex-1 sm:flex-initial px-2.5 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-wider transition-all flex items-center justify-center gap-1 cursor-pointer ${
                preferredView === 'GRID' 
                  ? 'bg-teal-600 text-white shadow-xs' 
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <LayoutGrid className="w-3 h-3" /> <span>Grid</span>
            </button>
            <button 
              type="button"
              onClick={() => setPreferredView('CARDS')}
              className={`flex-1 sm:flex-initial px-2.5 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-wider transition-all flex items-center justify-center gap-1 cursor-pointer ${
                preferredView === 'CARDS' 
                  ? 'bg-teal-600 text-white shadow-xs' 
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <CreditCard className="w-3 h-3" /> <span>Cards</span>
            </button>
            <button 
              type="button"
              onClick={() => setPreferredView('PHOTO')}
              className={`flex-1 sm:flex-initial px-2.5 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-wider transition-all flex items-center justify-center gap-1 cursor-pointer ${
                preferredView === 'PHOTO' 
                  ? 'bg-teal-600 text-white shadow-xs' 
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <ImageIcon className="w-3 h-3" /> <span>Photos</span>
            </button>
            <button 
              type="button"
              onClick={() => setPreferredView('DECK')}
              className={`flex-1 sm:flex-initial px-2.5 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-wider transition-all flex items-center justify-center gap-1 cursor-pointer ${
                preferredView === 'DECK' 
                  ? 'bg-teal-600 text-white shadow-xs' 
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <List className="w-3 h-3" /> <span>List</span>
            </button>
          </div>
        </div>
      </div>

      {/* PROMINENT DEDICATED CABIN FILTER BAR (केबिन फ़िल्टर बार) */}
      <div className="p-2 sm:p-3.5 rounded-2xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-white/10 shadow-sm space-y-2">
        <div className="flex items-center justify-between gap-2 flex-wrap pb-1.5 border-b border-slate-100 dark:border-white/5">
          <div className="flex items-center gap-2">
            <Armchair className="w-4 h-4 text-teal-500" />
            <h3 className="text-xs sm:text-sm font-black uppercase tracking-wider text-slate-800 dark:text-slate-200">
              Filter by Cabin (केबिन अनुसार चुनें)
            </h3>
            <span className="text-[10px] text-slate-500 dark:text-slate-400 font-mono">
              &bull; {cabinsList.length} Cabins
            </span>
          </div>

          {selectedCabin !== 'ALL' && (
            <button
              type="button"
              onClick={() => setSelectedCabin('ALL')}
              className="text-[10px] font-black uppercase tracking-wider text-teal-600 dark:text-teal-400 hover:underline cursor-pointer flex items-center gap-1"
            >
              <span>Show All Cabins (सभी केबिन देखें)</span>
              <span>&rarr;</span>
            </button>
          )}
        </div>

        {/* Thumb-friendly Cabin Filter Buttons */}
        <div className="flex gap-1.5 sm:gap-2 overflow-x-auto pb-1 pt-0.5 no-scrollbar">
          {/* ALL CABINS BUTTON */}
          <button 
            type="button"
            onClick={() => setSelectedCabin('ALL')} 
            className={`whitespace-nowrap px-3 py-2 sm:px-4 sm:py-2 rounded-xl text-[11px] sm:text-xs font-black uppercase tracking-wide border transition-all flex items-center gap-2 cursor-pointer shrink-0 active:scale-95 shadow-xs ${
              selectedCabin === 'ALL' 
                ? 'bg-gradient-to-r from-teal-600 to-emerald-600 text-white border-teal-500 shadow-md shadow-teal-900/20' 
                : isDark 
                  ? 'bg-zinc-950 border-zinc-800 text-zinc-300 hover:bg-zinc-800 hover:text-white' 
                  : 'bg-slate-100 border-slate-200 text-slate-800 hover:bg-slate-200'
            }`}
          >
            <LayoutGrid className="w-3.5 h-3.5" />
            <span>All Cabins</span>
            <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-mono font-bold tabular-nums ${
              selectedCabin === 'ALL' ? 'bg-white/20 text-white' : 'bg-slate-200 dark:bg-zinc-800 text-slate-700 dark:text-zinc-300'
            }`}>
              {seats.length}
            </span>
          </button>

          {/* INDIVIDUAL CABIN BUTTONS */}
          {cabinsList.map(c => {
            const isSelected = selectedCabin === c.id || normalizeCabinKey(selectedCabin) === normalizeCabinKey(c.id);
            return (
              <button 
                key={c.id} 
                type="button"
                onClick={() => setSelectedCabin(c.id)} 
                className={`whitespace-nowrap px-3 py-2 sm:px-4 sm:py-2 rounded-xl text-[11px] sm:text-xs font-black uppercase tracking-wide border transition-all flex items-center gap-2 cursor-pointer shrink-0 active:scale-95 shadow-xs ${
                  isSelected 
                    ? 'bg-gradient-to-r from-teal-600 to-emerald-600 text-white border-teal-500 shadow-md shadow-teal-900/20' 
                    : isDark 
                      ? 'bg-zinc-950 border-zinc-800 text-zinc-300 hover:bg-zinc-800 hover:text-white' 
                      : 'bg-slate-100 border-slate-200 text-slate-800 hover:bg-slate-200'
                }`}
              >
                <Armchair className="w-3.5 h-3.5 opacity-80" />
                <span>{c.name}</span>
                <div className="flex items-center gap-1 font-mono text-[10px] tabular-nums">
                  <span className={`px-1.5 py-0.5 rounded-full font-bold ${
                    isSelected ? 'bg-white/20 text-white' : 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-400'
                  }`}>
                    {c.vacant} Free
                  </span>
                  <span className={`px-1.5 py-0.5 rounded-full font-bold ${
                    isSelected ? 'bg-white/10 text-white/90' : 'bg-red-500/20 text-red-700 dark:text-red-400'
                  }`}>
                    {c.booked}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* PROMINENT SEARCH, DATE AVAILABILITY & STATUS FILTER CONTROLS */}
      <div className="p-2.5 sm:p-3.5 rounded-2xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-white/10 shadow-sm space-y-2.5">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-center">
          
          {/* POWERFUL REAL-TIME SEARCH BAR */}
          <div className="md:col-span-8 relative" id="interactive-seat-search-container">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-teal-500" />
            <input 
              id="interactive-seat-search-input"
              type="text" 
              placeholder="Search seat #, member name, phone... / सीट या सदस्य खोजें" 
              className={`w-full pl-10 pr-9 py-2 rounded-xl text-xs sm:text-sm font-bold border outline-none transition-all ${
                isDark 
                  ? 'bg-zinc-950 border-zinc-800 text-white placeholder-zinc-500 focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20' 
                  : 'bg-slate-50 border-slate-200 text-slate-900 placeholder-slate-400 focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20'
              }`}
              value={seatSearch}
              onChange={e => setSeatSearch(e.target.value)}
              onFocus={() => setIsSearchFocused(true)}
              onBlur={() => setTimeout(() => setIsSearchFocused(false), 200)}
            />
            {seatSearch && (
              <button 
                id="clear-search-btn"
                type="button"
                onClick={() => setSeatSearch('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-800 dark:hover:text-white transition-all rounded-full hover:bg-slate-200 dark:hover:bg-zinc-800 cursor-pointer"
                title="Clear search"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}

            {/* Suggestions Dropdown */}
            {isSearchFocused && searchSuggestions.length > 0 && (
              <div 
                id="search-suggestions-dropdown"
                className={`absolute left-0 right-0 top-full mt-1.5 z-50 rounded-2xl shadow-2xl border overflow-hidden max-h-[260px] overflow-y-auto ${
                  isDark ? 'bg-zinc-950 border-zinc-800 text-white' : 'bg-white border-slate-200 text-slate-900'
                }`}
              >
                <div className="p-2 px-3 border-b border-slate-100 dark:border-white/5 bg-teal-500/10 text-[9px] font-mono font-bold tracking-wider text-teal-600 dark:text-teal-400 uppercase">
                  Suggested Matches ({searchSuggestions.length})
                </div>
                {searchSuggestions.map((sug, index) => (
                  <button
                    key={index}
                    id={`search-suggestion-item-${index}`}
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      setSeatSearch(sug.seat.seatNumber);
                      handleSeatSelect(sug.seat);
                      setIsSearchFocused(false);
                    }}
                    className={`w-full text-left px-3.5 py-2.5 text-xs border-b border-slate-100 dark:border-white/5 last:border-0 hover:bg-teal-500/10 cursor-pointer flex items-center justify-between transition-all ${
                      selectedSeat?.id === sug.seat.id ? 'bg-teal-500/15 text-teal-600 dark:text-teal-400 font-bold' : ''
                    }`}
                  >
                    <span className="flex items-center gap-2 font-bold truncate">
                      <span>{sug.type === 'NAME' ? '👤' : '💺'}</span>
                      <span className="truncate">{sug.label}</span>
                    </span>
                    <span className={`text-[9px] px-2 py-0.5 rounded font-black uppercase tracking-wider shrink-0 font-mono ${
                      sug.seat.status === SeatStatus.BOOKED || sug.seat.status === SeatStatus.TEMPORARY_BOOKED 
                        ? 'bg-red-500/15 text-red-600 dark:text-red-400' 
                        : 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                    }`}>
                      {formatCabinTitle(sug.seat?.cabinId)}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* DATE AVAILABILITY CHECKER */}
          <div className="md:col-span-4 flex items-center gap-2">
            <div className="relative flex-1">
              <CalendarIcon className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-teal-500" />
              <input 
                type="date" 
                className={`w-full pl-9 pr-3 py-2.5 rounded-2xl text-xs font-bold font-mono border outline-none transition-all ${
                  isDark 
                    ? 'bg-zinc-950 border-zinc-800 text-white focus:border-teal-500' 
                    : 'bg-slate-50 border-slate-200 text-slate-800 focus:border-teal-500'
                }`}
                value={viewDate}
                onChange={e => setViewDate(e.target.value)}
                title="Check seat occupancy for this specific date"
              />
            </div>
            {viewDate !== new Date().toISOString().split('T')[0] && (
              <button
                type="button"
                onClick={() => setViewDate(new Date().toISOString().split('T')[0])}
                className="px-3 py-2.5 rounded-2xl bg-teal-500/15 text-teal-600 dark:text-teal-400 hover:bg-teal-500/25 border border-teal-500/30 text-[10px] font-black uppercase transition-all shrink-0 cursor-pointer"
                title="Reset to today's date"
              >
                Today (आज)
              </button>
            )}
          </div>
        </div>

        {/* STATUS QUICK FILTER SEGMENTED BUTTONS */}
        <div className="pt-2 border-t border-slate-100 dark:border-white/5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 mr-1">Filter:</span>
            
            <button 
              type="button"
              onClick={() => setLifecycleFilter('ALL')}
              className={`py-1.5 px-2.5 sm:px-3 rounded-xl text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer tabular-nums ${
                lifecycleFilter === 'ALL' 
                  ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900 shadow-sm' 
                  : isDark ? 'bg-zinc-950 text-zinc-400 hover:text-white border border-zinc-800' : 'bg-slate-100 text-slate-700 hover:text-slate-900'
              }`}
            >
              All ({stats.total})
            </button>

            <button 
              type="button"
              onClick={() => setLifecycleFilter('VACANT_ALL')}
              className={`py-1.5 px-2.5 sm:px-3 rounded-xl text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer tabular-nums ${
                lifecycleFilter === 'VACANT_ALL' 
                  ? 'bg-emerald-600 text-white shadow-sm' 
                  : isDark ? 'bg-emerald-950/40 text-emerald-400 border border-emerald-500/30' : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
              }`}
              title="Show only available/empty seats (खाली सीटें)"
            >
              🟢 Vacant ({stats.available})
            </button>

            <button 
              type="button"
              onClick={() => setLifecycleFilter('BOOKED')}
              className={`py-1.5 px-2.5 sm:px-3 rounded-xl text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer tabular-nums ${
                lifecycleFilter === 'BOOKED' 
                  ? 'bg-red-600 text-white shadow-sm' 
                  : isDark ? 'bg-red-950/40 text-red-400 border border-red-500/30' : 'bg-red-50 text-red-700 border border-red-200'
              }`}
              title="Show only booked seats (भरी सीटें)"
            >
              🔴 Occupied ({stats.permanent + stats.temporary})
            </button>

            <button 
              type="button"
              onClick={() => setLifecycleFilter('PENDING_DUE')}
              className={`py-1.5 px-2.5 sm:px-3 rounded-xl text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer tabular-nums ${
                lifecycleFilter === 'PENDING_DUE' 
                  ? 'bg-violet-600 text-white shadow-sm ring-2 ring-violet-400/50' 
                  : isDark ? 'bg-violet-950/50 text-violet-300 border border-violet-500/40' : 'bg-violet-50 text-violet-800 border border-violet-300'
              }`}
              title="Show seats whose occupant has a pending fee installment/due (किश्त बाकी वाली सीटें)"
            >
              💰 किश्त बाकी / Due ({pendingDueSeatIds.size})
            </button>

            <button 
              type="button"
              onClick={() => setLifecycleFilter('LOCKED')}
              className={`py-1.5 px-2.5 sm:px-3 rounded-xl text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer tabular-nums ${
                lifecycleFilter === 'LOCKED' 
                  ? 'bg-amber-500 text-black shadow-sm font-black' 
                  : isDark ? 'bg-amber-950/40 text-amber-400 border border-amber-500/30' : 'bg-amber-50 text-amber-800 border border-amber-200'
              }`}
              title="Show locked seats (सुरक्षित सीटें)"
            >
              🔒 Locked ({stats.locked})
            </button>

            <button 
              type="button"
              onClick={() => setLifecycleFilter('VACATED_RECENT')}
              className={`py-1.5 px-2.5 sm:px-3 rounded-xl text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer tabular-nums ${
                lifecycleFilter === 'VACATED_RECENT' 
                  ? 'bg-amber-400 text-black shadow-sm font-black' 
                  : isDark ? 'bg-amber-950/40 text-amber-400 border border-amber-500/30' : 'bg-amber-50 text-amber-800 border border-amber-200'
              }`}
              title="Seats whose plan expired within 10 days"
            >
              ⚠️ Expired ≤10d ({vacatedRecentlySeatIds.size})
            </button>
          </div>

          <div className="text-[10px] font-mono text-slate-500 dark:text-slate-400 font-bold tabular-nums">
            Showing {orderedLifecycleSeats.length === 0 ? 0 : `${pageStartIndex + 1}–${pageEndIndex}`} of {orderedLifecycleSeats.length} seats (Max 30 / Page)
          </div>
        </div>
      </div>

      {/* SEAT GRID / CARDS / PHOTO / LIST & DETAILS LAYOUT */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 sm:gap-5 min-w-0 w-full" id="seat-matrix-viewport">
        <div className="lg:col-span-8 space-y-3.5 min-w-0 w-full">
          <div className="p-2.5 sm:p-4 rounded-2xl sm:rounded-[28px] border relative overflow-hidden bg-white dark:bg-zinc-900 border-slate-200 dark:border-white/10 shadow-sm min-w-0">
             <div className="absolute top-0 right-0 p-8 opacity-[0.02] pointer-events-none">
                <Activity className="w-64 h-64" />
             </div>

             {/* Top Windowed 30-Seat Pagination Bar */}
             {orderedLifecycleSeats.length > 0 && (
               <div className="relative z-10 mb-3.5 p-2.5 sm:p-3 rounded-2xl bg-slate-50 dark:bg-black/40 border border-slate-200 dark:border-white/10 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5">
                 <div className="flex items-center justify-between sm:justify-start gap-2">
                   <span className="px-2.5 py-1 rounded-lg bg-teal-600 text-white text-[10px] font-black font-mono uppercase tracking-wider tabular-nums shadow-xs">
                     Batch {safeSeatPage + 1}/{totalSeatPages}
                   </span>
                   <span className="text-[11px] font-bold text-slate-700 dark:text-slate-300 font-mono tabular-nums">
                     Seats {pageStartIndex + 1}–{pageEndIndex} of {orderedLifecycleSeats.length} (Live 30)
                   </span>
                 </div>

                 {totalSeatPages > 1 && (
                   <div className="flex items-center justify-between sm:justify-end gap-1.5 flex-wrap">
                     <button
                       type="button"
                       disabled={safeSeatPage === 0}
                       onClick={() => handleSeatPageChange(safeSeatPage - 1)}
                       className="min-h-[38px] px-3 py-1.5 rounded-xl bg-white dark:bg-zinc-900 border border-slate-300 dark:border-zinc-700 text-slate-800 dark:text-white text-[11px] font-black uppercase tracking-wider flex items-center gap-1 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-slate-100 dark:hover:bg-zinc-800 cursor-pointer active:scale-95 transition-all"
                     >
                       <ChevronLeft className="w-3.5 h-3.5" />
                       <span>Prev 30</span>
                     </button>

                     <div className="flex items-center gap-1 overflow-x-auto max-w-[180px] sm:max-w-none no-scrollbar">
                       {Array.from({ length: totalSeatPages }).map((_, idx) => (
                         <button
                           key={idx}
                           type="button"
                           onClick={() => handleSeatPageChange(idx)}
                           className={`min-w-[34px] min-h-[34px] px-2 rounded-xl text-[11px] font-black font-mono tabular-nums transition-all cursor-pointer ${
                             idx === safeSeatPage
                               ? 'bg-teal-600 text-white shadow-sm ring-2 ring-teal-400/50'
                               : 'bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-zinc-800'
                           }`}
                           title={`Load Seats ${idx * SEATS_PER_PAGE + 1}–${Math.min(orderedLifecycleSeats.length, (idx + 1) * SEATS_PER_PAGE)}`}
                         >
                           {idx + 1}
                         </button>
                       ))}
                     </div>

                     <button
                       type="button"
                       disabled={safeSeatPage >= totalSeatPages - 1}
                       onClick={() => handleSeatPageChange(safeSeatPage + 1)}
                       className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-[11px] font-black uppercase tracking-wider flex items-center gap-1 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer active:scale-95 transition-all shadow-sm"
                     >
                       <span>Next 30</span>
                       <ChevronRight className="w-3.5 h-3.5" />
                     </button>
                   </div>
                 )}
               </div>
             )}
             
             {preferredView === 'GRID' ? (
                /* AUTOMATIC ADAPTIVE GRID MAP WITH ENLARGED MEMBER PHOTOS */
                <div className="space-y-6 relative z-10 transition-all">
                  {groupedSeatsByCabin.map(group => (
                    <div 
                      key={group.cabinId} 
                      className="rounded-2xl border border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-black/30 p-3 sm:p-4 space-y-3.5 shadow-xs min-w-0"
                    >
                      {/* Cabin Partition Header */}
                      <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-200/80 dark:border-white/10">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="p-2 rounded-xl bg-teal-500/15 text-teal-600 dark:text-teal-400 border border-teal-500/30 shrink-0">
                            <Armchair className="w-4 h-4" />
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <h3 className="text-sm sm:text-base font-black uppercase tracking-wider text-slate-900 dark:text-white font-mono">
                                {group.cabinName}
                              </h3>
                              <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                                · {group.seats.length} Seats
                              </span>
                            </div>
                            <p className="text-[9px] font-mono uppercase tracking-wider text-slate-500 dark:text-slate-400">
                              Permanent Seats · क्रमानुसार सीटें
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-[10px] font-mono font-bold text-emerald-700 dark:text-emerald-300 tabular-nums">
                            {group.vacantCount} Vacant
                          </span>
                          <span className="text-slate-400">·</span>
                          <span className="text-[10px] font-mono font-bold text-red-700 dark:text-red-300 tabular-nums">
                            {group.bookedCount} Occupied
                          </span>
                          {selectedCabin === 'ALL' && (
                            <button
                              type="button"
                              onClick={() => setSelectedCabin(group.cabinId)}
                              className="text-[9.5px] font-mono font-black uppercase px-2.5 py-1 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-700 dark:text-cyan-400 border border-cyan-500/30 transition-all cursor-pointer"
                              title={`Focus on ${group.cabinName} only`}
                            >
                              Focus &rarr;
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Executive Responsive Cabin Seats Grid (Auto-adjusted mobile/desktop density) */}
                      <div className="grid grid-cols-[repeat(auto-fill,minmax(76px,1fr))] sm:grid-cols-[repeat(auto-fill,minmax(106px,1fr))] gap-1.5 sm:gap-2.5 relative z-10 transition-all">
                        {group.seats.map(s => {
                          const isSelected = selectedSeat?.id === s.id;
                          const b = activeApprovedBookingsMap.get(s.id) || (s.seatNumber ? activeApprovedBookingsMap.get(s.seatNumber) : undefined);
                          const isOccupiedOrValid = Boolean(s.currentUserId || s.status === SeatStatus.BOOKED || s.status === SeatStatus.FLEXIBLE_BOOKED);
                          const occupantId = s.currentUserId || (isOccupiedOrValid ? b?.userId : undefined);
                          const occupant = occupantId ? userByIdMap.get(occupantId) : null;
                          const occupantName = occupant ? occupant.name.split(' ')[0] : null;
                          const dueInfo = pendingDueBySeatMap.get(s.id) || (s.seatNumber ? pendingDueBySeatMap.get(s.seatNumber) : undefined);

                          const isSeatExpired = (vacatedRecentlySeatIds.has(s.id) || (s.seatNumber && vacatedRecentlySeatIds.has(s.seatNumber))) && (s.status === SeatStatus.ACTIVE);
                          const expiredInfo = isSeatExpired ? (expiredSeatsDataMap.get(s.id) || (s.seatNumber ? expiredSeatsDataMap.get(s.seatNumber) : undefined)) : null;
                          const expiredPhone = expiredInfo?.lastUserPhone || expiredInfo?.lastUser?.phone || '';
                          const seatShortLabel = (s?.seatNumber || "").includes("-") ? s.seatNumber.split("-")[1] : (s?.seatNumber || s?.id || "");

                          const isJustOccupied = Boolean(newlyOccupiedSeatIds[s.id]);
                          const gridContentKey = occupant
                            ? `occ-${occupant.id}`
                            : isSeatExpired
                              ? `exp-${expiredInfo?.lastUserName || 'prev'}`
                              : `avail-${s.status}-${s.isLocked ? 'lock' : 'free'}`;

                          return (
                            <div key={s.id} className="relative group flex flex-col items-center">
                              <motion.button 
                                type="button"
                                onClick={() => handleSeatSelect(s)}
                                animate={
                                  isJustOccupied
                                    ? {
                                        scale: [1, 1.09, 0.97, 1.02, 1],
                                        boxShadow: [
                                          '0 0 0 0px rgba(16, 185, 129, 0.55)',
                                          '0 0 0 7px rgba(239, 68, 68, 0.42)',
                                          '0 0 18px 2px rgba(239, 68, 68, 0.28)',
                                          '0 0 0 0px rgba(239, 68, 68, 0)',
                                        ],
                                      }
                                    : { scale: isSelected ? 1.03 : 1 }
                                }
                                whileHover={{ scale: isSelected ? 1.04 : 1.02 }}
                                whileTap={{ scale: 0.96 }}
                                transition={isJustOccupied ? SEAT_OCCUPY_CARD_TRANSITION : SEAT_IDLE_SPRING}
                                title={
                                  s.isLocked
                                    ? `Seat Locked: ${s.lockedReason || 'Reserved by Admin'}`
                                    : occupant
                                      ? `Occupied by: ${occupant.name} (${occupant.phone || 'N/A'})${dueInfo ? ` • किश्त बाकी: ₹${dueInfo.dueAmount}` : ''}`
                                      : isSeatExpired
                                        ? `Expired Seat: ${expiredInfo?.lastUserName || 'Previous Member'} (${expiredPhone || 'N/A'})`
                                        : `Seat ${s.seatNumber} (Vacant)`
                                }
                                className={`w-full rounded-2xl flex flex-col items-center justify-between transition-all duration-300 border-2 relative p-1.5 sm:p-2 min-h-[96px] sm:min-h-[120px] cursor-pointer select-none overflow-visible ${
                                  isSelected
                                    ? 'z-10 ring-2 ring-cyan-400 shadow-lg'
                                    : dueInfo
                                      ? 'ring-2 ring-violet-500/80 dark:ring-amber-400/80 shadow-md'
                                      : 'shadow-xs hover:shadow-md'
                                } ${getSeatColors(s, isSelected)}`}
                              >
                                <SeatOccupancyTransitionFX active={isJustOccupied} compact />

                                {s.isLocked && (
                                  <div 
                                    className="absolute -top-1.5 -left-1.5 z-20 flex items-center justify-center w-5 h-5 rounded-full bg-amber-500 text-black shadow-md border-2 border-white dark:border-black"
                                    title={`Seat Locked: ${s.lockedReason || 'Reserved by Admin'}`}
                                  >
                                    <Lock className="w-2.5 h-2.5 text-black stroke-[3]" />
                                  </div>
                                )}

                                {/* Pending Kist / Installment Due Badge on Grid Seat */}
                                {dueInfo && dueInfo.dueAmount > 0 && (
                                  <div
                                    className={`absolute -top-2 -right-1 z-20 px-1.5 py-0.5 rounded-full text-[8px] font-black font-mono tabular-nums tracking-tight shadow-md border ${
                                      dueInfo.isOverdue
                                        ? 'bg-amber-400 text-slate-950 border-slate-950/30 animate-pulse'
                                        : 'bg-violet-600 text-white border-white/80'
                                    }`}
                                    title={`Pending Installment Due: ₹${dueInfo.dueAmount}${dueInfo.nextDueDate ? ` (Due: ${dueInfo.nextDueDate})` : ''}`}
                                  >
                                    ₹{dueInfo.dueAmount} बाकी
                                  </div>
                                )}

                                {/* Seat Number Header */}
                                <div className="w-full flex items-center justify-between gap-1">
                                  <span className="text-[11px] sm:text-xs font-black font-mono tabular-nums text-current leading-none">
                                    #{seatShortLabel}
                                  </span>
                                  {s.type !== 'STANDARD' && !dueInfo && (
                                    <Zap className="w-3 h-3 text-amber-500 shrink-0" />
                                  )}
                                </div>

                                <AnimatePresence mode="wait" initial={false}>
                                  <motion.div
                                    key={gridContentKey}
                                    initial={{ opacity: 0, scale: 0.72, y: 6 }}
                                    animate={{ opacity: 1, scale: 1, y: 0 }}
                                    exit={{ opacity: 0, scale: 0.78, y: -6 }}
                                    transition={SEAT_CONTENT_TRANSITION}
                                    className="w-full flex flex-col items-center justify-center"
                                  >
                                    {occupant?.photoUrl ? (
                                      <div 
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          openStudentPhotoLightbox({
                                            photoUrl: occupant.photoUrl!,
                                            studentName: occupant.name,
                                            studentPhone: occupant.phone,
                                            seatNumber: s.seatNumber,
                                            cabinId: s.cabinId,
                                            status: s.status,
                                            user: occupant,
                                            booking: b,
                                            seat: s
                                          });
                                        }}
                                        className={`w-12 h-12 sm:w-14 sm:h-14 rounded-xl overflow-hidden border-2 shadow-sm cursor-pointer hover:scale-105 transition-transform shrink-0 my-1 relative z-10 bg-slate-800 flex items-center justify-center ${
                                          dueInfo ? 'border-amber-300 ring-1 ring-amber-400/60' : 'border-white/80 dark:border-white/40'
                                        }`}
                                        title={`Tap to view photo of ${occupant.name}`}
                                      >
                                        <img 
                                          src={convertGoogleDriveUrlToDirect(occupant.photoUrl)} 
                                          alt={occupant.name}
                                          loading="lazy"
                                          referrerPolicy="no-referrer"
                                          className="w-full h-full object-cover" 
                                          onError={(e) => {
                                            (e.currentTarget as HTMLImageElement).style.display = 'none';
                                          }}
                                        />
                                      </div>
                                    ) : occupant ? (
                                      <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-xl bg-black/15 dark:bg-white/15 border border-white/30 flex items-center justify-center font-black text-base sm:text-lg my-1">
                                        {String(occupant.name || 'M').charAt(0).toUpperCase()}
                                      </div>
                                    ) : isSeatExpired && expiredInfo?.lastUser?.photoUrl ? (
                                      <div 
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          openStudentPhotoLightbox({
                                            photoUrl: expiredInfo.lastUser.photoUrl!,
                                            studentName: expiredInfo.lastUserName,
                                            studentPhone: expiredInfo.lastUserPhone,
                                            seatNumber: s.seatNumber,
                                            cabinId: s.cabinId,
                                            status: 'EXPIRED',
                                            user: expiredInfo.lastUser,
                                            seat: s
                                          });
                                        }}
                                        className="w-12 h-12 sm:w-14 sm:h-14 rounded-xl overflow-hidden border-2 border-amber-400 shadow-sm cursor-pointer hover:scale-105 transition-transform shrink-0 my-1 relative z-10 opacity-85"
                                        title={`Expired member: ${expiredInfo.lastUserName}`}
                                      >
                                        <img 
                                          src={convertGoogleDriveUrlToDirect(expiredInfo.lastUser.photoUrl)} 
                                          alt={expiredInfo.lastUserName}
                                          loading="lazy"
                                          referrerPolicy="no-referrer"
                                          className="w-full h-full object-cover" 
                                        />
                                      </div>
                                    ) : (
                                      <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-xl bg-black/5 dark:bg-white/10 flex items-center justify-center my-1">
                                        <Armchair className="w-6 h-6 transition-transform duration-200 group-hover:scale-110 text-current opacity-85" />
                                      </div>
                                    )}

                                    {occupantName ? (
                                      <span className="text-[10px] font-bold tracking-tight truncate w-full text-center px-0.5 text-current" title={occupant?.name}>
                                        {occupantName}
                                      </span>
                                    ) : isSeatExpired ? (
                                      <span className="text-[9px] font-black tracking-tight truncate w-full text-center px-1 text-amber-800 dark:text-amber-200 font-mono" title={`Expired Member: ${expiredInfo?.lastUserName || 'Member'}`}>
                                        {expiredInfo?.lastUserName ? `Exp: ${expiredInfo.lastUserName.split(' ')[0]}` : 'Expired'}
                                      </span>
                                    ) : s.isLocked ? (
                                      <span className="text-[9px] font-black tracking-tight truncate w-full text-center text-amber-700 dark:text-amber-300">
                                        Locked
                                      </span>
                                    ) : s.status === SeatStatus.MAINTENANCE ? (
                                      <span className="text-[9px] font-black tracking-tight truncate w-full text-center opacity-80">
                                        Maint
                                      </span>
                                    ) : (
                                      <span className="text-[9px] font-black tracking-tight truncate w-full text-center text-emerald-800 dark:text-emerald-300">
                                        खाली
                                      </span>
                                    )}
                                  </motion.div>
                                </AnimatePresence>
                              </motion.button>

                              {isSeatExpired && expiredPhone && expiredPhone !== 'N/A' && (
                                <div className="mt-1 flex items-center justify-center gap-1 w-full">
                                  <a
                                    href={`tel:${expiredPhone}`}
                                    onClick={(e) => e.stopPropagation()}
                                    className="p-1 rounded-md bg-emerald-600 hover:bg-emerald-500 text-white shadow-xs transition-transform active:scale-90 flex items-center justify-center"
                                    title={`Call expired member (${expiredInfo?.lastUserName || 'Member'})`}
                                  >
                                    <Phone className="w-2.5 h-2.5" />
                                  </a>
                                  <a
                                    href={(() => {
                                      const cfg = MockDb.getSettings();
                                      const appLink = cfg?.Sharelink || cfg?.shareapp || (typeof window !== 'undefined' ? window.location.origin : '');
                                      const libName = cfg?.app_name || 'Super 100 Smart Library';
                                      const msg = `*${libName}*\nनमस्ते *${expiredInfo?.lastUserName || 'Member'} जी*,\nआपकी सीट *#${s.seatNumber}${s.cabinId ? ` (Cabin ${s.cabinId})` : ''}* की सदस्यता समाप्त (Expired) हो चुकी है।${expiredInfo?.expiredDate ? `\n📅 *समाप्ति तिथि:* ${expiredInfo.expiredDate}` : ''}\n\nकृपया अपनी सीट नवीनीकरण (Renewal) कराने हेतु संपर्क करें।${appLink ? `\n\n🔗 *App Link:*\n${appLink}` : ''}\n\nधन्यवाद!`;
                                      return `https://wa.me/91${String(expiredPhone).replace(/\D/g, '').slice(-10)}?text=${encodeURIComponent(msg)}`;
                                    })()}
                                    target="_blank"
                                    rel="noreferrer"
                                    onClick={(e) => e.stopPropagation()}
                                    className="p-1 rounded-md bg-emerald-500 hover:bg-emerald-400 text-white shadow-xs transition-transform active:scale-90 flex items-center justify-center"
                                    title={`WhatsApp expired member (${expiredInfo?.lastUserName || 'Member'})`}
                                  >
                                    <MessageSquare className="w-2.5 h-2.5" />
                                  </a>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
             ) : preferredView === 'CARDS' ? (
                /* CARD VIEW: RESPONSIVE DETAILED MEMBER & SEAT CARDS */
                <div className="space-y-6 relative z-10 transition-all">
                  {groupedSeatsByCabin.map(group => (
                    <div
                      key={group.cabinId}
                      className="rounded-2xl border border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-black/30 p-3 sm:p-4 space-y-3 min-w-0"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200/80 dark:border-white/10">
                        <h3 className="text-sm font-black uppercase tracking-wider text-slate-900 dark:text-white font-mono">
                          {group.cabinName} · {group.seats.length} Seats
                        </h3>
                        <span className="text-[10px] font-mono font-bold text-slate-500 dark:text-slate-400 tabular-nums">
                          {group.vacantCount} Vacant · {group.bookedCount} Occupied
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-2.5 sm:gap-3">
                        {group.seats.map(s => {
                          const isSelected = selectedSeat?.id === s.id;
                          const b = activeApprovedBookingsMap.get(s.id) || (s.seatNumber ? activeApprovedBookingsMap.get(s.seatNumber) : undefined);
                          const isOccupied = Boolean(s.currentUserId || s.status === SeatStatus.BOOKED || s.status === SeatStatus.FLEXIBLE_BOOKED);
                          const occupantId = s.currentUserId || (isOccupied ? b?.userId : undefined);
                          const occupant = occupantId ? userByIdMap.get(occupantId) : null;
                          const dueInfo = pendingDueBySeatMap.get(s.id) || (s.seatNumber ? pendingDueBySeatMap.get(s.seatNumber) : undefined);
                          const isSeatExpired = !occupant && (vacatedRecentlySeatIds.has(s.id) || (s.seatNumber && vacatedRecentlySeatIds.has(s.seatNumber))) && (s.status === SeatStatus.ACTIVE);
                          const expiredInfo = isSeatExpired ? (expiredSeatsDataMap.get(s.id) || (s.seatNumber ? expiredSeatsDataMap.get(s.seatNumber) : undefined)) : null;
                          const cardPhoto = occupant?.photoUrl || expiredInfo?.lastUser?.photoUrl;
                          const cardDisplayName = occupant?.name || (expiredInfo?.lastUserName || 'Expired Member');
                          const cardPhone = occupant?.phone || expiredInfo?.lastUserPhone || '';
                          const seatShortLabel = (s?.seatNumber || "").includes("-") ? s.seatNumber.split("-")[1] : (s?.seatNumber || s?.id || "");
                          const validUntil = b?.endDate ? String(b.endDate).split('T')[0] : null;

                          const isJustOccupied = Boolean(newlyOccupiedSeatIds[s.id]);
                          const cardStatusKey = occupant ? `occ-${occupant.id}` : isSeatExpired ? 'exp' : `avail-${s.status}`;

                          return (
                            <motion.div
                              key={s.id}
                              onClick={() => handleSeatSelect(s)}
                              animate={
                                isJustOccupied
                                  ? {
                                      scale: [1, 1.045, 0.985, 1.01, 1],
                                      boxShadow: [
                                        '0 0 0 0px rgba(16, 185, 129, 0.5)',
                                        '0 0 0 6px rgba(239, 68, 68, 0.38)',
                                        '0 0 18px 2px rgba(239, 68, 68, 0.24)',
                                        '0 0 0 0px rgba(239, 68, 68, 0)',
                                      ],
                                    }
                                  : { scale: 1 }
                              }
                              whileHover={{ y: -2 }}
                              transition={isJustOccupied ? SEAT_OCCUPY_CARD_TRANSITION : SEAT_IDLE_SPRING}
                              className={`relative p-3 rounded-2xl border-2 transition-colors duration-500 cursor-pointer flex items-center gap-3 min-w-0 ${
                                isSelected
                                  ? 'ring-2 ring-cyan-400 shadow-lg'
                                  : dueInfo
                                    ? 'ring-2 ring-violet-500/80 dark:ring-amber-400/80 shadow-md'
                                    : 'hover:shadow-md'
                              } ${getSeatColors(s, isSelected)}`}
                            >
                              <SeatOccupancyTransitionFX active={isJustOccupied} />

                              {/* Large Portrait Photo */}
                              <AnimatePresence mode="wait" initial={false}>
                                <motion.div
                                  key={`card-media-${cardStatusKey}`}
                                  initial={{ opacity: 0, scale: 0.78 }}
                                  animate={{ opacity: 1, scale: 1 }}
                                  exit={{ opacity: 0, scale: 0.78 }}
                                  transition={SEAT_CONTENT_TRANSITION}
                                  className="shrink-0"
                                >
                                  {cardPhoto ? (
                                    <div
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        openStudentPhotoLightbox({
                                          photoUrl: cardPhoto,
                                          studentName: cardDisplayName,
                                          studentPhone: cardPhone,
                                          seatNumber: s.seatNumber,
                                          cabinId: s.cabinId,
                                          status: isSeatExpired ? 'EXPIRED' : s.status,
                                          user: occupant || expiredInfo?.lastUser || undefined,
                                          booking: b || expiredInfo?.lastBooking,
                                          seat: s
                                        });
                                      }}
                                      className={`w-16 h-20 sm:w-20 sm:h-20 rounded-xl overflow-hidden border-2 shrink-0 bg-slate-800 shadow-sm cursor-pointer ${
                                        isSeatExpired ? 'border-amber-400 opacity-85' : dueInfo ? 'border-amber-300' : 'border-white/70'
                                      }`}
                                    >
                                      <img
                                        src={convertGoogleDriveUrlToDirect(cardPhoto)}
                                        alt={cardDisplayName}
                                        loading="lazy"
                                        referrerPolicy="no-referrer"
                                        className="w-full h-full object-cover"
                                      />
                                    </div>
                                  ) : (
                                    <div className="w-16 h-20 sm:w-20 sm:h-20 rounded-xl bg-black/10 dark:bg-white/10 border border-white/20 flex flex-col items-center justify-center shrink-0">
                                      {occupant ? (
                                        <span className="text-2xl font-black">{String(occupant.name || 'M').charAt(0).toUpperCase()}</span>
                                      ) : isSeatExpired && expiredInfo?.lastUserName ? (
                                        <span className="text-2xl font-black text-amber-600 dark:text-amber-300">
                                          {String(expiredInfo.lastUserName || 'M').charAt(0).toUpperCase()}
                                        </span>
                                      ) : (
                                        <Armchair className="w-7 h-7 opacity-80" />
                                      )}
                                      <span className="text-[10px] font-black font-mono tabular-nums mt-1">#{seatShortLabel}</span>
                                    </div>
                                  )}
                                </motion.div>
                              </AnimatePresence>

                              <div className="min-w-0 flex-1 space-y-1 text-left">
                                <div className="flex items-center justify-between gap-1.5 flex-wrap">
                                  <span className="text-sm font-black font-mono tabular-nums">
                                    Seat {s.seatNumber}
                                  </span>
                                  <div className="flex items-center gap-1">
                                    {dueInfo && dueInfo.dueAmount > 0 && (
                                      <span className={`px-1.5 py-0.5 rounded-md text-[9px] font-black font-mono tabular-nums ${
                                        dueInfo.isOverdue ? 'bg-amber-400 text-slate-950' : 'bg-violet-600 text-white'
                                      }`}>
                                        ₹{dueInfo.dueAmount} बाकी
                                      </span>
                                    )}
                                    <AnimatePresence mode="wait" initial={false}>
                                      <motion.span
                                        key={`card-badge-${cardStatusKey}`}
                                        initial={{ opacity: 0, y: -4, scale: 0.85 }}
                                        animate={{ opacity: 1, y: 0, scale: 1 }}
                                        exit={{ opacity: 0, y: 4, scale: 0.85 }}
                                        transition={SEAT_CONTENT_TRANSITION}
                                        className="text-[10px] font-black uppercase"
                                      >
                                        {s.isLocked ? 'Locked' : occupant ? 'Permanent' : isSeatExpired ? 'Expired' : s.status === SeatStatus.MAINTENANCE ? 'Maint' : 'Vacant'}
                                      </motion.span>
                                    </AnimatePresence>
                                  </div>
                                </div>

                                <p className="text-xs sm:text-sm font-black truncate">
                                  {occupant
                                    ? occupant.name
                                    : isSeatExpired
                                      ? `Exp: ${expiredInfo?.lastUserName || 'Previous Member'}`
                                      : s.isLocked
                                        ? (s.lockedReason || 'Admin Reserved')
                                        : 'Available Seat (खाली)'}
                                </p>

                                <p className="text-[10px] font-mono opacity-85 truncate tabular-nums">
                                  {occupant
                                    ? `${occupant.phone || 'No Phone'}${validUntil ? ` · Exp ${validUntil}` : ''}`
                                    : isSeatExpired
                                      ? `${cardPhone || 'No Phone'}${expiredInfo?.expiredDate ? ` · Ended ${expiredInfo.expiredDate}` : ''}`
                                      : `${group.cabinName} · ₹${s.price || 400}/mo`}
                                </p>

                                {isAdminOrAbove && (
                                  <div className="flex items-center gap-1.5 pt-1 flex-wrap">
                                    {occupant ? (
                                      <>
                                        {dueInfo && setActiveTab && (
                                          <button
                                            type="button"
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              setActiveTab('FEE_INSTALLMENTS');
                                            }}
                                            className="px-2 py-1 rounded-lg bg-violet-600 hover:bg-violet-500 text-white text-[9px] font-black uppercase cursor-pointer shadow-xs"
                                          >
                                            किश्त जमा करें
                                          </button>
                                        )}
                                        <button
                                          type="button"
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            setShiftModalConfig({ isOpen: true, seat: s, mode: 'SHIFT_OUT' });
                                          }}
                                          className="px-2 py-1 rounded-lg bg-indigo-600 text-white text-[9px] font-black uppercase cursor-pointer"
                                        >
                                          Shift
                                        </button>
                                        <button
                                          type="button"
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            handleVacateSeat(s);
                                          }}
                                          className="px-2 py-1 rounded-lg bg-red-600/90 text-white text-[9px] font-black uppercase cursor-pointer"
                                        >
                                          Vacate
                                        </button>
                                      </>
                                    ) : (
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          setAssignModalConfig({ isOpen: true, seat: s });
                                        }}
                                        className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-[9px] font-black uppercase cursor-pointer"
                                      >
                                        Assign Member
                                      </button>
                                    )}
                                  </div>
                                )}
                              </div>
                            </motion.div>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
             ) : preferredView === 'PHOTO' ? (
                /* PHOTO VIEW: LARGE PORTRAIT PHOTO TILES WITH CORNER SEAT NUMBER BADGE */
                <div className="space-y-6 relative z-10 transition-all">
                  {groupedSeatsByCabin.map(group => (
                    <div
                      key={group.cabinId}
                      className="rounded-2xl border border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-black/30 p-3 sm:p-4 space-y-3 min-w-0"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200/80 dark:border-white/10">
                        <h3 className="text-sm font-black uppercase tracking-wider text-slate-900 dark:text-white font-mono">
                          {group.cabinName} · Photo Matrix
                        </h3>
                        <span className="text-[10px] font-mono font-bold text-slate-500 dark:text-slate-400 tabular-nums">
                          {group.vacantCount} Free · {group.bookedCount} Assigned
                        </span>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5 sm:gap-3.5">
                        {group.seats.map(s => {
                          const isSelected = selectedSeat?.id === s.id;
                          const b = activeApprovedBookingsMap.get(s.id) || (s.seatNumber ? activeApprovedBookingsMap.get(s.seatNumber) : undefined);
                          const isOccupied = Boolean(s.currentUserId || s.status === SeatStatus.BOOKED || s.status === SeatStatus.FLEXIBLE_BOOKED);
                          const occupantId = s.currentUserId || (isOccupied ? b?.userId : undefined);
                          const occupant = occupantId ? userByIdMap.get(occupantId) : null;
                          const dueInfo = pendingDueBySeatMap.get(s.id) || (s.seatNumber ? pendingDueBySeatMap.get(s.seatNumber) : undefined);
                          const isSeatExpired = (vacatedRecentlySeatIds.has(s.id) || (s.seatNumber && vacatedRecentlySeatIds.has(s.seatNumber))) && (s.status === SeatStatus.ACTIVE);
                          const expiredInfo = isSeatExpired ? (expiredSeatsDataMap.get(s.id) || (s.seatNumber ? expiredSeatsDataMap.get(s.seatNumber) : undefined)) : null;
                          const displayPhoto = occupant?.photoUrl || (isSeatExpired ? expiredInfo?.lastUser?.photoUrl : undefined);
                          const seatShortLabel = (s?.seatNumber || "").includes("-") ? s.seatNumber.split("-")[1] : (s?.seatNumber || s?.id || "");

                          const isJustOccupied = Boolean(newlyOccupiedSeatIds[s.id]);
                          const photoStateKey = occupant ? `occ-${occupant.id}` : isSeatExpired ? 'exp' : `avail-${s.status}`;

                          return (
                            <motion.div
                              key={s.id}
                              onClick={() => handleSeatSelect(s)}
                              animate={
                                isJustOccupied
                                  ? {
                                      scale: [1, 1.06, 0.98, 1.015, 1],
                                      boxShadow: [
                                        '0 0 0 0px rgba(16, 185, 129, 0.5)',
                                        '0 0 0 7px rgba(239, 68, 68, 0.42)',
                                        '0 0 20px 2px rgba(239, 68, 68, 0.28)',
                                        '0 0 0 0px rgba(239, 68, 68, 0)',
                                      ],
                                    }
                                  : { scale: isSelected ? 1.02 : 1 }
                              }
                              whileHover={{ scale: 1.025 }}
                              whileTap={{ scale: 0.97 }}
                              transition={isJustOccupied ? SEAT_OCCUPY_CARD_TRANSITION : SEAT_IDLE_SPRING}
                              className={`relative aspect-[4/5] rounded-2xl overflow-hidden border-2 cursor-pointer group transition-colors duration-500 shadow-sm ${
                                isSelected
                                  ? 'ring-2 ring-cyan-400 border-cyan-400 shadow-xl'
                                  : dueInfo
                                    ? 'ring-2 ring-violet-500 border-violet-400 shadow-md'
                                    : 'border-slate-300 dark:border-white/15'
                              } ${!displayPhoto ? getSeatColors(s, isSelected) : 'bg-slate-950'}`}
                            >
                              <SeatOccupancyTransitionFX active={isJustOccupied} />

                              {/* Full-tile Member Photo or Clean Status Centerpiece */}
                              <AnimatePresence mode="wait" initial={false}>
                                <motion.div
                                  key={`photo-body-${photoStateKey}`}
                                  initial={{ opacity: 0, scale: 0.92 }}
                                  animate={{ opacity: 1, scale: 1 }}
                                  exit={{ opacity: 0, scale: 1.04 }}
                                  transition={SEAT_CONTENT_TRANSITION}
                                  className="w-full h-full"
                                >
                                  {displayPhoto ? (
                                    <img
                                      src={convertGoogleDriveUrlToDirect(displayPhoto)}
                                      alt={occupant?.name || expiredInfo?.lastUserName || s.seatNumber}
                                      loading="lazy"
                                      referrerPolicy="no-referrer"
                                      className={`w-full h-full object-cover transition-transform duration-300 group-hover:scale-105 ${isSeatExpired ? 'opacity-70 grayscale-[35%]' : ''}`}
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        if (occupant?.photoUrl) {
                                          openStudentPhotoLightbox({
                                            photoUrl: occupant.photoUrl,
                                            studentName: occupant.name,
                                            studentPhone: occupant.phone,
                                            seatNumber: s.seatNumber,
                                            cabinId: s.cabinId,
                                            status: s.status,
                                            user: occupant,
                                            booking: b,
                                            seat: s
                                          });
                                        } else {
                                          handleSeatSelect(s);
                                        }
                                      }}
                                    />
                                  ) : (
                                    <div className="w-full h-full flex flex-col items-center justify-center p-3">
                                      {occupant ? (
                                        <div className="w-16 h-16 rounded-2xl bg-black/20 dark:bg-white/15 flex items-center justify-center font-black text-2xl">
                                          {String(occupant.name || 'M').charAt(0).toUpperCase()}
                                        </div>
                                      ) : (
                                        <Armchair className="w-10 h-10 opacity-75" />
                                      )}
                                    </div>
                                  )}
                                </motion.div>
                              </AnimatePresence>

                              {/* CORNER SEAT NUMBER BADGE (Top-Left) */}
                              <div className="absolute top-2 left-2 z-20 px-2 py-0.5 rounded-lg bg-slate-950/85 text-white border border-white/25 text-xs font-black font-mono tabular-nums shadow-md">
                                #{seatShortLabel}
                              </div>

                              {/* Top-Right Lock / Pending Due / Status Dot */}
                              {s.isLocked ? (
                                <div className="absolute top-2 right-2 z-20 p-1 rounded-lg bg-amber-500 text-black shadow-md">
                                  <Lock className="w-3 h-3 stroke-[3]" />
                                </div>
                              ) : dueInfo && dueInfo.dueAmount > 0 ? (
                                <div className={`absolute top-2 right-2 z-20 px-1.5 py-0.5 rounded-lg text-[9px] font-black font-mono tabular-nums shadow-md ${
                                  dueInfo.isOverdue ? 'bg-amber-400 text-slate-950' : 'bg-violet-600 text-white'
                                }`}>
                                  ₹{dueInfo.dueAmount} बाकी
                                </div>
                              ) : occupant ? (
                                <motion.div
                                  key="dot-occupied"
                                  initial={isJustOccupied ? { scale: 0.4, opacity: 0 } : false}
                                  animate={{ scale: isJustOccupied ? [0.4, 1.5, 1] : 1, opacity: 1 }}
                                  transition={SEAT_CONTENT_TRANSITION}
                                  className="absolute top-2.5 right-2.5 z-20 w-2.5 h-2.5 rounded-full bg-red-500 ring-2 ring-white/80 shadow"
                                />
                              ) : (
                                <div className="absolute top-2.5 right-2.5 z-20 w-2.5 h-2.5 rounded-full bg-emerald-400 ring-2 ring-white/80 shadow" />
                              )}

                              {/* Bottom Contrast Scrim for Readable Identity & Status */}
                              <div className="absolute inset-x-0 bottom-0 z-10 p-2.5 pt-8 bg-gradient-to-t from-black/90 via-black/55 to-transparent text-white text-left">
                                <p className="text-xs font-black truncate leading-tight">
                                  {occupant ? occupant.name : isSeatExpired ? `Exp: ${expiredInfo?.lastUserName || 'Member'}` : s.isLocked ? 'Locked Seat' : s.status === SeatStatus.MAINTENANCE ? 'Deactivated' : 'Vacant (खाली)'}
                                </p>
                                <p className="text-[10px] font-mono text-white/80 truncate mt-0.5 tabular-nums">
                                  {occupant
                                    ? `${occupant.phone || 'Permanent'}${dueInfo ? ` · ₹${dueInfo.dueAmount} Due` : ''}`
                                    : s.isLocked
                                      ? (s.lockedReason || 'Reserved')
                                      : `Seat ${s.seatNumber}`}
                                </p>
                              </div>
                            </motion.div>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
             ) : (
                /* DECK POD SYSTEM VIEW COMPONENT - GROUPED BY CABIN IN SEQUENCE */
                <div className="space-y-6 relative z-10 transition-all max-h-[600px] overflow-y-auto pr-1">
                  {groupedSeatsByCabin.map(group => (
                    <div 
                      key={group.cabinId} 
                      className="rounded-2xl border border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-black/30 p-3 sm:p-5 space-y-3 shadow-xs min-w-0"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200/80 dark:border-white/10">
                        <h4 className="text-xs sm:text-sm font-black uppercase tracking-wider text-slate-900 dark:text-white font-mono">
                          {group.cabinName} ({group.seats.length} Seats)
                        </h4>
                        <span className="text-[10px] font-mono font-bold text-slate-500 dark:text-slate-400 tabular-nums">
                          {group.vacantCount} Vacant · {group.bookedCount} Occupied
                        </span>
                      </div>

                      <div className="space-y-2.5">
                        {group.seats.map(s => {
                          const isSelected = selectedSeat?.id === s.id;
                          const isRecentlyVacant = vacatedRecentlySeatIds.has(s.id) || vacatedRecentlySeatIds.has(s.seatNumber);
                          const b = activeApprovedBookingsMap.get(s.id) || (s.seatNumber ? activeApprovedBookingsMap.get(s.seatNumber) : undefined);
                          const occupant = s.currentUserId ? userByIdMap.get(s.currentUserId) : (b?.userId && s.status === SeatStatus.BOOKED ? userByIdMap.get(b.userId) : null);
                          const dueInfo = pendingDueBySeatMap.get(s.id) || (s.seatNumber ? pendingDueBySeatMap.get(s.seatNumber) : undefined);
                          const expiredInfo = (!occupant && isRecentlyVacant) ? (expiredSeatsDataMap.get(s.id) || (s.seatNumber ? expiredSeatsDataMap.get(s.seatNumber) : undefined)) : null;
                          const deckPhoto = occupant?.photoUrl || expiredInfo?.lastUser?.photoUrl;
                          
                          let sysCode = 'VACANT';
                          let sysDesc = 'Available for permanent allocation';
                          let dotBg = 'bg-emerald-500';
                          let statusColor = 'text-emerald-700 dark:text-emerald-300';
                          let borderStyle = 'border-slate-200 dark:border-slate-800 bg-emerald-50/50 dark:bg-emerald-950/20 text-slate-900 dark:text-white';
                          
                          if (s.isLocked) {
                            sysCode = 'LOCKED';
                            sysDesc = s.lockedReason ? `Locked: ${s.lockedReason}` : 'Locked by Administrator';
                            dotBg = 'bg-amber-500';
                            statusColor = 'text-amber-700 dark:text-amber-300';
                            borderStyle = 'border-amber-400 dark:border-amber-600 bg-amber-50/50 dark:bg-amber-950/20 text-slate-900 dark:text-white';
                          } else if (s.status === SeatStatus.BOOKED) {
                            sysCode = 'OCCUPIED';
                            sysDesc = occupant ? `${occupant.name}${occupant.phone ? ` · ${occupant.phone}` : ''}` : 'Permanent member assigned';
                            dotBg = 'bg-red-500';
                            statusColor = 'text-red-700 dark:text-red-300';
                            borderStyle = 'border-slate-200 dark:border-slate-800 bg-red-50/50 dark:bg-red-950/20 text-slate-900 dark:text-white';
                          } else if (s.status === SeatStatus.FLEXIBLE_BOOKED) {
                            sysCode = 'FLEX';
                            sysDesc = 'Flexible seat booking';
                            dotBg = 'bg-purple-500';
                            statusColor = 'text-purple-700 dark:text-purple-300';
                            borderStyle = 'border-slate-200 dark:border-slate-800 bg-purple-50/50 dark:bg-purple-950/20 text-slate-900 dark:text-white';
                          } else if (s.status === SeatStatus.MAINTENANCE) {
                            sysCode = 'INACTIVE';
                            sysDesc = 'Seat deactivated';
                            dotBg = 'bg-zinc-600';
                            statusColor = 'text-slate-700 dark:text-slate-300';
                            borderStyle = 'border-zinc-300 dark:border-zinc-700 bg-zinc-100 dark:bg-zinc-900 text-slate-900 dark:text-white';
                          } else if (isRecentlyVacant) {
                            sysCode = 'EXPIRED';
                            sysDesc = expiredInfo?.lastUserName
                              ? `${expiredInfo.lastUserName}${expiredInfo.lastUserPhone ? ` · ${expiredInfo.lastUserPhone}` : ''}${expiredInfo.expiredDate ? ` · Ended ${expiredInfo.expiredDate}` : ''}`
                              : 'Plan expired ≤10 days ago';
                            dotBg = 'bg-amber-400';
                            statusColor = 'text-amber-700 dark:text-amber-300';
                            borderStyle = 'border-slate-200 dark:border-slate-800 bg-amber-50/50 dark:bg-amber-950/20 text-slate-900 dark:text-white';
                          }

                          const isJustOccupied = Boolean(newlyOccupiedSeatIds[s.id]);

                          return (
                            <motion.div 
                              key={s.id} 
                              onClick={() => handleSeatSelect(s)}
                              animate={
                                isJustOccupied
                                  ? {
                                      scale: [1, 1.025, 0.992, 1],
                                      boxShadow: [
                                        '0 0 0 0px rgba(16, 185, 129, 0.45)',
                                        '0 0 0 5px rgba(239, 68, 68, 0.35)',
                                        '0 0 14px 1px rgba(239, 68, 68, 0.2)',
                                        '0 0 0 0px rgba(239, 68, 68, 0)',
                                      ],
                                    }
                                  : { scale: 1 }
                              }
                              transition={isJustOccupied ? SEAT_OCCUPY_CARD_TRANSITION : SEAT_IDLE_SPRING}
                              className={`relative p-3 sm:p-4 rounded-2xl border transition-colors duration-500 cursor-pointer flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 min-w-0 ${isSelected ? 'ring-2 ring-cyan-500 bg-cyan-500/10 border-cyan-500' : borderStyle}`}
                            >
                              <SeatOccupancyTransitionFX active={isJustOccupied} />

                              <div className="flex items-center gap-3 w-full sm:w-auto min-w-0">
                                {deckPhoto ? (
                                  <img
                                    src={convertGoogleDriveUrlToDirect(deckPhoto)}
                                    alt={occupant?.name || expiredInfo?.lastUserName || s.seatNumber}
                                    loading="lazy"
                                    referrerPolicy="no-referrer"
                                    className={`w-11 h-11 rounded-xl object-cover border border-white/30 shrink-0 ${!occupant && isRecentlyVacant ? 'opacity-80' : ''}`}
                                  />
                                ) : (
                                  <div className={`w-11 h-11 rounded-xl flex flex-col items-center justify-center font-black border shrink-0 ${isSelected ? 'border-cyan-500 text-cyan-600 dark:text-cyan-400 bg-cyan-500/10' : 'bg-slate-100 dark:bg-neutral-800 border-slate-200 dark:border-white/10 text-slate-800 dark:text-white'}`}>
                                    <span className="text-[7px] opacity-60 font-mono leading-none">SEAT</span>
                                    <span className="text-xs font-mono tabular-nums leading-none mt-0.5">{(s?.seatNumber || "").includes("-") ? s.seatNumber.split("-")[1] : (s?.seatNumber || s?.id || "")}</span>
                                  </div>
                                )}
                                <div className="text-left min-w-0 flex-1">
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <span className="text-xs font-black font-mono text-slate-900 dark:text-slate-100 tabular-nums">#{s.seatNumber}</span>
                                    <AnimatePresence mode="wait" initial={false}>
                                      <motion.span
                                        key={`deck-code-${sysCode}`}
                                        initial={{ opacity: 0, y: -4, scale: 0.85 }}
                                        animate={{ opacity: 1, y: 0, scale: 1 }}
                                        exit={{ opacity: 0, y: 4, scale: 0.85 }}
                                        transition={SEAT_CONTENT_TRANSITION}
                                        className={`text-[10px] font-mono font-black uppercase flex items-center gap-1 ${statusColor}`}
                                      >
                                        <span className={`w-1.5 h-1.5 rounded-full ${dotBg}`} />
                                        {sysCode}
                                      </motion.span>
                                    </AnimatePresence>
                                    {dueInfo && dueInfo.dueAmount > 0 && (
                                      <span className={`px-2 py-0.5 rounded-md text-[9px] font-black font-mono tabular-nums ${
                                        dueInfo.isOverdue ? 'bg-amber-400 text-slate-950' : 'bg-violet-600 text-white'
                                      }`}>
                                        💰 ₹{dueInfo.dueAmount} किश्त बाकी
                                      </span>
                                    )}
                                  </div>
                                  <p className="text-[11px] font-medium text-slate-600 dark:text-slate-300 mt-0.5 truncate">{sysDesc}</p>
                                </div>
                              </div>
                              
                              <div className="flex items-center gap-2 w-full sm:w-auto sm:justify-end shrink-0">
                                <button 
                                  type="button"
                                  className={`w-full sm:w-auto py-1.5 px-3.5 rounded-xl text-[9.5px] font-mono font-black uppercase tracking-wider border transition-all ${isSelected ? 'bg-cyan-500 text-black border-cyan-400 shadow-sm' : 'bg-white dark:bg-neutral-800 hover:bg-slate-100 dark:hover:bg-neutral-700 border-slate-200 dark:border-white/10 text-slate-800 dark:text-white'}`}
                                >
                                  Open Details
                                </button>
                              </div>
                            </motion.div>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
             )}

             {groupedSeatsByCabin.length === 0 && (
                <div className="py-12 text-center space-y-3">
                  <div className="w-12 h-12 mx-auto rounded-2xl bg-slate-100 dark:bg-zinc-800 flex items-center justify-center text-teal-500">
                    <Search className="w-6 h-6" />
                  </div>
                  <h4 className="text-sm font-black text-slate-800 dark:text-slate-200">
                    No Seats Found (कोई सीट नहीं मिली)
                  </h4>
                  <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
                    {seatSearch 
                      ? `"${seatSearch}" के लिए कोई सीट या सदस्य नहीं मिला। कृपया अलग नंबर या नाम से खोजें।` 
                      : 'चुने गए फ़िल्टर के अनुसार कोई सीट उपलब्ध नहीं है।'}
                  </p>
                   <button
                    type="button"
                    onClick={() => {
                      setSeatSearch('');
                      setLifecycleFilter('ALL');
                      setSelectedCabin('ALL');
                      setSeatPage(0);
                    }}
                    className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-500 text-white font-black text-xs uppercase tracking-wider shadow-md transition-all cursor-pointer"
                  >
                    Reset All Filters
                  </button>
                </div>
             )}

             {/* Bottom Windowed 30-Seat Pagination Bar */}
             {totalSeatPages > 1 && orderedLifecycleSeats.length > 0 && (
               <div className="relative z-10 mt-4 p-2.5 sm:p-3 rounded-2xl bg-slate-50 dark:bg-black/40 border border-slate-200 dark:border-white/10 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5">
                 <span className="text-[11px] font-bold text-slate-700 dark:text-slate-300 font-mono tabular-nums text-center sm:text-left">
                   Showing {pageStartIndex + 1}–{pageEndIndex} of {orderedLifecycleSeats.length} Seats · Page {safeSeatPage + 1}/{totalSeatPages}
                 </span>
                 <div className="flex items-center justify-between sm:justify-end gap-2">
                   <button
                     type="button"
                     disabled={safeSeatPage === 0}
                     onClick={() => handleSeatPageChange(safeSeatPage - 1)}
                     className="min-h-[40px] px-3.5 py-2 rounded-xl bg-white dark:bg-zinc-900 border border-slate-300 dark:border-zinc-700 text-slate-800 dark:text-white text-xs font-black uppercase tracking-wider flex items-center gap-1 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-slate-100 dark:hover:bg-zinc-800 cursor-pointer active:scale-95 transition-all"
                   >
                     <ChevronLeft className="w-4 h-4" />
                     <span>Previous 30</span>
                   </button>
                   <button
                     type="button"
                     disabled={safeSeatPage >= totalSeatPages - 1}
                     onClick={() => handleSeatPageChange(safeSeatPage + 1)}
                     className="min-h-[40px] px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-xs font-black uppercase tracking-wider flex items-center gap-1 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer active:scale-95 transition-all shadow-sm"
                   >
                     <span>Next 30 Seats</span>
                     <ChevronRight className="w-4 h-4" />
                   </button>
                 </div>
               </div>
             )}

             {/* Dynamic legend calibration */}
             <div className="mt-5 pt-4 border-t border-slate-200 dark:border-white/10 flex flex-wrap gap-3 sm:gap-4 justify-center">
                <div className="flex items-center gap-1.5">
                    <div className="w-3.5 h-3.5 rounded bg-emerald-500 border border-emerald-600"></div>
                    <span className="text-[10px] font-mono font-bold uppercase text-emerald-700 dark:text-emerald-400">Vacant (खाली)</span>
                </div>
                <div className="flex items-center gap-1.5">
                    <div className="w-3.5 h-3.5 rounded bg-red-500 border border-red-600"></div>
                    <span className="text-[10px] font-mono font-bold uppercase text-red-700 dark:text-red-400">Occupied (भरी)</span>
                </div>
                <div className="flex items-center gap-1.5">
                    <div className="w-3.5 h-3.5 rounded bg-violet-600 border border-violet-500 flex items-center justify-center text-white text-[8px] font-black">₹</div>
                    <span className="text-[10px] font-mono font-bold uppercase text-violet-700 dark:text-violet-300">किश्त बाकी (Due)</span>
                </div>
                <div className="flex items-center gap-1.5">
                    <div className="w-3.5 h-3.5 rounded bg-amber-500 border border-amber-600 flex items-center justify-center text-black">
                      <Lock className="w-2.5 h-2.5 stroke-[3]" />
                    </div>
                    <span className="text-[10px] font-mono font-bold uppercase text-amber-700 dark:text-amber-400">Locked</span>
                </div>
                <div className="flex items-center gap-1.5">
                    <div className="w-3.5 h-3.5 rounded bg-amber-400 border border-amber-500"></div>
                    <span className="text-[10px] font-mono font-bold uppercase text-amber-700 dark:text-amber-400">Expired (≤10d)</span>
                </div>
             </div>
          </div>
        </div>

        <div className="lg:col-span-4 space-y-4 min-w-0 w-full" ref={detailsRef}>
           {selectedSeat ? (
             <Card theme={theme} className="rounded-[28px] sm:rounded-[36px] p-4 sm:p-6 border border-slate-200 dark:border-white/10 animate-in slide-in-from-right-4 duration-300 shadow-xl">
                <div className="flex items-start justify-between mb-4">
                   <div>
                      <h3 className="text-3xl sm:text-4xl font-black tracking-tight text-teal-600 dark:text-teal-400 leading-none">{selectedSeat.seatNumber}</h3>
                      <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mt-1">
                        {formatCabinTitle(selectedSeat.cabinId)} &bull; Seat Details
                      </p>
                   </div>
                   <AnimatePresence mode="wait" initial={false}>
                     <motion.div
                       key={`${selectedSeat.id}-${selectedSeat.status}`}
                       initial={{ opacity: 0, scale: 0.78, y: -4 }}
                       animate={{ opacity: 1, scale: 1, y: 0 }}
                       exit={{ opacity: 0, scale: 0.78, y: 4 }}
                       transition={SEAT_CONTENT_TRANSITION}
                     >
                       <Badge status={selectedSeat.status} />
                     </motion.div>
                   </AnimatePresence>
                </div>

                {/* Tab select keys */}
                <div className="flex p-0.5 bg-slate-100 dark:bg-white/5 rounded-xl mb-4 text-[10px] font-black uppercase tracking-wider">
                  <button 
                    type="button" 
                    onClick={() => setPanelTab('INFO')}
                    className={`flex-1 py-2 rounded-lg text-center cursor-pointer transition-all ${panelTab === 'INFO' ? 'bg-white dark:bg-neutral-800 text-teal-600 dark:text-teal-400 shadow-sm' : 'opacity-60 hover:opacity-100 dark:text-white'}`}
                  >
                    Live Info
                  </button>
                  <button 
                    type="button" 
                    onClick={() => setPanelTab('LOGS')}
                    className={`flex-1 py-2 rounded-lg text-center cursor-pointer transition-all ${panelTab === 'LOGS' ? 'bg-white dark:bg-neutral-800 text-teal-600 dark:text-teal-400 shadow-sm' : 'opacity-60 hover:opacity-100 dark:text-white'}`}
                  >
                    Seat History ({MockDb.getSeatHistory().filter(h => h.seatId === selectedSeat.id).length})
                  </button>
                </div>

                {panelTab === 'INFO' ? (
                  <div className="space-y-4 animate-in fade-in duration-200">
                    
                    {/* MANAGER INTERACTIVE CONTROL PANEL & OPERATIONS */}
                    {isAdminOrAbove && (
                       <div className="p-4 rounded-3xl bg-slate-50 dark:bg-zinc-800/50 border border-slate-200 dark:border-white/10 space-y-3">
                           <div className="flex items-center justify-between">
                               <div className="flex items-center gap-1.5">
                                 <Shield className="w-3.5 h-3.5 text-teal-500" />
                                 <p className="text-[9.5px] font-black uppercase tracking-wider text-slate-700 dark:text-slate-300">Quick Actions (सीट कार्य)</p>
                               </div>
                               <span className="text-[8.5px] font-mono font-bold text-slate-400 uppercase">Seat {selectedSeat.seatNumber}</span>
                           </div>

                           {/* INTERACTIVE PRIMARY ACTION BUTTONS */}
                           <div className="grid grid-cols-2 gap-2">
                             {/* IF OCCUPIED: SHIFT SEAT BUTTON */}
                             {(seatDetails?.user || selectedSeat.currentUserId) ? (
                               <>
                                 <Button
                                   theme={theme}
                                   onClick={() => {
                                     setShiftModalConfig({
                                       isOpen: true,
                                       seat: selectedSeat,
                                       mode: 'SHIFT_OUT'
                                     });
                                   }}
                                   className="py-2.5 px-3 rounded-2xl bg-indigo-600 hover:bg-indigo-500 text-white text-[9.5px] font-black uppercase tracking-wider shadow-md shadow-indigo-600/20 flex items-center justify-center gap-1.5 cursor-pointer col-span-2"
                                 >
                                   <RefreshCw className="w-3.5 h-3.5" />
                                   <span>🔁 Shift Member / Seat Change (सीट बदलें)</span>
                                 </Button>

                                 <Button
                                    theme={theme}
                                    onClick={() => handleToggleSeatLock(selectedSeat)}
                                    className={`py-2 px-2.5 rounded-xl text-[9px] font-black uppercase tracking-wider flex items-center justify-center gap-1 cursor-pointer border ${selectedSeat.isLocked ? "bg-amber-500 text-black border-amber-400 font-black" : "bg-amber-500/10 hover:bg-amber-500/20 text-amber-700 dark:text-amber-400 border-amber-500/30"}`}
                                  >
                                    <Lock className="w-3 h-3 text-amber-500" />
                                    <span>{selectedSeat.isLocked ? "Unlock Seat (खोलें)" : "Lock Seat (लॉक)"}</span>
                                  </Button>

                                 <Button
                                   variant="secondary"
                                   theme={theme}
                                   onClick={() => handleVacateSeat(selectedSeat)}
                                   className="py-2 px-2.5 rounded-xl bg-red-500/10 hover:bg-red-500/20 text-red-600 dark:text-red-400 border border-red-500/20 text-[9px] font-black uppercase tracking-wider flex items-center justify-center gap-1 cursor-pointer"
                                 >
                                   <UserMinus className="w-3 h-3" />
                                   <span>Vacate (खाली करें)</span>
                                 </Button>
                               </>
                             ) : (
                               /* IF VACANT: ASSIGN MEMBER & SHIFT HERE BUTTONS */
                               <>
                                 <Button
                                   theme={theme}
                                   onClick={() => {
                                     setAssignModalConfig({
                                       isOpen: true,
                                       seat: selectedSeat
                                     });
                                   }}
                                   className="py-2.5 px-3 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white text-[9.5px] font-black uppercase tracking-wider shadow-md shadow-emerald-600/20 flex items-center justify-center gap-1.5 cursor-pointer col-span-2"
                                 >
                                   <UserPlus className="w-3.5 h-3.5" />
                                   <span>➕ Assign Member Direct (सीट आवंटित करें)</span>
                                 </Button>

                                 <Button
                                   theme={theme}
                                   onClick={() => {
                                     setShiftModalConfig({
                                       isOpen: true,
                                       seat: selectedSeat,
                                       mode: 'SHIFT_IN'
                                     });
                                   }}
                                   className="py-2 px-2.5 rounded-xl bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-700 dark:text-indigo-400 border border-indigo-500/30 text-[9px] font-black uppercase tracking-wider flex items-center justify-center gap-1 cursor-pointer"
                                 >
                                   <RefreshCw className="w-3 h-3 text-indigo-500" />
                                   <span>Shift Here (यहाँ लाएं)</span>
                                 </Button>

                                 <Button
                                    theme={theme}
                                    onClick={() => handleToggleSeatLock(selectedSeat)}
                                    className={`py-2 px-2.5 rounded-xl text-[9px] font-black uppercase tracking-wider flex items-center justify-center gap-1 cursor-pointer border ${selectedSeat.isLocked ? "bg-amber-500 text-black border-amber-400 font-black" : "bg-amber-500/10 hover:bg-amber-500/20 text-amber-700 dark:text-amber-400 border-amber-500/30"}`}
                                  >
                                    <Lock className="w-3 h-3 text-amber-500" />
                                    <span>{selectedSeat.isLocked ? "Unlock Seat (खोलें)" : "Lock Seat (लॉक)"}</span>
                                  </Button>
                               </>
                             )}
                           </div>

                           {/* Secondary action: guest sever */}
                           {selectedSeat.seattemporaryuserid && (
                             <div className="flex gap-2 pt-2 border-t border-black/5 dark:border-white/5">
                               <Button 
                                 theme={theme} 
                                 onClick={handleEvictGuest} 
                                 disabled={isUpdating}
                                 className="flex-1 bg-yellow-600 hover:bg-yellow-700 text-white text-[8.5px] py-1.5 rounded-xl font-bold uppercase tracking-wider shrink-0"
                               >
                                  Sever Guest
                               </Button>
                             </div>
                           )}
                       </div>
                    )}

                    {/* OVERWRITE GUEST DATA (IF GUEST ATTACHED) */}
                    {selectedSeat.seattemporaryuserid && (
                        <div className="p-4 rounded-3xl bg-yellow-500/10 border-2 border-yellow-500/30 space-y-3">
                             <div className="flex items-center gap-2">
                                 <ShieldAlert className="w-4 h-4 text-amber-500" />
                                 <p className="text-[9px] font-black uppercase tracking-widest text-yellow-700 dark:text-yellow-500">7H Guest Protocol Active</p>
                             </div>
                             <div className="flex items-center gap-3">
                                <div className="w-10 h-10 rounded-xl bg-yellow-500 text-white flex items-center justify-center font-black">
                                    {selectedSeat.tempUserName?.charAt(0)}
                                </div>
                                <div>
                                    <p className="text-[9px] font-bold opacity-45 uppercase">Temporary Guest</p>
                                    <p className="text-sm font-black text-yellow-700 dark:text-yellow-500">{selectedSeat.tempUserName}</p>
                                </div>
                             </div>
                        </div>
                    )}

                    {/* DYNAMIC MEMBER MATRIX */}
                    {seatDetails?.user ? (
                      <div className="space-y-4">
                        {/* Member Identity Segment with Clickable Photo */}
                        <div className="p-3.5 sm:p-4 rounded-3xl bg-brand-500/5 border border-brand-500/15 space-y-3">
                          <div className="flex items-center gap-3">
                            {seatDetails.user.photoUrl ? (
                              <div
                                onClick={() => openStudentPhotoLightbox({
                                  photoUrl: seatDetails.user!.photoUrl!,
                                  studentName: seatDetails.user!.name,
                                  studentPhone: seatDetails.user!.phone,
                                  seatNumber: selectedSeat.seatNumber,
                                  cabinId: selectedSeat.cabinId,
                                  status: selectedSeat.status,
                                  user: seatDetails.user!,
                                  booking: seatDetails.booking || undefined,
                                  seat: selectedSeat
                                })}
                                className="w-13 h-15 rounded-2xl overflow-hidden border-2 border-brand-500/50 shadow-md shrink-0 cursor-pointer hover:scale-105 transition-transform bg-slate-800"
                                title="बड़ा फोटो देखने के लिए क्लिक करें"
                              >
                                <img
                                  src={convertGoogleDriveUrlToDirect(seatDetails.user.photoUrl)}
                                  alt={seatDetails.user.name}
                                  referrerPolicy="no-referrer"
                                  className="w-full h-full object-cover"
                                />
                              </div>
                            ) : (
                              <div className="w-12 h-12 rounded-2xl bg-brand-600 text-white flex items-center justify-center font-black text-lg shadow-md shrink-0">
                                {(seatDetails.user.name || 'M').charAt(0).toUpperCase()}
                              </div>
                            )}
                            <div className="min-w-0 flex-1">
                              <span className="text-[7.5px] font-black uppercase tracking-widest text-amber-600 dark:text-[#D4AF37]">Active Occupant</span>
                              <h4 className="font-black text-sm text-slate-900 dark:text-white truncate leading-tight mt-0.5">{seatDetails.user.name || 'Unknown'}</h4>
                              <p className="text-[10px] font-mono font-bold text-slate-600 dark:text-slate-400 truncate mt-0.5">
                                {(isAdminOrAbove || currentUser?.id === seatDetails.user.id) ? (seatDetails.user.phone || seatDetails.user.username || 'user') : `${(seatDetails.user.username || 'user').slice(0, 3)}***`}
                              </p>
                            </div>
                            {seatDetails.user.status && <Badge status={seatDetails.user.status} />}
                          </div>

                          {/* PENDING INSTALLMENT / KIST DUE ALERT INSIDE SEAT DETAILS */}
                          {(() => {
                            const selectedDue = pendingDueBySeatMap.get(selectedSeat.id) || (selectedSeat.seatNumber ? pendingDueBySeatMap.get(selectedSeat.seatNumber) : undefined);
                            if (!selectedDue || selectedDue.dueAmount <= 0) return null;
                            return (
                              <div className={`p-3 rounded-2xl border-2 space-y-2 ${
                                selectedDue.isOverdue
                                  ? 'bg-amber-500/15 border-amber-500/40 text-amber-950 dark:text-amber-100'
                                  : 'bg-violet-500/15 border-violet-500/40 text-violet-950 dark:text-violet-100'
                              }`}>
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-[9.5px] font-black uppercase tracking-wider flex items-center gap-1">
                                    <span>💰 किश्त बकाया (Pending Due)</span>
                                  </span>
                                  <span className={`px-2 py-0.5 rounded-md text-[10px] font-mono font-black tabular-nums ${
                                    selectedDue.isOverdue ? 'bg-amber-400 text-slate-950' : 'bg-violet-600 text-white'
                                  }`}>
                                    ₹{selectedDue.dueAmount} बाकी
                                  </span>
                                </div>
                                <div className="grid grid-cols-3 gap-1.5 text-[10px] font-mono tabular-nums">
                                  <div className="p-1.5 rounded-lg bg-white/80 dark:bg-black/30">
                                    <span className="text-[8px] uppercase opacity-70 block">Total</span>
                                    <span className="font-black">₹{selectedDue.totalFee}</span>
                                  </div>
                                  <div className="p-1.5 rounded-lg bg-white/80 dark:bg-black/30">
                                    <span className="text-[8px] uppercase opacity-70 block">Paid</span>
                                    <span className="font-black text-emerald-600 dark:text-emerald-400">₹{selectedDue.paidFee}</span>
                                  </div>
                                  <div className="p-1.5 rounded-lg bg-white/80 dark:bg-black/30">
                                    <span className="text-[8px] uppercase opacity-70 block">Due Date</span>
                                    <span className="font-black">{selectedDue.nextDueDate || 'Soon'}</span>
                                  </div>
                                </div>
                                {setActiveTab && isAdminOrAbove && (
                                  <button
                                    type="button"
                                    onClick={() => setActiveTab('FEE_INSTALLMENTS')}
                                    className="w-full py-1.5 px-3 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-[10px] font-black uppercase tracking-wider cursor-pointer transition-all shadow-sm"
                                  >
                                    किश्त डेस्क खोलें (Collect Installment) &rarr;
                                  </button>
                                )}
                              </div>
                            );
                          })()}

                          {/* Quick Message and calling triggers */}
                          {(isAdminOrAbove || currentUser?.id === seatDetails.user.id) ? (
                            <div className="grid grid-cols-2 gap-2 pt-2 border-t border-brand-500/5">
                              <a 
                                href={`tel:${seatDetails.user.phone || ''}`}
                                className="flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-white dark:bg-neutral-800 hover:bg-brand-50/50 border border-black/5 text-[9px] font-black text-brand-600 dark:text-brand-400 uppercase tracking-widest transition-all"
                              >
                                <Phone className="w-3 h-3" /> Voice Call
                              </a>
                              <a 
                                href={`https://wa.me/91${String(seatDetails.user.phone || '').replace(/\D/g, '')}?text=Hello%20${encodeURIComponent(seatDetails.user.name || 'Member')},%20this%20is%20Library%20re%20your%20allocated%20seat%20${selectedSeat.seatNumber}.`}
                                target="_blank"
                                rel="noreferrer"
                                className="flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-[9px] font-black uppercase tracking-widest transition-all shadow-md shadow-emerald-500/10"
                              >
                                <MessageSquare className="w-3 h-3" /> WhatsApp
                              </a>
                            </div>
                          ) : (
                            <div className="flex gap-2 pt-2 border-t border-brand-500/5 items-center justify-center">
                              <div className="w-full py-2 px-3 rounded-xl bg-red-500/5 border border-red-500/10 text-[9px] font-black text-red-500 dark:text-red-400 uppercase tracking-widest text-center flex items-center justify-center gap-1.5">
                                <ShieldAlert className="w-3.5 h-3.5 animate-pulse" /> CONTACT SECURED • PRIVACY ACTIVE
                              </div>
                            </div>
                          )}
                        </div>

                        {/* Booking & Financial receipts parameters */}
                        {seatDetails.booking ? (
                          <div className="p-4 rounded-3xl bg-neutral-50 dark:bg-white/5 border border-black/5 dark:border-white/5 space-y-3">
                            <div className="flex justify-between items-center">
                              <span className="text-[9px] font-black uppercase tracking-widest opacity-40">Active Membership</span>
                              <span className={`px-2 py-0.5 rounded text-[8px] font-black uppercase tracking-wide ${
                                seatDetails.isExpired ? 'bg-red-500/10 text-red-500 border border-red-500/20' : 'bg-emerald-500/10 text-emerald-500 border border-emerald-500/20'
                              }`}>
                                {seatDetails.statusText}
                              </span>
                            </div>

                            {/* Date schedule split */}
                            <div className="grid grid-cols-2 gap-2 bg-black/5 dark:bg-white/5 p-2.5 rounded-xl text-xs">
                              <div>
                                <span className="text-[7.5px] font-bold opacity-45 uppercase block tracking-wider text-black/60 dark:text-white/60">Admission</span>
                                <span className="font-extrabold text-[11px]">{seatDetails.booking.startDate ? String(seatDetails.booking.startDate).split('T')[0] : 'N/A'}</span>
                              </div>
                              <div>
                                <span className="text-[7.5px] font-bold opacity-45 uppercase block tracking-wider text-black/60 dark:text-white/60">Termination</span>
                                <span className="font-extrabold text-[11px]">{seatDetails.booking.endDate ? String(seatDetails.booking.endDate).split('T')[0] : 'N/A'}</span>
                              </div>
                            </div>

                            {/* Plan remaining countdown status gauge */}
                            <div className="space-y-1 pt-1">
                              <div className="flex justify-between text-[10px] font-bold">
                                <span className="opacity-60 uppercase font-black text-[9px]">Subscription Period</span>
                                <span className={seatDetails.isExpired ? 'text-red-500 font-extrabold text-[9px]' : 'text-emerald-500 font-extrabold text-[9px]'}>
                                  {seatDetails.daysRemaining} days {seatDetails.isExpired ? 'ago' : 'left'}
                                </span>
                              </div>
                              <div className="w-full h-2 bg-gray-100 dark:bg-neutral-800 rounded-full overflow-hidden">
                                <div 
                                  className={`h-full rounded-full transition-all duration-500 ${
                                    seatDetails.isExpired ? 'bg-red-500 w-full' :
                                    seatDetails.daysRemaining < 7 ? 'bg-amber-500' : 'bg-emerald-500'
                                  }`}
                                  style={{ width: `${seatDetails.isExpired ? 100 : Math.max(8, seatDetails.percentage)}%` }}
                                />
                              </div>
                            </div>

                            {/* Splitted Payments logs and approved admin */}
                            <div className="pt-2 border-t border-dashed border-black/5 dark:border-white/5 grid grid-cols-2 gap-2 text-[10px]">
                              <div>
                                <span className="opacity-50 block uppercase text-[8px] font-bold">Subscription Fees</span>
                                <span className="font-black">₹{seatDetails.booking.amount || 0}</span>
                              </div>
                              <div>
                                <span className="opacity-50 block uppercase text-[8px] font-bold">Payment Channel</span>
                                <span className="font-black uppercase">{seatDetails.booking.paymentMode || 'N/A'}</span>
                              </div>
                              {seatDetails.booking.receiptNo && (
                                <div className="col-span-2">
                                  <span className="opacity-50 block uppercase text-[8px] font-bold">Receipt & Book</span>
                                  <span className="font-mono text-[9px] font-bold block truncate">
                                    No #{seatDetails.booking.receiptNo} • Book {seatDetails.booking.receiptBookName || 'N/A'}
                                  </span>
                                  {seatDetails.booking.approvedBy && (
                                    <span className="text-[8px] font-black uppercase text-brand-600 block mt-1 tracking-wider">
                                      Approved By: {seatDetails.booking.approvedBy}
                                    </span>
                                  )}
                                </div>
                              )}
                            </div>
                          </div>
                        ) : (
                          <div className="p-4 rounded-3xl bg-neutral-50/50 dark:bg-white/5 border border-dashed border-black/5 text-center text-xs opacity-50 py-6 uppercase font-bold">
                            No approved plan is active under this occupant.
                          </div>
                        )}
                      </div>
                    ) : (() => {
                      const expInfo = expiredSeatsDataMap.get(selectedSeat.id) || (selectedSeat.seatNumber ? expiredSeatsDataMap.get(selectedSeat.seatNumber) : undefined);
                      const isExpired = (vacatedRecentlySeatIds.has(selectedSeat.id) || (selectedSeat.seatNumber && vacatedRecentlySeatIds.has(selectedSeat.seatNumber))) || !!expInfo;

                      if (isExpired && expInfo) {
                        return (
                          <div className="p-4 rounded-3xl bg-amber-500/10 border-2 border-amber-500/30 space-y-3 animate-in fade-in">
                            <div className="flex items-center justify-between">
                              <div className="flex items-center gap-1.5 text-amber-700 dark:text-amber-400">
                                <AlertTriangle className="w-4 h-4 text-amber-500 animate-pulse" />
                                <span className="text-[10px] font-black uppercase tracking-wider font-mono">
                                  Expired Seat (समाप्त सीट)
                                </span>
                              </div>
                              <span className="text-[8px] font-mono font-bold px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-500/30">
                                Expired {expInfo.expiredDate ? `(${expInfo.expiredDate})` : ''}
                              </span>
                            </div>

                            {/* Previous Occupant Identity */}
                            <div className="p-3 rounded-2xl bg-white/70 dark:bg-black/40 border border-amber-500/20 space-y-2.5">
                              <div className="flex items-center gap-3">
                                <div className="w-11 h-11 rounded-2xl bg-amber-500 text-slate-950 flex items-center justify-center font-black text-lg shadow-md shrink-0">
                                  {(expInfo.lastUserName || 'M').charAt(0).toUpperCase()}
                                </div>
                                <div className="min-w-0 flex-1">
                                  <span className="text-[7.5px] font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400">
                                    पूर्व सदस्य (Previous User)
                                  </span>
                                  <h4 className="font-black text-sm text-slate-900 dark:text-white truncate leading-tight">
                                    {expInfo.lastUserName}
                                  </h4>
                                  <p className="text-[9.5px] font-mono text-slate-600 dark:text-slate-400">
                                    {expInfo.lastUserPhone ? `📱 ${expInfo.lastUserPhone}` : 'फोन उपलब्ध नहीं'}
                                    {expInfo.lastUser?.id ? ` • ID: ${expInfo.lastUser.id}` : ''}
                                  </p>
                                </div>
                              </div>

                              {/* Voice Call and WhatsApp triggers */}
                              {expInfo.lastUserPhone && expInfo.lastUserPhone !== 'N/A' && (
                                <div className="grid grid-cols-2 gap-2 pt-2 border-t border-amber-500/15">
                                  <a
                                    href={`tel:${expInfo.lastUserPhone}`}
                                    className="flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-white dark:bg-neutral-800 hover:bg-amber-50 border border-amber-500/30 text-[9px] font-black text-amber-700 dark:text-amber-300 uppercase tracking-widest transition-all shadow-sm active:scale-95"
                                  >
                                    <Phone className="w-3.5 h-3.5 text-emerald-500" /> Call (कॉल करें)
                                  </a>
                                  <a
                                    href={(() => {
                                      const cfg = MockDb.getSettings();
                                      const appLink = cfg?.Sharelink || cfg?.shareapp || (typeof window !== 'undefined' ? window.location.origin : '');
                                      const libName = cfg?.app_name || 'Super 100 Smart Library';
                                      const msg = `*${libName}*\nनमस्ते *${expInfo.lastUserName || 'Member'} जी*,\nआपकी सीट *#${selectedSeat.seatNumber}${selectedSeat.cabinId ? ` (Cabin ${selectedSeat.cabinId})` : ''}* की सदस्यता समाप्त (Expired) हो चुकी है।${expInfo.expiredDate ? `\n📅 *समाप्ति तिथि:* ${expInfo.expiredDate}` : ''}\n\nकृपया अपनी सीट नवीनीकरण (Renewal) कराने हेतु संपर्क करें।${appLink ? `\n\n🔗 *App Link:*\n${appLink}` : ''}\n\nधन्यवाद!`;
                                      return `https://wa.me/91${String(expInfo.lastUserPhone).replace(/\D/g, '').slice(-10)}?text=${encodeURIComponent(msg)}`;
                                    })()}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-[9px] font-black uppercase tracking-widest transition-all shadow-md shadow-emerald-500/20 active:scale-95"
                                  >
                                    <MessageSquare className="w-3.5 h-3.5" /> WhatsApp
                                  </a>
                                </div>
                              )}
                            </div>

                            <div className="flex items-center justify-between text-[8px] font-mono opacity-70 px-1">
                              <span>सीट खाली है • नया प्रवेश या नवीनीकरण करें</span>
                              <span>Cabin Rate: ₹{selectedSeat.price}</span>
                            </div>
                          </div>
                        );
                      }

                      return (
                        <div className="py-8 text-center bg-gray-50/50 dark:bg-white/5 border border-dashed border-black/10 dark:border-white/10 rounded-3xl opacity-75">
                          <Armchair className="w-8 h-8 text-emerald-500 mx-auto mb-2 animate-bounce" />
                          <h4 className="font-black text-xs uppercase tracking-wide text-emerald-600">Available Node (खाली सीट)</h4>
                          <p className="text-[9.5px] font-bold uppercase opacity-55 mt-1">Ready for immediate booking</p>
                          <div className="mt-4 p-2 px-3 bg-emerald-500/10 border border-emerald-500/20 rounded-xl inline-block text-[10px] font-black text-emerald-600">
                            Cabin Rate: ₹{selectedSeat.price}
                          </div>
                        </div>
                      );
                    })()}

                    {/* Standard Next 35 Days Occupancy grid inside Info tab */}
                    <div className="space-y-2 pt-2">
                       <div className="flex justify-between items-center px-1">
                          <p className="text-[9px] sm:text-[10px] font-black uppercase tracking-widest opacity-40 flex items-center gap-1.5"><CalendarIcon className="w-3.5 h-3.5" /> Next 35 Days</p>
                          <div className="flex gap-2 text-[7px] sm:text-[8px] font-black uppercase opacity-60">
                             <div className="flex items-center gap-1"><div className="w-1.5 h-1.5 rounded-full bg-emerald-500"></div> Free</div>
                             <div className="flex items-center gap-1"><div className="w-1.5 h-1.5 rounded-full bg-red-500"></div> Booked</div>
                          </div>
                       </div>
                       <div className={`grid grid-cols-7 gap-1 p-2 sm:p-2.5 rounded-[20px] sm:rounded-[25px] border ${isLuxury ? 'bg-white/5 border-white/5' : 'bg-gray-50 border-gray-100'}`}>
                          {['S','M','T','W','T','F','S'].map((d, i) => <div key={i} className="text-[7.5px] font-black opacity-20 text-center mb-0.5">{d}</div>)}
                          {availabilityCalendar.map((day, idx) => (
                            <div key={idx} className={`aspect-square rounded flex items-center justify-center text-[9px] font-black border transition-all ${day.isBooked ? 'bg-red-500/15 border-red-500/30 text-red-500' : 'bg-emerald-500/10 border-emerald-500/10 text-emerald-600'} ${day.isToday ? 'ring-1 ring-brand-500' : ''}`}>
                              {day.dayNum}
                            </div>
                          ))}
                       </div>
                    </div>
                  </div>
                ) : (
                  /* SEARCHABLE EVENT HISTORY TIMELINE LOGS */
                  <div className="space-y-3 animate-in fade-in duration-200">
                     <div className="relative">
                       <Search className="absolute left-3 top-2.5 w-3.5 h-3.5 opacity-30 text-white" />
                       <input 
                         type="text" 
                         placeholder="Search events (assigned, vacated...)" 
                         className={`w-full pl-9 pr-4 py-2 rounded-xl text-[10px] font-black border outline-none transition-all ${isLuxury ? 'bg-neutral-800 border-neutral-700 text-white' : 'bg-white border-gray-100 text-gray-800 focus:ring-1 focus:ring-brand-500'}`}
                         value={sideLogSearch}
                         onChange={e => setSideLogSearch(e.target.value)}
                       />
                     </div>

                     <div className="space-y-2 max-h-[350px] overflow-y-auto pr-1">
                       {(() => {
                         const logs = MockDb.getSeatHistory().filter(h => h.seatId === selectedSeat.id || h.seatId === selectedSeat.seatNumber);
                         const term = sideLogSearch.toLowerCase();
                         const filteredLogs = logs.filter(h => 
                           String(h.userName || '').toLowerCase().includes(term) ||
                           String(h.action || '').toLowerCase().includes(term) ||
                           String(h.actionByName || '').toLowerCase().includes(term)
                         ).sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());

                         if (filteredLogs.length === 0) {
                           return (
                             <div className="py-12 text-center text-[10px] opacity-40 font-black uppercase border border-dashed border-black/5 rounded-2xl">
                               No historical records match.
                             </div>
                           );
                         }

                         return filteredLogs.map((h) => {
                           const badgeBg = h.action === 'ASSIGNED' ? 'bg-emerald-500/10 text-emerald-500 border border-emerald-500/20' :
                                           h.action === 'VACATED' ? 'bg-amber-500/10 text-amber-500 border border-amber-500/20' :
                                           h.action === 'EXPIRED' ? 'bg-red-500/10 text-red-500 border border-red-500/20' :
                                           'bg-indigo-500/10 text-indigo-500 border border-indigo-500/20';

                           return (
                             <div key={h.id} className="p-3 rounded-xl bg-neutral-50 dark:bg-white/5 border border-black/5 dark:border-white/5 space-y-1.5 transition-all hover:bg-neutral-100/50">
                               <div className="flex justify-between items-start">
                                 <div>
                                   <button
                                     type="button"
                                     onClick={() => {
                                       if (!isAdminOrAbove) return;
                                       const foundUser = (users || []).find(u => u && u.id === h.userId);
                                       if (foundUser) {
                                         setSelectedUserForModal(foundUser);
                                       } else {
                                         setSelectedUserForModal({
                                           id: h.userId || 'unknown',
                                           name: h.userName || 'Member',
                                           username: (h.userName || 'user').toLowerCase().replace(/\s+/g, ''),
                                           phone: 'N/A',
                                           pin: 'N/A',
                                           password: '',
                                           role: Role.USER,
                                           status: 'INACTIVE',
                                           joinedDate: (h.timestamp || new Date().toISOString()).split('T')[0]
                                         } as any);
                                       }
                                     }}
                                     className={isAdminOrAbove ? "font-black text-left block text-brand-600 dark:text-brand-400 hover:underline hover:text-brand-700 transition-all uppercase text-[10px]" : "font-extrabold text-slate-500 dark:text-slate-400 text-left block uppercase text-[10px] cursor-default"}
                                     title={isAdminOrAbove ? "Open Security Dossier" : undefined}
                                   >
                                     👤 {h.userName}
                                   </button>
                                   <p className="text-[8px] font-bold opacity-45 uppercase tracking-wide">
                                     Op: {h.actionByName} ({h.userType})
                                   </p>
                                 </div>
                                 <span className={`px-1.5 py-0.5 rounded text-[8px] font-black uppercase ${badgeBg}`}>
                                   {h.action}
                                 </span>
                               </div>

                               <p className="text-[8px] font-bold opacity-35 uppercase mt-1 leading-none">
                                 Logged: {new Date(h.timestamp).toLocaleString()}
                               </p>
                               
                               {(h.startDate || h.endDate) && (
                                 <div className="pt-1.5 mt-1 border-t border-dotted border-black/5 text-[8.5px] font-bold opacity-60 flex gap-2">
                                   {h.startDate && <span>S: {h.startDate.split('T')[0]}</span>}
                                   {h.endDate && <span>E: {h.endDate.split('T')[0]}</span>}
                                 </div>
                               )}
                             </div>
                           );
                         });
                       })()}
                     </div>
                  </div>
                )}
             </Card>
           ) : (
             <div className="h-full flex flex-col items-center justify-center text-center p-8 sm:p-12 opacity-30 border-2 border-dashed rounded-[35px] sm:rounded-[45px]">
                <Zap className="w-10 h-10 sm:w-16 sm:h-16 mb-4 animate-pulse text-brand-600" />
                <h4 className="font-black uppercase tracking-[0.2em] sm:tracking-[0.3em] text-sm text-brand-600">Select Seat Node</h4>
                <p className="text-[8px] sm:text-[10px] font-bold uppercase mt-2">Pick a seat from the grid to view metadata.</p>
             </div>
           )}
        </div>
      </div>

      {/* PRESTIGE USER DOSSIER PROFILE OVERLAY MODAL */}
      {selectedUserForModal && (() => {
        const hasAccessPrivilege = isAdminOrAbove || currentUser?.id === selectedUserForModal.id;
        const displayName = hasAccessPrivilege ? selectedUserForModal.name : selectedUserForModal.name.split(' ')[0] + " • PRIVACY ACTIVE";
        const displayUsername = hasAccessPrivilege ? selectedUserForModal.username : (selectedUserForModal.username ? selectedUserForModal.username.substring(0, 3) + '***' : 'xxx***');
        const displayPhone = hasAccessPrivilege ? String(selectedUserForModal.phone) : '••••••' + (selectedUserForModal.phone ? String(selectedUserForModal.phone).slice(-4) : '••••');

        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-in fade-in duration-300">
            <Card 
              theme={theme} 
              className="w-full max-w-lg rounded-[35px] sm:rounded-[45px] p-6 sm:p-8 border-t-8 border-t-brand-600 shadow-2xl relative overflow-hidden animate-in zoom-in-95 duration-200"
            >
              {/* Soft decorative layout circles */}
              <div className="absolute top-0 right-0 -mr-20 -mt-20 w-48 h-48 bg-brand-500/10 rounded-full blur-3xl pointer-events-none" />
              <div className="absolute bottom-0 left-0 -ml-20 -mb-20 w-48 h-48 bg-emerald-500/10 rounded-full blur-3xl pointer-events-none" />

              {/* Header section with Close Trigger */}
              <div className="flex items-start justify-between relative z-10 pb-4 border-b border-black/5 dark:border-white/5">
                <div className="flex items-center gap-3">
                  <div className="w-14 h-14 rounded-2xl bg-brand-600 text-white flex items-center justify-center font-black text-2xl shadow-xl shadow-brand-500/20 shrink-0">
                    {displayName.charAt(0)}
                  </div>
                  <div>
                    <span className="text-[8px] sm:text-[9.5px] font-black uppercase tracking-widest text-brand-600 leading-none">Security Dossier</span>
                    <h3 className="text-xl sm:text-2xl font-black text-gray-900 dark:text-white leading-tight mt-1">{displayName}</h3>
                    <p className="text-[10px] font-mono tracking-wider opacity-60">@{displayUsername}</p>
                  </div>
                </div>
                <button 
                  type="button"
                  onClick={() => setSelectedUserForModal(null)}
                  className="p-2 sm:p-2.5 rounded-xl bg-gray-100 dark:bg-white/5 text-gray-400 hover:text-gray-900 dark:hover:text-white hover:bg-gray-200 transition-all shadow-sm cursor-pointer"
                >
                  <X className="w-4 h-4 sm:w-5 sm:h-5 font-black" />
                </button>
              </div>

              {/* Content Segment */}
              <div className="mt-6 space-y-5 max-h-[60vh] overflow-y-auto pr-1 relative z-10 text-xs text-gray-800 dark:text-gray-200">
                
                {/* Badges system */}
                <div className="flex flex-wrap gap-2">
                  <Badge status={selectedUserForModal.status} />
                  <span className="px-2.5 py-1 text-[9px] font-black uppercase rounded-lg tracking-wider bg-purple-500/10 text-purple-600 border border-purple-500/20">
                    🛡️ {selectedUserForModal.role}
                  </span>
                  {selectedUserForModal.pin && hasAccessPrivilege && (
                    <span className="px-2.5 py-1 text-[9px] font-mono font-black uppercase rounded-lg tracking-wider bg-amber-500/10 text-amber-600 border border-amber-500/20">
                      🔑 PIN: {selectedUserForModal.pin}
                    </span>
                  )}
                </div>

                {/* General details grid */}
                <div className="grid grid-cols-2 gap-4">
                  <div className="p-3.5 rounded-2xl bg-neutral-100/50 dark:bg-neutral-800/20 border border-black/5 dark:border-white/5">
                    <span className="text-[8px] font-black uppercase tracking-widest opacity-40 block mb-1">System Phone Key</span>
                    <p className="font-extrabold text-[13px]">{displayPhone}</p>
                    
                    {hasAccessPrivilege && selectedUserForModal.phone && selectedUserForModal.phone !== 'N/A' ? (
                      <div className="flex gap-2 mt-2">
                        <a 
                          href={`tel:${selectedUserForModal.phone}`}
                          className="flex-1 py-1 px-2 rounded-lg bg-white dark:bg-neutral-800 hover:bg-brand-5/10 border border-black/5 dark:border-white/10 text-[8.5px] font-black text-brand-600 dark:text-brand-400 text-center uppercase tracking-widest transition-all"
                        >
                          Dial Phone
                        </a>
                        <a 
                          href={`https://wa.me/91${selectedUserForModal.phone}`}
                          target="_blank"
                          rel="noreferrer"
                          className="flex-1 py-1 px-2 rounded-lg bg-emerald-500 hover:bg-emerald-600 text-white text-[8.5px] font-black text-center uppercase tracking-widest transition-all"
                        >
                          Chat
                        </a>
                      </div>
                    ) : (
                      <p className="text-[8.5px] font-black text-amber-600 dark:text-amber-400 uppercase tracking-widest mt-2">Secured • Only Admin/Self</p>
                    )}
                  </div>

                  <div className="p-3.5 rounded-2xl bg-neutral-100/50 dark:bg-neutral-800/20 border border-black/5 dark:border-white/5">
                    <span className="text-[8px] font-black uppercase tracking-widest opacity-40 block mb-1">Assigned Parent / Advisor</span>
                    {hasAccessPrivilege ? (
                      <>
                        <p className="font-extrabold text-[12px] truncate">{selectedUserForModal.parentIdname || 'Automatic / Direct'}</p>
                        <p className="text-[8px] font-bold opacity-30 mt-1 uppercase text-black/40 dark:text-white/40">Advisor ID: {selectedUserForModal.parentId || 'SYSTEM_LEVEL'}</p>
                      </>
                    ) : (
                      <p className="text-[11px] font-bold opacity-50 uppercase tracking-wide">SECURED</p>
                    )}
                  </div>
                </div>

              {/* If details are for a manager */}
              {selectedUserForModal.role !== Role.USER && (
                <div className="p-4 rounded-3xl bg-neutral-150 dark:bg-neutral-800/30 border border-black/5 dark:border-white/5 space-y-2">
                  <span className="text-[8px] font-black uppercase tracking-widest opacity-40 block">Manager Credentials</span>
                  {selectedUserForModal.assignedCabins && selectedUserForModal.assignedCabins.length > 0 && (
                    <div>
                      <span className="text-[8.5px] font-bold opacity-50 uppercase">Supervising Cabins:</span>
                      <div className="flex gap-1.5 mt-1 flex-wrap">
                        {selectedUserForModal.assignedCabins.map(cab => (
                          <span key={cab} className="px-1.5 py-0.5 rounded bg-blue-500/10 text-blue-600 text-[8.5px] font-black">Cabin {cab}</span>
                        ))}
                      </div>
                    </div>
                  )}
                  {selectedUserForModal.upiId && (
                    <div className="pt-1.5 border-t border-black/5 dark:border-white/5 flex justify-between items-center text-[10px]">
                      <span className="opacity-50 uppercase font-black text-[8px]">Linked UPI Target</span>
                      <span className="font-mono font-bold text-brand-600">{selectedUserForModal.upiId}</span>
                    </div>
                  )}
                </div>
              )}

              {/* CURRENTLY ASSIGNED NODES & ACTIVE MEMBERSHIPS */}
              <div className="space-y-2">
                <span className="text-[8px] font-black uppercase tracking-widest opacity-40 block">Assigned Hardware Nodes</span>
                {(() => {
                  const assignedSeats = seats.filter(s => s.currentUserId === selectedUserForModal.id);
                  const activeB = bookings.filter(b => b.userId === selectedUserForModal.id && b.status === 'APPROVED');
                  
                  if (assignedSeats.length === 0 && activeB.length === 0) {
                    return (
                      <div className="p-4 rounded-2xl bg-neutral-50/50 dark:bg-white/5 border border-dashed border-black/10 text-center opacity-40 text-[9px] font-black uppercase tracking-widest py-6">
                        No active allocations or permanent booking registrations.
                      </div>
                    );
                  }

                  return (
                    <div className="space-y-2">
                      {assignedSeats.map(s => (
                        <div key={s.id} className="p-3 rounded-2xl bg-emerald-500/5 border border-emerald-500/10 flex justify-between items-center">
                          <div className="flex items-center gap-2">
                            <Armchair className="w-4 h-4 text-emerald-500" />
                            <div>
                              <p className="font-extrabold text-[11px] text-emerald-600">Seat {s.seatNumber}</p>
                              <p className="text-[8px] font-bold opacity-45 uppercase">Cabin {s?.cabinId} • Sector allocation</p>
                            </div>
                          </div>
                          <span className="px-2 py-0.5 bg-emerald-500/15 text-emerald-600 rounded text-[8px] font-black uppercase tracking-wider">
                            Currently Occupying
                          </span>
                        </div>
                      ))}

                      {activeB.map(b => {
                        const relSeat = seats.find(s => s.id === b.seatId);
                        const isExp = new Date(b.endDate) < new Date();
                        return (
                          <div key={b.id} className="p-3 rounded-2xl bg-neutral-500/5 border border-black/5 dark:border-white/5 space-y-1.5">
                            <div className="flex justify-between items-center">
                              <span className="font-extrabold text-[11px]">Plan: ₹{b.amount} ({b.paymentMode || 'N/A'})</span>
                              <span className={`px-1.5 py-0.5 text-[8.5px] rounded font-black uppercase ${
                                isExp ? 'bg-red-500/10 text-red-500' : 'bg-emerald-500/10 text-emerald-500'
                              }`}>
                                {isExp ? 'Expired' : 'Active Plan'}
                              </span>
                            </div>
                            <div className="grid grid-cols-2 gap-2 text-[8.5px] font-bold opacity-60">
                              <span>Start: {b.startDate?.split('T')[0]}</span>
                              <span>End: {b.endDate?.split('T')[0]}</span>
                              {relSeat && <span className="col-span-2">Assigned Seat: {relSeat.seatNumber} (Cabin {relSeat.cabinId})</span>}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  );
                })()}
              </div>

            </div>

            {/* Footer Section */}
            <div className="mt-4 pt-4 border-t border-black/5 dark:border-white/5 flex justify-end relative z-10">
              <Button 
                theme={theme} 
                className="px-6 py-2.5 rounded-xl text-[9px] font-black uppercase tracking-widest"
                onClick={() => setSelectedUserForModal(null)}
              >
                Dismiss dossier
              </Button>
            </div>
          </Card>
        </div>
      );
    })()}

      {/* PROFESSIONAL HIGH-CONTRAST AUDIT REPORT MODAL (Rendered only on request) */}
      {isReportOpen && (
        <Suspense fallback={null}>
          <SeatRegistryAuditConsole
            isOpen={isReportOpen}
            onClose={() => setIsReportOpen(false)}
            seats={seats}
            bookings={bookings}
            users={users}
            theme={theme}
            currentUser={currentUser}
            appSettings={MockDb.getSettings()}
            onRefresh={onRefresh}
            onOpenAdmission={handleOpenAdmissionForSeat}
            onSelectSeat={handleSeatSelect}
          />
        </Suspense>
      )}

      {/* EXQUISITE PRINT-ONLY AUDIT ENGINE DOCUMENT VIEWPORT (Save-to-PDF ready) */}
      <div id="print-section" className="hidden print:block bg-white text-black p-8 font-sans w-full min-h-screen">
        <div className="border-b-4 border-black pb-4 mb-6">
          <div className="flex justify-between items-start">
            <div>
              <h1 className="text-2xl font-black uppercase tracking-wider text-black">SEAT REGISTRY OFFICIAL AUDIT REPORT</h1>
              <p className="text-[10px] font-mono tracking-widest text-zinc-500 uppercase mt-1">SOCIETY OF SYSTEM REGISTRARS & ADMINISTRATORS</p>
            </div>
            <div className="text-right">
              <p className="text-xs font-bold text-black border-2 border-black px-3 py-1 uppercase bg-zinc-100 rounded">
                STATUS: OFFICIAL RECORD
              </p>
              <p className="text-[9px] font-mono mt-1 opacity-70">
                Time: {new Date().toLocaleString('en-US', { timeZone: 'Asia/Kolkata' })}
              </p>
            </div>
          </div>
          
          <div className="grid grid-cols-3 gap-4 mt-6 text-xs bg-zinc-50 p-4 border border-zinc-300 rounded font-bold text-black">
            <div>
              <p className="font-bold opacity-60 uppercase text-[9px]">Sectors Included</p>
              <p className="font-black text-xs uppercase text-black">{reportCabin === 'ALL' ? 'All Sectors' : `Sector-SEC-${reportCabin}`}</p>
            </div>
            <div>
              <p className="font-bold opacity-60 uppercase text-[9px]">Included Content Streams</p>
              <ul className="list-disc pl-3 text-[9px] text-zinc-850 font-bold space-y-0.5">
                {reportIncludeVacant && <li>Vacant Seats (with preceding member log history)</li>}
                {reportIncludeNeverOccupied && <li>Vacant Seats (comprehensive brand-new never occupied)</li>}
                {reportIncludeRecentVacated && <li>Recently Vacated Seats in last 10 days</li>}
                {reportIncludeAssigned && <li>Active Members (seat assignments and memberships)</li>}
              </ul>
            </div>
            <div className="text-right">
              <p className="font-bold opacity-60 uppercase text-[9px]">Calculated Summary Statistics</p>
              <p className="font-black text-[10.5px] text-zinc-900 space-y-0.5">
                Vacant: {filteredReportData.vacantList.length + filteredReportData.neverOccupiedList.length} Total <br />
                Occupied: {filteredReportData.assignedList.length} Nodes <br />
                Vacated &le;10d: {filteredReportData.recentlyVacatedList.length} Rows
              </p>
            </div>
          </div>
        </div>

        {/* 1. Vacant seats list with previous member histories */}
        {reportIncludeVacant && filteredReportData.vacantList.length > 0 && (
          <div className="mb-8 font-sans">
            <h3 className="text-[11px] font-black uppercase bg-zinc-100 border-2 border-zinc-350 p-2 mb-3 text-black tracking-wider">
              1. VACANT SEATS CURRENTLY VACANT WITH PAST MEMBER DETAILS / खाली सीटें (पूर्व सदस्य इतिहास)
            </h3>
            <table className="w-full text-left text-[10.5px] border-collapse text-black">
              <thead>
                <tr className="border-b-2 border-zinc-500 font-black bg-zinc-100 text-black">
                  <th className="p-2 border border-zinc-350">Seat ID</th>
                  <th className="p-2 border border-zinc-350">Last Occupant Name</th>
                  <th className="p-2 border border-zinc-350">Contact Number (Phone)</th>
                  <th className="p-2 border border-zinc-350">Plan Price Paid / Class</th>
                  <th className="p-2 border border-zinc-350">Validity/Duration Range</th>
                </tr>
              </thead>
              <tbody>
                {filteredReportData.vacantList.map(item => (
                  <tr key={item.seat?.id} className="border-b border-zinc-300 hover:bg-zinc-50">
                    <td className="p-2 border border-zinc-300 font-black">Seat {item.seat?.seatNumber} (Cabin {item.seat?.cabinId})</td>
                    <td className="p-2 border border-zinc-300 font-extrabold">{item.lastUser?.name || 'N/A'}</td>
                    <td className="p-2 border border-zinc-300 font-mono font-black text-black">{item.lastUser?.phone || 'N/A'}</td>
                    <td className="p-2 border border-zinc-300 font-bold">
                      {item.lastBooking ? `₹${item.lastBooking.amount} (${item.lastBooking.bookingType || 'PERMANENT'})` : 'No Booking Plan'}
                    </td>
                    <td className="p-2 border border-zinc-300 font-mono text-[9.5px]">
                      {item.lastBooking ? `${item.lastBooking.startDate} to ${item.lastBooking.endDate}` : 'N/A'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* 2. Brand new vacant seats */}
        {reportIncludeNeverOccupied && filteredReportData.neverOccupiedList.length > 0 && (
          <div className="mb-8 font-sans text-black">
            <h3 className="text-[11px] font-black uppercase bg-zinc-100 border-2 border-zinc-350 p-2 mb-3 text-black tracking-wider">
              2. FRESH VACANT SEATS (NEVER OCCUPIED SEATS / नए खाली नोड्स - कोई सीट इतिहास नहीं)
            </h3>
            <div className="grid grid-cols-4 gap-2 text-[10.5px] border border-zinc-300 p-4 bg-zinc-50">
              {filteredReportData.neverOccupiedList.map(s => (
                <div key={s.id} className="bg-white border border-zinc-350 p-1.5 rounded font-black font-mono text-center text-black">
                  🟢 Cabin {s?.cabinId} - Seat {s.seatNumber}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 3. Recently Vacated (last 10 days) */}
        {reportIncludeRecentVacated && filteredReportData.recentlyVacatedList.length > 0 && (
          <div className="mb-8 font-sans">
            <h3 className="text-[11px] font-black uppercase bg-zinc-100 border-2 border-zinc-350 p-2 mb-3 text-black tracking-wider">
              3. RECENTLY VACATED SEATS &le; 10 DAYS (10 दिन के अंदर खाली की गई सीटें एवं सदस्यों की सूची)
            </h3>
            <table className="w-full text-left text-[10.5px] border-collapse text-black">
              <thead>
                <tr className="border-b-2 border-zinc-500 font-black bg-zinc-100 text-black">
                  <th className="p-2 border border-zinc-350">Seat ID</th>
                  <th className="p-2 border border-zinc-350">Vacated Occupant Name</th>
                  <th className="p-2 border border-zinc-350">Contact Number (Phone)</th>
                  <th className="p-2 border border-zinc-350">Membership Class & Price Value</th>
                  <th className="p-2 border border-zinc-350">Date Vacated</th>
                </tr>
              </thead>
              <tbody>
                {filteredReportData.recentlyVacatedList.map(item => (
                  <tr key={item.seat?.id} className="border-b border-zinc-300 hover:bg-zinc-50">
                    <td className="p-2 border border-zinc-300 font-black text-orange-600">Seat {item.seat?.seatNumber} (Cabin {item.seat?.cabinId})</td>
                    <td className="p-2 border border-zinc-300 font-extrabold">{item.lastUser?.name || 'N/A'}</td>
                    <td className="p-2 border border-zinc-300 font-mono font-black text-black">{item.lastUser?.phone || 'N/A'}</td>
                    <td className="p-2 border border-zinc-300 font-bold">
                      {item.lastBooking ? `Paid: ₹${item.lastBooking.amount} (${item.lastBooking.memberstypetp || 'PERMANENT'}) | Rec: #${item.lastBooking.receiptNo || 'N/A'}` : 'No Booking Plan'}
                    </td>
                    <td className="p-2 border border-zinc-300 font-mono font-black text-[10px]">
                      {item.lastLog?.timestamp ? new Date(item.lastLog.timestamp).toLocaleDateString() : 'N/A'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* 4. Active Assigned/Occupied Seats */}
        {reportIncludeAssigned && filteredReportData.assignedList.length > 0 && (
          <div className="mb-8 font-sans">
            <h3 className="text-[11px] font-black uppercase bg-zinc-100 border-2 border-zinc-350 p-2 mb-3 text-black tracking-wider">
              4. ACTIVE ASSIGNED SEATS (सक्रिय रूप से आवंटित सीटें एवं पूर्ण सदस्यता विवरण)
            </h3>
            <table className="w-full text-left text-[10.5px] border-collapse text-black">
              <thead>
                <tr className="border-b-2 border-zinc-500 font-black bg-zinc-100 text-black">
                  <th className="p-2 border border-zinc-350">Seat ID</th>
                  <th className="p-2 border border-zinc-350">Active Occupant Name</th>
                  <th className="p-2 border border-zinc-350">Contact Number (Phone)</th>
                  <th className="p-2 border border-zinc-350">Membership details / billing</th>
                  <th className="p-2 border border-zinc-350">Duration Limits</th>
                </tr>
              </thead>
              <tbody>
                {filteredReportData.assignedList.map(item => (
                  <tr key={item.seat?.id} className="border-b border-zinc-300 hover:bg-zinc-50">
                    <td className="p-2 border border-zinc-300 font-black text-red-600">Seat {item.seat?.seatNumber} (Cabin {item.seat?.cabinId})</td>
                    <td className="p-2 border border-zinc-300 font-black text-[#0369A1]">{item.currentUser?.name} <span className="text-[8.5px] font-bold text-zinc-600">({item.occupantType})</span></td>
                    <td className="p-2 border border-zinc-300 font-mono font-black text-black">{item.currentUser?.phone || 'N/A'}</td>
                    <td className="p-2 border border-zinc-300 font-bold">
                      {item.activeBooking ? `Paid: ₹${item.activeBooking.amount} (${item.activeBooking.paymentMode || 'N/A'}) - Rec: #${item.activeBooking.receiptNo || 'N/A'}` : 'Active direct assignment'}
                    </td>
                    <td className="p-2 border border-zinc-300 font-mono font-black text-[10px]">
                      {item.activeBooking ? `${item.activeBooking.startDate?.split('T')[0]} to ${item.activeBooking.endDate?.split('T')[0]}` : 'N/A'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="mt-16 pt-8 border-t-2 border-zinc-400 flex justify-between text-[11px] font-mono text-black">
          <div>
            <p className="font-extrabold uppercase">System Registry Terminal Signature</p>
            <p className="mt-10 border-b border-black w-48"></p>
            <p className="text-[9px] opacity-65 mt-1 font-bold">Authorized Audit Operator</p>
          </div>
          <div className="text-right">
            <p className="font-extrabold uppercase">Verified Signature & Seal</p>
            <p className="mt-10 border-b border-black w-48 ml-auto"></p>
            <p className="text-[9px] opacity-65 mt-1 font-bold">Administrator Registry</p>
          </div>
        </div>
      </div>

      {/* SEAT INTERACTIVE MODALS */}
      {shiftModalConfig.isOpen && (
        <Suspense fallback={null}>
          <SeatShiftModal
            isOpen={shiftModalConfig.isOpen}
            onClose={() => setShiftModalConfig(prev => ({ ...prev, isOpen: false }))}
            currentSeat={shiftModalConfig.seat}
            seat={shiftModalConfig.seat}
            mode={shiftModalConfig.mode}
            allSeats={seats}
            allUsers={users}
            allBookings={bookings}
            currentManager={currentUser}
            theme={theme}
            onShiftSuccess={async () => {
              if (onRefresh) await onRefresh();
              if (selectedSeat) {
                const updated = MockDb.getSeats().find(x => x.id === selectedSeat.id);
                setSelectedSeat(updated || null);
              }
              setDialogConfig({
                isOpen: true,
                type: 'SUCCESS',
                title: 'Seat Shift Completed (सीट सफलतापूर्वक बदली गई)',
                message: 'The seat switch has been processed, previous seat vacated, and history registered.'
              });
            }}
          />
        </Suspense>
      )}

      {assignModalConfig.isOpen && (
        <Suspense fallback={null}>
          <SeatAssignModal
            isOpen={assignModalConfig.isOpen}
            onClose={() => setAssignModalConfig(prev => ({ ...prev, isOpen: false }))}
            seat={assignModalConfig.seat}
            allUsers={users}
            allBookings={bookings}
            currentManager={currentUser}
            theme={theme}
            onOpenAdmissionForm={(s) => {
              setAssignModalConfig(prev => ({ ...prev, isOpen: false }));
              handleOpenAdmissionForSeat(s);
            }}
            onAssignSuccess={async () => {
              if (onRefresh) await onRefresh();
              if (selectedSeat) {
                const updated = MockDb.getSeats().find(x => x.id === selectedSeat.id);
                setSelectedSeat(updated || null);
              }
              setDialogConfig({
                isOpen: true,
                type: 'SUCCESS',
                title: 'Seat Assigned (सीट आवंटित हो गई)',
                message: `Seat ${assignModalConfig.seat?.seatNumber} has been directly assigned successfully.`
              });
            }}
          />
        </Suspense>
      )}

      {/* DEDICATED FOCUSED SEAT DETAIL VIEW (NEW PAGE / MODAL) */}
      <DedicatedSeatModal
        isOpen={isSeatDetailModalOpen}
        onClose={() => setIsSeatDetailModalOpen(false)}
        seat={selectedSeat}
        bookings={bookings}
        flexibleBookings={flexibleBookings}
        users={users}
        theme={theme}
        currentUser={currentUser}
        onShiftClick={(s) => {
          setIsSeatDetailModalOpen(false);
          setShiftModalConfig({
            isOpen: true,
            seat: s,
            mode: s.currentUserId ? 'SHIFT_OUT' : 'SHIFT_IN'
          });
        }}
        onAssignClick={(s) => {
          setIsSeatDetailModalOpen(false);
          setAssignModalConfig({
            isOpen: true,
            seat: s
          });
        }}
        onDirectAdmissionClick={(s) => {
          setIsSeatDetailModalOpen(false);
          handleOpenAdmissionForSeat(s);
        }}
        onRenewClick={(u, s) => {
          setIsSeatDetailModalOpen(false);
          if (onOpenActivationHub) {
            onOpenActivationHub(u, s);
          } else {
            handleOpenAdmissionForSeat(s);
          }
        }}
        onLockToggle={handleToggleSeatLock}
        onVacateClick={(s) => {
          setIsSeatDetailModalOpen(false);
          handleVacateSeat(s);
        }}
        onRefresh={onRefresh}
      />

      {/* DIRECT ADMISSION FORM MODAL INTEGRATED IN SEAT MANAGEMENT */}
      {isAddMemberOpen && (
        <Suspense fallback={null}>
          <AddMemberModal
            isOpen={isAddMemberOpen}
            onClose={() => {
              setIsAddMemberOpen(false);
              setTargetAdmissionSeat(null);
            }}
            theme={theme}
            currentUser={currentUser}
            targetSeat={targetAdmissionSeat}
            users={users}
            onSuccess={async (newUser) => {
              setIsAddMemberOpen(false);
              const seatToActivate = targetAdmissionSeat;
              setTargetAdmissionSeat(null);
              if (onRefresh) await onRefresh();
              if (onOpenActivationHub) {
                onOpenActivationHub(newUser, seatToActivate || undefined);
              } else if (seatToActivate) {
                setAssignModalConfig({
                  isOpen: true,
                  seat: seatToActivate
                });
              }
            }}
          />
        </Suspense>
      )}


      {/* Dynamic style block to control print rendering overrides */}
      <style>{`
        @media print {
          /* Hide app contents */
          body * {
            visibility: hidden !important;
            background: none !important;
            box-shadow: none !important;
          }
          /* Isolate print section */
          #print-section, #print-section * {
            visibility: visible !important;
          }
          #print-section {
            position: absolute !important;
            left: 0 !important;
            top: 0 !important;
            width: 100% !important;
            display: block !important;
            background-color: white !important;
            color: black !important;
            padding: 30px !important;
          }
        }
      `}</style>

    </div>
  );
};

export default SeatAvailability;
