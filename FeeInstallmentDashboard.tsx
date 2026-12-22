import React, { useState, useMemo, useEffect, useDeferredValue } from 'react';
import { 
  Coins, Search, Filter, Calendar, CreditCard, CheckCircle2, 
  AlertCircle, Clock, ChevronRight, FileSpreadsheet, ArrowUpDown, 
  Send, PlusCircle, RefreshCw, UserCheck, ShieldCheck, History,
  TrendingUp, DollarSign, Wallet, Phone, MessageCircle, AlertTriangle,
  ChevronDown, ChevronUp, Layers, Check, X, Loader2, Trash2,
  Building2, User as UserIcon, RotateCcw, FileText, Eye, UserRound,
  Printer, Ban, Sparkles, Receipt
} from 'lucide-react';
import { Booking, User, Seat, PaymentMode, FeeInstallmentItem, Role } from './types';
import { AppTheme, Card, Button } from './UI';
import { MockDb } from './services/mockDb';
import { exportFeeInstallmentsExcel } from './src/utils/spreadsheetExportHelper';
import { formatCleanSeatNumber } from './src/utils/seatHelper';
import { InstallmentPaymentHistoryView } from './src/components/InstallmentPaymentHistoryView';
import { DeleteInstallmentConfirmModal, DeleteInstallmentModalData } from './src/components/DeleteInstallmentConfirmModal';
import { FeeInstallmentReportModal } from './src/components/FeeInstallmentReportModal';
import { InstallmentWhatsAppDispatchModal } from './src/components/InstallmentWhatsAppDispatchModal';
import { InstallmentDetailModal } from './src/components/InstallmentDetailModal';
import { openStudentPhotoLightbox } from './src/components/StudentPhotoLightboxModal';
import { convertGoogleDriveUrlToDirect } from './src/utils/studentPhotoHelper';
import { useIncrementalBatchList } from './src/hooks/useIncrementalBatchList';
import { LoadNextBatchBar } from './src/components/LoadNextBatchBar';
import {
  getBookingTotalFee,
  getBookingPaidAmount,
  getBookingDueAmount,
  getBookingInstallmentBreakdown,
  getBookingInstallmentsList,
  isBookingCancelledOrRejected,
  normalizePhone10,
  getTodayISTStr,
  toISTDateStr
} from './src/utils/bookingHelper';

interface FeeInstallmentDashboardProps {
  bookings: Booking[];
  users: User[];
  seats: Seat[];
  theme: AppTheme;
  currentUser: User;
  onRefresh: () => Promise<void> | void;
  setActiveTab?: (tab: string) => void;
}

