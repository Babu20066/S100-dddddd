import React, { useMemo, useState, useEffect } from 'react';
import { 
  UserCheck, Search, X, Loader2, Inbox, UserPlus, CheckCircle,
  Zap, Clock, IndianRupee, Check, AlertCircle, Calendar, History,
  Filter, ChevronDown, User as UserIcon, Shield, ArrowLeftRight,
  CheckCircle2, XCircle, AlertTriangle, RefreshCw, CheckCheck,
  Phone, MessageSquare, Sparkles, ShieldCheck, Eye, Download,
  FileSpreadsheet, Printer, Copy, ExternalLink,
  Armchair, Layers, SlidersHorizontal,
  ChevronRight, ArrowRight, CornerDownRight, Tag, HelpCircle
} from 'lucide-react';
import { 
  User, Booking, Role, ExtensionRequest, ReceiptBook, 
  Seat, AppSettings, SeatShiftRequest, SeatStatus, FlexibleBooking 
} from './types';
import { Card, Badge, AppTheme, AlertDialog, DialogType, formatIST } from './UI';
import { MockDb } from './services/mockDb';
import { 
  generateReceiptHinglishWhatsApp, 
  generateIDCardHinglishWhatsApp,
  generateRegistrationApprovedHinglishWhatsApp,
  openWhatsAppDirect 
} from './src/utils/whatsappHelper';
import * as XLSX from 'xlsx';
import ReceiptModal from './ReceiptModal';
import { safeHtml2Jpg } from './src/utils/pdfExportHelper';
import { formatCleanSeatNumber } from './src/utils/seatHelper';
import { formatRawINR } from './src/utils/currencyHelper';
import { useIncrementalBatchList } from './src/hooks/useIncrementalBatchList';
import { LoadNextBatchBar } from './src/components/LoadNextBatchBar';

interface ApprovalDashboardProps {
  users: User[];
  bookings: Booking[];
  receiptBooks: ReceiptBook[];
  theme: AppTheme;
  currentUser: User;
  onRefresh: () => Promise<void>;
  onOpenAddMember: () => void;
  seats?: Seat[];
  appSettings?: AppSettings | null;
  setActiveTab?: (tab: string) => void;
  flexibleBookings?: FlexibleBooking[];
}

type TabType = 'IDENTITY' | 'EXTENSION' | 'SEAT_SHIFTS' | 'DUPLICATES' | 'HISTORY';

