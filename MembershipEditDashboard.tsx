
import React, { useState, useEffect, useRef } from 'react';
import { Booking, User, Role, PaymentMode, Seat } from './types';
import { MockDb } from './services/mockDb';
import ReceiptModal from './ReceiptModal';
import { safeHtml2Jpg } from './src/utils/pdfExportHelper';
import { printHtmlElementDirect } from './src/utils/directPrintHelper';
import OfflineQrImg from './src/components/OfflineQrImg';
import { Html5Qrcode } from 'html5-qrcode';
import { findMemberByIdOrPhone, findReceiptByQuery, getHtml5QrcodeClass, startHtml5Camera } from './src/utils/scannerHelper';
import { useIncrementalBatchList } from './src/hooks/useIncrementalBatchList';
import { LoadNextBatchBar } from './src/components/LoadNextBatchBar';
import { 
  Search, 
  Filter, 
  Trash2, 
  Edit3, 
  Download, 
  ChevronRight, 
  Calendar, 
  User as UserIcon, 
  CreditCard, 
  AlertCircle,
  CheckCircle2,
  Clock,
  X,
  Save,
  Loader2,
  ArrowUpDown,
  Eye,
  Scan,
  Lock,
  Shield,
  MessageCircle,
  FileText,
  Zap,
  Ban,
  XCircle,
  UserMinus,
  CheckSquare,
  Square,
  DollarSign,
  RotateCcw,
  FileSpreadsheet,
  SlidersHorizontal,
  Settings2,
  Armchair,
  Building2,
  UserCheck,
  Tag,
  Check,
  Sparkles,
  Sliders,
  Info,
  ChevronDown,
  ChevronUp,
  Coins,
  CalendarClock,
  Banknote,
  LayoutGrid,
  Table2,
  Columns2,
  Image as ImageIcon,
  Phone,
  Printer,
  QrCode
} from 'lucide-react';
import { AppTheme, Badge, AlertDialog, DialogType, Card } from './UI';
import { AppSettings } from './types';
import { exportMultiSheetLedgerExcel, exportCancelledMembershipsExcel, exportFeeInstallmentsExcel } from './src/utils/spreadsheetExportHelper';
import { useFastSearch } from './src/hooks/useFastSearch';
import { SearchSuggestionsPopover } from './src/components/SearchSuggestionsPopover';
import { formatCleanSeatNumber } from './src/utils/seatHelper';
import { convertGoogleDriveUrlToDirect } from './src/utils/studentPhotoHelper';
import { openStudentPhotoLightbox } from './src/components/StudentPhotoLightboxModal';

interface MembershipEditDashboardProps {
  currentUser: User;
  theme: AppTheme;
  appSettings: AppSettings | null;
  setActiveTab: (tab: string) => void;
  setActivationTargetMember: (user: User | null) => void;
  targetEditMember?: User | null;
  onClearTargetEditMember?: () => void;
}

