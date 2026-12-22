import React, { useState, useMemo, useEffect } from 'react';
import { 
  History, Calendar, Coins, Search, Filter, Download, 
  Trash2, User, Phone, CheckCircle2, Clock, CreditCard,
  MessageCircle, ArrowUpDown, ChevronDown, ChevronUp,
  FileSpreadsheet, Sparkles, Layers, RefreshCw, X, Loader2,
  Receipt, UserCheck, ShieldCheck, Tag, HelpCircle, Building2,
  RotateCcw, Eye, FolderOpen, FolderClosed, ArrowRight
} from 'lucide-react';
import * as XLSX from 'xlsx';
import { Booking, User as AppUser, Seat, PaymentMode, FeeInstallmentItem, Role } from '../../types';
import { AppTheme } from '../../UI';
import { MockDb } from '../../services/mockDb';
import { formatCleanSeatNumber } from '../utils/seatHelper';
import { DeleteInstallmentConfirmModal, DeleteInstallmentModalData } from './DeleteInstallmentConfirmModal';
import { InstallmentWhatsAppDispatchModal } from './InstallmentWhatsAppDispatchModal';
import { InstallmentDetailModal } from './InstallmentDetailModal';
import { openStudentPhotoLightbox } from './StudentPhotoLightboxModal';
import { convertGoogleDriveUrlToDirect } from '../utils/studentPhotoHelper';
import { useIncrementalBatchList } from '../hooks/useIncrementalBatchList';
import { LoadNextBatchBar } from './LoadNextBatchBar';
import {
  getBookingPaidAmount,
  getBookingTotalFee,
  getBookingDueAmount,
  getBookingInstallmentBreakdown
} from '../utils/bookingHelper';

interface FlattenedInstallmentRecord {
  id: string;
  installmentNumber: number;
  amount: number;
  paidAmount: number;
  paidDate: string;
  dueDate?: string;
  paymentMode: PaymentMode;
  cashAmount?: number;
  onlineAmount?: number;
  receiptNo?: string;
  transactionRef?: string;
  notes?: string;
  recordedBy?: string;
  recordedByName?: string;
  // Related booking & user info
  booking: Booking;
  user?: AppUser;
  seat?: Seat;
  totalFee: number;
  currentBookingDue: number;
  isCompleted: boolean;
}

interface InstallmentPaymentHistoryViewProps {
  bookings: Booking[];
  users: AppUser[];
  seats: Seat[];
  theme: AppTheme;
  currentUser: AppUser;
  onRefresh: () => Promise<void> | void;
  preSelectedMemberId?: string | null;
  onClearPreSelectedMember?: () => void;
  onSwitchToAccounts?: () => void;
}

