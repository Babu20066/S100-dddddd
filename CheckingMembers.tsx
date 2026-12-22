import React, { useState, useRef, useMemo, useEffect } from 'react';
import {
  Scan, X, User as UserIcon, Calendar, CheckCircle, AlertCircle,
  ShieldCheck, Loader2, Camera, Clock, Phone,
  ShieldAlert, RotateCcw, Image as ImageIcon,
  MessageCircle, UserCheck, Hash, Zap, Ban, AlertTriangle,
  RefreshCw, Trash2, FileSpreadsheet, List,
  Search, Filter, ChevronLeft, ChevronRight, FileText, Download,
  Volume2, VolumeX, Move, Minimize2, Maximize2, Copy, Check, Eye,
  Printer, Coins, LayoutGrid, Table as TableIcon, Layers, Sparkles, MapPin
} from 'lucide-react';
import { User, Booking, Seat, Role, SeatStatus, FlexibleBooking } from './types';
import { Badge, AppTheme, formatIST, AlertDialog, DialogType } from './UI';
import { MockDb } from './services/mockDb';
import {
  findMemberByIdOrPhone,
  findReceiptByQuery,
  extractCleanPhoneDigits,
  getHtml5QrcodeClass,
  startHtml5Camera
} from './src/utils/scannerHelper';
import { openStudentPhotoLightbox } from './src/components/StudentPhotoLightboxModal';
import { convertGoogleDriveUrlToDirect } from './src/utils/studentPhotoHelper';
import { fastMultiMatch } from './src/hooks/useFastSearch';
import { safeHtml2Jpg } from './src/utils/pdfExportHelper';
import { formatCleanSeatNumber } from './src/utils/seatHelper';
import {
  getBookingPaidAmount,
  getBookingTotalFee,
  getBookingDueAmount,
  getBookingInstallmentBreakdown
} from './src/utils/bookingHelper';
import { printHtmlDocumentDirect } from './src/utils/directPrintHelper';

interface CheckingMembersProps {
  users: User[];
  bookings: Booking[];
  theme: AppTheme;
  currentUser?: User;
  onRefresh?: () => Promise<void> | void;
}

const isBookingCancelled = (b?: Booking | null): boolean => {
  if (!b) return false;
  return (
    b.status === 'CANCELLED' ||
    String(b.recieptstatus || '').toLowerCase() === 'cancel' ||
    String(b.receiptstatus || '').toLowerCase() === 'cancel'
  );
};

export interface TemporaryMemberDetails {
  isTemporary: boolean;
  passTypeLabel: string; // e.g. 'Temporary Plan' | 'Floating Pass' | 'Dedicated Flex Pass' | 'Temporary Seat'
  shiftLabel: string;
  timeSlot: string;
  studyZone: string;
  startDate: string;
  endDate: string;
  selectedDates: string[];
  totalDays: number;
  dailyRate: number;
  paidAmount: number;
  paymentMode: string;
  receiptNo: string;
}

interface VerificationSnapshot {
  user: User;
  latest?: Booking;
  approvedBy: string;
  isActive: boolean;
  isDuplicate: boolean;
  isInstallment: boolean;
  isCancelled: boolean;
  isTemporary: boolean;
  tempDetails?: TemporaryMemberDetails;
  totalFee: number;
  paidAmount: number;
  dueAmount: number;
  kistExpression: string;
  kistCount: number;
  nextDueDate?: string;
  installmentNotes?: string;
  cancellationReason?: string;
  refundAmount?: number;
  scannedDisplayNumber?: string;
  scanCount: number;
  previousScanTime?: string;
  seatNumber?: string;
  cabinId?: string;
}

interface ScanLogEntry {
  userId: string;
  name: string;
  phone: string;
  timestamp: string;
  status: 'ACTIVE' | 'TEMPORARY' | 'EXPIRED' | 'DUPLICATE' | 'INVALID' | 'INSTALLMENT' | 'CANCELLED';
  details?: string;
  seatNumber?: string;
  cabinId?: string;
  expiryDate?: string;
  startDate?: string;
  receiptNo?: string;
  approvedBy?: string;
  scannedDisplayNumber?: string;
  isInstallment?: boolean;
  isCancelled?: boolean;
  isTemporary?: boolean;
  tempPassTypeLabel?: string;
  tempShiftLabel?: string;
  tempTimeSlot?: string;
  tempStudyZone?: string;
  tempSelectedDates?: string[];
  tempTotalDays?: number;
  tempPaymentMode?: string;
  totalFee?: number;
  paidAmount?: number;
  dueAmount?: number;
  kistExpression?: string;
  nextDueDate?: string;
  refundAmount?: number;
  cancellationReason?: string;
}

interface AggregatedMemberAudit {
  userId: string;
  user?: User;
  name: string;
  phone: string;
  photoUrl: string;
  seatNumber: string;
  cabinId: string;
  latestBooking?: Booking;
  approvedBy: string;
  memberStatus: 'ACTIVE' | 'EXPIRED' | 'CANCELLED';
  isDuplicate: boolean;
  isInstallment: boolean;
  isCancelled: boolean;
  isTemporary: boolean;
  tempDetails?: TemporaryMemberDetails;
  totalFee: number;
  paidAmount: number;
  dueAmount: number;
  kistExpression: string;
  kistCount: number;
  nextDueDate?: string;
  installmentNotes?: string;
  refundAmount: number;
  cancellationReason?: string;
  scanCount: number;
  firstScanTime: string;
  lastScanTime: string;
  duplicateTimestamps: string[];
  allScans: ScanLogEntry[];
  daysDelta: number; // positive = days left, negative = days overdue
}

const formatExactISTTime = (iso: string) => {
  if (!iso) return 'N/A';
  try {
    return new Date(iso).toLocaleString('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true
    });
  } catch {
    return formatIST(iso);
  }
};

const formatClockOnlyIST = (iso: string) => {
  if (!iso) return '--:--:--';
  try {
    return new Date(iso).toLocaleTimeString('en-IN', {
      timeZone: 'Asia/Kolkata',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true
    });
  } catch {
    return iso;
  }
};

const formatDateShortIST = (dateStr?: string) => {
  if (!dateStr) return 'N/A';
  try {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return dateStr;
    return d.toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    });
  } catch {
    return dateStr;
  }
};

const escapeHtml = (str: string | number | undefined | null): string => {
  if (str === undefined || str === null) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
};

