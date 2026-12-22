import React, { useMemo, useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Booking, User, Role, Seat, AppSettings, PaymentMode } from './types';
import { safeHtml2Jpg } from './src/utils/pdfExportHelper';
import { printHtmlDocumentDirect, buildFormalPrintDocument } from './src/utils/directPrintHelper';
import { exportMultiSheetLedgerExcel, exportCancelledMembershipsExcel, exportFeeInstallmentsExcel } from './src/utils/spreadsheetExportHelper';
import { 
  DollarSign, Wallet, CreditCard, Calendar, ArrowUpRight, 
  TrendingUp, Download, Search, Filter, Clock, History, Smartphone, Banknote,
  CalendarRange, RotateCcw, ArrowRight, Eye, Loader2, Activity, ShieldCheck, 
  Database, AlertCircle, Layers, CheckSquare, Zap, BadgeHelp, X, Ban,
  FileSpreadsheet, Coins, Phone, MessageSquare, Printer, CheckCircle2, ChevronRight,
  User as UserIcon, BookOpen, AlertTriangle, LayoutGrid, Table as TableIcon, Share2,
  BarChart3, Grid3X3, ArrowUpDown
} from 'lucide-react';
import { 
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip, 
  PieChart as RechartsPieChart, Pie as RechartsPie, Cell,
  BarChart, Bar
} from 'recharts';
import { SafeChartContainer } from './src/components/SafeChartContainer';
import ReceiptModal from './ReceiptModal';
import { Badge, AppTheme, FinancialLedgerSkeleton } from './UI';
import { useFastSearch } from './src/hooks/useFastSearch';
import { useIncrementalBatchList } from './src/hooks/useIncrementalBatchList';
import { LoadNextBatchBar } from './src/components/LoadNextBatchBar';
import { SearchSuggestionsPopover } from './src/components/SearchSuggestionsPopover';
import {
  getBookingPaidAmount,
  getBookingTotalFee,
  getBookingDueAmount,
  getBookingCashCollected,
  getBookingOnlineCollected,
  getBookingInstallmentBreakdown
} from './src/utils/bookingHelper';
import { MockDb } from './services/mockDb';

interface IncomeDataViewProps {
  bookings: Booking[];
  users: User[];
  seats: Seat[];
  theme: AppTheme;
  currentUser: User;
  appSettings: AppSettings | null;
  onRefresh?: () => void;
}

type LedgerViewMode = 'ALL' | 'APPROVED' | 'INSTALLMENTS' | 'CANCELLED';
type LedgerLayoutMode = 'AUTO' | 'CARDS' | 'COMPACT_CARDS' | 'TABLE' | 'ANALYTICS';
type LedgerSortMode = 'NEWEST' | 'AMOUNT_DESC' | 'DUE_DESC' | 'RECEIPT_DESC' | 'RECEIPT_ASC';
type DatePresetMode = 'ALL' | 'TODAY' | 'WEEK' | 'MONTH' | 'OVERDUE';