const MembershipEditDashboard: React.FC<MembershipEditDashboardProps> = ({ 
  currentUser, 
  theme, 
  appSettings,
  setActiveTab,
  setActivationTargetMember,
  targetEditMember,
  onClearTargetEditMember
}) => {
  const [bookings, setBookings] = useState<Booking[]>(() =>
    MockDb.getBookings().sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
  );
  const [users, setUsers] = useState<User[]>(() => MockDb.getUsers());
  const [seats, setSeats] = useState<Seat[]>(() => MockDb.getSeats());
  const [loading, setLoading] = useState(false);
  const {
    inputValue: searchQuery,
    debouncedQuery: debouncedSearchQuery,
    isSearching,
    setInputValue: setSearchQuery,
    clearSearch,
    setDirectValue: setDirectSearchQuery
  } = useFastSearch('');
  const [showSuggestions, setShowSuggestions] = useState(false);
  const bookingsTableRef = useRef<HTMLDivElement>(null);

  // User-specific persistent filter preferences
  const initialUserFilters = React.useMemo(() => {
    try {
      const saved = localStorage.getItem(`membership_editor_filters_${currentUser?.id || 'default'}`);
      if (saved) return JSON.parse(saved);
    } catch (e) {
      console.error("Failed to parse saved user filters", e);
    }
    return null;
  }, [currentUser?.id]);

  const [statusFilter, setStatusFilter] = useState<string>(initialUserFilters?.statusFilter || 'ALL');
  const [typeFilter, setTypeFilter] = useState<string>(initialUserFilters?.typeFilter || 'ALL');
  const [seatSequence, setSeatSequence] = useState<'DEFAULT' | 'SEAT_ASC' | 'SEAT_DESC' | 'SEAT_ASSIGNED' | 'NO_SEAT'>(
    initialUserFilters?.seatSequence || 'DEFAULT'
  );
  const [cabinFilter, setCabinFilter] = useState<string>(initialUserFilters?.cabinFilter || 'ALL');
  const [managerFilter, setManagerFilter] = useState<string>(initialUserFilters?.managerFilter || 'ALL');
  const [allocationCategoryFilter, setAllocationCategoryFilter] = useState<'ALL' | 'PERMANENT' | 'TEMPORARY' | 'CUSTOM'>(
    initialUserFilters?.allocationCategoryFilter || 'ALL'
  );
  const [limitSize, setLimitSize] = useState<number>(10);
  const [viewMode, setViewMode] = useState<'TABLE' | 'CARDS' | 'SPLIT_ID' | 'PHOTO'>(
    initialUserFilters?.viewMode || 'TABLE'
  );
  const [splitSelectedBookings, setSplitSelectedBookings] = useState<Record<string, string>>({});
  const [downloadingIdKey, setDownloadingIdKey] = useState<string | null>(null);
  const [showFilterSettingsModal, setShowFilterSettingsModal] = useState<boolean>(false);
  const [userSaveSuccess, setUserSaveSuccess] = useState<string | null>(null);

  // Auto-save user filters on any modification so user's view is always saved per user
  useEffect(() => {
    try {
      const payload = {
        statusFilter,
        typeFilter,
        seatSequence,
        cabinFilter,
        managerFilter,
        allocationCategoryFilter,
        limitSize,
        viewMode,
        savedForUserId: currentUser?.id,
        savedForUserName: currentUser?.name,
        savedAt: new Date().toISOString()
      };
      localStorage.setItem(`membership_editor_filters_${currentUser?.id || 'default'}`, JSON.stringify(payload));
    } catch (e) {
      // ignore
    }
  }, [statusFilter, typeFilter, seatSequence, cabinFilter, managerFilter, allocationCategoryFilter, limitSize, viewMode, currentUser?.id, currentUser?.name]);

  const handleSaveUserPreferences = () => {
    try {
      const payload = {
        statusFilter,
        typeFilter,
        seatSequence,
        cabinFilter,
        managerFilter,
        allocationCategoryFilter,
        limitSize,
        viewMode,
        savedForUserId: currentUser?.id,
        savedForUserName: currentUser?.name,
        savedAt: new Date().toISOString()
      };
      localStorage.setItem(`membership_editor_filters_${currentUser?.id || 'default'}`, JSON.stringify(payload));
      setUserSaveSuccess(`Preferences saved for ${currentUser?.name || 'you'}!`);
      setTimeout(() => setUserSaveSuccess(null), 3000);
    } catch (e) {
      console.error("Save error", e);
    }
  };

  const handleResetUserPreferences = () => {
    setStatusFilter('ALL');
    setTypeFilter('ALL');
    setSeatSequence('DEFAULT');
    setCabinFilter('ALL');
    setManagerFilter('ALL');
    setAllocationCategoryFilter('ALL');
    setLimitSize(10);
    setViewMode('TABLE');
    try {
      localStorage.removeItem(`membership_editor_filters_${currentUser?.id || 'default'}`);
      setUserSaveSuccess(`Reset to default settings`);
      setTimeout(() => setUserSaveSuccess(null), 3000);
    } catch (e) {
      console.error("Reset error", e);
    }
  };

  // Cabins extracted from seats or standard list
  const availableCabins = React.useMemo(() => {
    const set = new Set<string>();
    (seats || []).forEach(s => {
      if (s.cabinId && s.cabinId.trim()) set.add(s.cabinId.trim());
    });
    if (set.size === 0) {
      ['CABIN-A', 'CABIN-B', 'CABIN-C', 'CABIN-D'].forEach(c => set.add(c));
    }
    return Array.from(set).sort();
  }, [seats]);

  // Managers extracted from users / bookings
  const availableManagers = React.useMemo(() => {
    const mgrMap = new Map<string, string>();
    (users || []).forEach(u => {
      if (
        u.role === Role.ADMIN ||
        u.role === Role.OWNER ||
        u.role === Role.MASTER ||
        (u.role as any) === 'MANAGER' ||
        (u.role as any) === 'STAFF'
      ) {
        mgrMap.set(u.id, u.name || u.phone || u.id);
      }
      if (u.parentId) {
        mgrMap.set(u.parentId, u.parentIdname || `Manager (${u.parentId})`);
      }
    });
    (bookings || []).forEach(b => {
      if (b.approvedBy) {
        const found = (users || []).find(u => u.id === b.approvedBy || u.name === b.approvedBy);
        mgrMap.set(b.approvedBy, found?.name || b.approvedBy);
      }
    });
    return Array.from(mgrMap.entries()).map(([id, name]) => ({ id, name }));
  }, [users, bookings]);

  const matchingSuggestions = React.useMemo(() => {
    if (!debouncedSearchQuery.trim()) return [];
    const q = debouncedSearchQuery.toLowerCase().trim();
    const now = new Date();
    const seatHistory = MockDb.getSeatHistory();

    return users
      .filter(u => u.role === Role.USER)
      .map(u => {
        const userBookings = bookings.filter(b => b.userId === u.id && (b.status === 'APPROVED' || b.status === 'EXPIRED'));
        const latest = [...userBookings].sort((a, b) => new Date(b.endDate || b.timestamp || 0).getTime() - new Date(a.endDate || a.timestamp || 0).getTime())[0];
        const isActive = latest && new Date(latest.endDate) > now && latest.status === 'APPROVED';

        // Resolve previous/current seat
        let resolvedSeatNumber: string | null = null;
        let resolvedCabinId: string | null = null;

        const curSeat = (seats || []).find(seat => seat.currentUserId === u.id);
        if (curSeat) {
          resolvedSeatNumber = formatCleanSeatNumber(curSeat.seatNumber, seats);
          resolvedCabinId = curSeat.cabinId || null;
        }

        if (!resolvedSeatNumber && latest?.seatId) {
          const bSeat = (seats || []).find(seat => seat.id === latest.seatId || seat.seatNumber === latest.seatId);
          if (bSeat) {
            resolvedSeatNumber = formatCleanSeatNumber(bSeat.seatNumber, seats);
            resolvedCabinId = bSeat.cabinId || null;
          } else {
            resolvedSeatNumber = formatCleanSeatNumber(latest.seatId, seats);
          }
        }

        if (!resolvedSeatNumber) {
          const userHistory = seatHistory
            .filter(h => h.userId === u.id)
            .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
          if (userHistory.length > 0) {
            const lastH = userHistory[0];
            const hSeat = (seats || []).find(seat => seat.id === lastH.seatId || seat.seatNumber === lastH.seatId || (lastH as any).seatNumber === seat.seatNumber);
            if (hSeat) {
              resolvedSeatNumber = formatCleanSeatNumber(hSeat.seatNumber, seats);
              resolvedCabinId = hSeat.cabinId || null;
            } else if (lastH.seatId || (lastH as any).seatNumber) {
              resolvedSeatNumber = formatCleanSeatNumber(lastH.seatId || (lastH as any).seatNumber, seats);
            }
          }
        }

        return { 
          user: u, 
          latest, 
          isActive,
          seatNumber: resolvedSeatNumber,
          cabinId: resolvedCabinId,
          endDate: latest?.endDate || null
        };
      })
      .filter(item => 
        item.user.name.toLowerCase().includes(q) || 
        String(item.user.phone).includes(q) || 
        (item.seatNumber && String(item.seatNumber).toLowerCase().includes(q)) ||
        (item.user.username && item.user.username.toLowerCase().includes(q)) ||
        (item.user.parentIdname && item.user.parentIdname.toLowerCase().includes(q)) ||
        (item.user.pin && String(item.user.pin).includes(q))
      )
      .slice(0, 10);
  }, [users, bookings, seats, debouncedSearchQuery]);
  
  // Real-time quantum financials summary stats with Cancellation & Refund tracking
  const ledgerStats = React.useMemo(() => {
    let totalCash = 0;
    let totalOnline = 0;
    let totalRefunds = 0;
    let approvedCount = 0;
    let cancelledCount = 0;
    let expiredCount = 0;
    let pendingCount = 0;
    let installmentsDueCount = 0;
    let totalDueAmount = 0;

    bookings.forEach(b => {
      if (b.status === 'APPROVED') {
        approvedCount++;
        const pMode = b.paymentMode || 'CASH';
        if (pMode === 'CASH') {
          totalCash += Number(b.amount) || 0;
        } else if (pMode === 'ONLINE') {
          totalOnline += Number(b.amount) || 0;
        } else if (pMode === 'SPLIT') {
          totalCash += Number(b.cashAmount || 0);
          totalOnline += Number(b.onlineAmount || 0);
        }
      } else if (b.status === 'CANCELLED') {
        cancelledCount++;
        totalRefunds += Number(b.refundAmount || 0);
      } else if (b.status === 'EXPIRED') {
        expiredCount++;
      } else if (b.status === 'PENDING') {
        pendingCount++;
      }

      // Fee Installments Tracking
      if (b.status !== 'CANCELLED' && (b.hasInstallments || (b.dueAmount && b.dueAmount > 0))) {
        if (Number(b.dueAmount || 0) > 0) {
          installmentsDueCount++;
          totalDueAmount += Number(b.dueAmount || 0);
        }
      }
    });

    return {
      totalCash,
      totalOnline,
      totalRefunds,
      totalRevenue: totalCash + totalOnline,
      netRevenue: Math.max(0, (totalCash + totalOnline) - totalRefunds),
      approvedCount,
      cancelledCount,
      expiredCount,
      pendingCount,
      installmentsDueCount,
      totalDueAmount
    };
  }, [bookings]);
  
  // Edit Modal State
  const [editingBooking, setEditingBooking] = useState<Booking | null>(null);
  const [editFormData, setEditFormData] = useState<Partial<Booking>>({});
  const [isSaving, setIsSaving] = useState(false);
  const [showActionsInfoModal, setShowActionsInfoModal] = useState(false);
  const [openActionMenu, setOpenActionMenu] = useState<{ id: string; type: 'MORE' | 'DANGER' } | null>(null);

  // Installment Payment Modal State
  const [payingInstallmentBooking, setPayingInstallmentBooking] = useState<Booking | null>(null);
  const [installmentAmount, setInstallmentAmount] = useState<number>(0);
  const [installmentPaymentMode, setInstallmentPaymentMode] = useState<PaymentMode>('CASH');
  const [installmentCashPortion, setInstallmentCashPortion] = useState<number>(0);
  const [installmentOnlinePortion, setInstallmentOnlinePortion] = useState<number>(0);
  const [installmentNextDueDate, setInstallmentNextDueDate] = useState<string>('');
  const [installmentNotes, setInstallmentNotes] = useState<string>('');
  const [isSubmittingInstallment, setIsSubmittingInstallment] = useState(false);

  // Cancellation Modal State
  const [cancellingBooking, setCancellingBooking] = useState<Booking | null>(null);
  const [cancelData, setCancelData] = useState<{
    presetReason: string;
    customReason: string;
    refundAmount: number;
    refundPaymentMode: PaymentMode;
    vacateSeat: boolean;
    deactivateUser: boolean;
    cancellationNotes: string;
  }>({
    presetReason: 'Left Library / पुस्तकालय छोड़ दिया (Course Complete / Exam Finished)',
    customReason: '',
    refundAmount: 0,
    refundPaymentMode: 'CASH',
    vacateSeat: true,
    deactivateUser: true,
    cancellationNotes: ''
  });
  const [isCancelling, setIsCancelling] = useState(false);

  // Restoration Modal State
  const [restoringBooking, setRestoringBooking] = useState<Booking | null>(null);
  const [restoreData, setRestoreData] = useState<{
    restoreSeat: boolean;
    restorationNotes: string;
  }>({
    restoreSeat: true,
    restorationNotes: 'Restored from Cancelled / Left Library'
  });
  const [isRestoring, setIsRestoring] = useState(false);

  // Receipt Modal State
  const [selectedReceipt, setSelectedReceipt] = useState<Booking | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);

  // Dialog State
  const [dialogConfig, setDialogConfig] = useState<{ isOpen: boolean, type: DialogType, title: string, message: string, onConfirm?: () => void }>({
    isOpen: false,
    type: 'INFO',
    title: '',
    message: ''
  });

  const showDialog = (type: DialogType, title: string, message: string, onConfirm?: () => void) => {
    setDialogConfig({ isOpen: true, type, title, message, onConfirm });
  };

  const closeDialog = () => {
    setDialogConfig(prev => ({ ...prev, isOpen: false }));
  };

  // Scanner State
  const [isScannerOpen, setIsScannerOpen] = useState(false);
  const [isProcessingScan, setIsProcessingScan] = useState(false);
  const [scanMode, setScanMode] = useState<'MEMBER' | 'RECEIPT'>('MEMBER');
  const scannerRef = React.useRef<any>(null);
  const scannerContainerId = "membership-edit-scanner";

  const isLocked = appSettings?.gov?.membershipEditPageLock && currentUser.role === Role.ADMIN;

  useEffect(() => {
    loadData();
    const unsub = MockDb.subscribeToServerUpdate(() => {
      loadData();
    });
    return unsub;
  }, []);

  const loadData = async () => {
    if (isLocked) {
      setLoading(false);
      return;
    }
    try {
      const allBookings = MockDb.getBookings();
      const allUsers = MockDb.getUsers();
      const allSeats = MockDb.getSeats();
      setBookings(allBookings.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()));
      setUsers(allUsers);
      setSeats(allSeats);
    } catch (error) {
      console.error("Failed to load bookings:", error);
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (booking: Booking) => {
    showDialog(
      'CONFIRM',
      'रसीद व सदस्यता हटाएं (Delete Booking & Receipt)',
      `क्या आप रसीद #${booking.receiptNo || booking.id} को स्थायी रूप से हटाना चाहते हैं? यह मैन्युअल बुकिंग्स शीट से हट जाएगी, सीट खाली हो जाएगी और संबंधित सभी किश्तें भी डिलीट हो जाएंगी।`,
      async () => {
        try {
          const success = await MockDb.deleteBooking(booking.id, currentUser.id);
          if (success) {
            setBookings(prev => prev.filter(b => b.id !== booking.id && b.receiptNo !== booking.receiptNo));
            setSeats(prev => prev.map(s => {
              if (
                (booking.seatId && (s.id === booking.seatId || s.seatNumber === booking.seatId)) ||
                (booking.userId && (s.currentUserId === booking.userId || s.seattemporaryuserid === booking.userId))
              ) {
                return {
                  ...s,
                  currentUserId: undefined,
                  seattemporaryuserid: undefined,
                  tempUserName: undefined,
                  temporarytimestamp: '',
                  status: 'ACTIVE' as any
                };
              }
              return s;
            }));
            try {
              const freshSeats = await MockDb.getSeats();
              setSeats(freshSeats);
            } catch (e) {}
            showDialog(
              'SUCCESS', 
              'सफलतापूर्वक हटाया गया (Deleted Successfully)', 
              `रसीद #${booking.receiptNo || booking.id} मैन्युअल बुकिंग्स शीट से हटा दी गई है, सीट खाली हो गई है एवं संबंधित किश्तें भी डिलीट हो गई हैं।`
            );
          } else {
            showDialog('ERROR', 'हटाना विफल (Delete Failed)', 'बुकिंग रिकॉर्ड हटाने में समस्या आई। कृपया पुनः प्रयास करें।');
          }
        } catch (error) {
          showDialog('ERROR', 'Error', 'An error occurred while deleting.');
        }
      }
    );
  };

  const handleEdit = (booking: Booking) => {
    setEditingBooking(booking);
    const totalFee = Number(booking.totalFeeAmount !== undefined ? booking.totalFeeAmount : (booking.amount || 0));
    const isInst = Boolean(booking.hasInstallments || (booking.dueAmount !== undefined && Number(booking.dueAmount) > 0));
    const paid = Number(booking.paidAmount !== undefined ? booking.paidAmount : (isInst ? Math.max(0, totalFee - Number(booking.dueAmount || 0)) : totalFee));
    const due = isInst ? Math.max(0, totalFee - paid) : 0;
    const mode = (booking.paymentMode || 'CASH') as PaymentMode;

    let cash = 0;
    let online = 0;
    if (mode === 'CASH') {
      cash = paid;
      online = 0;
    } else if (mode === 'ONLINE') {
      online = paid;
      cash = 0;
    } else if (mode === 'SPLIT') {
      cash = Number(booking.cashAmount !== undefined ? booking.cashAmount : Math.floor(paid / 2));
      online = Math.max(0, paid - cash);
    }

    setEditFormData({
      ...booking,
      hasInstallments: isInst,
      totalFeeAmount: totalFee,
      amount: totalFee,
      paidAmount: paid,
      dueAmount: due,
      paymentMode: mode,
      cashAmount: cash,
      onlineAmount: online,
      nextDueDate: booking.nextDueDate || '',
      installmentNotes: booking.installmentNotes || '',
      installmentStatus: isInst ? (due === 0 ? 'PAID_IN_FULL' : 'PENDING_DUE') : undefined
    });
  };

  // Auto-open the Edit Modal directly when jumped from Members Registry Ledger
  useEffect(() => {
    if (!targetEditMember) return;
    const freshBookings = MockDb.getBookings().sort(
      (a, b) => new Date(b.timestamp || b.startDate || 0).getTime() - new Date(a.timestamp || a.startDate || 0).getTime()
    );
    setBookings(freshBookings);
    setDirectSearchQuery(targetEditMember.phone || targetEditMember.name || '');

    const memberBookings = freshBookings.filter(
      (b) =>
        b.userId === targetEditMember.id ||
        (targetEditMember.phone && String(b.userId || '').includes(targetEditMember.phone))
    );
    const activeFirst = memberBookings.find((b) => b.status === 'APPROVED') || memberBookings[0];

    if (activeFirst) {
      handleEdit(activeFirst);
    } else {
      showDialog(
        'INFO',
        'No Membership Receipt Yet',
        `${targetEditMember.name} has no membership record to edit yet. Activate their membership now?`,
        () => {
          setActivationTargetMember(targetEditMember);
          setActiveTab('MEMBERSHIP_HUB');
        }
      );
    }
    onClearTargetEditMember?.();
  }, [targetEditMember]);

  const handleOpenInstallmentModal = (booking: Booking) => {
    setPayingInstallmentBooking(booking);
    const totalFee = booking.totalFeeAmount ?? booking.amount;
    const paid = booking.paidAmount !== undefined ? booking.paidAmount : booking.amount;
    const due = booking.dueAmount !== undefined ? booking.dueAmount : Math.max(0, totalFee - paid);
    setInstallmentAmount(due);
    setInstallmentPaymentMode('CASH');
    setInstallmentCashPortion(due);
    setInstallmentOnlinePortion(0);
    setInstallmentNextDueDate('');
    setInstallmentNotes('');
  };

  const handleConfirmInstallmentPayment = async () => {
    if (!payingInstallmentBooking) return;
    const amountToPay = Number(installmentAmount) || 0;
    if (amountToPay <= 0) {
      showDialog('ERROR', 'अमान्य राशि (Invalid Amount)', 'कृपया वैध किश्त राशि दर्ज करें (कम से कम ₹1)।');
      return;
    }

    const currentDue = Number(payingInstallmentBooking.dueAmount !== undefined ? payingInstallmentBooking.dueAmount : Math.max(0, (payingInstallmentBooking.totalFeeAmount || payingInstallmentBooking.amount) - (payingInstallmentBooking.paidAmount || payingInstallmentBooking.amount)));
    if (amountToPay > currentDue) {
      showDialog('ERROR', 'अधिक राशि (Amount Exceeds Due)', `जमा राशि कुल बकाया ₹${currentDue} से अधिक नहीं हो सकती।`);
      return;
    }

    if (installmentPaymentMode === 'SPLIT' && ((Number(installmentCashPortion) || 0) + (Number(installmentOnlinePortion) || 0)) !== amountToPay) {
      showDialog('ERROR', 'विभाजित राशि बेमेल (Split Mismatch)', 'कैश और ऑनलाइन का योग कुल किश्त राशि के बराबर होना चाहिए।');
      return;
    }

    const remainingDueAfter = Math.max(0, currentDue - amountToPay);
    if (remainingDueAfter > 0 && !installmentNextDueDate && !payingInstallmentBooking.nextDueDate) {
      showDialog('ERROR', 'अगली देय तारीख आवश्यक (Due Date Required)', 'चूँकि अभी भी ₹' + remainingDueAfter + ' बकाया रहेगा, कृपया अगली देय तारीख (Next Due Date) दर्ज करें।');
      return;
    }

    setIsSubmittingInstallment(true);
    try {
      const updated = await MockDb.recordInstallmentPayment({
        bookingId: payingInstallmentBooking.id,
        amount: amountToPay,
        paymentMode: installmentPaymentMode,
        cashAmount: installmentPaymentMode === 'SPLIT' ? Number(installmentCashPortion) : (installmentPaymentMode === 'CASH' ? amountToPay : 0),
        onlineAmount: installmentPaymentMode === 'SPLIT' ? Number(installmentOnlinePortion) : (installmentPaymentMode === 'ONLINE' ? amountToPay : 0),
        nextDueDate: remainingDueAfter > 0 ? (installmentNextDueDate || payingInstallmentBooking.nextDueDate) : undefined,
        notes: installmentNotes.trim() || undefined,
        adminId: currentUser.id,
        adminName: currentUser.name
      });

      if (updated) {
        await loadData();
        setPayingInstallmentBooking(null);
        showDialog(
          'SUCCESS',
          'किश्त सफलतापूर्वक जमा (Payment Recorded)',
          `रसीद #${updated.receiptNo || payingInstallmentBooking.receiptNo || 'N/A'}\nजमा राशि: ₹${amountToPay.toLocaleString()}\nशेष बकाया: ₹${Number(updated.dueAmount || 0).toLocaleString()}`
        );
      }
    } catch (e: any) {
      console.error('Installment payment error:', e);
      showDialog('ERROR', 'त्रुटि (Error)', e?.message || 'किश्त दर्ज करने में त्रुटि हुई।');
    } finally {
      setIsSubmittingInstallment(false);
    }
  };

  const handleDeleteInstallment = (bookingId: string, installmentId: string, instAmount: number) => {
    showDialog(
      'CONFIRM',
      'किश्त हटाएं (Delete Installment)',
      `क्या आप यह ₹${instAmount.toLocaleString()} की किश्त हटाना चाहते हैं?\nयह राशि वापस छात्र के बकाया (Due Amount) में जोड़ दी जाएगी।`,
      async () => {
        setIsSubmittingInstallment(true);
        try {
          const updated = await MockDb.deleteInstallmentPayment({
            bookingId,
            installmentId,
            adminId: currentUser.id,
            adminName: currentUser.name
          });
          await loadData();
          setPayingInstallmentBooking(updated);
          const newDue = Number(updated.dueAmount || 0);
          setInstallmentAmount(newDue);
          showDialog('SUCCESS', 'किश्त हटाई गई (Installment Deleted)', `₹${instAmount.toLocaleString()} की किश्त हटा दी गई है। नया बकाया: ₹${newDue.toLocaleString()}`);
        } catch (e: any) {
          showDialog('ERROR', 'हटाने में त्रुटि', e?.message || 'किश्त हटाने में समस्या आई।');
        } finally {
          setIsSubmittingInstallment(false);
        }
      }
    );
  };

  const handleOpenCancelModal = (booking: Booking) => {
    setCancellingBooking(booking);
    setCancelData({
      presetReason: 'Left Library / पुस्तकालय छोड़ दिया (Course Complete / Exam Finished)',
      customReason: '',
      refundAmount: 0,
      refundPaymentMode: (booking.paymentMode === 'ONLINE' ? 'ONLINE' : 'CASH') as PaymentMode,
      vacateSeat: true,
      deactivateUser: true,
      cancellationNotes: ''
    });
  };

  const handleConfirmCancelMembership = async () => {
    if (!cancellingBooking) return;
    
    const finalReason = cancelData.presetReason === 'OTHER' 
      ? (cancelData.customReason.trim() || 'Custom Cancellation') 
      : (cancelData.customReason.trim() ? `${cancelData.presetReason} - ${cancelData.customReason.trim()}` : cancelData.presetReason);

    setIsCancelling(true);
    try {
      const result = await MockDb.cancelMembership({
        bookingId: cancellingBooking.id,
        adminId: currentUser.id,
        adminName: currentUser.name,
        cancellationReason: finalReason,
        refundAmount: Number(cancelData.refundAmount) || 0,
        refundPaymentMode: cancelData.refundPaymentMode,
        vacateSeat: cancelData.vacateSeat,
        deactivateUser: cancelData.deactivateUser,
        cancellationNotes: cancelData.cancellationNotes
      });

      if (result.success) {
        await loadData();
        const cancelledRcpt = cancellingBooking.receiptNo || cancellingBooking.id;
        setCancellingBooking(null);
        showDialog(
          'SUCCESS',
          'सदस्यता निरस्त हो गई (Membership Cancelled)',
          `रसीद #${cancelledRcpt} को सफलतापूर्वक CANCELLED (निरस्त) कर दिया गया है।\n\n` +
          `• स्प्रेडशीट अपडेट: BOOKINGS शीट के 'recieptstatus' कॉलम में 'cancel' दर्ज कर दिया गया है।\n` +
          `• कारण: ${finalReason}\n` +
          (Number(cancelData.refundAmount) > 0 ? `• रिफंड राशि: ₹${cancelData.refundAmount} (${cancelData.refundPaymentMode})\n` : '• कोई रिफंड नहीं (No Refund)\n') +
          (result.seatRetainedForFuture 
            ? `• 🛡️ सीट अपडेट (Seat Preserved): सदस्य की आगामी (Coming Soon) रसीद #${result.upcomingReceiptNo} होने के कारण सीट #${result.retainedSeatNumber} खाली नहीं की गई, आगामी रसीद के लिए सुरक्षित रखी गई है!\n` 
            : (result.vacatedSeatNumber ? `• 🪑 सीट स्थिति: सीट #${result.vacatedSeatNumber} तुरंत खाली (Vacate) कर दी गई है।\n` : '• सीट स्थिति: कोई सीट आवंटित नहीं थी।\n')) +
          `• फाइनेंशियल लेज़र, रसीद लेज़र और सिस्टम ऑडिट में अपडेट दर्ज हो चुका है।`
        );
      } else {
        showDialog('ERROR', 'Cancellation Failed', 'Failed to cancel membership record.');
      }
    } catch (error: any) {
      showDialog('ERROR', 'Cancellation Error', error?.message || 'An error occurred during cancellation.');
    } finally {
      setIsCancelling(false);
    }
  };

  const handleOpenRestoreModal = (booking: Booking) => {
    setRestoringBooking(booking);
    setRestoreData({
      restoreSeat: true,
      restorationNotes: 'सदस्यता पुनः सक्रिय (Reactivated by Admin)'
    });
  };

  const handleConfirmRestoreMembership = async () => {
    if (!restoringBooking) return;
    setIsRestoring(true);
    try {
      const result = await MockDb.restoreMembership({
        bookingId: restoringBooking.id,
        adminId: currentUser.id,
        adminName: currentUser.name,
        restoreSeat: restoreData.restoreSeat,
        restorationNotes: restoreData.restorationNotes
      });

      if (result.success) {
        await loadData();
        const rcpt = restoringBooking.receiptNo || restoringBooking.id;
        const seatInfo = result.seatReassigned 
          ? `• सीट #${formatCleanSeatNumber(result.seatNumberAssigned, seats)} सफलतापूर्वक पुनः आवंटित कर दी गई है।\n` 
          : (restoringBooking.seatId ? `• सीट #${formatCleanSeatNumber(restoringBooking.seatId, seats)} वर्तमान में रिक्त नहीं है या नहीं चुनी गई।\n` : '');
        
        setRestoringBooking(null);
        showDialog(
          'SUCCESS',
          'सदस्यता पुनर्स्थापित हो गई (Membership Restored ✅)',
          `रसीद #${rcpt} को सफलतापूर्वक RESTORED कर सक्रिय कर दिया गया है।\n\n` +
          `• सदस्यता स्थिति: '${result.booking?.status || 'APPROVED'}'\n` +
          `• छात्र खाता सक्रिय (Active) कर दिया गया है।\n` +
          seatInfo +
          `• फाइनेंशियल लेज़र, रसीद रजिस्ट्री और सिस्टम ऑडिट लॉग में प्रविष्टि दर्ज हो चुकी है।`
        );
      } else {
        showDialog('ERROR', 'Restoration Failed', result.message || 'सदस्यता बहाल करने में त्रुटि हुई।');
      }
    } catch (error: any) {
      showDialog('ERROR', 'Restoration Error', error?.message || 'सदस्यता पुनर्स्थापन विफल रहा।');
    } finally {
      setIsRestoring(false);
    }
  };

  const handleExportSpreadsheets = (onlyCancelled: boolean = false) => {
    try {
      if (onlyCancelled) {
        const cancelled = bookings.filter(b => b.status === 'CANCELLED');
        if (cancelled.length === 0) {
          alert("No cancelled memberships found to export.");
          return;
        }
        exportCancelledMembershipsExcel(cancelled, users, seats);
      } else {
        exportMultiSheetLedgerExcel(bookings, users, seats, {
          institutionName: appSettings?.app_name || 'Super 100 Library'
        });
      }
    } catch (e: any) {
      console.error("Spreadsheet export error:", e);
      alert("Spreadsheet export failed: " + (e?.message || 'Unknown error'));
    }
  };

  const handleSaveEdit = async () => {
    if (!editingBooking) return;
    
    // Safety check: If booking is cancelled, strictly preserve CANCELLED status
    if (editingBooking.status === 'CANCELLED') {
      editFormData.status = 'CANCELLED';
      editFormData.recieptstatus = 'cancel';
      editFormData.receiptstatus = 'cancel';
    }

    const totalFee = Number(editFormData.totalFeeAmount || editFormData.amount || 0);
    const hasInst = Boolean(editFormData.hasInstallments);
    const paid = hasInst ? Number(editFormData.paidAmount !== undefined ? editFormData.paidAmount : totalFee) : totalFee;
    const due = hasInst ? Math.max(0, totalFee - paid) : 0;
    const mode = (editFormData.paymentMode || 'CASH') as PaymentMode;
    const cash = mode === 'CASH' ? paid : (mode === 'ONLINE' ? 0 : Number(editFormData.cashAmount || 0));
    const online = mode === 'ONLINE' ? paid : (mode === 'CASH' ? 0 : Number(editFormData.onlineAmount || 0));

    const finalPayload: Booking = {
      ...editingBooking,
      ...editFormData,
      id: editingBooking.id,
      totalFeeAmount: totalFee,
      amount: totalFee,
      paidAmount: paid,
      dueAmount: due,
      hasInstallments: hasInst,
      paymentMode: mode,
      cashAmount: cash,
      onlineAmount: online,
      installmentStatus: hasInst ? (due === 0 ? 'PAID_IN_FULL' : 'PENDING_DUE') : undefined,
      nextDueDate: (hasInst && due > 0) ? (editFormData.nextDueDate || '') : '',
      installmentNotes: hasInst ? (editFormData.installmentNotes || '') : ''
    };

    showDialog(
      'CONFIRM',
      'Confirm Update',
      'Are you sure you want to save these changes?',
      async () => {
        setIsSaving(true);
        try {
          const success = await MockDb.updateBooking(editingBooking.id, finalPayload, currentUser.id);
          if (success) {
            await loadData();
            setEditingBooking(null);
            showDialog(
              'SUCCESS', 
              'Update Successful', 
              `Booking updated successfully.\nReceipt: ${finalPayload.receiptNo || 'N/A'}\nTotal Fee: ₹${totalFee}\nPaid Amount: ₹${paid}${hasInst ? `\nDue Amount: ₹${due}` : ''}\nMode: ${mode}${mode === 'SPLIT' ? ` (Cash: ₹${cash}, Online: ₹${online})` : ''}`
            );
          } else {
            showDialog('ERROR', 'Update Failed', 'Failed to update booking.');
          }
        } catch (error) {
          showDialog('ERROR', 'Error', 'An error occurred while updating.');
        } finally {
          setIsSaving(false);
        }
      }
    );
  };

  const getUserName = (userId: string) => {
    return users.find(u => u.id === userId)?.name || 'Unknown User';
  };

  const getUserPhone = (userId: string) => {
    return users.find(u => u.id === userId)?.phone || 'N/A';
  };

  const groupedData = React.useMemo(() => {
    const seatHistory = MockDb.getSeatHistory();
    const now = new Date();

    const filtered = bookings.filter(b => {
      const user = users.find(u => u.id === b.userId);
      const userName = (user?.name || '').toLowerCase();
      const userPhone = String(user?.phone || '');
      const receiptNo = String(b.receiptNo || '').toLowerCase();
      const cleanSeat = formatCleanSeatNumber(b.seatId, seats).toLowerCase();
      const query = debouncedSearchQuery.toLowerCase().trim();
      
      const matchesSearch = userName.includes(query) || userPhone.toLowerCase().includes(query) || receiptNo.includes(query) || cleanSeat.includes(query) || String(b.seatId || '').toLowerCase().includes(query);
      const matchesStatus = statusFilter === 'ALL' || (statusFilter === 'INSTALLMENTS_DUE' ? (b.status !== 'CANCELLED' && (b.hasInstallments || (b.dueAmount && b.dueAmount > 0)) && Number(b.dueAmount || 0) > 0) : b.status === statusFilter);
      const matchesType = typeFilter === 'ALL' || b.bookingType === typeFilter;
      
      return matchesSearch && matchesStatus && matchesType;
    });

    const groups: { [key: string]: { 
      user: User | undefined; 
      bookings: Booking[];
      seatNumber?: string | null;
      cabinId?: string | null;
      latestEndDate?: string | null;
      isActive?: boolean;
      managerId?: string | null;
      managerName?: string | null;
      isTemporary?: boolean;
      isPermanent?: boolean;
      isCustom?: boolean;
      allocationCategory?: 'PERMANENT' | 'TEMPORARY' | 'CUSTOM';
    } } = {};

    filtered.forEach(b => {
      if (!groups[b.userId]) {
        const u = users.find(u => u.id === b.userId);

        // Resolve seat & end date
        let resolvedSeatNumber: string | null = null;
        let resolvedCabinId: string | null = null;

        const curSeat = (seats || []).find(seat => seat.currentUserId === b.userId);
        if (curSeat) {
          resolvedSeatNumber = formatCleanSeatNumber(curSeat.seatNumber, seats);
          resolvedCabinId = curSeat.cabinId || null;
        }

        if (!resolvedSeatNumber && b.seatId) {
          const bSeat = (seats || []).find(seat => seat.id === b.seatId || seat.seatNumber === b.seatId);
          if (bSeat) {
            resolvedSeatNumber = formatCleanSeatNumber(bSeat.seatNumber, seats);
            resolvedCabinId = bSeat.cabinId || null;
          } else {
            resolvedSeatNumber = formatCleanSeatNumber(b.seatId, seats);
          }
        }

        if (!resolvedSeatNumber) {
          const userHistory = seatHistory
            .filter(h => h.userId === b.userId)
            .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
          if (userHistory.length > 0) {
            const lastH = userHistory[0];
            const hSeat = (seats || []).find(seat => seat.id === lastH.seatId || seat.seatNumber === lastH.seatId || (lastH as any).seatNumber === seat.seatNumber);
            if (hSeat) {
              resolvedSeatNumber = formatCleanSeatNumber(hSeat.seatNumber, seats);
              resolvedCabinId = hSeat.cabinId || null;
            } else if (lastH.seatId || (lastH as any).seatNumber) {
              resolvedSeatNumber = formatCleanSeatNumber(lastH.seatId || (lastH as any).seatNumber, seats);
            }
          }
        }

        groups[b.userId] = {
          user: u,
          bookings: [],
          seatNumber: resolvedSeatNumber,
          cabinId: resolvedCabinId
        };
      }
      groups[b.userId].bookings.push(b);
    });

    Object.values(groups).forEach(group => {
      group.bookings.sort((a, b) => new Date(b.startDate || b.timestamp).getTime() - new Date(a.startDate || a.timestamp).getTime());
      const latestB = group.bookings[0];
      if (latestB) {
        group.latestEndDate = latestB.endDate;
        group.isActive = latestB.status === 'APPROVED' && new Date(latestB.endDate) > now;
        if (!group.seatNumber && latestB.seatId) {
          const bSeat = (seats || []).find(seat => seat.id === latestB.seatId || seat.seatNumber === latestB.seatId);
          group.seatNumber = formatCleanSeatNumber(bSeat?.seatNumber || latestB.seatId, seats);
          group.cabinId = bSeat?.cabinId || null;
        }
      }

      // Compute Manager Information
      const assignedManagerId = group.user?.parentId || latestB?.approvedBy || null;
      const assignedManagerName = group.user?.parentIdname || (users || []).find(u => u.id === assignedManagerId)?.name || assignedManagerId || null;
      group.managerId = assignedManagerId;
      group.managerName = assignedManagerName;

      // Compute Allocation Category (Temporary / Permanent / Custom)
      const isTemporary = 
        group.bookings.some(b => b.bookingType === 'TEMPORARY' || b.memberstypetp === 'TEMPORARY') ||
        (seats || []).some(s => s.seattemporaryuserid === group.user?.id);

      const isCustom = 
        group.bookings.some(b => 
          b.bookingType === 'SWAP' || 
          b.bookingType === 'FUTURE' || 
          (b as any).bookingType === 'CUSTOM' ||
          b.memberstypetp === ('CUSTOM' as any) ||
          (b as any).isCustom ||
          (b.slotName && b.slotName.toLowerCase().includes('custom'))
        );

      const isPermanent = 
        !isTemporary && !isCustom && (
          group.bookings.some(b => b.memberstypetp === 'PERMANENT' || b.bookingType === 'NEW' || b.bookingType === 'RENEWAL') ||
          Boolean(group.seatNumber)
        );

      group.isTemporary = isTemporary;
      group.isCustom = isCustom;
      group.isPermanent = isPermanent;
      group.allocationCategory = isTemporary ? 'TEMPORARY' : isCustom ? 'CUSTOM' : 'PERMANENT';
    });

    // Apply Cabin, Manager, and Allocation Category filters
    const filteredGroups = Object.values(groups).filter(group => {
      // Cabin Filter
      if (cabinFilter !== 'ALL') {
        if (cabinFilter === 'NO_CABIN') {
          if (group.cabinId) return false;
        } else {
          if (group.cabinId !== cabinFilter) return false;
        }
      }

      // Manager Filter
      if (managerFilter !== 'ALL') {
        const matchesMgr = 
          group.managerId === managerFilter ||
          group.managerName === managerFilter ||
          group.user?.parentId === managerFilter ||
          group.user?.parentIdname === managerFilter ||
          group.bookings.some(b => b.approvedBy === managerFilter);
        if (!matchesMgr) return false;
      }

      // Allocation Category Filter (Permanent / Temporary / Custom)
      if (allocationCategoryFilter !== 'ALL') {
        if (allocationCategoryFilter === 'PERMANENT' && !group.isPermanent) return false;
        if (allocationCategoryFilter === 'TEMPORARY' && !group.isTemporary) return false;
        if (allocationCategoryFilter === 'CUSTOM' && !group.isCustom) return false;
      }

      // Seat Sequence Filter Scope
      if (seatSequence === 'SEAT_ASSIGNED' && !group.seatNumber) return false;
      if (seatSequence === 'NO_SEAT' && group.seatNumber) return false;

      return true;
    });

    // Helper for natural numeric sorting of seat numbers (e.g. 1, 2, 10, A-1, A-2, B-3)
    const parseSeatNumber = (seatStr?: string | null): { prefix: string; num: number; hasSeat: boolean } => {
      const clean = formatCleanSeatNumber(seatStr, seats);
      if (!clean) return { prefix: 'zzz', num: 999999, hasSeat: false };
      const match = clean.match(/^([a-zA-Z\s\-_#]*?)(\d+)/);
      if (match) {
        return {
          prefix: match[1].toLowerCase(),
          num: parseInt(match[2], 10),
          hasSeat: true
        };
      }
      return { prefix: clean.toLowerCase(), num: 999999, hasSeat: true };
    };

    return filteredGroups.sort((a, b) => {
      if (seatSequence === 'SEAT_ASC') {
        const pA = parseSeatNumber(a.seatNumber);
        const pB = parseSeatNumber(b.seatNumber);
        if (!pA.hasSeat && pB.hasSeat) return 1;
        if (pA.hasSeat && !pB.hasSeat) return -1;
        if (pA.prefix !== pB.prefix) return pA.prefix.localeCompare(pB.prefix);
        if (pA.num !== pB.num) return pA.num - pB.num;
        return (a.user?.name || '').localeCompare(b.user?.name || '');
      } else if (seatSequence === 'SEAT_DESC') {
        const pA = parseSeatNumber(a.seatNumber);
        const pB = parseSeatNumber(b.seatNumber);
        if (!pA.hasSeat && pB.hasSeat) return 1;
        if (pA.hasSeat && !pB.hasSeat) return -1;
        if (pA.prefix !== pB.prefix) return pB.prefix.localeCompare(pA.prefix);
        if (pA.num !== pB.num) return pB.num - pA.num;
        return (a.user?.name || '').localeCompare(b.user?.name || '');
      } else {
        // DEFAULT: Latest booking date
        const latestA = a.bookings[0] ? new Date(a.bookings[0].startDate || a.bookings[0].timestamp).getTime() : 0;
        const latestB = b.bookings[0] ? new Date(b.bookings[0].startDate || b.bookings[0].timestamp).getTime() : 0;
        return latestB - latestA;
      }
    });
  }, [bookings, users, seats, debouncedSearchQuery, statusFilter, typeFilter, cabinFilter, managerFilter, allocationCategoryFilter, seatSequence]);

  const effectiveBatchStep = limitSize >= 999999 ? 10 : Math.min(Math.max(10, limitSize), 10);
  const editBatch = useIncrementalBatchList(groupedData, {
    batchSize: effectiveBatchStep,
    searchQuery: searchQuery || debouncedSearchQuery,
    resetKey: `${statusFilter}|${typeFilter}|${seatSequence}|${cabinFilter}|${managerFilter}|${allocationCategoryFilter}|${viewMode}|${limitSize}`
  });
  const visibleLimitSize = editBatch.shownCount;

  if (isLocked) {
    return (
      <div className="flex items-center justify-center py-20 animate-in fade-in zoom-in-95">
        <Card theme={theme} className="w-full max-w-lg p-12 text-center space-y-8 rounded-[60px] border-t-8 border-t-red-600 shadow-2xl bg-white dark:bg-neutral-900 relative overflow-hidden">
          <div className="absolute top-0 right-0 p-12 opacity-5 rotate-12">
            <Shield className="w-64 h-64" />
          </div>
          
          <div className="w-24 h-24 bg-red-600 text-white rounded-[40px] flex items-center justify-center mx-auto shadow-2xl animate-bounce">
            <Lock className="w-12 h-12" />
          </div>
          
          <div className="space-y-4 relative z-10">
            <h3 className="text-4xl font-black uppercase tracking-tighter text-red-600">Interface Locked</h3>
            <p className="text-[10px] font-black opacity-40 uppercase tracking-[0.4em]">Governance Protocol Active</p>
            
            <div className="h-px w-20 bg-red-600/20 mx-auto my-6" />
            
            <p className="text-sm font-bold text-gray-600 dark:text-gray-400 leading-relaxed max-w-xs mx-auto">
              This module is currently restricted by the Master Governance Panel. 
              Administrative modifications are suspended.
            </p>
          </div>

          <div className="pt-6 relative z-10">
            <Badge status="URGENT" />
          </div>
        </Card>
      </div>
    );
  }

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'APPROVED': return 'text-emerald-500 bg-emerald-500/10 border border-emerald-500/20';
      case 'CANCELLED': return 'text-rose-600 bg-rose-500/15 border border-rose-500/30';
      case 'EXPIRED': return 'text-rose-500 bg-rose-500/10 border border-rose-500/20';
      case 'PENDING': return 'text-amber-500 bg-amber-500/10 border border-amber-500/20';
      case 'COMING_SOON': return 'text-blue-500 bg-blue-500/10 border border-blue-500/20';
      default: return 'text-gray-500 bg-gray-500/10 border border-gray-500/20';
    }
  };

  const isLuxury = theme === 'LUXURY';
  const isRoyal = theme === 'ROYAL';

  const cardBg = isLuxury ? 'bg-[#121212] border-amber-500/30 text-neutral-100' : isRoyal ? 'bg-[#0f172a] border-indigo-500/30 text-slate-100' : 'bg-white border-slate-200 text-slate-900 shadow-sm';
  const textColor = isLuxury ? 'text-neutral-100' : isRoyal ? 'text-slate-100' : 'text-slate-900';
  const subTextColor = isLuxury ? 'text-amber-400 font-bold' : isRoyal ? 'text-indigo-400 font-bold' : 'text-slate-600 font-bold';
  const inputBg = isLuxury ? 'bg-neutral-900 border-neutral-700 text-neutral-100 placeholder:text-neutral-500' : isRoyal ? 'bg-slate-900 border-slate-700 text-slate-100 placeholder:text-slate-400' : 'bg-slate-50 border-slate-300 text-slate-900 placeholder:text-slate-400';

  const hasCustomFilters = 
    statusFilter !== 'ALL' || 
    typeFilter !== 'ALL' || 
    seatSequence !== 'DEFAULT' || 
    cabinFilter !== 'ALL' || 
    managerFilter !== 'ALL' || 
    allocationCategoryFilter !== 'ALL' ||
    limitSize !== 10;

  const handleViewReceipt = (booking: Booking) => {
    setSelectedReceipt(booking);
  };

  const handleDownloadJpg = async () => {
    const element = document.getElementById('receipt-printable-area');
    if (!element) {
      alert("Please open the receipt view first by clicking the view icon.");
      return;
    }
    
    setIsGenerating(true);
    try {
      await safeHtml2Jpg(element, {
        filename: `Receipt_${selectedReceipt?.receiptNo || 'Sync'}.jpg`,
        scale: 2,
        quality: 0.92,
        backgroundColor: '#ffffff'
      });
    } catch (err) {
      console.error("JPG Download Error:", err);
      alert("JPG generation failed.");
    } finally {
      setIsGenerating(false);
    }
  };

  // Fast direct JPG download from table row (without requiring to open receipt modal first)
  const handleDirectJpgDownload = async (booking: Booking, _member: User) => {
    setSelectedReceipt(booking);
    setIsGenerating(true);
    
    requestAnimationFrame(async () => {
      const element = document.getElementById('receipt-printable-area');
      if (!element) {
        setIsGenerating(false);
        return;
      }
      try {
        await safeHtml2Jpg(element, {
          filename: `Receipt_${booking.receiptNo || booking.id}.jpg`,
          scale: 2,
          quality: 0.92,
          backgroundColor: '#ffffff'
        });
      } catch (err) {
        console.error("Direct download failed", err);
      } finally {
        setSelectedReceipt(null);
        setIsGenerating(false);
      }
    });
  };

  const handleWhatsAppShare = (booking: Booking, member: User) => {
    if (!member) return;
    const msg = `🚀 *MEMBERSHIP RECEIPT: ${appSettings?.app_name || 'Super 100'}* 🧠\n\nHello *${member.name.toUpperCase()}*,\nHere are your registered membership details:\n\n👤 *MEMBER DETAILS:*\n• Name: *${member.name}*\n• System ID/Phone: *${member.phone}*\n• Code/PIN: *${member.pin || 'N/A'}*\n• Username: *${member.username || 'N/A'}*\n\n🔥 *MEMBERSHIP SUBSCRIPTION:*\n• Seat Assigned: *Seat ${formatCleanSeatNumber(booking.seatId, seats) || 'N/A'}*\n• Duration: *${booking.durationMonths ? booking.durationMonths + ' Month(s)' : 'Custom'}*\n• Validity Horizon: *${new Date(booking.startDate).toLocaleDateString()}* to *${new Date(booking.endDate).toLocaleDateString()}*\n\n💸 *FINANCIAL LEDGER:*\n• Receipt Sl. No: *#${booking.receiptNo || 'N/A'}*\n• Paid Amount: *₹${booking.amount.toLocaleString()}*\n• Payment Mode: *${booking.paymentMode || 'CASH'}*\n• Approved By: *Authorized Registry Admin*\n\nThank you for choosing *${appSettings?.app_name || 'Super 100'}*! Let's build consistency.\n\n🔗 *ACCESS PORTAL:*\n${appSettings?.Sharelink || 'https://super100-library.matrix'}`;
    const cleanPhone = String(member.phone).replace(/\D/g, '');
    const finalPhone = cleanPhone.length === 10 ? '91' + cleanPhone : cleanPhone;
    window.open(`https://wa.me/${finalPhone}?text=${encodeURIComponent(msg)}`, '_blank');
  };

  const getDaysRemainingHtml = (endDateStr: string) => {
    const end = new Date(endDateStr);
    const now = new Date();
    end.setHours(0,0,0,0);
    now.setHours(0,0,0,0);
    const diff = end.getTime() - now.getTime();
    const days = Math.ceil(diff / (1000 * 60 * 60 * 24));
    if (days < 0) {
      return <span className="text-[9px] font-black uppercase text-rose-500 bg-rose-500/10 px-1.5 py-0.5 rounded tracking-wider">Expired</span>;
    } else if (days === 0) {
      return <span className="text-[9px] font-black uppercase text-amber-500 bg-amber-500/10 px-1.5 py-0.5 rounded animate-pulse tracking-wider">Expires Today</span>;
    } else if (days <= 5) {
      return <span className="text-[9px] font-black uppercase text-amber-500 bg-amber-500/10 px-1.5 py-0.5 rounded tracking-wider">{days} Days Left</span>;
    } else {
      return <span className="text-[9px] font-black uppercase text-emerald-500 bg-emerald-500/10 px-1.5 py-0.5 rounded tracking-wider">{days} Days Left</span>;
    }
  };

  const handleOpenActivation = (user: User) => {
    setActivationTargetMember(user);
    setActiveTab('MEMBERSHIP_HUB');
  };

  const handleExportSplitIdCard = async (elementId: string, memberName: string, format: 'JPG' | 'PRINT') => {
    if (format === 'PRINT') {
      printHtmlElementDirect(elementId, {
        title: `S100_ID_${memberName}`,
        format: 'A4',
        extraCss: `
          @page { size: A4 portrait; margin: 10mm; }
          .print-content-host { padding-top: 8mm; justify-content: center; }
          #${elementId} { max-width: 105mm !important; break-inside: avoid !important; page-break-inside: avoid !important; }
        `
      });
      return;
    }
    const el = document.getElementById(elementId);
    if (!el) return;
    const safeName = (memberName || 'Member').replace(/[^a-zA-Z0-9_-]/g, '_');
    const key = `${elementId}_JPG`;
    setDownloadingIdKey(key);
    try {
      await safeHtml2Jpg(el, {
        filename: `S100_ID_${safeName}.jpg`,
        scale: 3,
        quality: 0.95,
        backgroundColor: '#0b1120'
      });
    } catch (e: any) {
      showDialog('ERROR', 'ID Export Failed', e?.message || 'Could not export Split ID Card.');
    } finally {
      setDownloadingIdKey(null);
    }
  };

  const startScanner = async () => {
    setIsScannerOpen(true);
    setIsProcessingScan(false);
    
    setTimeout(async () => {
      try {
        const Html5QrcodeClass = getHtml5QrcodeClass();
        if (scannerRef.current) {
          try {
            if (scannerRef.current.isScanning) await scannerRef.current.stop();
            await scannerRef.current.clear();
          } catch {}
        }
        const scanner = new Html5QrcodeClass(scannerContainerId);
        scannerRef.current = scanner;

        await startHtml5Camera(scanner, (decodedText: string) => {
          handleSuccessfulScan(decodedText);
        });
      } catch (err: any) {
        console.error("Scanner start error:", err);
        setIsScannerOpen(false);
      }
    }, 300);
  };

  const stopScanner = async () => {
    if (scannerRef.current) {
      try {
        if (scannerRef.current.isScanning) await scannerRef.current.stop();
        await scannerRef.current.clear();
      } catch (err) {
        console.error("Scanner stop error:", err);
      }
      scannerRef.current = null;
    }
    setIsScannerOpen(false);
  };

  const handleSuccessfulScan = (decodedText: string) => {
    if (isProcessingScan) return;
    setIsProcessingScan(true);

    // 1. Try finding Member by ID or Phone Number or Name or Receipt
    const user = findMemberByIdOrPhone(decodedText, users, bookings);
    if (user) {
      setSearchQuery(user.phone || user.name); // Search by phone or name to show their record directly
      stopScanner();
      return;
    }

    // 2. Try finding Receipt by Receipt Number or Booking ID
    const receipt = findReceiptByQuery(decodedText, bookings, users);
    if (receipt) {
      setSearchQuery(String(receipt.receiptNo || receipt.id));
      stopScanner();
      return;
    }

    alert(`Scanned details ("${decodedText}") registry me nahi mile. Kripya valid Member ID ya Mobile Number check karein.`);
    setIsProcessingScan(false);
  };

  return (
    <div className={`w-full min-w-0 max-w-full overflow-x-hidden p-1.5 sm:p-2.5 md:p-3.5 min-h-screen ${isLuxury ? 'bg-black' : isRoyal ? 'bg-slate-950' : 'bg-gray-50'}`}>
      {selectedReceipt && (
        <ReceiptModal
          isOpen={!!selectedReceipt}
          onClose={() => setSelectedReceipt(null)}
          booking={selectedReceipt}
          user={users.find(u => u.id === selectedReceipt.userId)!}
          users={users}
          seats={seats}
          appSettings={appSettings}
          theme={theme}
          isGenerating={isGenerating}
          onDownloadJpg={handleDownloadJpg}
          canCancel={!(appSettings?.gov?.membershipEditPageLock && currentUser.role === Role.ADMIN)}
          onCancelReceipt={(bk) => {
            setSelectedReceipt(null);
            handleOpenCancelModal(bk);
          }}
          canDelete={!(appSettings?.gov?.membershipEditPageLock && currentUser.role === Role.ADMIN)}
          onDeleteReceipt={(bk) => {
            setSelectedReceipt(null);
            handleDelete(bk);
          }}
        />
      )}


      {/* Professional Financials & Membership Overview Header Stats */}
      <div className="grid grid-cols-4 gap-1.5 sm:gap-2 mb-2.5">
        <div className={`p-1.5 sm:p-2 rounded-lg border ${cardBg} relative overflow-hidden flex flex-col justify-between shadow-sm`}>
          <div className="flex items-center justify-between gap-1">
            <span className={`text-[7.5px] sm:text-[8.5px] md:text-[9px] font-black uppercase tracking-wider truncate ${subTextColor}`}>Active</span>
            <div className="p-1 rounded bg-emerald-500/10 text-emerald-500 shrink-0">
              <CheckCircle2 className="w-3 h-3" />
            </div>
          </div>
          <div className="mt-0.5 sm:mt-1">
            <p className={`text-sm sm:text-base md:text-lg font-black leading-tight ${textColor}`}>{ledgerStats.approvedCount}</p>
            <p className="text-[7.5px] sm:text-[8.5px] text-emerald-500 font-bold truncate">Active Members</p>
          </div>
        </div>

        <div className={`p-1.5 sm:p-2 rounded-lg border ${cardBg} relative overflow-hidden flex flex-col justify-between shadow-sm`}>
          <div className="flex items-center justify-between gap-1">
            <span className={`text-[7.5px] sm:text-[8.5px] md:text-[9px] font-black uppercase tracking-wider truncate ${subTextColor}`}>Cancelled</span>
            <div className="p-1 rounded bg-rose-500/10 text-rose-500 shrink-0">
              <Ban className="w-3 h-3" />
            </div>
          </div>
          <div className="mt-0.5 sm:mt-1">
            <p className={`text-sm sm:text-base md:text-lg font-black leading-tight text-rose-500`}>{ledgerStats.cancelledCount}</p>
            <p className="text-[7.5px] sm:text-[8.5px] text-rose-400 font-bold truncate">Left Library (रद्द)</p>
          </div>
        </div>

        <div className={`p-1.5 sm:p-2 rounded-lg border ${cardBg} relative overflow-hidden flex flex-col justify-between shadow-sm`}>
          <div className="flex items-center justify-between gap-1">
            <span className={`text-[7.5px] sm:text-[8.5px] md:text-[9px] font-black uppercase tracking-wider truncate ${subTextColor}`}>Refunds</span>
            <div className="p-1 rounded bg-amber-500/10 text-amber-500 shrink-0">
              <DollarSign className="w-3 h-3" />
            </div>
          </div>
          <div className="mt-0.5 sm:mt-1">
            <p className={`text-sm sm:text-base md:text-lg font-black leading-tight text-amber-500`}>₹{ledgerStats.totalRefunds.toLocaleString()}</p>
            <p className="text-[7.5px] sm:text-[8.5px] text-amber-400 font-bold truncate">Returned Funds</p>
          </div>
        </div>

        <div className={`p-1.5 sm:p-2 rounded-lg border ${cardBg} relative overflow-hidden flex flex-col justify-between shadow-sm`}>
          <div className="flex items-center justify-between gap-1">
            <span className={`text-[7.5px] sm:text-[8.5px] md:text-[9px] font-black uppercase tracking-wider truncate ${subTextColor}`}>Net Revenue</span>
            <div className="p-1 rounded bg-brand-500/10 text-brand-500 shrink-0">
              <CreditCard className="w-3 h-3" />
            </div>
          </div>
          <div className="mt-0.5 sm:mt-1">
            <p className={`text-sm sm:text-base md:text-lg font-black leading-tight ${textColor}`}>₹{ledgerStats.netRevenue.toLocaleString()}</p>
            <p className="text-[7.5px] sm:text-[8.5px] text-zinc-400 font-bold truncate">Tot: ₹{ledgerStats.totalRevenue.toLocaleString()}</p>
          </div>
        </div>
      </div>

      {/* Header Controls */}
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-2 mb-3.5">
        <div className="flex items-center gap-1.5 flex-wrap">
          <button 
            onClick={() => setStatusFilter('ALL')}
            className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all ${statusFilter === 'ALL' ? 'bg-brand-600 text-white shadow-sm' : 'bg-white/5 border border-white/10 text-gray-400 hover:text-white'}`}
          >
            All ({bookings.length})
          </button>
          <button 
            onClick={() => setStatusFilter('APPROVED')}
            className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all ${statusFilter === 'APPROVED' ? 'bg-emerald-600 text-white shadow-sm' : 'bg-emerald-500/10 text-emerald-500 border border-emerald-500/20 hover:bg-emerald-600 hover:text-white'}`}
          >
            Active ({ledgerStats.approvedCount})
          </button>
          <button 
            onClick={() => setStatusFilter('INSTALLMENTS_DUE')}
            className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all flex items-center gap-1 ${statusFilter === 'INSTALLMENTS_DUE' ? 'bg-amber-600 text-white shadow-sm' : 'bg-amber-500/10 text-amber-500 border border-amber-500/20 hover:bg-amber-600 hover:text-white'}`}
          >
            <Coins className="w-3.5 h-3.5" />
            <span>किश्त बकाया ({ledgerStats.installmentsDueCount})</span>
          </button>
          <button 
            onClick={() => setStatusFilter('CANCELLED')}
            className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all ${statusFilter === 'CANCELLED' ? 'bg-rose-600 text-white shadow-sm' : 'bg-rose-500/10 text-rose-500 border border-rose-500/20 hover:bg-rose-600 hover:text-white'}`}
          >
            Cancelled ❌ ({ledgerStats.cancelledCount})
          </button>
        </div>

        <div className="flex flex-wrap gap-1.5 w-full lg:w-auto justify-end">
          <button 
            onClick={() => exportFeeInstallmentsExcel(bookings, users, seats)}
            className={`flex-1 sm:flex-none justify-center flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-bold text-xs transition-all ${isLuxury ? 'bg-amber-600/20 text-amber-400 border border-amber-500/30' : 'bg-amber-50 text-amber-800 border border-amber-300 hover:bg-amber-100'} shadow-sm`}
            title="Export dedicated Fee Installments Excel Sheet"
          >
            <Coins className="w-3.5 h-3.5 shrink-0 text-amber-600" />
            <span>किश्त एक्सेल ({ledgerStats.installmentsDueCount})</span>
          </button>
          <button 
            onClick={() => handleExportSpreadsheets(false)}
            className={`flex-1 sm:flex-none justify-center flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-bold text-xs transition-all ${isLuxury ? 'bg-emerald-600/20 text-emerald-400 border border-emerald-500/30' : 'bg-emerald-50 text-emerald-700 border border-emerald-300 hover:bg-emerald-100'} shadow-sm`}
            title="Export full multi-sheet spreadsheet workbook with Active, Cancelled, and Summary sheets"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 shrink-0 text-emerald-600" />
            <span>Master Excel (.xlsx)</span>
          </button>
          <button 
            onClick={() => handleExportSpreadsheets(true)}
            className={`flex-1 sm:flex-none justify-center flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-bold text-xs transition-all ${isLuxury ? 'bg-rose-600/20 text-rose-400 border border-rose-500/30' : 'bg-rose-50 text-rose-700 border border-rose-300 hover:bg-rose-100'} shadow-sm`}
            title="Export dedicated Cancelled Memberships spreadsheet"
          >
            <Ban className="w-3.5 h-3.5 shrink-0 text-rose-600" />
            <span>Cancelled Sheet ({ledgerStats.cancelledCount})</span>
          </button>
          <button 
            onClick={() => { setScanMode('MEMBER'); startScanner(); }}
            className={`flex-1 sm:flex-none justify-center flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-bold text-xs transition-all ${isLuxury ? 'bg-amber-600/20 text-amber-500 border border-amber-500/30 font-black' : isRoyal ? 'bg-indigo-600/20 text-indigo-400 border border-indigo-500/30' : 'bg-brand-50 text-brand-700 border border-brand-200'} hover:opacity-90 shadow-sm`}
          >
            <Scan className="w-3.5 h-3.5 shrink-0" />
            <span>Scan Member ID</span>
          </button>
          <button 
            onClick={() => { setScanMode('RECEIPT'); startScanner(); }}
            className={`flex-1 sm:flex-none justify-center flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-bold text-xs transition-all ${isLuxury ? 'bg-emerald-600/20 text-emerald-500 border border-emerald-500/30 font-black' : isRoyal ? 'bg-indigo-600/20 text-indigo-400 border border-indigo-500/30' : 'bg-emerald-50 text-emerald-700 border border-emerald-200'} hover:opacity-90 shadow-sm`}
          >
            <Scan className="w-3.5 h-3.5 shrink-0" />
            <span>Scan Receipt ID</span>
          </button>
        </div>
      </div>

      {/* Filters & Search & Limit */}
      <div className={`p-2 sm:p-3 rounded-xl border mb-3.5 flex flex-col sm:flex-row flex-wrap gap-2 items-start sm:items-center ${cardBg}`}>
        <div className="relative w-full sm:flex-1 sm:min-w-[200px] z-[95]">
          <Search className={`absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 ${subTextColor}`} />
          <input 
            type="text" 
            placeholder="Search name, phone, receipt..." 
            className={`w-full pl-9 pr-8 py-1.5 rounded-lg border outline-none text-xs font-medium transition-all ${inputBg} focus:ring-1 focus:ring-brand-500`}
            value={searchQuery}
            onChange={e => {
              setSearchQuery(e.target.value);
              setLimitSize(10); // Reset limit to default preview on search to be snappy
              setShowSuggestions(true);
            }}
            onFocus={() => setShowSuggestions(true)}
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => {
                clearSearch();
                setShowSuggestions(false);
              }}
              className="p-1 text-slate-400 hover:text-red-500 hover:bg-red-500/10 rounded-md absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer z-10 transition-colors"
              title="Clear search"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}

          <SearchSuggestionsPopover
            isOpen={showSuggestions && Boolean(searchQuery.trim())}
            isLoading={isSearching}
            theme={theme}
            title="Registry Matches"
            totalCount={matchingSuggestions.length}
            onClose={() => setShowSuggestions(false)}
            onViewDetailsBelow={() => {
              setShowSuggestions(false);
              bookingsTableRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }}
          >
            {matchingSuggestions.map(({ user, latest, isActive, seatNumber, cabinId, endDate }) => (
              <button
                key={user.id}
                type="button"
                onClick={() => {
                  setDirectSearchQuery(user.name);
                  setShowSuggestions(false);
                }}
                className={`w-full text-left px-3 py-2 flex items-center justify-between border-b last:border-b-0 transition-all hover:bg-brand-500/10 cursor-pointer ${
                  (theme === 'DARK' || theme === 'ROYAL' || theme === 'LUXURY')
                    ? 'border-zinc-800/40 text-zinc-100 hover:text-brand-400' 
                    : 'border-slate-100 text-slate-750 hover:bg-brand-50 hover:text-brand-600'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className={`w-8 h-8 rounded-lg flex items-center justify-center font-black text-xs text-white shrink-0 overflow-hidden ${isActive ? 'bg-indigo-600' : 'bg-brand-600'}`}>
                    {user.photoUrl ? (
                      <img
                        src={convertGoogleDriveUrlToDirect(user.photoUrl)}
                        alt={user.name}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                        onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = 'none'; }}
                      />
                    ) : (
                      user.name.charAt(0).toUpperCase()
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <p className="font-extrabold text-xs truncate uppercase leading-tight text-gray-900 dark:text-gray-100">{user.name}</p>
                      {seatNumber ? (
                        <span className="text-[8px] font-black px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/20">
                          🪑 #{formatCleanSeatNumber(seatNumber, seats)} {cabinId ? `(${cabinId})` : ''}
                        </span>
                      ) : (
                        <span className="text-[7.5px] font-bold px-1 py-0.5 rounded bg-black/5 dark:bg-white/5 text-gray-400">
                          No Seat
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-1 mt-0.5">
                      <span className="text-[7.5px] font-bold px-1.5 py-0.5 rounded bg-black/10 dark:bg-white/10 text-gray-600 dark:text-gray-400">
                        📞 {user.phone}
                      </span>
                      {endDate && (
                        <span className={`text-[7.5px] font-black px-1.5 py-0.5 rounded border ${
                          isActive 
                            ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/20' 
                            : 'bg-red-500/10 text-red-600 dark:text-red-400 border-red-500/20'
                        }`}>
                          📅 {isActive ? 'Valid:' : 'End:'} {new Date(endDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}
                        </span>
                      )}
                      {user.pin && (
                        <span className="text-[7.5px] font-mono font-bold px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                          PIN: {user.pin}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
                <div className="flex flex-col items-end shrink-0 pl-1.5">
                  <span className={`text-[7.5px] font-black uppercase tracking-wider px-1.5 py-0.5 rounded leading-none ${
                    isActive 
                      ? 'bg-emerald-500/15 text-emerald-500 border border-emerald-500/10' 
                      : latest 
                        ? 'bg-yellow-500/15 text-yellow-500 border border-yellow-500/10' 
                        : 'bg-indigo-500/15 text-indigo-500 border border-indigo-500/10'
                  }`}>
                    {isActive ? 'LIVE' : latest ? 'EXPIRED' : 'NEW'}
                  </span>
                </div>
              </button>
            ))}
          </SearchSuggestionsPopover>
        </div>
        
        <div className="flex items-center gap-1.5 w-full sm:w-auto overflow-x-auto pb-1 sm:pb-0 custom-scrollbar flex-wrap sm:flex-nowrap">
          {/* Seat Number Sequence */}
          <select 
            className={`px-2 py-1.5 rounded-lg border outline-none text-xs font-bold shrink-0 ${inputBg}`}
            value={seatSequence}
            onChange={e => setSeatSequence(e.target.value as any)}
            title="Sort / Sequence by Seat Number"
          >
            <option value="DEFAULT">🪑 Seat: Recent</option>
            <option value="SEAT_ASC">🪑 Seat: #1 → #100</option>
            <option value="SEAT_DESC">🪑 Seat: #100 → #1</option>
            <option value="SEAT_ASSIGNED">🪑 With Seat</option>
            <option value="NO_SEAT">🪑 No Seat</option>
          </select>

          {/* Cabin Filter */}
          <select 
            className={`px-2 py-1.5 rounded-lg border outline-none text-xs font-bold shrink-0 ${inputBg}`}
            value={cabinFilter}
            onChange={e => setCabinFilter(e.target.value)}
            title="Filter by Cabin"
          >
            <option value="ALL">🏢 All Cabins</option>
            {availableCabins.map(cabin => (
              <option key={cabin} value={cabin}>🏢 {cabin}</option>
            ))}
            <option value="NO_CABIN">🏢 No Cabin</option>
          </select>

          {/* Manager / Approver Filter */}
          <select 
            className={`px-2 py-1.5 rounded-lg border outline-none text-xs font-bold shrink-0 ${inputBg}`}
            value={managerFilter}
            onChange={e => setManagerFilter(e.target.value)}
            title="Filter by Manager / Approver"
          >
            <option value="ALL">👤 All Managers</option>
            {availableManagers.map(mgr => (
              <option key={mgr.id} value={mgr.id}>👤 {mgr.name}</option>
            ))}
          </select>

          {/* Temporary / Permanent / Custom Plan Filter */}
          <select 
            className={`px-2 py-1.5 rounded-lg border outline-none text-xs font-bold shrink-0 ${inputBg}`}
            value={allocationCategoryFilter}
            onChange={e => setAllocationCategoryFilter(e.target.value as any)}
            title="Filter by Plan (Permanent / Temporary / Custom)"
          >
            <option value="ALL">🏷️ All Plans</option>
            <option value="PERMANENT">⭐ Permanent</option>
            <option value="TEMPORARY">⏱️ Temporary</option>
            <option value="CUSTOM">🛠️ Custom</option>
          </select>

          {/* Status Filter */}
          <select 
            className={`px-2 py-1.5 rounded-lg border outline-none text-xs font-bold shrink-0 ${inputBg}`}
            value={statusFilter}
            onChange={e => setStatusFilter(e.target.value)}
            title="Filter by Status"
          >
            <option value="ALL">All Status</option>
            <option value="APPROVED">Approved / Active</option>
            <option value="INSTALLMENTS_DUE">💰 किश्त बकाया (Installments Due)</option>
            <option value="CANCELLED">Cancelled / Left ❌</option>
            <option value="EXPIRED">Expired</option>
            <option value="PENDING">Pending</option>
            <option value="COMING_SOON">Coming Soon</option>
          </select>
          
          {/* Type Filter */}
          <select 
            className={`px-2 py-1.5 rounded-lg border outline-none text-xs font-bold shrink-0 ${inputBg}`}
            value={typeFilter}
            onChange={e => setTypeFilter(e.target.value)}
            title="Filter by Booking Type"
          >
            <option value="ALL">All Types</option>
            <option value="NEW">New</option>
            <option value="RENEWAL">Renewal</option>
            <option value="TEMPORARY">Temporary</option>
            <option value="FUTURE">Future</option>
            <option value="SWAP">Swap</option>
          </select>

          {/* SIFI LIMIT LOAD FACTOR SELECTOR */}
          <select 
            className={`px-2 py-1.5 rounded-lg border border-brand-500/20 outline-none text-xs font-black text-brand-600 dark:text-amber-400 shrink-0 ${inputBg}`}
            value={limitSize === 999999 ? 'ALL' : limitSize}
            onChange={e => {
              setLimitSize(e.target.value === 'ALL' ? 999999 : Number(e.target.value));
            }}
            title="Page Load Limit"
          >
            <option value="5">Load: 5</option>
            <option value="10">Load: 10</option>
            <option value="25">Load: 25</option>
            <option value="50">Load: 50</option>
            <option value="ALL">Load: All</option>
          </select>

          {/* MINI SETTINGS ICON BUTTON */}
          <button
            type="button"
            onClick={() => setShowFilterSettingsModal(true)}
            className={`p-1.5 rounded-lg border transition-all flex items-center justify-center relative shrink-0 cursor-pointer ${
              hasCustomFilters 
                ? 'bg-brand-500/20 border-brand-500/40 text-brand-500 ring-2 ring-brand-500/20 shadow-xs' 
                : 'bg-white/5 border-white/10 text-gray-400 hover:text-white hover:bg-white/10'
            }`}
            title={`Filter Preferences & Sequence Settings (Saved for ${currentUser?.name || 'User'})`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            {hasCustomFilters && (
              <span className="absolute -top-1 -right-1 w-2 h-2 rounded-full bg-emerald-500 ring-2 ring-slate-900" />
            )}
          </button>
        </div>

        {/* Quick Active Filters & User-Saved Indicator Bar */}
        <div className="w-full flex flex-wrap items-center justify-between gap-1.5 pt-2 border-t border-gray-100/10 text-[10px]">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className={`font-black uppercase tracking-wider ${subTextColor}`}>Active:</span>
            {seatSequence !== 'DEFAULT' && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-brand-500/15 text-brand-600 dark:text-brand-400 border border-brand-500/30 font-bold">
                🪑 {seatSequence === 'SEAT_ASC' ? '#1 → #100' : seatSequence === 'SEAT_DESC' ? '#100 → #1' : seatSequence === 'SEAT_ASSIGNED' ? 'Has Seat' : 'No Seat'}
                <button type="button" onClick={() => setSeatSequence('DEFAULT')} className="hover:text-red-500"><X className="w-2.5 h-2.5" /></button>
              </span>
            )}
            {cabinFilter !== 'ALL' && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-500/15 text-amber-700 dark:text-amber-400 border border-amber-500/30 font-bold">
                🏢 {cabinFilter === 'NO_CABIN' ? 'No Cabin' : cabinFilter}
                <button type="button" onClick={() => setCabinFilter('ALL')} className="hover:text-red-500"><X className="w-2.5 h-2.5" /></button>
              </span>
            )}
            {managerFilter !== 'ALL' && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-purple-500/15 text-purple-700 dark:text-purple-400 border border-purple-500/30 font-bold">
                👤 {availableManagers.find(m => m.id === managerFilter)?.name || managerFilter}
                <button type="button" onClick={() => setManagerFilter('ALL')} className="hover:text-red-500"><X className="w-2.5 h-2.5" /></button>
              </span>
            )}
            {allocationCategoryFilter !== 'ALL' && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30 font-bold">
                🏷️ {allocationCategoryFilter}
                <button type="button" onClick={() => setAllocationCategoryFilter('ALL')} className="hover:text-red-500"><X className="w-2.5 h-2.5" /></button>
              </span>
            )}
            {statusFilter !== 'ALL' && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-blue-500/15 text-blue-700 dark:text-blue-400 border border-blue-500/30 font-bold">
                ⚡ {statusFilter}
                <button type="button" onClick={() => setStatusFilter('ALL')} className="hover:text-red-500"><X className="w-2.5 h-2.5" /></button>
              </span>
            )}
            {typeFilter !== 'ALL' && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-cyan-500/15 text-cyan-700 dark:text-cyan-400 border border-cyan-500/30 font-bold">
                📑 {typeFilter}
                <button type="button" onClick={() => setTypeFilter('ALL')} className="hover:text-red-500"><X className="w-2.5 h-2.5" /></button>
              </span>
            )}
            {hasCustomFilters ? (
              <button
                type="button"
                onClick={handleResetUserPreferences}
                className="text-[9px] font-bold text-red-500 hover:underline cursor-pointer ml-1"
              >
                Clear All
              </button>
            ) : (
              <span className={`text-[9.5px] italic ${subTextColor}`}>Default View</span>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {userSaveSuccess ? (
              <span className="text-[9px] font-black text-emerald-500 flex items-center gap-1 animate-pulse">
                <Check className="w-2.5 h-2.5" /> {userSaveSuccess}
              </span>
            ) : (
              <span className="text-[9px] font-bold text-gray-400 flex items-center gap-1">
                <UserCheck className="w-3 h-3 text-brand-500" />
                <span>Saved for: <b className="text-gray-700 dark:text-gray-200">{currentUser?.name || 'User'}</b></span>
              </span>
            )}
          </div>
        </div>
      </div>

      {/* View Mode Switcher Bar */}
      <div className={`p-2 rounded-xl border mb-3 flex flex-wrap items-center justify-between gap-2 ${cardBg}`}>
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className={`text-[10px] font-black uppercase tracking-wider px-1.5 ${subTextColor}`}>
            View Style:
          </span>
          {[
            { id: 'TABLE', label: 'Table Ledger', icon: Table2 },
            { id: 'CARDS', label: 'Cards View', icon: LayoutGrid },
            { id: 'SPLIT_ID', label: 'Split ID Card', icon: Columns2 },
            { id: 'PHOTO', label: 'Photo Roster', icon: ImageIcon }
          ].map(v => {
            const Icon = v.icon;
            const active = viewMode === v.id;
            return (
              <button
                key={v.id}
                type="button"
                onClick={() => setViewMode(v.id as any)}
                className={`px-2.5 py-1.5 rounded-lg text-[11px] font-black uppercase tracking-wider transition-all flex items-center gap-1.5 cursor-pointer ${
                  active
                    ? 'bg-brand-600 text-white shadow-sm'
                    : isLuxury || isRoyal
                      ? 'bg-white/5 text-slate-300 hover:bg-white/10 border border-white/10'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200 border border-slate-200'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span className="whitespace-nowrap">{v.label}</span>
              </button>
            );
          })}
        </div>
        <div className="flex items-center gap-2 text-[10px] font-bold">
          <span className={`tabular-nums ${subTextColor}`}>
            Showing {Math.min(limitSize, groupedData.length)} of {groupedData.length} Members
          </span>
        </div>
      </div>

      {/* Bookings Display Surface */}
      <div ref={bookingsTableRef} className="scroll-mt-4" />
      {viewMode === 'TABLE' && (
      <div className={`rounded-xl border overflow-hidden ${cardBg}`}>
        <div className="overflow-x-auto custom-scrollbar">
          <table className="w-full text-left border-collapse min-w-[800px]">
            <thead>
              <tr className={`border-b ${isLuxury ? 'border-neutral-800 bg-neutral-800/50' : isRoyal ? 'border-slate-800 bg-slate-800/50' : 'border-gray-100 bg-gray-50/50'}`}>
                <th className={`py-2.5 px-3 text-[9px] font-black uppercase tracking-wider ${subTextColor}`}>Member</th>
                <th className={`py-2.5 px-3 text-[9px] font-black uppercase tracking-wider ${subTextColor}`}>Booking Details</th>
                <th className={`py-2.5 px-3 text-[9px] font-black uppercase tracking-wider ${subTextColor}`}>Duration</th>
                <th className={`py-2.5 px-3 text-[9px] font-black uppercase tracking-wider ${subTextColor}`}>Financials</th>
                <th className={`py-2.5 px-3 text-[9px] font-black uppercase tracking-wider ${subTextColor}`}>Status</th>
                <th className={`py-2.5 px-3 text-[9px] font-black uppercase tracking-wider ${subTextColor} text-right`}>
                  <div className="flex items-center justify-end gap-1.5">
                    <span>Actions</span>
                    <button 
                      type="button"
                      onClick={() => setShowActionsInfoModal(true)}
                      className="p-1 rounded-md text-sky-500 hover:text-sky-600 hover:bg-sky-500/15 transition-all cursor-pointer inline-flex items-center gap-1 border border-sky-500/30"
                      title="बटनों की जानकारी (Action Buttons Guide)"
                    >
                      <Info className="w-3 h-3" />
                      <span className="text-[8px] font-black normal-case hidden xl:inline">गाइड</span>
                    </button>
                  </div>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100/10">
              {loading ? (
                <tr>
                  <td colSpan={6} className="p-8 text-center">
                    <Loader2 className="w-7 h-7 animate-spin mx-auto opacity-20" />
                  </td>
                </tr>
              ) : groupedData.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-8 text-center">
                    <div className="flex flex-col items-center gap-1.5 opacity-30">
                      <AlertCircle className="w-10 h-10" />
                      <p className="font-bold text-xs">No bookings found matching your criteria.</p>
                    </div>
                  </td>
                </tr>
              ) : (
                groupedData.slice(0, visibleLimitSize).map(group => (
                  <React.Fragment key={group.user?.id || Math.random()}>
                    {/* User Header Row */}
                    <tr className={`${isLuxury ? 'bg-amber-500/5' : isRoyal ? 'bg-indigo-500/5' : 'bg-brand-50/20'}`}>
                      <td colSpan={6} className="py-2.5 px-3 border-y border-gray-100/10">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                          <div className="flex items-center gap-2.5">
                            <div
                              onClick={() => {
                                if (group.user) {
                                  openStudentPhotoLightbox({
                                    photoUrl: group.user.photoUrl || '',
                                    studentName: group.user.name,
                                    studentPhone: group.user.phone,
                                    user: group.user,
                                    seatNumber: group.seatNumber || undefined,
                                    cabinId: group.cabinId || undefined,
                                    expiryDate: group.latestEndDate || undefined,
                                    status: group.isActive ? 'ACTIVE' : 'EXPIRED',
                                    booking: group.bookings[0]
                                  });
                                }
                              }}
                              title="Click to inspect high-res member photo"
                              className={`w-10 h-10 rounded-xl flex items-center justify-center font-black text-xs overflow-hidden shrink-0 cursor-pointer hover:scale-105 transition-transform ${isLuxury ? 'bg-amber-900/30 text-amber-400 border border-amber-500/30' : isRoyal ? 'bg-indigo-900/30 text-indigo-300 border border-indigo-500/30' : 'bg-brand-100 text-brand-800 border border-brand-200'}`}
                            >
                              {group.user?.photoUrl ? (
                                <img
                                  src={convertGoogleDriveUrlToDirect(group.user.photoUrl)}
                                  alt={group.user.name}
                                  referrerPolicy="no-referrer"
                                  className="w-full h-full object-cover"
                                  onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = 'none'; }}
                                />
                              ) : (
                                group.user?.name?.charAt(0) || '?'
                              )}
                            </div>
                            <div>
                              <div className="flex items-center gap-2 flex-wrap">
                                <p className={`font-black text-xs uppercase tracking-tight ${textColor}`}>{group.user?.name || 'Unknown Member'}</p>
                                {group.seatNumber ? (
                                  <span className="text-[8.5px] font-black px-2 py-0.5 rounded-md bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-500/30 shadow-xs">
                                    🪑 {group.isActive ? 'Active Seat' : 'Purani Seat'}: #{formatCleanSeatNumber(group.seatNumber, seats)}
                                  </span>
                                ) : (
                                  <span className="text-[8px] font-bold px-1.5 py-0.5 rounded bg-black/5 dark:bg-white/5 text-gray-400">
                                    No Prior Seat
                                  </span>
                                )}
                                {group.cabinId && (
                                  <span className="text-[8.5px] font-black px-2 py-0.5 rounded-md bg-cyan-500/15 text-cyan-800 dark:text-cyan-300 border border-cyan-500/30 shadow-xs">
                                    🏢 {group.cabinId}
                                  </span>
                                )}
                                {group.allocationCategory && (
                                  <span className={`text-[8.5px] font-black px-2 py-0.5 rounded-md border shadow-xs ${
                                    group.allocationCategory === 'PERMANENT'
                                      ? 'bg-blue-500/15 text-blue-800 dark:text-blue-300 border-blue-500/30'
                                      : group.allocationCategory === 'TEMPORARY'
                                      ? 'bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/30'
                                      : 'bg-purple-500/15 text-purple-800 dark:text-purple-300 border-purple-500/30'
                                  }`}>
                                    {group.allocationCategory === 'PERMANENT' ? '⭐ Permanent' : group.allocationCategory === 'TEMPORARY' ? '⏱️ Temporary' : '🛠️ Custom'}
                                  </span>
                                )}
                                {group.latestEndDate && (
                                  <span className={`text-[8.5px] font-black px-2 py-0.5 rounded-md border shadow-xs ${
                                    group.isActive 
                                      ? 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 border-emerald-500/30' 
                                      : 'bg-rose-500/15 text-rose-800 dark:text-rose-300 border-rose-500/30'
                                  }`}>
                                    📅 {group.isActive ? 'Valid Till:' : 'End Date:'} {new Date(group.latestEndDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}
                                  </span>
                                )}
                              </div>
                              <div className="flex flex-wrap items-center gap-1.5 mt-1">
                                <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded ${isLuxury ? 'bg-neutral-800 text-amber-500' : 'bg-gray-100 text-gray-700'}`}>
                                  📞 {group.user?.phone || 'N/A'}
                                </span>
                                {group.managerName && (
                                  <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded ${isLuxury ? 'bg-neutral-800 text-purple-400' : 'bg-purple-50 text-purple-700 border border-purple-200/50'}`}>
                                    👤 Mgr: {group.managerName}
                                  </span>
                                )}
                                {group.user?.pin && (
                                  <span className={`text-[9px] font-mono font-bold px-1.5 py-0.5 rounded ${isLuxury ? 'bg-neutral-800 text-emerald-400' : 'bg-emerald-50 text-emerald-700'}`}>
                                    PIN: {group.user?.pin}
                                  </span>
                                )}
                                {group.user?.username && (
                                  <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded ${isLuxury ? 'bg-neutral-800 text-teal-400' : 'bg-teal-50 text-teal-700'}`}>
                                    ID: {group.user?.username}
                                  </span>
                                )}
                                <span className={`text-[9px] font-bold ${subTextColor}`}>
                                  • {group.bookings.length} Registered Sessions
                                </span>
                              </div>
                            </div>
                          </div>
                          <div className="flex items-center gap-3">
                            <div className="text-right">
                              <p className={`text-[8px] font-black uppercase tracking-widest opacity-40`}>Member Status</p>
                              <Badge status={group.user?.status || 'UNKNOWN'} />
                            </div>
                          </div>
                        </div>
                      </td>
                    </tr>
                    {/* Booking Rows */}
                    {group.bookings.map((booking, idx) => (
                      <tr key={booking.id} className={`group transition-colors ${isLuxury ? 'hover:bg-white/5' : isRoyal ? 'hover:bg-white/5' : 'hover:bg-gray-50'}`}>
                        <td className="py-2.5 px-3 pl-8 sm:pl-10">
                          <div className="flex items-center gap-1.5">
                            <div className={`w-1.5 h-1.5 rounded-full ${idx === 0 ? 'bg-emerald-500 animate-pulse' : 'bg-gray-300'}`}></div>
                            <span className={`text-[9px] font-black px-1.5 py-0.5 rounded ${isLuxury ? 'bg-neutral-800 text-amber-500' : 'bg-gray-100 text-gray-600'}`}>
                              {idx === 0 ? 'CURRENT' : 'HISTORICAL'}
                            </span>
                          </div>
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="space-y-0.5">
                            <div className="flex items-center gap-1.5">
                              <span className={`text-[9px] font-black px-1.5 py-0.5 rounded ${isLuxury ? 'bg-neutral-800 text-amber-400' : 'bg-brand-50 text-brand-700 font-bold border border-brand-100'}`}>
                                {booking.bookingType}
                              </span>
                              <span className={`text-[8.5px] font-mono ${subTextColor}`}>ID: {booking.id}</span>
                            </div>
                            {booking.status === 'CANCELLED' ? (
                              <div className="mt-1 p-1.5 rounded-md bg-rose-500/10 border border-rose-500/20 text-[9px] space-y-0.5">
                                <div className="flex items-center gap-1 font-bold text-rose-600 dark:text-rose-400">
                                  <span>❌ निरस्त अपडेट:</span>
                                  <span className="truncate">{booking.cancellationReason || 'Left Library'}</span>
                                </div>
                                {booking.cancellationSeatAction === 'SEAT_RETAINED_FOR_FUTURE' ? (
                                  <p className="text-blue-600 dark:text-blue-400 font-bold">
                                    🛡️ सीट #{formatCleanSeatNumber(booking.cancellationSeatNumber, seats) || 'N/A'} खाली नहीं की गई (आगामी रसीद #{booking.cancellationFutureReceiptNo || 'Coming Soon'} के लिए सुरक्षित)
                                  </p>
                                ) : booking.cancellationSeatNumber ? (
                                  <p className="text-rose-500 dark:text-rose-400 font-semibold">
                                    🪑 सीट #{formatCleanSeatNumber(booking.cancellationSeatNumber, seats)} खाली (Vacated)
                                  </p>
                                ) : (
                                  <p className="text-gray-500 dark:text-gray-400">
                                    {booking.cancellationStatusUpdate || 'सीट आवंटित नहीं थी'}
                                  </p>
                                )}
                                {booking.cancelledByName && (
                                  <p className="text-[8px] text-gray-400">
                                    निरस्तकर्ता: {booking.cancelledByName} {booking.cancelledAt ? `(${new Date(booking.cancelledAt).toLocaleDateString()})` : ''}
                                  </p>
                                )}
                              </div>
                            ) : (
                              <p className={`text-xs font-black ${textColor}`}>Seat Assigned: <span className="text-brand-600 dark:text-amber-400 font-black">Seat {formatCleanSeatNumber(booking.seatId, seats) || 'N/A'}</span></p>
                            )}
                          </div>
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="flex flex-col gap-0.5">
                            <div className="flex items-center gap-1.5 text-xs">
                              <Calendar className="w-3 h-3 opacity-40" />
                              <span className={`font-bold text-[11px] ${textColor}`}>{new Date(booking.startDate).toLocaleDateString()}</span>
                              <ChevronRight className="w-3 h-3 opacity-20" />
                              <span className={`font-bold text-[11px] ${textColor}`}>{new Date(booking.endDate).toLocaleDateString()}</span>
                            </div>
                            <div className="flex items-center gap-1.5">
                              <p className={`text-[9px] ${subTextColor}`}>
                                {booking.durationMonths ? `${booking.durationMonths} Month(s)` : 'Custom Duration'}
                              </p>
                              {getDaysRemainingHtml(booking.endDate)}
                            </div>
                          </div>
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="space-y-0.5">
                            {booking.hasInstallments || (booking.dueAmount !== undefined && booking.dueAmount > 0) ? (
                              <div className="space-y-0.5">
                                <div className="flex items-center gap-1">
                                  <span className={`text-xs font-black ${textColor}`}>
                                    ₹{(booking.paidAmount !== undefined ? booking.paidAmount : booking.amount).toLocaleString()}
                                  </span>
                                  <span className="text-[8.5px] font-bold text-slate-400">
                                    / ₹{(booking.totalFeeAmount || booking.amount).toLocaleString()}
                                  </span>
                                </div>
                                {Number(booking.dueAmount || 0) > 0 ? (
                                  <div className="flex items-center gap-1 flex-wrap">
                                    <span className="text-[9px] font-black text-rose-500 bg-rose-500/15 px-1 rounded border border-rose-500/20">
                                      बकाया: ₹{booking.dueAmount?.toLocaleString()}
                                    </span>
                                    {booking.nextDueDate && (
                                      <span className="text-[8px] font-bold text-amber-500 block">
                                        देय: {booking.nextDueDate}
                                      </span>
                                    )}
                                  </div>
                                ) : (
                                  <span className="text-[8.5px] font-black text-emerald-500 bg-emerald-500/10 px-1 rounded block">
                                    ✓ किश्तें पूर्ण
                                  </span>
                                )}
                              </div>
                            ) : (
                              <p className={`text-xs font-black ${textColor}`}>₹{booking.amount.toLocaleString()}</p>
                            )}
                            <div className="flex flex-col gap-0.5">
                              <div className="flex items-center gap-1">
                                <CreditCard className="w-2.5 h-2.5 opacity-40" />
                                <span className={`text-[9px] font-bold ${textColor}`}>
                                  {booking.paymentMode || 'CASH'}
                                </span>
                                {booking.paymentMode === 'SPLIT' && (
                                  <span className={`text-[8px] ${subTextColor}`}>
                                    (C: ₹{booking.cashAmount || 0} | O: ₹{booking.onlineAmount || 0})
                                  </span>
                                )}
                              </div>
                              <p className={`text-[9px] font-mono leading-tight ${subTextColor}`}>
                                RCPT: <span className={`font-bold ${textColor}`}>#{booking.receiptNo || 'N/A'}</span>
                              </p>
                              {booking.upiReference && (
                                <p className="text-[8px] font-mono text-[#D4AF37] leading-none uppercase">
                                  Ref: {booking.upiReference}
                                </p>
                              )}
                            </div>
                          </div>
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="flex flex-col gap-1">
                            <span className={`px-2 py-0.5 rounded-full text-[9px] font-black tracking-wider ${getStatusColor(booking.status)}`}>
                              {booking.status}
                            </span>
                            {booking.status === 'CANCELLED' && (
                              <span className={`text-[8px] font-bold px-1.5 py-0.5 rounded border text-center ${
                                booking.cancellationSeatAction === 'SEAT_RETAINED_FOR_FUTURE'
                                  ? 'bg-blue-500/10 text-blue-600 border-blue-500/20 dark:text-blue-400'
                                  : 'bg-rose-500/10 text-rose-500 border-rose-500/20'
                              }`}>
                                {booking.cancellationSeatAction === 'SEAT_RETAINED_FOR_FUTURE' ? '🛡️ Seat Preserved' : '🪑 Seat Vacated'}
                              </span>
                            )}
                            {booking.status === 'EXPIRED' && (
                              <span className="text-[8px] font-bold px-1.5 py-0.5 rounded border text-center bg-amber-500/10 text-amber-600 border-amber-500/20 dark:text-amber-400">
                                Seat Detached
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-right">
                          <div className="flex justify-end items-center gap-1.5">
                            {/* 0. Pay Installment Button - Only show when there is pending due */}
                            {(Number(booking.dueAmount || 0) > 0) && booking.status !== 'CANCELLED' && (
                              <button 
                                type="button"
                                onClick={() => handleOpenInstallmentModal(booking)}
                                className="px-2 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 flex items-center gap-1 shadow-sm font-black text-[10.5px] cursor-pointer transition-all"
                                title="Pay Fee Installment (किश्त जमा करें)"
                              >
                                <Coins className="w-3.5 h-3.5" />
                                <span>किश्त भरें</span>
                              </button>
                            )}

                            {/* 1. Edit Button - Distinct & on the left side of actions */}
                            {!(appSettings?.gov?.membershipEditPageLock && currentUser.role === Role.ADMIN) && (
                              <button 
                                type="button"
                                onClick={() => handleEdit(booking)}
                                className={`px-2 py-1.5 rounded-lg transition-all border flex items-center gap-1 shadow-2xs font-extrabold text-[10.5px] cursor-pointer ${
                                  isLuxury 
                                    ? 'bg-amber-500/15 border-amber-500/40 text-amber-400 hover:bg-amber-500 hover:text-black' 
                                    : 'bg-amber-500/15 border-amber-500/35 text-amber-800 dark:text-amber-300 hover:bg-amber-500 hover:text-white'
                                }`}
                                title="Edit Ledger Record (लेजर रिकॉर्ड संपादित करें)"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                                <span>Edit</span>
                              </button>
                            )}

                            <div className="h-3.5 w-px bg-gray-200 dark:bg-gray-800 mx-0.5"></div>

                            {/* 2. Info Guide Button */}
                            <button 
                              type="button"
                              onClick={() => setShowActionsInfoModal(true)}
                              className="p-1.5 rounded-lg border border-sky-500/30 bg-sky-500/10 text-sky-600 dark:text-sky-400 hover:bg-sky-500 hover:text-white transition-all shadow-2xs cursor-pointer"
                              title="बटन मार्गदर्शिका: किस बटन से क्या होता है (Actions Guide)"
                            >
                              <Info className="w-3.5 h-3.5" />
                            </button>

                            {/* 3. WhatsApp Dispatch Button */}
                            <button 
                              type="button"
                              onClick={() => handleWhatsAppShare(booking, group.user!)}
                              className="p-1.5 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-650 dark:text-emerald-400 hover:bg-emerald-500 hover:text-white transition-all shadow-2xs cursor-pointer"
                              title="Share Receipt on WhatsApp (व्हाट्सएप पर रसीद भेजें)"
                            >
                              <MessageCircle className="w-3.5 h-3.5" />
                            </button>

                            {/* 4. Mini Box 1: Receipt Tools (View, Renew/Activate, Download) */}
                            <div className="relative">
                              <button 
                                type="button"
                                onClick={() => setOpenActionMenu(openActionMenu?.id === booking.id && openActionMenu?.type === 'MORE' ? null : { id: booking.id, type: 'MORE' })}
                                className={`px-2 py-1.5 rounded-lg border flex items-center gap-1 transition-all cursor-pointer shadow-2xs text-[10px] font-bold ${
                                  openActionMenu?.id === booking.id && openActionMenu?.type === 'MORE'
                                    ? 'bg-brand-600 text-white border-brand-600'
                                    : 'bg-brand-50/60 dark:bg-brand-950/40 border-brand-200/60 dark:border-brand-800/40 text-brand-600 dark:text-brand-400 hover:bg-brand-600 hover:text-white'
                                }`}
                                title="More Receipt Tools (रसीद टूल्स: प्रिव्यू, रीन्यू, डाउनलोड)"
                              >
                                <Eye className="w-3 h-3" />
                                <ChevronUp className="w-2.5 h-2.5 opacity-70" />
                              </button>

                              {openActionMenu?.id === booking.id && openActionMenu?.type === 'MORE' && (
                                <>
                                  <div className="fixed inset-0 z-30" onClick={() => setOpenActionMenu(null)} />
                                  <div className={`absolute right-0 bottom-full mb-1.5 z-50 w-48 rounded-2xl border shadow-2xl p-1.5 flex flex-col gap-1 backdrop-blur-md origin-bottom-right animate-in fade-in zoom-in-95 duration-150 ${
                                    isLuxury 
                                      ? 'bg-neutral-900/95 border-neutral-700/80 text-neutral-200 shadow-black/80' 
                                      : 'bg-white/95 dark:bg-slate-900/95 border-gray-200/80 dark:border-gray-700/80 text-gray-800 dark:text-gray-100 shadow-slate-900/20'
                                  }`}>
                                    <div className="px-2.5 py-1 text-[9px] font-black uppercase tracking-wider text-brand-600 dark:text-brand-400 border-b border-gray-100 dark:border-gray-800 flex items-center justify-between">
                                      <span>Receipt Options</span>
                                      <span className="text-[8px] opacity-70">रसीद टूल्स</span>
                                    </div>
                                    
                                    {/* View Receipt */}
                                    <button
                                      type="button"
                                      onClick={() => { setOpenActionMenu(null); handleViewReceipt(booking); }}
                                      className="w-full px-2.5 py-1.5 rounded-xl text-left text-xs font-bold flex items-center gap-2 hover:bg-brand-500/10 hover:text-brand-600 transition-colors cursor-pointer"
                                    >
                                      <Eye className="w-3.5 h-3.5 text-brand-500" />
                                      <div className="flex flex-col leading-tight">
                                        <span>View Receipt</span>
                                        <span className="text-[9px] font-normal text-gray-400">रसीद प्रिव्यू देखें</span>
                                      </div>
                                    </button>

                                    {/* Renew / Activate */}
                                    {group.user && (
                                      <button
                                        type="button"
                                        onClick={() => { setOpenActionMenu(null); handleOpenActivation(group.user!); }}
                                        className="w-full px-2.5 py-1.5 rounded-xl text-left text-xs font-bold flex items-center gap-2 hover:bg-indigo-500/10 hover:text-indigo-600 transition-colors cursor-pointer"
                                      >
                                        <Zap className="w-3.5 h-3.5 text-indigo-500" />
                                        <div className="flex flex-col leading-tight">
                                          <span>Renew / Activate</span>
                                          <span className="text-[9px] font-normal text-gray-400">नवीनीकरण / सक्रिय करें</span>
                                        </div>
                                      </button>
                                    )}

                                    {/* Download JPG */}
                                    <button
                                      type="button"
                                      onClick={() => { setOpenActionMenu(null); handleDirectJpgDownload(booking, group.user!); }}
                                      className="w-full px-2.5 py-1.5 rounded-xl text-left text-xs font-bold flex items-center gap-2 hover:bg-teal-500/10 hover:text-teal-600 transition-colors cursor-pointer"
                                    >
                                      <FileText className="w-3.5 h-3.5 text-teal-500" />
                                      <div className="flex flex-col leading-tight">
                                        <span>Download JPG</span>
                                        <span className="text-[9px] font-normal text-gray-400">रसीद इमेज डाउनलोड</span>
                                      </div>
                                    </button>
                                  </div>
                                </>
                              )}
                            </div>

                            {/* 5. Mini Box 2: Cancel & Delete Menu */}
                            {!(appSettings?.gov?.membershipEditPageLock && currentUser.role === Role.ADMIN) && (
                              <div className="relative">
                                <button 
                                  type="button"
                                  onClick={() => setOpenActionMenu(openActionMenu?.id === booking.id && openActionMenu?.type === 'DANGER' ? null : { id: booking.id, type: 'DANGER' })}
                                  className={`px-2 py-1.5 rounded-lg border flex items-center gap-1 transition-all cursor-pointer shadow-2xs text-[10px] font-bold ${
                                    openActionMenu?.id === booking.id && openActionMenu?.type === 'DANGER'
                                      ? 'bg-rose-600 text-white border-rose-600'
                                      : booking.status === 'CANCELLED'
                                        ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500 hover:text-white'
                                        : 'bg-rose-500/10 border-rose-500/30 text-rose-600 dark:text-rose-400 hover:bg-rose-500 hover:text-white'
                                  }`}
                                  title="Cancel & Delete Options / सदस्यता रद्दीकरण एवं हटाने के विकल्प"
                                >
                                  {booking.status === 'CANCELLED' ? (
                                    <RotateCcw className="w-3 h-3 text-emerald-500" />
                                  ) : (
                                    <Ban className="w-3 h-3 text-rose-500" />
                                  )}
                                  <ChevronUp className="w-2.5 h-2.5 opacity-70" />
                                </button>

                                {openActionMenu?.id === booking.id && openActionMenu?.type === 'DANGER' && (
                                  <>
                                    <div className="fixed inset-0 z-30" onClick={() => setOpenActionMenu(null)} />
                                    <div className={`absolute right-0 bottom-full mb-1.5 z-50 w-52 rounded-2xl border shadow-2xl p-1.5 flex flex-col gap-1 backdrop-blur-md origin-bottom-right animate-in fade-in zoom-in-95 duration-150 ${
                                      isLuxury 
                                        ? 'bg-neutral-900/95 border-neutral-700/80 text-neutral-200 shadow-black/80' 
                                        : 'bg-white/95 dark:bg-slate-900/95 border-gray-200/80 dark:border-gray-700/80 text-gray-800 dark:text-gray-100 shadow-slate-900/20'
                                    }`}>
                                      <div className="px-2.5 py-1 text-[9px] font-black uppercase tracking-wider text-rose-500 border-b border-gray-100 dark:border-gray-800 flex items-center justify-between">
                                        <span>Termination Tools</span>
                                        <span className="text-[8px] opacity-70">रद्द व निष्कासन</span>
                                      </div>

                                      {/* Cancel or Restore */}
                                      {booking.status === 'CANCELLED' ? (
                                        <button
                                          type="button"
                                          onClick={() => { setOpenActionMenu(null); handleOpenRestoreModal(booking); }}
                                          className="w-full px-2.5 py-2 rounded-xl text-left text-xs font-black flex items-center gap-2.5 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/15 transition-colors cursor-pointer"
                                        >
                                          <div className="p-1.5 rounded-lg bg-emerald-500/20 text-emerald-500 shrink-0">
                                            <RotateCcw className="w-3.5 h-3.5" />
                                          </div>
                                          <div className="flex flex-col leading-tight">
                                            <span>Restore Membership</span>
                                            <span className="text-[9px] font-normal opacity-70">सदस्यता बहाल करें 🔄</span>
                                          </div>
                                        </button>
                                      ) : (
                                        <button
                                          type="button"
                                          onClick={() => { setOpenActionMenu(null); handleOpenCancelModal(booking); }}
                                          className="w-full px-2.5 py-2 rounded-xl text-left text-xs font-black flex items-center gap-2.5 text-rose-600 dark:text-rose-400 hover:bg-rose-500/15 transition-colors cursor-pointer"
                                        >
                                          <div className="p-1.5 rounded-lg bg-rose-500/20 text-rose-500 shrink-0">
                                            <Ban className="w-3.5 h-3.5" />
                                          </div>
                                          <div className="flex flex-col leading-tight">
                                            <span>Cancel Membership</span>
                                            <span className="text-[9px] font-normal opacity-70">लाइब्रेरी छोड़ दी / रद्द करें ❌</span>
                                          </div>
                                        </button>
                                      )}

                                      <div className="h-px bg-gray-100 dark:bg-gray-800 my-0.5" />

                                      {/* Delete (Purge) */}
                                      <button
                                        type="button"
                                        onClick={() => { setOpenActionMenu(null); handleDelete(booking); }}
                                        className="w-full px-2.5 py-2 rounded-xl text-left text-xs font-black flex items-center gap-2.5 text-red-600 hover:bg-red-500/15 transition-colors cursor-pointer"
                                      >
                                        <div className="p-1.5 rounded-lg bg-red-500/20 text-red-500 shrink-0">
                                          <Trash2 className="w-3.5 h-3.5" />
                                        </div>
                                        <div className="flex flex-col leading-tight">
                                          <span>Delete Record (रसीद हटाएं)</span>
                                          <span className="text-[9px] font-normal opacity-70">सीट खाली • किश्तें डिलीट 🗑️</span>
                                        </div>
                                      </button>
                                    </div>
                                  </>
                                )}
                              </div>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </React.Fragment>
                ))
              )}
            </tbody>
          </table>
        </div>
        {/* LOAD EXPANSION CONTROLS */}
        <LoadNextBatchBar
          shownCount={editBatch.shownCount}
          totalCount={editBatch.totalCount}
          remainingCount={editBatch.remainingCount}
          nextBatchSize={editBatch.nextBatchSize}
          hasMore={editBatch.hasMore}
          isSearchBypassActive={editBatch.isSearchBypassActive}
          canCollapse={editBatch.canCollapse}
          batchSize={editBatch.batchSize}
          itemLabel="members"
          theme={theme}
          onLoadNext={editBatch.loadNextBatch}
          onCollapse={editBatch.resetToInitial}
          className="mx-3 mb-3"
        />
      </div>
      )}

      {/* CARDS VIEW */}
      {viewMode === 'CARDS' && (
        <div className="space-y-3">
          {groupedData.length === 0 ? (
            <div className={`p-10 rounded-xl border text-center ${cardBg}`}>
              <AlertCircle className="w-10 h-10 mx-auto opacity-30 mb-2" />
              <p className="font-bold text-xs opacity-60">No bookings found matching your criteria.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
              {groupedData.slice(0, visibleLimitSize).map(group => {
                const member = group.user;
                const booking = group.bookings[0];
                if (!booking) return null;
                const paidVal = booking.paidAmount !== undefined ? booking.paidAmount : booking.amount;
                const totalVal = booking.totalFeeAmount || booking.amount;
                const dueVal = Number(booking.dueAmount || 0);
                const cleanSeat = formatCleanSeatNumber(group.seatNumber || booking.seatId, seats);
                const isRestricted = Boolean(appSettings?.gov?.membershipEditPageLock && currentUser.role === Role.ADMIN);

                return (
                  <div key={member?.id || booking.id} className={`rounded-2xl border p-3.5 sm:p-4 flex flex-col justify-between gap-3 ${cardBg}`}>
                    {/* Header: Photo + Name + Status */}
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          onClick={() => member && openStudentPhotoLightbox({
                            photoUrl: member.photoUrl || '',
                            studentName: member.name,
                            studentPhone: member.phone,
                            user: member,
                            seatNumber: cleanSeat || undefined,
                            cabinId: group.cabinId || undefined,
                            expiryDate: booking.endDate,
                            status: group.isActive ? 'ACTIVE' : 'EXPIRED',
                            booking
                          })}
                          className="w-14 h-14 rounded-2xl overflow-hidden border border-slate-300/40 bg-slate-800 text-white flex items-center justify-center font-black text-lg shrink-0 cursor-pointer hover:scale-105 transition-transform shadow-md"
                          title="Click to zoom photo"
                        >
                          {member?.photoUrl ? (
                            <img
                              src={convertGoogleDriveUrlToDirect(member.photoUrl)}
                              alt={member.name}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover"
                              onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = 'none'; }}
                            />
                          ) : (
                            (member?.name || '?').charAt(0).toUpperCase()
                          )}
                        </div>
                        <div className="min-w-0">
                          <h4 className={`text-sm font-black uppercase truncate ${textColor}`}>{member?.name || 'Unknown Member'}</h4>
                          <p className={`text-[11px] font-mono ${subTextColor}`}>+91 {member?.phone || 'N/A'}</p>
                          <div className="flex flex-wrap items-center gap-1 mt-1">
                            {cleanSeat && (
                              <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-600 dark:text-amber-300 border border-amber-500/30 text-[9px] font-black">
                                Seat #{cleanSeat}
                              </span>
                            )}
                            {group.cabinId && (
                              <span className="px-1.5 py-0.5 rounded bg-cyan-500/15 text-cyan-600 dark:text-cyan-300 border border-cyan-500/30 text-[9px] font-black">
                                {group.cabinId}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                      <div className="flex flex-col items-end gap-1 shrink-0">
                        <span className={`px-2 py-0.5 rounded-full text-[9px] font-black ${getStatusColor(booking.status)}`}>
                          {booking.status}
                        </span>
                        {getDaysRemainingHtml(booking.endDate)}
                      </div>
                    </div>

                    {/* Metrics */}
                    <div className={`grid grid-cols-3 gap-2 p-2.5 rounded-xl border text-center tabular-nums ${isLuxury || isRoyal ? 'bg-black/30 border-white/10' : 'bg-slate-50 border-slate-200'}`}>
                      <div>
                        <p className="text-[8px] font-black uppercase opacity-60">Paid / Total</p>
                        <p className={`text-xs font-black ${textColor}`}>₹{paidVal.toLocaleString()} / ₹{totalVal.toLocaleString()}</p>
                      </div>
                      <div>
                        <p className="text-[8px] font-black uppercase opacity-60">Due / Mode</p>
                        <p className={`text-xs font-black ${dueVal > 0 ? 'text-rose-500' : 'text-emerald-500'}`}>
                          {dueVal > 0 ? `₹${dueVal.toLocaleString()} Due` : booking.paymentMode || 'CASH'}
                        </p>
                      </div>
                      <div>
                        <p className="text-[8px] font-black uppercase opacity-60">Valid Till</p>
                        <p className={`text-[11px] font-black font-mono ${textColor}`}>
                          {new Date(booking.endDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: '2-digit' })}
                        </p>
                      </div>
                    </div>

                    {/* Full Option Buttons */}
                    <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-gray-500/15">
                      {dueVal > 0 && booking.status !== 'CANCELLED' && (
                        <button type="button" onClick={() => handleOpenInstallmentModal(booking)} className="px-2.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-[10px] flex items-center gap-1 cursor-pointer">
                          <Coins className="w-3 h-3" /> किश्त भरें
                        </button>
                      )}
                      {!isRestricted && (
                        <button type="button" onClick={() => handleEdit(booking)} className="px-2.5 py-1.5 rounded-lg bg-amber-500/15 border border-amber-500/35 text-amber-600 dark:text-amber-300 hover:bg-amber-500 hover:text-white font-black text-[10px] flex items-center gap-1 cursor-pointer">
                          <Edit3 className="w-3 h-3" /> Edit
                        </button>
                      )}
                      <button type="button" onClick={() => handleViewReceipt(booking)} className="px-2.5 py-1.5 rounded-lg bg-brand-500/10 border border-brand-500/30 text-brand-600 dark:text-brand-400 hover:bg-brand-600 hover:text-white font-black text-[10px] flex items-center gap-1 cursor-pointer">
                        <Eye className="w-3 h-3" /> Receipt
                      </button>
                      {member && (
                        <button type="button" onClick={() => handleOpenActivation(member)} className="px-2.5 py-1.5 rounded-lg bg-indigo-500/10 border border-indigo-500/30 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-600 hover:text-white font-black text-[10px] flex items-center gap-1 cursor-pointer">
                          <Zap className="w-3 h-3" /> Renew
                        </button>
                      )}
                      {member && (
                        <button type="button" onClick={() => handleDirectJpgDownload(booking, member)} className="p-1.5 rounded-lg bg-teal-500/10 border border-teal-500/30 text-teal-600 dark:text-teal-400 hover:bg-teal-600 hover:text-white cursor-pointer" title="Download Receipt JPG">
                          <Download className="w-3.5 h-3.5" />
                        </button>
                      )}
                      {member && (
                        <button type="button" onClick={() => handleWhatsAppShare(booking, member)} className="p-1.5 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-600 hover:text-white cursor-pointer" title="WhatsApp Receipt">
                          <MessageCircle className="w-3.5 h-3.5" />
                        </button>
                      )}
                      {!isRestricted && (
                        booking.status === 'CANCELLED' ? (
                          <button type="button" onClick={() => handleOpenRestoreModal(booking)} className="p-1.5 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-600 hover:bg-emerald-500 hover:text-white cursor-pointer" title="Restore Membership">
                            <RotateCcw className="w-3.5 h-3.5" />
                          </button>
                        ) : (
                          <button type="button" onClick={() => handleOpenCancelModal(booking)} className="p-1.5 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-500 hover:bg-rose-500 hover:text-white cursor-pointer" title="Cancel Membership">
                            <Ban className="w-3.5 h-3.5" />
                          </button>
                        )
                      )}
                      {!isRestricted && (
                        <button type="button" onClick={() => handleDelete(booking)} className="p-1.5 rounded-lg bg-red-500/10 border border-red-500/30 text-red-500 hover:bg-red-600 hover:text-white cursor-pointer ml-auto" title="Delete Record">
                          <Trash2 className="w-3.5 h-3.5" />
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

      {/* SPLIT ID CARD VIEW */}
      {viewMode === 'SPLIT_ID' && (
        <div className="space-y-4">
          {groupedData.length === 0 ? (
            <div className={`p-10 rounded-xl border text-center ${cardBg}`}>
              <AlertCircle className="w-10 h-10 mx-auto opacity-30 mb-2" />
              <p className="font-bold text-xs opacity-60">No members found matching your filters.</p>
            </div>
          ) : (
            groupedData.slice(0, visibleLimitSize).map(group => {
              const member = group.user;
              const memberKey = member?.id || group.bookings[0]?.userId || 'unknown';
              const activeBookingId = splitSelectedBookings[memberKey];
              const booking = group.bookings.find(b => b.id === activeBookingId) || group.bookings[0];
              if (!booking) return null;

              const cleanSeat = formatCleanSeatNumber(booking.seatId || group.seatNumber, seats);
              const paidVal = booking.paidAmount !== undefined ? booking.paidAmount : booking.amount;
              const totalVal = booking.totalFeeAmount || booking.amount;
              const dueVal = Number(booking.dueAmount || 0);
              const isRestricted = Boolean(appSettings?.gov?.membershipEditPageLock && currentUser.role === Role.ADMIN);
              const splitCardNodeId = `split-id-card-${memberKey}`;
              const directPhoto = member?.photoUrl ? convertGoogleDriveUrlToDirect(member.photoUrl) : '';

              return (
                <div key={memberKey} className={`rounded-2xl border p-3 sm:p-4 grid grid-cols-1 xl:grid-cols-12 gap-4 items-stretch ${cardBg}`}>
                  {/* LEFT PANE: Visual Split ID Card + 1-Click Card Exports */}
                  <div className="xl:col-span-6 flex flex-col justify-between gap-2.5 min-w-0">
                    <div
                      id={splitCardNodeId}
                      className="rounded-2xl overflow-hidden border border-slate-700/60 bg-slate-950 text-white shadow-xl flex flex-col justify-between"
                    >
                      {/* Top Strip */}
                      <div className="px-4 py-2.5 bg-slate-900 border-b border-white/10 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <div className="w-7 h-7 rounded-lg bg-amber-500/20 border border-amber-500/40 flex items-center justify-center shrink-0">
                            <Shield className="w-4 h-4 text-amber-400" />
                          </div>
                          <div className="min-w-0">
                            <p className="text-[11px] font-black uppercase tracking-tight truncate text-white">
                              {appSettings?.app_name || 'SUPER 100 LIBRARY'}
                            </p>
                            <p className="text-[8px] font-bold uppercase tracking-widest text-amber-400">
                              Official Split ID Card • {group.allocationCategory || 'MEMBER'}
                            </p>
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <span className={`px-2 py-0.5 rounded-full text-[8.5px] font-black uppercase ${
                            booking.status === 'APPROVED' && group.isActive
                              ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                              : booking.status === 'CANCELLED'
                                ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                                : 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                          }`}>
                            {booking.status === 'APPROVED' && group.isActive ? 'ACTIVE PASS' : booking.status}
                          </span>
                        </div>
                      </div>

                      {/* Middle Split Zone: Portrait Photo Left + Core Details & QR Right */}
                      <div className="p-4 flex flex-col sm:flex-row gap-4 items-center sm:items-stretch">
                        <div className="flex flex-col items-center gap-2 shrink-0">
                          <div
                            onClick={() => member && openStudentPhotoLightbox({
                              photoUrl: member.photoUrl || '',
                              studentName: member.name,
                              studentPhone: member.phone,
                              user: member,
                              seatNumber: cleanSeat || undefined,
                              cabinId: group.cabinId || undefined,
                              expiryDate: booking.endDate,
                              status: group.isActive ? 'ACTIVE' : 'EXPIRED',
                              booking
                            })}
                            className="w-24 h-28 rounded-xl overflow-hidden border-2 border-amber-400/50 bg-slate-900 flex items-center justify-center font-black text-2xl text-amber-400 cursor-pointer shadow-lg hover:scale-105 transition-transform"
                            title="Click to enlarge member photo"
                          >
                            {directPhoto ? (
                              <img
                                src={directPhoto}
                                alt={member?.name || 'Member'}
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-cover"
                                onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = 'none'; }}
                              />
                            ) : (
                              (member?.name || '?').charAt(0).toUpperCase()
                            )}
                          </div>
                          <span className="text-[9px] font-mono font-bold text-slate-400">
                            ID: @{member?.username || member?.phone || 'N/A'}
                          </span>
                        </div>

                        <div className="flex-1 min-w-0 flex flex-col justify-between gap-2 w-full">
                          <div className="flex items-start justify-between gap-2 border-b border-white/10 pb-2">
                            <div className="min-w-0">
                              <p className="text-[8px] font-black uppercase tracking-widest text-slate-400">Member Name</p>
                              <h4 className="text-base font-black uppercase tracking-tight text-white truncate">
                                {member?.name || 'Unknown Member'}
                              </h4>
                              <p className="text-[11px] font-mono text-cyan-300 font-bold">+91 {member?.phone || 'N/A'}</p>
                            </div>
                            <div className="p-1 bg-white rounded-lg shrink-0 shadow-md">
                              <OfflineQrImg
                                value={`S100-MEMBER-${member?.id || member?.phone || booking.userId}`}
                                size={160}
                                darkColor="#000000"
                                lightColor="#ffffff"
                                alt="Member QR"
                                className="w-14 h-14 object-contain"
                              />
                            </div>
                          </div>

                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-left tabular-nums">
                            <div className="p-1.5 rounded-lg bg-white/5 border border-white/10">
                              <p className="text-[7px] font-black uppercase text-slate-400">Seat / Cabin</p>
                              <p className="text-[10px] font-black text-amber-300 truncate">
                                {cleanSeat ? `#${cleanSeat}` : 'General'} {group.cabinId ? `(${group.cabinId})` : ''}
                              </p>
                            </div>
                            <div className="p-1.5 rounded-lg bg-white/5 border border-white/10">
                              <p className="text-[7px] font-black uppercase text-slate-400">Receipt Sl.</p>
                              <p className="text-[10px] font-black font-mono text-white truncate">#{booking.receiptNo || 'N/A'}</p>
                            </div>
                            <div className="p-1.5 rounded-lg bg-white/5 border border-white/10">
                              <p className="text-[7px] font-black uppercase text-slate-400">Start Date</p>
                              <p className="text-[10px] font-bold font-mono text-slate-200">{new Date(booking.startDate).toLocaleDateString('en-IN')}</p>
                            </div>
                            <div className="p-1.5 rounded-lg bg-white/5 border border-white/10">
                              <p className="text-[7px] font-black uppercase text-slate-400">Valid Till</p>
                              <p className="text-[10px] font-black font-mono text-emerald-400">{new Date(booking.endDate).toLocaleDateString('en-IN')}</p>
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Card Footer */}
                      <div className="px-4 py-1.5 bg-black/50 border-t border-white/10 flex flex-wrap items-center justify-between gap-2 text-[8.5px] font-bold text-slate-400">
                        <span>Mgr: {group.managerName || 'Authorized Admin'} • PIN: {member?.pin || '****'}</span>
                        <span className="font-mono text-amber-300">Paid: ₹{paidVal.toLocaleString()} {dueVal > 0 ? `• Due: ₹${dueVal.toLocaleString()}` : '• FULL'}</span>
                      </div>
                    </div>

                    {/* Split Card Download Bar */}
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleExportSplitIdCard(splitCardNodeId, member?.name || 'Member', 'JPG')}
                        disabled={downloadingIdKey === `${splitCardNodeId}_JPG`}
                        className="flex-1 py-1.5 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-[10px] font-black uppercase tracking-wider flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        {downloadingIdKey === `${splitCardNodeId}_JPG` ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ImageIcon className="w-3.5 h-3.5 text-amber-400" />}
                        <span>Save ID Card JPG</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleExportSplitIdCard(splitCardNodeId, member?.name || 'Member', 'PRINT')}
                        className="flex-1 py-1.5 px-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-[10px] font-black uppercase tracking-wider flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Printer className="w-3.5 h-3.5" />
                        <span>Print ID Card</span>
                      </button>
                    </div>
                  </div>

                  {/* RIGHT PANE: Complete Action Command Deck & Session Switcher */}
                  <div className="xl:col-span-6 flex flex-col justify-between gap-3 min-w-0">
                    {/* Session Switcher if member has multiple bookings */}
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className={`text-[10px] font-black uppercase tracking-wider ${subTextColor}`}>
                          Management & Session Controls ({group.bookings.length} Records)
                        </span>
                        <div className="flex items-center gap-1.5">
                          {getDaysRemainingHtml(booking.endDate)}
                          <span className={`px-2 py-0.5 rounded-full text-[9px] font-black ${getStatusColor(booking.status)}`}>
                            {booking.bookingType}
                          </span>
                        </div>
                      </div>

                      {group.bookings.length > 1 && (
                        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 custom-scrollbar">
                          {group.bookings.map((bk, bIdx) => (
                            <button
                              key={bk.id}
                              type="button"
                              onClick={() => setSplitSelectedBookings(prev => ({ ...prev, [memberKey]: bk.id }))}
                              className={`px-2.5 py-1 rounded-lg text-[9.5px] font-black uppercase shrink-0 border transition-all cursor-pointer ${
                                booking.id === bk.id
                                  ? 'bg-brand-600 text-white border-brand-600'
                                  : isLuxury || isRoyal
                                    ? 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10'
                                    : 'bg-slate-100 border-slate-200 text-slate-700 hover:bg-slate-200'
                              }`}
                            >
                              {bIdx === 0 ? 'Current' : `#${bIdx + 1}`} • Rcpt #{bk.receiptNo || bk.id.slice(-4)} ({bk.status})
                            </button>
                          ))}
                        </div>
                      )}

                      {/* Financial & Plan Summary Tiles */}
                      <div className={`grid grid-cols-2 sm:grid-cols-4 gap-2 p-2.5 rounded-xl border tabular-nums ${isLuxury || isRoyal ? 'bg-black/30 border-white/10' : 'bg-slate-50 border-slate-200'}`}>
                        <div>
                          <p className="text-[8px] font-black uppercase opacity-60">Paid Amount</p>
                          <p className={`text-xs font-black ${textColor}`}>₹{paidVal.toLocaleString()}</p>
                        </div>
                        <div>
                          <p className="text-[8px] font-black uppercase opacity-60">Total Fee</p>
                          <p className={`text-xs font-black ${textColor}`}>₹{totalVal.toLocaleString()}</p>
                        </div>
                        <div>
                          <p className="text-[8px] font-black uppercase opacity-60">Pending Due</p>
                          <p className={`text-xs font-black ${dueVal > 0 ? 'text-rose-500' : 'text-emerald-500'}`}>
                            {dueVal > 0 ? `₹${dueVal.toLocaleString()}` : 'CLEARED'}
                          </p>
                        </div>
                        <div>
                          <p className="text-[8px] font-black uppercase opacity-60">Payment Mode</p>
                          <p className={`text-xs font-black ${textColor}`}>{booking.paymentMode || 'CASH'}</p>
                        </div>
                      </div>
                    </div>

                    {/* All Action Option Buttons */}
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      {dueVal > 0 && booking.status !== 'CANCELLED' && (
                        <button type="button" onClick={() => handleOpenInstallmentModal(booking)} className="px-3 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-[10.5px] flex items-center justify-center gap-1.5 cursor-pointer shadow-xs">
                          <Coins className="w-3.5 h-3.5" /> Pay किश्त
                        </button>
                      )}
                      {!isRestricted && (
                        <button type="button" onClick={() => handleEdit(booking)} className="px-3 py-2 rounded-xl bg-amber-500/15 border border-amber-500/40 text-amber-600 dark:text-amber-300 hover:bg-amber-500 hover:text-white font-black text-[10.5px] flex items-center justify-center gap-1.5 cursor-pointer">
                          <Edit3 className="w-3.5 h-3.5" /> Edit Record
                        </button>
                      )}
                      {member && (
                        <button type="button" onClick={() => handleOpenActivation(member)} className="px-3 py-2 rounded-xl bg-indigo-500/15 border border-indigo-500/35 text-indigo-600 dark:text-indigo-300 hover:bg-indigo-600 hover:text-white font-black text-[10.5px] flex items-center justify-center gap-1.5 cursor-pointer">
                          <Zap className="w-3.5 h-3.5" /> Renew / Plan
                        </button>
                      )}
                      <button type="button" onClick={() => handleViewReceipt(booking)} className="px-3 py-2 rounded-xl bg-brand-500/15 border border-brand-500/35 text-brand-600 dark:text-brand-300 hover:bg-brand-600 hover:text-white font-black text-[10.5px] flex items-center justify-center gap-1.5 cursor-pointer">
                        <Eye className="w-3.5 h-3.5" /> View Receipt
                      </button>
                      {member && (
                        <button type="button" onClick={() => handleDirectJpgDownload(booking, member)} className="px-3 py-2 rounded-xl bg-teal-500/15 border border-teal-500/35 text-teal-600 dark:text-teal-300 hover:bg-teal-600 hover:text-white font-black text-[10.5px] flex items-center justify-center gap-1.5 cursor-pointer">
                          <Download className="w-3.5 h-3.5" /> Receipt JPG
                        </button>
                      )}
                      {member && (
                        <button type="button" onClick={() => handleWhatsAppShare(booking, member)} className="px-3 py-2 rounded-xl bg-emerald-500/15 border border-emerald-500/35 text-emerald-600 dark:text-emerald-300 hover:bg-emerald-600 hover:text-white font-black text-[10.5px] flex items-center justify-center gap-1.5 cursor-pointer">
                          <MessageCircle className="w-3.5 h-3.5" /> WhatsApp
                        </button>
                      )}
                      {member?.phone && (
                        <a href={`tel:${member.phone}`} className="px-3 py-2 rounded-xl bg-sky-500/15 border border-sky-500/35 text-sky-600 dark:text-sky-300 hover:bg-sky-600 hover:text-white font-black text-[10.5px] flex items-center justify-center gap-1.5">
                          <Phone className="w-3.5 h-3.5" /> Call Member
                        </a>
                      )}
                      {!isRestricted && (
                        booking.status === 'CANCELLED' ? (
                          <button type="button" onClick={() => handleOpenRestoreModal(booking)} className="px-3 py-2 rounded-xl bg-emerald-500/15 border border-emerald-500/35 text-emerald-600 hover:bg-emerald-600 hover:text-white font-black text-[10.5px] flex items-center justify-center gap-1.5 cursor-pointer">
                            <RotateCcw className="w-3.5 h-3.5" /> Restore
                          </button>
                        ) : (
                          <button type="button" onClick={() => handleOpenCancelModal(booking)} className="px-3 py-2 rounded-xl bg-rose-500/15 border border-rose-500/35 text-rose-500 hover:bg-rose-600 hover:text-white font-black text-[10.5px] flex items-center justify-center gap-1.5 cursor-pointer">
                            <Ban className="w-3.5 h-3.5" /> Cancel
                          </button>
                        )
                      )}
                      {!isRestricted && (
                        <button type="button" onClick={() => handleDelete(booking)} className="px-3 py-2 rounded-xl bg-red-500/15 border border-red-500/35 text-red-500 hover:bg-red-600 hover:text-white font-black text-[10.5px] flex items-center justify-center gap-1.5 cursor-pointer">
                          <Trash2 className="w-3.5 h-3.5" /> Delete
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* PHOTO ROSTER VIEW */}
      {viewMode === 'PHOTO' && (
        <div className="space-y-3">
          {groupedData.length === 0 ? (
            <div className={`p-10 rounded-xl border text-center ${cardBg}`}>
              <AlertCircle className="w-10 h-10 mx-auto opacity-30 mb-2" />
              <p className="font-bold text-xs opacity-60">No members found matching your filters.</p>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
              {groupedData.slice(0, visibleLimitSize).map(group => {
                const member = group.user;
                const booking = group.bookings[0];
                if (!booking) return null;
                const cleanSeat = formatCleanSeatNumber(group.seatNumber || booking.seatId, seats);
                const directPhoto = member?.photoUrl ? convertGoogleDriveUrlToDirect(member.photoUrl) : '';
                const isRestricted = Boolean(appSettings?.gov?.membershipEditPageLock && currentUser.role === Role.ADMIN);

                return (
                  <div key={member?.id || booking.id} className={`rounded-2xl border overflow-hidden flex flex-col justify-between ${cardBg}`}>
                    <div
                      onClick={() => member && openStudentPhotoLightbox({
                        photoUrl: member.photoUrl || '',
                        studentName: member.name,
                        studentPhone: member.phone,
                        user: member,
                        seatNumber: cleanSeat || undefined,
                        cabinId: group.cabinId || undefined,
                        expiryDate: booking.endDate,
                        status: group.isActive ? 'ACTIVE' : 'EXPIRED',
                        booking
                      })}
                      className="relative aspect-[4/4.2] bg-slate-900 flex items-center justify-center overflow-hidden cursor-pointer group"
                      title="Click to inspect full photo"
                    >
                      {directPhoto ? (
                        <img
                          src={directPhoto}
                          alt={member?.name || 'Member'}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                          onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = 'none'; }}
                        />
                      ) : (
                        <span className="text-4xl font-black text-slate-600">{(member?.name || '?').charAt(0).toUpperCase()}</span>
                      )}

                      {/* Corner Seat Number Badge */}
                      {cleanSeat && (
                        <div className="absolute top-2 right-2 px-2 py-0.5 rounded-lg bg-slate-950/90 text-amber-400 border border-amber-500/40 text-[10px] font-black shadow-md">
                          #{cleanSeat}
                        </div>
                      )}

                      {/* Status Badge Top-Left */}
                      <div className={`absolute top-2 left-2 px-1.5 py-0.5 rounded-md text-[8.5px] font-black uppercase ${
                        group.isActive ? 'bg-emerald-600 text-white' : booking.status === 'CANCELLED' ? 'bg-rose-600 text-white' : 'bg-amber-600 text-white'
                      }`}>
                        {group.isActive ? 'LIVE' : booking.status}
                      </div>

                      {/* Bottom Gradient Name Strip */}
                      <div className="absolute inset-x-0 bottom-0 p-2 bg-gradient-to-t from-black/90 via-black/60 to-transparent text-white">
                        <p className="text-xs font-black uppercase truncate">{member?.name || 'Unknown'}</p>
                        <p className="text-[9.5px] font-mono text-slate-300 truncate">{member?.phone || 'N/A'}</p>
                      </div>
                    </div>

                    <div className="p-2 flex flex-wrap items-center justify-between gap-1">
                      {!isRestricted && (
                        <button type="button" onClick={() => handleEdit(booking)} className="p-1.5 rounded-lg bg-amber-500/15 text-amber-600 dark:text-amber-300 hover:bg-amber-500 hover:text-white cursor-pointer" title="Edit">
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <button type="button" onClick={() => handleViewReceipt(booking)} className="p-1.5 rounded-lg bg-brand-500/15 text-brand-600 dark:text-brand-300 hover:bg-brand-600 hover:text-white cursor-pointer" title="View Receipt">
                        <Eye className="w-3.5 h-3.5" />
                      </button>
                      {member && (
                        <button type="button" onClick={() => handleOpenActivation(member)} className="p-1.5 rounded-lg bg-indigo-500/15 text-indigo-600 dark:text-indigo-300 hover:bg-indigo-600 hover:text-white cursor-pointer" title="Renew / Activate">
                          <Zap className="w-3.5 h-3.5" />
                        </button>
                      )}
                      {member && (
                        <button type="button" onClick={() => handleWhatsAppShare(booking, member)} className="p-1.5 rounded-lg bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 hover:bg-emerald-600 hover:text-white cursor-pointer" title="WhatsApp">
                          <MessageCircle className="w-3.5 h-3.5" />
                        </button>
                      )}
                      {Number(booking.dueAmount || 0) > 0 && booking.status !== 'CANCELLED' && (
                        <button type="button" onClick={() => handleOpenInstallmentModal(booking)} className="p-1.5 rounded-lg bg-amber-500 text-slate-950 font-black cursor-pointer" title="Pay Installment">
                          <Coins className="w-3.5 h-3.5" />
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

      {/* Load More for Non-Table Views */}
      {viewMode !== 'TABLE' && (
        <LoadNextBatchBar
          shownCount={editBatch.shownCount}
          totalCount={editBatch.totalCount}
          remainingCount={editBatch.remainingCount}
          nextBatchSize={editBatch.nextBatchSize}
          hasMore={editBatch.hasMore}
          isSearchBypassActive={editBatch.isSearchBypassActive}
          canCollapse={editBatch.canCollapse}
          batchSize={editBatch.batchSize}
          itemLabel="members"
          theme={theme}
          onLoadNext={editBatch.loadNextBatch}
          onCollapse={editBatch.resetToInitial}
        />
      )}

      {/* Edit Modal */}
      {editingBooking && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-[100] flex items-center justify-center p-3 sm:p-4 animate-in fade-in duration-200">
          <div className={`w-full max-w-md rounded-2xl border shadow-2xl overflow-hidden ${cardBg}`}>
            <div className="p-3.5 sm:p-4 border-b border-gray-100/10 flex justify-between items-center">
              <div className="flex items-center gap-2.5">
                <div className={`p-1.5 rounded-lg ${isLuxury ? 'bg-amber-900/30 text-amber-500' : 'bg-brand-50 text-brand-600'}`}>
                  <Edit3 className="w-4 h-4" />
                </div>
                <div>
                  <h3 className={`text-base font-bold ${textColor}`}>Edit Booking</h3>
                  <p className={`text-[9px] ${subTextColor}`}>ID: {editingBooking.id}</p>
                </div>
              </div>
              <button onClick={() => setEditingBooking(null)} className="p-1.5 hover:bg-white/10 rounded-full transition-colors">
                <X className="w-4 h-4 opacity-50" />
              </button>
            </div>

            <div className="p-3.5 sm:p-4 space-y-3.5">
              {/* Dates & Receipt Header Row */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div>
                  <label className={`text-[9px] font-black uppercase tracking-wider mb-1 block ${subTextColor}`}>Start Date</label>
                  <input 
                    type="date" 
                    className={`w-full px-3 py-1.5 rounded-lg border outline-none text-xs font-bold ${inputBg}`}
                    value={editFormData.startDate?.split('T')[0] || ''}
                    onChange={e => setEditFormData({...editFormData, startDate: new Date(e.target.value).toISOString()})}
                  />
                </div>
                <div>
                  <label className={`text-[9px] font-black uppercase tracking-wider mb-1 block ${subTextColor}`}>End Date</label>
                  <input 
                    type="date" 
                    className={`w-full px-3 py-1.5 rounded-lg border outline-none text-xs font-bold ${inputBg}`}
                    value={editFormData.endDate?.split('T')[0] || ''}
                    onChange={e => setEditFormData({...editFormData, endDate: new Date(e.target.value).toISOString()})}
                  />
                </div>
                <div>
                  <label className={`text-[9px] font-black uppercase tracking-wider mb-1 block ${subTextColor}`}>Receipt No</label>
                  <input 
                    type="text" 
                    className={`w-full px-3 py-1.5 rounded-lg border outline-none text-xs font-bold ${inputBg}`}
                    value={editFormData.receiptNo || ''}
                    onChange={e => setEditFormData({...editFormData, receiptNo: e.target.value})}
                  />
                </div>
              </div>

              {/* Master Fee & Installment Controller Card */}
              <div className={`p-3.5 sm:p-4 rounded-2xl border transition-all ${
                editFormData.hasInstallments
                  ? 'bg-amber-500/10 border-amber-500/30'
                  : (isLuxury || isRoyal) ? 'bg-black/20 border-white/5' : 'bg-slate-50 border-slate-200'
              }`}>
                {/* Total Fee & Installment Switch Bar */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-white/5">
                  <div className="flex-1">
                    <label className="text-[10px] font-black uppercase tracking-wider text-amber-500 flex items-center gap-1 mb-1">
                      <span>कुल कोर्स फीस (Total Course Fee ₹)</span>
                    </label>
                    <div className="relative">
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm font-black text-amber-500">₹</span>
                      <input 
                        type="number" 
                        min={0}
                        className={`w-full pl-7 pr-3 py-1.5 rounded-xl border outline-none text-sm font-black ${inputBg}`}
                        value={editFormData.totalFeeAmount ?? editFormData.amount ?? 0}
                        onChange={e => {
                          const newTot = Math.max(0, Number(e.target.value));
                          setEditFormData(prev => {
                            const isInst = Boolean(prev.hasInstallments);
                            const currentPaid = Number(prev.paidAmount !== undefined ? prev.paidAmount : (isInst ? 0 : newTot));
                            const pd = isInst ? Math.min(newTot, currentPaid) : newTot;
                            const due = isInst ? Math.max(0, newTot - pd) : 0;
                            const mode = prev.paymentMode || 'CASH';

                            let cash = 0;
                            let online = 0;
                            if (mode === 'CASH') {
                              cash = pd;
                              online = 0;
                            } else if (mode === 'ONLINE') {
                              online = pd;
                              cash = 0;
                            } else if (mode === 'SPLIT') {
                              const curCash = Number(prev.cashAmount || 0);
                              cash = Math.min(curCash, pd);
                              online = Math.max(0, pd - cash);
                            }

                            return {
                              ...prev,
                              amount: newTot,
                              totalFeeAmount: newTot,
                              paidAmount: pd,
                              dueAmount: due,
                              cashAmount: cash,
                              onlineAmount: online,
                              installmentStatus: isInst ? (due === 0 ? 'PAID_IN_FULL' : 'PENDING_DUE') : undefined
                            };
                          });
                        }}
                      />
                    </div>
                  </div>

                  {/* Installment Toggle Switch */}
                  <div className="flex items-center justify-between sm:justify-end gap-3 pt-1 sm:pt-0">
                    <div>
                      <div className="flex items-center gap-1.5">
                        <span className={`text-[11px] font-black uppercase ${textColor}`}>
                          किश्त सुविधा (Installments)
                        </span>
                        {editFormData.hasInstallments ? (
                          <span className="px-1.5 py-0.5 rounded text-[7.5px] font-black bg-amber-500 text-slate-950 uppercase">
                            किश्त मोड
                          </span>
                        ) : (
                          <span className="px-1.5 py-0.5 rounded text-[7.5px] font-bold bg-white/10 text-slate-400 uppercase">
                            पूर्ण भुगतान
                          </span>
                        )}
                      </div>
                      <p className={`text-[8.5px] ${subTextColor}`}>
                        {editFormData.hasInstallments ? 'आंशिक भुगतान और बकाया ट्रैक होगा' : 'पूरी फीस एक बार में जमा'}
                      </p>
                    </div>

                    <label className="relative inline-flex items-center cursor-pointer shrink-0">
                      <input
                        type="checkbox"
                        checked={Boolean(editFormData.hasInstallments)}
                        onChange={e => {
                          const enabled = e.target.checked;
                          const currentTot = Number(editFormData.totalFeeAmount ?? editFormData.amount ?? 0);
                          
                          setEditFormData(prev => {
                            let pd = currentTot;
                            let due = 0;
                            let nextDue = '';
                            let notes = '';

                            if (enabled) {
                              // If enabling installments, default paid to half (or keep existing paid if valid and less than total)
                              const prevPaid = Number(prev.paidAmount !== undefined ? prev.paidAmount : currentTot);
                              pd = (prevPaid > 0 && prevPaid < currentTot) ? prevPaid : Math.round(currentTot / 2);
                              due = Math.max(0, currentTot - pd);
                              
                              const d = new Date(prev.startDate || MockDb.getISTDate().split('T')[0]);
                              d.setDate(d.getDate() + 15);
                              nextDue = prev.nextDueDate || d.toISOString().split('T')[0];
                              notes = prev.installmentNotes || 'बाकी फीस देय तिथि तक जमा होगी';
                            }

                            const mode = prev.paymentMode || 'CASH';
                            let cash = 0;
                            let online = 0;
                            if (mode === 'CASH') {
                              cash = pd;
                              online = 0;
                            } else if (mode === 'ONLINE') {
                              online = pd;
                              cash = 0;
                            } else if (mode === 'SPLIT') {
                              cash = Math.floor(pd / 2);
                              online = pd - cash;
                            }

                            return {
                              ...prev,
                              hasInstallments: enabled,
                              totalFeeAmount: currentTot,
                              amount: currentTot,
                              paidAmount: pd,
                              dueAmount: due,
                              cashAmount: cash,
                              onlineAmount: online,
                              nextDueDate: nextDue,
                              installmentNotes: notes,
                              installmentStatus: enabled ? (due === 0 ? 'PAID_IN_FULL' : 'PENDING_DUE') : undefined
                            };
                          });
                        }}
                        className="sr-only peer"
                      />
                      <div className="w-11 h-6 bg-gray-600 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-amber-500"></div>
                    </label>
                  </div>
                </div>

                {/* If Installment is ON: Show Paid, Due, Next Due Date & Notes */}
                {editFormData.hasInstallments && (
                  <div className="mt-3.5 space-y-3 animate-in fade-in duration-200">
                    {/* Visual Financial Summary Cards */}
                    <div className="grid grid-cols-3 gap-2 text-center">
                      <div className="p-2 rounded-xl bg-white/5 border border-white/10">
                        <p className={`text-[8px] font-black uppercase ${subTextColor}`}>कुल फीस (Total)</p>
                        <p className={`text-xs sm:text-sm font-black ${textColor}`}>
                          ₹{Number(editFormData.totalFeeAmount ?? editFormData.amount ?? 0).toLocaleString()}
                        </p>
                      </div>
                      <div className="p-2 rounded-xl bg-emerald-500/10 border border-emerald-500/30">
                        <p className="text-[8px] font-black uppercase text-emerald-400">अब तक जमा (Paid)</p>
                        <p className="text-xs sm:text-sm font-black text-emerald-400">
                          ₹{Number(editFormData.paidAmount !== undefined ? editFormData.paidAmount : (editFormData.hasInstallments ? Math.max(0, Number(editFormData.totalFeeAmount || editFormData.amount || 0) - Number(editFormData.dueAmount || 0)) : (editFormData.totalFeeAmount || editFormData.amount || 0))).toLocaleString()}
                        </p>
                      </div>
                      <div className="p-2 rounded-xl bg-rose-500/10 border border-rose-500/30">
                        <p className="text-[8px] font-black uppercase text-rose-400">शेष बकाया (Due)</p>
                        <p className="text-xs sm:text-sm font-black text-rose-400">
                          ₹{Number(editFormData.dueAmount !== undefined ? editFormData.dueAmount : Math.max(0, Number(editFormData.totalFeeAmount || editFormData.amount || 0) - Number(editFormData.paidAmount || 0))).toLocaleString()}
                        </p>
                      </div>
                    </div>

                    {/* Paid Amount Input + Quick Chips */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div>
                        <label className="text-[9.5px] font-black uppercase text-emerald-400 block mb-1">
                          अब तक जमा राशि (Paid Amount ₹)
                        </label>
                        <div className="relative">
                          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-black text-emerald-400">₹</span>
                          <input
                            type="number"
                            min={0}
                            max={editFormData.totalFeeAmount ?? editFormData.amount ?? 0}
                            value={editFormData.paidAmount !== undefined ? editFormData.paidAmount : (editFormData.hasInstallments ? Math.max(0, Number(editFormData.totalFeeAmount || editFormData.amount || 0) - Number(editFormData.dueAmount || 0)) : (editFormData.totalFeeAmount ?? editFormData.amount ?? 0))}
                            onChange={e => {
                              const newPaid = Math.max(0, Number(e.target.value));
                              const tot = Number(editFormData.totalFeeAmount ?? editFormData.amount ?? 0);
                              const cappedPaid = Math.min(tot, newPaid);
                              const due = Math.max(0, tot - cappedPaid);

                              setEditFormData(prev => {
                                const mode = prev.paymentMode || 'CASH';
                                let cash = 0;
                                let online = 0;
                                if (mode === 'CASH') {
                                  cash = cappedPaid;
                                  online = 0;
                                } else if (mode === 'ONLINE') {
                                  online = cappedPaid;
                                  cash = 0;
                                } else if (mode === 'SPLIT') {
                                  cash = Math.min(Number(prev.cashAmount || 0), cappedPaid);
                                  online = Math.max(0, cappedPaid - cash);
                                }

                                return {
                                  ...prev,
                                  paidAmount: cappedPaid,
                                  dueAmount: due,
                                  cashAmount: cash,
                                  onlineAmount: online,
                                  installmentStatus: due === 0 ? 'PAID_IN_FULL' : 'PENDING_DUE'
                                };
                              });
                            }}
                            className={`w-full pl-7 pr-3 py-1.5 rounded-lg text-xs font-bold border ${inputBg}`}
                          />
                        </div>

                        {/* Quick Percentage Presets */}
                        {(() => {
                          const tot = Number(editFormData.totalFeeAmount ?? editFormData.amount ?? 0);
                          return (
                            <div className="flex flex-wrap gap-1 mt-1.5">
                              {[
                                { label: '50% किश्त', amt: Math.round(tot * 0.5) },
                                { label: '25% टोकन', amt: Math.round(tot * 0.25) },
                                { label: 'पूर्ण (Full)', amt: tot }
                              ].filter(c => c.amt > 0 && c.amt <= tot).map((c, i) => (
                                <button
                                  key={i}
                                  type="button"
                                  onClick={() => {
                                    const due = Math.max(0, tot - c.amt);
                                    setEditFormData(prev => {
                                      const mode = prev.paymentMode || 'CASH';
                                      let cash = 0;
                                      let online = 0;
                                      if (mode === 'CASH') {
                                        cash = c.amt;
                                        online = 0;
                                      } else if (mode === 'ONLINE') {
                                        online = c.amt;
                                        cash = 0;
                                      } else if (mode === 'SPLIT') {
                                        cash = Math.floor(c.amt / 2);
                                        online = c.amt - cash;
                                      }

                                      return {
                                        ...prev,
                                        paidAmount: c.amt,
                                        dueAmount: due,
                                        cashAmount: cash,
                                        onlineAmount: online,
                                        installmentStatus: due === 0 ? 'PAID_IN_FULL' : 'PENDING_DUE'
                                      };
                                    });
                                  }}
                                  className="px-2 py-0.5 rounded text-[8.5px] font-bold border border-white/10 hover:bg-white/10 text-slate-300"
                                >
                                  {c.label} (₹{c.amt})
                                </button>
                              ))}
                            </div>
                          );
                        })()}
                      </div>

                      <div>
                        <label className="text-[9.5px] font-black uppercase text-rose-400 block mb-1">
                          शेष बकाया राशि (Due Amount ₹)
                        </label>
                        <div className={`px-3 py-2 rounded-lg text-sm font-black border border-rose-500/30 bg-rose-500/10 text-rose-400 flex items-center justify-between`}>
                          <span>₹{(editFormData.dueAmount ?? 0).toLocaleString()}</span>
                          <span className="text-[8px] font-bold uppercase px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-300">
                            Auto Calculated
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Next Due Date & Notes */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1 border-t border-white/5">
                      <div>
                        <label className={`text-[9px] font-black uppercase ${subTextColor} block mb-1`}>
                          कब तक देंगे? (Next Due Date)
                        </label>
                        <input
                          type="date"
                          value={editFormData.nextDueDate || ''}
                          onChange={e => setEditFormData(prev => ({ ...prev, nextDueDate: e.target.value }))}
                          className={`w-full px-2.5 py-1.5 rounded-lg text-xs font-bold border ${inputBg}`}
                        />
                      </div>

                      <div>
                        <label className={`text-[9px] font-black uppercase ${subTextColor} block mb-1`}>
                          किश्त विवरण / टिप्पणी (Installment Notes)
                        </label>
                        <input
                          type="text"
                          placeholder="उदा. शेष राशि 10 तारीख को देंगे"
                          value={editFormData.installmentNotes || ''}
                          onChange={e => setEditFormData(prev => ({ ...prev, installmentNotes: e.target.value }))}
                          className={`w-full px-2.5 py-1.5 rounded-lg text-xs font-bold border ${inputBg}`}
                        />
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Payment Mode Selector & Automatic Cash/Online Split Distribution */}
              {(() => {
                const isInst = Boolean(editFormData.hasInstallments);
                const activePaidAmount = isInst 
                  ? Number(editFormData.paidAmount !== undefined ? editFormData.paidAmount : (editFormData.amount || 0))
                  : Number(editFormData.totalFeeAmount ?? editFormData.amount ?? 0);

                return (
                  <div className={`p-3.5 rounded-2xl border ${isLuxury || isRoyal ? 'bg-black/20 border-white/5' : 'bg-slate-50 border-slate-200'} space-y-2.5`}>
                    <div className="flex items-center justify-between">
                      <label className={`text-[10px] font-black uppercase tracking-wider ${subTextColor}`}>
                        भुगतान का माध्यम (Payment Mode)
                      </label>
                      <span className="text-[9px] font-black text-amber-500 bg-amber-500/10 px-2 py-0.5 rounded-full border border-amber-500/20">
                        भुगतान राशि: ₹{activePaidAmount.toLocaleString()}
                      </span>
                    </div>

                    <div className="grid grid-cols-3 gap-2">
                      {(['CASH', 'ONLINE', 'SPLIT'] as PaymentMode[]).map(mode => {
                        const isSelected = (editFormData.paymentMode || 'CASH') === mode;
                        return (
                          <button
                            key={mode}
                            type="button"
                            onClick={() => {
                              let cash = 0;
                              let online = 0;
                              if (mode === 'CASH') {
                                cash = activePaidAmount;
                                online = 0;
                              } else if (mode === 'ONLINE') {
                                online = activePaidAmount;
                                cash = 0;
                              } else if (mode === 'SPLIT') {
                                cash = Math.floor(activePaidAmount / 2);
                                online = activePaidAmount - cash;
                              }

                              setEditFormData(prev => ({
                                ...prev,
                                paymentMode: mode,
                                cashAmount: cash,
                                onlineAmount: online
                              }));
                            }}
                            className={`py-2 rounded-xl text-xs font-black border transition-all cursor-pointer ${
                              isSelected
                                ? 'bg-amber-500 text-slate-950 border-amber-500 shadow-md shadow-amber-500/20'
                                : 'bg-white/5 border-white/10 text-slate-400 hover:text-white'
                            }`}
                          >
                            {mode === 'CASH' ? '💵 नकद (CASH)' : mode === 'ONLINE' ? '📱 ऑनलाइन (UPI)' : '⚡ मिश्रित (SPLIT)'}
                          </button>
                        );
                      })}
                    </div>

                    {/* Split Breakdown Section with Automatic Reciprocal Balancing */}
                    {editFormData.paymentMode === 'SPLIT' && (
                      <div className={`p-2.5 rounded-xl ${isLuxury ? 'bg-amber-500/5 border border-amber-500/20' : 'bg-indigo-500/5 border border-indigo-500/20'} space-y-2 animate-in slide-in-from-top-2 duration-200`}>
                        <div className="grid grid-cols-2 gap-2.5">
                          <div>
                            <label className="text-[8.5px] font-black uppercase tracking-wider mb-1 text-emerald-400 block">
                              नकद भाग (Cash ₹)
                            </label>
                            <input 
                              type="number" 
                              min={0}
                              max={activePaidAmount}
                              className={`w-full px-2.5 py-1.5 rounded-lg border outline-none text-xs font-bold ${inputBg}`}
                              value={editFormData.cashAmount ?? 0}
                              onChange={e => {
                                const val = Math.max(0, Number(e.target.value));
                                const cappedCash = Math.min(activePaidAmount, val);
                                const newOnline = Math.max(0, activePaidAmount - cappedCash);
                                setEditFormData(prev => ({
                                  ...prev,
                                  cashAmount: cappedCash,
                                  onlineAmount: newOnline
                                }));
                              }}
                            />
                          </div>
                          <div>
                            <label className="text-[8.5px] font-black uppercase tracking-wider mb-1 text-indigo-400 block">
                              ऑनलाइन भाग (Online ₹)
                            </label>
                            <input 
                              type="number" 
                              min={0}
                              max={activePaidAmount}
                              className={`w-full px-2.5 py-1.5 rounded-lg border outline-none text-xs font-bold ${inputBg}`}
                              value={editFormData.onlineAmount ?? 0}
                              onChange={e => {
                                const val = Math.max(0, Number(e.target.value));
                                const cappedOnline = Math.min(activePaidAmount, val);
                                const newCash = Math.max(0, activePaidAmount - cappedOnline);
                                setEditFormData(prev => ({
                                  ...prev,
                                  onlineAmount: cappedOnline,
                                  cashAmount: newCash
                                }));
                              }}
                            />
                          </div>
                        </div>

                        <div className="text-[9px] text-gray-400 font-extrabold uppercase tracking-wider flex items-center justify-between px-1 pt-1 border-t border-white/5">
                          <span>₹{editFormData.cashAmount || 0} नकद + ₹{editFormData.onlineAmount || 0} ऑनलाइन</span>
                          <span className="text-emerald-400 font-black">
                            = ₹{(Number(editFormData.cashAmount || 0) + Number(editFormData.onlineAmount || 0)).toLocaleString()} कुल जमा
                          </span>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })()}

              {editingBooking?.status === 'CANCELLED' ? (
                <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 flex gap-2.5">
                  <AlertCircle className="w-4 h-4 text-rose-500 shrink-0" />
                  <p className="text-[9px] text-rose-600 dark:text-rose-400 font-bold leading-relaxed">
                    यह बुकिंग CANCELLED (निरस्त) है। इसे APPROVED नहीं किया जाएगा (यह CANCELLED ही रहेगी)।
                  </p>
                </div>
              ) : (
                <div className="p-3 rounded-xl bg-amber-500/5 border border-amber-500/20 flex gap-2.5">
                  <AlertCircle className="w-4 h-4 text-amber-500 shrink-0" />
                  <p className="text-[9px] text-amber-500 leading-relaxed">
                    Changing dates will automatically recalculate the booking status (APPROVED, EXPIRED, or COMING_SOON) based on the current system time.
                  </p>
                </div>
              )}
            </div>

            <div className="p-3.5 sm:p-4 border-t border-gray-100/10 flex gap-2.5">
              <button 
                onClick={() => setEditingBooking(null)}
                className={`flex-1 px-3 py-2 rounded-lg font-bold text-xs transition-all ${isLuxury ? 'bg-neutral-800 text-amber-500' : 'bg-gray-100 text-gray-700'}`}
              >
                Cancel
              </button>
              <button 
                onClick={handleSaveEdit}
                disabled={isSaving}
                className={`flex-[2] px-3 py-2 rounded-lg font-bold text-xs text-white shadow-lg flex items-center justify-center gap-1.5 transition-all ${isLuxury ? 'bg-amber-600' : 'bg-brand-600'} hover:opacity-90`}
              >
                {isSaving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                Save Changes
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Membership Cancellation Modal (❌) */}
      {cancellingBooking && (
        <div className="fixed inset-0 bg-black/85 backdrop-blur-md z-[110] flex items-center justify-center p-3 sm:p-4 animate-in fade-in duration-200">
          <div className={`w-full max-w-xl rounded-3xl border shadow-2xl overflow-hidden ${cardBg} max-h-[90vh] flex flex-col`}>
            {/* Modal Header */}
            <div className="p-5 sm:p-6 border-b border-rose-500/20 bg-rose-500/10 flex justify-between items-center shrink-0">
              <div className="flex items-center gap-3">
                <div className="p-3 rounded-2xl bg-rose-600 text-white shadow-lg shadow-rose-650/30">
                  <Ban className="w-6 h-6" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className={`text-lg font-black ${textColor}`}>सदस्यता निरस्तीकरण (Cancel Membership)</h3>
                    <span className="px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider bg-rose-500/20 text-rose-500 border border-rose-500/30">
                      Left Library ❌
                    </span>
                  </div>
                  <p className={`text-xs ${subTextColor}`}>रसीद #{cancellingBooking.receiptNo || cancellingBooking.id} को निरस्त करें एवं रिकॉर्ड लेज़र में अद्यतन करें</p>
                </div>
              </div>
              <button 
                onClick={() => setCancellingBooking(null)} 
                className="p-2 hover:bg-white/10 rounded-full transition-colors"
                disabled={isCancelling}
              >
                <X className="w-5 h-5 opacity-60" />
              </button>
            </div>

            {/* Modal Content Body */}
            <div className="p-5 sm:p-6 space-y-4 overflow-y-auto custom-scrollbar flex-1">
              {/* Member & Receipt Summary Card */}
              {(() => {
                const targetUser = users.find(u => u.id === cancellingBooking.userId);
                const targetSeat = seats.find(s => s.id === cancellingBooking.seatId);
                return (
                  <div className={`p-4 rounded-2xl border ${isLuxury ? 'bg-neutral-850 border-neutral-750' : 'bg-slate-50 dark:bg-slate-850 border-slate-200 dark:border-slate-800'} space-y-2.5`}>
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2.5">
                        <div className="w-9 h-9 rounded-xl bg-brand-600 text-white flex items-center justify-center font-black text-sm">
                          {(targetUser?.name || 'M').charAt(0).toUpperCase()}
                        </div>
                        <div>
                          <p className={`font-black text-sm ${textColor} leading-tight`}>{targetUser?.name || 'Member'}</p>
                          <p className={`text-[11px] font-mono ${subTextColor}`}>{targetUser?.phone || 'No Phone'}</p>
                        </div>
                      </div>
                      <div className="text-right">
                        <span className="text-[10px] font-mono px-2 py-1 rounded bg-black/10 dark:bg-white/10 font-black">
                          Seat: {formatCleanSeatNumber(targetSeat?.seatNumber || cancellingBooking.seatId, seats) || 'N/A'}
                        </span>
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-2 pt-2 border-t border-gray-200/40 dark:border-gray-700/40 text-center">
                      <div className="p-2 rounded-xl bg-white/5">
                        <span className="text-[9px] uppercase tracking-wider font-bold opacity-50 block">Paid Amount</span>
                        <span className="text-sm font-black text-emerald-500">₹{cancellingBooking.amount}</span>
                      </div>
                      <div className="p-2 rounded-xl bg-white/5">
                        <span className="text-[9px] uppercase tracking-wider font-bold opacity-50 block">Payment Mode</span>
                        <span className="text-xs font-black">{cancellingBooking.paymentMode || 'CASH'}</span>
                      </div>
                      <div className="p-2 rounded-xl bg-white/5">
                        <span className="text-[9px] uppercase tracking-wider font-bold opacity-50 block">Current Status</span>
                        <span className="text-xs font-black text-amber-500">{cancellingBooking.status}</span>
                      </div>
                    </div>
                  </div>
                );
              })()}

              {/* Preset Reason Selector */}
              <div>
                <label className={`text-[11px] font-black uppercase tracking-wider mb-1.5 block ${textColor}`}>
                  Cancellation Reason / निरस्तीकरण का कारण <span className="text-rose-500">*</span>
                </label>
                <select
                  className={`w-full px-4 py-3 rounded-2xl border outline-none text-xs sm:text-sm font-bold ${inputBg}`}
                  value={cancelData.presetReason}
                  onChange={e => setCancelData({ ...cancelData, presetReason: e.target.value })}
                >
                  <option value="Left Library / पुस्तकालय छोड़ दिया (Course Complete / Exam Finished)">Left Library / पुस्तकालय छोड़ दिया (Course/Exam Finished)</option>
                  <option value="Relocated to Another City / अन्य शहर या स्थान स्थानांतरण">Relocated / अन्य शहर या स्थान स्थानांतरण</option>
                  <option value="Financial / Personal Reasons / व्यक्तिगत या वित्तीय कारण">Personal / Financial Reasons (व्यक्तिगत कारण)</option>
                  <option value="Dissatisfied / Service Discontinued / सेवा असंतोष">Dissatisfied with Facilities (सेवा असंतोष)</option>
                  <option value="Time Slot Mismatch / समय अनुपयुक्त">Time Slot Mismatch / समय अनुपयुक्त</option>
                  <option value="OTHER">Other Reason / अन्य कस्टम कारण दर्ज करें</option>
                </select>
              </div>

              {/* Custom Reason Text Field */}
              <div>
                <label className={`text-[11px] font-black uppercase tracking-wider mb-1.5 block ${textColor}`}>
                  Detailed Reason & Remarks / विस्तृत टिप्पणी
                </label>
                <input
                  type="text"
                  placeholder="उदा. छात्र का चयन हो गया, रूम चेंज कर लिया, आदि..."
                  className={`w-full px-4 py-2.5 rounded-2xl border outline-none text-xs sm:text-sm font-medium ${inputBg}`}
                  value={cancelData.customReason}
                  onChange={e => setCancelData({ ...cancelData, customReason: e.target.value })}
                />
              </div>

              {/* Financial Refund Section */}
              <div className={`p-4 rounded-2xl border border-amber-500/30 bg-amber-500/5 space-y-3`}>
                <div className="flex items-center gap-2">
                  <DollarSign className="w-4 h-4 text-amber-500 shrink-0" />
                  <h4 className="text-xs font-black uppercase tracking-wider text-amber-500">Refund Settlement / धन वापसी (यदि कोई हो)</h4>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-[10px] font-black uppercase tracking-wider mb-1 text-gray-700 dark:text-gray-300 block">
                      Refund Amount (₹)
                    </label>
                    <input
                      type="number"
                      min="0"
                      max={cancellingBooking.amount}
                      placeholder="0"
                      className={`w-full px-3 py-2 rounded-xl border outline-none text-sm font-bold ${inputBg}`}
                      value={cancelData.refundAmount || ''}
                      onChange={e => {
                        const val = Math.max(0, Math.min(cancellingBooking.amount, Number(e.target.value)));
                        setCancelData({ ...cancelData, refundAmount: val });
                      }}
                    />
                    <span className="text-[9px] text-gray-500 dark:text-gray-400 mt-0.5 block">
                      अधिकतम वापसी: ₹{cancellingBooking.amount}
                    </span>
                  </div>

                  <div>
                    <label className="text-[10px] font-black uppercase tracking-wider mb-1 text-gray-700 dark:text-gray-300 block">
                      Refund Mode / माध्यम
                    </label>
                    <select
                      className={`w-full px-3 py-2 rounded-xl border outline-none text-sm font-bold ${inputBg}`}
                      value={cancelData.refundPaymentMode}
                      onChange={e => setCancelData({ ...cancelData, refundPaymentMode: e.target.value as PaymentMode })}
                    >
                      <option value="CASH">CASH (नकद वापसी)</option>
                      <option value="ONLINE">ONLINE / UPI (ऑनलाइन वापसी)</option>
                    </select>
                  </div>
                </div>

                {Number(cancelData.refundAmount) > 0 && (
                  <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/20 text-[10px] font-bold text-amber-600 dark:text-amber-400 flex items-center justify-between">
                    <span>कुल लेज़र प्रभाव:</span>
                    <span>शुद्ध आय में से ₹{cancelData.refundAmount} घटाई जाएगी</span>
                  </div>
                )}
              </div>

              {/* Seat & User Automation Toggles */}
              <div className="space-y-2 pt-1">
                <label className={`flex items-start gap-3 p-3 rounded-2xl border cursor-pointer transition-all ${cancelData.vacateSeat ? 'border-emerald-500/40 bg-emerald-500/5' : 'border-gray-200 dark:border-gray-800'}`}>
                  <input
                    type="checkbox"
                    className="mt-0.5 w-4 h-4 rounded text-emerald-600 focus:ring-emerald-500 cursor-pointer"
                    checked={cancelData.vacateSeat}
                    onChange={e => setCancelData({ ...cancelData, vacateSeat: e.target.checked })}
                  />
                  <div>
                    <span className={`text-xs font-black block ${textColor}`}>सीट तुरंत खाली करें (Vacate Seat Immediately)</span>
                    <span className={`text-[10px] ${subTextColor}`}>आवंटित सीट को तुरंत 'AVAILABLE' कर दिया जाएगा ताकि नया छात्र बुकिंग कर सके</span>
                  </div>
                </label>

                <label className={`flex items-start gap-3 p-3 rounded-2xl border cursor-pointer transition-all ${cancelData.deactivateUser ? 'border-rose-500/40 bg-rose-500/5' : 'border-gray-200 dark:border-gray-800'}`}>
                  <input
                    type="checkbox"
                    className="mt-0.5 w-4 h-4 rounded text-rose-600 focus:ring-rose-500 cursor-pointer"
                    checked={cancelData.deactivateUser}
                    onChange={e => setCancelData({ ...cancelData, deactivateUser: e.target.checked })}
                  />
                  <div>
                    <span className={`text-xs font-black block ${textColor}`}>सदस्य को 'पूर्व सदस्य (Left Library)' चिह्नित करें</span>
                    <span className={`text-[10px] ${subTextColor}`}>रजिस्ट्री और डायरेक्टरी में छात्र की सदस्यता समाप्त दर्ज होगी</span>
                  </div>
                </label>
              </div>

              {/* Warning Notice */}
              <div className="p-3.5 rounded-2xl bg-rose-500/10 border border-rose-500/20 flex gap-3 text-rose-600 dark:text-rose-400">
                <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
                <div className="text-[11px] leading-relaxed">
                  <p className="font-black">सिस्टम लेज़र सूचना (System Audit):</p>
                  <p className="opacity-90">
                    रसीद पर CANCELLED (निरस्त) का डिजिटल स्टांप लग जाएगा, फाइनेंशियल लेज़र व दैनिक रिपोर्ट में समायोजन हो जाएगा, और सिस्टम ऑडिट लॉग में आधिकारिक प्रविष्टि दर्ज होगी।
                  </p>
                </div>
              </div>
            </div>

            {/* Modal Footer Controls */}
            <div className="p-4 sm:p-6 border-t border-gray-100/10 flex gap-3 shrink-0 bg-black/5 dark:bg-white/5">
              <button 
                onClick={() => setCancellingBooking(null)}
                disabled={isCancelling}
                className={`flex-1 px-4 py-3 rounded-2xl font-bold text-xs sm:text-sm transition-all ${isLuxury ? 'bg-neutral-800 text-amber-500' : 'bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300'} hover:opacity-80`}
              >
                रद्द न करें (Back)
              </button>
              <button 
                onClick={handleConfirmCancelMembership}
                disabled={isCancelling}
                className="flex-[2] px-4 py-3 rounded-2xl font-black text-xs sm:text-sm text-white shadow-xl shadow-rose-600/30 bg-rose-600 hover:bg-rose-700 flex items-center justify-center gap-2 transition-all cursor-pointer"
              >
                {isCancelling ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>निरस्त किया जा रहा है...</span>
                  </>
                ) : (
                  <>
                    <Ban className="w-4 h-4" />
                    <span>सदस्यता निरस्त करें (Confirm Cancel ❌)</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Restore Membership Confirmation Modal */}
      {restoringBooking && (() => {
        const member = users.find(u => u.id === restoringBooking.userId);
        const seat = seats.find(s => s.id === restoringBooking.seatId || s.seatNumber === restoringBooking.seatId);
        const isSeatVacant = seat ? (!seat.currentUserId || seat.currentUserId === restoringBooking.userId) : false;

        return (
          <div className="fixed inset-0 bg-black/80 backdrop-blur-md z-[150] flex items-center justify-center p-3 sm:p-4 overflow-y-auto animate-in fade-in duration-200">
            <div className={`w-full max-w-lg rounded-3xl border shadow-2xl overflow-hidden flex flex-col my-auto ${cardBg}`}>
              {/* Modal Header */}
              <div className="p-4 sm:p-6 border-b border-gray-100/10 flex justify-between items-center bg-emerald-500/10 shrink-0">
                <div className="flex items-center gap-3">
                  <div className="p-2.5 rounded-2xl bg-emerald-500/20 text-emerald-500">
                    <RotateCcw className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className={`text-base sm:text-lg font-black ${textColor}`}>सदस्यता पुनर्स्थापित करें (Restore Membership)</h3>
                    <p className={`text-xs font-bold text-emerald-600 dark:text-emerald-400`}>
                      रसीद #{restoringBooking.receiptNo || restoringBooking.id} • {member?.name || 'सदस्य'}
                    </p>
                  </div>
                </div>
                <button 
                  onClick={() => setRestoringBooking(null)}
                  disabled={isRestoring}
                  className={`p-2 rounded-xl transition-all ${subTextColor} hover:text-white hover:bg-white/10`}
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Modal Body */}
              <div className="p-4 sm:p-6 space-y-4 overflow-y-auto max-h-[70vh]">
                {/* Previous Cancellation Summary Card */}
                <div className="p-3.5 rounded-2xl bg-rose-500/10 border border-rose-500/20 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-black uppercase tracking-wider text-rose-500">पूर्व निरस्तीकरण विवरण (Previous Cancellation)</span>
                    <span className="text-[10px] font-bold text-rose-400">{restoringBooking.cancelledAt ? new Date(restoringBooking.cancelledAt).toLocaleDateString() : 'Recorded'}</span>
                  </div>
                  <p className="text-xs font-bold text-rose-600 dark:text-rose-300">
                    कारण: <span className="font-normal">{restoringBooking.cancellationReason || 'Left Library / पुस्तकालय छोड़ दिया'}</span>
                  </p>
                  {Number(restoringBooking.refundAmount) > 0 && (
                    <p className="text-[11px] font-bold text-amber-500">
                      पूर्व रिफंड राशि: ₹{restoringBooking.refundAmount} ({restoringBooking.refundPaymentMode || 'CASH'})
                    </p>
                  )}
                </div>

                {/* Member & Subscription Information */}
                <div className={`p-3.5 rounded-2xl border ${isLuxury ? 'bg-neutral-900 border-neutral-800' : 'bg-gray-50 dark:bg-zinc-900 border-gray-200 dark:border-zinc-800'} space-y-2`}>
                  <div className="flex justify-between items-center text-xs">
                    <span className={subTextColor}>सदस्य का नाम:</span>
                    <span className={`font-black ${textColor}`}>{member?.name || 'N/A'}</span>
                  </div>
                  <div className="flex justify-between items-center text-xs">
                    <span className={subTextColor}>मोबाइल नंबर:</span>
                    <span className={`font-bold ${textColor}`}>{member?.phone || 'N/A'}</span>
                  </div>
                  <div className="flex justify-between items-center text-xs">
                    <span className={subTextColor}>सदस्यता वैधता अवधि:</span>
                    <span className={`font-bold ${textColor}`}>{new Date(restoringBooking.startDate).toLocaleDateString()} से {new Date(restoringBooking.endDate).toLocaleDateString()}</span>
                  </div>
                  <div className="flex justify-between items-center text-xs">
                    <span className={subTextColor}>रसीद राशि:</span>
                    <span className={`font-black text-emerald-500`}>₹{restoringBooking.amount} ({restoringBooking.paymentMode || 'CASH'})</span>
                  </div>
                </div>

                {/* Seat Re-assignment Option */}
                {restoringBooking.seatId && (
                  <div className={`p-3.5 rounded-2xl border ${isSeatVacant ? 'bg-emerald-500/5 border-emerald-500/30' : 'bg-amber-500/5 border-amber-500/30'} space-y-2`}>
                    <div className="flex items-start gap-3">
                      <input 
                        type="checkbox" 
                        id="restore-seat-checkbox"
                        checked={restoreData.restoreSeat}
                        onChange={e => setRestoreData({ ...restoreData, restoreSeat: e.target.checked })}
                        className="mt-1 w-4 h-4 text-emerald-600 rounded cursor-pointer"
                        disabled={!isSeatVacant}
                      />
                      <label htmlFor="restore-seat-checkbox" className="cursor-pointer">
                        <span className={`text-xs font-black block ${textColor}`}>
                          सीट #{formatCleanSeatNumber(seat?.seatNumber || restoringBooking.seatId, seats)} पुनः आवंटित करें
                        </span>
                        <span className={`text-[10px] ${isSeatVacant ? 'text-emerald-500' : 'text-amber-500'}`}>
                          {isSeatVacant 
                            ? '✅ यह सीट अभी रिक्त (AVAILABLE) है और सदस्य को पुनः आवंटित की जा सकती है।' 
                            : '⚠️ यह सीट वर्तमान में किसी अन्य छात्र को आवंटित है। सदस्य को बिना सीट के बहाल किया जाएगा।'
                          }
                        </span>
                      </label>
                    </div>
                  </div>
                )}

                {/* Optional Restoration Notes */}
                <div>
                  <label className="text-[10px] font-black uppercase tracking-wider mb-1 block opacity-70">
                    पुनर्स्थापन टिप्पणी (Restoration Notes / कारण)
                  </label>
                  <input 
                    type="text"
                    placeholder="उदा. छात्र पुनः पुस्तकालय ज्वाइन कर रहा है / गलती से निरस्त हुआ था"
                    className={`w-full px-3 py-2 rounded-xl border outline-none text-xs ${inputBg}`}
                    value={restoreData.restorationNotes}
                    onChange={e => setRestoreData({ ...restoreData, restorationNotes: e.target.value })}
                  />
                </div>

                {/* Restoration Impact Notice */}
                <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400 text-[11px] leading-relaxed">
                  <p className="font-black">सिस्टम लेज़र प्रभाव (System Impact):</p>
                  <p className="opacity-90">
                    सदस्यता स्थिति सक्रिय (APPROVED / EXPIRED) हो जाएगी, छात्र का खाता एक्टिवेट होगा, और लेज़र व सिस्टम ऑडिट में 'MEMBERSHIP_RESTORED' की आधिकारिक प्रविष्टि दर्ज होगी।
                  </p>
                </div>
              </div>

              {/* Modal Footer Controls */}
              <div className="p-4 sm:p-6 border-t border-gray-100/10 flex gap-3 shrink-0 bg-black/5 dark:bg-white/5">
                <button 
                  onClick={() => setRestoringBooking(null)}
                  disabled={isRestoring}
                  className={`flex-1 px-4 py-3 rounded-2xl font-bold text-xs sm:text-sm transition-all ${isLuxury ? 'bg-neutral-800 text-amber-500' : 'bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300'} hover:opacity-80`}
                >
                  रद्द करें (Back)
                </button>
                <button 
                  onClick={handleConfirmRestoreMembership}
                  disabled={isRestoring}
                  className="flex-[2] px-4 py-3 rounded-2xl font-black text-xs sm:text-sm text-white shadow-xl shadow-emerald-600/30 bg-emerald-600 hover:bg-emerald-700 flex items-center justify-center gap-2 transition-all cursor-pointer"
                >
                  {isRestoring ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>पुनर्स्थापित हो रहा है...</span>
                    </>
                  ) : (
                    <>
                      <RotateCcw className="w-4 h-4" />
                      <span>सदस्यता बहाल करें (Confirm Restore ✅)</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Scanner Modal */}
      {isScannerOpen && (
        <div className="fixed inset-0 bg-black/90 backdrop-blur-xl z-[200] flex flex-col items-center justify-center p-4 animate-in fade-in duration-300">
          <div className="w-full max-w-md space-y-6">
            <div className="flex justify-between items-center text-white">
              <div className="flex items-center gap-3">
                <div className={`p-2 ${scanMode === 'MEMBER' ? 'bg-brand-600' : 'bg-emerald-600'} rounded-xl`}><Scan className="w-5 h-5" /></div>
                <div>
                  <h3 className="text-lg font-bold">{scanMode === 'MEMBER' ? 'Member ID Scanner' : 'Receipt ID Scanner'}</h3>
                  <p className="text-[10px] uppercase tracking-widest opacity-50">Align QR code within frame</p>
                </div>
              </div>
              <button 
                onClick={stopScanner}
                className="p-2 bg-white/10 rounded-full hover:bg-red-500 transition-all"
              >
                <X className="w-6 h-6" />
              </button>
            </div>

            <div className="relative aspect-square w-full bg-black rounded-3xl overflow-hidden border-2 border-white/20 shadow-2xl">
              <div id={scannerContainerId} className="w-full h-full"></div>
              
              {/* Scan Overlay */}
              <div className="absolute inset-0 pointer-events-none border-[40px] border-black/40">
                <div className="w-full h-full border-2 border-brand-500 rounded-2xl relative">
                  <div className="absolute top-0 left-0 w-8 h-8 border-t-4 border-l-4 border-brand-500 -mt-1 -ml-1"></div>
                  <div className="absolute top-0 right-0 w-8 h-8 border-t-4 border-r-4 border-brand-500 -mt-1 -mr-1"></div>
                  <div className="absolute bottom-0 left-0 w-8 h-8 border-b-4 border-l-4 border-brand-500 -mb-1 -ml-1"></div>
                  <div className="absolute bottom-0 right-0 w-8 h-8 border-b-4 border-r-4 border-brand-500 -mb-1 -mr-1"></div>
                  
                  {/* Scanning Line */}
                  <div className="absolute top-0 left-0 w-full h-1 bg-brand-500/50 shadow-[0_0_15px_rgba(20,184,166,0.5)] animate-scan-line"></div>
                </div>
              </div>

              {isProcessingScan && (
                <div className="absolute inset-0 bg-black/60 flex flex-col items-center justify-center gap-4">
                  <Loader2 className="w-10 h-10 text-brand-500 animate-spin" />
                  <p className="text-white font-bold animate-pulse">Processing {scanMode === 'MEMBER' ? 'Member ID' : 'Receipt ID'}...</p>
                </div>
              )}
            </div>

            <div className="p-6 bg-white/5 rounded-3xl border border-white/10 text-center">
              <p className="text-white/60 text-xs leading-relaxed">
                Scan the QR code from the member's {scanMode === 'MEMBER' ? 'official receipt or digital ID card' : 'official receipt'} to instantly locate their records.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Filter Preferences & Settings Modal */}
      {showFilterSettingsModal && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-md z-[200] flex items-center justify-center p-3 sm:p-4 animate-in fade-in duration-200">
          <div className={`w-full max-w-lg rounded-2xl border shadow-2xl overflow-hidden flex flex-col max-h-[90vh] ${cardBg}`}>
            {/* Modal Header */}
            <div className={`px-4 py-3.5 border-b flex items-center justify-between ${isLuxury ? 'border-neutral-800 bg-neutral-800/40' : isRoyal ? 'border-slate-800 bg-slate-800/40' : 'border-gray-100 bg-gray-50/70'}`}>
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-brand-500/20 text-brand-500 border border-brand-500/30">
                  <SlidersHorizontal className="w-4 h-4" />
                </div>
                <div>
                  <h3 className={`text-sm font-black uppercase tracking-tight ${textColor}`}>Filter & Sequence Settings</h3>
                  <p className={`text-[10px] font-bold ${subTextColor}`}>
                    Saved & remembered for <span className="text-brand-600 dark:text-amber-400">{currentUser?.name || 'You'}</span> ({currentUser?.role || 'Staff'})
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowFilterSettingsModal(false)}
                className="p-1.5 rounded-lg text-gray-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-4 overflow-y-auto space-y-4 custom-scrollbar">
              {/* Profile Sync Notice */}
              <div className="p-3 rounded-xl bg-brand-500/10 border border-brand-500/20 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <UserCheck className="w-4 h-4 text-brand-500 shrink-0" />
                  <div>
                    <p className={`text-xs font-black ${textColor}`}>User Profile Synchronization</p>
                    <p className={`text-[10px] ${subTextColor}`}>Aapki filter aur sort sequence choices is user ke account ke liye automatically save rehti hain.</p>
                  </div>
                </div>
                <span className="text-[9px] font-mono font-bold px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-500 border border-emerald-500/30 shrink-0">
                  ACTIVE
                </span>
              </div>

              {/* Setting 1: Seat Number Sequence */}
              <div className="space-y-1.5">
                <label className={`text-xs font-black uppercase tracking-wider flex items-center gap-1.5 ${textColor}`}>
                  <Armchair className="w-3.5 h-3.5 text-brand-500" />
                  <span>Seat Number Sequence / Sorting</span>
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                  {[
                    { id: 'DEFAULT', title: 'Default (Recent)', desc: 'Nayi booking date ke hisaab se' },
                    { id: 'SEAT_ASC', title: 'Seat #1 → #100 (Asc)', desc: 'Low to high seat sequence' },
                    { id: 'SEAT_DESC', title: 'Seat #100 → #1 (Desc)', desc: 'High to low seat sequence' },
                    { id: 'SEAT_ASSIGNED', title: 'Only With Seat', desc: 'Jinke paas seat assigned hai' },
                    { id: 'NO_SEAT', title: 'Only Without Seat', desc: 'Bina seat wale members' }
                  ].map(opt => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setSeatSequence(opt.id as any)}
                      className={`p-2.5 rounded-xl border text-left transition-all flex flex-col justify-between cursor-pointer ${
                        seatSequence === opt.id
                          ? 'bg-brand-500/15 border-brand-500 text-brand-600 dark:text-brand-300 ring-2 ring-brand-500/20 shadow-xs'
                          : 'bg-white/5 border-white/10 text-gray-400 hover:text-white hover:bg-white/10'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-black">{opt.title}</span>
                        {seatSequence === opt.id && <Check className="w-3.5 h-3.5 text-brand-500" />}
                      </div>
                      <span className="text-[9px] opacity-70 mt-0.5">{opt.desc}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Setting 2: Cabin Scope */}
              <div className="space-y-1.5">
                <label className={`text-xs font-black uppercase tracking-wider flex items-center gap-1.5 ${textColor}`}>
                  <Building2 className="w-3.5 h-3.5 text-amber-500" />
                  <span>Cabin Filter</span>
                </label>
                <select
                  className={`w-full p-2.5 rounded-xl border outline-none text-xs font-bold ${inputBg}`}
                  value={cabinFilter}
                  onChange={e => setCabinFilter(e.target.value)}
                >
                  <option value="ALL">🏢 All Cabins (Sabhi Cabins)</option>
                  {availableCabins.map(c => (
                    <option key={c} value={c}>🏢 Cabin: {c}</option>
                  ))}
                  <option value="NO_CABIN">🏢 No Cabin Assigned (Bina Cabin)</option>
                </select>
              </div>

              {/* Setting 3: Manager Scope */}
              <div className="space-y-1.5">
                <label className={`text-xs font-black uppercase tracking-wider flex items-center gap-1.5 ${textColor}`}>
                  <UserCheck className="w-3.5 h-3.5 text-purple-500" />
                  <span>Manager / Approver Filter</span>
                </label>
                <select
                  className={`w-full p-2.5 rounded-xl border outline-none text-xs font-bold ${inputBg}`}
                  value={managerFilter}
                  onChange={e => setManagerFilter(e.target.value)}
                >
                  <option value="ALL">👤 All Managers & Staff</option>
                  {availableManagers.map(m => (
                    <option key={m.id} value={m.id}>👤 {m.name}</option>
                  ))}
                </select>
              </div>

              {/* Setting 4: Temporary / Permanent / Custom */}
              <div className="space-y-1.5">
                <label className={`text-xs font-black uppercase tracking-wider flex items-center gap-1.5 ${textColor}`}>
                  <Tag className="w-3.5 h-3.5 text-emerald-500" />
                  <span>Membership Category (Permanent / Temporary / Custom)</span>
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                  {[
                    { id: 'ALL', label: 'All Plans', icon: '🏷️' },
                    { id: 'PERMANENT', label: 'Permanent', icon: '⭐' },
                    { id: 'TEMPORARY', label: 'Temporary', icon: '⏱️' },
                    { id: 'CUSTOM', label: 'Custom', icon: '🛠️' }
                  ].map(cat => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setAllocationCategoryFilter(cat.id as any)}
                      className={`p-2 rounded-xl border text-center font-bold text-xs transition-all cursor-pointer ${
                        allocationCategoryFilter === cat.id
                          ? 'bg-emerald-500/20 border-emerald-500 text-emerald-600 dark:text-emerald-300 ring-2 ring-emerald-500/20'
                          : 'bg-white/5 border-white/10 text-gray-400 hover:text-white hover:bg-white/10'
                      }`}
                    >
                      <span className="block text-sm">{cat.icon}</span>
                      <span className="text-[10px] mt-0.5 block">{cat.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Setting 5: Records Load Limit & Status */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div className="space-y-1.5">
                  <label className={`text-xs font-black uppercase tracking-wider ${textColor}`}>
                    Default Page Load Size
                  </label>
                  <select
                    className={`w-full p-2.5 rounded-xl border outline-none text-xs font-bold ${inputBg}`}
                    value={limitSize === 999999 ? 'ALL' : limitSize}
                    onChange={e => setLimitSize(e.target.value === 'ALL' ? 999999 : Number(e.target.value))}
                  >
                    <option value="5">5 Members (Fast)</option>
                    <option value="10">10 Members (Standard)</option>
                    <option value="25">25 Members (Extended)</option>
                    <option value="50">50 Members (Bulk)</option>
                    <option value="ALL">All Members (Unlimited)</option>
                  </select>
                </div>
                <div className="space-y-1.5">
                  <label className={`text-xs font-black uppercase tracking-wider ${textColor}`}>
                    Status Filter
                  </label>
                  <select
                    className={`w-full p-2.5 rounded-xl border outline-none text-xs font-bold ${inputBg}`}
                    value={statusFilter}
                    onChange={e => setStatusFilter(e.target.value)}
                  >
                    <option value="ALL">All Status</option>
                    <option value="APPROVED">Active / Approved</option>
                    <option value="INSTALLMENTS_DUE">💰 किश्त बकाया (Installments Due)</option>
                    <option value="CANCELLED">Cancelled ❌</option>
                    <option value="EXPIRED">Expired</option>
                    <option value="PENDING">Pending</option>
                  </select>
                </div>
              </div>

              {userSaveSuccess && (
                <div className="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-500 text-xs font-bold flex items-center gap-2 animate-in fade-in">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{userSaveSuccess}</span>
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className={`p-3.5 border-t flex flex-wrap items-center justify-between gap-2 ${isLuxury ? 'border-neutral-800 bg-neutral-900' : isRoyal ? 'border-slate-800 bg-slate-900' : 'border-gray-100 bg-gray-50'}`}>
              <button
                type="button"
                onClick={handleResetUserPreferences}
                className="px-3 py-1.5 rounded-xl border border-red-500/30 text-red-500 hover:bg-red-500/10 text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset Defaults</span>
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleSaveUserPreferences}
                  className="px-4 py-1.5 rounded-xl bg-brand-600 hover:bg-brand-500 text-white font-black text-xs transition-all shadow-md flex items-center gap-1.5 cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>Save As My Default</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowFilterSettingsModal(false)}
                  className="px-3 py-1.5 rounded-xl border border-white/10 text-gray-400 hover:text-white text-xs font-bold transition-all cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Actions Guide Modal (किस बटन से क्या होता है) */}
      {showActionsInfoModal && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-md z-[160] flex items-center justify-center p-3 sm:p-4 overflow-y-auto animate-in fade-in duration-200">
          <div className={`w-full max-w-lg rounded-3xl border shadow-2xl overflow-hidden flex flex-col my-auto ${cardBg}`}>
            {/* Header */}
            <div className="p-4 sm:p-5 border-b border-gray-100/10 flex justify-between items-center bg-sky-500/10 shrink-0">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-2xl bg-sky-500/20 text-sky-500">
                  <Info className="w-5 h-5" />
                </div>
                <div>
                  <h3 className={`text-base sm:text-lg font-black ${textColor}`}>
                    एक्शन बटनों की संपूर्ण जानकारी (Actions Guide)
                  </h3>
                  <p className="text-xs font-bold text-sky-600 dark:text-sky-400">
                    Membership Editor के प्रत्येक बटन का कार्य एवं उपयोग
                  </p>
                </div>
              </div>
              <button 
                type="button"
                onClick={() => setShowActionsInfoModal(false)}
                className="p-2 rounded-xl text-gray-400 hover:text-gray-200 hover:bg-white/5 transition-all cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-4 sm:p-5 space-y-3 max-h-[70vh] overflow-y-auto custom-scrollbar text-left text-xs sm:text-sm">
              <p className={`text-xs ${subTextColor}`}>
                टेबल की एक्शन पंक्ति में दिए गए बटनों का क्रम (बाएँ से दाएँ) और उनके उपयोग की विस्तृत सूची:
              </p>

              <div className="space-y-2.5">
                {/* 1. Edit */}
                <div className="p-2.5 rounded-xl border border-amber-500/30 bg-amber-500/10 flex items-start gap-3">
                  <div className="p-2 rounded-lg bg-amber-500/20 text-amber-600 shrink-0 mt-0.5">
                    <Edit3 className="w-4 h-4" />
                  </div>
                  <div className="space-y-0.5 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className={`font-black text-xs ${textColor}`}>✏️ Edit (संपादित करें)</span>
                      <span className="text-[9px] font-black px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-700 dark:text-amber-300">सबसे अलग बाईं तरफ (Far Left)</span>
                    </div>
                    <p className={`text-[11px] ${subTextColor} leading-relaxed`}>
                      रसीद संख्या, रसीद बुक, सदस्यता आरंभ व समाप्ति तिथि, भुगतान विधि (CASH/UPI) या जमा राशि में त्वरित संशोधन करने के लिए।
                    </p>
                  </div>
                </div>

                {/* 2. Info */}
                <div className="p-2.5 rounded-xl border border-sky-500/20 bg-sky-500/5 flex items-start gap-3">
                  <div className="p-2 rounded-lg bg-sky-500/20 text-sky-500 shrink-0 mt-0.5">
                    <Info className="w-4 h-4" />
                  </div>
                  <div className="space-y-0.5 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className={`font-black text-xs ${textColor}`}>ℹ️ Info (जानकारी / गाइड)</span>
                      <span className="text-[9px] font-black px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-600 dark:text-sky-400">सीधा उपलब्ध (Visible)</span>
                    </div>
                    <p className={`text-[11px] ${subTextColor} leading-relaxed`}>
                      यह सूचना डायलॉग खोलता है जिसमें सभी बटनों के कार्य और उनके उपयोग की पूरी जानकारी दी गई है।
                    </p>
                  </div>
                </div>

                {/* 3. WhatsApp */}
                <div className="p-2.5 rounded-xl border border-emerald-500/20 bg-emerald-500/5 flex items-start gap-3">
                  <div className="p-2 rounded-lg bg-emerald-500/20 text-emerald-500 shrink-0 mt-0.5">
                    <MessageCircle className="w-4 h-4" />
                  </div>
                  <div className="space-y-0.5 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className={`font-black text-xs ${textColor}`}>💬 WhatsApp (व्हाट्सएप प्रेषण)</span>
                      <span className="text-[9px] font-black px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-600">सीधा उपलब्ध (Visible)</span>
                    </div>
                    <p className={`text-[11px] ${subTextColor} leading-relaxed`}>
                      छात्र के रजिस्टर्ड फ़ोन नंबर पर रसीद क्रमांक, आवंटित सीट, वैधता अवधि और पोर्टल एक्सेस पिन का संदेश तुरंत 1-क्लिक में प्रेषित करता है।
                    </p>
                  </div>
                </div>

                {/* 4. Mini Box 1: Receipt Tools */}
                <div className="p-2.5 rounded-xl border border-brand-500/25 bg-brand-500/5 flex items-start gap-3">
                  <div className="p-2 rounded-lg bg-brand-500/20 text-brand-600 shrink-0 mt-0.5 flex items-center gap-0.5">
                    <Eye className="w-4 h-4" />
                    <ChevronDown className="w-3 h-3 opacity-60" />
                  </div>
                  <div className="space-y-1 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className={`font-black text-xs ${textColor}`}>👁️▾ Mini Box 1: रसीद टूल्स (Receipt Options)</span>
                      <span className="text-[9px] font-black px-1.5 py-0.5 rounded bg-brand-500/15 text-brand-600">ड्रॉपडाउन बॉक्स</span>
                    </div>
                    <p className={`text-[11px] ${subTextColor} leading-relaxed`}>
                      बटन दबाने पर एक मिनी बॉक्स खुलता है जिसमें निम्न विकल्प मिलते हैं:
                    </p>
                    <ul className="text-[11px] space-y-1 text-gray-600 dark:text-gray-300 list-disc list-inside pl-1">
                      <li><strong>👁️ View Receipt:</strong> पूरा डिजिटल व प्रिंट-रेडी रसीद प्रिव्यू देखना।</li>
                      <li><strong>⚡ Renew / Activate:</strong> नया प्लान सक्रिय या नवीनीकरण (Renewal) करना।</li>
                      <li><strong>📄 Download JPG:</strong> बिना पॉपअप रसीद की इमेज सीधे डाउनलोड करना।</li>
                    </ul>
                  </div>
                </div>

                {/* 5. Mini Box 2: Cancel & Delete */}
                <div className="p-2.5 rounded-xl border border-rose-500/25 bg-rose-500/5 flex items-start gap-3">
                  <div className="p-2 rounded-lg bg-rose-500/20 text-rose-500 shrink-0 mt-0.5 flex items-center gap-0.5">
                    <Ban className="w-4 h-4" />
                    <ChevronDown className="w-3 h-3 opacity-60" />
                  </div>
                  <div className="space-y-1 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className={`font-black text-xs ${textColor}`}>🚫▾ Mini Box 2: रद्द एवं डिलीट (Cancel & Delete)</span>
                      <span className="text-[9px] font-black px-1.5 py-0.5 rounded bg-rose-500/15 text-rose-600">ड्रॉपडाउन बॉक्स</span>
                    </div>
                    <p className={`text-[11px] ${subTextColor} leading-relaxed`}>
                      बटन दबाने पर मिनी बॉक्स में दोनों सुरक्षित प्रबंधन विकल्प एक साथ दिखते हैं:
                    </p>
                    <ul className="text-[11px] space-y-1 text-gray-600 dark:text-gray-300 list-disc list-inside pl-1">
                      <li><strong>🚫 Cancel / 🔄 Restore Membership:</strong> छात्र के लाइब्रेरी छोड़ने पर तुरंत सीट खाली करके सदस्यता रद्द करना, अथवा पूर्व रिकॉर्ड बहाल करना।</li>
                      <li><strong>🗑️ Delete Record:</strong> गलत या अमान्य रिकॉर्ड को लेजर से स्थायी रूप से मिटाना।</li>
                    </ul>
                  </div>
                </div>
              </div>
            </div>

            {/* Footer */}
            <div className="p-3.5 sm:p-4 border-t border-gray-100/10 flex justify-end bg-black/5 dark:bg-white/5 shrink-0">
              <button
                type="button"
                onClick={() => setShowActionsInfoModal(false)}
                className="px-5 py-2 rounded-xl text-xs font-black bg-sky-600 text-white hover:bg-sky-700 transition-all shadow-md cursor-pointer"
              >
                समझ गया (Got It)
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Dedicated Fee Installment Payment Modal (💰 किश्त भुगतान जमा करें) */}
      {payingInstallmentBooking && (() => {
        const targetUser = users.find(u => u.id === payingInstallmentBooking.userId);
        const targetSeat = seats.find(s => s.id === payingInstallmentBooking.seatId);
        const totFee = Number(payingInstallmentBooking.totalFeeAmount || payingInstallmentBooking.amount || 0);
        const alreadyPaid = Number(payingInstallmentBooking.paidAmount !== undefined ? payingInstallmentBooking.paidAmount : (payingInstallmentBooking.amount || 0));
        const curDue = Number(payingInstallmentBooking.dueAmount !== undefined ? payingInstallmentBooking.dueAmount : Math.max(0, totFee - alreadyPaid));
        const remainingAfter = Math.max(0, curDue - (Number(installmentAmount) || 0));

        return (
          <div className="fixed inset-0 bg-black/85 backdrop-blur-md z-[115] flex items-center justify-center p-3 sm:p-4 animate-in fade-in duration-200">
            <div className={`w-full max-w-lg rounded-3xl border shadow-2xl overflow-hidden ${cardBg} max-h-[92vh] flex flex-col`}>
              {/* Header */}
              <div className="p-4 sm:p-5 border-b border-amber-500/20 bg-amber-500/10 flex justify-between items-center shrink-0">
                <div className="flex items-center gap-2.5">
                  <div className="p-2.5 rounded-2xl bg-amber-500 text-slate-950 font-black shadow-lg shadow-amber-500/30">
                    <Coins className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className={`text-base font-black ${textColor}`}>किश्त भुगतान जमा करें (Pay Installment)</h3>
                    <p className={`text-[10px] ${subTextColor}`}>रसीद #{payingInstallmentBooking.receiptNo || payingInstallmentBooking.id} • बकाया राशि संग्रह</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setPayingInstallmentBooking(null)}
                  disabled={isSubmittingInstallment}
                  className="p-1.5 hover:bg-white/10 rounded-full transition-colors cursor-pointer"
                >
                  <X className="w-5 h-5 opacity-60" />
                </button>
              </div>

              {/* Body */}
              <div className="p-4 sm:p-5 space-y-4 overflow-y-auto custom-scrollbar flex-1">
                {/* Member & Financial Snapshot */}
                <div className={`p-3.5 rounded-2xl border ${isLuxury ? 'bg-neutral-850 border-neutral-750' : 'bg-slate-50 dark:bg-slate-850 border-slate-200 dark:border-slate-800'} space-y-2.5`}>
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <div className="w-8 h-8 rounded-xl bg-amber-500 text-slate-950 flex items-center justify-center font-black text-xs">
                        {(targetUser?.name || 'M').charAt(0).toUpperCase()}
                      </div>
                      <div>
                        <p className={`font-black text-xs ${textColor}`}>{targetUser?.name || 'Member'}</p>
                        <p className={`text-[10px] font-mono ${subTextColor}`}>{targetUser?.phone || 'No Phone'}</p>
                      </div>
                    </div>
                    {targetSeat && (
                      <span className="text-[9px] font-mono px-2 py-1 rounded bg-amber-500/15 text-amber-400 font-black border border-amber-500/30">
                        🪑 Seat #{formatCleanSeatNumber(targetSeat.seatNumber, seats)}
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-3 gap-2 pt-2 border-t border-gray-200/40 dark:border-gray-700/40 text-center">
                    <div className="p-2 rounded-xl bg-black/5 dark:bg-white/5">
                      <span className="text-[8px] uppercase font-bold text-slate-400 block">कुल फीस</span>
                      <span className="text-xs sm:text-sm font-black text-slate-700 dark:text-slate-200">₹{totFee.toLocaleString()}</span>
                    </div>
                    <div className="p-2 rounded-xl bg-black/5 dark:bg-white/5">
                      <span className="text-[8px] uppercase font-bold text-slate-400 block">अब तक जमा</span>
                      <span className="text-xs sm:text-sm font-black text-emerald-500">₹{alreadyPaid.toLocaleString()}</span>
                    </div>
                    <div className="p-2 rounded-xl bg-rose-500/10 border border-rose-500/20">
                      <span className="text-[8px] uppercase font-bold text-rose-400 block">कुल बकाया</span>
                      <span className="text-xs sm:text-sm font-black text-rose-500">₹{curDue.toLocaleString()}</span>
                    </div>
                  </div>
                </div>

                {/* Amount to Pay */}
                <div className="space-y-1.5">
                  <label className={`text-[10px] font-black uppercase tracking-wider block ${textColor}`}>
                    किश्त जमा राशि (Amount to Deposit ₹) *
                  </label>
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm font-bold text-amber-500">₹</span>
                    <input
                      type="number"
                      min="1"
                      max={curDue}
                      value={installmentAmount || ''}
                      onChange={e => setInstallmentAmount(Math.min(curDue, Math.max(0, Number(e.target.value))))}
                      placeholder="राशि दर्ज करें"
                      className={`w-full pl-7 pr-3 py-2 rounded-xl border outline-none text-sm font-black ${inputBg} border-amber-500/40 focus:border-amber-500`}
                    />
                  </div>

                  {/* Quick amount chips */}
                  <div className="flex items-center gap-1.5 flex-wrap pt-1">
                    <span className="text-[9px] font-bold text-slate-400">त्वरित चयन:</span>
                    <button
                      type="button"
                      onClick={() => setInstallmentAmount(curDue)}
                      className="px-2 py-0.5 rounded-lg text-[9px] font-black bg-amber-500/15 text-amber-400 hover:bg-amber-500 hover:text-slate-950 border border-amber-500/30 transition-all cursor-pointer"
                    >
                      पूर्ण बकाया (₹{curDue})
                    </button>
                    {[500, 1000, 2000].filter(a => a <= curDue).map(amt => (
                      <button
                        key={amt}
                        type="button"
                        onClick={() => setInstallmentAmount(amt)}
                        className="px-2 py-0.5 rounded-lg text-[9px] font-bold bg-black/5 dark:bg-white/5 hover:bg-amber-500 hover:text-slate-950 transition-all cursor-pointer"
                      >
                        ₹{amt}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Balance Preview Card */}
                <div className={`p-2.5 rounded-xl border flex items-center justify-between ${
                  remainingAfter === 0 
                    ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400' 
                    : 'bg-rose-500/10 border-rose-500/25 text-rose-400'
                }`}>
                  <span className="text-[10px] font-black uppercase tracking-wider">
                    {remainingAfter === 0 ? '✓ इस भुगतान के बाद पूर्ण चुकता' : 'भुगतान के बाद शेष बकाया'}
                  </span>
                  <span className="text-sm font-black">₹{remainingAfter.toLocaleString()}</span>
                </div>

                {/* Payment Mode */}
                <div className="space-y-1.5">
                  <label className={`text-[10px] font-black uppercase tracking-wider block ${textColor}`}>
                    भुगतान माध्यम (Payment Mode)
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    {(['CASH', 'ONLINE', 'SPLIT'] as PaymentMode[]).map(mode => (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => {
                          setInstallmentPaymentMode(mode);
                          if (mode === 'SPLIT') {
                            const half = Math.floor(installmentAmount / 2);
                            setInstallmentCashPortion(half);
                            setInstallmentOnlinePortion(installmentAmount - half);
                          }
                        }}
                        className={`py-2 rounded-xl text-xs font-black transition-all border cursor-pointer ${
                          installmentPaymentMode === mode
                            ? 'bg-amber-500 text-slate-950 border-amber-500 shadow-sm'
                            : 'bg-black/5 dark:bg-white/5 border-transparent text-slate-400 hover:text-white'
                        }`}
                      >
                        {mode === 'CASH' ? '💵 Cash' : mode === 'ONLINE' ? '📲 Online/UPI' : '⚖️ Split'}
                      </button>
                    ))}
                  </div>

                  {installmentPaymentMode === 'SPLIT' && (
                    <div className="grid grid-cols-2 gap-2 pt-2">
                      <div>
                        <label className="text-[8.5px] font-black uppercase text-slate-400 block mb-1">Cash ₹</label>
                        <input
                          type="number"
                          value={installmentCashPortion}
                          onChange={e => {
                            const c = Number(e.target.value);
                            setInstallmentCashPortion(c);
                            setInstallmentOnlinePortion(Math.max(0, installmentAmount - c));
                          }}
                          className={`w-full px-2.5 py-1.5 rounded-lg text-xs font-bold border ${inputBg}`}
                        />
                      </div>
                      <div>
                        <label className="text-[8.5px] font-black uppercase text-slate-400 block mb-1">Online ₹</label>
                        <input
                          type="number"
                          value={installmentOnlinePortion}
                          onChange={e => {
                            const o = Number(e.target.value);
                            setInstallmentOnlinePortion(o);
                            setInstallmentCashPortion(Math.max(0, installmentAmount - o));
                          }}
                          className={`w-full px-2.5 py-1.5 rounded-lg text-xs font-bold border ${inputBg}`}
                        />
                      </div>
                    </div>
                  )}
                </div>

                {/* If remaining > 0, ask for Next Due Date */}
                {remainingAfter > 0 && (
                  <div className="space-y-1.5 p-3 rounded-xl border border-amber-500/30 bg-amber-500/5 animate-in fade-in">
                    <label className="text-[10px] font-black uppercase tracking-wider block text-amber-400">
                      शेष राशि कब तक देंगे? (Next Due Date) *
                    </label>
                    <input
                      type="date"
                      value={installmentNextDueDate || payingInstallmentBooking.nextDueDate || ''}
                      onChange={e => setInstallmentNextDueDate(e.target.value)}
                      className={`w-full px-3 py-2 rounded-xl border outline-none text-xs font-bold ${inputBg} border-amber-500/30`}
                    />
                  </div>
                )}

                {/* Notes */}
                <div className="space-y-1.5">
                  <label className={`text-[10px] font-black uppercase tracking-wider block ${subTextColor}`}>
                    किश्त विवरण / टिप्पणी (Notes / Remarks)
                  </label>
                  <input
                    type="text"
                    placeholder="उदा. दूसरी किश्त UPI द्वारा प्राप्त"
                    value={installmentNotes}
                    onChange={e => setInstallmentNotes(e.target.value)}
                    className={`w-full px-3 py-2 rounded-xl border outline-none text-xs font-bold ${inputBg}`}
                  />
                </div>

                {/* Previous Installments History */}
                {payingInstallmentBooking.installments && payingInstallmentBooking.installments.length > 0 && (
                  <div className="space-y-1.5 pt-2 border-t border-gray-200/40 dark:border-gray-700/40">
                    <span className="text-[9px] font-black uppercase text-slate-400 tracking-wider block">
                      पूर्व किश्त भुगतान इतिहास ({payingInstallmentBooking.installments.length})
                    </span>
                    <div className="space-y-1 max-h-36 overflow-y-auto custom-scrollbar">
                      {payingInstallmentBooking.installments.map(inst => {
                        const instAmt = Number(inst.paidAmount || inst.amount || 0);
                        return (
                          <div key={inst.id} className="p-2 rounded-lg bg-black/5 dark:bg-white/5 flex items-center justify-between text-[10px]">
                            <div className="flex items-center gap-1.5">
                              <span className="font-bold text-slate-800 dark:text-slate-200">
                                #{inst.installmentNumber} • {inst.paidDate || inst.date || inst.dueDate}
                              </span>
                              <span className="text-slate-400">({inst.paymentMode})</span>
                              {inst.recordedByName && (
                                <span className="text-slate-400 text-[9px]">• {inst.recordedByName}</span>
                              )}
                            </div>
                            <div className="flex items-center gap-2">
                              <span className="font-black text-emerald-500">₹{instAmt.toLocaleString()}</span>
                              <button
                                type="button"
                                disabled={isSubmittingInstallment}
                                onClick={() => handleDeleteInstallment(payingInstallmentBooking.id, inst.id, instAmt)}
                                className="p-1 rounded bg-rose-500/10 hover:bg-rose-500 text-rose-400 hover:text-white transition-all cursor-pointer text-[9px] font-bold"
                                title="गलती से भरी किश्त हटाएं / डिलीट करें (Delete Installment)"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              {/* Footer */}
              <div className="p-3.5 sm:p-4 border-t border-gray-100/10 flex gap-2.5 shrink-0 bg-black/5 dark:bg-white/5">
                <button
                  type="button"
                  onClick={() => setPayingInstallmentBooking(null)}
                  disabled={isSubmittingInstallment}
                  className={`flex-1 px-3 py-2 rounded-xl font-bold text-xs transition-all cursor-pointer ${
                    isLuxury ? 'bg-neutral-800 text-amber-500' : 'bg-gray-200 dark:bg-zinc-800 text-gray-700 dark:text-gray-300'
                  }`}
                >
                  रद्द करें (Cancel)
                </button>
                <button
                  type="button"
                  onClick={handleConfirmInstallmentPayment}
                  disabled={isSubmittingInstallment || Number(installmentAmount) <= 0}
                  className="flex-[2] px-4 py-2 rounded-xl font-black text-xs bg-amber-500 hover:bg-amber-400 text-slate-950 shadow-lg flex items-center justify-center gap-1.5 transition-all cursor-pointer disabled:opacity-50"
                >
                  {isSubmittingInstallment ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Coins className="w-4 h-4" />
                  )}
                  <span>किश्त जमा करें (Record ₹{Number(installmentAmount) || 0})</span>
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      <AlertDialog config={dialogConfig} onClose={closeDialog} theme={theme} />
    </div>
  );
};

export default MembershipEditDashboard;
