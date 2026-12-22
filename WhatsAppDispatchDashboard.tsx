import React, { useState, useMemo, useEffect, useCallback, useRef } from 'react';
import {
  MessageCircle, Send, Users, Filter, Search, Calendar,
  CheckCircle2, XCircle, Clock, Sparkles, ChevronRight, ChevronLeft,
  ChevronsLeft, ChevronsRight,
  Copy, Check, ShieldCheck, RefreshCw,
  Download, Plus, Trash2, Armchair,
  Eye, ListFilter, Play, RotateCcw, FileText,
  Phone, Tag, Zap, Coins, CalendarClock,
  Sun, Moon, AlertCircle, X
} from 'lucide-react';
import { User, Booking, Seat, Role, AppSettings } from './types';
import { AppTheme, formatIST, WhatsAppDispatchSkeleton } from './UI';
import { AndroidBridge } from './services/AndroidBridge';
import { getBookingDueAmount, getBookingPaidAmount, getBookingTotalFee } from './src/utils/bookingHelper';
import { useIncrementalBatchList } from './src/hooks/useIncrementalBatchList';
import { LoadNextBatchBar } from './src/components/LoadNextBatchBar';

export interface WhatsAppDispatchDashboardProps {
  theme: AppTheme;
  setTheme?: (theme: AppTheme) => void;
  users: User[];
  bookings: Booking[];
  seats: Seat[];
  appSettings: AppSettings | null;
  currentUser: User;
  onRefresh?: () => Promise<void>;
  setActiveTab?: (tab: string) => void;
}

// Available Dynamic Tags Definition
interface DynamicTag {
  tag: string;
  label: string;
  desc: string;
  example: string;
  category: 'member' | 'seat' | 'date' | 'library';
}

const AVAILABLE_TAGS: DynamicTag[] = [
  { tag: '{name}', label: 'सदस्य का नाम', desc: 'Member Full Name', example: 'Rahul Sharma', category: 'member' },
  { tag: '{phone}', label: 'मोबाइल नंबर', desc: 'Phone Number', example: '9876543210', category: 'member' },
  { tag: '{seat}', label: 'सीट नंबर', desc: 'Allotted Seat Number', example: '42', category: 'seat' },
  { tag: '{cabin}', label: 'केबिन नाम', desc: 'Cabin Name / Section', example: 'Cabin A', category: 'seat' },
  { tag: '{plan}', label: 'प्लान / प्रकार', desc: 'Membership Type', example: 'Permanent (मासिक)', category: 'member' },
  { tag: '{expiry}', label: 'समाप्ति दिनांक', desc: 'Membership Expiry Date', example: '25-Sep-2026', category: 'date' },
  { tag: '{remaining_days}', label: 'शेष दिन', desc: 'Days Left Until Expiry', example: '3 दिन शेष', category: 'date' },
  { tag: '{fees}', label: 'कुल शुल्क', desc: 'Total Booking Fee Amount', example: '₹600', category: 'seat' },
  { tag: '{paid_amount}', label: 'जमा राशि', desc: 'Total Paid Amount So Far', example: '₹400', category: 'seat' },
  { tag: '{due_amount}', label: 'बकाया किश्त', desc: 'Pending Installment Due', example: '₹200', category: 'seat' },
  { tag: '{next_due_date}', label: 'किश्त देय तिथि', desc: 'Next Installment Due Date', example: '15-Oct-2026', category: 'date' },
  { tag: '{receipt_no}', label: 'रसीद संख्या', desc: 'Latest Receipt Number', example: 'REC-1042', category: 'seat' },
  { tag: '{shift}', label: 'शिफ्ट / समय', desc: 'Shift & Timing', example: 'Full Day (24x7)', category: 'seat' },
  { tag: '{reg_date}', label: 'पंजीकरण दिनांक', desc: 'Registration Date', example: '10-Jan-2026', category: 'date' },
  { tag: '{status}', label: 'सदस्यता स्थिति', desc: 'Status (ACTIVE/EXPIRED)', example: 'ACTIVE', category: 'member' },
  { tag: '{library_name}', label: 'पुस्तकालय का नाम', desc: 'Library Name', example: 'SUPER 100 LIBRARY', category: 'library' },
  { tag: '{helpdesk_phone}', label: 'हेल्पडेस्क फोन', desc: 'Owner / Contact Phone', example: '9876543210', category: 'library' },
  { tag: '{portal_link}', label: 'पोर्टल लिंक', desc: 'Web App Access URL', example: 'https://super100.app', category: 'library' },
];

// Pre-built Message Templates (Suggestions)
interface MessageTemplate {
  id: string;
  title: string;
  hindiTitle: string;
  category: 'EXPIRY' | 'PAYMENT' | 'INSTALLMENT' | 'WELCOME' | 'NOTICE' | 'DISCIPLINE' | 'WISHES';
  badge: string;
  content: string;
}

const DEFAULT_TEMPLATES: MessageTemplate[] = [
  {
    id: 'expiry_renewal',
    title: 'Expiry & Renewal Reminder',
    hindiTitle: 'सदस्यता समाप्ति व नवीनीकरण सूचना',
    category: 'EXPIRY',
    badge: 'नवीनीकरण',
    content: `नमस्ते {name} जी,\n\n{library_name} में आपकी सीट सं. {seat} ({cabin}) की सदस्यता दिनांक {expiry} को समाप्त हो रही है ({remaining_days})।\n\nअपनी पसंदीदा सीट को सुरक्षित रखने व निरंतर अध्ययन हेतु कृपया समय पर नवीनीकरण (Renewal) कराएं।\n\nधन्यवाद,\n{library_name}\nसंपर्क: {helpdesk_phone}`,
  },
  {
    id: 'installment_due_reminder',
    title: 'Fee Installment Due Reminder',
    hindiTitle: 'बकाया किश्त भुगतान अनुस्मारक',
    category: 'INSTALLMENT',
    badge: 'किश्त बकाया',
    content: `नमस्ते {name} जी,\n\n{library_name} में आपकी सीट सं. {seat} ({cabin}) की सदस्यता (रसीद सं. {receipt_no}) का शुल्क विवरण:\n\n• कुल शुल्क: {fees}\n• जमा राशि: {paid_amount}\n• *बकाया किश्त: {due_amount}*\n• देय तिथि: {next_due_date}\n\nकृपया असुविधा से बचने हेतु अपनी बकाया किश्त समय पर जमा कराएं।\nहेल्पडेस्क: {helpdesk_phone}\n{library_name}`,
  },
  {
    id: 'expiring_soon_urgent',
    title: '5-Day Priority Renewal Alert',
    hindiTitle: 'आगामी 5 दिन में समाप्ति चेतावनी',
    category: 'EXPIRY',
    badge: 'शीघ्र समाप्त',
    content: `प्रिय {name} जी,\n\nआपकी सीट सं. *{seat}* ({cabin}) की वैधता मात्र *{remaining_days}* में ({expiry}) समाप्त होने वाली है।\n\nसीट सुरक्षित रखने व बिना रुकावट अध्ययन के लिए आज ही रिन्यू कराएं।\n\nसंपर्क: {helpdesk_phone}\n{library_name}`,
  },
  {
    id: 'payment_confirm',
    title: 'Fee Payment & Seat Confirmation',
    hindiTitle: 'शुल्क रसीद एवं सदस्यता पुष्टि',
    category: 'PAYMENT',
    badge: 'रसीद पुष्टि',
    content: `नमस्ते {name} जी,\n\n{library_name} में आपकी सदस्यता सफलतापूर्वक सक्रिय है!\n\n📋 *विवरण:* \n• सदस्य: {name}\n• रसीद नं.: {receipt_no}\n• सीट सं.: {seat} ({cabin})\n• शिफ्ट: {shift}\n• सदस्यता वैधता: {expiry} तक\n• जमा राशि: {paid_amount} (कुल: {fees})\n\nपोर्टल लॉगिन: {portal_link}\nसुखद और सफल अध्ययन की शुभकामनाएं!`,
  },
  {
    id: 'welcome_member',
    title: 'Welcome New Registered Member',
    hindiTitle: 'नए सदस्य का स्वागत संदेश',
    category: 'WELCOME',
    badge: 'स्वागत संदेश',
    content: `नमस्ते {name} जी,\n\n{library_name} परिवार में आपका हार्दिक स्वागत है!\n\nआपकी सीट सं. {seat} ({cabin}) आवंटित कर दी गई है।\n\n📌 *आवश्यक नियम:* \n1. पुस्तकालय में पूर्ण शांति बनाए रखें।\n2. मोबाइल फोन को हमेशा साइलेंट मोड पर रखें।\n3. अपने सामान व सीट की स्वच्छता का ध्यान रखें।\n\nवेब पोर्टल: {portal_link}\nहेल्पडेस्क: {helpdesk_phone}\nअध्ययन के लिए शुभकामनाएं!`,
  },
  {
    id: 'general_notice',
    title: 'General Notice / Holiday / Maintenance',
    hindiTitle: 'सामान्य सूचना / अवकाश / मेंटेनेंस',
    category: 'NOTICE',
    badge: 'सामान्य सूचना',
    content: `प्रिय {name} जी,\n\n{library_name} के सभी सम्मानित सदस्यों को सूचित किया जाता है कि आवश्यक रखरखाव / विशेष अवसर के कारण पुस्तकालय की समय-सारणी में आंशिक परिवर्तन रहेगा।\n\nकृपया किसी भी असुविधा से बचने के लिए समय पूर्व जानकारी प्राप्त करें। अधिक जानकारी हेतु संपर्क: {helpdesk_phone}।\n\nसधन्यवाद,\nप्रबंधन - {library_name}`,
  },
  {
    id: 'library_discipline',
    title: 'Silence & Discipline Advisory',
    hindiTitle: 'पुस्तकालय शांति व अनुशासन परामर्श',
    category: 'DISCIPLINE',
    badge: 'अनुशासन',
    content: `प्रिय {name} जी,\n\nपुस्तकालय अध्ययन का एक पवित्र व शांत स्थल है। सभी सहपाठियों की एकाग्रता व अध्ययन वातावरण को उत्कृष्ट बनाए रखने के लिए:\n\n• कृपया लाइब्रेरी हॉल में फोन पर बात न करें।\n• ईयरफोन का प्रयोग धीमी आवाज में करें।\n• सीट बदलते समय कुर्सियों की आवाज न करें।\n\nआपके सहयोग के लिए धन्यवाद।\n{library_name}`,
  },
  {
    id: 'exam_wishes',
    title: 'Good Luck for Exams / Festive Greeting',
    hindiTitle: 'परीक्षा व त्यौहार की मंगलकामनाएं',
    category: 'WISHES',
    badge: 'शुभकामनाएं',
    content: `प्रिय {name} जी,\n\nआपकी आगामी प्रतियोगी परीक्षाओं एवं उज्ज्वल भविष्य के लिए {library_name} प्रबंधन की ओर से अनंत मंगलकामनाएं!\n\nआपकी निरंतर मेहनत और लगन निश्चित ही आपको आपके लक्ष्य तक पहुंचाएगी। सकारात्मक रहें और एकाग्रता से अध्ययन जारी रखें।\n\nसस्नेह,\n{library_name}`,
  },
];

type ActiveViewMode = 'AUDIENCE' | 'COMPOSER' | 'DISPATCH_CONSOLE';
type StatusFilter =
  | 'ACTIVE'
  | 'HAS_MEMBERSHIP'
  | 'EXPIRING_SOON'
  | 'DUE_INSTALLMENTS'
  | 'EXPIRED'
  | 'ALL'
  | 'PENDING'
  | 'INACTIVE'
  | 'MANAGERS';
type SequenceSort = 'SEAT_ASC' | 'SEAT_DESC' | 'NAME_ASC' | 'REG_DESC' | 'REG_ASC' | 'EXPIRY_ASC';

const WA_DISPATCH_STORAGE_KEY = 's100_wa_dispatched_v2';
const WA_PREFS_STORAGE_KEY = 's100_wa_prefs_v2';

interface DispatchRecord {
  sentAt: string;
}

