import React, { useState, useMemo, useRef, useEffect, useDeferredValue } from 'react';
import { 
  Clock, Search, Filter, Phone, UserMinus, Eye, Calendar, 
  AlertTriangle, CheckCircle, X, ShieldAlert, Zap, 
  Users, UserCheck, Loader2, ArrowRight, Smartphone, Info,
  MessageCircle, Share2, RefreshCw, Trash2, Shield, Lock, Unlock, Hash, CreditCard, Armchair, Key, User as UserIcon,
  ShieldCheck, UserCog, History, Banknote, BookOpen, AlertCircle, Copy, Check,
  Camera, Scan, Download, FileSpreadsheet, FileText, ArrowUpDown, ChevronDown, ChevronUp, AlertOctagon, Printer
} from 'lucide-react';
import { Html5Qrcode } from 'html5-qrcode';
import { findMemberByIdOrPhone, findReceiptByQuery, getHtml5QrcodeClass, startHtml5Camera } from './src/utils/scannerHelper';
import { User, Booking, Seat, Role, SeatStatus, AppSettings, SeatHistory } from './types';
import { Card, Button, Badge, AppTheme, AlertDialog, DialogType, formatIST } from './UI';
import { ExpirySentinelSkeleton } from './src/components/SkeletonLoader';
import { MockDb } from './services/mockDb';
import { generateExpiryHinglishWhatsApp, generateMemberPassHinglishWhatsApp, openWhatsAppMessage } from './src/utils/whatsappHelper';
import ReceiptModal from './ReceiptModal';
import { safeHtml2Jpg } from './src/utils/pdfExportHelper';
import { printHtmlElementDirect } from './src/utils/directPrintHelper';
import { convertGoogleDriveUrlToDirect } from './src/utils/studentPhotoHelper';
import { openStudentPhotoLightbox } from './src/components/StudentPhotoLightboxModal';
import { resolveMemberSeatWithHistory, formatCleanSeatNumber } from './src/utils/seatHelper';
import { buildMemberRenewalIndex } from './src/utils/bookingHelper';
import { useIncrementalBatchList } from './src/hooks/useIncrementalBatchList';
import { LoadNextBatchBar } from './src/components/LoadNextBatchBar';
import {
  loadAllOutreachLogs,
  recordOutreachMessage,
  recordOutreachCall,
  resetOutreachRecord,
  OUTREACH_UPDATED_EVENT,
  formatExpiryOutreachMessage,
  ExpiryOutreachRecord,
  OutreachTemplateId
} from './src/utils/expiryOutreachHelper';

interface ExpiryViewProps {
  users: User[];
  bookings: Booking[];
  seats: Seat[];
  theme: AppTheme;
  onRefresh: () => Promise<void>;
  appSettings: AppSettings | null;
  currentUser: User;
  pmSeatHistory?: any[];
}