export const InstallmentPaymentHistoryView: React.FC<InstallmentPaymentHistoryViewProps> = ({
  bookings,
  users,
  seats,
  theme,
  currentUser,
  onRefresh,
  preSelectedMemberId,
  onClearPreSelectedMember,
  onSwitchToAccounts
}) => {
  const isLuxury = theme === 'LUXURY';
  const isRoyal = theme === 'ROYAL';
  const isDark = theme === 'DARK' || isLuxury || isRoyal;

  // Filter States with localStorage persistence
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedMemberFilter, setSelectedMemberFilter] = useState<string>(preSelectedMemberId || 'ALL');
  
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

  const [paymentModeFilter, setPaymentModeFilter] = useState<string>('ALL');
  const [dateFilter, setDateFilter] = useState<'ALL' | 'TODAY' | 'YESTERDAY' | 'WEEK' | 'MONTH' | 'CUSTOM'>('ALL');
  const [customStartDate, setCustomStartDate] = useState('');
  const [customEndDate, setCustomEndDate] = useState('');
  const isMember = currentUser.role === Role.USER;
  const [viewLayout, setViewLayout] = useState<'MEMBERS' | 'TIMELINE' | 'TABLE'>(() =>
    isMember ? 'TIMELINE' : 'MEMBERS'
  );
  const [sortOrder, setSortOrder] = useState<'NEWEST_FIRST' | 'OLDEST_FIRST' | 'AMOUNT_DESC' | 'AMOUNT_ASC'>('NEWEST_FIRST');

  // Hierarchy drilldown expansion sets (Member ➔ Receipt ➔ Installments)
  const [expandedMembers, setExpandedMembers] = useState<Set<string>>(() => {
    const s = new Set<string>();
    if (preSelectedMemberId) s.add(preSelectedMemberId);
    return s;
  });
  const [expandedReceipts, setExpandedReceipts] = useState<Set<string>>(() => new Set<string>());

  // Persist Manager & Cabin selections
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

  // Deletion & Action States
  const [deletingInstId, setDeletingInstId] = useState<string | null>(null);
  const [deleteConfirmData, setDeleteConfirmData] = useState<DeleteInstallmentModalData | null>(null);
  const [toastMessage, setToastMessage] = useState<{ type: 'SUCCESS' | 'ERROR'; text: string } | null>(null);

  // WhatsApp & Detail Modals State
  const [selectedInstallmentDetail, setSelectedInstallmentDetail] = useState<{
    installment: FeeInstallmentItem;
    booking: Booking;
    user?: AppUser;
    seat?: Seat;
    index: number;
    totalCount: number;
  } | null>(null);

  const [whatsAppModalData, setWhatsAppModalData] = useState<{
    booking: Booking;
    user?: AppUser;
    seat?: Seat;
    mode: 'AUTO' | 'COMPLETED' | 'DUE_REMINDER' | 'SINGLE_INSTALLMENT';
    installment?: FeeInstallmentItem;
  } | null>(null);

  // Role check is initialized above for default viewLayout

  // Sync preSelectedMemberId if it changes
  React.useEffect(() => {
    if (preSelectedMemberId) {
      setSelectedMemberFilter(preSelectedMemberId);
      setExpandedMembers(prev => new Set([...prev, preSelectedMemberId]));
    }
  }, [preSelectedMemberId]);

  // Styling Helpers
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

  // 1. Flatten all installment payments across all bookings
  const allInstallmentRecords = useMemo<FlattenedInstallmentRecord[]>(() => {
    const list: FlattenedInstallmentRecord[] = [];

    bookings.forEach(b => {
      if (b.status === 'CANCELLED') return;
      if (isMember && b.userId !== currentUser.id) return;
      if (!Array.isArray(b.installments) || b.installments.length === 0) return;

      const user = users.find(u => u.id === b.userId);
      const seat = seats.find(s => s.id === b.seatId || s.seatNumber === b.seatId);
      const totalFee = getBookingTotalFee(b);
      const currentDue = getBookingDueAmount(b);
      const isCompleted = currentDue <= 0;

      b.installments.forEach((inst, index) => {
        const instAmount = Number(inst.paidAmount || inst.amount || 0);
        if (instAmount <= 0 && !inst.paid) return;

        list.push({
          id: inst.id || `${b.id}_inst_${index}`,
          installmentNumber: inst.installmentNumber || (index + 1),
          amount: instAmount,
          paidAmount: instAmount,
          paidDate: inst.paidDate || inst.date || inst.dueDate || '',
          dueDate: inst.dueDate,
          paymentMode: inst.paymentMode || b.paymentMode || 'CASH',
          cashAmount: inst.cashAmount,
          onlineAmount: inst.onlineAmount,
          receiptNo: inst.receiptNo || b.receiptNo,
          transactionRef: inst.transactionRef || b.upiReference,
          notes: inst.notes || b.installmentNotes,
          recordedBy: inst.recordedBy,
          recordedByName: inst.recordedByName,
          booking: b,
          user,
          seat,
          totalFee,
          currentBookingDue: currentDue,
          isCompleted
        });
      });
    });

    return list;
  }, [bookings, users, seats, isMember, currentUser.id]);

  // List of unique cabins from seats with counts for history
  const availableCabins = useMemo(() => {
    const map = new Map<string, number>();
    seats.forEach(s => {
      if (s.cabinId && String(s.cabinId).trim()) {
        const c = String(s.cabinId).trim();
        if (!map.has(c)) map.set(c, 0);
      }
    });

    allInstallmentRecords.forEach(item => {
      const s = item.seat;
      if (s && s.cabinId && String(s.cabinId).trim()) {
        const c = String(s.cabinId).trim();
        map.set(c, (map.get(c) || 0) + 1);
      }
    });

    return Array.from(map.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }));
  }, [seats, allInstallmentRecords]);

  // List of unique managers/admins with counts for history
  const availableManagers = useMemo(() => {
    const map = new Map<string, { id: string; name: string; role?: string; count: number }>();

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

    allInstallmentRecords.forEach(item => {
      let matched = false;
      const b = item.booking;
      const memUser = item.user;

      if (item.recordedBy) {
        if (!map.has(item.recordedBy)) {
          const u = users.find(usr => usr.id === item.recordedBy || usr.name === item.recordedBy);
          map.set(item.recordedBy, {
            id: item.recordedBy,
            name: item.recordedByName || u?.name || item.recordedBy,
            role: u?.role || 'ADMIN',
            count: 0
          });
        }
        map.get(item.recordedBy)!.count += 1;
        matched = true;
      } else if (b.approvedBy) {
        if (!map.has(b.approvedBy)) {
          const u = users.find(usr => usr.id === b.approvedBy || usr.name === b.approvedBy);
          map.set(b.approvedBy, {
            id: b.approvedBy,
            name: u?.name || b.approvedBy,
            role: u?.role || 'ADMIN',
            count: 0
          });
        }
        map.get(b.approvedBy)!.count += 1;
        matched = true;
      }

      if (!matched && memUser?.parentId && map.has(memUser.parentId)) {
        map.get(memUser.parentId)!.count += 1;
      }
    });

    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
  }, [users, allInstallmentRecords]);

  // List of unique members who have installment history for the dropdown
  const membersWithInstallments = useMemo(() => {
    const map = new Map<string, { id: string; name: string; phone?: string; totalInstallments: number }>();
    allInstallmentRecords.forEach(item => {
      const uid = item.booking.userId || 'unknown';
      const uName = item.user?.name || 'Unknown Member';
      const uPhone = item.user?.phone;
      if (!map.has(uid)) {
        map.set(uid, { id: uid, name: uName, phone: uPhone, totalInstallments: 1 });
      } else {
        const existing = map.get(uid)!;
        existing.totalInstallments += 1;
      }
    });
    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
  }, [allInstallmentRecords]);

  // 2. Filter & Sort Records
  const filteredRecords = useMemo(() => {
    const now = new Date();
    const todayStr = now.toISOString().split('T')[0];

    const yesterday = new Date();
    yesterday.setDate(now.getDate() - 1);
    const yesterdayStr = yesterday.toISOString().split('T')[0];

    const weekAgo = new Date();
    weekAgo.setDate(now.getDate() - 7);
    const weekAgoStr = weekAgo.toISOString().split('T')[0];

    const monthAgo = new Date();
    monthAgo.setDate(now.getDate() - 30);
    const monthAgoStr = monthAgo.toISOString().split('T')[0];

    return allInstallmentRecords.filter(item => {
      // Member Filter
      if (selectedMemberFilter !== 'ALL') {
        if (item.booking.userId !== selectedMemberFilter) return false;
      }

      // Payment Mode Filter
      if (paymentModeFilter !== 'ALL') {
        if (item.paymentMode !== paymentModeFilter) return false;
      }

      // Cabin Filter
      if (cabinFilter !== 'ALL') {
        const s = item.seat;
        if (cabinFilter === 'NO_CABIN') {
          if (s && s.cabinId && String(s.cabinId).trim()) return false;
        } else {
          const sCabin = s?.cabinId ? String(s.cabinId).trim().toUpperCase() : '';
          if (sCabin !== cabinFilter.toUpperCase()) return false;
        }
      }

      // Manager Filter
      if (managerFilter !== 'ALL') {
        const mgrUser = users.find(u => u.id === managerFilter);
        const mgrName = mgrUser?.name?.toLowerCase() || managerFilter.toLowerCase();
        const mgrId = managerFilter.toLowerCase();

        const matchRecordedBy = (item.recordedBy && (item.recordedBy.toLowerCase() === mgrId || item.recordedBy.toLowerCase() === mgrName)) ||
          (item.recordedByName && item.recordedByName.toLowerCase() === mgrName);
        const matchApprovedBy = item.booking.approvedBy && (item.booking.approvedBy.toLowerCase() === mgrId || item.booking.approvedBy.toLowerCase() === mgrName);
        const matchParentId = item.user && (
          (item.user.parentId && (item.user.parentId.toLowerCase() === mgrId || item.user.parentId.toLowerCase() === mgrName)) ||
          (item.user.parentIdname && item.user.parentIdname.toLowerCase() === mgrName)
        );

        if (!matchRecordedBy && !matchApprovedBy && !matchParentId) return false;
      }

      // Date Range Filter
      const pDate = item.paidDate ? item.paidDate.substring(0, 10) : '';
      if (dateFilter === 'TODAY' && pDate !== todayStr) return false;
      if (dateFilter === 'YESTERDAY' && pDate !== yesterdayStr) return false;
      if (dateFilter === 'WEEK' && (!pDate || pDate < weekAgoStr)) return false;
      if (dateFilter === 'MONTH' && (!pDate || pDate < monthAgoStr)) return false;
      if (dateFilter === 'CUSTOM') {
        if (customStartDate && pDate < customStartDate) return false;
        if (customEndDate && pDate > customEndDate) return false;
      }

      // Search Query Filter
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const memberName = (item.user?.name || '').toLowerCase();
        const memberPhone = (item.user?.phone || '').toLowerCase();
        const seatNo = (item.seat?.seatNumber || '').toLowerCase();
        const notes = (item.notes || '').toLowerCase();
        const receiptNo = (item.receiptNo || '').toLowerCase();
        const adminName = (item.recordedByName || '').toLowerCase();
        const amountStr = String(item.amount);

        const matches = 
          memberName.includes(q) ||
          memberPhone.includes(q) ||
          seatNo.includes(q) ||
          notes.includes(q) ||
          receiptNo.includes(q) ||
          adminName.includes(q) ||
          amountStr.includes(q);

        if (!matches) return false;
      }

      return true;
    }).sort((a, b) => {
      if (sortOrder === 'AMOUNT_DESC') {
        return b.amount - a.amount;
      }
      if (sortOrder === 'AMOUNT_ASC') {
        return a.amount - b.amount;
      }
      if (sortOrder === 'OLDEST_FIRST') {
        return (a.paidDate || '').localeCompare(b.paidDate || '');
      }
      // Default: NEWEST_FIRST (Chronological descending)
      return (b.paidDate || '').localeCompare(a.paidDate || '');
    });
  }, [
    allInstallmentRecords,
    selectedMemberFilter,
    paymentModeFilter,
    managerFilter,
    cabinFilter,
    dateFilter,
    customStartDate,
    customEndDate,
    searchQuery,
    sortOrder,
    users
  ]);

  // Financial Statistics for filtered items
  const summaryStats = useMemo(() => {
    let totalCollected = 0;
    let cashTotal = 0;
    let onlineTotal = 0;
    const uniqueUserIds = new Set<string>();

    filteredRecords.forEach(r => {
      totalCollected += r.amount;
      if (r.paymentMode === 'CASH') {
        cashTotal += r.amount;
      } else if (r.paymentMode === 'ONLINE') {
        onlineTotal += r.amount;
      } else if (r.paymentMode === 'SPLIT') {
        cashTotal += (r.cashAmount || 0);
        onlineTotal += (r.onlineAmount || 0);
      }
      if (r.booking.userId) {
        uniqueUserIds.add(r.booking.userId);
      }
    });

    return {
      totalCollected,
      count: filteredRecords.length,
      cashTotal,
      onlineTotal,
      uniqueMembers: uniqueUserIds.size,
      avgAmount: filteredRecords.length > 0 ? Math.round(totalCollected / filteredRecords.length) : 0
    };
  }, [filteredRecords]);

  // 3. Hierarchical Grouping: Member ➔ Receipts ➔ Installments
  const memberHierarchyList = useMemo(() => {
    const memberMap = new Map<string, {
      userId: string;
      user?: AppUser;
      name: string;
      phone?: string;
      seatLabel: string;
      totalInstallmentsCount: number;
      totalPaid: number;
      totalDue: number;
      receipts: {
        bookingId: string;
        booking: Booking;
        receiptNo: string;
        seat?: Seat;
        bookingDate: string;
        slotType?: string;
        totalFee: number;
        paidAmount: number;
        dueAmount: number;
        isCompleted: boolean;
        installments: {
          id: string;
          item: FlattenedInstallmentRecord;
          raw: FeeInstallmentItem;
          installmentNumber: number;
          amount: number;
          paidDate: string;
          dueDate?: string;
          paymentMode: PaymentMode;
          cashAmount?: number;
          onlineAmount?: number;
          receiptNo?: string;
          transactionRef?: string;
          notes?: string;
          recordedBy?: string;
          recordedByName?: string;
        }[];
      }[];
    }>();

    filteredRecords.forEach(record => {
      const uid = record.booking.userId || 'unknown';
      if (!memberMap.has(uid)) {
        const seat = record.seat;
        const seatLabel = seat ? formatCleanSeatNumber(seat.seatNumber, seats) : 'N/A';
        memberMap.set(uid, {
          userId: uid,
          user: record.user,
          name: record.user?.name || 'अज्ञात छात्र (Member)',
          phone: record.user?.phone,
          seatLabel,
          totalInstallmentsCount: 0,
          totalPaid: 0,
          totalDue: 0,
          receipts: []
        });
      }

      const mem = memberMap.get(uid)!;
      mem.totalInstallmentsCount += 1;
      mem.totalPaid += record.amount;

      const bId = record.booking.id;
      let rec = mem.receipts.find(r => r.bookingId === bId);
      if (!rec) {
        const b = record.booking;
        const totFee = getBookingTotalFee(b);
        const curPaid = getBookingPaidAmount(b);
        const curDue = getBookingDueAmount(b);
        rec = {
          bookingId: bId,
          booking: b,
          receiptNo: String(record.receiptNo || b.receiptNo || b.id),
          seat: record.seat,
          bookingDate: (b as any).bookingDate || (b as any).createdAt || b.startDate || '',
          slotType: (b as any).slotType || 'FULL_DAY',
          totalFee: totFee,
          paidAmount: curPaid,
          dueAmount: curDue,
          isCompleted: curDue <= 0,
          installments: []
        };
        mem.receipts.push(rec);
        mem.totalDue += curDue;
      }

      const rawInst: FeeInstallmentItem = {
        id: record.id,
        installmentNumber: record.installmentNumber,
        amount: record.amount,
        paidAmount: record.paidAmount,
        paidDate: record.paidDate,
        date: record.paidDate,
        dueDate: record.dueDate,
        paymentMode: record.paymentMode,
        cashAmount: record.cashAmount,
        onlineAmount: record.onlineAmount,
        receiptNo: record.receiptNo,
        transactionRef: record.transactionRef,
        notes: record.notes,
        recordedBy: record.recordedBy,
        recordedByName: record.recordedByName,
        paid: true
      };

      rec.installments.push({
        id: record.id,
        item: record,
        raw: rawInst,
        installmentNumber: record.installmentNumber,
        amount: record.amount,
        paidDate: record.paidDate,
        dueDate: record.dueDate,
        paymentMode: record.paymentMode,
        cashAmount: record.cashAmount,
        onlineAmount: record.onlineAmount,
        receiptNo: record.receiptNo,
        transactionRef: record.transactionRef,
        notes: record.notes,
        recordedBy: record.recordedBy,
        recordedByName: record.recordedByName
      });
    });

    const list = Array.from(memberMap.values());
    list.forEach(m => {
      m.receipts.forEach(r => {
        r.installments.sort((a, b) => a.installmentNumber - b.installmentNumber);
      });
    });

    return list.sort((a, b) => a.name.localeCompare(b.name));
  }, [filteredRecords, seats]);

  const historyBatchResetKey = `${viewLayout}|${managerFilter}|${cabinFilter}|${selectedMemberFilter}|${paymentModeFilter}|${dateFilter}`;

  const hierarchyBatch = useIncrementalBatchList(memberHierarchyList, {
    batchSize: 10,
    searchQuery,
    resetKey: historyBatchResetKey
  });

  const recordsBatch = useIncrementalBatchList(filteredRecords, {
    batchSize: 10,
    searchQuery,
    resetKey: historyBatchResetKey
  });

  // Auto-expand member & receipt if single member or user is member
  useEffect(() => {
    if (isMember && currentUser.id) {
      setExpandedMembers(new Set([currentUser.id]));
      const userBookings = bookings.filter(b => b.userId === currentUser.id).map(b => b.id);
      setExpandedReceipts(new Set(userBookings));
    } else if (memberHierarchyList.length === 1) {
      setExpandedMembers(new Set([memberHierarchyList[0].userId]));
      setExpandedReceipts(new Set(memberHierarchyList[0].receipts.map(r => r.bookingId)));
    }
  }, [isMember, currentUser.id, bookings, memberHierarchyList.length]);

  const toggleMember = (uid: string) => {
    setExpandedMembers(prev => {
      const next = new Set(prev);
      if (next.has(uid)) next.delete(uid);
      else next.add(uid);
      return next;
    });
  };

  const toggleReceipt = (bId: string) => {
    setExpandedReceipts(prev => {
      const next = new Set(prev);
      if (next.has(bId)) next.delete(bId);
      else next.add(bId);
      return next;
    });
  };

  const expandAllHierarchy = () => {
    const allM = new Set(memberHierarchyList.map(m => m.userId));
    const allR = new Set(memberHierarchyList.flatMap(m => m.receipts.map(r => r.bookingId)));
    setExpandedMembers(allM);
    setExpandedReceipts(allR);
  };

  const collapseAllHierarchy = () => {
    setExpandedMembers(new Set());
    setExpandedReceipts(new Set());
  };

  // Handle Delete / Revert Installment with confirmation modal
  const handleOpenDeleteModal = (item: FlattenedInstallmentRecord) => {
    setDeleteConfirmData({
      bookingId: item.booking.id,
      installmentId: item.id,
      installmentNumber: item.installmentNumber,
      installmentAmount: item.amount,
      memberName: item.user?.name || 'सदस्य',
      memberPhone: item.user?.phone,
      seatNumber: item.seat ? formatCleanSeatNumber(item.seat.seatNumber, seats) : undefined,
      paymentMode: item.paymentMode,
      paidDate: item.paidDate || 'N/A',
      receiptNo: item.receiptNo,
      notes: item.notes,
      currentDue: item.currentBookingDue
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
        text: `₹${installmentAmount.toLocaleString()} की किश्त सफलतापूर्वक हटा दी गई है!`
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

  // Export Chronological History to Excel
  const handleExportHistoryExcel = () => {
    try {
      const exportRows = filteredRecords.map((item, index) => {
        return {
          'क्र.सं. (S.No)': index + 1,
          'रसीद सं. (Receipt No)': item.receiptNo || 'N/A',
          'छात्र का नाम (Member Name)': item.user?.name || 'N/A',
          'मोबाइल नं. (Mobile Phone)': item.user?.phone || 'N/A',
          'सीट सं. (Seat No)': item.seat ? formatCleanSeatNumber(item.seat.seatNumber, seats) : 'N/A',
          'किश्त क्रम (Installment #)': `किश्त #${item.installmentNumber}`,
          'जमा राशि - INR (Amount Paid)': item.amount,
          'भुगतान माध्यम (Payment Mode)': item.paymentMode,
          'कैश हिस्सा (Cash Portion)': item.paymentMode === 'CASH' ? item.amount : (item.cashAmount || 0),
          'ऑनलाइन हिस्सा (Online Portion)': item.paymentMode === 'ONLINE' ? item.amount : (item.onlineAmount || 0),
          'जमा तारीख व समय (Payment Timestamp)': item.paidDate || 'N/A',
          'टिप्पणी / विवरण (Notes & Remarks)': item.notes || '',
          'दर्जकर्ता प्रबंधक (Recorded By)': item.recordedByName || 'Admin',
          'कुल कोर्स फीस (Total Course Fee)': item.totalFee,
          'वर्तमान शेष बकाया (Current Remaining Due)': item.currentBookingDue,
          'खाता स्थिति (Account Status)': item.isCompleted ? 'पूर्ण चुकता (Paid in Full)' : 'बकाया शेष (Pending Due)'
        };
      });

      const wb = XLSX.utils.book_new();
      const ws = XLSX.utils.json_to_sheet(exportRows);

      // Auto width
      const colWidths = [
        { wch: 8 }, { wch: 15 }, { wch: 22 }, { wch: 14 }, { wch: 12 },
        { wch: 14 }, { wch: 16 }, { wch: 14 }, { wch: 14 }, { wch: 14 },
        { wch: 24 }, { wch: 30 }, { wch: 18 }, { wch: 16 }, { wch: 16 }, { wch: 20 }
      ];
      ws['!cols'] = colWidths;

      XLSX.utils.book_append_sheet(wb, ws, 'किश्त भुगतान इतिहास');
      const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
      XLSX.writeFile(wb, `Installment_Payment_History_${timestamp}.xlsx`);

      setToastMessage({
        type: 'SUCCESS',
        text: 'किश्त भुगतान इतिहास एक्सेल फाइल सफलतापूर्वक डाउनलोड हुई!'
      });
      setTimeout(() => setToastMessage(null), 3000);
    } catch (err: any) {
      console.error('Export error:', err);
      setToastMessage({
        type: 'ERROR',
        text: 'एक्सेल फाइल निर्यात करने में त्रुटि हुई।'
      });
    }
  };

  // WhatsApp quick receipt message
  const sendWhatsAppReceipt = (item: FlattenedInstallmentRecord) => {
    const phone = item.user?.phone ? String(item.user.phone).replace(/\D/g, '') : '';
    if (!phone) {
      setToastMessage({ type: 'ERROR', text: 'सदस्य का मोबाइल नंबर उपलब्ध नहीं है।' });
      setTimeout(() => setToastMessage(null), 3500);
      return;
    }
    const cleanPhone = phone.length === 10 ? `91${phone}` : phone;
    const text = encodeURIComponent(
      `नमस्ते ${item.user?.name || 'साथी'},\n\n` +
      `Super 100 Library में आपकी किश्त राशि *₹${item.amount.toLocaleString()}* सफलतापूर्वक प्राप्त हो गई है।\n` +
      `किश्त क्रम: *किश्त #${item.installmentNumber}*\n` +
      `भुगतान माध्यम: *${item.paymentMode}*\n` +
      `तारीख: *${item.paidDate}*\n` +
      `कुल कोर्स फीस: ₹${item.totalFee.toLocaleString()}\n` +
      `शेष बकाया: ₹${item.currentBookingDue.toLocaleString()}\n` +
      (item.notes ? `विवरण: ${item.notes}\n` : '') +
      `\nधन्यवाद!\n- Super 100 Library Management`
    );
    window.open(`https://wa.me/${cleanPhone}?text=${text}`, '_blank', 'noopener,noreferrer');
  };

  const selectedMemberObj = useMemo(() => {
    if (selectedMemberFilter === 'ALL') return null;
    return users.find(u => u.id === selectedMemberFilter);
  }, [selectedMemberFilter, users]);

  return (
    <div className="space-y-4 animate-in fade-in duration-300">
      {/* Toast Notification */}
      {toastMessage && (
        <div className={`fixed top-5 right-5 z-[150] px-4 py-3 rounded-xl shadow-2xl flex items-center gap-3 border ${
          toastMessage.type === 'SUCCESS' ? 'bg-emerald-600 text-white border-emerald-500' : 'bg-rose-600 text-white border-rose-500'
        }`}>
          {toastMessage.type === 'SUCCESS' ? <CheckCircle2 className="w-5 h-5 shrink-0" /> : <X className="w-5 h-5 shrink-0" />}
          <span className="text-xs font-bold">{toastMessage.text}</span>
          <button onClick={() => setToastMessage(null)} className="ml-2 hover:opacity-75">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Top Banner & Control Row */}
      <div className={`p-4 sm:p-5 rounded-2xl border ${cardBg} flex flex-col md:flex-row items-start md:items-center justify-between gap-4`}>
        <div className="flex items-center gap-3">
          <div className="p-3 rounded-2xl bg-amber-500 text-slate-950 font-black shadow-md shadow-amber-500/20">
            <History className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className={`text-lg sm:text-xl font-black ${textColor}`}>
                किश्त भुगतान इतिहास (Chronological Payment Ledger)
              </h2>
              <span className="px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider bg-amber-500/20 text-amber-500 border border-amber-500/30">
                Live Timeline
              </span>
            </div>
            <p className={`text-xs ${subTextColor}`}>
              छात्रों द्वारा अब तक जमा की गई सभी किश्तों का क्रमानुसार (तारीख, समय, राशि व विवरण सहित) संपूर्ण इतिहास
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap w-full md:w-auto">
          {onSwitchToAccounts && (
            <button
              type="button"
              onClick={onSwitchToAccounts}
              className="px-3.5 py-2 rounded-xl bg-white/5 border border-white/10 hover:bg-white/10 text-xs font-bold text-slate-300 hover:text-white transition-all flex items-center gap-1.5 cursor-pointer"
            >
              <Layers className="w-4 h-4 text-amber-400" />
              <span>{isMember ? 'मेरा किश्त खाता देखें' : 'खाता सूची देखें'}</span>
            </button>
          )}

          {!isMember && (
            <button
              type="button"
              onClick={handleExportHistoryExcel}
              className="flex-1 md:flex-none px-3.5 py-2 rounded-xl bg-emerald-600 text-white text-xs font-black flex items-center justify-center gap-2 hover:bg-emerald-500 transition-all shadow-md shadow-emerald-600/20 cursor-pointer"
              title="Download Chronological Installment History Excel"
            >
              <FileSpreadsheet className="w-4 h-4 shrink-0" />
              <span>इतिहास एक्सेल डाउनलोड ({filteredRecords.length})</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => onRefresh()}
            className="p-2 rounded-xl border border-white/10 hover:bg-white/5 text-slate-400 hover:text-white transition-all cursor-pointer"
            title="Refresh History"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Pre-selected Member Focus Notification */}
      {selectedMemberObj && (
        <div className={`p-3.5 rounded-2xl border flex items-center justify-between gap-3 ${
          isDark ? 'bg-amber-500/10 border-amber-500/30 text-amber-200' : 'bg-amber-50 border-amber-200 text-amber-900'
        }`}>
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-amber-500 text-slate-950 font-black">
              <User className="w-4 h-4" />
            </div>
            <div>
              <p className="text-xs font-black">
                विशिष्ट छात्र का इतिहास: <span className="underline font-bold text-amber-400">{selectedMemberObj.name}</span>
                {selectedMemberObj.phone ? ` (📞 ${selectedMemberObj.phone})` : ''}
              </p>
              <p className="text-[10px] opacity-80">
                वर्तमान में केवल इस सदस्य द्वारा जमा की गई किश्तें दिखाई जा रही हैं
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              setSelectedMemberFilter('ALL');
              if (onClearPreSelectedMember) onClearPreSelectedMember();
            }}
            className="px-2.5 py-1 rounded-lg bg-amber-500 text-slate-950 text-[10px] font-black hover:bg-amber-400 transition-all cursor-pointer flex items-center gap-1 shadow-sm"
          >
            <X className="w-3.5 h-3.5" />
            <span>सभी सदस्य दिखाएं</span>
          </button>
        </div>
      )}

      {/* KPI Stats Header */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className={`p-3.5 rounded-2xl border ${cardBg}`}>
          <span className={`text-[10px] font-black uppercase tracking-wider ${subTextColor} block mb-1`}>
            कुल किश्त वसूली (Collected)
          </span>
          <p className="text-xl sm:text-2xl font-black text-emerald-400">
            ₹{summaryStats.totalCollected.toLocaleString()}
          </p>
          <p className={`text-[9px] font-bold ${subTextColor} mt-1`}>
            कुल प्रविष्टियां: {summaryStats.count} किश्तें
          </p>
        </div>

        <div className={`p-3.5 rounded-2xl border ${cardBg}`}>
          <span className={`text-[10px] font-black uppercase tracking-wider text-amber-400 block mb-1`}>
            कैश वसूली (Cash)
          </span>
          <p className="text-xl sm:text-2xl font-black text-amber-400">
            ₹{summaryStats.cashTotal.toLocaleString()}
          </p>
          <p className={`text-[9px] font-bold ${subTextColor} mt-1`}>
            नकद प्राप्तियां
          </p>
        </div>

        <div className={`p-3.5 rounded-2xl border ${cardBg}`}>
          <span className={`text-[10px] font-black uppercase tracking-wider text-indigo-400 block mb-1`}>
            ऑनलाइन / UPI वसूली
          </span>
          <p className="text-xl sm:text-2xl font-black text-indigo-400">
            ₹{summaryStats.onlineTotal.toLocaleString()}
          </p>
          <p className={`text-[9px] font-bold ${subTextColor} mt-1`}>
            डिजिटल पेमेंट्स
          </p>
        </div>

        <div className={`p-3.5 rounded-2xl border ${cardBg}`}>
          <span className={`text-[10px] font-black uppercase tracking-wider ${subTextColor} block mb-1`}>
            औसत किश्त (Average)
          </span>
          <p className="text-xl sm:text-2xl font-black text-cyan-400">
            ₹{summaryStats.avgAmount.toLocaleString()}
          </p>
          <p className={`text-[9px] font-bold ${subTextColor} mt-1`}>
            सक्रिय छात्र: {summaryStats.uniqueMembers}
          </p>
        </div>
      </div>

      {/* Filter & Toolbar Area */}
      <div className={`p-4 rounded-2xl border ${cardBg} space-y-3`}>
        {/* Row 1: Search & Admin-Only Manager, Cabin, Member Selectors */}
        <div className={`grid grid-cols-1 ${isMember ? '' : 'sm:grid-cols-2 lg:grid-cols-4'} gap-2.5`}>
          {/* Search Box */}
          <div className="relative">
            <Search className={`absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 ${subTextColor}`} />
            <input
              type="text"
              placeholder={isMember ? "रसीद #, तारीख या नोट से खोजें..." : "नाम, फोन, सीट, रसीद से खोजें..."}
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
                  {availableManagers.map((m, idx) => (
                    <option key={`${m.id}-${idx}`} value={m.id}>
                      👔 {m.name} ({m.count} किश्तें)
                    </option>
                  ))}
                </select>
              </div>

              {/* Cabin Filter Dropdown */}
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
                      🏛️ {c.name.toUpperCase().startsWith('CABIN') ? c.name : `केबिन ${c.name}`} ({c.count})
                    </option>
                  ))}
                  <option value="NO_CABIN">🪑 बिना केबिन (No Cabin)</option>
                </select>
              </div>

              {/* Member Dropdown Filter */}
              <div className="relative">
                <select
                  value={selectedMemberFilter}
                  onChange={e => setSelectedMemberFilter(e.target.value)}
                  className={`w-full px-3 py-2 rounded-xl text-xs font-bold outline-none border transition-all ${inputBg} cursor-pointer ${
                    selectedMemberFilter !== 'ALL' ? 'border-amber-500/50 text-amber-300 font-black' : ''
                  }`}
                >
                  <option value="ALL">👥 सभी छात्र / सदस्य (All Members)</option>
                  {membersWithInstallments.map((m, idx) => (
                    <option key={`${m.id}-${idx}`} value={m.id}>
                      {m.name} {m.phone ? `(${m.phone})` : ''} — {m.totalInstallments} किश्तें
                    </option>
                  ))}
                </select>
              </div>
            </>
          )}
        </div>

        {/* Row 2: Payment Mode, Date Filters, Sort & Layout Switcher */}
        <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-2.5 pt-2 border-t border-white/5">
          {/* Payment Mode Selector */}
          <div className="flex items-center gap-1.5 overflow-x-auto custom-scrollbar pb-1 lg:pb-0">
            {(['ALL', 'CASH', 'ONLINE', 'SPLIT'] as const).map(mode => (
              <button
                key={mode}
                type="button"
                onClick={() => setPaymentModeFilter(mode)}
                className={`px-3 py-1.5 rounded-xl text-xs font-black transition-all cursor-pointer shrink-0 ${
                  paymentModeFilter === mode
                    ? 'bg-amber-500 text-slate-950 shadow-md shadow-amber-500/20'
                    : isDark
                      ? 'bg-white/5 border border-white/10 text-slate-300 hover:text-white'
                      : 'bg-slate-100 border border-slate-200 text-slate-700 hover:text-slate-900 hover:bg-slate-200'
                }`}
              >
                {mode === 'ALL' ? 'सभी माध्यम' : mode === 'CASH' ? '💵 कैश' : mode === 'ONLINE' ? '📱 UPI' : '🔄 स्प्लिट'}
              </button>
            ))}
          </div>

          {/* Quick Date Pills */}
          <div className="flex items-center gap-1.5 overflow-x-auto custom-scrollbar pb-1 lg:pb-0">
            {[
              { id: 'ALL', label: 'पूरा समय' },
              { id: 'TODAY', label: 'आज' },
              { id: 'YESTERDAY', label: 'कल' },
              { id: 'WEEK', label: 'गत 7 दिन' },
              { id: 'MONTH', label: 'इस माह' },
              { id: 'CUSTOM', label: 'कस्टम तारीख' }
            ].map(tab => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setDateFilter(tab.id as any)}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-black transition-all shrink-0 cursor-pointer ${
                  dateFilter === tab.id
                    ? 'bg-amber-500 text-slate-950 font-black'
                    : isDark
                      ? 'bg-white/5 hover:bg-white/10 text-slate-300 hover:text-white border border-white/5'
                      : 'bg-slate-100 hover:bg-slate-200 text-slate-700 hover:text-slate-900 border border-slate-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Right Toolbar: Sort, Reset & Layout */}
          <div className="flex items-center gap-2 self-end lg:self-auto flex-wrap">
            {/* Reset Filters */}
            {(managerFilter !== 'ALL' || cabinFilter !== 'ALL' || selectedMemberFilter !== 'ALL' || paymentModeFilter !== 'ALL' || dateFilter !== 'ALL' || searchQuery) && (
              <button
                type="button"
                onClick={() => {
                  setManagerFilter('ALL');
                  setCabinFilter('ALL');
                  setSelectedMemberFilter('ALL');
                  setPaymentModeFilter('ALL');
                  setDateFilter('ALL');
                  setSearchQuery('');
                  if (onClearPreSelectedMember) onClearPreSelectedMember();
                }}
                className="px-2.5 py-1.5 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 border border-rose-500/30 text-xs font-bold transition-all flex items-center gap-1 cursor-pointer"
                title="सभी फ़िल्टर रीसेट करें"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>रीसेट</span>
              </button>
            )}

            {/* Sort Select */}
            <select
              value={sortOrder}
              onChange={e => setSortOrder(e.target.value as any)}
              className={`px-2.5 py-1.5 rounded-xl text-xs font-bold outline-none border ${inputBg} cursor-pointer`}
            >
              <option value="NEWEST_FIRST">⏱️ नवीनतम पहले</option>
              <option value="OLDEST_FIRST">⏳ पुरातन पहले</option>
              <option value="AMOUNT_DESC">💰 सर्वाधिक राशि</option>
              <option value="AMOUNT_ASC">🪙 न्यूनतम राशि</option>
            </select>

            {/* Layout Toggle */}
            <div className={`flex items-center p-0.5 rounded-xl border ${isDark ? 'bg-black/20 border-white/10' : 'bg-slate-100 border-slate-200'}`}>
              <button
                type="button"
                onClick={() => setViewLayout('MEMBERS')}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  viewLayout === 'MEMBERS'
                    ? 'bg-amber-500 text-slate-950 font-black shadow-sm'
                    : isDark
                      ? 'text-slate-300 hover:text-white'
                      : 'text-slate-700 hover:text-slate-950'
                }`}
                title="सदस्यवार विवरण: सदस्य ➔ रसीद ➔ किश्त"
              >
                👥 सदस्यवार
              </button>
              <button
                type="button"
                onClick={() => setViewLayout('TIMELINE')}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  viewLayout === 'TIMELINE'
                    ? 'bg-amber-500 text-slate-950 font-black shadow-sm'
                    : isDark
                      ? 'text-slate-300 hover:text-white'
                      : 'text-slate-700 hover:text-slate-950'
                }`}
                title="सीधी टाइमलाइन सूची"
              >
                ⏱️ टाइमलाइन
              </button>
              <button
                type="button"
                onClick={() => setViewLayout('TABLE')}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  viewLayout === 'TABLE'
                    ? 'bg-amber-500 text-slate-950 font-black shadow-sm'
                    : isDark
                      ? 'text-slate-300 hover:text-white'
                      : 'text-slate-700 hover:text-slate-950'
                }`}
                title="तालिका (Table View)"
              >
                📋 तालिका
              </button>
            </div>
          </div>
        </div>

        {/* Row 3: Active Badges */}
        {(managerFilter !== 'ALL' || cabinFilter !== 'ALL' || selectedMemberFilter !== 'ALL' || paymentModeFilter !== 'ALL' || dateFilter !== 'ALL' || searchQuery) && (
          <div className="flex items-center gap-2 flex-wrap pt-1 text-[11px] border-t border-white/5">
            <span className={`font-bold ${subTextColor}`}>सक्रिय फ़िल्टर:</span>
            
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

            <span className={`ml-auto font-black text-xs ${textColor}`}>
              कुल प्रविष्टियां: <span className="text-amber-400">{filteredRecords.length}</span> / {allInstallmentRecords.length}
            </span>
          </div>
        )}

        {/* Custom Date Inputs if selected */}
        {dateFilter === 'CUSTOM' && (
          <div className="flex items-center gap-2 pt-2 border-t border-white/5 flex-wrap">
            <span className={`text-[10px] font-bold ${subTextColor}`}>प्रारंभ तिथि:</span>
            <input
              type="date"
              value={customStartDate}
              onChange={e => setCustomStartDate(e.target.value)}
              className={`px-2.5 py-1 rounded-lg text-xs font-bold border ${inputBg}`}
            />
            <span className={`text-[10px] font-bold ${subTextColor}`}>अंतिम तिथि:</span>
            <input
              type="date"
              value={customEndDate}
              onChange={e => setCustomEndDate(e.target.value)}
              className={`px-2.5 py-1 rounded-lg text-xs font-bold border ${inputBg}`}
            />
          </div>
        )}
      </div>

      {/* Main Payment History Display */}
      {filteredRecords.length === 0 ? (
        <div className={`p-12 text-center rounded-3xl border ${cardBg} space-y-3`}>
          <div className="w-16 h-16 rounded-3xl bg-amber-500/10 text-amber-500 flex items-center justify-center mx-auto">
            <History className="w-8 h-8" />
          </div>
          <h3 className={`text-base font-black ${textColor}`}>कोई किश्त भुगतान रिकॉर्ड नहीं मिला</h3>
          <p className={`text-xs ${subTextColor} max-w-md mx-auto`}>
            चयनित फिल्टर या खोज के अनुसार कोई पूर्व किश्त जमा नहीं मिली है। फ़िल्टर रीसेट करें या नया किश्त भुगतान दर्ज करें।
          </p>
          <button
            type="button"
            onClick={() => {
              setSearchQuery('');
              setSelectedMemberFilter('ALL');
              setPaymentModeFilter('ALL');
              setDateFilter('ALL');
              if (onClearPreSelectedMember) onClearPreSelectedMember();
            }}
            className="px-4 py-2 rounded-xl bg-amber-500 text-slate-950 font-black text-xs hover:bg-amber-400 transition-all cursor-pointer inline-flex items-center gap-1.5 shadow-md shadow-amber-500/20"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>सभी फ़िल्टर रीसेट करें</span>
          </button>
        </div>
      ) : viewLayout === 'MEMBERS' ? (
        /* ================= MEMBER ➔ RECEIPT ➔ INSTALLMENT DRILLDOWN VIEW ================= */
        <div className="space-y-4">
          {/* Sub-toolbar for Members View */}
          <div className="flex flex-wrap items-center justify-between gap-2 px-1">
            <div className="flex items-center gap-2 text-xs flex-wrap">
              <span className={`font-bold ${subTextColor}`}>
                छात्र सदस्य: <strong className="text-amber-400">{memberHierarchyList.length}</strong>
              </span>
              <span className="text-slate-600">•</span>
              <span className={`font-bold ${subTextColor}`}>
                कुल रसीदें: <strong className="text-slate-200">{memberHierarchyList.reduce((acc, m) => acc + m.receipts.length, 0)}</strong>
              </span>
              <span className="text-slate-600">•</span>
              <span className={`font-bold ${subTextColor}`}>
                कुल किश्तें: <strong className="text-emerald-400">{filteredRecords.length}</strong>
              </span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={expandAllHierarchy}
                className="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/10 text-slate-300 border border-white/10 text-xs font-bold transition-all flex items-center gap-1 cursor-pointer active:scale-95"
                title="सभी सदस्यों और रसीदों को खोलें"
              >
                <FolderOpen className="w-3.5 h-3.5 text-amber-400" />
                <span>सब खोलें</span>
              </button>
              <button
                type="button"
                onClick={collapseAllHierarchy}
                className="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/10 text-slate-300 border border-white/10 text-xs font-bold transition-all flex items-center gap-1 cursor-pointer active:scale-95"
                title="सभी को समेटें"
              >
                <FolderClosed className="w-3.5 h-3.5 text-slate-400" />
                <span>सब समेटें</span>
              </button>
            </div>
          </div>

          {/* Members List */}
          <div className="space-y-3">
            {hierarchyBatch.visibleItems.map((member, idx) => {
              const isMemberExpanded = expandedMembers.has(member.userId);
              return (
                <div
                  key={`${member.userId}-${idx}`}
                  className={`rounded-2xl border transition-all duration-200 overflow-hidden ${cardBg} ${
                    isMemberExpanded ? 'ring-1 ring-amber-500/40 shadow-lg' : 'hover:border-white/20'
                  }`}
                >
                  {/* Member Level 1 Header (Clickable to reveal Receipts) */}
                  <div
                    onClick={() => toggleMember(member.userId)}
                    className="p-4 sm:p-5 flex flex-col md:flex-row items-start md:items-center justify-between gap-4 cursor-pointer select-none hover:bg-white/[0.02] transition-colors"
                  >
                    <div className="flex items-start sm:items-center gap-3.5 flex-1 min-w-0">
                      {/* Member Photo Avatar with interactive lightbox */}
                      {(() => {
                        const rawPhoto = member.user?.photoUrl || '';
                        const directPhoto = rawPhoto ? convertGoogleDriveUrlToDirect(rawPhoto) : '';
                        const primaryBooking = member.receipts[0]?.booking;
                        const primarySeat = member.receipts[0]?.seat;
                        return (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              openStudentPhotoLightbox({
                                photoUrl: rawPhoto,
                                studentName: member.name,
                                studentPhone: member.phone,
                                seatNumber: member.seatLabel !== 'N/A' ? member.seatLabel : undefined,
                                cabinId: primarySeat?.cabinId,
                                status: member.totalDue <= 0 ? 'PAID' : 'DUE',
                                planType: primaryBooking?.bookingType || 'Installment Plan',
                                membershipType: primaryBooking?.bookingType || 'Standard Plan',
                                startDate: primaryBooking?.startDate,
                                entryDate: primaryBooking?.timestamp || primaryBooking?.startDate || member.user?.joinedDate,
                                expiryDate: primaryBooking?.endDate,
                                durationMonths: primaryBooking?.durationMonths,
                                paidAmount: member.totalPaid,
                                totalAmount: member.totalPaid + member.totalDue,
                                dueAmount: member.totalDue,
                                receiptNo: primaryBooking?.receiptNo || primaryBooking?.id,
                                approvedBy: primaryBooking?.approvedBy || (primaryBooking as any)?.recordedByName,
                                receiptBookName: primaryBooking?.receiptBookName,
                                drivePhotoId: member.user?.drivePhotoId,
                                drivePhotoUrl: member.user?.drivePhotoUrl,
                                user: member.user || null,
                                booking: primaryBooking || null,
                                seat: primarySeat || null
                              });
                            }}
                            className="relative group shrink-0 rounded-2xl overflow-hidden cursor-pointer focus:outline-none"
                            title="सदस्य फोटो व विवरण देखने के लिए क्लिक करें"
                          >
                            {directPhoto ? (
                              <div className="w-11 h-13 rounded-2xl overflow-hidden border-2 border-amber-500/40 hover:border-amber-400 group-hover:scale-105 transition-all shadow-md bg-slate-950 flex items-center justify-center">
                                <img
                                  src={directPhoto}
                                  alt={member.name}
                                  referrerPolicy="no-referrer"
                                  className="w-full h-full object-cover select-none"
                                  loading="lazy"
                                />
                                <div className="absolute inset-0 bg-black/25 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                                  <Eye className="w-3.5 h-3.5 text-white drop-shadow" />
                                </div>
                              </div>
                            ) : (
                              <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-amber-500/20 to-amber-600/30 text-amber-400 border border-amber-500/40 flex items-center justify-center font-black text-base shrink-0 shadow-inner">
                                {member.name.charAt(0).toUpperCase()}
                              </div>
                            )}
                          </button>
                        );
                      })()}

                      <div className="space-y-1 min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h3 className={`text-base font-black truncate ${textColor}`}>
                            {member.name}
                          </h3>
                          {member.seatLabel !== 'N/A' && (
                            <span className="px-2 py-0.5 rounded-lg text-[10px] font-black bg-amber-500/15 text-amber-400 border border-amber-500/30">
                              सीट #{member.seatLabel}
                            </span>
                          )}
                          {member.phone && (
                            <span className={`text-xs flex items-center gap-1 font-mono ${subTextColor}`}>
                              <Phone className="w-3 h-3 text-slate-500" />
                              {member.phone}
                            </span>
                          )}
                        </div>

                        {/* Summary Badges on Member Header */}
                        <div className="flex items-center gap-2.5 flex-wrap text-xs pt-0.5">
                          <span className="px-2.5 py-0.5 rounded-lg bg-white/5 border border-white/10 text-slate-300 font-bold text-[11px] flex items-center gap-1">
                            <Receipt className="w-3 h-3 text-amber-400" />
                            <span><strong>{member.receipts.length}</strong> रसीद{member.receipts.length > 1 ? 'ें' : ''}</span>
                          </span>

                          <span className="px-2.5 py-0.5 rounded-lg bg-amber-500/15 border border-amber-500/30 text-amber-400 font-black text-[11px] flex items-center gap-1">
                            <Coins className="w-3 h-3 text-amber-400" />
                            <span><strong>{member.totalInstallmentsCount}</strong> किश्त{member.totalInstallmentsCount > 1 ? 'ें' : ''} दर्ज</span>
                          </span>

                          <span className="text-emerald-400 font-bold text-xs flex items-center gap-1">
                            <span>कुल जमा:</span>
                            <strong className="font-mono text-xs sm:text-sm">₹{member.totalPaid.toLocaleString()}</strong>
                          </span>

                          {member.totalDue > 0 ? (
                            <span className="text-rose-400 font-bold text-xs flex items-center gap-1">
                              <span>कुल बकाया:</span>
                              <strong className="font-mono text-xs sm:text-sm">₹{member.totalDue.toLocaleString()}</strong>
                            </span>
                          ) : (
                            <span className="text-emerald-400 font-bold text-xs flex items-center gap-1">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>पूर्ण चुकता</span>
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Member Header Right Button */}
                    <div className="flex items-center gap-2 w-full md:w-auto justify-between md:justify-end pt-2 md:pt-0 border-t md:border-t-0 border-white/5 shrink-0">
                      <div className={`px-3 py-1.5 rounded-xl text-xs font-black transition-all flex items-center gap-1.5 ${
                        isMemberExpanded
                          ? 'bg-amber-500 text-slate-950 shadow-md shadow-amber-500/25'
                          : 'bg-white/5 hover:bg-white/10 text-slate-300 border border-white/10'
                      }`}>
                        <span>{isMemberExpanded ? 'रसीदें समेटें' : `रसीदें देखें (${member.receipts.length})`}</span>
                        {isMemberExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                      </div>
                    </div>
                  </div>

                  {/* Level 2: RECEIPTS LIST (Revealed when Member is clicked) */}
                  {isMemberExpanded && (
                    <div className="p-3 sm:p-5 pt-0 border-t border-white/10 bg-black/15 space-y-3.5">
                      <div className="pt-3 pb-1 flex items-center justify-between text-xs">
                        <span className="font-bold text-amber-400 flex items-center gap-1.5">
                          <Receipt className="w-4 h-4" />
                          <span>इस सदस्य की रसीदें (रसीद दबाकर किश्तें देखें):</span>
                        </span>
                        <span className="text-[11px] text-slate-400">
                          {member.receipts.length} रसीद{member.receipts.length > 1 ? 'ें' : ''} उपलब्ध
                        </span>
                      </div>

                      {member.receipts.map((receipt, rIdx) => {
                        const isReceiptExpanded = expandedReceipts.has(receipt.bookingId);
                        return (
                          <div
                            key={`${receipt.bookingId}-${rIdx}`}
                            className={`rounded-xl border transition-all overflow-hidden ${
                              isReceiptExpanded
                                ? 'bg-amber-500/[0.04] border-amber-500/40 shadow-sm'
                                : 'bg-white/[0.02] border-white/10 hover:border-white/20'
                            }`}
                          >
                            {/* Receipt Header (Clickable to reveal Installments) */}
                            <div
                              onClick={() => toggleReceipt(receipt.bookingId)}
                              className="p-3 sm:p-4 flex flex-col md:flex-row items-start md:items-center justify-between gap-3 cursor-pointer select-none hover:bg-white/[0.02] transition-colors"
                            >
                              <div className="flex items-center gap-3 flex-1 min-w-0">
                                <div className={`p-2.5 rounded-xl shrink-0 transition-colors ${
                                  isReceiptExpanded ? 'bg-amber-500 text-slate-950 font-black' : 'bg-white/10 text-amber-400'
                                }`}>
                                  <Receipt className="w-4 h-4" />
                                </div>

                                <div className="space-y-0.5 min-w-0 flex-1">
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <span className="font-mono font-black text-sm text-white">
                                      रसीद #{receipt.receiptNo}
                                    </span>
                                    {receipt.bookingDate && (
                                      <span className="text-[11px] text-slate-400 flex items-center gap-1">
                                        <Calendar className="w-3 h-3 text-slate-500" />
                                        <span>पंजीकरण: {receipt.bookingDate}</span>
                                      </span>
                                    )}
                                    {receipt.seat && (
                                      <span className="px-2 py-0.5 rounded bg-white/5 text-[10px] font-bold text-slate-300">
                                        सीट #{formatCleanSeatNumber(receipt.seat.seatNumber, seats)}
                                      </span>
                                    )}
                                  </div>

                                  {(() => {
                                    const breakdown = getBookingInstallmentBreakdown(receipt.booking);
                                    return (
                                      <div className="flex items-center gap-3 text-xs flex-wrap pt-0.5">
                                        <span className="text-slate-400 text-[11px]">
                                          कुल कोर्स फीस: <strong className="text-slate-200 font-mono">₹{receipt.totalFee.toLocaleString()}</strong>
                                        </span>
                                        <span className="text-emerald-400 text-[11px]">
                                          कुल जमा: <strong className="font-mono">₹{receipt.paidAmount.toLocaleString()}</strong>
                                          {breakdown.isMulti && (
                                            <span className="ml-1 font-mono text-amber-300 font-bold">({breakdown.expression})</span>
                                          )}
                                        </span>
                                        <span className={`text-[11px] ${receipt.dueAmount > 0 ? 'text-rose-400' : 'text-emerald-400'}`}>
                                          {receipt.dueAmount > 0 ? `शेष बकाया: ₹${receipt.dueAmount.toLocaleString()}` : '✓ पूर्ण चुकता'}
                                        </span>
                                      </div>
                                    );
                                  })()}
                                </div>
                              </div>

                              <div className="flex items-center gap-2 w-full md:w-auto justify-between md:justify-end pt-2 md:pt-0 border-t md:border-t-0 border-white/5 shrink-0">
                                <span className="px-2.5 py-1 rounded-lg text-xs font-black bg-amber-500/15 text-amber-400 border border-amber-500/30 flex items-center gap-1">
                                  <Coins className="w-3.5 h-3.5" />
                                  <span>{receipt.installments.length} किश्तें दर्ज</span>
                                </span>

                                <div className={`px-2.5 py-1 rounded-lg text-xs font-black flex items-center gap-1.5 transition-all ${
                                  isReceiptExpanded ? 'bg-amber-500 text-slate-950' : 'bg-white/10 text-slate-300'
                                }`}>
                                  <span>{isReceiptExpanded ? 'किश्तें समेटें' : 'किश्तें देखें'}</span>
                                  {isReceiptExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                                </div>
                              </div>
                            </div>

                            {/* Level 3: INSTALLMENTS LIST (Revealed when Receipt is clicked) */}
                            {isReceiptExpanded && (
                              <div className="p-3 sm:p-4 pt-0 space-y-3 border-t border-white/10 mt-1">
                                <div className="pt-2 text-xs font-bold text-slate-400 flex items-center justify-between flex-wrap gap-2">
                                  <span className="flex items-center gap-1.5 text-amber-400">
                                    <Coins className="w-3.5 h-3.5" />
                                    <span>इस रसीद की सभी किश्तें ({receipt.installments.length}):</span>
                                  </span>
                                  <span className="text-[11px] text-slate-400 italic">
                                    📱 पूरी रसीद व विवरण देखने हेतु किसी भी किश्त पर दबाएं
                                  </span>
                                </div>

                                {receipt.installments.map((inst) => {
                                  return (
                                    <div
                                      key={inst.id}
                                      onClick={() => setSelectedInstallmentDetail({
                                        installment: inst.raw,
                                        booking: receipt.booking,
                                        user: member.user,
                                        seat: receipt.seat,
                                        index: inst.installmentNumber - 1,
                                        totalCount: receipt.installments.length
                                      })}
                                      className={`rounded-xl border transition-all overflow-hidden cursor-pointer active:scale-[0.99] group ${
                                        isDark
                                          ? 'bg-zinc-900/90 border-zinc-700/60 hover:border-amber-500 hover:shadow-lg hover:shadow-amber-500/10'
                                          : 'bg-white border-slate-200 hover:border-amber-400 shadow-sm hover:shadow-md'
                                      }`}
                                      title="किश्त विवरण व रसीद देखने हेतु टैप करें"
                                    >
                                      {/* 1. PROPER DATE ON TOP OF THE INSTALLMENT ("uske upr proper date") */}
                                      <div className="flex items-center justify-between px-3.5 py-2 bg-gradient-to-r from-amber-500/20 via-amber-500/10 to-transparent border-b border-amber-500/20 text-xs">
                                        <div className="flex items-center gap-2">
                                          <div className="p-1 rounded-md bg-amber-500 text-slate-950 font-black">
                                            <Calendar className="w-3.5 h-3.5" />
                                          </div>
                                          <span className="font-bold text-slate-300 text-xs">
                                            जमा दिनांक व समय: <strong className="text-amber-400 font-mono text-xs sm:text-[13px]">{inst.paidDate || 'उपलब्ध नहीं'}</strong>
                                          </span>
                                        </div>
                                        {inst.recordedByName && (
                                          <div className="flex items-center gap-1 text-[11px] text-slate-400">
                                            <UserCheck className="w-3.5 h-3.5 text-slate-500" />
                                            <span>दर्जकर्ता: <strong className="text-slate-300">{inst.recordedByName}</strong></span>
                                          </div>
                                        )}
                                      </div>

                                      {/* 2. MAIN INSTALLMENT BODY WITH HIGHLIGHTED KIST NUMBER ("kist number usme hilight dena") */}
                                      <div className="p-3 sm:p-4 flex flex-col md:flex-row items-start md:items-center justify-between gap-3">
                                        <div className="flex items-center gap-3 flex-1 min-w-0">
                                          {/* BOLD HIGHLIGHTED KIST NUMBER BADGE */}
                                          <div className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-amber-500 via-amber-400 to-yellow-400 text-slate-950 font-black text-xs sm:text-sm shadow-md shadow-amber-500/30 flex items-center gap-1.5 border border-amber-200 shrink-0 group-hover:scale-105 transition-transform">
                                            <Coins className="w-4 h-4 text-slate-950 fill-slate-950" />
                                            <span>किश्त #{inst.installmentNumber}</span>
                                          </div>

                                          <div className="min-w-0 space-y-0.5">
                                            <div className="flex items-center gap-2 flex-wrap">
                                              <span className="text-base sm:text-lg font-black text-emerald-400 font-mono">
                                                ₹{inst.amount.toLocaleString()}
                                              </span>
                                              <span className={`px-2 py-0.5 rounded-md text-[9px] font-black uppercase ${
                                                inst.paymentMode === 'CASH'
                                                  ? 'bg-amber-500/20 text-amber-400 border border-amber-500/30'
                                                  : inst.paymentMode === 'ONLINE'
                                                    ? 'bg-indigo-500/20 text-indigo-400 border border-indigo-500/30'
                                                    : 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                                              }`}>
                                                {inst.paymentMode === 'CASH' ? '💵 नकद (CASH)' : inst.paymentMode === 'ONLINE' ? '📱 ऑनलाइन (UPI)' : '🔄 स्प्लिट'}
                                              </span>

                                              {inst.receiptNo && (
                                                <span className="text-[9px] font-mono font-bold text-slate-400 bg-white/5 px-1.5 py-0.5 rounded">
                                                  रसीद #{inst.receiptNo}
                                                </span>
                                              )}
                                            </div>

                                            {inst.notes && (
                                              <p className={`text-xs italic ${subTextColor} truncate`}>
                                                📝 {inst.notes}
                                              </p>
                                            )}
                                          </div>
                                        </div>

                                        {/* Actions: View Details / WhatsApp / Delete */}
                                        <div className="flex items-center gap-2 w-full md:w-auto justify-end pt-2 md:pt-0 border-t md:border-t-0 border-white/5 shrink-0">
                                          {/* 3. CLICK TO VIEW FULL INSTALLMENT DETAILS ("fir installment dabau to installment details view") */}
                                          <button
                                            type="button"
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              setSelectedInstallmentDetail({
                                                installment: inst.raw,
                                                booking: receipt.booking,
                                                user: member.user,
                                                seat: receipt.seat,
                                                index: inst.installmentNumber - 1,
                                                totalCount: receipt.installments.length
                                              });
                                            }}
                                            className="px-3.5 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-black transition-all flex items-center gap-1.5 shadow-md shadow-amber-500/20 cursor-pointer active:scale-95"
                                            title="मोबाइल स्क्रीन पर किश्त की संपूर्ण रसीद व विवरण देखें"
                                          >
                                            <Receipt className="w-3.5 h-3.5" />
                                            <span>📱 विवरण देखें</span>
                                          </button>

                                          {/* WhatsApp dispatch */}
                                          <button
                                            type="button"
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              setWhatsAppModalData({
                                                booking: receipt.booking,
                                                user: member.user,
                                                seat: receipt.seat,
                                                mode: 'SINGLE_INSTALLMENT',
                                                installment: inst.raw
                                              });
                                            }}
                                            className="p-1.5 rounded-xl bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-400 border border-emerald-500/30 transition-all cursor-pointer"
                                            title="WhatsApp पर रसीद भेजें"
                                          >
                                            <MessageCircle className="w-4 h-4" />
                                          </button>

                                          {/* Delete installment (Admin/Manager only) */}
                                          {!isMember && (
                                            <button
                                              type="button"
                                              onClick={(e) => {
                                                e.stopPropagation();
                                                handleOpenDeleteModal(inst.item);
                                              }}
                                              className="p-1.5 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 border border-rose-500/20 transition-all cursor-pointer"
                                              title="किश्त प्रविष्टि हटाएं"
                                            >
                                              <Trash2 className="w-3.5 h-3.5" />
                                            </button>
                                          )}
                                        </div>
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          <LoadNextBatchBar
            shownCount={hierarchyBatch.shownCount}
            totalCount={hierarchyBatch.totalCount}
            remainingCount={hierarchyBatch.remainingCount}
            nextBatchSize={hierarchyBatch.nextBatchSize}
            hasMore={hierarchyBatch.hasMore}
            isSearchBypassActive={hierarchyBatch.isSearchBypassActive}
            canCollapse={hierarchyBatch.canCollapse}
            batchSize={hierarchyBatch.batchSize}
            itemLabel="members"
            theme={theme}
            onLoadNext={hierarchyBatch.loadNextBatch}
            onCollapse={hierarchyBatch.resetToInitial}
          />
        </div>
      ) : viewLayout === 'TIMELINE' ? (
        /* ================= TIMELINE VIEW ================= */
        <div className="space-y-3">
          {recordsBatch.visibleItems.map((item, index) => {
            const isDeleting = deletingInstId === item.id;
            return (
              <div
                key={item.id || index}
                className={`p-4 sm:p-5 rounded-2xl border transition-all hover:border-amber-500/40 relative overflow-hidden ${cardBg}`}
              >
                {/* Visual Left Accent Ribbon */}
                <div className={`absolute top-0 left-0 bottom-0 w-1.5 ${
                  item.paymentMode === 'CASH'
                    ? 'bg-amber-500'
                    : item.paymentMode === 'ONLINE'
                      ? 'bg-indigo-500'
                      : 'bg-emerald-500'
                }`} />

                <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-3 pl-2">
                  {/* Member & Payment Core Details */}
                  <div className="flex items-start gap-3 flex-1 min-w-0">
                    {/* Member Photo Thumbnail with interactive lightbox */}
                    {(() => {
                      const rawPhoto = item.user?.photoUrl || '';
                      const directPhoto = rawPhoto ? convertGoogleDriveUrlToDirect(rawPhoto) : '';
                      return (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            openStudentPhotoLightbox({
                              photoUrl: rawPhoto,
                              studentName: item.user?.name,
                              studentPhone: item.user?.phone,
                              seatNumber: item.seat?.seatNumber || item.booking.seatId,
                              cabinId: item.seat?.cabinId,
                              status: item.currentBookingDue <= 0 ? 'PAID' : 'DUE',
                              planType: item.booking.bookingType || 'Installment Plan',
                              membershipType: item.booking.bookingType || 'Standard Plan',
                              startDate: item.booking.startDate,
                              entryDate: item.booking.timestamp || item.booking.startDate || item.user?.joinedDate,
                              expiryDate: item.booking.endDate,
                              durationMonths: item.booking.durationMonths,
                              paidAmount: item.paidAmount || item.amount,
                              totalAmount: item.totalFee,
                              dueAmount: item.currentBookingDue,
                              receiptNo: item.receiptNo || item.booking.receiptNo,
                              approvedBy: item.recordedByName || item.booking.approvedBy,
                              receiptBookName: item.booking.receiptBookName,
                              drivePhotoId: item.user?.drivePhotoId,
                              drivePhotoUrl: item.user?.drivePhotoUrl,
                              user: item.user || null,
                              booking: item.booking,
                              seat: item.seat || null
                            });
                          }}
                          className="relative group shrink-0 rounded-xl overflow-hidden cursor-pointer focus:outline-none"
                          title="सदस्य फोटो देखने के लिए क्लिक करें"
                        >
                          {directPhoto ? (
                            <div className="w-10 h-12 rounded-xl overflow-hidden border border-amber-500/40 hover:border-amber-400 group-hover:scale-105 transition-all shadow-sm bg-slate-950 flex items-center justify-center">
                              <img
                                src={directPhoto}
                                alt={item.user?.name || 'Member'}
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
                              <User className="w-4 h-4 opacity-75" />
                              <span className="text-[7.5px] font-bold">{(item.user?.name || 'M').charAt(0).toUpperCase()}</span>
                            </div>
                          )}
                        </button>
                      );
                    })()}

                    {/* HIGHLIGHTED KIST NUMBER BADGE */}
                    <div className="px-3 py-1.5 rounded-xl bg-gradient-to-r from-amber-500 via-amber-400 to-yellow-400 text-slate-950 font-black text-xs sm:text-sm shadow-md shadow-amber-500/20 flex items-center gap-1.5 border border-amber-300 shrink-0">
                      <Coins className="w-4 h-4 text-slate-950" />
                      <span>किश्त #{item.installmentNumber}</span>
                    </div>

                    <div className="space-y-1 min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h4 className={`text-sm font-black truncate ${textColor}`}>
                          {item.user?.name || 'अज्ञात सदस्य'}
                        </h4>

                        {item.seat && (
                          <span className="px-2 py-0.5 rounded-lg text-[10px] font-black bg-amber-500/15 text-amber-400 border border-amber-500/20">
                            सीट #{formatCleanSeatNumber(item.seat.seatNumber, seats)}
                          </span>
                        )}

                        <span className={`px-2 py-0.5 rounded-md text-[9px] font-black uppercase ${
                          item.paymentMode === 'CASH'
                            ? 'bg-amber-500/20 text-amber-400 border border-amber-500/30'
                            : item.paymentMode === 'ONLINE'
                              ? 'bg-indigo-500/20 text-indigo-400 border border-indigo-500/30'
                              : 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                        }`}>
                          {item.paymentMode === 'CASH' ? '💵 नकद (CASH)' : item.paymentMode === 'ONLINE' ? '📱 ऑनलाइन (UPI)' : '🔄 स्प्लिट (SPLIT)'}
                        </span>

                        {item.receiptNo && (
                          <span className="text-[9px] font-mono font-bold text-slate-400 bg-white/5 px-1.5 py-0.5 rounded">
                            रसीद #{item.receiptNo}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-3 text-xs flex-wrap">
                        <div className="flex items-center gap-1 text-slate-400">
                          <Calendar className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                          <span className="font-bold text-[11px] text-slate-300">
                            {item.paidDate || 'N/A'}
                          </span>
                        </div>

                        {item.user?.phone && (
                          <div className="flex items-center gap-1 text-slate-400">
                            <Phone className="w-3 h-3 text-slate-500 shrink-0" />
                            <span className="font-mono text-[10.5px]">{item.user.phone}</span>
                          </div>
                        )}

                        {item.recordedByName && (
                          <div className="flex items-center gap-1 text-slate-400">
                            <UserCheck className="w-3 h-3 text-slate-500 shrink-0" />
                            <span className="text-[10px]">प्रबंधक: {item.recordedByName}</span>
                          </div>
                        )}
                      </div>

                      {/* Notes / Remarks Callout */}
                      {item.notes && (
                        <div className="p-2 rounded-xl bg-black/20 border border-white/5 mt-1.5 flex items-start gap-1.5">
                          <span className="text-amber-400 text-xs shrink-0">📝</span>
                          <p className={`text-xs italic ${subTextColor}`}>
                            {item.notes}
                          </p>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Financial Overview & Actions */}
                  <div className="flex md:flex-col items-end justify-between md:justify-center w-full md:w-auto gap-2 pt-2 md:pt-0 border-t md:border-t-0 border-white/5 shrink-0">
                    <div className="text-left md:text-right">
                      <span className={`text-[9px] font-black uppercase tracking-wider block ${subTextColor}`}>
                        जमा किश्त राशि
                      </span>
                      <p className="text-lg sm:text-xl font-black text-emerald-400">
                        ₹{item.amount.toLocaleString()}
                      </p>
                      <p className={`text-[9px] font-bold ${item.currentBookingDue > 0 ? 'text-rose-400' : 'text-slate-400'}`}>
                        {item.currentBookingDue > 0 ? `शेष बकाया: ₹${item.currentBookingDue.toLocaleString()}` : '✓ पूर्ण चुकता'}
                      </p>
                    </div>

                    {/* Action Buttons */}
                    <div className="flex items-center gap-1.5 flex-wrap justify-end">
                      {/* Mobile Detail Modal Trigger */}
                      <button
                        type="button"
                        onClick={() => {
                          const rawInst: FeeInstallmentItem = {
                            id: item.id,
                            installmentNumber: item.installmentNumber,
                            amount: item.amount,
                            paidAmount: item.paidAmount,
                            paidDate: item.paidDate,
                            date: item.paidDate,
                            dueDate: item.dueDate,
                            paymentMode: item.paymentMode,
                            cashAmount: item.cashAmount,
                            onlineAmount: item.onlineAmount,
                            receiptNo: item.receiptNo,
                            transactionRef: item.transactionRef,
                            notes: item.notes,
                            recordedBy: item.recordedBy,
                            recordedByName: item.recordedByName,
                            paid: true
                          };
                          setSelectedInstallmentDetail({
                            installment: rawInst,
                            booking: item.booking,
                            user: item.user,
                            seat: item.seat,
                            index: item.installmentNumber - 1,
                            totalCount: item.booking.installments?.length || 1
                          });
                        }}
                        className="px-2 py-1 rounded-xl bg-amber-500/10 hover:bg-amber-500/20 text-amber-400 border border-amber-500/30 text-[11px] font-bold transition-all cursor-pointer flex items-center gap-1"
                        title="मोबाइल व्यू: किश्त की पूरी रसीद व विवरण देखें"
                      >
                        <Receipt className="w-3.5 h-3.5" />
                        <span>विवरण देखें</span>
                      </button>

                      {item.user?.phone && (
                        <button
                          type="button"
                          onClick={() => {
                            const rawInst: FeeInstallmentItem = {
                              id: item.id,
                              installmentNumber: item.installmentNumber,
                              amount: item.amount,
                              paidAmount: item.paidAmount,
                              paidDate: item.paidDate,
                              date: item.paidDate,
                              dueDate: item.dueDate,
                              paymentMode: item.paymentMode,
                              cashAmount: item.cashAmount,
                              onlineAmount: item.onlineAmount,
                              receiptNo: item.receiptNo,
                              transactionRef: item.transactionRef,
                              notes: item.notes,
                              recordedBy: item.recordedBy,
                              recordedByName: item.recordedByName,
                              paid: true
                            };
                            setWhatsAppModalData({
                              booking: item.booking,
                              user: item.user,
                              seat: item.seat,
                              mode: 'SINGLE_INSTALLMENT',
                              installment: rawInst
                            });
                          }}
                          className="p-1.5 rounded-xl bg-emerald-500/10 hover:bg-emerald-500 text-emerald-400 hover:text-white transition-all cursor-pointer"
                          title="व्हाट्सएप रसीद भेजें (WhatsApp receipt)"
                        >
                          <MessageCircle className="w-4 h-4" />
                        </button>
                      )}

                      {!isMember && (
                        <button
                          type="button"
                          disabled={deletingInstId === item.id}
                          onClick={() => handleOpenDeleteModal(item)}
                          className="px-2.5 py-1.5 rounded-xl bg-rose-500/10 hover:bg-rose-500 text-rose-400 hover:text-white transition-all cursor-pointer text-xs font-bold flex items-center gap-1"
                          title="गलती से भरी किश्त हटाएं / डिलीट करें (Delete Mistaken Installment)"
                        >
                          {deletingInstId === item.id ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Trash2 className="w-3.5 h-3.5" />
                          )}
                          <span className="hidden sm:inline">हटाएं</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
          <LoadNextBatchBar
            shownCount={recordsBatch.shownCount}
            totalCount={recordsBatch.totalCount}
            remainingCount={recordsBatch.remainingCount}
            nextBatchSize={recordsBatch.nextBatchSize}
            hasMore={recordsBatch.hasMore}
            isSearchBypassActive={recordsBatch.isSearchBypassActive}
            canCollapse={recordsBatch.canCollapse}
            batchSize={recordsBatch.batchSize}
            itemLabel="payments"
            theme={theme}
            onLoadNext={recordsBatch.loadNextBatch}
            onCollapse={recordsBatch.resetToInitial}
          />
        </div>
      ) : (
        /* ================= TABULAR LEDGER VIEW ================= */
        <div className={`rounded-2xl border overflow-hidden ${cardBg}`}>
          <div className="overflow-x-auto custom-scrollbar">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-white/10 bg-black/20 text-[10px] font-black uppercase text-slate-400 tracking-wider">
                  <th className="py-3 px-3">क्र.</th>
                  <th className="py-3 px-3">जमा तारीख / समय</th>
                  <th className="py-3 px-3">छात्र का नाम व सीट</th>
                  <th className="py-3 px-3">किश्त सं.</th>
                  <th className="py-3 px-3 text-right">जमा राशि</th>
                  <th className="py-3 px-3">माध्यम</th>
                  <th className="py-3 px-3">टिप्पणी / विवरण (Notes)</th>
                  <th className="py-3 px-3">प्रबंधक</th>
                  <th className="py-3 px-3 text-right">शेष बकाया</th>
                  <th className="py-3 px-3 text-center">कार्रवाई</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5 font-medium">
                {recordsBatch.visibleItems.map((item, idx) => {
                  const isDeleting = deletingInstId === item.id;
                  return (
                    <tr key={item.id || idx} className="hover:bg-white/5 transition-colors">
                      <td className="py-2.5 px-3 text-slate-500 font-bold">{idx + 1}</td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <span className="font-bold text-slate-300 block">{item.paidDate || 'N/A'}</span>
                        {item.receiptNo && (
                          <span className="text-[9px] text-slate-500">#{item.receiptNo}</span>
                        )}
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="flex items-center gap-2">
                          {(() => {
                            const rawPhoto = item.user?.photoUrl || '';
                            const directPhoto = rawPhoto ? convertGoogleDriveUrlToDirect(rawPhoto) : '';
                            return (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  openStudentPhotoLightbox({
                                    photoUrl: rawPhoto,
                                    studentName: item.user?.name,
                                    studentPhone: item.user?.phone,
                                    seatNumber: item.seat?.seatNumber || item.booking.seatId,
                                    cabinId: item.seat?.cabinId,
                                    status: item.currentBookingDue <= 0 ? 'PAID' : 'DUE',
                                    planType: item.booking.bookingType || 'Installment Plan',
                                    membershipType: item.booking.bookingType || 'Standard Plan',
                                    startDate: item.booking.startDate,
                                    entryDate: item.booking.timestamp || item.booking.startDate || item.user?.joinedDate,
                                    expiryDate: item.booking.endDate,
                                    durationMonths: item.booking.durationMonths,
                                    paidAmount: item.paidAmount || item.amount,
                                    totalAmount: item.totalFee,
                                    dueAmount: item.currentBookingDue,
                                    receiptNo: item.receiptNo || item.booking.receiptNo,
                                    approvedBy: item.recordedByName || item.booking.approvedBy,
                                    receiptBookName: item.booking.receiptBookName,
                                    drivePhotoId: item.user?.drivePhotoId,
                                    drivePhotoUrl: item.user?.drivePhotoUrl,
                                    user: item.user || null,
                                    booking: item.booking,
                                    seat: item.seat || null
                                  });
                                }}
                                className="relative group shrink-0 rounded-lg overflow-hidden cursor-pointer focus:outline-none"
                                title="सदस्य फोटो देखने के लिए क्लिक करें"
                              >
                                {directPhoto ? (
                                  <div className="w-7 h-9 rounded-lg overflow-hidden border border-amber-500/40 hover:border-amber-400 group-hover:scale-105 transition-all shadow-xs bg-slate-950 flex items-center justify-center">
                                    <img
                                      src={directPhoto}
                                      alt={item.user?.name || 'Member'}
                                      referrerPolicy="no-referrer"
                                      className="w-full h-full object-cover select-none"
                                      loading="lazy"
                                    />
                                  </div>
                                ) : (
                                  <div className="w-7 h-9 rounded-lg bg-amber-600/20 border border-amber-500/30 text-amber-400 flex items-center justify-center font-bold text-[9px] shrink-0">
                                    {(item.user?.name || 'M').charAt(0).toUpperCase()}
                                  </div>
                                )}
                              </button>
                            );
                          })()}
                          <div className="min-w-0">
                            <span className={`font-black block truncate ${textColor}`}>{item.user?.name || 'अज्ञात'}</span>
                            <div className="flex items-center gap-1.5 text-[10px] text-slate-400">
                              {item.seat && <span>🪑 #{formatCleanSeatNumber(item.seat.seatNumber, seats)}</span>}
                              {item.user?.phone && <span>📞 {item.user.phone}</span>}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="py-2.5 px-3">
                        <span className="px-2.5 py-1 rounded-lg bg-gradient-to-r from-amber-500 to-yellow-400 text-slate-950 font-black text-[11px] shadow-sm flex items-center gap-1 border border-amber-300 inline-flex">
                          <Coins className="w-3 h-3 text-slate-950" />
                          <span>किश्त #{item.installmentNumber}</span>
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-right font-black text-emerald-400 text-sm">
                        ₹{item.amount.toLocaleString()}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <span className={`px-2 py-0.5 rounded-md text-[9px] font-black ${
                          item.paymentMode === 'CASH'
                            ? 'bg-amber-500/15 text-amber-400'
                            : item.paymentMode === 'ONLINE'
                              ? 'bg-indigo-500/15 text-indigo-400'
                              : 'bg-emerald-500/15 text-emerald-400'
                        }`}>
                          {item.paymentMode}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 max-w-xs truncate">
                        <span className={`text-[11px] italic ${subTextColor}`}>
                          {item.notes || '-'}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-slate-400 text-[10px]">
                        {item.recordedByName || 'Admin'}
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        <span className={`font-bold text-xs ${item.currentBookingDue > 0 ? 'text-rose-400' : 'text-slate-400'}`}>
                          ₹{item.currentBookingDue.toLocaleString()}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        <div className="flex items-center justify-center gap-1">
                          {/* Mobile Detail Modal Trigger */}
                          <button
                            type="button"
                            onClick={() => {
                              const rawInst: FeeInstallmentItem = {
                                id: item.id,
                                installmentNumber: item.installmentNumber,
                                amount: item.amount,
                                paidAmount: item.paidAmount,
                                paidDate: item.paidDate,
                                date: item.paidDate,
                                dueDate: item.dueDate,
                                paymentMode: item.paymentMode,
                                cashAmount: item.cashAmount,
                                onlineAmount: item.onlineAmount,
                                receiptNo: item.receiptNo,
                                transactionRef: item.transactionRef,
                                notes: item.notes,
                                recordedBy: item.recordedBy,
                                recordedByName: item.recordedByName,
                                paid: true
                              };
                              setSelectedInstallmentDetail({
                                installment: rawInst,
                                booking: item.booking,
                                user: item.user,
                                seat: item.seat,
                                index: item.installmentNumber - 1,
                                totalCount: item.booking.installments?.length || 1
                              });
                            }}
                            className="p-1.5 rounded-lg bg-amber-500/10 hover:bg-amber-500/20 text-amber-400 border border-amber-500/30 transition-all cursor-pointer"
                            title="किश्त की पूरी रसीद व विवरण देखें (Mobile Detail)"
                          >
                            <Receipt className="w-3.5 h-3.5" />
                          </button>

                          {/* WhatsApp dispatch */}
                          {item.user?.phone && (
                            <button
                              type="button"
                              onClick={() => {
                                const rawInst: FeeInstallmentItem = {
                                  id: item.id,
                                  installmentNumber: item.installmentNumber,
                                  amount: item.amount,
                                  paidAmount: item.paidAmount,
                                  paidDate: item.paidDate,
                                  date: item.paidDate,
                                  dueDate: item.dueDate,
                                  paymentMode: item.paymentMode,
                                  cashAmount: item.cashAmount,
                                  onlineAmount: item.onlineAmount,
                                  receiptNo: item.receiptNo,
                                  transactionRef: item.transactionRef,
                                  notes: item.notes,
                                  recordedBy: item.recordedBy,
                                  recordedByName: item.recordedByName,
                                  paid: true
                                };
                                setWhatsAppModalData({
                                  booking: item.booking,
                                  user: item.user,
                                  seat: item.seat,
                                  mode: 'SINGLE_INSTALLMENT',
                                  installment: rawInst
                                });
                              }}
                              className="p-1.5 rounded-lg bg-emerald-500/10 hover:bg-emerald-500 text-emerald-400 hover:text-white transition-all cursor-pointer"
                              title="व्हाट्सएप रसीद भेजें"
                            >
                              <MessageCircle className="w-3.5 h-3.5" />
                            </button>
                          )}

                          {!isMember && (
                            <button
                              type="button"
                              disabled={deletingInstId === item.id}
                              onClick={() => handleOpenDeleteModal(item)}
                              className="p-1.5 rounded-lg bg-rose-500/10 hover:bg-rose-500 text-rose-400 hover:text-white transition-all cursor-pointer"
                              title="किश्त हटाएं (Delete)"
                            >
                              {deletingInstId === item.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <LoadNextBatchBar
            shownCount={recordsBatch.shownCount}
            totalCount={recordsBatch.totalCount}
            remainingCount={recordsBatch.remainingCount}
            nextBatchSize={recordsBatch.nextBatchSize}
            hasMore={recordsBatch.hasMore}
            isSearchBypassActive={recordsBatch.isSearchBypassActive}
            canCollapse={recordsBatch.canCollapse}
            batchSize={recordsBatch.batchSize}
            itemLabel="payments"
            theme={theme}
            onLoadNext={recordsBatch.loadNextBatch}
            onCollapse={recordsBatch.resetToInitial}
            className="mx-3 mb-3"
          />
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

      {/* WhatsApp Dispatch Modal */}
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
export default InstallmentPaymentHistoryView;
