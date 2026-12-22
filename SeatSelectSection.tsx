import React, { useState, useMemo, useRef } from 'react';
import { 
  Armchair, User as UserIcon, CheckCircle, Search, 
  Zap, Loader2, Info, ArrowRight, ShieldCheck, Grid, 
  UserCheck, AlertCircle, Ban, LayoutGrid, X, Trash2, Filter, Phone, UserMinus,
  RefreshCw, Activity, Scan, Camera, ShieldAlert, CreditCard, ArrowLeftRight, History,
  Sparkles, Check, MessageCircle, Map as MapIcon, Table2, Calendar, ArrowUpDown, Clock
} from 'lucide-react';
import { User, Seat, Booking, SeatStatus, Role, SeatHistory } from './types';
import { Card, Button, Badge, AppTheme, AlertDialog, DialogType, formatIST } from './UI';
import { MockDb } from './services/mockDb';
import SeatDetailModal from './SeatDetailModal';
import { Html5Qrcode } from 'html5-qrcode';
import { findMemberByIdOrPhone, findSeatByIdOrNumber, getHtml5QrcodeClass, startHtml5Camera } from './src/utils/scannerHelper';
import { convertGoogleDriveUrlToDirect } from './src/utils/studentPhotoHelper';
import { openStudentPhotoLightbox } from './src/components/StudentPhotoLightboxModal';
import { formatCleanSeatNumber } from './src/utils/seatHelper';
import { openWhatsAppMessage } from './src/utils/whatsappHelper';

interface SeatSelectSectionProps {
  users: User[];
  seats: Seat[];
  bookings: Booking[];
  theme: AppTheme;
  onRefresh: () => Promise<void>;
  currentUser: User;
  seatHistory?: SeatHistory[];
  pmSeatHistory?: any[];
}