const IncomeDataView: React.FC<IncomeDataViewProps> = ({ 
  bookings, 
  users, 
  seats, 
  theme, 
  currentUser, 
  appSettings,
  onRefresh
}) => {
  // FAST SEARCH WITH SKELETON AND DEBOUNCING
  const {
    inputValue: search,
    debouncedQuery: debouncedSearch,
    isSearching,
    setInputValue: setSearch,
    clearSearch,
    setDirectValue: setDirectSearch
  } = useFastSearch('');

  // Primary View Mode (ALL, APPROVED, INSTALLMENTS in PURPLE, CANCELLED in RED)
  const [viewMode, setViewMode] = useState<LedgerViewMode>('ALL');

  // Adaptive Layout Mode ('AUTO', 'CARDS', 'COMPACT_CARDS', 'TABLE', 'ANALYTICS')
  const [layoutMode, setLayoutMode] = useState<LedgerLayoutMode>('AUTO');

  // Filters & Sorting
  const [managerFilter, setManagerFilter] = useState<string>('ALL');
  const [paymentModeFilter, setPaymentModeFilter] = useState<string>('ALL');
  const [membershipTypeFilter, setMembershipTypeFilter] = useState<'ALL' | 'PERMANENT' | 'TEMPORARY'>('ALL');
  const [startDateFilter, setStartDateFilter] = useState('');
  const [endDateFilter, setEndDateFilter] = useState('');
  const [startReceiptFilter, setStartReceiptFilter] = useState('');
  const [endReceiptFilter, setEndReceiptFilter] = useState('');
  const [datePreset, setDatePreset] = useState<DatePresetMode>('ALL');
  const [sortBy, setSortBy] = useState<LedgerSortMode>('NEWEST');
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false);

  // Modals & Selection
  const [selectedBooking, setSelectedBooking] = useState<Booking | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const ledgerDeckRef = useRef<HTMLDivElement>(null);

  // Installment Quick Payment Modal State
  const [payingBooking, setPayingBooking] = useState<Booking | null>(null);
  const [installmentPayAmount, setInstallmentPayAmount] = useState<number>(0);
  const [installmentPayMode, setInstallmentPayMode] = useState<PaymentMode>('CASH');
  const [installmentCashAmount, setInstallmentCashAmount] = useState<number>(0);
  const [installmentOnlineAmount, setInstallmentOnlineAmount] = useState<number>(0);
  const [installmentNextDueDate, setInstallmentNextDueDate] = useState<string>('');
  const [installmentNotes, setInstallmentNotes] = useState<string>('');
  const [isSubmittingInstallment, setIsSubmittingInstallment] = useState(false);
  const [ledgerNotice, setLedgerNotice] = useState<{ type: 'success' | 'error' | 'info'; message: string } | null>(null);
  const noticeTimerRef = useRef<number | null>(null);

  const showNotice = (message: string, type: 'success' | 'error' | 'info' = 'info') => {
    setLedgerNotice({ type, message });
    if (noticeTimerRef.current) window.clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = window.setTimeout(() => setLedgerNotice(null), 5000);
  };

  useEffect(() => {
    return () => {
      if (noticeTimerRef.current) window.clearTimeout(noticeTimerRef.current);
    };
  }, []);

  // Instant 0ms opening (pre-cached in RAM)
  const [isMounting] = useState(false);


  // Fast Maps for high-speed lookups
  const userMap = useMemo(() => {
    const map = new Map<string, User>();
    users.forEach(u => {
      if (u?.id) map.set(u.id, u);
    });
    return map;
  }, [users]);

  const seatMap = useMemo(() => {
    const map = new Map<string, Seat>();
    seats.forEach(s => {
      if (s?.id) map.set(s.id, s);
      if (s?.seatNumber) map.set(s.seatNumber, s);
    });
    return map;
  }, [seats]);

  // SEARCH SUGGESTIONS STATE & LOGIC
  const [showSuggestions, setShowSuggestions] = useState(false);
  const matchingSuggestions = useMemo(() => {
    if (!debouncedSearch.trim()) return [];
    const query = debouncedSearch.toLowerCase();
    
    // Find matching user names
    const matchingUsers = users.filter(u => 
      u.name.toLowerCase().includes(query) || 
      (u.phone && String(u.phone).toLowerCase().includes(query))
    ).map(u => ({
      id: `user-${u.id}`,
      name: u.name,
      sub: String(u.phone || 'Member'),
      type: 'MEMBER'
    }));

    // Find matching receipt numbers from bookings
    const matchedReceipts: Array<{ id: string; name: string; sub: string; type: string }> = [];
    const seenReceipts = new Set<string>();
    bookings.forEach(b => {
      if (b.receiptNo) {
        const rcpt = String(b.receiptNo).toLowerCase();
        if (rcpt.includes(query) && !seenReceipts.has(String(b.receiptNo))) {
          seenReceipts.add(String(b.receiptNo));
          matchedReceipts.push({
            id: `receipt-${b.id}`,
            name: String(b.receiptNo),
            sub: `Paid: ₹${getBookingPaidAmount(b)}`,
            type: 'RECEIPT'
          });
        }
      }
    });

    return [...matchingUsers, ...matchedReceipts].slice(0, 8);
  }, [debouncedSearch, users, bookings]);

  // Comprehensive Bookings Classifier Helper
  const isTemporaryBooking = (b?: Booking | null): boolean => {
    if (!b) return false;
    return Boolean(
      b.memberstypetp === 'TEMPORARY' || 
      b.bookingType === 'TEMPORARY' || 
      (b as any).membershipType === 'TEMPORARY' ||
      (b as any).type === 'TEMPORARY'
    );
  };

  const isCancelledBooking = (b: Booking): boolean => {
    return (
      b.status === 'CANCELLED' ||
      String(b.recieptstatus || '').trim().toLowerCase() === 'cancel' ||
      String(b.receiptstatus || '').trim().toLowerCase() === 'cancel'
    );
  };

  const isInstallmentBooking = (b: Booking): boolean => {
    if (isCancelledBooking(b)) return false;
    const due = getBookingDueAmount(b);
    const total = getBookingTotalFee(b);
    const paid = getBookingPaidAmount(b);
    return Boolean(
      b.hasInstallments || 
      (due > 0) || 
      (total > paid) || 
      (Array.isArray(b.installments) && b.installments.length > 0)
    );
  };

  // 1. FILTERED BOOKINGS COMPUTATION
  const filteredBookings = useMemo(() => {
    const s = String(debouncedSearch || '').toLowerCase().trim();
    let result = bookings.filter(b => b.status !== 'PENDING' && b.status !== 'REJECTED');

    // View Mode Filter
    if (viewMode === 'APPROVED') {
      result = result.filter(b => !isCancelledBooking(b) && !isInstallmentBooking(b));
    } else if (viewMode === 'INSTALLMENTS') {
      result = result.filter(b => isInstallmentBooking(b));
    } else if (viewMode === 'CANCELLED') {
      result = result.filter(b => isCancelledBooking(b));
    }

    // Overdue Preset
    if (datePreset === 'OVERDUE') {
      const todayMs = new Date().setHours(0, 0, 0, 0);
      result = result.filter(b => {
        if (isCancelledBooking(b)) return false;
        const due = getBookingDueAmount(b);
        return due > 0 && b.nextDueDate && new Date(b.nextDueDate).getTime() < todayMs;
      });
    }

    // Membership Type Filter (Permanent vs Temporary)
    if (membershipTypeFilter !== 'ALL') {
      result = result.filter(b => {
        const isTemp = isTemporaryBooking(b);
        return membershipTypeFilter === 'TEMPORARY' ? isTemp : !isTemp;
      });
    }

    // Payment Mode Filter
    if (paymentModeFilter !== 'ALL') {
      result = result.filter(b => b.paymentMode === paymentModeFilter);
    }

    // Manager Filter
    if (managerFilter !== 'ALL') {
      result = result.filter(b => {
        const u = userMap.get(b.userId);
        return b.approvedBy === managerFilter || u?.parentId === managerFilter;
      });
    }

    // Search Filter
    if (s) {
      result = result.filter(b => {
        const u = userMap.get(b.userId);
        const name = String(u?.name || '').toLowerCase();
        const phone = String(u?.phone || '').toLowerCase();
        const receipt = String(b.receiptNo || '').toLowerCase();
        const bookName = String(b.receiptBookName || '').toLowerCase();
        const seat = seatMap.get(b.seatId);
        const seatNum = String(seat?.seatNumber || b.seatNumber || '').toLowerCase();
        return name.includes(s) || phone.includes(s) || receipt.includes(s) || seatNum.includes(s) || bookName.includes(s);
      });
    }

    // Date Range Filter
    if (startDateFilter) {
      const start = new Date(startDateFilter);
      start.setHours(0, 0, 0, 0);
      result = result.filter(b => new Date(b.timestamp || b.startDate).getTime() >= start.getTime());
    }

    if (endDateFilter) {
      const end = new Date(endDateFilter);
      end.setHours(23, 59, 59, 999); 
      result = result.filter(b => new Date(b.timestamp || b.startDate).getTime() <= end.getTime());
    }

    // Receipt Range Filter
    if (startReceiptFilter || endReceiptFilter) {
      result = result.filter(b => {
        const receiptNo = String(b.receiptNo || '');
        const num = parseInt(receiptNo.replace(/\D/g, ''), 10);
        
        let pass = true;
        if (startReceiptFilter) {
          const startNum = parseInt(startReceiptFilter.replace(/\D/g, ''), 10);
          if (!isNaN(num) && !isNaN(startNum)) {
             pass = pass && num >= startNum;
          } else {
             pass = pass && receiptNo >= startReceiptFilter;
          }
        }
        if (endReceiptFilter) {
          const endNum = parseInt(endReceiptFilter.replace(/\D/g, ''), 10);
          if (!isNaN(num) && !isNaN(endNum)) {
             pass = pass && num <= endNum;
          } else {
             pass = pass && receiptNo <= endReceiptFilter;
          }
        }
        return pass;
      });
    }

    const extractReceiptNumeric = (val?: string | number) => {
      const n = parseInt(String(val || '').replace(/\D/g, ''), 10);
      return isNaN(n) ? 0 : n;
    };

    return result.sort((a, b) => {
      if (sortBy === 'AMOUNT_DESC') {
        return getBookingPaidAmount(b) - getBookingPaidAmount(a);
      }
      if (sortBy === 'DUE_DESC') {
        return getBookingDueAmount(b) - getBookingDueAmount(a);
      }
      if (sortBy === 'RECEIPT_DESC') {
        return extractReceiptNumeric(b.receiptNo) - extractReceiptNumeric(a.receiptNo);
      }
      if (sortBy === 'RECEIPT_ASC') {
        return extractReceiptNumeric(a.receiptNo) - extractReceiptNumeric(b.receiptNo);
      }
      return new Date(b.timestamp || b.startDate).getTime() - new Date(a.timestamp || a.startDate).getTime();
    });
  }, [bookings, debouncedSearch, userMap, seatMap, startDateFilter, endDateFilter, startReceiptFilter, endReceiptFilter, managerFilter, paymentModeFilter, membershipTypeFilter, viewMode, datePreset, sortBy]);

  const incomeBatch = useIncrementalBatchList(filteredBookings, {
    batchSize: 10,
    searchQuery: search || debouncedSearch,
    resetKey: `${viewMode}|${layoutMode}|${managerFilter}|${paymentModeFilter}|${membershipTypeFilter}|${startDateFilter}|${endDateFilter}|${startReceiptFilter}|${endReceiptFilter}|${datePreset}|${sortBy}`
  });
  const displayLimit = incomeBatch.shownCount;

  // 2. OVERALL FINANCIAL STATS COMPUTATION (ACCURATE FOR AUDIT)
  const stats = useMemo(() => {
    const now = new Date();
    const todayStr = now.toISOString().split('T')[0];

    const result = {
      today: 0,
      grossTotal: 0,
      totalRefunds: 0,
      netTotal: 0,
      cash: 0,
      online: 0,
      cancelledCount: 0,
      cancelledGross: 0,
      approvedCount: 0,
      installmentsCount: 0,
      installmentsDueTotal: 0,
      installmentsPaidTotal: 0,
      installmentsTotalFee: 0,
      permanentCount: 0,
      temporaryCount: 0
    };

    // Calculate baseline across all non-pending bookings
    bookings.filter(b => b.status !== 'PENDING' && b.status !== 'REJECTED').forEach(b => {
      const bDateStr = new Date(b.timestamp || b.startDate).toISOString().split('T')[0];
      const amt = getBookingPaidAmount(b);
      const isCancelled = isCancelledBooking(b);
      const refundAmt = isCancelled ? Number(b.refundAmount || 0) : 0;
      const isTemp = isTemporaryBooking(b);

      if (isTemp) {
        result.temporaryCount += 1;
      } else {
        result.permanentCount += 1;
      }

      result.grossTotal += amt;
      result.totalRefunds += refundAmt;

      if (isCancelled) {
        result.cancelledCount += 1;
        result.cancelledGross += amt;
      } else {
        const isInst = isInstallmentBooking(b);
        if (isInst) {
          result.installmentsCount += 1;
          const due = getBookingDueAmount(b);
          const totalFee = getBookingTotalFee(b);
          result.installmentsDueTotal += due;
          result.installmentsPaidTotal += amt;
          result.installmentsTotalFee += totalFee;
        } else {
          result.approvedCount += 1;
        }
      }

      if (bDateStr === todayStr) {
        result.today += (amt - refundAmt);
      }

      const cashPart = getBookingCashCollected(b);
      const onlinePart = getBookingOnlineCollected(b);
      result.cash += Math.max(0, cashPart - (isCancelled && b.refundPaymentMode === 'CASH' ? refundAmt : 0));
      result.online += Math.max(0, onlinePart - (isCancelled && b.refundPaymentMode === 'ONLINE' ? refundAmt : 0));
    });

    result.netTotal = Math.max(0, result.grossTotal - result.totalRefunds);

    return result;
  }, [bookings]);

  // 2B. FILTERED TOTALS SUMMARY BAR
  const filteredTotals = useMemo(() => {
    let gross = 0;
    let refunds = 0;
    let cash = 0;
    let online = 0;
    let due = 0;
    let kistCount = 0;
    let cancelCount = 0;

    filteredBookings.forEach(b => {
      const paid = getBookingPaidAmount(b);
      const isCanc = isCancelledBooking(b);
      const rfd = isCanc ? Number(b.refundAmount || 0) : 0;
      const cashPart = getBookingCashCollected(b);
      const onlinePart = getBookingOnlineCollected(b);

      gross += paid;
      refunds += rfd;
      cash += Math.max(0, cashPart - (isCanc && b.refundPaymentMode === 'CASH' ? rfd : 0));
      online += Math.max(0, onlinePart - (isCanc && b.refundPaymentMode === 'ONLINE' ? rfd : 0));

      if (isCanc) {
        cancelCount += 1;
      } else {
        const d = getBookingDueAmount(b);
        if (d > 0 || isInstallmentBooking(b)) {
          kistCount += 1;
          due += d;
        }
      }
    });

    return {
      count: filteredBookings.length,
      gross,
      refunds,
      net: Math.max(0, gross - refunds),
      cash,
      online,
      due,
      kistCount,
      cancelCount
    };
  }, [filteredBookings]);

  // 2C. ANALYTICS CHARTS DATA (DERIVED FROM FILTERED BOOKINGS)
  const analyticsData = useMemo(() => {
    const dailyMap = new Map<string, { dateKey: string; label: string; gross: number; net: number; refunds: number; cash: number; online: number; count: number }>();
    const modeCounts = { CASH: 0, ONLINE: 0, SPLIT: 0 };
    const managerMap = new Map<string, { id: string; name: string; net: number; cash: number; online: number; count: number; due: number }>();

    filteredBookings.forEach(b => {
      const rawDate = b.timestamp || b.startDate;
      const dt = new Date(rawDate);
      const dateKey = isNaN(dt.getTime()) ? 'Unknown' : dt.toISOString().split('T')[0];
      const label = isNaN(dt.getTime()) ? 'Unknown' : dt.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
      const paid = getBookingPaidAmount(b);
      const isCanc = isCancelledBooking(b);
      const rfd = isCanc ? Number(b.refundAmount || 0) : 0;
      const net = Math.max(0, paid - rfd);
      const cashPart = Math.max(0, getBookingCashCollected(b) - (isCanc && b.refundPaymentMode === 'CASH' ? rfd : 0));
      const onlinePart = Math.max(0, getBookingOnlineCollected(b) - (isCanc && b.refundPaymentMode === 'ONLINE' ? rfd : 0));

      const existing = dailyMap.get(dateKey) || { dateKey, label, gross: 0, net: 0, refunds: 0, cash: 0, online: 0, count: 0 };
      existing.gross += paid;
      existing.net += net;
      existing.refunds += rfd;
      existing.cash += cashPart;
      existing.online += onlinePart;
      existing.count += 1;
      dailyMap.set(dateKey, existing);

      if (b.paymentMode === 'ONLINE') modeCounts.ONLINE += onlinePart || net;
      else if (b.paymentMode === 'SPLIT') modeCounts.SPLIT += net;
      else modeCounts.CASH += cashPart || net;

      const u = userMap.get(b.userId);
      const mgrId = b.approvedBy || u?.parentId || 'SYSTEM';
      const mgrUser = userMap.get(mgrId);
      const mgrName = mgrUser?.name || (mgrId === 'SYSTEM' ? 'System / Self' : mgrId);
      const mgrEntry = managerMap.get(mgrId) || { id: mgrId, name: mgrName, net: 0, cash: 0, online: 0, count: 0, due: 0 };
      mgrEntry.net += net;
      mgrEntry.cash += cashPart;
      mgrEntry.online += onlinePart;
      mgrEntry.count += 1;
      if (!isCanc) mgrEntry.due += getBookingDueAmount(b);
      managerMap.set(mgrId, mgrEntry);
    });

    const dailySeries = Array.from(dailyMap.values())
      .sort((a, b) => a.dateKey.localeCompare(b.dateKey))
      .slice(-21);

    const paymentPie = [
      { name: 'Cash', value: filteredTotals.cash, color: '#f59e0b' },
      { name: 'Online / UPI', value: filteredTotals.online, color: '#06b6d4' }
    ].filter(d => d.value > 0);

    const managerSeries = Array.from(managerMap.values())
      .sort((a, b) => b.net - a.net)
      .slice(0, 8);

    return { dailySeries, paymentPie, managerSeries, modeCounts };
  }, [filteredBookings, filteredTotals, userMap]);

  // Apply quick date preset
  const applyDatePreset = (preset: DatePresetMode) => {
    setDatePreset(preset);
    const now = new Date();
    const toYmd = (d: Date) => d.toISOString().split('T')[0];

    if (preset === 'ALL') {
      setStartDateFilter('');
      setEndDateFilter('');
    } else if (preset === 'TODAY') {
      const today = toYmd(now);
      setStartDateFilter(today);
      setEndDateFilter(today);
    } else if (preset === 'WEEK') {
      const weekAgo = new Date(now);
      weekAgo.setDate(now.getDate() - 6);
      setStartDateFilter(toYmd(weekAgo));
      setEndDateFilter(toYmd(now));
    } else if (preset === 'MONTH') {
      const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
      setStartDateFilter(toYmd(monthStart));
      setEndDateFilter(toYmd(now));
    } else if (preset === 'OVERDUE') {
      setStartDateFilter('');
      setEndDateFilter('');
      setViewMode('INSTALLMENTS');
    }
  };

  // Reset all filters
  const resetFilters = () => {
    setStartDateFilter('');
    setEndDateFilter('');
    setStartReceiptFilter('');
    setEndReceiptFilter('');
    setDatePreset('ALL');
    setSortBy('NEWEST');
    setSearch('');
    setManagerFilter('ALL');
    setPaymentModeFilter('ALL');
    setMembershipTypeFilter('ALL');
    setViewMode('ALL');
  };

  const managers = useMemo(() => {
    return users.filter(u => u.role === Role.ADMIN || u.role === Role.OWNER || u.role === Role.MASTER);
  }, [users]);

  // Installment Payment Modal Handlers
  const handleOpenInstallmentModal = (booking: Booking) => {
    const due = getBookingDueAmount(booking);
    setPayingBooking(booking);
    setInstallmentPayAmount(due > 0 ? due : 0);
    setInstallmentPayMode('CASH');
    setInstallmentCashAmount(due > 0 ? due : 0);
    setInstallmentOnlineAmount(0);
    setInstallmentNextDueDate('');
    setInstallmentNotes('');
  };

  const handleConfirmInstallmentPayment = async () => {
    if (!payingBooking) return;
    const amountToPay = Number(installmentPayAmount) || 0;
    if (amountToPay <= 0) {
      showNotice('कृपया वैध किश्त राशि दर्ज करें (कम से कम ₹1)।', 'error');
      return;
    }

    const currentDue = getBookingDueAmount(payingBooking);
    if (amountToPay > currentDue) {
      showNotice(`जमा राशि कुल बकाया ₹${currentDue} से अधिक नहीं हो सकती।`, 'error');
      return;
    }

    if (installmentPayMode === 'SPLIT' && ((Number(installmentCashAmount) || 0) + (Number(installmentOnlineAmount) || 0)) !== amountToPay) {
      showNotice('कैश और ऑनलाइन का योग कुल किश्त राशि के बराबर होना चाहिए।', 'error');
      return;
    }

    const remainingDueAfter = Math.max(0, currentDue - amountToPay);
    setIsSubmittingInstallment(true);
    try {
      const updated = await MockDb.recordInstallmentPayment({
        bookingId: payingBooking.id,
        amount: amountToPay,
        paymentMode: installmentPayMode,
        cashAmount: installmentPayMode === 'SPLIT' ? Number(installmentCashAmount) : (installmentPayMode === 'CASH' ? amountToPay : 0),
        onlineAmount: installmentPayMode === 'SPLIT' ? Number(installmentOnlineAmount) : (installmentPayMode === 'ONLINE' ? amountToPay : 0),
        nextDueDate: remainingDueAfter > 0 ? (installmentNextDueDate || payingBooking.nextDueDate) : undefined,
        notes: installmentNotes.trim() || undefined,
        adminId: currentUser.id,
        adminName: currentUser.name
      });

      if (updated) {
        onRefresh?.();
        setPayingBooking(null);
        showNotice(`किश्त सफलतापूर्वक जमा! रसीद #${updated.receiptNo || 'N/A'} • जमा: ₹${amountToPay.toLocaleString()} • शेष बकाया: ₹${Number(updated.dueAmount || 0).toLocaleString()}`, 'success');
      }
    } catch (e: any) {
      console.error('Installment recording error:', e);
      showNotice('किश्त दर्ज करने में त्रुटि: ' + (e?.message || 'Server error'), 'error');
    } finally {
      setIsSubmittingInstallment(false);
    }
  };

  // WhatsApp Reminder Link Generator
  const getInstallmentWhatsAppUrl = (b: Booking): string => {
    const u = userMap.get(b.userId);
    const seat = seatMap.get(b.seatId);
    const isTemp = isTemporaryBooking(b);
    const phone = u?.phone?.replace(/[^0-9]/g, '') || '';
    const due = getBookingDueAmount(b);
    const libraryName = appSettings?.app_name || 'Super 100 Library';
    const seatText = isTemp ? 'अस्थायी सदस्यता (Temporary Pass)' : `सीट नं. ${seat?.seatNumber || 'N/A'}`;
    const text = `प्रिय ${u?.name || 'छात्र'}, ${libraryName} से आपकी ${seatText} की शेष किश्त राशि ₹${due.toLocaleString()} बकाया है। कृपया समय पर भुगतान सुनिश्चित करें। धन्यवाद!`;
    return `https://wa.me/${phone}?text=${encodeURIComponent(text)}`;
  };

  // Excel & Export Handlers
  const handleExportSpreadsheets = (onlyCancelled: boolean = false) => {
    try {
      if (onlyCancelled) {
        const cancelled = bookings.filter(b => isCancelledBooking(b));
        if (cancelled.length === 0) {
          showNotice('कोई निरस्त सदस्यता (Cancelled Memberships) नहीं मिली।', 'info');
          return;
        }
        exportCancelledMembershipsExcel(cancelled, users, seats);
        showNotice(`Cancelled register (${cancelled.length} records) exported to Excel.`, 'success');
      } else {
        exportMultiSheetLedgerExcel(filteredBookings.length > 0 ? filteredBookings : bookings, users, seats, {
          institutionName: appSettings?.app_name || 'Super 100 Library'
        });
        showNotice(`Master ledger (${(filteredBookings.length || bookings.length)} records) exported to Excel.`, 'success');
      }
    } catch (e: any) {
      console.error("Spreadsheet export error:", e);
      showNotice("Spreadsheet export failed: " + (e?.message || 'Unknown error'), 'error');
    }
  };

  const handleDownloadJpg = async (booking: Booking) => {
    const element = document.getElementById('receipt-printable-area');
    if (!element) return;
    setIsGenerating(true);
    try {
      await safeHtml2Jpg(element, {
        filename: `Receipt_${booking.receiptNo || booking.id.slice(-6).toUpperCase()}.jpg`,
        scale: 2,
        quality: 0.92,
        backgroundColor: '#ffffff'
      });
    } catch (err: any) {
      console.error("Receipt JPG Export Error:", err);
    } finally {
      setIsGenerating(false);
    }
  };

  // Full Executive Financial Audit Ledger Direct Print
  const handlePrintLedger = () => {
    if (filteredBookings.length === 0) {
      showNotice('प्रिंट करने के लिए कोई फ़िल्टर किया गया रिकॉर्ड नहीं है।', 'info');
      return;
    }

    const escapeHtml = (val: unknown) =>
      String(val ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');

    const libName = appSettings?.app_name || 'Super 100 Smart Library';
    const nowStr = new Date().toLocaleString('en-IN', {
      timeZone: 'Asia/Kolkata',
      dateStyle: 'medium',
      timeStyle: 'short'
    });
    const rowsToPrint = filteredBookings.slice(0, 600);

    const filterTags: string[] = [`View: ${viewMode}`];
    if (startDateFilter || endDateFilter) filterTags.push(`Dates: ${startDateFilter || 'Start'} to ${endDateFilter || 'Now'}`);
    if (startReceiptFilter || endReceiptFilter) filterTags.push(`Receipt Range: ${startReceiptFilter || 'Min'}–${endReceiptFilter || 'Max'}`);
    if (paymentModeFilter !== 'ALL') filterTags.push(`Mode: ${paymentModeFilter}`);
    if (membershipTypeFilter !== 'ALL') filterTags.push(`Type: ${membershipTypeFilter}`);
    if (managerFilter !== 'ALL') filterTags.push(`Manager: ${userMap.get(managerFilter)?.name || managerFilter}`);
    if (debouncedSearch) filterTags.push(`Search: "${debouncedSearch}"`);

    // Aggregate Receipt Book & Manager sub-totals from filtered entries
    const bookSummary = new Map<string, { count: number; net: number }>();
    const mgrSummary = new Map<string, { count: number; net: number }>();

    filteredBookings.forEach((b) => {
      const paid = getBookingPaidAmount(b);
      const isCanc = isCancelledBooking(b);
      const rfd = isCanc ? Number(b.refundAmount || 0) : 0;
      const net = Math.max(0, paid - rfd);

      const bkName = (b.receiptBookName || 'MAIN REGISTRY').trim();
      const prevBk = bookSummary.get(bkName) || { count: 0, net: 0 };
      bookSummary.set(bkName, { count: prevBk.count + 1, net: prevBk.net + net });

      const mgrUser = b.approvedBy ? userMap.get(b.approvedBy) : null;
      const mgrName = (mgrUser?.name || (b as any).recordedByName || 'Authorized Admin').trim();
      const prevMgr = mgrSummary.get(mgrName) || { count: 0, net: 0 };
      mgrSummary.set(mgrName, { count: prevMgr.count + 1, net: prevMgr.net + net });
    });

    const bookChipsHtml = Array.from(bookSummary.entries())
      .sort((a, b) => b[1].net - a[1].net)
      .slice(0, 6)
      .map(([name, d]) => `<span class="chip"><strong>${escapeHtml(name)}:</strong> ${d.count} entries • ₹${d.net.toLocaleString('en-IN')}</span>`)
      .join('');

    const mgrChipsHtml = Array.from(mgrSummary.entries())
      .sort((a, b) => b[1].net - a[1].net)
      .slice(0, 6)
      .map(([name, d]) => `<span class="chip"><strong>${escapeHtml(name)}:</strong> ${d.count} • ₹${d.net.toLocaleString('en-IN')}</span>`)
      .join('');

    const fmtDateShort = (d?: string) => {
      if (!d) return 'N/A';
      const parsed = new Date(d);
      if (isNaN(parsed.getTime())) return d;
      return parsed.toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', day: '2-digit', month: 'short', year: '2-digit' });
    };

    const rowsHtml = rowsToPrint.map((b, i) => {
      const u = userMap.get(b.userId);
      const seat = seatMap.get(b.seatId);
      const isCanc = isCancelledBooking(b);
      const isInst = isInstallmentBooking(b);
      const isTemp = isTemporaryBooking(b);
      const paid = getBookingPaidAmount(b);
      const totalFee = getBookingTotalFee(b);
      const due = getBookingDueAmount(b);
      const cashPart = getBookingCashCollected(b);
      const onlinePart = getBookingOnlineCollected(b);
      const rfd = isCanc ? Number(b.refundAmount || 0) : 0;
      const net = Math.max(0, paid - rfd);
      const kist = getBookingInstallmentBreakdown(b);
      const issueDt = fmtDateShort(b.timestamp || b.startDate);
      const validRange = `${fmtDateShort(b.startDate)} → ${fmtDateShort(b.endDate)}`;
      const seatNum = seat?.seatNumber || b.seatNumber || b.seatId || '';
      const cabin = seat?.cabinId || (b as any).cabinId || '';
      const seatCell = isTemp
        ? `TEMP PASS${seatNum ? ` (#${escapeHtml(seatNum)})` : ''}`
        : seatNum
          ? `${cabin ? `Cabin ${escapeHtml(cabin)} • ` : ''}#${escapeHtml(seatNum)}`
          : 'Roaming';

      const mgrUser = b.approvedBy ? userMap.get(b.approvedBy) : null;
      const approverName = mgrUser?.name || (b as any).recordedByName || u?.parentIdname || 'Admin';

      const splitHtml = (cashPart > 0 && onlinePart > 0)
        ? `<div class="sub">Cash ₹${cashPart.toLocaleString('en-IN')} + Online ₹${onlinePart.toLocaleString('en-IN')}</div>`
        : '';
      const utiHtml = b.upiReference
        ? `<div class="sub num">UTR: ${escapeHtml(b.upiReference)}</div>`
        : (b.paymentName ? `<div class="sub">By: ${escapeHtml(b.paymentName)}</div>` : '');

      const kistHtml = (isInst || due > 0 || kist.isMulti)
        ? `<div><strong>₹${paid.toLocaleString('en-IN')}</strong> / ₹${totalFee.toLocaleString('en-IN')}</div>
           ${kist.isMulti ? `<div class="sub num">${escapeHtml(kist.expression)}</div>` : ''}
           ${due > 0 && !isCanc ? `<div class="sub bad">Due: ₹${due.toLocaleString('en-IN')}${b.nextDueDate ? ` (${fmtDateShort(b.nextDueDate)})` : ''}</div>` : '<div class="sub ok">Kist Cleared ✓</div>'}`
        : `<span class="ok">Full Plan (₹${totalFee.toLocaleString('en-IN')})</span>`;

      const statusBadge = isCanc
        ? `<span class="pill pill-red">CANCELLED</span>${rfd > 0 ? `<div class="sub bad">Rfd -₹${rfd.toLocaleString('en-IN')} (${escapeHtml(b.refundPaymentMode || 'CASH')})</div>` : ''}${b.cancellationReason ? `<div class="sub">${escapeHtml(b.cancellationReason)}</div>` : ''}`
        : due > 0
          ? `<span class="pill pill-amber">KIST DUE</span>`
          : `<span class="pill pill-green">PAID &amp; ACTIVE</span>`;

      const recType = String(b.id || '').startsWith('b-ext-') ? 'EXTENSION' : (b.bookingType || (isTemp ? 'TEMP' : 'REGULAR'));

      return `
        <tr style="${isCanc ? 'background:#fff1f2;' : due > 0 ? 'background:#fffbeb;' : i % 2 === 1 ? 'background:#f8fafc;' : ''}">
          <td class="num c">${i + 1}</td>
          <td class="num">
            <strong>#${escapeHtml(b.receiptNo || String(b.id || '').slice(-6).toUpperCase())}</strong>
            <div class="sub">${escapeHtml(b.receiptBookName || 'MAIN BOOK')}</div>
            <div class="sub">${escapeHtml(recType)}</div>
          </td>
          <td>
            <strong>${escapeHtml(u?.name || (b as any).userName || 'Member')}</strong>
            <div class="sub num">${u?.phone ? `+91 ${escapeHtml(u.phone)}` : 'No Phone'}</div>
            <div class="sub">${b.durationMonths ? `${b.durationMonths} Month(s)` : ''} ${escapeHtml(b.slotTime || b.shiftType || '')}</div>
          </td>
          <td class="c">${seatCell}</td>
          <td class="num">
            <div>${escapeHtml(issueDt)}</div>
            <div class="sub">${escapeHtml(validRange)}</div>
          </td>
          <td>
            <strong>${escapeHtml(b.paymentMode || 'CASH')}</strong>
            ${splitHtml}
            ${utiHtml}
          </td>
          <td>${kistHtml}</td>
          <td>${statusBadge}</td>
          <td>${escapeHtml(approverName)}</td>
          <td class="num r">
            <div>₹${paid.toLocaleString('en-IN')}</div>
            <div class="sub"><strong class="${isCanc ? 'bad' : 'ok'}">Net ₹${net.toLocaleString('en-IN')}</strong></div>
          </td>
        </tr>
      `;
    }).join('');

    const bodyHtml = `
  <div class="s100-kpi-grid">
    <div class="s100-kpi"><div class="s100-kpi-label">Entries / रसीदें</div><div class="s100-kpi-value">${filteredTotals.count} <span style="font-size:8.5px;color:#64748b;font-weight:600;">(${filteredTotals.cancelCount} Canc)</span></div></div>
    <div class="s100-kpi"><div class="s100-kpi-label">Gross Paid / कुल प्राप्त</div><div class="s100-kpi-value">₹${filteredTotals.gross.toLocaleString('en-IN')}</div></div>
    <div class="s100-kpi s100-kpi-ok"><div class="s100-kpi-label">Net Realized / शुद्ध आय</div><div class="s100-kpi-value">₹${filteredTotals.net.toLocaleString('en-IN')}</div></div>
    <div class="s100-kpi"><div class="s100-kpi-label">Cash / Online Split</div><div class="s100-kpi-value" style="font-size:11px;">₹${filteredTotals.cash.toLocaleString('en-IN')} / ₹${filteredTotals.online.toLocaleString('en-IN')}</div></div>
    <div class="s100-kpi s100-kpi-warn"><div class="s100-kpi-label">Kist Due / बकाया</div><div class="s100-kpi-value">₹${filteredTotals.due.toLocaleString('en-IN')} (${filteredTotals.kistCount})</div></div>
    <div class="s100-kpi s100-kpi-bad"><div class="s100-kpi-label">Refunds / वापसी</div><div class="s100-kpi-value">-₹${filteredTotals.refunds.toLocaleString('en-IN')}</div></div>
  </div>

  <div class="breakdown-bar">
    <strong style="text-transform:uppercase;color:#334155;">Books:</strong> ${bookChipsHtml || '<span class="chip">Default Registry</span>'}
    <strong style="text-transform:uppercase;color:#334155;margin-left:6px;">Managers:</strong> ${mgrChipsHtml || '<span class="chip">Admin Desk</span>'}
  </div>

  <table class="s100-table">
    <thead>
      <tr>
        <th class="c">#</th>
        <th>Receipt &amp; Book</th>
        <th>Member &amp; Plan</th>
        <th class="c">Seat / Cabin</th>
        <th>Date &amp; Validity</th>
        <th>Mode / Split / UTR</th>
        <th>Kist / Fee Ledger</th>
        <th>Status / Cancel Note</th>
        <th>Approved By</th>
        <th class="r">Paid / Net</th>
      </tr>
    </thead>
    <tbody>${rowsHtml}</tbody>
    <tfoot>
      <tr>
        <td colspan="5">LEDGER TOTALS (${rowsToPrint.length} of ${filteredBookings.length} filtered entries)</td>
        <td class="num">Cash ₹${filteredTotals.cash.toLocaleString('en-IN')} · Online ₹${filteredTotals.online.toLocaleString('en-IN')}</td>
        <td class="num warn">Due ₹${filteredTotals.due.toLocaleString('en-IN')}</td>
        <td class="num bad">Refunds -₹${filteredTotals.refunds.toLocaleString('en-IN')}</td>
        <td>Verified</td>
        <td class="num r ok">Net ₹${filteredTotals.net.toLocaleString('en-IN')}</td>
      </tr>
    </tfoot>
  </table>
`;

    const html = buildFormalPrintDocument({
      title: `${libName} — Financial Audit Ledger`,
      format: 'A4_LANDSCAPE',
      letterhead: {
        libraryName: libName,
        tagline: 'Executive Financial & Fee Collection Audit Ledger',
        address: (appSettings as any)?.address || '',
        phone: (appSettings as any)?.contactPhone || (appSettings as any)?.adminPhone || '',
        documentTitle: 'Financial Audit Ledger',
        documentSubtitle: filterTags.join(' · '),
        metaRight: [
          `Generated (IST): ${nowStr}`,
          `Auditor: ${currentUser.name} (${currentUser.role})`
        ],
        footerLeft: `Showing ${rowsToPrint.length} of ${filteredBookings.length} filtered entries · Cash + Online + Kist + Cancellation Audit`,
        footerRight: `Authorized Institutional Copy · ${libName}`,
        showSignature: true
      },
      bodyHtml,
      extraCss: `
        .breakdown-bar { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 8px; padding: 6px 9px; background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 6px; font-size: 8.5px; align-items: center; }
        .chip { background: #ffffff; border: 1px solid #cbd5e1; padding: 2px 6px; border-radius: 4px; color: #1e293b; }
        .pill { display: inline-block; padding: 1.5px 5px; border-radius: 4px; font-size: 7.5px; font-weight: 800; text-transform: uppercase; }
        .pill-green { background: #dcfce7; color: #166534; }
        .pill-amber { background: #fef3c7; color: #92400e; }
        .pill-red { background: #ffe4e6; color: #9f1239; }
      `
    });

    const ok = printHtmlDocumentDirect(html, 'A4_LANDSCAPE');
    if (!ok) {
      showNotice('प्रिंट फ्रेम लोड नहीं हो सका।', 'error');
    }
  };

  const hasActiveFilters = Boolean(
    startDateFilter ||
    endDateFilter ||
    startReceiptFilter ||
    endReceiptFilter ||
    datePreset !== 'ALL' ||
    sortBy !== 'NEWEST' ||
    search ||
    managerFilter !== 'ALL' ||
    paymentModeFilter !== 'ALL' ||
    viewMode !== 'ALL' ||
    membershipTypeFilter !== 'ALL'
  );

  if (isMounting) {
    return (
      <div className="w-full max-w-7xl mx-auto py-2 pad-20-9-standard">
        <FinancialLedgerSkeleton theme={theme} />
      </div>
    );
  }

  return (
    <div className="w-full max-w-7xl mx-auto space-y-2 pad-20-9-compact animate-in fade-in">
      
      {/* Inline Dismissible Notice Banner */}
      {ledgerNotice && (
        <div className={`fixed top-3 right-3 z-50 max-w-md p-2.5 rounded-xl bg-slate-950 border-2 text-white shadow-2xl flex items-center gap-2 animate-in slide-in-from-top-2 ${
          ledgerNotice.type === 'error'
            ? 'border-rose-500'
            : ledgerNotice.type === 'info'
              ? 'border-blue-500'
              : 'border-emerald-500'
        }`}>
          {ledgerNotice.type === 'error' ? (
            <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
          ) : ledgerNotice.type === 'info' ? (
            <AlertCircle className="w-4 h-4 text-blue-400 shrink-0" />
          ) : (
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          )}
          <p className="text-[11px] font-bold leading-tight">{ledgerNotice.message}</p>
          <button 
            type="button" 
            onClick={() => setLedgerNotice(null)}
            className="p-0.5 rounded text-zinc-400 hover:text-white cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 1. EXECUTIVE HEADER BANNER (COMPACT CORPORATE AESTHETIC)                   */}
      {/* ========================================================================= */}
      <div className="p-2 sm:p-2.5 rounded-xl bg-gradient-to-r from-slate-950 via-[#0B192C] to-slate-950 border border-blue-900/40 text-white shadow-xs flex flex-col lg:flex-row items-start lg:items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg bg-blue-600/20 border border-blue-500/30 flex items-center justify-center text-blue-400 shrink-0 shadow-inner">
            <ShieldCheck className="w-4 h-4 text-blue-400" />
          </div>
          <div>
            <div className="flex items-center gap-1.5 flex-wrap">
              <h1 className="text-xs sm:text-sm font-black tracking-wide uppercase text-white leading-tight">
                {appSettings?.app_name || 'Super 100'} • Financial Ledger
              </h1>
              <span className="px-1.5 py-0.2 rounded-full text-[8px] font-black uppercase tracking-wider bg-blue-500/20 text-blue-300 border border-blue-500/40">
                Audit Verified
              </span>
            </div>
            <p className="text-[10px] text-slate-400 font-medium leading-tight mt-0.5">
              Multi-view institutional revenue registry, fee installments, refunds, and real-time analytics.
            </p>
          </div>
        </div>

        {/* Action Toolbar + Optional Multi-View Switcher */}
        <div className="flex flex-wrap items-center gap-1.5 w-full lg:w-auto justify-between lg:justify-end">
          {/* Segmented Layout Mode Switcher */}
          <div className="flex items-center rounded-lg bg-slate-900 border border-slate-700/80 p-0.5 shadow-xs overflow-x-auto max-w-full">
            {([
              { id: 'AUTO', label: 'Auto', icon: Zap },
              { id: 'CARDS', label: 'Cards', icon: LayoutGrid },
              { id: 'COMPACT_CARDS', label: 'Grid', icon: Grid3X3 },
              { id: 'TABLE', label: 'Table', icon: TableIcon },
              { id: 'ANALYTICS', label: 'Charts', icon: BarChart3 }
            ] as const).map(opt => {
              const Icon = opt.icon;
              const active = layoutMode === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setLayoutMode(opt.id)}
                  className={`px-2 py-1 rounded-md text-[10px] font-bold uppercase transition-all flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0 ${
                    active
                      ? opt.id === 'ANALYTICS'
                        ? 'bg-emerald-600 text-white shadow-xs'
                        : 'bg-blue-600 text-white shadow-xs'
                      : 'text-slate-300 hover:text-white hover:bg-slate-800/80'
                  }`}
                >
                  <Icon className="w-3 h-3 shrink-0" />
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-1">
            <button 
              type="button"
              onClick={() => handleExportSpreadsheets(false)}
              className="px-2 py-1 rounded-lg font-bold text-[10.5px] bg-emerald-950/40 text-emerald-300 border border-emerald-600/40 hover:bg-emerald-600 hover:text-black transition-all flex items-center gap-1 cursor-pointer shadow-xs whitespace-nowrap shrink-0"
              title="Export master multi-sheet Excel workbook (.xlsx)"
            >
              <FileSpreadsheet className="w-3 h-3 text-emerald-400" />
              <span className="hidden xs:inline">Master Excel</span>
              <span className="xs:hidden">Excel</span>
            </button>

            <button 
              type="button"
              onClick={() => exportFeeInstallmentsExcel(bookings, users, seats, { institutionName: appSettings?.app_name || 'Super 100 Library' })}
              className="px-2 py-1 rounded-lg font-bold text-[10.5px] bg-purple-950/40 text-purple-300 border border-purple-500/40 hover:bg-purple-600 hover:text-white transition-all flex items-center gap-1 cursor-pointer shadow-xs whitespace-nowrap shrink-0 tabular-nums"
              title="Export dedicated Fee Installments Excel sheet (.xlsx)"
            >
              <Coins className="w-3 h-3 text-purple-400" />
              <span>किश्त ({stats.installmentsCount})</span>
            </button>

            <button 
              type="button"
              onClick={() => handleExportSpreadsheets(true)}
              className="px-2 py-1 rounded-lg font-bold text-[10.5px] bg-rose-950/40 text-rose-300 border border-rose-500/40 hover:bg-rose-600 hover:text-white transition-all flex items-center gap-1 cursor-pointer shadow-xs whitespace-nowrap shrink-0 tabular-nums"
              title="Export cancelled memberships sheet (.xlsx)"
            >
              <Ban className="w-3 h-3 text-rose-400" />
              <span className="hidden xs:inline">Cancelled ({stats.cancelledCount})</span>
              <span className="xs:hidden">Rfd ({stats.cancelledCount})</span>
            </button>

            <button 
              type="button"
              onClick={handlePrintLedger}
              className="px-2.5 py-1 rounded-lg font-bold text-[10.5px] bg-blue-600 hover:bg-blue-500 text-white transition-all flex items-center gap-1 cursor-pointer shadow-xs active:scale-95 whitespace-nowrap shrink-0"
              title="Print Filtered Financial Audit Ledger"
            >
              <Printer className="w-3 h-3 text-white" />
              <span>Print Ledger</span>
            </button>
          </div>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* 2. TOP 5 EXECUTIVE KPI METRICS (ULTRA-COMPACT AUTO-ADJUSTING MOBILE)      */}
      {/* ========================================================================= */}
      <div className="grid grid-cols-6 sm:grid-cols-3 lg:grid-cols-5 gap-1 sm:gap-2">
        
        {/* 1. Net Realized Revenue */}
        <div className="col-span-3 sm:col-span-1 p-1.5 sm:p-2.5 rounded-lg sm:rounded-xl bg-slate-900/95 border border-blue-600/30 text-white shadow-xs flex flex-col justify-between min-w-0">
          <div className="flex items-center justify-between gap-1">
            <span className="text-[8.5px] sm:text-[9.5px] font-black uppercase tracking-wider text-blue-400 truncate">Net Revenue</span>
            <div className="p-0.5 sm:p-1 rounded bg-blue-500/10 text-blue-400 border border-blue-500/20 shrink-0">
              <Wallet className="w-2.5 h-2.5 sm:w-3 sm:h-3" />
            </div>
          </div>
          <div className="mt-0.5 sm:mt-1.5">
            <h3 className="text-[13px] sm:text-base font-black font-mono tracking-tight text-white leading-tight tabular-nums truncate">
              ₹{stats.netTotal.toLocaleString()}
            </h3>
            <p className="text-[8.5px] sm:text-[9px] text-slate-400 font-medium truncate mt-0.5">
              Gross: ₹{stats.grossTotal.toLocaleString()}
            </p>
          </div>
        </div>

        {/* 2. Cash & Online Breakdown */}
        <div className="col-span-3 sm:col-span-1 p-1.5 sm:p-2.5 rounded-lg sm:rounded-xl bg-slate-900/95 border border-blue-600/30 text-white shadow-xs flex flex-col justify-between min-w-0">
          <div className="flex items-center justify-between gap-1">
            <span className="text-[8.5px] sm:text-[9.5px] font-black uppercase tracking-wider text-blue-400 truncate">Cash / Online</span>
            <div className="p-0.5 sm:p-1 rounded bg-blue-500/10 text-blue-400 border border-blue-500/20 shrink-0">
              <Banknote className="w-2.5 h-2.5 sm:w-3 sm:h-3" />
            </div>
          </div>
          <div className="mt-0.5 sm:mt-1.5 flex items-baseline justify-between gap-1 font-mono min-w-0">
            <div className="min-w-0">
              <span className="text-[7.5px] sm:text-[8px] text-slate-400 block font-sans leading-tight">Cash</span>
              <span className="text-[11px] sm:text-xs font-black text-amber-400 tabular-nums block truncate">₹{stats.cash.toLocaleString()}</span>
            </div>
            <div className="text-right min-w-0">
              <span className="text-[7.5px] sm:text-[8px] text-slate-400 block font-sans leading-tight">Online</span>
              <span className="text-[11px] sm:text-xs font-black text-cyan-400 tabular-nums block truncate">₹{stats.online.toLocaleString()}</span>
            </div>
          </div>
        </div>

        {/* 3. Fee Installments Due (PURPLE THEME) */}
        <div 
          onClick={() => setViewMode('INSTALLMENTS')}
          className="col-span-2 sm:col-span-1 p-1.5 sm:p-2.5 rounded-lg sm:rounded-xl bg-purple-950/30 border border-purple-500/50 sm:border-2 text-white shadow-xs flex flex-col justify-between cursor-pointer transition-all hover:bg-purple-950/50 hover:border-purple-400 group min-w-0"
        >
          <div className="flex items-center justify-between gap-0.5">
            <span className="text-[8.5px] sm:text-[9.5px] font-black uppercase tracking-wide text-purple-300 flex items-center gap-0.5 truncate">
              <span className="truncate">किश्त बकाया</span>
              <ChevronRight className="w-2.5 h-2.5 text-purple-400 shrink-0 hidden sm:inline group-hover:translate-x-0.5 transition-transform" />
            </span>
            <div className="p-0.5 sm:p-1 rounded bg-purple-500/20 text-purple-300 border border-purple-500/40 shrink-0">
              <Coins className="w-2.5 h-2.5 sm:w-3 sm:h-3 text-purple-400" />
            </div>
          </div>
          <div className="mt-0.5 sm:mt-1.5">
            <h3 className="text-[12px] sm:text-base font-black font-mono tracking-tight text-purple-300 leading-tight tabular-nums truncate">
              ₹{stats.installmentsDueTotal.toLocaleString()}
            </h3>
            <div className="flex items-center justify-between gap-1 mt-0.5">
              <span className="text-[8px] sm:text-[8.5px] text-purple-400 font-bold truncate">
                {stats.installmentsCount} A/c
              </span>
              <span className="text-[8px] sm:text-[8.5px] text-slate-400 truncate hidden sm:inline">
                Rec: ₹{stats.installmentsPaidTotal.toLocaleString()}
              </span>
            </div>
          </div>
        </div>

        {/* 4. Cancellations & Refunds (RED THEME) */}
        <div 
          onClick={() => setViewMode('CANCELLED')}
          className="col-span-2 sm:col-span-1 p-1.5 sm:p-2.5 rounded-lg sm:rounded-xl bg-rose-950/30 border border-rose-500/50 sm:border-2 text-white shadow-xs flex flex-col justify-between cursor-pointer transition-all hover:bg-rose-950/50 hover:border-rose-400 group min-w-0"
        >
          <div className="flex items-center justify-between gap-0.5">
            <span className="text-[8.5px] sm:text-[9.5px] font-black uppercase tracking-wide text-rose-300 flex items-center gap-0.5 truncate">
              <span className="truncate">रिफंड</span>
              <ChevronRight className="w-2.5 h-2.5 text-rose-400 shrink-0 hidden sm:inline group-hover:translate-x-0.5 transition-transform" />
            </span>
            <div className="p-0.5 sm:p-1 rounded bg-rose-500/20 text-rose-300 border border-rose-500/40 shrink-0">
              <AlertCircle className="w-2.5 h-2.5 sm:w-3 sm:h-3 text-rose-400" />
            </div>
          </div>
          <div className="mt-0.5 sm:mt-1.5">
            <h3 className="text-[12px] sm:text-base font-black font-mono tracking-tight text-rose-400 leading-tight tabular-nums truncate">
              -₹{stats.totalRefunds.toLocaleString()}
            </h3>
            <div className="flex items-center justify-between gap-1 mt-0.5">
              <span className="text-[8px] sm:text-[8.5px] text-rose-300 font-bold truncate">
                {stats.cancelledCount} Cancel
              </span>
              <span className="text-[8px] sm:text-[8.5px] text-slate-400 truncate hidden sm:inline">
                Deducted
              </span>
            </div>
          </div>
        </div>

        {/* 5. Today's Net Collection */}
        <div className="col-span-2 sm:col-span-1 p-1.5 sm:p-2.5 rounded-lg sm:rounded-xl bg-slate-900/95 border border-blue-600/30 text-white shadow-xs flex flex-col justify-between min-w-0">
          <div className="flex items-center justify-between gap-0.5">
            <span className="text-[8.5px] sm:text-[9.5px] font-black uppercase tracking-wide text-emerald-400 truncate">Today</span>
            <div className="p-0.5 sm:p-1 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 shrink-0">
              <Clock className="w-2.5 h-2.5 sm:w-3 sm:h-3" />
            </div>
          </div>
          <div className="mt-0.5 sm:mt-1.5">
            <h3 className="text-[12px] sm:text-base font-black font-mono tracking-tight text-emerald-400 leading-tight tabular-nums truncate">
              ₹{stats.today.toLocaleString()}
            </h3>
            <p className="text-[8px] sm:text-[9px] text-slate-400 font-medium truncate mt-0.5">
              Today intake
            </p>
          </div>
        </div>

      </div>

      {/* ========================================================================= */}
      {/* 3. CORE VIEW MODE TABS (COMPACT SINGLE-LINE MOBILE)                       */}
      {/* ========================================================================= */}
      <div className="p-1 sm:p-1.5 rounded-lg sm:rounded-xl bg-slate-900/90 border border-slate-800 text-white flex flex-wrap items-center justify-between gap-1 sm:gap-1.5">
        <div className="flex items-center gap-1 w-full sm:w-auto overflow-x-auto no-scrollbar whitespace-nowrap">
          
          {/* TAB 1: ALL */}
          <button
            type="button"
            onClick={() => setViewMode('ALL')}
            className={`px-2 sm:px-3 py-1 sm:py-1.5 rounded-md sm:rounded-lg text-[10px] sm:text-[11px] font-black uppercase tracking-wide transition-all flex items-center gap-1 cursor-pointer shrink-0 whitespace-nowrap ${
              viewMode === 'ALL'
                ? 'bg-blue-600 text-white shadow-xs border border-blue-400'
                : 'bg-slate-950 text-slate-300 border border-slate-800 hover:bg-slate-800'
            }`}
          >
            <BookOpen className="w-2.5 h-2.5 sm:w-3 sm:h-3 shrink-0" />
            <span>All ({bookings.length})</span>
          </button>

          {/* TAB 2: ACTIVE / REGULAR */}
          <button
            type="button"
            onClick={() => setViewMode('APPROVED')}
            className={`px-2 sm:px-3 py-1 sm:py-1.5 rounded-md sm:rounded-lg text-[10px] sm:text-[11px] font-black uppercase tracking-wide transition-all flex items-center gap-1 cursor-pointer shrink-0 whitespace-nowrap ${
              viewMode === 'APPROVED'
                ? 'bg-blue-700 text-white shadow-xs border border-blue-400'
                : 'bg-slate-950 text-slate-300 border border-slate-800 hover:bg-slate-800'
            }`}
          >
            <CheckSquare className="w-2.5 h-2.5 sm:w-3 sm:h-3 text-blue-300 shrink-0" />
            <span>Paid ({stats.approvedCount})</span>
          </button>

          {/* TAB 3: INSTALLMENTS (STRICTLY PURPLE) */}
          <button
            type="button"
            onClick={() => setViewMode('INSTALLMENTS')}
            className={`px-2 sm:px-3 py-1 sm:py-1.5 rounded-md sm:rounded-lg text-[10px] sm:text-[11px] font-black uppercase tracking-wide transition-all flex items-center gap-1 cursor-pointer shrink-0 whitespace-nowrap ${
              viewMode === 'INSTALLMENTS'
                ? 'bg-purple-600 text-white shadow-md shadow-purple-600/40 border border-purple-300'
                : 'bg-purple-950/30 text-purple-300 border border-purple-500/40 hover:bg-purple-900/40 hover:text-white'
            }`}
          >
            <Coins className="w-2.5 h-2.5 sm:w-3 sm:h-3 text-purple-300 shrink-0" />
            <span>किश्त ({stats.installmentsCount})</span>
            <span className="px-1 py-0.2 rounded text-[8px] sm:text-[8.5px] bg-purple-900/80 text-purple-200 border border-purple-400/40 font-mono">
              ₹{stats.installmentsDueTotal.toLocaleString()}
            </span>
          </button>

          {/* TAB 4: CANCELLED (STRICTLY RED) */}
          <button
            type="button"
            onClick={() => setViewMode('CANCELLED')}
            className={`px-2 sm:px-3 py-1 sm:py-1.5 rounded-md sm:rounded-lg text-[10px] sm:text-[11px] font-black uppercase tracking-wide transition-all flex items-center gap-1 cursor-pointer shrink-0 whitespace-nowrap ${
              viewMode === 'CANCELLED'
                ? 'bg-rose-600 text-white shadow-md shadow-rose-600/40 border border-rose-300'
                : 'bg-rose-950/30 text-rose-300 border border-rose-500/40 hover:bg-rose-900/40 hover:text-white'
            }`}
          >
            <Ban className="w-2.5 h-2.5 sm:w-3 sm:h-3 text-rose-300 shrink-0" />
            <span>Cancel ({stats.cancelledCount})</span>
            <span className="px-1 py-0.2 rounded text-[8px] sm:text-[8.5px] bg-rose-900/80 text-rose-200 border border-rose-400/40 font-mono">
              -₹{stats.totalRefunds.toLocaleString()}
            </span>
          </button>

        </div>

        {/* Permanent vs Temporary Quick Filter Pills */}
        <div className="flex items-center gap-1 bg-slate-950 p-0.5 rounded-md sm:rounded-lg border border-slate-800 shrink-0">
          <button
            type="button"
            onClick={() => setMembershipTypeFilter(membershipTypeFilter === 'PERMANENT' ? 'ALL' : 'PERMANENT')}
            className={`px-1.5 sm:px-2 py-0.5 rounded text-[9px] sm:text-[9.5px] font-black uppercase transition-all flex items-center gap-0.5 cursor-pointer whitespace-nowrap ${
              membershipTypeFilter === 'PERMANENT'
                ? 'bg-blue-600 text-white border border-blue-400 shadow-xs'
                : 'text-blue-300 hover:bg-blue-950/60'
            }`}
            title="Show Permanent Members (Fixed Seats)"
          >
            <span>🪑 Perm ({stats.permanentCount})</span>
          </button>
          <button
            type="button"
            onClick={() => setMembershipTypeFilter(membershipTypeFilter === 'TEMPORARY' ? 'ALL' : 'TEMPORARY')}
            className={`px-1.5 sm:px-2 py-0.5 rounded text-[9px] sm:text-[9.5px] font-black uppercase transition-all flex items-center gap-0.5 cursor-pointer whitespace-nowrap ${
              membershipTypeFilter === 'TEMPORARY'
                ? 'bg-amber-600 text-white border border-amber-400 shadow-xs'
                : 'text-amber-300 hover:bg-amber-950/60'
            }`}
            title="Show Temporary Members (No Seats)"
          >
            <Zap className="w-2.5 h-2.5 text-amber-400 shrink-0" />
            <span>Temp ({stats.temporaryCount})</span>
          </button>
        </div>

        {/* Live Filter Indicator */}
        <div className="flex items-center gap-1 text-[10px] sm:text-[11px] text-slate-400 font-medium px-0.5 shrink-0">
          <span>Showing: <strong className="text-white font-mono tabular-nums">{filteredBookings.length}</strong></span>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="text-[9.5px] sm:text-[10px] font-bold text-rose-400 hover:text-rose-300 underline cursor-pointer ml-0.5 flex items-center gap-0.5"
            >
              <RotateCcw className="w-2.5 h-2.5" />
              <span>Reset</span>
            </button>
          )}
        </div>
      </div>

      {/* ========================================================================= */}
      {/* 4. UNIFIED SEARCH & FILTER BAR (COMPACT PADDING & AUTO-ADJUSTING MOBILE)  */}
      {/* ========================================================================= */}
      <div className="p-1.5 sm:p-2 rounded-lg sm:rounded-xl bg-slate-900/90 border border-slate-800 text-white space-y-1.5">
        <div className="flex flex-col md:grid md:grid-cols-12 gap-1.5">
          
          {/* 1. Search Box with Integrated Mobile Filter Toggle */}
          <div className="relative flex-1 md:col-span-4 flex items-center gap-1">
            <div className="relative flex-1 min-w-0">
              <Search className="absolute left-2 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-blue-400 pointer-events-none" />
              <input 
                type="text" 
                placeholder="Search student, phone, receipt #, seat..."
                className="pl-7 pr-6 py-1 rounded-lg border text-[11px] sm:text-xs font-medium outline-none bg-slate-950 border-slate-700 text-white placeholder-slate-500 focus:border-blue-500 focus:ring-1 focus:ring-blue-500/30 w-full transition-all h-7 sm:h-8.5"
                value={search}
                onChange={e => {
                  setSearch(e.target.value);
                  setShowSuggestions(true);
                }}
                onFocus={() => setShowSuggestions(true)}
              />
              {search && (
                <button 
                  type="button" 
                  onClick={() => {
                    clearSearch();
                    setShowSuggestions(false);
                  }}
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white p-0.5 cursor-pointer"
                  title="Clear"
                >
                  <X className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                </button>
              )}
            </div>

            {/* Mobile Filter Expand Toggle */}
            <button
              type="button"
              onClick={() => setShowAdvancedFilters(!showAdvancedFilters)}
              className={`md:hidden px-2 h-7 rounded-lg border text-[9.5px] font-bold uppercase tracking-wider flex items-center gap-1 shrink-0 transition-all cursor-pointer ${
                showAdvancedFilters || hasActiveFilters
                  ? 'bg-blue-600 border-blue-400 text-white shadow-xs'
                  : 'bg-slate-950 border-slate-700 text-slate-300 hover:bg-slate-800'
              }`}
            >
              <Filter className="w-3 h-3 shrink-0" />
              <span>Filters</span>
              {hasActiveFilters && (
                <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 animate-pulse" />
              )}
            </button>

            {/* Suggestions Popover */}
            <SearchSuggestionsPopover
              isOpen={showSuggestions && Boolean(search.trim())}
              isLoading={isSearching}
              theme={theme}
              title="Registry Matches"
              totalCount={matchingSuggestions.length}
              onClose={() => setShowSuggestions(false)}
              onViewDetailsBelow={() => {
                setShowSuggestions(false);
                ledgerDeckRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
              }}
            >
              {matchingSuggestions.map((suggestion) => (
                <button
                  key={suggestion.id}
                  type="button"
                  onClick={() => {
                    setDirectSearch(suggestion.name);
                    setShowSuggestions(false);
                  }}
                  className="w-full text-left px-2.5 py-1.5 hover:bg-blue-600/15 border-b border-slate-800 transition-all text-xs block leading-tight last:border-b-0 cursor-pointer"
                >
                  <div className="font-bold flex justify-between items-center text-white">
                    <span>{suggestion.name}</span>
                    <span className="text-[8.5px] bg-blue-950 border border-blue-500/30 text-blue-300 px-1.5 py-0.2 rounded">
                      {suggestion.type}
                    </span>
                  </div>
                  <div className="text-[9.5px] text-slate-400 mt-0.5 font-mono">{suggestion.sub}</div>
                </button>
              ))}
            </SearchSuggestionsPopover>
          </div>

          {/* Collapsible Filter Row on Mobile, Inline Grid on Desktop */}
          <div className={`${showAdvancedFilters ? 'grid' : 'hidden md:grid'} grid-cols-2 sm:grid-cols-4 md:contents gap-1`}>
            {/* 2. Membership Type (Permanent vs Temporary) */}
            <div className="md:col-span-2">
              <select
                value={membershipTypeFilter}
                onChange={(e) => setMembershipTypeFilter(e.target.value as any)}
                className="px-1.5 sm:px-2 py-0.5 rounded-lg border text-[10.5px] sm:text-[11px] font-semibold outline-none bg-slate-950 border-slate-700 text-slate-200 focus:border-blue-500 w-full cursor-pointer h-7 sm:h-8.5"
                title="Filter by Membership Type"
              >
                <option value="ALL">All Types (सभी)</option>
                <option value="PERMANENT">🪑 Perm (स्थायी)</option>
                <option value="TEMPORARY">⚡ Temp (अस्थायी)</option>
              </select>
            </div>

            {/* 3. Payment Mode Selector */}
            <div className="md:col-span-2">
              <select
                value={paymentModeFilter}
                onChange={(e) => setPaymentModeFilter(e.target.value)}
                className="px-1.5 sm:px-2 py-0.5 rounded-lg border text-[10.5px] sm:text-[11px] font-semibold outline-none bg-slate-950 border-slate-700 text-slate-200 focus:border-blue-500 w-full cursor-pointer h-7 sm:h-8.5"
              >
                <option value="ALL">All Modes (सभी)</option>
                <option value="CASH">Cash (कैश)</option>
                <option value="ONLINE">Online (ऑनलाइन)</option>
                <option value="SPLIT">Split (मिश्रित)</option>
              </select>
            </div>

            {/* 4. Start Date */}
            <div className="md:col-span-2">
              <input 
                type="date"
                className="px-1.5 sm:px-2 py-0.5 rounded-lg border text-[10.5px] sm:text-[11px] font-semibold outline-none bg-slate-950 border-slate-700 text-slate-200 focus:border-blue-500 w-full h-7 sm:h-8.5"
                value={startDateFilter}
                onChange={(e) => {
                  setStartDateFilter(e.target.value);
                  setDatePreset('ALL');
                }}
                title="From Date"
              />
            </div>

            {/* 5. End Date */}
            <div className="md:col-span-1">
              <input 
                type="date"
                className="px-1.5 sm:px-2 py-0.5 rounded-lg border text-[10.5px] sm:text-[11px] font-semibold outline-none bg-slate-950 border-slate-700 text-slate-200 focus:border-blue-500 w-full h-7 sm:h-8.5"
                value={endDateFilter}
                onChange={(e) => {
                  setEndDateFilter(e.target.value);
                  setDatePreset('ALL');
                }}
                title="To Date"
              />
            </div>

            {/* 6. Manager Filter */}
            <div className="md:col-span-1">
              <select 
                value={managerFilter}
                onChange={(e) => setManagerFilter(e.target.value)}
                className="px-1.5 py-0.5 rounded-lg border text-[10.5px] sm:text-[11px] font-semibold outline-none bg-slate-950 border-slate-700 text-slate-200 focus:border-blue-500 w-full cursor-pointer h-7 sm:h-8.5"
                title="Filter by Manager"
              >
                <option value="ALL">Mgr</option>
                <option value={currentUser.id}>Me</option>
                {managers.filter(m => m.id !== currentUser.id).map(m => (
                  <option key={m.id} value={m.id}>{m.name.split(' ')[0]}</option>
                ))}
              </select>
            </div>
          </div>

        </div>

        {/* Quick Date Presets, Receipt Range Inputs & Sort Controls */}
        <div className="pt-1 sm:pt-1.5 border-t border-slate-800/80 flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-1.5">
          {/* Quick Date Presets (Single-Line Scroll on Mobile) */}
          <div className="flex items-center gap-1 w-full sm:w-auto overflow-x-auto no-scrollbar whitespace-nowrap">
            <span className="text-[9px] sm:text-[9.5px] font-black uppercase tracking-wider text-slate-400 mr-0.5 flex items-center gap-0.5 shrink-0">
              <CalendarRange className="w-2.5 h-2.5 sm:w-3 sm:h-3 text-blue-400 shrink-0" />
              <span>Quick:</span>
            </span>
            {([
              { id: 'ALL', label: 'All' },
              { id: 'TODAY', label: 'Today' },
              { id: 'WEEK', label: '7D' },
              { id: 'MONTH', label: 'Month' },
              { id: 'OVERDUE', label: 'Overdue' }
            ] as const).map(p => (
              <button
                key={p.id}
                type="button"
                onClick={() => applyDatePreset(p.id)}
                className={`px-2 py-0.5 rounded-md text-[9.5px] sm:text-[10px] font-bold transition-all cursor-pointer whitespace-nowrap shrink-0 border ${
                  datePreset === p.id
                    ? p.id === 'OVERDUE'
                      ? 'bg-rose-600 text-white border-rose-400 shadow-xs'
                      : 'bg-blue-600 text-white border-blue-400 shadow-xs'
                    : 'bg-slate-950 text-slate-300 border-slate-800 hover:bg-slate-800'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          {/* Receipt Range & Sort Selector (Auto-Adjusting Single Row on Mobile) */}
          <div className="flex items-center gap-1 w-full sm:w-auto min-w-0">
            <div className="flex-1 sm:flex-initial min-w-0 flex items-center gap-1 bg-slate-950 border border-slate-700/80 rounded-md sm:rounded-lg px-1.5 sm:px-2 py-0.5 h-6.5 sm:h-7">
              <span className="text-[9px] sm:text-[9.5px] font-bold text-slate-400 uppercase whitespace-nowrap shrink-0">Rcpt#</span>
              <input
                type="text"
                inputMode="numeric"
                placeholder="From"
                value={startReceiptFilter}
                onChange={e => setStartReceiptFilter(e.target.value)}
                className="w-full min-w-0 sm:w-14 bg-transparent text-[10px] sm:text-[11px] font-mono text-white placeholder-slate-500 outline-none tabular-nums"
              />
              <span className="text-slate-600 text-[10px] shrink-0">–</span>
              <input
                type="text"
                inputMode="numeric"
                placeholder="To"
                value={endReceiptFilter}
                onChange={e => setEndReceiptFilter(e.target.value)}
                className="w-full min-w-0 sm:w-14 bg-transparent text-[10px] sm:text-[11px] font-mono text-white placeholder-slate-500 outline-none tabular-nums"
              />
            </div>

            <div className="flex items-center gap-1 bg-slate-950 border border-slate-700/80 rounded-md sm:rounded-lg px-1.5 sm:px-2 py-0.5 h-6.5 sm:h-7 shrink-0 max-w-[48%] sm:max-w-none">
              <ArrowUpDown className="w-2.5 h-2.5 sm:w-3 sm:h-3 text-blue-400 shrink-0" />
              <select
                value={sortBy}
                onChange={e => setSortBy(e.target.value as LedgerSortMode)}
                className="bg-transparent text-[10px] sm:text-[11px] font-semibold text-slate-200 outline-none cursor-pointer w-full truncate"
                title="Sort Ledger Entries"
              >
                <option value="NEWEST" className="bg-slate-950">Newest First</option>
                <option value="AMOUNT_DESC" className="bg-slate-950">Amount: High → Low</option>
                <option value="DUE_DESC" className="bg-slate-950">Pending Due: High → Low</option>
                <option value="RECEIPT_DESC" className="bg-slate-950">Receipt #: High → Low</option>
                <option value="RECEIPT_ASC" className="bg-slate-950">Receipt #: Low → High</option>
              </select>
            </div>
          </div>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* 4B. LIVE FILTERED TOTALS SUMMARY BAR                                      */}
      {/* ========================================================================= */}
      <div className="px-3 py-2 rounded-xl bg-slate-900/95 border border-blue-500/25 text-white flex flex-wrap items-center justify-between gap-2 shadow-xs">
        <div className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-blue-300">
          <Activity className="w-3.5 h-3.5 text-blue-400 shrink-0" />
          <span>Filtered Totals</span>
          <span className="px-1.5 py-0.2 rounded bg-blue-950 border border-blue-500/30 font-mono tabular-nums text-white">
            {filteredTotals.count} Entries
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] font-mono tabular-nums">
          <div className="flex items-center gap-1">
            <span className="text-[9.5px] font-sans font-bold uppercase text-slate-400">Net:</span>
            <span className="font-black text-emerald-400">₹{filteredTotals.net.toLocaleString()}</span>
          </div>
          <div className="flex items-center gap-1">
            <span className="text-[9.5px] font-sans font-bold uppercase text-slate-400">Cash:</span>
            <span className="font-bold text-amber-300">₹{filteredTotals.cash.toLocaleString()}</span>
          </div>
          <div className="flex items-center gap-1">
            <span className="text-[9.5px] font-sans font-bold uppercase text-slate-400">Online:</span>
            <span className="font-bold text-cyan-300">₹{filteredTotals.online.toLocaleString()}</span>
          </div>
          <div className="flex items-center gap-1">
            <span className="text-[9.5px] font-sans font-bold uppercase text-slate-400">Kist Due:</span>
            <span className="font-bold text-purple-300">₹{filteredTotals.due.toLocaleString()}</span>
          </div>
          <div className="flex items-center gap-1">
            <span className="text-[9.5px] font-sans font-bold uppercase text-slate-400">Refunds:</span>
            <span className="font-bold text-rose-400">-₹{filteredTotals.refunds.toLocaleString()}</span>
          </div>
        </div>
      </div>

      <div ref={ledgerDeckRef} className="scroll-mt-4" />

      {/* ========================================================================= */}
      {/* 5. VIEW CONTENT (ANALYTICS OR SPECIALIZED INSTALLMENT / CANCELLED / ALL)  */}
      {/* ========================================================================= */}

      {layoutMode === 'ANALYTICS' ? (
        <div className="space-y-3 animate-in fade-in">
          {/* Row 1: Daily Collection Trend + Payment Split Pie */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
            {/* Daily Trend Area Chart */}
            <div className="lg:col-span-8 min-w-0 overflow-hidden p-3 sm:p-4 rounded-2xl bg-slate-900/95 border border-blue-900/40 text-white shadow-lg">
              <div className="flex items-center justify-between gap-2 mb-3">
                <div className="min-w-0">
                  <h3 className="text-xs sm:text-sm font-black uppercase tracking-wide text-white flex items-center gap-1.5">
                    <TrendingUp className="w-4 h-4 text-emerald-400 shrink-0" />
                    <span className="truncate">Daily Revenue & Refund Trend (Last {analyticsData.dailySeries.length} Active Days)</span>
                  </h3>
                  <p className="text-[10px] text-slate-400 mt-0.5">
                    Live breakdown of filtered net collection vs gross fees and refunds
                  </p>
                </div>
                <span className="px-2 py-0.5 rounded-md text-[10px] font-mono font-bold bg-emerald-950/70 text-emerald-300 border border-emerald-500/30 tabular-nums shrink-0">
                  Avg ₹{analyticsData.dailySeries.length > 0 ? Math.round(filteredTotals.net / analyticsData.dailySeries.length).toLocaleString() : 0}/day
                </span>
              </div>

              {analyticsData.dailySeries.length > 0 ? (
                <div className="h-64 w-full min-w-0">
                  <SafeChartContainer minHeight={256}>
                    <AreaChart data={analyticsData.dailySeries} margin={{ top: 8, right: 10, left: -12, bottom: 0 }}>
                      <defs>
                        <linearGradient id="netFillGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#10b981" stopOpacity={0.45} />
                          <stop offset="95%" stopColor="#10b981" stopOpacity={0.02} />
                        </linearGradient>
                        <linearGradient id="refundFillGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#f43f5e" stopOpacity={0.4} />
                          <stop offset="95%" stopColor="#f43f5e" stopOpacity={0.02} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                      <XAxis dataKey="label" stroke="#94a3b8" fontSize={10} tickLine={false} />
                      <YAxis stroke="#94a3b8" fontSize={10} tickLine={false} tickFormatter={(v) => `₹${Number(v) >= 1000 ? `${Math.round(Number(v) / 1000)}k` : Number(v) || 0}`} />
                      <RechartsTooltip
                        contentStyle={{ backgroundColor: '#020617', borderColor: '#334155', borderRadius: '10px', fontSize: '11px', color: '#fff' }}
                        formatter={(value: any, name: any) => [`₹${Number(value || 0).toLocaleString()}`, String(name ?? '')]}
                      />
                      <Area type="monotone" dataKey="net" name="Net Collected" stroke="#10b981" strokeWidth={2} fillOpacity={1} fill="url(#netFillGrad)" />
                      <Area type="monotone" dataKey="refunds" name="Refunds" stroke="#f43f5e" strokeWidth={1.8} fillOpacity={1} fill="url(#refundFillGrad)" />
                    </AreaChart>
                  </SafeChartContainer>
                </div>
              ) : (
                <div className="h-64 flex items-center justify-center text-xs text-slate-500">
                  No date-stamped transactions match the current filter.
                </div>
              )}
            </div>

            {/* Cash vs Online Pie Breakdown */}
            <div className="lg:col-span-4 min-w-0 overflow-hidden p-3 sm:p-4 rounded-2xl bg-slate-900/95 border border-blue-900/40 text-white shadow-lg flex flex-col justify-between">
              <div>
                <h3 className="text-xs sm:text-sm font-black uppercase tracking-wide text-white flex items-center gap-1.5">
                  <Coins className="w-4 h-4 text-amber-400" />
                  <span>Cash vs Online Share</span>
                </h3>
                <p className="text-[10px] text-slate-400 mt-0.5">
                  Collection distribution across filtered receipts
                </p>
              </div>

              {analyticsData.paymentPie.length > 0 ? (
                <div className="h-44 w-full min-w-0 my-1">
                  <SafeChartContainer minHeight={176}>
                    <RechartsPieChart>
                      <RechartsPie
                        data={analyticsData.paymentPie}
                        dataKey="value"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        innerRadius="52%"
                        outerRadius="82%"
                        paddingAngle={4}
                      >
                        {analyticsData.paymentPie.map((entry, idx) => (
                          <Cell key={`pie-${idx}`} fill={entry.color} />
                        ))}
                      </RechartsPie>
                      <RechartsTooltip
                        contentStyle={{ backgroundColor: '#020617', borderColor: '#334155', borderRadius: '10px', fontSize: '11px', color: '#fff' }}
                        formatter={(value: any) => `₹${Number(value || 0).toLocaleString()}`}
                      />
                    </RechartsPieChart>
                  </SafeChartContainer>
                </div>
              ) : (
                <div className="h-44 flex items-center justify-center text-xs text-slate-500">
                  No collection data available
                </div>
              )}

              <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-800 text-xs font-mono tabular-nums">
                <div className="p-2 rounded-xl bg-amber-950/30 border border-amber-500/30">
                  <span className="text-[9px] font-sans font-black uppercase text-amber-300 block">Cash Share</span>
                  <span className="text-sm font-black text-white">₹{filteredTotals.cash.toLocaleString()}</span>
                  <span className="text-[10px] text-amber-300/80 block">
                    {filteredTotals.cash + filteredTotals.online > 0
                      ? `${Math.round((filteredTotals.cash / (filteredTotals.cash + filteredTotals.online)) * 100)}%`
                      : '0%'}
                  </span>
                </div>
                <div className="p-2 rounded-xl bg-cyan-950/30 border border-cyan-500/30">
                  <span className="text-[9px] font-sans font-black uppercase text-cyan-300 block">Online / UPI</span>
                  <span className="text-sm font-black text-white">₹{filteredTotals.online.toLocaleString()}</span>
                  <span className="text-[10px] text-cyan-300/80 block">
                    {filteredTotals.cash + filteredTotals.online > 0
                      ? `${Math.round((filteredTotals.online / (filteredTotals.cash + filteredTotals.online)) * 100)}%`
                      : '0%'}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Row 2: Manager Collection Leaderboard & Chart */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
            <div className="lg:col-span-7 min-w-0 overflow-hidden p-3 sm:p-4 rounded-2xl bg-slate-900/95 border border-blue-900/40 text-white shadow-lg">
              <h3 className="text-xs sm:text-sm font-black uppercase tracking-wide text-white flex items-center gap-1.5 mb-2">
                <ShieldCheck className="w-4 h-4 text-blue-400" />
                <span>Manager-Wise Net Collection</span>
              </h3>
              {analyticsData.managerSeries.length > 0 ? (
                <div className="h-52 w-full min-w-0">
                  <SafeChartContainer minHeight={208}>
                    <BarChart data={analyticsData.managerSeries} margin={{ top: 6, right: 10, left: -10, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                      <XAxis dataKey="name" stroke="#94a3b8" fontSize={10} tickLine={false} tickFormatter={(v) => String(v ?? '').split(' ')[0]} />
                      <YAxis stroke="#94a3b8" fontSize={10} tickLine={false} tickFormatter={(v) => `₹${Number(v) >= 1000 ? `${Math.round(Number(v) / 1000)}k` : Number(v) || 0}`} />
                      <RechartsTooltip
                        contentStyle={{ backgroundColor: '#020617', borderColor: '#334155', borderRadius: '10px', fontSize: '11px', color: '#fff' }}
                        formatter={(value: any, name: any) => [`₹${Number(value || 0).toLocaleString()}`, String(name ?? '')]}
                      />
                      <Bar dataKey="cash" name="Cash" stackId="a" fill="#f59e0b" radius={[0, 0, 0, 0]} />
                      <Bar dataKey="online" name="Online" stackId="a" fill="#06b6d4" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </SafeChartContainer>
                </div>
              ) : (
                <div className="h-52 flex items-center justify-center text-xs text-slate-500">
                  No manager activity recorded for current filters.
                </div>
              )}
            </div>

            <div className="lg:col-span-5 p-3 sm:p-4 rounded-2xl bg-slate-900/95 border border-blue-900/40 text-white shadow-lg space-y-2">
              <h3 className="text-xs sm:text-sm font-black uppercase tracking-wide text-white flex items-center justify-between">
                <span>Collection Leaderboard</span>
                <span className="text-[10px] font-mono text-slate-400">{analyticsData.managerSeries.length} Staff</span>
              </h3>
              <div className="space-y-2 max-h-52 overflow-y-auto pr-1">
                {analyticsData.managerSeries.map((m, idx) => {
                  const pct = filteredTotals.net > 0 ? Math.min(100, Math.round((m.net / filteredTotals.net) * 100)) : 0;
                  return (
                    <div key={m.id} className="p-2 rounded-xl bg-slate-950/90 border border-slate-800 space-y-1">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="w-5 h-5 rounded-md bg-blue-600/20 text-blue-300 border border-blue-500/30 font-mono text-[10px] font-black flex items-center justify-center shrink-0">
                            {idx + 1}
                          </span>
                          <span className="font-bold text-white truncate">{m.name}</span>
                          <span className="text-[10px] text-slate-400 font-mono shrink-0">({m.count})</span>
                        </div>
                        <span className="font-mono font-black text-emerald-400 tabular-nums shrink-0">
                          ₹{m.net.toLocaleString()}
                        </span>
                      </div>
                      <div className="w-full h-1.5 rounded-full bg-slate-800 overflow-hidden">
                        <div className="h-full bg-gradient-to-r from-blue-500 to-emerald-400" style={{ width: `${pct}%` }} />
                      </div>
                      <div className="flex items-center justify-between text-[9.5px] text-slate-400 font-mono tabular-nums">
                        <span>Cash: ₹{m.cash.toLocaleString()} • Online: ₹{m.online.toLocaleString()}</span>
                        {m.due > 0 && <span className="text-purple-300">Due: ₹{m.due.toLocaleString()}</span>}
                      </div>
                    </div>
                  );
                })}
                {analyticsData.managerSeries.length === 0 && (
                  <p className="text-xs text-slate-500 py-8 text-center">No staff records found.</p>
                )}
              </div>
            </div>
          </div>
        </div>
      ) : (
        <>
          {/* ------------------------------------------------------------------------- */}
          {/* CASE A: DEDICATED INSTALLMENT REGISTER VIEW (PURPLE THEME)                */}
          {/* ------------------------------------------------------------------------- */}
          {viewMode === 'INSTALLMENTS' && (
        <div className="space-y-2">
          {/* Installment Banner */}
          <div className="p-2 sm:p-2.5 rounded-xl bg-purple-950/40 border border-purple-500/40 text-white flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-purple-600/30 border border-purple-400/40 flex items-center justify-center text-purple-300 shrink-0">
                <Coins className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-xs sm:text-sm font-black uppercase tracking-wide text-purple-200 flex items-center gap-1.5 leading-tight">
                  <span>Student Fee Installment Register (किश्त बकाया)</span>
                  <span className="px-1.5 py-0.2 rounded text-[8.5px] font-black bg-purple-500/20 text-purple-300 border border-purple-500/40">
                    {filteredBookings.length} Records
                  </span>
                </h2>
                <p className="text-[10px] text-purple-300/80 font-medium leading-tight mt-0.5">
                  Track pending balance, next due dates, promises, and record installment receipts directly.
                </p>
              </div>
            </div>

            <div className="text-right font-mono self-end sm:self-center">
              <span className="text-[8.5px] text-purple-300/70 uppercase block font-sans font-bold">Total Due</span>
              <span className="text-sm sm:text-base font-black text-purple-300 leading-none">
                ₹{filteredBookings.reduce((sum, b) => sum + getBookingDueAmount(b), 0).toLocaleString()}
              </span>
            </div>
          </div>

          {/* 1. Mobile & Grid Cards View for Fee Installments */}
          <div className={layoutMode === 'TABLE' ? 'hidden' : layoutMode === 'COMPACT_CARDS' ? 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2' : layoutMode === 'CARDS' ? 'grid grid-cols-1 md:grid-cols-2 gap-2.5' : 'space-y-2 md:hidden'}>
            {filteredBookings.slice(0, displayLimit).map((b) => {
              const u = userMap.get(b.userId);
              const seat = seatMap.get(b.seatId);
              const totalFee = getBookingTotalFee(b);
              const paidAmt = getBookingPaidAmount(b);
              const dueAmt = getBookingDueAmount(b);
              const nextDateStr = b.nextDueDate || 'Not Set';
              const isOverdue = b.nextDueDate && new Date(b.nextDueDate) < new Date();
              const isTemp = isTemporaryBooking(b);

              return (
                <div 
                  key={`m-inst-${b.id}`}
                  className="p-3 rounded-2xl bg-slate-900/95 border border-purple-500/30 text-white shadow-md space-y-2.5 transition-all hover:border-purple-500/60"
                >
                  {/* Top Header: Member Name, Seat, Receipt # */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-black text-sm uppercase text-white truncate max-w-[190px] leading-tight">
                          {u?.name || 'Member Not Found'}
                        </span>
                        {isTemp ? (
                          <span className="text-[7.5px] font-black uppercase px-1.5 py-0.5 rounded bg-amber-950 text-amber-300 border border-amber-500/40">
                            ⚡ Temp
                          </span>
                        ) : (
                          <span className="text-[7.5px] font-black uppercase px-1.5 py-0.5 rounded bg-blue-950 text-blue-300 border border-blue-500/40">
                            🪑 Seat {seat?.seatNumber || b.seatId || 'N/A'}
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-purple-300/80 font-mono mt-0.5 flex items-center gap-2">
                        <span>📞 {u?.phone || 'No phone'}</span>
                        <span className="text-[9px] bg-slate-800 text-slate-300 px-1.5 py-0.2 rounded font-bold">#{b.receiptNo || 'N/A'}</span>
                      </div>
                    </div>

                    {/* Due Badge */}
                    <div className="text-right shrink-0">
                      <span className="text-[8px] font-black uppercase tracking-wider text-purple-300/70 block">बकाया (Due)</span>
                      <span className="text-base font-black font-mono text-purple-300 leading-none">
                        ₹{dueAmt.toLocaleString()}
                      </span>
                    </div>
                  </div>

                  {/* 3-Pillar Financial Breakdown Grid */}
                  <div className="grid grid-cols-3 gap-1.5 p-2 rounded-xl bg-purple-950/25 border border-purple-500/20 text-center font-mono text-xs">
                    <div>
                      <span className="text-[8px] uppercase tracking-wider text-slate-400 block font-sans">Total Fee</span>
                      <span className="font-black text-slate-200">₹{totalFee.toLocaleString()}</span>
                    </div>
                    <div className="border-x border-purple-500/20">
                      <span className="text-[8px] uppercase tracking-wider text-emerald-400 block font-sans">Paid</span>
                      <span className="font-black text-emerald-300">₹{paidAmt.toLocaleString()}</span>
                    </div>
                    <div>
                      <span className="text-[8px] uppercase tracking-wider text-purple-300 block font-sans">Balance</span>
                      <span className="font-black text-purple-300">₹{dueAmt.toLocaleString()}</span>
                    </div>
                  </div>

                  {/* Due Date & Remarks */}
                  <div className="flex flex-wrap items-center justify-between gap-1 text-[10.5px]">
                    <div className="flex items-center gap-1.5">
                      <Clock className="w-3 h-3 text-purple-400 shrink-0" />
                      <span className="text-slate-400">Due Date:</span>
                      <span className={`font-bold font-mono ${isOverdue ? 'text-rose-400' : 'text-slate-200'}`}>
                        {nextDateStr}
                      </span>
                      {isOverdue && (
                        <span className="px-1 py-0.2 rounded text-[7.5px] font-black uppercase bg-rose-950 text-rose-300 border border-rose-500/40">
                          Overdue
                        </span>
                      )}
                    </div>
                    {b.installmentNotes && (
                      <span className="text-slate-400 text-[10px] italic truncate max-w-[160px]">
                        "{b.installmentNotes}"
                      </span>
                    )}
                  </div>

                  {/* Touch Action Bar */}
                  <div className="pt-1.5 border-t border-purple-500/15 flex items-center justify-between gap-1.5">
                    {dueAmt > 0 && (
                      <button
                        type="button"
                        onClick={() => handleOpenInstallmentModal(b)}
                        className="flex-1 py-1.5 px-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-black text-xs uppercase tracking-wider flex items-center justify-center gap-1 shadow-sm active:scale-95 transition-all cursor-pointer"
                      >
                        <Coins className="w-3.5 h-3.5 text-white" />
                        <span>किश्त जमा करें</span>
                      </button>
                    )}

                    {u?.phone && (
                      <a
                        href={getInstallmentWhatsAppUrl(b)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="py-1.5 px-2.5 rounded-xl bg-emerald-950/60 hover:bg-emerald-600 text-emerald-300 hover:text-white border border-emerald-500/40 font-bold text-xs flex items-center justify-center gap-1 transition-all active:scale-95 cursor-pointer"
                        title="WhatsApp Reminder"
                      >
                        <MessageSquare className="w-3.5 h-3.5" />
                        <span className="hidden xs:inline">WhatsApp</span>
                      </a>
                    )}

                    {u?.phone && (
                      <a
                        href={`tel:${u.phone}`}
                        className="p-1.5 rounded-xl bg-blue-950/60 hover:bg-blue-600 text-blue-300 hover:text-white border border-blue-500/40 transition-all active:scale-95 cursor-pointer"
                        title="Call Member"
                      >
                        <Phone className="w-3.5 h-3.5" />
                      </a>
                    )}

                    <button
                      type="button"
                      onClick={() => setSelectedBooking(b)}
                      className="p-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white border border-slate-700 transition-all active:scale-95 cursor-pointer"
                      title="View Official Receipt"
                    >
                      <Eye className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* 2. Desktop Table View for Fee Installments */}
          <div className={`rounded-xl bg-slate-900/95 border border-purple-500/30 overflow-hidden shadow-md ${layoutMode === 'CARDS' || layoutMode === 'COMPACT_CARDS' ? 'hidden' : layoutMode === 'TABLE' ? 'block' : 'hidden md:block'}`}>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-purple-950/60 text-purple-200 text-[10px] font-black uppercase tracking-wider border-b border-purple-500/30">
                    <th className="py-2 px-2.5">Student / Contact</th>
                    <th className="py-2 px-2 text-center">Seat</th>
                    <th className="py-2 px-2 text-right">Total Fee</th>
                    <th className="py-2 px-2 text-right">Paid</th>
                    <th className="py-2 px-2.5 text-right text-purple-300">Due Balance</th>
                    <th className="py-2 px-2">Next Due Date</th>
                    <th className="py-2 px-2">Notes / Promise</th>
                    <th className="py-2 px-2.5 text-center">Quick Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-purple-500/15 text-xs">
                  {filteredBookings.slice(0, displayLimit).map((b) => {
                    const u = userMap.get(b.userId);
                    const seat = seatMap.get(b.seatId);
                    const totalFee = getBookingTotalFee(b);
                    const paidAmt = getBookingPaidAmount(b);
                    const dueAmt = getBookingDueAmount(b);
                    const nextDateStr = b.nextDueDate || 'Not Set';
                    const isOverdue = b.nextDueDate && new Date(b.nextDueDate) < new Date();

                    const isTemp = isTemporaryBooking(b);

                    return (
                      <tr key={b.id} className={`hover:bg-purple-950/20 transition-colors ${isTemp ? 'bg-amber-950/10' : ''}`}>
                        
                        {/* Student Name & Phone */}
                        <td className="py-1.5 sm:py-2 px-2.5">
                          <div className="font-bold text-white uppercase text-xs truncate max-w-[180px] leading-tight">
                            {u?.name || 'Member Not Found'}
                          </div>
                          <div className="text-[10px] text-purple-300/80 font-mono mt-0.5 flex items-center gap-1 flex-wrap">
                            <span>{u?.phone || 'No phone'}</span>
                            <span className="text-[8.5px] bg-slate-800 text-slate-300 px-1 rounded">#{b.receiptNo || 'N/A'}</span>
                            {isTemp ? (
                              <span className="text-[7.5px] font-black uppercase px-1 py-0.2 rounded bg-amber-950 text-amber-300 border border-amber-500/40">
                                ⚡ Temp
                              </span>
                            ) : (
                              <span className="text-[7.5px] font-black uppercase px-1 py-0.2 rounded bg-blue-950 text-blue-300 border border-blue-500/40">
                                🪑 Perm
                              </span>
                            )}
                          </div>
                        </td>

                        {/* Seat / Membership Type */}
                        <td className="py-1.5 sm:py-2 px-2 text-center">
                          {isTemp ? (
                            <div className="flex flex-col items-center justify-center">
                              <span className="px-1.5 py-0.5 rounded-md text-[9px] font-black uppercase tracking-wider bg-amber-950/90 text-amber-300 border border-amber-500/50 shadow-xs flex items-center gap-1">
                                <Zap className="w-2.5 h-2.5 text-amber-400" />
                                <span>NO SEAT</span>
                              </span>
                              <span className="text-[7px] font-bold uppercase text-amber-400/90 mt-0.5">
                                अस्थायी (TEMP)
                              </span>
                            </div>
                          ) : (
                            <div className="flex flex-col items-center justify-center">
                              <span className="px-1.5 py-0.5 rounded text-xs font-black bg-blue-950 text-blue-300 border border-blue-500/30 shadow-xs">
                                🪑 {seat?.seatNumber || b.seatId || 'N/A'}
                              </span>
                              <span className="text-[7px] font-bold uppercase text-blue-400/80 mt-0.5">
                                स्थायी (PERM)
                              </span>
                            </div>
                          )}
                        </td>

                        {/* Total Fee */}
                        <td className="py-1.5 sm:py-2 px-2 text-right font-mono font-bold text-slate-300">
                          ₹{totalFee.toLocaleString()}
                        </td>

                        {/* Paid Amount */}
                        <td className="py-1.5 sm:py-2 px-2 text-right font-mono font-bold text-emerald-400">
                          ₹{paidAmt.toLocaleString()}
                        </td>

                        {/* Due Balance (Vibrant Purple) */}
                        <td className="py-1.5 sm:py-2 px-2.5 text-right font-mono">
                          <span className="px-1.5 py-0.5 rounded-md text-[11px] font-black bg-purple-950 text-purple-300 border border-purple-500/40 inline-block shadow-xs">
                            ₹{dueAmt.toLocaleString()}
                          </span>
                        </td>

                        {/* Next Due Date */}
                        <td className="py-1.5 sm:py-2 px-2">
                          <div className={`text-[11px] font-semibold ${isOverdue ? 'text-rose-400 font-black' : 'text-slate-300'}`}>
                            {nextDateStr}
                          </div>
                          {isOverdue && (
                            <span className="text-[8.5px] font-black text-rose-400 uppercase tracking-wide">
                              ⚠️ Overdue
                            </span>
                          )}
                        </td>

                        {/* Notes */}
                        <td className="py-1.5 sm:py-2 px-2 text-slate-400 text-[10.5px] italic max-w-[180px] truncate">
                          {b.installmentNotes || 'No notes added'}
                        </td>

                        {/* Quick Actions */}
                        <td className="py-1.5 sm:py-2 px-2.5 text-center">
                          <div className="flex items-center justify-center gap-1">
                            {dueAmt > 0 && (
                              <button
                                type="button"
                                onClick={() => handleOpenInstallmentModal(b)}
                                className="px-2 py-0.5 rounded-md bg-purple-600 hover:bg-purple-500 text-white font-bold text-[10.5px] flex items-center gap-1 shadow-xs transition-all cursor-pointer"
                                title="Record installment payment"
                              >
                                <Coins className="w-2.5 h-2.5 text-white" />
                                <span>जमा</span>
                              </button>
                            )}

                            {u?.phone && (
                              <a
                                href={getInstallmentWhatsAppUrl(b)}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="p-1.5 rounded-lg bg-emerald-950/50 hover:bg-emerald-600 text-emerald-300 hover:text-white border border-emerald-500/30 transition-all cursor-pointer"
                                title="Send WhatsApp Reminder"
                              >
                                <MessageSquare className="w-3.5 h-3.5" />
                              </a>
                            )}

                            {u?.phone && (
                              <a
                                href={`tel:${u.phone}`}
                                className="p-1.5 rounded-lg bg-blue-950/50 hover:bg-blue-600 text-blue-300 hover:text-white border border-blue-500/30 transition-all cursor-pointer"
                                title="Call Member"
                              >
                                <Phone className="w-3.5 h-3.5" />
                              </a>
                            )}

                            <button
                              type="button"
                              onClick={() => setSelectedBooking(b)}
                              className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition-all cursor-pointer"
                              title="View Receipt"
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>

                      </tr>
                    );
                  })}
                </tbody>
              </table>

              {filteredBookings.length === 0 && (
                <div className="py-12 text-center text-slate-400">
                  <Coins className="w-8 h-8 mx-auto mb-2 text-purple-400 opacity-60" />
                  <p className="text-sm font-bold text-white">कोई किश्त बकाया रिकॉर्ड नहीं मिला (No Installment Records)</p>
                  <p className="text-xs text-slate-500 mt-1">सभी छात्रों की फीस पूर्ण रूप से जमा है या कोई फ़िल्टर सक्रिय है।</p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ------------------------------------------------------------------------- */}
      {/* CASE B: DEDICATED CANCELLED & REFUNDS VIEW (RED THEME)                     */}
      {/* ------------------------------------------------------------------------- */}
      {viewMode === 'CANCELLED' && (
        <div className="space-y-2">
          {/* Cancelled Banner */}
          <div className="p-2 sm:p-2.5 rounded-xl bg-rose-950/40 border border-rose-500/40 text-white flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-rose-600/30 border border-rose-400/40 flex items-center justify-center text-rose-300 shrink-0">
                <Ban className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-xs sm:text-sm font-black uppercase tracking-wide text-rose-200 flex items-center gap-1.5 leading-tight">
                  <span>Cancelled Memberships & Refunds Register (निरस्त व रिफंड)</span>
                  <span className="px-1.5 py-0.2 rounded text-[8.5px] font-black bg-rose-500/20 text-rose-300 border border-rose-500/40">
                    {filteredBookings.length} Cancelled
                  </span>
                </h2>
                <p className="text-[10px] text-rose-300/80 font-medium leading-tight mt-0.5">
                  Audit trail of voided memberships, cancellation reasons, refund amounts, and payment mode deductions.
                </p>
              </div>
            </div>

            <div className="text-right font-mono self-end sm:self-center">
              <span className="text-[8.5px] text-rose-300/70 uppercase block font-sans font-bold">Total Refund Outflow</span>
              <span className="text-sm sm:text-base font-black text-rose-400 leading-none">
                -₹{filteredBookings.reduce((sum, b) => sum + Number(b.refundAmount || 0), 0).toLocaleString()}
              </span>
            </div>
          </div>

          {/* 1. Mobile & Grid Cards View for Cancelled Memberships */}
          <div className={layoutMode === 'TABLE' ? 'hidden' : layoutMode === 'COMPACT_CARDS' ? 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2' : layoutMode === 'CARDS' ? 'grid grid-cols-1 md:grid-cols-2 gap-2.5' : 'space-y-2 md:hidden'}>
            {filteredBookings.slice(0, displayLimit).map((b) => {
              const u = userMap.get(b.userId);
              const seat = seatMap.get(b.seatId);
              const originalPaid = getBookingPaidAmount(b);
              const refundAmt = Number(b.refundAmount || 0);
              const retained = Math.max(0, originalPaid - refundAmt);
              const isTemp = isTemporaryBooking(b);
              const cancelDate = b.cancellationDate ? new Date(b.cancellationDate).toLocaleDateString('en-IN') : 'N/A';

              return (
                <div 
                  key={`m-canc-${b.id}`}
                  className="p-3 rounded-2xl bg-slate-900/95 border border-rose-500/30 text-white shadow-md space-y-2.5 transition-all hover:border-rose-500/60"
                >
                  {/* Top Header: Member Name, Seat, Receipt # */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-black text-sm uppercase text-white truncate max-w-[190px] leading-tight">
                          {u?.name || 'Member Not Found'}
                        </span>
                        {isTemp ? (
                          <span className="text-[7.5px] font-black uppercase px-1.5 py-0.5 rounded bg-amber-950 text-amber-300 border border-amber-500/40">
                            ⚡ Temp
                          </span>
                        ) : (
                          <span className="text-[7.5px] font-black uppercase px-1.5 py-0.5 rounded bg-blue-950 text-blue-300 border border-blue-500/40">
                            🪑 Seat {seat?.seatNumber || b.seatId || 'N/A'}
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-rose-300/80 font-mono mt-0.5 flex items-center gap-2">
                        <span>📞 {u?.phone || 'No phone'}</span>
                        <span className="text-[9px] bg-slate-800 text-slate-300 px-1.5 py-0.2 rounded font-bold">#{b.receiptNo || 'N/A'}</span>
                      </div>
                    </div>

                    {/* Refund Badge */}
                    <div className="text-right shrink-0">
                      <span className="text-[8px] font-black uppercase tracking-wider text-rose-300/70 block">रिफंड (Refund)</span>
                      <span className="text-base font-black font-mono text-rose-400 leading-none">
                        -₹{refundAmt.toLocaleString()}
                      </span>
                    </div>
                  </div>

                  {/* 3-Pillar Financial Breakdown Grid */}
                  <div className="grid grid-cols-3 gap-1.5 p-2 rounded-xl bg-rose-950/25 border border-rose-500/20 text-center font-mono text-xs">
                    <div>
                      <span className="text-[8px] uppercase tracking-wider text-slate-400 block font-sans">Original Paid</span>
                      <span className="font-bold text-slate-400 line-through">₹{originalPaid.toLocaleString()}</span>
                    </div>
                    <div className="border-x border-rose-500/20">
                      <span className="text-[8px] uppercase tracking-wider text-rose-300 block font-sans">Refund Given</span>
                      <span className="font-black text-rose-300">₹{refundAmt.toLocaleString()}</span>
                    </div>
                    <div>
                      <span className="text-[8px] uppercase tracking-wider text-emerald-300 block font-sans">Net Retained</span>
                      <span className="font-black text-emerald-400">₹{retained.toLocaleString()}</span>
                    </div>
                  </div>

                  {/* Reason, Date & Mode */}
                  <div className="space-y-1 text-[10.5px]">
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-slate-400 flex items-center gap-1">
                        <Ban className="w-3 h-3 text-rose-400" />
                        <span>Mode: <strong className="text-white font-mono">{b.refundPaymentMode || 'CASH'}</strong></span>
                      </span>
                      <span className="text-slate-400 font-mono text-[10px]">Date: {cancelDate}</span>
                    </div>
                    {b.cancellationReason && (
                      <p className="text-rose-300/90 text-[10.5px] italic bg-rose-950/40 p-1.5 rounded-lg border border-rose-500/20">
                        "{b.cancellationReason}"
                      </p>
                    )}
                  </div>

                  {/* Action Bar */}
                  <div className="pt-1.5 border-t border-rose-500/15 flex items-center justify-between gap-1.5">
                    <button
                      type="button"
                      onClick={() => setSelectedBooking(b)}
                      className="flex-1 py-1.5 px-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-black text-xs uppercase tracking-wider flex items-center justify-center gap-1 shadow-sm active:scale-95 transition-all cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>रसीद देखें (View Slip)</span>
                    </button>

                    {u?.phone && (
                      <a
                        href={`tel:${u.phone}`}
                        className="p-1.5 rounded-xl bg-blue-950/60 hover:bg-blue-600 text-blue-300 hover:text-white border border-blue-500/40 transition-all active:scale-95 cursor-pointer"
                        title="Call Member"
                      >
                        <Phone className="w-3.5 h-3.5" />
                      </a>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* 2. Desktop Table View for Cancelled Memberships */}
          <div className={`rounded-xl bg-slate-900/95 border border-rose-500/30 overflow-hidden shadow-md ${layoutMode === 'CARDS' || layoutMode === 'COMPACT_CARDS' ? 'hidden' : layoutMode === 'TABLE' ? 'block' : 'hidden md:block'}`}>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-rose-950/60 text-rose-200 text-[10px] font-black uppercase tracking-wider border-b border-rose-500/30">
                    <th className="py-2 px-2.5">Member / Phone</th>
                    <th className="py-2 px-2 text-center">Seat</th>
                    <th className="py-2 px-2 text-right">Original Fee</th>
                    <th className="py-2 px-2.5 text-right text-rose-300">Refund Given</th>
                    <th className="py-2 px-2 text-right">Net Retained</th>
                    <th className="py-2 px-2 text-center">Refund Mode</th>
                    <th className="py-2 px-2">Cancellation Reason</th>
                    <th className="py-2 px-2.5 text-center">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-rose-500/15 text-xs">
                  {filteredBookings.slice(0, displayLimit).map((b) => {
                    const u = userMap.get(b.userId);
                    const seat = seatMap.get(b.seatId);
                    const originalPaid = getBookingPaidAmount(b);
                    const refundAmt = Number(b.refundAmount || 0);
                    const retained = Math.max(0, originalPaid - refundAmt);

                    const isTemp = isTemporaryBooking(b);

                    return (
                      <tr key={b.id} className={`hover:bg-rose-950/20 transition-colors ${isTemp ? 'bg-amber-950/10' : ''}`}>
                        
                        {/* Member */}
                        <td className="py-3 px-3.5">
                          <div className="font-bold text-white uppercase text-xs truncate max-w-[180px]">
                            {u?.name || 'Member Not Found'}
                          </div>
                          <div className="text-[11px] text-rose-300/80 font-mono mt-0.5 flex items-center gap-1.5 flex-wrap">
                            <span>{u?.phone || 'No phone'}</span>
                            <span className="text-[9px] bg-slate-800 text-slate-300 px-1 rounded">#{b.receiptNo || 'N/A'}</span>
                            {isTemp ? (
                              <span className="text-[8px] font-black uppercase px-1.5 py-0.5 rounded bg-amber-950 text-amber-300 border border-amber-500/40">
                                ⚡ Temporary
                              </span>
                            ) : (
                              <span className="text-[8px] font-black uppercase px-1.5 py-0.5 rounded bg-blue-950 text-blue-300 border border-blue-500/40">
                                🪑 Permanent
                              </span>
                            )}
                          </div>
                        </td>

                        {/* Seat / Membership Type */}
                        <td className="py-3 px-3 text-center">
                          {isTemp ? (
                            <div className="flex flex-col items-center justify-center">
                              <span className="px-2 py-0.5 rounded-lg text-[10px] font-black uppercase tracking-wider bg-amber-950/90 text-amber-300 border border-amber-500/50 shadow-sm flex items-center gap-1">
                                <Zap className="w-3 h-3 text-amber-400" />
                                <span>NO SEAT</span>
                              </span>
                              <span className="text-[7.5px] font-bold uppercase text-amber-400/90 mt-0.5">
                                अस्थायी (TEMPORARY)
                              </span>
                            </div>
                          ) : (
                            <div className="flex flex-col items-center justify-center">
                              <span className="px-2 py-0.5 rounded-lg text-xs font-black bg-slate-800 text-slate-300 border border-slate-700">
                                🪑 {seat?.seatNumber || b.seatId || 'N/A'}
                              </span>
                              <span className="text-[7.5px] font-bold uppercase text-slate-400 mt-0.5">
                                स्थायी (PERMANENT)
                              </span>
                            </div>
                          )}
                        </td>

                        {/* Original Paid */}
                        <td className="py-3 px-3 text-right font-mono font-bold text-slate-400 line-through">
                          ₹{originalPaid.toLocaleString()}
                        </td>

                        {/* Refund Amount (High-Contrast Red) */}
                        <td className="py-3 px-3.5 text-right font-mono">
                          <span className="px-2 py-1 rounded-lg text-xs font-black bg-rose-950 text-rose-300 border border-rose-500/40 inline-block shadow-sm">
                            -₹{refundAmt.toLocaleString()}
                          </span>
                        </td>

                        {/* Retained */}
                        <td className="py-3 px-3 text-right font-mono font-bold text-slate-200">
                          ₹{retained.toLocaleString()}
                        </td>

                        {/* Mode */}
                        <td className="py-3 px-3 text-center">
                          <span className="px-2 py-0.5 rounded text-[10px] font-black uppercase bg-slate-800 text-slate-300 border border-slate-700">
                            {b.refundPaymentMode || 'CASH'}
                          </span>
                        </td>

                        {/* Reason */}
                        <td className="py-3 px-3">
                          <div className="p-1.5 rounded-lg bg-rose-950/40 border border-rose-500/20 text-rose-300 text-xs font-medium max-w-[240px]">
                            {b.cancellationReason || 'No reason specified'}
                          </div>
                        </td>

                        {/* Actions */}
                        <td className="py-3 px-3.5 text-center">
                          <div className="flex items-center justify-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setSelectedBooking(b)}
                              className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold flex items-center gap-1 transition-all cursor-pointer"
                              title="Audit Receipt"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              <span>Audit</span>
                            </button>

                            {u?.phone && (
                              <a
                                href={`tel:${u.phone}`}
                                className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition-all cursor-pointer"
                                title="Call Member"
                              >
                                <Phone className="w-3.5 h-3.5" />
                              </a>
                            )}
                          </div>
                        </td>

                      </tr>
                    );
                  })}
                </tbody>
              </table>

              {filteredBookings.length === 0 && (
                <div className="py-12 text-center text-slate-400">
                  <Ban className="w-8 h-8 mx-auto mb-2 text-rose-400 opacity-60" />
                  <p className="text-sm font-bold text-white">कोई निरस्त सदस्यता रिकॉर्ड नहीं मिला (No Cancelled Records)</p>
                  <p className="text-xs text-slate-500 mt-1">कोई सदस्यता रद्द नहीं की गई है या फ़िल्टर सक्रिय है।</p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ------------------------------------------------------------------------- */}
      {/* CASE C: COMPLETE LEDGER TABLE & MOBILE CARDS (FOR "ALL" & "APPROVED")     */}
      {/* ------------------------------------------------------------------------- */}
      {(viewMode === 'ALL' || viewMode === 'APPROVED') && (
        <div className="space-y-2">
          {/* 1. Executive Cards & Compact Grid Views for General Financial Ledger */}
          {layoutMode === 'COMPACT_CARDS' ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
              {filteredBookings.slice(0, displayLimit).map((b, idx) => {
                const u = userMap.get(b.userId);
                const seat = seatMap.get(b.seatId);
                const isCancelled = isCancelledBooking(b);
                const isInst = isInstallmentBooking(b);
                const isTemp = isTemporaryBooking(b);
                const paidAmt = getBookingPaidAmount(b);
                const dueAmt = getBookingDueAmount(b);
                const refundAmt = isCancelled ? Number(b.refundAmount || 0) : 0;
                const netRealized = Math.max(0, paidAmt - refundAmt);
                const kist = getBookingInstallmentBreakdown(b);
                const dateStr = new Date(b.timestamp || b.startDate).toLocaleDateString('en-IN');

                const compactBorder = isCancelled
                  ? 'border-rose-500/40 bg-rose-950/20 hover:border-rose-400'
                  : isInst
                    ? 'border-purple-500/40 bg-purple-950/20 hover:border-purple-400'
                    : isTemp
                      ? 'border-amber-500/40 bg-amber-950/15 hover:border-amber-400'
                      : 'border-slate-800 bg-slate-900/95 hover:border-blue-500/60';

                return (
                  <div
                    key={`c-grid-${b.id}`}
                    onClick={() => setSelectedBooking(b)}
                    className={`p-2.5 rounded-xl border text-white shadow-sm transition-all cursor-pointer flex flex-col justify-between gap-2 ${compactBorder}`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono text-[10px] font-bold text-slate-400 tabular-nums">#{String(idx + 1).padStart(2, '0')}</span>
                          <span className="px-1.5 py-0.2 rounded text-[9.5px] font-black font-mono bg-blue-950 text-blue-300 border border-blue-500/30 tabular-nums">
                            #{b.receiptNo || 'N/A'}
                          </span>
                          <span className={`px-1.5 py-0.2 rounded text-[8.5px] font-black uppercase ${
                            isTemp ? 'bg-amber-950 text-amber-300 border border-amber-500/30' : 'bg-slate-800 text-slate-200 border border-slate-700'
                          }`}>
                            {isTemp ? 'TEMP' : `S-${seat?.seatNumber || b.seatNumber || b.seatId || 'N/A'}`}
                          </span>
                        </div>
                        <p className="font-black text-xs uppercase text-white truncate mt-1">
                          {u?.name || 'Member Not Found'}
                        </p>
                        <p className="text-[10px] text-slate-400 font-mono tabular-nums">
                          {u?.phone || 'No phone'} • {dateStr}
                        </p>
                      </div>

                      <div className="text-right shrink-0 font-mono tabular-nums">
                        <span className={`text-sm font-black block leading-tight ${
                          isCancelled ? 'text-rose-400' : isInst ? 'text-purple-300' : 'text-emerald-400'
                        }`}>
                          ₹{netRealized.toLocaleString()}
                        </span>
                        <span className={`text-[8.5px] font-black uppercase px-1.5 py-0.2 rounded inline-block mt-0.5 ${
                          b.paymentMode === 'CASH' ? 'bg-amber-600 text-white' :
                          b.paymentMode === 'ONLINE' ? 'bg-cyan-600 text-white' : 'bg-indigo-600 text-white'
                        }`}>
                          {b.paymentMode || 'CASH'}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-1 pt-1.5 border-t border-white/5 text-[10px]">
                      {isCancelled ? (
                        <span className="text-rose-300 font-bold tabular-nums">Refund: -₹{refundAmt.toLocaleString()}</span>
                      ) : isInst ? (
                        <span className="text-purple-300 font-bold tabular-nums truncate">
                          Due: ₹{dueAmt.toLocaleString()}{kist.isMulti ? ` (${kist.expression})` : ''}
                        </span>
                      ) : (
                        <span className="text-emerald-400 font-bold">Paid in Full</span>
                      )}

                      <div className="flex items-center gap-1 shrink-0" onClick={e => e.stopPropagation()}>
                        {isInst && dueAmt > 0 && (
                          <button
                            type="button"
                            onClick={() => handleOpenInstallmentModal(b)}
                            className="px-1.5 py-0.5 rounded bg-purple-600 hover:bg-purple-500 text-white font-bold text-[9.5px] cursor-pointer"
                          >
                            जमा
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setSelectedBooking(b)}
                          className="px-1.5 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-[9.5px] cursor-pointer"
                        >
                          रसीद
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
          <div className={layoutMode === 'TABLE' ? 'hidden' : layoutMode === 'CARDS' ? 'grid grid-cols-1 md:grid-cols-2 gap-2.5' : 'space-y-2 md:hidden'}>
            {filteredBookings.slice(0, displayLimit).map((b, idx) => {
              const u = userMap.get(b.userId);
              const seat = seatMap.get(b.seatId);
              const isCancelled = isCancelledBooking(b);
              const isInst = isInstallmentBooking(b);
              const isTemp = isTemporaryBooking(b);
              const totalFee = getBookingTotalFee(b);
              const paidAmt = getBookingPaidAmount(b);
              const dueAmt = getBookingDueAmount(b);
              const cashPart = getBookingCashCollected(b);
              const onlinePart = getBookingOnlineCollected(b);
              const kist = getBookingInstallmentBreakdown(b);
              const refundAmt = isCancelled ? Number(b.refundAmount || 0) : 0;
              const netRealized = Math.max(0, paidAmt - refundAmt);
              const pctPaid = totalFee > 0 ? Math.min(100, Math.round((paidAmt / totalFee) * 100)) : 100;
              const avatarUrl = u?.photoUrl || u?.drivePhotoUrl || '';
              const initials = String(u?.name || 'M').trim().slice(0, 2).toUpperCase();
              const dateStr = new Date(b.timestamp || b.startDate).toLocaleDateString('en-IN');
              const timeStr = new Date(b.transactionTime || b.timestamp || b.startDate).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });

              const cardBorder = isCancelled 
                ? 'border-rose-500/40 bg-rose-950/15 hover:border-rose-500/70' 
                : isInst 
                  ? 'border-purple-500/40 bg-purple-950/15 hover:border-purple-500/70' 
                  : isTemp 
                    ? 'border-amber-500/40 bg-amber-950/15 hover:border-amber-500/70' 
                    : 'border-blue-900/40 bg-slate-900/95 hover:border-blue-500/50';

              return (
                <div 
                  key={`m-ledg-${b.id}`}
                  onClick={() => setSelectedBooking(b)}
                  className={`p-3 rounded-2xl border text-white shadow-md space-y-2.5 transition-all cursor-pointer ${cardBorder}`}
                >
                  {/* Top Bar: Receipt #, Receipt Book, Date & Time, Payment Mode */}
                  <div className="flex items-center justify-between gap-1.5 pb-1.5 border-b border-white/5">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="font-mono text-[10px] text-slate-500 font-bold tabular-nums">#{String(idx + 1).padStart(2, '0')}</span>
                      <span className="px-2 py-0.5 rounded-md text-[10px] font-black font-mono bg-blue-950 text-blue-300 border border-blue-500/30 tabular-nums">
                        #{b.receiptNo || 'N/A'}
                      </span>
                      {b.receiptBookName && (
                        <span className="px-1.5 py-0.5 rounded text-[8.5px] font-bold bg-slate-800 text-slate-300 border border-slate-700 truncate max-w-[100px]">
                          {b.receiptBookName}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 text-[10px] text-slate-400 font-mono shrink-0">
                      <span>{dateStr} {timeStr}</span>
                      <span className={`px-1.5 py-0.2 rounded text-[8.5px] font-black uppercase text-white ${
                        b.paymentMode === 'CASH' ? 'bg-amber-600' :
                        b.paymentMode === 'ONLINE' ? 'bg-cyan-600' : 'bg-indigo-600'
                      }`}>
                        {b.paymentMode || 'CASH'}
                      </span>
                    </div>
                  </div>

                  {/* Member Avatar & Allocation Row */}
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="flex items-start gap-2.5 min-w-0 flex-1">
                      <div className="w-9 h-9 rounded-xl bg-slate-800 border border-slate-700 overflow-hidden flex items-center justify-center shrink-0">
                        {avatarUrl ? (
                          <img src={avatarUrl} alt={u?.name || 'Member'} className="w-full h-full object-cover" />
                        ) : (
                          <span className="text-[11px] font-black text-blue-300">{initials}</span>
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-black text-sm uppercase text-white truncate max-w-[200px] leading-tight">
                            {u?.name || 'Member Not Found'}
                          </span>
                          {isTemp ? (
                            <span className="text-[7.5px] font-black uppercase px-1.5 py-0.5 rounded bg-amber-950 text-amber-300 border border-amber-500/40">
                              ⚡ Temp
                            </span>
                          ) : (
                            <span className="text-[7.5px] font-black uppercase px-1.5 py-0.5 rounded bg-blue-950 text-blue-300 border border-blue-500/40">
                              🪑 Seat {seat?.seatNumber || b.seatNumber || b.seatId || 'N/A'}
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-400 font-mono mt-0.5 flex items-center gap-2 flex-wrap tabular-nums">
                          <span>📞 {u?.phone || 'No phone'}</span>
                          {(cashPart > 0 || onlinePart > 0) && (
                            <span className="text-[9.5px] text-slate-300">
                              {cashPart > 0 ? `💵 ₹${cashPart.toLocaleString()}` : ''}{cashPart > 0 && onlinePart > 0 ? ' + ' : ''}{onlinePart > 0 ? `📲 ₹${onlinePart.toLocaleString()}` : ''}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Net Realized Amount */}
                    <div className="text-right shrink-0 tabular-nums">
                      <span className="text-[8px] font-black uppercase tracking-wider text-slate-400 block font-sans">Net Realized</span>
                      <span className="text-base font-black font-mono text-emerald-400 leading-none">
                        ₹{netRealized.toLocaleString()}
                      </span>
                      {isCancelled && (
                        <span className="block text-[8.5px] font-mono text-rose-400 line-through">
                          Orig: ₹{paidAmt.toLocaleString()}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Installment Progress & Breakdown Strip */}
                  {isInst && !isCancelled && (
                    <div className="p-2 rounded-xl bg-purple-950/35 border border-purple-500/25 space-y-1.5">
                      <div className="flex items-center justify-between text-[10px] font-mono tabular-nums">
                        <span className="text-purple-200 font-bold">
                          {kist.isMulti ? `Kist: ${kist.expression} = ₹${paidAmt.toLocaleString()}` : `Paid: ₹${paidAmt.toLocaleString()}`} / ₹{totalFee.toLocaleString()}
                        </span>
                        <span className="text-purple-300 font-black">{pctPaid}%</span>
                      </div>
                      <div className="w-full h-1.5 rounded-full bg-slate-800 overflow-hidden">
                        <div className="h-full bg-gradient-to-r from-purple-500 to-emerald-400" style={{ width: `${pctPaid}%` }} />
                      </div>
                      {b.nextDueDate && (
                        <div className="text-[9.5px] text-purple-300/90 font-mono">
                          Next Due Date: {b.nextDueDate}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Status & Plan Info */}
                  <div className="flex items-center justify-between gap-1 pt-1 border-t border-white/5 text-[10.5px]">
                    <div>
                      {isCancelled ? (
                        <span className="px-2 py-0.5 rounded-md text-[8.5px] font-black uppercase bg-rose-950 text-rose-300 border border-rose-500/50 shadow-xs inline-flex items-center gap-1 tabular-nums">
                          <Ban className="w-2.5 h-2.5" />
                          <span>Cancelled (-₹{refundAmt})</span>
                        </span>
                      ) : isInst ? (
                        <span className="px-2 py-0.5 rounded-md text-[8.5px] font-black uppercase bg-purple-950 text-purple-300 border border-purple-500/50 shadow-xs inline-flex items-center gap-1 tabular-nums">
                          <Coins className="w-2.5 h-2.5" />
                          <span>Kist Due: ₹{dueAmt}</span>
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded text-[8.5px] font-black uppercase bg-emerald-950 text-emerald-300 border border-emerald-500/40 inline-flex items-center gap-1">
                          <CheckSquare className="w-2.5 h-2.5" />
                          <span>Paid in Full</span>
                        </span>
                      )}
                    </div>

                    {/* Touch Quick Actions */}
                    <div className="flex items-center gap-1" onClick={e => e.stopPropagation()}>
                      {isInst && dueAmt > 0 && (
                        <button
                          type="button"
                          onClick={() => handleOpenInstallmentModal(b)}
                          className="px-2 py-1 rounded-lg bg-purple-600 hover:bg-purple-500 text-white font-black text-[10px] uppercase tracking-wider flex items-center gap-1 cursor-pointer active:scale-95"
                          title="Collect installment"
                        >
                          <Coins className="w-3 h-3 text-white" />
                          <span>जमा</span>
                        </button>
                      )}

                      {u?.phone && (
                        <a
                          href={`tel:${u.phone}`}
                          className="p-1 rounded-lg bg-blue-950/60 hover:bg-blue-600 text-blue-300 hover:text-white border border-blue-500/30 transition-all active:scale-95 cursor-pointer"
                          title="Call"
                        >
                          <Phone className="w-3 h-3" />
                        </a>
                      )}

                      <button
                        type="button"
                        onClick={() => setSelectedBooking(b)}
                        className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white border border-slate-700 font-bold text-[10px] flex items-center gap-1 active:scale-95 transition-all cursor-pointer"
                        title="View Official Receipt"
                      >
                        <Eye className="w-3 h-3" />
                        <span>रसीद</span>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
          )}

          {/* 2. Desktop Table View for General Financial Ledger */}
          <div className={`rounded-2xl bg-slate-900/95 border border-blue-900/30 overflow-hidden shadow-xl ${layoutMode === 'CARDS' || layoutMode === 'COMPACT_CARDS' ? 'hidden' : layoutMode === 'TABLE' ? 'block' : 'hidden md:block'}`}>
            {/* Table Header Bar */}
            <div className="px-3 py-2 bg-slate-950 border-b border-slate-800 flex items-center justify-between text-xs font-semibold">
              <span className="text-slate-300 flex items-center gap-1.5">
                <History className="w-3.5 h-3.5 text-blue-400" />
                <span>General Financial Revenue Ledger</span>
              </span>
              <span className="text-slate-400 font-mono text-[10.5px] tabular-nums">
                Showing {Math.min(displayLimit, filteredBookings.length)} of {filteredBookings.length} Audited Entries
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-950/80 text-blue-300 text-[10px] font-black uppercase tracking-wider border-b border-slate-800">
                  <th className="py-2 px-2 text-center w-10">#</th>
                  <th className="py-2 px-2">Receipt No</th>
                  <th className="py-2 px-2.5">Member & Contact</th>
                  <th className="py-2 px-2 text-center">Seat</th>
                  <th className="py-2 px-2 text-center">Date & Time</th>
                  <th className="py-2 px-2 text-center">Mode</th>
                  <th className="py-2 px-2 text-center">Status / Plan</th>
                  <th className="py-2 px-2.5 text-right">Net Realized</th>
                  <th className="py-2 px-2 text-center">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80 text-xs">
                {filteredBookings.slice(0, displayLimit).map((b, idx) => {
                  const u = userMap.get(b.userId);
                  const seat = seatMap.get(b.seatId);
                  const isCancelled = isCancelledBooking(b);
                  const isInst = isInstallmentBooking(b);
                  const isTemp = isTemporaryBooking(b);
                  const paidAmt = getBookingPaidAmount(b);
                  const dueAmt = getBookingDueAmount(b);
                  const refundAmt = isCancelled ? Number(b.refundAmount || 0) : 0;
                  const dateStr = new Date(b.timestamp || b.startDate).toLocaleDateString('en-IN');
                  const timeStr = new Date(b.transactionTime || b.timestamp || b.startDate).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });

                  return (
                    <tr 
                      key={b.id} 
                      onClick={() => setSelectedBooking(b)}
                      className={`transition-colors cursor-pointer border-l-2 ${
                        isCancelled 
                          ? 'bg-rose-950/15 hover:bg-rose-950/30 border-l-rose-500' 
                          : isInst 
                            ? 'bg-purple-950/15 hover:bg-purple-950/30 border-l-purple-500' 
                            : isTemp
                              ? 'bg-amber-950/15 hover:bg-amber-950/30 border-l-amber-500'
                              : 'hover:bg-blue-600/10 border-l-blue-500/40'
                      }`}
                    >
                      {/* # Index */}
                      <td className="py-1.5 sm:py-2 px-2 text-center font-mono font-bold text-slate-500 text-[11px] tabular-nums">
                        {String(idx + 1).padStart(2, '0')}
                      </td>

                      {/* Receipt No */}
                      <td className="py-1.5 sm:py-2 px-2 font-mono font-bold text-blue-300 text-[11px] tabular-nums">
                        #{b.receiptNo || 'N/A'}
                      </td>

                      {/* Member & Contact */}
                      <td className="py-1.5 sm:py-2 px-2.5">
                        <div className="font-bold text-white uppercase text-xs truncate max-w-[170px] leading-tight">
                          {u?.name || 'Member Not Found'}
                        </div>
                        <div className="text-[10px] text-slate-400 font-mono mt-0.5 flex items-center gap-1 flex-wrap tabular-nums">
                          <span>{u?.phone || 'No phone'}</span>
                          {isTemp ? (
                            <span className="text-[7.5px] font-black uppercase px-1 py-0.2 rounded bg-amber-950 text-amber-300 border border-amber-500/40">
                              ⚡ Temp
                            </span>
                          ) : (
                            <span className="text-[7.5px] font-black uppercase px-1 py-0.2 rounded bg-blue-950 text-blue-300 border border-blue-500/40">
                              🪑 Perm
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Seat / Membership Type */}
                      <td className="py-1.5 sm:py-2 px-2 text-center">
                        {isTemp ? (
                          <div className="flex flex-col items-center justify-center">
                            <span className="px-1.5 py-0.5 rounded-md text-[9px] font-black uppercase tracking-wider bg-amber-950/90 text-amber-300 border border-amber-500/50 shadow-xs flex items-center gap-1">
                              <Zap className="w-2.5 h-2.5 text-amber-400" />
                              <span>NO SEAT</span>
                            </span>
                            <span className="text-[7px] font-bold uppercase text-amber-400/90 mt-0.5">
                              अस्थायी (TEMP)
                            </span>
                          </div>
                        ) : (
                          <div className="flex flex-col items-center justify-center">
                            <span className="px-1.5 py-0.5 rounded text-xs font-black bg-blue-950/80 text-blue-300 border border-blue-500/30">
                              🪑 {seat?.seatNumber || b.seatNumber || b.seatId || 'N/A'}
                            </span>
                            <span className="text-[7px] font-bold uppercase text-blue-400/80 mt-0.5">
                              स्थायी (PERM)
                            </span>
                          </div>
                        )}
                      </td>

                      {/* Date & Time */}
                      <td className="py-1.5 sm:py-2 px-2 text-center font-mono text-[10.5px] text-slate-300 whitespace-nowrap tabular-nums">
                        <span>{dateStr}</span>
                        <span className="text-slate-500 mx-1">|</span>
                        <span className="text-slate-400">{timeStr}</span>
                      </td>

                      {/* Mode */}
                      <td className="py-1.5 sm:py-2 px-2 text-center">
                        <span className={`px-1.5 py-0.5 rounded text-[9.5px] font-black uppercase text-white ${
                          b.paymentMode === 'CASH' ? 'bg-amber-600' :
                          b.paymentMode === 'ONLINE' ? 'bg-cyan-600' :
                          'bg-indigo-600'
                        }`}>
                          {b.paymentMode || 'CASH'}
                        </span>
                      </td>

                      {/* Status / Type */}
                      <td className="py-1.5 sm:py-2 px-2 text-center">
                        {isCancelled ? (
                          <span className="px-1.5 py-0.5 rounded-md text-[9px] font-black uppercase bg-rose-950 text-rose-300 border border-rose-500/50 inline-block shadow-xs tabular-nums">
                            ❌ CANCELLED (-₹{refundAmt})
                          </span>
                        ) : isInst ? (
                          <span className="px-1.5 py-0.5 rounded-md text-[9px] font-black uppercase bg-purple-950 text-purple-300 border border-purple-500/50 inline-block shadow-xs tabular-nums">
                            🟣 KIST DUE: ₹{dueAmt}
                          </span>
                        ) : (
                          <span className="px-1.5 py-0.5 rounded text-[9px] font-black uppercase bg-emerald-950 text-emerald-300 border border-emerald-500/40 inline-block">
                            ✅ PAID IN FULL
                          </span>
                        )}
                      </td>

                      {/* Net Realized Amount */}
                      <td className="py-1.5 sm:py-2 px-2.5 text-right font-mono font-bold tabular-nums">
                        {isCancelled ? (
                          <div>
                            <span className="line-through text-slate-500 text-[9px]">₹{paidAmt.toLocaleString()}</span>
                            <span className="block text-rose-400 font-black text-xs leading-tight">
                              Net: ₹{Math.max(0, paidAmt - refundAmt).toLocaleString()}
                            </span>
                          </div>
                        ) : isInst ? (
                          <div>
                            <span className="text-purple-300 font-black text-xs leading-tight">₹{paidAmt.toLocaleString()}</span>
                            <span className="block text-purple-400/80 text-[9px] font-sans">Due: ₹{dueAmt}</span>
                          </div>
                        ) : (
                          <span className="text-white font-black text-xs">
                            ₹{paidAmt.toLocaleString()}
                          </span>
                        )}
                      </td>

                      {/* Action */}
                      <td className="py-1.5 sm:py-2 px-2 text-center">
                        <div className="flex items-center justify-center gap-1" onClick={e => e.stopPropagation()}>
                          {isInst && dueAmt > 0 && (
                            <button
                              type="button"
                              onClick={() => handleOpenInstallmentModal(b)}
                              className="px-1.5 py-0.5 rounded bg-purple-600 hover:bg-purple-500 text-white font-bold text-[10px] cursor-pointer"
                              title="Collect Installment"
                            >
                              जमा
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setSelectedBooking(b)}
                            className="p-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white cursor-pointer"
                            title="View Receipt"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>

                    </tr>
                  );
                })}
              </tbody>
            </table>

            {filteredBookings.length === 0 && (
              <div className="py-16 text-center text-slate-400">
                <AlertCircle className="w-9 h-9 mx-auto mb-2 text-blue-400 opacity-60" />
                <p className="text-sm font-bold text-white">कोई वित्तीय रिकॉर्ड नहीं मिला (No Ledger Records)</p>
                <p className="text-xs text-slate-500 mt-1">कृपया खोज शब्द या दिनांक सीमा समायोजित करें।</p>
              </div>
            )}
          </div>
        </div>
      </div>
      )}

      {/* Unified Empty State & Pagination Bar (Works across Cards, Compact Grid & Table Views) */}
      {filteredBookings.length === 0 && (viewMode === 'ALL' || viewMode === 'APPROVED') && layoutMode !== 'TABLE' && (
        <div className="py-12 rounded-2xl bg-slate-900/95 border border-slate-800 text-center text-slate-400">
          <AlertCircle className="w-9 h-9 mx-auto mb-2 text-blue-400 opacity-60" />
          <p className="text-sm font-bold text-white">कोई वित्तीय रिकॉर्ड नहीं मिला (No Ledger Records)</p>
          <p className="text-xs text-slate-500 mt-1">कृपया खोज शब्द या दिनांक सीमा समायोजित करें।</p>
        </div>
      )}

      <LoadNextBatchBar
        shownCount={incomeBatch.shownCount}
        totalCount={incomeBatch.totalCount}
        remainingCount={incomeBatch.remainingCount}
        nextBatchSize={incomeBatch.nextBatchSize}
        hasMore={incomeBatch.hasMore}
        isSearchBypassActive={incomeBatch.isSearchBypassActive}
        canCollapse={incomeBatch.canCollapse}
        batchSize={incomeBatch.batchSize}
        itemLabel="ledger records"
        theme={theme}
        isDark={true}
        onLoadNext={incomeBatch.loadNextBatch}
        onCollapse={incomeBatch.resetToInitial}
      />
        </>
      )}

      {/* ========================================================================= */}
      {/* 6. INSTALLMENT COLLECTION MODAL (DIRECT ACTION)                           */}
      {/* ========================================================================= */}
      {payingBooking && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 animate-in fade-in duration-200">
          <div className="w-full max-w-md bg-slate-950 border-2 border-purple-500 rounded-3xl p-5 shadow-2xl text-white space-y-4">
            
            {/* Modal Header */}
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-purple-600/30 border border-purple-400 text-purple-300">
                  <Coins className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-black uppercase text-white">Record Installment (किश्त जमा करें)</h3>
                  <p className="text-[11px] text-purple-300 font-medium">Receipt #{payingBooking.receiptNo || 'N/A'}</p>
                </div>
              </div>
              <button 
                type="button"
                onClick={() => setPayingBooking(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Student & Fee Summary */}
            <div className="p-3.5 rounded-2xl bg-purple-950/40 border border-purple-500/30 text-xs space-y-2">
              <div className="flex justify-between items-center font-bold">
                <span className="text-slate-300">Member:</span>
                <span className="text-white uppercase font-black">{userMap.get(payingBooking.userId)?.name || 'Member'}</span>
              </div>
              <div className="flex justify-between items-center font-bold">
                <span className="text-slate-300">Seat:</span>
                <span className="text-blue-300">{seatMap.get(payingBooking.seatId)?.seatNumber || 'N/A'}</span>
              </div>
              <div className="flex justify-between items-center font-mono">
                <span className="text-slate-300">Total Fee:</span>
                <span className="text-slate-200">₹{getBookingTotalFee(payingBooking).toLocaleString()}</span>
              </div>
              <div className="flex justify-between items-center font-mono">
                <span className="text-slate-300">Already Paid:</span>
                <span className="text-emerald-400 font-bold">₹{getBookingPaidAmount(payingBooking).toLocaleString()}</span>
              </div>
              <div className="pt-2 border-t border-purple-500/30 flex justify-between items-center">
                <span className="text-purple-300 font-black uppercase text-xs">Current Due Balance:</span>
                <span className="text-base font-black font-mono text-purple-300">
                  ₹{getBookingDueAmount(payingBooking).toLocaleString()}
                </span>
              </div>
            </div>

            {/* Payment Inputs */}
            <div className="space-y-3 text-xs">
              <div>
                <label className="block text-[11px] font-bold text-slate-300 uppercase mb-1">
                  Amount to Collect (जमा की जाने वाली राशि) *
                </label>
                <input 
                  type="number"
                  min="1"
                  max={getBookingDueAmount(payingBooking)}
                  value={installmentPayAmount}
                  onChange={e => {
                    const val = Number(e.target.value);
                    setInstallmentPayAmount(val);
                    if (installmentPayMode === 'CASH') setInstallmentCashAmount(val);
                    if (installmentPayMode === 'ONLINE') setInstallmentOnlineAmount(val);
                  }}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-900 border border-purple-500/50 text-white font-mono text-sm font-black focus:border-purple-400 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-300 uppercase mb-1">
                  Payment Mode (भुगतान माध्यम)
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {(['CASH', 'ONLINE', 'SPLIT'] as PaymentMode[]).map(mode => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => {
                        setInstallmentPayMode(mode);
                        if (mode === 'CASH') {
                          setInstallmentCashAmount(installmentPayAmount);
                          setInstallmentOnlineAmount(0);
                        } else if (mode === 'ONLINE') {
                          setInstallmentCashAmount(0);
                          setInstallmentOnlineAmount(installmentPayAmount);
                        }
                      }}
                      className={`py-2 rounded-xl text-xs font-bold uppercase transition-all cursor-pointer ${
                        installmentPayMode === mode
                          ? 'bg-purple-600 text-white font-black shadow-md border border-purple-300'
                          : 'bg-slate-900 text-slate-400 border border-slate-800 hover:bg-slate-800'
                      }`}
                    >
                      {mode}
                    </button>
                  ))}
                </div>
              </div>

              {installmentPayMode === 'SPLIT' && (
                <div className="grid grid-cols-2 gap-2 p-2.5 rounded-xl bg-slate-900 border border-purple-500/30">
                  <div>
                    <label className="text-[10px] text-slate-400 uppercase font-bold block mb-1">Cash Part</label>
                    <input 
                      type="number"
                      value={installmentCashAmount}
                      onChange={e => setInstallmentCashAmount(Number(e.target.value))}
                      className="w-full p-1.5 rounded-lg bg-slate-950 border border-slate-700 text-white text-xs font-mono font-bold"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] text-slate-400 uppercase font-bold block mb-1">Online Part</label>
                    <input 
                      type="number"
                      value={installmentOnlineAmount}
                      onChange={e => setInstallmentOnlineAmount(Number(e.target.value))}
                      className="w-full p-1.5 rounded-lg bg-slate-950 border border-slate-700 text-white text-xs font-mono font-bold"
                    />
                  </div>
                </div>
              )}

              {/* Next Due Date if balance remaining */}
              {Math.max(0, getBookingDueAmount(payingBooking) - installmentPayAmount) > 0 && (
                <div>
                  <label className="block text-[11px] font-bold text-purple-300 uppercase mb-1">
                    Next Due Date (शेष राशि की अगली तारीख)
                  </label>
                  <input 
                    type="date"
                    value={installmentNextDueDate}
                    onChange={e => setInstallmentNextDueDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white text-xs focus:border-purple-400 focus:outline-none"
                  />
                </div>
              )}

              <div>
                <label className="block text-[11px] font-bold text-slate-300 uppercase mb-1">
                  Notes / Remarks (टिप्पणी)
                </label>
                <input 
                  type="text"
                  placeholder="e.g. Student paid cash at front desk"
                  value={installmentNotes}
                  onChange={e => setInstallmentNotes(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white text-xs focus:border-purple-400 focus:outline-none"
                />
              </div>
            </div>

            {/* Modal Actions */}
            <div className="flex items-center gap-2 pt-2">
              <button
                type="button"
                onClick={() => setPayingBooking(null)}
                className="flex-1 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-slate-300 font-bold text-xs cursor-pointer"
              >
                रद्द करें
              </button>
              <button
                type="button"
                disabled={isSubmittingInstallment || installmentPayAmount <= 0}
                onClick={handleConfirmInstallmentPayment}
                className="flex-1 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-black text-xs uppercase tracking-wider flex items-center justify-center gap-1.5 shadow-lg shadow-purple-600/40 cursor-pointer disabled:opacity-50"
              >
                {isSubmittingInstallment ? (
                  <Loader2 className="w-4 h-4 animate-spin text-white" />
                ) : (
                  <Coins className="w-4 h-4 text-white" />
                )}
                <span>जमा दर्ज करें</span>
              </button>
            </div>

          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 7. MASTER RECEIPT MODAL                                                   */}
      {/* ========================================================================= */}
      {selectedBooking && (
        <ReceiptModal
          isOpen={!!selectedBooking}
          onClose={() => setSelectedBooking(null)}
          booking={selectedBooking}
          user={users.find(u => u.id === selectedBooking.userId)!}
          users={users}
          seats={seats}
          appSettings={appSettings}
          theme={theme}
          isGenerating={isGenerating}
          onDownloadJpg={() => handleDownloadJpg(selectedBooking)}
        />
      )}

    </div>
  );
};

export default IncomeDataView;