const CheckingMembers: React.FC<CheckingMembersProps> = ({ users, bookings, theme, currentUser, onRefresh }) => {
  const [currentVerification, setCurrentVerification] = useState<VerificationSnapshot | null>(null);
  const [isScannerOpen, setIsScannerOpen] = useState(false);
  const [isScannerMinimized, setIsScannerMinimized] = useState(false);
  const clampScannerPos = (x: number, y: number, width = 310, height = 140) => {
    if (typeof window === 'undefined') return { x, y };
    const maxX = Math.max(8, window.innerWidth - Math.min(width, window.innerWidth - 16));
    const maxY = Math.max(56, window.innerHeight - Math.min(height, 140));
    return {
      x: Math.round(Math.max(8, Math.min(maxX, x))),
      y: Math.round(Math.max(56, Math.min(maxY, y)))
    };
  };

  const [scannerModalPos, setScannerModalPos] = useState(() => {
    const fallbackX = typeof window !== 'undefined' ? Math.max(10, window.innerWidth - 332) : 24;
    const fallbackY = 78;
    try {
      const saved = localStorage.getItem('s100_checking_mini_scanner_pos_v1');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (typeof parsed?.x === 'number' && typeof parsed?.y === 'number') {
          return clampScannerPos(parsed.x, parsed.y);
        }
      }
    } catch {}
    return clampScannerPos(fallbackX, fallbackY);
  });
  const [isDraggingScanner, setIsDraggingScanner] = useState(false);
  const scannerModalPosRef = useRef(scannerModalPos);
  const scannerDraggingRef = useRef(false);
  const scannerDragOffsetRef = useRef({ x: 0, y: 0 });
  const scannerRafRef = useRef<number | null>(null);
  const scannerCleanupRef = useRef<(() => void) | null>(null);
  const scannerModalRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    scannerModalPosRef.current = scannerModalPos;
  }, [scannerModalPos]);

  useEffect(() => {
    const handleResize = () => {
      const w = scannerModalRef.current?.offsetWidth || 310;
      const h = scannerModalRef.current?.offsetHeight || 140;
      const next = clampScannerPos(scannerModalPosRef.current.x, scannerModalPosRef.current.y, w, h);
      scannerModalPosRef.current = next;
      setScannerModalPos(next);
    };
    window.addEventListener('resize', handleResize);
    return () => {
      window.removeEventListener('resize', handleResize);
      if (scannerCleanupRef.current) scannerCleanupRef.current();
    };
  }, []);

  const [isCameraLoading, setIsCameraLoading] = useState(false);
  const [isFileScanning, setIsFileScanning] = useState(false);
  const [cameras, setCameras] = useState<Array<{ id: string; label: string }>>([]);
  const [selectedCameraId, setSelectedCameraId] = useState<string>('');
  const [cameraError, setCameraError] = useState<string | null>(null);

  const [isAutoScan, setIsAutoScan] = useState<boolean>(() => {
    try {
      return localStorage.getItem('checking_auto_scan') === 'true';
    } catch {
      return false;
    }
  });
  const [isSoundEnabled, setIsSoundEnabled] = useState<boolean>(() => {
    try {
      return localStorage.getItem('checking_sound_enabled') !== 'false';
    } catch {
      return true;
    }
  });
  const [scanAlert, setScanAlert] = useState<{
    type: 'SUCCESS' | 'TEMPORARY' | 'ERROR' | 'WARNING' | 'INSTALLMENT' | 'CANCELLED';
    message: string;
    subtext?: string;
    member?: User;
    bookingId?: string;
    seatNumber?: string;
    expiryDate?: string;
    duplicateTime?: string;
    scanCount?: number;
    totalSessionScans?: number;
    scannedDisplayNumber?: string;
    receiptNo?: string;
    paidAmount?: number;
    dueAmount?: number;
    totalFee?: number;
    kistExpression?: string;
    refundAmount?: number;
    cancellationReason?: string;
    isTemporary?: boolean;
    tempDetails?: TemporaryMemberDetails;
  } | null>(null);
  const [isProcessingScan, setIsProcessingScan] = useState(false);

  // Direct Installment Payment Modal State inside Checking Members
  const [payKistModal, setPayKistModal] = useState<{
    booking: Booking;
    memberName: string;
    memberPhone: string;
    totalFee: number;
    paidAmount: number;
    dueAmount: number;
    seatNumber?: string;
  } | null>(null);
  const [payKistAmount, setPayKistAmount] = useState<string>('');
  const [payKistMode, setPayKistMode] = useState<'CASH' | 'ONLINE' | 'SPLIT'>('CASH');
  const [payKistCash, setPayKistCash] = useState<string>('');
  const [payKistOnline, setPayKistOnline] = useState<string>('');
  const [payKistNextDueDate, setPayKistNextDueDate] = useState<string>('');
  const [payKistNotes, setPayKistNotes] = useState<string>('');
  const [isSubmittingKist, setIsSubmittingKist] = useState(false);

  const [dialogConfig, setDialogConfig] = useState<{
    isOpen: boolean;
    type: DialogType;
    title: string;
    message: string;
    onConfirm?: () => void;
  }>({ isOpen: false, type: 'INFO', title: '', message: '' });

  const [manualSearchQuery, setManualSearchQuery] = useState('');
  const [sheetSearchQuery, setSheetSearchQuery] = useState('');
  const [activeTab, setActiveTab] = useState<
    'UNIQUE' | 'HISTORY' | 'ACTIVE' | 'TEMPORARY' | 'INSTALLMENTS' | 'CANCELLED' | 'EXPIRED' | 'DUPLICATE'
  >('UNIQUE');

  // Slide-Switch Card Deck State (Card 1: Verification Snapshot <-> Card 2: Session Sheet)
  const [activeDeckCard, setActiveDeckCard] = useState<'VERIFY' | 'SHEET'>('VERIFY');
  const [deckSwipeOffset, setDeckSwipeOffset] = useState(0);
  const [isDeckSwiping, setIsDeckSwiping] = useState(false);
  const [isDeckTransitioning, setIsDeckTransitioning] = useState(false);
  const deckTouchRef = useRef<{
    startX: number;
    startY: number;
    lockedAxis: 'NONE' | 'X' | 'Y';
    ignore: boolean;
    lastDx: number;
  }>({ startX: 0, startY: 0, lockedAxis: 'NONE', ignore: false, lastDx: 0 });
  const deckTransitionTimerRef = useRef<number | null>(null);

  const switchDeckCard = (target: 'VERIFY' | 'SHEET') => {
    if (target === activeDeckCard) return;
    setIsDeckTransitioning(true);
    setActiveDeckCard(target);
    if (deckTransitionTimerRef.current) window.clearTimeout(deckTransitionTimerRef.current);
    deckTransitionTimerRef.current = window.setTimeout(() => {
      setIsDeckTransitioning(false);
    }, 340);
  };

  const handleDeckTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length !== 1) return;
    const target = e.target as HTMLElement | null;
    const ignore = Boolean(target?.closest('[data-no-card-swipe="true"]'));
    const touch = e.touches[0];
    deckTouchRef.current = {
      startX: touch.clientX,
      startY: touch.clientY,
      lockedAxis: 'NONE',
      ignore,
      lastDx: 0
    };
  };

  const handleDeckTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    const state = deckTouchRef.current;
    if (state.ignore || e.touches.length !== 1) return;
    const touch = e.touches[0];
    const dx = touch.clientX - state.startX;
    const dy = touch.clientY - state.startY;

    if (state.lockedAxis === 'NONE') {
      if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return;
      if (Math.abs(dx) > Math.abs(dy) * 1.25) {
        state.lockedAxis = 'X';
        setIsDeckSwiping(true);
      } else {
        state.lockedAxis = 'Y';
        return;
      }
    }

    if (state.lockedAxis !== 'X') return;

    let visualDx = dx;
    if ((activeDeckCard === 'VERIFY' && dx > 0) || (activeDeckCard === 'SHEET' && dx < 0)) {
      visualDx = dx * 0.22;
    } else {
      visualDx = Math.max(-180, Math.min(180, dx));
    }
    state.lastDx = dx;
    setDeckSwipeOffset(visualDx);
  };

  const handleDeckTouchEnd = () => {
    const state = deckTouchRef.current;
    if (state.lockedAxis === 'X') {
      const dx = state.lastDx;
      if (dx < -45 && activeDeckCard === 'VERIFY') {
        switchDeckCard('SHEET');
      } else if (dx > 45 && activeDeckCard === 'SHEET') {
        switchDeckCard('VERIFY');
      }
    }
    state.lockedAxis = 'NONE';
    state.lastDx = 0;
    setIsDeckSwiping(false);
    setDeckSwipeOffset(0);
  };

  // Report Modal & Export State
  const [isReportModalOpen, setIsReportModalOpen] = useState(false);
  const [reportFilter, setReportFilter] = useState<
    'ALL' | 'ACTIVE' | 'TEMPORARY' | 'INSTALLMENTS' | 'CANCELLED' | 'EXPIRED' | 'DUPLICATE'
  >('ALL');
  const [reportViewMode, setReportViewMode] = useState<'DETAILED' | 'TABLE' | 'CARDS'>('DETAILED');
  const [isExportingJpg, setIsExportingJpg] = useState(false);
  const [isPrintingReport, setIsPrintingReport] = useState(false);
  const [printStatusToast, setPrintStatusToast] = useState<string | null>(null);
  const [copiedSummary, setCopiedSummary] = useState(false);

  // Floating Dock State
  const [isFloatingCollapsed, setIsFloatingCollapsed] = useState(false);
  const [buttonPos, setButtonPos] = useState(() => ({
    x: typeof window !== 'undefined' ? Math.max(12, window.innerWidth - 260) : 20,
    y: typeof window !== 'undefined' ? Math.max(80, window.innerHeight - 190) : 400
  }));
  const [isDragging, setIsDragging] = useState(false);
  const dragStartOffset = useRef({ x: 0, y: 0 });
  const dragMovedRef = useRef(false);
  const dockRef = useRef<HTMLDivElement>(null);
  const printIframeRef = useRef<HTMLIFrameElement | null>(null);

  // Persistent Session Logs
  const [sessionLogs, setSessionLogs] = useState<ScanLogEntry[]>(() => {
    try {
      const saved = localStorage.getItem('checking_session_logs');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const lastScanRef = useRef<{ id: string; time: number } | null>(null);
  const scannerRef = useRef<any>(null);
  const scannerLockRef = useRef<boolean>(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const scannerContainerId = 'member-verify-reader';

  const seats: Seat[] = useMemo(() => MockDb.getSeats(), [bookings, users]);
  const flexibleBookings: FlexibleBooking[] = useMemo(() => {
    try {
      return MockDb.getFlexibleBookings() || [];
    } catch {
      return [];
    }
  }, [bookings, users]);
  const appSettings = useMemo(() => MockDb.getSettings(), []);

  // Merge regular users + walk-in flexible/temporary pass holders so all temporary members can be searched & scanned
  const allVerifiableUsers: User[] = useMemo(() => {
    const baseUsers = [...(users || [])];
    const existingIds = new Set(baseUsers.map(u => u.id));
    const existingPhones = new Set(baseUsers.map(u => extractCleanPhoneDigits(u.phone)).filter(Boolean));

    for (const fb of flexibleBookings) {
      const cleanPhone = extractCleanPhoneDigits(fb.userPhone);
      const uid = fb.userId || `FLEX-${fb.id}`;
      if (!existingIds.has(uid) && (!cleanPhone || !existingPhones.has(cleanPhone))) {
        const sortedDates = [...(fb.selectedDates || [])].sort();
        const endDate = sortedDates[sortedDates.length - 1] || fb.timestamp;
        baseUsers.push({
          id: uid,
          name: fb.userName || 'Temporary Pass Member',
          username: fb.receiptNo || uid,
          phone: fb.userPhone || uid,
          pin: '0000',
          password: '',
          role: Role.USER,
          status: fb.status === 'APPROVED' ? 'ACTIVE' : 'PENDING',
          joinedDate: fb.timestamp,
          expiryDate: endDate,
          assignedSeat: fb.seatId && fb.seatId !== 'FLOATING-PASS' ? fb.seatId : 'FLOATING-PASS',
          cabinId: fb.studyZone || 'General Hall',
          shift: fb.shiftType || 'FULL_DAY'
        });
        existingIds.add(uid);
        if (cleanPhone) existingPhones.add(cleanPhone);
      }
    }
    return baseUsers;
  }, [users, flexibleBookings]);

  useEffect(() => {
    try {
      localStorage.setItem('checking_session_logs', JSON.stringify(sessionLogs));
    } catch {}
  }, [sessionLogs]);

  useEffect(() => {
    try {
      localStorage.setItem('checking_auto_scan', String(isAutoScan));
    } catch {}
  }, [isAutoScan]);

  useEffect(() => {
    try {
      localStorage.setItem('checking_sound_enabled', String(isSoundEnabled));
    } catch {}
  }, [isSoundEnabled]);

  useEffect(() => {
    const handleResize = () => {
      setButtonPos(prev => ({
        x: Math.max(8, Math.min(window.innerWidth - 240, prev.x)),
        y: Math.max(60, Math.min(window.innerHeight - 140, prev.y))
      }));
      setScannerModalPos(prev => ({
        x: Math.max(8, Math.min(window.innerWidth - 310, prev.x)),
        y: Math.max(58, Math.min(window.innerHeight - 120, prev.y))
      }));
    };
    window.addEventListener('resize', handleResize);
    return () => {
      window.removeEventListener('resize', handleResize);
      if (scannerRef.current) {
        scannerRef.current.stop().catch(() => {});
      }
      if (printIframeRef.current && document.body.contains(printIframeRef.current)) {
        try {
          document.body.removeChild(printIframeRef.current);
        } catch {}
      }
      if (deckTransitionTimerRef.current) {
        window.clearTimeout(deckTransitionTimerRef.current);
      }
    };
  }, []);

  // Automatically slide to Verification Card when a member is verified/selected
  useEffect(() => {
    if (currentVerification) {
      switchDeckCard('VERIFY');
    }
  }, [currentVerification]);

  /**
   * Distinct Multi-Pattern Audio Feedback Engine
   * - TEMPORARY has a completely distinct 4-note harmonic chime fanfare so guards immediately recognize Temporary Members by sound!
   */
  const playScanTone = (
    kind: 'SUCCESS' | 'TEMPORARY' | 'EXPIRED' | 'DUPLICATE' | 'ERROR' | 'INSTALLMENT' | 'CANCELLED'
  ) => {
    if (!isSoundEnabled || typeof window === 'undefined') return;
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const playBeep = (freq: number, start: number, dur: number, type: OscillatorType = 'sine', gainVal = 0.16) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freq, ctx.currentTime + start);
        gain.gain.setValueAtTime(gainVal, ctx.currentTime + start);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + start + dur);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(ctx.currentTime + start);
        osc.stop(ctx.currentTime + start + dur);
      };

      if (kind === 'SUCCESS') {
        // Permanent Active Member: 2-note smooth sine chime
        playBeep(780, 0, 0.12, 'sine', 0.16);
        playBeep(1040, 0.12, 0.18, 'sine', 0.16);
      } else if (kind === 'TEMPORARY') {
        // Temporary Member / Pass: Distinct 4-note bright cyber-arpeggio fanfare + bell echo
        playBeep(523.25, 0, 0.09, 'square', 0.14);      // C5
        playBeep(659.25, 0.09, 0.09, 'triangle', 0.18); // E5
        playBeep(783.99, 0.18, 0.09, 'square', 0.14);   // G5
        playBeep(1046.5, 0.27, 0.14, 'triangle', 0.2);  // C6
        playBeep(1318.5, 0.42, 0.22, 'sine', 0.18);     // E6 bell finish
      } else if (kind === 'INSTALLMENT') {
        // Kist / Installment: 3-note ascending purple coin chime
        playBeep(620, 0, 0.1, 'triangle', 0.18);
        playBeep(830, 0.11, 0.1, 'triangle', 0.18);
        playBeep(1110, 0.22, 0.2, 'triangle', 0.18);
      } else if (kind === 'CANCELLED') {
        // Cancelled Receipt: 3-step descending cancel siren buzz
        playBeep(520, 0, 0.12, 'sawtooth', 0.17);
        playBeep(330, 0.13, 0.14, 'square', 0.16);
        playBeep(190, 0.28, 0.26, 'sawtooth', 0.18);
      } else if (kind === 'DUPLICATE') {
        // Duplicate Scan: Double warning pulse
        playBeep(520, 0, 0.12, 'triangle', 0.18);
        playBeep(520, 0.16, 0.12, 'triangle', 0.18);
      } else if (kind === 'EXPIRED') {
        // Expired Member: Low descending alert buzz
        playBeep(360, 0, 0.25, 'sawtooth', 0.17);
      } else {
        // Error / Invalid
        playBeep(220, 0, 0.3, 'sawtooth', 0.17);
      }
      setTimeout(() => {
        ctx.close().catch(() => {});
      }, 1100);
    } catch {}
  };

  /**
   * Resolves complete Member + Seat + Booking + Temporary Pass / Flexible Pass metadata
   */
  const resolveMemberSeatAndBooking = (user: User, preferredBooking?: Booking | null, scannedQuery?: string) => {
    const userPhoneClean = extractCleanPhoneDigits(user.phone);
    const userBookings = (bookings || []).filter(
      b =>
        (b.userId === user.id || (userPhoneClean && extractCleanPhoneDigits((b as any).userPhone) === userPhoneClean)) &&
        (b.status === 'APPROVED' || b.status === 'EXPIRED' || b.status === 'CANCELLED' || b.status === 'COMING_SOON')
    );
    const sorted = [...userBookings].sort(
      (a, b) => new Date(b.endDate || b.timestamp || 0).getTime() - new Date(a.endDate || a.timestamp || 0).getTime()
    );
    let latest: Booking | undefined =
      preferredBooking && preferredBooking.userId === user.id ? preferredBooking : sorted[0];

    // Check matching FlexibleBooking (Temporary / Floating / Dedicated Short-term Pass)
    const matchingFlexList = (flexibleBookings || []).filter(fb => {
      if (scannedQuery) {
        const qLower = scannedQuery.trim().toLowerCase();
        if (
          (fb.receiptNo && fb.receiptNo.toLowerCase() === qLower) ||
          (fb.id && fb.id.toLowerCase() === qLower)
        ) {
          return true;
        }
      }
      if (fb.userId && fb.userId === user.id) return true;
      if (`FLEX-${fb.id}` === user.id) return true;
      const fbPhone = extractCleanPhoneDigits(fb.userPhone);
      return Boolean(userPhoneClean && fbPhone && userPhoneClean === fbPhone);
    });

    matchingFlexList.sort(
      (a, b) => new Date(b.timestamp || 0).getTime() - new Date(a.timestamp || 0).getTime()
    );
    const latestFlex = matchingFlexList[0];

    // If user has a FlexibleBooking and no regular booking (or the flex booking is newer/explicitly scanned), synthesize a Booking object for unified handling
    if (latestFlex && (!latest || user.id.startsWith('FLEX-') || (scannedQuery && latestFlex.receiptNo && scannedQuery.toLowerCase().includes(latestFlex.receiptNo.toLowerCase())))) {
      const sortedDates = [...(latestFlex.selectedDates || [])].sort();
      const startStr = sortedDates[0] || latestFlex.timestamp;
      const endStr = sortedDates[sortedDates.length - 1] || latestFlex.timestamp;
      latest = {
        id: latestFlex.id,
        userId: user.id,
        seatId: latestFlex.seatId || 'FLOATING-PASS',
        seatNumber: latestFlex.seatId && latestFlex.seatId !== 'FLOATING-PASS' ? latestFlex.seatId : 'FLOATING',
        cabinId: latestFlex.studyZone || 'General Hall',
        startDate: startStr,
        endDate: endStr,
        shift: latestFlex.shiftType || 'FULL_DAY',
        shiftType: latestFlex.shiftType || 'FULL_DAY',
        receiptNo: latestFlex.receiptNo || `FLX-${latestFlex.id.slice(-5).toUpperCase()}`,
        amount: Number(latestFlex.totalAmount || 0),
        paidAmount: Number(latestFlex.totalAmount || 0),
        totalFeeAmount: Number(latestFlex.totalAmount || 0),
        dueAmount: 0,
        paymentMode: latestFlex.paymentMode || 'CASH',
        status: latestFlex.status === 'APPROVED' ? 'APPROVED' : latestFlex.status === 'CANCELLED' ? 'CANCELLED' : 'EXPIRED',
        bookingType: 'TEMPORARY',
        memberstypetp: 'TEMPORARY',
        approvedBy: latestFlex.approvedBy || 'Admin Desk',
        timestamp: latestFlex.timestamp
      };
    }

    const approvedBy =
      latest && latest.approvedBy
        ? (users || []).find(u => u.id === latest?.approvedBy)?.name || latest.approvedBy || 'System Controller'
        : user.parentIdname || 'N/A';

    const curSeat = (seats || []).find(s => s.currentUserId === user.id || s.seattemporaryuserid === user.id);
    const rawSeat =
      curSeat?.seatNumber ||
      (user as any).assignedSeat ||
      latest?.seatNumber ||
      latest?.seatId ||
      latestFlex?.seatId ||
      '';
    const seatNumber =
      rawSeat && rawSeat !== 'FLOATING-PASS' && rawSeat !== 'FLOATING'
        ? formatCleanSeatNumber(rawSeat, seats)
        : rawSeat === 'FLOATING-PASS' || rawSeat === 'FLOATING'
        ? 'FLOATING'
        : '';
    const cabinId =
      curSeat?.cabinId || (user as any).cabinId || (latest as any)?.cabinId || latestFlex?.studyZone || '';

    // Determine if this member is a Temporary Member
    const isBookingTemp =
      Boolean(latest && (latest.bookingType === 'TEMPORARY' || latest.memberstypetp === 'TEMPORARY')) ||
      userBookings.some(b => b.status === 'APPROVED' && (b.bookingType === 'TEMPORARY' || b.memberstypetp === 'TEMPORARY'));
    const isSeatTemp = Boolean(
      curSeat &&
        (curSeat.seattemporaryuserid === user.id ||
          curSeat.status === SeatStatus.TEMPORARY_BOOKED ||
          curSeat.status === SeatStatus.FLEXIBLE_BOOKED)
    );
    const isFlexTemp = Boolean(latestFlex);
    const isTemporary = isBookingTemp || isSeatTemp || isFlexTemp;

    const cancelled = isBookingCancelled(latest);
    const breakdown = getBookingInstallmentBreakdown(latest);
    const isInstallment = !cancelled && breakdown.hasInstallments;

    const nowIstStr = MockDb.getISTDate().split('T')[0];
    const nowMs = new Date(MockDb.getISTDate()).getTime();
    const endDateStr = latest?.endDate ? String(latest.endDate).split('T')[0] : '';
    const endMs = latest?.endDate ? new Date(latest.endDate).getTime() : 0;

    // Active check (inclusive of today's date in IST for temporary/daily passes)
    const isActive = Boolean(
      !cancelled &&
        latest &&
        (latest.status === 'APPROVED' || latest.status === 'COMING_SOON') &&
        (endMs >= nowMs || (endDateStr && endDateStr >= nowIstStr))
    );
    const daysDelta = latest?.endDate ? Math.ceil((endMs - nowMs) / (1000 * 60 * 60 * 24)) : -999;

    // Build rich TemporaryMemberDetails when isTemporary is true
    let tempDetails: TemporaryMemberDetails | undefined;
    if (isTemporary) {
      const passTypeLabel = latestFlex
        ? latestFlex.passType === 'FLOATING'
          ? 'Floating Roaming Pass (फ्लोटिंग अस्थायी पास)'
          : 'Dedicated Flex Pass (डेडिकेटेड अस्थायी पास)'
        : isSeatTemp && curSeat?.seattemporaryuserid === user.id
        ? 'Temporary Seat Occupant (अस्थायी सीट धारक)'
        : 'Temporary Membership Plan (अस्थायी सदस्यता)';

      const shiftLabel =
        latestFlex?.shiftType ||
        latest?.shift ||
        latest?.shiftType ||
        user.shift ||
        'Full Day Shift';

      const timeSlot =
        latest?.timeSlot ||
        latest?.slotTime ||
        user.timeSlot ||
        (curSeat?.temporarytimestamp || latest?.temporarytimestamp
          ? 'Valid till 11:00 PM Daily'
          : '06:00 AM - 11:00 PM');

      const studyZone =
        latestFlex?.studyZone ||
        cabinId ||
        (seatNumber ? `Cabin / Seat #${seatNumber}` : 'Main Study Hall');

      const startDate = latest?.startDate || latestFlex?.selectedDates?.[0] || user.joinedDate || '';
      const endDate =
        latest?.endDate ||
        (latestFlex?.selectedDates?.length
          ? latestFlex.selectedDates[latestFlex.selectedDates.length - 1]
          : '') ||
        curSeat?.tempExpiry ||
        user.expiryDate ||
        '';

      const selectedDates = latestFlex?.selectedDates || (startDate && endDate && startDate === endDate ? [startDate.split('T')[0]] : []);

      let totalDays = latestFlex?.totalDays || 0;
      if (!totalDays && startDate && endDate) {
        const diff = Math.round(
          (new Date(endDate).getTime() - new Date(startDate).getTime()) / (1000 * 60 * 60 * 24)
        );
        totalDays = Math.max(1, diff + 1);
      }
      if (!totalDays) totalDays = 1;

      const paidAmt = Number(
        latestFlex?.totalAmount || breakdown.totalPaid || latest?.paidAmount || latest?.amount || 0
      );
      const dailyRate = Number(
        latestFlex?.pricePerDay || (totalDays > 0 && paidAmt > 0 ? Math.round(paidAmt / totalDays) : appSettings?.temporarypricet || 50)
      );

      tempDetails = {
        isTemporary: true,
        passTypeLabel,
        shiftLabel,
        timeSlot,
        studyZone,
        startDate,
        endDate,
        selectedDates,
        totalDays,
        dailyRate,
        paidAmount: paidAmt,
        paymentMode: latestFlex?.paymentMode || latest?.paymentMode || 'CASH',
        receiptNo: latestFlex?.receiptNo || latest?.receiptNo || 'TEMP-PASS'
      };
    }

    return {
      latest,
      approvedBy,
      seatNumber,
      cabinId,
      isActive,
      isCancelled: cancelled,
      isInstallment,
      isTemporary,
      tempDetails,
      totalFee: breakdown.totalFee || Number(latest?.amount || 0),
      paidAmount: breakdown.totalPaid || Number(latest?.paidAmount || latest?.amount || 0),
      dueAmount: breakdown.dueAmount,
      kistExpression: breakdown.expression,
      kistCount: breakdown.items.length,
      nextDueDate: latest?.nextDueDate,
      installmentNotes: latest?.installmentNotes,
      cancellationReason: latest?.cancellationReason || latest?.cancellationNotes,
      refundAmount: Number(latest?.refundAmount || 0),
      daysDelta
    };
  };

  const getMemberMeta = (
    id: string,
    priorScans: ScanLogEntry[],
    preferredBooking?: Booking | null,
    scannedDisplayNumber?: string,
    scannedQuery?: string
  ): VerificationSnapshot | null => {
    const user = (allVerifiableUsers || []).find(u => u.id === id);
    if (!user) return null;
    const resolved = resolveMemberSeatAndBooking(user, preferredBooking, scannedQuery);
    return {
      user,
      latest: resolved.latest,
      approvedBy: resolved.approvedBy,
      isActive: resolved.isActive,
      isDuplicate: priorScans.length > 0,
      isInstallment: resolved.isInstallment,
      isCancelled: resolved.isCancelled,
      isTemporary: resolved.isTemporary,
      tempDetails: resolved.tempDetails,
      totalFee: resolved.totalFee,
      paidAmount: resolved.paidAmount,
      dueAmount: resolved.dueAmount,
      kistExpression: resolved.kistExpression,
      kistCount: resolved.kistCount,
      nextDueDate: resolved.nextDueDate,
      installmentNotes: resolved.installmentNotes,
      cancellationReason: resolved.cancellationReason,
      refundAmount: resolved.refundAmount,
      scannedDisplayNumber,
      scanCount: priorScans.length + 1,
      previousScanTime: priorScans[0]?.timestamp,
      seatNumber: resolved.seatNumber,
      cabinId: resolved.cabinId
    };
  };

  // Aggregated per-member audit data (live enriched with photos, seats, temporary pass details, installment breakdown, cancellations, expiry & duplicate scan timestamps)
  const auditRecords: AggregatedMemberAudit[] = useMemo(() => {
    const grouped = new Map<string, ScanLogEntry[]>();
    (sessionLogs || []).forEach(log => {
      if (!log.userId) return;
      const list = grouped.get(log.userId) || [];
      list.push(log);
      grouped.set(log.userId, list);
    });

    const records: AggregatedMemberAudit[] = [];
    grouped.forEach((logs, userId) => {
      const sortedDesc = [...logs].sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
      const firstEntry = sortedDesc[sortedDesc.length - 1];
      const lastEntry = sortedDesc[0];
      const duplicateEntries = sortedDesc.slice(0, -1).reverse();

      const user = (allVerifiableUsers || []).find(u => u.id === userId);
      const preferredBooking = lastEntry.receiptNo
        ? (bookings || []).find(b => b.userId === userId && String(b.receiptNo || '') === String(lastEntry.receiptNo))
        : undefined;

      let latestBooking: Booking | undefined;
      let approvedBy = lastEntry.approvedBy || 'N/A';
      let seatNumber = lastEntry.seatNumber || '';
      let cabinId = lastEntry.cabinId || '';
      let memberStatus: 'ACTIVE' | 'EXPIRED' | 'CANCELLED' =
        lastEntry.isCancelled || lastEntry.status === 'CANCELLED'
          ? 'CANCELLED'
          : lastEntry.status === 'ACTIVE' || lastEntry.status === 'TEMPORARY' || lastEntry.status === 'INSTALLMENT'
          ? 'ACTIVE'
          : 'EXPIRED';
      let isInstallment = Boolean(lastEntry.isInstallment || lastEntry.status === 'INSTALLMENT');
      let isCancelled = Boolean(lastEntry.isCancelled || lastEntry.status === 'CANCELLED');
      let isTemporary = Boolean(lastEntry.isTemporary || lastEntry.status === 'TEMPORARY');
      let tempDetails: TemporaryMemberDetails | undefined = lastEntry.isTemporary
        ? {
            isTemporary: true,
            passTypeLabel: lastEntry.tempPassTypeLabel || 'Temporary Membership Plan',
            shiftLabel: lastEntry.tempShiftLabel || 'Full Day Shift',
            timeSlot: lastEntry.tempTimeSlot || '06:00 AM - 11:00 PM',
            studyZone: lastEntry.tempStudyZone || cabinId || 'Main Hall',
            startDate: lastEntry.startDate || '',
            endDate: lastEntry.expiryDate || '',
            selectedDates: lastEntry.tempSelectedDates || [],
            totalDays: lastEntry.tempTotalDays || 1,
            dailyRate: 50,
            paidAmount: Number(lastEntry.paidAmount || 0),
            paymentMode: lastEntry.tempPaymentMode || 'CASH',
            receiptNo: lastEntry.receiptNo || 'TEMP-PASS'
          }
        : undefined;
      let totalFee = Number(lastEntry.totalFee || 0);
      let paidAmount = Number(lastEntry.paidAmount || 0);
      let dueAmount = Number(lastEntry.dueAmount || 0);
      let kistExpression = lastEntry.kistExpression || '';
      let kistCount = 0;
      let nextDueDate = lastEntry.nextDueDate;
      let installmentNotes = '';
      let refundAmount = Number(lastEntry.refundAmount || 0);
      let cancellationReason = lastEntry.cancellationReason;
      let daysDelta = 0;

      if (user) {
        const meta = resolveMemberSeatAndBooking(user, preferredBooking, lastEntry.receiptNo);
        latestBooking = meta.latest;
        approvedBy = meta.approvedBy;
        seatNumber = meta.seatNumber || seatNumber;
        cabinId = meta.cabinId || cabinId;
        isCancelled = meta.isCancelled || sortedDesc.some(s => s.status === 'CANCELLED' || s.isCancelled);
        isInstallment =
          !isCancelled && (meta.isInstallment || sortedDesc.some(s => s.status === 'INSTALLMENT' || s.isInstallment));
        isTemporary = meta.isTemporary || sortedDesc.some(s => s.status === 'TEMPORARY' || s.isTemporary);
        tempDetails = meta.tempDetails || tempDetails;
        memberStatus = isCancelled ? 'CANCELLED' : meta.isActive ? 'ACTIVE' : 'EXPIRED';
        totalFee = meta.totalFee;
        paidAmount = meta.paidAmount;
        dueAmount = meta.dueAmount;
        kistExpression = meta.kistExpression;
        kistCount = meta.kistCount;
        nextDueDate = meta.nextDueDate;
        installmentNotes = meta.installmentNotes || '';
        refundAmount = meta.refundAmount;
        cancellationReason = meta.cancellationReason;
        daysDelta = meta.daysDelta;
      }

      const photoUrl = user?.photoUrl ? convertGoogleDriveUrlToDirect(user.photoUrl) : '';

      records.push({
        userId,
        user,
        name: user?.name || lastEntry.name,
        phone: user?.phone || lastEntry.phone,
        photoUrl,
        seatNumber,
        cabinId,
        latestBooking,
        approvedBy,
        memberStatus,
        isDuplicate: sortedDesc.length > 1 || sortedDesc.some(l => l.status === 'DUPLICATE'),
        isInstallment,
        isCancelled,
        isTemporary,
        tempDetails,
        totalFee,
        paidAmount,
        dueAmount,
        kistExpression,
        kistCount,
        nextDueDate,
        installmentNotes,
        refundAmount,
        cancellationReason,
        scanCount: sortedDesc.length,
        firstScanTime: firstEntry.timestamp,
        lastScanTime: lastEntry.timestamp,
        duplicateTimestamps: duplicateEntries.map(d => d.timestamp),
        allScans: sortedDesc,
        daysDelta
      });
    });

    return records.sort((a, b) => new Date(b.lastScanTime).getTime() - new Date(a.lastScanTime).getTime());
  }, [sessionLogs, allVerifiableUsers, bookings, seats, flexibleBookings]);

  const auditStats = useMemo(() => {
    const uniqueMembers = auditRecords.length;
    const totalScans = sessionLogs.length;
    const activeCount = auditRecords.filter(r => r.memberStatus === 'ACTIVE').length;
    const temporaryCount = auditRecords.filter(r => r.isTemporary).length;
    const temporaryPaidTotal = auditRecords
      .filter(r => r.isTemporary)
      .reduce((sum, r) => sum + (Number(r.tempDetails?.paidAmount ?? r.paidAmount) || 0), 0);
    const expiredCount = auditRecords.filter(r => r.memberStatus === 'EXPIRED').length;
    const installmentCount = auditRecords.filter(r => r.isInstallment).length;
    const totalInstallmentDue = auditRecords
      .filter(r => r.isInstallment)
      .reduce((sum, r) => sum + (Number(r.dueAmount) || 0), 0);
    const cancelledCount = auditRecords.filter(r => r.isCancelled).length;
    const duplicateMembers = auditRecords.filter(r => r.isDuplicate).length;
    const duplicateEvents = auditRecords.reduce((acc, r) => acc + Math.max(0, r.scanCount - 1), 0);
    return {
      uniqueMembers,
      totalScans,
      activeCount,
      temporaryCount,
      temporaryPaidTotal,
      expiredCount,
      installmentCount,
      totalInstallmentDue,
      cancelledCount,
      duplicateMembers,
      duplicateEvents
    };
  }, [auditRecords, sessionLogs]);

  const filteredReportRecords = useMemo(() => {
    if (reportFilter === 'ACTIVE') return auditRecords.filter(r => r.memberStatus === 'ACTIVE');
    if (reportFilter === 'TEMPORARY') return auditRecords.filter(r => r.isTemporary);
    if (reportFilter === 'INSTALLMENTS') return auditRecords.filter(r => r.isInstallment);
    if (reportFilter === 'CANCELLED') return auditRecords.filter(r => r.isCancelled);
    if (reportFilter === 'EXPIRED') return auditRecords.filter(r => r.memberStatus === 'EXPIRED');
    if (reportFilter === 'DUPLICATE') return auditRecords.filter(r => r.isDuplicate);
    return auditRecords;
  }, [auditRecords, reportFilter]);

  const filteredSheetRows = useMemo(() => {
    const q = sheetSearchQuery.trim();
    if (activeTab === 'HISTORY') {
      return (sessionLogs || []).filter(log => {
        if (!q) return true;
        return fastMultiMatch(
          [
            log.name,
            log.phone,
            log.seatNumber,
            log.status,
            log.details,
            log.receiptNo,
            log.scannedDisplayNumber,
            log.tempPassTypeLabel,
            log.tempShiftLabel,
            log.tempStudyZone
          ],
          q
        );
      });
    }
    let list = auditRecords;
    if (activeTab === 'ACTIVE') list = list.filter(r => r.memberStatus === 'ACTIVE');
    else if (activeTab === 'TEMPORARY') list = list.filter(r => r.isTemporary);
    else if (activeTab === 'INSTALLMENTS') list = list.filter(r => r.isInstallment);
    else if (activeTab === 'CANCELLED') list = list.filter(r => r.isCancelled);
    else if (activeTab === 'EXPIRED') list = list.filter(r => r.memberStatus === 'EXPIRED');
    else if (activeTab === 'DUPLICATE') list = list.filter(r => r.isDuplicate);

    if (!q) return list;
    return list.filter(r =>
      fastMultiMatch(
        [
          r.name,
          r.phone,
          r.seatNumber,
          r.cabinId,
          r.memberStatus,
          r.approvedBy,
          r.latestBooking?.receiptNo,
          r.kistExpression,
          r.tempDetails?.passTypeLabel,
          r.tempDetails?.shiftLabel,
          r.tempDetails?.studyZone,
          r.tempDetails?.receiptNo
        ],
        q
      )
    );
  }, [activeTab, sessionLogs, auditRecords, sheetSearchQuery]);

  // Manual search matches both regular users and temporary/flexible pass users
  // Priority: Active memberships ALWAYS shown first at top (Active Permanent -> Active Temp -> Expired -> Cancelled -> No Plan)
  const searchResults = useMemo(() => {
    const q = manualSearchQuery.trim();
    if (!q) return [];
    const qLower = q.toLowerCase();
    const qDigits = q.replace(/\D/g, '');

    const matched: Array<{
      user: User;
      meta: ReturnType<typeof resolveMemberSeatAndBooking>;
      priorityTier: number;
      matchRank: number;
    }> = [];

    for (const u of allVerifiableUsers || []) {
      const userPhoneClean = extractCleanPhoneDigits(u.phone);
      const userBookings = (bookings || []).filter(
        b => b.userId === u.id || (userPhoneClean && extractCleanPhoneDigits((b as any).userPhone) === userPhoneClean)
      );
      const receiptNos = userBookings.map(b => b.receiptNo).filter(Boolean).join(' ');
      const flexReceipts = (flexibleBookings || [])
        .filter(
          fb =>
            fb.userId === u.id ||
            `FLEX-${fb.id}` === u.id ||
            (userPhoneClean && extractCleanPhoneDigits(fb.userPhone) === userPhoneClean)
        )
        .map(fb => fb.receiptNo)
        .filter(Boolean)
        .join(' ');

      const isMatch = fastMultiMatch(
        [u.name, u.phone, u.username, u.assignedSeat, u.cabinId, u.fatherName, receiptNos, flexReceipts],
        q
      );
      if (!isMatch) continue;

      const meta = resolveMemberSeatAndBooking(u, undefined, q);

      // Lower priorityTier = higher up in suggestions
      // 0: Active Regular/Permanent Membership
      // 1: Active Temporary / Flexible Pass
      // 2: Expired Membership
      // 3: Cancelled Receipt
      // 4: No Plan / Inactive
      let priorityTier = 4;
      if (meta.isActive && !meta.isCancelled) {
        priorityTier = meta.isTemporary ? 1 : 0;
      } else if (meta.isCancelled) {
        priorityTier = 3;
      } else if (meta.latest) {
        priorityTier = 2;
      }

      const nameLower = String(u.name || '').toLowerCase();
      const seatLower = String(meta.seatNumber || u.assignedSeat || '').toLowerCase();
      let matchRank = 3;
      if (
        nameLower === qLower ||
        seatLower === qLower ||
        (qDigits.length >= 4 && userPhoneClean === qDigits)
      ) {
        matchRank = 0;
      } else if (
        nameLower.startsWith(qLower) ||
        (qDigits.length >= 2 && userPhoneClean.startsWith(qDigits)) ||
        seatLower.startsWith(qLower)
      ) {
        matchRank = 1;
      } else if (nameLower.includes(qLower)) {
        matchRank = 2;
      }

      matched.push({ user: u, meta, priorityTier, matchRank });
    }

    matched.sort((a, b) => {
      if (a.priorityTier !== b.priorityTier) return a.priorityTier - b.priorityTier;
      if (a.matchRank !== b.matchRank) return a.matchRank - b.matchRank;
      if (a.priorityTier === 2) {
        return (b.meta.daysDelta || -999) - (a.meta.daysDelta || -999);
      }
      return String(a.user.name || '').localeCompare(String(b.user.name || ''));
    });

    return matched.slice(0, 15);
  }, [allVerifiableUsers, bookings, flexibleBookings, seats, manualSearchQuery]);

  const clearSessionLogs = () => {
    setDialogConfig({
      isOpen: true,
      type: 'CONFIRM',
      title: 'Clear Session Sheet?',
      message: 'Are you sure you want to delete all scanned records from this session? This action cannot be undone.',
      onConfirm: () => {
        setSessionLogs([]);
        setCurrentVerification(null);
        lastScanRef.current = null;
      }
    });
  };

  const stopScanner = async () => {
    if (scannerLockRef.current) return;
    scannerLockRef.current = true;
    if (scannerRef.current) {
      try {
        if (scannerRef.current.isScanning) await scannerRef.current.stop();
        await scannerRef.current.clear();
      } catch {} finally {
        scannerRef.current = null;
      }
    }
    setIsScannerOpen(false);
    setIsCameraLoading(false);
    setIsFileScanning(false);
    setScanAlert(null);
    setIsProcessingScan(false);
    setCameraError(null);
    scannerLockRef.current = false;
  };

  const handleSuccessfulScan = async (scannedText: string) => {
    if (isProcessingScan) return;

    const rawTrim = String(scannedText || '').trim();
    const scannedBooking = findReceiptByQuery(rawTrim, bookings || [], allVerifiableUsers || []);

    // Also check if scannedText matches a FlexibleBooking ID or receiptNo (e.g. FLX-...)
    const matchedFlex = (flexibleBookings || []).find(
      fb =>
        (fb.receiptNo && fb.receiptNo.toLowerCase() === rawTrim.toLowerCase()) ||
        (fb.id && fb.id.toLowerCase() === rawTrim.toLowerCase()) ||
        (extractCleanPhoneDigits(rawTrim).length === 10 &&
          extractCleanPhoneDigits(fb.userPhone) === extractCleanPhoneDigits(rawTrim))
    );

    const member =
      findMemberByIdOrPhone(rawTrim, allVerifiableUsers || [], bookings || []) ||
      (scannedBooking ? (allVerifiableUsers || []).find(u => u.id === scannedBooking.userId) || null : null) ||
      (matchedFlex
        ? (allVerifiableUsers || []).find(
            u =>
              u.id === matchedFlex.userId ||
              u.id === `FLEX-${matchedFlex.id}` ||
              (extractCleanPhoneDigits(u.phone) &&
                extractCleanPhoneDigits(u.phone) === extractCleanPhoneDigits(matchedFlex.userPhone))
          ) || null
        : null);

    // INVALID / NOT FOUND
    if (!member) {
      playScanTone('ERROR');
      if (isAutoScan) {
        setScanAlert({
          type: 'ERROR',
          message: 'NOT FOUND',
          subtext: `Scanned: "${scannedText}"`,
          scannedDisplayNumber: scannedText,
          totalSessionScans: sessionLogs.length
        });
        setTimeout(() => {
          setScanAlert(null);
          setIsProcessingScan(false);
        }, 2000);
      } else {
        await stopScanner();
        setDialogConfig({
          isOpen: true,
          type: 'ERROR',
          title: 'Member Not Found',
          message: `Member ("${scannedText}") registry me nahi mile. Kripya valid Member ID, Temporary Pass (FLX-...), Receipt # ya Mobile Number check karein.`
        });
      }
      return;
    }

    const userId = member.id;

    // DEBOUNCE rapid double frame hits (<2.5s)
    const now = Date.now();
    if (lastScanRef.current && lastScanRef.current.id === userId && now - lastScanRef.current.time < 2500) {
      return;
    }

    setIsProcessingScan(true);
    lastScanRef.current = { id: userId, time: now };
    const timestamp = new Date().toISOString();

    const priorScans = sessionLogs.filter(log => log.userId === userId);
    const meta = getMemberMeta(userId, priorScans, scannedBooking, undefined, rawTrim);
    const scannedDisplayNumber = meta?.tempDetails?.receiptNo
      ? `Pass #${meta.tempDetails.receiptNo}`
      : meta?.latest?.receiptNo
      ? `Rcpt #${meta.latest.receiptNo}`
      : meta?.seatNumber
      ? `Seat #${meta.seatNumber}`
      : member.phone || scannedText;
    if (meta) meta.scannedDisplayNumber = scannedDisplayNumber;

    const isDuplicate = priorScans.length > 0;
    const isCancelled = Boolean(meta?.isCancelled);
    const isInstallment = Boolean(meta?.isInstallment);
    const isTemporary = Boolean(meta?.isTemporary);
    const nextTotalScans = sessionLogs.length + 1;

    const addLog = (status: ScanLogEntry['status'], details?: string) => {
      setSessionLogs(prev => [
        {
          userId,
          name: member.name,
          phone: member.phone,
          timestamp,
          status,
          details,
          seatNumber: meta?.seatNumber || '',
          cabinId: meta?.cabinId || '',
          expiryDate: meta?.tempDetails?.endDate || meta?.latest?.endDate || '',
          startDate: meta?.tempDetails?.startDate || meta?.latest?.startDate || '',
          receiptNo: meta?.tempDetails?.receiptNo || meta?.latest?.receiptNo || '',
          approvedBy: meta?.approvedBy || '',
          scannedDisplayNumber,
          isInstallment,
          isCancelled,
          isTemporary,
          tempPassTypeLabel: meta?.tempDetails?.passTypeLabel,
          tempShiftLabel: meta?.tempDetails?.shiftLabel,
          tempTimeSlot: meta?.tempDetails?.timeSlot,
          tempStudyZone: meta?.tempDetails?.studyZone,
          tempSelectedDates: meta?.tempDetails?.selectedDates,
          tempTotalDays: meta?.tempDetails?.totalDays,
          tempPaymentMode: meta?.tempDetails?.paymentMode,
          totalFee: meta?.totalFee || 0,
          paidAmount: meta?.tempDetails?.paidAmount ?? (meta?.paidAmount || 0),
          dueAmount: meta?.dueAmount || 0,
          kistExpression: meta?.kistExpression || '',
          nextDueDate: meta?.nextDueDate || '',
          refundAmount: meta?.refundAmount || 0,
          cancellationReason: meta?.cancellationReason || ''
        },
        ...prev
      ]);
    };

    // 1. CANCELLED RECEIPT PRIORITY (Distinct sound + red alert)
    if (isCancelled) {
      addLog(
        'CANCELLED',
        `CANCELLED Rcpt #${meta?.latest?.receiptNo || 'N/A'} • Refund ₹${meta?.refundAmount || 0}${
          meta?.cancellationReason ? ` (${meta.cancellationReason})` : ''
        }`
      );
      playScanTone('CANCELLED');
      if (isAutoScan && isScannerOpen) {
        setScanAlert({
          type: 'CANCELLED',
          message: 'CANCELLED RECEIPT',
          subtext: `${member.name} • ${scannedDisplayNumber}`,
          member,
          seatNumber: meta?.seatNumber,
          expiryDate: meta?.latest?.endDate,
          scannedDisplayNumber,
          totalSessionScans: nextTotalScans,
          receiptNo: meta?.latest?.receiptNo,
          refundAmount: meta?.refundAmount,
          cancellationReason: meta?.cancellationReason,
          isTemporary,
          tempDetails: meta?.tempDetails
        });
        setTimeout(() => {
          setScanAlert(null);
          setIsProcessingScan(false);
        }, 2800);
      } else {
        if (isScannerOpen) await stopScanner();
        if (meta) setCurrentVerification(meta);
        setIsProcessingScan(false);
      }
      return;
    }

    // 2. DUPLICATE SCAN HANDLING
    if (isDuplicate) {
      const scanNum = priorScans.length + 1;
      const prevTimeStr = formatClockOnlyIST(priorScans[0].timestamp);
      addLog(
        'DUPLICATE',
        `Scan #${scanNum} • Prev @ ${prevTimeStr}${
          isTemporary ? ` • TEMP PASS (${meta?.tempDetails?.shiftLabel || 'Temp'})` : ''
        }${isInstallment ? ` • Kist Due ₹${meta?.dueAmount || 0}` : ''}`
      );
      playScanTone('DUPLICATE');

      if (isAutoScan && isScannerOpen) {
        setScanAlert({
          type: 'WARNING',
          message: `DUPLICATE SCAN (${scanNum}x)`,
          subtext: `${member.name} • Prev: ${prevTimeStr}`,
          member,
          bookingId: meta?.latest?.id,
          seatNumber: meta?.seatNumber,
          expiryDate: meta?.latest?.endDate,
          duplicateTime: prevTimeStr,
          scanCount: scanNum,
          totalSessionScans: nextTotalScans,
          scannedDisplayNumber,
          receiptNo: meta?.latest?.receiptNo,
          paidAmount: meta?.paidAmount,
          dueAmount: meta?.dueAmount,
          totalFee: meta?.totalFee,
          kistExpression: meta?.kistExpression,
          isTemporary,
          tempDetails: meta?.tempDetails
        });
        setTimeout(() => {
          setScanAlert(null);
          setIsProcessingScan(false);
        }, 2200);
      } else {
        if (isScannerOpen) await stopScanner();
        if (meta) setCurrentVerification(meta);
        setIsProcessingScan(false);
      }
      return;
    }

    // 3. TEMPORARY MEMBER / SHORT-TERM PASS PRIORITY (Distinct 4-note harmonic fanfare + Temporary Member Dossier)
    if (isTemporary && meta) {
      const tInfo = meta.tempDetails;
      const validityStr = tInfo?.endDate ? formatDateShortIST(tInfo.endDate) : 'Active';
      if (!meta.isActive) {
        addLog(
          'EXPIRED',
          `TEMP PASS EXPIRED • ${tInfo?.passTypeLabel || 'Temp'} • Ended: ${validityStr}`
        );
        playScanTone('EXPIRED');
        if (isAutoScan && isScannerOpen) {
          setScanAlert({
            type: 'WARNING',
            message: 'TEMP PASS EXPIRED',
            subtext: `${member.name} • Ended: ${validityStr}`,
            member,
            seatNumber: meta.seatNumber,
            expiryDate: tInfo?.endDate || meta.latest?.endDate,
            scannedDisplayNumber,
            totalSessionScans: nextTotalScans,
            receiptNo: tInfo?.receiptNo || meta.latest?.receiptNo,
            isTemporary: true,
            tempDetails: tInfo
          });
          setTimeout(() => {
            setScanAlert(null);
            setIsProcessingScan(false);
          }, 2600);
        } else {
          if (isScannerOpen) await stopScanner();
          setCurrentVerification(meta);
          setIsProcessingScan(false);
        }
        return;
      }

      addLog(
        'TEMPORARY',
        `TEMP PASS • ${tInfo?.passTypeLabel || 'Temporary'} • Shift: ${tInfo?.shiftLabel || 'Full Day'} • Valid till ${validityStr} • Paid ₹${tInfo?.paidAmount || meta.paidAmount || 0}`
      );
      playScanTone('TEMPORARY');

      if (isAutoScan && isScannerOpen) {
        setScanAlert({
          type: 'TEMPORARY',
          message: 'TEMPORARY MEMBER VERIFIED',
          subtext: `${member.name} • ${tInfo?.passTypeLabel || 'Temp Pass'}`,
          member,
          seatNumber: meta.seatNumber,
          expiryDate: tInfo?.endDate || meta.latest?.endDate,
          scannedDisplayNumber,
          totalSessionScans: nextTotalScans,
          receiptNo: tInfo?.receiptNo || meta.latest?.receiptNo,
          paidAmount: tInfo?.paidAmount ?? meta.paidAmount,
          dueAmount: meta.dueAmount,
          totalFee: meta.totalFee,
          isTemporary: true,
          tempDetails: tInfo
        });
        setTimeout(() => {
          setScanAlert(null);
          setIsProcessingScan(false);
        }, 2300);
      } else {
        if (isScannerOpen) await stopScanner();
        setCurrentVerification(meta);
        setIsProcessingScan(false);
      }
      return;
    }

    // 4. INSTALLMENT RECEIPT PRIORITY (Distinct purple kist chime + installment breakdown)
    if (isInstallment && meta) {
      addLog(
        'INSTALLMENT',
        `Kist: Paid ₹${meta.paidAmount} / ₹${meta.totalFee} • Due ₹${meta.dueAmount}${
          meta.kistExpression ? ` [${meta.kistExpression}]` : ''
        }`
      );
      playScanTone('INSTALLMENT');
      if (isAutoScan && isScannerOpen) {
        setScanAlert({
          type: 'INSTALLMENT',
          message: meta.dueAmount > 0 ? `INSTALLMENT • DUE ₹${meta.dueAmount}` : 'INSTALLMENT • PAID',
          subtext: `${member.name} • ${scannedDisplayNumber}`,
          member,
          bookingId: meta.latest?.id,
          seatNumber: meta.seatNumber,
          expiryDate: meta.latest?.endDate,
          scannedDisplayNumber,
          totalSessionScans: nextTotalScans,
          receiptNo: meta.latest?.receiptNo,
          paidAmount: meta.paidAmount,
          dueAmount: meta.dueAmount,
          totalFee: meta.totalFee,
          kistExpression: meta.kistExpression
        });
        setTimeout(() => {
          setScanAlert(null);
          setIsProcessingScan(false);
        }, 2400);
      } else {
        if (isScannerOpen) await stopScanner();
        setCurrentVerification(meta);
        setIsProcessingScan(false);
      }
      return;
    }

    // 5. EXPIRED
    if (meta && !meta.isActive) {
      const endLabel = meta.latest?.endDate ? new Date(meta.latest.endDate).toLocaleDateString('en-IN') : 'No Active Plan';
      addLog('EXPIRED', `Ended: ${endLabel}`);
      playScanTone('EXPIRED');
      if (isAutoScan && isScannerOpen) {
        setScanAlert({
          type: 'WARNING',
          message: 'MEMBERSHIP EXPIRED',
          subtext: `${member.name} • Ended: ${endLabel}`,
          member,
          seatNumber: meta.seatNumber,
          expiryDate: meta.latest?.endDate,
          scannedDisplayNumber,
          totalSessionScans: nextTotalScans,
          receiptNo: meta.latest?.receiptNo
        });
        setTimeout(() => {
          setScanAlert(null);
          setIsProcessingScan(false);
        }, 2600);
      } else {
        if (isScannerOpen) await stopScanner();
        setCurrentVerification(meta);
        setIsProcessingScan(false);
      }
      return;
    }

    // 6. ACTIVE (SUCCESS)
    if (meta && meta.isActive) {
      addLog('ACTIVE', `Verified Access • ${scannedDisplayNumber}`);
      playScanTone('SUCCESS');
      if (isAutoScan && isScannerOpen) {
        setScanAlert({
          type: 'SUCCESS',
          message: 'VERIFIED ACTIVE',
          subtext: `${member.name} • ${scannedDisplayNumber}`,
          member,
          seatNumber: meta.seatNumber,
          expiryDate: meta.latest?.endDate,
          scannedDisplayNumber,
          totalSessionScans: nextTotalScans,
          receiptNo: meta.latest?.receiptNo
        });
        setTimeout(() => {
          setScanAlert(null);
          setIsProcessingScan(false);
        }, 1800);
      } else {
        if (isScannerOpen) await stopScanner();
        setCurrentVerification(meta);
        setIsProcessingScan(false);
      }
    }
  };

  const handleManualSelectMember = (user: User) => {
    handleSuccessfulScan(user.id);
    setManualSearchQuery('');
    switchDeckCard('VERIFY');
  };

  // Inspect a member from the Session Sheet directly in Card 1 without creating a duplicate scan entry
  const handleInspectRecordCard = (userId: string) => {
    const priorScans = sessionLogs.filter(log => log.userId === userId);
    const preferredReceipt = priorScans[0]?.receiptNo;
    const preferredBooking = preferredReceipt
      ? (bookings || []).find(b => b.userId === userId && String(b.receiptNo || '') === String(preferredReceipt))
      : undefined;
    const meta = getMemberMeta(userId, priorScans.slice(1), preferredBooking, priorScans[0]?.scannedDisplayNumber, preferredReceipt);
    if (meta) {
      meta.scanCount = Math.max(1, priorScans.length);
      meta.isDuplicate = priorScans.length > 1;
      setCurrentVerification(meta);
      switchDeckCard('VERIFY');
    }
  };

  const handleFileScan = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const Html5QrcodeClass = getHtml5QrcodeClass();
    if (!Html5QrcodeClass) return;
    setIsFileScanning(true);
    const html5QrCode = new Html5QrcodeClass(scannerContainerId);
    try {
      const result = await html5QrCode.scanFile(file, true);
      await handleSuccessfulScan(result);
    } catch {
      setDialogConfig({
        isOpen: true,
        type: 'ERROR',
        title: 'QR Read Failed',
        message: 'Image me se QR scan nahi ho paya. Kripya clear QR image upload karein.'
      });
    } finally {
      setIsFileScanning(false);
      e.target.value = '';
    }
  };

  const startScanner = async (overrideCameraId?: string) => {
    if (scannerLockRef.current) return;
    setIsScannerOpen(true);
    setIsCameraLoading(true);
    setCameraError(null);
    setScanAlert(null);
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
        try {
          const devices = await Html5QrcodeClass.getCameras();
          if (devices && devices.length > 0) {
            setCameras(devices.map((d: any, idx: number) => ({ id: d.id, label: d.label || `Camera ${idx + 1}` })));
          }
        } catch {}

        const html5QrCode = new Html5QrcodeClass(scannerContainerId);
        scannerRef.current = html5QrCode;
        const targetCam = overrideCameraId || selectedCameraId;

        if (targetCam) {
          const qrboxFunction = (w: number, h: number) => {
            const box = Math.max(Math.floor(Math.min(w, h) * 0.75), 180);
            return { width: box, height: box };
          };
          await html5QrCode.start(
            targetCam,
            { fps: 25, qrbox: qrboxFunction, aspectRatio: 1.0 },
            async (decodedText: string) => {
              await handleSuccessfulScan(decodedText);
            },
            () => {}
          );
        } else {
          await startHtml5Camera(html5QrCode, async (decodedText: string) => {
            await handleSuccessfulScan(decodedText);
          });
        }
        setIsCameraLoading(false);
      } catch (err: any) {
        console.error('CheckingMembers scanner start error:', err);
        setIsCameraLoading(false);
        setCameraError(err?.message || 'Camera permission denied or unavailable.');
      }
    }, 280);
  };

  const handleCameraSwitch = async (newCamId: string) => {
    setSelectedCameraId(newCamId);
    if (scannerRef.current) {
      try {
        if (scannerRef.current.isScanning) await scannerRef.current.stop();
        await scannerRef.current.clear();
      } catch {}
      scannerRef.current = null;
    }
    await startScanner(newCamId);
  };

  const restartScanner = async () => {
    setScanAlert(null);
    setIsProcessingScan(false);
    if (scannerRef.current && !scannerRef.current.isScanning) {
      await startScanner(selectedCameraId || undefined);
    }
  };

  // Draggable Dock Pointer Handlers
  const onPointerDown = (e: React.PointerEvent) => {
    const target = e.target as HTMLElement;
    if (target.closest('button')) return;
    if (!dockRef.current) return;
    setIsDragging(true);
    dragMovedRef.current = false;
    dragStartOffset.current = { x: e.clientX - buttonPos.x, y: e.clientY - buttonPos.y };
    dockRef.current.setPointerCapture(e.pointerId);
  };

  const onPointerMove = (e: React.PointerEvent) => {
    if (!isDragging) return;
    dragMovedRef.current = true;
    const newX = e.clientX - dragStartOffset.current.x;
    const newY = e.clientY - dragStartOffset.current.y;
    setButtonPos({
      x: Math.max(8, Math.min(window.innerWidth - 240, newX)),
      y: Math.max(60, Math.min(window.innerHeight - 130, newY))
    });
  };

  const onPointerUp = (e: React.PointerEvent) => {
    if (!isDragging) return;
    setIsDragging(false);
    if (dockRef.current) {
      try {
        dockRef.current.releasePointerCapture(e.pointerId);
      } catch {}
    }
  };

  // Draggable Mini QR Scanner Window Handlers (Window-level pointer tracking for rock-solid touch & mouse drag)
  const onScannerPointerDown = (e: React.PointerEvent) => {
    const target = e.target as HTMLElement;
    if (target.closest('button') || target.closest('select') || target.closest('input') || target.closest('a')) return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.preventDefault();

    if (scannerCleanupRef.current) {
      scannerCleanupRef.current();
      scannerCleanupRef.current = null;
    }

    scannerDraggingRef.current = true;
    setIsDraggingScanner(true);
    scannerDragOffsetRef.current = {
      x: e.clientX - scannerModalPosRef.current.x,
      y: e.clientY - scannerModalPosRef.current.y
    };

    const handleMove = (ev: PointerEvent) => {
      if (!scannerDraggingRef.current) return;
      if (ev.cancelable) ev.preventDefault();
      const width = scannerModalRef.current?.offsetWidth || 310;
      const height = scannerModalRef.current?.offsetHeight || 140;
      const rawX = ev.clientX - scannerDragOffsetRef.current.x;
      const rawY = ev.clientY - scannerDragOffsetRef.current.y;
      const nextPos = clampScannerPos(rawX, rawY, width, height);
      scannerModalPosRef.current = nextPos;

      if (scannerRafRef.current === null) {
        scannerRafRef.current = window.requestAnimationFrame(() => {
          scannerRafRef.current = null;
          setScannerModalPos({ ...scannerModalPosRef.current });
        });
      }
    };

    const handleEnd = () => {
      if (!scannerDraggingRef.current) return;
      scannerDraggingRef.current = false;
      setIsDraggingScanner(false);
      if (scannerRafRef.current !== null) {
        window.cancelAnimationFrame(scannerRafRef.current);
        scannerRafRef.current = null;
      }
      setScannerModalPos({ ...scannerModalPosRef.current });
      try {
        localStorage.setItem('s100_checking_mini_scanner_pos_v1', JSON.stringify(scannerModalPosRef.current));
      } catch {}
      cleanup();
    };

    const cleanup = () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleEnd);
      window.removeEventListener('pointercancel', handleEnd);
      scannerCleanupRef.current = null;
    };

    scannerCleanupRef.current = cleanup;
    window.addEventListener('pointermove', handleMove, { passive: false });
    window.addEventListener('pointerup', handleEnd);
    window.addEventListener('pointercancel', handleEnd);
  };

  const resetScannerPosition = () => {
    const width = scannerModalRef.current?.offsetWidth || 310;
    const nextPos = clampScannerPos(Math.max(10, window.innerWidth - width - 16), 78, width, 140);
    scannerModalPosRef.current = nextPos;
    setScannerModalPos(nextPos);
    try {
      localStorage.setItem('s100_checking_mini_scanner_pos_v1', JSON.stringify(nextPos));
    } catch {}
  };

  const openPayKistModal = (
    booking: Booking,
    memberName: string,
    memberPhone: string,
    seatNumber?: string
  ) => {
    const totalFee = getBookingTotalFee(booking);
    const paidAmount = getBookingPaidAmount(booking);
    const dueAmount = getBookingDueAmount(booking);
    if (dueAmount <= 0) return;

    setPayKistModal({
      booking,
      memberName,
      memberPhone,
      totalFee,
      paidAmount,
      dueAmount,
      seatNumber
    });
    setPayKistAmount(String(dueAmount));
    setPayKistMode('CASH');
    setPayKistCash(String(dueAmount));
    setPayKistOnline('0');
    setPayKistNextDueDate(booking.nextDueDate || '');
    setPayKistNotes('Checking Desk Kist Recovery');
  };

  const handleSubmitPayKist = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payKistModal || isSubmittingKist) return;

    const amt = Math.round(Number(payKistAmount || 0));
    if (!Number.isFinite(amt) || amt <= 0) {
      setDialogConfig({
        isOpen: true,
        type: 'ERROR',
        title: 'अमान्य राशि (Invalid Amount)',
        message: 'कृपया ₹0 से अधिक राशि दर्ज करें।'
      });
      return;
    }
    if (amt > payKistModal.dueAmount) {
      setDialogConfig({
        isOpen: true,
        type: 'ERROR',
        title: 'राशि अधिक है (Exceeds Due)',
        message: `बकाया राशि केवल ₹${payKistModal.dueAmount} है। इससे अधिक राशि दर्ज नहीं की जा सकती।`
      });
      return;
    }

    const cashAmt = payKistMode === 'SPLIT' ? Math.round(Number(payKistCash || 0)) : payKistMode === 'CASH' ? amt : 0;
    const onlineAmt = payKistMode === 'SPLIT' ? Math.round(Number(payKistOnline || 0)) : payKistMode === 'ONLINE' ? amt : 0;
    if (payKistMode === 'SPLIT' && cashAmt + onlineAmt !== amt) {
      setDialogConfig({
        isOpen: true,
        type: 'ERROR',
        title: 'Split Amount Mismatch',
        message: `Cash (₹${cashAmt}) + Online (₹${onlineAmt}) कुल ₹${amt} के बराबर होना चाहिए।`
      });
      return;
    }

    setIsSubmittingKist(true);
    try {
      await MockDb.recordInstallmentPayment({
        bookingId: payKistModal.booking.id,
        amount: amt,
        paymentMode: payKistMode,
        cashAmount: cashAmt,
        onlineAmount: onlineAmt,
        nextDueDate: amt < payKistModal.dueAmount ? payKistNextDueDate : undefined,
        notes: payKistNotes.trim() || 'Checking Desk Installment Payment',
        adminId: currentUser?.id || 'CHECKING_DESK',
        adminName: currentUser?.name || 'Checking Desk'
      });

      const newPaid = payKistModal.paidAmount + amt;
      const newDue = Math.max(0, payKistModal.dueAmount - amt);

      setCurrentVerification(prev =>
        prev && prev.latest?.id === payKistModal.booking.id
          ? {
              ...prev,
              paidAmount: newPaid,
              dueAmount: newDue
            }
          : prev
      );

      setScanAlert(prev =>
        prev && (prev.bookingId === payKistModal.booking.id || prev.receiptNo === payKistModal.booking.receiptNo)
          ? {
              ...prev,
              paidAmount: newPaid,
              dueAmount: newDue,
              message: newDue <= 0 ? 'INSTALLMENT • FULL PAID ✓' : `INSTALLMENT • DUE ₹${newDue}`
            }
          : prev
      );

      if (onRefresh) {
        await onRefresh();
      }
      setPayKistModal(null);
      setDialogConfig({
        isOpen: true,
        type: 'INFO',
        title: 'किश्त जमा सफल (Payment Recorded)',
        message: `${payKistModal.memberName} की ₹${amt.toLocaleString('en-IN')} किश्त सफलतापूर्वक जमा हो गई। शेष बकाया: ₹${newDue.toLocaleString('en-IN')}`
      });
    } catch (err: any) {
      setDialogConfig({
        isOpen: true,
        type: 'ERROR',
        title: 'किश्त जमा विफल (Failed)',
        message: err?.message || 'Could not record installment payment.'
      });
    } finally {
      setIsSubmittingKist(false);
    }
  };


  const handleDownloadAuditReportJPG = async () => {
    const el = document.getElementById('checking-audit-report-export');
    if (!el) return;
    setIsExportingJpg(true);
    try {
      const dateStr = new Date().toISOString().slice(0, 10);
      await safeHtml2Jpg(el, {
        filename: `S100_Checking_Audit_${reportFilter}_${dateStr}.jpg`,
        scale: 2,
        quality: 0.95,
        backgroundColor: '#ffffff'
      });
    } catch (e: any) {
      setDialogConfig({
        isOpen: true,
        type: 'ERROR',
        title: 'JPG Export Failed',
        message: e?.message || 'Could not generate Checking Audit Report JPG.'
      });
    } finally {
      setIsExportingJpg(false);
    }
  };

  /**
   * Builds the self-contained A4 HTML & CSS string for Checking Members Audit Report
   */
  const buildCheckingAuditPrintHtml = (includeStandaloneToolbar = false): { styles: string; bodyHtml: string; fullHtml: string } => {
    const recordsToPrint = filteredReportRecords.length > 0 ? filteredReportRecords : auditRecords;
    const appName = escapeHtml(appSettings?.app_name || 'SUPER 100 LIBRARY');
    const generatedTime = escapeHtml(formatExactISTTime(new Date().toISOString()));

    const tempMembers = auditRecords.filter(r => r.isTemporary);
    const instMembers = auditRecords.filter(r => r.isInstallment);
    const cancelMembers = auditRecords.filter(r => r.isCancelled);
    const dupMembers = auditRecords.filter(r => r.isDuplicate);
    const expMembers = auditRecords.filter(r => r.memberStatus === 'EXPIRED');

    const renderAvatarHtml = (photoUrl: string, name: string, borderColor = '#cbd5e1') => {
      const initial = escapeHtml((name || 'M').charAt(0).toUpperCase());
      if (photoUrl) {
        return `<div class="avatar-box" style="border-color:${borderColor};">
          <img src="${escapeHtml(photoUrl)}" alt="${escapeHtml(name)}" referrerpolicy="no-referrer" onerror="this.style.display='none';this.nextElementSibling.style.display='flex';" />
          <span class="avatar-fallback" style="display:none;">${initial}</span>
        </div>`;
      }
      return `<div class="avatar-box" style="border-color:${borderColor};"><span class="avatar-fallback">${initial}</span></div>`;
    };

    const tempSectionHtml =
      (reportFilter === 'ALL' || reportFilter === 'TEMPORARY') && tempMembers.length > 0
        ? `
        <div class="section-block section-temp">
          <div class="section-header">
            <span class="section-title">★ TEMPORARY MEMBERS &amp; SHORT-TERM PASSES (अस्थायी सदस्य विवरण)</span>
            <span class="section-pill pill-temp">${tempMembers.length} Temporary Members • Paid ₹${auditStats.temporaryPaidTotal.toLocaleString('en-IN')}</span>
          </div>
          <div class="dossier-grid">
            ${tempMembers
              .map(r => {
                const td = r.tempDetails;
                const datesLabel =
                  td?.selectedDates && td.selectedDates.length > 1
                    ? `Selected Dates (${td.selectedDates.length}d): ${td.selectedDates.slice(0, 5).join(', ')}${td.selectedDates.length > 5 ? '...' : ''}`
                    : `${formatDateShortIST(td?.startDate || r.latestBooking?.startDate)} → ${formatDateShortIST(td?.endDate || r.latestBooking?.endDate)}`;
                return `
                  <div class="dossier-card card-temp">
                    ${renderAvatarHtml(r.photoUrl, r.name, '#0891b2')}
                    <div class="dossier-body">
                      <div class="dossier-row-top">
                        <strong class="member-name">${escapeHtml(r.name)}</strong>
                        <span class="badge badge-temp">${escapeHtml(td?.passTypeLabel || 'TEMPORARY PASS')}</span>
                      </div>
                      <div class="meta-line">Mobile: <strong>${escapeHtml(r.phone)}</strong> • Seat: <strong>${escapeHtml(r.seatNumber ? `#${r.seatNumber}` : 'Floating / Unassigned')}</strong> (${escapeHtml(td?.studyZone || r.cabinId || 'Main Hall')})</div>
                      <div class="meta-line">Shift: <strong>${escapeHtml(td?.shiftLabel || 'Full Day')}</strong> • Slot: <strong>${escapeHtml(td?.timeSlot || 'Standard')}</strong></div>
                      <div class="meta-line">Validity: <strong>${escapeHtml(datesLabel)}</strong> (${td?.totalDays || 1} Days)</div>
                      <div class="meta-line highlight-cyan">Paid Fee: <strong>₹${Number(td?.paidAmount ?? r.paidAmount).toLocaleString('en-IN')}</strong> (${escapeHtml(td?.paymentMode || 'CASH')}) • Rcpt #<strong>${escapeHtml(td?.receiptNo || r.latestBooking?.receiptNo || 'TEMP')}</strong> • Status: <strong>${escapeHtml(r.memberStatus)}</strong></div>
                    </div>
                  </div>
                `;
              })
              .join('')}
          </div>
        </div>`
        : '';

    const instSectionHtml =
      reportViewMode === 'DETAILED' &&
      (reportFilter === 'ALL' || reportFilter === 'INSTALLMENTS') &&
      instMembers.length > 0
        ? `
        <div class="section-block section-inst">
          <div class="section-header">
            <span class="section-title">💳 FEE INSTALLMENT MEMBERS &amp; KIST BREAKDOWN (किश्त विवरण)</span>
            <span class="section-pill pill-inst">${instMembers.length} Accounts • Total Pending Due ₹${auditStats.totalInstallmentDue.toLocaleString('en-IN')}</span>
          </div>
          <div class="dossier-grid">
            ${instMembers
              .map(
                r => `
                <div class="dossier-card card-inst">
                  ${renderAvatarHtml(r.photoUrl, r.name, '#7e22ce')}
                  <div class="dossier-body">
                    <div class="dossier-row-top">
                      <strong class="member-name">${escapeHtml(r.name)}</strong>
                      <span class="badge ${r.dueAmount > 0 ? 'badge-expired' : 'badge-active'}">${
                  r.dueAmount > 0 ? `DUE ₹${r.dueAmount}` : 'PAID FULL'
                }</span>
                    </div>
                    <div class="meta-line">${escapeHtml(r.phone)} ${r.seatNumber ? `• Seat #${escapeHtml(r.seatNumber)}` : ''} ${r.latestBooking?.receiptNo ? `• Rcpt #${escapeHtml(r.latestBooking.receiptNo)}` : ''}</div>
                    <div class="meta-line highlight-purple">Total: ₹${r.totalFee.toLocaleString('en-IN')} • Paid: ₹${r.paidAmount.toLocaleString('en-IN')} ${r.kistExpression ? `[Kist: ${escapeHtml(r.kistExpression)}]` : ''}</div>
                    <div class="meta-line">${r.nextDueDate ? `Next Due: ${escapeHtml(r.nextDueDate)}` : 'No Next Due'} ${r.installmentNotes ? `• Note: ${escapeHtml(r.installmentNotes)}` : ''}</div>
                  </div>
                </div>`
              )
              .join('')}
          </div>
        </div>`
        : '';

    const cancelSectionHtml =
      reportViewMode === 'DETAILED' &&
      (reportFilter === 'ALL' || reportFilter === 'CANCELLED') &&
      cancelMembers.length > 0
        ? `
        <div class="section-block section-cancel">
          <div class="section-header">
            <span class="section-title">🚫 CANCELLED RECEIPTS &amp; REFUNDS</span>
            <span class="section-pill pill-cancel">${cancelMembers.length} Cancelled</span>
          </div>
          <div class="dossier-grid">
            ${cancelMembers
              .map(
                r => `
                <div class="dossier-card card-cancel">
                  ${renderAvatarHtml(r.photoUrl, r.name, '#dc2626')}
                  <div class="dossier-body">
                    <div class="dossier-row-top">
                      <strong class="member-name">${escapeHtml(r.name)}</strong>
                      <span class="badge badge-cancel">CANCELLED</span>
                    </div>
                    <div class="meta-line">${escapeHtml(r.phone)} • Rcpt #${escapeHtml(r.latestBooking?.receiptNo || 'N/A')} ${r.seatNumber ? `• Seat #${escapeHtml(r.seatNumber)}` : ''}</div>
                    <div class="meta-line highlight-red">Refund Issued: ₹${r.refundAmount.toLocaleString('en-IN')} ${r.cancellationReason ? `• Reason: ${escapeHtml(r.cancellationReason)}` : ''}</div>
                  </div>
                </div>`
              )
              .join('')}
          </div>
        </div>`
        : '';

    const dupSectionHtml =
      reportViewMode === 'DETAILED' &&
      (reportFilter === 'ALL' || reportFilter === 'DUPLICATE') &&
      dupMembers.length > 0
        ? `
        <div class="section-block section-dup">
          <div class="section-header">
            <span class="section-title">⚠️ DUPLICATE SCAN ALERTS &amp; TIMESTAMPS</span>
            <span class="section-pill pill-dup">${dupMembers.length} Members (${auditStats.duplicateEvents} Repeats)</span>
          </div>
          <div class="dossier-grid">
            ${dupMembers
              .map(
                r => `
                <div class="dossier-card card-dup">
                  ${renderAvatarHtml(r.photoUrl, r.name, '#d97706')}
                  <div class="dossier-body">
                    <div class="dossier-row-top">
                      <strong class="member-name">${escapeHtml(r.name)}</strong>
                      <span class="badge badge-dup">${r.scanCount}x SCANS</span>
                    </div>
                    <div class="meta-line">${escapeHtml(r.phone)} ${r.seatNumber ? `• Seat #${escapeHtml(r.seatNumber)}` : ''}</div>
                    <div class="meta-line">1st Scan: ${escapeHtml(formatExactISTTime(r.firstScanTime))}</div>
                    <div class="meta-line highlight-amber">Repeats: ${escapeHtml(
                      r.duplicateTimestamps.map((ts, i) => `#${i + 2} (${formatClockOnlyIST(ts)})`).join(', ')
                    )}</div>
                  </div>
                </div>`
              )
              .join('')}
          </div>
        </div>`
        : '';

    const expSectionHtml =
      reportViewMode === 'DETAILED' &&
      (reportFilter === 'ALL' || reportFilter === 'EXPIRED') &&
      expMembers.length > 0
        ? `
        <div class="section-block section-exp">
          <div class="section-header">
            <span class="section-title">🔴 EXPIRED MEMBERS DOSSIER (नवीनीकरण आवश्यक)</span>
            <span class="section-pill pill-exp">${expMembers.length} Expired</span>
          </div>
          <div class="dossier-grid">
            ${expMembers
              .map(
                r => `
                <div class="dossier-card card-exp">
                  ${renderAvatarHtml(r.photoUrl, r.name, '#e11d48')}
                  <div class="dossier-body">
                    <div class="dossier-row-top">
                      <strong class="member-name">${escapeHtml(r.name)}</strong>
                      <span class="badge badge-expired">EXPIRED</span>
                    </div>
                    <div class="meta-line">${escapeHtml(r.phone)} • ${r.seatNumber ? `Seat #${escapeHtml(r.seatNumber)}` : 'No Seat'}</div>
                    <div class="meta-line highlight-red">Ended: ${escapeHtml(
                      r.latestBooking?.endDate ? formatDateShortIST(r.latestBooking.endDate) : 'No Active Plan'
                    )} ${r.daysDelta > -900 && r.daysDelta <= 0 ? `(${Math.abs(r.daysDelta)}d overdue)` : ''}</div>
                  </div>
                </div>`
              )
              .join('')}
          </div>
        </div>`
        : '';

    const tableRowsHtml = recordsToPrint
      .map((r, idx) => {
        const rowClass = r.isCancelled
          ? 'row-cancel'
          : r.isTemporary
          ? 'row-temp'
          : r.isInstallment
          ? 'row-inst'
          : r.isDuplicate
          ? 'row-dup'
          : r.memberStatus === 'EXPIRED'
          ? 'row-exp'
          : 'row-active';

        const statusBadge = r.isCancelled
          ? `<span class="badge badge-cancel">CANCELLED</span>`
          : r.memberStatus === 'ACTIVE'
          ? `<span class="badge badge-active">APPROVED ACTIVE</span>`
          : `<span class="badge badge-expired">EXPIRED</span>`;

        const tempBadge = r.isTemporary
          ? `<span class="badge badge-temp" style="margin-top:3px;">TEMPORARY PASS</span>`
          : `<span class="badge badge-perm" style="margin-top:3px;">PERMANENT</span>`;

        const instBadge = r.isInstallment
          ? `<span class="badge badge-inst" style="margin-top:3px;">KIST ${r.dueAmount > 0 ? `(DUE ₹${r.dueAmount})` : '(PAID)'}</span>`
          : '';

        const dupBadge = r.isDuplicate
          ? `<span class="badge badge-dup" style="margin-top:3px;">DUPLICATE (${r.scanCount}x)</span>`
          : '';

        const td = r.tempDetails;
        const tempInfoHtml = r.isTemporary
          ? `<div class="highlight-cyan" style="margin-top:3px;">
               <strong>${escapeHtml(td?.passTypeLabel || 'Temporary Plan')}</strong> • Shift: ${escapeHtml(td?.shiftLabel || 'Full Day')} (${escapeHtml(td?.timeSlot || 'Standard')})<br/>
               Zone: ${escapeHtml(td?.studyZone || r.cabinId || 'Main Hall')} • Valid: ${escapeHtml(formatDateShortIST(td?.startDate || r.latestBooking?.startDate))} → ${escapeHtml(formatDateShortIST(td?.endDate || r.latestBooking?.endDate))} (${td?.totalDays || 1}d) • Paid: <strong>₹${Number(td?.paidAmount ?? r.paidAmount).toLocaleString('en-IN')}</strong> (${escapeHtml(td?.paymentMode || 'CASH')})
             </div>`
          : '';

        const instInfoHtml = r.isInstallment
          ? `<div class="highlight-purple" style="margin-top:3px;">
               Total ₹${r.totalFee.toLocaleString('en-IN')} · Paid ₹${r.paidAmount.toLocaleString('en-IN')} ${
              r.kistExpression ? `[${escapeHtml(r.kistExpression)}]` : ''
            } · Due ₹${r.dueAmount.toLocaleString('en-IN')} ${r.nextDueDate ? `(Due: ${escapeHtml(r.nextDueDate)})` : ''}
             </div>`
          : '';

        const cancelInfoHtml = r.isCancelled
          ? `<div class="highlight-red" style="margin-top:3px;">
               Refund ₹${r.refundAmount.toLocaleString('en-IN')} ${r.cancellationReason ? `• ${escapeHtml(r.cancellationReason)}` : ''}
             </div>`
          : '';

        const dupTimesHtml =
          r.duplicateTimestamps.length > 0
            ? `<div class="highlight-amber" style="margin-top:3px;">
                 ${r.duplicateTimestamps.map((dt, dIdx) => `Dup #${dIdx + 2}: ${escapeHtml(formatClockOnlyIST(dt))}`).join('<br/>')}
               </div>`
            : '';

        return `
          <tr class="${rowClass}">
            <td class="col-num">${idx + 1}</td>
            <td class="col-member">
              <div class="member-cell">
                ${renderAvatarHtml(r.photoUrl, r.name)}
                <div>
                  <div class="member-name">${escapeHtml(r.name)}</div>
                  <div class="member-phone">${escapeHtml(r.phone)}</div>
                </div>
              </div>
            </td>
            <td class="col-status">
              <div class="badge-stack">
                ${statusBadge}
                ${tempBadge}
                ${instBadge}
                ${dupBadge}
              </div>
            </td>
            <td class="col-details">
              <div><strong>${r.seatNumber ? `Seat #${escapeHtml(r.seatNumber)}` : 'Unassigned'}</strong> ${r.cabinId ? `(${escapeHtml(r.cabinId)})` : ''}</div>
              <div class="meta-line">Valid Till: <strong>${escapeHtml(
                r.tempDetails?.endDate
                  ? formatDateShortIST(r.tempDetails.endDate)
                  : r.latestBooking?.endDate
                  ? formatDateShortIST(r.latestBooking.endDate)
                  : 'No Plan Found'
              )}</strong> • Rcpt #<strong>${escapeHtml(r.tempDetails?.receiptNo || r.latestBooking?.receiptNo || 'N/A')}</strong> • Mgr: ${escapeHtml(r.approvedBy)}</div>
              ${tempInfoHtml}
              ${instInfoHtml}
              ${cancelInfoHtml}
            </td>
            <td class="col-scans">
              <div><strong>1st:</strong> ${escapeHtml(formatExactISTTime(r.firstScanTime))}</div>
              <div><strong>Total Scans:</strong> ${r.scanCount}x</div>
              ${dupTimesHtml}
            </td>
          </tr>
        `;
      })
      .join('');

    const styles = `
      @page {
        size: A4 portrait;
        margin: 10mm;
      }
      * {
        box-sizing: border-box;
        -webkit-print-color-adjust: exact !important;
        print-color-adjust: exact !important;
      }
      body, #print-root-portal {
        font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
        background: #ffffff !important;
        color: #0f172a !important;
        margin: 0;
        padding: 0;
        font-size: 11px;
        line-height: 1.38;
      }
      .no-print-bar {
        background: #0f172a;
        color: #ffffff;
        padding: 12px 20px;
        display: flex;
        justify-content: space-between;
        align-items: center;
        margin-bottom: 16px;
        border-radius: 10px;
      }
      .no-print-btn {
        background: #0d9488;
        color: #ffffff;
        border: none;
        padding: 8px 18px;
        border-radius: 8px;
        font-weight: 900;
        font-size: 12px;
        text-transform: uppercase;
        cursor: pointer;
      }
      @media print {
        .no-print-bar {
          display: none !important;
        }
      }
      .report-page {
        width: 100%;
        max-width: 100%;
        padding: 4px;
        background: #ffffff !important;
        color: #0f172a !important;
      }
      .report-header {
        display: flex;
        justify-content: space-between;
        align-items: flex-start;
        border-bottom: 2.5px solid #0f172a;
        padding-bottom: 10px;
        margin-bottom: 12px;
      }
      .brand-overline {
        font-size: 9.5px;
        font-weight: 900;
        letter-spacing: 0.16em;
        text-transform: uppercase;
        color: #4338ca;
      }
      .report-main-title {
        font-size: 18px;
        font-weight: 900;
        text-transform: uppercase;
        color: #0f172a;
        margin: 2px 0;
      }
      .report-subtitle {
        font-size: 10.5px;
        font-weight: 700;
        color: #475569;
      }
      .header-meta {
        text-align: right;
        font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
        font-size: 10px;
        color: #334155;
      }
      .kpi-grid {
        display: grid;
        grid-template-columns: repeat(7, 1fr);
        gap: 6px;
        margin-bottom: 14px;
        page-break-inside: avoid;
        break-inside: avoid;
      }
      .kpi-card {
        border: 1px solid #cbd5e1;
        border-radius: 8px;
        padding: 6px 8px;
        background: #f8fafc;
      }
      .kpi-label {
        font-size: 8.5px;
        font-weight: 900;
        text-transform: uppercase;
        letter-spacing: 0.05em;
        color: #475569;
      }
      .kpi-val {
        font-size: 15px;
        font-weight: 900;
        color: #0f172a;
        margin-top: 2px;
      }
      .kpi-sub {
        font-size: 8.5px;
        font-weight: 700;
        color: #64748b;
      }
      .kpi-active { background: #ecfdf5; border-color: #6ee7b7; }
      .kpi-active .kpi-label, .kpi-active .kpi-val, .kpi-active .kpi-sub { color: #065f46; }
      .kpi-temp { background: #ecfeff; border-color: #67e8f9; }
      .kpi-temp .kpi-label, .kpi-temp .kpi-val, .kpi-temp .kpi-sub { color: #155e75; }
      .kpi-inst { background: #faf5ff; border-color: #d8b4fe; }
      .kpi-inst .kpi-label, .kpi-inst .kpi-val, .kpi-inst .kpi-sub { color: #581c87; }
      .kpi-cancel { background: #fef2f2; border-color: #fca5a5; }
      .kpi-cancel .kpi-label, .kpi-cancel .kpi-val, .kpi-cancel .kpi-sub { color: #991b1b; }
      .kpi-exp { background: #fff1f2; border-color: #fda4af; }
      .kpi-exp .kpi-label, .kpi-exp .kpi-val, .kpi-exp .kpi-sub { color: #9f1239; }
      .kpi-dup { background: #fffbeb; border-color: #fcd34d; }
      .kpi-dup .kpi-label, .kpi-dup .kpi-val, .kpi-dup .kpi-sub { color: #92400e; }

      .section-block {
        border-radius: 10px;
        padding: 10px;
        margin-bottom: 12px;
        border: 1.5px solid #cbd5e1;
        page-break-inside: avoid;
        break-inside: avoid;
      }
      .section-temp { background: #ecfeff; border-color: #22d3ee; }
      .section-inst { background: #faf5ff; border-color: #c084fc; }
      .section-cancel { background: #fef2f2; border-color: #f87171; }
      .section-dup { background: #fffbeb; border-color: #fbbf24; }
      .section-exp { background: #fff1f2; border-color: #fb7185; }

      .section-header {
        display: flex;
        justify-content: space-between;
        align-items: center;
        border-bottom: 1px solid rgba(15, 23, 42, 0.12);
        padding-bottom: 6px;
        margin-bottom: 8px;
      }
      .section-title {
        font-size: 10.5px;
        font-weight: 900;
        text-transform: uppercase;
        letter-spacing: 0.05em;
      }
      .section-pill {
        font-size: 9px;
        font-weight: 900;
        padding: 2px 7px;
        border-radius: 999px;
        background: #ffffff;
        border: 1px solid rgba(15, 23, 42, 0.2);
      }
      .dossier-grid {
        display: grid;
        grid-template-columns: repeat(2, 1fr);
        gap: 8px;
      }
      .dossier-card {
        background: #ffffff;
        border: 1px solid #cbd5e1;
        border-radius: 8px;
        padding: 7px 8px;
        display: flex;
        gap: 8px;
        align-items: flex-start;
        page-break-inside: avoid;
        break-inside: avoid;
      }
      .dossier-body {
        flex: 1;
        min-width: 0;
      }
      .dossier-row-top {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 4px;
        margin-bottom: 2px;
      }
      .avatar-box {
        width: 36px;
        height: 36px;
        border-radius: 7px;
        overflow: hidden;
        background: #e2e8f0;
        border: 1.5px solid #94a3b8;
        display: flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
      }
      .avatar-box img {
        width: 100%;
        height: 100%;
        object-fit: cover;
        display: block;
      }
      .avatar-fallback {
        font-size: 13px;
        font-weight: 900;
        color: #1e293b;
        display: flex;
        align-items: center;
        justify-content: center;
        width: 100%;
        height: 100%;
      }
      .member-name {
        font-size: 11px;
        font-weight: 900;
        text-transform: uppercase;
        color: #0f172a;
      }
      .member-phone {
        font-size: 9.5px;
        font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
        color: #475569;
      }
      .meta-line {
        font-size: 9.5px;
        color: #334155;
        margin-top: 1.5px;
      }
      .highlight-cyan { color: #0e7490; font-size: 9.5px; font-weight: 700; }
      .highlight-purple { color: #6b21a8; font-size: 9.5px; font-weight: 700; }
      .highlight-red { color: #b91c1c; font-size: 9.5px; font-weight: 700; }
      .highlight-amber { color: #92400e; font-size: 9.5px; font-weight: 700; }

      .badge {
        display: inline-block;
        padding: 1.5px 6px;
        border-radius: 999px;
        font-size: 8px;
        font-weight: 900;
        text-transform: uppercase;
        letter-spacing: 0.04em;
        white-space: nowrap;
      }
      .badge-active { background: #059669; color: #ffffff; }
      .badge-temp { background: #0891b2; color: #ffffff; }
      .badge-perm { background: #e2e8f0; color: #334155; }
      .badge-inst { background: #7e22ce; color: #ffffff; }
      .badge-cancel { background: #dc2626; color: #ffffff; }
      .badge-expired { background: #e11d48; color: #ffffff; }
      .badge-dup { background: #f59e0b; color: #0f172a; }

      .register-heading {
        font-size: 11px;
        font-weight: 900;
        text-transform: uppercase;
        letter-spacing: 0.06em;
        color: #0f172a;
        margin: 10px 0 6px 0;
      }
      table.audit-table {
        width: 100%;
        border-collapse: collapse;
        border: 1.5px solid #0f172a;
        font-size: 10px;
      }
      table.audit-table thead {
        display: table-header-group;
      }
      table.audit-table th {
        background: #0f172a !important;
        color: #ffffff !important;
        text-transform: uppercase;
        font-size: 8.5px;
        font-weight: 900;
        letter-spacing: 0.05em;
        padding: 6px 7px;
        text-align: left;
        border: 1px solid #334155;
      }
      table.audit-table td {
        padding: 6px 7px;
        border: 1px solid #cbd5e1;
        vertical-align: top;
      }
      table.audit-table tr {
        page-break-inside: avoid;
        break-inside: avoid;
      }
      .row-active { background: #f0fdf4; }
      .row-temp { background: #ecfeff; }
      .row-inst { background: #faf5ff; }
      .row-cancel { background: #fef2f2; }
      .row-dup { background: #fffbeb; }
      .row-exp { background: #fff1f2; }

      .col-num { width: 28px; font-weight: 900; font-family: monospace; color: #475569; text-align: center; }
      .col-member { width: 175px; }
      .col-status { width: 115px; }
      .col-details { width: auto; }
      .col-scans { width: 155px; font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; font-size: 9px; }

      .member-cell {
        display: flex;
        align-items: center;
        gap: 7px;
      }
      .badge-stack {
        display: flex;
        flex-direction: column;
        align-items: flex-start;
      }
      .report-footer {
        margin-top: 18px;
        padding-top: 10px;
        border-top: 1.5px dashed #94a3b8;
        display: flex;
        justify-content: space-between;
        align-items: flex-end;
        font-size: 9.5px;
        color: #475569;
        page-break-inside: avoid;
        break-inside: avoid;
      }
      .sig-box {
        border-top: 1px solid #0f172a;
        padding-top: 4px;
        width: 170px;
        text-align: center;
        font-weight: 800;
        color: #0f172a;
      }
    `;

    const standaloneBar = includeStandaloneToolbar
      ? `<div class="no-print-bar">
           <div>
             <strong>${appName} — Checking Members Printable A4 Sheet</strong>
             <div style="font-size:11px;color:#94a3b8;">Press Ctrl+P / Cmd+P or click Print Now to print on A4 paper.</div>
           </div>
           <button class="no-print-btn" onclick="window.print()">🖨️ Print Now</button>
         </div>`
      : '';

    const bodyHtml = `
      <div class="report-page">
        ${standaloneBar}
        <div class="report-header">
          <div>
            <div class="brand-overline">${appName} • OFFICIAL ACCESS &amp; TEMPORARY PASS VERIFICATION AUDIT</div>
            <div class="report-main-title">Member Verification &amp; Scan Audit Report</div>
            <div class="report-subtitle">Scope: ${escapeHtml(reportFilter)} • View: ${escapeHtml(reportViewMode)} • Permanent, Temporary Pass, Kist &amp; Duplicate Audit</div>
          </div>
          <div class="header-meta">
            <div><strong>Generated (IST)</strong></div>
            <div>${generatedTime}</div>
            <div>Total Records: <strong>${recordsToPrint.length}</strong></div>
          </div>
        </div>

        <div class="kpi-grid">
          <div class="kpi-card">
            <div class="kpi-label">Unique Checked</div>
            <div class="kpi-val">${auditStats.uniqueMembers}</div>
            <div class="kpi-sub">${auditStats.totalScans} total scans</div>
          </div>
          <div class="kpi-card kpi-active">
            <div class="kpi-label">Approved Active</div>
            <div class="kpi-val">${auditStats.activeCount}</div>
            <div class="kpi-sub">Valid Access</div>
          </div>
          <div class="kpi-card kpi-temp">
            <div class="kpi-label">Temporary Pass</div>
            <div class="kpi-val">${auditStats.temporaryCount}</div>
            <div class="kpi-sub">Paid ₹${auditStats.temporaryPaidTotal.toLocaleString('en-IN')}</div>
          </div>
          <div class="kpi-card kpi-inst">
            <div class="kpi-label">Kist / Inst</div>
            <div class="kpi-val">${auditStats.installmentCount}</div>
            <div class="kpi-sub">Due ₹${auditStats.totalInstallmentDue.toLocaleString('en-IN')}</div>
          </div>
          <div class="kpi-card kpi-cancel">
            <div class="kpi-label">Cancelled</div>
            <div class="kpi-val">${auditStats.cancelledCount}</div>
            <div class="kpi-sub">Voided Rcpt</div>
          </div>
          <div class="kpi-card kpi-exp">
            <div class="kpi-label">Expired</div>
            <div class="kpi-val">${auditStats.expiredCount}</div>
            <div class="kpi-sub">Renewal Due</div>
          </div>
          <div class="kpi-card kpi-dup">
            <div class="kpi-label">Duplicates</div>
            <div class="kpi-val">${auditStats.duplicateMembers}</div>
            <div class="kpi-sub">+${auditStats.duplicateEvents} repeats</div>
          </div>
        </div>

        ${tempSectionHtml}
        ${instSectionHtml}
        ${cancelSectionHtml}
        ${dupSectionHtml}
        ${expSectionHtml}

        <div class="register-heading">Complete Verification Register (${recordsToPrint.length} Members)</div>
        <table class="audit-table">
          <thead>
            <tr>
              <th class="col-num">#</th>
              <th class="col-member">Photo &amp; Member</th>
              <th class="col-status">Membership &amp; Pass</th>
              <th class="col-details">Seat, Temporary Pass, Fee &amp; Kist Details</th>
              <th class="col-scans">Exact Scan Timestamps (IST)</th>
            </tr>
          </thead>
          <tbody>
            ${tableRowsHtml}
          </tbody>
        </table>

        <div class="report-footer">
          <div>
            <strong>${appName}</strong> • Automated Biometric &amp; QR Verification Ledger<br/>
            Printed on ${generatedTime}
          </div>
          <div class="sig-box">Authorized Signatory / Auditor</div>
        </div>
      </div>
    `;

    const autoPrintScript = includeStandaloneToolbar
      ? `<script>window.onload = function() { setTimeout(function() { try { window.focus(); window.print(); } catch(e) {} }, 250); };</script>`
      : '';

    const fullHtml = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>${appName} - Checking Members Audit Report (${escapeHtml(reportFilter)})</title>
  <style>${styles}</style>
</head>
<body>
  ${bodyHtml}
  ${autoPrintScript}
</body>
</html>`;

    return { styles, bodyHtml, fullHtml };
  };

  /**
   * Downloads a standalone auto-printing A4 HTML Sheet (100% immune to any iframe print sandbox restrictions)
   */
  const handleDownloadPrintableHtml = () => {
    const recordsToPrint = filteredReportRecords.length > 0 ? filteredReportRecords : auditRecords;
    if (recordsToPrint.length === 0) return;
    const { fullHtml } = buildCheckingAuditPrintHtml(true);
    const blob = new Blob([fullHtml], { type: 'text/html;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const dateStr = new Date().toISOString().slice(0, 10);
    a.href = url;
    a.download = `S100_Print_Sheet_${reportFilter}_${dateStr}.html`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    setPrintStatusToast('📄 Printable A4 HTML Sheet downloaded! Open it to print immediately.');
    setTimeout(() => setPrintStatusToast(null), 5000);
  };

  /**
   * Multi-Layer Synchronous A4 Print Engine
   * 1. Synchronously populates `#print-root-portal` on `document.body` AND a dedicated print `iframe` so user-gesture activation is never lost.
   * 2. Immediately triggers `iframe.contentWindow.print()` and falls back to `window.print()`.
   * 3. When running inside a sandboxed preview iframe (`window.self !== window.top`) or Android WebView where browsers silently suppress modal print dialogs, automatically generates & downloads the Auto-Print Vector A4 PDF (`doc.autoPrint()`) so the user immediately gets their printable A4 report!
   */
  const handlePrintAuditReport = async () => {
    const recordsToPrint = filteredReportRecords.length > 0 ? filteredReportRecords : auditRecords;
    if (recordsToPrint.length === 0) {
      setDialogConfig({
        isOpen: true,
        type: 'WARNING',
        title: 'No Checked Members to Print',
        message: 'अभी तक कोई सदस्य स्कैन या चेक नहीं किया गया है। कृपया पहले किसी सदस्य को स्कैन या सर्च करें।'
      });
      return;
    }

    setIsPrintingReport(true);
    setPrintStatusToast('Preparing A4 print report...');

    const { fullHtml } = buildCheckingAuditPrintHtml(false);
    const ok = printHtmlDocumentDirect(fullHtml, 'A4');

    setPrintStatusToast(ok ? 'A4 print dialog opened.' : 'Could not open print dialog. Try JPG / CSV.');
    setIsPrintingReport(false);
    setTimeout(() => {
      setPrintStatusToast(null);
    }, 4500);
  };

  const handleExportCSV = () => {
    const headers = [
      'Sr No',
      'Member Name',
      'Mobile',
      'Member Category',
      'Temporary Pass Type',
      'Shift / Timing',
      'Study Zone / Cabin',
      'Seat',
      'Membership Status',
      'Start Date',
      'Plan End Date',
      'Total Days',
      'Installment Plan',
      'Total Fee',
      'Paid Amount',
      'Pending Due',
      'Kist Breakdown',
      'Next Due Date',
      'Cancelled Status',
      'Refund Amount',
      'Duplicate Status',
      'Total Scans',
      'First Scan Time (IST)',
      'Duplicate Scan Timestamps (IST)',
      'Approved By',
      'Receipt No',
      'Photo URL'
    ];
    const rows = filteredReportRecords.map((r, i) => [
      i + 1,
      `"${(r.name || '').replace(/"/g, '""')}"`,
      r.phone || '',
      r.isTemporary ? 'TEMPORARY' : 'PERMANENT',
      `"${(r.tempDetails?.passTypeLabel || (r.isTemporary ? 'Temporary Plan' : 'Permanent Plan')).replace(/"/g, '""')}"`,
      `"${(r.tempDetails?.shiftLabel || r.latestBooking?.shift || 'Full Day').replace(/"/g, '""')}"`,
      `"${(r.tempDetails?.studyZone || r.cabinId || '').replace(/"/g, '""')}"`,
      r.seatNumber || 'Unassigned',
      r.memberStatus,
      r.tempDetails?.startDate
        ? formatDateShortIST(r.tempDetails.startDate)
        : r.latestBooking?.startDate
        ? formatDateShortIST(r.latestBooking.startDate)
        : '',
      r.tempDetails?.endDate
        ? formatDateShortIST(r.tempDetails.endDate)
        : r.latestBooking?.endDate
        ? formatDateShortIST(r.latestBooking.endDate)
        : 'No Plan',
      r.tempDetails?.totalDays || '',
      r.isInstallment ? 'INSTALLMENT' : 'FULL',
      r.totalFee || 0,
      r.tempDetails?.paidAmount ?? (r.paidAmount || 0),
      r.dueAmount || 0,
      `"${r.kistExpression || ''}"`,
      r.nextDueDate || '',
      r.isCancelled ? 'CANCELLED' : 'OK',
      r.refundAmount || 0,
      r.isDuplicate ? `DUPLICATE (${r.scanCount}x)` : 'SINGLE',
      r.scanCount,
      `"${formatExactISTTime(r.firstScanTime)}"`,
      `"${r.duplicateTimestamps.map(t => formatClockOnlyIST(t)).join(' | ')}"`,
      `"${(r.approvedBy || '').replace(/"/g, '""')}"`,
      r.tempDetails?.receiptNo || r.latestBooking?.receiptNo || '',
      `"${r.photoUrl || ''}"`
    ]);
    const csv = [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `S100_Checking_Audit_${reportFilter}_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  };

  const handleCopyAuditSummary = () => {
    const lines = [
      `📋 *${appSettings?.app_name || 'SUPER 100 LIBRARY'} - CHECKING AUDIT REPORT*`,
      `🕒 Generated: ${formatExactISTTime(new Date().toISOString())}`,
      `━━━━━━━━━━━━━━━━━━━━`,
      `✅ Active / Approved: ${auditStats.activeCount}`,
      `🎫 Temporary Pass Members: ${auditStats.temporaryCount} (Paid: ₹${auditStats.temporaryPaidTotal.toLocaleString('en-IN')})`,
      `💳 Installment Accounts: ${auditStats.installmentCount} (Pending Due: ₹${auditStats.totalInstallmentDue.toLocaleString('en-IN')})`,
      `🚫 Cancelled Receipts: ${auditStats.cancelledCount}`,
      `🔴 Expired Members: ${auditStats.expiredCount}`,
      `⚠️ Duplicate Scans: ${auditStats.duplicateMembers} members (${auditStats.duplicateEvents} repeats)`,
      `📊 Total Unique Checked: ${auditStats.uniqueMembers} (${auditStats.totalScans} total scans)`,
      `━━━━━━━━━━━━━━━━━━━━`,
      ...filteredReportRecords.slice(0, 40).map((r, idx) => {
        const tempInfo = r.isTemporary
          ? ` | 🎫 TEMP PASS (${r.tempDetails?.passTypeLabel || 'Temporary'} • ${r.tempDetails?.shiftLabel || 'Shift'} • Valid till ${formatDateShortIST(r.tempDetails?.endDate || r.latestBooking?.endDate)} • Paid ₹${r.tempDetails?.paidAmount ?? r.paidAmount})`
          : '';
        const kistInfo = r.isInstallment
          ? ` | 💳 KIST Paid ₹${r.paidAmount}/₹${r.totalFee} Due ₹${r.dueAmount}${r.kistExpression ? ` (${r.kistExpression})` : ''}`
          : '';
        const cancelInfo = r.isCancelled ? ` | 🚫 CANCELLED Refund ₹${r.refundAmount}` : '';
        const dupInfo = r.isDuplicate ? ` | ⚠️ DUP ${r.scanCount}x [${r.duplicateTimestamps.map(formatClockOnlyIST).join(', ')}]` : '';
        return `${idx + 1}. *${r.name}* (${r.phone}) — ${r.seatNumber ? `Seat #${r.seatNumber}` : 'No Seat'} — ${r.memberStatus}${tempInfo}${kistInfo}${cancelInfo}${dupInfo}`;
      })
    ];
    navigator.clipboard?.writeText(lines.join('\n'));
    setCopiedSummary(true);
    setTimeout(() => setCopiedSummary(false), 2500);
  };

  const isLuxury = theme === 'LUXURY';
  const isRoyal = theme === 'ROYAL';
  const isDark = theme === 'DARK' || isLuxury || isRoyal;

  const cardClass = isLuxury
    ? 'bg-[#15151c] border border-amber-500/20 shadow-xl text-amber-50'
    : isRoyal
    ? 'bg-[#001033] border border-[#D4AF37]/30 shadow-xl text-amber-50'
    : isDark
    ? 'bg-zinc-950 border border-zinc-800 shadow-xl text-white'
    : 'bg-white border border-slate-200 shadow-md text-slate-900';

  const subtextClass = isDark ? 'text-slate-400' : 'text-slate-500';
  const headingTextClass = isDark ? 'text-white' : 'text-slate-900';

  return (
    <div className="w-full min-w-0 max-w-full overflow-x-hidden space-y-2.5 sm:space-y-3.5 h-full flex flex-col relative pb-28">
      <AlertDialog
        config={dialogConfig}
        onClose={() => setDialogConfig({ ...dialogConfig, isOpen: false })}
        theme={theme}
      />

      {/* COMPACT MOBILE-FIRST TOP DESK HEADER & FAST MANUAL SEARCH */}
      <div className={`p-2.5 sm:p-3.5 rounded-2xl ${cardClass} flex flex-col md:flex-row items-stretch md:items-center justify-between gap-2.5`}>
        <div className="flex items-center justify-between gap-2 min-w-0">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center shadow-sm shrink-0">
              <UserCheck className="w-4 h-4 sm:w-5 sm:h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <h1 className={`text-sm sm:text-base font-black uppercase tracking-tight truncate ${headingTextClass}`}>
                  Checking Members
                </h1>
                <span className="px-1.5 py-0.5 rounded-md text-[8.5px] font-black uppercase bg-emerald-500/15 text-emerald-500 border border-emerald-500/30 whitespace-nowrap">
                  Live
                </span>
              </div>
              <p className={`text-[10px] truncate ${subtextClass}`}>सदस्य चेकिंग व सत्यापन डेस्क</p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => playScanTone('TEMPORARY')}
            className="px-2 py-1 rounded-lg text-[9px] font-black uppercase bg-cyan-500/15 text-cyan-400 border border-cyan-500/30 hover:bg-cyan-500/25 transition-all cursor-pointer flex items-center gap-1 whitespace-nowrap shrink-0"
            title="Test Temporary Member Distinct Sound Tone"
          >
            <Volume2 className="w-3 h-3" />
            <span>Tone ♪</span>
          </button>
        </div>

        {/* Fast Manual Search */}
        <div className="flex items-center gap-2 w-full md:w-auto md:min-w-[280px]">
          <div className="relative min-w-0 w-full">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-emerald-500" />
            <input
              type="text"
              placeholder="Search name, mobile, seat, FLX pass..."
              value={manualSearchQuery}
              onChange={e => setManualSearchQuery(e.target.value)}
              className={`w-full pl-8 pr-7 py-2 rounded-xl border text-xs font-bold outline-none transition-all ${
                isDark
                  ? 'bg-zinc-900/90 border-zinc-700 text-white placeholder-zinc-500 focus:border-emerald-500'
                  : 'bg-slate-50 border-slate-200 text-slate-800 placeholder-slate-400 focus:border-emerald-500'
              }`}
            />
            {manualSearchQuery && (
              <button
                type="button"
                onClick={() => setManualSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400 hover:text-white cursor-pointer"
              >
                ✕
              </button>
            )}

            {/* Live Search Suggestions Dropdown (Active Membership Priority First) */}
            {searchResults.length > 0 && (() => {
              const activeSuggestionCount = searchResults.filter(item => item.meta.isActive && !item.meta.isCancelled).length;
              return (
                <div
                  className={`absolute top-full left-0 right-0 mt-1.5 border rounded-2xl shadow-2xl z-50 overflow-hidden max-h-72 overflow-y-auto ${
                    isDark ? 'bg-zinc-900 border-zinc-700 text-white' : 'bg-white border-slate-200 text-slate-900'
                  }`}
                >
                  <div
                    className={`px-3 py-2 border-b flex items-center justify-between gap-2 text-[9px] font-black uppercase tracking-wider ${
                      isDark ? 'border-zinc-800 bg-zinc-950/90 text-zinc-400' : 'border-slate-100 bg-slate-50 text-slate-500'
                    }`}
                  >
                    <span>Active First • Select to Verify ({searchResults.length})</span>
                    {activeSuggestionCount > 0 && (
                      <span className="px-1.5 py-0.5 rounded-md bg-emerald-500/15 text-emerald-500 border border-emerald-500/30 font-black">
                        {activeSuggestionCount} Active
                      </span>
                    )}
                  </div>
                  {searchResults.map(({ user: u, meta: previewMeta }) => {
                    const isMemberActive = previewMeta.isActive && !previewMeta.isCancelled;
                    const expiryLabel = previewMeta.tempDetails?.endDate
                      ? formatDateShortIST(previewMeta.tempDetails.endDate)
                      : previewMeta.latest?.endDate
                      ? formatDateShortIST(previewMeta.latest.endDate)
                      : '';
                    return (
                      <button
                        key={u.id}
                        type="button"
                        onClick={() => handleManualSelectMember(u)}
                        className={`w-full p-2.5 px-3 flex items-center justify-between text-left transition-colors border-b last:border-b-0 cursor-pointer ${
                          isMemberActive
                            ? isDark
                              ? 'border-l-[3px] border-l-emerald-500 border-b-zinc-800 bg-emerald-950/15 hover:bg-emerald-500/15 text-white'
                              : 'border-l-[3px] border-l-emerald-500 border-b-slate-100 bg-emerald-50/40 hover:bg-emerald-500/10 text-slate-900'
                            : isDark
                            ? 'border-b-zinc-800 hover:bg-zinc-800/80 text-white/85'
                            : 'border-b-slate-100 hover:bg-slate-50 text-slate-800'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div
                            onClick={e => {
                              e.stopPropagation();
                              openStudentPhotoLightbox({
                                photoUrl: u.photoUrl || '',
                                studentName: u.name,
                                studentPhone: u.phone,
                                user: u,
                                status: previewMeta.isCancelled ? 'CANCELLED' : isMemberActive ? 'ACTIVE' : 'EXPIRED',
                                expiryDate: previewMeta.latest?.endDate || u.expiryDate,
                                shiftName: u.shift,
                                timeSlot: u.timeSlot,
                                seatNumber: previewMeta.seatNumber || u.assignedSeat,
                                cabinId: previewMeta.cabinId || u.cabinId
                              });
                            }}
                            className={`w-8 h-8 rounded-lg overflow-hidden flex items-center justify-center font-black text-xs shrink-0 cursor-pointer border ${
                              isMemberActive
                                ? 'bg-emerald-500/20 text-emerald-500 border-emerald-500/40'
                                : 'bg-slate-500/15 text-slate-400 border-slate-500/25'
                            }`}
                          >
                            {u.photoUrl ? (
                              <img
                                src={convertGoogleDriveUrlToDirect(u.photoUrl)}
                                alt={u.name}
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-cover"
                                onError={e => {
                                  (e.currentTarget as HTMLImageElement).style.display = 'none';
                                }}
                              />
                            ) : (
                              u.name.charAt(0)
                            )}
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <p className={`text-xs font-black uppercase truncate ${isDark ? 'text-white' : 'text-slate-800'}`}>
                                {u.name}
                              </p>
                              {isMemberActive ? (
                                <span className="px-1.5 py-0.5 rounded bg-emerald-600 text-white text-[8px] font-black uppercase leading-none">
                                  ACTIVE
                                </span>
                              ) : previewMeta.isCancelled ? (
                                <span className="px-1.5 py-0.5 rounded bg-red-600/90 text-white text-[8px] font-black uppercase leading-none">
                                  CANCELLED
                                </span>
                              ) : previewMeta.latest ? (
                                <span className="px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-500 border border-rose-500/30 text-[8px] font-black uppercase leading-none">
                                  EXPIRED
                                </span>
                              ) : (
                                <span className="px-1.5 py-0.5 rounded bg-slate-500/20 text-slate-400 text-[8px] font-black uppercase leading-none">
                                  NO PLAN
                                </span>
                              )}
                              {previewMeta.isTemporary && (
                                <span className="px-1.5 py-0.5 rounded bg-cyan-500 text-slate-950 text-[8px] font-black uppercase leading-none">
                                  TEMP
                                </span>
                              )}
                            </div>
                            <p className="text-[10px] text-slate-400 font-mono truncate">
                              {u.phone}
                              {previewMeta.seatNumber ? ` • Seat #${previewMeta.seatNumber}` : ''}
                              {expiryLabel ? ` • ${isMemberActive ? 'Till' : 'Exp'} ${expiryLabel}` : ''}
                            </p>
                          </div>
                        </div>
                        <ChevronRight className={`w-4 h-4 shrink-0 ${isMemberActive ? 'text-emerald-400' : 'text-slate-400/70'}`} />
                      </button>
                    );
                  })}
                </div>
              );
            })()}
          </div>
        </div>
      </div>

      {/* COMPACT MOBILE SINGLE-LINE ICON KPI BAR (7 ITEMS) */}
      <div className="grid grid-cols-7 gap-1 sm:gap-1.5 tabular-nums">
        <button
          type="button"
          onClick={() => { setActiveTab('UNIQUE'); switchDeckCard('SHEET'); }}
          title={`Checked: ${auditStats.uniqueMembers} (${auditStats.totalScans} scans)`}
          className={`px-1 py-1.5 sm:px-2 sm:py-1.5 rounded-lg border flex flex-col items-center justify-center transition-all cursor-pointer min-w-0 ${
            activeTab === 'UNIQUE' ? 'bg-indigo-600/20 border-indigo-500 ring-1 ring-indigo-500/40' : cardClass
          }`}
        >
          <div className="flex items-center justify-center gap-0.5 sm:gap-1">
            <UserCheck className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-indigo-400 shrink-0" />
            <span className={`text-xs sm:text-sm font-black leading-none ${headingTextClass}`}>{auditStats.uniqueMembers}</span>
          </div>
          <p className={`text-[7px] sm:text-[8.5px] font-black uppercase tracking-tight leading-none mt-1 truncate max-w-full ${subtextClass}`}>All</p>
        </button>

        <button
          type="button"
          onClick={() => { setActiveTab('ACTIVE'); switchDeckCard('SHEET'); }}
          title={`Approved Active: ${auditStats.activeCount}`}
          className={`px-1 py-1.5 sm:px-2 sm:py-1.5 rounded-lg border flex flex-col items-center justify-center transition-all cursor-pointer min-w-0 ${
            activeTab === 'ACTIVE' ? 'bg-emerald-600/20 border-emerald-500 ring-1 ring-emerald-500/40' : cardClass
          }`}
        >
          <div className="flex items-center justify-center gap-0.5 sm:gap-1">
            <CheckCircle className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-emerald-500 shrink-0" />
            <span className="text-xs sm:text-sm font-black leading-none text-emerald-500">{auditStats.activeCount}</span>
          </div>
          <p className="text-[7px] sm:text-[8.5px] font-black uppercase tracking-tight leading-none mt-1 truncate max-w-full text-emerald-500/85">Active</p>
        </button>

        <button
          type="button"
          onClick={() => { setActiveTab('TEMPORARY'); switchDeckCard('SHEET'); }}
          title={`Temporary Pass: ${auditStats.temporaryCount} (₹${auditStats.temporaryPaidTotal.toLocaleString('en-IN')})`}
          className={`px-1 py-1.5 sm:px-2 sm:py-1.5 rounded-lg border flex flex-col items-center justify-center transition-all cursor-pointer min-w-0 ${
            activeTab === 'TEMPORARY' ? 'bg-cyan-600/20 border-cyan-400 ring-1 ring-cyan-400/40' : cardClass
          }`}
        >
          <div className="flex items-center justify-center gap-0.5 sm:gap-1">
            <Sparkles className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-cyan-400 shrink-0" />
            <span className="text-xs sm:text-sm font-black leading-none text-cyan-400">{auditStats.temporaryCount}</span>
          </div>
          <p className="text-[7px] sm:text-[8.5px] font-black uppercase tracking-tight leading-none mt-1 truncate max-w-full text-cyan-400/85">Temp</p>
        </button>

        <button
          type="button"
          onClick={() => { setActiveTab('INSTALLMENTS'); switchDeckCard('SHEET'); }}
          title={`Kist / Installment: ${auditStats.installmentCount} (₹${auditStats.totalInstallmentDue.toLocaleString('en-IN')} due)`}
          className={`px-1 py-1.5 sm:px-2 sm:py-1.5 rounded-lg border flex flex-col items-center justify-center transition-all cursor-pointer min-w-0 ${
            activeTab === 'INSTALLMENTS' ? 'bg-purple-600/20 border-purple-500 ring-1 ring-purple-500/40' : cardClass
          }`}
        >
          <div className="flex items-center justify-center gap-0.5 sm:gap-1">
            <Coins className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-purple-500 shrink-0" />
            <span className="text-xs sm:text-sm font-black leading-none text-purple-500">{auditStats.installmentCount}</span>
          </div>
          <p className="text-[7px] sm:text-[8.5px] font-black uppercase tracking-tight leading-none mt-1 truncate max-w-full text-purple-500/85">Kist</p>
        </button>

        <button
          type="button"
          onClick={() => { setActiveTab('CANCELLED'); switchDeckCard('SHEET'); }}
          title={`Cancelled Receipts: ${auditStats.cancelledCount}`}
          className={`px-1 py-1.5 sm:px-2 sm:py-1.5 rounded-lg border flex flex-col items-center justify-center transition-all cursor-pointer min-w-0 ${
            activeTab === 'CANCELLED' ? 'bg-red-600/20 border-red-500 ring-1 ring-red-500/40' : cardClass
          }`}
        >
          <div className="flex items-center justify-center gap-0.5 sm:gap-1">
            <Ban className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-red-500 shrink-0" />
            <span className="text-xs sm:text-sm font-black leading-none text-red-500">{auditStats.cancelledCount}</span>
          </div>
          <p className="text-[7px] sm:text-[8.5px] font-black uppercase tracking-tight leading-none mt-1 truncate max-w-full text-red-500/85">Void</p>
        </button>

        <button
          type="button"
          onClick={() => { setActiveTab('EXPIRED'); switchDeckCard('SHEET'); }}
          title={`Expired: ${auditStats.expiredCount}`}
          className={`px-1 py-1.5 sm:px-2 sm:py-1.5 rounded-lg border flex flex-col items-center justify-center transition-all cursor-pointer min-w-0 ${
            activeTab === 'EXPIRED' ? 'bg-rose-600/20 border-rose-500 ring-1 ring-rose-500/40' : cardClass
          }`}
        >
          <div className="flex items-center justify-center gap-0.5 sm:gap-1">
            <Clock className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-rose-500 shrink-0" />
            <span className="text-xs sm:text-sm font-black leading-none text-rose-500">{auditStats.expiredCount}</span>
          </div>
          <p className="text-[7px] sm:text-[8.5px] font-black uppercase tracking-tight leading-none mt-1 truncate max-w-full text-rose-500/85">Exp</p>
        </button>

        <button
          type="button"
          onClick={() => { setActiveTab('DUPLICATE'); switchDeckCard('SHEET'); }}
          title={`Duplicates: ${auditStats.duplicateMembers} (+${auditStats.duplicateEvents}x)`}
          className={`px-1 py-1.5 sm:px-2 sm:py-1.5 rounded-lg border flex flex-col items-center justify-center transition-all cursor-pointer min-w-0 ${
            activeTab === 'DUPLICATE' ? 'bg-amber-600/20 border-amber-500 ring-1 ring-amber-500/40' : cardClass
          }`}
        >
          <div className="flex items-center justify-center gap-0.5 sm:gap-1">
            <Copy className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-amber-500 shrink-0" />
            <span className="text-xs sm:text-sm font-black leading-none text-amber-500">{auditStats.duplicateMembers}</span>
          </div>
          <p className="text-[7px] sm:text-[8.5px] font-black uppercase tracking-tight leading-none mt-1 truncate max-w-full text-amber-500/85">Dup</p>
        </button>
      </div>

      {/* SLIDE-SWITCH CARD DECK (1 Card at a time with proper mobile padding & swipe/switch) */}
      <div className="w-full min-w-0 flex-1 flex flex-col gap-2">
        {/* Segmented Card Switcher Header */}
        <div
          className={`p-1.5 rounded-2xl ${cardClass} flex items-center justify-between gap-1.5 select-none`}
        >
          <button
            type="button"
            onClick={() => switchDeckCard('VERIFY')}
            disabled={activeDeckCard === 'VERIFY'}
            aria-label="Previous Card"
            className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 transition-all ${
              activeDeckCard === 'VERIFY'
                ? 'opacity-30 cursor-not-allowed'
                : isDark
                ? 'bg-zinc-900 hover:bg-zinc-800 text-white cursor-pointer active:scale-95'
                : 'bg-slate-100 hover:bg-slate-200 text-slate-800 cursor-pointer active:scale-95'
            }`}
          >
            <ChevronLeft className="w-4 h-4" />
          </button>

          <div
            className={`relative grid grid-cols-2 flex-1 p-0.5 rounded-xl ${
              isDark ? 'bg-black/35 border border-white/10' : 'bg-slate-100 border border-slate-200'
            }`}
          >
            {/* Animated Sliding Active Pill */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute top-0.5 bottom-0.5 left-0.5 w-[calc(50%-2px)] rounded-[10px] bg-emerald-600 shadow-md transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
              style={{
                transform: `translateX(${activeDeckCard === 'VERIFY' ? '0%' : '100%'})`
              }}
            />
            <button
              type="button"
              onClick={() => switchDeckCard('VERIFY')}
              className={`relative z-10 py-1.5 px-2 rounded-[10px] text-[10.5px] sm:text-xs font-black uppercase tracking-wider flex items-center justify-center gap-1.5 transition-colors cursor-pointer min-w-0 ${
                activeDeckCard === 'VERIFY'
                  ? 'text-white'
                  : isDark
                  ? 'text-slate-300 hover:text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Verify Card</span>
              {currentVerification && (
                <span
                  className={`w-2 h-2 rounded-full shrink-0 ${
                    currentVerification.isCancelled
                      ? 'bg-red-300'
                      : currentVerification.isTemporary
                      ? 'bg-cyan-300'
                      : currentVerification.isActive
                      ? 'bg-emerald-200'
                      : 'bg-rose-300'
                  }`}
                />
              )}
            </button>
            <button
              type="button"
              onClick={() => switchDeckCard('SHEET')}
              className={`relative z-10 py-1.5 px-2 rounded-[10px] text-[10.5px] sm:text-xs font-black uppercase tracking-wider flex items-center justify-center gap-1.5 transition-colors cursor-pointer min-w-0 ${
                activeDeckCard === 'SHEET'
                  ? 'text-white'
                  : isDark
                  ? 'text-slate-300 hover:text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <List className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Scanned Sheet</span>
              <span
                className={`px-1.5 py-0.2 rounded-md text-[9.5px] font-mono font-black leading-tight shrink-0 ${
                  activeDeckCard === 'SHEET'
                    ? 'bg-white/20 text-white'
                    : isDark
                    ? 'bg-white/10 text-emerald-400'
                    : 'bg-emerald-500/15 text-emerald-700'
                }`}
              >
                {auditStats.uniqueMembers}
              </span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => switchDeckCard('SHEET')}
            disabled={activeDeckCard === 'SHEET'}
            aria-label="Next Card"
            className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 transition-all ${
              activeDeckCard === 'SHEET'
                ? 'opacity-30 cursor-not-allowed'
                : isDark
                ? 'bg-zinc-900 hover:bg-zinc-800 text-white cursor-pointer active:scale-95'
                : 'bg-slate-100 hover:bg-slate-200 text-slate-800 cursor-pointer active:scale-95'
            }`}
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        {/* Horizontal Sliding Carousel Viewport (1 Card Visible at a Time with Clean Mobile Padding) */}
        <div
          className="w-full overflow-hidden rounded-2xl"
          onTouchStart={handleDeckTouchStart}
          onTouchMove={handleDeckTouchMove}
          onTouchEnd={handleDeckTouchEnd}
          onTouchCancel={handleDeckTouchEnd}
        >
          <div
            className={`flex w-full items-start ${
              isDeckSwiping ? '' : 'transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]'
            }`}
            style={{
              transform: `translate3d(calc(-${activeDeckCard === 'VERIFY' ? 0 : 100}% + ${deckSwipeOffset}px), 0, 0)`,
              willChange: 'transform'
            }}
          >
            {/* SLIDE 1: VERIFICATION SNAPSHOT CARD */}
            <div
              className={`w-full shrink-0 px-1 sm:px-1.5 py-0.5 transition-opacity duration-200 ${
                !(isDeckSwiping || isDeckTransitioning) && activeDeckCard !== 'VERIFY'
                  ? 'max-h-0 overflow-hidden opacity-0 pointer-events-none'
                  : 'opacity-100'
              }`}
            >
              <div className={`${cardClass} rounded-2xl relative min-h-[210px] sm:min-h-[240px] flex items-center justify-center overflow-hidden`}>
                {currentVerification ? (
          <div
            className={`w-full h-full p-3.5 sm:p-5 relative ${
              currentVerification.isCancelled
                ? isDark
                  ? 'bg-red-950/30'
                  : 'bg-red-50/90'
                : currentVerification.isDuplicate
                ? isDark
                  ? 'bg-amber-950/20'
                  : 'bg-amber-50/70'
                : currentVerification.isTemporary
                ? isDark
                  ? 'bg-cyan-950/30'
                  : 'bg-cyan-50/85'
                : currentVerification.isInstallment
                ? isDark
                  ? 'bg-purple-950/25'
                  : 'bg-purple-50/80'
                : !currentVerification.isActive
                ? isDark
                  ? 'bg-rose-950/20'
                  : 'bg-rose-50/70'
                : isDark
                ? 'bg-emerald-950/20'
                : 'bg-emerald-50/60'
            }`}
          >
            <div className="flex flex-wrap items-center gap-2 sm:absolute sm:top-5 sm:right-6 mb-3 sm:mb-0">
              {currentVerification.isTemporary && (
                <div className="px-3.5 py-1.5 rounded-full text-[10px] font-black uppercase tracking-widest shadow-md flex items-center gap-1.5 bg-cyan-500 text-slate-950">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Temporary Pass (अस्थायी सदस्य)</span>
                </div>
              )}
              <div
                className={`px-3.5 py-1.5 rounded-full text-[10px] font-black uppercase tracking-widest shadow-md flex items-center gap-1.5 ${
                  currentVerification.isCancelled
                    ? 'bg-red-600 text-white'
                    : currentVerification.isDuplicate
                    ? 'bg-amber-600 text-white'
                    : currentVerification.isInstallment
                    ? 'bg-purple-600 text-white'
                    : currentVerification.isActive
                    ? 'bg-emerald-600 text-white'
                    : 'bg-rose-600 text-white'
                }`}
              >
                {currentVerification.isCancelled ? (
                  <Ban className="w-3.5 h-3.5" />
                ) : currentVerification.isDuplicate ? (
                  <ShieldAlert className="w-3.5 h-3.5" />
                ) : currentVerification.isInstallment ? (
                  <Coins className="w-3.5 h-3.5" />
                ) : currentVerification.isActive ? (
                  <ShieldCheck className="w-3.5 h-3.5" />
                ) : (
                  <AlertTriangle className="w-3.5 h-3.5" />
                )}
                <span>
                  {currentVerification.isCancelled
                    ? 'Cancelled Receipt'
                    : currentVerification.isDuplicate
                    ? `Duplicate Scan (${currentVerification.scanCount}x)`
                    : currentVerification.isInstallment
                    ? `Installment Plan ${currentVerification.dueAmount > 0 ? `(Due ₹${currentVerification.dueAmount})` : '(Paid)'}`
                    : currentVerification.isActive
                    ? 'Identity Verified Active'
                    : 'Membership Expired'}
                </span>
              </div>
            </div>

            <div className="flex flex-col md:flex-row gap-6 sm:gap-8 items-center">
              <div className="relative shrink-0">
                <div
                  onClick={() => {
                    openStudentPhotoLightbox({
                      photoUrl: currentVerification.user.photoUrl || '',
                      studentName: currentVerification.user.name,
                      studentPhone: currentVerification.user.phone,
                      user: currentVerification.user,
                      status: currentVerification.isCancelled ? 'CANCELLED' : currentVerification.isActive ? 'ACTIVE' : 'EXPIRED',
                      expiryDate: currentVerification.user.expiryDate || currentVerification.latest?.endDate,
                      shiftName: currentVerification.user.shift || currentVerification.latest?.shift,
                      timeSlot: currentVerification.user.timeSlot || currentVerification.latest?.timeSlot,
                      seatNumber: currentVerification.seatNumber,
                      cabinId: currentVerification.cabinId,
                      booking: currentVerification.latest
                    });
                  }}
                  title="Click to inspect full high-res photo"
                  className={`w-28 h-28 sm:w-32 sm:h-32 rounded-3xl overflow-hidden flex items-center justify-center font-black text-4xl border-4 cursor-pointer hover:scale-105 transition-transform shadow-xl ${
                    currentVerification.isCancelled
                      ? 'border-red-500/70 bg-red-950/40 text-red-400'
                      : currentVerification.isDuplicate
                      ? 'border-amber-500/60 bg-amber-950/40 text-amber-400'
                      : currentVerification.isTemporary
                      ? 'border-cyan-400 bg-cyan-950/40 text-cyan-300'
                      : currentVerification.isInstallment
                      ? 'border-purple-500/70 bg-purple-950/40 text-purple-300'
                      : currentVerification.isActive
                      ? 'border-emerald-500/60 bg-emerald-950/40 text-emerald-400'
                      : 'border-rose-500/60 bg-rose-950/40 text-rose-400'
                  }`}
                >
                  {currentVerification.user.photoUrl ? (
                    <img
                      src={convertGoogleDriveUrlToDirect(currentVerification.user.photoUrl)}
                      alt={currentVerification.user.name}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover select-none"
                      onError={e => {
                        (e.currentTarget as HTMLImageElement).style.display = 'none';
                      }}
                    />
                  ) : (
                    currentVerification.user.name.charAt(0)
                  )}
                </div>
                <div
                  className={`absolute -bottom-2 -right-2 p-2.5 rounded-2xl shadow-xl ${
                    currentVerification.isCancelled
                      ? 'bg-red-600 text-white'
                      : currentVerification.isTemporary
                      ? 'bg-cyan-500 text-slate-950'
                      : currentVerification.isInstallment
                      ? 'bg-purple-600 text-white'
                      : currentVerification.isActive
                      ? 'bg-emerald-500 text-white'
                      : 'bg-rose-600 text-white'
                  }`}
                >
                  {currentVerification.isCancelled ? (
                    <Ban className="w-4 h-4" />
                  ) : currentVerification.isTemporary ? (
                    <Sparkles className="w-4 h-4" />
                  ) : currentVerification.isInstallment ? (
                    <Coins className="w-4 h-4" />
                  ) : currentVerification.isActive ? (
                    <UserCheck className="w-4 h-4" />
                  ) : (
                    <Clock className="w-4 h-4" />
                  )}
                </div>
              </div>

              <div className="flex-1 min-w-0 space-y-4 text-center md:text-left">
                <div>
                  <div className="flex items-center justify-center md:justify-start gap-2.5 flex-wrap">
                    <h2
                      className={`text-2xl sm:text-3xl font-black tracking-tight uppercase ${headingTextClass}`}
                    >
                      {currentVerification.user.name}
                    </h2>
                    <span
                      className={`px-2.5 py-0.5 rounded-lg text-[10px] font-black uppercase ${
                        currentVerification.isTemporary
                          ? 'bg-cyan-500 text-slate-950'
                          : isDark
                          ? 'bg-zinc-800 text-zinc-300'
                          : 'bg-slate-200 text-slate-700'
                      }`}
                    >
                      {currentVerification.isTemporary ? 'TEMPORARY MEMBER' : 'PERMANENT MEMBER'}
                    </span>
                  </div>
                  <p className="text-xs font-bold opacity-70 uppercase tracking-widest mt-1 font-mono tabular-nums">
                    Mobile: {currentVerification.user.phone}
                    {(currentVerification.tempDetails?.receiptNo || currentVerification.latest?.receiptNo) &&
                      ` • Rcpt #${currentVerification.tempDetails?.receiptNo || currentVerification.latest?.receiptNo}`}
                    {currentVerification.previousScanTime && (
                      <span className="ml-2 text-amber-500">
                        • Previous Scan: {formatClockOnlyIST(currentVerification.previousScanTime)}
                      </span>
                    )}
                  </p>
                </div>

                <div className="grid grid-cols-2 md:grid-cols-4 gap-3 tabular-nums">
                  <div className={`p-3 rounded-2xl border ${isDark ? 'bg-zinc-900/60 border-zinc-800' : 'bg-white border-slate-200'}`}>
                    <p className="text-[9px] font-black uppercase tracking-widest opacity-60 mb-1">Access Status</p>
                    <Badge status={currentVerification.isCancelled ? 'CANCELLED' : currentVerification.isActive ? 'ACTIVE' : 'EXPIRED'} />
                  </div>
                  <div className={`p-3 rounded-2xl border ${isDark ? 'bg-zinc-900/60 border-zinc-800' : 'bg-white border-slate-200'}`}>
                    <p className="text-[9px] font-black uppercase tracking-widest opacity-60 mb-1">Plan Expiry</p>
                    <p className={`text-sm font-black font-mono ${currentVerification.isActive ? 'text-emerald-500' : 'text-rose-500'}`}>
                      {currentVerification.tempDetails?.endDate
                        ? formatDateShortIST(currentVerification.tempDetails.endDate)
                        : currentVerification.latest
                        ? new Date(currentVerification.latest.endDate).toLocaleDateString('en-IN')
                        : 'NO PLAN'}
                    </p>
                  </div>
                  <div className={`p-3 rounded-2xl border ${isDark ? 'bg-zinc-900/60 border-zinc-800' : 'bg-white border-slate-200'}`}>
                    <p className="text-[9px] font-black uppercase tracking-widest opacity-60 mb-1">Authorized By</p>
                    <p className={`text-sm font-black truncate ${headingTextClass}`}>{currentVerification.approvedBy}</p>
                  </div>
                  <div className={`p-3 rounded-2xl border ${isDark ? 'bg-zinc-900/60 border-zinc-800' : 'bg-white border-slate-200'}`}>
                    <p className="text-[9px] font-black uppercase tracking-widest opacity-60 mb-1">Assigned Seat</p>
                    <p className="text-sm font-black uppercase text-amber-500 font-mono">
                      {currentVerification.seatNumber ? `#${currentVerification.seatNumber}` : 'Unassigned'}
                      {currentVerification.cabinId ? ` (${currentVerification.cabinId})` : ''}
                    </p>
                  </div>
                </div>

                {/* Dedicated Temporary Member Dossier Strip */}
                {currentVerification.isTemporary && currentVerification.tempDetails && (
                  <div
                    className={`p-3.5 rounded-2xl border-2 border-cyan-500/50 ${
                      isDark ? 'bg-cyan-950/35' : 'bg-cyan-100/80'
                    } tabular-nums space-y-2.5 text-left`}
                  >
                    <div className="flex items-center justify-between flex-wrap gap-2">
                      <span className="text-[10.5px] font-black uppercase tracking-wider text-cyan-500 flex items-center gap-1.5">
                        <Sparkles className="w-3.5 h-3.5" /> Temporary Member &amp; Pass Details (अस्थायी सदस्य विवरण)
                      </span>
                      <div className="flex items-center gap-1.5">
                        <span className="text-[10px] font-black font-mono px-2.5 py-0.5 rounded-lg bg-cyan-500 text-slate-950">
                          {currentVerification.tempDetails.passTypeLabel}
                        </span>
                        <button
                          type="button"
                          onClick={() => playScanTone('TEMPORARY')}
                          className="px-2 py-0.5 rounded-lg bg-cyan-500/20 border border-cyan-500/40 text-cyan-400 text-[9.5px] font-black uppercase cursor-pointer"
                        >
                          🔊 Temp Tone
                        </button>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                      <div>
                        <p className="text-[9px] font-bold opacity-65 uppercase">Shift &amp; Timing</p>
                        <p className="text-xs font-black">{currentVerification.tempDetails.shiftLabel}</p>
                        <p className="text-[10px] font-mono opacity-80">{currentVerification.tempDetails.timeSlot}</p>
                      </div>
                      <div>
                        <p className="text-[9px] font-bold opacity-65 uppercase">Study Zone / Cabin</p>
                        <p className="text-xs font-black">{currentVerification.tempDetails.studyZone}</p>
                        <p className="text-[10px] font-mono opacity-80">
                          {currentVerification.seatNumber ? `Seat #${currentVerification.seatNumber}` : 'Floating Access'}
                        </p>
                      </div>
                      <div>
                        <p className="text-[9px] font-bold opacity-65 uppercase">Validity &amp; Days</p>
                        <p className="text-xs font-black">
                          {formatDateShortIST(currentVerification.tempDetails.startDate)} →{' '}
                          {formatDateShortIST(currentVerification.tempDetails.endDate)}
                        </p>
                        <p className="text-[10px] font-mono text-cyan-400 font-bold">
                          {currentVerification.tempDetails.totalDays} Days Pass
                        </p>
                      </div>
                      <div>
                        <p className="text-[9px] font-bold opacity-65 uppercase">Fee Paid &amp; Receipt</p>
                        <p className="text-sm font-black text-emerald-500">
                          ₹{currentVerification.tempDetails.paidAmount.toLocaleString('en-IN')}{' '}
                          <span className="text-[10px] font-mono opacity-80">
                            ({currentVerification.tempDetails.paymentMode})
                          </span>
                        </p>
                        <p className="text-[10px] font-mono opacity-80">
                          #{currentVerification.tempDetails.receiptNo}
                        </p>
                      </div>
                    </div>
                    {currentVerification.tempDetails.selectedDates.length > 1 && (
                      <div className="pt-1 border-t border-cyan-500/20 flex items-center gap-1.5 flex-wrap">
                        <span className="text-[9px] font-black uppercase text-cyan-400">Selected Dates:</span>
                        {currentVerification.tempDetails.selectedDates.map(d => (
                          <span
                            key={d}
                            className="px-2 py-0.5 rounded bg-cyan-500/15 border border-cyan-500/30 text-[9.5px] font-mono font-bold"
                          >
                            {d}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* Dedicated Installment Breakdown Strip */}
                {currentVerification.isInstallment && (
                  <div className={`p-3.5 rounded-2xl border-2 border-purple-500/40 ${isDark ? 'bg-purple-950/35' : 'bg-purple-100/80'} tabular-nums space-y-2.5`}>
                    <div className="flex items-center justify-between flex-wrap gap-2">
                      <span className="text-[10px] font-black uppercase tracking-wider text-purple-500 flex items-center gap-1.5">
                        <Coins className="w-3.5 h-3.5" /> Fee Installment Breakdown (किश्त विवरण)
                      </span>
                      <div className="flex items-center gap-2 flex-wrap">
                        {currentVerification.nextDueDate && (
                          <span className="text-[10px] font-black font-mono px-2 py-0.5 rounded-lg bg-purple-600 text-white">
                            Next Due: {currentVerification.nextDueDate}
                          </span>
                        )}
                        {currentVerification.dueAmount > 0 && currentVerification.latest && (
                          <button
                            type="button"
                            onClick={() => openPayKistModal(
                              currentVerification.latest!,
                              currentVerification.user.name,
                              currentVerification.user.phone,
                              currentVerification.seatNumber
                            )}
                            className="min-h-[34px] px-3 py-1 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-[10.5px] font-black uppercase tracking-wider flex items-center gap-1.5 shadow-md cursor-pointer active:scale-95 transition-all"
                          >
                            <Coins className="w-3.5 h-3.5" />
                            <span>किश्त भरें (Pay ₹{currentVerification.dueAmount.toLocaleString('en-IN')})</span>
                          </button>
                        )}
                      </div>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-left">
                      <div>
                        <p className="text-[9px] font-bold opacity-65 uppercase">Total Fee</p>
                        <p className="text-sm font-black">₹{currentVerification.totalFee.toLocaleString('en-IN')}</p>
                      </div>
                      <div>
                        <p className="text-[9px] font-bold opacity-65 uppercase">Paid Collected</p>
                        <p className="text-sm font-black text-emerald-500">
                          ₹{currentVerification.paidAmount.toLocaleString('en-IN')}
                          {currentVerification.kistExpression && (
                            <span className="text-[10px] font-mono ml-1 text-purple-400">({currentVerification.kistExpression})</span>
                          )}
                        </p>
                      </div>
                      <div>
                        <p className="text-[9px] font-bold opacity-65 uppercase">Pending Due</p>
                        <p className={`text-sm font-black ${currentVerification.dueAmount > 0 ? 'text-rose-500' : 'text-emerald-500'}`}>
                          ₹{currentVerification.dueAmount.toLocaleString('en-IN')}
                        </p>
                      </div>
                      <div>
                        <p className="text-[9px] font-bold opacity-65 uppercase">Notes</p>
                        <p className="text-xs font-bold truncate">{currentVerification.installmentNotes || `${currentVerification.kistCount || 1} Kist`}</p>
                      </div>
                    </div>
                  </div>
                )}

                {/* Dedicated Cancelled Receipt Strip */}
                {currentVerification.isCancelled && (
                  <div className={`p-3.5 rounded-2xl border-2 border-red-500/50 ${isDark ? 'bg-red-950/40' : 'bg-red-100/90'} text-left tabular-nums`}>
                    <p className="text-[10px] font-black uppercase tracking-wider text-red-500 flex items-center gap-1.5">
                      <Ban className="w-3.5 h-3.5" /> Cancelled Receipt Notice • Refund Issued: ₹{(currentVerification.refundAmount || 0).toLocaleString('en-IN')}
                    </p>
                    <p className="text-xs font-bold mt-1 opacity-85">
                      Reason: {currentVerification.cancellationReason || 'Receipt voided / cancelled in ledger'}
                    </p>
                  </div>
                )}

                <div className="flex flex-wrap gap-2.5 justify-center md:justify-start">
                  <a
                    href={`tel:${currentVerification.user.phone}`}
                    className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-brand-600 text-white text-xs font-black uppercase tracking-wider shadow-md hover:brightness-110 transition-all"
                  >
                    <Phone className="w-4 h-4" /> Call Member
                  </a>
                  <a
                    href={`https://wa.me/${String(currentVerification.user.phone).replace(/\D/g, '')}`}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-black uppercase tracking-wider shadow-md hover:brightness-110 transition-all"
                  >
                    <MessageCircle className="w-4 h-4" /> WhatsApp
                  </a>
                  <button
                    type="button"
                    onClick={() => switchDeckCard('SHEET')}
                    className={`flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider transition-all cursor-pointer ${
                      isDark ? 'bg-zinc-800 text-emerald-400 hover:bg-zinc-700 border border-emerald-500/30' : 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200'
                    }`}
                    title="Switch to Scanned Sheet"
                  >
                    <span>Sheet ({auditStats.uniqueMembers})</span>
                    <ChevronRight className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setCurrentVerification(null)}
                    className={`p-2.5 rounded-xl transition-all cursor-pointer ${
                      isDark ? 'bg-zinc-800 text-zinc-300 hover:bg-zinc-700' : 'bg-slate-200 text-slate-700 hover:bg-slate-300'
                    }`}
                    title="Dismiss Snapshot"
                  >
                    <RotateCcw className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className={`text-center py-8 sm:py-10 space-y-2.5 px-4 ${subtextClass}`}>
            <Scan className="w-9 h-9 mx-auto text-emerald-500 opacity-80" />
            <p className="font-black uppercase tracking-wider text-xs">Awaiting Identity Verification Scan</p>
            <p className="text-[11px] opacity-80 max-w-md mx-auto leading-relaxed">
              फ्लोटिंग स्कैनर से QR स्कैन करें या ऊपर नाम / मोबाइल / रसीद / FLX पास सर्च करें।
            </p>
            {auditStats.uniqueMembers > 0 && (
              <div className="pt-1">
                <button
                  type="button"
                  onClick={() => switchDeckCard('SHEET')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600/15 hover:bg-emerald-600/25 text-emerald-500 border border-emerald-500/30 text-[10.5px] font-black uppercase tracking-wider cursor-pointer transition-all"
                >
                  <span>View Scanned Sheet ({auditStats.uniqueMembers})</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>
        )}
              </div>
            </div>

            {/* SLIDE 2: SESSION SHEET / AUDIT LOG */}
            <div
              className={`w-full shrink-0 px-1 sm:px-1.5 py-0.5 transition-opacity duration-200 ${
                !(isDeckSwiping || isDeckTransitioning) && activeDeckCard !== 'SHEET'
                  ? 'max-h-0 overflow-hidden opacity-0 pointer-events-none'
                  : 'opacity-100'
              }`}
            >
              <div className={`${cardClass} rounded-2xl p-3 sm:p-4 flex flex-col overflow-hidden border-t-4 border-t-emerald-600 flex-1`}>
                <div className="flex flex-col md:flex-row justify-between items-stretch md:items-center mb-2.5 gap-2">
                  {/* Compact Single-Line Tabs (protected from card swipe) */}
                  <div
                    data-no-card-swipe="true"
                    className="flex items-center gap-1 p-1 rounded-xl border border-slate-500/20 bg-black/10 overflow-x-auto scrollbar-none"
                  >
            {[
              { id: 'UNIQUE', label: `Unique (${auditStats.uniqueMembers})` },
              { id: 'ACTIVE', label: `Active (${auditStats.activeCount})` },
              { id: 'TEMPORARY', label: `Temp (${auditStats.temporaryCount})` },
              { id: 'INSTALLMENTS', label: `Kist (${auditStats.installmentCount})` },
              { id: 'CANCELLED', label: `Void (${auditStats.cancelledCount})` },
              { id: 'EXPIRED', label: `Exp (${auditStats.expiredCount})` },
              { id: 'DUPLICATE', label: `Dup (${auditStats.duplicateMembers})` },
              { id: 'HISTORY', label: `All (${auditStats.totalScans})` }
            ].map(tab => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id as any)}
                className={`px-2.5 py-1 rounded-lg text-[9.5px] font-black uppercase tracking-wider transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                  activeTab === tab.id
                    ? tab.id === 'TEMPORARY'
                      ? 'bg-cyan-500 text-slate-950 shadow-sm'
                      : tab.id === 'INSTALLMENTS'
                      ? 'bg-purple-600 text-white shadow-sm'
                      : tab.id === 'CANCELLED'
                      ? 'bg-red-600 text-white shadow-sm'
                      : 'bg-emerald-600 text-white shadow-sm'
                    : isDark
                    ? 'text-zinc-400 hover:text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Filter Search */}
          <div className="relative w-full md:w-52 shrink-0">
            <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 opacity-50" />
            <input
              type="text"
              value={sheetSearchQuery}
              onChange={e => setSheetSearchQuery(e.target.value)}
              placeholder="Filter scanned log..."
              className={`w-full pl-8 pr-2.5 py-1.5 rounded-xl border text-xs font-bold outline-none ${
                isDark ? 'bg-zinc-900 border-zinc-700 text-white' : 'bg-slate-50 border-slate-200 text-slate-900'
              }`}
            />
          </div>
        </div>

        {/* Log Rows */}
        <div className="flex-1 overflow-y-auto space-y-2 pr-0.5 custom-scrollbar max-h-[440px]">
          {activeTab === 'HISTORY'
            ? (filteredSheetRows as ScanLogEntry[]).map((log, index) => {
                const matchedUser = (allVerifiableUsers || []).find(u => u.id === log.userId);
                const directPhoto = matchedUser?.photoUrl ? convertGoogleDriveUrlToDirect(matchedUser.photoUrl) : '';
                const seqNo = sessionLogs.length - index;
                return (
                  <div
                    key={`${log.userId}-${log.timestamp}-${index}`}
                    className={`p-2.5 sm:p-3 rounded-xl border flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2 transition-all ${
                      log.status === 'CANCELLED'
                        ? isDark
                          ? 'bg-red-950/25 border-red-500/45'
                          : 'bg-red-50/90 border-red-300'
                        : log.status === 'TEMPORARY' || log.isTemporary
                        ? isDark
                          ? 'bg-cyan-950/25 border-cyan-500/45'
                          : 'bg-cyan-50/90 border-cyan-300'
                        : log.status === 'INSTALLMENT'
                        ? isDark
                          ? 'bg-purple-950/25 border-purple-500/45'
                          : 'bg-purple-50/90 border-purple-300'
                        : log.status === 'ACTIVE'
                        ? isDark
                          ? 'bg-zinc-900/90 border-emerald-500/30'
                          : 'bg-emerald-50/70 border-emerald-200'
                        : log.status === 'EXPIRED'
                        ? isDark
                          ? 'bg-zinc-900/90 border-rose-500/35'
                          : 'bg-rose-50/70 border-rose-200'
                        : isDark
                        ? 'bg-zinc-900/90 border-amber-500/40'
                        : 'bg-amber-50/80 border-amber-300'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="px-2 py-1 rounded-lg bg-black/20 text-[10px] font-mono font-black tabular-nums shrink-0">
                        #{seqNo}
                      </span>
                      <div
                        onClick={() => {
                          if (matchedUser) {
                            openStudentPhotoLightbox({
                              photoUrl: matchedUser.photoUrl || '',
                              studentName: matchedUser.name,
                              studentPhone: matchedUser.phone,
                              user: matchedUser
                            });
                          }
                        }}
                        className="w-11 h-11 rounded-xl overflow-hidden bg-slate-800 text-white flex items-center justify-center font-black shrink-0 border border-white/15 cursor-pointer"
                      >
                        {directPhoto ? (
                          <img
                            src={directPhoto}
                            alt={log.name}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                            onError={e => {
                              (e.currentTarget as HTMLImageElement).style.display = 'none';
                            }}
                          />
                        ) : (
                          log.name.charAt(0).toUpperCase()
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <p className={`font-black text-sm uppercase truncate ${headingTextClass}`}>{log.name}</p>
                          {(log.status === 'TEMPORARY' || log.isTemporary) && (
                            <span className="px-2 py-0.5 rounded-full bg-cyan-500 text-slate-950 text-[9px] font-black uppercase">
                              TEMP PASS
                            </span>
                          )}
                          {log.scannedDisplayNumber && (
                            <span className="px-1.5 py-0.5 rounded bg-indigo-500/15 text-indigo-400 text-[9px] font-mono font-black">
                              {log.scannedDisplayNumber}
                            </span>
                          )}
                          {log.seatNumber && (
                            <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-500 text-[9px] font-black">
                              Seat #{log.seatNumber}
                            </span>
                          )}
                        </div>
                        <p className={`text-[10px] font-mono tabular-nums ${subtextClass}`}>
                          {log.phone} • {formatExactISTTime(log.timestamp)}
                        </p>
                        <p
                          className={`text-[10px] font-black uppercase tracking-wider mt-0.5 ${
                            log.status === 'CANCELLED'
                              ? 'text-red-500'
                              : log.status === 'TEMPORARY' || log.isTemporary
                              ? 'text-cyan-400'
                              : log.status === 'INSTALLMENT'
                              ? 'text-purple-500'
                              : log.status === 'ACTIVE'
                              ? 'text-emerald-500'
                              : log.status === 'EXPIRED'
                              ? 'text-rose-500'
                              : 'text-amber-500'
                          }`}
                        >
                          {log.status === 'CANCELLED'
                            ? 'CANCELLED RECEIPT'
                            : log.status === 'TEMPORARY'
                            ? 'TEMPORARY MEMBER PASS'
                            : log.status === 'INSTALLMENT'
                            ? 'INSTALLMENT (KIST)'
                            : log.status === 'ACTIVE'
                            ? 'VERIFIED ACTIVE'
                            : log.status === 'EXPIRED'
                            ? 'PLAN EXPIRED'
                            : 'DUPLICATE SCAN'}
                          {log.details && ` • ${log.details}`}
                        </p>
                      </div>
                    </div>

                    <div className="flex gap-2 w-full sm:w-auto justify-end shrink-0">
                      <button
                        type="button"
                        onClick={() => handleInspectRecordCard(log.userId)}
                        className={`p-2 rounded-xl border cursor-pointer transition-all ${
                          isDark ? 'bg-zinc-800 border-zinc-700 text-emerald-400 hover:bg-zinc-700' : 'bg-emerald-50 border-emerald-200 text-emerald-700 hover:bg-emerald-100'
                        }`}
                        title="Open Verify Card"
                      >
                        <Eye className="w-4 h-4" />
                      </button>
                      <a
                        href={`tel:${log.phone}`}
                        className={`p-2 rounded-xl border ${
                          isDark ? 'bg-zinc-800 border-zinc-700 text-white' : 'bg-white border-slate-200 text-slate-800'
                        }`}
                        title="Voice Call"
                      >
                        <Phone className="w-4 h-4" />
                      </a>
                      <a
                        href={`https://wa.me/${String(log.phone).replace(/\D/g, '')}`}
                        target="_blank"
                        rel="noreferrer"
                        className="p-2 bg-emerald-600/20 text-emerald-500 hover:bg-emerald-600 hover:text-white border border-emerald-500/30 rounded-xl transition-all"
                        title="WhatsApp Member"
                      >
                        <MessageCircle className="w-4 h-4" />
                      </a>
                    </div>
                  </div>
                );
              })
            : (filteredSheetRows as AggregatedMemberAudit[]).map(record => (
                <div
                  key={record.userId}
                  className={`p-3.5 sm:p-4 rounded-2xl border flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 transition-all ${
                    record.isCancelled
                      ? isDark
                        ? 'bg-red-950/25 border-red-500/45'
                        : 'bg-red-50/90 border-red-300'
                      : record.isTemporary
                      ? isDark
                        ? 'bg-cyan-950/25 border-cyan-500/45'
                        : 'bg-cyan-50/85 border-cyan-300'
                      : record.isInstallment
                      ? isDark
                        ? 'bg-purple-950/20 border-purple-500/45'
                        : 'bg-purple-50/85 border-purple-300'
                      : record.isDuplicate
                      ? isDark
                        ? 'bg-amber-950/15 border-amber-500/40'
                        : 'bg-amber-50/80 border-amber-300'
                      : record.memberStatus === 'EXPIRED'
                      ? isDark
                        ? 'bg-rose-950/15 border-rose-500/40'
                        : 'bg-rose-50/80 border-rose-300'
                      : isDark
                      ? 'bg-zinc-900/90 border-emerald-500/30'
                      : 'bg-emerald-50/60 border-emerald-200'
                  }`}
                >
                  <div className="flex items-start gap-3 min-w-0 w-full">
                    <div
                      onClick={() => {
                        if (record.user) {
                          openStudentPhotoLightbox({
                            photoUrl: record.user.photoUrl || '',
                            studentName: record.name,
                            studentPhone: record.phone,
                            user: record.user,
                            seatNumber: record.seatNumber || undefined,
                            cabinId: record.cabinId || undefined,
                            expiryDate: record.latestBooking?.endDate,
                            status: record.memberStatus
                          });
                        }
                      }}
                      className="w-12 h-12 rounded-xl overflow-hidden bg-slate-800 text-white flex items-center justify-center font-black shrink-0 border border-white/20 cursor-pointer hover:scale-105 transition-transform"
                      title="Click to enlarge member photo"
                    >
                      {record.photoUrl ? (
                        <img
                          src={record.photoUrl}
                          alt={record.name}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                          onError={e => {
                            (e.currentTarget as HTMLImageElement).style.display = 'none';
                          }}
                        />
                      ) : (
                        record.name.charAt(0).toUpperCase()
                      )}
                    </div>

                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <p className={`font-black text-sm uppercase truncate ${headingTextClass}`}>{record.name}</p>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[9px] font-black uppercase ${
                            record.isCancelled
                              ? 'bg-red-600 text-white'
                              : record.memberStatus === 'ACTIVE'
                              ? 'bg-emerald-600 text-white'
                              : 'bg-rose-600 text-white'
                          }`}
                        >
                          {record.isCancelled ? 'CANCELLED' : record.memberStatus === 'ACTIVE' ? 'APPROVED ACTIVE' : 'EXPIRED'}
                        </span>
                        {record.isTemporary && (
                          <span className="px-2 py-0.5 rounded-full text-[9px] font-black uppercase bg-cyan-500 text-slate-950 flex items-center gap-1">
                            <Sparkles className="w-2.5 h-2.5" />
                            <span>TEMPORARY PASS</span>
                          </span>
                        )}
                        {record.isInstallment && (
                          <span className="px-2 py-0.5 rounded-full text-[9px] font-black uppercase bg-purple-600 text-white">
                            KIST {record.dueAmount > 0 ? `• DUE ₹${record.dueAmount}` : '• PAID'}
                          </span>
                        )}
                        {record.isDuplicate && (
                          <span className="px-2 py-0.5 rounded-full text-[9px] font-black uppercase bg-amber-500 text-slate-950">
                            DUPLICATE {record.scanCount}x
                          </span>
                        )}
                        {record.seatNumber && (
                          <span className="px-2 py-0.5 rounded-md bg-slate-500/15 text-[9px] font-black uppercase">
                            Seat #{record.seatNumber} {record.cabinId ? `(${record.cabinId})` : ''}
                          </span>
                        )}
                      </div>

                      <p className={`text-[10.5px] font-mono tabular-nums ${subtextClass}`}>
                        ID: {record.phone}{' '}
                        {(record.tempDetails?.receiptNo || record.latestBooking?.receiptNo)
                          ? `• Rcpt #${record.tempDetails?.receiptNo || record.latestBooking?.receiptNo}`
                          : ''}{' '}
                        • First Scan: {formatExactISTTime(record.firstScanTime)}
                      </p>

                      {record.isTemporary && record.tempDetails && (
                        <div className="p-2 rounded-xl bg-cyan-500/10 border border-cyan-500/30 text-[10px] font-bold flex flex-wrap items-center gap-x-3 gap-y-1 tabular-nums">
                          <span className="text-cyan-400 font-black">
                            {record.tempDetails.passTypeLabel}
                          </span>
                          <span>Shift: {record.tempDetails.shiftLabel} ({record.tempDetails.timeSlot})</span>
                          <span>Zone: {record.tempDetails.studyZone}</span>
                          <span>
                            Valid: {formatDateShortIST(record.tempDetails.startDate)} →{' '}
                            {formatDateShortIST(record.tempDetails.endDate)} ({record.tempDetails.totalDays}d)
                          </span>
                          <span className="text-emerald-500 font-black">
                            Paid: ₹{record.tempDetails.paidAmount.toLocaleString('en-IN')} ({record.tempDetails.paymentMode})
                          </span>
                        </div>
                      )}

                      {record.isInstallment && (
                        <div className="p-2 rounded-xl bg-purple-500/10 border border-purple-500/25 text-[10px] font-bold flex flex-wrap items-center gap-x-3 gap-y-1 tabular-nums">
                          <span className="text-purple-500 font-black">
                            Total: ₹{record.totalFee.toLocaleString('en-IN')}
                          </span>
                          <span className="text-emerald-500 font-black">
                            Paid: ₹{record.paidAmount.toLocaleString('en-IN')}
                            {record.kistExpression && ` (${record.kistExpression})`}
                          </span>
                          <span className={record.dueAmount > 0 ? 'text-rose-500 font-black' : 'text-emerald-500 font-black'}>
                            Due: ₹{record.dueAmount.toLocaleString('en-IN')}
                          </span>
                          {record.nextDueDate && <span className="opacity-80">Next Due: {record.nextDueDate}</span>}
                          {record.installmentNotes && <span className="opacity-75 italic">Note: {record.installmentNotes}</span>}
                        </div>
                      )}

                      {record.isCancelled && (
                        <p className="text-[10px] font-black text-red-500 tabular-nums">
                          CANCELLED RECEIPT • Refund ₹{record.refundAmount.toLocaleString('en-IN')}
                          {record.cancellationReason ? ` • ${record.cancellationReason}` : ''}
                        </p>
                      )}

                      {record.memberStatus === 'EXPIRED' && (
                        <p className="text-[10px] font-bold text-rose-500 tabular-nums">
                          Plan Ended: {record.latestBooking?.endDate ? new Date(record.latestBooking.endDate).toLocaleDateString('en-IN') : 'No Active Plan'}
                          {record.daysDelta > -900 && record.daysDelta <= 0 ? ` (${Math.abs(record.daysDelta)} days overdue)` : ''}
                          {record.approvedBy !== 'N/A' ? ` • Mgr: ${record.approvedBy}` : ''}
                        </p>
                      )}

                      {record.duplicateTimestamps.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1 pt-0.5 tabular-nums">
                          <span className="text-[9.5px] font-black uppercase text-amber-500">Duplicate Times:</span>
                          {record.duplicateTimestamps.map((ts, dIdx) => (
                            <span
                              key={`${ts}-${dIdx}`}
                              className="px-1.5 py-0.5 rounded bg-amber-500/20 border border-amber-500/30 text-[9.5px] font-mono font-bold text-amber-500"
                            >
                              #{dIdx + 2} @ {formatClockOnlyIST(ts)}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2 w-full sm:w-auto justify-end shrink-0">
                    {record.isInstallment && record.dueAmount > 0 && record.latestBooking && (
                      <button
                        type="button"
                        onClick={() => openPayKistModal(record.latestBooking!, record.name, record.phone, record.seatNumber)}
                        className="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-[10px] uppercase tracking-wider flex items-center gap-1 shadow-xs cursor-pointer"
                        title="Record Installment Payment"
                      >
                        <Coins className="w-3.5 h-3.5" />
                        <span>किश्त भरें (₹{record.dueAmount})</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleInspectRecordCard(record.userId)}
                      className={`p-2 rounded-xl border cursor-pointer transition-all ${
                        isDark ? 'bg-zinc-800 border-zinc-700 text-emerald-400 hover:bg-zinc-700' : 'bg-emerald-50 border-emerald-200 text-emerald-700 hover:bg-emerald-100'
                      }`}
                      title="Open Verify Card"
                    >
                      <Eye className="w-4 h-4" />
                    </button>
                    <a
                      href={`tel:${record.phone}`}
                      className={`p-2 rounded-xl border ${
                        isDark ? 'bg-zinc-800 border-zinc-700 text-white' : 'bg-white border-slate-200 text-slate-800'
                      }`}
                      title="Voice Call"
                    >
                      <Phone className="w-4 h-4" />
                    </a>
                    <a
                      href={`https://wa.me/${String(record.phone).replace(/\D/g, '')}`}
                      target="_blank"
                      rel="noreferrer"
                      className="p-2 bg-emerald-600/20 text-emerald-500 hover:bg-emerald-600 hover:text-white border border-emerald-500/30 rounded-xl transition-all"
                      title="WhatsApp Member"
                    >
                      <MessageCircle className="w-4 h-4" />
                    </a>
                  </div>
                </div>
              ))}

          {filteredSheetRows.length === 0 && (
            <div className="text-center py-12 opacity-55 space-y-2 px-3">
              <List className="w-9 h-9 mx-auto text-emerald-500" />
              <p className="text-xs font-black uppercase tracking-wider">No Scanned Entries Found</p>
            </div>
          )}
        </div>
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Slide Indicator Dots + Swipe Cue */}
        <div className="flex items-center justify-center gap-2 pt-0.5 select-none">
          <button
            type="button"
            onClick={() => switchDeckCard('VERIFY')}
            aria-label="Go to Verify Card"
            className={`h-2 rounded-full transition-all cursor-pointer ${
              activeDeckCard === 'VERIFY'
                ? 'w-6 bg-emerald-500'
                : isDark
                ? 'w-2 bg-zinc-700 hover:bg-zinc-500'
                : 'w-2 bg-slate-300 hover:bg-slate-400'
            }`}
          />
          <button
            type="button"
            onClick={() => switchDeckCard('SHEET')}
            aria-label="Go to Scanned Sheet"
            className={`h-2 rounded-full transition-all cursor-pointer ${
              activeDeckCard === 'SHEET'
                ? 'w-6 bg-emerald-500'
                : isDark
                ? 'w-2 bg-zinc-700 hover:bg-zinc-500'
                : 'w-2 bg-slate-300 hover:bg-slate-400'
            }`}
          />
          <span className={`text-[9px] font-bold uppercase tracking-wider ml-1 ${subtextClass}`}>
            {activeDeckCard === 'VERIFY' ? '1/2 • Swipe Left for Sheet' : '2/2 • Swipe Right for Card'}
          </span>
        </div>
      </div>

      {/* ADVANCED DRAGGABLE FLOATING SCANNER COMMAND DOCK */}
      <div
        ref={dockRef}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        style={{ left: `${buttonPos.x}px`, top: `${buttonPos.y}px`, touchAction: 'none' }}
        className={`fixed z-[100] select-none transition-shadow ${isDragging ? 'scale-[1.02]' : ''}`}
      >
        <div className="rounded-2xl bg-slate-950/95 backdrop-blur-xl border border-emerald-500/40 text-white shadow-2xl p-2 flex flex-col gap-1.5 min-w-[214px]">
          {/* Drag Bar + Status */}
          <div className="flex items-center justify-between gap-2 cursor-move px-1">
            <div className="flex items-center gap-1.5">
              <Move className="w-3 h-3 text-emerald-400" />
              <span className="text-[9px] font-black uppercase tracking-wider text-emerald-300">
                Floating Scanner
              </span>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setIsFloatingCollapsed(prev => !prev)}
                className="p-1 rounded-lg hover:bg-white/10 text-slate-300 cursor-pointer"
                title={isFloatingCollapsed ? 'Expand Scanner Dock' : 'Minimize Scanner Dock'}
              >
                {isFloatingCollapsed ? <Maximize2 className="w-3 h-3" /> : <Minimize2 className="w-3 h-3" />}
              </button>
            </div>
          </div>

          {!isFloatingCollapsed && (
            <>
              {/* Live Mini Counters */}
              <div className="grid grid-cols-4 gap-1 text-center tabular-nums">
                <div className="px-1 py-1 rounded-lg bg-emerald-500/15 border border-emerald-500/30">
                  <p className="text-[7px] font-black text-emerald-300 uppercase">Active</p>
                  <p className="text-[11px] font-black text-white leading-tight">{auditStats.activeCount}</p>
                </div>
                <div className="px-1 py-1 rounded-lg bg-cyan-500/15 border border-cyan-500/30">
                  <p className="text-[7px] font-black text-cyan-300 uppercase">Temp</p>
                  <p className="text-[11px] font-black text-white leading-tight">{auditStats.temporaryCount}</p>
                </div>
                <div className="px-1 py-1 rounded-lg bg-rose-500/15 border border-rose-500/30">
                  <p className="text-[7px] font-black text-rose-300 uppercase">Exp</p>
                  <p className="text-[11px] font-black text-white leading-tight">{auditStats.expiredCount}</p>
                </div>
                <div className="px-1 py-1 rounded-lg bg-amber-500/15 border border-amber-500/30">
                  <p className="text-[7px] font-black text-amber-300 uppercase">Dup</p>
                  <p className="text-[11px] font-black text-white leading-tight">{auditStats.duplicateMembers}</p>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => startScanner()}
                  className="flex-1 py-1.5 px-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-[10px] uppercase tracking-wider flex items-center justify-center gap-1.5 cursor-pointer shadow-md"
                >
                  <Scan className="w-3.5 h-3.5" />
                  <span>Scan QR</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsAutoScan(prev => !prev)}
                  className={`px-2 py-1.5 rounded-xl border text-[9px] font-black uppercase cursor-pointer ${
                    isAutoScan
                      ? 'bg-amber-500 text-slate-950 border-amber-400'
                      : 'bg-white/10 text-slate-300 border-white/15'
                  }`}
                  title="Toggle Continuous Auto-Scan"
                >
                  {isAutoScan ? 'Auto' : '1-Tap'}
                </button>
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setIsReportModalOpen(true)}
                  disabled={auditRecords.length === 0}
                  className="flex-1 py-1.5 px-2 rounded-xl bg-indigo-600/90 hover:bg-indigo-500 disabled:opacity-40 text-white font-black text-[9.5px] uppercase tracking-wider flex items-center justify-center gap-1 cursor-pointer"
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>Report ({auditRecords.length})</span>
                </button>
                <button
                  type="button"
                  onClick={handlePrintAuditReport}
                  disabled={isPrintingReport || auditRecords.length === 0}
                  className="p-1.5 rounded-xl bg-teal-600/90 hover:bg-teal-500 disabled:opacity-40 text-white cursor-pointer"
                  title="Direct A4 Print Checking Audit Report"
                >
                  {isPrintingReport ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Printer className="w-3.5 h-3.5" />}
                </button>
                <button
                  type="button"
                  onClick={() => setIsSoundEnabled(prev => !prev)}
                  className="p-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-slate-200 cursor-pointer"
                  title="Toggle Beep Sound"
                >
                  {isSoundEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
                </button>
                <button
                  type="button"
                  onClick={clearSessionLogs}
                  disabled={sessionLogs.length === 0}
                  className="p-1.5 rounded-xl bg-rose-600/80 hover:bg-rose-600 disabled:opacity-40 text-white cursor-pointer"
                  title="Clear Session"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </>
          )}

          {isFloatingCollapsed && (
            <button
              type="button"
              onClick={() => startScanner()}
              className="py-2 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-[10px] uppercase flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Scan className="w-4 h-4" />
              <span>Scan ({auditStats.uniqueMembers})</span>
            </button>
          )}
        </div>
      </div>

      {/* MOVABLE / FLOATING MINI QR CAMERA WINDOW (NON-BLOCKING SO STAFF CAN USE PAGE SIMULTANEOUSLY) */}
      {isScannerOpen && (
        <div
          ref={scannerModalRef}
          style={{ left: `${scannerModalPos.x}px`, top: `${scannerModalPos.y}px` }}
          className={`fixed z-[150] w-[290px] sm:w-[330px] max-w-[94vw] rounded-2xl border-2 border-emerald-400/70 bg-slate-950/95 text-white shadow-2xl backdrop-blur-xl overflow-hidden transition-shadow ${
            isDraggingScanner ? 'ring-4 ring-emerald-400/35' : ''
          }`}
        >
          {/* Draggable Mini Header Bar */}
          <div
            onPointerDown={onScannerPointerDown}
            style={{ touchAction: 'none' }}
            className={`px-3 py-2 bg-emerald-950/80 border-b border-white/10 flex items-center justify-between gap-2 select-none ${
              isDraggingScanner ? 'cursor-grabbing bg-emerald-900/90' : 'cursor-grab'
            }`}
          >
            <div className="flex items-center gap-2 min-w-0 pointer-events-none">
              <Move className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <div className="min-w-0">
                <p className="text-[11px] font-black uppercase tracking-wider text-emerald-300 truncate">
                  Mini QR Scanner
                </p>
                <p className="text-[9px] text-slate-300 font-mono truncate tabular-nums">
                  Hold & drag to move • Scans: {auditStats.totalScans}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={resetScannerPosition}
                className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer"
                title="Reset Scanner Corner"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setIsSoundEnabled(prev => !prev)}
                className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer"
                title="Toggle Beep Audio"
              >
                {isSoundEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
              </button>
              <button
                type="button"
                onClick={() => setIsScannerMinimized(prev => !prev)}
                className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer"
                title={isScannerMinimized ? 'Expand Mini Camera' : 'Minimize Camera Window'}
              >
                {isScannerMinimized ? <Maximize2 className="w-3.5 h-3.5" /> : <Minimize2 className="w-3.5 h-3.5" />}
              </button>
              <button
                type="button"
                onClick={stopScanner}
                className="p-1.5 rounded-lg bg-rose-500/80 hover:bg-rose-500 text-white cursor-pointer"
                title="Close Scanner"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className={isScannerMinimized ? 'p-2' : 'p-2.5 space-y-2'}>
            {/* Compact Mini Camera Viewport (kept mounted even if minimized so stream stays alive) */}
            <div className={isScannerMinimized ? 'hidden' : 'space-y-2'}>
              <div className="relative h-[215px] w-full rounded-xl overflow-hidden border border-emerald-500/45 bg-zinc-950 flex items-center justify-center">
                <div id={scannerContainerId} className="w-full h-full"></div>

                {/* SCAN ALERT OVERLAY WITH DIRECT PAY INSTALLMENT OPTION */}
                {scanAlert && (
                  <div className="absolute inset-0 z-50 flex flex-col items-center justify-center bg-black/92 backdrop-blur-md p-3 text-center tabular-nums overflow-y-auto">
                    {scanAlert.member?.photoUrl ? (
                      <img
                        src={convertGoogleDriveUrlToDirect(scanAlert.member.photoUrl)}
                        alt={scanAlert.member.name}
                        referrerPolicy="no-referrer"
                        className={`w-14 h-14 rounded-xl object-cover border-2 mb-1.5 shadow ${
                          scanAlert.type === 'INSTALLMENT' ? 'border-purple-400' :
                          scanAlert.type === 'TEMPORARY' ? 'border-cyan-400' :
                          scanAlert.type === 'SUCCESS' ? 'border-emerald-400' :
                          scanAlert.type === 'WARNING' ? 'border-amber-400' : 'border-rose-400'
                        }`}
                      />
                    ) : null}

                    <h3 className={`text-sm font-black uppercase leading-tight ${
                      scanAlert.type === 'CANCELLED' ? 'text-red-400' :
                      scanAlert.type === 'TEMPORARY' ? 'text-cyan-300' :
                      scanAlert.type === 'INSTALLMENT' ? 'text-purple-300' :
                      scanAlert.type === 'SUCCESS' ? 'text-emerald-400' :
                      scanAlert.type === 'WARNING' ? 'text-amber-400' : 'text-rose-400'
                    }`}>
                      {scanAlert.message}
                    </h3>
                    {scanAlert.subtext && (
                      <p className="text-[10.5px] text-zinc-200 font-bold truncate max-w-full mt-0.5">{scanAlert.subtext}</p>
                    )}
                    {scanAlert.seatNumber && (
                      <p className="text-[10px] text-amber-300 font-mono font-bold">Seat #{scanAlert.seatNumber}</p>
                    )}

                    {scanAlert.dueAmount && scanAlert.dueAmount > 0 && (
                      <div className="mt-1.5 flex flex-col items-center gap-1.5">
                        <p className="px-2.5 py-0.5 rounded-lg bg-purple-500/25 border border-purple-400/40 text-purple-200 text-[10px] font-bold">
                          Paid ₹{scanAlert.paidAmount || 0} / ₹{scanAlert.totalFee || 0} • Due ₹{scanAlert.dueAmount}
                        </p>
                        {(() => {
                          const targetBk = bookings.find(b =>
                            (scanAlert.bookingId && b.id === scanAlert.bookingId) ||
                            (scanAlert.receiptNo && String(b.receiptNo) === String(scanAlert.receiptNo) && scanAlert.member && b.userId === scanAlert.member.id)
                          );
                          if (!targetBk || !scanAlert.member) return null;
                          return (
                            <button
                              type="button"
                              onClick={() => openPayKistModal(targetBk, scanAlert.member!.name, scanAlert.member!.phone, scanAlert.seatNumber)}
                              className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[10.5px] font-black uppercase tracking-wider flex items-center gap-1 shadow-md cursor-pointer"
                            >
                              <Coins className="w-3.5 h-3.5" />
                              <span>किश्त भरें (Pay ₹{scanAlert.dueAmount})</span>
                            </button>
                          );
                        })()}
                      </div>
                    )}

                    {(scanAlert.type === 'ERROR' || scanAlert.type === 'WARNING' || scanAlert.type === 'CANCELLED') && (
                      <button
                        type="button"
                        onClick={restartScanner}
                        className="mt-2 px-3 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-white font-black uppercase text-[10px] flex items-center gap-1 cursor-pointer"
                      >
                        <RefreshCw className="w-3 h-3" /> Resume
                      </button>
                    )}
                  </div>
                )}

                {(isCameraLoading || isFileScanning) && !scanAlert && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-white bg-black/80">
                    <Loader2 className="w-7 h-7 animate-spin text-emerald-400" />
                    <p className="text-[9.5px] font-black uppercase tracking-wider opacity-75">
                      {isFileScanning ? 'Scanning Image...' : 'Starting Camera...'}
                    </p>
                  </div>
                )}

                {cameraError && !isCameraLoading && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-center p-3 bg-black/90 text-white">
                    <AlertCircle className="w-7 h-7 text-rose-400" />
                    <p className="text-[10.5px] font-bold text-rose-300 line-clamp-2">{cameraError}</p>
                    <button
                      type="button"
                      onClick={() => startScanner(selectedCameraId || undefined)}
                      className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-[10px] font-black uppercase cursor-pointer"
                    >
                      Retry
                    </button>
                  </div>
                )}
              </div>

              {/* Compact Controls Row inside Mini Scanner */}
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setIsAutoScan(prev => !prev)}
                  className={`px-2 py-1.5 rounded-lg border text-[9.5px] font-black uppercase cursor-pointer shrink-0 ${
                    isAutoScan
                      ? 'bg-emerald-600 text-white border-emerald-400'
                      : 'bg-white/10 text-slate-300 border-white/15'
                  }`}
                >
                  {isAutoScan ? 'Auto: ON' : '1-Tap'}
                </button>
                {cameras.length > 0 && (
                  <select
                    value={selectedCameraId}
                    onChange={e => handleCameraSwitch(e.target.value)}
                    className="flex-1 min-w-0 px-2 py-1.5 rounded-lg bg-zinc-900 border border-white/15 text-white text-[10px] font-bold outline-none truncate"
                  >
                    <option value="">Back Cam</option>
                    {cameras.map(c => (
                      <option key={c.id} value={c.id}>{c.label}</option>
                    ))}
                  </select>
                )}
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="px-2 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white text-[9.5px] font-black uppercase flex items-center gap-1 cursor-pointer shrink-0"
                  title="Upload QR Image"
                >
                  <ImageIcon className="w-3.5 h-3.5 text-emerald-400" />
                  <span>QR Pic</span>
                </button>
                <input type="file" ref={fileInputRef} className="hidden" accept="image/*" onChange={handleFileScan} />
              </div>

              {sessionLogs.length > 0 && (
                <div className="flex gap-1 overflow-x-auto pb-0.5 scrollbar-none">
                  {sessionLogs.slice(0, 5).map((entry, idx) => (
                    <span
                      key={`${entry.userId}-${entry.timestamp}-${idx}`}
                      className="px-2 py-0.5 rounded-md bg-white/10 text-[9px] font-mono font-bold shrink-0 truncate max-w-[115px]"
                    >
                      {entry.name.split(' ')[0]} · {entry.status}
                    </span>
                  ))}
                </div>
              )}
            </div>

            {isScannerMinimized && (
              <div className="flex items-center justify-between gap-2 text-[10px] font-bold text-emerald-300">
                <span>Camera active in background</span>
                <button
                  type="button"
                  onClick={() => setIsScannerMinimized(false)}
                  className="px-2 py-1 rounded-lg bg-emerald-600 text-white text-[9.5px] font-black uppercase cursor-pointer"
                >
                  Expand
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* ADVANCED CHECKING AUDIT REPORT MODAL (PRINT + VIEW + PDF + JPG + CSV) */}
      {/* ===================================================================== */}
      {isReportModalOpen && (
        <div className="fixed inset-0 z-[170] bg-black/85 backdrop-blur-md flex items-center justify-center p-2 sm:p-5 overflow-y-auto">
          <div className="w-full max-w-5xl rounded-3xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden flex flex-col max-h-[94vh]">
            {/* Modal Control Header */}
            <div className="p-3.5 sm:p-5 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50 dark:bg-slate-900">
              <div>
                <h2 className="text-base sm:text-lg font-black uppercase tracking-tight text-slate-900 dark:text-white flex items-center gap-2">
                  <FileText className="w-5 h-5 text-indigo-500" />
                  <span>Checking Members Audit Report</span>
                </h2>
                <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                  A4 Print • Temporary Pass Dossier • Installment Kist • Cancelled Receipts • Photo &amp; Duplicate Audit
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handlePrintAuditReport}
                  disabled={isPrintingReport || auditRecords.length === 0}
                  className="px-3.5 py-2 rounded-xl bg-teal-600 hover:bg-teal-500 disabled:opacity-40 text-white text-xs font-black uppercase flex items-center gap-1.5 cursor-pointer shadow-sm active:scale-95 transition-all"
                  title="Direct A4 Print Report"
                >
                  {isPrintingReport ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Printer className="w-3.5 h-3.5" />}
                  <span>{isPrintingReport ? 'Printing...' : 'Print Report'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleDownloadPrintableHtml}
                  disabled={auditRecords.length === 0}
                  className="px-3 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 disabled:opacity-40 text-white text-xs font-black uppercase flex items-center gap-1.5 cursor-pointer shadow-sm active:scale-95 transition-all"
                  title="Download Standalone Auto-Printing A4 HTML Sheet"
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>Print Sheet</span>
                </button>
                <button
                  type="button"
                  onClick={handleDownloadAuditReportJPG}
                  disabled={isExportingJpg || auditRecords.length === 0}
                  className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-40 text-white text-xs font-black uppercase flex items-center gap-1.5 cursor-pointer"
                >
                  {isExportingJpg ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ImageIcon className="w-3.5 h-3.5 text-amber-400" />}
                  <span>JPG</span>
                </button>
                <button
                  type="button"
                  onClick={handleExportCSV}
                  disabled={auditRecords.length === 0}
                  className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white text-xs font-black uppercase flex items-center gap-1.5 cursor-pointer"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  <span>CSV</span>
                </button>
                <button
                  type="button"
                  onClick={handleCopyAuditSummary}
                  className="px-3 py-2 rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-800 dark:text-slate-200 text-xs font-black uppercase flex items-center gap-1.5 cursor-pointer"
                >
                  {copiedSummary ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedSummary ? 'Copied' : 'Copy'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsReportModalOpen(false)}
                  className="p-2 rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Interactive Print Status Banner */}
            {printStatusToast && (
              <div className="px-4 py-2.5 bg-teal-950/90 border-b border-teal-500/40 text-teal-100 flex flex-wrap items-center justify-between gap-2 text-xs font-bold">
                <div className="flex items-center gap-2">
                  <Printer className="w-4 h-4 text-teal-400 shrink-0" />
                  <span>{printStatusToast}</span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleDownloadPrintableHtml}
                    className="px-2.5 py-1 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-[10px] font-black uppercase cursor-pointer"
                  >
                    Download Print HTML
                  </button>
                  <button
                    type="button"
                    onClick={() => setPrintStatusToast(null)}
                    className="text-teal-300 hover:text-white px-1 cursor-pointer"
                  >
                    ✕
                  </button>
                </div>
              </div>
            )}

            {/* Report Scope Filter Pills + Report View Mode Switcher */}
            <div className="px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[10px] font-black uppercase tracking-wider text-slate-500 mr-1">Filter:</span>
                {[
                  { id: 'ALL', label: `All (${auditStats.uniqueMembers})` },
                  { id: 'ACTIVE', label: `Active (${auditStats.activeCount})` },
                  { id: 'TEMPORARY', label: `Temporary (${auditStats.temporaryCount})` },
                  { id: 'INSTALLMENTS', label: `Kist (${auditStats.installmentCount})` },
                  { id: 'CANCELLED', label: `Cancelled (${auditStats.cancelledCount})` },
                  { id: 'EXPIRED', label: `Expired (${auditStats.expiredCount})` },
                  { id: 'DUPLICATE', label: `Duplicates (${auditStats.duplicateMembers})` }
                ].map(opt => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setReportFilter(opt.id as any)}
                    className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase cursor-pointer transition-all whitespace-nowrap ${
                      reportFilter === opt.id
                        ? opt.id === 'TEMPORARY'
                          ? 'bg-cyan-600 text-white'
                          : opt.id === 'INSTALLMENTS'
                          ? 'bg-purple-600 text-white'
                          : opt.id === 'CANCELLED'
                          ? 'bg-red-600 text-white'
                          : 'bg-indigo-600 text-white'
                        : 'bg-slate-100 dark:bg-slate-900 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 self-start">
                <span className="text-[9.5px] font-black uppercase text-slate-500 px-2">View:</span>
                {[
                  { id: 'DETAILED', label: 'Detailed', icon: Layers },
                  { id: 'TABLE', label: 'Table', icon: TableIcon },
                  { id: 'CARDS', label: 'Cards', icon: LayoutGrid }
                ].map(v => {
                  const IconComp = v.icon;
                  return (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => setReportViewMode(v.id as any)}
                      className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase flex items-center gap-1 cursor-pointer transition-all whitespace-nowrap ${
                        reportViewMode === v.id
                          ? 'bg-indigo-600 text-white shadow-xs'
                          : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800'
                      }`}
                    >
                      <IconComp className="w-3 h-3" />
                      <span>{v.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Scrollable Report Preview & Capture Node */}
            <div className="flex-1 overflow-y-auto p-3 sm:p-5 bg-slate-100 dark:bg-slate-900/50">
              <div
                id="checking-audit-report-export"
                data-theme="light"
                className="bg-white text-slate-900 rounded-2xl border border-slate-200 shadow-sm p-5 sm:p-7 space-y-6 mx-auto"
              >
                {/* Official Report Header */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b-2 border-slate-900">
                  <div>
                    <p className="text-[10px] font-black uppercase tracking-[0.25em] text-indigo-700">
                      {appSettings?.app_name || 'SUPER 100 LIBRARY'} • ACCESS VERIFICATION AUDIT
                    </p>
                    <h3 className="text-xl sm:text-2xl font-black uppercase tracking-tight text-slate-950 mt-0.5">
                      Member Verification &amp; Scan Audit Report
                    </h3>
                    <p className="text-xs font-bold text-slate-600">
                      Scope: {reportFilter} • View: {reportViewMode} • Temporary Members, Installments, Cancellations &amp; Scan Audit
                    </p>
                  </div>
                  <div className="text-left sm:text-right text-xs font-mono tabular-nums">
                    <p className="font-black text-slate-900">Generated (IST)</p>
                    <p className="text-slate-600">{formatExactISTTime(new Date().toISOString())}</p>
                  </div>
                </div>

                {/* Highlight KPI Row (7 KPIs including Temporary Members) */}
                <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5 tabular-nums">
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                    <p className="text-[9px] font-black uppercase tracking-wider text-slate-500">Checked</p>
                    <p className="text-lg font-black text-slate-950 mt-0.5">{auditStats.uniqueMembers}</p>
                    <p className="text-[9.5px] font-bold text-slate-500">{auditStats.totalScans} scans</p>
                  </div>
                  <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-300">
                    <p className="text-[9px] font-black uppercase tracking-wider text-emerald-700">Active</p>
                    <p className="text-lg font-black text-emerald-800 mt-0.5">{auditStats.activeCount}</p>
                    <p className="text-[9.5px] font-bold text-emerald-700">Valid Pass</p>
                  </div>
                  <div className="p-3 rounded-xl bg-cyan-50 border border-cyan-300">
                    <p className="text-[9px] font-black uppercase tracking-wider text-cyan-800">Temporary</p>
                    <p className="text-lg font-black text-cyan-900 mt-0.5">{auditStats.temporaryCount}</p>
                    <p className="text-[9.5px] font-bold text-cyan-800">Paid ₹{auditStats.temporaryPaidTotal.toLocaleString('en-IN')}</p>
                  </div>
                  <div className="p-3 rounded-xl bg-purple-50 border border-purple-300">
                    <p className="text-[9px] font-black uppercase tracking-wider text-purple-800">Kist / Inst</p>
                    <p className="text-lg font-black text-purple-900 mt-0.5">{auditStats.installmentCount}</p>
                    <p className="text-[9.5px] font-bold text-purple-800">Due ₹{auditStats.totalInstallmentDue.toLocaleString('en-IN')}</p>
                  </div>
                  <div className="p-3 rounded-xl bg-red-50 border border-red-300">
                    <p className="text-[9px] font-black uppercase tracking-wider text-red-700">Cancelled</p>
                    <p className="text-lg font-black text-red-800 mt-0.5">{auditStats.cancelledCount}</p>
                    <p className="text-[9.5px] font-bold text-red-700">Voided Rcpt</p>
                  </div>
                  <div className="p-3 rounded-xl bg-rose-50 border border-rose-300">
                    <p className="text-[9px] font-black uppercase tracking-wider text-rose-700">Expired</p>
                    <p className="text-lg font-black text-rose-800 mt-0.5">{auditStats.expiredCount}</p>
                    <p className="text-[9.5px] font-bold text-rose-700">Renewal Due</p>
                  </div>
                  <div className="p-3 rounded-xl bg-amber-50 border border-amber-300">
                    <p className="text-[9px] font-black uppercase tracking-wider text-amber-800">Duplicates</p>
                    <p className="text-lg font-black text-amber-900 mt-0.5">{auditStats.duplicateMembers}</p>
                    <p className="text-[9.5px] font-bold text-amber-800">+{auditStats.duplicateEvents} repeats</p>
                  </div>
                </div>

                {/* DETAILED MODE HIGHLIGHT SECTIONS (TEMPORARY, INSTALLMENTS, CANCELLED, DUPLICATES, EXPIRED) */}
                {reportViewMode === 'DETAILED' && (
                  <>
                    {/* TEMPORARY MEMBERS SECTION */}
                    {(reportFilter === 'ALL' || reportFilter === 'TEMPORARY') &&
                      auditRecords.some(r => r.isTemporary) && (
                        <div className="p-4 rounded-2xl bg-cyan-50 border border-cyan-300 space-y-3">
                          <div className="flex items-center justify-between border-b border-cyan-200 pb-2">
                            <h4 className="text-xs font-black uppercase tracking-wider text-cyan-950 flex items-center gap-2">
                              <Sparkles className="w-4 h-4 text-cyan-700" />
                              <span>Highlighted: Temporary Members &amp; Short-Term Passes (अस्थायी सदस्य विवरण)</span>
                            </h4>
                            <span className="px-2 py-0.5 rounded bg-cyan-200 text-cyan-950 text-[10px] font-black">
                              {auditStats.temporaryCount} Temporary • Paid ₹{auditStats.temporaryPaidTotal.toLocaleString('en-IN')}
                            </span>
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            {auditRecords
                              .filter(r => r.isTemporary)
                              .map(r => {
                                const td = r.tempDetails;
                                return (
                                  <div key={`temp-${r.userId}`} className="p-3 rounded-xl bg-white border border-cyan-200 flex items-start gap-3">
                                    <div className="w-11 h-11 rounded-lg overflow-hidden bg-cyan-100 text-cyan-900 font-black flex items-center justify-center shrink-0 border border-cyan-300">
                                      {r.photoUrl ? (
                                        <img src={r.photoUrl} alt={r.name} referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                                      ) : (
                                        r.name.charAt(0).toUpperCase()
                                      )}
                                    </div>
                                    <div className="min-w-0 flex-1 tabular-nums">
                                      <div className="flex items-center justify-between gap-2">
                                        <p className="text-xs font-black uppercase text-slate-900 truncate">{r.name}</p>
                                        <span className="px-1.5 py-0.5 rounded text-[8.5px] font-black shrink-0 bg-cyan-600 text-white uppercase">
                                          {td?.passTypeLabel || 'TEMP PASS'}
                                        </span>
                                      </div>
                                      <p className="text-[10px] font-mono text-slate-600">
                                        {r.phone} {r.seatNumber ? `• Seat #${r.seatNumber}` : '• Floating'} ({td?.studyZone || r.cabinId || 'Main Hall'})
                                      </p>
                                      <p className="text-[10px] font-bold text-slate-700 mt-0.5">
                                        Shift: {td?.shiftLabel || 'Full Day'} ({td?.timeSlot || 'Standard'})
                                      </p>
                                      <p className="text-[10px] font-black text-cyan-900 mt-0.5">
                                        Valid: {formatDateShortIST(td?.startDate || r.latestBooking?.startDate)} → {formatDateShortIST(td?.endDate || r.latestBooking?.endDate)} ({td?.totalDays || 1} Days)
                                      </p>
                                      <p className="text-[9.5px] font-bold text-emerald-700">
                                        Paid: ₹{Number(td?.paidAmount ?? r.paidAmount).toLocaleString('en-IN')} ({td?.paymentMode || 'CASH'}) • Rcpt #{td?.receiptNo || r.latestBooking?.receiptNo || 'TEMP'}
                                      </p>
                                    </div>
                                  </div>
                                );
                              })}
                          </div>
                        </div>
                      )}

                    {/* INSTALLMENT MEMBERS SECTION */}
                    {(reportFilter === 'ALL' || reportFilter === 'INSTALLMENTS') &&
                      auditRecords.some(r => r.isInstallment) && (
                        <div className="p-4 rounded-2xl bg-purple-50 border border-purple-300 space-y-3">
                          <div className="flex items-center justify-between border-b border-purple-200 pb-2">
                            <h4 className="text-xs font-black uppercase tracking-wider text-purple-900 flex items-center gap-2">
                              <Coins className="w-4 h-4 text-purple-700" />
                              <span>Highlighted: Fee Installment Members &amp; Kist Breakdown</span>
                            </h4>
                            <span className="px-2 py-0.5 rounded bg-purple-200 text-purple-950 text-[10px] font-black">
                              {auditStats.installmentCount} Accounts • Pending ₹{auditStats.totalInstallmentDue.toLocaleString('en-IN')}
                            </span>
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            {auditRecords
                              .filter(r => r.isInstallment)
                              .map(r => (
                                <div key={`inst-${r.userId}`} className="p-3 rounded-xl bg-white border border-purple-200 flex items-start gap-3">
                                  <div className="w-11 h-11 rounded-lg overflow-hidden bg-purple-100 text-purple-900 font-black flex items-center justify-center shrink-0 border border-purple-300">
                                    {r.photoUrl ? (
                                      <img src={r.photoUrl} alt={r.name} referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                                    ) : (
                                      r.name.charAt(0).toUpperCase()
                                    )}
                                  </div>
                                  <div className="min-w-0 flex-1 tabular-nums">
                                    <div className="flex items-center justify-between gap-2">
                                      <p className="text-xs font-black uppercase text-slate-900 truncate">{r.name}</p>
                                      <span className={`px-1.5 py-0.5 rounded text-[9px] font-black shrink-0 ${r.dueAmount > 0 ? 'bg-rose-600 text-white' : 'bg-emerald-600 text-white'}`}>
                                        {r.dueAmount > 0 ? `DUE ₹${r.dueAmount}` : 'PAID FULL'}
                                      </span>
                                    </div>
                                    <p className="text-[10px] font-mono text-slate-600">
                                      {r.phone} {r.seatNumber ? `• Seat #${r.seatNumber}` : ''} {r.latestBooking?.receiptNo ? `• Rcpt #${r.latestBooking.receiptNo}` : ''}
                                    </p>
                                    <p className="text-[10px] font-black text-purple-900 mt-1">
                                      Total: ₹{r.totalFee.toLocaleString('en-IN')} • Paid: ₹{r.paidAmount.toLocaleString('en-IN')}
                                      {r.kistExpression ? ` [Kist: ${r.kistExpression}]` : ''}
                                    </p>
                                    <p className="text-[9.5px] font-bold text-slate-600">
                                      {r.nextDueDate ? `Next Due: ${r.nextDueDate}` : 'No Next Due'}
                                      {r.installmentNotes ? ` • Note: ${r.installmentNotes}` : ''}
                                    </p>
                                  </div>
                                </div>
                              ))}
                          </div>
                        </div>
                      )}

                    {/* CANCELLED RECEIPTS SECTION */}
                    {(reportFilter === 'ALL' || reportFilter === 'CANCELLED') &&
                      auditRecords.some(r => r.isCancelled) && (
                        <div className="p-4 rounded-2xl bg-red-50 border border-red-300 space-y-3">
                          <div className="flex items-center justify-between border-b border-red-200 pb-2">
                            <h4 className="text-xs font-black uppercase tracking-wider text-red-900 flex items-center gap-2">
                              <Ban className="w-4 h-4 text-red-700" />
                              <span>Highlighted: Cancelled Receipts &amp; Refunds</span>
                            </h4>
                            <span className="px-2 py-0.5 rounded bg-red-200 text-red-950 text-[10px] font-black">
                              {auditStats.cancelledCount} Cancelled
                            </span>
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            {auditRecords
                              .filter(r => r.isCancelled)
                              .map(r => (
                                <div key={`cancel-${r.userId}`} className="p-3 rounded-xl bg-white border border-red-200 flex items-start gap-3">
                                  <div className="w-11 h-11 rounded-lg overflow-hidden bg-red-100 text-red-900 font-black flex items-center justify-center shrink-0 border border-red-300">
                                    {r.photoUrl ? (
                                      <img src={r.photoUrl} alt={r.name} referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                                    ) : (
                                      r.name.charAt(0).toUpperCase()
                                    )}
                                  </div>
                                  <div className="min-w-0 flex-1 tabular-nums">
                                    <div className="flex items-center justify-between gap-2">
                                      <p className="text-xs font-black uppercase text-slate-900 truncate">{r.name}</p>
                                      <span className="px-1.5 py-0.5 rounded bg-red-600 text-white text-[9px] font-black shrink-0">CANCELLED</span>
                                    </div>
                                    <p className="text-[10px] font-mono text-slate-600">
                                      {r.phone} • Rcpt #{r.latestBooking?.receiptNo || 'N/A'} {r.seatNumber ? `• Seat #${r.seatNumber}` : ''}
                                    </p>
                                    <p className="text-[10px] font-black text-red-800 mt-1">
                                      Refund Issued: ₹{r.refundAmount.toLocaleString('en-IN')}
                                    </p>
                                    {r.cancellationReason && (
                                      <p className="text-[9.5px] font-bold text-slate-600">Reason: {r.cancellationReason}</p>
                                    )}
                                  </div>
                                </div>
                              ))}
                          </div>
                        </div>
                      )}

                    {/* DUPLICATE SCANS TIMELINE */}
                    {(reportFilter === 'ALL' || reportFilter === 'DUPLICATE') &&
                      auditRecords.some(r => r.isDuplicate) && (
                        <div className="p-4 rounded-2xl bg-amber-50 border border-amber-300 space-y-3">
                          <div className="flex items-center justify-between border-b border-amber-200 pb-2">
                            <h4 className="text-xs font-black uppercase tracking-wider text-amber-900 flex items-center gap-2">
                              <AlertTriangle className="w-4 h-4 text-amber-600" />
                              <span>Highlighted: Duplicate Scan Alerts &amp; Exact Timestamps</span>
                            </h4>
                            <span className="px-2 py-0.5 rounded bg-amber-200 text-amber-950 text-[10px] font-black">
                              {auditStats.duplicateMembers} Members
                            </span>
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            {auditRecords
                              .filter(r => r.isDuplicate)
                              .map(r => (
                                <div key={`dup-${r.userId}`} className="p-3 rounded-xl bg-white border border-amber-200 flex items-start gap-3">
                                  <div className="w-11 h-11 rounded-lg overflow-hidden bg-amber-100 text-amber-900 font-black flex items-center justify-center shrink-0 border border-amber-300">
                                    {r.photoUrl ? (
                                      <img src={r.photoUrl} alt={r.name} referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                                    ) : (
                                      r.name.charAt(0).toUpperCase()
                                    )}
                                  </div>
                                  <div className="min-w-0 flex-1 tabular-nums">
                                    <div className="flex items-center justify-between gap-2">
                                      <p className="text-xs font-black uppercase text-slate-900 truncate">{r.name}</p>
                                      <span className="px-1.5 py-0.5 rounded bg-amber-500 text-white text-[9px] font-black shrink-0">{r.scanCount}x SCANS</span>
                                    </div>
                                    <p className="text-[10px] font-mono text-slate-600">
                                      {r.phone} {r.seatNumber ? `• Seat #${r.seatNumber}` : ''}
                                    </p>
                                    <p className="text-[9.5px] font-bold text-slate-700 mt-1">
                                      First Scan: {formatExactISTTime(r.firstScanTime)}
                                    </p>
                                    <p className="text-[9.5px] font-black text-amber-800 mt-0.5">
                                      Duplicates: {r.duplicateTimestamps.map((ts, i) => `#${i + 2} (${formatClockOnlyIST(ts)})`).join(', ')}
                                    </p>
                                  </div>
                                </div>
                              ))}
                          </div>
                        </div>
                      )}

                    {/* EXPIRED MEMBERS DOSSIER */}
                    {(reportFilter === 'ALL' || reportFilter === 'EXPIRED') &&
                      auditRecords.some(r => r.memberStatus === 'EXPIRED') && (
                        <div className="p-4 rounded-2xl bg-rose-50 border border-rose-300 space-y-3">
                          <div className="flex items-center justify-between border-b border-rose-200 pb-2">
                            <h4 className="text-xs font-black uppercase tracking-wider text-rose-900 flex items-center gap-2">
                              <ShieldAlert className="w-4 h-4 text-rose-600" />
                              <span>Highlighted: Expired Members Dossier (नवीनीकरण आवश्यक)</span>
                            </h4>
                            <span className="px-2 py-0.5 rounded bg-rose-200 text-rose-950 text-[10px] font-black">
                              {auditStats.expiredCount} Expired
                            </span>
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            {auditRecords
                              .filter(r => r.memberStatus === 'EXPIRED')
                              .map(r => (
                                <div key={`exp-${r.userId}`} className="p-3 rounded-xl bg-white border border-rose-200 flex items-start gap-3">
                                  <div className="w-11 h-11 rounded-lg overflow-hidden bg-rose-100 text-rose-900 font-black flex items-center justify-center shrink-0 border border-rose-300">
                                    {r.photoUrl ? (
                                      <img src={r.photoUrl} alt={r.name} referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                                    ) : (
                                      r.name.charAt(0).toUpperCase()
                                    )}
                                  </div>
                                  <div className="min-w-0 flex-1 tabular-nums">
                                    <div className="flex items-center justify-between gap-2">
                                      <p className="text-xs font-black uppercase text-slate-900 truncate">{r.name}</p>
                                      <span className="px-1.5 py-0.5 rounded bg-rose-600 text-white text-[9px] font-black shrink-0">EXPIRED</span>
                                    </div>
                                    <p className="text-[10px] font-mono text-slate-600">
                                      {r.phone} • {r.seatNumber ? `Seat #${r.seatNumber}` : 'No Seat'}
                                    </p>
                                    <p className="text-[10px] font-bold text-rose-700 mt-1">
                                      Ended: {r.latestBooking?.endDate ? new Date(r.latestBooking.endDate).toLocaleDateString('en-IN') : 'No Active Plan'}
                                      {r.daysDelta > -900 && r.daysDelta <= 0 ? ` (${Math.abs(r.daysDelta)}d overdue)` : ''}
                                    </p>
                                    <p className="text-[9.5px] font-bold text-slate-600">
                                      Scanned: {formatExactISTTime(r.lastScanTime)} • Rcpt #{r.latestBooking?.receiptNo || 'N/A'}
                                    </p>
                                  </div>
                                </div>
                              ))}
                          </div>
                        </div>
                      )}
                  </>
                )}

                {/* COMPLETE REGISTER IN CARDS VIEW OR TABLE VIEW */}
                {reportViewMode === 'CARDS' ? (
                  <div className="space-y-3">
                    <h4 className="text-xs font-black uppercase tracking-wider text-slate-800">
                      Verification Cards ({filteredReportRecords.length} Members)
                    </h4>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {filteredReportRecords.map((r, idx) => (
                        <div
                          key={`card-${r.userId}`}
                          className={`p-3.5 rounded-2xl border space-y-2 tabular-nums ${
                            r.isCancelled
                              ? 'bg-red-50 border-red-300'
                              : r.isTemporary
                              ? 'bg-cyan-50 border-cyan-300'
                              : r.isInstallment
                              ? 'bg-purple-50 border-purple-300'
                              : r.isDuplicate
                              ? 'bg-amber-50 border-amber-300'
                              : r.memberStatus === 'EXPIRED'
                              ? 'bg-rose-50 border-rose-300'
                              : 'bg-emerald-50/70 border-emerald-200'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2.5 min-w-0">
                              <span className="text-[10px] font-mono font-black text-slate-500">#{idx + 1}</span>
                              <div className="w-10 h-10 rounded-lg overflow-hidden bg-slate-200 text-slate-800 font-black flex items-center justify-center shrink-0 border border-slate-300">
                                {r.photoUrl ? (
                                  <img src={r.photoUrl} alt={r.name} referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                                ) : (
                                  r.name.charAt(0).toUpperCase()
                                )}
                              </div>
                              <div className="min-w-0">
                                <p className="text-xs font-black uppercase text-slate-950 truncate">{r.name}</p>
                                <p className="text-[10px] font-mono text-slate-600">{r.phone}</p>
                              </div>
                            </div>
                            <div className="flex flex-col items-end gap-1">
                              <span
                                className={`px-2 py-0.5 rounded-full text-[9px] font-black uppercase shrink-0 ${
                                  r.isCancelled
                                    ? 'bg-red-600 text-white'
                                    : r.isInstallment
                                    ? 'bg-purple-600 text-white'
                                    : r.memberStatus === 'ACTIVE'
                                    ? 'bg-emerald-600 text-white'
                                    : 'bg-rose-600 text-white'
                                }`}
                              >
                                {r.isCancelled ? 'CANCELLED' : r.isInstallment ? `KIST ₹${r.dueAmount} DUE` : r.memberStatus}
                              </span>
                              {r.isTemporary && (
                                <span className="px-2 py-0.5 rounded-full text-[8.5px] font-black uppercase bg-cyan-600 text-white">
                                  TEMP PASS
                                </span>
                              )}
                            </div>
                          </div>
                          <div className="text-[10px] text-slate-700 grid grid-cols-2 gap-1 pt-1 border-t border-slate-200">
                            <span>Seat: <strong>{r.seatNumber ? `#${r.seatNumber}` : 'N/A'}</strong></span>
                            <span>Rcpt: <strong>#{r.tempDetails?.receiptNo || r.latestBooking?.receiptNo || 'N/A'}</strong></span>
                            <span>1st Scan: {formatClockOnlyIST(r.firstScanTime)}</span>
                            <span>Scans: <strong>{r.scanCount}x</strong></span>
                          </div>
                          {r.isTemporary && r.tempDetails && (
                            <p className="text-[10px] font-black text-cyan-900 bg-white/80 px-2 py-1 rounded-lg border border-cyan-200">
                              {r.tempDetails.passTypeLabel} • {r.tempDetails.shiftLabel} • Valid till {formatDateShortIST(r.tempDetails.endDate)} ({r.tempDetails.totalDays}d) • Paid ₹{r.tempDetails.paidAmount}
                            </p>
                          )}
                          {r.isInstallment && (
                            <p className="text-[10px] font-black text-purple-900 bg-white/80 px-2 py-1 rounded-lg border border-purple-200">
                              Total ₹{r.totalFee} • Paid ₹{r.paidAmount} {r.kistExpression ? `(${r.kistExpression})` : ''} • Due ₹{r.dueAmount}
                            </p>
                          )}
                          {r.isCancelled && (
                            <p className="text-[10px] font-black text-red-800 bg-white/80 px-2 py-1 rounded-lg border border-red-200">
                              Refund ₹{r.refundAmount} {r.cancellationReason ? `• ${r.cancellationReason}` : ''}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <h4 className="text-xs font-black uppercase tracking-wider text-slate-800">
                      Complete Verification Register ({filteredReportRecords.length} Members)
                    </h4>
                    <div className="overflow-x-auto rounded-xl border border-slate-200">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="bg-slate-900 text-white text-[9.5px] font-black uppercase tracking-wider">
                            <th className="py-2.5 px-3">#</th>
                            <th className="py-2.5 px-3">Photo &amp; Member</th>
                            <th className="py-2.5 px-3">Highlight Status</th>
                            <th className="py-2.5 px-3">Seat, Temporary Pass, Fee &amp; Kist Details</th>
                            <th className="py-2.5 px-3">Exact Scan Timestamps (IST)</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200">
                          {filteredReportRecords.map((r, idx) => {
                            const rowBg = r.isCancelled
                              ? 'bg-red-50/90'
                              : r.isTemporary
                              ? 'bg-cyan-50/85'
                              : r.isInstallment
                              ? 'bg-purple-50/85'
                              : r.isDuplicate
                              ? 'bg-amber-50/90'
                              : r.memberStatus === 'EXPIRED'
                              ? 'bg-rose-50/90'
                              : 'bg-emerald-50/40';
                            return (
                              <tr key={r.userId} className={rowBg}>
                                <td className="py-2.5 px-3 font-mono font-black text-slate-600 tabular-nums align-top">
                                  {idx + 1}
                                </td>
                                <td className="py-2.5 px-3 align-top">
                                  <div className="flex items-center gap-2.5">
                                    <div className="w-10 h-10 rounded-lg overflow-hidden bg-slate-200 text-slate-800 font-black flex items-center justify-center shrink-0 border border-slate-300">
                                      {r.photoUrl ? (
                                        <img
                                          src={r.photoUrl}
                                          alt={r.name}
                                          referrerPolicy="no-referrer"
                                          className="w-full h-full object-cover"
                                        />
                                      ) : (
                                        r.name.charAt(0).toUpperCase()
                                      )}
                                    </div>
                                    <div className="min-w-0">
                                      <p className="font-black uppercase text-slate-950">{r.name}</p>
                                      <p className="text-[10px] font-mono text-slate-600">{r.phone}</p>
                                    </div>
                                  </div>
                                </td>
                                <td className="py-2.5 px-3 align-top">
                                  <div className="flex flex-col items-start gap-1">
                                    <span
                                      className={`px-2 py-0.5 rounded-full text-[9px] font-black uppercase ${
                                        r.isCancelled
                                          ? 'bg-red-600 text-white'
                                          : r.memberStatus === 'ACTIVE'
                                          ? 'bg-emerald-600 text-white'
                                          : 'bg-rose-600 text-white'
                                      }`}
                                    >
                                      {r.isCancelled ? 'CANCELLED' : r.memberStatus === 'ACTIVE' ? 'APPROVED ACTIVE' : 'EXPIRED'}
                                    </span>
                                    {r.isTemporary && (
                                      <span className="px-2 py-0.5 rounded-full text-[9px] font-black uppercase bg-cyan-600 text-white">
                                        TEMPORARY PASS
                                      </span>
                                    )}
                                    {r.isInstallment && (
                                      <span className="px-2 py-0.5 rounded-full text-[9px] font-black uppercase bg-purple-600 text-white">
                                        KIST {r.dueAmount > 0 ? `(DUE ₹${r.dueAmount})` : '(PAID)'}
                                      </span>
                                    )}
                                    {r.isDuplicate && (
                                      <span className="px-2 py-0.5 rounded-full text-[9px] font-black uppercase bg-amber-500 text-slate-950">
                                        DUPLICATE ({r.scanCount}x)
                                      </span>
                                    )}
                                  </div>
                                </td>
                                <td className="py-2.5 px-3 align-top tabular-nums">
                                  <p className="font-black text-slate-900">
                                    {r.seatNumber ? `Seat #${r.seatNumber}` : 'Unassigned'}
                                    {r.cabinId ? ` (${r.cabinId})` : ''}
                                  </p>
                                  <p className="text-[10px] text-slate-600">
                                    {r.tempDetails?.endDate
                                      ? `Valid Till: ${formatDateShortIST(r.tempDetails.endDate)}`
                                      : r.latestBooking?.endDate
                                      ? `Valid Till: ${new Date(r.latestBooking.endDate).toLocaleDateString('en-IN')}`
                                      : 'No Plan Found'}
                                  </p>
                                  <p className="text-[9.5px] text-slate-500">
                                    Rcpt #{r.tempDetails?.receiptNo || r.latestBooking?.receiptNo || 'N/A'} • Mgr: {r.approvedBy}
                                  </p>
                                  {r.isTemporary && r.tempDetails && (
                                    <p className="text-[9.5px] font-black text-cyan-900 mt-0.5">
                                      {r.tempDetails.passTypeLabel} · {r.tempDetails.shiftLabel} ({r.tempDetails.timeSlot}) · {r.tempDetails.totalDays}d · Paid ₹{r.tempDetails.paidAmount.toLocaleString('en-IN')} ({r.tempDetails.paymentMode})
                                    </p>
                                  )}
                                  {r.isInstallment && (
                                    <p className="text-[9.5px] font-black text-purple-900 mt-0.5">
                                      Total ₹{r.totalFee} · Paid ₹{r.paidAmount} {r.kistExpression ? `[${r.kistExpression}]` : ''} · Due ₹{r.dueAmount}
                                    </p>
                                  )}
                                  {r.isCancelled && (
                                    <p className="text-[9.5px] font-black text-red-700 mt-0.5">
                                      Refund ₹{r.refundAmount} {r.cancellationReason ? `• ${r.cancellationReason}` : ''}
                                    </p>
                                  )}
                                </td>
                                <td className="py-2.5 px-3 font-mono text-[10px] align-top tabular-nums">
                                  <p className="font-bold text-slate-900">
                                    1st: {formatExactISTTime(r.firstScanTime)}
                                  </p>
                                  {r.duplicateTimestamps.length > 0 && (
                                    <div className="mt-1 space-y-0.5">
                                      {r.duplicateTimestamps.map((dt, dIdx) => (
                                        <p key={`${dt}-${dIdx}`} className="font-black text-amber-800">
                                          Dup #{dIdx + 2}: {formatExactISTTime(dt)}
                                        </p>
                                      ))}
                                    </div>
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* DIRECT INSTALLMENT PAYMENT MODAL (FROM CHECKING MEMBERS SCAN OR TABLE) */}
      {payKistModal && (
        <div className="fixed inset-0 z-[180] bg-black/75 backdrop-blur-sm flex items-center justify-center p-3">
          <div className={`w-full max-w-md rounded-2xl border shadow-2xl overflow-hidden ${isDark ? 'bg-slate-900 border-purple-500/40 text-white' : 'bg-white border-purple-300 text-slate-900'}`}>
            <div className="px-4 py-3 border-b border-current/10 flex items-center justify-between bg-purple-600/15">
              <div>
                <h3 className="text-sm font-black uppercase tracking-wider text-purple-500 flex items-center gap-1.5">
                  <Coins className="w-4 h-4" /> किश्त जमा करें (Pay Installment)
                </h3>
                <p className="text-xs font-bold mt-0.5 truncate">
                  {payKistModal.memberName} • {payKistModal.seatNumber ? `Seat #${payKistModal.seatNumber}` : payKistModal.memberPhone}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPayKistModal(null)}
                className="p-1.5 rounded-lg hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitPayKist} className="p-4 space-y-3.5 text-xs">
              <div className="grid grid-cols-3 gap-2 text-center tabular-nums">
                <div className="p-2 rounded-xl bg-black/5 dark:bg-white/5 border border-current/10">
                  <p className="text-[9px] uppercase opacity-65 font-bold">Total</p>
                  <p className="font-black text-sm">₹{payKistModal.totalFee.toLocaleString('en-IN')}</p>
                </div>
                <div className="p-2 rounded-xl bg-emerald-500/10 border border-emerald-500/25">
                  <p className="text-[9px] uppercase text-emerald-500 font-bold">Paid</p>
                  <p className="font-black text-sm text-emerald-500">₹{payKistModal.paidAmount.toLocaleString('en-IN')}</p>
                </div>
                <div className="p-2 rounded-xl bg-rose-500/10 border border-rose-500/25">
                  <p className="text-[9px] uppercase text-rose-500 font-bold">Due (Max)</p>
                  <p className="font-black text-sm text-rose-500">₹{payKistModal.dueAmount.toLocaleString('en-IN')}</p>
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-black uppercase opacity-75 mb-1">
                  राशि दर्ज करें (Max ₹{payKistModal.dueAmount})
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min={1}
                    max={payKistModal.dueAmount}
                    required
                    value={payKistAmount}
                    onChange={(e) => {
                      const valNum = Math.min(payKistModal.dueAmount, Math.max(0, Number(e.target.value || 0)));
                      const valStr = e.target.value === '' ? '' : String(valNum);
                      setPayKistAmount(valStr);
                      if (payKistMode === 'CASH') setPayKistCash(valStr);
                      if (payKistMode === 'ONLINE') setPayKistOnline(valStr);
                    }}
                    className={`flex-1 px-3 py-2.5 rounded-xl border font-black text-sm font-mono outline-none ${isDark ? 'bg-slate-950 border-slate-700 text-white' : 'bg-slate-50 border-slate-300 text-slate-900'}`}
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const s = String(payKistModal.dueAmount);
                      setPayKistAmount(s);
                      if (payKistMode === 'CASH') setPayKistCash(s);
                      if (payKistMode === 'ONLINE') setPayKistOnline(s);
                    }}
                    className="px-3 py-2.5 rounded-xl bg-purple-600/20 border border-purple-500/40 text-purple-400 font-black uppercase text-[10px] cursor-pointer"
                  >
                    Full Due
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-black uppercase opacity-75 mb-1">Payment Mode</label>
                <div className="grid grid-cols-3 gap-1.5">
                  {(['CASH', 'ONLINE', 'SPLIT'] as const).map(m => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => {
                        setPayKistMode(m);
                        if (m === 'CASH') { setPayKistCash(payKistAmount); setPayKistOnline('0'); }
                        if (m === 'ONLINE') { setPayKistOnline(payKistAmount); setPayKistCash('0'); }
                      }}
                      className={`py-2 rounded-xl border font-black uppercase text-[10.5px] cursor-pointer ${
                        payKistMode === m
                          ? 'bg-emerald-600 text-white border-emerald-500'
                          : isDark ? 'bg-white/5 border-white/10 text-slate-300' : 'bg-slate-100 border-slate-200 text-slate-700'
                      }`}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              </div>

              {payKistMode === 'SPLIT' && (
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[10px] font-bold uppercase opacity-70 mb-1">Cash ₹</label>
                    <input
                      type="number"
                      min={0}
                      max={Number(payKistAmount || payKistModal.dueAmount)}
                      value={payKistCash}
                      onChange={e => setPayKistCash(e.target.value)}
                      className={`w-full px-2.5 py-2 rounded-xl border font-bold outline-none ${isDark ? 'bg-slate-950 border-slate-700' : 'bg-slate-50 border-slate-300'}`}
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold uppercase opacity-70 mb-1">Online ₹</label>
                    <input
                      type="number"
                      min={0}
                      max={Number(payKistAmount || payKistModal.dueAmount)}
                      value={payKistOnline}
                      onChange={e => setPayKistOnline(e.target.value)}
                      className={`w-full px-2.5 py-2 rounded-xl border font-bold outline-none ${isDark ? 'bg-slate-950 border-slate-700' : 'bg-slate-50 border-slate-300'}`}
                    />
                  </div>
                </div>
              )}

              {Number(payKistAmount || 0) < payKistModal.dueAmount && (
                <div>
                  <label className="block text-[10px] font-bold uppercase opacity-70 mb-1">Next Due Date (Optional)</label>
                  <input
                    type="date"
                    value={payKistNextDueDate}
                    onChange={e => setPayKistNextDueDate(e.target.value)}
                    className={`w-full px-3 py-2 rounded-xl border font-bold outline-none ${isDark ? 'bg-slate-950 border-slate-700' : 'bg-slate-50 border-slate-300'}`}
                  />
                </div>
              )}

              <div>
                <label className="block text-[10px] font-bold uppercase opacity-70 mb-1">Notes</label>
                <input
                  type="text"
                  value={payKistNotes}
                  onChange={e => setPayKistNotes(e.target.value)}
                  placeholder="Optional payment remark..."
                  className={`w-full px-3 py-2 rounded-xl border font-semibold outline-none ${isDark ? 'bg-slate-950 border-slate-700' : 'bg-slate-50 border-slate-300'}`}
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setPayKistModal(null)}
                  className={`px-4 py-2.5 rounded-xl font-bold cursor-pointer ${isDark ? 'bg-white/10 hover:bg-white/15' : 'bg-slate-200 hover:bg-slate-300'}`}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingKist}
                  className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-black uppercase tracking-wider flex items-center gap-1.5 cursor-pointer shadow-lg"
                >
                  {isSubmittingKist ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                  <span>Save Payment ✓</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default CheckingMembers;