export const ApprovalDashboard: React.FC<ApprovalDashboardProps> = ({ 
  users = [], 
  bookings = [], 
  receiptBooks = [], 
  theme, 
  currentUser, 
  onRefresh, 
  onOpenAddMember,
  seats = [],
  appSettings = null,
  setActiveTab
}) => {
  // Navigation & View States
  const [activeTab, setActiveTabState] = useState<TabType>('IDENTITY');
  const [viewMode, setViewMode] = useState<'CARDS' | 'TABLE'>('CARDS');
  const [searchTerm, setSearchTerm] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);

  // Extension Approval Modal & State
  const [approvingExt, setApprovingExt] = useState<ExtensionRequest | null>(null);
  const [selectedReceiptBookId, setSelectedReceiptBookId] = useState('');
  const [receiptNo, setReceiptNo] = useState('');
  const [dispatchWhatsAppReceipt, setDispatchWhatsAppReceipt] = useState(true);
  const [receiptVerification, setReceiptVerification] = useState<{ status: 'IDLE' | 'VALID' | 'INVALID', message: string | null }>({ status: 'IDLE', message: null });

  // Shift Approval Modal
  const [reviewShiftModal, setReviewShiftModal] = useState<{
    isOpen: boolean;
    request: SeatShiftRequest | null;
    action: 'APPROVE' | 'REJECT';
    notes: string;
  }>({
    isOpen: false,
    request: null,
    action: 'APPROVE',
    notes: ''
  });

  // Rejection Dialog with Custom Reason
  const [rejectDialog, setRejectDialog] = useState<{
    isOpen: boolean;
    type: 'IDENTITY' | 'EXTENSION' | 'SHIFT';
    targetId: string;
    targetName: string;
    reason: string;
  }>({
    isOpen: false,
    type: 'IDENTITY',
    targetId: '',
    targetName: '',
    reason: ''
  });

  // Student Profile Inspector Modal
  const [inspectingUser, setInspectingUser] = useState<User | null>(null);

  // Audit History Member Dossier & Receipts Modal
  const [selectedAuditMemberDossier, setSelectedAuditMemberDossier] = useState<{
    member: User;
    seatNumber: string;
    cabin: string;
    historyItem: any;
    receipts: Booking[];
    logs: any[];
  } | null>(null);

  // Digital Receipt Modal in Approval Dashboard
  const [selectedReceiptBooking, setSelectedReceiptBooking] = useState<Booking | null>(null);
  const [isGeneratingReceipt, setIsGeneratingReceipt] = useState(false);


  const handleDownloadReceiptJpg = async (booking: Booking) => {
    const element = document.getElementById('receipt-printable-area');
    if (!element) return;
    setIsGeneratingReceipt(true);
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
      setIsGeneratingReceipt(false);
    }
  };

  // Filters
  const [filterExtensionType, setFilterExtensionType] = useState<'ALL' | 'PERMANENT' | 'TEMPORARY'>('ALL');
  const [filterPaymentMode, setFilterPaymentMode] = useState<'ALL' | 'CASH' | 'ONLINE'>('ALL');
  const [filterCabin, setFilterCabin] = useState<string>('ALL');
  const [filterHistoryStatus, setFilterHistoryStatus] = useState<'ALL' | 'APPROVED' | 'REJECTED'>('ALL');
  const [filterHistoryType, setFilterHistoryType] = useState<'ALL' | 'EXTENSION' | 'SHIFT' | 'IDENTITY'>('ALL');
  const [showFilterDropdown, setShowFilterDropdown] = useState(false);

  // Copied feedback
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // General Dialog
  const [dialogConfig, setDialogConfig] = useState<{ 
      isOpen: boolean, 
      type: DialogType, 
      title: string, 
      message: string, 
      onConfirm?: () => void 
  }>({
      isOpen: false, type: 'INFO', title: '', message: ''
  });

  const isLuxury = theme === 'LUXURY';
  const isRoyal = theme === 'ROYAL';
  const isDark = theme !== 'STANDARD';

  // Role hierarchy check
  const getApprovalHierarchy = (targetRole: Role, actorRole: Role) => {
    if (actorRole === Role.MASTER) return targetRole !== Role.MASTER;
    if (actorRole === Role.OWNER) return targetRole === Role.ADMIN || targetRole === Role.USER;
    if (actorRole === Role.ADMIN) return targetRole === Role.USER;
    return false;
  };

  // 1. Pending Identity / User Registration Requests
  const pendingUsers = useMemo(() => {
    return users
      .filter(u => u && u.status === 'PENDING')
      .filter(u => getApprovalHierarchy(u.role, currentUser.role))
      .filter(u => {
        if (!searchTerm.trim()) return true;
        const q = searchTerm.toLowerCase();
        return (
          String(u.name || '').toLowerCase().includes(q) ||
          String(u.phone || '').toLowerCase().includes(q) ||
          String(u.username || '').toLowerCase().includes(q) ||
          String(u.email || '').toLowerCase().includes(q) ||
          String(u.fatherName || '').toLowerCase().includes(q)
        );
      });
  }, [users, currentUser.role, searchTerm]);

  // 2. Pending Extension Requests
  const extensionRequests = useMemo(() => {
    return (MockDb.getExtensionRequests() || [])
      .filter(r => r && r.status === 'PENDING')
      .filter(r => {
        if (filterExtensionType !== 'ALL' && (r.memberstypetp || r.extensionType) !== filterExtensionType) return false;
        if (filterPaymentMode !== 'ALL' && (r.paymentMode || 'CASH') !== filterPaymentMode) return false;
        if (!searchTerm.trim()) return true;
        const q = searchTerm.toLowerCase();
        return (
          String(r.userName || '').toLowerCase().includes(q) ||
          String(r.userPhone || '').toLowerCase().includes(q) ||
          String(r.upiReference || '').toLowerCase().includes(q) ||
          String(r.paymentName || '').toLowerCase().includes(q) ||
          String(r.receiptNo || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => new Date(b.timestamp || 0).getTime() - new Date(a.timestamp || 0).getTime());
  }, [searchTerm, filterExtensionType, filterPaymentMode]);

  // 3. Seat Shift Requests
  const shiftRequests = useMemo(() => {
    return (MockDb.getSeatShiftRequests() || [])
      .filter(r => r && r.status === 'PENDING')
      .filter(r => {
        if (filterCabin !== 'ALL' && r.targetCabinId !== filterCabin && r.currentCabinId !== filterCabin) return false;
        if (!searchTerm.trim()) return true;
        const q = searchTerm.toLowerCase();
        return (
          String(r.userName || '').toLowerCase().includes(q) ||
          String(r.userPhone || '').toLowerCase().includes(q) ||
          String(r.targetSeatNumber || '').toLowerCase().includes(q) ||
          String(r.currentSeatNumber || '').toLowerCase().includes(q) ||
          String(r.reason || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => new Date(b.timestamp || 0).getTime() - new Date(a.timestamp || 0).getTime());
  }, [searchTerm, filterCabin]);

  // 4. Duplicate Transactions Detection
  const duplicateTransactions = useMemo(() => {
    const allItems: any[] = [];
    
    // Collect all transactions from bookings
    (bookings || []).forEach(b => {
      if (b && b.upiReference && b.status !== 'REJECTED' && b.status !== 'CANCELLED') {
        allItems.push({
          type: 'BOOKING',
          id: b.id,
          ref: String(b.upiReference).trim(),
          time: b.transactionTime || b.onlineTime || '',
          amount: b.amount,
          userId: b.userId,
          userName: (users || []).find(u => u && u.id === b.userId)?.name || 'Unknown',
          userPhone: (users || []).find(u => u && u.id === b.userId)?.phone || '',
          seatId: b.seatId,
          status: b.status,
          timestamp: b.timestamp || b.startDate
        });
      }
    });

    // Collect all transactions from extension requests
    (MockDb.getExtensionRequests() || []).forEach(r => {
      if (r && r.upiReference && r.status !== 'REJECTED') {
        allItems.push({
          type: 'EXTENSION',
          id: r.id,
          ref: String(r.upiReference).trim(),
          time: r.transactionTime || '',
          amount: r.amount,
          userId: r.userId,
          userName: r.userName,
          userPhone: r.userPhone,
          status: r.status,
          timestamp: r.timestamp
        });
      }
    });

    // Find duplicates by ref
    const refCounts: Record<string, number> = {};
    allItems.forEach(item => {
      const ref = String(item.ref || '').trim().toUpperCase();
      if (ref) refCounts[ref] = (refCounts[ref] || 0) + 1;
    });

    const duplicates = allItems.filter(item => {
      const ref = String(item.ref || '').trim().toUpperCase();
      return ref && refCounts[ref] > 1;
    });

    // Grouping logic: Same Ref + Same Time
    const groups: Record<string, any[]> = {};
    duplicates.forEach(item => {
      const ref = String(item.ref || '').trim().toUpperCase();
      const time = String(item.time || '').trim();
      const key = `${ref}_${time}`;
      if (!groups[key]) groups[key] = [];
      groups[key].push(item);
    });

    return {
      allDuplicates: duplicates.sort((a, b) => String(a.ref).localeCompare(String(b.ref))),
      groupedDuplicates: Object.values(groups).filter(g => g.length > 1)
    };
  }, [bookings, users]);

  // 6. Comprehensive Audit History Ledger
  const fullHistoryList = useMemo(() => {
    const list: any[] = [];

    const userMap = new Map<string, User>();
    const userByNameMap = new Map<string, User>();
    const userByPhoneMap = new Map<string, User>();
    (users || []).forEach(u => {
      if (!u) return;
      if (u.id) userMap.set(u.id, u);
      if (u.name) userByNameMap.set(String(u.name).toLowerCase().trim(), u);
      if (u.phone !== undefined && u.phone !== null) userByPhoneMap.set(String(u.phone).trim(), u);
    });

    const activeSeatByUserMap = new Map<string, Seat>();
    (seats || []).forEach(s => {
      if (s.currentUserId) activeSeatByUserMap.set(s.currentUserId, s);
      if (s.seattemporaryuserid) activeSeatByUserMap.set(s.seattemporaryuserid, s);
    });

    const bookingsByUserMap = new Map<string, Booking[]>();
    (bookings || []).forEach(b => {
      if (b.userId) {
        let arr = bookingsByUserMap.get(b.userId);
        if (!arr) { arr = []; bookingsByUserMap.set(b.userId, arr); }
        arr.push(b);
      }
    });

    // Helper to resolve seat
    const resolveSeatForMember = (uId?: any, uName?: any, uPhone?: any, fallbackSeat?: string, fallbackCabin?: string) => {
      const cleanPhone = (uPhone !== undefined && uPhone !== null) ? String(uPhone).trim() : '';
      const cleanName = (uName !== undefined && uName !== null) ? String(uName).toLowerCase().trim() : '';
      const cleanId = (uId !== undefined && uId !== null) ? String(uId).trim() : '';

      const mem = (cleanId ? userMap.get(cleanId) : null) ||
        (cleanName ? userByNameMap.get(cleanName) : null) ||
        (cleanPhone ? userByPhoneMap.get(cleanPhone) : null) || null;

      let seatNum = '';
      let cab = '';

      if (mem) {
        const s = activeSeatByUserMap.get(mem.id);
        if (s) {
          seatNum = formatCleanSeatNumber(s.seatNumber, seats) || s.seatNumber;
          cab = s.cabinId ? s.cabinId.replace(/^CABIN-/i, 'Cabin ') : 'Cabin A';
        } else {
          const uBks = bookingsByUserMap.get(mem.id) || [];
          const bSeat = uBks.find(b => b.seatId);
          if (bSeat && bSeat.seatId) {
            seatNum = formatCleanSeatNumber(bSeat.seatId, seats) || String(bSeat.seatId);
            const sObj = seats.find(x => x.id === bSeat.seatId || x.seatNumber === bSeat.seatId);
            if (sObj?.cabinId) cab = sObj.cabinId.replace(/^CABIN-/i, 'Cabin ');
          }
        }
      }

      if (!seatNum && fallbackSeat) {
        seatNum = formatCleanSeatNumber(fallbackSeat, seats) || fallbackSeat;
        cab = fallbackCabin || '';
      }

      return { mem, seatNum: seatNum || 'Flexi', cab: cab || 'General' };
    };

    // Historical Extensions
    (MockDb.getExtensionRequests() || []).forEach(r => {
      if (r && r.status !== 'PENDING') {
        const { mem, seatNum, cab } = resolveSeatForMember(r.userId, r.userName, r.userPhone);
        list.push({
          type: 'EXTENSION',
          id: r.id,
          userId: r.userId,
          title: `Membership Extension (+${r.extendedDays} Days)`,
          userName: r.userName,
          userPhone: r.userPhone,
          amount: r.amount,
          status: r.status,
          receiptNo: r.receiptNo,
          approvedBy: r.approvedBy,
          timestamp: r.approvedAt || r.timestamp,
          member: mem,
          resolvedSeatNumber: seatNum,
          resolvedCabin: cab,
          details: `Extended till: ${formatIST(r.newEndDate, { dateOnly: true })} | Mode: ${r.paymentMode || 'CASH'}`
        });
      }
    });

    // Historical Shifts
    (MockDb.getSeatShiftRequests() || []).forEach(s => {
      if (s && s.status !== 'PENDING') {
        const { mem, seatNum, cab } = resolveSeatForMember(s.userId, s.userName, s.userPhone, s.targetSeatNumber || s.currentSeatNumber, s.targetCabinId);
        list.push({
          type: 'SHIFT',
          id: s.id,
          userId: s.userId,
          title: `Seat Shift: #${s.currentSeatNumber || 'N/A'} ➔ #${s.targetSeatNumber} (${s.targetCabinId})`,
          userName: s.userName,
          userPhone: s.userPhone,
          status: s.status,
          approvedBy: s.reviewedBy,
          timestamp: s.reviewedAt || s.timestamp,
          member: mem,
          resolvedSeatNumber: seatNum,
          resolvedCabin: cab,
          details: `Reason: ${s.reason || 'N/A'} ${s.reviewNotes ? `| Note: ${s.reviewNotes}` : ''}`
        });
      }
    });

    return list
      .filter(item => {
        if (filterHistoryStatus !== 'ALL' && item.status !== filterHistoryStatus) return false;
        if (filterHistoryType !== 'ALL' && item.type !== filterHistoryType) return false;
        if (!searchTerm.trim()) return true;
        const q = searchTerm.toLowerCase();
        return (
          String(item.userName || '').toLowerCase().includes(q) ||
          String(item.userPhone || '').toLowerCase().includes(q) ||
          String(item.resolvedSeatNumber || '').toLowerCase().includes(q) ||
          String(item.title || '').toLowerCase().includes(q) ||
          String(item.receiptNo || '').toLowerCase().includes(q) ||
          String(item.details || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => new Date(b.timestamp || 0).getTime() - new Date(a.timestamp || 0).getTime());
  }, [users, seats, bookings, searchTerm, filterHistoryStatus, filterHistoryType]);

  const pendingUsersBatch = useIncrementalBatchList(pendingUsers, {
    batchSize: 10,
    searchQuery: searchTerm,
    resetKey: activeTab
  });

  const extensionBatch = useIncrementalBatchList(extensionRequests, {
    batchSize: 10,
    searchQuery: searchTerm,
    resetKey: `${activeTab}|${filterExtensionType}|${filterPaymentMode}`
  });

  const shiftBatch = useIncrementalBatchList(shiftRequests, {
    batchSize: 10,
    searchQuery: searchTerm,
    resetKey: `${activeTab}|${filterCabin}`
  });

  const approvalHistoryBatch = useIncrementalBatchList(fullHistoryList, {
    batchSize: 10,
    searchQuery: searchTerm,
    resetKey: `${activeTab}|${filterHistoryStatus}|${filterHistoryType}`
  });

  // Live KPI Summary
  const kpiStats = useMemo(() => {
    const pendingIdentityCount = pendingUsers.length;
    const pendingExtCount = extensionRequests.length;
    const pendingExtTotalAmount = extensionRequests.reduce((sum, r) => sum + Number(r.amount || 0), 0);
    const pendingShiftCount = shiftRequests.length;
    const duplicateCount = duplicateTransactions.allDuplicates.length;
    const totalPendingCount = pendingIdentityCount + pendingExtCount + pendingShiftCount;

    return {
      pendingIdentityCount,
      pendingExtCount,
      pendingExtTotalAmount,
      pendingShiftCount,
      duplicateCount,
      totalPendingCount,
      historyCount: fullHistoryList.length
    };
  }, [pendingUsers, extensionRequests, shiftRequests, duplicateTransactions, fullHistoryList]);

  // Cabins list for filter
  const cabinList = useMemo(() => {
    const set = new Set<string>();
    seats.forEach(s => {
      if (s.cabinId) set.add(s.cabinId);
    });
    return Array.from(set).sort();
  }, [seats]);

  // Open Receipt Books for auto-selection
  const openExtensionBooks = useMemo(() => {
    return receiptBooks.filter(b => b.status === 'OPEN' && (b.type === 'EXTENSION' || b.type === 'NORMAL' || !b.type));
  }, [receiptBooks]);

  // Set default receipt book when modal opens
  useEffect(() => {
    if (approvingExt && openExtensionBooks.length > 0) {
      const extBook = openExtensionBooks.find(b => b.type === 'EXTENSION') || openExtensionBooks[0];
      setSelectedReceiptBookId(extBook.id);
      
      // Auto-suggest next sequential receipt number
      if (extBook.currentSerial !== undefined) {
        const nextSerial = extBook.currentSerial + 1;
        setReceiptNo(String(nextSerial));
      } else if (extBook.serialStart !== undefined) {
        setReceiptNo(String(extBook.serialStart));
      }
    }
  }, [approvingExt, openExtensionBooks]);

  // Validate Receipt Number Collision
  useEffect(() => {
    const serial = receiptNo.trim();
    if (!serial) {
      setReceiptVerification({ status: 'IDLE', message: null });
      return;
    }

    const existingBooking = (bookings || []).find(b => b && String(b.receiptNo || '').trim() === serial && b.status !== 'REJECTED');
    if (existingBooking) {
      const u = (users || []).find(usr => usr && usr.id === existingBooking.userId);
      const uName = u ? u.name : 'Another Member';
      setReceiptVerification({ 
        status: 'INVALID', 
        message: `Collision: Already assigned to ${uName} (#${serial})` 
      });
    } else {
      setReceiptVerification({ status: 'VALID', message: 'Verified: Unique & Valid Serial' });
    }
  }, [receiptNo, bookings, users]);

  // Copy helper
  const handleCopy = (text: string, id: string) => {
    if (!text) return;
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  // Manual Refresh
  const handleManualRefresh = async () => {
    setIsRefreshing(true);
    try {
      await onRefresh();
    } finally {
      setTimeout(() => setIsRefreshing(false), 500);
    }
  };

  // ==========================================
  // 1. IDENTITY ADMISSION ACTIONS
  // ==========================================
  const handleIdentityAuthorization = async (user: User, dispatchWhatsApp: boolean = true) => {
    setIsSubmitting(true);
    try {
      await MockDb.updateUser(user.id, { 
        status: 'ACTIVE',
        parentId: currentUser.id,
        parentIdname: currentUser.name
      });
      await onRefresh();

      if (dispatchWhatsApp && user.phone) {
        const activeSeat = seats?.find(s => s.currentUserId === user.id || s.seattemporaryuserid === user.id);
        const msg = generateRegistrationApprovedHinglishWhatsApp({
          user,
          seat: activeSeat,
          appSettings,
          approverName: currentUser.name,
          shiftInfo: (user as any).slot ? String((user as any).slot) : undefined
        });
        openWhatsAppDirect(user.phone, msg);
      }

      setDialogConfig({
        isOpen: true,
        type: 'SUCCESS',
        title: 'Member Admitted & Authorized',
        message: `${user.name} is now an active member of the registry. Access credentials have been enabled.`
      });
    } catch (e) {
      setDialogConfig({
        isOpen: true,
        type: 'ERROR',
        title: 'Authorization Failed',
        message: 'Could not complete identity authorization. Please check network connection.'
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  // ==========================================
  // 2. EXTENSION APPROVAL ACTIONS
  // ==========================================
  const handleApproveExtension = async (req: ExtensionRequest) => {
    const book = receiptBooks.find(b => b.id === selectedReceiptBookId);
    setIsSubmitting(true);
    try {
      await MockDb.approveExtensionRequest(
        req.id, 
        currentUser.id, 
        receiptNo.trim() || undefined, 
        book?.id, 
        book?.name
      );
      await onRefresh();

      // Dispatch official WhatsApp Receipt
      if (dispatchWhatsAppReceipt && req.userPhone) {
        const studentUser = users.find(u => u.id === req.userId) || {
          id: req.userId,
          name: req.userName,
          phone: req.userPhone,
          username: req.userPhone,
          pin: '••••',
          role: Role.USER,
          password: '',
          status: 'ACTIVE'
        };

        const studentBooking: Booking = {
          id: `b-${req.id}`,
          userId: req.userId,
          seatId: 'EXTENSION',
          startDate: req.currentEndDate,
          endDate: req.newEndDate,
          receiptNo: receiptNo.trim() || req.receiptNo || 'EXT-PROCESSED',
          receiptBookName: book?.name,
          amount: req.amount,
          durationMonths: 0,
          paymentMode: req.paymentMode || 'CASH',
          upiReference: req.upiReference,
          paymentName: req.paymentName,
          status: 'APPROVED',
          bookingType: 'RENEWAL',
          timestamp: new Date().toISOString()
        };

        const activeSeat = seats.find(s => s.currentUserId === req.userId || s.seattemporaryuserid === req.userId);

        const receiptMessage = generateReceiptHinglishWhatsApp({
          booking: studentBooking,
          user: studentUser as User,
          seat: activeSeat,
          appSettings: appSettings,
          approverName: currentUser.name
        });

        openWhatsAppDirect(req.userPhone, receiptMessage);
      }

      setApprovingExt(null);
      setReceiptNo('');
      setSelectedReceiptBookId('');
      setDialogConfig({
        isOpen: true,
        type: 'SUCCESS',
        title: 'Membership Extension Approved',
        message: `Extension for ${req.userName} has been finalized. New validity date: ${formatIST(req.newEndDate, { dateOnly: true })}.`
      });
    } catch (e: any) {
      setDialogConfig({
        isOpen: true,
        type: 'ERROR',
        title: 'Approval Error',
        message: e?.message || 'Failed to approve extension request.'
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  // ==========================================
  // 3. SEAT SHIFT APPROVAL ACTIONS
  // ==========================================
  const handleExecuteShiftAction = async () => {
    if (!reviewShiftModal.request) return;
    setIsSubmitting(true);
    try {
      if (reviewShiftModal.action === 'APPROVE') {
        await MockDb.approveSeatShiftRequest(
          reviewShiftModal.request.id,
          currentUser.id,
          currentUser.name,
          reviewShiftModal.notes
        );
        setDialogConfig({
          isOpen: true,
          type: 'SUCCESS',
          title: 'Seat Shift Approved',
          message: `${reviewShiftModal.request.userName} has been successfully relocated to Seat #${reviewShiftModal.request.targetSeatNumber} (${reviewShiftModal.request.targetCabinId}).`
        });
      } else {
        await MockDb.rejectSeatShiftRequest(
          reviewShiftModal.request.id,
          currentUser.id,
          currentUser.name,
          reviewShiftModal.notes || 'Seat change request could not be fulfilled at this time.'
        );
        setDialogConfig({
          isOpen: true,
          type: 'INFO',
          title: 'Seat Shift Request Rejected',
          message: `Request for ${reviewShiftModal.request.userName} has been rejected.`
        });
      }
      await onRefresh();
      setReviewShiftModal({ isOpen: false, request: null, action: 'APPROVE', notes: '' });
    } catch (e: any) {
      setDialogConfig({
        isOpen: true,
        type: 'ERROR',
        title: 'Action Failed',
        message: e?.message || 'Failed to process seat shift action.'
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  // ==========================================
  // 4. REJECTION WITH REASON HANDLER
  // ==========================================
  const handleConfirmRejectionWithReason = async () => {
    if (!rejectDialog.targetId) return;
    setIsSubmitting(true);
    try {
      if (rejectDialog.type === 'IDENTITY') {
        await MockDb.deleteRecord('USERS', rejectDialog.targetId);
        await MockDb.createLog(
          'USER_REGISTRATION_REJECTED',
          `Registration for ${rejectDialog.targetName} rejected by ${currentUser.name}. Reason: ${rejectDialog.reason || 'Not approved'}`,
          currentUser.id
        );
      } else if (rejectDialog.type === 'EXTENSION') {
        await MockDb.rejectExtensionRequest(rejectDialog.targetId, currentUser.id);
      }
      await onRefresh();
      setRejectDialog({ isOpen: false, type: 'IDENTITY', targetId: '', targetName: '', reason: '' });
      setDialogConfig({
        isOpen: true,
        type: 'INFO',
        title: 'Request Rejected',
        message: `The ${rejectDialog.type.toLowerCase()} request for ${rejectDialog.targetName} has been rejected.`
      });
    } catch (e: any) {
      setDialogConfig({
        isOpen: true,
        type: 'ERROR',
        title: 'Rejection Failed',
        message: e?.message || 'Could not complete rejection.'
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  // ==========================================
  // 6. EXPORT SUMMARY TO EXCEL / CSV
  // ==========================================
  const handleExportApprovalsReport = () => {
    try {
      const wb = XLSX.utils.book_new();

      // Sheet 1: Pending Extensions
      const extRows = extensionRequests.map(r => ({
        'Student Name': r.userName,
        'Phone Number': r.userPhone,
        'Current End Date': r.currentEndDate,
        'Extension Days': r.extendedDays,
        'New End Date': r.newEndDate,
        'Fee Amount (INR)': r.amount,
        'Payment Mode': r.paymentMode || 'CASH',
        'UPI Reference': r.upiReference || 'N/A',
        'Requested At': formatIST(r.timestamp)
      }));
      const wsExt = XLSX.utils.json_to_sheet(extRows.length ? extRows : [{ 'Status': 'No Pending Extensions' }]);
      XLSX.utils.book_append_sheet(wb, wsExt, 'Pending Extensions');

      // Sheet 2: Pending Registrations
      const regRows = pendingUsers.map(u => ({
        'Name': u.name,
        'Phone': u.phone || 'N/A',
        'Username': u.username,
        'Role': u.role,
        'Father Name': u.fatherName || 'N/A',
        'Email': u.email || 'N/A',
        'Joined Date': u.joinedDate || 'N/A'
      }));
      const wsReg = XLSX.utils.json_to_sheet(regRows.length ? regRows : [{ 'Status': 'No Pending Registrations' }]);
      XLSX.utils.book_append_sheet(wb, wsReg, 'Pending Registrations');

      // Sheet 3: Pending Seat Shifts
      const shiftRows = shiftRequests.map(s => ({
        'Student Name': s.userName,
        'Phone': s.userPhone,
        'Current Seat': s.currentSeatNumber || 'N/A',
        'Target Seat': s.targetSeatNumber,
        'Target Sector': s.targetCabinId,
        'Reason': s.reason,
        'Requested At': formatIST(s.timestamp)
      }));
      const wsShift = XLSX.utils.json_to_sheet(shiftRows.length ? shiftRows : [{ 'Status': 'No Pending Shifts' }]);
      XLSX.utils.book_append_sheet(wb, wsShift, 'Pending Shifts');

      XLSX.writeFile(wb, `Super100_Approvals_Queue_${new Date().toISOString().split('T')[0]}.xlsx`);

      setDialogConfig({
        isOpen: true,
        type: 'SUCCESS',
        title: 'Export Generated',
        message: 'Approvals queue report workbook has been downloaded successfully.'
      });
    } catch (err) {
      console.error(err);
      alert('Export failed. Please check browser permissions.');
    }
  };

  const inputClass = `w-full px-3.5 py-2 rounded-xl border text-xs font-bold outline-none transition-all ${
    isLuxury 
      ? 'bg-neutral-900/90 border-neutral-700 text-amber-50 focus:border-amber-500' 
      : isDark
        ? 'bg-zinc-900 border-zinc-700 text-white focus:border-brand-500'
        : 'bg-white border-slate-200 text-slate-900 focus:border-brand-500 shadow-sm'
  }`;

  return (
    <div className="space-y-4 animate-in fade-in duration-300 pb-12">
      {/* Alert & Notice Dialog */}
      <AlertDialog 
        config={dialogConfig} 
        onClose={() => setDialogConfig({...dialogConfig, isOpen: false})} 
        theme={theme} 
      />

      {/* ========================================================================= */}
      {/* 1. TOP COMMAND BAR & METRIC BADGES */}
      {/* ========================================================================= */}
      <div className={`p-3.5 sm:p-5 rounded-2xl border backdrop-blur-md shadow-lg relative overflow-hidden transition-all ${
        isRoyal
          ? 'bg-gradient-to-r from-zinc-950 via-zinc-900 to-amber-950/40 border-amber-500/20 text-white'
          : isLuxury
            ? 'bg-gradient-to-r from-neutral-950 via-neutral-900 to-amber-950/30 border-amber-500/30 text-amber-50'
            : isDark
              ? 'bg-zinc-900/90 border-zinc-800 text-white'
              : 'bg-gradient-to-r from-slate-900 via-slate-800 to-brand-900 border-slate-700 text-white'
      }`}>
        <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4 relative z-10">
          
          {/* Title & Perspective */}
          <div className="flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-2xl bg-brand-500/20 border border-brand-500/30 flex items-center justify-center text-brand-400 shadow-inner">
              <ShieldCheck className="w-6 h-6 animate-pulse" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base sm:text-lg font-black tracking-tight uppercase">
                  Management Approvals Command
                </h2>
                <span className="px-2 py-0.5 rounded-md bg-amber-500/20 text-amber-300 border border-amber-500/30 text-[9px] font-black uppercase tracking-wider">
                  {currentUser.role} PERSPECTIVE
                </span>
              </div>
            </div>
          </div>

          {/* Quick Command Actions */}
          <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto">
            <button 
              onClick={handleManualRefresh}
              disabled={isRefreshing}
              className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-[10px] font-black uppercase tracking-wider flex items-center gap-1.5 transition-all cursor-pointer disabled:opacity-50"
              title="Sync & Defragment Approvals Data"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin text-amber-400' : ''}`} />
              <span>{isRefreshing ? 'Syncing...' : 'Sync Data'}</span>
            </button>

            <button 
              onClick={handleExportApprovalsReport}
              className="px-3 py-2 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/40 text-emerald-300 text-[10px] font-black uppercase tracking-wider flex items-center gap-1.5 transition-all cursor-pointer"
              title="Export Approvals Dossier to Excel"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Export Excel</span>
            </button>

            <button 
              onClick={onOpenAddMember}
              className="px-4 py-2 rounded-xl bg-brand-500 hover:bg-brand-600 text-white text-[10px] font-black uppercase tracking-wider flex items-center gap-1.5 transition-all shadow-md cursor-pointer"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>Admit Member</span>
            </button>
          </div>
        </div>

        {/* Live KPI Metric Counters Strip */}
        <div className="grid grid-cols-2 xs:grid-cols-3 sm:grid-cols-5 gap-2 mt-4 pt-3.5 border-t border-white/10">
          
          <button 
            onClick={() => setActiveTabState('IDENTITY')}
            className={`p-2.5 rounded-xl border text-left transition-all ${
              activeTab === 'IDENTITY' 
                ? 'bg-amber-500/25 border-amber-500/50 shadow-md ring-1 ring-amber-500/50' 
                : 'bg-white/5 border-white/10 hover:bg-white/10'
            }`}
          >
            <div className="flex justify-between items-center opacity-70 mb-1">
              <span className="text-[8px] font-black uppercase tracking-wider">Identities</span>
              <UserCheck className="w-3 h-3 text-amber-400" />
            </div>
            <p className="text-base font-black tracking-tight text-amber-300">{kpiStats.pendingIdentityCount}</p>
          </button>

          <button 
            onClick={() => setActiveTabState('EXTENSION')}
            className={`p-2.5 rounded-xl border text-left transition-all ${
              activeTab === 'EXTENSION' 
                ? 'bg-emerald-500/25 border-emerald-500/50 shadow-md ring-1 ring-emerald-500/50' 
                : 'bg-white/5 border-white/10 hover:bg-white/10'
            }`}
          >
            <div className="flex justify-between items-center opacity-70 mb-1">
              <span className="text-[8px] font-black uppercase tracking-wider">Extensions</span>
              <Zap className="w-3 h-3 text-emerald-400" />
            </div>
            <div className="flex items-baseline gap-1">
              <p className="text-base font-black tracking-tight text-emerald-300">{kpiStats.pendingExtCount}</p>
              {kpiStats.pendingExtTotalAmount > 0 && (
                <span className="text-[9px] font-black opacity-80 text-emerald-200">₹{kpiStats.pendingExtTotalAmount}</span>
              )}
            </div>
          </button>

          <button 
            onClick={() => setActiveTabState('SEAT_SHIFTS')}
            className={`p-2.5 rounded-xl border text-left transition-all ${
              activeTab === 'SEAT_SHIFTS' 
                ? 'bg-blue-500/25 border-blue-500/50 shadow-md ring-1 ring-blue-500/50' 
                : 'bg-white/5 border-white/10 hover:bg-white/10'
            }`}
          >
            <div className="flex justify-between items-center opacity-70 mb-1">
              <span className="text-[8px] font-black uppercase tracking-wider">Seat Shifts</span>
              <ArrowLeftRight className="w-3 h-3 text-blue-400" />
            </div>
            <p className="text-base font-black tracking-tight text-blue-300">{kpiStats.pendingShiftCount}</p>
          </button>

          <button 
            onClick={() => setActiveTabState('DUPLICATES')}
            className={`p-2.5 rounded-xl border text-left transition-all ${
              activeTab === 'DUPLICATES' 
                ? 'bg-red-500/25 border-red-500/50 shadow-md ring-1 ring-red-500/50' 
                : 'bg-white/5 border-white/10 hover:bg-white/10'
            }`}
          >
            <div className="flex justify-between items-center opacity-70 mb-1">
              <span className="text-[8px] font-black uppercase tracking-wider">UPI Sentinel</span>
              <AlertTriangle className="w-3 h-3 text-red-400" />
            </div>
            <p className={`text-base font-black tracking-tight ${kpiStats.duplicateCount > 0 ? 'text-red-400' : 'text-zinc-400'}`}>
              {kpiStats.duplicateCount}
            </p>
          </button>

          <button 
            onClick={() => setActiveTabState('HISTORY')}
            className={`p-2.5 rounded-xl border text-left transition-all ${
              activeTab === 'HISTORY' 
                ? 'bg-cyan-500/25 border-cyan-500/50 shadow-md ring-1 ring-cyan-500/50' 
                : 'bg-white/5 border-white/10 hover:bg-white/10'
            }`}
          >
            <div className="flex justify-between items-center opacity-70 mb-1">
              <span className="text-[8px] font-black uppercase tracking-wider">Archive</span>
              <History className="w-3 h-3 text-cyan-400" />
            </div>
            <p className="text-base font-black tracking-tight text-cyan-300">{kpiStats.historyCount}</p>
          </button>

        </div>
      </div>

      {/* ========================================================================= */}
      {/* 2. TAB CONTROLS, SEARCH & ADVANCED FILTERS */}
      {/* ========================================================================= */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-3 px-1">
        
        {/* Tab Badges */}
        <div className="flex flex-wrap items-center gap-1.5 w-full md:w-auto">
          {[
            { id: 'IDENTITY', label: 'Identity Registrations', count: kpiStats.pendingIdentityCount, icon: UserCheck, color: 'amber' },
            { id: 'EXTENSION', label: 'Membership Extensions', count: kpiStats.pendingExtCount, icon: Zap, color: 'emerald' },
            { id: 'SEAT_SHIFTS', label: 'Seat Shifts', count: kpiStats.pendingShiftCount, icon: ArrowLeftRight, color: 'blue' },
            { id: 'DUPLICATES', label: 'Duplicate Sentinel', count: kpiStats.duplicateCount, icon: AlertTriangle, color: 'red' },
            { id: 'HISTORY', label: 'Audit Ledger', count: kpiStats.historyCount, icon: History, color: 'zinc' }
          ].map(tab => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTabState(tab.id as TabType)}
                className={`px-3 py-2 rounded-xl text-[10px] font-black uppercase tracking-wider flex items-center gap-2 border transition-all cursor-pointer ${
                  isActive
                    ? isLuxury
                      ? 'bg-amber-500/20 text-amber-300 border-amber-500/40 shadow-sm'
                      : isRoyal
                        ? 'bg-amber-500/20 text-amber-300 border-amber-500/40 shadow-sm'
                        : isDark
                          ? 'bg-brand-500/20 text-brand-300 border-brand-500/40 shadow-sm'
                          : 'bg-brand-600 text-white border-brand-600 shadow-md'
                    : isDark
                      ? 'bg-zinc-900/60 border-zinc-800 text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800'
                      : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
                <span className={`px-1.5 py-0.2 text-[9px] font-black rounded-md ${
                  isActive
                    ? 'bg-white/20 text-white'
                    : isDark ? 'bg-zinc-800 text-zinc-300' : 'bg-slate-100 text-slate-700'
                }`}>
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Search, Filter Dropdown & View Mode */}
        <div className="flex items-center gap-2 w-full md:w-auto">
          {/* Universal Search Bar */}
          <div className="relative flex-1 md:w-64">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 opacity-40" />
            <input 
              type="text" 
              placeholder="Search by name, phone, UPI, seat..." 
              className={`${inputClass} pl-9 h-9`}
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
            {searchTerm && (
              <button 
                onClick={() => setSearchTerm('')} 
                className="absolute right-2.5 top-1/2 -translate-y-1/2 opacity-40 hover:opacity-100"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Filter Dropdown */}
          <div className="relative">
            <button 
              onClick={() => setShowFilterDropdown(!showFilterDropdown)}
              className={`p-2 rounded-xl border flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider transition-all ${
                (filterExtensionType !== 'ALL' || filterPaymentMode !== 'ALL' || filterCabin !== 'ALL' || filterHistoryStatus !== 'ALL')
                  ? 'bg-brand-500/20 border-brand-500 text-brand-400'
                  : isDark ? 'bg-zinc-900 border-zinc-700 text-zinc-400' : 'bg-white border-slate-200 text-slate-700'
              }`}
              title="Filter Records"
            >
              <Filter className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Filter</span>
              <ChevronDown className="w-3 h-3 opacity-60" />
            </button>

            {showFilterDropdown && (
              <div className={`absolute right-0 mt-2 w-64 rounded-2xl shadow-2xl border p-3 z-50 animate-in fade-in slide-in-from-top-2 space-y-3 ${
                isLuxury
                  ? 'bg-neutral-950 border-neutral-800 text-amber-50'
                  : isDark
                    ? 'bg-zinc-950 border-zinc-800 text-white'
                    : 'bg-white border-slate-200 text-slate-900'
              }`}>
                <div className="flex justify-between items-center border-b pb-2 border-white/10">
                  <span className="text-[10px] font-black uppercase tracking-wider">Advanced Filters</span>
                  <button 
                    onClick={() => {
                      setFilterExtensionType('ALL');
                      setFilterPaymentMode('ALL');
                      setFilterCabin('ALL');
                      setFilterHistoryStatus('ALL');
                      setShowFilterDropdown(false);
                    }}
                    className="text-[9px] font-black uppercase text-red-400 hover:underline"
                  >
                    Reset
                  </button>
                </div>

                {/* Filter by Extension Plan */}
                <div>
                  <label className="text-[8.5px] font-black uppercase opacity-60 block mb-1">Plan Type</label>
                  <div className="grid grid-cols-3 gap-1">
                    {(['ALL', 'PERMANENT', 'TEMPORARY'] as const).map(t => (
                      <button
                        key={t}
                        onClick={() => setFilterExtensionType(t)}
                        className={`px-2 py-1 text-[8.5px] font-bold rounded-lg uppercase border transition-all ${
                          filterExtensionType === t ? 'bg-brand-500 text-white border-brand-500' : 'border-white/10 opacity-70'
                        }`}
                      >
                        {t === 'PERMANENT' ? 'Perm' : t === 'TEMPORARY' ? 'Temp' : 'All'}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Filter by Payment Mode */}
                <div>
                  <label className="text-[8.5px] font-black uppercase opacity-60 block mb-1">Payment Mode</label>
                  <div className="grid grid-cols-3 gap-1">
                    {(['ALL', 'ONLINE', 'CASH'] as const).map(m => (
                      <button
                        key={m}
                        onClick={() => setFilterPaymentMode(m)}
                        className={`px-2 py-1 text-[8.5px] font-bold rounded-lg uppercase border transition-all ${
                          filterPaymentMode === m ? 'bg-brand-500 text-white border-brand-500' : 'border-white/10 opacity-70'
                        }`}
                      >
                        {m}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Filter by Cabin */}
                {cabinList.length > 0 && (
                  <div>
                    <label className="text-[8.5px] font-black uppercase opacity-60 block mb-1">Sector / Cabin</label>
                    <select
                      value={filterCabin}
                      onChange={(e) => setFilterCabin(e.target.value)}
                      className={inputClass + " h-8 py-0 text-[10px]"}
                    >
                      <option value="ALL">All Cabins</option>
                      {cabinList.map(c => (
                        <option key={c} value={c}>Cabin {c}</option>
                      ))}
                    </select>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Cards vs Table Switch */}
          <div className={`flex items-center p-0.5 rounded-xl border ${isDark ? 'bg-zinc-900 border-zinc-800' : 'bg-slate-100 border-slate-200'}`}>
            <button 
              onClick={() => setViewMode('CARDS')}
              className={`p-1.5 rounded-lg text-xs transition-all ${viewMode === 'CARDS' ? 'bg-brand-500 text-white shadow-sm' : 'opacity-60'}`}
              title="Card Grid View"
            >
              <Layers className="w-3.5 h-3.5" />
            </button>
            <button 
              onClick={() => setViewMode('TABLE')}
              className={`p-1.5 rounded-lg text-xs transition-all ${viewMode === 'TABLE' ? 'bg-brand-500 text-white shadow-sm' : 'opacity-60'}`}
              title="High-Density Table View"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
            </button>
          </div>

        </div>
      </div>

      {/* ========================================================================= */}
      {/* 3. TAB CONTENT: 1. IDENTITY ADMISSIONS */}
      {/* ========================================================================= */}
      {activeTab === 'IDENTITY' && (
        <div className="space-y-3">
          {pendingUsers.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {pendingUsersBatch.visibleItems.map(u => (
                <Card 
                  key={u.id} 
                  theme={theme} 
                  className={`flex flex-col justify-between border-t-4 border-t-amber-500 p-4 transition-all shadow-md hover:shadow-lg space-y-3.5 ${
                    isLuxury ? 'bg-neutral-900/80' : isDark ? 'bg-zinc-900/90' : 'bg-white'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <div className="w-11 h-11 shrink-0 rounded-2xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center font-black text-base text-amber-500 shadow-inner">
                      {u.name ? u.name.charAt(0).toUpperCase() : 'U'}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex justify-between items-start gap-1">
                        <h4 className="font-bold text-sm truncate uppercase tracking-tight text-gray-900 dark:text-white">
                          {u.name}
                        </h4>
                        <Badge status="PENDING" />
                      </div>
                      <p className="text-[10px] opacity-60 font-bold uppercase tracking-wider truncate">
                        {u.phone ? `+91 ${u.phone}` : `@${u.username}`}
                      </p>
                      <div className="flex items-center gap-1.5 mt-1">
                        <span className="px-1.5 py-0.2 rounded bg-amber-500/10 text-amber-500 text-[8.5px] font-black uppercase">
                          Role: {u.role}
                        </span>
                        {u.fatherName && (
                          <span className="text-[8.5px] opacity-50 truncate">
                            S/O {u.fatherName}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Details Capsule */}
                  <div className={`p-2.5 rounded-xl border text-[9px] font-bold space-y-1.5 ${
                    isDark ? 'bg-zinc-950/60 border-zinc-800/80' : 'bg-slate-50 border-slate-100'
                  }`}>
                    <div className="flex justify-between items-center opacity-70">
                      <span className="uppercase tracking-wider">Registration Date</span>
                      <span>{u.joinedDate ? formatIST(u.joinedDate, { dateOnly: true }) : 'Recent'}</span>
                    </div>
                    <div className="flex justify-between items-center opacity-70">
                      <span className="uppercase tracking-wider">Assigned ID</span>
                      <span className="font-mono">{u.username || u.phone}</span>
                    </div>
                  </div>

                  {/* Direct Action Buttons */}
                  <div className="space-y-2 pt-1 border-t border-gray-100 dark:border-zinc-800">
                    <div className="flex items-center gap-1.5">
                      {/* WhatsApp Contact */}
                      {u.phone && (
                        <button
                          onClick={() => {
                            const msg = `Namaste ${u.name} ji, regarding your registration at Super 100 Library.`;
                            openWhatsAppDirect(u.phone, msg);
                          }}
                          className="p-2 rounded-xl bg-emerald-500/10 text-emerald-500 hover:bg-emerald-500 hover:text-white transition-all"
                          title="Chat on WhatsApp"
                        >
                          <MessageSquare className="w-4 h-4" />
                        </button>
                      )}

                      {/* View Profile */}
                      <button
                        onClick={() => setInspectingUser(u)}
                        className="p-2 rounded-xl bg-blue-500/10 text-blue-500 hover:bg-blue-500 hover:text-white transition-all"
                        title="Inspect Full Profile"
                      >
                        <Eye className="w-4 h-4" />
                      </button>

                      {/* Reject Registration */}
                      <button
                        onClick={() => setRejectDialog({
                          isOpen: true,
                          type: 'IDENTITY',
                          targetId: u.id,
                          targetName: u.name,
                          reason: ''
                        })}
                        className="p-2 rounded-xl bg-red-500/10 text-red-500 hover:bg-red-500 hover:text-white transition-all"
                        title="Reject / Remove Registration"
                      >
                        <X className="w-4 h-4" />
                      </button>

                      {/* Authorize Identity */}
                      <button
                        onClick={() => handleIdentityAuthorization(u, true)}
                        disabled={isSubmitting}
                        className="flex-1 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[10px] uppercase tracking-wider flex items-center justify-center gap-1.5 transition-all shadow-md disabled:opacity-50 cursor-pointer"
                      >
                        <UserCheck className="w-3.5 h-3.5" />
                        <span>Authorize Member</span>
                      </button>
                    </div>

                    {/* Quick Link to Allocate Seat */}
                    {setActiveTab && (
                      <button
                        onClick={async () => {
                          await handleIdentityAuthorization(u, false);
                          setActiveTab('ALLOCATION');
                        }}
                        className="w-full py-1.5 rounded-lg bg-brand-500/15 hover:bg-brand-500/25 text-brand-400 border border-brand-500/30 text-[9px] font-black uppercase tracking-wider flex items-center justify-center gap-1.5 transition-all"
                      >
                        <Armchair className="w-3 h-3" />
                        <span>Authorize & Allocate Seat</span>
                      </button>
                    )}
                  </div>
                </Card>
              ))}
              <div className="col-span-full">
                <LoadNextBatchBar
                  shownCount={pendingUsersBatch.shownCount}
                  totalCount={pendingUsersBatch.totalCount}
                  remainingCount={pendingUsersBatch.remainingCount}
                  nextBatchSize={pendingUsersBatch.nextBatchSize}
                  hasMore={pendingUsersBatch.hasMore}
                  isSearchBypassActive={pendingUsersBatch.isSearchBypassActive}
                  canCollapse={pendingUsersBatch.canCollapse}
                  batchSize={pendingUsersBatch.batchSize}
                  itemLabel="requests"
                  theme={theme}
                  onLoadNext={pendingUsersBatch.loadNextBatch}
                  onCollapse={pendingUsersBatch.resetToInitial}
                />
              </div>
            </div>
          ) : (
            <div className="py-20 text-center opacity-30 flex flex-col items-center">
              <CheckCircle2 className="w-14 h-14 mb-3 text-emerald-500 animate-pulse" />
              <h4 className="font-black text-sm uppercase tracking-[0.2em]">Queue Clean & Cleared</h4>
              <p className="font-bold uppercase text-[10px] mt-1">No pending student registration or identity approval requests.</p>
            </div>
          )}
        </div>
      )}

      {/* ========================================================================= */}
      {/* 4. TAB CONTENT: 2. MEMBERSHIP EXTENSION APPROVALS */}
      {/* ========================================================================= */}
      {activeTab === 'EXTENSION' && (
        <div className="space-y-3">
          {extensionRequests.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {extensionBatch.visibleItems.map(r => {
                const isOnline = r.paymentMode === 'ONLINE';
                const isApprovedExt = approvingExt?.id === r.id;

                // Check duplicate UPI
                const isDuplicateUPI = duplicateTransactions.allDuplicates.some(
                  d => d.ref && r.upiReference && d.ref.toUpperCase() === r.upiReference.toUpperCase() && d.id !== r.id
                );

                return (
                  <Card 
                    key={r.id} 
                    theme={theme} 
                    className={`flex flex-col justify-between border-t-4 border-t-emerald-500 p-4 transition-all shadow-md hover:shadow-lg space-y-3.5 ${
                      isLuxury ? 'bg-neutral-900/80' : isDark ? 'bg-zinc-900/90' : 'bg-white'
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <div className="w-11 h-11 shrink-0 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center font-black text-base text-emerald-500 shadow-inner">
                        {r.userName ? r.userName.charAt(0).toUpperCase() : 'E'}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex justify-between items-start gap-1">
                          <h4 className="font-bold text-sm truncate uppercase tracking-tight text-gray-900 dark:text-white">
                            {r.userName}
                          </h4>
                          <Badge status={r.memberstypetp || r.extensionType || 'PERMANENT'} />
                        </div>
                        <p className="text-[10px] opacity-60 font-bold uppercase tracking-wider truncate">
                          {r.userPhone}
                        </p>
                        <div className="flex items-center gap-1 mt-1">
                          <span className={`px-2 py-0.5 rounded text-[8.5px] font-black uppercase ${
                            isOnline ? 'bg-blue-500/15 text-blue-400 border border-blue-500/30' : 'bg-amber-500/15 text-amber-400 border border-amber-500/30'
                          }`}>
                            {r.paymentMode || 'CASH'} PAYMENT
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Extension Duration & Dates Breakdown */}
                    <div className={`p-3 rounded-xl border text-[9px] font-bold space-y-2 ${
                      isDark ? 'bg-zinc-950/70 border-zinc-800/80' : 'bg-slate-50 border-slate-100'
                    }`}>
                      <div className="flex justify-between items-center">
                        <span className="opacity-60 uppercase tracking-wider">Current Expiry</span>
                        <span className="text-red-400 font-black">{formatIST(r.currentEndDate, { dateOnly: true })}</span>
                      </div>

                      <div className="flex justify-between items-center">
                        <span className="opacity-60 uppercase tracking-wider">Extended Days</span>
                        <span className="text-emerald-400 font-black">+{r.extendedDays} Days</span>
                      </div>

                      <div className="flex justify-between items-center pt-1.5 border-t border-white/5">
                        <span className="opacity-80 uppercase tracking-wider font-black">Projected New End Date</span>
                        <span className="text-emerald-300 font-black">{formatIST(r.newEndDate, { dateOnly: true })}</span>
                      </div>

                      {/* Online UPI Inspection Pill */}
                      {isOnline && (
                        <div className="pt-2 border-t border-dashed border-white/10 space-y-1.5">
                          <div className="flex justify-between items-center">
                            <span className="opacity-60 text-[8px] uppercase">Payer Name</span>
                            <span className="font-bold text-gray-900 dark:text-white truncate max-w-[130px]">{r.paymentName || 'N/A'}</span>
                          </div>
                          <div className="flex justify-between items-center">
                            <span className="opacity-60 text-[8px] uppercase">Txn Time</span>
                            <span className="font-mono text-gray-900 dark:text-white">{r.transactionTime || 'N/A'}</span>
                          </div>
                          <div className="flex justify-between items-center">
                            <span className="opacity-60 text-[8px] uppercase">UPI Ref</span>
                            <div className="flex items-center gap-1 font-mono">
                              <span className="text-amber-400 font-bold">{r.upiReference || 'N/A'}</span>
                              {r.upiReference && (
                                <button 
                                  onClick={() => handleCopy(r.upiReference || '', r.id)}
                                  className="p-1 hover:text-white"
                                  title="Copy UPI Ref"
                                >
                                  <Copy className="w-3 h-3" />
                                </button>
                              )}
                            </div>
                          </div>
                          {isDuplicateUPI && (
                            <div className="p-1 rounded bg-red-500/20 text-red-300 text-[8px] font-black uppercase text-center flex items-center justify-center gap-1">
                              <AlertTriangle className="w-3 h-3" />
                              <span>Warning: Duplicate UPI Ref Detected!</span>
                            </div>
                          )}
                        </div>
                      )}

                      {/* Fee Total */}
                      <div className="flex justify-between items-center pt-2 border-t border-white/10 text-base font-black">
                        <span className="text-[10px] opacity-70 uppercase tracking-wider">Fee Amount</span>
                        <span className="text-emerald-400">₹{r.amount}</span>
                      </div>
                    </div>

                    {/* Inline Approval Drawer */}
                    {isApprovedExt ? (
                      <div className={`p-3 rounded-2xl border space-y-3 animate-in slide-in-from-top-2 ${
                        isDark ? 'bg-zinc-950 border-emerald-500/40' : 'bg-white border-emerald-500/50 shadow-md'
                      }`}>
                        <div className="flex justify-between items-center pb-1 border-b border-white/10">
                          <span className="text-[9px] font-black uppercase tracking-wider text-emerald-400">
                            Authorize & Issue Receipt
                          </span>
                          <button 
                            onClick={() => setApprovingExt(null)}
                            className="p-1 opacity-60 hover:opacity-100"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <div>
                          <label className="text-[8px] font-black uppercase opacity-60 mb-1 block">
                            Receipt Book Selection
                          </label>
                          <select
                            value={selectedReceiptBookId}
                            onChange={(e) => setSelectedReceiptBookId(e.target.value)}
                            className={inputClass}
                          >
                            <option value="">Choose Receipt Book</option>
                            {openExtensionBooks.map(b => (
                              <option key={b.id} value={b.id}>
                                {b.name} ({b.type || 'NORMAL'})
                              </option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label className="text-[8px] font-black uppercase opacity-60 mb-1 block">
                            Receipt Serial Number
                          </label>
                          <div className="relative">
                            <input
                              type="text"
                              value={receiptNo}
                              onChange={(e) => setReceiptNo(e.target.value)}
                              placeholder="Auto-generated if blank"
                              className={`${inputClass} ${
                                receiptVerification.status === 'INVALID' 
                                  ? 'border-red-500 bg-red-500/10 text-red-300' 
                                  : receiptVerification.status === 'VALID'
                                    ? 'border-emerald-500 bg-emerald-500/10 text-emerald-300'
                                    : ''
                              }`}
                            />
                            {receiptVerification.status === 'VALID' && (
                              <CheckCircle className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-emerald-400" />
                            )}
                            {receiptVerification.status === 'INVALID' && (
                              <AlertCircle className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-red-400" />
                            )}
                          </div>
                          {receiptVerification.message && (
                            <p className={`text-[8.5px] font-bold mt-1 ${receiptVerification.status === 'INVALID' ? 'text-red-400' : 'text-emerald-400'}`}>
                              {receiptVerification.message}
                            </p>
                          )}
                        </div>

                        {/* WhatsApp Receipt Dispatch Toggle */}
                        <div className="flex items-center gap-2 pt-1">
                          <input
                            type="checkbox"
                            id={`wa-dispatch-${r.id}`}
                            checked={dispatchWhatsAppReceipt}
                            onChange={(e) => setDispatchWhatsAppReceipt(e.target.checked)}
                            className="rounded accent-emerald-500 w-4 h-4"
                          />
                          <label htmlFor={`wa-dispatch-${r.id}`} className="text-[8.5px] font-black uppercase opacity-80 cursor-pointer flex items-center gap-1">
                            <MessageSquare className="w-3 h-3 text-emerald-400" />
                            <span>Send Official Hinglish Receipt on WhatsApp</span>
                          </label>
                        </div>

                        <div className="flex gap-2 pt-1">
                          <button
                            onClick={() => setApprovingExt(null)}
                            className="flex-1 py-2 rounded-xl bg-white/10 text-[9px] font-bold uppercase tracking-wider"
                          >
                            Cancel
                          </button>
                          <button
                            onClick={() => handleApproveExtension(r)}
                            disabled={isSubmitting || receiptVerification.status === 'INVALID'}
                            className="flex-1 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[9px] font-black uppercase tracking-wider flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer shadow-md"
                          >
                            {isSubmitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                            <span>Execute Approval</span>
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-center gap-2 pt-1 border-t border-gray-100 dark:border-zinc-800">
                        {/* WhatsApp Contact */}
                        {r.userPhone && (
                          <button
                            onClick={() => {
                              const msg = `Namaste ${r.userName} ji, regarding your membership extension request (Amount: ₹${r.amount}).`;
                              openWhatsAppDirect(r.userPhone, msg);
                            }}
                            className="p-2 rounded-xl bg-emerald-500/10 text-emerald-500 hover:bg-emerald-500 hover:text-white transition-all"
                            title="Chat on WhatsApp"
                          >
                            <MessageSquare className="w-4 h-4" />
                          </button>
                        )}

                        {/* Reject Extension */}
                        <button
                          onClick={() => setRejectDialog({
                            isOpen: true,
                            type: 'EXTENSION',
                            targetId: r.id,
                            targetName: r.userName,
                            reason: ''
                          })}
                          className="p-2 rounded-xl bg-red-500/10 text-red-500 hover:bg-red-500 hover:text-white transition-all"
                          title="Reject Extension"
                        >
                          <X className="w-4 h-4" />
                        </button>

                        {/* Approve Extension Button */}
                        <button
                          onClick={() => setApprovingExt(r)}
                          className="flex-1 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[10px] uppercase tracking-wider flex items-center justify-center gap-1.5 transition-all shadow-md cursor-pointer"
                        >
                          <CheckCircle className="w-3.5 h-3.5" />
                          <span>Approve & Issue Receipt</span>
                        </button>
                      </div>
                    )}
                  </Card>
                );
              })}
              <div className="col-span-full">
                <LoadNextBatchBar
                  shownCount={extensionBatch.shownCount}
                  totalCount={extensionBatch.totalCount}
                  remainingCount={extensionBatch.remainingCount}
                  nextBatchSize={extensionBatch.nextBatchSize}
                  hasMore={extensionBatch.hasMore}
                  isSearchBypassActive={extensionBatch.isSearchBypassActive}
                  canCollapse={extensionBatch.canCollapse}
                  batchSize={extensionBatch.batchSize}
                  itemLabel="extensions"
                  theme={theme}
                  onLoadNext={extensionBatch.loadNextBatch}
                  onCollapse={extensionBatch.resetToInitial}
                />
              </div>
            </div>
          ) : (
            <div className="py-20 text-center opacity-30 flex flex-col items-center">
              <Zap className="w-14 h-14 mb-3 text-emerald-500 animate-pulse" />
              <h4 className="font-black text-sm uppercase tracking-[0.2em]">Extensions Clear</h4>
              <p className="font-bold uppercase text-[10px] mt-1">No pending membership renewal or extension requests.</p>
            </div>
          )}
        </div>
      )}

      {/* ========================================================================= */}
      {/* 5. TAB CONTENT: 3. SEAT SHIFTS APPROVALS */}
      {/* ========================================================================= */}
      {activeTab === 'SEAT_SHIFTS' && (
        <div className="space-y-3">
          {shiftRequests.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {shiftBatch.visibleItems.map(s => {
                // Find if target seat is currently occupied
                const targetSeat = seats.find(st => st.id === s.targetSeatId || st.seatNumber === s.targetSeatNumber);
                const isTargetOccupied = targetSeat && (targetSeat.currentUserId || targetSeat.seattemporaryuserid || targetSeat.status === SeatStatus.BOOKED);
                const occupantUser = isTargetOccupied ? users.find(u => u.id === (targetSeat.currentUserId || targetSeat.seattemporaryuserid)) : null;

                return (
                  <Card 
                    key={s.id} 
                    theme={theme} 
                    className={`flex flex-col justify-between border-t-4 border-t-blue-500 p-4 transition-all shadow-md hover:shadow-lg space-y-3.5 ${
                      isLuxury ? 'bg-neutral-900/80' : isDark ? 'bg-zinc-900/90' : 'bg-white'
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <div className="w-11 h-11 shrink-0 rounded-2xl bg-blue-500/15 border border-blue-500/30 flex items-center justify-center font-black text-base text-blue-500 shadow-inner">
                        <ArrowLeftRight className="w-5 h-5" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex justify-between items-start gap-1">
                          <h4 className="font-bold text-sm truncate uppercase tracking-tight text-gray-900 dark:text-white">
                            {s.userName}
                          </h4>
                          <Badge status="PENDING" />
                        </div>
                        <p className="text-[10px] opacity-60 font-bold uppercase tracking-wider truncate">
                          {s.userPhone}
                        </p>
                      </div>
                    </div>

                    {/* Visual Origin -> Destination Map */}
                    <div className={`p-3 rounded-xl border space-y-2.5 ${
                      isDark ? 'bg-zinc-950/70 border-zinc-800/80' : 'bg-slate-50 border-slate-100'
                    }`}>
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex-1 p-2 rounded-lg bg-white/5 border border-white/5 text-center">
                          <p className="text-[7.5px] font-black uppercase opacity-50">Current Seat</p>
                          <p className="text-xs font-black text-zinc-300">
                            #{s.currentSeatNumber || 'N/A'}
                          </p>
                          <p className="text-[7.5px] opacity-40">Cabin {s.currentCabinId || 'Main'}</p>
                        </div>

                        <ArrowRight className="w-4 h-4 text-blue-400 shrink-0" />

                        <div className="flex-1 p-2 rounded-lg bg-blue-500/10 border border-blue-500/20 text-center">
                          <p className="text-[7.5px] font-black uppercase text-blue-400">Target Seat</p>
                          <p className="text-xs font-black text-blue-300">
                            #{s.targetSeatNumber}
                          </p>
                          <p className="text-[7.5px] text-blue-400/70">Cabin {s.targetCabinId}</p>
                        </div>
                      </div>

                      {/* Vacancy Conflict Status */}
                      <div className="text-[8.5px] font-bold">
                        {isTargetOccupied ? (
                          <div className="p-1.5 rounded-lg bg-red-500/20 text-red-300 flex items-center gap-1.5">
                            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                            <span>Occupied by {occupantUser?.name || 'Active Member'}</span>
                          </div>
                        ) : (
                          <div className="p-1.5 rounded-lg bg-emerald-500/20 text-emerald-300 flex items-center gap-1.5">
                            <CheckCircle className="w-3.5 h-3.5 shrink-0" />
                            <span>Target Seat Vacant & Ready</span>
                          </div>
                        )}
                      </div>

                      {/* Reason Description */}
                      <div className="p-2 rounded-lg bg-black/20 text-[8.5px] text-zinc-300">
                        <span className="opacity-50 block uppercase text-[7px] font-bold">Student's Stated Reason:</span>
                        <p className="italic mt-0.5">"{s.reason || 'Requested seat change.'}"</p>
                      </div>
                    </div>

                    {/* Action Bar */}
                    <div className="flex items-center gap-2 pt-1 border-t border-gray-100 dark:border-zinc-800">
                      {s.userPhone && (
                        <button
                          onClick={() => {
                            const msg = `Namaste ${s.userName} ji, regarding your seat shift request from Seat #${s.currentSeatNumber} to #${s.targetSeatNumber}.`;
                            openWhatsAppDirect(s.userPhone, msg);
                          }}
                          className="p-2 rounded-xl bg-emerald-500/10 text-emerald-500 hover:bg-emerald-500 hover:text-white transition-all"
                          title="Chat on WhatsApp"
                        >
                          <MessageSquare className="w-4 h-4" />
                        </button>
                      )}

                      <button
                        onClick={() => setReviewShiftModal({
                          isOpen: true,
                          request: s,
                          action: 'REJECT',
                          notes: ''
                        })}
                        className="p-2 rounded-xl bg-red-500/10 text-red-500 hover:bg-red-500 hover:text-white transition-all"
                        title="Reject Request"
                      >
                        <X className="w-4 h-4" />
                      </button>

                      <button
                        onClick={() => setReviewShiftModal({
                          isOpen: true,
                          request: s,
                          action: 'APPROVE',
                          notes: ''
                        })}
                        className="flex-1 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-[10px] uppercase tracking-wider flex items-center justify-center gap-1.5 transition-all shadow-md cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Authorize Shift</span>
                      </button>
                    </div>
                  </Card>
                );
              })}
              <div className="col-span-full">
                <LoadNextBatchBar
                  shownCount={shiftBatch.shownCount}
                  totalCount={shiftBatch.totalCount}
                  remainingCount={shiftBatch.remainingCount}
                  nextBatchSize={shiftBatch.nextBatchSize}
                  hasMore={shiftBatch.hasMore}
                  isSearchBypassActive={shiftBatch.isSearchBypassActive}
                  canCollapse={shiftBatch.canCollapse}
                  batchSize={shiftBatch.batchSize}
                  itemLabel="shift requests"
                  theme={theme}
                  onLoadNext={shiftBatch.loadNextBatch}
                  onCollapse={shiftBatch.resetToInitial}
                />
              </div>
            </div>
          ) : (
            <div className="py-20 text-center opacity-30 flex flex-col items-center">
              <ArrowLeftRight className="w-14 h-14 mb-3 text-blue-500 animate-pulse" />
              <h4 className="font-black text-sm uppercase tracking-[0.2em]">No Shift Requests</h4>
              <p className="font-bold uppercase text-[10px] mt-1">All seat shift requests have been processed.</p>
            </div>
          )}
        </div>
      )}

      {/* ========================================================================= */}
      {/* 6. TAB CONTENT: 4. DUPLICATE UPI SENTINEL */}
      {/* ========================================================================= */}
      {activeTab === 'DUPLICATES' && (
        <div className="space-y-4">
          {/* Critical Grouped Duplicates */}
          {duplicateTransactions.groupedDuplicates.length > 0 && (
            <div className="space-y-2.5">
              <div className="flex items-center gap-2 px-1">
                <AlertTriangle className="w-4 h-4 text-red-500" />
                <h4 className="text-[11px] font-black uppercase tracking-wider text-red-400">
                  Critical Fraud Alert: Identical UPI ID & Matching Timestamp
                </h4>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {duplicateTransactions.groupedDuplicates.map((group, idx) => (
                  <Card key={idx} theme={theme} className="border-l-4 border-l-red-500 p-4 space-y-3 bg-red-950/10">
                    <div className="flex justify-between items-center border-b border-red-500/20 pb-2">
                      <span className="font-mono text-xs font-black text-red-400 uppercase">
                        UPI: {group[0].ref}
                      </span>
                      <span className="text-[9px] font-bold opacity-60">
                        {group[0].time || 'Same Timestamp'}
                      </span>
                    </div>

                    <div className="space-y-1.5">
                      {group.map((item: any, iIdx: number) => (
                        <div key={iIdx} className="flex justify-between items-center p-2 rounded-xl bg-white/5 border border-white/5">
                          <div>
                            <p className="text-[10px] font-black uppercase text-gray-900 dark:text-white">{item.userName}</p>
                            <p className="text-[8px] opacity-60 uppercase">{item.type} • {item.userPhone || 'No Phone'}</p>
                          </div>
                          <div className="text-right">
                            <p className="text-xs font-black text-red-400">₹{item.amount}</p>
                            <span className="text-[7.5px] opacity-50 uppercase">{formatIST(item.timestamp, { dateOnly: true })}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </Card>
                ))}
              </div>
            </div>
          )}

          {/* All Duplicate Records */}
          <div className="space-y-2.5">
            <div className="flex justify-between items-center px-1">
              <h4 className="text-[10px] font-black uppercase tracking-wider opacity-60 flex items-center gap-1.5">
                <History className="w-3.5 h-3.5" />
                <span>All Flagged Duplicate Transaction IDs ({duplicateTransactions.allDuplicates.length})</span>
              </h4>
            </div>

            {duplicateTransactions.allDuplicates.length > 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {duplicateTransactions.allDuplicates.map((item, idx) => (
                  <Card key={idx} theme={theme} className="border-t-4 border-t-red-500 p-4 space-y-3 shadow-md">
                    <div className="flex justify-between items-start">
                      <div>
                        <h4 className="font-bold text-xs uppercase text-gray-900 dark:text-white">{item.userName}</h4>
                        <p className="font-mono text-[9px] font-bold text-red-400 mt-0.5">REF: {item.ref}</p>
                      </div>
                      <Badge status={item.status} />
                    </div>

                    <div className="grid grid-cols-2 gap-2 text-[8.5px] font-bold p-2 rounded-xl bg-black/10">
                      <div>
                        <span className="opacity-50 block uppercase text-[7px]">Amount</span>
                        <span className="text-red-400 font-black">₹{item.amount}</span>
                      </div>
                      <div>
                        <span className="opacity-50 block uppercase text-[7px]">Type</span>
                        <span className="text-gray-200">{item.type}</span>
                      </div>
                    </div>

                    <div className="flex justify-between items-center text-[8px] opacity-60 pt-1 border-t border-white/5">
                      <span>{item.userPhone ? `+91 ${item.userPhone}` : 'No phone'}</span>
                      <span>{formatIST(item.timestamp, { dateOnly: true })}</span>
                    </div>
                  </Card>
                ))}
              </div>
            ) : (
              <div className="py-20 text-center opacity-30 flex flex-col items-center">
                <CheckCircle2 className="w-14 h-14 mb-3 text-emerald-500" />
                <h4 className="font-black text-sm uppercase tracking-[0.2em]">100% Unique Serials</h4>
                <p className="font-bold uppercase text-[10px] mt-1">No duplicate UPI references or suspicious transaction collisions found.</p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 8. TAB CONTENT: 6. AUDIT HISTORY & PROCESSED ARCHIVE */}
      {/* ========================================================================= */}
      {activeTab === 'HISTORY' && (
        <div className="space-y-3">
          {/* History Filters */}
          <div className="flex flex-wrap items-center gap-2 p-2.5 rounded-xl border bg-black/10">
            <span className="text-[9px] font-black uppercase opacity-60 mr-1">Filter Archive:</span>
            
            {(['ALL', 'APPROVED', 'REJECTED'] as const).map(st => (
              <button
                key={st}
                onClick={() => setFilterHistoryStatus(st)}
                className={`px-2.5 py-1 rounded-lg text-[8.5px] font-bold uppercase transition-all ${
                  filterHistoryStatus === st ? 'bg-brand-500 text-white' : 'opacity-60 hover:opacity-100'
                }`}
              >
                {st}
              </button>
            ))}

            <div className="h-4 w-px bg-white/10 mx-1" />

            {(['ALL', 'EXTENSION', 'SHIFT'] as const).map(tp => (
              <button
                key={tp}
                onClick={() => setFilterHistoryType(tp)}
                className={`px-2.5 py-1 rounded-lg text-[8.5px] font-bold uppercase transition-all ${
                  filterHistoryType === tp ? 'bg-brand-500 text-white' : 'opacity-60 hover:opacity-100'
                }`}
              >
                {tp}
              </button>
            ))}
          </div>

          {fullHistoryList.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {approvalHistoryBatch.visibleItems.map(h => {
                const isApproved = h.status === 'APPROVED' || h.status === 'RESOLVED';
                return (
                  <Card 
                    key={h.id} 
                    theme={theme} 
                    className={`flex flex-col justify-between border-t-4 p-4 space-y-3 shadow-md hover:shadow-lg transition-all ${
                      isApproved ? 'border-t-emerald-500' : 'border-t-red-500'
                    }`}
                  >
                    <div className="flex justify-between items-start gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <h4 className="font-black text-xs uppercase text-gray-900 dark:text-white truncate max-w-[170px]">
                            {h.userName}
                          </h4>
                          {h.resolvedSeatNumber && (
                            <span className="px-2 py-0.5 rounded-lg bg-teal-500/15 text-teal-700 dark:text-teal-300 border border-teal-500/30 font-black font-mono text-[9px] flex items-center gap-1 shadow-2xs">
                              <Armchair className="w-3 h-3 text-teal-500 shrink-0" />
                              <span>Seat #{h.resolvedSeatNumber}</span>
                              {h.resolvedCabin && <span className="opacity-75 font-normal">({h.resolvedCabin})</span>}
                            </span>
                          )}
                        </div>
                        <p className="text-[9px] opacity-60 font-bold uppercase mt-0.5">{h.title}</p>
                      </div>
                      <Badge status={h.status} />
                    </div>

                    <div className={`p-2.5 rounded-xl border text-[9px] font-bold space-y-1.5 ${
                      isDark ? 'bg-zinc-950/60 border-zinc-800/80' : 'bg-slate-50 border-slate-100'
                    }`}>
                      <p className="text-zinc-300">{h.details}</p>
                      {h.receiptNo && (
                        <div className="flex justify-between items-center pt-1 border-t border-white/5">
                          <span className="opacity-60 text-[8px] uppercase">Receipt No</span>
                          <span className="font-mono text-emerald-400 font-bold">#{h.receiptNo}</span>
                        </div>
                      )}
                      {h.amount !== undefined && (
                        <div className="flex justify-between items-center pt-1 border-t border-white/5">
                          <span className="opacity-60 text-[8px] uppercase">Amount</span>
                          <span className="text-emerald-400 font-black">₹{formatRawINR(h.amount)}</span>
                        </div>
                      )}
                    </div>

                    {/* Quick Member Dossier & All Receipts Action */}
                    <button
                      type="button"
                      onClick={() => {
                        const targetUser = h.member || users.find(u => 
                          (h.userId && u.id === h.userId) || 
                          (h.userName && u?.name && String(u.name).toLowerCase() === String(h.userName).toLowerCase()) ||
                          (h.userPhone && u?.phone && String(u.phone) === String(h.userPhone))
                        ) || {
                          id: h.userId || 'usr-temp',
                          name: h.userName || 'Member',
                          phone: h.userPhone || '',
                          role: Role.USER,
                          status: 'ACTIVE',
                          username: h.userId || 'member',
                          pin: '1234',
                          password: '123'
                        };

                        const targetNameLower = String(targetUser?.name || '').toLowerCase();
                        const userReceipts = (bookings || [])
                          .filter(b => b && (b.userId === targetUser.id || (String((b as any).userName || '').toLowerCase() === targetNameLower)))
                          .sort((a, b) => new Date(b.timestamp || b.startDate || 0).getTime() - new Date(a.timestamp || a.startDate || 0).getTime());

                        const userLogs = (fullHistoryList || []).filter(l => 
                          (l.member && l.member.id === targetUser.id) || 
                          (l.userName && String(l.userName).toLowerCase() === targetNameLower)
                        );

                        setSelectedAuditMemberDossier({
                          member: targetUser,
                          seatNumber: h.resolvedSeatNumber || 'N/A',
                          cabin: h.resolvedCabin || 'General',
                          historyItem: h,
                          receipts: userReceipts,
                          logs: userLogs
                        });
                      }}
                      className="w-full py-2 px-3 rounded-xl bg-indigo-600/15 hover:bg-indigo-600 text-indigo-700 hover:text-white dark:text-indigo-400 dark:hover:text-white border border-indigo-500/25 font-black text-[10px] uppercase tracking-wider flex items-center justify-center gap-1.5 transition-all cursor-pointer shadow-2xs active:scale-95"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>सदस्य विवरण व सभी रसीदें (View Dossier & Receipts)</span>
                    </button>

                    <div className="flex justify-between items-center text-[8px] opacity-50 pt-1 border-t border-white/5">
                      <span>By: {users.find(u => u.id === h.approvedBy)?.name || 'Admin'}</span>
                      <span>{formatIST(h.timestamp)}</span>
                    </div>
                  </Card>
                );
              })}
              <div className="col-span-full">
                <LoadNextBatchBar
                  shownCount={approvalHistoryBatch.shownCount}
                  totalCount={approvalHistoryBatch.totalCount}
                  remainingCount={approvalHistoryBatch.remainingCount}
                  nextBatchSize={approvalHistoryBatch.nextBatchSize}
                  hasMore={approvalHistoryBatch.hasMore}
                  isSearchBypassActive={approvalHistoryBatch.isSearchBypassActive}
                  canCollapse={approvalHistoryBatch.canCollapse}
                  batchSize={approvalHistoryBatch.batchSize}
                  itemLabel="history logs"
                  theme={theme}
                  onLoadNext={approvalHistoryBatch.loadNextBatch}
                  onCollapse={approvalHistoryBatch.resetToInitial}
                />
              </div>
            </div>
          ) : (
            <div className="py-20 text-center opacity-30 flex flex-col items-center">
              <History className="w-14 h-14 mb-3 text-cyan-500" />
              <h4 className="font-black text-sm uppercase tracking-[0.2em]">History Empty</h4>
              <p className="font-bold uppercase text-[10px] mt-1">No archived approval or rejection logs matching filter.</p>
            </div>
          )}
        </div>
      )}

      {/* ========================================================================= */}
      {/* 9. MODALS: SEAT SHIFT REVIEW MODAL */}
      {/* ========================================================================= */}
      {reviewShiftModal.isOpen && reviewShiftModal.request && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-in fade-in">
          <div className={`w-full max-w-md rounded-2xl border p-5 shadow-2xl space-y-4 ${
            isLuxury ? 'bg-neutral-950 border-neutral-800 text-amber-50' : isDark ? 'bg-zinc-950 border-zinc-800 text-white' : 'bg-white text-slate-900'
          }`}>
            <div className="flex justify-between items-center border-b pb-3 border-white/10">
              <div className="flex items-center gap-2">
                <ArrowLeftRight className="w-5 h-5 text-blue-400" />
                <h3 className="font-black text-sm uppercase tracking-tight">
                  {reviewShiftModal.action === 'APPROVE' ? 'Authorize Seat Relocation' : 'Reject Seat Shift'}
                </h3>
              </div>
              <button 
                onClick={() => setReviewShiftModal({ isOpen: false, request: null, action: 'APPROVE', notes: '' })}
                className="p-1 opacity-60 hover:opacity-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3 rounded-xl bg-black/20 text-xs space-y-2">
              <div className="flex justify-between">
                <span className="opacity-60">Student:</span>
                <span className="font-bold">{reviewShiftModal.request.userName}</span>
              </div>
              <div className="flex justify-between">
                <span className="opacity-60">Relocation:</span>
                <span className="font-bold text-blue-400">
                  Seat #{reviewShiftModal.request.currentSeatNumber || 'Current'} ➔ #{reviewShiftModal.request.targetSeatNumber} ({reviewShiftModal.request.targetCabinId})
                </span>
              </div>
            </div>

            <div>
              <label className="text-[9px] font-black uppercase opacity-60 mb-1 block">
                Manager Remarks / Note to Student:
              </label>
              <textarea
                value={reviewShiftModal.notes}
                onChange={(e) => setReviewShiftModal({ ...reviewShiftModal, notes: e.target.value })}
                placeholder={reviewShiftModal.action === 'APPROVE' ? 'Approved by Manager. Shift to new seat permitted.' : 'Reason for rejecting relocation request...'}
                className={`${inputClass} h-20 resize-none`}
              />
            </div>

            <div className="flex gap-2 pt-2">
              <button
                onClick={() => setReviewShiftModal({ isOpen: false, request: null, action: 'APPROVE', notes: '' })}
                className="flex-1 py-2.5 rounded-xl bg-white/10 text-xs font-bold uppercase tracking-wider"
              >
                Cancel
              </button>
              <button
                onClick={handleExecuteShiftAction}
                disabled={isSubmitting}
                className={`flex-1 py-2.5 rounded-xl text-white text-xs font-black uppercase tracking-wider flex items-center justify-center gap-1.5 shadow-md ${
                  reviewShiftModal.action === 'APPROVE' ? 'bg-blue-600 hover:bg-blue-700' : 'bg-red-600 hover:bg-red-700'
                }`}
              >
                {isSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                <span>{reviewShiftModal.action === 'APPROVE' ? 'Confirm Shift' : 'Reject Shift'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 10. MODALS: REJECTION WITH REASON DIALOG */}
      {/* ========================================================================= */}
      {rejectDialog.isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-in fade-in">
          <div className={`w-full max-w-md rounded-2xl border p-5 shadow-2xl space-y-4 ${
            isLuxury ? 'bg-neutral-950 border-neutral-800 text-amber-50' : isDark ? 'bg-zinc-950 border-zinc-800 text-white' : 'bg-white text-slate-900'
          }`}>
            <div className="flex items-center gap-2 text-red-400 border-b pb-3 border-white/10">
              <AlertTriangle className="w-5 h-5" />
              <h3 className="font-black text-sm uppercase tracking-tight">
                Reject {rejectDialog.type} Request
              </h3>
            </div>

            <p className="text-xs opacity-80">
              Are you sure you want to reject the request for <strong className="text-red-400">{rejectDialog.targetName}</strong>?
            </p>

            {/* Quick Reason Presets */}
            <div>
              <label className="text-[8.5px] font-black uppercase opacity-60 mb-1 block">Quick Reasons:</label>
              <div className="grid grid-cols-2 gap-1 mb-2">
                {[
                  'Invalid UPI Reference',
                  'Fee Amount Mismatch',
                  'Seat Not Vacant',
                  'Registration Rejected'
                ].map(pre => (
                  <button
                    key={pre}
                    onClick={() => setRejectDialog({ ...rejectDialog, reason: pre })}
                    className="p-1.5 text-left text-[8px] font-bold uppercase rounded-lg border border-white/10 hover:bg-white/10 truncate"
                  >
                    {pre}
                  </button>
                ))}
              </div>

              <textarea
                value={rejectDialog.reason}
                onChange={(e) => setRejectDialog({ ...rejectDialog, reason: e.target.value })}
                placeholder="Enter specific rejection reason or instructions for student..."
                className={`${inputClass} h-20 resize-none`}
              />
            </div>

            <div className="flex gap-2 pt-2">
              <button
                onClick={() => setRejectDialog({ isOpen: false, type: 'IDENTITY', targetId: '', targetName: '', reason: '' })}
                className="flex-1 py-2.5 rounded-xl bg-white/10 text-xs font-bold uppercase tracking-wider"
              >
                Cancel
              </button>
              <button
                onClick={handleConfirmRejectionWithReason}
                disabled={isSubmitting}
                className="flex-1 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-black uppercase tracking-wider flex items-center justify-center gap-1.5 shadow-md"
              >
                {isSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <X className="w-4 h-4" />}
                <span>Confirm Rejection</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 12. MODALS: STUDENT PROFILE INSPECTION MODAL */}
      {/* ========================================================================= */}
      {inspectingUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-in fade-in">
          <div className={`w-full max-w-md rounded-2xl border p-5 shadow-2xl space-y-4 ${
            isLuxury ? 'bg-neutral-950 border-neutral-800 text-amber-50' : isDark ? 'bg-zinc-950 border-zinc-800 text-white' : 'bg-white text-slate-900'
          }`}>
            <div className="flex justify-between items-center border-b pb-3 border-white/10">
              <div className="flex items-center gap-2">
                <UserIcon className="w-5 h-5 text-amber-400" />
                <h3 className="font-black text-sm uppercase tracking-tight">
                  Student Registration Profile
                </h3>
              </div>
              <button 
                onClick={() => setInspectingUser(null)}
                className="p-1 opacity-60 hover:opacity-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2 text-xs">
              <div className="flex justify-between p-2 rounded-xl bg-white/5">
                <span className="opacity-60">Full Name:</span>
                <span className="font-bold">{inspectingUser.name}</span>
              </div>
              <div className="flex justify-between p-2 rounded-xl bg-white/5">
                <span className="opacity-60">Mobile Number:</span>
                <span className="font-mono font-bold">+91 {inspectingUser.phone}</span>
              </div>
              <div className="flex justify-between p-2 rounded-xl bg-white/5">
                <span className="opacity-60">Username / Roll:</span>
                <span className="font-mono">{inspectingUser.username}</span>
              </div>
              {inspectingUser.fatherName && (
                <div className="flex justify-between p-2 rounded-xl bg-white/5">
                  <span className="opacity-60">Father's Name:</span>
                  <span>{inspectingUser.fatherName}</span>
                </div>
              )}
              {inspectingUser.email && (
                <div className="flex justify-between p-2 rounded-xl bg-white/5">
                  <span className="opacity-60">Email:</span>
                  <span>{inspectingUser.email}</span>
                </div>
              )}
              {inspectingUser.address && (
                <div className="p-2 rounded-xl bg-white/5">
                  <span className="opacity-60 block text-[9px] uppercase font-bold">Address:</span>
                  <p className="mt-0.5">{inspectingUser.address}</p>
                </div>
              )}
            </div>

            <div className="flex gap-2 pt-2">
              <button
                onClick={() => setInspectingUser(null)}
                className="flex-1 py-2.5 rounded-xl bg-white/10 text-xs font-bold uppercase tracking-wider"
              >
                Close
              </button>
              <button
                onClick={async () => {
                  const u = inspectingUser;
                  setInspectingUser(null);
                  await handleIdentityAuthorization(u, true);
                }}
                className="flex-1 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black uppercase tracking-wider flex items-center justify-center gap-1.5 shadow-md"
              >
                <UserCheck className="w-4 h-4" />
                <span>Authorize Member</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 13. AUDIT HISTORY MEMBER DETAILED DOSSIER & RECEIPTS MODAL */}
      {/* ========================================================================= */}
      {selectedAuditMemberDossier && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-md animate-in fade-in duration-200 overflow-y-auto">
          <div className={`w-full max-w-2xl rounded-3xl p-5 sm:p-6 border-2 shadow-2xl relative overflow-hidden flex flex-col max-h-[92vh] ${
            isDark ? 'bg-slate-900 border-indigo-500/40 text-white' : 'bg-white border-indigo-400 text-slate-900'
          }`}>
            {/* Header */}
            <div className="flex items-start justify-between pb-3 border-b border-indigo-500/20">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-2xl bg-indigo-600/20 text-indigo-400 border border-indigo-500/30 flex items-center justify-center font-black text-xl shadow-inner">
                  {selectedAuditMemberDossier.member.name?.charAt(0)?.toUpperCase() || 'M'}
                </div>
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-base sm:text-lg font-black uppercase text-slate-900 dark:text-white">
                      {selectedAuditMemberDossier.member.name}
                    </h3>
                    <span className="px-2 py-0.5 rounded-full text-[9px] font-black uppercase bg-indigo-500/20 text-indigo-700 dark:text-indigo-300 border border-indigo-500/30">
                      Audit Dossier
                    </span>
                  </div>
                  <div className="flex items-center gap-2 mt-1 text-xs font-mono font-bold text-slate-600 dark:text-slate-300">
                    <span>📞 {selectedAuditMemberDossier.member.phone || 'No phone'}</span>
                    {selectedAuditMemberDossier.member.pin && (
                      <span className="text-slate-400">· PIN: {selectedAuditMemberDossier.member.pin}</span>
                    )}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setSelectedAuditMemberDossier(null)}
                className="p-1.5 rounded-xl hover:bg-black/5 dark:hover:bg-white/10 text-slate-400 hover:text-white transition-all cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Scrollable Body */}
            <div className="overflow-y-auto py-4 space-y-4 text-xs">
              
              {/* CURRENT SEAT ALLOCATION BADGE */}
              <div className="p-3.5 rounded-2xl bg-teal-500/10 border-2 border-teal-500/30 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="p-2 rounded-xl bg-teal-500/20 text-teal-600 dark:text-teal-400">
                    <Armchair className="w-5 h-5" />
                  </div>
                  <div>
                    <span className="text-[9px] font-black uppercase text-teal-700 dark:text-teal-400 block tracking-wider">
                      आवंटित सीट विवरण (Allocated Seat)
                    </span>
                    <h4 className="text-sm font-black text-slate-900 dark:text-white mt-0.5">
                      Seat #{selectedAuditMemberDossier.seatNumber} • {selectedAuditMemberDossier.cabin}
                    </h4>
                  </div>
                </div>

                {/* Direct Dial & WhatsApp */}
                {selectedAuditMemberDossier.member.phone && (
                  <div className="flex items-center gap-1.5 self-end sm:self-auto">
                    <a
                      href={`tel:${selectedAuditMemberDossier.member.phone}`}
                      className="py-1.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-[10px] uppercase tracking-wider flex items-center gap-1 shadow-xs transition-all"
                    >
                      <Phone className="w-3 h-3" />
                      <span>Call</span>
                    </a>
                    <a
                      href={`https://wa.me/91${String(selectedAuditMemberDossier.member.phone).replace(/\D/g, '')}?text=${encodeURIComponent(`Namaste ${selectedAuditMemberDossier.member.name} ji, Super 100 Library me aapka Seat #${selectedAuditMemberDossier.seatNumber} ka audit record verify ho gaya hai.`)}`}
                      target="_blank"
                      rel="noreferrer"
                      className="py-1.5 px-3 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 font-black text-[10px] uppercase tracking-wider flex items-center gap-1 shadow-xs transition-all"
                    >
                      <MessageSquare className="w-3 h-3" />
                      <span>WhatsApp</span>
                    </a>
                  </div>
                )}
              </div>

              {/* OFFICIAL MEMBER RECEIPTS SECTION */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-black uppercase tracking-wider text-indigo-600 dark:text-indigo-400 flex items-center gap-1.5">
                    <FileSpreadsheet className="w-3.5 h-3.5" />
                    सदस्य की आधिकारिक रसीदें (Official Digital Receipts) ({selectedAuditMemberDossier.receipts.length})
                  </span>
                </div>

                {selectedAuditMemberDossier.receipts.length === 0 ? (
                  <div className="p-5 text-center text-xs text-slate-400 bg-black/5 dark:bg-white/5 rounded-2xl border border-dashed border-slate-300 dark:border-slate-700">
                    इस सदस्य के लिए कोई डिजिटल रसीद दर्ज नहीं है।
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {selectedAuditMemberDossier.receipts.map(bk => (
                      <div
                        key={bk.id}
                        className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/80 shadow-xs flex flex-col justify-between gap-2.5"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <span className="text-xs font-mono font-black text-indigo-600 dark:text-indigo-400 block">
                              #{bk.receiptNo || bk.id.slice(-6).toUpperCase()}
                            </span>
                            <span className="text-[10px] font-bold text-slate-500 block mt-0.5">
                              {bk.startDate ? String(bk.startDate).split('T')[0] : ''} to {bk.endDate ? String(bk.endDate).split('T')[0] : ''}
                            </span>
                          </div>
                          <span className="text-xs font-black text-emerald-600 dark:text-emerald-400">
                            ₹{formatRawINR(bk.amount || 0)}
                          </span>
                        </div>

                        <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200 dark:border-slate-700">
                          <span className="text-[9px] font-bold uppercase text-slate-400">
                            {bk.paymentMode || 'CASH'} • {bk.status}
                          </span>
                          <button
                            type="button"
                            onClick={() => setSelectedReceiptBooking(bk)}
                            className="py-1 px-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-black text-[9.5px] uppercase tracking-wider flex items-center gap-1 shadow-xs cursor-pointer transition-all active:scale-95"
                          >
                            <Eye className="w-3 h-3" />
                            <span>View Receipt</span>
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* TIMELINE OF AUDIT ACTIONS & REQUESTS */}
              <div className="space-y-2 pt-2">
                <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 block">
                  ऑडिट इतिहास टाइमलाइन (Audit Action Trail) ({selectedAuditMemberDossier.logs.length} Entries):
                </span>

                <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                  {selectedAuditMemberDossier.logs.map((log, idx) => (
                    <div
                      key={log.id || idx}
                      className="p-3 rounded-2xl bg-white dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 space-y-1 shadow-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="px-2 py-0.5 rounded-md text-[8.5px] font-black uppercase bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border border-indigo-500/30">
                          {log.type || 'AUDIT_ACTION'} · {log.status}
                        </span>
                        <span className="text-[9.5px] font-mono text-slate-500">
                          {log.timestamp ? formatIST(log.timestamp) : ''}
                        </span>
                      </div>
                      <p className="text-xs font-bold text-slate-900 dark:text-white">
                        {log.title}
                      </p>
                      {log.details && (
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          {log.details}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="p-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end bg-slate-50 dark:bg-slate-800/40">
              <button
                type="button"
                onClick={() => setSelectedAuditMemberDossier(null)}
                className="py-2 px-5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-black/5 dark:hover:bg-white/5 transition-all cursor-pointer"
              >
                Close Dossier
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 14. DIGITAL ADVANCE RECEIPT MODAL IN APPROVAL DASHBOARD */}
      {/* ========================================================================= */}
      {selectedReceiptBooking && (
        <ReceiptModal
          isOpen={true}
          onClose={() => setSelectedReceiptBooking(null)}
          booking={selectedReceiptBooking}
          user={users.find(u => u.id === selectedReceiptBooking.userId) || {
            id: selectedReceiptBooking.userId,
            name: (selectedReceiptBooking as any).userName || 'Member',
            phone: (selectedReceiptBooking as any).phone || '',
            role: Role.USER,
            status: 'ACTIVE',
            username: selectedReceiptBooking.userId,
            pin: '1234',
            password: '123'
          }}
          users={users}
          seats={seats}
          appSettings={appSettings}
          theme={theme}
          isGenerating={isGeneratingReceipt}
          onDownloadJpg={() => handleDownloadReceiptJpg(selectedReceiptBooking)}
        />
      )}
    </div>
  );
};

export default ApprovalDashboard;