export const SeatSelectSection: React.FC<SeatSelectSectionProps> = ({ 
  users, seats, bookings, theme, onRefresh, currentUser, seatHistory = [], pmSeatHistory = [] 
}) => {
  const [activeMode, setActiveMode] = useState<'ALLOCATE' | 'MANAGE'>('ALLOCATE');
  const [manageViewMode, setManageViewMode] = useState<'MAP' | 'CARDS' | 'TABLE'>('MAP');
  const [searchTerm, setSearchTerm] = useState('');
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [detailModalSeat, setDetailModalSeat] = useState<Seat | null>(null);
  const [quickActionSeatId, setQuickActionSeatId] = useState<string | null>(null);
  const [manageDisplayLimit, setManageDisplayLimit] = useState(48);

  // Suggestions search logic
  const suggestions = useMemo(() => {
    if (!searchTerm.trim()) return [];
    const s = searchTerm.toLowerCase();

    const matches: { 
      type: 'member' | 'seat'; 
      id: string; 
      display: string; 
      value: string; 
      extra?: string;
      userObj?: User;
      seatObj?: Seat;
    }[] = [];

    const getUserSeat = (userId: string) => {
      return seats.find(sec => sec.currentUserId === userId || sec.seattemporaryuserid === userId);
    };

    // 1. Find users matching name, phone, or seat
    const matchedUsers = users.filter(u => {
      if (u.role !== Role.USER || u.status !== 'ACTIVE') return false;
      const uSeat = getUserSeat(u.id);
      const nameMatch = String(u.name ?? '').toLowerCase().includes(s);
      const phoneMatch = String(u.phone ?? '').includes(s);
      const seatNoMatch = uSeat ? String(uSeat.seatNumber ?? '').toLowerCase().includes(s) : false;
      return nameMatch || phoneMatch || seatNoMatch;
    });

    matchedUsers.slice(0, 6).forEach(u => {
      const uSeat = getUserSeat(u.id);
      const seatDisplay = uSeat ? ` [Seat ${uSeat.seatNumber}]` : '';
      matches.push({
        type: 'member',
        id: u.id,
        display: `${u.name}${seatDisplay}`,
        value: u.name,
        extra: u.phone ? `Mob: ${u.phone}` : (uSeat ? `Seat ${uSeat.seatNumber}` : 'No Seat'),
        userObj: u
      });
    });

    // 2. Find seats matching seatNumber
    const matchedSeats = seats.filter(sec => String(sec.seatNumber ?? '').toLowerCase().includes(s));
    matchedSeats.slice(0, 6).forEach(sec => {
      const occupant = users.find(u => u.id === sec.currentUserId);
      const displayStr = occupant 
        ? `Seat ${sec.seatNumber} (${occupant.name})` 
        : `Seat ${sec.seatNumber} [Vacant]`;

      const isRedundant = matches.some(m => m.userObj && occupant && m.userObj.id === occupant.id);
      if (!isRedundant) {
        matches.push({
          type: occupant ? 'member' : 'seat',
          id: sec.id,
          display: displayStr,
          value: occupant ? occupant.name : sec.seatNumber,
          extra: occupant ? `Assigned` : 'Vacant',
          userObj: occupant || undefined,
          seatObj: !occupant ? sec : undefined
        });
      }
    });

    return matches;
  }, [searchTerm, users, seats]);

  const [seatSearchTerm, setSeatSearchTerm] = useState('');
  const [selectedStudent, setSelectedStudent] = useState<User | null>(null);
  const [selectedSeat, setSelectedSeat] = useState<Seat | null>(null);
  const [cabinFilter, setCabinFilter] = useState('ALL');
  const [typeFilter, setTypeFilter] = useState<'ALL' | 'STANDARD' | 'PREMIUM' | 'PRIVATE_CABIN'>('ALL');
  const [isLinking, setIsLinking] = useState(false);

  // Filters for member allocation and live map
  const [allocationFilter, setAllocationFilter] = useState<'ALL' | 'ASSIGNED' | 'UNASSIGNED' | 'CUSTOM' | 'TEMPORARY'>('ALL');
  const [liveAssignFilter, setLiveAssignFilter] = useState<'ALL' | 'ASSIGNED' | 'VACANT' | 'EXPIRED_7D' | 'EXPIRING_SOON' | 'CUSTOM'>('ALL');
  const [vacantPickerFilter, setVacantPickerFilter] = useState<'ALL' | 'PURE_VACANT' | 'RECENT_EXPIRED'>('ALL');
  const [tableSort, setTableSort] = useState<{ field: 'seat' | 'cabin' | 'member' | 'expiry'; order: 'asc' | 'desc' }>({ field: 'seat', order: 'asc' });

  const [detailedMember, setDetailedMember] = useState<User | null>(null);
  const [liveCabinFilter, setLiveCabinFilter] = useState('ALL');
  const [liveTypeFilter, setLiveTypeFilter] = useState<'ALL' | 'STANDARD' | 'PREMIUM' | 'PRIVATE_CABIN'>('ALL');

  const [isScannerOpen, setIsScannerOpen] = useState(false);
  const [isCameraLoading, setIsCameraLoading] = useState(false);
  const scannerRef = useRef<any>(null);
  const scannerContainerId = "manual-id-reader";

  const [dialogConfig, setDialogConfig] = useState<{ 
      isOpen: boolean, type: DialogType, title: string, message: string, onConfirm?: () => void 
  }>({ isOpen: false, type: 'INFO', title: '', message: '' });

  const isLuxury = theme === 'LUXURY';
  const isRoyal = theme === 'ROYAL';
  const isDark = theme === 'DARK' || isLuxury || isRoyal;

  const cabins = useMemo(() => {
    return Array.from(new Set(seats.map(s => s?.cabinId))).filter(Boolean).sort();
  }, [seats]);

  const studentWithPlanStatus = useMemo(() => {
    const now = new Date();
    const s = searchTerm.toLowerCase().trim();

    const userCurrentSeatMap = new Map<string, Seat>();
    (seats || []).forEach(st => {
      if (st.currentUserId) userCurrentSeatMap.set(st.currentUserId, st);
    });

    const userActivePlanMap = new Map<string, Booking>();
    (bookings || []).forEach(b => {
      if (b.status === 'APPROVED' && b.endDate && new Date(b.endDate) > now) {
        if (!userActivePlanMap.has(b.userId)) userActivePlanMap.set(b.userId, b);
      }
    });
    
    let result = (users || []).filter(u => u.role === Role.USER && u.status === 'ACTIVE')
        .map(u => {
            const activePlan = userActivePlanMap.get(u.id);
            const currentSeat = userCurrentSeatMap.get(u.id);
            const isTemporary = activePlan?.memberstypetp === 'TEMPORARY' || activePlan?.bookingType === 'TEMPORARY';
            const isCustom = activePlan?.paymentMode === 'SPLIT' || String(u.phone || '').includes('-') || String(u.username || '').toLowerCase().includes('custom') || !u.parentId || activePlan?.amount === 0;
            return { user: u, hasPlan: !!activePlan, hasSeat: !!currentSeat, currentSeat, isTemporary, isCustom, activePlan };
        });

    if (allocationFilter === 'ASSIGNED') {
      result = result.filter(item => item.hasSeat);
    } else if (allocationFilter === 'UNASSIGNED') {
      result = result.filter(item => !item.hasSeat);
    } else if (allocationFilter === 'CUSTOM') {
      result = result.filter(item => item.isCustom);
    } else if (allocationFilter === 'TEMPORARY') {
      result = result.filter(item => item.isTemporary);
    }

    if (s) {
      result = result.filter(item => 
          String(item.user.name ?? '').toLowerCase().includes(s) || 
          String(item.user.phone || '').includes(s) ||
          String(item.currentSeat?.seatNumber || '').toLowerCase().includes(s)
      );
    }

    return result;
  }, [users, bookings, seats, searchTerm, allocationFilter]);

  // Fast pre-indexed expired seat information (single-pass O(N+M) without freeze)
  const expiredSeatInfoMap = useMemo(() => {
    const map = new Map<string, {
      isExpiredInLast7Days: boolean;
      daysAgoExpired: number;
      lastMemberName: string;
      lastMemberPhone?: string;
      lastExpiredDateStr: string;
      source: string;
      lastExpiredOccupant?: User;
      lastExpiredBooking?: Booking;
      lastHistoryLog?: SeatHistory;
    }>();

    const todayStr = new Date().toISOString().split('T')[0];
    const todayObj = new Date(todayStr);
    const usersWithActiveBooking = new Set<string>();

    const seatBookingsMap = new Map<string, Booking[]>();
    (bookings || []).forEach(b => {
      if (!b || b.status === 'CANCELLED' || b.status === 'REJECTED') return;
      const rStatus = String(b.recieptstatus || b.receiptstatus || '').toLowerCase();
      if (rStatus === 'cancel' || rStatus === 'cancelled') return;
      const sStr = b.startDate ? b.startDate.split('T')[0] : '';
      const eStr = b.endDate ? b.endDate.split('T')[0] : '';
      if (sStr <= todayStr && eStr >= todayStr) {
        usersWithActiveBooking.add(b.userId);
      }
      if (b.seatId) {
        const arr = seatBookingsMap.get(b.seatId) || [];
        arr.push(b);
        seatBookingsMap.set(b.seatId, arr);
      }
    });

    const allHist = [...(seatHistory || []), ...(MockDb.getSeatHistory() || [])];
    const seatHistMap = new Map<string, SeatHistory[]>();
    allHist.forEach(h => {
      if (!h) return;
      if (h.seatId) {
        const arr = seatHistMap.get(h.seatId) || [];
        arr.push(h);
        seatHistMap.set(h.seatId, arr);
      }
      if (h.seatNumber && h.seatNumber !== h.seatId) {
        const arr = seatHistMap.get(h.seatNumber) || [];
        arr.push(h);
        seatHistMap.set(h.seatNumber, arr);
      }
    });

    const userMap = new Map<string, User>();
    (users || []).forEach(u => {
      if (u.id) userMap.set(u.id, u);
    });

    (seats || []).forEach(s => {
      const isAssigned = !!(s.currentUserId || s.seattemporaryuserid);
      if (isAssigned) return;

      const seatBks = [...(seatBookingsMap.get(s.id) || []), ...(seatBookingsMap.get(s.seatNumber) || [])];
      let latestExpiredBk: Booking | null = null;
      let latestExpTime = -1;

      seatBks.forEach(b => {
        const eStr = b.endDate ? b.endDate.split('T')[0] : '';
        if (eStr && eStr < todayStr) {
          const t = new Date(b.endDate!).getTime();
          if (t > latestExpTime) {
            latestExpTime = t;
            latestExpiredBk = b;
          }
        }
      });

      if (latestExpiredBk && (latestExpiredBk as Booking).endDate) {
        const bk = latestExpiredBk as Booking;
        const lastDateStr = bk.endDate.split('T')[0];
        const diffDays = Math.round((new Date(lastDateStr).getTime() - todayObj.getTime()) / (1000 * 60 * 60 * 24));
        const memberRenewed = usersWithActiveBooking.has(bk.userId);
        if (!memberRenewed && diffDays <= 0 && diffDays >= -7) {
          const expU = userMap.get(bk.userId);
          const name = expU?.name || 'Expired Member';
          const info = {
            isExpiredInLast7Days: true,
            daysAgoExpired: Math.abs(diffDays),
            lastMemberName: name,
            lastMemberPhone: expU?.phone,
            lastExpiredDateStr: lastDateStr,
            source: 'Booking',
            lastExpiredOccupant: expU,
            lastExpiredBooking: bk
          };
          map.set(s.id, info);
          map.set(s.seatNumber, info);
          return;
        }
      }

      const histList = [...(seatHistMap.get(s.id) || []), ...(seatHistMap.get(s.seatNumber) || [])];
      let latestHistLog: SeatHistory | null = null;
      let latestHistTime = -1;
      histList.forEach(h => {
        const t = new Date(h.timestamp || 0).getTime();
        if (t > latestHistTime) {
          latestHistTime = t;
          latestHistLog = h;
        }
      });

      if (latestHistLog) {
        const hLog = latestHistLog as SeatHistory;
        const logDateStr = (hLog.endDate || hLog.timestamp || '').split('T')[0];
        if (logDateStr) {
          const diffDays = Math.round((new Date(logDateStr).getTime() - todayObj.getTime()) / (1000 * 60 * 60 * 24));
          const memberRenewed = usersWithActiveBooking.has(hLog.userId);
          if (!memberRenewed && diffDays <= 0 && diffDays >= -7) {
            const expU = userMap.get(hLog.userId);
            const name = expU?.name || hLog.userName || 'Expired Member';
            const info = {
              isExpiredInLast7Days: true,
              daysAgoExpired: Math.abs(diffDays),
              lastMemberName: name,
              lastMemberPhone: expU?.phone || hLog.actionBy,
              lastExpiredDateStr: logDateStr,
              source: 'Seat History Sheet',
              lastExpiredOccupant: expU || {
                id: hLog.userId,
                name: hLog.userName || 'Member',
                phone: hLog.actionBy || '',
                username: hLog.userId,
                pin: '1234',
                password: '123',
                role: Role.USER,
                status: 'INACTIVE'
              },
              lastHistoryLog: hLog
            };
            map.set(s.id, info);
            map.set(s.seatNumber, info);
          }
        }
      }
    });

    return map;
  }, [seats, bookings, users, seatHistory]);

  const occupiedNodes = useMemo(() => {
    const s = searchTerm.toLowerCase().trim();
    let res = seats || [];

    if (liveCabinFilter !== 'ALL') res = res.filter(st => st?.cabinId === liveCabinFilter);
    if (liveTypeFilter !== 'ALL') res = res.filter(st => st.type === liveTypeFilter);

    const now = new Date();
    const userMap = new Map<string, User>();
    (users || []).forEach(u => { if (u.id) userMap.set(u.id, u); });

    const activePlanMap = new Map<string, Booking>();
    const latestUserPlanMap = new Map<string, Booking>();
    (bookings || []).forEach(b => {
      if (!b || b.status === 'CANCELLED' || b.status === 'REJECTED') return;
      const rStatus = String(b.recieptstatus || b.receiptstatus || '').toLowerCase();
      if (rStatus === 'cancel' || rStatus === 'cancelled') return;

      if (b.status === 'APPROVED' && b.endDate && new Date(b.endDate) > now) {
        if (!activePlanMap.has(b.userId)) activePlanMap.set(b.userId, b);
      }

      const prevLatest = latestUserPlanMap.get(b.userId);
      const bEnd = b.endDate ? new Date(b.endDate).getTime() : 0;
      const prevEnd = prevLatest?.endDate ? new Date(prevLatest.endDate).getTime() : -1;
      if (!prevLatest || bEnd > prevEnd) {
        latestUserPlanMap.set(b.userId, b);
      }
    });

    const mapped = res.map(seatObj => {
        const occupantId = seatObj.currentUserId;
        const occupant = occupantId ? userMap.get(occupantId) : undefined;
        const occupantPlan = occupant ? (activePlanMap.get(occupant.id) || latestUserPlanMap.get(occupant.id) || null) : null;
        const activeValidPlan = occupant ? activePlanMap.get(occupant.id) || null : null;
        
        const isAssigned = !!occupantId;
        const isTemporary = false;
        const isCustom = occupantPlan?.paymentMode === 'SPLIT' || (occupant && (String(occupant.phone || '').includes('-') || String(occupant.username || '').toLowerCase().includes('custom') || !occupant.parentId));
        const cleanSeatNumber = formatCleanSeatNumber(seatObj.seatNumber, seats) || String(seatObj.seatNumber ?? '');

        const planDaysLeft = occupantPlan?.endDate
          ? Math.ceil((new Date(occupantPlan.endDate).getTime() - now.getTime()) / (1000 * 60 * 60 * 24))
          : null;
        const isPlanOverdue = Boolean(isAssigned && (!activeValidPlan || (planDaysLeft !== null && planDaysLeft < 0)));
        const isExpiringSoon = Boolean(isAssigned && (isPlanOverdue || (planDaysLeft !== null && planDaysLeft <= 3)));

        const expInfo = (!isAssigned) ? (expiredSeatInfoMap.get(seatObj.id) || expiredSeatInfoMap.get(seatObj.seatNumber)) : undefined;

        return { 
          seat: seatObj, 
          cleanSeatNumber,
          occupant, 
          occupantPlan,
          planDaysLeft,
          isPlanOverdue,
          isExpiringSoon,
          isAssigned, 
          isTemporary, 
          isCustom, 
          isExpiredInLast7Days: Boolean(expInfo?.isExpiredInLast7Days),
          daysAgoExpired: expInfo?.daysAgoExpired || 0,
          lastExpiredOccupant: expInfo?.lastExpiredOccupant,
          lastExpiredBooking: expInfo?.lastExpiredBooking,
          lastExpiredDateStr: expInfo?.lastExpiredDateStr || '',
          lastHistoryLog: expInfo?.lastHistoryLog
        };
    });

    let filtered = mapped;
    if (liveAssignFilter === 'ASSIGNED') {
      filtered = mapped.filter(item => item.isAssigned);
    } else if (liveAssignFilter === 'VACANT') {
      filtered = mapped.filter(item => !item.isAssigned);
    } else if (liveAssignFilter === 'EXPIRED_7D') {
      filtered = mapped.filter(item => !item.isAssigned && item.isExpiredInLast7Days);
    } else if (liveAssignFilter === 'EXPIRING_SOON') {
      filtered = mapped.filter(item => item.isAssigned && item.isExpiringSoon);
    } else if (liveAssignFilter === 'CUSTOM') {
      filtered = mapped.filter(item => item.isAssigned && item.isCustom);
    }

    if (s) {
      filtered = filtered.filter(item => 
          String(item.occupant?.name || '').toLowerCase().includes(s) || 
          String(item.occupant?.phone || '').includes(s) ||
          String(item.lastExpiredOccupant?.name || '').toLowerCase().includes(s) ||
          String(item.lastExpiredOccupant?.phone || '').includes(s) ||
          String(item.seat.seatNumber ?? '').toLowerCase().includes(s) ||
          String(item.cleanSeatNumber ?? '').toLowerCase().includes(s) ||
          String(item.seat.cabinId ?? '').toLowerCase().includes(s)
      );
    }

    return filtered.sort((a, b) => {
      if (liveAssignFilter === 'VACANT' || liveAssignFilter === 'EXPIRED_7D') {
        if (a.isExpiredInLast7Days && !b.isExpiredInLast7Days) return -1;
        if (!a.isExpiredInLast7Days && b.isExpiredInLast7Days) return 1;
      }
    return String(a.seat.seatNumber ?? '').localeCompare(String(b.seat.seatNumber ?? ''), undefined, { numeric: true });
    });
  }, [seats, users, searchTerm, liveCabinFilter, liveTypeFilter, liveAssignFilter, bookings, expiredSeatInfoMap]);

  const cabinGroups = useMemo(() => {
    const groups = new Map<string, typeof occupiedNodes>();
    occupiedNodes.forEach(node => {
      const cName = String(node.seat.cabinId || 'General').trim() || 'General';
      const arr = groups.get(cName) || [];
      arr.push(node);
      groups.set(cName, arr);
    });
    return Array.from(groups.entries())
      .sort(([a], [b]) => a.localeCompare(b, undefined, { numeric: true }))
      .map(([cabinName, nodes]) => {
        const total = nodes.length;
        const occupied = nodes.filter(n => n.isAssigned).length;
        const vacant = total - occupied;
        const expiring = nodes.filter(n => n.isExpiringSoon).length;
        const occupancyPct = total > 0 ? Math.round((occupied / total) * 100) : 0;
        return { cabinName, nodes, total, occupied, vacant, expiring, occupancyPct };
      });
  }, [occupiedNodes]);

  const sortedTableNodes = useMemo(() => {
    const copy = [...occupiedNodes];
    copy.sort((a, b) => {
      let cmp = 0;
      if (tableSort.field === 'seat') {
        cmp = String(a.seat.seatNumber ?? '').localeCompare(String(b.seat.seatNumber ?? ''), undefined, { numeric: true });
      } else if (tableSort.field === 'cabin') {
        cmp = String(a.seat.cabinId ?? '').localeCompare(String(b.seat.cabinId ?? ''), undefined, { numeric: true });
      } else if (tableSort.field === 'member') {
        const mA = a.occupant?.name || a.lastExpiredOccupant?.name || 'ZZZ';
        const mB = b.occupant?.name || b.lastExpiredOccupant?.name || 'ZZZ';
        cmp = String(mA).localeCompare(String(mB));
      } else if (tableSort.field === 'expiry') {
        const dA = a.planDaysLeft !== null ? a.planDaysLeft : (a.isExpiredInLast7Days ? -a.daysAgoExpired : 9999);
        const dB = b.planDaysLeft !== null ? b.planDaysLeft : (b.isExpiredInLast7Days ? -b.daysAgoExpired : 9999);
        cmp = dA - dB;
      }
      return tableSort.order === 'asc' ? cmp : -cmp;
    });
    return copy;
  }, [occupiedNodes, tableSort]);

  const quickActionNode = useMemo(() => {
    if (!quickActionSeatId) return null;
    const found = occupiedNodes.find(n => n.seat.id === quickActionSeatId);
    if (found) return found;
    const rawSeat = seats.find(s => s.id === quickActionSeatId);
    if (!rawSeat) return null;
    const occupant = rawSeat.currentUserId ? users.find(u => u.id === rawSeat.currentUserId) : undefined;
    const now = new Date();
    const occupantPlan = occupant ? (bookings.find(b => b.userId === occupant.id && b.status === 'APPROVED') || null) : null;
    const expInfo = !rawSeat.currentUserId ? (expiredSeatInfoMap.get(rawSeat.id) || expiredSeatInfoMap.get(rawSeat.seatNumber)) : undefined;
    const planDaysLeft = occupantPlan?.endDate ? Math.ceil((new Date(occupantPlan.endDate).getTime() - now.getTime()) / 86400000) : null;
    return {
      seat: rawSeat,
      cleanSeatNumber: formatCleanSeatNumber(rawSeat.seatNumber, seats) || String(rawSeat.seatNumber ?? ''),
      occupant,
      occupantPlan,
      planDaysLeft,
      isPlanOverdue: Boolean(occupant && (!occupantPlan || (planDaysLeft !== null && planDaysLeft < 0))),
      isExpiringSoon: Boolean(occupant && (!occupantPlan || (planDaysLeft !== null && planDaysLeft <= 3))),
      isAssigned: Boolean(rawSeat.currentUserId),
      isTemporary: false,
      isCustom: false,
      isExpiredInLast7Days: Boolean(expInfo?.isExpiredInLast7Days),
      daysAgoExpired: expInfo?.daysAgoExpired || 0,
      lastExpiredOccupant: expInfo?.lastExpiredOccupant,
      lastExpiredBooking: expInfo?.lastExpiredBooking,
      lastExpiredDateStr: expInfo?.lastExpiredDateStr || '',
      lastHistoryLog: expInfo?.lastHistoryLog
    };
  }, [quickActionSeatId, occupiedNodes, seats, users, bookings, expiredSeatInfoMap]);

  const vacantSeats = useMemo(() => {
    let res = seats.filter(s => !s.currentUserId && s.status !== SeatStatus.MAINTENANCE);
    if (cabinFilter !== 'ALL') {
      res = res.filter(s => {
        if (!s?.cabinId) return false;
        const c1 = String(s.cabinId).toUpperCase().replace('CABIN-', '').replace('CABIN ', '').replace('CABIN', '').trim();
        const c2 = String(cabinFilter).toUpperCase().replace('CABIN-', '').replace('CABIN ', '').replace('CABIN', '').trim();
        return String(s.cabinId) === String(cabinFilter) || c1 === c2;
      });
    }
    if (typeFilter !== 'ALL') res = res.filter(s => s.type === typeFilter);
    if (seatSearchTerm) {
        const ss = seatSearchTerm.toLowerCase();
        res = res.filter(s => String(s.seatNumber ?? '').toLowerCase().includes(ss));
    }
    if (vacantPickerFilter === 'PURE_VACANT') {
      res = res.filter(s => {
        const exp = expiredSeatInfoMap.get(s.id) || expiredSeatInfoMap.get(s.seatNumber);
        return !exp?.isExpiredInLast7Days;
      });
    }
    return res.sort((a, b) => {
      if (vacantPickerFilter === 'RECENT_EXPIRED') {
        const expA = (expiredSeatInfoMap.get(a.id) || expiredSeatInfoMap.get(a.seatNumber))?.isExpiredInLast7Days ? 1 : 0;
        const expB = (expiredSeatInfoMap.get(b.id) || expiredSeatInfoMap.get(b.seatNumber))?.isExpiredInLast7Days ? 1 : 0;
        if (expA !== expB) return expB - expA;
      }
      return String(a.seatNumber ?? '').localeCompare(String(b.seatNumber ?? ''), undefined, { numeric: true });
    });
  }, [seats, cabinFilter, typeFilter, seatSearchTerm, vacantPickerFilter, expiredSeatInfoMap]);

  const seatStats = useMemo(() => {
    const total = seats.length;
    const occupied = seats.filter(s => !!s.currentUserId || s.status === SeatStatus.BOOKED).length;
    const vacant = seats.filter(s => !s.currentUserId && s.status !== SeatStatus.MAINTENANCE).length;
    const occupancyPct = total > 0 ? Math.round((occupied / total) * 100) : 0;
    return { total, occupied, vacant, occupancyPct };
  }, [seats]);

  const stopScanner = async () => {
    if (scannerRef.current) {
      try {
        if (scannerRef.current.isScanning) await scannerRef.current.stop();
        await scannerRef.current.clear();
      } catch (e) {} finally { scannerRef.current = null; }
    }
    setIsScannerOpen(false);
    setIsCameraLoading(false);
  };

  const handleIdScanned = (scannedText: string) => {
    // 1. Check if Member found by ID or Phone or Name or Receipt
    const foundUser = findMemberByIdOrPhone(scannedText, users, bookings);
    if (foundUser) {
        setSelectedStudent(foundUser);
        stopScanner();
        return;
    }

    // 2. Check if Seat found by Seat ID or Seat Number
    const foundSeat = findSeatByIdOrNumber(scannedText, seats, users);
    if (foundSeat) {
        setSelectedSeat(foundSeat);
        stopScanner();
        return;
    }

    setDialogConfig({
      isOpen: true,
      type: 'ERROR',
      title: 'Not Found in Registry',
      message: `Scanned details ("${scannedText}") registry me nahi mile. Kripya valid Member ID, Phone number ya Seat number check karein.`
    });
    stopScanner();
  };

  const startScanner = async () => {
    setIsScannerOpen(true);
    setIsCameraLoading(true);
    setTimeout(async () => {
      try {
        const Html5QrcodeClass = getHtml5QrcodeClass();
        if (scannerRef.current) {
          try {
            if (scannerRef.current.isScanning) await scannerRef.current.stop();
            await scannerRef.current.clear();
          } catch {}
        }
        const html5QrCode = new Html5QrcodeClass(scannerContainerId);
        scannerRef.current = html5QrCode;

        await startHtml5Camera(html5QrCode, (text: string) => {
          handleIdScanned(text);
        });
        setIsCameraLoading(false);
      } catch (err) { 
        console.error("Scanner initialization failed in SeatSelectSection:", err);
        setIsCameraLoading(false);
      }
    }, 300);
  };

  const handleManualLink = () => {
    if (!selectedStudent || !selectedSeat) return;
    
    const meta = studentWithPlanStatus.find(m => m.user.id === selectedStudent.id);
    const hasExisting = meta?.hasSeat;

    const studentBookings = (bookings || []).filter(b => b.userId === selectedStudent.id && b.status !== 'CANCELLED' && b.status !== 'REJECTED');
    const hasActivePerm = studentBookings.some(b => b.memberstypetp !== 'TEMPORARY' && b.bookingType !== 'TEMPORARY' && (b.status === 'APPROVED' || b.status === 'COMING_SOON'));
    const hasTempOnly = !hasActivePerm && studentBookings.some(b => b.memberstypetp === 'TEMPORARY' || b.bookingType === 'TEMPORARY');
    if (hasTempOnly) {
        setDialogConfig({
            isOpen: true,
            type: 'ERROR',
            title: 'Permanent Membership Required',
            message: `सदस्य ${selectedStudent.name} के पास अस्थायी (Temporary) सदस्यता है। भौतिक सीटें केवल Permanent सदस्यों के लिए हैं — Temporary सदस्यों को सीट आवंटित नहीं की जा सकती।`
        });
        return;
    }

    // Guard: If student is already seated on this EXACT seat, prevent redundant swap
    if (meta?.currentSeat && (meta.currentSeat.id === selectedSeat.id || meta.currentSeat.seatNumber === selectedSeat.seatNumber)) {
        setDialogConfig({
            isOpen: true,
            type: 'INFO',
            title: 'Seat Already Assigned (सीट पहले से आवंटित है)',
            message: `सदस्य ${selectedStudent.name} को पहले से यही सीट #${selectedSeat.seatNumber} आवंटित है। सीट बदलने (Swap) की आवश्यकता नहीं है।`
        });
        return;
    }

    setDialogConfig({
        isOpen: true,
        type: 'CONFIRM',
        title: hasExisting ? 'Swap Seat Assignment (सीट बदलें)?' : 'Confirm Seat Allocation (सीट आवंटन)?',
        message: hasExisting 
            ? `सदस्य ${selectedStudent.name} के पास पहले से सीट #${meta?.currentSeat?.seatNumber} आवंटित है। क्या आप सचमुच इनकी सीट बदलकर सीट #${selectedSeat.seatNumber} करना चाहते हैं?`
            : `सदस्य ${selectedStudent.name} को सीट #${selectedSeat.seatNumber} आवंटित करें?`,
        onConfirm: async () => {
            setIsLinking(true);
            try {
                const bookingType = hasExisting ? 'SWAP' : 'NEW';
                await MockDb.requestBooking(selectedStudent.id, selectedSeat.id, bookingType, undefined, currentUser.id);
                await onRefresh();
                setDialogConfig({ 
                  isOpen: true, 
                  type: 'SUCCESS', 
                  title: 'Allocation Successful (सफल)', 
                  message: `सीट #${selectedSeat.seatNumber} सफलतापूर्वक ${selectedStudent.name} को ${hasExisting ? 'बदलकर आवंटित (Swapped)' : 'आवंटित'} कर दी गई है।` 
                });
                setSelectedStudent(null);
                setSelectedSeat(null);
            } catch (e: any) {
                setDialogConfig({ isOpen: true, type: 'ERROR', title: 'Allocation Failed', message: e.message });
            } finally {
                setIsLinking(false);
            }
        }
    });
  };

  const handleManualVacate = async (userId: string, seatNo: string) => {
    setDialogConfig({
        isOpen: true,
        type: 'CONFIRM',
        title: 'Vacate Seat Assignment?',
        message: `Are you sure you want to release Seat ${seatNo}? This will free the seat for other members.`,
        onConfirm: async () => {
            setIsLinking(true);
            try {
                await MockDb.releaseSeat(userId, currentUser.id, seatNo, false, true);
                await onRefresh();
            } finally {
                setIsLinking(false);
            }
        }
    });
  };

  const selectedStudentPlanMeta = useMemo(() => {
      if (!selectedStudent) return null;
      const now = new Date();
      const activePlan = bookings.find(b => b.userId === selectedStudent.id && b.status === 'APPROVED' && new Date(b.endDate) > now);
      return { hasPlan: !!activePlan };
  }, [selectedStudent, bookings]);

  return (
    <div className="space-y-3 sm:space-y-4 animate-in fade-in duration-300 w-full max-w-full min-w-0 overflow-x-hidden">
        <AlertDialog config={dialogConfig} onClose={() => setDialogConfig({...dialogConfig, isOpen: false})} theme={theme} />

        {/* 1. PROFESSIONAL EXECUTIVE HEADER */}
        <div className={`p-3 sm:p-4 rounded-xl sm:rounded-2xl border transition-all duration-200 shadow-sm relative overflow-hidden ${
          isDark 
            ? 'bg-slate-900/90 border-slate-800 text-white' 
            : 'bg-white border-slate-200 text-slate-900'
        }`}>
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-3">
                <div className="flex items-center gap-3">
                    <div className={`w-10 h-10 sm:w-11 sm:h-11 rounded-xl flex items-center justify-center font-black shrink-0 border ${
                      isDark 
                        ? 'bg-cyan-500/15 border-cyan-500/30 text-cyan-400' 
                        : 'bg-cyan-50 border-cyan-200 text-cyan-700 shadow-xs'
                    }`}>
                        <Armchair className="w-5 h-5 sm:w-6 sm:h-6" />
                    </div>
                    <div>
                        <div className="flex items-center gap-2">
                            <h2 className="text-base sm:text-lg font-black tracking-tight leading-tight">
                                Seat Allocator & Interactive Map
                            </h2>
                            <span className={`text-[9px] font-black uppercase px-2 py-0.5 rounded-full border ${
                              isDark 
                                ? 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40' 
                                : 'bg-cyan-100 text-cyan-800 border-cyan-200'
                            }`}>
                                LIVE
                            </span>
                        </div>
                        <p className={`text-[11px] sm:text-xs font-semibold mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                            सीट आवंटन, लाइव स्थिति, फेरबदल व खराबी प्रबंधन
                        </p>
                    </div>
                </div>

                {/* MODE SWITCHER BUTTONS */}
                <div className={`flex p-1 rounded-xl w-full md:w-auto border gap-1 ${
                  isDark ? 'bg-black/60 border-slate-800' : 'bg-slate-100 border-slate-200'
                }`}>
                    <button 
                        type="button"
                        onClick={() => { setActiveMode('ALLOCATE'); setSelectedStudent(null); setSelectedSeat(null); setSearchTerm(''); }}
                        className={`flex-1 md:flex-none px-3 sm:px-4 py-2 rounded-lg text-xs font-black uppercase tracking-wider transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                          activeMode === 'ALLOCATE' 
                            ? (isDark ? 'bg-cyan-500 text-black shadow-md' : 'bg-slate-900 text-white shadow-md')
                            : (isDark ? 'text-slate-400 hover:text-white hover:bg-slate-800/50' : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60')
                        }`}
                    >
                        <ArrowLeftRight className="w-3.5 h-3.5" />
                        <span>Assign Seat</span>
                    </button>
                    <button 
                        type="button"
                        onClick={() => { setActiveMode('MANAGE'); setSelectedStudent(null); setSelectedSeat(null); setSearchTerm(''); }}
                        className={`flex-1 md:flex-none px-3 sm:px-4 py-2 rounded-lg text-xs font-black uppercase tracking-wider transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                          activeMode === 'MANAGE' 
                            ? (isDark ? 'bg-cyan-500 text-black shadow-md' : 'bg-slate-900 text-white shadow-md')
                            : (isDark ? 'text-slate-400 hover:text-white hover:bg-slate-800/50' : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60')
                        }`}
                    >
                        <LayoutGrid className="w-3.5 h-3.5" />
                        <span>Live Grid Map</span>
                    </button>
                </div>
            </div>

            {/* QUICK STATS BAR */}
            <div className="grid grid-cols-3 gap-2 pt-3 mt-3 border-t border-slate-200 dark:border-slate-800/80">
                <div className={`p-2 sm:p-2.5 rounded-xl border flex items-center justify-between ${
                  isDark ? 'bg-slate-950/60 border-slate-800/60' : 'bg-slate-50 border-slate-200/80'
                }`}>
                    <div>
                        <p className={`text-[9px] sm:text-[10px] font-black uppercase tracking-wider ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>Total Seats</p>
                        <p className={`text-base sm:text-lg font-black leading-tight mt-0.5 tabular-nums ${isDark ? 'text-white' : 'text-slate-900'}`}>{seatStats.total}</p>
                    </div>
                    <Armchair className={`w-5 h-5 ${isDark ? 'text-slate-500' : 'text-slate-400'}`} />
                </div>
                <div className={`p-2 sm:p-2.5 rounded-xl border flex items-center justify-between ${
                  isDark ? 'bg-blue-950/20 border-blue-900/40 text-blue-400' : 'bg-blue-50 border-blue-200 text-blue-800'
                }`}>
                    <div>
                        <p className="text-[9px] sm:text-[10px] font-black uppercase tracking-wider opacity-80">Occupied (आवंटित)</p>
                        <p className="text-base sm:text-lg font-black leading-tight mt-0.5 tabular-nums">{seatStats.occupied}</p>
                    </div>
                    <UserCheck className="w-5 h-5" />
                </div>
                <div className={`p-2 sm:p-2.5 rounded-xl border flex items-center justify-between ${
                  isDark ? 'bg-emerald-950/20 border-emerald-900/40 text-emerald-400' : 'bg-emerald-50 border-emerald-200 text-emerald-800'
                }`}>
                    <div>
                        <p className="text-[9px] sm:text-[10px] font-black uppercase tracking-wider opacity-80">Vacant (खाली)</p>
                        <p className="text-base sm:text-lg font-black leading-tight mt-0.5 tabular-nums">{seatStats.vacant}</p>
                    </div>
                    <CheckCircle className="w-5 h-5" />
                </div>
            </div>
        </div>

        {/* 2. MODE: ALLOCATE (सीट आवंटन) */}
        {activeMode === 'ALLOCATE' ? (
            !selectedStudent ? (
                /* STEP 1: SELECT MEMBER */
                <Card theme={theme} className={`p-3 sm:p-5 rounded-xl sm:rounded-2xl border shadow-sm ${
                  isDark ? 'bg-slate-900/90 border-slate-800' : 'bg-white border-slate-200'
                }`}>
                    <div className="max-w-2xl mx-auto space-y-3 sm:space-y-4">
                        <div className="text-center sm:text-left">
                            <span className={`text-[10px] font-black uppercase tracking-widest px-2.5 py-0.5 rounded-full border ${
                              isDark ? 'bg-cyan-500/15 text-cyan-400 border-cyan-500/30' : 'bg-cyan-50 text-cyan-700 border-cyan-200'
                            }`}>
                                Step 1: Member Selection (सदस्य का चयन करें)
                            </span>
                            <h3 className={`text-base sm:text-lg font-black mt-1 ${isDark ? 'text-white' : 'text-slate-900'}`}>
                                Search & Select Member for Seat Assignment
                            </h3>
                        </div>

                        {/* Search Input & QR Scanner */}
                        <div className="flex gap-2">
                            <div className="relative flex-1">
                                <Search className={`absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 ${isDark ? 'text-slate-400' : 'text-slate-400'}`} />
                                <input 
                                    type="text" 
                                    placeholder="Search by student name, phone number, or seat number..." 
                                    className={`w-full pl-9 pr-8 h-10 sm:h-11 rounded-xl border text-xs sm:text-sm font-bold outline-none transition-all ${
                                      isDark 
                                        ? 'bg-slate-950 border-slate-700 text-white placeholder:text-slate-500 focus:border-cyan-400' 
                                        : 'bg-slate-50 border-slate-300 text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-slate-500'
                                    }`} 
                                    value={searchTerm} 
                                    onChange={e => {
                                        setSearchTerm(e.target.value);
                                        setShowSuggestions(true);
                                    }}
                                    onFocus={() => setShowSuggestions(true)}
                                    onBlur={() => setTimeout(() => setShowSuggestions(false), 200)}
                                    id="allocator-search-input"
                                />
                                {searchTerm && (
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setSearchTerm('');
                                            setShowSuggestions(false);
                                        }}
                                        className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 dark:hover:text-white rounded-full transition-all cursor-pointer"
                                        title="Clear search"
                                    >
                                        <X className="w-4 h-4 font-black" />
                                    </button>
                                )}

                                {/* Auto-suggestions Dropdown */}
                                {showSuggestions && suggestions.length > 0 && (
                                    <div className={`absolute left-0 right-0 top-full mt-1.5 border rounded-xl shadow-xl z-50 max-h-56 overflow-y-auto divide-y ${
                                      isDark 
                                        ? 'bg-slate-900 border-slate-700 divide-slate-800' 
                                        : 'bg-white border-slate-200 divide-slate-100'
                                    }`}>
                                        {suggestions.map((sug, idx) => (
                                            <div
                                                key={idx}
                                                onMouseDown={(e) => {
                                                    e.preventDefault();
                                                    e.stopPropagation();
                                                    if (sug.userObj) {
                                                        setSelectedStudent(sug.userObj);
                                                    } else if (sug.seatObj) {
                                                        setSelectedSeat(sug.seatObj);
                                                    }
                                                    setSearchTerm('');
                                                    setShowSuggestions(false);
                                                }}
                                                className={`w-full text-left px-3.5 py-2.5 text-xs font-bold flex items-center justify-between cursor-pointer transition-colors ${
                                                  isDark 
                                                    ? 'text-white hover:bg-slate-800' 
                                                    : 'text-slate-900 hover:bg-slate-100'
                                                }`}
                                            >
                                                <div className="flex items-center gap-2">
                                                    {sug.type === 'member' ? (
                                                        <UserIcon className="w-3.5 h-3.5 text-cyan-500 shrink-0" />
                                                    ) : (
                                                        <Armchair className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                                                    )}
                                                    <span>{sug.display}</span>
                                                </div>
                                                {sug.extra && (
                                                    <span className={`text-[9px] font-black uppercase px-2 py-0.5 rounded ${
                                                      isDark ? 'bg-slate-800 text-slate-300' : 'bg-slate-100 text-slate-700'
                                                    }`}>
                                                        {sug.extra}
                                                    </span>
                                                )}
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>

                            <button 
                                type="button"
                                onClick={startScanner}
                                className={`px-3 sm:px-4 h-10 sm:h-11 rounded-xl border text-xs font-black uppercase tracking-wider transition-all flex items-center justify-center gap-1.5 cursor-pointer shrink-0 ${
                                  isDark 
                                    ? 'bg-cyan-950/60 border-cyan-500/40 text-cyan-400 hover:bg-cyan-900/80 hover:text-white' 
                                    : 'bg-slate-100 border-slate-300 text-slate-800 hover:bg-slate-200'
                                }`}
                                title="Scan Student QR Card"
                            >
                                <Scan className="w-4 h-4" />
                                <span className="hidden sm:inline">QR Scan</span>
                            </button>
                        </div>

                        {/* Member Filter Chips */}
                        <div className={`p-2 rounded-xl border ${
                          isDark ? 'bg-slate-950/80 border-slate-800' : 'bg-slate-50 border-slate-200'
                        }`}>
                            <div className="flex items-center justify-between pb-1.5 px-0.5">
                                <span className={`text-[9.5px] font-black uppercase tracking-wider flex items-center gap-1 ${
                                  isDark ? 'text-slate-400' : 'text-slate-600'
                                }`}>
                                    <Filter className="w-3 h-3" /> Quick Filter (फिल्टर):
                                </span>
                            </div>
                            <div className="grid grid-cols-5 gap-1">
                                {(
                                  [
                                    { id: 'ALL', label: 'All', hindi: 'सभी', icon: LayoutGrid },
                                    { id: 'ASSIGNED', label: 'Assigned', hindi: 'सीट युक्त', icon: UserCheck },
                                    { id: 'UNASSIGNED', label: 'No Seat', hindi: 'बिना सीट', icon: Ban },
                                    { id: 'CUSTOM', label: 'Custom', hindi: 'कस्टम', icon: Zap },
                                    { id: 'TEMPORARY', label: 'Guest', hindi: 'अस्थायी', icon: UserIcon }
                                  ] as const
                                ).map(flt => {
                                  const isSelected = allocationFilter === flt.id;
                                  const IconComponent = flt.icon;
                                  return (
                                    <button 
                                        key={flt.id}
                                        type="button"
                                        onClick={() => setAllocationFilter(flt.id)} 
                                        className={`py-1.5 px-1 rounded-lg text-[9px] sm:text-[10px] font-black uppercase tracking-wider transition-all border flex flex-col items-center justify-center gap-0.5 cursor-pointer ${
                                          isSelected 
                                            ? (isDark ? 'bg-cyan-500 text-black border-cyan-400 font-black shadow-xs' : 'bg-slate-900 text-white border-slate-950 shadow-xs') 
                                            : (isDark ? 'bg-slate-900 border-slate-800 text-slate-300 hover:text-white' : 'bg-white border-slate-200 text-slate-700 hover:text-slate-950')
                                        }`}
                                    >
                                        <IconComponent className="w-3.5 h-3.5" />
                                        <span className="leading-tight">{flt.label}</span>
                                    </button>
                                  );
                                })}
                            </div>
                        </div>

                        {/* Interactive Member Cards List */}
                        <div className="space-y-1.5 max-h-[360px] overflow-y-auto pr-1">
                            {studentWithPlanStatus.slice(0, 20).map(item => {
                                const directPhoto = item.user.photoUrl ? convertGoogleDriveUrlToDirect(item.user.photoUrl) : '';
                                const validTillStr = item.activePlan?.endDate ? formatIST(item.activePlan.endDate, { dateOnly: true }) : '';
                                return (
                                <div 
                                    key={item.user.id} 
                                    onClick={() => setSelectedStudent(item.user)}
                                    className={`w-full p-2.5 sm:p-3 rounded-xl border transition-all flex items-center justify-between group cursor-pointer ${
                                      isDark 
                                        ? 'border-slate-800 bg-slate-950/90 hover:border-cyan-500/50 hover:bg-slate-900 text-white' 
                                        : 'border-slate-200 bg-white hover:border-cyan-500/50 hover:bg-cyan-50/20 text-slate-900 shadow-xs'
                                    }`}
                                >
                                    <div className="flex items-center gap-3 min-w-0">
                                        {directPhoto ? (
                                          <img
                                            src={directPhoto}
                                            alt={item.user.name}
                                            className="w-9 h-9 rounded-xl object-cover border border-slate-300 dark:border-slate-700 shrink-0"
                                            onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = 'none'; }}
                                          />
                                        ) : (
                                          <div className={`w-9 h-9 rounded-xl border flex items-center justify-center font-black text-sm shrink-0 ${
                                            isDark 
                                              ? 'bg-slate-900 border-slate-700 text-cyan-400 group-hover:bg-cyan-500 group-hover:text-black' 
                                              : 'bg-slate-100 border-slate-300 text-slate-800 group-hover:bg-slate-900 group-hover:text-white'
                                          }`}>
                                            {String(item.user.name || 'M').charAt(0).toUpperCase()}
                                          </div>
                                        )}
                                        <div className="min-w-0">
                                            <p className={`text-xs sm:text-sm font-black uppercase truncate ${
                                              isDark ? 'text-white' : 'text-slate-950'
                                            }`}>
                                              {item.user.name}
                                            </p>
                                            <div className="flex flex-wrap items-center gap-1.5 mt-1">
                                                <span className={`text-[9px] font-mono tabular-nums font-bold ${
                                                  isDark ? 'text-slate-400' : 'text-slate-600'
                                                }`}>
                                                  Mob: {item.user.phone || 'N/A'}
                                                </span>
                                                {validTillStr && (
                                                  <span className="text-[8px] font-bold tabular-nums text-cyan-700 dark:text-cyan-300 bg-cyan-500/10 border border-cyan-500/20 px-1.5 py-0.2 rounded">
                                                    Valid: {validTillStr}
                                                  </span>
                                                )}
                                                {!item.hasPlan && (
                                                  <span className="text-[8px] font-black text-red-600 bg-red-100 dark:bg-red-950/60 dark:text-red-300 border border-red-200 dark:border-red-800 px-1.5 py-0.2 rounded uppercase">
                                                    No Plan
                                                  </span>
                                                )}
                                                {item.hasSeat && (
                                                  <span className="text-[8px] font-black text-emerald-700 bg-emerald-100 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800 px-1.5 py-0.5 rounded uppercase">
                                                    सीट: #{item.currentSeat?.seatNumber} (आवंटित)
                                                  </span>
                                                )}
                                                {item.isCustom && (
                                                  <span className="text-[8px] font-black text-purple-700 bg-purple-100 dark:bg-purple-950/60 dark:text-purple-300 border border-purple-200 dark:border-purple-800 px-1.5 py-0.2 rounded uppercase">
                                                    Custom
                                                  </span>
                                                )}
                                                {item.isTemporary && (
                                                  <span className="text-[8px] font-black text-amber-700 bg-amber-100 dark:bg-amber-950/60 dark:text-amber-300 border border-amber-200 dark:border-amber-800 px-1.5 py-0.2 rounded uppercase">
                                                    Guest
                                                  </span>
                                                )}
                                            </div>
                                        </div>
                                    </div>

                                    <div className="flex items-center gap-2 shrink-0">
                                        <button 
                                            type="button"
                                            onClick={(e) => { 
                                                e.stopPropagation(); 
                                                setDetailedMember(item.user); 
                                            }}
                                            className={`p-1.5 rounded-lg border transition-all cursor-pointer ${
                                              isDark 
                                                ? 'bg-slate-900 border-slate-700 text-slate-300 hover:text-white hover:bg-slate-800' 
                                                : 'bg-slate-100 border-slate-300 text-slate-700 hover:text-slate-950 hover:bg-slate-200'
                                            }`}
                                            title="View Member Details"
                                        >
                                            <Info className="w-3.5 h-3.5" />
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => setSelectedStudent(item.user)}
                                            className={`px-3 py-1.5 rounded-lg text-white font-black text-[9.5px] uppercase tracking-wider flex items-center gap-1 shadow-xs transition-all cursor-pointer ${
                                              item.hasSeat
                                                ? 'bg-amber-600 hover:bg-amber-500'
                                                : 'bg-cyan-600 hover:bg-cyan-500'
                                            }`}
                                        >
                                            <span>{item.hasSeat ? 'Swap Seat' : 'Select'}</span>
                                            <ArrowRight className="w-3 h-3 font-black" />
                                        </button>
                                    </div>
                                </div>
                                );
                            })}

                            {studentWithPlanStatus.length > 20 && (
                                <div className={`text-[9.5px] text-center font-bold py-2 rounded-lg border border-dashed uppercase tracking-wider ${
                                  isDark ? 'bg-slate-950 text-slate-400 border-slate-800' : 'bg-slate-50 text-slate-600 border-slate-300'
                                }`}>
                                    Showing 20 of {studentWithPlanStatus.length} members. Type name in search box to narrow down.
                                </div>
                            )}

                            {studentWithPlanStatus.length === 0 && (
                                <div className="py-12 text-center flex flex-col items-center gap-2">
                                    <Ban className="w-8 h-8 text-slate-400" />
                                    <p className={`font-black uppercase tracking-wide text-xs ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                                      No members found matching your search filter
                                    </p>
                                </div>
                            )}
                        </div>
                    </div>
                </Card>
            ) : (
                /* STEP 2: MEMBER SELECTED -> PICK SEAT ON MAP */
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 sm:gap-4 animate-in slide-in-from-right-2 duration-300">
                    
                    {/* Left Sidebar: Selected Member Card & Allocation Action */}
                    <div className="lg:col-span-4 space-y-3">
                        <div className={`p-3.5 rounded-xl border relative shadow-sm ${
                          isDark ? 'bg-slate-900 border-slate-700 text-white' : 'bg-white border-slate-200 text-slate-900'
                        }`}>
                            <button 
                              onClick={() => { setSelectedStudent(null); setSelectedSeat(null); }} 
                              className={`absolute top-3 right-3 p-1 rounded-lg border transition-all cursor-pointer ${
                                isDark ? 'bg-slate-800 border-slate-700 text-slate-300 hover:text-white' : 'bg-slate-100 border-slate-300 text-slate-600 hover:text-slate-950'
                              }`}
                              title="Change selected member"
                            >
                              <X className="w-4 h-4" />
                            </button>

                            <div className="flex items-center gap-3">
                                {selectedStudent.photoUrl ? (
                                  <button
                                    type="button"
                                    onClick={() => openStudentPhotoLightbox({ photoUrl: selectedStudent.photoUrl || '', user: selectedStudent })}
                                    className="w-11 h-11 shrink-0 rounded-xl border border-cyan-500/30 overflow-hidden cursor-pointer"
                                    title="View Member Photo"
                                  >
                                    <img
                                      src={convertGoogleDriveUrlToDirect(selectedStudent.photoUrl)}
                                      alt={selectedStudent.name}
                                      className="w-full h-full object-cover"
                                    />
                                  </button>
                                ) : (
                                  <div className={`w-10 h-10 shrink-0 rounded-xl border flex items-center justify-center font-black text-base ${
                                    isDark ? 'bg-cyan-950 border-cyan-500/30 text-cyan-400' : 'bg-slate-100 border-slate-300 text-slate-900'
                                  }`}>
                                    {String(selectedStudent.name || 'M').charAt(0).toUpperCase()}
                                  </div>
                                )}
                                <div className="min-w-0 pr-8">
                                    <span className="text-[8px] font-black uppercase tracking-widest text-cyan-600 dark:text-cyan-400 block">
                                      Target Member
                                    </span>
                                    <h4 className="text-sm font-black uppercase truncate leading-tight mt-0.5">
                                      {selectedStudent.name}
                                    </h4>
                                    <p className={`text-[10px] font-bold font-mono tabular-nums ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                                      ID/Mob: {selectedStudent.phone}
                                    </p>
                                </div>
                            </div>
                        </div>

                        {/* Current Seat Banner (if already holding one) */}
                        {(() => {
                            const meta = studentWithPlanStatus.find(m => m.user.id === selectedStudent.id);
                            if (meta?.hasSeat) {
                                return (
                                    <div className={`p-3 rounded-xl border shadow-xs ${
                                      isDark ? 'bg-blue-950/30 border-blue-800 text-blue-300' : 'bg-blue-50 border-blue-200 text-blue-900'
                                    }`}>
                                        <div className="flex items-center gap-2.5">
                                            <div className="p-1.5 rounded-lg bg-blue-500/20 text-blue-500 shrink-0">
                                                <Armchair className="w-4 h-4" />
                                            </div>
                                            <div>
                                                <p className="text-[8px] font-black uppercase tracking-widest opacity-80">
                                                  Current Assigned Seat
                                                </p>
                                                <div className="flex items-center gap-2 mt-0.5">
                                                    <h5 className="text-xs sm:text-sm font-black uppercase">
                                                      Seat {meta.currentSeat?.seatNumber}
                                                    </h5>
                                                    <span className="text-[8px] font-black px-1.5 py-0.2 rounded uppercase bg-blue-500/20 text-blue-600 dark:text-blue-300">
                                                      Cabin {meta.currentSeat?.cabinId || 'General'}
                                                    </span>
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                );
                            }
                            return null;
                        })()}

                        {/* Active Plan Check & Final Confirm Action */}
                        {!selectedStudentPlanMeta?.hasPlan ? (
                            <div className={`p-4 rounded-xl border text-center space-y-3 shadow-xs ${
                              isDark ? 'bg-red-950/30 border-red-800 text-red-200' : 'bg-red-50 border-red-200 text-red-900'
                            }`}>
                                <ShieldAlert className="w-8 h-8 text-red-500 mx-auto animate-pulse" />
                                <div>
                                    <h4 className="text-xs font-black uppercase text-red-600 dark:text-red-400">
                                      Active Membership Plan Required
                                    </h4>
                                    <p className="text-[10px] font-medium mt-1 opacity-90">
                                      This member does not have an active subscription package. Please activate membership first.
                                    </p>
                                </div>
                                <button 
                                  onClick={() => setSelectedStudent(null)}
                                  className="w-full py-2 bg-red-600 hover:bg-red-700 text-white font-black uppercase text-[10px] tracking-wider rounded-lg transition-all cursor-pointer"
                                >
                                  Select Another Member
                                </button>
                            </div>
                        ) : (
                            <div className={`p-4 rounded-xl border text-center space-y-3 shadow-sm transition-all ${
                              selectedSeat 
                                ? (isDark ? 'bg-emerald-950/30 border-emerald-500 text-white ring-2 ring-emerald-500/30' : 'bg-emerald-50 border-emerald-400 text-slate-900 ring-2 ring-emerald-400/30')
                                : (isDark ? 'bg-slate-900 border-slate-800 border-dashed text-slate-400' : 'bg-slate-50 border-slate-300 border-dashed text-slate-600')
                            }`}>
                                {!selectedSeat ? (
                                    <div className="py-2 space-y-1.5">
                                        <Armchair className="w-7 h-7 mx-auto text-slate-400 animate-bounce" />
                                        <p className="text-xs font-black uppercase tracking-wide">
                                          Select a vacant seat on the map
                                        </p>
                                        <p className="text-[10px] font-medium text-slate-500">
                                          दाहिनी ओर मैप में खाली सीट पर क्लिक करें
                                        </p>
                                    </div>
                                ) : (
                                    <div className="space-y-2.5 animate-in zoom-in-95">
                                        <div className="flex items-center justify-between">
                                            <span className="text-[9px] font-black uppercase text-emerald-600 dark:text-emerald-400 tracking-wider">
                                              Selected Seat (चुनी गई सीट):
                                            </span>
                                            <button 
                                              type="button" 
                                              onClick={() => setSelectedSeat(null)}
                                              className="text-[9px] text-slate-400 hover:text-slate-600 dark:hover:text-white underline cursor-pointer"
                                            >
                                              Change
                                            </button>
                                        </div>
                                        <p className="text-3xl font-black text-emerald-600 dark:text-emerald-400 leading-none">
                                          Seat {selectedSeat.seatNumber}
                                        </p>
                                        <p className={`text-[10px] font-bold ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                                          Cabin {selectedSeat.cabinId || 'General'} • {selectedSeat.type}
                                        </p>
                                        <Button 
                                            theme={theme} 
                                            onClick={handleManualLink} 
                                            disabled={isLinking}
                                            className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black uppercase text-xs tracking-wider shadow-lg shadow-emerald-600/20 cursor-pointer"
                                        >
                                            {isLinking ? (
                                              <span className="flex items-center justify-center gap-1.5">
                                                <Loader2 className="w-4 h-4 animate-spin text-white" />
                                                Assigning Seat...
                                              </span>
                                            ) : (
                                              <span className="flex items-center justify-center gap-1.5">
                                                <ShieldCheck className="w-4 h-4" />
                                                {studentWithPlanStatus.find(m => m.user.id === selectedStudent.id)?.hasSeat ? 'Confirm Seat Swap' : 'Complete Seat Allocation'}
                                              </span>
                                            )}
                                        </Button>
                                    </div>
                                )}
                            </div>
                        )}
                    </div>
 
                    {/* Right Panel: Dynamic Vacant Seat Grid Picker */}
                    <div className="lg:col-span-8 space-y-3">
                        <div className={`p-3 sm:p-4 rounded-xl border shadow-sm ${
                          isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'
                        }`}>
                            <div className="flex flex-col sm:flex-row gap-2 items-stretch sm:items-center justify-between">
                                <div className="relative flex-1">
                                    <Search className={`absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 ${isDark ? 'text-slate-400' : 'text-slate-400'}`} />
                                    <input 
                                        type="text" 
                                        placeholder="Filter seats by number (e.g. 10, A-1)..." 
                                        className={`w-full pl-9 pr-3 h-9 rounded-lg text-xs font-bold outline-none transition-all ${
                                          isDark 
                                            ? 'bg-slate-950 border-slate-700 text-white placeholder:text-slate-500 focus:border-cyan-400' 
                                            : 'bg-slate-50 border-slate-300 text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-slate-500'
                                        }`} 
                                        value={seatSearchTerm} 
                                        onChange={e => setSeatSearchTerm(e.target.value)} 
                                    />
                                </div>
                                <div className="flex gap-1 overflow-x-auto no-scrollbar py-0.5">
                                    {(['ALL', 'STANDARD', 'PREMIUM', 'PRIVATE_CABIN'] as const).map(tp => (
                                      <button 
                                          key={tp}
                                          type="button" 
                                          onClick={() => setTypeFilter(tp)} 
                                          className={`px-2.5 py-1.5 rounded-lg text-[9px] font-black uppercase tracking-wider transition-all border shrink-0 cursor-pointer ${
                                            typeFilter === tp 
                                              ? (isDark ? 'bg-cyan-500 text-black border-cyan-400' : 'bg-slate-900 text-white border-slate-950')
                                              : (isDark ? 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white' : 'bg-slate-50 border-slate-200 text-slate-600 hover:text-slate-900')
                                          }`}
                                      >
                                          {tp === 'PRIVATE_CABIN' ? 'Cabin' : tp}
                                      </button>
                                    ))}
                                </div>
                            </div>
 
                            {/* Cabin Filter Tabs */}
                            <div className="flex items-center gap-1.5 border-t border-slate-200 dark:border-slate-800/80 pt-2 mt-2 overflow-x-auto no-scrollbar">
                                <span className={`text-[9px] font-black uppercase tracking-wider shrink-0 ${
                                  isDark ? 'text-slate-400' : 'text-slate-600'
                                }`}>
                                  Cabin (सेक्टर):
                                </span>
                                <button 
                                    type="button" 
                                    onClick={() => setCabinFilter('ALL')} 
                                    className={`px-2 py-1 rounded-md text-[8.5px] font-black uppercase tracking-wider border shrink-0 cursor-pointer transition-all ${
                                      cabinFilter === 'ALL' 
                                        ? (isDark ? 'bg-cyan-500 text-black border-cyan-400' : 'bg-slate-900 text-white border-slate-950')
                                        : (isDark ? 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white' : 'bg-slate-100 border-slate-200 text-slate-700 hover:text-slate-950')
                                    }`}
                                >
                                    All Cabins
                                </button>
                                {cabins.map(c => (
                                    <button 
                                        key={c}
                                        type="button" 
                                        onClick={() => setCabinFilter(c)} 
                                        className={`px-2 py-1 rounded-md text-[8.5px] font-black uppercase tracking-wider border shrink-0 cursor-pointer transition-all ${
                                          cabinFilter === c 
                                            ? (isDark ? 'bg-cyan-500 text-black border-cyan-400' : 'bg-slate-900 text-white border-slate-950')
                                            : (isDark ? 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white' : 'bg-slate-100 border-slate-200 text-slate-700 hover:text-slate-950')
                                        }`}
                                    >
                                        Cabin {c}
                                    </button>
                                ))}
                            </div>
                        </div>
 
                        {/* Vacant Seats Grid View */}
                        <div className={`p-3 sm:p-4 rounded-xl border shadow-sm ${
                          isDark ? 'bg-slate-900/90 border-slate-800' : 'bg-white border-slate-200'
                        }`}>
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-2 mb-2 border-b border-slate-200 dark:border-slate-800 gap-2">
                                <div className="flex items-center gap-2 flex-wrap">
                                    <span className={`text-[10px] font-black uppercase tracking-wider flex items-center gap-1.5 tabular-nums ${
                                      isDark ? 'text-emerald-400' : 'text-emerald-700'
                                    }`}>
                                        <CheckCircle className="w-3.5 h-3.5" />
                                        Available Vacant Seats ({vacantSeats.length})
                                    </span>

                                    {/* Color Indicator Legend */}
                                    <div className="flex items-center gap-2 pl-2 border-l border-slate-300 dark:border-slate-700 text-[8.5px] font-bold">
                                        <span className="flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                                            <span className="w-2 h-2 rounded-full bg-emerald-500"></span> Pure Vacant
                                        </span>
                                        <span className="flex items-center gap-1 text-amber-600 dark:text-amber-400 font-black">
                                            <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse"></span> Recent Expired (7D)
                                        </span>
                                    </div>
                                </div>

                                <div className="flex items-center gap-1 flex-wrap">
                                    {(
                                      [
                                        { id: 'ALL', label: 'All Vacant' },
                                        { id: 'PURE_VACANT', label: 'Pure Vacant Only' },
                                        { id: 'RECENT_EXPIRED', label: '7D Expired First' }
                                      ] as const
                                    ).map(vf => (
                                      <button
                                        key={vf.id}
                                        type="button"
                                        onClick={() => setVacantPickerFilter(vf.id)}
                                        className={`px-2 py-1 rounded-md text-[8.5px] font-black uppercase tracking-wider border whitespace-nowrap shrink-0 cursor-pointer transition-all ${
                                          vacantPickerFilter === vf.id
                                            ? (vf.id === 'RECENT_EXPIRED' ? 'bg-amber-500 text-slate-950 border-amber-400' : isDark ? 'bg-emerald-500 text-black border-emerald-400' : 'bg-emerald-600 text-white border-emerald-700')
                                            : (isDark ? 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white' : 'bg-slate-50 border-slate-200 text-slate-600 hover:text-slate-900')
                                        }`}
                                      >
                                        {vf.label}
                                      </button>
                                    ))}
                                </div>
                            </div>

                            <div className="grid grid-cols-3 xs:grid-cols-4 sm:grid-cols-6 md:grid-cols-8 lg:grid-cols-10 gap-2 max-h-[380px] overflow-y-auto pr-1">
                                {vacantSeats.map(s => {
                                    const isSelected = selectedSeat?.id === s.id;
                                    const expiredInfo = expiredSeatInfoMap.get(s.id) || expiredSeatInfoMap.get(s.seatNumber);
                                    const isExpiredRecent = Boolean(expiredInfo?.isExpiredInLast7Days);

                                    const tooltipText = isExpiredRecent
                                      ? `⚠️ Seat #${s.seatNumber} — Previously Occupied by: ${expiredInfo?.lastMemberName} (Expired ${expiredInfo?.daysAgoExpired === 0 ? 'Today' : `${expiredInfo?.daysAgoExpired}d ago`} on ${expiredInfo?.lastExpiredDateStr})`
                                      : `Seat #${s.seatNumber} (Vacant & Ready to Allocate)`;

                                    return (
                                        <button 
                                            type="button"
                                            key={s.id}
                                            onClick={() => setSelectedSeat(s)}
                                            title={tooltipText}
                                            className={`p-2 rounded-xl flex flex-col items-center justify-center transition-all border relative cursor-pointer group min-h-[64px] ${
                                                isSelected 
                                                    ? 'bg-emerald-600 text-white border-emerald-500 shadow-md ring-2 ring-emerald-400 scale-[1.03] z-10' 
                                                    : isExpiredRecent
                                                    ? 'bg-amber-400/20 dark:bg-amber-500/20 border-2 border-amber-500 dark:border-amber-400 text-amber-950 dark:text-amber-100 shadow-xs ring-1 ring-amber-400/50 hover:bg-amber-400/30'
                                                    : (isDark ? 'bg-slate-950 border-slate-800 text-white hover:border-cyan-400 hover:bg-slate-900' : 'bg-slate-50 border-slate-200 text-slate-900 hover:border-slate-400 hover:bg-white')
                                            }`}
                                        >
                                            {/* Expired Top Badge */}
                                            {isExpiredRecent && !isSelected && (
                                              <div className="absolute -top-1.5 -right-1 px-1 py-0.2 rounded-full bg-amber-500 text-slate-950 text-[7px] font-black uppercase font-mono shadow-xs animate-pulse">
                                                {expiredInfo?.daysAgoExpired === 0 ? 'Today' : `${expiredInfo?.daysAgoExpired}d`}
                                              </div>
                                            )}

                                            <Armchair className={`w-4 h-4 ${
                                              isSelected 
                                                ? 'text-white' 
                                                : isExpiredRecent 
                                                ? 'text-amber-600 dark:text-amber-400' 
                                                : (isDark ? 'text-slate-400 group-hover:text-cyan-400' : 'text-slate-600 group-hover:text-slate-900')
                                            }`} />
                                            
                                            <span className={`text-[10px] sm:text-xs font-black mt-0.5 leading-none ${
                                              isSelected ? 'text-white' : isExpiredRecent ? 'text-amber-900 dark:text-amber-100' : ''
                                            }`}>
                                              {s.seatNumber}
                                            </span>

                                            {/* Last Member Name / Sector sub-label */}
                                            {isExpiredRecent ? (
                                              <span 
                                                className={`text-[7px] font-black truncate max-w-[65px] px-1 rounded-sm mt-0.5 ${
                                                  isSelected ? 'text-white bg-white/20' : 'text-amber-800 dark:text-amber-300 bg-amber-500/20'
                                                }`}
                                                title={`Last occupant: ${expiredInfo?.lastMemberName}`}
                                              >
                                                {expiredInfo?.lastMemberName?.split(' ')[0] || 'Member'}
                                              </span>
                                            ) : (
                                              <span className={`text-[7.5px] font-bold uppercase mt-0.5 opacity-70 ${isSelected ? 'text-white' : ''}`}>
                                                {s.cabinId ? `C-${s.cabinId}` : 'Gen'}
                                              </span>
                                            )}
                                        </button>
                                    );
                                })}
                                {vacantSeats.length === 0 && (
                                    <div className="col-span-full py-12 text-center flex flex-col items-center gap-2">
                                        <Ban className="w-8 h-8 text-slate-400" />
                                        <p className={`font-black uppercase tracking-wide text-xs ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                                          No vacant seats match current filter criteria
                                        </p>
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>
                </div>
            )
        ) : (
            /* 4. MODE: MANAGE / LIVE GRID MAP (लाइव सीट ग्रिड) */
            <div className="space-y-3 sm:space-y-4 animate-in fade-in duration-200">
                
                {/* Search & Filter Bar */}
                <div className={`p-3 sm:p-4 rounded-xl border shadow-sm space-y-3 ${
                  isDark ? 'bg-slate-900/90 border-slate-800' : 'bg-white border-slate-200'
                }`}>
                    <div className="flex flex-col sm:flex-row gap-2">
                        <div className="relative flex-1">
                            <Search className={`absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 ${isDark ? 'text-slate-400' : 'text-slate-400'}`} />
                            <input 
                                type="text" 
                                placeholder="Search by seat number, member name, phone number, or cabin..." 
                                className={`w-full pl-9 pr-8 h-10 rounded-xl border text-xs sm:text-sm font-bold outline-none transition-all ${
                                  isDark 
                                    ? 'bg-slate-950 border-slate-700 text-white placeholder:text-slate-500 focus:border-cyan-400' 
                                    : 'bg-slate-50 border-slate-300 text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-slate-500'
                                }`} 
                                value={searchTerm} 
                                onChange={e => setSearchTerm(e.target.value)} 
                            />
                            {searchTerm && (
                                <button
                                    type="button"
                                    onClick={() => setSearchTerm('')}
                                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 dark:hover:text-white rounded-full cursor-pointer"
                                    title="Clear search"
                                >
                                    <X className="w-4 h-4 font-black" />
                                </button>
                            )}
                        </div>
                        
                        <div className="flex gap-2">
                            <button 
                                type="button"
                                onClick={onRefresh} 
                                className={`px-3 h-10 rounded-xl border transition-all flex items-center justify-center cursor-pointer ${
                                  isDark 
                                    ? 'bg-slate-950 border-slate-700 text-slate-300 hover:text-white hover:border-cyan-400' 
                                    : 'bg-slate-100 border-slate-300 text-slate-700 hover:bg-slate-200 hover:text-slate-950'
                                }`}
                                title="Refresh Seat Map"
                            >
                                <RefreshCw className="w-4 h-4" />
                            </button>
                        </div>
                    </div>

                    {/* Filter Status Chips, Cabins & View Mode Switcher */}
                    <div className="flex flex-col gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                        <div className="flex flex-col lg:flex-row gap-2 items-start lg:items-center justify-between">
                            {/* Status Filter */}
                            <div className="flex flex-wrap gap-1 items-center">
                                <span className={`text-[9.5px] font-black uppercase mr-1 ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                                  Status:
                                </span>
                                {(
                                  [
                                    { id: 'ALL', label: 'All Seats' },
                                    { id: 'ASSIGNED', label: '🟢 Occupied' },
                                    { id: 'VACANT', label: '⚪ Vacant' },
                                    { id: 'EXPIRING_SOON', label: '🟠 Expiring / Overdue' },
                                    { id: 'EXPIRED_7D', label: '🟡 Expired (7D)' },
                                    { id: 'CUSTOM', label: '🟣 Custom' }
                                  ] as const
                                ).map(st => (
                                  <button
                                    key={st.id}
                                    type="button"
                                    onClick={() => setLiveAssignFilter(st.id)}
                                    className={`px-2.5 py-1 rounded-lg text-[9px] font-black uppercase tracking-wider border whitespace-nowrap shrink-0 cursor-pointer transition-all ${
                                      liveAssignFilter === st.id
                                        ? (st.id === 'EXPIRED_7D' 
                                            ? 'bg-amber-500 text-slate-950 border-amber-400 shadow-sm font-black' 
                                            : st.id === 'EXPIRING_SOON'
                                            ? 'bg-orange-500 text-white border-orange-400 shadow-sm font-black'
                                            : isDark ? 'bg-cyan-500 text-black border-cyan-400 shadow-xs' : 'bg-slate-900 text-white border-slate-950 shadow-xs')
                                        : (isDark ? 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white' : 'bg-slate-100 border-slate-200 text-slate-700 hover:text-slate-950')
                                    }`}
                                  >
                                    {st.label}
                                  </button>
                                ))}
                            </div>

                            {/* Layout Mode Switcher */}
                            <div className={`flex items-center p-1 rounded-xl border gap-1 shrink-0 ${
                              isDark ? 'bg-slate-950 border-slate-800' : 'bg-slate-100 border-slate-200'
                            }`}>
                                {(
                                  [
                                    { id: 'MAP', label: 'Floor Map', icon: MapIcon },
                                    { id: 'CARDS', label: 'Cards', icon: LayoutGrid },
                                    { id: 'TABLE', label: 'Table', icon: Table2 }
                                  ] as const
                                ).map(vm => {
                                  const IconC = vm.icon;
                                  const active = manageViewMode === vm.id;
                                  return (
                                    <button
                                      key={vm.id}
                                      type="button"
                                      onClick={() => setManageViewMode(vm.id)}
                                      className={`px-2.5 py-1 rounded-lg text-[9.5px] font-black uppercase tracking-wider flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer transition-all ${
                                        active
                                          ? (isDark ? 'bg-cyan-500 text-black shadow-xs' : 'bg-slate-900 text-white shadow-xs')
                                          : (isDark ? 'text-slate-400 hover:text-white' : 'text-slate-600 hover:text-slate-950')
                                      }`}
                                    >
                                      <IconC className="w-3 h-3" />
                                      <span>{vm.label}</span>
                                    </button>
                                  );
                                })}
                            </div>
                        </div>

                        {/* Cabin Filter */}
                        <div className="flex flex-wrap gap-1 items-center">
                            <span className={`text-[9.5px] font-black uppercase mr-1 ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                              Cabin ({seatStats.occupancyPct}% Full):
                            </span>
                            <button
                              type="button"
                              onClick={() => setLiveCabinFilter('ALL')}
                              className={`px-2 py-1 rounded-lg text-[9px] font-black uppercase tracking-wider border whitespace-nowrap shrink-0 cursor-pointer transition-all ${
                                liveCabinFilter === 'ALL'
                                  ? (isDark ? 'bg-cyan-500 text-black border-cyan-400' : 'bg-slate-900 text-white border-slate-950')
                                  : (isDark ? 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white' : 'bg-slate-100 border-slate-200 text-slate-700 hover:text-slate-950')
                              }`}
                            >
                              All
                            </button>
                            {cabins.map(c => (
                              <button
                                key={c}
                                type="button"
                                onClick={() => setLiveCabinFilter(c)}
                                className={`px-2 py-1 rounded-lg text-[9px] font-black uppercase tracking-wider border whitespace-nowrap shrink-0 cursor-pointer transition-all ${
                                  liveCabinFilter === c
                                    ? (isDark ? 'bg-cyan-500 text-black border-cyan-400' : 'bg-slate-900 text-white border-slate-950')
                                    : (isDark ? 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white' : 'bg-slate-100 border-slate-200 text-slate-700 hover:text-slate-950')
                                }`}
                              >
                                Cabin {c}
                              </button>
                            ))}
                        </div>
                    </div>
                </div>

                {/* VIEW 1: COMPACT INTERACTIVE CABIN FLOOR MAP */}
                {manageViewMode === 'MAP' && occupiedNodes.length > 0 && (
                  <div className="space-y-3">
                    {/* Legend Bar */}
                    <div className={`px-3 py-2 rounded-xl border flex flex-wrap items-center justify-between gap-2 text-[10px] font-bold ${
                      isDark ? 'bg-slate-900/70 border-slate-800 text-slate-300' : 'bg-slate-50 border-slate-200 text-slate-700'
                    }`}>
                      <div className="flex flex-wrap items-center gap-3">
                        <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-xs bg-emerald-500 inline-block" /> Vacant</span>
                        <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-xs bg-cyan-500 inline-block" /> Occupied</span>
                        <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-xs bg-orange-500 inline-block" /> Plan Expiring/Overdue</span>
                        <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-xs bg-amber-400 inline-block" /> 7D Ex-Occupant</span>
                      </div>
                      <span className="text-[9px] uppercase tracking-wider opacity-75">Tap any seat tile for Quick Actions</span>
                    </div>

                    {cabinGroups.map(group => (
                      <div
                        key={group.cabinName}
                        className={`p-3 sm:p-4 rounded-2xl border shadow-sm space-y-2.5 ${
                          isDark ? 'bg-slate-900/90 border-slate-800' : 'bg-white border-slate-200'
                        }`}
                      >
                        {/* Cabin Header + Occupancy Progress */}
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-slate-200 dark:border-slate-800">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className={`px-2.5 py-1 rounded-lg text-xs font-black uppercase tracking-wider border ${
                              isDark ? 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30' : 'bg-slate-900 text-white border-slate-900'
                            }`}>
                              Cabin {group.cabinName}
                            </span>
                            <span className={`text-xs font-bold tabular-nums ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                              {group.occupied}/{group.total} Occupied · <span className="text-emerald-600 dark:text-emerald-400 font-black">{group.vacant} Vacant</span>
                            </span>
                            {group.expiring > 0 && (
                              <span className="px-2 py-0.5 rounded-md bg-orange-500/15 text-orange-600 dark:text-orange-300 border border-orange-500/30 text-[9px] font-black uppercase tabular-nums">
                                {group.expiring} Expiring/Due
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-2 min-w-[140px]">
                            <div className={`flex-1 h-2 rounded-full overflow-hidden ${isDark ? 'bg-slate-800' : 'bg-slate-200'}`}>
                              <div
                                className={`h-full transition-all ${group.occupancyPct >= 90 ? 'bg-cyan-500' : group.occupancyPct >= 60 ? 'bg-blue-500' : 'bg-emerald-500'}`}
                                style={{ width: `${group.occupancyPct}%` }}
                              />
                            </div>
                            <span className="text-[10px] font-mono font-black tabular-nums opacity-80">{group.occupancyPct}%</span>
                          </div>
                        </div>

                        {/* Dense Clickable Seat Tile Grid */}
                        <div className="grid grid-cols-4 xs:grid-cols-5 sm:grid-cols-8 md:grid-cols-10 lg:grid-cols-12 gap-1.5">
                          {group.nodes.map(node => {
                            const {
                              seat, cleanSeatNumber, occupant, isAssigned, isExpiringSoon,
                              isPlanOverdue, isExpiredInLast7Days, daysAgoExpired, lastExpiredOccupant
                            } = node;

                            const shortOccupant = isAssigned
                              ? String(occupant?.name || 'User').split(' ')[0]
                              : isExpiredInLast7Days
                              ? String(lastExpiredOccupant?.name || 'Ex').split(' ')[0]
                              : 'Open';

                            const tileTitle = isAssigned
                              ? `Seat ${cleanSeatNumber} • ${occupant?.name || 'Member'}${isPlanOverdue ? ' (Plan Overdue)' : isExpiringSoon ? ' (Expiring Soon)' : ''}`
                              : isExpiredInLast7Days
                              ? `Seat ${cleanSeatNumber} • Vacant (Last: ${lastExpiredOccupant?.name || 'Member'}, ${daysAgoExpired}d ago)`
                              : `Seat ${cleanSeatNumber} • Vacant`;

                            return (
                              <button
                                key={seat.id}
                                type="button"
                                title={tileTitle}
                                onClick={() => setQuickActionSeatId(seat.id)}
                                className={`relative p-1.5 rounded-xl border text-center transition-all cursor-pointer flex flex-col items-center justify-center min-h-[58px] hover:scale-[1.04] active:scale-[0.98] ${
                                  isAssigned
                                    ? isExpiringSoon
                                      ? (isDark ? 'bg-orange-950/40 border-orange-500/60 text-orange-200 hover:bg-orange-900/50' : 'bg-orange-50 border-orange-400 text-orange-950 hover:bg-orange-100')
                                      : (isDark ? 'bg-cyan-950/35 border-cyan-500/40 text-cyan-100 hover:border-cyan-400' : 'bg-blue-50 border-blue-300 text-slate-900 hover:border-blue-500')
                                    : isExpiredInLast7Days
                                    ? (isDark ? 'bg-amber-500/20 border-amber-400 text-amber-200 hover:bg-amber-500/30' : 'bg-amber-50 border-amber-400 text-amber-950 hover:bg-amber-100')
                                    : (isDark ? 'bg-emerald-950/20 border-emerald-700/50 text-emerald-300 hover:border-emerald-400' : 'bg-emerald-50 border-emerald-300 text-emerald-900 hover:bg-emerald-100')
                                }`}
                              >
                                {isAssigned && isExpiringSoon && (
                                  <span className="absolute -top-1 -right-1 px-1 rounded-full bg-orange-500 text-white text-[7px] font-black uppercase">
                                    {isPlanOverdue ? 'Due' : 'Exp'}
                                  </span>
                                )}
                                {!isAssigned && isExpiredInLast7Days && (
                                  <span className="absolute -top-1 -right-1 px-1 rounded-full bg-amber-500 text-slate-950 text-[7px] font-black uppercase tabular-nums">
                                    {daysAgoExpired}d
                                  </span>
                                )}

                                <span className="text-[11px] font-black leading-none tabular-nums">{cleanSeatNumber}</span>
                                <span className="text-[8px] font-bold truncate max-w-full mt-1 opacity-85 px-0.5">
                                  {shortOccupant}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {/* VIEW 2: ENHANCED CARDS GRID */}
                {manageViewMode === 'CARDS' && (
                  <>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
                        {occupiedNodes.slice(0, manageDisplayLimit).map((node) => {
                            const {
                              seat,
                              cleanSeatNumber,
                              occupant,
                              occupantPlan,
                              planDaysLeft,
                              isPlanOverdue,
                              isExpiringSoon,
                              isAssigned,
                              isTemporary,
                              isCustom,
                              isExpiredInLast7Days,
                              daysAgoExpired,
                              lastExpiredOccupant,
                              lastExpiredDateStr
                            } = node;

                            const occupantPhoto = occupant?.photoUrl ? convertGoogleDriveUrlToDirect(occupant.photoUrl) : '';
                            const expiryLabel = occupantPlan?.endDate ? formatIST(occupantPlan.endDate, { dateOnly: true }) : '';
                            const waTargetPhone = isAssigned ? occupant?.phone : (isExpiredInLast7Days ? lastExpiredOccupant?.phone : '');
                            const waTargetName = isAssigned ? occupant?.name : lastExpiredOccupant?.name;

                            const cardTooltip = isExpiredInLast7Days
                              ? `⚠️ Seat #${cleanSeatNumber} — Last Member: ${lastExpiredOccupant?.name || 'Member'} (Expired ${daysAgoExpired === 0 ? 'Today' : `${daysAgoExpired}d ago`} on ${lastExpiredDateStr})`
                              : isAssigned
                              ? `Seat #${cleanSeatNumber} — Occupied by ${occupant?.name || 'Member'}`
                              : `Seat #${cleanSeatNumber} — Vacant Available`;

                            return (
                            <div 
                                key={seat.id} 
                                title={cardTooltip}
                                className={`p-3.5 rounded-xl border transition-all flex flex-col justify-between min-h-[150px] shadow-sm relative ${
                                  isAssigned 
                                    ? isExpiringSoon
                                      ? (isDark ? 'bg-orange-950/20 border-orange-500/50 hover:border-orange-400' : 'bg-orange-50/60 border-orange-300 hover:border-orange-400')
                                      : (isDark ? 'bg-slate-900/90 border-slate-800 hover:border-slate-700' : 'bg-white border-slate-200 hover:border-slate-300')
                                    : isExpiredInLast7Days
                                    ? 'bg-amber-500/10 dark:bg-amber-500/15 border-2 border-amber-400 dark:border-amber-500 shadow-md ring-2 ring-amber-400/30'
                                    : (isDark ? 'bg-emerald-950/15 border-emerald-900/40 hover:border-emerald-700' : 'bg-emerald-50/40 border-emerald-200 hover:border-emerald-300')
                                }`}
                            >
                                {/* Card Header */}
                                <div>
                                    <div className="flex items-start justify-between gap-2">
                                        <div className="flex items-center gap-2.5 min-w-0">
                                            {isAssigned && occupantPhoto ? (
                                              <button
                                                type="button"
                                                onClick={() => openStudentPhotoLightbox({ photoUrl: occupant!.photoUrl || '', user: occupant, booking: occupantPlan || undefined, seat })}
                                                className="w-9 h-9 shrink-0 rounded-xl overflow-hidden border border-slate-300 dark:border-slate-700 cursor-pointer"
                                                title="Zoom Member Photo"
                                              >
                                                <img src={occupantPhoto} alt={occupant?.name} className="w-full h-full object-cover" />
                                              </button>
                                            ) : (
                                              <div className={`w-9 h-9 shrink-0 rounded-xl border flex items-center justify-center font-black text-xs ${
                                                isAssigned 
                                                  ? (isDark ? 'bg-slate-800 border-slate-700 text-cyan-400' : 'bg-slate-100 border-slate-300 text-slate-900')
                                                  : isExpiredInLast7Days
                                                  ? 'bg-amber-500 border-amber-400 text-slate-950 shadow-xs'
                                                  : (isDark ? 'bg-emerald-950 border-emerald-800 text-emerald-400' : 'bg-emerald-100 border-emerald-200 text-emerald-800')
                                              }`}>
                                                  {isAssigned ? (String(occupant?.name || 'U').charAt(0).toUpperCase()) : isExpiredInLast7Days ? '7D' : 'V'}
                                              </div>
                                            )}
                                            <div className="min-w-0">
                                                {isAssigned ? (
                                                  <>
                                                    <h4 className={`text-xs sm:text-sm font-black uppercase truncate ${
                                                      isDark ? 'text-white' : 'text-slate-950'
                                                    }`} title={occupant?.name}>
                                                        {occupant?.name || 'Assigned Member'}
                                                    </h4>
                                                    <p className={`text-[9px] font-bold font-mono tabular-nums ${
                                                      isDark ? 'text-slate-400' : 'text-slate-600'
                                                    }`}>
                                                      Mob: {occupant?.phone || 'N/A'}
                                                    </p>
                                                  </>
                                                ) : isExpiredInLast7Days ? (
                                                  <>
                                                    <div className="flex items-center gap-1">
                                                      <h4 className="text-xs sm:text-sm font-black uppercase text-amber-700 dark:text-amber-300 truncate tabular-nums">
                                                        {daysAgoExpired}d Expired
                                                      </h4>
                                                    </div>
                                                    <p className="text-[9px] font-bold text-slate-600 dark:text-slate-400 truncate">
                                                      Ex: <span className="text-slate-900 dark:text-white font-black">{lastExpiredOccupant?.name || 'Member'}</span>
                                                    </p>
                                                  </>
                                                ) : (
                                                  <>
                                                    <h4 className="text-xs sm:text-sm font-black uppercase text-emerald-600 dark:text-emerald-400">
                                                      VACANT SEAT
                                                    </h4>
                                                    <p className="text-[9px] font-bold uppercase tracking-wider text-slate-500">
                                                      Ready to allocate
                                                    </p>
                                                  </>
                                                )}
                                            </div>
                                        </div>

                                        {/* Seat Badge (Click for Quick Drawer) */}
                                        <button
                                          type="button"
                                          onClick={() => setQuickActionSeatId(seat.id)}
                                          className={`p-1.5 px-2 rounded-lg border text-center shrink-0 min-w-[50px] cursor-pointer transition-all hover:scale-105 ${
                                            isAssigned 
                                              ? (isDark ? 'bg-slate-950 border-slate-700 text-white' : 'bg-slate-50 border-slate-300 text-slate-900')
                                              : isExpiredInLast7Days
                                              ? 'bg-amber-400 border-amber-500 text-slate-950 shadow-xs font-black'
                                              : (isDark ? 'bg-emerald-950/40 border-emerald-800 text-emerald-300' : 'bg-emerald-100 border-emerald-300 text-emerald-900')
                                          }`}
                                          title="Open Quick Seat Panel"
                                        >
                                            <p className="text-[7px] font-black uppercase tracking-wider opacity-70">SEAT</p>
                                            <p className="text-xs font-black leading-none mt-0.5 tabular-nums">{cleanSeatNumber}</p>
                                        </button>
                                    </div>

                                    {/* Plan / Category Badges */}
                                    <div className="flex flex-wrap items-center gap-1.5 mt-2">
                                        <span className={`text-[8px] font-bold uppercase px-1.5 py-0.5 rounded border ${
                                          isDark ? 'bg-slate-800 border-slate-700 text-slate-300' : 'bg-slate-100 border-slate-200 text-slate-700'
                                        }`}>
                                          Cabin {seat.cabinId || 'General'}
                                        </span>
                                        {isAssigned && expiryLabel && (
                                          <span className={`text-[8px] font-black px-1.5 py-0.5 rounded border tabular-nums ${
                                            isPlanOverdue
                                              ? 'bg-red-500/15 text-red-600 dark:text-red-300 border-red-500/30'
                                              : isExpiringSoon
                                              ? 'bg-orange-500/15 text-orange-600 dark:text-orange-300 border-orange-500/30'
                                              : 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/20'
                                          }`}>
                                            {isPlanOverdue
                                              ? `Overdue (${expiryLabel})`
                                              : planDaysLeft !== null && planDaysLeft <= 3
                                              ? `Exp ${planDaysLeft === 0 ? 'Today' : `${planDaysLeft}d`} (${expiryLabel})`
                                              : `Till ${expiryLabel}`}
                                          </span>
                                        )}
                                        {isExpiredInLast7Days && (
                                          <span className="text-[8px] font-black text-amber-950 dark:text-amber-200 bg-amber-400/30 border border-amber-500/50 px-1.5 py-0.5 rounded uppercase font-mono tabular-nums">
                                            Exp: {lastExpiredDateStr}
                                          </span>
                                        )}
                                        {isTemporary && (
                                          <span className="text-[8px] font-black text-amber-600 bg-amber-100 dark:bg-amber-950/60 dark:text-amber-300 border border-amber-200 dark:border-amber-800 px-1.5 py-0.5 rounded uppercase">
                                            Guest
                                          </span>
                                        )}
                                        {isCustom && (
                                          <span className="text-[8px] font-black text-purple-600 bg-purple-100 dark:bg-purple-950/60 dark:text-purple-300 border border-purple-200 dark:border-purple-800 px-1.5 py-0.5 rounded uppercase">
                                            Custom
                                          </span>
                                        )}
                                    </div>
                                </div>

                                {/* Action Buttons Row */}
                                <div className="mt-3 pt-2.5 border-t border-slate-200 dark:border-slate-800 flex items-center gap-1">
                                    {waTargetPhone && (
                                      <button
                                        type="button"
                                        onClick={() => openWhatsAppMessage(
                                          waTargetPhone,
                                          `Namaste ${waTargetName || 'Member'} ji, Super 100 Library (Seat #${cleanSeatNumber}): ${expiryLabel ? `Aapki membership validity ${expiryLabel} tak hai.` : 'Kripya apni seat/membership status check karein.'}`
                                        )}
                                        className="p-1.5 px-2 rounded-lg bg-emerald-500/15 hover:bg-emerald-600 text-emerald-600 dark:text-emerald-400 hover:text-white border border-emerald-500/30 transition-all cursor-pointer"
                                        title="Send WhatsApp Message"
                                      >
                                        <MessageCircle className="w-3 h-3" />
                                      </button>
                                    )}
                                    {isAssigned ? (
                                      <>
                                        {occupant?.phone && (
                                          <a 
                                            href={`tel:${occupant.phone}`} 
                                            className={`p-1.5 px-2 rounded-lg border text-[9px] font-bold uppercase flex items-center justify-center gap-1 transition-all ${
                                              isDark 
                                                ? 'bg-slate-800 border-slate-700 text-slate-300 hover:text-white' 
                                                : 'bg-slate-100 border-slate-300 text-slate-700 hover:bg-slate-200'
                                            }`} 
                                            title="Call Member"
                                          >
                                              <Phone className="w-3 h-3" />
                                          </a>
                                        )}
                                        <button 
                                            type="button"
                                            onClick={() => occupant && setDetailedMember(occupant)}
                                            className={`p-1.5 px-2 rounded-lg border text-[9px] font-bold uppercase flex items-center justify-center gap-1 transition-all cursor-pointer ${
                                              isDark 
                                                ? 'bg-slate-800 border-slate-700 text-slate-300 hover:text-cyan-400' 
                                                : 'bg-slate-100 border-slate-300 text-slate-700 hover:text-slate-950'
                                            }`} 
                                            title="Member Details"
                                        >
                                            <Info className="w-3 h-3" />
                                        </button>
                                        <button 
                                            type="button"
                                            onClick={() => setDetailModalSeat(seat)}
                                            className={`p-1.5 px-2 rounded-lg border text-[9px] font-bold uppercase flex items-center justify-center gap-1 transition-all cursor-pointer ${
                                              isDark 
                                                ? 'bg-slate-800 border-slate-700 text-slate-300 hover:text-amber-400' 
                                                : 'bg-slate-100 border-slate-300 text-slate-700 hover:text-slate-950'
                                            }`} 
                                            title="Seat History"
                                        >
                                            <History className="w-3 h-3" />
                                        </button>
                                        <button 
                                            type="button"
                                            onClick={() => occupant && handleManualVacate(occupant.id, seat.seatNumber)}
                                            className="flex-1 py-1.5 px-2 rounded-lg bg-red-600 hover:bg-red-700 text-white font-black text-[9px] uppercase tracking-wider flex items-center justify-center gap-1 shadow-xs transition-all cursor-pointer whitespace-nowrap"
                                            title="Vacate Seat"
                                        >
                                            <UserMinus className="w-3 h-3" />
                                            <span>Vacate</span>
                                        </button>
                                      </>
                                    ) : (
                                      <>
                                        {isExpiredInLast7Days && lastExpiredOccupant?.phone && (
                                          <a
                                            href={`tel:${lastExpiredOccupant.phone}`}
                                            className="p-1.5 px-2 rounded-lg bg-amber-500 hover:bg-amber-600 text-slate-950 border border-amber-400 font-black text-[9px] uppercase flex items-center justify-center gap-1 shadow-xs transition-all"
                                            title={`Call previous occupant ${lastExpiredOccupant.name}`}
                                          >
                                            <Phone className="w-3 h-3" />
                                          </a>
                                        )}
                                        <button 
                                            type="button"
                                            onClick={() => {
                                                setActiveMode('ALLOCATE');
                                                setSelectedStudent(null);
                                                setSelectedSeat(seat);
                                            }}
                                            className={`flex-1 py-1.5 px-2 rounded-lg text-[9.5px] font-black uppercase tracking-wider flex items-center justify-center gap-1 transition-all cursor-pointer shadow-xs whitespace-nowrap ${
                                              isExpiredInLast7Days
                                                ? 'bg-amber-500 hover:bg-amber-400 text-slate-950 font-black ring-1 ring-amber-400'
                                                : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                                            }`}
                                        >
                                            <Armchair className="w-3 h-3" />
                                            <span>{isExpiredInLast7Days ? 'Re-Assign' : 'Assign Seat'}</span>
                                        </button>
                                        <button 
                                            type="button"
                                            onClick={() => setDetailModalSeat(seat)}
                                            className={`p-1.5 px-2 rounded-lg border text-[9px] font-bold uppercase flex items-center justify-center gap-1 transition-all cursor-pointer ${
                                              isDark 
                                                ? 'bg-slate-800 border-slate-700 text-slate-300 hover:text-white' 
                                                : 'bg-slate-100 border-slate-300 text-slate-700 hover:text-slate-950'
                                            }`} 
                                            title="View Seat History"
                                        >
                                            <History className="w-3 h-3" />
                                        </button>
                                      </>
                                    )}
                                </div>
                            </div>
                          );
                        })}
                    </div>

                    {occupiedNodes.length > manageDisplayLimit && (
                        <div className="py-4 flex flex-wrap items-center justify-center gap-2">
                            <button
                                type="button"
                                onClick={() => setManageDisplayLimit(prev => prev + 48)}
                                className="px-5 py-2.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white font-black text-xs uppercase tracking-wider transition-all shadow-md active:scale-95 cursor-pointer tabular-nums"
                            >
                                Load 48 More ({manageDisplayLimit} / {occupiedNodes.length})
                            </button>
                            <button
                                type="button"
                                onClick={() => setManageDisplayLimit(occupiedNodes.length)}
                                className={`px-4 py-2.5 rounded-xl border font-black text-xs uppercase tracking-wider transition-all cursor-pointer tabular-nums ${
                                  isDark ? 'bg-slate-900 border-slate-700 text-slate-200 hover:bg-slate-800' : 'bg-white border-slate-300 text-slate-800 hover:bg-slate-100'
                                }`}
                            >
                                Show All ({occupiedNodes.length})
                            </button>
                        </div>
                    )}
                  </>
                )}

                {/* VIEW 3: SORTABLE TABLE VIEW */}
                {manageViewMode === 'TABLE' && occupiedNodes.length > 0 && (
                  <div className={`rounded-2xl border overflow-hidden shadow-sm ${
                    isDark ? 'bg-slate-900/90 border-slate-800' : 'bg-white border-slate-200'
                  }`}>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className={`text-[10px] font-black uppercase tracking-wider border-b ${
                            isDark ? 'bg-slate-950 border-slate-800 text-slate-400' : 'bg-slate-50 border-slate-200 text-slate-600'
                          }`}>
                            {([
                              { key: 'seat', label: 'Seat #' },
                              { key: 'cabin', label: 'Cabin' },
                              { key: 'member', label: 'Occupant / Ex-Member' },
                              { key: 'expiry', label: 'Plan Validity' }
                            ] as const).map(col => (
                              <th key={col.key} className="py-2.5 px-3">
                                <button
                                  type="button"
                                  onClick={() => setTableSort(prev => ({
                                    field: col.key,
                                    order: prev.field === col.key && prev.order === 'asc' ? 'desc' : 'asc'
                                  }))}
                                  className="flex items-center gap-1 hover:text-cyan-500 cursor-pointer whitespace-nowrap"
                                >
                                  <span>{col.label}</span>
                                  <ArrowUpDown className={`w-3 h-3 ${tableSort.field === col.key ? 'text-cyan-500' : 'opacity-40'}`} />
                                </button>
                              </th>
                            ))}
                            <th className="py-2.5 px-3">Status</th>
                            <th className="py-2.5 px-3 text-right">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-xs">
                          {sortedTableNodes.slice(0, manageDisplayLimit).map(node => {
                            const {
                              seat, cleanSeatNumber, occupant, occupantPlan, planDaysLeft,
                              isPlanOverdue, isExpiringSoon, isAssigned,
                              isExpiredInLast7Days, daysAgoExpired, lastExpiredOccupant
                            } = node;
                            const phone = isAssigned ? occupant?.phone : lastExpiredOccupant?.phone;
                            const endLabel = occupantPlan?.endDate ? formatIST(occupantPlan.endDate, { dateOnly: true }) : '';
                            return (
                              <tr key={seat.id} className={isDark ? 'hover:bg-slate-800/40' : 'hover:bg-slate-50'}>
                                <td className="py-2.5 px-3 font-black tabular-nums whitespace-nowrap">
                                  <button
                                    type="button"
                                    onClick={() => setQuickActionSeatId(seat.id)}
                                    className="text-cyan-600 dark:text-cyan-400 hover:underline cursor-pointer"
                                  >
                                    #{cleanSeatNumber}
                                  </button>
                                </td>
                                <td className="py-2.5 px-3 text-[11px] font-bold whitespace-nowrap">
                                  Cabin {seat.cabinId || 'Gen'}
                                </td>
                                <td className="py-2.5 px-3">
                                  {isAssigned ? (
                                    <div>
                                      <p className="font-black uppercase text-[11px]">{occupant?.name || 'Member'}</p>
                                      <p className="text-[10px] font-mono tabular-nums opacity-70">{occupant?.phone || 'N/A'}</p>
                                    </div>
                                  ) : isExpiredInLast7Days ? (
                                    <div>
                                      <p className="font-bold text-amber-600 dark:text-amber-300 text-[11px]">
                                        Ex: {lastExpiredOccupant?.name || 'Member'}
                                      </p>
                                      <p className="text-[10px] font-mono tabular-nums opacity-70">{daysAgoExpired}d ago expired</p>
                                    </div>
                                  ) : (
                                    <span className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400 uppercase">Vacant</span>
                                  )}
                                </td>
                                <td className="py-2.5 px-3 font-mono text-[11px] tabular-nums whitespace-nowrap">
                                  {isAssigned ? (
                                    endLabel ? (
                                      <span className={isPlanOverdue ? 'text-red-500 font-black' : isExpiringSoon ? 'text-orange-500 font-black' : ''}>
                                        {endLabel} ({planDaysLeft !== null ? (planDaysLeft < 0 ? `${Math.abs(planDaysLeft)}d overdue` : `${planDaysLeft}d left`) : ''})
                                      </span>
                                    ) : (
                                      <span className="text-red-500 font-bold">No Active Plan</span>
                                    )
                                  ) : '—'}
                                </td>
                                <td className="py-2.5 px-3 whitespace-nowrap">
                                  <div className="flex items-center gap-1">
                                    <span className={`px-2 py-0.5 rounded text-[9px] font-black uppercase ${
                                      isAssigned
                                        ? isExpiringSoon ? 'bg-orange-500/15 text-orange-500' : 'bg-cyan-500/15 text-cyan-500'
                                        : isExpiredInLast7Days ? 'bg-amber-500/20 text-amber-600 dark:text-amber-300' : 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                                    }`}>
                                      {isAssigned ? (isPlanOverdue ? 'Overdue' : isExpiringSoon ? 'Expiring' : 'Occupied') : isExpiredInLast7Days ? '7D Vacant' : 'Vacant'}
                                    </span>
                                  </div>
                                </td>
                                <td className="py-2.5 px-3 text-right whitespace-nowrap">
                                  <div className="inline-flex items-center gap-1">
                                    {phone && (
                                      <button
                                        type="button"
                                        onClick={() => openWhatsAppMessage(phone, `Namaste ${(occupant?.name || lastExpiredOccupant?.name || 'Member')}, Super 100 Library (Seat #${cleanSeatNumber}).`)}
                                        className="p-1.5 rounded-lg bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-600 hover:text-white cursor-pointer"
                                        title="WhatsApp"
                                      >
                                        <MessageCircle className="w-3.5 h-3.5" />
                                      </button>
                                    )}
                                    <button
                                      type="button"
                                      onClick={() => setQuickActionSeatId(seat.id)}
                                      className="px-2 py-1 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-[9px] font-black uppercase cursor-pointer"
                                    >
                                      Manage
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {occupiedNodes.length === 0 && (
                    <div className="py-16 text-center flex flex-col items-center gap-2">
                        <Ban className="w-10 h-10 text-slate-400 animate-pulse" />
                        <p className={`font-black uppercase tracking-wider text-xs ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                          No seats match your search or filter criteria
                        </p>
                    </div>
                )}
            </div>
        )}

        {/* 5. MEMBER DETAILS MODAL */}
        {detailedMember && (() => {
            const memberBookings = bookings.filter(b => b.userId === detailedMember.id)
                .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
            
            const currentLinkedSeat = seats.find(s => s.currentUserId === detailedMember.id || s.seattemporaryuserid === detailedMember.id);
            
            return (
                <div className="fixed inset-0 bg-black/80 backdrop-blur-md z-[120] flex items-center justify-center p-3 sm:p-6 animate-in fade-in duration-200 overflow-y-auto">
                    <div className={`w-full max-w-2xl rounded-2xl sm:rounded-3xl overflow-hidden border flex flex-col max-h-[90vh] my-auto shadow-2xl ${
                      isDark ? 'border-slate-800 bg-slate-900 text-white' : 'border-slate-200 bg-white text-slate-900'
                    }`}>
                        {/* Header */}
                        <div className={`p-4 sm:p-5 flex justify-between items-center border-b ${
                          isDark ? 'bg-slate-950 border-slate-800 text-white' : 'bg-slate-900 border-slate-800 text-white'
                        }`}>
                            <div className="flex items-center gap-3">
                                <div className="w-11 h-11 rounded-xl bg-cyan-600 text-white flex items-center justify-center font-black text-lg shrink-0">
                                    {String(detailedMember.name || 'M').charAt(0).toUpperCase()}
                                </div>
                                <div>
                                    <h4 className="text-base sm:text-lg font-black tracking-tight leading-tight">{detailedMember.name}</h4>
                                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-300 mt-0.5">
                                      {detailedMember.role} • Mob: {detailedMember.phone || 'N/A'}
                                    </p>
                                </div>
                            </div>
                            <button 
                                type="button"
                                onClick={() => setDetailedMember(null)}
                                className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white transition-all cursor-pointer"
                            >
                                <X className="w-5 h-5 font-black" />
                            </button>
                        </div>
                        
                        {/* Body */}
                        <div className="flex-1 p-4 sm:p-6 space-y-4 overflow-y-auto">
                            {/* Member Status & Seat info */}
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <div className={`p-3.5 rounded-xl border ${
                                  isDark ? 'border-slate-800 bg-slate-950' : 'border-slate-200 bg-slate-50'
                                }`}>
                                    <p className="text-[9px] font-black uppercase tracking-wider text-slate-500">Member Status</p>
                                    <div className="flex items-center gap-2 mt-1">
                                        <span className={`w-2.5 h-2.5 rounded-full ${detailedMember.status === 'ACTIVE' ? 'bg-emerald-500' : 'bg-amber-500'}`}></span>
                                        <span className="text-xs font-black uppercase">{detailedMember.status}</span>
                                    </div>
                                    <p className="text-[10px] text-slate-500 mt-2 font-mono">
                                      Joined: {detailedMember.joinedDate ? new Date(detailedMember.joinedDate).toLocaleDateString() : 'N/A'}
                                    </p>
                                </div>
                                
                                <div className={`p-3.5 rounded-xl border ${
                                  isDark ? 'border-slate-800 bg-slate-950' : 'border-slate-200 bg-slate-50'
                                }`}>
                                    <p className="text-[9px] font-black uppercase tracking-wider text-slate-500">Assigned Seat</p>
                                    {currentLinkedSeat ? (
                                        <div className="flex justify-between items-center mt-1">
                                            <div>
                                                <span className="text-sm font-black block leading-none text-emerald-600 dark:text-emerald-400">
                                                  Seat {currentLinkedSeat.seatNumber}
                                                </span>
                                                <span className="text-[9px] uppercase text-slate-500 block mt-1">
                                                  Cabin {currentLinkedSeat.cabinId || 'General'}
                                                </span>
                                            </div>
                                            <button 
                                                type="button"
                                                onClick={() => {
                                                    setDetailedMember(null);
                                                    handleManualVacate(detailedMember.id, currentLinkedSeat.seatNumber);
                                                }}
                                                className="px-2.5 py-1 bg-red-600 text-white font-black text-[9px] uppercase tracking-wider rounded-lg transition-all cursor-pointer"
                                            >
                                                Vacate
                                            </button>
                                        </div>
                                    ) : (
                                        <div className="mt-1">
                                            <span className="text-xs font-bold text-slate-400 block uppercase">No Seat Assigned</span>
                                            <button 
                                                type="button"
                                                onClick={() => {
                                                    setDetailedMember(null);
                                                    setSelectedStudent(detailedMember);
                                                    setActiveMode('ALLOCATE');
                                                }}
                                                className="text-[10px] font-black uppercase text-cyan-600 dark:text-cyan-400 hover:underline mt-1.5 block cursor-pointer"
                                            >
                                                Assign a study seat →
                                            </button>
                                        </div>
                                    )}
                                </div>
                            </div>
                            
                            {/* Membership History */}
                            <div className="space-y-2">
                                <div className="flex items-center gap-1.5">
                                    <CreditCard className="w-4 h-4 text-slate-400" />
                                    <h4 className="text-xs font-black uppercase tracking-wider">Subscription & Booking Records</h4>
                                </div>
                                
                                <div className="space-y-2 max-h-[220px] overflow-y-auto pr-1">
                                    {memberBookings.length > 0 ? memberBookings.map((bk) => {
                                        const now = new Date();
                                        const expired = new Date(bk.endDate) < now;
                                        return (
                                            <div key={bk.id} className={`p-3 rounded-xl border space-y-2 text-xs ${
                                              isDark ? 'border-slate-800 bg-slate-950' : 'border-slate-200 bg-slate-50'
                                            }`}>
                                                <div className="flex justify-between items-start">
                                                    <div>
                                                        <span className="font-black uppercase text-[10.5px] block text-cyan-600 dark:text-cyan-400">
                                                            {bk.bookingType} ACCESS (Seat {seats.find(s => s.id === bk.seatId)?.seatNumber || bk.seatId || 'N/A'})
                                                        </span>
                                                        <span className="text-[9.5px] text-slate-500 uppercase tracking-wide block mt-0.5">
                                                            Receipt #{bk.receiptNo || 'N/A'} • Book: {bk.receiptBookName || 'N/A'}
                                                        </span>
                                                    </div>
                                                    <span className={`px-2 py-0.5 rounded text-[8px] font-black uppercase ${
                                                        expired ? 'bg-red-500/10 text-red-500 border border-red-500/20' : 
                                                        bk.status === 'APPROVED' ? 'bg-emerald-500/10 text-emerald-600 border border-emerald-500/20' : 'bg-amber-500/10 text-amber-600 border border-amber-500/20'
                                                    }`}>
                                                        {expired ? 'EXPIRED' : bk.status}
                                                    </span>
                                                </div>
                                                <div className="grid grid-cols-2 gap-2 text-[10px] pb-1.5 border-b border-dashed border-slate-200 dark:border-slate-800 text-slate-500">
                                                    <div>
                                                        <span className="opacity-70 uppercase tracking-wider block text-[7.5px]">START DATE</span>
                                                        <span className="font-bold text-slate-700 dark:text-slate-300 uppercase">{bk.startDate?.split('T')[0]}</span>
                                                    </div>
                                                    <div>
                                                        <span className="opacity-70 uppercase tracking-wider block text-[7.5px]">EXPIRY DATE</span>
                                                        <span className="font-bold text-slate-700 dark:text-slate-300 uppercase">{bk.endDate?.split('T')[0]}</span>
                                                    </div>
                                                </div>
                                                <div className="flex justify-between items-center pt-0.5 text-[10.5px]">
                                                    <span className="text-slate-500 dark:text-slate-400">Paid: <b className="font-black text-cyan-600 dark:text-cyan-400">₹{bk.amount}</b> via {bk.paymentMode || 'N/A'}</span>
                                                    <span className="text-[9px] text-slate-500 uppercase">Officer: {bk.approvedBy || 'N/A'}</span>
                                                </div>
                                            </div>
                                        );
                                    }) : (
                                        <div className="p-6 text-center text-xs font-bold uppercase text-slate-400 border border-dashed border-slate-200 dark:border-slate-800 rounded-xl">
                                          No prior subscription records found
                                        </div>
                                    )}
                                </div>
                            </div>
                        </div>

                        {/* Footer */}
                        <div className={`p-3.5 sm:p-4 border-t flex gap-2 ${
                          isDark ? 'border-slate-800 bg-slate-950' : 'border-slate-200 bg-slate-100'
                        }`}>
                            <button 
                                type="button"
                                onClick={() => {
                                    setDetailedMember(null);
                                    setSelectedStudent(detailedMember);
                                    setActiveMode('ALLOCATE');
                                }}
                                className="flex-1 py-2.5 rounded-xl bg-cyan-600 hover:bg-cyan-700 text-white font-black uppercase text-[10px] tracking-wider transition-all cursor-pointer"
                            >
                                Assign / Rotate Seat
                            </button>
                            <button 
                                type="button"
                                onClick={() => setDetailedMember(null)}
                                className={`px-5 py-2.5 rounded-xl font-black uppercase text-[10px] border transition-all cursor-pointer ${
                                  isDark ? 'bg-slate-900 border-slate-700 text-white hover:bg-slate-800' : 'bg-white border-slate-300 text-slate-800 hover:bg-slate-200'
                                }`}
                            >
                                Close
                            </button>
                        </div>
                    </div>
                </div>
            );
        })()}

        {/* 6. QR BARCODE SCANNER MODAL */}
        {isScannerOpen && (
            <div className="fixed inset-0 bg-black/90 backdrop-blur-md z-[150] flex items-center justify-center p-4 animate-in fade-in duration-200">
                <div className="w-full max-w-md space-y-4">
                    <div className="flex justify-between items-center text-white">
                        <div className="flex items-center gap-2.5">
                            <Camera className="w-6 h-6 text-cyan-400 animate-pulse" />
                            <h3 className="font-black text-base uppercase tracking-wider">Member QR Card Scanner</h3>
                        </div>
                        <button 
                          onClick={stopScanner} 
                          className="p-2 bg-neutral-900 border border-neutral-700 hover:bg-neutral-800 text-white rounded-full transition-all cursor-pointer"
                        >
                          <X className="w-5 h-5" />
                        </button>
                    </div>
                    
                    <div className="relative aspect-square w-full rounded-3xl overflow-hidden border-2 border-cyan-500/40 bg-neutral-950 flex items-center justify-center shadow-2xl">
                        <div id={scannerContainerId} className="w-full h-full"></div>
                        {isCameraLoading && (
                            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 text-white bg-black/80 backdrop-blur-md">
                                <Loader2 className="w-8 h-8 animate-spin text-cyan-400" />
                                <p className="text-[10px] font-black uppercase tracking-widest text-cyan-400">Starting Camera Stream...</p>
                            </div>
                        )}
                    </div>
                </div>
            </div>
        )}

        {/* 7. SEAT DETAIL MODAL */}
        {detailModalSeat && (
            <SeatDetailModal
                isOpen={!!detailModalSeat}
                onClose={() => setDetailModalSeat(null)}
                seat={detailModalSeat}
                users={users}
                bookings={bookings}
                theme={theme}
                onBook={() => {
                    setActiveMode('ALLOCATE');
                    setSelectedSeat(detailModalSeat);
                    setDetailModalSeat(null);
                }}
            />
        )}

        {/* 8. QUICK SEAT ACTION DRAWER / MODAL */}
        {quickActionNode && (() => {
            const {
              seat, cleanSeatNumber, occupant, occupantPlan, planDaysLeft,
              isPlanOverdue, isExpiringSoon, isAssigned,
              isExpiredInLast7Days, daysAgoExpired, lastExpiredOccupant, lastExpiredDateStr
            } = quickActionNode;
            const targetUser = isAssigned ? occupant : lastExpiredOccupant;
            const targetPhoto = targetUser?.photoUrl ? convertGoogleDriveUrlToDirect(targetUser.photoUrl) : '';
            const expiryText = occupantPlan?.endDate ? formatIST(occupantPlan.endDate, { dateOnly: true }) : '';

            return (
              <div
                className="fixed inset-0 z-[130] bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5 animate-in fade-in duration-150"
                onClick={() => setQuickActionSeatId(null)}
              >
                <div
                  className={`w-full max-w-md rounded-2xl border shadow-2xl overflow-hidden ${
                    isDark ? 'bg-slate-900 border-slate-700 text-white' : 'bg-white border-slate-200 text-slate-900'
                  }`}
                  onClick={e => e.stopPropagation()}
                >
                  <div className={`px-4 py-3.5 border-b flex items-center justify-between ${
                    isDark ? 'bg-slate-950 border-slate-800' : 'bg-slate-900 text-white border-slate-800'
                  }`}>
                    <div className="flex items-center gap-2.5">
                      <div className="w-9 h-9 rounded-xl bg-cyan-500/20 border border-cyan-400/40 text-cyan-300 flex items-center justify-center font-black">
                        <Armchair className="w-5 h-5" />
                      </div>
                      <div>
                        <h4 className="text-sm font-black uppercase tracking-tight text-white">
                          Seat #{cleanSeatNumber} • Cabin {seat.cabinId || 'General'}
                        </h4>
                        <p className="text-[10px] font-bold text-slate-300">
                          {isAssigned ? 'Occupied Desk' : isExpiredInLast7Days ? `Vacant (${daysAgoExpired}d ago expired)` : 'Vacant Desk'} • {seat.type}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setQuickActionSeatId(null)}
                      className="p-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="p-4 space-y-3.5">
                    {targetUser ? (
                      <div className={`p-3 rounded-xl border flex items-center gap-3 ${
                        isDark ? 'bg-slate-950/80 border-slate-800' : 'bg-slate-50 border-slate-200'
                      }`}>
                        {targetPhoto ? (
                          <button
                            type="button"
                            onClick={() => openStudentPhotoLightbox({ photoUrl: targetUser.photoUrl || '', user: targetUser, booking: occupantPlan || undefined, seat })}
                            className="w-12 h-12 rounded-xl overflow-hidden border border-slate-300 dark:border-slate-700 shrink-0 cursor-pointer"
                          >
                            <img src={targetPhoto} alt={targetUser.name} className="w-full h-full object-cover" />
                          </button>
                        ) : (
                          <div className="w-12 h-12 rounded-xl bg-cyan-500/15 text-cyan-500 border border-cyan-500/30 flex items-center justify-center font-black text-lg shrink-0">
                            {String(targetUser.name || 'M').charAt(0).toUpperCase()}
                          </div>
                        )}
                        <div className="min-w-0 flex-1">
                          <span className="text-[9px] font-black uppercase tracking-wider text-cyan-600 dark:text-cyan-400 block">
                            {isAssigned ? 'Current Occupant' : 'Last Member (7D Expired)'}
                          </span>
                          <p className="text-sm font-black uppercase truncate">{targetUser.name}</p>
                          <p className="text-[11px] font-mono tabular-nums opacity-75">Mob: {targetUser.phone || 'N/A'}</p>
                          {isAssigned && (
                            <p className={`text-[10px] font-bold mt-0.5 tabular-nums ${
                              isPlanOverdue ? 'text-red-500' : isExpiringSoon ? 'text-orange-500' : 'text-emerald-600 dark:text-emerald-400'
                            }`}>
                              {expiryText
                                ? `Valid till ${expiryText} (${planDaysLeft !== null ? (planDaysLeft < 0 ? `${Math.abs(planDaysLeft)}d overdue` : `${planDaysLeft}d left`) : ''})`
                                : 'No active plan'}
                            </p>
                          )}
                          {!isAssigned && isExpiredInLast7Days && (
                            <p className="text-[10px] font-bold text-amber-600 dark:text-amber-400 mt-0.5 tabular-nums">
                              Expired on {lastExpiredDateStr} ({daysAgoExpired}d ago)
                            </p>
                          )}
                        </div>
                      </div>
                    ) : (
                      <div className={`p-3 rounded-xl border text-center ${
                        isDark ? 'bg-emerald-950/20 border-emerald-800/50 text-emerald-300' : 'bg-emerald-50 border-emerald-200 text-emerald-900'
                      }`}>
                        <p className="text-xs font-black uppercase">Seat is Vacant & Ready to Allocate</p>
                      </div>
                    )}

                    {/* Action Grid */}
                    <div className="grid grid-cols-2 gap-2">
                      {targetUser?.phone && (
                        <a
                          href={`tel:${targetUser.phone}`}
                          className={`py-2.5 px-3 rounded-xl border font-black text-xs uppercase tracking-wider flex items-center justify-center gap-1.5 ${
                            isDark ? 'bg-slate-800 border-slate-700 text-white hover:bg-slate-700' : 'bg-slate-100 border-slate-300 text-slate-900 hover:bg-slate-200'
                          }`}
                        >
                          <Phone className="w-3.5 h-3.5 text-sky-500" />
                          <span>Call</span>
                        </a>
                      )}
                      {targetUser?.phone && (
                        <button
                          type="button"
                          onClick={() => openWhatsAppMessage(
                            targetUser.phone,
                            `Namaste ${targetUser.name} ji, Super 100 Library (Seat #${cleanSeatNumber}): ${expiryText ? `Aapki membership validity ${expiryText} tak hai.` : 'Kripya apni seat/membership status check karein.'}`
                          )}
                          className="py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs uppercase tracking-wider flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          <span>WhatsApp</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setQuickActionSeatId(null);
                          setDetailModalSeat(seat);
                        }}
                        className={`col-span-2 py-2.5 px-3 rounded-xl border font-black text-xs uppercase tracking-wider flex items-center justify-center gap-1.5 cursor-pointer ${
                          isDark ? 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700' : 'bg-slate-100 border-slate-300 text-slate-800 hover:bg-slate-200'
                        }`}
                      >
                        <History className="w-3.5 h-3.5 text-amber-500" />
                        <span>Seat History</span>
                      </button>

                      {isAssigned && occupant ? (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              setQuickActionSeatId(null);
                              setSelectedStudent(occupant);
                              setSelectedSeat(null);
                              setActiveMode('ALLOCATE');
                            }}
                            className="py-2.5 px-3 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white font-black text-xs uppercase tracking-wider flex items-center justify-center gap-1.5 cursor-pointer"
                          >
                            <ArrowLeftRight className="w-3.5 h-3.5" />
                            <span>Swap Seat</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setQuickActionSeatId(null);
                              handleManualVacate(occupant.id, seat.seatNumber);
                            }}
                            className="py-2.5 px-3 rounded-xl bg-red-600 hover:bg-red-700 text-white font-black text-xs uppercase tracking-wider flex items-center justify-center gap-1.5 cursor-pointer"
                          >
                            <UserMinus className="w-3.5 h-3.5" />
                            <span>Vacate Seat</span>
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setQuickActionSeatId(null);
                            setSelectedStudent(null);
                            setSelectedSeat(seat);
                            setActiveMode('ALLOCATE');
                          }}
                          className="col-span-2 py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs uppercase tracking-wider flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <Armchair className="w-4 h-4" />
                          <span>Allocate This Seat</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
        })()}
    </div>
  );
};

export default SeatSelectSection;