const ExpiryViewTp: React.FC<ExpiryViewProps> = ({ 
  users, 
  bookings, 
  seats, 
  theme, 
  onRefresh, 
  appSettings, 
  currentUser, 
  pmSeatHistory = [] 
}) => {
  const [viewMode, setViewMode] = useState<'ALL' | 'PERMANENT' | 'TEMPORARY'>(() => {
    try {
      const saved = localStorage.getItem('s100_expiry_view_mode_v1');
      if (saved === 'ALL' || saved === 'PERMANENT' || saved === 'TEMPORARY') return saved;
    } catch {}
    return 'ALL';
  });
  const [timeFilter, setTimeFilter] = useState<'TODAY' | 'ALL' | '3DAYS' | '7DAYS' | '10DAYS' | 'CUSTOM' | '4DAYS' | 'WEEK' | 'MONTH' | 'FUTURE'>(() => {
    try {
      const saved = localStorage.getItem('s100_expiry_time_filter_v1') as any;
      if (saved) return saved;
    } catch {}
    return 'TODAY';
  });
  const [expiryCardStyle, setExpiryCardStyle] = useState<'STANDARD' | 'BIG_PHOTO'>(() => {
    try {
      const saved = localStorage.getItem('s100_expiry_card_style_v1');
      if (saved === 'STANDARD' || saved === 'BIG_PHOTO') return saved;
    } catch {}
    return 'BIG_PHOTO';
  });

  const hasHydratedPrefsRef = useRef(false);
  useEffect(() => {
    if (!hasHydratedPrefsRef.current) {
      hasHydratedPrefsRef.current = true;
      return;
    }
    try {
      localStorage.setItem('s100_expiry_view_mode_v1', viewMode);
      localStorage.setItem('s100_expiry_time_filter_v1', timeFilter);
      localStorage.setItem('s100_expiry_card_style_v1', expiryCardStyle);
    } catch {}
  }, [viewMode, timeFilter, expiryCardStyle]);

  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ACTIVE' | 'EXPIRED'>('ALL');
  const [fromDate, setFromDate] = useState<string>('');
  const [toDate, setToDate] = useState<string>('');
  const [search, setSearch] = useState('');
  const deferredSearch = useDeferredValue(search);
  const [managerFilter, setManagerFilter] = useState<string>('ALL');
  const [monthFilter, setMonthFilter] = useState<string>('ALL');
  const [cabinFilter, setCabinFilter] = useState<string>('ALL');
  const [sortConfig, setSortConfig] = useState<{ field: 'expiry' | 'name' | 'amount', order: 'asc' | 'desc' }>({ field: 'expiry', order: 'asc' });
  const [copiedId, setCopiedId] = useState<string | null>(null);
  
  const [activeAuditId, setActiveAuditId] = useState<string | null>(null);
  const [selectedReceiptBooking, setSelectedReceiptBooking] = useState<Booking | null>(null);
  const [isGeneratingReceipt, setIsGeneratingReceipt] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);


  const handleDownloadReceiptJpg = async (booking: Booking) => {
    const element = document.getElementById('receipt-printable-area');
    if (!element) return;
    setIsGeneratingReceipt(true);
    try {
      await safeHtml2Jpg(element, {
        filename: `Receipt_${booking.receiptNo || booking.id.slice(-6).toUpperCase()}.jpg`,
        scale: 3,
        quality: 0.98,
        backgroundColor: '#ffffff'
      });
    } catch (err: any) {
      console.error("Receipt JPG Export Error:", err);
    } finally {
      setIsGeneratingReceipt(false);
    }
  };
  const [isDeleteUnlocked, setIsDeleteUnlocked] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  // Shared Persistent Outreach Tracker (Synced across DailyTaskDashboard & Expiry Sentinel)
  const [outreachMap, setOutreachMap] = useState<Record<string, ExpiryOutreachRecord>>(() => loadAllOutreachLogs());
  const [outreachFilter, setOutreachFilter] = useState<'ALL' | 'PENDING_MSG' | 'MESSAGED' | 'CALLED'>('ALL');
  const [selectedTemplateId, setSelectedTemplateId] = useState<OutreachTemplateId>('EXPIRY_POLITE');
  const [showSentLogPanel, setShowSentLogPanel] = useState(false);
  const [inlineToast, setInlineToast] = useState<{ text: string; type: 'SUCCESS' | 'INFO' | 'ERROR' } | null>(null);
  const [composerModalData, setComposerModalData] = useState<{
    user: User;
    booking: Booking;
    seatLabel: string;
    templateId: OutreachTemplateId;
    text: string;
  } | null>(null);

  const showToast = (text: string, type: 'SUCCESS' | 'INFO' | 'ERROR' = 'INFO') => {
    setInlineToast({ text, type });
    setTimeout(() => setInlineToast(null), 3500);
  };

  useEffect(() => {
    const syncLogs = () => setOutreachMap(loadAllOutreachLogs());
    window.addEventListener(OUTREACH_UPDATED_EVENT, syncLogs);
    window.addEventListener('storage', syncLogs);
    return () => {
      window.removeEventListener(OUTREACH_UPDATED_EVENT, syncLogs);
      window.removeEventListener('storage', syncLogs);
    };
  }, []);

  // Theme Helpers & High-Contrast Colors Mapping
  const isLuxury = theme === 'LUXURY';
  const isRoyal = theme === 'ROYAL';
  const isDark = theme === 'DARK';
  const isLight = theme === 'LIGHT' || theme === 'STANDARD';

  const colors = useMemo(() => ({
    heading: isRoyal ? 'text-[#D4AF37]' : isLuxury ? 'text-amber-400' : isDark ? 'text-white' : 'text-slate-900',
    subheading: isRoyal ? 'text-[#FFF9E6]' : isLuxury ? 'text-amber-100' : isDark ? 'text-slate-100' : 'text-slate-900',
    body: isRoyal ? 'text-[#E5D7B3]' : isLuxury ? 'text-amber-100/90' : isDark ? 'text-slate-200' : 'text-slate-800',
    label: isRoyal ? 'text-[#E5D7B3]' : isLuxury ? 'text-amber-200/90' : isDark ? 'text-slate-300' : 'text-slate-700',
    description: isRoyal ? 'text-[#D4AF37]/80' : isLuxury ? 'text-amber-300/80' : isDark ? 'text-slate-400' : 'text-slate-600',
    cardBorder: isRoyal ? 'border-[#D4AF37]/30' : isLuxury ? 'border-amber-500/30' : isDark ? 'border-slate-800' : 'border-slate-200',
    cardBg: isRoyal ? 'bg-[#001033]' : isLuxury ? 'bg-[#15151c]' : isDark ? 'bg-slate-900' : 'bg-white',
    badge: isRoyal ? 'bg-[#D4AF37]/20 text-[#D4AF37] border border-[#D4AF37]/40' :
           isLuxury ? 'bg-amber-500/20 text-amber-400 border border-amber-500/40' :
           isDark ? 'bg-cyan-500/20 text-cyan-400 border border-cyan-500/40' :
           'bg-indigo-50 text-indigo-700 border border-indigo-200',
    inputBg: isRoyal 
      ? 'bg-[#001438] border-2 border-[#D4AF37]/40 text-[#FFF9E6] placeholder:text-[#D4AF37]/40 focus:border-[#D4AF37] focus:ring-2 focus:ring-[#D4AF37]/20' 
      : isLuxury 
      ? 'bg-[#15151c] border-2 border-amber-500/40 text-amber-50 placeholder:text-amber-400/40 focus:border-amber-400 focus:ring-2 focus:ring-amber-500/20' 
      : isDark 
      ? 'bg-slate-900 border-2 border-slate-700 text-white placeholder:text-slate-500 focus:border-cyan-400 focus:ring-2 focus:ring-cyan-400/20' 
      : 'bg-white border-2 border-slate-300 text-slate-900 placeholder:text-slate-400 focus:border-indigo-600 focus:ring-2 focus:ring-indigo-100',
    subCardBg: isRoyal ? 'bg-[#001845]/90 border border-[#D4AF37]/25' :
               isLuxury ? 'bg-[#1e1e28]/90 border border-amber-500/25' :
               isDark ? 'bg-slate-800/80 border border-slate-700' :
               'bg-slate-50/90 border border-slate-200'
  }), [isRoyal, isLuxury, isDark, isLight]);

  // Compute dormant users who have not renewed membership for more than 90 days (3 months)
  const dormantUsersToInactivate = useMemo(() => {
    const now = new Date(MockDb.getISTDate());
    const ninetyDaysAgo = new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000);
    const tenDaysAgo = new Date(now.getTime() - 10 * 24 * 60 * 60 * 1000);
    const todayStr = MockDb.getISTDate().split('T')[0];

    // Pre-group relevant bookings by userId in O(N) to eliminate nested O(N*M) loop
    const bookingsByUser = new Map<string, Booking[]>();
    for (const b of bookings) {
      if (b.status === 'APPROVED' || b.status === 'COMING_SOON' || b.status === 'EXPIRED') {
        let list = bookingsByUser.get(b.userId);
        if (!list) {
          list = [];
          bookingsByUser.set(b.userId, list);
        }
        list.push(b);
      }
    }
    
    return users.filter(u => {
      if (u.status === 'INACTIVE') return false;
      if (u.role !== Role.USER) return false;

      const joined = u.joinedDate ? new Date(u.joinedDate) : null;
      if (joined && joined >= tenDaysAgo) return false;
      
      const userB = bookingsByUser.get(u.id) || [];
      
      const hasActive = userB.some(b => {
        if (b.status === 'CANCELLED' || b.status === 'REJECTED') return false;
        const rStatus = String(b.recieptstatus || b.receiptstatus || '').trim().toLowerCase();
        if (rStatus === 'cancel' || rStatus === 'cancelled') return false;
        const endStr = String(b.endDate || '').split('T')[0];
        return b.status === 'APPROVED' || b.status === 'COMING_SOON' || endStr >= todayStr;
      });
      if (hasActive) return false;

      if (userB.length === 0) {
        return joined ? joined < ninetyDaysAgo : false;
      }
      
      let latestEndTime = 0;
      for (const b of userB) {
        const t = new Date(b.endDate).getTime();
        if (t > latestEndTime) latestEndTime = t;
      }
      return latestEndTime < ninetyDaysAgo.getTime();
    });
  }, [users, bookings]);

  // Non-blocking auto-reconciliation sweep: Runs once safely in background without blocking UI render or looping
  const hasAutoReconciledRef = useRef(false);
  useEffect(() => {
    if (hasAutoReconciledRef.current) return;
    hasAutoReconciledRef.current = true;

    const timer = setTimeout(async () => {
      try {
        const cleanupChanged = await MockDb.processAutoCleanups();
        const reactivated = await MockDb.autoReconcileApprovedMembers('EXPIRY_VIEW_SWEEP');
        if (cleanupChanged || (reactivated && reactivated.length > 0)) {
          onRefresh().catch(() => {});
        }
      } catch (err) {
        console.error("Auto-reactivation sweep error:", err);
      }
    }, 800);

    return () => clearTimeout(timer);
  }, []);

  const handleAutoPurgeDormant = async () => {
    if (dormantUsersToInactivate.length === 0) {
      setDialogConfig({
        isOpen: true,
        type: 'INFO',
        title: 'CLEAN DESK PROTOCOL',
        message: 'No dormant users detected. All records are current within the 3-month (90-day) threshold.'
      });
      return;
    }
    
    setDialogConfig({
      isOpen: true,
      type: 'CONFIRM',
      title: '🧹 AUTO-INACTIVATE DORMANT MEMBERS',
      message: `System audited ${dormantUsersToInactivate.length} members whose plans have expired for more than 3 months (90 days).\n\nProceeding will change their membership status to INACTIVE. Their seat historical maps will be retained.\n\nProceed?`,
      onConfirm: async () => {
        setIsProcessing(true);
        try {
          let count = 0;
          for (const u of dormantUsersToInactivate) {
            await MockDb.updateUser(u.id, { status: 'INACTIVE' });
            count++;
          }
          await onRefresh();
          setDialogConfig({
            isOpen: true,
            type: 'SUCCESS',
            title: 'CLEANUP PROTOCOL COMPLETE',
            message: `Successfully inactivated ${count} dormant user accounts. Their records are now securely stored, and they will be reactivated if they enroll again.`
          });
        } catch (err) {
          setDialogConfig({
            isOpen: true,
            type: 'ERROR',
            title: 'CLEANUP FAILED',
            message: 'Failed to inactivate dormant users.'
          });
        } finally {
          setIsProcessing(false);
        }
      }
    });
  };

  // QR Scanner State
  const [isScannerOpen, setIsScannerOpen] = useState(false);
  const [isCameraLoading, setIsCameraLoading] = useState(false);
  const scannerRef = useRef<any>(null);
  const scannerContainerId = "expiry-audit-reader";

  useEffect(() => {
    return () => {
      if (scannerRef.current) {
        scannerRef.current.stop().catch(() => {});
      }
    };
  }, []);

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

  const handleSuccessfulScan = async (scannedText: string) => {
    const isCancelledOrRejected = (b: Booking) => {
      if (b.status === 'CANCELLED' || b.status === 'REJECTED') return true;
      const rStatus = String(b.recieptstatus || b.receiptstatus || '').trim().toLowerCase();
      return rStatus === 'cancel' || rStatus === 'cancelled';
    };

    // 1. Find Member by ID or Phone number or Name or Receipt
    const user = findMemberByIdOrPhone(scannedText, users, bookings);
    if (user) {
        await stopScanner();
        const userValidBookings = bookings.filter(b => 
          b.userId === user.id && 
          !isCancelledOrRejected(b) && 
          (b.status === 'APPROVED' || b.status === 'COMING_SOON' || b.status === 'EXPIRED' || b.status === 'MOVED')
        );

        userValidBookings.sort((a, b) => {
          const aEnd = new Date(a.endDate).getTime() || 0;
          const bEnd = new Date(b.endDate).getTime() || 0;
          if (bEnd !== aEnd) return bEnd - aEnd;
          const aStart = new Date(a.startDate).getTime() || 0;
          const bStart = new Date(b.startDate).getTime() || 0;
          return bStart - aStart;
        });

        const latestB = userValidBookings[0];
        
        if (latestB) {
            setActiveAuditId(latestB.id);
            setSearch('');
        } else {
            setSearch(user.name || user.phone || user.id);
            showToast(`Member "${user.name}" mil gaye hain, par inka koi booking record nahi hai.`, 'INFO');
        }
        return;
    }

    // 2. Find Receipt directly by Receipt Number
    const receipt = findReceiptByQuery(scannedText, bookings, users);
    if (receipt) {
        await stopScanner();
        setActiveAuditId(receipt.id);
        setSearch('');
        return;
    }

    await stopScanner();
    showToast(`Scanned details ("${scannedText}") registry me nahi mile. Valid Member ID ya Mobile Number check karein.`, 'ERROR');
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

        await startHtml5Camera(html5QrCode, async (text: string) => {
          await handleSuccessfulScan(text);
        });
        setIsCameraLoading(false);
      } catch (err) { 
        console.error("Scanner initialization failed in Expiryviewtp:", err);
        setIsCameraLoading(false);
      }
    }, 300);
  };

  const handleCopy = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const [dialogConfig, setDialogConfig] = useState<{ 
      isOpen: boolean, type: DialogType, title: string, message: string, onConfirm?: () => void 
  }>({ isOpen: false, type: 'INFO', title: '', message: '' });

  const isMaster = currentUser.role === Role.MASTER;
  const isOwner = currentUser.role === Role.OWNER;

  const managers = useMemo(() => {
    return users.filter(u => u.role === Role.ADMIN || u.role === Role.OWNER || u.role === Role.MASTER);
  }, [users]);

  const availableMonths = useMemo(() => {
    const months = new Set<string>();
    const isCancelledOrRejected = (b: Booking) => {
      if (b.status === 'CANCELLED' || b.status === 'REJECTED') return true;
      const rStatus = String(b.recieptstatus || b.receiptstatus || '').trim().toLowerCase();
      return rStatus === 'cancel' || rStatus === 'cancelled';
    };

    bookings.forEach(b => {
        if (!isCancelledOrRejected(b) && (b.status === 'APPROVED' || b.status === 'COMING_SOON' || b.status === 'EXPIRED' || b.status === 'MOVED')) {
            if (b.endDate) {
              const date = new Date(b.endDate);
              if (!isNaN(date.getTime())) {
                months.add(`${date.getFullYear()}-${date.getMonth()}`);
              }
            }
        }
    });
    return Array.from(months).sort((a, b) => {
        const [yA, mA] = a.split('-').map(Number);
        const [yB, mB] = b.split('-').map(Number);
        return yA !== yB ? yA - yB : mA - mB;
    });
  }, [bookings]);

  const availableCabins = useMemo(() => {
    const cabins = new Set<string>();
    seats.forEach(s => {
        if (s?.cabinId) {
            cabins.add(s?.cabinId);
        }
    });
    return Array.from(cabins).sort();
  }, [seats]);

  // Filter calculations - Optimized with indexed maps for instant O(1) lookups
  // STRICT RULE: Only show the single latest membership per member (Future Booking or latest current/active booking)
  const filteredData = useMemo(() => {
    const todayStr = MockDb.getISTDate().split('T')[0];
    const now = new Date(`${todayStr}T00:00:00`);
    const nowTime = now.getTime();
    const sTerm = deferredSearch.trim().toLowerCase();

    // Helper: Normalize any booking date string (YYYY-MM-DD, UTC ISO string, DD/MM/YYYY) into IST YYYY-MM-DD
    const toISTDateStr = (raw: any): string => {
      if (!raw) return '';
      const str = String(raw).trim();
      if (!str) return '';
      if (/^\d{4}-\d{2}-\d{2}$/.test(str)) return str;
      const dmy = str.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
      if (dmy) {
        return `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
      }
      const parsed = new Date(str);
      if (isNaN(parsed.getTime())) return str.split('T')[0];
      const istTime = new Date(parsed.getTime() + 5.5 * 60 * 60 * 1000);
      return istTime.toISOString().split('T')[0];
    };

    // Helper to identify cancelled/rejected records
    const isCancelledOrRejected = (b: Booking) => {
      if (b.status === 'CANCELLED' || b.status === 'REJECTED') return true;
      const rStatus = String(b.recieptstatus || b.receiptstatus || '').trim().toLowerCase();
      return rStatus === 'cancel' || rStatus === 'cancelled';
    };

    // Helper to check if a booking is a future booking (starts strictly after today)
    const isFutureBooking = (b: Booking) => {
      const startStr = toISTDateStr(b.startDate);
      if (startStr && startStr > todayStr) return true;
      return false;
    };

    // Helper to check if a booking is expired (or expiring today)
    const isExpiredBooking = (b: Booking) => {
      if (isFutureBooking(b)) return false;
      if (b.status === 'EXPIRED') return true;
      const endStr = toISTDateStr(b.endDate);
      return Boolean(endStr && endStr <= todayStr);
    };

    // 1. Build fast O(1) user index
    const userMap = new Map<string, User>();
    for (const u of users) {
      userMap.set(u.id, u);
    }

    // 2. Filter relevant valid non-cancelled bookings
    let relevantBookings = bookings.filter(b => 
      !isCancelledOrRejected(b) && 
      (b.status === 'APPROVED' || b.status === 'COMING_SOON' || b.status === 'EXPIRED' || b.status === 'MOVED')
    );

    // Filter by viewMode (ALL, PERMANENT, or TEMPORARY)
    if (viewMode === 'PERMANENT') {
        relevantBookings = relevantBookings.filter(b => b.bookingType !== 'TEMPORARY' && b.memberstypetp !== 'TEMPORARY');
    } else if (viewMode === 'TEMPORARY') {
        relevantBookings = relevantBookings.filter(b => b.bookingType === 'TEMPORARY' || b.memberstypetp === 'TEMPORARY');
    }
    
    // Filter by manager if specified
    if (managerFilter !== 'ALL') {
        relevantBookings = relevantBookings.filter(b => {
            const u = userMap.get(b.userId);
            return b.approvedBy === managerFilter || u?.parentId === managerFilter;
        });
    }

    // 3. GROUP BY CANONICAL MEMBER KEY (userId + normalized 10-digit phone) & RESOLVE SINGLE LATEST MEMBERSHIP
    const renewalIndex = buildMemberRenewalIndex(users, bookings, seats, todayStr);
    const bookingsByMember = new Map<string, Booking[]>();
    for (const b of relevantBookings) {
        if (!b.userId) continue;
        const u = userMap.get(b.userId);
        const canonKey = renewalIndex.getMemberCanonicalKey(b.userId, (b as any).userPhone || u?.phone) || b.userId;
        let list = bookingsByMember.get(canonKey);
        if (!list) {
            list = [];
            bookingsByMember.set(canonKey, list);
        }
        list.push(b);
    }

    const latestRecords: Booking[] = [];
    for (const [, userBookingsList] of bookingsByMember.entries()) {
        if (userBookingsList.length === 0) continue;

        userBookingsList.sort((a, b) => {
            const aIsFuture = isFutureBooking(a);
            const bIsFuture = isFutureBooking(b);
            const aEndStr = toISTDateStr(a.endDate);
            const bEndStr = toISTDateStr(b.endDate);
            const aActiveBeyondToday = a.status !== 'EXPIRED' && aEndStr > todayStr;
            const bActiveBeyondToday = b.status !== 'EXPIRED' && bEndStr > todayStr;

            // 1. Active/Future bookings beyond today take precedence over expired ones
            if (aActiveBeyondToday && !bActiveBeyondToday) return -1;
            if (!aActiveBeyondToday && bActiveBeyondToday) return 1;

            // 2. Compare normalized IST End Dates (furthest end date into future)
            if (bEndStr !== aEndStr) {
                return bEndStr.localeCompare(aEndStr);
            }

            // 3. Compare normalized IST Start Dates (latest start date)
            const aStartStr = toISTDateStr(a.startDate);
            const bStartStr = toISTDateStr(b.startDate);
            if (bStartStr !== aStartStr) {
                return bStartStr.localeCompare(aStartStr);
            }

            // 4. Future status flag
            if (bIsFuture && !aIsFuture) return 1;
            if (!bIsFuture && aIsFuture) return -1;

            // 5. Creation timestamp fallback
            return (new Date((b as any).createdAt || b.timestamp || 0).getTime() || 0) - (new Date((a as any).createdAt || a.timestamp || 0).getTime() || 0);
        });

        const topBooking = userBookingsList[0];
        latestRecords.push({
            ...topBooking,
            endDate: toISTDateStr(topBooking.endDate) || topBooking.endDate,
            startDate: toISTDateStr(topBooking.startDate) || topBooking.startDate
        });
    }

    let filteredList = latestRecords;

    // Apply Status Filter (strictly exclude renewed/active members from EXPIRED tab)
    if (statusFilter !== 'ALL') {
        filteredList = filteredList.filter(b => {
            const endStr = toISTDateStr(b.endDate);
            const u = userMap.get(b.userId);
            const renewedBeyond = renewalIndex.isMemberRenewedOrActive({
                userId: b.userId,
                phone: u?.phone || (b as any).userPhone,
                expiredEndDate: endStr,
                includeTodayAsActive: endStr < todayStr
            });
            const isExp = !renewedBeyond && isExpiredBooking(b);
            return statusFilter === 'EXPIRED' ? isExp : !isExp;
        });
    }

    // Apply Horizon Time & Quick Expired Filters (unless user is actively typing a search query)
    if (timeFilter !== 'ALL' && !sTerm) {
        const threshold = new Date(nowTime);
        if (timeFilter === '4DAYS') threshold.setDate(now.getDate() + 4);
        if (timeFilter === 'WEEK') threshold.setDate(now.getDate() + 7);
        if (timeFilter === 'MONTH') threshold.setMonth(now.getMonth() + 1);
        const thresholdStr = `${threshold.getFullYear()}-${String(threshold.getMonth() + 1).padStart(2, '0')}-${String(threshold.getDate()).padStart(2, '0')}`;

        filteredList = filteredList.filter(b => {
            const isFut = isFutureBooking(b);
            const isExp = isExpiredBooking(b);
            const endStr = toISTDateStr(b.endDate);
            if (!endStr) return false;

            if (timeFilter === 'TODAY') {
                return endStr === todayStr;
            }
            if (timeFilter === 'FUTURE') {
                return isFut;
            }
            if (timeFilter === '3DAYS') {
                const pastDate = new Date(now);
                pastDate.setDate(now.getDate() - 3);
                const pastStr = `${pastDate.getFullYear()}-${String(pastDate.getMonth() + 1).padStart(2, '0')}-${String(pastDate.getDate()).padStart(2, '0')}`;
                return isExp && endStr >= pastStr && endStr <= todayStr;
            }
            if (timeFilter === '7DAYS') {
                const pastDate = new Date(now);
                pastDate.setDate(now.getDate() - 7);
                const pastStr = `${pastDate.getFullYear()}-${String(pastDate.getMonth() + 1).padStart(2, '0')}-${String(pastDate.getDate()).padStart(2, '0')}`;
                return isExp && endStr >= pastStr && endStr <= todayStr;
            }
            if (timeFilter === '10DAYS') {
                const pastDate = new Date(now);
                pastDate.setDate(now.getDate() - 10);
                const pastStr = `${pastDate.getFullYear()}-${String(pastDate.getMonth() + 1).padStart(2, '0')}-${String(pastDate.getDate()).padStart(2, '0')}`;
                return isExp && endStr >= pastStr && endStr <= todayStr;
            }
            if (timeFilter === 'CUSTOM') {
                if (fromDate && endStr < fromDate) return false;
                if (toDate && endStr > toDate) return false;
                return true;
            }
            // For 4DAYS, WEEK, MONTH: Upcoming expiring bookings between today and threshold
            if (isFut || endStr < todayStr) return false;
            return endStr <= thresholdStr;
        });
    }

    // Direct Date Range filter if fromDate or toDate is entered
    if (fromDate || toDate) {
        filteredList = filteredList.filter(b => {
            const endStr = toISTDateStr(b.endDate);
            if (fromDate && endStr < fromDate) return false;
            if (toDate && endStr > toDate) return false;
            return true;
        });
    }

    // Apply Month Filter
    if (monthFilter !== 'ALL') {
        const [year, month] = monthFilter.split('-').map(Number);
        filteredList = filteredList.filter(b => {
            const endDate = new Date(b.endDate);
            return endDate.getFullYear() === year && endDate.getMonth() === month;
        });
    }

    // 4. Build fast O(1) seat lookup map
    const seatMap = new Map<string, Seat>();
    for (const s of seats) {
        if (s.id) seatMap.set(s.id, s);
        if (s.seatNumber) seatMap.set(s.seatNumber, s);
    }

    // 5. Pre-index latest PM history per member
    const pmLatestByMember = new Map<string, any>();
    for (const h of pmSeatHistory) {
        const mId = h.permanentmemberid || h.temporarymemberid;
        if (!mId) continue;
        const existing = pmLatestByMember.get(mId);
        if (!existing || new Date(h.timestamp).getTime() > new Date(existing.timestamp).getTime()) {
            pmLatestByMember.set(mId, h);
        }
    }

    // 6. Fetch MockDb seat history ONCE and group by userId in O(N)
    const allHistory = MockDb.getSeatHistory();
    const historyByUser = new Map<string, SeatHistory[]>();
    for (const h of allHistory) {
        if (!h.userId) continue;
        let list = historyByUser.get(h.userId);
        if (!list) {
            list = [];
            historyByUser.set(h.userId, list);
        }
        list.push(h);
    }
    for (const list of historyByUser.values()) {
        list.sort((x, y) => new Date(y.timestamp).getTime() - new Date(x.timestamp).getTime());
    }

    // 7. Fast single-pass mapping with early pruning & Seat History old seat resolution
    const mappedData = [];
    for (const b of filteredList) {
        const user = userMap.get(b.userId);
        if (!user) continue;

        if (sTerm) {
            const nameMatch = String(user.name || '').toLowerCase().includes(sTerm);
            const usernameMatch = String(user.username || '').toLowerCase().includes(sTerm);
            const phoneMatch = String(user.phone || '').includes(sTerm);
            if (!nameMatch && !usernameMatch && !phoneMatch) {
                continue;
            }
        }

        let currentSeat = seatMap.get(b.seatId);
        if (!currentSeat && user.assignedSeat) {
            currentSeat = seatMap.get(user.assignedSeat);
        }

        // Resolve Old / Historical Seat from SeatHistory sheet
        const seatRes = resolveMemberSeatWithHistory(b.userId, {
            booking: b,
            user,
            seatsList: seats,
            seatHistoryList: allHistory,
            pmSeatHistoryList: pmSeatHistory
        });

        let historicalSeatDisplay = '';
        if (currentSeat) {
            historicalSeatDisplay = `Cabin ${currentSeat.cabinId} - Seat ${currentSeat.seatNumber}`;
        } else if (seatRes.hasSeat) {
            historicalSeatDisplay = seatRes.display;
        }

        if (cabinFilter !== 'ALL') {
            const userCabin = currentSeat?.cabinId || seatRes.cabinId || historicalSeatDisplay || '';
            if (!userCabin.includes(cabinFilter)) {
                continue;
            }
        }

        const userHistoryRecords = historyByUser.get(b.userId) || [];
        const totalHistoryCount = userHistoryRecords.length;
        const fullUserHistory = userHistoryRecords
            .slice(0, 3)
            .map(h => {
                const s = seatMap.get(h.seatId);
                const sNum = h.seatNumber || (s ? s.seatNumber : formatCleanSeatNumber(h.seatId, seats));
                const cId = s ? s.cabinId : ((h as any).cabinId || 'N/A');
                return {
                    ...h,
                    seatNumber: sNum || 'N/A',
                    cabinId: cId
                };
            });

        mappedData.push({
            booking: b,
            user,
            seat: currentSeat,
            historicalSeatDisplay: historicalSeatDisplay || (seatRes.hasSeat ? seatRes.display : ''),
            resolvedSeatInfo: seatRes,
            fullUserHistory,
            totalHistoryCount,
            approver: userMap.get(b.approvedBy)?.name || 'System Registry'
        });
    }

    return mappedData.sort((a, b) => {
        let comparison = 0;
        if (sortConfig.field === 'expiry') {
            comparison = new Date(a.booking.endDate).getTime() - new Date(b.booking.endDate).getTime();
        } else if (sortConfig.field === 'name') {
            comparison = (a.user?.name || '').localeCompare(b.user?.name || '');
        } else if (sortConfig.field === 'amount') {
            comparison = (a.booking.amount || 0) - (b.booking.amount || 0);
        }
        return sortConfig.order === 'asc' ? comparison : -comparison;
    });
  }, [bookings, users, seats, pmSeatHistory, viewMode, timeFilter, deferredSearch, managerFilter, monthFilter, cabinFilter, statusFilter, sortConfig, fromDate, toDate]);

  // Fast single-pass stats aggregation
  const stats = useMemo(() => {
    const total = filteredData.length;
    const nowTime = new Date(MockDb.getISTDate()).getTime();
    const todayStr = MockDb.getISTDate().split('T')[0];
    const oneDayMs = 1000 * 60 * 60 * 24;

    let expired = 0;
    let urgent = 0;
    let future = 0;
    let active = 0;
    let revenueAtRisk = 0;
    let upcomingRevenue = 0;

    for (const d of filteredData) {
        const startStr = String(d.booking.startDate || '').split('T')[0];
        const isFuture = Boolean(startStr && startStr > todayStr);
        const endTime = new Date(d.booking.endDate).getTime();
        const isExpired = !isFuture && (endTime < nowTime || d.booking.status === 'EXPIRED');
        const amount = d.booking.amount || 0;

        if (isFuture) {
            future++;
            upcomingRevenue += amount;
        } else if (isExpired) {
            expired++;
            revenueAtRisk += amount;
        } else {
            active++;
            upcomingRevenue += amount;
            const diffDays = Math.ceil((endTime - nowTime) / oneDayMs);
            if (diffDays >= 0 && diffDays <= 3) {
                urgent++;
            }
        }
    }

    return { total, expired, urgent, active, future, revenueAtRisk, upcomingRevenue };
  }, [filteredData]);

  // Outreach Counts & Filtered List (Pending Msg vs Already Messaged)
  const outreachStats = useMemo(() => {
    let messaged = 0;
    let pendingMsg = 0;
    let called = 0;
    for (const d of filteredData) {
      const log = outreachMap[d.booking.id];
      const msgCount = Number(log?.msgCount || 0);
      const callCount = Number(log?.callCount || 0);
      if (msgCount > 0) messaged++;
      else pendingMsg++;
      if (callCount > 0) called++;
    }
    return {
      total: filteredData.length,
      messaged,
      pendingMsg,
      called
    };
  }, [filteredData, outreachMap]);

  const displayedData = useMemo(() => {
    if (outreachFilter === 'ALL') return filteredData;
    return filteredData.filter(d => {
      const log = outreachMap[d.booking.id];
      const msgCount = Number(log?.msgCount || 0);
      const callCount = Number(log?.callCount || 0);
      if (outreachFilter === 'PENDING_MSG') return msgCount === 0;
      if (outreachFilter === 'MESSAGED') return msgCount > 0;
      if (outreachFilter === 'CALLED') return callCount > 0;
      return true;
    });
  }, [filteredData, outreachFilter, outreachMap]);

  const expiryBatch = useIncrementalBatchList(displayedData, {
    batchSize: 10,
    searchQuery: search || deferredSearch,
    resetKey: `${viewMode}|${timeFilter}|${statusFilter}|${fromDate}|${toDate}|${managerFilter}|${monthFilter}|${cabinFilter}|${outreachFilter}|${sortConfig.field}|${sortConfig.order}`
  });
  const limitSize = expiryBatch.shownCount;
  const setLimitSize = (_?: number) => expiryBatch.resetToInitial();

  const sentOutreachRecords = useMemo(() => {
    return Object.values(outreachMap)
      .filter(rec => Number(rec.msgCount || 0) > 0)
      .sort((a, b) => new Date(b.lastMsgAt || 0).getTime() - new Date(a.lastMsgAt || 0).getTime());
  }, [outreachMap]);

  const getGroupInfo = (b: Booking) => {
    const now = new Date(MockDb.getISTDate());
    const todayStr = MockDb.getISTDate().split('T')[0];
    const startStr = String(b.startDate || '').split('T')[0];
    const isFuture = Boolean(startStr && startStr > todayStr);

    const end = new Date(b.endDate);
    const diffTime = end.getTime() - now.getTime();
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

    if (isFuture) {
        const start = new Date(b.startDate);
        const startDiffDays = Math.ceil((start.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
        return {
            id: 6,
            label: '🟣 FUTURE / ADVANCE BOOKINGS (आगामी / अग्रिम बुकिंग)',
            daysText: startDiffDays <= 0 ? 'Starts Today' : `Starts in ${startDiffDays}d`,
            status: 'FUTURE',
            isFuture: true
        };
    }
    
    if (end < now || b.status === 'EXPIRED') {
        return {
            id: 1,
            label: '🔴 OVERDUE / EXPIRED PLANS (योजना समाप्त)',
            daysText: `${Math.abs(diffDays)}d overdue`,
            status: 'EXPIRED',
            isFuture: false
        };
    } else if (diffDays <= 4) {
        return {
            id: 2,
            label: '🟠 CRITICAL WARNING (EXPIRING IN 1-4 DAYS) (अति महत्वपूर्ण सचेतक)',
            daysText: diffDays === 0 ? 'Today' : `${diffDays}d left`,
            status: 'CRITICAL',
            isFuture: false
        };
    } else if (diffDays <= 7) {
        return {
            id: 3,
            label: '🟡 NOTICE PROTOCOL (EXPIRING IN 5-7 DAYS) (साधारण सचेतक)',
            daysText: `${diffDays}d left`,
            status: 'WARNING',
            isFuture: false
        };
    } else if (diffDays <= 30) {
        return {
            id: 4,
            label: '🔵 WATCH PROTOCOL (EXPIRING IN 8-30 DAYS) (संरक्षित अवधि)',
            daysText: `${diffDays}d left`,
            status: 'MONITORED',
            isFuture: false
        };
    } else {
        return {
            id: 5,
            label: '🟢 SECURE PROTOCOL (ACTIVE 30+ DAYS) (सक्रिय / सुरक्षित)',
            daysText: `${diffDays}d left`,
            status: 'ACTIVE',
            isFuture: false
        };
    }
  };

  const handleExport = () => {
    const todayStr = MockDb.getISTDate().split('T')[0];
    const nowTime = new Date(MockDb.getISTDate()).getTime();

    const categorizedItems = filteredData.map(d => {
        const groupInfo = getGroupInfo(d.booking);
        const historyString = d.fullUserHistory && d.fullUserHistory.length > 0 
            ? d.fullUserHistory.map(h => `C${h.cabinId}-S${h.seatNumber} (${h.action} on ${new Date(h.timestamp).toLocaleDateString()})`).join(' | ') 
            : (d.historicalSeatDisplay || 'N/A');
            
        return {
            ...d,
            groupInfo,
            historyString
        };
    });
    
    categorizedItems.sort((a, b) => {
        if (a.groupInfo.id !== b.groupInfo.id) {
            return a.groupInfo.id - b.groupInfo.id;
        }
        return new Date(a.booking.endDate).getTime() - new Date(b.booking.endDate).getTime();
    });

    const headers = [
        'Expiry Group Category',
        'Member Name',
        'Phone',
        'Username Space',
        'Security PIN',
        'Current Node Seat',
        'Seat Historical Trace',
        'Dossier Status',
        'Days Left / Overdue',
        'Registration Start',
        'Registration Lock / Expiry',
        'Plan Value (INR)',
        'Payment Gateway',
        'Receipt Reference',
        'Receipt Protocol Book',
        'Parent Admin Node',
        'Authorized By'
    ];
    
    const rows = categorizedItems.map(item => {
        const startStr = String(item.booking.startDate || '').split('T')[0];
        const isFuture = item.booking.status === 'COMING_SOON' || (Boolean(startStr) && startStr > todayStr);
        const endTime = new Date(item.booking.endDate).getTime();
        const isExpired = !isFuture && (endTime < nowTime || item.booking.status === 'EXPIRED');

        const dossierStatus = isFuture ? 'FUTURE' : isExpired ? 'EXPIRED' : 'ACTIVE';
        
        return [
            item.groupInfo.label,
            item.user?.name || 'Unknown',
            item.user?.phone || 'N/A',
            item.user?.username || 'N/A',
            item.user?.pin || 'N/A',
            item.seat ? `Cabin ${item.seat?.cabinId} - Seat ${item.seat.seatNumber}` : 'ROAMING',
            item.historyString,
            dossierStatus,
            item.groupInfo.daysText,
            new Date(item.booking.startDate).toLocaleDateString('en-IN'),
            new Date(item.booking.endDate).toLocaleDateString('en-IN'),
            item.booking.amount,
            item.booking.paymentMode || 'CASH',
            item.booking.receiptNo || 'N/A',
            item.booking.receiptBookName || 'Standard',
            item.user?.parentIdname || 'ROOT MANAGEMENT',
            item.approver
        ];
    });
    
    const csvContent = "\uFEFF" + headers.join(",") + "\n" 
        + rows.map(e => e.map(val => {
            const str = String(val ? val : '').replace(/"/g, '""');
            return `"${str}"`;
        }).join(",")).join("\n");
        
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute("download", `Expiry_Sentinel_Report_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handlePrint = () => {
    printHtmlElementDirect('expiry-printable-report', {
      title: `${appSettings?.app_name || 'Super 100'} — Expiry Audit Report`,
      format: 'A4_LANDSCAPE',
      landscape: true,
      inkSafe: true,
      letterhead: {
        libraryName: appSettings?.app_name || 'SUPER 100 SMART LIBRARY',
        tagline: 'Membership Expiry & Renewal Follow-up Register',
        documentTitle: 'Expiry Audit Report',
        metaRight: [`Generated: ${new Date().toLocaleString('en-IN')} IST`],
        showSignature: true
      }
    });
  };

  const handlePermanentDelete = (bookingId: string, userId: string, seatId?: string, userName?: string, seatNumber?: string) => {
    setDialogConfig({
        isOpen: true,
        type: 'CONFIRM',
        title: 'REGISTRY NODE PURGE',
        message: `AUTHORITY WARNING: This will remove this specific booking record from the Cloud Registry.\n\n1. Selected Billing Record Wiped.\n2. Hardware Node ${seatNumber || 'N/A'} Vacated.\n\nProceed with Purge?`,
        onConfirm: async () => {
            setIsProcessing(true);
            try {
                await MockDb.purgeBookingAndReleaseSeat(bookingId, userId, seatId);
                await onRefresh();
                setActiveAuditId(null);
                setIsDeleteUnlocked(false);
                setDialogConfig({ isOpen: true, type: 'SUCCESS', title: 'Registry Purged', message: 'Booking record removed and seat vacated.' });
            } finally { setIsProcessing(false); }
        }
    });
  };

  const buildDispatchMessage = (u: User, b: Booking, tplId: OutreachTemplateId = selectedTemplateId) => {
    const now = new Date(MockDb.getISTDate());
    const todayStr = MockDb.getISTDate().split('T')[0];
    const startStr = String(b.startDate || '').split('T')[0];
    const end = new Date(b.endDate);
    const isFuture = b.status === 'COMING_SOON' || (Boolean(startStr) && startStr > todayStr);
    const isExpired = !isFuture && (end < now || b.status === 'EXPIRED');

    const userSeat = seats.find(s => s.id === b.seatId || s.seatNumber === b.seatId);
    const cleanSeat = userSeat ? (formatCleanSeatNumber(userSeat.seatNumber, seats) || userSeat.seatNumber) : 'General/Roaming';
    const endStr = String(b.endDate || '').split('T')[0] || todayStr;

    if (!isExpired && tplId === 'EXPIRY_POLITE') {
      return {
        seatLabel: cleanSeat,
        text: generateMemberPassHinglishWhatsApp({
          memberName: u.name || 'Member',
          username: u.username || u.phone || 'MEMBER',
          pin: u.pin,
          phone: u.phone,
          appName: appSettings?.app_name || 'Super 100 Library',
          seatLabel: userSeat ? `Cabin ${userSeat.cabinId} - Seat #${userSeat.seatNumber}` : 'General/Roaming',
          planName: isFuture ? `[Future Booking / आगामी बुकिंग] ${b.slotName || 'Membership Plan'}` : (b.slotName || (b.bookingType === 'TEMPORARY' ? 'Temporary Slot' : 'Monthly Member')),
          validTill: `${new Date(b.startDate).toLocaleDateString('en-IN')} to ${new Date(b.endDate).toLocaleDateString('en-IN')}`,
          shareLink: appSettings?.Sharelink
        })
      };
    }

    const totalFee = Number((b as any).totalAmount || b.amount || 0);
    const paidAmt = Number((b as any).paidAmount !== undefined ? (b as any).paidAmount : b.amount || 0);
    const dueAmount = Math.max(0, totalFee - paidAmt);

    const isTempPlan = b.memberstypetp === 'TEMPORARY' || (b.bookingType === 'TEMPORARY' && b.memberstypetp !== 'PERMANENT');
    const portalLink = appSettings?.Sharelink || appSettings?.shareapp || (typeof window !== 'undefined' ? window.location.origin : '');

    return {
      seatLabel: cleanSeat,
      text: formatExpiryOutreachMessage({
        templateId: tplId,
        memberName: u.name || 'Member',
        seatLabel: userSeat ? `Seat #${cleanSeat} (Cabin ${userSeat.cabinId})` : cleanSeat,
        endDateStr: endStr,
        isExpiredToday: endStr === todayStr,
        appName: appSettings?.app_name || 'Super 100 Library',
        upiId: appSettings?.owner_upi_id || 'super100@upi',
        dueAmount,
        planAmount: Number(b.amount || 0),
        appLink: portalLink,
        phone: u.phone,
        membershipType: isTempPlan ? 'Temporary (अस्थायी)' : 'Permanent (स्थायी)',
        receiptNo: b.receiptNo
      })
    };
  };

  const openOutreachComposer = (u: User, b: Booking, tplId: OutreachTemplateId = selectedTemplateId) => {
    if (!u?.phone) {
      showToast('Member ka phone number available nahi hai.', 'ERROR');
      return;
    }
    const { seatLabel, text } = buildDispatchMessage(u, b, tplId);
    setComposerModalData({
      user: u,
      booking: b,
      seatLabel,
      templateId: tplId,
      text
    });
  };

  const handleWhatsAppDispatch = (
    u: User,
    b: Booking,
    forceDirect: boolean = false,
    customText?: string,
    templateUsed?: OutreachTemplateId
  ) => {
    if (!u) return;
    if (!u.phone) {
      showToast('Member ka phone number available nahi hai.', 'ERROR');
      return;
    }

    const existing = outreachMap[b.id];
    const msgCount = Number(existing?.msgCount || 0);

    // Anti-duplicate safeguard: if already messaged, open preview composer with duplicate warning first
    if (!forceDirect && msgCount > 0) {
      openOutreachComposer(u, b, templateUsed || selectedTemplateId);
      showToast(`${u.name} ko pehle hi ${msgCount}x message bheja ja chuka hai! Verify karke resend karein.`, 'INFO');
      return;
    }

    const tpl = templateUsed || selectedTemplateId;
    const { seatLabel, text } = buildDispatchMessage(u, b, tpl);
    openWhatsAppMessage(u.phone, customText || text);

    const updated = recordOutreachMessage({
      bookingId: b.id,
      userId: u.id,
      memberName: u.name || 'Member',
      phone: u.phone,
      seatLabel,
      templateId: tpl,
      note: `Sentinel Dispatch (${tpl})`,
      updatedBy: currentUser?.name
    });
    setOutreachMap(updated);
    showToast(`✓ ${u.name} ko WhatsApp reminder bhej diya gaya & log save ho gaya.`, 'SUCCESS');
  };

  const handleCallMemberLog = (u: User | undefined, b: Booking, seatLabel: string) => {
    if (!u?.phone) {
      showToast('Phone number available nahi hai.', 'ERROR');
      return;
    }
    const updated = recordOutreachCall({
      bookingId: b.id,
      userId: u.id,
      memberName: u.name || 'Member',
      phone: u.phone,
      seatLabel,
      note: 'Call initiated via Expiry Sentinel',
      updatedBy: currentUser?.name
    });
    setOutreachMap(updated);
    window.location.href = `tel:${u.phone}`;
  };

  if (isLoading) {
    return (
      <div className="w-full max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-4 sm:py-6 pb-24">
        <ExpirySentinelSkeleton theme={theme} />
      </div>
    );
  }

  return (
    <div className="w-full max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-4 sm:py-6 space-y-4 sm:space-y-6 animate-in fade-in duration-300 pb-24">
      <AlertDialog config={dialogConfig} onClose={() => setDialogConfig({...dialogConfig, isOpen: false})} theme={theme} />

      {inlineToast && (
        <div className={`px-4 py-2.5 rounded-2xl border text-xs font-bold flex items-center justify-between gap-2 shadow-md ${
          inlineToast.type === 'ERROR'
            ? 'bg-rose-500/15 border-rose-500/40 text-rose-600 dark:text-rose-300'
            : inlineToast.type === 'SUCCESS'
              ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-700 dark:text-emerald-300'
              : 'bg-amber-500/15 border-amber-500/40 text-amber-800 dark:text-amber-200'
        }`}>
          <span>{inlineToast.text}</span>
          <button type="button" onClick={() => setInlineToast(null)} className="p-1 rounded-lg hover:bg-black/10 cursor-pointer">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* TOP HEADER SECTION */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 pb-3 border-b border-slate-200 dark:border-slate-800">
        <div className="flex items-center gap-3">
          <div className={`p-3 sm:p-3.5 rounded-2xl shadow-md shrink-0 ${
            isRoyal ? 'bg-[#D4AF37]/20 text-[#D4AF37] border border-[#D4AF37]/40' :
            isLuxury ? 'bg-amber-500/20 text-amber-400 border border-amber-500/40' :
            isDark ? 'bg-cyan-500/20 text-cyan-400 border border-cyan-500/40' :
            'bg-indigo-600 text-white'
          }`}>
            <Clock className="w-6 h-6 sm:w-7 sm:h-7" />
          </div>
          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <h3 className={`text-xl sm:text-2xl md:text-3xl font-black uppercase tracking-tight leading-none ${colors.heading}`}>
                Expiry Sentinel (एक्सपायरी सेंटिनल)
              </h3>
              <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider ${colors.badge}`}>
                Compliance Audit
              </span>
            </div>
            <p className={`text-xs sm:text-sm font-semibold uppercase tracking-wider mt-1 flex items-center gap-1.5 ${colors.description}`}>
              <ShieldCheck className="w-3.5 h-3.5 text-indigo-600 dark:text-cyan-400" />
              <span>Membership Lifecycle Audit & High-Precision Renewal Protocols</span>
            </p>
          </div>
        </div>

        {/* TOP CONTROLS */}
        <div className="flex items-center gap-2 w-full sm:w-auto justify-end flex-wrap">
          {/* QR Scanner Trigger */}
          <button
            type="button"
            onClick={startScanner}
            className={`px-3 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all flex items-center gap-1.5 cursor-pointer shadow-sm ${
              isRoyal ? 'bg-[#D4AF37]/20 text-[#D4AF37] border border-[#D4AF37]/40 hover:bg-[#D4AF37]/30' :
              isLuxury ? 'bg-amber-500/20 text-amber-400 border border-amber-500/40 hover:bg-amber-500/30' :
              isDark ? 'bg-slate-800 text-cyan-400 border border-slate-700 hover:bg-slate-750' :
              'bg-slate-100 text-slate-800 border border-slate-300 hover:bg-slate-200'
            }`}
            title="Scan Member QR Pass"
          >
            <Camera className="w-4 h-4" />
            <span className="hidden sm:inline">Scan Pass</span>
          </button>

          {/* Dormant Member Inactivate Button */}
          {(isMaster || isOwner) && dormantUsersToInactivate.length > 0 && (
            <button
              type="button"
              onClick={handleAutoPurgeDormant}
              className="px-3 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all flex items-center gap-1.5 cursor-pointer bg-rose-500/15 border border-rose-500/40 text-rose-600 dark:text-rose-400 hover:bg-rose-500/25 shadow-sm"
              title="Audits users with plans expired for more than 90 days and marks them as inactive."
            >
              <UserMinus className="w-4 h-4" />
              <span>Inactivate {dormantUsersToInactivate.length} Dormant</span>
            </button>
          )}

          {/* Membership Class Selector */}
          <div className="flex p-1 rounded-xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 w-full sm:w-auto">
            <button 
                type="button"
                onClick={() => { setViewMode('ALL'); setLimitSize(10); }}
                className={`flex-1 sm:flex-none px-3.5 py-2 rounded-lg text-xs font-black uppercase tracking-wider transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                  viewMode === 'ALL' 
                    ? (isRoyal ? 'bg-[#D4AF37] text-[#001033] shadow-sm' : isLuxury ? 'bg-amber-500 text-black shadow-sm' : 'bg-slate-900 text-white dark:bg-white dark:text-slate-950 shadow-sm') 
                    : `${colors.description} hover:text-slate-900 dark:hover:text-white`
                }`}
            >
                <Users className="w-3.5 h-3.5" />
                <span>All Members</span>
            </button>
            <button 
                type="button"
                onClick={() => { setViewMode('PERMANENT'); setLimitSize(10); }}
                className={`flex-1 sm:flex-none px-3.5 py-2 rounded-lg text-xs font-black uppercase tracking-wider transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                  viewMode === 'PERMANENT' 
                    ? 'bg-blue-600 text-white shadow-sm ring-2 ring-blue-400/40' 
                    : 'text-blue-700 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40'
                }`}
            >
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Permanent</span>
            </button>
            <button 
                type="button"
                onClick={() => { setViewMode('TEMPORARY'); setLimitSize(10); }}
                className={`flex-1 sm:flex-none px-3.5 py-2 rounded-lg text-xs font-black uppercase tracking-wider transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                  viewMode === 'TEMPORARY' 
                    ? 'bg-amber-500 text-black shadow-sm ring-2 ring-amber-400/40 font-black' 
                    : 'text-amber-700 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/40'
                }`}
            >
                <Clock className="w-3.5 h-3.5" />
                <span>Temporary</span>
            </button>
          </div>

          {/* Persistent Photo Card Style Selector */}
          <div className="flex p-1 rounded-xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 w-full sm:w-auto">
            <button
              type="button"
              onClick={() => setExpiryCardStyle('STANDARD')}
              className={`flex-1 sm:flex-none px-3 py-2 rounded-lg text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer ${
                expiryCardStyle === 'STANDARD'
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : `${colors.description} hover:text-slate-900 dark:hover:text-white`
              }`}
              title="Standard Row View (Auto-saved)"
            >
              📋 Standard
            </button>
            <button
              type="button"
              onClick={() => setExpiryCardStyle('BIG_PHOTO')}
              className={`flex-1 sm:flex-none px-3 py-2 rounded-lg text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer ${
                expiryCardStyle === 'BIG_PHOTO'
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : `${colors.description} hover:text-slate-900 dark:hover:text-white`
              }`}
              title="Big Photo Card View (Auto-saved)"
            >
              🖼️ Big Photo
            </button>
          </div>
        </div>
      </div>

      {/* STATS HUD - 4 KEY METRICS (Responsive 2x2 on Mobile, 4x1 on Desktop) */}
      <div className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {/* Total Dossiers */}
        <div className={`p-3.5 sm:p-4 rounded-2xl border shadow-sm flex items-center gap-3 transition-all ${colors.cardBorder} ${colors.cardBg}`}>
            <div className={`p-2.5 rounded-xl shrink-0 ${
              isRoyal ? 'bg-[#D4AF37]/20 text-[#D4AF37]' :
              isLuxury ? 'bg-amber-500/20 text-amber-400' :
              isDark ? 'bg-indigo-500/20 text-indigo-400' :
              'bg-indigo-50 text-indigo-600'
            }`}>
                <BookOpen className="w-5 h-5" />
            </div>
            <div className="min-w-0">
                <p className={`text-[10px] font-black uppercase tracking-wider truncate ${colors.label}`}>Total Records</p>
                <p className={`text-xl sm:text-2xl font-black font-mono leading-tight ${colors.subheading}`}>{stats.total}</p>
            </div>
        </div>

        {/* Expired / Overdue */}
        <div className={`p-3.5 sm:p-4 rounded-2xl border shadow-sm flex items-center gap-3 transition-all ${
          stats.expired > 0 ? 'border-rose-500/40 bg-rose-500/5' : `${colors.cardBorder} ${colors.cardBg}`
        }`}>
            <div className="p-2.5 rounded-xl bg-rose-500/15 text-rose-600 dark:text-rose-400 shrink-0">
                <AlertOctagon className="w-5 h-5" />
            </div>
            <div className="min-w-0">
                <p className="text-[10px] font-black uppercase tracking-wider truncate text-rose-600 dark:text-rose-400">Overdue Expired</p>
                <p className="text-xl sm:text-2xl font-black font-mono leading-tight text-rose-600 dark:text-rose-400">{stats.expired}</p>
            </div>
        </div>

        {/* Urgent (1-3 Days) */}
        <div className={`p-3.5 sm:p-4 rounded-2xl border shadow-sm flex items-center gap-3 transition-all ${
          stats.urgent > 0 ? 'border-amber-500/40 bg-amber-500/5' : `${colors.cardBorder} ${colors.cardBg}`
        }`}>
            <div className="p-2.5 rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400 shrink-0">
                <AlertTriangle className="w-5 h-5" />
            </div>
            <div className="min-w-0">
                <p className="text-[10px] font-black uppercase tracking-wider truncate text-amber-600 dark:text-amber-400">Critical (&le; 3 Days)</p>
                <p className="text-xl sm:text-2xl font-black font-mono leading-tight text-amber-600 dark:text-amber-400">{stats.urgent}</p>
            </div>
        </div>

        {/* Active & Protected */}
        <div className={`p-3.5 sm:p-4 rounded-2xl border shadow-sm flex items-center gap-3 transition-all ${colors.cardBorder} ${colors.cardBg}`}>
            <div className="p-2.5 rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 shrink-0">
                <CheckCircle className="w-5 h-5" />
            </div>
            <div className="min-w-0">
                <p className="text-[10px] font-black uppercase tracking-wider truncate text-emerald-600 dark:text-emerald-400">Active Protected</p>
                <p className="text-xl sm:text-2xl font-black font-mono leading-tight text-emerald-600 dark:text-emerald-400">{stats.active}</p>
            </div>
        </div>
      </div>

      {/* FILTER CONTROLS & TIMELINE ROW */}
      <Card theme={theme} className={`p-3.5 sm:p-4 rounded-2xl border ${colors.cardBorder} ${colors.cardBg} space-y-3`}>
        <div className="flex flex-col lg:flex-row gap-3 items-stretch lg:items-center justify-between">
          
          {/* SEARCH INPUT */}
          <div className="relative flex-1 min-w-0">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input 
              type="text" 
              placeholder="Search by Member Name, Phone, Username, or Seat..." 
              className={`w-full pl-10 pr-10 py-2.5 rounded-xl font-bold text-xs sm:text-sm outline-none transition-all ${colors.inputBg}`} 
              value={search} 
              onChange={e => { setSearch(e.target.value); setLimitSize(10); }} 
            />
            {search && (
              <button 
                type="button" 
                onClick={() => setSearch('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 dark:hover:text-white"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* SELECT DROPDOWNS */}
          <div className="grid grid-cols-3 sm:flex items-center gap-2">
            
            {/* Manager Filter */}
            <div className="relative flex-1 sm:w-36">
              <select 
                value={managerFilter}
                onChange={(e) => { setManagerFilter(e.target.value); setLimitSize(10); }}
                className={`w-full px-2.5 py-2 rounded-xl text-xs font-bold outline-none transition-all appearance-none cursor-pointer ${colors.inputBg}`}
              >
                <option value="ALL" className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white">All Managers</option>
                <option value={currentUser.id} className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white">My Registrations</option>
                {managers.filter(m => m.id !== currentUser.id).map(m => (
                    <option key={m.id} value={m.id} className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white">{m.name}</option>
                ))}
              </select>
              <Filter className="absolute right-2 top-1/2 -translate-y-1/2 w-3 h-3 text-slate-400 pointer-events-none" />
            </div>

            {/* Month Filter */}
            <div className="relative flex-1 sm:w-32">
              <select 
                value={monthFilter}
                onChange={(e) => { setMonthFilter(e.target.value); setLimitSize(10); }}
                className={`w-full px-2.5 py-2 rounded-xl text-xs font-bold outline-none transition-all appearance-none cursor-pointer ${colors.inputBg}`}
              >
                <option value="ALL" className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white">All Months</option>
                {availableMonths.map(m => {
                    const [year, month] = m.split('-').map(Number);
                    const date = new Date(year, month);
                    return (
                        <option key={m} value={m} className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white">
                            {date.toLocaleString('default', { month: 'short', year: 'numeric' })}
                        </option>
                    );
                })}
              </select>
              <Calendar className="absolute right-2 top-1/2 -translate-y-1/2 w-3 h-3 text-slate-400 pointer-events-none" />
            </div>

            {/* Cabin Filter */}
            <div className="relative flex-1 sm:w-28">
              <select 
                value={cabinFilter}
                onChange={(e) => { setCabinFilter(e.target.value); setLimitSize(10); }}
                className={`w-full px-2.5 py-2 rounded-xl text-xs font-bold outline-none transition-all appearance-none cursor-pointer ${colors.inputBg}`}
              >
                <option value="ALL" className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white">All Cabins</option>
                {availableCabins.map(cabinId => (
                    <option key={cabinId} value={cabinId} className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white">
                        Cabin {cabinId}
                    </option>
                ))}
              </select>
              <Armchair className="absolute right-2 top-1/2 -translate-y-1/2 w-3 h-3 text-slate-400 pointer-events-none" />
            </div>

            {/* Sort Toggle */}
            <button
              type="button"
              onClick={() => {
                setSortConfig(prev => ({
                  ...prev,
                  order: prev.order === 'asc' ? 'desc' : 'asc'
                }));
              }}
              className={`p-2 rounded-xl border text-xs font-bold flex items-center justify-center gap-1 cursor-pointer transition-all ${
                isDark || isRoyal || isLuxury ? 'bg-slate-800 border-slate-700 text-slate-200' : 'bg-slate-100 border-slate-300 text-slate-800'
              }`}
              title={`Sort ${sortConfig.order === 'asc' ? 'Ascending' : 'Descending'}`}
            >
              <ArrowUpDown className="w-3.5 h-3.5" />
            </button>

            {/* Export CSV & Direct Print */}
            <div className="flex items-center gap-1.5">
              <button 
                type="button"
                onClick={handlePrint}
                className="min-h-[40px] px-3 py-2 rounded-xl border bg-blue-500/10 border-blue-500/30 text-blue-600 dark:text-blue-400 hover:bg-blue-500/20 transition-all cursor-pointer flex items-center gap-1.5 text-xs font-black font-mono shadow-xs"
                title="Direct Print Official Expiry Audit Report with Student Photos (फोटो सहित रिपोर्ट प्रिंट करें)"
              >
                <Printer className="w-4 h-4" />
                <span>Direct Print</span>
              </button>

              <button 
                type="button"
                onClick={handleExport}
                className="min-h-[40px] p-2.5 rounded-xl border bg-emerald-500/10 border-emerald-500/30 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/20 transition-all cursor-pointer"
                title="Export CSV Spreadsheet"
              >
                <FileSpreadsheet className="w-4 h-4" />
              </button>
            </div>

          </div>

        </div>

        {/* HORIZON PILLS & QUICK EXPIRED FILTERS */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pt-1 flex-wrap">
          <span className={`text-[10px] font-black uppercase tracking-wider mr-1 shrink-0 ${colors.label}`}>Horizon:</span>
          {[
            { id: 'TODAY', label: '🔥 Today Expiring' },
            { id: '3DAYS', label: '⚡ 3 Days Expired' },
            { id: '7DAYS', label: '⚡ 7 Days Expired' },
            { id: '10DAYS', label: '⚡ 10 Days Expired' },
            { id: '4DAYS', label: '🟠 < 4 Days' },
            { id: 'WEEK', label: '🟡 < 7 Days' },
            { id: 'MONTH', label: '🔵 < 30 Days' },
            { id: 'FUTURE', label: '🟣 Future' },
            { id: 'CUSTOM', label: '📅 Date Range' },
            { id: 'ALL', label: 'All Horizons' }
          ].map(f => (
            <button 
              key={f.id} 
              type="button"
              onClick={() => { setTimeFilter(f.id as any); setLimitSize(10); }} 
              className={`whitespace-nowrap px-3 py-1.5 rounded-xl text-xs font-black uppercase tracking-wider transition-all border cursor-pointer ${
                timeFilter === f.id 
                  ? (isRoyal ? 'bg-[#D4AF37] text-[#001033] border-[#D4AF37]' : isLuxury ? 'bg-amber-500 text-black border-amber-500' : 'bg-indigo-600 text-white border-indigo-600 shadow-sm') 
                  : (isDark || isRoyal || isLuxury ? 'bg-slate-800/80 border-slate-700 text-slate-300 hover:bg-slate-700' : 'bg-slate-100 border-slate-200 text-slate-700 hover:bg-slate-200')
              }`}
            >
              {f.label}
            </button>
          ))}

          {(managerFilter !== 'ALL' || monthFilter !== 'ALL' || cabinFilter !== 'ALL' || search || timeFilter !== 'TODAY' || fromDate || toDate) && (
            <button
              type="button"
              onClick={() => {
                setManagerFilter('ALL');
                setMonthFilter('ALL');
                setCabinFilter('ALL');
                setSearch('');
                setTimeFilter('TODAY');
                setFromDate('');
                setToDate('');
              }}
              className="text-[10px] font-black uppercase text-indigo-600 dark:text-cyan-400 hover:underline ml-auto shrink-0 pl-2 cursor-pointer"
            >
              Reset to Today
            </button>
          )}
        </div>

        {/* DATE RANGE FILTER INPUT BOX */}
        {(timeFilter === 'CUSTOM' || fromDate || toDate) && (
          <div className="flex flex-wrap items-center gap-2.5 pt-2.5 border-t border-slate-200/60 dark:border-slate-800 animate-in fade-in duration-200">
            <span className="text-[10px] font-black uppercase tracking-wider text-indigo-600 dark:text-cyan-400 flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5" />
              <span>Expiry Date Range (तारीख सीमा में एक्सपायरी फ़िल्टर):</span>
            </span>
            <div className="flex items-center gap-1.5 flex-wrap">
              <input
                type="date"
                value={fromDate}
                onChange={e => { setFromDate(e.target.value); setTimeFilter('CUSTOM'); setLimitSize(10); }}
                className={`px-2.5 py-1.5 rounded-xl border text-xs font-mono font-bold outline-none cursor-pointer ${colors.inputBg}`}
                title="तारीख से (From Date)"
              />
              <span className="text-slate-400 font-bold">➔</span>
              <input
                type="date"
                value={toDate}
                onChange={e => { setToDate(e.target.value); setTimeFilter('CUSTOM'); setLimitSize(10); }}
                className={`px-2.5 py-1.5 rounded-xl border text-xs font-mono font-bold outline-none cursor-pointer ${colors.inputBg}`}
                title="तारीख तक (To Date)"
              />
              {(fromDate || toDate) && (
                <button
                  type="button"
                  onClick={() => { setFromDate(''); setToDate(''); setTimeFilter('ALL'); }}
                  className="px-2.5 py-1.5 rounded-xl bg-slate-200 dark:bg-slate-700 hover:bg-rose-500 hover:text-white text-[10px] font-black uppercase transition-all cursor-pointer flex items-center gap-1"
                >
                  <X className="w-3 h-3" />
                  <span>Clear Range</span>
                </button>
              )}
            </div>
          </div>
        )}

        {/* OUTREACH ANTI-DUPLICATE TRACKER & TEMPLATE BAR */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 pt-2.5 border-t border-slate-200/60 dark:border-slate-800">
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar flex-wrap">
            <span className={`text-[10px] font-black uppercase tracking-wider mr-1 shrink-0 ${colors.label}`}>
              Outreach Status:
            </span>
            {([
              { id: 'ALL', label: `All (${outreachStats.total})` },
              { id: 'PENDING_MSG', label: `Pending Msg (${outreachStats.pendingMsg})` },
              { id: 'MESSAGED', label: `Messaged ✓ (${outreachStats.messaged})` },
              { id: 'CALLED', label: `Called (${outreachStats.called})` }
            ] as const).map(f => (
              <button
                key={f.id}
                type="button"
                onClick={() => { setOutreachFilter(f.id); setLimitSize(10); }}
                className={`whitespace-nowrap shrink-0 px-3 py-1.5 rounded-xl text-xs font-black uppercase tracking-wider border transition-all cursor-pointer tabular-nums ${
                  outreachFilter === f.id
                    ? (f.id === 'MESSAGED'
                        ? 'bg-emerald-600 text-white border-emerald-500 shadow-sm'
                        : f.id === 'PENDING_MSG'
                          ? 'bg-rose-600 text-white border-rose-500 shadow-sm'
                          : 'bg-slate-900 text-white dark:bg-white dark:text-slate-950 border-transparent shadow-sm')
                    : (isDark || isRoyal || isLuxury ? 'bg-slate-800/80 border-slate-700 text-slate-300 hover:bg-slate-700' : 'bg-slate-100 border-slate-200 text-slate-700 hover:bg-slate-200')
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <select
              value={selectedTemplateId}
              onChange={e => setSelectedTemplateId(e.target.value as OutreachTemplateId)}
              className={`px-2.5 py-1.5 rounded-xl text-xs font-bold outline-none cursor-pointer ${colors.inputBg}`}
              title="Default WhatsApp Message Template"
            >
              <option value="EXPIRY_POLITE">Template: Polite Renewal</option>
              <option value="EXPIRY_URGENT_HOLD">Template: Urgent Hold Warning</option>
              <option value="RENEWAL_OFFER">Template: Renewal + UPI Link</option>
              <option value="DUES_REMINDER">Template: Dues Settlement</option>
            </select>

            <button
              type="button"
              onClick={() => setShowSentLogPanel(prev => !prev)}
              className={`whitespace-nowrap shrink-0 px-3 py-1.5 rounded-xl text-xs font-black uppercase tracking-wider border flex items-center gap-1.5 transition-all cursor-pointer tabular-nums ${
                showSentLogPanel
                  ? 'bg-emerald-600 text-white border-emerald-500 shadow-sm'
                  : 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30 hover:bg-emerald-500/20'
              }`}
            >
              <History className="w-3.5 h-3.5" />
              <span>Sent Log ({sentOutreachRecords.length})</span>
            </button>
          </div>
        </div>
      </Card>

      {/* DEDICATED SENT MESSAGES LOG PANEL (TAKI BAAR BAAR MSG NA JAYE) */}
      {showSentLogPanel && (
        <Card theme={theme} className={`p-4 rounded-2xl border-2 border-emerald-500/40 ${colors.cardBg} space-y-3 animate-in fade-in duration-200`}>
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div>
              <h4 className={`text-sm font-black uppercase tracking-tight flex items-center gap-2 ${colors.heading}`}>
                <CheckCircle className="w-4 h-4 text-emerald-500" />
                <span>Already Messaged Expired Members Log ({sentOutreachRecords.length})</span>
              </h4>
              <p className={`text-xs font-medium mt-0.5 ${colors.description}`}>
                Yahan woh sabhi members dikhte hain jinhe expiry / renewal WhatsApp message bheja ja chuka hai — taaki duplicate message na jaye.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowSentLogPanel(false)}
              className="px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-black uppercase cursor-pointer hover:bg-black/5 dark:hover:bg-white/10"
            >
              Close Log
            </button>
          </div>

          {sentOutreachRecords.length === 0 ? (
            <div className="py-8 text-center text-xs font-bold opacity-60">
              Abhi tak kisi bhi expired member ko WhatsApp message dispatch log nahi hua hai.
            </div>
          ) : (
            <div className="overflow-x-auto max-h-64 rounded-xl border border-slate-200 dark:border-slate-800">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="bg-slate-100 dark:bg-slate-800/80 text-[10px] font-black uppercase text-slate-500 dark:text-slate-300">
                  <tr>
                    <th className="py-2.5 px-3">Member</th>
                    <th className="py-2.5 px-3">Seat</th>
                    <th className="py-2.5 px-3">Messages</th>
                    <th className="py-2.5 px-3">Last Sent Time</th>
                    <th className="py-2.5 px-3">Template / By</th>
                    <th className="py-2.5 px-3 text-right">Reset</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {sentOutreachRecords.slice(0, 50).map(rec => (
                    <tr key={rec.bookingId} className="hover:bg-black/5 dark:hover:bg-white/5">
                      <td className="py-2 px-3 font-bold">
                        <span className="block">{rec.memberName || 'Member'}</span>
                        <span className="text-[10px] font-mono opacity-60">{rec.phone || '—'}</span>
                      </td>
                      <td className="py-2 px-3 font-mono font-bold text-indigo-600 dark:text-cyan-400">
                        {rec.seatLabel ? `#${rec.seatLabel}` : '—'}
                      </td>
                      <td className="py-2 px-3">
                        <span className="px-2 py-0.5 rounded-lg bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-black font-mono text-[10px] tabular-nums">
                          ✓ Sent {rec.msgCount || 1}x
                        </span>
                      </td>
                      <td className="py-2 px-3 font-mono text-[11px] tabular-nums">
                        {rec.lastMsgAt ? formatIST(rec.lastMsgAt) : 'Earlier'}
                      </td>
                      <td className="py-2 px-3 text-[11px]">
                        <span className="font-bold">{rec.lastTemplateId || 'DEFAULT'}</span>
                        {rec.updatedBy && <span className="block text-[10px] opacity-60">by {rec.updatedBy}</span>}
                      </td>
                      <td className="py-2 px-3 text-right">
                        <button
                          type="button"
                          onClick={() => setOutreachMap(resetOutreachRecord(rec.bookingId))}
                          className="px-2 py-1 rounded-lg bg-rose-500/10 text-rose-600 dark:text-rose-400 hover:bg-rose-500/20 text-[10px] font-black uppercase cursor-pointer"
                          title="Reset sent counter"
                        >
                          Clear
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {/* MEMBER REGISTRY LIST */}
      <div className={expiryCardStyle === 'BIG_PHOTO' ? 'grid grid-cols-1 lg:grid-cols-2 gap-3.5' : 'space-y-3'}>
        {displayedData.slice(0, limitSize).length > 0 ? (
          displayedData.slice(0, limitSize).map(({ booking, user, seat, historicalSeatDisplay, fullUserHistory, totalHistoryCount, approver }) => {
            const log = outreachMap[booking.id];
            const msgCount = Number(log?.msgCount || 0);
            const callCount = Number(log?.callCount || 0);
            const isAlreadyMessaged = msgCount > 0;
            const seatLabelStr = seat ? formatCleanSeatNumber(seat.seatNumber, seats) : 'General';
            const todayStr = MockDb.getISTDate().split('T')[0];
            const startStr = String(booking.startDate || '').split('T')[0];
            const now = new Date(MockDb.getISTDate());
            const start = new Date(booking.startDate);
            const end = new Date(booking.endDate);
            
            const isFuture = booking.status === 'COMING_SOON' || (Boolean(startStr) && startStr > todayStr);
            const isExpired = !isFuture && (end < now || booking.status === 'EXPIRED');
            const diffDays = Math.ceil((end.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
            const startDiffDays = Math.ceil((start.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
            const isExpanded = activeAuditId === booking.id;
            const isTempMember = (booking.memberstypetp === 'TEMPORARY') || 
                                 (booking.bookingType === 'TEMPORARY') || 
                                 Boolean(user?.isTemporary) || 
                                 (user?.memberstypetp === 'TEMPORARY');

            return (
              <div key={booking.id} className={`transition-all duration-300 ${isExpanded ? 'col-span-full' : ''}`}>
                {!isExpanded ? (
                  /* COMPACT OR BIG PHOTO CARD */
                  <div 
                    onClick={() => setActiveAuditId(booking.id)}
                    className={`group cursor-pointer rounded-2xl border-2 p-3.5 sm:p-4 transition-all shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3.5 h-full ${
                      isTempMember
                        ? 'border-amber-400/80 bg-amber-50/20 dark:bg-amber-950/20 hover:border-amber-500'
                        : isFuture
                        ? 'border-purple-500/40 bg-purple-500/5 hover:border-purple-500'
                        : isExpired 
                        ? 'border-blue-400/70 bg-blue-50/15 dark:bg-blue-950/20 hover:border-blue-500' 
                        : diffDays <= 3 
                        ? 'border-amber-500/40 bg-amber-500/5 hover:border-amber-500' 
                        : `${colors.cardBorder} ${colors.cardBg} hover:border-indigo-500/60`
                    }`}
                  >
                    {/* Left: Avatar & Information with Student Photo */}
                    <div className="flex items-center gap-3.5 min-w-0 flex-1">
                      {user?.photoUrl ? (
                        <div 
                          onClick={(e) => {
                            e.stopPropagation();
                            openStudentPhotoLightbox({
                              photoUrl: user.photoUrl!,
                              studentName: user.name || 'Member',
                              seatNumber: seat?.seatNumber,
                              cabinId: seat?.cabinId,
                              studentPhone: user.phone,
                              expiryDate: booking.endDate,
                              user,
                              booking
                            });
                          }}
                          className="relative group/photo shrink-0 cursor-pointer"
                          title="बड़ा फोटो देखें (Click to zoom student photo)"
                        >
                          <img
                            src={convertGoogleDriveUrlToDirect(user.photoUrl)}
                            alt={user.name || 'Member'}
                            className={`${
                              expiryCardStyle === 'BIG_PHOTO'
                                ? 'w-20 h-26 sm:w-24 sm:h-32 rounded-2xl'
                                : 'w-14 h-18 rounded-xl'
                            } object-cover border-2 border-indigo-400/50 shadow-md group-hover/photo:scale-105 transition-transform`}
                            loading="lazy"
                          />
                          <div className="absolute inset-0 bg-black/25 opacity-0 group-hover/photo:opacity-100 rounded-xl transition-opacity flex items-center justify-center">
                            <Eye className="w-4 h-4 text-white drop-shadow" />
                          </div>
                        </div>
                      ) : (
                        <div className={`${
                          expiryCardStyle === 'BIG_PHOTO'
                            ? 'w-20 h-26 sm:w-24 sm:h-32 rounded-2xl text-xl'
                            : 'w-14 h-18 rounded-xl text-base'
                        } flex items-center justify-center font-black text-white shrink-0 shadow-md ${
                          isTempMember ? 'bg-amber-500 text-slate-950' : isFuture ? 'bg-purple-600' : isExpired ? 'bg-blue-600' : diffDays <= 3 ? 'bg-amber-600' : 'bg-indigo-600'
                        }`}>
                          {String(user?.name || '?').charAt(0).toUpperCase()}
                        </div>
                      )}

                      <div className="space-y-1 min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h4 className={`text-sm sm:text-base font-black uppercase tracking-tight truncate ${colors.heading}`}>
                            {user?.name || 'Unknown Member'}
                          </h4>
                          {/* Permanent vs Temporary Distinct Badge */}
                          <span className={`px-2 py-0.5 rounded-md font-black font-mono text-[9px] uppercase tracking-wider shadow-xs flex items-center gap-1 border ${
                            isTempMember
                              ? 'bg-amber-500 text-slate-950 border-amber-600'
                              : 'bg-blue-600 text-white border-blue-500'
                          }`}>
                            <span>{isTempMember ? '⏳' : '💺'}</span>
                            <span>{isTempMember ? 'TEMPORARY' : 'PERMANENT'}</span>
                          </span>
                          <span className={`px-2 py-0.5 rounded-md text-[9px] font-black uppercase tracking-wider font-mono ${
                            isFuture
                              ? 'bg-purple-500/20 text-purple-700 dark:text-purple-300 border border-purple-500/30'
                              : isExpired 
                              ? 'bg-rose-500/20 text-rose-700 dark:text-rose-300 border border-rose-500/30' 
                              : diffDays <= 3 
                              ? 'bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-500/30' 
                              : 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30'
                          }`}>
                            {isFuture ? 'FUTURE BOOKING' : isExpired ? 'EXPIRED' : diffDays <= 3 ? 'URGENT' : 'ACTIVE'}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[10px] sm:text-xs font-bold uppercase tracking-wider">
                          <span className={`flex items-center gap-1 ${colors.description}`}>
                            <Smartphone className="w-3 h-3 text-slate-400" /> 
                            {user?.phone || 'No Phone'}
                          </span>
                          <span className="text-slate-300 dark:text-slate-700">•</span>
                          <span className={`font-mono ${colors.label}`}>
                            {String(user?.username || 'GUEST').toUpperCase()}
                          </span>
                          <span className="text-slate-300 dark:text-slate-700">•</span>
                          <span className="flex items-center gap-1 text-indigo-600 dark:text-cyan-400 font-black">
                            <Armchair className="w-3 h-3" /> 
                            {seat ? `Cabin ${seat?.cabinId} - Seat ${seat.seatNumber}` : (historicalSeatDisplay ? `${historicalSeatDisplay} (Hist)` : 'ROAMING')}
                          </span>
                          {totalHistoryCount > 1 && (
                            <span className="bg-indigo-50 text-indigo-700 dark:bg-indigo-950/40 dark:text-indigo-300 px-1.5 py-0.2 rounded text-[8px] font-black">
                              +{totalHistoryCount - 1} PREV
                            </span>
                          )}
                          {isAlreadyMessaged ? (
                            <span className="px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 text-[9px] font-black font-mono normal-case tabular-nums">
                              ✓ Messaged {msgCount}x{log?.lastMsgAt ? ` · ${formatIST(log.lastMsgAt, { dateOnly: false })}` : ''}
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-md bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20 text-[9px] font-black font-mono normal-case">
                              Msg Pending
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Right: Countdown & Quick Action Buttons */}
                    <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0 pt-2 sm:pt-0 border-t sm:border-t-0 border-slate-200/60 dark:border-slate-800">
                      <div className="text-left sm:text-right">
                        <p className={`text-[9px] font-black uppercase tracking-wider ${colors.label}`}>Timeline</p>
                        <p className={`text-xs sm:text-sm font-black uppercase font-mono tabular-nums ${
                          isFuture ? 'text-purple-600 dark:text-purple-400' : isExpired ? 'text-rose-600 dark:text-rose-400' : diffDays <= 3 ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-600 dark:text-emerald-400'
                        }`}>
                          {isFuture 
                            ? (startDiffDays <= 0 ? 'Starts Today' : `Starts in ${startDiffDays}d`) 
                            : isExpired 
                            ? `${Math.abs(diffDays)}d Overdue` 
                            : diffDays === 0 
                            ? 'Today' 
                            : `${diffDays}d Left`}
                        </p>
                      </div>

                      <div className="flex items-center gap-1.5" onClick={e => e.stopPropagation()}>
                        <button 
                          type="button"
                          onClick={() => setActiveAuditId(booking.id)}
                          className={`p-2 rounded-xl border text-xs font-bold flex items-center justify-center cursor-pointer transition-all ${
                            isDark || isRoyal || isLuxury ? 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700' : 'bg-slate-100 border-slate-200 text-slate-800 hover:bg-slate-200'
                          }`}
                          title="View Full Dossier"
                        >
                          <Eye className="w-4 h-4" />
                        </button>

                        <button 
                          type="button"
                          onClick={() => handleCallMemberLog(user, booking, seatLabelStr)}
                          className={`px-2.5 py-2 rounded-xl border text-xs font-bold flex items-center justify-center gap-1 cursor-pointer transition-all ${
                            callCount > 0
                              ? 'bg-blue-600/15 border-blue-500/40 text-blue-600 dark:text-blue-300'
                              : (isDark || isRoyal || isLuxury ? 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700' : 'bg-slate-100 border-slate-200 text-slate-800 hover:bg-slate-200')
                          }`}
                          title={callCount > 0 ? `Called ${callCount}x — Tap to call again` : 'Call Member'}
                        >
                          <Phone className="w-4 h-4" />
                          {callCount > 0 && <span className="text-[10px] font-mono font-black tabular-nums">{callCount}</span>}
                        </button>

                        <button 
                          type="button"
                          onClick={() => handleWhatsAppDispatch(user!, booking)}
                          className={`px-2.5 py-2 rounded-xl font-black text-xs flex items-center justify-center gap-1 cursor-pointer shadow-sm transition-all whitespace-nowrap ${
                            isAlreadyMessaged
                              ? 'bg-emerald-600/20 border border-emerald-500/50 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-600/30'
                              : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                          }`}
                          title={isAlreadyMessaged ? `Already Messaged ${msgCount}x — Tap to preview or resend` : 'Send Hinglish WhatsApp Alert'}
                        >
                          <MessageCircle className="w-4 h-4 shrink-0" />
                          {isAlreadyMessaged && <span className="text-[10px] font-mono tabular-nums">✓ {msgCount}</span>}
                        </button>
                      </div>
                    </div>

                  </div>
                ) : (
                  /* EXPANDED FULL DOSSIER */
                  <Card 
                    theme={theme} 
                    className={`w-full rounded-2xl sm:rounded-3xl p-0 border-2 border-indigo-500 shadow-2xl animate-in zoom-in-95 fade-in duration-300 relative overflow-hidden ${colors.cardBg}`}
                  >
                    {/* DOSSIER HEADER */}
                    <div className="relative bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 text-white p-4 sm:p-6 overflow-hidden">
                      <div className="absolute top-0 right-0 p-6 opacity-10 pointer-events-none">
                        <ShieldCheck className="w-32 h-32" />
                      </div>
                      
                      <button 
                        type="button"
                        onClick={() => setActiveAuditId(null)} 
                        className="absolute top-4 right-4 p-2 bg-white/10 hover:bg-white/20 rounded-full text-white transition-all backdrop-blur-md z-20 cursor-pointer"
                        title="Close Dossier"
                      >
                        <X className="w-5 h-5" />
                      </button>

                      <div className="flex items-center gap-4 z-10 relative">
                        {user?.photoUrl ? (
                          <div 
                            onClick={() => openStudentPhotoLightbox({
                              photoUrl: user.photoUrl!,
                              studentName: user.name || 'Member',
                              seatNumber: seat?.seatNumber,
                              cabinId: seat?.cabinId,
                              studentPhone: user.phone
                            })}
                            className="relative group/dossierPhoto cursor-pointer shrink-0"
                            title="Click to zoom student photo"
                          >
                            <img
                              src={convertGoogleDriveUrlToDirect(user.photoUrl)}
                              alt={user.name || 'Member'}
                              className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl object-cover border-2 border-white/70 shadow-xl group-hover/dossierPhoto:scale-105 transition-transform"
                            />
                            <div className="absolute inset-0 bg-black/25 opacity-0 group-hover/dossierPhoto:opacity-100 rounded-2xl transition-opacity flex items-center justify-center">
                              <Eye className="w-5 h-5 text-white drop-shadow" />
                            </div>
                          </div>
                        ) : (
                          <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-indigo-600 border-2 border-indigo-400/40 shadow-lg flex items-center justify-center text-2xl sm:text-3xl font-black text-white shrink-0">
                            {String(user?.name || '?').charAt(0).toUpperCase()}
                          </div>
                        )}
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 mb-1 flex-wrap">
                            <span className={`px-2 py-0.5 rounded-md font-black font-mono text-[9px] uppercase tracking-wider shadow-xs flex items-center gap-1 border ${
                              isTempMember
                                ? 'bg-amber-500 text-slate-950 border-amber-600'
                                : 'bg-blue-600 text-white border-blue-400'
                            }`}>
                              <span>{isTempMember ? '⏳' : '💺'}</span>
                              <span>{isTempMember ? 'TEMPORARY MEMBER' : 'PERMANENT MEMBER'}</span>
                            </span>
                            <span className={`px-2 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wider ${
                              isFuture 
                                ? 'bg-purple-500/30 text-purple-300 border border-purple-400/40'
                                : isExpired 
                                ? 'bg-rose-500/30 text-rose-300 border border-rose-400/40' 
                                : 'bg-emerald-500/30 text-emerald-300 border border-emerald-400/40'
                            }`}>
                              {isFuture ? 'FUTURE / ADVANCE BOOKING (आगामी बुकिंग)' : isExpired ? 'MEMBERSHIP EXPIRED' : 'ACTIVE ALLOCATION'}
                            </span>
                            <span className="text-[10px] font-black uppercase font-mono tracking-wider text-white/80 bg-white/10 px-2 py-0.5 rounded">
                              ID: {user?.username || 'N/A'}
                            </span>
                          </div>
                          <h2 className="text-xl sm:text-2xl font-black uppercase tracking-tight text-white leading-tight">
                            {user?.name}
                          </h2>
                        </div>
                      </div>
                    </div>

                    {/* DOSSIER 3-COLUMN METRICS GRID */}
                    <div className="p-4 sm:p-6 grid grid-cols-1 lg:grid-cols-3 gap-4 sm:gap-6">
                      
                      {/* COLUMN 1: IDENTITY MATRIX */}
                      <div className="space-y-2">
                        <h5 className={`text-xs font-black uppercase tracking-wider flex items-center gap-1.5 ${colors.heading}`}>
                          <UserIcon className="w-4 h-4 text-indigo-500" /> 
                          <span>Identity Matrix</span>
                        </h5>
                        
                        <div className={`p-4 rounded-2xl space-y-3.5 ${colors.subCardBg}`}>
                          
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-3">
                              <div className="p-2 rounded-xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 shrink-0">
                                <Smartphone className="w-4 h-4" />
                              </div>
                              <div>
                                <p className={`text-[9px] font-black uppercase tracking-wider ${colors.label}`}>Contact Phone</p>
                                <p className={`text-xs sm:text-sm font-bold font-mono ${colors.subheading}`}>{user?.phone || 'N/A'}</p>
                              </div>
                            </div>
                            {user?.phone && (
                              <button 
                                type="button"
                                onClick={() => handleCopy(user.phone, `phone-${user.id}`)}
                                className="p-1.5 rounded-lg text-slate-400 hover:text-indigo-600 transition-colors"
                                title="Copy Phone"
                              >
                                {copiedId === `phone-${user.id}` ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                              </button>
                            )}
                          </div>

                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-3">
                              <div className="p-2 rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400 shrink-0">
                                <Key className="w-4 h-4" />
                              </div>
                              <div>
                                <p className={`text-[9px] font-black uppercase tracking-wider ${colors.label}`}>Security PIN</p>
                                <p className={`text-xs sm:text-sm font-black tracking-wider font-mono ${colors.subheading}`}>{user?.pin || '••••'}</p>
                              </div>
                            </div>
                            {user?.pin && (
                              <button 
                                type="button"
                                onClick={() => handleCopy(user.pin, `pin-${user.id}`)}
                                className="p-1.5 rounded-lg text-slate-400 hover:text-indigo-600 transition-colors"
                                title="Copy PIN"
                              >
                                {copiedId === `pin-${user.id}` ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                              </button>
                            )}
                          </div>

                          <div className="flex items-center gap-3">
                            <div className="p-2 rounded-xl bg-purple-500/10 text-purple-600 dark:text-purple-400 shrink-0">
                              <UserCog className="w-4 h-4" />
                            </div>
                            <div>
                              <p className={`text-[9px] font-black uppercase tracking-wider ${colors.label}`}>Branch Node</p>
                              <p className={`text-xs font-bold uppercase ${colors.subheading}`}>{user?.parentIdname || 'ROOT SYSTEM'}</p>
                            </div>
                          </div>

                        </div>
                      </div>

                      {/* COLUMN 2: REGISTRY & FINANCIALS */}
                      <div className="space-y-2">
                        <h5 className={`text-xs font-black uppercase tracking-wider flex items-center gap-1.5 ${colors.heading}`}>
                          <CreditCard className="w-4 h-4 text-emerald-500" /> 
                          <span>Financial Ledger</span>
                        </h5>
                        
                        <div className={`p-4 rounded-2xl space-y-3.5 ${colors.subCardBg}`}>
                          
                          <div className="flex justify-between items-center pb-2 border-b border-slate-200 dark:border-slate-800">
                            <div>
                              <p className={`text-[9px] font-black uppercase tracking-wider ${colors.label}`}>Plan Value</p>
                              <p className="text-xl font-black text-emerald-600 dark:text-emerald-400 font-mono leading-none mt-1">
                                ₹{booking.amount}
                              </p>
                            </div>
                            <span className="px-2 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border border-indigo-500/30">
                              {booking.paymentMode || 'CASH'}
                            </span>
                          </div>

                          <div className="grid grid-cols-2 gap-3">
                            <div>
                              <p className={`text-[9px] font-black uppercase tracking-wider ${colors.label}`}>Receipt No</p>
                              <div className="flex items-center gap-1.5 mt-0.5">
                                <button
                                  type="button"
                                  onClick={() => setSelectedReceiptBooking(booking)}
                                  className={`text-xs font-bold font-mono px-2 py-0.5 rounded border inline-flex items-center gap-1 hover:border-indigo-500 transition-colors cursor-pointer ${
                                    isDark || isRoyal || isLuxury ? 'bg-slate-900 border-slate-700 text-cyan-300' : 'bg-white border-slate-200 text-indigo-700'
                                  }`}
                                  title="View full official receipt"
                                >
                                  <span>#{booking.receiptNo || 'N/A'}</span>
                                  <Eye className="w-3 h-3 opacity-70" />
                                </button>
                              </div>
                            </div>
                            <div>
                              <p className={`text-[9px] font-black uppercase tracking-wider ${colors.label}`}>Receipt Book</p>
                              <p className={`text-xs font-bold uppercase truncate mt-0.5 ${colors.subheading}`}>
                                {booking.receiptBookName || 'Standard'}
                              </p>
                            </div>
                          </div>

                          <div className="pt-2 border-t border-slate-200 dark:border-slate-800">
                            <p className={`text-[9px] font-black uppercase tracking-wider ${colors.label}`}>Authorized By</p>
                            <p className={`text-xs font-bold uppercase mt-0.5 ${colors.subheading}`}>{approver}</p>
                          </div>

                        </div>
                      </div>

                      {/* COLUMN 3: TIMELINE & NODE */}
                      <div className="space-y-2">
                        <h5 className={`text-xs font-black uppercase tracking-wider flex items-center gap-1.5 ${colors.heading}`}>
                          <History className="w-4 h-4 text-cyan-500" /> 
                          <span>Hardware & Timeline</span>
                        </h5>
                        
                        <div className={`p-4 rounded-2xl space-y-3.5 ${colors.subCardBg}`}>
                          
                          <div className="flex items-center justify-between pb-2 border-b border-slate-200 dark:border-slate-800">
                            <div>
                              <p className={`text-[9px] font-black uppercase tracking-wider ${colors.label}`}>Assigned Node</p>
                              <p className="text-xs sm:text-sm font-black text-indigo-600 dark:text-cyan-400 mt-0.5 leading-tight">
                                {seat ? `Cabin ${seat?.cabinId} - Seat ${seat.seatNumber}` : (historicalSeatDisplay ? `${historicalSeatDisplay}` : 'ROAMING')}
                              </p>
                            </div>
                            <div className="text-right">
                              <p className={`text-[9px] font-black uppercase tracking-wider ${colors.label}`}>Cabin</p>
                              <p className={`text-xs font-black mt-0.5 leading-tight ${colors.subheading}`}>
                                {seat?.cabinId || 'N/A'}
                              </p>
                            </div>
                          </div>

                          <div className="grid grid-cols-2 gap-3">
                            <div>
                              <p className={`text-[9px] font-black uppercase tracking-wider ${colors.label}`}>Activation</p>
                              <p className={`text-xs font-bold font-mono mt-0.5 ${colors.subheading}`}>
                                {new Date(booking.startDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}
                              </p>
                            </div>
                            <div>
                              <p className={`text-[9px] font-black uppercase tracking-wider ${colors.label}`}>Expiration</p>
                              <p className={`text-xs font-black font-mono mt-0.5 ${
                                isFuture ? 'text-purple-600 dark:text-purple-400' : isExpired ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400'
                              }`}>
                                {new Date(booking.endDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}
                              </p>
                            </div>
                          </div>

                          <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between">
                            <p className={`text-[9px] font-black uppercase tracking-wider ${colors.label}`}>Days Status</p>
                            <span className={`text-xs font-black uppercase font-mono ${
                              isFuture 
                                ? 'text-purple-600 dark:text-purple-400' 
                                : isExpired 
                                ? 'text-rose-600 dark:text-rose-400' 
                                : diffDays <= 3 
                                ? 'text-amber-600 dark:text-amber-400' 
                                : 'text-emerald-600 dark:text-emerald-400'
                            }`}>
                              {isFuture 
                                ? (startDiffDays <= 0 ? 'Starts Today' : `Starts in ${startDiffDays} Days`)
                                : isExpired 
                                ? `${Math.abs(diffDays)} Days Overdue` 
                                : `${diffDays} Days Remaining`}
                            </span>
                          </div>

                        </div>
                      </div>

                    </div>

                    {/* DETAILED SEAT HISTORY SECTION */}
                    {fullUserHistory && fullUserHistory.length > 0 && (
                      <div className="px-4 sm:px-6 pb-4">
                        <h5 className={`text-xs font-black uppercase tracking-wider flex items-center gap-1.5 mb-3 ${colors.heading}`}>
                          <History className="w-4 h-4 text-indigo-500" /> 
                          <span>Seat Historical Trace Route</span>
                        </h5>
                        
                        <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                          {fullUserHistory.map((h, idx) => (
                            <div key={idx} className={`p-3 rounded-xl flex justify-between items-center ${colors.subCardBg}`}>
                              <div className="flex items-center gap-3 min-w-0">
                                <div className={`p-2 rounded-lg shrink-0 ${
                                  h.action === 'ASSIGNED' ? 'bg-emerald-500/10 text-emerald-600' : h.action === 'VACATED' ? 'bg-amber-500/10 text-amber-600' : 'bg-rose-500/10 text-rose-600'
                                }`}>
                                  <Armchair className="w-4 h-4" />
                                </div>
                                <div className="min-w-0">
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <span className="text-xs font-black text-indigo-600 dark:text-cyan-400">
                                      Cabin {h.cabinId} - Seat {h.seatNumber}
                                    </span>
                                    <span className={`text-[9px] font-black uppercase px-1.5 py-0.5 rounded ${
                                      h.action === 'ASSIGNED' ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300' : h.action === 'VACATED' ? 'bg-amber-500/20 text-amber-700 dark:text-amber-300' : 'bg-rose-500/20 text-rose-700 dark:text-rose-300'
                                    }`}>
                                      {h.action}
                                    </span>
                                  </div>
                                  <p className={`text-[10px] font-bold mt-0.5 ${colors.description}`}>
                                    {new Date(h.timestamp).toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
                                  </p>
                                </div>
                              </div>
                              <div className="text-right shrink-0">
                                <p className={`text-[8px] font-black uppercase tracking-wider ${colors.label}`}>Authorizer</p>
                                <p className={`text-xs font-bold truncate max-w-[100px] ${colors.subheading}`}>{h.actionByName}</p>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* ACTION FOOTER */}
                    <div className="p-4 sm:p-6 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between bg-slate-50 dark:bg-slate-900/60">
                      
                      <div className="flex items-center gap-2 flex-1 flex-wrap">
                        <button 
                          type="button"
                          onClick={() => handleWhatsAppDispatch(user!, booking)}
                          className={`flex-1 py-3 px-4 rounded-xl font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer shadow-md transition-all whitespace-nowrap ${
                            isAlreadyMessaged
                              ? 'bg-emerald-600/20 border border-emerald-500 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-600/30'
                              : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                          }`}
                        >
                          <MessageCircle className="w-4 h-4 shrink-0" />
                          <span>{isAlreadyMessaged ? `Sent ✓ (${msgCount}) · Resend` : 'Dispatch Alert'}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => openOutreachComposer(user!, booking)}
                          className={`py-3 px-3 rounded-xl font-black text-xs uppercase tracking-wider border flex items-center justify-center gap-1.5 cursor-pointer transition-all whitespace-nowrap ${
                            isDark || isRoyal || isLuxury ? 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700' : 'bg-white border-slate-300 text-slate-800 hover:bg-slate-100'
                          }`}
                          title="Preview or edit message template before sending"
                        >
                          <FileText className="w-4 h-4" />
                          <span>Edit Msg</span>
                        </button>

                        <button 
                          type="button"
                          onClick={() => handleCallMemberLog(user, booking, seatLabelStr)}
                          className={`flex-1 py-3 px-4 rounded-xl font-black text-xs uppercase tracking-wider border flex items-center justify-center gap-2 cursor-pointer shadow-sm transition-all whitespace-nowrap ${
                            isDark || isRoyal || isLuxury ? 'bg-slate-800 border-slate-700 text-white hover:bg-slate-700' : 'bg-white border-slate-300 text-slate-800 hover:bg-slate-100'
                          }`}
                        >
                          <Phone className="w-4 h-4" />
                          <span>{callCount > 0 ? `Called (${callCount}) · Call` : 'Call Member'}</span>
                        </button>
                      </div>

                      {(isMaster || isOwner) && (
                        <div className="flex items-center gap-2">
                          {booking.status !== 'CANCELLED' && (
                            <button 
                              type="button"
                              onClick={() => {
                                const newEnd = new Date(booking.endDate);
                                newEnd.setDate(newEnd.getDate() + 30);
                                setDialogConfig({
                                  isOpen: true,
                                  type: 'CONFIRM',
                                  title: 'QUICK REGISTRY EXTENSION',
                                  message: `Extend membership for ${user?.name} by 30 days?\n\nNew Expiry Date: ${newEnd.toLocaleDateString()}\n\nNote: This will create a system-authorized extension record.`,
                                  onConfirm: async () => {
                                    setIsProcessing(true);
                                    try {
                                      await MockDb.approveBooking(booking.id, currentUser.id, {
                                        ...booking,
                                        endDate: newEnd.toISOString(),
                                        amount: booking.amount,
                                        paymentMode: 'CASH',
                                        receiptNo: `EXT-${Date.now().toString().slice(-6)}`,
                                        receiptBookName: 'Quick Extension'
                                      });
                                      await onRefresh();
                                      setDialogConfig({ isOpen: true, type: 'SUCCESS', title: 'Extension Applied', message: `Membership successfully extended to ${newEnd.toLocaleDateString()}.` });
                                    } catch (err: any) {
                                      setDialogConfig({ isOpen: true, type: 'ERROR', title: 'Approval Blocked', message: err?.message || 'Cancelled booking cannot be approved.' });
                                    } finally { setIsProcessing(false); }
                                  }
                                });
                              }}
                              className="py-3 px-4 rounded-xl font-black text-xs uppercase tracking-wider bg-indigo-600 hover:bg-indigo-700 text-white flex items-center justify-center gap-2 cursor-pointer shadow-md transition-all"
                            >
                              <Zap className="w-4 h-4" />
                              <span>Quick +30d Extend</span>
                            </button>
                          )}

                          <button 
                            type="button"
                            onClick={() => handlePermanentDelete(booking.id, user!.id, seat?.id, user?.name, seat?.seatNumber)}
                            className="p-3 rounded-xl border border-rose-500/40 bg-rose-500/10 text-rose-600 hover:bg-rose-500/20 cursor-pointer transition-all"
                            title="Purge Booking & Vacate Seat"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      )}

                    </div>

                  </Card>
                )}
              </div>
            );
          })
        ) : (
          <div className={`py-16 sm:py-20 text-center rounded-3xl border-2 border-dashed ${colors.cardBorder} ${colors.cardBg} flex flex-col items-center justify-center gap-4`}>
            <div className="p-4 rounded-full bg-indigo-500/10 text-indigo-600 dark:text-indigo-400">
              <ShieldCheck className="w-12 h-12" />
            </div>
            <div className="space-y-1">
              <h4 className={`font-black text-lg sm:text-xl uppercase tracking-wider ${colors.heading}`}>
                Matrix All Clear
              </h4>
              <p className={`text-xs font-semibold uppercase tracking-wider max-w-sm mx-auto ${colors.description}`}>
                No member records match the selected horizon or filter criteria.
              </p>
            </div>
          </div>
        )}
      </div>

      {/* LOAD EXPANSION CONTROLS */}
      <LoadNextBatchBar
        shownCount={expiryBatch.shownCount}
        totalCount={expiryBatch.totalCount}
        remainingCount={expiryBatch.remainingCount}
        nextBatchSize={expiryBatch.nextBatchSize}
        hasMore={expiryBatch.hasMore}
        isSearchBypassActive={expiryBatch.isSearchBypassActive}
        canCollapse={expiryBatch.canCollapse}
        batchSize={expiryBatch.batchSize}
        itemLabel="expiry records"
        theme={theme}
        onLoadNext={expiryBatch.loadNextBatch}
        onCollapse={expiryBatch.resetToInitial}
      />

      {/* WHATSAPP MESSAGE PREVIEW & ANTI-DUPLICATE COMPOSER MODAL */}
      {composerModalData && (() => {
        const existing = outreachMap[composerModalData.booking.id];
        const sentCount = Number(existing?.msgCount || 0);

        return (
          <div className="fixed inset-0 z-[10006] flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-md animate-in fade-in duration-200">
            <div className={`w-full max-w-lg rounded-3xl border-2 shadow-2xl overflow-hidden flex flex-col max-h-[92vh] ${
              isDark || isRoyal || isLuxury ? 'bg-slate-900 border-emerald-500/40 text-white' : 'bg-white border-emerald-300 text-slate-900'
            }`}>
              <div className="p-4 sm:p-5 border-b border-black/10 dark:border-white/10 flex items-center justify-between bg-emerald-500/10">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
                    <MessageCircle className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-sm sm:text-base font-black uppercase tracking-tight truncate">
                      WhatsApp Outreach Preview
                    </h3>
                    <p className="text-[11px] font-bold opacity-75 truncate">
                      {composerModalData.user.name} · Seat #{composerModalData.seatLabel} · {composerModalData.user.phone}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setComposerModalData(null)}
                  className="p-2 rounded-xl hover:bg-black/10 dark:hover:bg-white/10 text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-4 sm:p-5 overflow-y-auto space-y-3.5">
                {sentCount > 0 && (
                  <div className="p-3 rounded-2xl bg-amber-500/15 border border-amber-500/40 text-amber-800 dark:text-amber-200 text-xs font-bold flex items-start gap-2.5">
                    <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                    <div>
                      <p className="font-black uppercase text-[10px]">
                        Already Messaged {sentCount}x — Duplicate Prevention
                      </p>
                      <p className="text-[11px] mt-0.5 opacity-90">
                        Last sent: {existing?.lastMsgAt ? formatIST(existing.lastMsgAt) : 'Earlier'}. Verify before resending.
                      </p>
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-1.5">
                  {([
                    { id: 'EXPIRY_POLITE', label: '🙏 Polite Renewal' },
                    { id: 'EXPIRY_URGENT_HOLD', label: '⚠️ Seat Hold Alert' },
                    { id: 'RENEWAL_OFFER', label: '🎁 Renewal + UPI' },
                    { id: 'DUES_REMINDER', label: '💳 Dues Reminder' }
                  ] as { id: OutreachTemplateId; label: string }[]).map(tpl => (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => {
                        const rebuilt = buildDispatchMessage(composerModalData.user, composerModalData.booking, tpl.id);
                        setComposerModalData(prev => prev ? { ...prev, templateId: tpl.id, text: rebuilt.text } : null);
                      }}
                      className={`px-3 py-2 rounded-xl text-xs font-black border text-left transition-all cursor-pointer truncate ${
                        composerModalData.templateId === tpl.id
                          ? 'bg-emerald-600 text-white border-emerald-500 shadow-xs'
                          : 'bg-black/5 dark:bg-white/5 border-black/10 dark:border-white/10 hover:border-emerald-500/50'
                      }`}
                    >
                      {tpl.label}
                    </button>
                  ))}
                </div>

                <textarea
                  rows={8}
                  value={composerModalData.text}
                  onChange={e => setComposerModalData(prev => prev ? { ...prev, text: e.target.value } : null)}
                  className={`w-full p-3 rounded-2xl border text-xs leading-relaxed font-medium outline-none resize-y ${colors.inputBg}`}
                />
              </div>

              <div className="p-4 border-t border-black/10 dark:border-white/10 flex flex-wrap items-center justify-between gap-2 bg-black/5 dark:bg-white/5">
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(composerModalData.text);
                    showToast('✓ Message text copied!', 'SUCCESS');
                  }}
                  className="px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-black uppercase tracking-wider flex items-center gap-1.5 cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copy</span>
                </button>
                <div className="flex items-center gap-2 ml-auto">
                  <button
                    type="button"
                    onClick={() => setComposerModalData(null)}
                    className="px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-bold cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      handleWhatsAppDispatch(
                        composerModalData.user,
                        composerModalData.booking,
                        true,
                        composerModalData.text,
                        composerModalData.templateId
                      );
                      setComposerModalData(null);
                    }}
                    className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black uppercase tracking-wider shadow-md flex items-center gap-1.5 cursor-pointer"
                  >
                    <MessageCircle className="w-4 h-4" />
                    <span>{sentCount > 0 ? 'Resend & Log ✓' : 'Send & Mark Sent ✓'}</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* QR SCANNER MODAL */}
      {isScannerOpen && (
        <div className="fixed inset-0 bg-black/90 backdrop-blur-md z-[10005] flex items-center justify-center p-4 sm:p-6 animate-in fade-in duration-300">
          <div className="w-full max-w-md space-y-4 bg-slate-900 p-4 sm:p-6 rounded-3xl border border-slate-700 shadow-2xl text-white">
             <div className="flex justify-between items-center">
                <div className="flex items-center gap-3">
                    <Camera className="w-6 h-6 text-indigo-400" />
                    <h2 className="font-black text-lg sm:text-xl uppercase tracking-tight">Audit Token Scan</h2>
                </div>
                <button 
                  type="button"
                  onClick={stopScanner} 
                  className="p-2 bg-white/10 rounded-full hover:bg-white/20 transition-all text-white cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
             </div>
             <div className="relative aspect-square w-full rounded-2xl overflow-hidden border-2 border-slate-700 bg-black flex items-center justify-center shadow-inner">
                <div id={scannerContainerId} className="w-full h-full"></div>
                {isCameraLoading && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 text-white bg-black/80 backdrop-blur-sm">
                    <Loader2 className="w-8 h-8 animate-spin text-indigo-400" />
                    <p className="text-xs font-black uppercase tracking-wider text-slate-300">Connecting Optical Grid...</p>
                  </div>
                )}
             </div>
             <div className="p-3.5 rounded-xl bg-slate-800 border border-slate-700 flex items-start gap-3 text-slate-300">
               <Info className="w-5 h-5 text-indigo-400 shrink-0 mt-0.5" />
               <p className="text-xs font-bold uppercase tracking-tight leading-relaxed">
                 Position the Member ID card QR matrix within the viewfinder for instant registry lookup and dossier generation.
               </p>
             </div>
          </div>
        </div>
      )}

      {/* INSTANT ADVANCE RECEIPT MODAL */}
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
      {/* =========================================================================
          DEDICATED PRINTABLE REPORT FOR EXPIRY SENTINEL WITH STUDENT PHOTOS
          ========================================================================= */}
      <div id="expiry-printable-report" className="hidden print:block bg-white text-slate-900 p-4 font-sans print:m-0 print:w-full">
        <div className="border-b-2 border-indigo-900 pb-3 mb-4 flex items-center justify-between">
          <div>
            <h1 className="text-xl font-black uppercase text-indigo-950 font-mono">
              {appSettings?.app_name || 'SUPER 100'} — EXPIRED & EXPIRY AUDIT REPORT
            </h1>
            <p className="text-xs font-bold text-slate-600 mt-0.5">
              Certified Membership Expiry Dossier with Student Photos • Generated on {new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
            </p>
          </div>
          <div className="text-right text-xs">
            <span className="font-bold text-indigo-900 bg-indigo-50 px-2.5 py-1 rounded border border-indigo-200">
              Total Audited: {filteredData.length} Members
            </span>
          </div>
        </div>

        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="bg-slate-900 text-white">
              <th className="p-2 text-[10px] uppercase font-bold w-10 text-center">#</th>
              <th className="p-2 text-[10px] uppercase font-bold w-14 text-center">PHOTO</th>
              <th className="p-2 text-[10px] uppercase font-bold">MEMBER NAME</th>
              <th className="p-2 text-[10px] uppercase font-bold">CONTACT NUMBER</th>
              <th className="p-2 text-[10px] uppercase font-bold">ASSIGNED SEAT</th>
              <th className="p-2 text-[10px] uppercase font-bold">START DATE</th>
              <th className="p-2 text-[10px] uppercase font-bold">EXPIRY DATE</th>
              <th className="p-2 text-[10px] uppercase font-bold text-right">FEE (₹)</th>
              <th className="p-2 text-[10px] uppercase font-bold text-center">STATUS</th>
            </tr>
          </thead>
          <tbody>
            {filteredData.map(({ booking, user, seat, historicalSeatDisplay }, idx) => {
              const photo = user?.photoUrl;
              const isExpired = new Date(booking.endDate) < new Date();
              return (
                <tr key={booking.id} className="border-b border-slate-200 break-inside-avoid">
                  <td className="p-2 text-center font-mono font-bold">{idx + 1}</td>
                  <td className="p-2 text-center">
                    {photo ? (
                      <img
                        src={convertGoogleDriveUrlToDirect(photo)}
                        alt={user?.name || 'Student'}
                        className="w-9 h-9 rounded-full object-cover mx-auto border border-slate-300"
                        referrerPolicy="no-referrer"
                      />
                    ) : (
                      <div className="w-9 h-9 rounded-full bg-slate-200 text-slate-700 flex items-center justify-center font-bold text-xs mx-auto border border-slate-300">
                        {String(user?.name || '?').charAt(0).toUpperCase()}
                      </div>
                    )}
                  </td>
                  <td className="p-2 font-bold text-slate-900">
                    <div>{user?.name || 'Member'}</div>
                    <div className="text-[10px] text-slate-500 font-mono">ID: {user?.username || user?.phone}</div>
                  </td>
                  <td className="p-2 font-mono font-semibold text-slate-800">{user?.phone || 'N/A'}</td>
                  <td className="p-2 font-bold text-indigo-900">
                    {seat ? `Cabin ${seat.cabinId} - Seat ${seat.seatNumber}` : (historicalSeatDisplay || 'ROAMING')}
                  </td>
                  <td className="p-2 font-mono text-slate-600">{new Date(booking.startDate).toLocaleDateString('en-IN')}</td>
                  <td className="p-2 font-mono font-bold text-rose-700">{new Date(booking.endDate).toLocaleDateString('en-IN')}</td>
                  <td className="p-2 font-mono font-bold text-right text-emerald-800">₹{booking.amount}</td>
                  <td className="p-2 text-center font-bold">
                    <span className={`px-2 py-0.5 rounded text-[9px] font-black uppercase ${
                      isExpired ? 'bg-rose-100 text-rose-800' : 'bg-emerald-100 text-emerald-800'
                    }`}>
                      {isExpired ? 'EXPIRED' : 'ACTIVE'}
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

    </div>
  );
};

export default React.memo(ExpiryViewTp);