export const WhatsAppDispatchDashboard: React.FC<WhatsAppDispatchDashboardProps> = ({
  theme,
  setTheme,
  users,
  bookings,
  seats,
  appSettings,
  currentUser,
  onRefresh,
  setActiveTab,
}) => {
  // Active Theme State - initialized from prop or localStorage with fallback
  const [activeTheme, setActiveTheme] = useState<AppTheme>(() => {
    if (theme) return theme;
    try {
      const saved = localStorage.getItem('s100_app_theme') as AppTheme;
      if (saved) return saved;
    } catch {}
    return 'LIGHT';
  });

  useEffect(() => {
    if (theme) {
      setActiveTheme(theme);
    }
  }, [theme]);

  // Instant 0ms opening (pre-cached in RAM)
  const [isMounting] = useState(false);

  const handleThemeChange = (newTheme: AppTheme) => {
    setActiveTheme(newTheme);
    if (setTheme) {
      setTheme(newTheme);
    }
    try {
      localStorage.setItem('s100_app_theme', newTheme);
      window.dispatchEvent(new Event('theme-change'));
    } catch {}
  };

  // WhatsApp mockup chat theme (Light vs Dark)
  const [waPreviewMode, setWaPreviewMode] = useState<'LIGHT' | 'DARK'>('DARK');

  // Navigation tabs inside WhatsApp Dashboard
  const [activeView, setActiveView] = useState<ActiveViewMode>('AUDIENCE');

  // Message Text State (Persisted in localStorage)
  const [customMessage, setCustomMessage] = useState<string>(() => {
    try {
      const saved = localStorage.getItem('s100_wa_custom_message');
      if (saved && saved.trim().length > 0) return saved;
    } catch {}
    return DEFAULT_TEMPLATES[0].content;
  });

  // Saved Custom Templates State
  const [savedTemplates, setSavedTemplates] = useState<MessageTemplate[]>(() => {
    try {
      const saved = localStorage.getItem('s100_wa_custom_templates');
      if (saved) return JSON.parse(saved);
    } catch {}
    return [];
  });

  // Persisted User Filter & Sort Preferences
  const savedPrefs = useMemo(() => {
    try {
      const raw = localStorage.getItem(WA_PREFS_STORAGE_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  }, []);

  // FILTERS STATE
  const [statusFilter, setStatusFilter] = useState<StatusFilter>(() => savedPrefs.statusFilter || 'ACTIVE');
  const [selectedCabin, setSelectedCabin] = useState<string>(() => savedPrefs.selectedCabin || 'ALL');
  const [sortSequence, setSortSequence] = useState<SequenceSort>(() => savedPrefs.sortSequence || 'SEAT_ASC');
  const [regStartDate, setRegStartDate] = useState<string>('');
  const [regEndDate, setRegEndDate] = useState<string>('');
  const [datePreset, setDatePreset] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // SELECTION STATE (Set of user IDs)
  const [selectedUserIds, setSelectedUserIds] = useState<Set<string>>(new Set());

  // DISPATCH RECORD PERSISTED IN LOCALSTORAGE (v2 with timestamps + migration from sessionStorage)
  const [dispatchedRecords, setDispatchedRecords] = useState<Record<string, DispatchRecord>>(() => {
    try {
      const raw = localStorage.getItem(WA_DISPATCH_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object' && parsed.records) {
          return parsed.records as Record<string, DispatchRecord>;
        }
      }
      const legacy = sessionStorage.getItem('s100_wa_dispatched_ids');
      if (legacy) {
        const ids: string[] = JSON.parse(legacy);
        const migrated: Record<string, DispatchRecord> = {};
        const nowIso = new Date().toISOString();
        ids.forEach((id) => {
          migrated[id] = { sentAt: nowIso };
        });
        return migrated;
      }
    } catch {}
    return {};
  });

  const dispatchedUserIds = useMemo(() => new Set(Object.keys(dispatchedRecords)), [dispatchedRecords]);

  // INLINE UI MODAL & BANNER STATES (No window.alert/confirm/prompt)
  const [statusBanner, setStatusBanner] = useState<{ type: 'info' | 'success' | 'error'; text: string } | null>(null);
  const [showSaveTemplateModal, setShowSaveTemplateModal] = useState(false);
  const [newTemplateTitle, setNewTemplateTitle] = useState('कस्टम सूचना संदेश');
  const [showResetConfirmModal, setShowResetConfirmModal] = useState(false);

  const showToastBanner = useCallback((type: 'info' | 'success' | 'error', text: string) => {
    setStatusBanner({ type, text });
    if (AndroidBridge.isAndroid()) {
      AndroidBridge.showToast(text);
    }
  }, []);

  useEffect(() => {
    if (!statusBanner) return;
    const t = setTimeout(() => setStatusBanner(null), 3500);
    return () => clearTimeout(t);
  }, [statusBanner]);

  // DISPATCH CONSOLE QUEUE STATE
  const [queueIndex, setQueueIndex] = useState<number>(0);
  const [samplePreviewUserId, setSamplePreviewUserId] = useState<string>('');
  const [copyFeedback, setCopyFeedback] = useState<string | null>(null);

  // Textarea cursor position ref for tag insertion
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // Persist custom message on change
  useEffect(() => {
    try {
      localStorage.setItem('s100_wa_custom_message', customMessage);
    } catch {}
  }, [customMessage]);

  // Helper map: User ID to their latest booking, pending due booking, & allocated seat
  const { userBookingMap, userDueBookingMap, userSeatMap, availableCabins } = useMemo(() => {
    const bookingMap = new Map<string, Booking>();
    const dueMap = new Map<string, Booking>();
    const seatMap = new Map<string, Seat>();
    const cabinSet = new Set<string>();

    seats.forEach((seat) => {
      if (seat.cabinId) {
        cabinSet.add(seat.cabinId);
      }
      if (seat.currentUserId) {
        seatMap.set(seat.currentUserId, seat);
      }
      if (seat.seattemporaryuserid) {
        seatMap.set(seat.seattemporaryuserid, seat);
      }
    });

    const sortedBookings = [...bookings].sort((a, b) => {
      const timeA = new Date(a.endDate || a.startDate || a.timestamp).getTime();
      const timeB = new Date(b.endDate || b.startDate || b.timestamp).getTime();
      return timeB - timeA;
    });

    sortedBookings.forEach((b) => {
      if (b.status !== 'CANCELLED' && b.status !== 'REJECTED') {
        if (!bookingMap.has(b.userId)) {
          bookingMap.set(b.userId, b);
        }
        if (!dueMap.has(b.userId) && getBookingDueAmount(b) > 0) {
          dueMap.set(b.userId, b);
        }
      }
    });

    // Fallback to even cancelled if user has no active booking at all
    sortedBookings.forEach((b) => {
      if (!bookingMap.has(b.userId)) {
        bookingMap.set(b.userId, b);
      }
    });

    return {
      userBookingMap: bookingMap,
      userDueBookingMap: dueMap,
      userSeatMap: seatMap,
      availableCabins: Array.from(cabinSet).sort(),
    };
  }, [seats, bookings]);

  // Helper: compute details for a given user
  const getUserDetails = useCallback((user: User) => {
    const latestBooking = userBookingMap.get(user.id);
    const dueBooking = userDueBookingMap.get(user.id) || latestBooking;
    const assignedSeat = userSeatMap.get(user.id) || (latestBooking?.seatId ? seats.find(s => s.id === latestBooking.seatId) : null);

    // Seat info
    const seatNumber = assignedSeat?.seatNumber || (latestBooking?.seatId && latestBooking.seatId !== 'EXTENSION' ? latestBooking.seatId : 'Roaming / Unassigned');
    const cabin = assignedSeat?.cabinId ? `Cabin ${assignedSeat.cabinId}` : 'General Hall';

    // Membership dates & remaining days
    const now = new Date();
    let expiryStr = 'N/A';
    let remainingDaysStr = 'N/A';
    let isExpired = false;
    let daysLeft = 0;

    if (latestBooking?.endDate) {
      expiryStr = formatIST(latestBooking.endDate, { dateOnly: true });
      const expDate = new Date(latestBooking.endDate);
      const diffMs = expDate.getTime() - now.getTime();
      daysLeft = Math.ceil(diffMs / (1000 * 60 * 60 * 24));
      if (daysLeft < 0) {
        isExpired = true;
        remainingDaysStr = `समाप्त (${Math.abs(daysLeft)} दिन पहले)`;
      } else if (daysLeft === 0) {
        remainingDaysStr = 'आज अंतिम दिन';
      } else {
        remainingDaysStr = `${daysLeft} दिन शेष`;
      }
    }

    // Shift info
    let shiftStr = 'Full Day (24x7)';
    if (latestBooking?.shiftType || latestBooking?.slotTime) {
      shiftStr = `${latestBooking.shiftType || ''} ${latestBooking.slotTime || ''}`.trim();
    }

    // Fees & Installment info
    const activeRefBooking = dueBooking && dueBooking.status !== 'CANCELLED' && dueBooking.status !== 'REJECTED' ? dueBooking : latestBooking;
    const totalFee = activeRefBooking ? getBookingTotalFee(activeRefBooking) : 0;
    const paidAmount = activeRefBooking ? getBookingPaidAmount(activeRefBooking) : 0;
    const dueAmount = (activeRefBooking && activeRefBooking.status !== 'CANCELLED' && activeRefBooking.status !== 'REJECTED')
      ? getBookingDueAmount(activeRefBooking)
      : 0;
    const feesStr = totalFee > 0 ? `₹${totalFee.toLocaleString('en-IN')}` : (latestBooking?.amount ? `₹${latestBooking.amount}` : '₹0');
    const nextDueDateStr = activeRefBooking?.nextDueDate ? formatIST(activeRefBooking.nextDueDate, { dateOnly: true }) : 'जल्द से जल्द';
    const receiptNo = String(activeRefBooking?.receiptNo || activeRefBooking?.id || 'N/A');

    // Plan / Type
    let planStr = latestBooking?.memberstypetp === 'TEMPORARY' ? 'Temporary (अस्थायी)' : 'Permanent (स्थायी)';
    if (user.role === Role.ADMIN || user.role === Role.OWNER || user.role === Role.MASTER) {
      planStr = 'व्यवस्थापक (Staff / Admin)';
    }

    // Reg date
    const regDateStr = user.joinedDate ? formatIST(user.joinedDate, { dateOnly: true }) : 'N/A';

    return {
      seatNumber,
      cabin,
      cabinId: assignedSeat?.cabinId || '',
      latestBooking,
      assignedSeat,
      expiryStr,
      remainingDaysStr,
      isExpired,
      daysLeft,
      shiftStr,
      feesStr,
      totalFee,
      paidAmount,
      dueAmount,
      nextDueDateStr,
      receiptNo,
      planStr,
      regDateStr,
    };
  }, [userBookingMap, userDueBookingMap, userSeatMap, seats]);

  // Actionable counts for status filter badges
  const filterCounts = useMemo(() => {
    let expiringSoon = 0;
    let dueInstallments = 0;
    let expired = 0;
    users.forEach((u) => {
      const det = getUserDetails(u);
      if (det.latestBooking && det.latestBooking.status !== 'CANCELLED' && det.latestBooking.status !== 'REJECTED') {
        if (!det.isExpired && det.daysLeft >= 0 && det.daysLeft <= 5) expiringSoon++;
        if (det.isExpired || det.latestBooking.status === 'EXPIRED') expired++;
      }
      if (det.dueAmount > 0) dueInstallments++;
    });
    return { expiringSoon, dueInstallments, expired };
  }, [users, getUserDetails]);

  // FILTER & SORT PIPELINE
  const filteredUsers = useMemo(() => {
    let list = [...users];

    // 1. Status Filter (Default: ACTIVE)
    if (statusFilter === 'ACTIVE') {
      list = list.filter((u) => u.status === 'ACTIVE');
    } else if (statusFilter === 'HAS_MEMBERSHIP') {
      list = list.filter((u) => {
        const det = getUserDetails(u);
        return det.latestBooking && det.latestBooking.status === 'APPROVED' && !det.isExpired;
      });
    } else if (statusFilter === 'EXPIRING_SOON') {
      list = list.filter((u) => {
        const det = getUserDetails(u);
        return Boolean(
          det.latestBooking &&
          det.latestBooking.status !== 'CANCELLED' &&
          det.latestBooking.status !== 'REJECTED' &&
          !det.isExpired &&
          det.daysLeft >= 0 &&
          det.daysLeft <= 5
        );
      });
    } else if (statusFilter === 'DUE_INSTALLMENTS') {
      list = list.filter((u) => getUserDetails(u).dueAmount > 0);
    } else if (statusFilter === 'EXPIRED') {
      list = list.filter((u) => {
        const det = getUserDetails(u);
        return det.isExpired || det.latestBooking?.status === 'EXPIRED';
      });
    } else if (statusFilter === 'MANAGERS') {
      list = list.filter((u) => u.role === Role.ADMIN || u.role === Role.OWNER || u.role === Role.MASTER);
    } else if (statusFilter === 'PENDING') {
      list = list.filter((u) => u.status === 'PENDING' || getUserDetails(u).latestBooking?.status === 'PENDING');
    } else if (statusFilter === 'INACTIVE') {
      list = list.filter((u) => u.status === 'INACTIVE');
    }
    // 'ALL' keeps everything

    // 2. Cabin Filter
    if (selectedCabin !== 'ALL') {
      if (selectedCabin === 'UNASSIGNED') {
        list = list.filter((u) => {
          const det = getUserDetails(u);
          return !det.cabinId;
        });
      } else {
        list = list.filter((u) => {
          const det = getUserDetails(u);
          return det.cabinId.toUpperCase() === selectedCabin.toUpperCase();
        });
      }
    }

    // 3. Date Range Filter (Registration Date)
    if (regStartDate || regEndDate) {
      list = list.filter((u) => {
        if (!u.joinedDate) return false;
        const uDate = new Date(u.joinedDate).getTime();
        if (regStartDate) {
          const start = new Date(regStartDate).setHours(0, 0, 0, 0);
          if (uDate < start) return false;
        }
        if (regEndDate) {
          const end = new Date(regEndDate).setHours(23, 59, 59, 999);
          if (uDate > end) return false;
        }
        return true;
      });
    }

    // 4. Search Filter (Name, Phone, Seat Number, Cabin)
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      list = list.filter((u) => {
        const det = getUserDetails(u);
        const matchName = u.name ? String(u.name).toLowerCase().includes(q) : false;
        const matchPhone = u.phone ? String(u.phone).includes(q) : false;
        const matchFather = u.fatherName ? String(u.fatherName).toLowerCase().includes(q) : false;
        const matchSeat = String(det.seatNumber || '').toLowerCase().includes(q);
        const matchCabin = String(det.cabin || '').toLowerCase().includes(q);
        return matchName || matchPhone || matchFather || matchSeat || matchCabin;
      });
    }

    // 5. Sequence Sorting (Seat Number, Name, Reg Date, Expiry Date)
    list.sort((a, b) => {
      const detA = getUserDetails(a);
      const detB = getUserDetails(b);

      if (sortSequence === 'SEAT_ASC' || sortSequence === 'SEAT_DESC') {
        const seatNumA = parseInt(detA.seatNumber, 10);
        const seatNumB = parseInt(detB.seatNumber, 10);
        const validA = !isNaN(seatNumA);
        const validB = !isNaN(seatNumB);

        let cmp = 0;
        if (validA && validB) {
          cmp = seatNumA - seatNumB;
        } else if (validA) {
          cmp = -1;
        } else if (validB) {
          cmp = 1;
        } else {
          cmp = detA.seatNumber.localeCompare(detB.seatNumber);
        }
        return sortSequence === 'SEAT_ASC' ? cmp : -cmp;
      }

      if (sortSequence === 'NAME_ASC') {
        return (a.name || '').localeCompare(b.name || '');
      }

      if (sortSequence === 'REG_DESC' || sortSequence === 'REG_ASC') {
        const timeA = new Date(a.joinedDate || 0).getTime();
        const timeB = new Date(b.joinedDate || 0).getTime();
        return sortSequence === 'REG_DESC' ? timeB - timeA : timeA - timeB;
      }

      if (sortSequence === 'EXPIRY_ASC') {
        const timeA = detA.latestBooking?.endDate ? new Date(detA.latestBooking.endDate).getTime() : Infinity;
        const timeB = detB.latestBooking?.endDate ? new Date(detB.latestBooking.endDate).getTime() : Infinity;
        return timeA - timeB;
      }

      return 0;
    });

    return list;
  }, [users, statusFilter, selectedCabin, regStartDate, regEndDate, searchQuery, sortSequence, getUserDetails]);

  // Incremental 10-by-10 batch loading (starts at 10, shows all matching results on active search)
  const [pageSize, setPageSize] = useState<10 | 20>(10);

  // Persist WhatsApp Dispatch preferences in localStorage
  useEffect(() => {
    try {
      localStorage.setItem(
        WA_PREFS_STORAGE_KEY,
        JSON.stringify({ statusFilter, selectedCabin, sortSequence, pageSize })
      );
    } catch {}
  }, [statusFilter, selectedCabin, sortSequence, pageSize]);

  const waBatch = useIncrementalBatchList(filteredUsers, {
    batchSize: 10,
    searchQuery,
    resetKey: `${statusFilter}|${selectedCabin}|${sortSequence}|${regStartDate}|${regEndDate}|${pageSize}`
  });

  const totalFilteredCount = filteredUsers.length;
  const paginatedUsers = waBatch.visibleItems;

  // Check if all members currently loaded are selected
  const isCurrentPageAllSelected = useMemo(() => {
    if (paginatedUsers.length === 0) return false;
    return paginatedUsers.every((u) => selectedUserIds.has(u.id));
  }, [paginatedUsers, selectedUserIds]);

  // Sync selection: by default, auto-select all filtered members if none selected
  useEffect(() => {
    if (selectedUserIds.size === 0 && filteredUsers.length > 0) {
      setSelectedUserIds(new Set(filteredUsers.map((u) => u.id)));
    }
  }, [filteredUsers]);

  // Template Parser: replaces tags with actual user values
  const formatMessageForUser = useCallback((template: string, targetUser: User) => {
    if (!targetUser) return template || '';
    const det = getUserDetails(targetUser);
    const libraryName = String(appSettings?.app_name || 'SUPER 100 LIBRARY').toUpperCase();
    const portalLink = String(appSettings?.Sharelink || appSettings?.shareapp || window.location.origin);
    const helpdeskPhone = String(appSettings?.owner_contact_phone || '9876543210');

    let msg = template || '';
    msg = msg.replace(/{name}/g, String(targetUser.name || 'Member').trim());
    msg = msg.replace(/{phone}/g, String(targetUser.phone || '').trim());
    msg = msg.replace(/{seat}/g, String(det.seatNumber || ''));
    msg = msg.replace(/{cabin}/g, String(det.cabin || ''));
    msg = msg.replace(/{plan}/g, String(det.planStr || ''));
    msg = msg.replace(/{expiry}/g, String(det.expiryStr || ''));
    msg = msg.replace(/{remaining_days}/g, String(det.remainingDaysStr || ''));
    msg = msg.replace(/{fees}/g, String(det.feesStr || ''));
    msg = msg.replace(/{paid_amount}/g, `₹${det.paidAmount.toLocaleString('en-IN')}`);
    msg = msg.replace(/{due_amount}/g, `₹${det.dueAmount.toLocaleString('en-IN')}`);
    msg = msg.replace(/{next_due_date}/g, String(det.nextDueDateStr || ''));
    msg = msg.replace(/{receipt_no}/g, String(det.receiptNo || ''));
    msg = msg.replace(/{shift}/g, String(det.shiftStr || ''));
    msg = msg.replace(/{reg_date}/g, String(det.regDateStr || ''));
    msg = msg.replace(/{status}/g, String(targetUser.status || 'ACTIVE'));
    msg = msg.replace(/{library_name}/g, libraryName);
    msg = msg.replace(/{portal_link}/g, portalLink);
    msg = msg.replace(/{helpdesk_phone}/g, helpdeskPhone);

    return msg;
  }, [getUserDetails, appSettings]);

  // Clean and format phone for wa.me
  const getWhatsAppLink = useCallback((phone: any, text: string) => {
    let clean = String(phone || '').replace(/[^0-9]/g, '');
    if (clean.length === 10) {
      clean = '91' + clean;
    } else if (clean.startsWith('0') && clean.length === 11) {
      clean = '91' + clean.slice(1);
    }
    return `https://api.whatsapp.com/send?phone=${clean}&text=${encodeURIComponent(text || '')}`;
  }, []);

  // Tag Insertion in Composer
  const handleInsertTag = (tagStr: string) => {
    if (!textareaRef.current) {
      setCustomMessage((prev) => prev + ' ' + tagStr);
      return;
    }
    const textarea = textareaRef.current;
    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const current = customMessage;
    const updated = current.substring(0, start) + tagStr + current.substring(end);
    setCustomMessage(updated);
    setTimeout(() => {
      textarea.focus();
      textarea.setSelectionRange(start + tagStr.length, start + tagStr.length);
    }, 0);
  };

  // Toggle single user selection
  const handleToggleSelectUser = (id: string) => {
    setSelectedUserIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  // Toggle selection for all members on the current page
  const handleToggleSelectCurrentPage = () => {
    const pageIds = paginatedUsers.map((u) => u.id);
    setSelectedUserIds((prev) => {
      const next = new Set(prev);
      if (isCurrentPageAllSelected) {
        pageIds.forEach((id) => next.delete(id));
      } else {
        pageIds.forEach((id) => next.add(id));
      }
      return next;
    });
  };

  // Select only members on the current page
  const handleSelectOnlyCurrentPage = () => {
    setSelectedUserIds(new Set(paginatedUsers.map((u) => u.id)));
  };

  // Select all or deselect all across all filtered results
  const handleSelectAllFiltered = () => {
    if (selectedUserIds.size === filteredUsers.length && filteredUsers.length > 0) {
      setSelectedUserIds(new Set());
    } else {
      setSelectedUserIds(new Set(filteredUsers.map((u) => u.id)));
    }
  };

  // Clear all selections
  const handleClearAllSelections = () => {
    setSelectedUserIds(new Set());
  };

  // Save new custom template (opens inline modal — no native prompt)
  const handleSaveAsCustomTemplate = () => {
    if (!customMessage.trim()) {
      showToastBanner('error', 'पहले संदेश बॉक्स में टेक्स्ट लिखें।');
      return;
    }
    setNewTemplateTitle('कस्टम सूचना संदेश');
    setShowSaveTemplateModal(true);
  };

  const handleConfirmSaveTemplate = () => {
    const cleanTitle = newTemplateTitle.trim() || 'कस्टम सूचना संदेश';
    const newTpl: MessageTemplate = {
      id: 'custom_' + Date.now(),
      title: cleanTitle,
      hindiTitle: cleanTitle,
      category: 'NOTICE',
      badge: 'कस्टम',
      content: customMessage,
    };
    const updated = [newTpl, ...savedTemplates];
    setSavedTemplates(updated);
    setShowSaveTemplateModal(false);
    try {
      localStorage.setItem('s100_wa_custom_templates', JSON.stringify(updated));
    } catch {}
    showToastBanner('success', `"${cleanTitle}" टेम्पलेट सेव हो गया!`);
  };

  // Delete custom template
  const handleDeleteCustomTemplate = (id: string) => {
    const updated = savedTemplates.filter((t) => t.id !== id);
    setSavedTemplates(updated);
    try {
      localStorage.setItem('s100_wa_custom_templates', JSON.stringify(updated));
    } catch {}
    showToastBanner('info', 'कस्टम टेम्पलेट हटाया गया।');
  };

  // Copy text helper with visual toast
  const handleCopyText = (text: string, label: string) => {
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopyFeedback(label);
    showToastBanner('success', `${label} का संदेश कॉपी हो गया!`);
    setTimeout(() => setCopyFeedback(null), 2500);
  };

  // Mark a user as dispatched and persist to localStorage
  const markDispatched = (userId: string) => {
    setDispatchedRecords((prev) => {
      const next: Record<string, DispatchRecord> = {
        ...prev,
        [userId]: { sentAt: new Date().toISOString() },
      };
      try {
        localStorage.setItem(
          WA_DISPATCH_STORAGE_KEY,
          JSON.stringify({ updatedAt: new Date().toISOString(), records: next })
        );
      } catch {}
      return next;
    });
  };

  // Confirm reset dispatch tracker (no native confirm)
  const handleConfirmResetTracker = () => {
    setDispatchedRecords({});
    try {
      localStorage.removeItem(WA_DISPATCH_STORAGE_KEY);
      sessionStorage.removeItem('s100_wa_dispatched_ids');
    } catch {}
    setQueueIndex(0);
    setShowResetConfirmModal(false);
    showToastBanner('info', 'प्रेषण इतिहास (Dispatched Tracker) रीसेट कर दिया गया।');
  };

  // Quick Date presets
  const handleApplyDatePreset = (preset: string) => {
    setDatePreset(preset);
    const now = new Date();
    if (preset === 'TODAY') {
      const d = now.toISOString().split('T')[0];
      setRegStartDate(d);
      setRegEndDate(d);
    } else if (preset === 'THIS_WEEK') {
      const first = new Date(now.setDate(now.getDate() - now.getDay()));
      const last = new Date();
      setRegStartDate(first.toISOString().split('T')[0]);
      setRegEndDate(last.toISOString().split('T')[0]);
    } else if (preset === 'LAST_30') {
      const past = new Date();
      past.setDate(past.getDate() - 30);
      setRegStartDate(past.toISOString().split('T')[0]);
      setRegEndDate(new Date().toISOString().split('T')[0]);
    } else if (preset === 'THIS_MONTH') {
      const start = new Date(now.getFullYear(), now.getMonth(), 1);
      setRegStartDate(start.toISOString().split('T')[0]);
      setRegEndDate(new Date().toISOString().split('T')[0]);
    } else {
      // ALL
      setRegStartDate('');
      setRegEndDate('');
    }
  };

  // Export selected phone numbers (no native alert)
  const handleExportContacts = (format: 'TXT' | 'CSV') => {
    const selectedUsers = filteredUsers.filter((u) => selectedUserIds.has(u.id));
    if (selectedUsers.length === 0) {
      showToastBanner('error', 'कृपया एक्सपोर्ट करने से पहले कम से कम एक सदस्य का चयन करें।');
      return;
    }

    let content = '';
    if (format === 'CSV') {
      content = 'Name,Phone,Seat,Cabin,Status,DueAmount,ExpiryDate,RegistrationDate\n';
      selectedUsers.forEach((u) => {
        const det = getUserDetails(u);
        content += `"${String(u.name || '')}","${String(u.phone || '')}","${det.seatNumber}","${det.cabin}","${u.status}","${det.dueAmount}","${det.expiryStr}","${det.regDateStr}"\n`;
      });
    } else {
      content = selectedUsers.map((u) => `${String(u.name || '')}: ${String(u.phone || '')}`).join('\n');
    }

    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `whatsapp_audience_${new Date().toISOString().split('T')[0]}.${format.toLowerCase()}`;
    a.click();
    URL.revokeObjectURL(url);
    showToastBanner('success', `${selectedUsers.length} सदस्यों की सूची (${format}) डाउनलोड हो गई।`);
  };

  // Selected users array for Queue mode
  const selectedQueueUsers = useMemo(() => {
    return filteredUsers.filter((u) => selectedUserIds.has(u.id));
  }, [filteredUsers, selectedUserIds]);

  // Current Queue Target
  const currentQueueTarget = selectedQueueUsers[queueIndex] || null;

  // Single sample member for preview
  const sampleUser = useMemo(() => {
    if (samplePreviewUserId) {
      const found = users.find((u) => u.id === samplePreviewUserId);
      if (found) return found;
    }
    return filteredUsers[0] || users[0] || null;
  }, [samplePreviewUserId, filteredUsers, users]);

  // Comprehensive Theme Contrast Helpers
  const isWhiteBg = activeTheme === 'LIGHT' || activeTheme === 'STANDARD';
  const isDark = activeTheme === 'DARK';
  const isLuxury = activeTheme === 'LUXURY';
  const isRoyal = activeTheme === 'ROYAL';
  const isDarkBg = !isWhiteBg;

  // Unified theme tokens for cards, tables, inputs and typography
  const cardBg = isWhiteBg
    ? 'bg-white border-slate-200 text-slate-900 shadow-sm'
    : isLuxury
    ? 'bg-gradient-to-b from-[#161410] to-[#0e0d0b] border-amber-500/25 text-amber-50 shadow-xl'
    : isRoyal
    ? 'bg-gradient-to-b from-[#001438] to-[#000d24] border-[#D4AF37]/30 text-white shadow-xl'
    : 'bg-[#18181b] border-zinc-800 text-white shadow-xl';

  const subCardBg = isWhiteBg
    ? 'bg-slate-100/90 border-slate-200 text-slate-800'
    : isLuxury
    ? 'bg-black/50 border-amber-500/20 text-amber-100'
    : isRoyal
    ? 'bg-[#000e2b]/80 border-[#D4AF37]/20 text-slate-100'
    : 'bg-[#121214] border-zinc-800/80 text-zinc-200';

  const inputClass = isWhiteBg
    ? 'bg-white border-slate-300 text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:ring-1 focus:ring-emerald-600'
    : isLuxury
    ? 'bg-[#1a1713] border-amber-500/30 text-amber-100 placeholder:text-amber-300/40 focus:border-amber-400'
    : isRoyal
    ? 'bg-[#001033] border-[#D4AF37]/30 text-white placeholder:text-slate-400 focus:border-[#D4AF37]'
    : 'bg-[#222226] border-zinc-700 text-white placeholder:text-zinc-500 focus:border-emerald-500';

  const textPrimary = isWhiteBg ? 'text-slate-900' : isLuxury ? 'text-amber-100' : isRoyal ? 'text-white' : 'text-white';
  const textSecondary = isWhiteBg ? 'text-slate-700' : isLuxury ? 'text-amber-200/80' : isRoyal ? 'text-slate-200' : 'text-zinc-300';
  const textMuted = isWhiteBg ? 'text-slate-500' : isLuxury ? 'text-amber-300/60' : isRoyal ? 'text-slate-400' : 'text-zinc-400';
  const borderDivider = isWhiteBg ? 'border-slate-200' : isLuxury ? 'border-amber-500/20' : isRoyal ? 'border-[#D4AF37]/20' : 'border-zinc-800';

  if (isMounting) {
    return (
      <div className="w-full max-w-7xl mx-auto py-2">
        <WhatsAppDispatchSkeleton theme={activeTheme} />
      </div>
    );
  }

  return (
    <div className={`w-full max-w-7xl mx-auto space-y-3.5 pb-20 animate-fade-in text-left ${isWhiteBg ? 'text-slate-900' : 'text-white'}`}>
      {/* FLOATING STATUS BANNER */}
      {statusBanner && (
        <div
          className={`p-3 rounded-2xl border flex items-center justify-between gap-3 text-xs font-bold shadow-md transition-all ${
            statusBanner.type === 'error'
              ? 'bg-rose-500/15 border-rose-500/40 text-rose-500'
              : statusBanner.type === 'success'
              ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-500'
              : 'bg-cyan-500/15 border-cyan-500/40 text-cyan-500'
          }`}
        >
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{statusBanner.text}</span>
          </span>
          <button
            type="button"
            onClick={() => setStatusBanner(null)}
            className="p-1 rounded-lg hover:bg-black/10 cursor-pointer"
            aria-label="Close message"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* 1. CLEAN HERO HEADER & QUICK OPS NAVIGATION STRIP */}
      <div className={`p-4 sm:p-5 rounded-2xl sm:rounded-3xl border shadow-xl relative overflow-hidden transition-all ${
        isLuxury
          ? 'bg-gradient-to-r from-neutral-950 via-neutral-900 to-amber-950/40 border-amber-500/30 text-white'
          : isRoyal
          ? 'bg-gradient-to-r from-[#001033] via-[#001a4d] to-[#0a2558] border-[#D4AF37]/30 text-white'
          : isDark
          ? 'bg-zinc-900 border-zinc-800 text-white'
          : 'bg-white border-slate-200 text-slate-900'
      }`}>
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="flex items-center gap-3 sm:gap-4">
            <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-gradient-to-tr from-emerald-600 to-teal-400 flex items-center justify-center shadow-lg shadow-emerald-500/30 text-white shrink-0">
              <MessageCircle className="w-7 h-7 sm:w-8 sm:h-8" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-lg sm:text-xl font-black tracking-tight">
                  WhatsApp Member Dispatch Hub
                </h1>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30">
                  Saved Offline ✓
                </span>
              </div>
            </div>
          </div>

          {/* Quick Action Buttons & Direct Hub Jumps */}
          <div className="flex items-center gap-2 flex-wrap">
            {setActiveTab && (
              <>
                <button
                  type="button"
                  onClick={() => setActiveTab('DAILY_TASKS')}
                  className={`px-3 py-2 min-h-[40px] rounded-xl text-xs font-bold border transition-all flex items-center gap-1.5 cursor-pointer ${
                    isWhiteBg
                      ? 'border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-800'
                      : 'border-amber-500/30 bg-amber-500/10 hover:bg-amber-500/20 text-amber-300'
                  }`}
                >
                  <CalendarClock className="w-3.5 h-3.5" />
                  <span>Daily Tasks</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('FEE_INSTALLMENTS')}
                  className={`px-3 py-2 min-h-[40px] rounded-xl text-xs font-bold border transition-all flex items-center gap-1.5 cursor-pointer ${
                    isWhiteBg
                      ? 'border-cyan-300 bg-cyan-50 hover:bg-cyan-100 text-cyan-800'
                      : 'border-cyan-500/30 bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-300'
                  }`}
                >
                  <Coins className="w-3.5 h-3.5" />
                  <span>Installments</span>
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => handleThemeChange(isWhiteBg ? 'DARK' : 'LIGHT')}
              className={`px-2.5 py-2 min-h-[40px] rounded-xl text-xs font-bold border transition-all flex items-center gap-1.5 cursor-pointer ${
                isWhiteBg
                  ? 'border-slate-300 hover:bg-slate-100 text-slate-700'
                  : 'border-white/10 hover:bg-white/10 text-slate-300'
              }`}
              title="लाइट / डार्क थीम बदलें"
            >
              {isWhiteBg ? <Moon className="w-3.5 h-3.5" /> : <Sun className="w-3.5 h-3.5 text-amber-400" />}
              <span className="hidden sm:inline">{isWhiteBg ? 'डार्क' : 'लाइट'}</span>
            </button>
            {onRefresh && (
              <button
                type="button"
                onClick={onRefresh}
                className={`px-3 py-2 min-h-[40px] rounded-xl text-xs font-bold border transition-all flex items-center gap-1.5 cursor-pointer ${
                  isWhiteBg
                    ? 'border-slate-300 hover:bg-slate-100 text-slate-700'
                    : 'border-white/10 hover:bg-white/10 text-slate-300'
                }`}
                title="रिफ्रेश डेटा"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">रिफ्रेश</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => handleExportContacts('CSV')}
              className="px-3 py-2 min-h-[40px] rounded-xl text-xs font-bold border border-emerald-500/30 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 active:scale-95 transition-all flex items-center gap-1.5 cursor-pointer"
              title="चयनित नंबर CSV में डाउनलोड करें"
            >
              <Download className="w-3.5 h-3.5" />
              <span>CSV</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveView('DISPATCH_CONSOLE')}
              className="px-4 py-2 min-h-[40px] rounded-xl text-xs font-black bg-gradient-to-r from-emerald-500 to-teal-500 text-white hover:from-emerald-600 hover:to-teal-600 shadow-md shadow-emerald-500/30 active:scale-95 transition-all flex items-center gap-1.5 cursor-pointer"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>कंसोल ({selectedUserIds.size})</span>
            </button>
          </div>
        </div>

        {/* STATS METRICS BAR */}
        <div className={`grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-3 mt-4 pt-4 border-t ${borderDivider}`}>
          <div className={`p-2.5 rounded-xl border ${
            isWhiteBg
              ? 'bg-slate-50 border-slate-200 text-slate-900'
              : isLuxury
              ? 'bg-black/50 border-amber-500/20 text-white'
              : isRoyal
              ? 'bg-[#000d26]/80 border-[#D4AF37]/20 text-white'
              : 'bg-black/30 border-white/10 text-white'
          }`}>
            <span className={`text-[10px] uppercase font-bold flex items-center gap-1 ${isWhiteBg ? 'text-slate-600' : 'text-slate-400'}`}>
              <Users className="w-3 h-3 text-cyan-500" /> कुल पंजीकृत सदस्य
            </span>
            <div className={`text-base sm:text-lg font-black mt-0.5 ${isWhiteBg ? 'text-slate-900' : 'text-white'}`}>
              {users.length}
            </div>
          </div>

          <div className={`p-2.5 rounded-xl border ${
            isWhiteBg
              ? 'bg-slate-50 border-slate-200 text-slate-900'
              : isLuxury
              ? 'bg-black/50 border-amber-500/20 text-white'
              : isRoyal
              ? 'bg-[#000d26]/80 border-[#D4AF37]/20 text-white'
              : 'bg-black/30 border-white/10 text-white'
          }`}>
            <span className={`text-[10px] uppercase font-bold flex items-center gap-1 ${isWhiteBg ? 'text-slate-600' : 'text-slate-400'}`}>
              <Filter className="w-3 h-3 text-emerald-500" /> फ़िल्टर्ड ऑडियंस
            </span>
            <div className={`text-base sm:text-lg font-black mt-0.5 ${isWhiteBg ? 'text-emerald-700' : 'text-emerald-400'}`}>
              {filteredUsers.length} <span className={`text-[10px] ${isWhiteBg ? 'text-slate-500' : 'text-slate-400'}`}>({statusFilter})</span>
            </div>
          </div>

          <div className={`p-2.5 rounded-xl border ${
            isWhiteBg
              ? 'bg-slate-50 border-slate-200 text-slate-900'
              : isLuxury
              ? 'bg-black/50 border-amber-500/20 text-white'
              : isRoyal
              ? 'bg-[#000d26]/80 border-[#D4AF37]/20 text-white'
              : 'bg-black/30 border-white/10 text-white'
          }`}>
            <span className={`text-[10px] uppercase font-bold flex items-center gap-1 ${isWhiteBg ? 'text-slate-600' : 'text-slate-400'}`}>
              <CheckCircle2 className="w-3 h-3 text-amber-500" /> प्रेषण हेतु चयनित
            </span>
            <div className={`text-base sm:text-lg font-black mt-0.5 ${isWhiteBg ? 'text-amber-700' : 'text-amber-300'}`}>
              {selectedUserIds.size} <span className={`text-[10px] ${isWhiteBg ? 'text-slate-500' : 'text-slate-400'}`}>सदस्य</span>
            </div>
          </div>

          <div className={`p-2.5 rounded-xl border ${
            isWhiteBg
              ? 'bg-slate-50 border-slate-200 text-slate-900'
              : isLuxury
              ? 'bg-black/50 border-amber-500/20 text-white'
              : isRoyal
              ? 'bg-[#000d26]/80 border-[#D4AF37]/20 text-white'
              : 'bg-black/30 border-white/10 text-white'
          }`}>
            <div className="flex items-center justify-between">
              <span className={`text-[10px] uppercase font-bold flex items-center gap-1 ${isWhiteBg ? 'text-slate-600' : 'text-slate-400'}`}>
                <Send className="w-3 h-3 text-teal-500" /> आज भेजे गए
              </span>
              {dispatchedUserIds.size > 0 && (
                <button
                  type="button"
                  onClick={() => setShowResetConfirmModal(true)}
                  className="text-[10px] text-rose-500 hover:underline cursor-pointer font-bold"
                  title="रीसेट काउंटर"
                >
                  रीसेट
                </button>
              )}
            </div>
            <div className={`text-base sm:text-lg font-black mt-0.5 ${isWhiteBg ? 'text-teal-700' : 'text-teal-300'}`}>
              {dispatchedUserIds.size} <span className={`text-[10px] ${isWhiteBg ? 'text-slate-500' : 'text-slate-400'}`}>सफल</span>
            </div>
          </div>
        </div>
      </div>

      {/* 2. SUB-NAVIGATION TABS (ALAG PAGES/VIEWS) */}
      <div className={`flex items-center gap-1 sm:gap-2 p-1.5 rounded-2xl border overflow-x-auto scrollbar-none transition-all ${
        isWhiteBg
          ? 'bg-slate-100 border-slate-200 shadow-2xs'
          : isLuxury
          ? 'bg-[#14120e] border-amber-500/25'
          : isRoyal
          ? 'bg-[#001438] border-[#D4AF37]/25'
          : 'bg-zinc-900 border-zinc-800'
      }`}>
        <button
          onClick={() => setActiveView('AUDIENCE')}
          className={`px-3.5 py-2 rounded-xl text-xs font-black transition-all flex items-center gap-2 cursor-pointer shrink-0 ${
            activeView === 'AUDIENCE'
              ? 'bg-emerald-600 text-white shadow-md shadow-emerald-600/30'
              : isWhiteBg
              ? 'text-slate-700 hover:bg-slate-200 font-bold'
              : 'text-slate-300 hover:bg-white/10 font-bold'
          }`}
        >
          <Users className="w-3.5 h-3.5" />
          <span>1. सदस्य चयन व फ़िल्टर्स ({filteredUsers.length})</span>
        </button>

        <button
          onClick={() => setActiveView('COMPOSER')}
          className={`px-3.5 py-2 rounded-xl text-xs font-black transition-all flex items-center gap-2 cursor-pointer shrink-0 ${
            activeView === 'COMPOSER'
              ? 'bg-emerald-600 text-white shadow-md shadow-emerald-600/30'
              : isWhiteBg
              ? 'text-slate-700 hover:bg-slate-200 font-bold'
              : 'text-slate-300 hover:bg-white/10 font-bold'
          }`}
        >
          <FileText className="w-3.5 h-3.5" />
          <span>2. संदेश रचनाकार व टैग्स</span>
        </button>

        <button
          onClick={() => setActiveView('DISPATCH_CONSOLE')}
          className={`px-3.5 py-2 rounded-xl text-xs font-black transition-all flex items-center gap-2 cursor-pointer shrink-0 relative ${
            activeView === 'DISPATCH_CONSOLE'
              ? 'bg-gradient-to-r from-teal-600 to-emerald-600 text-white shadow-md shadow-emerald-600/30'
              : isWhiteBg
              ? 'text-slate-700 hover:bg-slate-200 font-bold'
              : 'text-slate-300 hover:bg-white/10 font-bold'
          }`}
        >
          <Send className="w-3.5 h-3.5" />
          <span>3. व्हाट्सएप प्रेषण कंसोल (Live Queue)</span>
          {selectedUserIds.size > 0 && (
            <span className="px-1.5 py-0.2 rounded-full text-[9px] bg-white text-emerald-700 font-extrabold">
              {selectedUserIds.size}
            </span>
          )}
        </button>
      </div>

      {/* VIEW 1: AUDIENCE & PROPER FILTERS VIEW */}
      {activeView === 'AUDIENCE' && (
        <div className="space-y-4">
          {/* COMPREHENSIVE FILTER CONSOLE */}
          <div className={`p-3.5 sm:p-4 rounded-2xl border ${cardBg} space-y-3`}>
            <div className={`flex items-center justify-between gap-2 flex-wrap pb-2 border-b ${borderDivider}`}>
              <div className="flex items-center gap-2">
                <ListFilter className="w-4 h-4 text-emerald-500" />
                <span className={`text-xs font-black uppercase tracking-wider ${textPrimary}`}>
                  उन्नत ऑडियंस फ़िल्टर व अनुक्रम (Advanced Filters)
                </span>
              </div>
              <span className={`text-[11px] font-semibold ${textSecondary}`}>
                डिफ़ॉल्ट रूप से केवल सक्रिय (Active) सदस्य चयनित हैं
              </span>
            </div>

            {/* ROW 1: STATUS FILTER TABS */}
            <div className="space-y-1.5">
              <span className={`text-[10px] uppercase font-black block mb-1 ${textMuted}`}>
                सदस्यता / किश्त / खाता स्थिति (Status Filter):
              </span>
              <div className="flex items-center gap-1.5 flex-wrap">
                {[
                  { id: 'ACTIVE', label: 'सक्रिय (Active)', icon: CheckCircle2, count: undefined },
                  { id: 'HAS_MEMBERSHIP', label: 'सक्रिय सीट', icon: Armchair, count: undefined },
                  { id: 'EXPIRING_SOON', label: '5 दिन में समाप्त', icon: CalendarClock, count: filterCounts.expiringSoon },
                  { id: 'DUE_INSTALLMENTS', label: 'बकाया किश्त (Due)', icon: Coins, count: filterCounts.dueInstallments },
                  { id: 'EXPIRED', label: 'समाप्त (Expired)', icon: Clock, count: filterCounts.expired },
                  { id: 'ALL', label: 'सभी (All)', icon: Users, count: users.length },
                  { id: 'MANAGERS', label: 'स्टाफ (Staff)', icon: ShieldCheck, count: undefined },
                  { id: 'PENDING', label: 'लंबित (Pending)', icon: AlertCircle, count: undefined },
                  { id: 'INACTIVE', label: 'निष्क्रिय', icon: XCircle, count: undefined },
                ].map((item) => {
                  const isActive = statusFilter === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setStatusFilter(item.id as StatusFilter)}
                      className={`px-3 py-2 min-h-[38px] rounded-xl text-[11px] font-black transition-all flex items-center gap-1.5 cursor-pointer ${
                        isActive
                          ? item.id === 'DUE_INSTALLMENTS'
                            ? 'bg-cyan-600 text-white shadow-sm ring-1 ring-cyan-500'
                            : item.id === 'EXPIRING_SOON'
                            ? 'bg-amber-600 text-white shadow-sm ring-1 ring-amber-500'
                            : 'bg-emerald-600 text-white shadow-sm ring-1 ring-emerald-500'
                          : isWhiteBg
                          ? 'bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-300'
                          : isLuxury
                          ? 'bg-[#181510] hover:bg-amber-950/40 text-amber-200 border border-amber-500/30'
                          : isRoyal
                          ? 'bg-[#001030] hover:bg-[#001a4d] text-slate-200 border border-[#D4AF37]/30'
                          : 'bg-zinc-800 hover:bg-zinc-700 text-zinc-200 border border-zinc-700'
                      }`}
                    >
                      <item.icon className={`w-3.5 h-3.5 ${isActive ? 'text-white' : 'text-emerald-500'}`} />
                      <span>{item.label}</span>
                      {typeof item.count === 'number' && item.count > 0 && (
                        <span className={`px-1.5 py-0.5 rounded-full text-[9px] font-black tabular-nums ${
                          isActive ? 'bg-white/25 text-white' : 'bg-emerald-500/15 text-emerald-500'
                        }`}>
                          {item.count}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* ROW 2: CABIN, SORT SEQUENCE & DATE RANGE */}
            <div className={`grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 pt-2 border-t ${borderDivider}`}>
              {/* CABIN FILTER */}
              <div>
                <label className={`text-[10px] uppercase font-black block mb-1 ${textMuted}`}>
                  केबिन फ़िल्टर (Cabin Filter):
                </label>
                <select
                  value={selectedCabin}
                  onChange={(e) => setSelectedCabin(e.target.value)}
                  className={`w-full px-2.5 py-2 rounded-xl text-xs font-bold border outline-none cursor-pointer ${inputClass}`}
                >
                  <option value="ALL">सभी केबिन (All Cabins)</option>
                  {availableCabins.map((cab) => (
                    <option key={cab} value={cab}>
                      केबिन {cab} (Cabin {cab})
                    </option>
                  ))}
                  <option value="UNASSIGNED">अनआवंटित / नो केबिन (Unassigned)</option>
                </select>
              </div>

              {/* SEQUENCE SORTING (SEAT NUMBER ETC) */}
              <div>
                <label className={`text-[10px] uppercase font-black block mb-1 ${textMuted}`}>
                  अनुक्रम व क्रमबद्धता (Sequence / Sorting):
                </label>
                <select
                  value={sortSequence}
                  onChange={(e) => setSortSequence(e.target.value as SequenceSort)}
                  className={`w-full px-2.5 py-2 rounded-xl text-xs font-bold border outline-none cursor-pointer ${inputClass}`}
                >
                  <option value="SEAT_ASC">सीट नंबर (1, 2, 3... आरोही क्रम - Seat Asc)</option>
                  <option value="SEAT_DESC">सीट नंबर (100, 99... अवरोही क्रम - Seat Desc)</option>
                  <option value="NAME_ASC">सदस्य नाम (A से Z)</option>
                  <option value="REG_DESC">पंजीकरण दिनांक (नवीनतम पहले - Newest)</option>
                  <option value="REG_ASC">पंजीकरण दिनांक (पुरातन पहले - Oldest)</option>
                  <option value="EXPIRY_ASC">समाप्ति दिनांक (जल्द समाप्त होने वाले)</option>
                </select>
              </div>

              {/* REGISTRATION DATE RANGE: FROM */}
              <div>
                <label className={`text-[10px] uppercase font-black block mb-1 ${textMuted}`}>
                  पंजीकरण दिनांक (From Date):
                </label>
                <input
                  type="date"
                  value={regStartDate}
                  onChange={(e) => {
                    setRegStartDate(e.target.value);
                    setDatePreset('CUSTOM');
                  }}
                  className={`w-full px-2.5 py-1.5 rounded-xl text-xs font-mono font-bold border outline-none ${inputClass}`}
                />
              </div>

              {/* REGISTRATION DATE RANGE: TO */}
              <div>
                <label className={`text-[10px] uppercase font-black block mb-1 ${textMuted}`}>
                  पंजीकरण दिनांक (To Date):
                </label>
                <input
                  type="date"
                  value={regEndDate}
                  onChange={(e) => {
                    setRegEndDate(e.target.value);
                    setDatePreset('CUSTOM');
                  }}
                  className={`w-full px-2.5 py-1.5 rounded-xl text-xs font-mono font-bold border outline-none ${inputClass}`}
                />
              </div>
            </div>

            {/* QUICK DATE PRESETS & SEARCH BAR */}
            <div className={`flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-2 border-t ${borderDivider}`}>
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className={`text-[10px] uppercase font-black ${textMuted}`}>त्वरित दिनांक:</span>
                {[
                  { id: 'ALL', label: 'सभी (All Time)' },
                  { id: 'TODAY', label: 'आज (Today)' },
                  { id: 'THIS_WEEK', label: 'इस सप्ताह' },
                  { id: 'THIS_MONTH', label: 'इस महीने' },
                  { id: 'LAST_30', label: 'पिछले 30 दिन' },
                ].map((p) => (
                  <button
                    key={p.id}
                    onClick={() => handleApplyDatePreset(p.id)}
                    className={`px-2 py-0.5 rounded-md text-[10px] font-bold cursor-pointer transition-all ${
                      datePreset === p.id
                        ? 'bg-emerald-600 text-white font-black'
                        : isWhiteBg
                        ? 'bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200'
                        : 'bg-white/5 hover:bg-white/10 text-slate-300 border border-white/10'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
                {(regStartDate || regEndDate) && (
                  <button
                    onClick={() => handleApplyDatePreset('ALL')}
                    className="px-2 py-0.5 rounded-md text-[10px] font-bold text-rose-500 hover:underline cursor-pointer"
                  >
                    क्लियर दिनांक
                  </button>
                )}
              </div>

              {/* INSTANT SEARCH */}
              <div className="relative min-w-0 w-full sm:w-auto sm:min-w-[240px]">
                <Search className={`w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 ${textMuted}`} />
                <input
                  type="text"
                  placeholder="नाम, मोबाइल, सीट नं. खोजें..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className={`w-full pl-8 pr-3 py-1.5 rounded-xl text-xs font-bold border outline-none ${inputClass}`}
                />
              </div>
            </div>
          </div>

          {/* BULK ACTION BAR & BATCH LOAD SELECTOR */}
          <div className={`flex items-center justify-between p-3 rounded-2xl border ${subCardBg} flex-wrap gap-2.5`}>
            <div className="flex items-center gap-2 flex-wrap">
              <div className="flex items-center gap-1.5">
                <input
                  type="checkbox"
                  id="select_all_page_top"
                  checked={isCurrentPageAllSelected}
                  onChange={handleToggleSelectCurrentPage}
                  className="w-4 h-4 rounded text-emerald-600 accent-emerald-600 cursor-pointer"
                  title="वर्तमान पृष्ठ के सभी सदस्य चुनें / अचयनित करें"
                />
                <label htmlFor="select_all_page_top" className={`text-xs font-black cursor-pointer ${textPrimary}`}>
                  पेज चुनें ({paginatedUsers.length})
                </label>
              </div>

              {/* SELECTION PILL */}
              <span className="px-2 py-0.5 rounded-md text-[10.5px] font-black bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30">
                {selectedUserIds.size} / {totalFilteredCount} चयनित
              </span>

              {/* QUICK SELECTION BUTTONS */}
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={handleSelectOnlyCurrentPage}
                  className={`px-2 py-1 rounded-lg text-[10.5px] font-bold border transition-all cursor-pointer ${
                    isWhiteBg
                      ? 'bg-white border-slate-300 hover:bg-slate-100 text-slate-800'
                      : 'border-white/10 hover:bg-white/10 text-slate-200'
                  }`}
                  title="सिर्फ इस पेज के 10/20 सदस्य चुनें"
                >
                  इस पेज के सभी
                </button>
                <button
                  type="button"
                  onClick={handleSelectAllFiltered}
                  className="px-2 py-1 rounded-lg text-[10.5px] font-bold border border-emerald-500/30 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 transition-all cursor-pointer"
                  title={`सभी ${totalFilteredCount} फ़िल्टर सदस्य चुनें`}
                >
                  सभी {totalFilteredCount} सदस्य
                </button>
                {selectedUserIds.size > 0 && (
                  <button
                    type="button"
                    onClick={handleClearAllSelections}
                    className="px-2 py-1 rounded-lg text-[10.5px] font-bold text-rose-500 hover:bg-rose-500/10 transition-all cursor-pointer"
                  >
                    चयन हटाएं
                  </button>
                )}
              </div>
            </div>

            {/* BATCH SIZE (10 या 20) & EXPORT & SEND CONTROLS */}
            <div className="flex items-center gap-2 flex-wrap">
              {/* PAGE SIZE SELECTOR: 10 vs 20 */}
              <div className={`flex items-center p-0.5 rounded-xl border shadow-2xs ${
                isWhiteBg ? 'bg-white border-slate-300 text-slate-800' : 'bg-zinc-800 border-zinc-700 text-zinc-200'
              }`}>
                <span className={`text-[10.5px] font-bold px-2 flex items-center gap-1 ${textMuted}`}>
                  <span>लोड:</span>
                </span>
                <button
                  type="button"
                  onClick={() => setPageSize(10)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-black transition-all cursor-pointer ${
                    pageSize === 10
                      ? 'bg-emerald-600 text-white shadow-xs'
                      : isWhiteBg
                      ? 'text-slate-700 hover:bg-slate-100'
                      : 'text-slate-300 hover:bg-white/10'
                  }`}
                  title="एक बार में 10 डेटा लोड करें"
                >
                  10 डाटा
                </button>
                <button
                  type="button"
                  onClick={() => setPageSize(20)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-black transition-all cursor-pointer ${
                    pageSize === 20
                      ? 'bg-emerald-600 text-white shadow-xs'
                      : isWhiteBg
                      ? 'text-slate-700 hover:bg-slate-100'
                      : 'text-slate-300 hover:bg-white/10'
                  }`}
                  title="एक बार में 20 डेटा लोड करें"
                >
                  20 डाटा
                </button>
              </div>

              <button
                onClick={() => handleExportContacts('TXT')}
                className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border transition-all flex items-center gap-1 cursor-pointer ${
                  isWhiteBg
                    ? 'border-slate-300 hover:bg-slate-100 text-slate-800'
                    : 'border-white/10 hover:bg-white/10 text-slate-200'
                }`}
              >
                <Download className="w-3 h-3" />
                <span className="hidden sm:inline">Text</span> Export
              </button>

              <button
                onClick={() => setActiveView('COMPOSER')}
                className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition-all flex items-center gap-1 cursor-pointer ${
                  isWhiteBg
                    ? 'bg-slate-200 hover:bg-slate-300 text-slate-800'
                    : 'bg-white/10 hover:bg-white/15 text-slate-200'
                }`}
              >
                <Tag className="w-3 h-3 text-emerald-500" />
                <span className="hidden sm:inline">संदेश कस्टमाइज़</span>
              </button>

              <button
                onClick={() => setActiveView('DISPATCH_CONSOLE')}
                disabled={selectedUserIds.size === 0}
                className="px-3.5 py-1.5 rounded-xl text-xs font-black bg-emerald-600 hover:bg-emerald-700 text-white disabled:opacity-40 disabled:cursor-not-allowed shadow-md shadow-emerald-600/30 transition-all flex items-center gap-1.5 cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                <span>कंसोल ({selectedUserIds.size})</span>
              </button>
            </div>
          </div>

          {/* AUDIENCE TABLE / MEMBERS LIST */}
          <div className={`rounded-2xl border ${borderDivider} ${cardBg} shadow-sm overflow-hidden`}>
            {totalFilteredCount === 0 ? (
              <div className="p-8 text-center text-slate-400 space-y-2">
                <AlertCircle className="w-8 h-8 mx-auto text-slate-500" />
                <p className={`text-sm font-bold ${textPrimary}`}>कोई सदस्य नहीं मिला।</p>
                <p className={`text-xs ${textSecondary}`}>कृपया अपने फ़िल्टर्स या खोज क्वेरी को समायोजित करें।</p>
                <button
                  onClick={() => {
                    setStatusFilter('ACTIVE');
                    setSelectedCabin('ALL');
                    setRegStartDate('');
                    setRegEndDate('');
                    setSearchQuery('');
                  }}
                  className="px-3 py-1.5 rounded-lg text-xs font-bold bg-emerald-600 text-white hover:bg-emerald-700 cursor-pointer"
                >
                  फ़िल्टर रीसेट करें
                </button>
              </div>
            ) : (
              <>
                {/* MOBILE-FIRST CARD STACK (<768px) */}
                <div className="md:hidden divide-y divide-slate-500/15">
                  {paginatedUsers.map((member) => {
                    const det = getUserDetails(member);
                    const isSelected = selectedUserIds.has(member.id);
                    const sentRec = dispatchedRecords[member.id];
                    const personalizedMsg = formatMessageForUser(customMessage, member);
                    const waUrl = getWhatsAppLink(member.phone, personalizedMsg);

                    return (
                      <div
                        key={`mob_${member.id}`}
                        className={`p-3.5 space-y-2.5 transition-colors ${
                          isSelected
                            ? isWhiteBg
                              ? 'bg-emerald-50/80 border-l-4 border-l-emerald-600'
                              : 'bg-emerald-950/30 border-l-4 border-l-emerald-500'
                            : ''
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <label className="flex items-start gap-2.5 cursor-pointer min-w-0">
                            <input
                              type="checkbox"
                              checked={isSelected}
                              onChange={() => handleToggleSelectUser(member.id)}
                              className="w-5 h-5 mt-0.5 rounded accent-emerald-600 shrink-0 cursor-pointer"
                            />
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className={`text-sm font-black truncate ${textPrimary}`}>{member.name}</span>
                                <span className="px-1.5 py-0.5 rounded font-mono text-[10px] font-black bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                                  #{det.seatNumber}
                                </span>
                                {sentRec && (
                                  <span className="px-1.5 py-0.5 rounded text-[9px] font-black bg-teal-500/20 text-teal-600 dark:text-teal-400">
                                    SENT ✓
                                  </span>
                                )}
                              </div>
                              <div className={`text-xs font-mono mt-0.5 ${textSecondary}`}>
                                +91 {String(member.phone || '')} • {det.cabin}
                              </div>
                            </div>
                          </label>
                          {det.dueAmount > 0 && (
                            <span className="px-2 py-0.5 rounded-lg text-[10px] font-black tabular-nums bg-cyan-500/15 text-cyan-600 dark:text-cyan-400 border border-cyan-500/30 shrink-0">
                              Due ₹{det.dueAmount.toLocaleString('en-IN')}
                            </span>
                          )}
                        </div>

                        <div className="flex items-center justify-between gap-2 text-[11px]">
                          <div className={textSecondary}>
                            <span className="font-mono font-bold">{det.expiryStr}</span> •{' '}
                            <span
                              className={
                                det.isExpired
                                  ? 'text-rose-500 font-black'
                                  : det.daysLeft <= 5
                                  ? 'text-amber-500 font-black'
                                  : 'text-emerald-500 font-bold'
                              }
                            >
                              {det.remainingDaysStr}
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleCopyText(personalizedMsg, member.name)}
                              className={`min-h-[44px] min-w-[44px] px-2.5 rounded-xl border flex items-center justify-center cursor-pointer ${
                                isWhiteBg ? 'border-slate-300 text-slate-700' : 'border-white/15 text-slate-200'
                              }`}
                              title="संदेश कॉपी करें"
                            >
                              {copyFeedback === member.name ? (
                                <Check className="w-4 h-4 text-emerald-500" />
                              ) : (
                                <Copy className="w-4 h-4" />
                              )}
                            </button>
                            <a
                              href={waUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={() => markDispatched(member.id)}
                              className="min-h-[44px] px-3.5 rounded-xl font-black text-xs bg-emerald-600 hover:bg-emerald-700 text-white flex items-center gap-1.5 shadow-sm"
                            >
                              <MessageCircle className="w-4 h-4 fill-current" />
                              <span>भेजें</span>
                            </a>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* DESKTOP TABLE (md+) */}
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className={`border-b ${borderDivider} text-[10.5px] uppercase font-black tracking-wider ${
                        isWhiteBg
                          ? 'bg-slate-100 text-slate-700'
                          : isLuxury
                          ? 'bg-[#181510] text-amber-300'
                          : isRoyal
                          ? 'bg-[#001030] text-[#ffd700]'
                          : 'bg-zinc-800/90 text-zinc-200'
                      }`}>
                        <th className="py-3 px-3 w-10 text-center">
                          <input
                            type="checkbox"
                            checked={isCurrentPageAllSelected}
                            onChange={handleToggleSelectCurrentPage}
                            className="w-4 h-4 rounded text-emerald-600 accent-emerald-600 cursor-pointer"
                            title="वर्तमान पृष्ठ के सभी चुनें / अचयनित करें"
                          />
                        </th>
                        <th className="py-3 px-3">सीट व केबिन</th>
                        <th className="py-3 px-3">सदस्य नाम व संपर्क</th>
                        <th className="py-3 px-3">प्लान / बकाया किश्त</th>
                        <th className="py-3 px-3">पंजीकरण दिनांक</th>
                        <th className="py-3 px-3">समाप्ति स्थिति</th>
                        <th className="py-3 px-3 text-right">व्हाट्सएप प्रेषण</th>
                      </tr>
                    </thead>
                    <tbody className={`divide-y ${isWhiteBg ? 'divide-slate-200' : 'divide-white/5'} font-medium`}>
                      {paginatedUsers.map((member) => {
                        const det = getUserDetails(member);
                        const isSelected = selectedUserIds.has(member.id);
                        const sentRec = dispatchedRecords[member.id];
                        const personalizedMsg = formatMessageForUser(customMessage, member);
                        const waUrl = getWhatsAppLink(member.phone, personalizedMsg);

                        const rowClass = isSelected
                          ? isWhiteBg
                            ? 'bg-emerald-50 hover:bg-emerald-100/70 border-l-4 border-l-emerald-600 text-slate-900 font-bold'
                            : isLuxury
                            ? 'bg-amber-950/40 hover:bg-amber-950/60 border-l-4 border-l-amber-500 text-amber-100 font-bold'
                            : isRoyal
                            ? 'bg-[#002466] hover:bg-[#002b80] border-l-4 border-l-[#D4AF37] text-white font-bold'
                            : 'bg-emerald-950/40 hover:bg-emerald-950/60 border-l-4 border-l-emerald-500 text-emerald-100 font-bold'
                          : isWhiteBg
                          ? 'bg-white hover:bg-slate-50 text-slate-900'
                          : isLuxury
                          ? 'bg-[#12100d] hover:bg-[#1a1713] text-amber-100'
                          : isRoyal
                          ? 'bg-[#001438]/80 hover:bg-[#001f52] text-white'
                          : 'bg-zinc-900/60 hover:bg-zinc-800/60 text-zinc-100';

                        return (
                          <tr
                            key={member.id}
                            className={`transition-colors ${rowClass}`}
                          >
                            <td className="py-2.5 px-3 text-center">
                              <input
                                type="checkbox"
                                checked={isSelected}
                                onChange={() => handleToggleSelectUser(member.id)}
                                className="w-4 h-4 rounded text-emerald-600 accent-emerald-600 cursor-pointer"
                              />
                            </td>

                            {/* SEAT & CABIN */}
                            <td className="py-2.5 px-3">
                              <div className="flex items-center gap-1.5">
                                <span className="px-2 py-0.5 rounded-md font-mono text-[11px] font-black bg-emerald-500/20 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30">
                                  #{det.seatNumber}
                                </span>
                                <span className={`text-[11px] font-bold ${textSecondary}`}>
                                  {det.cabin}
                                </span>
                              </div>
                            </td>

                            {/* NAME & CONTACT */}
                            <td className="py-2.5 px-3">
                              <div className={`font-bold flex items-center gap-1.5 flex-wrap ${textPrimary}`}>
                                <span>{member.name}</span>
                                {sentRec && (
                                  <span
                                    className="px-1.5 py-0.5 rounded text-[9px] font-black bg-teal-500/20 text-teal-600 dark:text-teal-400 border border-teal-500/30"
                                    title={`Sent: ${formatIST(sentRec.sentAt)}`}
                                  >
                                    SENT ✓
                                  </span>
                                )}
                              </div>
                              <div className={`text-[10.5px] font-mono font-semibold flex items-center gap-1 ${textSecondary}`}>
                                <Phone className="w-2.5 h-2.5 text-emerald-600 dark:text-emerald-400" />
                                <span>+91 {String(member.phone || '')}</span>
                              </div>
                            </td>

                            {/* PLAN & INSTALLMENT DUE */}
                            <td className="py-2.5 px-3">
                              <div className={`text-[11px] font-bold ${textPrimary}`}>
                                {det.planStr}
                              </div>
                              <div className="flex items-center gap-1.5 flex-wrap mt-0.5">
                                <span className={`text-[10px] font-semibold ${textSecondary}`}>
                                  {det.shiftStr}
                                </span>
                                {det.dueAmount > 0 && (
                                  <span className="px-1.5 py-0.5 rounded text-[9.5px] font-black tabular-nums bg-cyan-500/15 text-cyan-600 dark:text-cyan-400 border border-cyan-500/30">
                                    Due ₹{det.dueAmount.toLocaleString('en-IN')}
                                  </span>
                                )}
                              </div>
                            </td>

                            {/* REGISTRATION DATE */}
                            <td className="py-2.5 px-3">
                              <span className={`font-mono text-[11px] font-semibold ${textSecondary}`}>
                                {det.regDateStr}
                              </span>
                            </td>

                            {/* EXPIRY / REMAINING */}
                            <td className="py-2.5 px-3">
                              <div className={`text-[11px] font-mono font-bold ${textPrimary}`}>
                                {det.expiryStr}
                              </div>
                              <div className={`text-[10px] font-bold ${
                                det.isExpired
                                  ? 'text-rose-600 font-black'
                                  : det.daysLeft <= 5
                                  ? 'text-amber-600 font-black'
                                  : 'text-emerald-600'
                              }`}>
                                {det.remainingDaysStr}
                              </div>
                            </td>

                            {/* WHATSAPP DISPATCH BUTTON */}
                            <td className="py-2.5 px-3 text-right">
                              <div className="flex items-center justify-end gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => handleCopyText(personalizedMsg, member.name)}
                                  className={`p-1.5 rounded-lg border transition-all cursor-pointer ${
                                    isWhiteBg
                                      ? 'border-slate-300 hover:bg-slate-100 text-slate-700'
                                      : 'border-white/10 hover:bg-white/10 text-slate-300'
                                  }`}
                                  title="व्यक्तिगत संदेश कॉपी करें"
                                >
                                  {copyFeedback === member.name ? (
                                    <Check className="w-3.5 h-3.5 text-emerald-500" />
                                  ) : (
                                    <Copy className="w-3.5 h-3.5" />
                                  )}
                                </button>

                                <a
                                  href={waUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  onClick={() => markDispatched(member.id)}
                                  className="px-2.5 py-1.5 rounded-xl font-black text-[11px] bg-emerald-600 hover:bg-emerald-700 text-white transition-all shadow-xs flex items-center gap-1 cursor-pointer"
                                >
                                  <MessageCircle className="w-3.5 h-3.5 fill-current" />
                                  <span>व्हाट्सएप</span>
                                </a>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </>
            )}

            {/* INCREMENTAL LOAD NEXT 10 FOOTER BAR */}
            <LoadNextBatchBar
              shownCount={waBatch.shownCount}
              totalCount={waBatch.totalCount}
              remainingCount={waBatch.remainingCount}
              nextBatchSize={waBatch.nextBatchSize}
              hasMore={waBatch.hasMore}
              isSearchBypassActive={waBatch.isSearchBypassActive}
              canCollapse={waBatch.canCollapse}
              batchSize={waBatch.batchSize}
              itemLabel="members"
              theme={theme}
              isDark={!isWhiteBg}
              onLoadNext={waBatch.loadNextBatch}
              onCollapse={waBatch.resetToInitial}
              className="mx-3 mb-3"
            />
          </div>
        </div>
      )}

      {/* VIEW 2: MESSAGE COMPOSER & SUGGESTION TEMPLATES & DYNAMIC TAGS */}
      {activeView === 'COMPOSER' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* LEFT: COMPOSER & DYNAMIC TAGS PILLS */}
          <div className="lg:col-span-7 space-y-4">
            <div className={`p-4 rounded-2xl border ${cardBg} shadow-sm space-y-3`}>
              <div className={`flex items-center justify-between pb-2 border-b ${borderDivider}`}>
                <div className="flex items-center gap-2">
                  <FileText className="w-4 h-4 text-emerald-500" />
                  <span className={`text-xs font-black uppercase tracking-wider ${textPrimary}`}>
                    कस्टम संदेश संपादक (Custom Message Composer)
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    onClick={handleSaveAsCustomTemplate}
                    className="px-2.5 py-1 rounded-lg text-[10.5px] font-bold border border-emerald-500/30 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 transition-all flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                    <span>टेम्पलेट सेव करें</span>
                  </button>
                  <button
                    onClick={() => setCustomMessage('')}
                    className="px-2 py-1 rounded-lg text-[10.5px] font-bold text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                  >
                    साफ करें
                  </button>
                </div>
              </div>

              {/* DYNAMIC TAGS BUTTONS (TAGS KI LIST - CLICK TO INSERT) */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className={`text-[10px] uppercase font-black flex items-center gap-1 ${textMuted}`}>
                    <Tag className="w-3 h-3 text-emerald-500" />
                    डायनामिक टैग्स (क्लिक करके संदेश में जोड़ें):
                  </span>
                  <span className={`text-[9px] ${textMuted}`}>हर सदस्य के अनुसार स्वतः बदलेंगे</span>
                </div>
                <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto pr-1">
                  {AVAILABLE_TAGS.map((t) => (
                    <button
                      key={t.tag}
                      onClick={() => handleInsertTag(t.tag)}
                      className={`px-2 py-1 rounded-lg text-[10px] font-mono font-bold border transition-all cursor-pointer flex items-center gap-1 ${
                        isWhiteBg
                          ? 'bg-slate-100 hover:bg-emerald-50 hover:border-emerald-500 text-slate-800 border-slate-300'
                          : 'bg-white/5 hover:bg-emerald-500/20 hover:text-emerald-400 text-slate-300 border-white/10'
                      }`}
                      title={`${t.desc} (उदा. ${t.example})`}
                    >
                      <span className="text-emerald-500 font-black">+</span>
                      <span>{t.tag}</span>
                      <span className={`text-[8.5px] font-sans ${textMuted}`}>({t.label})</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* TEXTAREA EDITOR */}
              <div className="relative">
                <textarea
                  ref={textareaRef}
                  value={customMessage}
                  onChange={(e) => setCustomMessage(e.target.value)}
                  rows={10}
                  placeholder="अपना कस्टम संदेश यहाँ टाइप करें... ऊपर दिए गए टैग्स पर क्लिक करके डायनामिक डेटा जोड़ सकते हैं।"
                  className={`w-full p-3 rounded-xl text-xs sm:text-sm font-sans leading-relaxed border outline-none transition-all ${inputClass}`}
                />
                <div className={`flex items-center justify-between mt-1 text-[10px] px-1 ${textMuted}`}>
                  <span>
                    वर्ण (Characters): <strong className={textPrimary}>{customMessage.length}</strong> | शब्द (Words): <strong className={textPrimary}>{customMessage.trim().split(/\s+/).filter(Boolean).length}</strong>
                  </span>
                  <span>WhatsApp Emojis & Formatting (*bold*, _italic_) समर्थित</span>
                </div>
              </div>
            </div>

            {/* SUGGESTION TEMPLATES LIST */}
            <div className={`p-4 rounded-2xl border ${cardBg} shadow-sm space-y-3`}>
              <div className={`flex items-center justify-between pb-2 border-b ${borderDivider}`}>
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-amber-500" />
                  <span className={`text-xs font-black uppercase tracking-wider ${textPrimary}`}>
                    रेडीमेड टेम्पलेट्स (Click to Apply Suggestion)
                  </span>
                </div>
                <span className={`text-[10px] ${textMuted}`}>1-क्लिक में संदेश बदलें</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {DEFAULT_TEMPLATES.map((tpl) => (
                  <div
                    key={tpl.id}
                    onClick={() => setCustomMessage(tpl.content)}
                    className={`p-3 rounded-xl border cursor-pointer transition-all space-y-1.5 text-left group ${
                      isWhiteBg
                        ? 'border-slate-300 bg-slate-50 hover:bg-emerald-50/70 hover:border-emerald-500'
                        : isLuxury
                        ? 'border-amber-500/20 bg-[#16130f] hover:border-amber-500/50 hover:bg-amber-950/20'
                        : isRoyal
                        ? 'border-[#D4AF37]/20 bg-[#001030] hover:border-[#D4AF37]/50 hover:bg-[#001f4d]'
                        : 'border-white/10 bg-white/5 hover:border-emerald-500/50 hover:bg-emerald-500/5'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className={`text-[10.5px] font-black group-hover:text-emerald-600 dark:group-hover:text-emerald-400 transition-colors ${textPrimary}`}>
                        {tpl.hindiTitle}
                      </span>
                      <span className="px-1.5 py-0.2 rounded text-[9px] font-bold bg-emerald-500/20 text-emerald-600 dark:text-emerald-400">
                        {tpl.badge}
                      </span>
                    </div>
                    <p className={`text-[10px] line-clamp-2 leading-tight font-sans ${textSecondary}`}>
                      {tpl.content}
                    </p>
                  </div>
                ))}
              </div>

              {/* USER'S SAVED CUSTOM TEMPLATES */}
              {savedTemplates.length > 0 && (
                <div className={`pt-2 border-t ${borderDivider} space-y-2`}>
                  <span className="text-[10px] uppercase font-black text-emerald-600 dark:text-emerald-400">
                    आपके द्वारा सुरक्षित कस्टम टेम्पलेट्स:
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {savedTemplates.map((tpl) => (
                      <div
                        key={tpl.id}
                        className={`p-2.5 rounded-xl border border-emerald-500/30 flex items-center justify-between gap-2 ${
                          isWhiteBg ? 'bg-emerald-50/60' : 'bg-emerald-500/5'
                        }`}
                      >
                        <div
                          onClick={() => setCustomMessage(tpl.content)}
                          className="cursor-pointer overflow-hidden"
                        >
                          <div className="text-[11px] font-black text-emerald-700 dark:text-emerald-400 truncate">
                            {tpl.title}
                          </div>
                          <div className={`text-[9px] truncate ${textSecondary}`}>{tpl.content}</div>
                        </div>
                        <button
                          onClick={() => handleDeleteCustomTemplate(tpl.id)}
                          className="p-1 text-slate-400 hover:text-rose-500 cursor-pointer shrink-0"
                          title="हटाएं"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* RIGHT: LIVE INTERACTIVE PREVIEW CARD */}
          <div className="lg:col-span-5 space-y-4">
            <div className={`p-4 rounded-2xl border ${cardBg} shadow-sm space-y-3 sticky top-4`}>
              <div className={`flex items-center justify-between pb-2 border-b ${borderDivider}`}>
                <div className="flex items-center gap-2">
                  <Eye className="w-4 h-4 text-emerald-500" />
                  <span className={`text-xs font-black uppercase tracking-wider ${textPrimary}`}>
                    लाइव व्हाट्सएप प्रीव्यू (Live Preview)
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setWaPreviewMode((m) => (m === 'DARK' ? 'LIGHT' : 'DARK'))}
                  className="px-2 py-0.5 rounded-lg text-[10px] font-bold border border-emerald-500/30 text-emerald-500 hover:bg-emerald-500/10 cursor-pointer"
                >
                  {waPreviewMode === 'DARK' ? 'Dark Chat' : 'Light Chat'}
                </button>
              </div>

              {/* SAMPLE MEMBER SELECTOR */}
              <div>
                <label className={`text-[10px] uppercase font-black block mb-1 ${textMuted}`}>
                  प्रीव्यू हेतु सदस्य चुनें:
                </label>
                <select
                  value={sampleUser?.id || ''}
                  onChange={(e) => setSamplePreviewUserId(e.target.value)}
                  className={`w-full px-2.5 py-1.5 rounded-xl text-xs font-bold border outline-none cursor-pointer ${inputClass}`}
                >
                  {filteredUsers.slice(0, 50).map((u) => {
                    const det = getUserDetails(u);
                    return (
                      <option key={u.id} value={u.id}>
                        Seat #{det.seatNumber} - {u.name} ({det.cabin})
                      </option>
                    );
                  })}
                </select>
              </div>

              {/* WHATSAPP CHAT BUBBLE UI */}
              <div className={`p-4 rounded-2xl border shadow-inner space-y-2 relative overflow-hidden ${
                waPreviewMode === 'DARK'
                  ? 'bg-[#0b141a] border-[#202c33]'
                  : 'bg-[#efeae2] border-slate-300'
              }`}>
                <div className={`flex items-center justify-between pb-2 border-b text-xs ${
                  waPreviewMode === 'DARK' ? 'border-white/10 text-white' : 'border-black/10 text-slate-900'
                }`}>
                  <div className="flex items-center gap-2">
                    <div className="w-7 h-7 rounded-full bg-emerald-700 text-white flex items-center justify-center text-[10px] font-bold">
                      {sampleUser?.name?.charAt(0) || 'M'}
                    </div>
                    <div>
                      <div className="font-bold">{sampleUser?.name || 'Member'}</div>
                      <div className="text-[9px] text-emerald-500">ऑनलाइन (Online)</div>
                    </div>
                  </div>
                  <span className="text-[10px] font-mono opacity-75">+91 {String(sampleUser?.phone || '')}</span>
                </div>

                {/* GREEN CHAT MESSAGE BALLOON */}
                <div className={`p-3 rounded-2xl rounded-tr-none text-xs whitespace-pre-wrap leading-relaxed shadow-md border ${
                  waPreviewMode === 'DARK'
                    ? 'bg-[#005c4b] text-white border-[#02735e]'
                    : 'bg-[#d9fdd3] text-slate-900 border-emerald-300'
                }`}>
                  {sampleUser ? formatMessageForUser(customMessage, sampleUser) : 'संदेश लोड हो रहा है...'}
                  <div className={`flex items-center justify-end gap-1 mt-1 text-[9px] ${
                    waPreviewMode === 'DARK' ? 'text-emerald-200' : 'text-slate-600'
                  }`}>
                    <span>10:45 AM</span>
                    <span className="text-cyan-500 font-bold">✓✓</span>
                  </div>
                </div>
              </div>

              {/* PREVIEW QUICK ACTIONS */}
              <div className="space-y-2 pt-2">
                {sampleUser && (
                  <a
                    href={getWhatsAppLink(sampleUser.phone, formatMessageForUser(customMessage, sampleUser))}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full py-2.5 rounded-xl font-black text-xs bg-emerald-600 hover:bg-emerald-700 text-white transition-all shadow-md shadow-emerald-600/30 flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <MessageCircle className="w-4 h-4 fill-current" />
                    <span>इस सदस्य को टेस्ट संदेश भेजें</span>
                  </a>
                )}

                <button
                  onClick={() => setActiveView('DISPATCH_CONSOLE')}
                  className="w-full py-2.5 rounded-xl font-black text-xs bg-gradient-to-r from-teal-600 to-emerald-600 hover:from-teal-700 hover:to-emerald-700 text-white transition-all flex items-center justify-center gap-2 cursor-pointer shadow-md"
                >
                  <Send className="w-4 h-4" />
                  <span>लाइव प्रेषण कंसोल पर जाएं ({selectedUserIds.size} चयनित)</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* VIEW 3: DEDICATED LIVE WHATSAPP DISPATCH CONSOLE (SEQUENCE MODE) */}
      {activeView === 'DISPATCH_CONSOLE' && (
        <div className="space-y-4">
          {/* PROGRESS & QUEUE METRICS */}
          <div className={`p-4 sm:p-5 rounded-2xl border ${cardBg} shadow-sm space-y-3`}>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className={`text-base sm:text-lg font-black tracking-tight flex items-center gap-2 ${textPrimary}`}>
                  <Send className="w-5 h-5 text-emerald-500" />
                  <span>लाइव व्हाट्सएप प्रेषण कंसोल (Live Queue Dispatcher)</span>
                </h2>
                <p className={`text-xs ${textSecondary}`}>
                  चयनित {selectedQueueUsers.length} सदस्यों को एक-एक करके 1-क्लिक में व्हाट्सएप संदेश भेजें
                </p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => setQueueIndex(0)}
                  className={`px-2.5 py-1.5 rounded-xl text-xs font-bold border transition-all flex items-center gap-1 cursor-pointer ${
                    isWhiteBg
                      ? 'border-slate-300 bg-white hover:bg-slate-100 text-slate-800'
                      : 'border-white/10 bg-white/5 hover:bg-white/10 text-slate-300'
                  }`}
                  title="शुरुआत से शुरू करें"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>प्रारंभ से</span>
                </button>
                <button
                  onClick={() => setActiveView('AUDIENCE')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${
                    isWhiteBg
                      ? 'bg-slate-200 hover:bg-slate-300 text-slate-800'
                      : 'bg-white/10 hover:bg-white/15 text-slate-200'
                  }`}
                >
                  सूची बदलें
                </button>
              </div>
            </div>

            {/* PROGRESS BAR */}
            <div className="space-y-1 pt-2">
              <div className="flex items-center justify-between text-xs font-bold">
                <span className={textSecondary}>
                  प्रगति (Progress): {dispatchedUserIds.size} / {selectedQueueUsers.length} भेजे गए
                </span>
                <span className="font-mono text-emerald-600 dark:text-emerald-400 font-black">
                  {selectedQueueUsers.length > 0
                    ? Math.round((dispatchedUserIds.size / selectedQueueUsers.length) * 100)
                    : 0}
                  %
                </span>
              </div>
              <div className={`w-full h-3 rounded-full overflow-hidden ${isWhiteBg ? 'bg-slate-200' : 'bg-white/10'}`}>
                <div
                  className="h-full bg-gradient-to-r from-teal-500 to-emerald-500 transition-all duration-300 rounded-full"
                  style={{
                    width: `${
                      selectedQueueUsers.length > 0
                        ? Math.min(100, Math.round((dispatchedUserIds.size / selectedQueueUsers.length) * 100))
                        : 0
                    }%`,
                  }}
                />
              </div>
            </div>
          </div>

          {/* SPOTLIGHT TARGET MEMBER CARD */}
          {selectedQueueUsers.length === 0 ? (
            <div className={`p-12 text-center rounded-2xl border ${borderDivider} ${cardBg} space-y-3`}>
              <AlertCircle className="w-10 h-10 mx-auto text-amber-500" />
              <div className={`text-base font-bold ${textPrimary}`}>
                प्रेषण कतार (Queue) में कोई सदस्य चयनित नहीं है!
              </div>
              <p className={`text-xs max-w-md mx-auto ${textSecondary}`}>
                कृपया पहले "सदस्य चयन व फ़िल्टर्स" टैब पर जाएं और जिन सदस्यों को संदेश भेजना चाहते हैं उनका चयन करें।
              </p>
              <button
                onClick={() => setActiveView('AUDIENCE')}
                className="px-4 py-2 rounded-xl text-xs font-black bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer shadow-md"
              >
                सदस्य चुनें
              </button>
            </div>
          ) : currentQueueTarget ? (
            (() => {
              const targetDet = getUserDetails(currentQueueTarget);
              const targetMsg = formatMessageForUser(customMessage, currentQueueTarget);
              const targetWaLink = getWhatsAppLink(currentQueueTarget.phone, targetMsg);
              const isTargetDispatched = dispatchedUserIds.has(currentQueueTarget.id);

              return (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                  {/* MAIN SPOTLIGHT ACTIONS */}
                  <div className="lg:col-span-7 space-y-4">
                    <div className={`p-5 rounded-2xl border ${cardBg} shadow-lg space-y-4`}>
                      <div className={`flex items-center justify-between pb-3 border-b ${borderDivider}`}>
                        <span className="text-xs font-black uppercase tracking-wider text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5">
                          <span className="w-2 h-2 rounded-full bg-emerald-500 animate-ping" />
                          वर्तमान कतार सदस्य ({queueIndex + 1} / {selectedQueueUsers.length})
                        </span>
                        {isTargetDispatched && (
                          <span className="px-2 py-0.5 rounded-md text-[10px] font-black bg-teal-500/20 text-teal-600 dark:text-teal-400 border border-teal-500/30">
                            संदेश भेजा जा चुका है ✓
                          </span>
                        )}
                      </div>

                      {/* MEMBER HERO PROFILE */}
                      <div className="flex items-center gap-3.5">
                        <div className="w-14 h-14 rounded-2xl bg-gradient-to-tr from-emerald-600 to-teal-500 flex items-center justify-center text-white text-xl font-black shadow-md">
                          {currentQueueTarget.name?.charAt(0) || 'M'}
                        </div>
                        <div>
                          <div className={`text-lg font-black flex items-center gap-2 ${textPrimary}`}>
                            <span>{currentQueueTarget.name}</span>
                            <span className="px-2 py-0.5 rounded-lg text-xs font-mono font-black bg-emerald-500/20 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30">
                              सीट #{targetDet.seatNumber}
                            </span>
                          </div>
                          <div className="text-xs mt-0.5 flex items-center gap-3">
                            <span className={`flex items-center gap-1 font-mono font-bold ${textSecondary}`}>
                              <Phone className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                              +91 {String(currentQueueTarget.phone || '')}
                            </span>
                            <span className={textMuted}>•</span>
                            <span className={textSecondary}>{targetDet.cabin}</span>
                            <span className={textMuted}>•</span>
                            <span className={textSecondary}>{targetDet.planStr}</span>
                          </div>
                        </div>
                      </div>

                      {/* DETAIL PILLS */}
                      <div className={`grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t ${borderDivider} text-xs`}>
                        <div className={`p-2 rounded-xl border ${subCardBg}`}>
                          <span className={`text-[9px] uppercase font-bold block ${textMuted}`}>वैधता समाप्ति:</span>
                          <span className={`font-mono font-bold ${textPrimary}`}>{targetDet.expiryStr}</span>
                        </div>
                        <div className={`p-2 rounded-xl border ${subCardBg}`}>
                          <span className={`text-[9px] uppercase font-bold block ${textMuted}`}>स्थिति:</span>
                          <span className="font-bold text-emerald-600 dark:text-emerald-400">{targetDet.remainingDaysStr}</span>
                        </div>
                        <div className={`p-2 rounded-xl border ${subCardBg}`}>
                          <span className={`text-[9px] uppercase font-bold block ${textMuted}`}>शिफ्ट:</span>
                          <span className={`font-bold truncate block ${textPrimary}`}>{targetDet.shiftStr}</span>
                        </div>
                        <div className={`p-2 rounded-xl border ${subCardBg}`}>
                          <span className={`text-[9px] uppercase font-bold block ${textMuted}`}>पंजीकरण:</span>
                          <span className={`font-mono font-bold ${textPrimary}`}>{targetDet.regDateStr}</span>
                        </div>
                      </div>

                      {/* BIG SEND BUTTON & NEXT CONTROLS */}
                      <div className="space-y-2 pt-2">
                        <a
                          href={targetWaLink}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={() => {
                            markDispatched(currentQueueTarget.id);
                            if (queueIndex < selectedQueueUsers.length - 1) {
                              setQueueIndex(queueIndex + 1);
                            }
                          }}
                          className="w-full py-4 rounded-2xl font-black text-sm sm:text-base bg-emerald-600 hover:bg-emerald-700 text-white shadow-xl shadow-emerald-600/40 active:scale-[0.98] transition-all flex items-center justify-center gap-2.5 cursor-pointer"
                        >
                          <MessageCircle className="w-5 h-5 fill-current" />
                          <span>व्हाट्सएप पर भेजें और अगला सदस्य लोड करें</span>
                          <ChevronRight className="w-5 h-5" />
                        </a>

                        <div className="grid grid-cols-3 gap-2">
                          <button
                            onClick={() => setQueueIndex(Math.max(0, queueIndex - 1))}
                            disabled={queueIndex === 0}
                            className={`py-2.5 px-3 rounded-xl font-bold text-xs border disabled:opacity-30 disabled:cursor-not-allowed transition-all flex items-center justify-center gap-1 cursor-pointer ${
                              isWhiteBg
                                ? 'border-slate-300 hover:bg-slate-100 text-slate-800 bg-white'
                                : 'border-white/10 hover:bg-white/10 text-slate-300 bg-white/5'
                            }`}
                          >
                            <span>← पिछला</span>
                          </button>

                          <button
                            onClick={() => handleCopyText(targetMsg, currentQueueTarget.name)}
                            className="py-2.5 px-3 rounded-xl font-bold text-xs border border-emerald-500/30 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 transition-all flex items-center justify-center gap-1 cursor-pointer"
                          >
                            {copyFeedback === currentQueueTarget.name ? (
                              <>
                                <Check className="w-3.5 h-3.5 text-emerald-500" />
                                <span>कॉपी हुआ ✓</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3.5 h-3.5" />
                                <span>संदेश कॉपी</span>
                              </>
                            )}
                          </button>

                          <button
                            onClick={() => {
                              if (queueIndex < selectedQueueUsers.length - 1) {
                                setQueueIndex(queueIndex + 1);
                              }
                            }}
                            disabled={queueIndex >= selectedQueueUsers.length - 1}
                            className={`py-2.5 px-3 rounded-xl font-bold text-xs border disabled:opacity-30 disabled:cursor-not-allowed transition-all flex items-center justify-center gap-1 cursor-pointer ${
                              isWhiteBg
                                ? 'border-slate-300 hover:bg-slate-100 text-slate-800 bg-white'
                                : 'border-white/10 hover:bg-white/10 text-slate-300 bg-white/5'
                            }`}
                          >
                            <span>छोड़ें (Skip) →</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* RIGHT: MESSAGE TEXT FOR THIS TARGET & QUEUE LIST */}
                  <div className="lg:col-span-5 space-y-4">
                    {/* PERSONALIZED MESSAGE PREVIEW */}
                    <div className="p-4 rounded-2xl border bg-[#0b141a] border-[#202c33] shadow-md space-y-2">
                      <div className="flex items-center justify-between pb-1 border-b border-white/10 text-xs text-slate-300">
                        <span className="font-bold">{currentQueueTarget.name} हेतु संदेश</span>
                        <span className="font-mono text-[10px] text-emerald-400">Ready</span>
                      </div>
                      <div className="p-3 rounded-xl bg-[#005c4b] text-white text-xs whitespace-pre-wrap leading-relaxed border border-[#02735e]">
                        {targetMsg}
                      </div>
                    </div>

                    {/* UPCOMING QUEUE LIST */}
                    <div className={`p-4 rounded-2xl border ${cardBg} shadow-sm space-y-2`}>
                      <div className={`flex items-center justify-between pb-1.5 border-b ${borderDivider} text-xs`}>
                        <span className={`font-black uppercase tracking-wider ${textPrimary}`}>
                          कतार सूची (Queue Roster)
                        </span>
                        <span className={`text-[10px] ${textMuted}`}>
                          {selectedQueueUsers.length} सदस्य
                        </span>
                      </div>

                      <div className="space-y-1.5 max-h-64 overflow-y-auto pr-1">
                        {selectedQueueUsers.map((u, idx) => {
                          const isCur = idx === queueIndex;
                          const isSent = dispatchedUserIds.has(u.id);
                          const uDet = getUserDetails(u);

                          return (
                            <div
                              key={u.id}
                              onClick={() => setQueueIndex(idx)}
                              className={`p-2 rounded-xl border text-xs flex items-center justify-between cursor-pointer transition-all ${
                                isCur
                                  ? 'bg-emerald-500/20 border-emerald-500 font-black ' + (isWhiteBg ? 'text-emerald-950' : 'text-emerald-300')
                                  : isWhiteBg
                                  ? 'bg-slate-50 border-slate-200 hover:bg-slate-100 text-slate-800'
                                  : 'bg-white/5 border-transparent hover:border-white/10 text-slate-200'
                              }`}
                            >
                              <div className="flex items-center gap-2">
                                <span className={`font-mono text-[10px] w-5 text-right ${textMuted}`}>
                                  #{idx + 1}
                                </span>
                                <div>
                                  <div className="font-bold">{u.name}</div>
                                  <div className={`text-[10px] ${textSecondary}`}>
                                    Seat #{uDet.seatNumber} ({uDet.cabin})
                                  </div>
                                </div>
                              </div>

                              {isSent ? (
                                <span className="px-1.5 py-0.2 rounded text-[9px] font-black bg-teal-500/20 text-teal-600 dark:text-teal-400 border border-teal-500/30">
                                  SENT ✓
                                </span>
                              ) : isCur ? (
                                <span className="px-1.5 py-0.2 rounded text-[9px] font-black bg-emerald-600 text-white">
                                  CURRENT
                                </span>
                              ) : (
                                <span className={`text-[10px] font-mono ${textMuted}`}>
                                  {String(u.phone || '').slice(-4)}
                                </span>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })()
          ) : null}
        </div>
      )}

      {/* SAVE CUSTOM TEMPLATE MODAL */}
      {showSaveTemplateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className={`w-full max-w-md rounded-2xl border p-5 space-y-4 shadow-2xl ${cardBg}`}>
            <div className="flex items-center justify-between">
              <h3 className={`text-sm font-black ${textPrimary}`}>नया कस्टम टेम्पलेट सेव करें</h3>
              <button
                type="button"
                onClick={() => setShowSaveTemplateModal(false)}
                className="p-1 rounded-lg hover:bg-black/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div>
              <label className={`text-[11px] font-bold block mb-1 ${textMuted}`}>
                टेम्पलेट का नाम (Template Title):
              </label>
              <input
                type="text"
                value={newTemplateTitle}
                onChange={(e) => setNewTemplateTitle(e.target.value)}
                className={`w-full px-3 py-2.5 rounded-xl text-xs font-bold border outline-none ${inputClass}`}
                placeholder="उदा. बकाया किश्त संदेश"
              />
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowSaveTemplateModal(false)}
                className={`px-4 py-2 min-h-[40px] rounded-xl text-xs font-bold border cursor-pointer ${
                  isWhiteBg ? 'border-slate-300 text-slate-700' : 'border-white/15 text-slate-300'
                }`}
              >
                रद्द करें
              </button>
              <button
                type="button"
                onClick={handleConfirmSaveTemplate}
                className="px-4 py-2 min-h-[40px] rounded-xl text-xs font-black bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer"
              >
                सेव करें
              </button>
            </div>
          </div>
        </div>
      )}

      {/* RESET DISPATCH TRACKER CONFIRMATION MODAL */}
      {showResetConfirmModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className={`w-full max-w-md rounded-2xl border p-5 space-y-4 shadow-2xl ${cardBg}`}>
            <div className="flex items-center justify-between">
              <h3 className={`text-sm font-black ${textPrimary}`}>प्रेषण इतिहास रीसेट करें?</h3>
              <button
                type="button"
                onClick={() => setShowResetConfirmModal(false)}
                className="p-1 rounded-lg hover:bg-black/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className={`text-xs leading-relaxed ${textSecondary}`}>
              क्या आप {dispatchedUserIds.size} सदस्यों के सहेजे गए "SENT ✓" प्रेषण रिकॉर्ड को साफ़ करना चाहते हैं?
            </p>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowResetConfirmModal(false)}
                className={`px-4 py-2 min-h-[40px] rounded-xl text-xs font-bold border cursor-pointer ${
                  isWhiteBg ? 'border-slate-300 text-slate-700' : 'border-white/15 text-slate-300'
                }`}
              >
                नहीं
              </button>
              <button
                type="button"
                onClick={handleConfirmResetTracker}
                className="px-4 py-2 min-h-[40px] rounded-xl text-xs font-black bg-rose-600 hover:bg-rose-700 text-white cursor-pointer"
              >
                हाँ, रीसेट करें
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default WhatsAppDispatchDashboard;