export const FeeInstallmentDashboard: React.FC<FeeInstallmentDashboardProps> = ({
  bookings,
  users,
  seats,
  theme,
  currentUser,
  onRefresh,
  setActiveTab
}) => {
  const isLuxury = theme === 'LUXURY';
  const isRoyal = theme === 'ROYAL';
  const isDark = theme === 'DARK' || isLuxury || isRoyal;

  // Search & Filters with localStorage persistence
  const [activeSubTab, setActiveSubTab] = useState<'ACCOUNTS' | 'PAYMENT_HISTORY' | 'CANCELLED'>(() => {
    try {
      const v = localStorage.getItem('fee_inst_active_subtab');
      if (v === 'ACCOUNTS' || v === 'PAYMENT_HISTORY' || v === 'CANCELLED') return v;
      return 'ACCOUNTS';
    } catch {
      return 'ACCOUNTS';
    }
  });

  const [managerFilter, setManagerFilter] = useState<string>(() => {
    try {
      return localStorage.getItem('fee_inst_filter_manager') || 'ALL';
    } catch {
      return 'ALL';
    }
  });

  const [cabinFilter, setCabinFilter] = useState<string>(() => {
    try {
      return localStorage.getItem('fee_inst_filter_cabin') || 'ALL';
    } catch {
      return 'ALL';
    }
  });

  const [statusFilter, setStatusFilter] = useState<'ALL' | 'DUE' | 'PAID' | 'OVERDUE'>(() => {
    try {
      return (localStorage.getItem('fee_inst_filter_status') as any) || 'ALL';
    } catch {
      return 'ALL';
    }
  });

  const [dateRangeFilter, setDateRangeFilter] = useState<'ALL' | 'TODAY' | 'WEEK' | 'MONTH'>(() => {
    try {
      return (localStorage.getItem('fee_inst_filter_daterange') as any) || 'ALL';
    } catch {
      return 'ALL';
    }
  });

  const [preSelectedHistoryMemberId, setPreSelectedHistoryMemberId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const deferredSearchQuery = useDeferredValue(searchQuery);
  const [expandedHistoryBookingId, setExpandedHistoryBookingId] = useState<string | null>(null);
  const [showReportModal, setShowReportModal] = useState(false);

  // WhatsApp Dispatch Modal & Detail Modal State
  const [whatsAppModalData, setWhatsAppModalData] = useState<{
    booking: Booking;
    user?: User;
    seat?: Seat;
    mode: 'AUTO' | 'COMPLETED' | 'DUE_REMINDER' | 'SINGLE_INSTALLMENT';
    installment?: FeeInstallmentItem;
  } | null>(null);

  const [selectedInstallmentDetail, setSelectedInstallmentDetail] = useState<{
    installment: FeeInstallmentItem;
    booking: Booking;
    user?: User;
    seat?: Seat;
    index: number;
    totalCount: number;
  } | null>(null);

  // Check if currentUser is a regular Member (Role.USER)
  const isMember = currentUser?.role === Role.USER;

  // Persist filter selections to localStorage
  useEffect(() => {
    try {
      localStorage.setItem('fee_inst_active_subtab', activeSubTab);
    } catch (e) {}
  }, [activeSubTab]);

  useEffect(() => {
    try {
      localStorage.setItem('fee_inst_filter_manager', managerFilter);
    } catch (e) {}
  }, [managerFilter]);

  useEffect(() => {
    try {
      localStorage.setItem('fee_inst_filter_cabin', cabinFilter);
    } catch (e) {}
  }, [cabinFilter]);

  useEffect(() => {
    try {
      localStorage.setItem('fee_inst_filter_status', statusFilter);
    } catch (e) {}
  }, [statusFilter]);

  useEffect(() => {
    try {
      localStorage.setItem('fee_inst_filter_daterange', dateRangeFilter);
    } catch (e) {}
  }, [dateRangeFilter]);

  const [installmentCardStyle, setInstallmentCardStyle] = useState<'STANDARD' | 'BIG_PHOTO' | 'TABLE' | 'CYCLES'>(() => {
    try {
      const saved = localStorage.getItem('s100_installment_card_style_v1');
      if (saved === 'STANDARD' || saved === 'BIG_PHOTO' || saved === 'TABLE' || saved === 'CYCLES') return saved;
    } catch {}
    return 'BIG_PHOTO';
  });

  const [sortBy, setSortBy] = useState<'OVERDUE_FIRST' | 'DUE_DESC' | 'NEXT_DUE_ASC' | 'NAME_ASC' | 'SEAT_ASC'>(() => {
    try {
      const saved = localStorage.getItem('s100_installment_sort_by_v1');
      if (saved === 'OVERDUE_FIRST' || saved === 'DUE_DESC' || saved === 'NEXT_DUE_ASC' || saved === 'NAME_ASC' || saved === 'SEAT_ASC') {
        return saved;
      }
    } catch {}
    return 'OVERDUE_FIRST';
  });

  useEffect(() => {
    try {
      localStorage.setItem('s100_installment_card_style_v1', installmentCardStyle);
    } catch {}
  }, [installmentCardStyle]);

  useEffect(() => {
    try {
      localStorage.setItem('s100_installment_sort_by_v1', sortBy);
    } catch {}
  }, [sortBy]);

  // Payment Modal State
  const [payingBooking, setPayingBooking] = useState<Booking | null>(null);
  const [payAmount, setPayAmount] = useState<number>(0);
  const [payMode, setPayMode] = useState<PaymentMode>('CASH');
  const [cashPortion, setCashPortion] = useState<number>(0);
  const [onlinePortion, setOnlinePortion] = useState<number>(0);
  const [nextDueDate, setNextDueDate] = useState<string>('');
  const [payReceiptNo, setPayReceiptNo] = useState<string>('');
  const [notes, setNotes] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [toastMessage, setToastMessage] = useState<{ type: 'SUCCESS' | 'ERROR'; text: string } | null>(null);

  // Styling helpers
  const cardBg = isLuxury
    ? 'bg-neutral-900 border-amber-500/20 text-white'
    : isRoyal
      ? 'bg-[#051129] border-[#D4AF37]/30 text-[#F5F5DC]'
      : isDark
        ? 'bg-zinc-900 border-zinc-800 text-white'
        : 'bg-white border-slate-200 text-slate-900 shadow-sm';

  const inputBg = isLuxury
    ? 'bg-neutral-800 border-neutral-700 text-white focus:border-amber-500'
    : isRoyal
      ? 'bg-[#0a1b3d] border-[#1e335e] text-white focus:border-[#D4AF37]'
      : isDark
        ? 'bg-zinc-800 border-zinc-700 text-white focus:border-brand-500'
        : 'bg-slate-50 border-slate-300 text-slate-900 focus:border-brand-500';

  const textColor = isDark ? (isRoyal ? 'text-[#F5F5DC]' : isLuxury ? 'text-amber-100' : 'text-white') : 'text-slate-900';
  const subTextColor = isDark ? 'text-slate-400' : 'text-slate-600';

  // Helper date calculations (IST-aware)
  const todayStr = getTodayISTStr();

  // Helper check: whether booking belongs to an installment plan
  const isInstallmentPlanBooking = (b: Booking) => {
    const hasFlag = Boolean(b.hasInstallments);
    const hasDue = Number(b.dueAmount || 0) > 0;
    const hasItems = Array.isArray(b.installments) && b.installments.length > 0;
    return hasFlag || hasDue || hasItems;
  };

  // Cancelled Installment Bookings (strictly isolated in separate tab)
  const cancelledInstallmentBookings = useMemo(() => {
    return bookings
      .filter(b => {
        if (isMember && b.userId !== currentUser.id) return false;
        return isInstallmentPlanBooking(b) && isBookingCancelledOrRejected(b);
      })
      .sort((a, b) => {
        const tsA = new Date(a.timestamp || a.startDate || 0).getTime() || 0;
        const tsB = new Date(b.timestamp || b.startDate || 0).getTime() || 0;
        return tsB - tsA;
      });
  }, [bookings, isMember, currentUser.id]);

  // Eligible Active Installment Bookings (excludes cancelled & rejected)
  const installmentBookings = useMemo(() => {
    return bookings.filter(b => {
      if (isMember && b.userId !== currentUser.id) return false;
      return isInstallmentPlanBooking(b) && !isBookingCancelledOrRejected(b);
    });
  }, [bookings, isMember, currentUser.id]);

  // Member Receipt Cycle Index: distinguishes prior completed receipt installments from renewed/new receipt installments
  const { bookingCycleMetaMap, memberCycleGroups } = useMemo(() => {
    const userById = new Map<string, User>();
    users.forEach(u => {
      if (u?.id) userById.set(u.id, u);
    });

    const grouped = new Map<string, {
      memberKey: string;
      primaryUser?: User;
      bookings: Booking[];
    }>();

    installmentBookings.forEach(b => {
      const u = userById.get(b.userId);
      const p10 = normalizePhone10(u?.phone) || normalizePhone10((b as any).userPhone || (b as any).phone);
      const memberKey = p10 ? `ph:${p10}` : `uid:${b.userId}`;
      let entry = grouped.get(memberKey);
      if (!entry) {
        entry = { memberKey, primaryUser: u, bookings: [] };
        grouped.set(memberKey, entry);
      }
      if (!entry.primaryUser && u) entry.primaryUser = u;
      entry.bookings.push(b);
    });

    const metaMap = new Map<string, {
      cycleNumber: number;
      totalCycles: number;
      priorCompletedReceipts: Array<{ id: string; receiptNo: string; paid: number; totalFee: number; kistCount: number; endDate?: string }>;
      hasPriorCompleted: boolean;
      hasNewerActive: boolean;
    }>();

    const groupsList: Array<{
      memberKey: string;
      user?: User;
      orderedBookings: Booking[];
      hasCompletedAndRenewed: boolean;
      totalCycles: number;
    }> = [];

    grouped.forEach(group => {
      const ordered = [...group.bookings].sort((a, b) => {
        const sA = toISTDateStr(a.startDate) || toISTDateStr(a.timestamp) || '';
        const sB = toISTDateStr(b.startDate) || toISTDateStr(b.timestamp) || '';
        if (sA !== sB) return sA.localeCompare(sB);
        const tA = new Date(a.timestamp || 0).getTime() || 0;
        const tB = new Date(b.timestamp || 0).getTime() || 0;
        return tA - tB;
      });

      let completedPriorList: Array<{ id: string; receiptNo: string; paid: number; totalFee: number; kistCount: number; endDate?: string }> = [];
      ordered.forEach((b, idx) => {
        const due = getBookingDueAmount(b);
        const newerExists = ordered.slice(idx + 1).some(later => !isBookingCancelledOrRejected(later));
        metaMap.set(b.id, {
          cycleNumber: idx + 1,
          totalCycles: ordered.length,
          priorCompletedReceipts: [...completedPriorList],
          hasPriorCompleted: completedPriorList.length > 0,
          hasNewerActive: due <= 0 && newerExists
        });
        if (due <= 0) {
          completedPriorList.push({
            id: b.id,
            receiptNo: b.receiptNo || b.id.slice(-6).toUpperCase(),
            paid: getBookingPaidAmount(b),
            totalFee: getBookingTotalFee(b),
            kistCount: getBookingInstallmentsList(b).length,
            endDate: b.endDate
          });
        }
      });

      const hasCompletedAndRenewed = ordered.length > 1 && ordered.slice(0, -1).some(prev => getBookingDueAmount(prev) <= 0);
      groupsList.push({
        memberKey: group.memberKey,
        user: group.primaryUser,
        orderedBookings: ordered,
        hasCompletedAndRenewed,
        totalCycles: ordered.length
      });
    });

    groupsList.sort((a, b) => {
      if (a.hasCompletedAndRenewed !== b.hasCompletedAndRenewed) return a.hasCompletedAndRenewed ? -1 : 1;
      return b.totalCycles - a.totalCycles;
    });

    return { bookingCycleMetaMap: metaMap, memberCycleGroups: groupsList };
  }, [installmentBookings, users]);

  // Aggregate Metrics (Overall & Filtered - strictly excludes cancelled)
  const metrics = useMemo(() => {
    let totalPortfolio = 0;
    let totalPaid = 0;
    let totalDue = 0;
    let dueCount = 0;
    let paidFullCount = 0;
    let overdueCount = 0;

    installmentBookings.forEach(b => {
      const tot = getBookingTotalFee(b);
      const pd = getBookingPaidAmount(b);
      const due = getBookingDueAmount(b);

      totalPortfolio += tot;
      totalPaid += pd;
      totalDue += due;

      if (due > 0) {
        dueCount++;
        if (b.nextDueDate && b.nextDueDate < todayStr) {
          overdueCount++;
        }
      } else {
        paidFullCount++;
      }
    });

    return {
      totalPortfolio,
      totalPaid,
      totalDue,
      dueCount,
      paidFullCount,
      overdueCount,
      totalMembers: installmentBookings.length
    };
  }, [installmentBookings, todayStr]);

  // Total historical installment records count
  const totalHistoricalInstallmentsCount = useMemo(() => {
    return installmentBookings.reduce((acc, b) => acc + (Array.isArray(b.installments) ? b.installments.length : 0), 0);
  }, [installmentBookings]);

  // List of unique cabins from seats with counts
  const availableCabins = useMemo(() => {
    const map = new Map<string, number>();
    seats.forEach(s => {
      if (s.cabinId && String(s.cabinId).trim()) {
        const c = String(s.cabinId).trim();
        if (!map.has(c)) map.set(c, 0);
      }
    });

    installmentBookings.forEach(b => {
      const s = seats.find(st => st.id === b.seatId || st.seatNumber === b.seatId);
      if (s && s.cabinId && String(s.cabinId).trim()) {
        const c = String(s.cabinId).trim();
        map.set(c, (map.get(c) || 0) + 1);
      }
    });

    return Array.from(map.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }));
  }, [seats, installmentBookings]);

  // List of unique managers/admins with counts
  const availableManagers = useMemo(() => {
    const map = new Map<string, { id: string; name: string; role?: string; count: number }>();

    // 1. All ADMIN, OWNER, MASTER users
    users.forEach(u => {
      if (u.role === Role.ADMIN || u.role === Role.OWNER || u.role === Role.MASTER) {
        map.set(u.id, {
          id: u.id,
          name: u.name || u.username || 'व्यवस्थापक',
          role: u.role,
          count: 0
        });
      }
    });

    // 2. Count for each manager across installment bookings
    installmentBookings.forEach(b => {
      let matched = false;
      const memUser = users.find(u => u.id === b.userId);

      // Check b.approvedBy
      if (b.approvedBy) {
        if (!map.has(b.approvedBy)) {
          const u = users.find(usr => usr.id === b.approvedBy || usr.name === b.approvedBy);
          map.set(b.approvedBy, {
            id: b.approvedBy,
            name: u?.name || b.approvedBy,
            role: u?.role || 'ADMIN',
            count: 0
          });
        }
        const item = map.get(b.approvedBy)!;
        item.count += 1;
        matched = true;
      }

      // Check installments recordedBy
      if (Array.isArray(b.installments)) {
        b.installments.forEach(inst => {
          if (inst.recordedBy && inst.recordedBy !== b.approvedBy) {
            if (!map.has(inst.recordedBy)) {
              const u = users.find(usr => usr.id === inst.recordedBy || usr.name === inst.recordedBy);
              map.set(inst.recordedBy, {
                id: inst.recordedBy,
                name: inst.recordedByName || u?.name || inst.recordedBy,
                role: u?.role || 'ADMIN',
                count: 0
              });
            }
          }
        });
      }

      // Check memUser parentId
      if (!matched && memUser?.parentId && map.has(memUser.parentId)) {
        map.get(memUser.parentId)!.count += 1;
      }
    });

    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
  }, [users, installmentBookings]);

  // Filtered List based on search, status, date, manager, and cabin (O(1) Map lookups + deferred search)
  const filteredBookings = useMemo(() => {
    const q = deferredSearchQuery.toLowerCase().trim();
    const userById = new Map<string, User>();
    for (let i = 0; i < users.length; i++) {
      userById.set(users[i].id, users[i]);
    }
    const seatByKey = new Map<string, Seat>();
    for (let i = 0; i < seats.length; i++) {
      const s = seats[i];
      if (s.id) seatByKey.set(s.id, s);
      if (s.seatNumber) seatByKey.set(s.seatNumber, s);
    }

    const mgrUser = managerFilter !== 'ALL' ? userById.get(managerFilter) : undefined;
    const mgrName = mgrUser?.name?.toLowerCase() || managerFilter.toLowerCase();
    const mgrId = managerFilter.toLowerCase();

    const now = new Date();
    const startOfWeek = new Date(now);
    startOfWeek.setDate(now.getDate() - now.getDay());
    const endOfWeek = new Date(startOfWeek);
    endOfWeek.setDate(startOfWeek.getDate() + 7);

    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1).toISOString().split('T')[0];
    const endOfMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).toISOString().split('T')[0];

    const filtered = installmentBookings.filter(b => {
      const user = userById.get(b.userId);
      const seat = b.seatId ? seatByKey.get(b.seatId) : undefined;
      const uName = (user?.name || '').toLowerCase();
      const uPhone = String(user?.phone || '');
      const rcpt = String(b.receiptNo || '').toLowerCase();
      const seatNoStr = formatCleanSeatNumber(b.seatId, seats).toLowerCase();

      // Search Query
      const matchesSearch = !q || uName.includes(q) || uPhone.includes(q) || rcpt.includes(q) || seatNoStr.includes(q);
      if (!matchesSearch) return false;

      // Status Filter
      const due = getBookingDueAmount(b);
      const isOverdue = Boolean(due > 0 && b.nextDueDate && b.nextDueDate < todayStr);

      if (statusFilter === 'DUE' && due <= 0) return false;
      if (statusFilter === 'PAID' && due !== 0) return false;
      if (statusFilter === 'OVERDUE' && !isOverdue) return false;

      // Date Range Filter
      if (dateRangeFilter === 'TODAY' && b.nextDueDate !== todayStr) return false;
      if (dateRangeFilter === 'WEEK') {
        if (!b.nextDueDate) return false;
        const d = new Date(b.nextDueDate);
        if (d < startOfWeek || d > endOfWeek) return false;
      }
      if (dateRangeFilter === 'MONTH') {
        if (!b.nextDueDate) return false;
        if (b.nextDueDate < startOfMonth || b.nextDueDate > endOfMonth) return false;
      }

      // Cabin Filter
      if (cabinFilter !== 'ALL') {
        if (cabinFilter === 'NO_CABIN') {
          if (seat && seat.cabinId && String(seat.cabinId).trim()) return false;
        } else {
          const sCabin = seat?.cabinId ? String(seat.cabinId).trim().toUpperCase() : '';
          if (sCabin !== cabinFilter.toUpperCase()) return false;
        }
      }

      // Manager Filter
      if (managerFilter !== 'ALL') {
        const matchApprovedBy = b.approvedBy && (b.approvedBy.toLowerCase() === mgrId || b.approvedBy.toLowerCase() === mgrName);
        const matchRecordedBy = Array.isArray(b.installments) && b.installments.some(inst => 
          (inst.recordedBy && (inst.recordedBy.toLowerCase() === mgrId || inst.recordedBy.toLowerCase() === mgrName)) ||
          (inst.recordedByName && inst.recordedByName.toLowerCase() === mgrName)
        );
        const matchParentId = user && (
          (user.parentId && (user.parentId.toLowerCase() === mgrId || user.parentId.toLowerCase() === mgrName)) ||
          (user.parentIdname && user.parentIdname.toLowerCase() === mgrName)
        );

        if (!matchApprovedBy && !matchRecordedBy && !matchParentId) return false;
      }

      return true;
    });

    // Deterministic sorting for management workflow
    return [...filtered].sort((a, b) => {
      const dueA = getBookingDueAmount(a);
      const dueB = getBookingDueAmount(b);
      const overA = dueA > 0 && a.nextDueDate && a.nextDueDate < todayStr ? 1 : 0;
      const overB = dueB > 0 && b.nextDueDate && b.nextDueDate < todayStr ? 1 : 0;

      if (sortBy === 'OVERDUE_FIRST') {
        if (overA !== overB) return overB - overA;
        if ((dueA > 0 ? 1 : 0) !== (dueB > 0 ? 1 : 0)) return (dueB > 0 ? 1 : 0) - (dueA > 0 ? 1 : 0);
        return dueB - dueA;
      }
      if (sortBy === 'DUE_DESC') {
        return dueB - dueA;
      }
      if (sortBy === 'NEXT_DUE_ASC') {
        const dateA = a.nextDueDate ? new Date(a.nextDueDate).getTime() : Number.MAX_SAFE_INTEGER;
        const dateB = b.nextDueDate ? new Date(b.nextDueDate).getTime() : Number.MAX_SAFE_INTEGER;
        return dateA - dateB;
      }
      if (sortBy === 'NAME_ASC') {
        const uA = userById.get(a.userId)?.name || '';
        const uB = userById.get(b.userId)?.name || '';
        return uA.localeCompare(uB);
      }
      if (sortBy === 'SEAT_ASC') {
        const sA = formatCleanSeatNumber(a.seatId, seats);
        const sB = formatCleanSeatNumber(b.seatId, seats);
        return sA.localeCompare(sB, undefined, { numeric: true });
      }
      return 0;
    });
  }, [installmentBookings, users, seats, deferredSearchQuery, statusFilter, dateRangeFilter, cabinFilter, managerFilter, todayStr, sortBy]);

  // Auto-expand first installment account for members so their receipt schedule is immediately visible
  useEffect(() => {
    if (isMember && installmentBookings.length > 0 && expandedHistoryBookingId === null) {
      setExpandedHistoryBookingId(installmentBookings[0].id);
    }
  }, [isMember, installmentBookings, expandedHistoryBookingId]);

  // Helper to get Manager Name for a booking
  const getBookingManagerDisplay = (b: Booking, u?: User) => {
    if (b.approvedBy) {
      const adminU = users.find(usr => usr.id === b.approvedBy || usr.name === b.approvedBy);
      return adminU?.name || b.approvedBy;
    }
    if (Array.isArray(b.installments) && b.installments.length > 0) {
      const lastInst = b.installments[b.installments.length - 1];
      if (lastInst.recordedByName) return lastInst.recordedByName;
      if (lastInst.recordedBy) {
        const adminU = users.find(usr => usr.id === lastInst.recordedBy || usr.name === lastInst.recordedBy);
        return adminU?.name || lastInst.recordedBy;
      }
    }
    if (u?.parentIdname) return u.parentIdname;
    if (u?.parentId) {
      const adminU = users.find(usr => usr.id === u.parentId);
      return adminU?.name || 'व्यवस्थापक';
    }
    return null;
  };

  // Reset all filters
  const handleResetFilters = () => {
    setManagerFilter('ALL');
    setCabinFilter('ALL');
    setStatusFilter('ALL');
    setDateRangeFilter('ALL');
    setSearchQuery('');
  };

  const isAnyFilterActive = managerFilter !== 'ALL' || cabinFilter !== 'ALL' || statusFilter !== 'ALL' || dateRangeFilter !== 'ALL' || Boolean(searchQuery);

  const filteredCycleGroups = useMemo(() => {
    const visibleBookingIds = new Set(filteredBookings.map(b => b.id));
    return memberCycleGroups
      .map(g => ({
        ...g,
        visibleBookings: g.orderedBookings.filter(b => visibleBookingIds.has(b.id))
      }))
      .filter(g => g.visibleBookings.length > 0);
  }, [filteredBookings, memberCycleGroups]);

  const installmentBatchResetKey = `${activeSubTab}|${managerFilter}|${cabinFilter}|${statusFilter}|${dateRangeFilter}|${installmentCardStyle}`;

  const bookingsBatch = useIncrementalBatchList(filteredBookings, {
    batchSize: 10,
    searchQuery: searchQuery || deferredSearchQuery,
    resetKey: installmentBatchResetKey
  });

  const cyclesBatch = useIncrementalBatchList(filteredCycleGroups, {
    batchSize: 10,
    searchQuery: searchQuery || deferredSearchQuery,
    resetKey: installmentBatchResetKey
  });

  // Open Pay Modal (Strictly blocks if due <= 0 and caps default to current due)
  const handleOpenPay = (booking: Booking) => {
    if (isBookingCancelledOrRejected(booking)) {
      setToastMessage({ type: 'ERROR', text: 'यह किश्त रसीद निरस्त (Cancelled) है, इसमें नई किश्त जमा नहीं हो सकती।' });
      setTimeout(() => setToastMessage(null), 3500);
      return;
    }
    const due = getBookingDueAmount(booking);
    if (due <= 0) {
      setToastMessage({ type: 'SUCCESS', text: 'इस रसीद की सभी किश्तें पूर्ण हो चुकी हैं (₹0 बकाया)!' });
      setTimeout(() => setToastMessage(null), 3500);
      return;
    }

    setPayingBooking(booking);
    setPayAmount(due);
    setPayMode('CASH');
    setCashPortion(due);
    setOnlinePortion(0);

    const d = new Date();
    d.setDate(d.getDate() + 15);
    setNextDueDate(booking.nextDueDate || d.toISOString().split('T')[0]);
    setPayReceiptNo('');
    setNotes('किश्त भुगतान (Installment Deposit)');
  };

  // Submit Payment
  const handleConfirmPay = async () => {
    if (!payingBooking) return;
    const currentDue = getBookingDueAmount(payingBooking);
    if (payAmount <= 0) {
      setToastMessage({ type: 'ERROR', text: 'कृपया वैध किश्त राशि दर्ज करें (Enter valid amount).' });
      return;
    }
    if (currentDue > 0 && payAmount > currentDue) {
      setToastMessage({
        type: 'ERROR',
        text: `जमा राशि वर्तमान बकाया (₹${currentDue.toLocaleString()}) से अधिक नहीं हो सकती!`
      });
      return;
    }

    setIsSubmitting(true);
    try {
      const cleanInstReceiptNo = payReceiptNo.trim();
      await MockDb.recordInstallmentPayment({
        bookingId: payingBooking.id,
        amount: payAmount,
        paymentMode: payMode,
        cashAmount: payMode === 'SPLIT' ? cashPortion : (payMode === 'CASH' ? payAmount : 0),
        onlineAmount: payMode === 'SPLIT' ? onlinePortion : (payMode === 'ONLINE' ? payAmount : 0),
        paidDate: todayStr,
        nextDueDate: nextDueDate || undefined,
        receiptNo: cleanInstReceiptNo || undefined,
        notes,
        adminId: currentUser.id,
        adminName: currentUser.name
      });

      await onRefresh();
      setPayingBooking(null);
      setPayReceiptNo('');
      setToastMessage({
        type: 'SUCCESS',
        text: cleanInstReceiptNo
          ? `₹${payAmount} की किश्त (रसीद #${cleanInstReceiptNo}) सफलतापूर्वक शीट में सेव हुई!`
          : `₹${payAmount} की किश्त सफलतापूर्वक जमा हुई (Installment Recorded)!`
      });
      setTimeout(() => setToastMessage(null), 4000);
    } catch (err: any) {
      setToastMessage({
        type: 'ERROR',
        text: err?.message || 'किश्त दर्ज करने में त्रुटि हुई (Failed).'
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const [deletingInstId, setDeletingInstId] = useState<string | null>(null);
  const [deleteConfirmData, setDeleteConfirmData] = useState<DeleteInstallmentModalData | null>(null);

  const handleOpenDeleteModal = (
    b: Booking,
    inst: FeeInstallmentItem,
    instAmt: number,
    iIdx: number
  ) => {
    const user = users.find(u => u.id === b.userId);
    const seat = seats.find(s => s.id === b.seatId || s.seatNumber === b.seatId);
    setDeleteConfirmData({
      bookingId: b.id,
      installmentId: inst.id || `${b.id}_inst_${iIdx}`,
      installmentNumber: inst.installmentNumber || (iIdx + 1),
      installmentAmount: instAmt,
      memberName: user?.name || 'सदस्य',
      memberPhone: user?.phone,
      seatNumber: seat ? formatCleanSeatNumber(seat.seatNumber, seats) : undefined,
      paymentMode: inst.paymentMode || b.paymentMode || 'CASH',
      paidDate: inst.paidDate || inst.date || inst.dueDate || 'N/A',
      receiptNo: inst.receiptNo || b.receiptNo,
      notes: inst.notes || b.installmentNotes,
      currentDue: Number(b.dueAmount || 0)
    });
  };

  const handleExecuteDelete = async () => {
    if (!deleteConfirmData) return;
    const { bookingId, installmentId, installmentAmount } = deleteConfirmData;
    setDeletingInstId(installmentId);
    try {
      await MockDb.deleteInstallmentPayment({
        bookingId,
        installmentId,
        adminId: currentUser.id,
        adminName: currentUser.name
      });
      await onRefresh();
      setDeleteConfirmData(null);
      setToastMessage({
        type: 'SUCCESS',
        text: `₹${installmentAmount.toLocaleString()} की किश्त हटा दी गई और बकाया में वापस जुड़ गई!`
      });
      setTimeout(() => setToastMessage(null), 4000);
    } catch (err: any) {
      setToastMessage({
        type: 'ERROR',
        text: err?.message || 'किश्त हटाने में समस्या आई।'
      });
    } finally {
      setDeletingInstId(null);
    }
  };

  // WhatsApp Reminder Generator
  const sendWhatsAppReminder = (b: Booking, user?: User) => {
    const phone = user?.phone ? String(user.phone).replace(/\D/g, '') : '';
    if (!phone) {
      setToastMessage({ type: 'ERROR', text: 'सदस्य का मोबाइल नंबर उपलब्ध नहीं है (Phone number not found).' });
      setTimeout(() => setToastMessage(null), 3500);
      return;
    }
    const cleanPhone = phone.length === 10 ? `91${phone}` : phone;
    const due = getBookingDueAmount(b);
    const dateFormatted = b.nextDueDate ? new Date(b.nextDueDate).toLocaleDateString('hi-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : 'शीघ्र';

    const text = encodeURIComponent(
      `नमस्ते ${user?.name || 'साथी'},\n\n` +
      `Super 100 Library में आपकी सदस्यता की किश्त राशि ₹${due.toLocaleString()} देय तारीख *${dateFormatted}* तक जमा करनी है।\n` +
      `कुल फीस: ₹${getBookingTotalFee(b).toLocaleString()}\n` +
      `जमा राशि: ₹${getBookingPaidAmount(b).toLocaleString()}${getBookingInstallmentBreakdown(b).isMulti ? ` (${getBookingInstallmentBreakdown(b).expression})` : ''}\n` +
      `बकाया राशि: ₹${due.toLocaleString()}\n\n` +
      `कृपया समय पर अपनी किश्त जमा करें।\nधन्यवाद!\n- Super 100 Library Management`
    );

    window.open(`https://wa.me/${cleanPhone}?text=${text}`, '_blank', 'noopener,noreferrer');
  };

  return (
    <div className="space-y-4 animate-in fade-in duration-300 pb-12">
      {/* Toast Notification */}
      {toastMessage && (
        <div className={`fixed top-5 right-5 z-[150] px-4 py-3 rounded-xl shadow-2xl flex items-center gap-3 border ${
          toastMessage.type === 'SUCCESS' ? 'bg-emerald-600 text-white border-emerald-500' : 'bg-rose-600 text-white border-rose-500'
        }`}>
          {toastMessage.type === 'SUCCESS' ? <CheckCircle2 className="w-5 h-5 shrink-0" /> : <AlertCircle className="w-5 h-5 shrink-0" />}
          <span className="text-xs font-bold">{toastMessage.text}</span>
          <button onClick={() => setToastMessage(null)} className="ml-2 hover:opacity-75">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Header Banner */}
      <div className={`p-4 sm:p-5 rounded-2xl border ${cardBg} shadow-sm flex flex-col md:flex-row items-start md:items-center justify-between gap-3`}>
        <div className="flex items-center gap-3">
          <div className="p-2.5 sm:p-3 rounded-2xl bg-amber-500 text-slate-950 font-black shadow-md shadow-amber-500/20 shrink-0">
            <Coins className="w-5 h-5 sm:w-6 h-6" />
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className={`text-base sm:text-xl font-black ${textColor}`}>
              {isMember ? 'मेरी फीस किश्तें व बकाया (My Fee Installments)' : 'किश्त प्रबंधन डैशबोर्ड (Fee Installments Hub)'}
            </h2>
            <span className="px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider bg-amber-500/20 text-amber-500 border border-amber-500/30">
              {isMember ? 'Student Portal' : 'Installment Ledger'}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap w-full md:w-auto">
          <button
            type="button"
            onClick={() => setShowReportModal(true)}
            className="flex-1 sm:flex-none px-3.5 py-2.5 min-h-[42px] rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-black flex items-center justify-center gap-2 shadow-md shadow-amber-500/20 transition-all cursor-pointer active:scale-95 shrink-0"
            title="किश्त रिपोर्ट प्रिंट या एक्सपोर्ट करें (Print / Export Report)"
          >
            <Printer className="w-4 h-4 shrink-0 text-slate-950" />
            <span>{isMember ? 'मेरी रिपोर्ट प्रिंट करें' : 'रिपोर्ट प्रिंट / एक्सपोर्ट'}</span>
          </button>

          <button
            type="button"
            onClick={() => onRefresh()}
            className={`p-2.5 min-h-[42px] min-w-[42px] flex items-center justify-center rounded-xl border transition-all cursor-pointer shrink-0 ${
              isDark
                ? 'border-white/10 hover:bg-white/5 text-slate-300 hover:text-white'
                : 'border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 hover:text-slate-900'
            }`}
            title="Refresh Data"
          >
            <RefreshCw className="w-4 h-4" />
          </button>

          {setActiveTab && !isMember && (
            <button
              type="button"
              onClick={() => setActiveTab('MEMBERSHIP_EDIT')}
              className="px-3 py-2.5 min-h-[42px] rounded-xl border border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-400 text-xs font-black hover:bg-amber-500/20 transition-all cursor-pointer flex items-center gap-1.5 shrink-0"
            >
              <span>लेजर एडिटर</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Sub-View Navigation Tabs (Accounts | History | Cancelled Receipts) */}
      <div className={`p-1.5 rounded-2xl border ${cardBg} grid grid-cols-1 sm:grid-cols-3 gap-1.5`}>
        <button
          type="button"
          onClick={() => {
            setActiveSubTab('ACCOUNTS');
            setPreSelectedHistoryMemberId(null);
          }}
          className={`py-2.5 px-3 min-h-[42px] rounded-xl font-black text-xs transition-all flex items-center justify-center gap-2 cursor-pointer ${
            activeSubTab === 'ACCOUNTS'
              ? 'bg-amber-500 text-slate-950 shadow-md shadow-amber-500/20'
              : isDark
                ? 'text-slate-300 hover:text-white hover:bg-white/5'
                : 'text-slate-700 hover:text-slate-950 hover:bg-slate-100'
          }`}
        >
          <Layers className="w-4 h-4 shrink-0" />
          <span className="truncate">{isMember ? `मेरा किश्त खाता (${installmentBookings.length})` : `सक्रिय किश्त खाते (${installmentBookings.length})`}</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveSubTab('PAYMENT_HISTORY')}
          className={`py-2.5 px-3 min-h-[42px] rounded-xl font-black text-xs transition-all flex items-center justify-center gap-2 cursor-pointer ${
            activeSubTab === 'PAYMENT_HISTORY'
              ? 'bg-amber-500 text-slate-950 shadow-md shadow-amber-500/20'
              : isDark
                ? 'text-slate-300 hover:text-white hover:bg-white/5'
                : 'text-slate-700 hover:text-slate-950 hover:bg-slate-100'
          }`}
        >
          <History className="w-4 h-4 shrink-0" />
          <span className="truncate">{isMember ? `भुगतान इतिहास (${totalHistoricalInstallmentsCount})` : `किश्त भुगतान इतिहास (${totalHistoricalInstallmentsCount})`}</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveSubTab('CANCELLED')}
          className={`py-2.5 px-3 min-h-[42px] rounded-xl font-black text-xs transition-all flex items-center justify-center gap-2 cursor-pointer ${
            activeSubTab === 'CANCELLED'
              ? 'bg-rose-600 text-white shadow-md shadow-rose-600/25'
              : isDark
                ? 'text-rose-300/90 hover:text-white hover:bg-rose-500/15 border border-rose-500/20'
                : 'text-rose-700 hover:bg-rose-50 border border-rose-200'
          }`}
        >
          <Ban className="w-4 h-4 shrink-0" />
          <span className="truncate">निरस्त रसीदें / Cancelled ({cancelledInstallmentBookings.length})</span>
        </button>
      </div>

      {activeSubTab === 'CANCELLED' ? (
        <div className="space-y-3 animate-in fade-in duration-200">
          <div className={`p-4 rounded-2xl border ${isDark ? 'bg-rose-950/20 border-rose-500/30 text-rose-100' : 'bg-rose-50 border-rose-200 text-rose-950'} flex flex-col sm:flex-row sm:items-center justify-between gap-2`}>
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-xl bg-rose-600 text-white shrink-0">
                <Ban className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-black">निरस्त किश्त रसीदें (Cancelled Installment Receipts)</h3>
                <p className="text-[11px] opacity-80">
                  ये रसीदें निरस्त (Cancel) हो चुकी हैं। इन्हें सक्रिय बकाया और कुल कलेक्शन से पूरी तरह अलग रखा गया है।
                </p>
              </div>
            </div>
            <span className="px-3 py-1 rounded-xl bg-rose-600 text-white text-xs font-black self-start sm:self-center shrink-0 tabular-nums">
              {cancelledInstallmentBookings.length} निरस्त
            </span>
          </div>

          {cancelledInstallmentBookings.length === 0 ? (
            <div className={`p-10 rounded-2xl border text-center ${cardBg} space-y-2`}>
              <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto" />
              <h4 className={`text-sm font-black ${textColor}`}>कोई निरस्त किश्त रसीद नहीं मिली</h4>
              <p className={`text-xs ${subTextColor}`}>सभी किश्त रसीदें सक्रिय या पूर्ण हैं।</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
              {cancelledInstallmentBookings.map(b => {
                const u = users.find(usr => usr.id === b.userId);
                const s = seats.find(st => st.id === b.seatId || st.seatNumber === b.seatId);
                const tot = getBookingTotalFee(b);
                const pd = getBookingPaidAmount(b);
                const due = getBookingDueAmount(b);
                const insts = getBookingInstallmentsList(b);
                const directPhoto = u?.photoUrl ? convertGoogleDriveUrlToDirect(u.photoUrl) : '';

                return (
                  <div key={`canc-${b.id}`} className={`p-4 rounded-2xl border ${isDark ? 'bg-zinc-900/90 border-rose-500/35' : 'bg-white border-rose-200 shadow-sm'} space-y-3`}>
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-12 h-14 rounded-xl overflow-hidden border border-rose-500/40 bg-slate-900 flex items-center justify-center shrink-0">
                          {directPhoto ? (
                            <img src={directPhoto} alt={u?.name || 'M'} referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                          ) : (
                            <span className="text-sm font-black text-rose-400">{(u?.name || 'M').charAt(0).toUpperCase()}</span>
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <h4 className={`font-black text-sm truncate ${textColor}`}>{u?.name || 'Member'}</h4>
                            <span className="px-2 py-0.5 rounded-full text-[9px] font-black uppercase bg-rose-600 text-white">
                              CANCELLED
                            </span>
                          </div>
                          <p className="text-[11px] font-mono text-slate-400 mt-0.5">
                            🧾 रसीद: #{b.receiptNo || b.id} • 📞 {u?.phone || 'N/A'}
                          </p>
                          {s && (
                            <p className="text-[10px] font-bold text-amber-500 mt-0.5">
                              🪑 Seat #{formatCleanSeatNumber(s.seatNumber, seats)} • {s.cabinId || 'General'}
                            </p>
                          )}
                        </div>
                      </div>
                      <span className="text-[10px] font-mono text-slate-400 shrink-0">
                        {toISTDateStr(b.startDate || b.timestamp) || '-'}
                      </span>
                    </div>

                    <div className={`grid grid-cols-3 gap-2 p-2.5 rounded-xl border text-center text-xs ${isDark ? 'bg-black/30 border-white/10' : 'bg-rose-50/50 border-rose-100'}`}>
                      <div>
                        <span className="text-[9px] font-bold text-slate-400 block">कुल फीस</span>
                        <span className={`font-black tabular-nums ${textColor}`}>₹{tot.toLocaleString()}</span>
                      </div>
                      <div>
                        <span className="text-[9px] font-bold text-emerald-500 block">प्राप्त राशि</span>
                        <span className="font-black text-emerald-500 tabular-nums">₹{pd.toLocaleString()}</span>
                      </div>
                      <div>
                        <span className="text-[9px] font-bold text-rose-400 block">रद्द बकाया</span>
                        <span className="font-black text-rose-500 tabular-nums line-through">₹{due.toLocaleString()}</span>
                      </div>
                    </div>

                    {insts.length > 0 && (
                      <div className="space-y-1">
                        <span className="text-[10px] font-black uppercase tracking-wider text-rose-400">
                          निरस्त होने से पहले दर्ज किश्तें ({insts.length}):
                        </span>
                        <div className="space-y-1">
                          {insts.map((inst, idx) => (
                            <div
                              key={inst.id || idx}
                              onClick={() => setSelectedInstallmentDetail({
                                installment: inst,
                                booking: b,
                                user: u,
                                seat: s,
                                index: idx,
                                totalCount: insts.length
                              })}
                              className={`px-2.5 py-2 rounded-lg border text-xs flex items-center justify-between cursor-pointer ${
                                isDark ? 'bg-black/30 border-white/10 hover:border-rose-500/40' : 'bg-slate-50 border-slate-200 hover:border-rose-300'
                              }`}
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <span className="px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-400 font-black text-[10px]">
                                  #{inst.installmentNumber || idx + 1}
                                </span>
                                <span className={`font-black tabular-nums ${textColor}`}>
                                  ₹{Number(inst.paidAmount || inst.amount || 0).toLocaleString()}
                                </span>
                                <span className="text-[10px] text-slate-400 font-mono">
                                  ({inst.paidDate || inst.date || '-'})
                                </span>
                              </div>
                              <span className="text-[10px] font-bold text-amber-500 flex items-center gap-1 shrink-0">
                                <Eye className="w-3 h-3" /> विवरण
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : activeSubTab === 'PAYMENT_HISTORY' ? (
        <InstallmentPaymentHistoryView
          bookings={isMember ? bookings.filter(b => b.userId === currentUser.id) : bookings}
          users={isMember ? users.filter(u => u.id === currentUser.id || u.role !== Role.USER) : users}
          seats={seats}
          theme={theme}
          currentUser={currentUser}
          onRefresh={onRefresh}
          preSelectedMemberId={preSelectedHistoryMemberId}
          onClearPreSelectedMember={() => setPreSelectedHistoryMemberId(null)}
          onSwitchToAccounts={() => {
            setActiveSubTab('ACCOUNTS');
            setPreSelectedHistoryMemberId(null);
          }}
        />
      ) : (
        <>
          {/* ROLE-TAILORED TOP SUMMARY */}
          {isMember ? (
            /* MEMBER PERSONAL FEE PLAN OVERVIEW & DUE ALERT */
            <div className="space-y-3">
              {(() => {
                const overallPercent = metrics.totalPortfolio > 0
                  ? Math.min(100, Math.round((metrics.totalPaid / metrics.totalPortfolio) * 100))
                  : 100;
                const primaryDueBooking = installmentBookings.find(b => getBookingDueAmount(b) > 0) || installmentBookings[0];
                const nextDue = primaryDueBooking?.nextDueDate;
                const isNextOverdue = Boolean(metrics.totalDue > 0 && nextDue && nextDue < todayStr);
                const seatObj = primaryDueBooking ? seats.find(s => s.id === primaryDueBooking.seatId || s.seatNumber === primaryDueBooking.seatId) : null;

                return (
                  <div className={`p-4 sm:p-5 rounded-2xl border ${cardBg} space-y-4`}>
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <span className="text-[10px] font-black uppercase tracking-wider text-amber-500">
                          मेरा व्यक्तिगत शुल्क विवरण (My Fee Overview)
                        </span>
                        <h3 className={`text-base sm:text-lg font-black ${textColor} mt-0.5`}>
                          {currentUser.name} {seatObj ? `• Seat #${formatCleanSeatNumber(seatObj.seatNumber, seats)}` : ''}
                        </h3>
                      </div>

                      {metrics.totalDue <= 0 ? (
                        <span className="px-3 py-1.5 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-500 text-xs font-black flex items-center gap-1.5 self-start sm:self-auto">
                          <CheckCircle2 className="w-4 h-4" />
                          <span>सभी किश्तें पूर्ण चुकता (All Clear)</span>
                        </span>
                      ) : (
                        <div className={`px-3 py-1.5 rounded-xl border text-xs font-black flex items-center gap-1.5 self-start sm:self-auto ${
                          isNextOverdue
                            ? 'bg-rose-500/15 border-rose-500/40 text-rose-400'
                            : 'bg-amber-500/15 border-amber-500/35 text-amber-400'
                        }`}>
                          <Clock className="w-4 h-4 shrink-0" />
                          <span>
                            {isNextOverdue ? 'देय तिथि पार:' : 'अगली किश्त तारीख:'}{' '}
                            {nextDue ? new Date(nextDue).toLocaleDateString('hi-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : 'शीघ्र'}
                          </span>
                        </div>
                      )}
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      <div className={`p-3 rounded-xl border ${isDark ? 'bg-black/25 border-white/10' : 'bg-slate-50 border-slate-200'}`}>
                        <span className={`text-[10px] font-black uppercase ${subTextColor} block`}>कुल फीस (Total)</span>
                        <span className={`text-lg font-black tabular-nums ${textColor}`}>₹{metrics.totalPortfolio.toLocaleString()}</span>
                      </div>
                      <div className={`p-3 rounded-xl border ${isDark ? 'bg-emerald-950/25 border-emerald-500/20' : 'bg-emerald-50 border-emerald-200'}`}>
                        <span className="text-[10px] font-black uppercase text-emerald-500 block">अब तक जमा (Paid)</span>
                        <span className="text-lg font-black tabular-nums text-emerald-500">₹{metrics.totalPaid.toLocaleString()}</span>
                      </div>
                      <div className={`p-3 rounded-xl border ${metrics.totalDue > 0 ? (isDark ? 'bg-rose-950/25 border-rose-500/25' : 'bg-rose-50 border-rose-200') : (isDark ? 'bg-black/25 border-white/10' : 'bg-slate-50 border-slate-200')}`}>
                        <span className={`text-[10px] font-black uppercase ${metrics.totalDue > 0 ? 'text-rose-400' : subTextColor} block`}>शेष बकाया (Due)</span>
                        <span className={`text-lg font-black tabular-nums ${metrics.totalDue > 0 ? 'text-rose-500' : 'text-emerald-500'}`}>₹{metrics.totalDue.toLocaleString()}</span>
                      </div>
                      <div className={`p-3 rounded-xl border ${isDark ? 'bg-black/25 border-white/10' : 'bg-slate-50 border-slate-200'}`}>
                        <span className={`text-[10px] font-black uppercase ${subTextColor} block`}>जमा किश्तें (Receipts)</span>
                        <span className="text-lg font-black tabular-nums text-amber-500">{totalHistoricalInstallmentsCount}</span>
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex justify-between text-[11px] font-black">
                        <span className={subTextColor}>शुल्क भुगतान प्रगति (Fee Progress)</span>
                        <span className="text-emerald-500 tabular-nums">{overallPercent}% Complete</span>
                      </div>
                      <div className="w-full h-2.5 rounded-full bg-black/20 dark:bg-black/40 overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-500 ${
                            overallPercent >= 100 ? 'bg-emerald-500' : 'bg-amber-500'
                          }`}
                          style={{ width: `${overallPercent}%` }}
                        />
                      </div>
                    </div>
                  </div>
                );
              })()}
            </div>
          ) : (
            /* ADMIN KPI Metric Cards */
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <div className={`p-4 rounded-2xl border ${cardBg}`}>
                <div className="flex items-center justify-between mb-2">
                  <span className={`text-[10px] font-black uppercase tracking-wider ${subTextColor}`}>कुल फीस पोर्टफोलियो</span>
                  <div className="p-1.5 rounded-lg bg-indigo-500/15 text-indigo-400">
                    <DollarSign className="w-4 h-4" />
                  </div>
                </div>
                <p className="text-xl sm:text-2xl font-black text-indigo-400 tabular-nums">
                  ₹{metrics.totalPortfolio.toLocaleString()}
                </p>
                <p className={`text-[9px] font-bold ${subTextColor} mt-1 tabular-nums`}>
                  कुल किश्त सदस्य: {metrics.totalMembers}
                </p>
              </div>

              <div className={`p-4 rounded-2xl border ${cardBg}`}>
                <div className="flex items-center justify-between mb-2">
                  <span className={`text-[10px] font-black uppercase tracking-wider ${subTextColor}`}>अब तक प्राप्त (Paid)</span>
                  <div className="p-1.5 rounded-lg bg-emerald-500/15 text-emerald-400">
                    <CheckCircle2 className="w-4 h-4" />
                  </div>
                </div>
                <p className="text-xl sm:text-2xl font-black text-emerald-400 tabular-nums">
                  ₹{metrics.totalPaid.toLocaleString()}
                </p>
                <p className={`text-[9px] font-bold ${subTextColor} mt-1 tabular-nums`}>
                  पूर्ण भुगतान वाले: {metrics.paidFullCount}
                </p>
              </div>

              <div className={`p-4 rounded-2xl border ${cardBg}`}>
                <div className="flex items-center justify-between mb-2">
                  <span className={`text-[10px] font-black uppercase tracking-wider ${subTextColor}`}>कुल बकाया राशि (Due)</span>
                  <div className="p-1.5 rounded-lg bg-rose-500/15 text-rose-400">
                    <Coins className="w-4 h-4" />
                  </div>
                </div>
                <p className="text-xl sm:text-2xl font-black text-rose-400 tabular-nums">
                  ₹{metrics.totalDue.toLocaleString()}
                </p>
                <p className="text-[9px] font-bold mt-1 text-rose-400 tabular-nums">
                  बकाया वाले छात्र: {metrics.dueCount}
                </p>
              </div>

              <div className={`p-4 rounded-2xl border ${cardBg}`}>
                <div className="flex items-center justify-between mb-2">
                  <span className={`text-[10px] font-black uppercase tracking-wider ${subTextColor}`}>देरी / समय सीमा पार (Overdue)</span>
                  <div className="p-1.5 rounded-lg bg-amber-500/15 text-amber-400">
                    <Clock className="w-4 h-4" />
                  </div>
                </div>
                <p className="text-xl sm:text-2xl font-black text-amber-400 tabular-nums">
                  {metrics.overdueCount}
                </p>
                <p className={`text-[9px] font-bold ${subTextColor} mt-1`}>
                  तारीख निकल चुकी (Follow-up)
                </p>
              </div>
            </div>
          )}

      {/* Search & Filter Toolbar */}
      <div className={`p-4 rounded-2xl border ${cardBg} space-y-3`}>
        {/* Row 1: Search, Manager Filter, Cabin Filter */}
        <div className={`grid grid-cols-1 ${isMember ? '' : 'md:grid-cols-3'} gap-2.5`}>
          {/* Search Box */}
          <div className="relative md:col-span-1">
            <Search className={`absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 ${subTextColor}`} />
            <input
              type="text"
              placeholder={isMember ? "रसीद # या सीट नंबर से खोजें (Search)..." : "नाम, मोबाइल, सीट # या रसीद से खोजें (Search)..."}
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              className={`w-full pl-9 pr-8 py-2 rounded-xl text-xs font-bold outline-none border transition-all ${inputBg}`}
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-white"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {!isMember && (
            <>
              {/* Manager Filter Dropdown */}
              <div className="relative md:col-span-1">
                <div className="relative">
                  <UserCheck className={`absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 ${managerFilter !== 'ALL' ? 'text-amber-400' : subTextColor}`} />
                  <select
                    value={managerFilter}
                    onChange={e => setManagerFilter(e.target.value)}
                    className={`w-full pl-9 pr-4 py-2 rounded-xl text-xs font-bold outline-none border transition-all ${inputBg} cursor-pointer ${
                      managerFilter !== 'ALL' ? 'border-amber-500/50 text-amber-300 font-black' : ''
                    }`}
                  >
                    <option value="ALL">👔 सभी व्यवस्थापक (All Managers)</option>
                    {availableManagers.map(m => (
                      <option key={m.id} value={m.id}>
                        👔 {m.name} {m.role ? `[${m.role}]` : ''} ({m.count} किश्त खाते)
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Cabin Filter Dropdown */}
              <div className="relative md:col-span-1">
                <div className="relative">
                  <Building2 className={`absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 ${cabinFilter !== 'ALL' ? 'text-amber-400' : subTextColor}`} />
                  <select
                    value={cabinFilter}
                    onChange={e => setCabinFilter(e.target.value)}
                    className={`w-full pl-9 pr-4 py-2 rounded-xl text-xs font-bold outline-none border transition-all ${inputBg} cursor-pointer ${
                      cabinFilter !== 'ALL' ? 'border-amber-500/50 text-amber-300 font-black' : ''
                    }`}
                  >
                    <option value="ALL">🏛️ सभी केबिन (All Cabins)</option>
                    {availableCabins.map(c => (
                      <option key={c.name} value={c.name}>
                        🏛️ {c.name.toUpperCase().startsWith('CABIN') ? c.name : `केबिन ${c.name}`} ({c.count} किश्त खाते)
                      </option>
                    ))}
                    <option value="NO_CABIN">🪑 बिना केबिन / सामान्य हॉल (No Cabin)</option>
                  </select>
                </div>
              </div>
            </>
          )}
        </div>

        {/* Row 2: Status Pills, Date Range, and Admin View/Sort Controls */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5 pt-2 border-t border-white/5">
          {/* Status Buttons */}
          <div className="flex items-center gap-1.5 overflow-x-auto custom-scrollbar pb-1 sm:pb-0">
            <button
              type="button"
              onClick={() => setStatusFilter('ALL')}
              className={`px-3 py-1.5 rounded-xl text-xs font-black transition-all shrink-0 cursor-pointer whitespace-nowrap ${
                statusFilter === 'ALL'
                  ? 'bg-amber-500 text-slate-950 shadow-md shadow-amber-500/20'
                  : 'bg-white/5 border border-white/10 text-slate-400 hover:text-white'
              }`}
            >
              सभी ({installmentBookings.length})
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter('DUE')}
              className={`px-3 py-1.5 rounded-xl text-xs font-black transition-all shrink-0 cursor-pointer whitespace-nowrap ${
                statusFilter === 'DUE'
                  ? 'bg-rose-500 text-white shadow-md shadow-rose-500/20'
                  : 'bg-rose-500/10 border border-rose-500/20 text-rose-400 hover:bg-rose-500 hover:text-white'
              }`}
            >
              बकाया बाकी ({metrics.dueCount})
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter('OVERDUE')}
              className={`px-3 py-1.5 rounded-xl text-xs font-black transition-all shrink-0 cursor-pointer whitespace-nowrap ${
                statusFilter === 'OVERDUE'
                  ? 'bg-amber-600 text-white shadow-md shadow-amber-600/20'
                  : 'bg-amber-500/10 border border-amber-500/20 text-amber-400 hover:bg-amber-600 hover:text-white'
              }`}
            >
              देरी / Overdue ({metrics.overdueCount})
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter('PAID')}
              className={`px-3 py-1.5 rounded-xl text-xs font-black transition-all shrink-0 cursor-pointer whitespace-nowrap ${
                statusFilter === 'PAID'
                  ? 'bg-emerald-600 text-white shadow-md shadow-emerald-600/20'
                  : 'bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 hover:bg-emerald-600 hover:text-white'
              }`}
            >
              पूर्ण भुगतान ({metrics.paidFullCount})
            </button>
          </div>

          {/* Right Controls: Admin View Switcher (Table/Big Photo/Standard), Sort, Date Range & Reset */}
          <div className="flex items-center gap-2 self-end sm:self-auto flex-wrap">
            {!isMember && (
              <>
                <div className="flex items-center p-0.5 rounded-xl bg-black/20 border border-white/10 overflow-x-auto max-w-full">
                  <button
                    type="button"
                    onClick={() => setInstallmentCardStyle('TABLE')}
                    className={`px-2.5 py-1.5 rounded-lg text-[10px] font-black uppercase transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                      installmentCardStyle === 'TABLE'
                        ? 'bg-indigo-500 text-white shadow-xs'
                        : 'text-slate-400 hover:text-white'
                    }`}
                    title="Management Table Ledger View"
                  >
                    📊 Table
                  </button>
                  <button
                    type="button"
                    onClick={() => setInstallmentCardStyle('STANDARD')}
                    className={`px-2.5 py-1.5 rounded-lg text-[10px] font-black uppercase transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                      installmentCardStyle === 'STANDARD'
                        ? 'bg-amber-500 text-slate-950 shadow-xs'
                        : 'text-slate-400 hover:text-white'
                    }`}
                    title="Compact Card View (Auto-saved)"
                  >
                    📋 Compact
                  </button>
                  <button
                    type="button"
                    onClick={() => setInstallmentCardStyle('BIG_PHOTO')}
                    className={`px-2.5 py-1.5 rounded-lg text-[10px] font-black uppercase transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                      installmentCardStyle === 'BIG_PHOTO'
                        ? 'bg-emerald-500 text-slate-950 shadow-xs'
                        : 'text-slate-400 hover:text-white'
                    }`}
                    title="Big Photo Card View (Auto-saved)"
                  >
                    🖼️ Big Photo
                  </button>
                  <button
                    type="button"
                    onClick={() => setInstallmentCardStyle('CYCLES')}
                    className={`px-2.5 py-1.5 rounded-lg text-[10px] font-black uppercase transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                      installmentCardStyle === 'CYCLES'
                        ? 'bg-cyan-500 text-slate-950 shadow-xs'
                        : 'text-slate-400 hover:text-white'
                    }`}
                    title="पुरानी पूर्ण रसीद बनाम नई किश्त रसीद चक्र दृश्य"
                  >
                    🔄 Member Cycles
                  </button>
                </div>

                <select
                  value={sortBy}
                  onChange={e => setSortBy(e.target.value as any)}
                  className={`px-2.5 py-1.5 rounded-xl text-xs font-bold border outline-none shrink-0 cursor-pointer ${inputBg}`}
                  title="Sort Installment Accounts"
                >
                  <option value="OVERDUE_FIRST">⚡ देरी / बकाया पहले (Priority)</option>
                  <option value="DUE_DESC">💰 सर्वाधिक बकाया (High Due)</option>
                  <option value="NEXT_DUE_ASC">⏰ नज़दीकी देय तिथि (Due Soon)</option>
                  <option value="NAME_ASC">🔤 नाम (A-Z)</option>
                  <option value="SEAT_ASC">🪑 सीट नंबर (1-999)</option>
                </select>
              </>
            )}

            <select
              value={dateRangeFilter}
              onChange={e => setDateRangeFilter(e.target.value as any)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold border outline-none shrink-0 cursor-pointer ${inputBg} ${
                dateRangeFilter !== 'ALL' ? 'border-amber-500/50 text-amber-300' : ''
              }`}
            >
              <option value="ALL">📅 सभी तारीखें</option>
              <option value="TODAY">आज देय (Due Today)</option>
              <option value="WEEK">इस सप्ताह (This Week)</option>
              <option value="MONTH">इस माह (This Month)</option>
            </select>

            {isAnyFilterActive && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="px-2.5 py-1.5 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 border border-rose-500/30 text-xs font-bold transition-all flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                title="सभी फ़िल्टर रीसेट करें"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>फ़िल्टर रीसेट</span>
              </button>
            )}
          </div>
        </div>

        {/* Row 3: Active Filters & Summary Badges */}
        {isAnyFilterActive && (
          <div className="flex items-center gap-2 flex-wrap pt-1 text-[11px]">
            <span className={`font-bold ${subTextColor}`}>सक्रिय फ़िल्टर (Active):</span>
            
            {managerFilter !== 'ALL' && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-amber-500/15 border border-amber-500/30 text-amber-300 font-bold">
                <UserCheck className="w-3 h-3" />
                <span>व्यवस्थापक: {availableManagers.find(m => m.id === managerFilter)?.name || managerFilter}</span>
                <button onClick={() => setManagerFilter('ALL')} className="hover:text-white ml-0.5"><X className="w-3 h-3" /></button>
              </span>
            )}

            {cabinFilter !== 'ALL' && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-indigo-500/15 border border-indigo-500/30 text-indigo-300 font-bold">
                <Building2 className="w-3 h-3" />
                <span>केबिन: {cabinFilter === 'NO_CABIN' ? 'बिना केबिन' : cabinFilter}</span>
                <button onClick={() => setCabinFilter('ALL')} className="hover:text-white ml-0.5"><X className="w-3 h-3" /></button>
              </span>
            )}

            {statusFilter !== 'ALL' && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 font-bold">
                <span>स्थिति: {statusFilter === 'DUE' ? 'बकाया बाकी' : statusFilter === 'OVERDUE' ? 'समय सीमा पार' : 'पूर्ण भुगतान'}</span>
                <button onClick={() => setStatusFilter('ALL')} className="hover:text-white ml-0.5"><X className="w-3 h-3" /></button>
              </span>
            )}

            {dateRangeFilter !== 'ALL' && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-cyan-500/15 border border-cyan-500/30 text-cyan-300 font-bold">
                <Calendar className="w-3 h-3" />
                <span>अवधि: {dateRangeFilter === 'TODAY' ? 'आज' : dateRangeFilter === 'WEEK' ? 'इस सप्ताह' : 'इस माह'}</span>
                <button onClick={() => setDateRangeFilter('ALL')} className="hover:text-white ml-0.5"><X className="w-3 h-3" /></button>
              </span>
            )}

            <span className={`ml-auto font-black text-xs ${textColor}`}>
              दिखाए गए परिणाम: <span className="text-amber-400">{filteredBookings.length}</span> / {installmentBookings.length}
            </span>
          </div>
        )}
      </div>

      {/* Installment Records Table / List */}
      {filteredBookings.length === 0 ? (
        <div className={`p-10 rounded-2xl border text-center ${cardBg} space-y-3`}>
          <div className="w-12 h-12 rounded-2xl bg-amber-500/10 text-amber-500 flex items-center justify-center mx-auto">
            <Coins className="w-6 h-6" />
          </div>
          <h3 className={`text-base font-black ${textColor}`}>कोई किश्त रिकॉर्ड नहीं मिला (No Installments Found)</h3>
          <p className={`text-xs ${subTextColor} max-w-md mx-auto`}>
            कोई भी किश्त वाला रिकॉर्ड इस फ़िल्टर में नहीं मिला। {isMember ? 'कृपया फ़िल्टर रीसेट करें।' : 'सदस्यता फॉर्म या लेजर एडिटर में किश्त स्विच ऑन करके किश्त बनाई जा सकती है।'}
          </p>
        </div>
      ) : !isMember && installmentCardStyle === 'CYCLES' ? (
        /* MEMBER RECEIPT CYCLES VIEW: Clear Prior Completed Receipt vs Renewed/Active Installment Receipt Comparison */
        <div className="space-y-4">
          {cyclesBatch.visibleItems.map(group => {
              const u = group.user;
              const directPhoto = u?.photoUrl ? convertGoogleDriveUrlToDirect(u.photoUrl) : '';
              return (
                <div key={group.memberKey} className={`p-4 sm:p-5 rounded-2xl border ${cardBg} space-y-3`}>
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-white/10">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-11 h-12 rounded-xl overflow-hidden border border-amber-500/40 bg-slate-900 flex items-center justify-center shrink-0">
                        {directPhoto ? (
                          <img src={directPhoto} alt={u?.name || 'M'} referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                        ) : (
                          <span className="text-sm font-black text-amber-400">{(u?.name || 'M').charAt(0).toUpperCase()}</span>
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h4 className={`font-black text-sm sm:text-base truncate ${textColor}`}>{u?.name || 'Member'}</h4>
                          <span className="px-2 py-0.5 rounded-full text-[9.5px] font-black bg-cyan-500/15 text-cyan-400 border border-cyan-500/30">
                            {group.orderedBookings.length} रसीद चक्र (Cycles)
                          </span>
                          {group.hasCompletedAndRenewed && (
                            <span className="px-2 py-0.5 rounded-full text-[9.5px] font-black bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                              ✓ पिछली किश्त पूर्ण → नई किश्त रसीद सक्रिय
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] font-mono text-slate-400">📞 {u?.phone || 'No Phone'}</p>
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {group.orderedBookings.map((b, cIdx) => {
                      const s = seats.find(st => st.id === b.seatId || st.seatNumber === b.seatId);
                      const tot = getBookingTotalFee(b);
                      const pd = getBookingPaidAmount(b);
                      const due = getBookingDueAmount(b);
                      const insts = getBookingInstallmentsList(b);
                      const isPrevCompleted = due <= 0 && cIdx < group.orderedBookings.length - 1;
                      const isNewCycle = cIdx > 0 && group.orderedBookings.slice(0, cIdx).some(prev => getBookingDueAmount(prev) <= 0);

                      return (
                        <div
                          key={b.id}
                          className={`p-3.5 rounded-2xl border space-y-2.5 ${
                            isPrevCompleted
                              ? isDark ? 'bg-emerald-950/15 border-emerald-500/30' : 'bg-emerald-50/70 border-emerald-200'
                              : isNewCycle
                                ? isDark ? 'bg-amber-950/15 border-amber-500/40' : 'bg-amber-50/70 border-amber-300'
                                : isDark ? 'bg-black/25 border-white/10' : 'bg-slate-50 border-slate-200'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className={`px-2 py-0.5 rounded-md text-[9.5px] font-black uppercase ${
                                  isPrevCompleted
                                    ? 'bg-emerald-600 text-white'
                                    : isNewCycle
                                      ? 'bg-amber-500 text-slate-950'
                                      : 'bg-indigo-500/20 text-indigo-400 border border-indigo-500/30'
                                }`}>
                                  {isPrevCompleted
                                    ? `चक्र #${cIdx + 1}: पूर्व किश्त पूर्ण`
                                    : isNewCycle
                                      ? `चक्र #${cIdx + 1}: नई रिन्यूअल किश्त`
                                      : `रसीद चक्र #${cIdx + 1}`}
                                </span>
                                <span className="text-xs font-mono font-black text-amber-500">
                                  🧾 #{b.receiptNo || b.id.slice(-6).toUpperCase()}
                                </span>
                              </div>
                              <p className="text-[10px] text-slate-400 mt-1">
                                {b.startDate ? `${toISTDateStr(b.startDate)} → ${toISTDateStr(b.endDate)}` : ''}
                                {s ? ` • 🪑 #${formatCleanSeatNumber(s.seatNumber, seats)}` : ''}
                              </p>
                            </div>
                            {due > 0 ? (
                              <button
                                type="button"
                                onClick={() => handleOpenPay(b)}
                                className="px-2.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-[10px] font-black flex items-center gap-1 cursor-pointer shrink-0"
                              >
                                <Coins className="w-3 h-3" /> किश्त भरें
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setExpandedHistoryBookingId(expandedHistoryBookingId === b.id ? null : b.id)}
                                className="px-2.5 py-1.5 rounded-lg bg-emerald-500/15 text-emerald-500 border border-emerald-500/30 text-[10px] font-black flex items-center gap-1 cursor-pointer shrink-0"
                              >
                                <Eye className="w-3 h-3" /> विवरण ({insts.length})
                              </button>
                            )}
                          </div>

                          <div className="grid grid-cols-3 gap-2 text-center text-xs pt-1 border-t border-white/5 tabular-nums">
                            <div>
                              <span className="text-[8.5px] text-slate-400 block">कुल फीस</span>
                              <span className={`font-black ${textColor}`}>₹{tot.toLocaleString()}</span>
                            </div>
                            <div>
                              <span className="text-[8.5px] text-emerald-500 block">जमा ({insts.length} किश्त)</span>
                              <span className="font-black text-emerald-500">₹{pd.toLocaleString()}</span>
                            </div>
                            <div>
                              <span className="text-[8.5px] text-rose-400 block">बकाया</span>
                              <span className={`font-black ${due > 0 ? 'text-rose-500' : 'text-emerald-500'}`}>₹{due.toLocaleString()}</span>
                            </div>
                          </div>

                          {insts.length > 0 && (
                            <div className="flex items-center gap-1.5 flex-wrap pt-1">
                              {insts.map((inst, kIdx) => (
                                <button
                                  key={inst.id || kIdx}
                                  type="button"
                                  onClick={() => setSelectedInstallmentDetail({
                                    installment: inst,
                                    booking: b,
                                    user: u,
                                    seat: s,
                                    index: kIdx,
                                    totalCount: insts.length
                                  })}
                                  className={`px-2 py-1 rounded-lg border text-[10px] font-bold cursor-pointer transition-all tabular-nums ${
                                    isDark ? 'bg-black/40 border-white/10 hover:border-amber-500/50 text-slate-200' : 'bg-white border-slate-200 hover:border-amber-400 text-slate-800'
                                  }`}
                                >
                                  #{inst.installmentNumber || kIdx + 1}: ₹{Number(inst.paidAmount || inst.amount || 0).toLocaleString()} ({inst.paidDate || inst.date || '-'})
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          <LoadNextBatchBar
            shownCount={cyclesBatch.shownCount}
            totalCount={cyclesBatch.totalCount}
            remainingCount={cyclesBatch.remainingCount}
            nextBatchSize={cyclesBatch.nextBatchSize}
            hasMore={cyclesBatch.hasMore}
            isSearchBypassActive={cyclesBatch.isSearchBypassActive}
            canCollapse={cyclesBatch.canCollapse}
            batchSize={cyclesBatch.batchSize}
            itemLabel="member cycles"
            theme={theme}
            isDark={isDark}
            onLoadNext={cyclesBatch.loadNextBatch}
            onCollapse={cyclesBatch.resetToInitial}
          />
        </div>
      ) : !isMember && installmentCardStyle === 'TABLE' ? (
        /* ADMIN MANAGEMENT LEDGER TABLE VIEW */
        <div className={`rounded-2xl border overflow-hidden ${cardBg}`}>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className={`border-b text-[10px] font-black uppercase tracking-wider ${
                  isDark ? 'bg-black/40 border-white/10 text-slate-400' : 'bg-slate-50 border-slate-200 text-slate-500'
                }`}>
                  <th className="p-3">Student &amp; Phone</th>
                  <th className="p-3">Seat / Cabin</th>
                  <th className="p-3">Manager</th>
                  <th className="p-3 text-right">Total Fee</th>
                  <th className="p-3 text-right">Paid</th>
                  <th className="p-3 text-right">Due Balance</th>
                  <th className="p-3">Next Due &amp; Status</th>
                  <th className="p-3 text-right">Quick Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5 dark:divide-white/5">
                {bookingsBatch.visibleItems.map(b => {
                  const user = users.find(u => u.id === b.userId);
                  const seat = seats.find(s => s.id === b.seatId || s.seatNumber === b.seatId);
                  const totalFee = getBookingTotalFee(b);
                  const paid = getBookingPaidAmount(b);
                  const due = getBookingDueAmount(b);
                  const pct = totalFee > 0 ? Math.min(100, Math.round((paid / totalFee) * 100)) : 100;
                  const isOverdue = due > 0 && b.nextDueDate && b.nextDueDate < todayStr;
                  const mgrName = getBookingManagerDisplay(b, user);
                  const directPhoto = user?.photoUrl ? convertGoogleDriveUrlToDirect(user.photoUrl) : '';
                  const cycleMeta = bookingCycleMetaMap.get(b.id);

                  return (
                    <tr
                      key={`fee-tbl-${b.id}`}
                      className={`transition-colors ${
                        isOverdue
                          ? 'bg-rose-500/5 hover:bg-rose-500/10'
                          : isDark ? 'hover:bg-white/5' : 'hover:bg-slate-50'
                      }`}
                    >
                      <td className="p-3 min-w-[190px]">
                        <div className="flex items-center gap-2.5">
                          <button
                            type="button"
                            onClick={() => openStudentPhotoLightbox({
                              photoUrl: user?.photoUrl || '',
                              studentName: user?.name,
                              studentPhone: user?.phone,
                              seatNumber: seat?.seatNumber,
                              cabinId: seat?.cabinId,
                              paidAmount: paid,
                              totalAmount: totalFee,
                              dueAmount: due,
                              receiptNo: b.receiptNo || b.id,
                              user: user || null,
                              booking: b,
                              seat: seat || null
                            })}
                            className="w-9 h-9 rounded-xl overflow-hidden border border-amber-500/30 shrink-0 bg-slate-900 flex items-center justify-center cursor-pointer"
                          >
                            {directPhoto ? (
                              <img src={directPhoto} alt={user?.name || 'M'} referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                            ) : (
                              <span className="text-xs font-black text-amber-400">{(user?.name || 'M').charAt(0).toUpperCase()}</span>
                            )}
                          </button>
                          <div className="min-w-0">
                            <div className={`font-black truncate max-w-[160px] ${textColor}`}>{user?.name || 'Member'}</div>
                            <div className="text-[10px] font-mono text-slate-400">{user?.phone || `#${b.receiptNo || b.id}`}</div>
                            {cycleMeta?.hasPriorCompleted && (
                              <span className="inline-block mt-0.5 px-1.5 py-0.2 rounded bg-cyan-500/15 text-cyan-400 border border-cyan-500/30 text-[8.5px] font-black">
                                🔄 पूर्व #{cycleMeta.priorCompletedReceipts[cycleMeta.priorCompletedReceipts.length - 1].receiptNo} पूर्ण → नई रसीद #{b.receiptNo || b.id.slice(-5)}
                              </span>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="p-3 whitespace-nowrap tabular-nums">
                        {seat ? (
                          <span className="px-2 py-0.5 rounded-md text-[10px] font-black bg-amber-500/15 text-amber-700 dark:text-amber-400 border border-amber-500/30">
                            #{formatCleanSeatNumber(seat.seatNumber, seats)} • Cab {seat.cabinId || '-'}
                          </span>
                        ) : (
                          <span className="text-[10px] text-slate-500 dark:text-slate-400">No Seat</span>
                        )}
                      </td>
                      <td className="p-3 whitespace-nowrap text-[11px] font-bold text-slate-600 dark:text-slate-400">
                        {mgrName || '—'}
                      </td>
                      <td className={`p-3 text-right whitespace-nowrap font-black tabular-nums ${textColor}`}>
                        ₹{totalFee.toLocaleString()}
                      </td>
                      <td className="p-3 text-right whitespace-nowrap font-black tabular-nums text-emerald-600 dark:text-emerald-400">
                        ₹{paid.toLocaleString()}
                        <span className="block text-[9px] text-slate-500 dark:text-slate-400">{pct}%</span>
                      </td>
                      <td className={`p-3 text-right whitespace-nowrap font-black tabular-nums ${due > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400'}`}>
                        ₹{due.toLocaleString()}
                      </td>
                      <td className="p-3 whitespace-nowrap">
                        {due <= 0 ? (
                          <span className="px-2 py-0.5 rounded-full text-[9.5px] font-black bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30">
                            Paid in Full
                          </span>
                        ) : (
                          <div>
                            <span className={`px-2 py-0.5 rounded-full text-[9.5px] font-black ${
                              isOverdue
                                ? 'bg-rose-500/20 text-rose-700 dark:text-rose-400 border border-rose-500/40'
                                : 'bg-amber-500/20 text-amber-700 dark:text-amber-400 border border-amber-500/30'
                            }`}>
                              {isOverdue ? 'Overdue' : 'Due'}
                            </span>
                            <div className="text-[10px] text-slate-500 dark:text-slate-400 font-mono mt-0.5 tabular-nums">
                              {b.nextDueDate ? new Date(b.nextDueDate).toLocaleDateString('hi-IN', { day: '2-digit', month: 'short' }) : 'Not Set'}
                            </div>
                          </div>
                        )}
                      </td>
                      <td className="p-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          {due > 0 ? (
                            <button
                              type="button"
                              onClick={() => handleOpenPay(b)}
                              className="px-2.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-[10.5px] flex items-center gap-1 cursor-pointer"
                            >
                              <Coins className="w-3 h-3" />
                              <span>Pay</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setInstallmentCardStyle('BIG_PHOTO');
                                setExpandedHistoryBookingId(b.id);
                              }}
                              className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-black text-[10.5px] flex items-center gap-1 cursor-pointer"
                              title="इस रसीद की सभी किश्तों का विवरण देखें"
                            >
                              <Eye className="w-3 h-3" />
                              <span>विवरण देखें</span>
                            </button>
                          )}
                          {user?.phone && (
                            <button
                              type="button"
                              onClick={() => setWhatsAppModalData({
                                booking: b,
                                user,
                                seat,
                                mode: due <= 0 ? 'COMPLETED' : 'DUE_REMINDER'
                              })}
                              className="p-1.5 rounded-lg bg-emerald-500/15 text-emerald-400 hover:bg-emerald-500 hover:text-white cursor-pointer"
                              title="Send WhatsApp Slip / Reminder"
                            >
                              <MessageCircle className="w-3.5 h-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setPreSelectedHistoryMemberId(b.userId);
                              setActiveSubTab('PAYMENT_HISTORY');
                            }}
                            className="p-1.5 rounded-lg bg-indigo-500/15 text-indigo-400 hover:bg-indigo-500 hover:text-white cursor-pointer"
                            title="View Payment Timeline"
                          >
                            <History className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <LoadNextBatchBar
            shownCount={bookingsBatch.shownCount}
            totalCount={bookingsBatch.totalCount}
            remainingCount={bookingsBatch.remainingCount}
            nextBatchSize={bookingsBatch.nextBatchSize}
            hasMore={bookingsBatch.hasMore}
            isSearchBypassActive={bookingsBatch.isSearchBypassActive}
            canCollapse={bookingsBatch.canCollapse}
            batchSize={bookingsBatch.batchSize}
            itemLabel="installment accounts"
            theme={theme}
            isDark={isDark}
            onLoadNext={bookingsBatch.loadNextBatch}
            onCollapse={bookingsBatch.resetToInitial}
            className="mx-3 mb-3"
          />
        </div>
      ) : (
        <div className={installmentCardStyle === 'BIG_PHOTO' ? 'grid grid-cols-1 lg:grid-cols-2 gap-4' : 'space-y-3'}>
          {bookingsBatch.visibleItems.map(b => {
            const cycleMeta = bookingCycleMetaMap.get(b.id);
            const user = users.find(u => u.id === b.userId);
            const seat = seats.find(s => s.id === b.seatId || s.seatNumber === b.seatId);
            const totalFee = getBookingTotalFee(b);
            const paid = getBookingPaidAmount(b);
            const due = getBookingDueAmount(b);
            const breakdown = getBookingInstallmentBreakdown(b);
            const progressPercent = totalFee > 0 ? Math.min(100, Math.round((paid / totalFee) * 100)) : 100;
            const isOverdue = due > 0 && b.nextDueDate && b.nextDueDate < todayStr;
            const isDueToday = due > 0 && b.nextDueDate === todayStr;
            const isExpanded = expandedHistoryBookingId === b.id;

            return (
              <div
                key={b.id}
                className={`p-4 sm:p-5 rounded-2xl border transition-all ${cardBg} ${
                  due > 0 ? (isOverdue ? 'border-amber-500/50' : 'border-rose-500/30') : 'border-emerald-500/20'
                } space-y-3 flex flex-col justify-between ${isExpanded ? 'col-span-full' : ''}`}
              >
                {/* Top Row: User + Financial Summary */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-3.5">
                    {/* Member Photo Thumbnail (Click to view full photo & details) */}
                    {(() => {
                      const rawPhoto = user?.photoUrl || '';
                      const directPhoto = rawPhoto ? convertGoogleDriveUrlToDirect(rawPhoto) : '';
                      const photoSizeClass = installmentCardStyle === 'BIG_PHOTO' ? 'w-20 h-26 sm:w-24 sm:h-32 rounded-2xl' : 'w-14 h-18 rounded-xl';

                      const handleOpenPhoto = (e: React.MouseEvent) => {
                        e.stopPropagation();
                        openStudentPhotoLightbox({
                          photoUrl: rawPhoto,
                          studentName: user?.name,
                          studentPhone: user?.phone,
                          seatNumber: seat?.seatNumber,
                          cabinId: seat?.cabinId,
                          status: due > 0 ? (isOverdue ? 'OVERDUE' : 'DUE') : 'PAID',
                          planType: b.bookingType || 'Installment Plan',
                          membershipType: b.bookingType || 'Standard Plan',
                          startDate: b.startDate,
                          entryDate: b.timestamp || b.startDate || user?.joinedDate,
                          expiryDate: b.endDate,
                          durationMonths: b.durationMonths,
                          paidAmount: paid,
                          totalAmount: totalFee,
                          dueAmount: due,
                          receiptNo: b.receiptNo || b.id,
                          approvedBy: b.approvedBy || (b as any).recordedByName,
                          receiptBookName: b.receiptBookName,
                          drivePhotoId: user?.drivePhotoId,
                          drivePhotoUrl: user?.drivePhotoUrl,
                          user: user || null,
                          booking: b,
                          seat: seat || null
                        });
                      };

                      return (
                        <button
                          type="button"
                          onClick={handleOpenPhoto}
                          className="relative group shrink-0 rounded-2xl overflow-hidden cursor-pointer focus:outline-none focus:ring-2 focus:ring-amber-500"
                          title="बड़ा फोटो देखें (Click to view full photo & member details)"
                        >
                          {directPhoto ? (
                            <div className={`${photoSizeClass} overflow-hidden border-2 border-amber-500/40 hover:border-amber-400 group-hover:scale-105 transition-all shadow-md bg-slate-950 flex items-center justify-center`}>
                              <img 
                                src={directPhoto} 
                                alt={user?.name || 'Member'}
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-cover select-none"
                                loading="lazy"
                              />
                              <div className="absolute inset-0 bg-black/25 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                                <Eye className="w-4 h-4 text-white drop-shadow" />
                              </div>
                            </div>
                          ) : (
                            <div className={`${photoSizeClass} border border-dashed flex flex-col items-center justify-center text-white shrink-0 shadow-sm ${
                              due > 0 ? (isOverdue ? 'bg-amber-600/30 border-amber-500/50' : 'bg-brand-600/30 border-brand-500/50') : 'bg-emerald-600/30 border-emerald-500/50'
                            }`}>
                              <UserRound className="w-6 h-6 opacity-70" />
                              <span className="text-[9px] font-black uppercase mt-1 tracking-tighter">
                                {(user?.name || 'M').charAt(0).toUpperCase()}
                              </span>
                            </div>
                          )}
                          {directPhoto && (
                            <span className="absolute -bottom-1 -right-1 p-1 rounded-full bg-amber-500 text-slate-950 shadow-xs border border-white dark:border-slate-900">
                              <Eye className="w-3 h-3" />
                            </span>
                          )}
                        </button>
                      );
                    })()}
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <h4 className={`font-black text-sm ${textColor}`}>
                          {user?.name || 'Member'}
                        </h4>
                        {seat ? (
                          <span className="px-2 py-0.5 rounded-md text-[9px] font-black bg-amber-500/15 text-amber-700 dark:text-amber-400 border border-amber-500/30 flex items-center gap-1">
                            <span>🪑 #{formatCleanSeatNumber(seat.seatNumber, seats)}</span>
                            <span>•</span>
                            <span>🏛️ {seat.cabinId ? (seat.cabinId.toUpperCase().startsWith('CABIN') ? seat.cabinId : `Cabin ${seat.cabinId}`) : 'General'}</span>
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-md text-[9px] font-bold bg-slate-200/70 dark:bg-white/5 text-slate-600 dark:text-slate-400">
                            No Seat
                          </span>
                        )}
                        {(() => {
                          const mgrName = getBookingManagerDisplay(b, user);
                          return mgrName ? (
                            <span className="px-2 py-0.5 rounded-md text-[9px] font-bold bg-blue-500/10 text-blue-700 dark:text-blue-400 border border-blue-500/20 flex items-center gap-1">
                              <UserCheck className="w-2.5 h-2.5" />
                              <span>{mgrName}</span>
                            </span>
                          ) : null;
                        })()}
                        <span className={`px-2 py-0.5 rounded-full text-[8.5px] font-black uppercase ${
                          due === 0
                            ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30'
                            : isOverdue
                              ? 'bg-rose-500/20 text-rose-700 dark:text-rose-400 border border-rose-500/40 animate-pulse'
                              : 'bg-amber-500/20 text-amber-700 dark:text-amber-400 border border-amber-500/30'
                        }`}>
                          {due === 0 ? '✓ पूर्ण भुगतान (Paid in Full)' : isOverdue ? '⚠️ किश्त समय सीमा पार (Overdue)' : '⏳ किश्त बाकी (Pending Due)'}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 text-[10px] text-slate-500 dark:text-slate-400 mt-0.5 flex-wrap">
                        <span>📞 {user?.phone || 'No Phone'}</span>
                        <span>•</span>
                        <span>रसीद: #{b.receiptNo || b.id}</span>
                        {b.startDate && b.endDate && (
                          <>
                            <span>•</span>
                            <span>
                              {new Date(b.startDate).toLocaleDateString()} - {new Date(b.endDate).toLocaleDateString()}
                            </span>
                          </>
                        )}
                      </div>
                      {cycleMeta && (cycleMeta.hasPriorCompleted || cycleMeta.hasNewerActive) && (
                        <div className="mt-1.5 flex items-center gap-1.5 flex-wrap">
                          {cycleMeta.hasPriorCompleted && (
                            <span className="px-2 py-0.5 rounded-md bg-cyan-500/15 text-cyan-400 border border-cyan-500/30 text-[9.5px] font-black flex items-center gap-1">
                              <Sparkles className="w-3 h-3" />
                              <span>
                                पूर्व रसीद #{cycleMeta.priorCompletedReceipts[cycleMeta.priorCompletedReceipts.length - 1].receiptNo} (₹{cycleMeta.priorCompletedReceipts[cycleMeta.priorCompletedReceipts.length - 1].paid.toLocaleString()} पूर्ण) के बाद नई किश्त रसीद (चक्र #{cycleMeta.cycleNumber})
                              </span>
                            </span>
                          )}
                          {cycleMeta.hasNewerActive && (
                            <span className="px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 text-[9.5px] font-black">
                              ✓ चक्र #{cycleMeta.cycleNumber} पूर्ण • आगे नई रसीद सक्रिय
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Actions Right */}
                  <div className="flex items-center gap-2 self-end sm:self-center flex-wrap">
                    {/* WhatsApp Dispatch Button (Works for BOTH Due and Completed!) */}
                    {user?.phone && (
                      <button
                        type="button"
                        onClick={() => setWhatsAppModalData({
                          booking: b,
                          user,
                          seat,
                          mode: due <= 0 ? 'COMPLETED' : 'DUE_REMINDER'
                        })}
                        className={`px-2.5 py-1.5 rounded-xl border text-xs font-black transition-all flex items-center gap-1.5 cursor-pointer active:scale-95 ${
                          due <= 0 
                            ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500 hover:text-white'
                            : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-500 hover:text-white'
                        }`}
                        title={due <= 0 ? "पूर्ण चुकता व्हाट्सएप रसीद व विवरण भेजें / एडिट करें" : "किश्त बकाया तकाजा व विवरण भेजें / एडिट करें"}
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        <span>{due <= 0 ? 'व्हाट्सएप रसीद (Slip)' : 'तकाजा/ब्योरा भेजें'}</span>
                      </button>
                    )}

                    {!isMember ? (
                      due > 0 ? (
                        <button
                          type="button"
                          onClick={() => handleOpenPay(b)}
                          className="px-3.5 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-black transition-all flex items-center gap-1.5 shadow-md shadow-amber-500/20 cursor-pointer"
                          title="Record Installment Payment"
                        >
                          <Coins className="w-3.5 h-3.5" />
                          <span>किश्त भरें (Pay)</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setExpandedHistoryBookingId(isExpanded ? null : b.id)}
                          className="px-3 py-1.5 min-h-[36px] rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white border border-emerald-400/40 text-xs font-black flex items-center gap-1.5 cursor-pointer shadow-sm"
                          title="पूर्ण रसीद की सभी किश्तों का विवरण देखें"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>{isExpanded ? 'विवरण छुपाएं' : `पूर्ण • विवरण देखें (${Array.isArray(b.installments) ? b.installments.length : 1})`}</span>
                        </button>
                      )
                    ) : (
                      due > 0 ? (
                        <span className="px-3 py-1.5 rounded-xl bg-rose-500/15 text-rose-700 dark:text-rose-400 border border-rose-500/30 text-xs font-black flex items-center gap-1.5">
                          <Clock className="w-3.5 h-3.5" />
                          <span>बकाया: ₹{due.toLocaleString()}</span>
                        </span>
                      ) : (
                        <span className="px-3 py-1.5 rounded-xl bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30 text-xs font-black flex items-center gap-1.5">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>पूर्ण चुकता (Paid)</span>
                        </span>
                      )
                    )}
                  </div>
                </div>

                {/* Progress & Financial Bar */}
                <div className={`p-3 rounded-xl ${isDark ? 'bg-black/20 border-white/5' : 'bg-slate-50 border-slate-200/80'} border space-y-2`}>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                    <div>
                      <span className={`text-[9px] font-black uppercase ${subTextColor}`}>कुल कोर्स फीस (Total)</span>
                      <p className={`text-sm font-black tabular-nums ${textColor}`}>₹{totalFee.toLocaleString()}</p>
                    </div>
                    <div>
                      <span className="text-[9px] font-black uppercase text-emerald-600 dark:text-emerald-400">अब तक जमा (Paid)</span>
                      <p className="text-sm font-black tabular-nums text-emerald-600 dark:text-emerald-400">₹{paid.toLocaleString()}</p>
                      {breakdown.isMulti && (
                        <p className="text-[9.5px] font-mono font-bold text-emerald-700 dark:text-emerald-400/80">
                          ({breakdown.expression})
                        </p>
                      )}
                    </div>
                    <div>
                      <span className={`text-[9px] font-black uppercase ${due > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-slate-500 dark:text-slate-400'}`}>
                        बकाया राशि (Remaining Due)
                      </span>
                      <p className={`text-sm font-black tabular-nums ${due > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-slate-500 dark:text-slate-400'}`}>
                        ₹{due.toLocaleString()}
                      </p>
                    </div>
                    <div>
                      <span className={`text-[9px] font-black uppercase ${isOverdue ? 'text-amber-700 dark:text-amber-400' : subTextColor}`}>
                        कब तक देंगे (Due Date)
                      </span>
                      <div className="flex items-center gap-1">
                        <Clock className={`w-3.5 h-3.5 ${isOverdue ? 'text-rose-600 dark:text-rose-400' : 'text-amber-600 dark:text-amber-400'}`} />
                        <p className={`text-xs font-black tabular-nums ${
                          isOverdue ? 'text-rose-600 dark:text-rose-400' : isDueToday ? 'text-amber-700 dark:text-amber-400' : textColor
                        }`}>
                          {b.nextDueDate ? new Date(b.nextDueDate).toLocaleDateString('hi-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : 'निर्धारित नहीं'}
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Visual Progress Bar */}
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[9px] font-bold text-slate-500 dark:text-slate-400 tabular-nums">
                      <span>भुगतान प्रगति ({progressPercent}%)</span>
                      <span>शेष: ₹{due.toLocaleString()}</span>
                    </div>
                    <div className={`w-full h-2 rounded-full overflow-hidden ${isDark ? 'bg-black/30' : 'bg-slate-200'}`}>
                      <div
                        className={`h-full transition-all duration-500 rounded-full ${
                          progressPercent >= 100
                            ? 'bg-emerald-500'
                            : progressPercent >= 50
                              ? 'bg-amber-500'
                              : 'bg-rose-500'
                        }`}
                        style={{ width: `${progressPercent}%` }}
                      />
                    </div>
                  </div>

                  {b.installmentNotes && (
                    <p className={`text-[10px] italic ${subTextColor} border-t ${isDark ? 'border-white/5' : 'border-slate-200'} pt-1.5`}>
                      📝 टिप्पणी: {b.installmentNotes}
                    </p>
                  )}
                </div>

                {/* Installment History Toggle */}
                {Array.isArray(b.installments) && b.installments.length > 0 && (
                  <div>
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <button
                        type="button"
                        onClick={() => setExpandedHistoryBookingId(isExpanded ? null : b.id)}
                        className="text-[10px] font-black text-amber-500 hover:underline flex items-center gap-1 cursor-pointer"
                      >
                        <History className="w-3.5 h-3.5" />
                        <span>
                          {isExpanded ? 'किश्त इतिहास छुपाएं' : `किश्त इतिहास देखें (${b.installments.length} किश्तें जमा)`}
                        </span>
                        {isExpanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setPreSelectedHistoryMemberId(b.userId);
                          setActiveSubTab('PAYMENT_HISTORY');
                        }}
                        className="text-[10px] font-bold text-amber-400 hover:text-amber-300 flex items-center gap-1 cursor-pointer bg-amber-500/10 px-2 py-0.5 rounded-md border border-amber-500/20"
                        title="View complete chronological payment timeline for this member"
                      >
                        <History className="w-3 h-3" />
                        <span>📜 विस्तृत टाइमलाइन देखें</span>
                      </button>
                    </div>

                    {isExpanded && (
                      <div className="mt-2 space-y-1.5 animate-in slide-in-from-top-1 duration-200">
                        {b.installments.map((inst, iIdx) => {
                          const instAmt = Number(inst.paidAmount || inst.amount || 0);
                          const isDeleting = deletingInstId === inst.id;
                          return (
                            <div
                              key={inst.id || iIdx}
                              className={`p-2.5 rounded-xl text-xs flex items-center justify-between border transition-all ${
                                isDark ? 'bg-black/40 border-white/5 hover:border-amber-500/30' : 'bg-white border-slate-200 hover:border-amber-400/50'
                              }`}
                            >
                              <div 
                                onClick={() => setSelectedInstallmentDetail({
                                  installment: inst,
                                  booking: b,
                                  user,
                                  seat,
                                  index: iIdx,
                                  totalCount: b.installments.length
                                })}
                                className="flex items-center gap-2 cursor-pointer flex-1 min-w-0 pr-2"
                                title="क्लिक करें: मोबाइल स्क्रीन पर किश्त की पूरी रसीद व विवरण देखें (Click to view full detail)"
                              >
                                <span className="px-2.5 py-1 rounded-lg bg-gradient-to-r from-amber-500 to-yellow-400 text-slate-950 font-black text-xs shadow-sm shadow-amber-500/20 flex items-center gap-1 border border-amber-300 shrink-0">
                                  <Coins className="w-3 h-3" />
                                  <span>किश्त #{inst.installmentNumber || (iIdx + 1)}</span>
                                </span>
                                <div className="min-w-0">
                                  <p className={`font-black text-xs ${textColor} flex items-center gap-1.5 flex-wrap tabular-nums`}>
                                    <span className="text-emerald-600 dark:text-emerald-400 font-bold">₹{instAmt.toLocaleString()}</span>
                                    <span className="text-[9px] font-bold text-slate-500 dark:text-slate-400">
                                      ({inst.paymentMode || 'CASH'})
                                    </span>
                                    {inst.receiptNo && (
                                      <span className="text-[9px] font-mono font-black px-1.5 py-0.5 rounded bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border border-indigo-500/25">
                                        🧾 #{inst.receiptNo}
                                      </span>
                                    )}
                                    <span className="text-[8.5px] px-1.5 py-0.2 rounded bg-amber-500/10 text-amber-700 dark:text-amber-400 font-bold border border-amber-500/20">
                                      📱 विवरण देखें
                                    </span>
                                  </p>
                                  <p className={`text-[9px] ${subTextColor} truncate`}>
                                    जमा तारीख: <span className={`font-bold ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>{inst.paidDate || inst.date || inst.dueDate || 'N/A'}</span> {inst.recordedByName ? `• द्वारा: ${inst.recordedByName}` : ''}
                                  </p>
                                </div>
                              </div>
                              <div className="flex items-center gap-1.5 shrink-0">
                                {inst.notes && (
                                  <span className={`text-[9px] max-w-[120px] truncate ${subTextColor} italic hidden md:inline`}>
                                    {inst.notes}
                                  </span>
                                )}

                                {/* WhatsApp slip for this individual installment */}
                                {user?.phone && (
                                  <button
                                    type="button"
                                    onClick={() => setWhatsAppModalData({
                                      booking: b,
                                      user,
                                      seat,
                                      mode: 'SINGLE_INSTALLMENT',
                                      installment: inst
                                    })}
                                    className="p-1.5 rounded-lg bg-emerald-500/10 hover:bg-emerald-500 text-emerald-400 hover:text-white transition-all cursor-pointer text-[10px] font-bold flex items-center gap-1"
                                    title="इस किश्त की रसीद व्हाट्सएप पर भेजें (WhatsApp receipt)"
                                  >
                                    <MessageCircle className="w-3.5 h-3.5" />
                                    <span className="hidden sm:inline">व्हाट्सएप</span>
                                  </button>
                                )}

                                {/* Delete button: strictly ONLY for managers/admins, NEVER for members */}
                                {!isMember && (
                                  <button
                                    type="button"
                                    disabled={deletingInstId === inst.id}
                                    onClick={() => handleOpenDeleteModal(b, inst, instAmt, iIdx)}
                                    className="p-1.5 rounded-lg bg-rose-500/10 hover:bg-rose-500 text-rose-400 hover:text-white transition-all cursor-pointer text-[10px] font-bold flex items-center gap-1"
                                    title="गलती से भरी किश्त हटाएं / डिलीट करें (Delete Installment)"
                                  >
                                    {deletingInstId === inst.id ? (
                                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                    ) : (
                                      <Trash2 className="w-3.5 h-3.5" />
                                    )}
                                    <span className="hidden sm:inline">हटाएं</span>
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
          <div className="col-span-full">
            <LoadNextBatchBar
              shownCount={bookingsBatch.shownCount}
              totalCount={bookingsBatch.totalCount}
              remainingCount={bookingsBatch.remainingCount}
              nextBatchSize={bookingsBatch.nextBatchSize}
              hasMore={bookingsBatch.hasMore}
              isSearchBypassActive={bookingsBatch.isSearchBypassActive}
              canCollapse={bookingsBatch.canCollapse}
              batchSize={bookingsBatch.batchSize}
              itemLabel="installment accounts"
              theme={theme}
              isDark={isDark}
              onLoadNext={bookingsBatch.loadNextBatch}
              onCollapse={bookingsBatch.resetToInitial}
            />
          </div>
        </div>
      )}
    </>
  )}

      {/* Record Installment Payment Modal */}
      {payingBooking && (
        <div className="fixed inset-0 bg-black/85 backdrop-blur-md z-[120] flex items-center justify-center p-3 sm:p-4 animate-in fade-in duration-200">
          <div className={`w-full max-w-lg rounded-3xl border shadow-2xl overflow-hidden ${cardBg} max-h-[90vh] flex flex-col`}>
            {/* Modal Header */}
            <div className="p-4 sm:p-5 border-b border-amber-500/20 bg-amber-500/10 flex justify-between items-center shrink-0">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-xl bg-amber-500 text-slate-950 font-black shadow-md shadow-amber-500/20">
                  <Coins className="w-5 h-5" />
                </div>
                <div>
                  <h3 className={`text-base font-black ${textColor}`}>किश्त भुगतान दर्ज करें (Pay Installment)</h3>
                  <p className={`text-[10px] ${subTextColor}`}>
                    रसीद #{payingBooking.receiptNo || payingBooking.id} के खाते में नई किश्त जमा करें
                  </p>
                </div>
              </div>
              <button
                onClick={() => setPayingBooking(null)}
                className="p-1.5 hover:bg-white/10 rounded-full transition-colors"
                disabled={isSubmitting}
              >
                <X className="w-5 h-5 opacity-70" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-4 sm:p-5 space-y-4 overflow-y-auto custom-scrollbar flex-1">
              {/* Member Snapshot */}
              {(() => {
                const u = users.find(user => user.id === payingBooking.userId);
                const s = seats.find(seat => seat.id === payingBooking.seatId || seat.seatNumber === payingBooking.seatId);
                const tot = getBookingTotalFee(payingBooking);
                const pd = getBookingPaidAmount(payingBooking);
                const currentDue = getBookingDueAmount(payingBooking);
                const modalBreakdown = getBookingInstallmentBreakdown(payingBooking);

                const rawPhoto = u?.photoUrl || '';
                const directPhoto = rawPhoto ? convertGoogleDriveUrlToDirect(rawPhoto) : '';

                return (
                  <div className={`p-3.5 rounded-2xl border ${isDark ? 'bg-black/30 border-white/5' : 'bg-slate-50 border-slate-200'} space-y-2`}>
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        {/* Member Photo Thumbnail */}
                        <button
                          type="button"
                          onClick={() => {
                            openStudentPhotoLightbox({
                              photoUrl: rawPhoto,
                              studentName: u?.name,
                              studentPhone: u?.phone,
                              seatNumber: s?.seatNumber,
                              cabinId: s?.cabinId,
                              status: currentDue <= 0 ? 'PAID' : 'DUE',
                              planType: payingBooking.bookingType || 'Installment Plan',
                              membershipType: payingBooking.bookingType || 'Standard Plan',
                              startDate: payingBooking.startDate,
                              entryDate: payingBooking.timestamp || payingBooking.startDate || u?.joinedDate,
                              expiryDate: payingBooking.endDate,
                              durationMonths: payingBooking.durationMonths,
                              paidAmount: pd,
                              totalAmount: tot,
                              dueAmount: currentDue,
                              receiptNo: payingBooking.receiptNo || payingBooking.id,
                              approvedBy: payingBooking.approvedBy || (payingBooking as any).recordedByName,
                              receiptBookName: payingBooking.receiptBookName,
                              drivePhotoId: u?.drivePhotoId,
                              drivePhotoUrl: u?.drivePhotoUrl,
                              user: u || null,
                              booking: payingBooking,
                              seat: s || null
                            });
                          }}
                          className="relative group shrink-0 rounded-xl overflow-hidden cursor-pointer focus:outline-none"
                          title="फोटो देखने के लिए क्लिक करें"
                        >
                          {directPhoto ? (
                            <div className="w-10 h-12 rounded-xl overflow-hidden border border-amber-500/40 hover:border-amber-400 group-hover:scale-105 transition-all shadow-xs bg-slate-950 flex items-center justify-center">
                              <img
                                src={directPhoto}
                                alt={u?.name || 'Member'}
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-cover select-none"
                                loading="lazy"
                              />
                              <div className="absolute inset-0 bg-black/25 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                                <Eye className="w-3.5 h-3.5 text-white drop-shadow" />
                              </div>
                            </div>
                          ) : (
                            <div className="w-10 h-12 rounded-xl bg-amber-600/20 border border-amber-500/30 text-amber-400 flex flex-col items-center justify-center font-bold text-xs shrink-0 shadow-sm">
                              <UserRound className="w-4 h-4 opacity-75" />
                              <span className="text-[7.5px] font-bold">{(u?.name || 'M').charAt(0).toUpperCase()}</span>
                            </div>
                          )}
                        </button>
                        <div className="min-w-0">
                          <p className={`font-black text-sm truncate ${textColor}`}>{u?.name || 'Member'}</p>
                          <p className={`text-[10px] ${subTextColor}`}>📞 {u?.phone || 'No Phone'}</p>
                        </div>
                      </div>
                      {s && (
                        <span className="px-2 py-1 rounded-lg text-xs font-black bg-amber-500/15 text-amber-500 border border-amber-500/20 shrink-0">
                          🪑 #{formatCleanSeatNumber(s.seatNumber, seats)}
                        </span>
                      )}
                    </div>
                    <div className="grid grid-cols-3 gap-2 pt-2 border-t border-white/5 text-xs text-center">
                      <div>
                        <span className={`text-[8.5px] font-black uppercase ${subTextColor}`}>कुल कोर्स फीस</span>
                        <p className={`font-black ${textColor}`}>₹{tot.toLocaleString()}</p>
                      </div>
                      <div>
                        <span className="text-[8.5px] font-black uppercase text-emerald-400">अब तक प्राप्त</span>
                        <p className="font-black text-emerald-400">₹{pd.toLocaleString()}</p>
                        {modalBreakdown.isMulti && (
                          <p className="text-[8.5px] font-mono font-bold text-emerald-300/80">
                            ({modalBreakdown.expression})
                          </p>
                        )}
                      </div>
                      <div>
                        <span className="text-[8.5px] font-black uppercase text-rose-400">वर्तमान बकाया</span>
                        <p className="font-black text-rose-400">₹{currentDue.toLocaleString()}</p>
                      </div>
                    </div>
                  </div>
                );
              })()}

              {/* Installment Amount Input (Strictly capped to Remaining Due) */}
              {(() => {
                const currentDue = getBookingDueAmount(payingBooking);
                const validQuickPresets = [500, 1000, 1500, 2000].filter(amt => amt < currentDue);
                const halfDue = currentDue >= 400 ? Math.round(currentDue / 2) : 0;

                return (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <label className={`text-[10px] font-black uppercase tracking-wider ${subTextColor} block`}>
                        जमा की जाने वाली किश्त राशि (Max ₹{currentDue.toLocaleString()})
                      </label>
                      <span className="text-[10px] font-black text-rose-400 tabular-nums">
                        अधिकतम सीमा: ₹{currentDue.toLocaleString()}
                      </span>
                    </div>
                    <div className="relative">
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm font-black text-amber-500">₹</span>
                      <input
                        type="number"
                        min={1}
                        max={currentDue}
                        value={payAmount || ''}
                        onChange={e => {
                          const raw = Math.max(0, Number(e.target.value));
                          const val = currentDue > 0 ? Math.min(currentDue, raw) : 0;
                          setPayAmount(val);
                          if (payMode === 'CASH') {
                            setCashPortion(val);
                            setOnlinePortion(0);
                          } else if (payMode === 'ONLINE') {
                            setOnlinePortion(val);
                            setCashPortion(0);
                          } else {
                            setCashPortion(Math.round(val / 2));
                            setOnlinePortion(val - Math.round(val / 2));
                          }
                        }}
                        className={`w-full pl-8 pr-4 py-2.5 rounded-xl text-sm font-black outline-none border ${inputBg}`}
                      />
                    </div>

                    {/* Quick Presets (Strictly <= Remaining Due) */}
                    <div className="flex items-center gap-1.5 flex-wrap pt-1">
                      <span className={`text-[9px] font-bold ${subTextColor}`}>त्वरित चयन:</span>
                      {validQuickPresets.map(amt => (
                        <button
                          key={amt}
                          type="button"
                          onClick={() => {
                            setPayAmount(amt);
                            if (payMode === 'CASH') {
                              setCashPortion(amt);
                              setOnlinePortion(0);
                            } else if (payMode === 'ONLINE') {
                              setOnlinePortion(amt);
                              setCashPortion(0);
                            } else {
                              setCashPortion(Math.round(amt / 2));
                              setOnlinePortion(amt - Math.round(amt / 2));
                            }
                          }}
                          className="px-2.5 py-1 rounded-md text-[10px] font-bold border border-white/10 hover:bg-white/10 text-slate-300 cursor-pointer"
                        >
                          ₹{amt.toLocaleString()}
                        </button>
                      ))}
                      {halfDue > 0 && halfDue < currentDue && !validQuickPresets.includes(halfDue) && (
                        <button
                          type="button"
                          onClick={() => {
                            setPayAmount(halfDue);
                            if (payMode === 'CASH') {
                              setCashPortion(halfDue);
                              setOnlinePortion(0);
                            } else if (payMode === 'ONLINE') {
                              setOnlinePortion(halfDue);
                              setCashPortion(0);
                            } else {
                              setCashPortion(Math.round(halfDue / 2));
                              setOnlinePortion(halfDue - Math.round(halfDue / 2));
                            }
                          }}
                          className="px-2.5 py-1 rounded-md text-[10px] font-bold border border-amber-500/30 bg-amber-500/10 text-amber-400 cursor-pointer"
                        >
                          आधा (₹{halfDue.toLocaleString()})
                        </button>
                      )}
                      {currentDue > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            setPayAmount(currentDue);
                            if (payMode === 'CASH') {
                              setCashPortion(currentDue);
                              setOnlinePortion(0);
                            } else if (payMode === 'ONLINE') {
                              setOnlinePortion(currentDue);
                              setCashPortion(0);
                            } else {
                              setCashPortion(Math.round(currentDue / 2));
                              setOnlinePortion(currentDue - Math.round(currentDue / 2));
                            }
                          }}
                          className="px-2.5 py-1 rounded-md text-[10px] font-black bg-rose-500/20 text-rose-300 border border-rose-500/40 cursor-pointer"
                        >
                          पूरा बकाया (₹{currentDue.toLocaleString()})
                        </button>
                      )}
                    </div>
                  </div>
                );
              })()}

              {/* Payment Mode Selector */}
              <div className="space-y-1.5">
                <label className={`text-[10px] font-black uppercase tracking-wider ${subTextColor} block`}>
                  भुगतान का माध्यम (Payment Mode)
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {(['CASH', 'ONLINE', 'SPLIT'] as PaymentMode[]).map(mode => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => {
                        setPayMode(mode);
                        if (mode === 'CASH') {
                          setCashPortion(payAmount);
                          setOnlinePortion(0);
                        } else if (mode === 'ONLINE') {
                          setOnlinePortion(payAmount);
                          setCashPortion(0);
                        } else {
                          const half = Math.round(payAmount / 2);
                          setCashPortion(half);
                          setOnlinePortion(payAmount - half);
                        }
                      }}
                      className={`py-2 rounded-xl text-xs font-black border transition-all ${
                        payMode === mode
                          ? 'bg-amber-500 text-slate-950 border-amber-500 shadow-md shadow-amber-500/20'
                          : 'bg-white/5 border-white/10 text-slate-400 hover:text-white'
                      }`}
                    >
                      {mode === 'CASH' ? '💵 नकद (CASH)' : mode === 'ONLINE' ? '📱 ऑनलाइन (UPI)' : '⚡ मिश्रित (SPLIT)'}
                    </button>
                  ))}
                </div>

                {payMode === 'SPLIT' && (
                  <div className={`p-2.5 rounded-xl ${isLuxury ? 'bg-amber-500/5 border border-amber-500/20' : 'bg-indigo-500/5 border border-indigo-500/20'} space-y-2 animate-in slide-in-from-top-2 duration-200`}>
                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label className="text-[8.5px] font-black uppercase tracking-wider mb-1 text-emerald-400 block">
                          नकद भाग (Cash ₹)
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={payAmount}
                          value={cashPortion}
                          onChange={e => {
                            const val = Math.max(0, Number(e.target.value));
                            const cappedCash = Math.min(payAmount, val);
                            setCashPortion(cappedCash);
                            setOnlinePortion(Math.max(0, payAmount - cappedCash));
                          }}
                          className={`w-full px-2.5 py-1.5 rounded-lg text-xs font-bold border ${inputBg}`}
                        />
                      </div>
                      <div>
                        <label className="text-[8.5px] font-black uppercase tracking-wider mb-1 text-indigo-400 block">
                          ऑनलाइन भाग (Online ₹)
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={payAmount}
                          value={onlinePortion}
                          onChange={e => {
                            const val = Math.max(0, Number(e.target.value));
                            const cappedOnline = Math.min(payAmount, val);
                            setOnlinePortion(cappedOnline);
                            setCashPortion(Math.max(0, payAmount - cappedOnline));
                          }}
                          className={`w-full px-2.5 py-1.5 rounded-lg text-xs font-bold border ${inputBg}`}
                        />
                      </div>
                    </div>
                    <div className="text-[9px] text-gray-400 font-extrabold uppercase tracking-wider flex items-center justify-between px-1 pt-1 border-t border-white/5">
                      <span>₹{cashPortion} नकद + ₹{onlinePortion} ऑनलाइन</span>
                      <span className="text-emerald-400 font-black">= ₹{payAmount} कुल किश्त</span>
                    </div>
                  </div>
                )}
              </div>

              {/* Next Due Date (Promise Date) */}
              {(() => {
                const currentDue = getBookingDueAmount(payingBooking);
                const remainingAfterThis = Math.max(0, currentDue - payAmount);

                return (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <label className={`text-[10px] font-black uppercase tracking-wider ${subTextColor}`}>
                        अगली किश्त कब तक देंगे? (Next Due Date)
                      </label>
                      <span className={`text-[9px] font-black ${remainingAfterThis > 0 ? 'text-amber-400' : 'text-emerald-400'}`}>
                        {remainingAfterThis > 0 ? `शेष बकाया: ₹${remainingAfterThis}` : '✓ पूरा चुकता होगा'}
                      </span>
                    </div>

                    <input
                      type="date"
                      value={nextDueDate}
                      onChange={e => setNextDueDate(e.target.value)}
                      disabled={remainingAfterThis === 0}
                      className={`w-full px-3 py-2 rounded-xl text-xs font-bold outline-none border ${inputBg} ${
                        remainingAfterThis === 0 ? 'opacity-40 cursor-not-allowed' : ''
                      }`}
                    />

                    {remainingAfterThis > 0 && (
                      <div className="flex items-center gap-1.5 pt-1">
                        <span className={`text-[9px] font-bold ${subTextColor}`}>त्वरित दिन:</span>
                        {[7, 15, 30].map(days => (
                          <button
                            key={days}
                            type="button"
                            onClick={() => {
                              const d = new Date();
                              d.setDate(d.getDate() + days);
                              setNextDueDate(d.toISOString().split('T')[0]);
                            }}
                            className="px-2 py-0.5 rounded-md text-[9px] font-bold border border-white/10 hover:bg-white/10 text-amber-400"
                          >
                            +{days} दिन
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* Separate Receipt Number for 2nd / Subsequent Installment */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-[10px] font-black uppercase tracking-wider text-amber-600 dark:text-amber-400">
                    किश्त रसीद नंबर (2nd / New Receipt No)
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      const nextNum = (Array.isArray(payingBooking.installments) ? payingBooking.installments.length : 1) + 1;
                      setPayReceiptNo(`${payingBooking.receiptNo || payingBooking.id.slice(-4).toUpperCase()}-K${nextNum}`);
                    }}
                    className="px-2 py-0.5 rounded-md text-[9px] font-black uppercase bg-amber-500/15 hover:bg-amber-500/25 text-amber-700 dark:text-amber-300 border border-amber-500/30 cursor-pointer"
                  >
                    Auto Fill
                  </button>
                </div>
                <input
                  type="text"
                  placeholder={`उदा. 2045 या ${payingBooking.receiptNo || 'RCPT'}-K2 (Fee Installment Sheet में अलग सेव होगा)`}
                  value={payReceiptNo}
                  onChange={e => setPayReceiptNo(e.target.value)}
                  className={`w-full px-3 py-2 rounded-xl text-xs font-mono font-bold outline-none border ${inputBg}`}
                />
                <p className={`text-[9px] font-semibold ${subTextColor}`}>
                  पहली रसीद: <span className="font-mono font-bold">#{payingBooking.receiptNo || payingBooking.id}</span> • नई किश्त के लिए अलग रसीद नं यहाँ लिखें।
                </p>
              </div>

              {/* Installment Notes */}
              <div className="space-y-1">
                <label className={`text-[10px] font-black uppercase tracking-wider ${subTextColor} block`}>
                  टिप्पणी / विवरण (Remarks)
                </label>
                <input
                  type="text"
                  placeholder="उदा. दूसरी किश्त PhonePe से प्राप्त हुई"
                  value={notes}
                  onChange={e => setNotes(e.target.value)}
                  className={`w-full px-3 py-2 rounded-xl text-xs font-bold outline-none border ${inputBg}`}
                />
              </div>
            </div>

            {/* Modal Footer */}
            <div className="p-4 border-t border-white/10 flex gap-2.5 bg-black/20">
              <button
                type="button"
                onClick={() => setPayingBooking(null)}
                disabled={isSubmitting}
                className="flex-1 px-4 py-2.5 rounded-xl text-xs font-bold border border-white/10 text-slate-300 hover:bg-white/5 transition-all"
              >
                रद्द करें (Cancel)
              </button>
              <button
                type="button"
                onClick={handleConfirmPay}
                disabled={isSubmitting}
                className="flex-[2] px-4 py-2.5 rounded-xl text-xs font-black bg-amber-500 hover:bg-amber-400 text-slate-950 flex items-center justify-center gap-2 shadow-lg shadow-amber-500/20 transition-all cursor-pointer"
              >
                {isSubmitting ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <CheckCircle2 className="w-4 h-4" />
                )}
                <span>किश्त जमा करें (Submit ₹{payAmount})</span>
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Delete Installment Confirmation Modal */}
      <DeleteInstallmentConfirmModal
        isOpen={Boolean(deleteConfirmData)}
        data={deleteConfirmData}
        onClose={() => setDeleteConfirmData(null)}
        onConfirm={handleExecuteDelete}
        isDeleting={Boolean(deletingInstId)}
        theme={theme}
      />

      {/* Fee Installment PDF Report Modal */}
      {showReportModal && (
        <FeeInstallmentReportModal
          isOpen={showReportModal}
          onClose={() => setShowReportModal(false)}
          bookings={isMember ? bookings.filter(b => b.userId === currentUser.id) : bookings}
          users={isMember ? users.filter(u => u.id === currentUser.id || u.role !== Role.USER) : users}
          seats={seats}
          theme={theme}
          isMember={isMember}
          memberName={currentUser?.name}
        />
      )}

      {/* Mobile Screen Installment Detail Modal */}
      {selectedInstallmentDetail && (
        <InstallmentDetailModal
          isOpen={Boolean(selectedInstallmentDetail)}
          onClose={() => setSelectedInstallmentDetail(null)}
          installment={selectedInstallmentDetail.installment}
          booking={selectedInstallmentDetail.booking}
          user={selectedInstallmentDetail.user}
          seat={selectedInstallmentDetail.seat}
          theme={theme}
          installmentIndex={selectedInstallmentDetail.index}
          totalInstallmentsCount={selectedInstallmentDetail.totalCount}
        />
      )}

      {/* WhatsApp Dispatch Modal (Editable breakdown, UPI, rules, and single/full dispatch) */}
      {whatsAppModalData && (
        <InstallmentWhatsAppDispatchModal
          isOpen={Boolean(whatsAppModalData)}
          onClose={() => setWhatsAppModalData(null)}
          booking={whatsAppModalData.booking}
          user={whatsAppModalData.user}
          seat={whatsAppModalData.seat}
          theme={theme}
          customInstallment={whatsAppModalData.installment}
          mode={whatsAppModalData.mode}
        />
      )}
    </div>
  );
};

export default React.memo(FeeInstallmentDashboard);
