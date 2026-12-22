import React, { useMemo, useState, useEffect, useRef } from 'react';
import { 
  Zap, Search, Scan, Camera, X, RefreshCw, CheckCircle, IndianRupee, 
  Calendar, CreditCard, ShieldCheck, UserPlus, Info, Phone, 
  MessageCircle, Smartphone, Banknote, BookOpen, Clock, ChevronRight,
  ArrowLeft, Key, User as UserIcon, Loader2, AlertCircle, FileText, IdCard,
  History, RotateCcw, ShieldAlert, Cpu, Hash, UserCog, ExternalLink, ArrowRight,
  QrCode, Sparkles, LayoutGrid, SlidersHorizontal, Download, Layers, PlusCircle,
  Armchair, Check, AlertTriangle, Filter, CheckCircle2, UserCheck, UserMinus,
  Settings2, Plus, Trash2, Edit3, Percent, CheckSquare, Square,
  ChevronDown, ChevronUp, Sliders, ScrollText, Coins, Eye, ZoomIn, Image as ImageIcon, Diamond
} from 'lucide-react';
import { User, Booking, Seat, Role, ReceiptBook, PaymentMode, BookingType, AppSettings, SeatStatus } from './types';
import { Card, Badge, AppTheme, AlertDialog, DialogType, Button, MembershipHubSkeleton } from './UI';
import { MockDb } from './services/mockDb';
import ReceiptModal from './ReceiptModal';
import ReceiptContent from './ReceiptContent';
import MemberIDCard from './MemberIDCard';
import { safeHtml2Jpg } from './src/utils/pdfExportHelper';
import OfflineQrImg from './src/components/OfflineQrImg';
import { findMemberByIdOrPhone, getHtml5QrcodeClass, startHtml5Camera } from './src/utils/scannerHelper';
import { getStoredWhatsAppTemplates, compileWhatsAppTemplate } from './src/utils/whatsappHelper';
import { useFastSearch, fastMultiMatch, cleanSearchPhone, fastSearchMatch } from './src/hooks/useFastSearch';
import { useIncrementalBatchList } from './src/hooks/useIncrementalBatchList';
import { LoadNextBatchBar } from './src/components/LoadNextBatchBar';
import { useBackHandler } from './src/utils/navigationManager';
import { SearchSuggestionsPopover } from './src/components/SearchSuggestionsPopover';
import { openStudentPhotoLightbox } from './src/components/StudentPhotoLightboxModal';
import { convertGoogleDriveUrlToDirect } from './src/utils/studentPhotoHelper';
import { StudentPhotoUploadBox } from './src/components/StudentPhotoUploadBox';
import { PhotoSkeletonLoader } from './src/components/SkeletonLoader';
import { 
  CustomPlanItem, 
  loadSavedCustomPlans, 
  saveCustomPlansToCache, 
  DEFAULT_MEMBERSHIP_PLANS,
  EVENT_CUSTOM_PLANS_UPDATED 
} from './src/utils/customPlansHelper';

export const StudentPassportThumbnail: React.FC<{
  photoUrl?: string | null;
  name: string;
  theme?: AppTheme;
  className?: string;
  shape?: 'passport' | 'square' | 'circle';
  onClick?: (e: React.MouseEvent) => void;
  showBadge?: boolean;
}> = ({ photoUrl, name, theme = 'STANDARD', className = '', shape = 'passport', onClick, showBadge = false }) => {
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState(false);

  useEffect(() => {
    setLoaded(false);
    setError(false);
  }, [photoUrl]);

  const directUrl = useMemo(() => {
    return photoUrl ? convertGoogleDriveUrlToDirect(photoUrl) : '';
  }, [photoUrl]);

  const aspectClass = 
    shape === 'circle' ? 'rounded-full aspect-square' :
    shape === 'square' ? 'rounded-2xl aspect-square' :
    'rounded-xl aspect-[7/9]';

  if (!directUrl || error) {
    return (
      <div 
        onClick={onClick}
        className={`flex items-center justify-center bg-slate-200/70 dark:bg-slate-800/70 text-slate-400 dark:text-slate-500 shrink-0 ${aspectClass} ${className}`}
      >
        <UserIcon className="w-1/2 h-1/2 opacity-70" />
      </div>
    );
  }

  return (
    <div 
      onClick={onClick}
      className={`relative overflow-hidden shrink-0 ${aspectClass} ${className}`}
    >
      {!loaded && (
        <PhotoSkeletonLoader 
          theme={theme} 
          aspectRatio={shape === 'circle' ? 'circle' : shape === 'square' ? 'square' : 'passport'} 
          className="absolute inset-0 w-full h-full"
          label=""
          showIcon={false}
        />
      )}
      <img
        src={directUrl}
        alt={name}
        loading="lazy"
        onLoad={() => setLoaded(true)}
        onError={() => {
          setError(true);
          setLoaded(true);
        }}
        className={`w-full h-full object-cover select-none transition-opacity duration-300 ${
          loaded ? 'opacity-100' : 'opacity-0'
        }`}
      />
      {loaded && showBadge && (
        <div className="absolute top-1 right-1 px-1.5 py-0.5 rounded bg-black/60 backdrop-blur-xs text-[7px] font-black text-emerald-400 uppercase tracking-widest flex items-center gap-0.5 shadow-xs">
          <CheckCircle2 className="w-2 h-2 text-emerald-400" /> PASSPORT
        </div>
      )}
    </div>
  );
};

export type { CustomPlanItem };

interface MembershipActivationHubProps {
  users: User[];
  bookings: Booking[];
  seats: Seat[];
  receiptBooks: ReceiptBook[];
  theme: AppTheme;
  currentUser: User;
  onRefresh: () => Promise<void>;
  appSettings: AppSettings | null;
  initialMember?: User | null;
  onClearInitial?: () => void;
  autoStartScanner?: boolean;
  onClearAutoScanner?: () => void;
  flexibleBookings?: any[];
}

type HubStep = 'DIRECTORY' | 'PLAN_CONFIG' | 'DOSSIER_PREVIEW' | 'SYNC_COMPLETE';
type RegistryTab = 'AWAITING' | 'ACTIVE';

export const sortSeatsSequence = (seatsList: Seat[]): Seat[] => {
  return [...seatsList].sort((a, b) => {
    const cabinA = String(a.cabinId || '').trim();
    const cabinB = String(b.cabinId || '').trim();
    
    // Normalize cabin prefix (e.g. "Cabin A" vs "A", "Cabin-B" vs "B")
    const cleanCabinA = cabinA.toUpperCase().replace(/^CABIN[- _]*/i, '');
    const cleanCabinB = cabinB.toUpperCase().replace(/^CABIN[- _]*/i, '');
    
    if (cleanCabinA !== cleanCabinB) {
      return cleanCabinA.localeCompare(cleanCabinB, undefined, { numeric: true, sensitivity: 'base' });
    }

    const parseSeatNo = (seatStr: string) => {
      const s = String(seatStr || '').trim();
      const match = s.match(/^([A-Za-z_-]*)\s*(\d+)(.*)$/);
      if (match) {
        return {
          prefix: match[1].toUpperCase(),
          num: parseInt(match[2], 10),
          suffix: match[3].toUpperCase()
        };
      }
      const numOnly = parseInt(s.replace(/\D/g, ''), 10);
      return {
        prefix: s.replace(/\d+/g, '').toUpperCase(),
        num: isNaN(numOnly) ? 0 : numOnly,
        suffix: ''
      };
    };

    const pA = parseSeatNo(a.seatNumber);
    const pB = parseSeatNo(b.seatNumber);

    if (pA.prefix !== pB.prefix) {
      return pA.prefix.localeCompare(pB.prefix, undefined, { numeric: true, sensitivity: 'base' });
    }
    if (pA.num !== pB.num) {
      return pA.num - pB.num;
    }
    if (pA.suffix !== pB.suffix) {
      return pA.suffix.localeCompare(pB.suffix, undefined, { numeric: true, sensitivity: 'base' });
    }

    return a.seatNumber.localeCompare(b.seatNumber, undefined, { numeric: true, sensitivity: 'base' });
  });
};

export const formatDayDateMonthYear = (dateStr: string): string => {
  if (!dateStr) return '';
  try {
    const parts = dateStr.split('-');
    if (parts.length === 3) {
      const year = parseInt(parts[0], 10);
      const monthIndex = parseInt(parts[1], 10) - 1;
      const day = parseInt(parts[2], 10);
      const d = new Date(year, monthIndex, day);
      const dayName = d.toLocaleDateString('en-US', { weekday: 'long' });
      const dateNum = String(day).padStart(2, '0');
      const monthName = d.toLocaleDateString('en-US', { month: 'long' });
      return `${dayName}, ${dateNum} ${monthName} ${year}`;
    }
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return dateStr;
    const dayName = d.toLocaleDateString('en-US', { weekday: 'long' });
    const dateNum = String(d.getDate()).padStart(2, '0');
    const monthName = d.toLocaleDateString('en-US', { month: 'long' });
    const year = d.getFullYear();
    return `${dayName}, ${dateNum} ${monthName} ${year}`;
  } catch {
    return dateStr;
  }
};

export const formatDayDateTime = (dtStr: string): string => {
  if (!dtStr) return '';
  try {
    const d = new Date(dtStr);
    if (isNaN(d.getTime())) return dtStr;
    const dayName = d.toLocaleDateString('en-US', { weekday: 'long' });
    const dateNum = String(d.getDate()).padStart(2, '0');
    const monthName = d.toLocaleDateString('en-US', { month: 'long' });
    const year = d.getFullYear();
    const time = d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true });
    return `${dayName}, ${dateNum} ${monthName} ${year} • ${time}`;
  } catch {
    return dtStr;
  }
};

export const getDayDifferenceFromToday = (targetDateStr: string | null | undefined): { diffDays: number; status: 'EXPIRED' | 'TODAY' | 'ACTIVE'; labelHindi: string; labelEng: string } | null => {
  if (!targetDateStr) return null;
  try {
    const todayStr = MockDb.getISTDate().split('T')[0];
    const today = new Date(`${todayStr}T00:00:00`);
    const cleanTarget = targetDateStr.includes('T') ? targetDateStr.split('T')[0] : targetDateStr;
    const target = new Date(`${cleanTarget}T00:00:00`);
    if (isNaN(target.getTime())) return null;

    const diffMs = today.getTime() - target.getTime();
    const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));

    if (diffDays > 0) {
      return {
        diffDays,
        status: 'EXPIRED',
        labelHindi: `${diffDays} दिन बाद फीस भर रहे हैं (${diffDays} दिन देरी)`,
        labelEng: `${diffDays} days late / overdue`
      };
    } else if (diffDays === 0) {
      return {
        diffDays: 0,
        status: 'TODAY',
        labelHindi: 'आज ही प्लान समाप्त हुआ है (0 दिन अंतर)',
        labelEng: 'Due today'
      };
    } else {
      const absDays = Math.abs(diffDays);
      return {
        diffDays,
        status: 'ACTIVE',
        labelHindi: `प्लान अभी Active है (${absDays} दिन बाकी)`,
        labelEng: `${absDays} days remaining`
      };
    }
  } catch {
    return null;
  }
};

export const InfoTip: React.FC<{ text: string }> = ({ text }) => {
  const [isOpen, setIsOpen] = useState(false);
  return (
    <span className="relative inline-flex items-center ml-1.5 align-middle z-30">
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setIsOpen(prev => !prev);
        }}
        onMouseEnter={() => setIsOpen(true)}
        onMouseLeave={() => setIsOpen(false)}
        className="text-slate-400 hover:text-brand-500 dark:hover:text-brand-400 p-0.5 rounded-full hover:bg-black/5 dark:hover:bg-white/10 transition-colors cursor-pointer focus:outline-none"
        aria-label="Info"
        title={text}
      >
        <Info className="w-3.5 h-3.5" />
      </button>
      {isOpen && (
        <span
          role="tooltip"
          className="absolute bottom-full left-1/2 -translate-x-1/2 mb-1.5 w-56 sm:w-64 p-2.5 rounded-xl bg-slate-900/95 dark:bg-neutral-950/95 text-slate-100 text-[11px] font-medium leading-relaxed shadow-xl border border-slate-700/60 dark:border-neutral-800 pointer-events-none backdrop-blur-md animate-in fade-in zoom-in-95 duration-150 text-left normal-case tracking-normal z-50 whitespace-normal"
        >
          {text}
        </span>
      )}
    </span>
  );
};

const MembershipActivationHub: React.FC<MembershipActivationHubProps> = ({ 
  users, bookings, seats, receiptBooks, theme, currentUser, onRefresh, appSettings, initialMember, onClearInitial, autoStartScanner, onClearAutoScanner, flexibleBookings
}) => {
  const {
    inputValue: searchTerm,
    debouncedQuery: debouncedSearch,
    isSearching: isSearchLoading,
    setInputValue: setSearchTerm,
    clearSearch,
    setDirectValue: setDirectSearch
  } = useFastSearch('');
  const [showSearchSuggestions, setShowSearchSuggestions] = useState(false);
  const memberListContainerRef = useRef<HTMLDivElement>(null);
  const [activeTab, setActiveTab] = useState<RegistryTab>(() => {
    try {
      const saved = localStorage.getItem('s100_activation_hub_subtab_v1');
      if (saved === 'AWAITING' || saved === 'ACTIVE') return saved;
    } catch {}
    return 'AWAITING';
  });
  const [hubCardStyle, setHubCardStyle] = useState<'STANDARD' | 'BIG_PORTRAIT' | 'SPLIT_PASS'>(() => {
    try {
      const saved = localStorage.getItem('s100_activation_hub_card_style_v1');
      if (saved === 'STANDARD' || saved === 'BIG_PORTRAIT' || saved === 'SPLIT_PASS') return saved;
    } catch {}
    return 'BIG_PORTRAIT';
  });

  useEffect(() => {
    try { localStorage.setItem('s100_activation_hub_subtab_v1', activeTab); } catch {}
  }, [activeTab]);

  useEffect(() => {
    try { localStorage.setItem('s100_activation_hub_card_style_v1', hubCardStyle); } catch {}
  }, [hubCardStyle]);

  const [currentStep, setCurrentStep] = useState<HubStep>(() => initialMember ? 'PLAN_CONFIG' : 'DIRECTORY');
  const [selectedMember, setSelectedMember] = useState<User | null>(() => initialMember || null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isScannerOpen, setIsScannerOpen] = useState(false);
  const [isCameraLoading, setIsCameraLoading] = useState(false);
  const [isExtensionMode, setIsExtensionMode] = useState(false);

  // Photo Upload & Update Modal State for Activation Hub
  const [isPhotoModalOpen, setIsPhotoModalOpen] = useState(false);
  const [isSavingPhoto, setIsSavingPhoto] = useState(false);
  const [photoSaveFeedback, setPhotoSaveFeedback] = useState<string | null>(null);

  const handleUpdateMemberPhoto = async (newPhotoUrl: string, driveFileId?: string, driveUrl?: string) => {
    if (!selectedMember) return;
    setIsSavingPhoto(true);
    try {
      await MockDb.updateUser(
        selectedMember.id,
        {
          photoUrl: newPhotoUrl,
          drivePhotoId: driveFileId || selectedMember.drivePhotoId,
          drivePhotoUrl: driveUrl || selectedMember.drivePhotoUrl,
          photoUpdatedAt: MockDb.getISTDate(),
          photoEditLocked: true // Automatically lock photo once uploaded
        },
        currentUser.name || 'ADMIN',
        'Photo updated from Membership Activation Hub'
      );
      
      setSelectedMember(prev => prev ? {
        ...prev,
        photoUrl: newPhotoUrl,
        drivePhotoId: driveFileId || prev.drivePhotoId,
        drivePhotoUrl: driveUrl || prev.drivePhotoUrl,
        photoEditLocked: true
      } : null);


      setPhotoSaveFeedback('✅ छात्र की फोटो सफलतापूर्वक अपडेट हो गई!');
      setTimeout(() => setPhotoSaveFeedback(null), 3000);
      
      if (onRefresh) {
        await onRefresh();
      }
    } catch (err) {
      console.error('Error saving member photo from activation hub:', err);
      setPhotoSaveFeedback('⚠️ फोटो सेव करने में त्रुटि आई, कृपया पुनः प्रयास करें');
      setTimeout(() => setPhotoSaveFeedback(null), 3500);
    } finally {
      setIsSavingPhoto(false);
    }
  };

  // Instant 0ms opening (pre-cached in RAM)
  const [isMounting] = useState(false);
  const [previousPlan, setPreviousPlan] = useState<Booking | null>(null);
  const [lastCreatedBooking, setLastCreatedBooking] = useState<Booking | null>(null);
  const [bgSyncStatus, setBgSyncStatus] = useState<'IDLE' | 'SYNCING' | 'SUCCESS' | 'ERROR'>('IDLE');
  const [bgSyncMessage, setBgSyncMessage] = useState<string>('');
  const [bgSyncMemberName, setBgSyncMemberName] = useState<string>('');
  const [isReceiptModalOpen, setIsReceiptModalOpen] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [cabinFilter, setCabinFilter] = useState<string>('');
  const [seatSearch, setSeatSearch] = useState<string>('');
  const [seatOnlyFreeFilter, setSeatOnlyFreeFilter] = useState<boolean>(false);

  const scannerRef = useRef<any>(null);
  const scannerContainerId = "omni-activation-scanner";

  const [activationData, setActivationData] = useState({
    membershipClass: 'PERMANENT' as 'PERMANENT' | 'TEMPORARY',
    duration: 1, 
    startDate: MockDb.getISTDate().split('T')[0],
    endDate: '',
    paymentMode: 'CASH' as PaymentMode,
    cashPart: 0,
    onlinePart: 0,
    receiptBookId: (receiptBooks || []).find(rb => rb.status === 'OPEN' && rb.type !== 'EXTENSION')?.id || 'rb-main-2025',
    receiptSerial: '',
    basePrice: 0,
    totalValue: 0,
    seatId: '',
    isCustomMode: false,
    isCustomEndDate: false,
    customTimestamp: MockDb.getISTDate().split('T')[0] + 'T' + MockDb.getISTDate().split('T')[1].substring(0, 5),
    // Fee Installment System (किश्त सुविधा)
    hasInstallments: false,
    installmentDueDate: '',
    installmentNotes: ''
  });

  // Start Date Intelligence & Renewal Notification Popup State (प्रारंभ तिथि व रिन्यूअल अलर्ट पॉपअप)
  const [startDatePromptData, setStartDatePromptData] = useState<{
    isOpen: boolean;
    member: User | null;
    previousPlan: Booking | null;
    calculatedStartDate: string;
    selectedStartDate: string;
    lateDays: number;
    isOverdue: boolean;
    isOlderThan2Months: boolean;
    previousExpiryStr: string;
    isEditingDate: boolean;
  }>({
    isOpen: false,
    member: null,
    previousPlan: null,
    calculatedStartDate: MockDb.getISTDate().split('T')[0],
    selectedStartDate: MockDb.getISTDate().split('T')[0],
    lateDays: 0,
    isOverdue: false,
    isOlderThan2Months: false,
    previousExpiryStr: '',
    isEditingDate: false
  });

  // Vacate Occupant Confirmation Dialog state (सीट से हटाने का कन्फर्मेशन डायलॉग)
  const [vacateConfirmModal, setVacateConfirmModal] = useState<{
    isOpen: boolean;
    seat: Seat | null;
    occupant: User | null;
    occupantName: string;
    occupantPhone?: string;
    occupantBooking?: Booking | null;
    isProcessing: boolean;
  }>({
    isOpen: false,
    seat: null,
    occupant: null,
    occupantName: '',
    occupantPhone: '',
    occupantBooking: null,
    isProcessing: false
  });

  const [facilities, setFacilities] = useState({
    wifi: true,
    ac: true,
    locker: false,
    cabinPriority: false
  });

  // Simple Form Mode (सरल फॉर्म) persisted in localStorage + optional advanced timestamp disclosure
  const [isSimpleView, setIsSimpleView] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('s100_activation_simple_view_v1');
      if (saved !== null) return saved === 'true';
    } catch {}
    return true;
  });
  const [showSimpleTimestamp, setShowSimpleTimestamp] = useState(false);

  const handleToggleSimpleView = () => {
    setIsSimpleView(prev => {
      const next = !prev;
      try {
        localStorage.setItem('s100_activation_simple_view_v1', String(next));
      } catch {}
      return next;
    });
  };

  // Optional Direct Quick Renew / Instant Form Modal (sequential flow: Type -> Months -> Editable Start Date -> Editable Receipt -> Searchable Seat Select -> Amount Summary)
  const [quickRenewModal, setQuickRenewModal] = useState<{
    isOpen: boolean;
    member: User | null;
    previousPlan: Booking | null;
    membershipClass: 'PERMANENT' | 'TEMPORARY';
    duration: number;
    startDate: string;
    isEditingStartDate: boolean;
    receiptBookId: string;
    receiptSerial: string;
    isEditingReceipt: boolean;
    paymentMode: PaymentMode;
    keepPrevSeat: boolean;
    seatCandidateId: string;
    seatCandidateNumber: string;
    seatIsSafe: boolean;
    seatConflictReason: string;
    selectedSeatId: string;
    selectedSeatNumber: string;
    seatSearchQuery: string;
    customAmount: number | null;
    isEditingAmount: boolean;
    prevEndDateStr: string;
    diffDays: number;
  }>({
    isOpen: false,
    member: null,
    previousPlan: null,
    membershipClass: 'PERMANENT',
    duration: 1,
    startDate: '',
    isEditingStartDate: false,
    receiptBookId: '',
    receiptSerial: '',
    isEditingReceipt: false,
    paymentMode: 'CASH',
    keepPrevSeat: true,
    seatCandidateId: '',
    seatCandidateNumber: '',
    seatIsSafe: false,
    seatConflictReason: '',
    selectedSeatId: '',
    selectedSeatNumber: '',
    seatSearchQuery: '',
    customAmount: null,
    isEditingAmount: false,
    prevEndDateStr: '',
    diffDays: 0
  });

  const [dialogConfig, setDialogConfig] = useState<{ isOpen: boolean, type: DialogType, title: string, message: string }>({
    isOpen: false, type: 'INFO', title: '', message: ''
  });

  const [activeSection, setActiveSection] = useState<number>(1);

  // Saved Form Style Mode: 'DIAMOND' (Full-Width Crystal Shine), 'CLASSIC' (Split View), 'COMPACT' (Fast Express), 'WIZARD' (5-Step)
  const [formLayoutMode, setFormLayoutMode] = useState<'DIAMOND' | 'CLASSIC' | 'COMPACT' | 'WIZARD'>(() => {
    try {
      const saved = localStorage.getItem('s100_membership_form_layout');
      if (saved === 'DIAMOND' || saved === 'CLASSIC' || saved === 'COMPACT' || saved === 'WIZARD') return saved;
    } catch (e) {}
    return 'DIAMOND';
  });

  // Optional Diamond Shine Effect toggle (saved in localStorage so user can disable shine anytime)
  const [diamondShineEnabled, setDiamondShineEnabled] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('s100_membership_diamond_shine_v1');
      if (saved !== null) return saved === 'true';
    } catch (e) {}
    return true;
  });

  const handleSetFormLayoutMode = (mode: 'DIAMOND' | 'CLASSIC' | 'COMPACT' | 'WIZARD') => {
    setFormLayoutMode(mode);
    try {
      localStorage.setItem('s100_membership_form_layout', mode);
    } catch (e) {}
  };

  const handleToggleDiamondShine = () => {
    setDiamondShineEnabled(prev => {
      const next = !prev;
      try {
        localStorage.setItem('s100_membership_diamond_shine_v1', String(next));
      } catch (e) {}
      return next;
    });
  };

  const isSinglePageMode = formLayoutMode !== 'WIZARD';
  const isDiamondMode = formLayoutMode === 'DIAMOND';
  const isCompactMode = formLayoutMode === 'COMPACT';

  // Active step when in WIZARD mode: 1 (Class & Dates), 2 (Plan & Rates), 3 (Seat Node Slot), 4 (Payment & Receipt), 5 (Review & Confirm)
  const [wizardStep, setWizardStep] = useState<number>(1);

  // Local Cache Draft Persistence
  const ACTIVATION_DRAFT_KEY = 'super100_activation_form_draft';
  const [draftRestoredNotice, setDraftRestoredNotice] = useState<boolean>(false);
  const wasInitialMemberTriggeredRef = useRef<boolean>(Boolean(initialMember));
  const hasRestoredInitialDraftRef = useRef<boolean>(Boolean(initialMember));

  // Restore draft from local cache on mount ONLY if no initialMember was passed
  useEffect(() => {
    if (initialMember || wasInitialMemberTriggeredRef.current || hasRestoredInitialDraftRef.current) return;
    if (!users || users.length === 0) return;
    hasRestoredInitialDraftRef.current = true;
    try {
      const rawDraft = localStorage.getItem(ACTIVATION_DRAFT_KEY);
      if (rawDraft) {
        const parsed = JSON.parse(rawDraft);
        if (parsed && parsed.selectedMemberId) {
          const matchedUser = (users || []).find(u => u.id === parsed.selectedMemberId);
          if (matchedUser) {
            setSelectedMember(matchedUser);
            if (parsed.activationData) {
              setActivationData(prev => ({ ...prev, ...parsed.activationData }));
            }
            if (parsed.facilities) {
              setFacilities(parsed.facilities);
            }
            if (parsed.activeSection) setActiveSection(parsed.activeSection);
            if (parsed.wizardStep) setWizardStep(parsed.wizardStep);
            setCurrentStep('PLAN_CONFIG');
            setDraftRestoredNotice(true);
            setTimeout(() => setDraftRestoredNotice(false), 5000);
          }
        }
      }
    } catch (e) {
      console.warn("Failed to restore activation draft from local cache:", e);
    }
  }, [initialMember, users]);

  // Persist draft to local cache on form modifications
  useEffect(() => {
    if (!selectedMember || currentStep === 'DIRECTORY' || currentStep === 'SYNC_COMPLETE') {
      return;
    }
    const timer = setTimeout(() => {
      try {
        const draft = {
          selectedMemberId: selectedMember.id,
          activationData,
          facilities,
          activeSection,
          wizardStep,
          updatedAt: new Date().toISOString()
        };
        localStorage.setItem(ACTIVATION_DRAFT_KEY, JSON.stringify(draft));
      } catch (e) {}
    }, 250);
    return () => clearTimeout(timer);
  }, [selectedMember, activationData, facilities, activeSection, wizardStep, currentStep]);

  const clearActivationDraft = () => {
    try {
      localStorage.removeItem(ACTIVATION_DRAFT_KEY);
    } catch (e) {}
    setDraftRestoredNotice(false);
  };

  // Seat matrix collapse for Temporary members (minimized by default)
  const [isTempSeatMatrixOpen, setIsTempSeatMatrixOpen] = useState(false);

  // Custom Plan Config & Presets state with persistent local cache
  const DEFAULT_CUSTOM_PLANS: CustomPlanItem[] = DEFAULT_MEMBERSHIP_PLANS;

  const [customPlans, setCustomPlans] = useState<CustomPlanItem[]>(() => {
    return loadSavedCustomPlans();
  });

  const [isPlanConfigModalOpen, setIsPlanConfigModalOpen] = useState(false);
  const [showDirectCustomInputs, setShowDirectCustomInputs] = useState(false);
  const [newCustomPlanMonth, setNewCustomPlanMonth] = useState<number>(5);
  const [newCustomPlanPermRate, setNewCustomPlanPermRate] = useState<number>(1900);
  const [newCustomPlanTempRate, setNewCustomPlanTempRate] = useState<number>(1180);
  const [newCustomPlanTag, setNewCustomPlanTag] = useState<string>('');
  const [planActionFeedback, setPlanActionFeedback] = useState<string | null>(null);

  useEffect(() => {
    const handlePlansUpdate = () => {
      setCustomPlans(loadSavedCustomPlans());
    };
    window.addEventListener(EVENT_CUSTOM_PLANS_UPDATED, handlePlansUpdate);
    window.addEventListener('storage', handlePlansUpdate);
    return () => {
      window.removeEventListener(EVENT_CUSTOM_PLANS_UPDATED, handlePlansUpdate);
      window.removeEventListener('storage', handlePlansUpdate);
    };
  }, []);

  // Stepper flow refs
  const sectionClassificationRef = useRef<HTMLDivElement>(null);
  const sectionDurationRef = useRef<HTMLDivElement>(null);
  const sectionSeatRef = useRef<HTMLDivElement>(null);
  const sectionActivationRef = useRef<HTMLDivElement>(null);
  const sectionCreditRef = useRef<HTMLDivElement>(null);
  const sectionLedgerRef = useRef<HTMLDivElement>(null);

  // Specific input refs
  const customDurationInputRef = useRef<HTMLInputElement>(null);
  const customAmountInputRef = useRef<HTMLInputElement>(null);
  const startActivationDateInputRef = useRef<HTMLInputElement>(null);
  const startDatePickerRef = useRef<HTMLInputElement>(null);
  const endDatePickerRef = useRef<HTMLInputElement>(null);
  const timestampPickerRef = useRef<HTMLInputElement>(null);
  const receiptSerialInputRef = useRef<HTMLInputElement>(null);

  const isLuxury = theme === 'LUXURY';
  const isRoyal = theme === 'ROYAL';
  const isDark = theme === 'DARK' || isLuxury || isRoyal;

  const labelClass = isLuxury 
    ? "text-[10px] font-black uppercase tracking-widest text-amber-300 mb-2 block px-1" 
    : isRoyal 
      ? "text-[10px] font-black uppercase tracking-widest text-indigo-300 mb-2 block px-1" 
      : "text-[10px] font-black uppercase tracking-widest text-slate-800 dark:text-slate-100 mb-2 block px-1";

  const inputClass = `w-full px-5 py-3.5 rounded-2xl border text-sm font-bold outline-none transition-all ${
    isLuxury 
      ? 'bg-neutral-900 border-neutral-700 text-neutral-100 placeholder:text-neutral-500 focus:border-amber-400 focus:bg-neutral-850' 
      : isRoyal 
        ? 'bg-slate-900 border-slate-700 text-slate-100 placeholder:text-slate-400 focus:border-indigo-400 focus:bg-slate-850' 
        : 'bg-white dark:bg-neutral-900 border-slate-300 dark:border-neutral-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-neutral-500 focus:border-brand-500 dark:focus:border-brand-400 focus:ring-2 focus:ring-brand-500/20'
  }`;

  const openBooks = useMemo<ReceiptBook[]>(() => {
    const validOpen = (receiptBooks || []).filter(rb => rb.status === 'OPEN' && rb.type !== 'EXTENSION');
    if (validOpen.length > 0) return validOpen;
    return [
      {
        id: 'rb-main-2025',
        name: 'General Admission & Renewal Ledger (Book #1)',
        financialYear: '2025-2026',
        serialStart: 1001,
        serialEnd: 5000,
        currentSerial: 1006,
        status: 'OPEN',
        openedDate: '2025-01-01T00:00:00.000Z',
        openedBy: 'u-owner-1'
      }
    ];
  }, [receiptBooks]);

  // Ensure Target Ledger Book is always default-selected and never empty
  useEffect(() => {
    if (openBooks.length > 0) {
      const hasValidSelection = openBooks.some(rb => rb.id === activationData.receiptBookId);
      if (!activationData.receiptBookId || !hasValidSelection) {
        setActivationData(prev => ({
          ...prev,
          receiptBookId: openBooks[0].id
        }));
      }
    }
  }, [openBooks, activationData.receiptBookId]);

  const lastSerial = useMemo(() => {
    // 1. Identify active logged-in Admin/Manager
    const managerId = (currentUser.id || '').trim().toLowerCase();
    const managerName = (currentUser.name || '').trim().toLowerCase();
    const managerUsername = (((currentUser as any).username) || '').trim().toLowerCase();
    const managerStorageKey = `super100_last_receipt_${currentUser.id}`;
    const localCachedReceipt = typeof window !== 'undefined' ? localStorage.getItem(managerStorageKey) : null;

    // 2. Filter all valid bookings with non-empty receipts
    const validBookings = (bookings || []).filter(b => {
      if (!b.receiptNo || String(b.receiptNo).trim() === '' || b.status === 'REJECTED') return false;
      return true;
    });

    // Helper: test if booking belongs to THIS specific logged-in Admin
    const isThisAdminBooking = (b: Booking) => {
      const appBy = (b.approvedBy || '').trim().toLowerCase();
      const bkBy = ((b as any).bookedBy || '').trim().toLowerCase();
      const creator = ((b as any).creatorId || '').trim().toLowerCase();
      return (
        appBy === managerId ||
        (managerName && appBy === managerName) ||
        (managerUsername && appBy === managerUsername) ||
        bkBy === managerId ||
        creator === managerId
      );
    };

    // 3. PRIORITY A: If a receipt book is selected, check THIS ADMIN's last entry in THIS book
    if (activationData.receiptBookId) {
      const adminBookingsInBook = validBookings
        .filter(b => b.receiptBookId === activationData.receiptBookId && isThisAdminBooking(b))
        .sort((a, b) => new Date(b.timestamp || b.startDate || 0).getTime() - new Date(a.timestamp || a.startDate || 0).getTime());
      
      if (adminBookingsInBook.length > 0 && adminBookingsInBook[0].receiptNo) {
        return String(adminBookingsInBook[0].receiptNo).trim();
      }
    }

    // 4. PRIORITY B: Check THIS ADMIN's last entry across ALL receipt books (by newest timestamp)
    const adminAllBookings = validBookings
      .filter(isThisAdminBooking)
      .sort((a, b) => {
        const timeA = new Date(a.timestamp || a.startDate || 0).getTime();
        const timeB = new Date(b.timestamp || b.startDate || 0).getTime();
        return timeB - timeA;
      });

    if (adminAllBookings.length > 0 && adminAllBookings[0].receiptNo) {
      return String(adminAllBookings[0].receiptNo).trim();
    }

    // 5. PRIORITY C: Check THIS ADMIN's dedicated localStorage cache
    if (localCachedReceipt && localCachedReceipt.trim() !== '') {
      return localCachedReceipt.trim();
    }

    // 6. PRIORITY D: If this Admin has no entries yet, check the selected receipt book's starting range or entries
    if (activationData.receiptBookId) {
      const anyInBook = validBookings
        .filter(b => b.receiptBookId === activationData.receiptBookId)
        .sort((a, b) => new Date(b.timestamp || b.startDate || 0).getTime() - new Date(a.timestamp || a.startDate || 0).getTime());
      if (anyInBook.length > 0 && anyInBook[0].receiptNo) {
        return String(anyInBook[0].receiptNo).trim();
      }

      const selectedBook = receiptBooks.find(b => b.id === activationData.receiptBookId);
      if (selectedBook) {
        const match = selectedBook.name.match(/(\d+)\s*[-to\s]+\s*(\d+)/);
        if (match) {
          return String(parseInt(match[1], 10) - 1);
        }
      }
    }

    // 7. PRIORITY E: Global highest receipt number fallback
    if (validBookings.length > 0) {
      const sortedByTime = [...validBookings].sort((a, b) => {
        const timeA = new Date(a.timestamp || a.startDate || 0).getTime();
        const timeB = new Date(b.timestamp || b.startDate || 0).getTime();
        return timeB - timeA;
      });
      if (sortedByTime[0]?.receiptNo) {
        return String(sortedByTime[0].receiptNo).trim();
      }
      const nums = validBookings
        .map(b => parseInt(String(b.receiptNo).replace(/\D/g, ''), 10))
        .filter(n => !isNaN(n) && n > 0);
      if (nums.length > 0) {
        return String(Math.max(...nums));
      }
    }

    return "304";
  }, [bookings, activationData.receiptBookId, receiptBooks, currentUser]);


  const nextSerials = useMemo(() => {
    if (!lastSerial) {
      return ["305", "306", "307", "308"];
    }
    const regex = /(\d+)(?!.*\d)/;
    const match = lastSerial.match(regex);
    if (!match) {
      return [
        lastSerial + "1",
        lastSerial + "2",
        lastSerial + "3",
        lastSerial + "4"
      ];
    }
    const numStr = match[1];
    const index = match.index!;
    const prefix = lastSerial.substring(0, index);
    const suffix = lastSerial.substring(index + numStr.length);
    const num = parseInt(numStr, 10);

    const suggestions: string[] = [];
    let currentCandidate = num + 1;

    // Find next 4 completely unused receipt serials in sequential order
    while (suggestions.length < 4 && currentCandidate < num + 1000) {
      const candidateStr = prefix + String(currentCandidate).padStart(numStr.length, '0') + suffix;
      const isAlreadyUsed = (bookings || []).some(b => 
        b.receiptNo !== undefined && 
        b.receiptNo !== null && 
        String(b.receiptNo).trim().toLowerCase() === candidateStr.toLowerCase() &&
        b.status !== 'REJECTED'
      );

      if (!isAlreadyUsed) {
        suggestions.push(candidateStr);
      }
      currentCandidate++;
    }

    while (suggestions.length < 4) {
      suggestions.push(prefix + String(num + suggestions.length + 1).padStart(numStr.length, '0') + suffix);
    }

    return suggestions;
  }, [lastSerial, bookings]);

  // Persist custom plans to localStorage and dispatch update events
  const saveCustomPlans = (plans: CustomPlanItem[]) => {
    const saved = saveCustomPlansToCache(plans);
    setCustomPlans(saved);
    // Auto-update currently selected plan rate in active form
    const activeMatchedPlan = saved.find(p => p.months === activationData.duration);
    if (activeMatchedPlan && !activationData.isCustomMode) {
      const newRate = activationData.membershipClass === 'PERMANENT' ? activeMatchedPlan.permAmount : activeMatchedPlan.tempAmount;
      let addon = 0;
      if (facilities.locker) addon += 100 * activationData.duration;
      if (facilities.cabinPriority) addon += 200 * activationData.duration;
      const total = newRate + addon;
      setActivationData(prev => ({
        ...prev,
        basePrice: newRate,
        totalValue: total,
        cashPart: prev.paymentMode === 'CASH' ? total : (prev.paymentMode === 'ONLINE' ? 0 : prev.cashPart),
        onlinePart: prev.paymentMode === 'ONLINE' ? total : (prev.paymentMode === 'CASH' ? 0 : prev.onlinePart),
      }));
    }
  };

  const handleTogglePlanShown = (id: string) => {
    const updated = customPlans.map(p => p.id === id ? { ...p, isShown: !p.isShown } : p);
    saveCustomPlans(updated);
  };

  const handleUpdatePlan = (id: string, updates: Partial<CustomPlanItem>) => {
    const updated = customPlans.map(p => p.id === id ? { ...p, ...updates } : p);
    saveCustomPlans(updated);
  };

  const handleAddNewCustomPlan = () => {
    if (!newCustomPlanMonth || newCustomPlanMonth < 1) return;
    const existingIndex = customPlans.findIndex(p => p.months === Number(newCustomPlanMonth));
    if (existingIndex >= 0) {
      const updated = [...customPlans];
      updated[existingIndex] = {
        ...updated[existingIndex],
        permAmount: Number(newCustomPlanPermRate) || 0,
        tempAmount: Number(newCustomPlanTempRate) || 0,
        tag: newCustomPlanTag.trim() || undefined,
        isShown: true
      };
      saveCustomPlans(updated);
      setPlanActionFeedback(`Updated ${newCustomPlanMonth}M Plan in active presets`);
    } else {
      const newPlan: CustomPlanItem = {
        id: `cp-${Date.now()}`,
        months: Number(newCustomPlanMonth),
        permAmount: Number(newCustomPlanPermRate) || 0,
        tempAmount: Number(newCustomPlanTempRate) || 0,
        isShown: true,
        tag: newCustomPlanTag.trim() || undefined
      };
      const updated = [...customPlans, newPlan].sort((a, b) => a.months - b.months);
      saveCustomPlans(updated);
      setPlanActionFeedback(`Added ${newCustomPlanMonth}M Plan to presets`);
    }
    setNewCustomPlanTag('');
    setTimeout(() => setPlanActionFeedback(null), 3500);
  };

  const handleDeleteCustomPlan = (id: string) => {
    const updated = customPlans.filter(p => p.id !== id);
    saveCustomPlans(updated);
  };

  const handleResetPlansToDefault = () => {
    saveCustomPlans(DEFAULT_CUSTOM_PLANS);
    setPlanActionFeedback('Reset plans & rates to default settings');
    setTimeout(() => setPlanActionFeedback(null), 3000);
  };

  const handleToggleClass = (newClass: 'PERMANENT' | 'TEMPORARY') => {
    const matchedPlan = customPlans.find(p => p.months === activationData.duration);
    const newRate = matchedPlan 
      ? (newClass === 'PERMANENT' ? matchedPlan.permAmount : matchedPlan.tempAmount)
      : (newClass === 'PERMANENT' ? (appSettings?.permanentpricep || 400) * activationData.duration : (appSettings?.temporarypricet || 250) * activationData.duration);
    
    let addon = 0;
    if (facilities.locker) addon += 100 * activationData.duration;
    if (facilities.cabinPriority) addon += 200 * activationData.duration;
    const newTotal = newRate + addon;

    setActivationData(prev => ({
      ...prev,
      membershipClass: newClass,
      seatId: newClass === 'TEMPORARY' ? '' : prev.seatId,
      basePrice: newRate,
      totalValue: newTotal,
      cashPart: prev.paymentMode === 'CASH' ? newTotal : (prev.paymentMode === 'ONLINE' ? 0 : prev.cashPart),
      onlinePart: prev.paymentMode === 'ONLINE' ? newTotal : (prev.paymentMode === 'CASH' ? 0 : prev.onlinePart),
    }));
    setIsTempSeatMatrixOpen(newClass === 'PERMANENT');
  };

  const handleSelectPlan = (plan: CustomPlanItem) => {
    const customRate = activationData.membershipClass === 'PERMANENT' ? plan.permAmount : plan.tempAmount;
    let addon = 0;
    if (facilities.locker) addon += 100 * plan.months;
    if (facilities.cabinPriority) addon += 200 * plan.months;
    const total = customRate + addon;

    const start = new Date(activationData.startDate);
    const end = new Date(start);
    end.setMonth(end.getMonth() + plan.months);
    const newEndDate = end.toISOString().split('T')[0];

    setActivationData(prev => ({
      ...prev,
      duration: plan.months,
      basePrice: customRate,
      totalValue: total,
      cashPart: prev.paymentMode === 'CASH' ? total : (prev.paymentMode === 'ONLINE' ? 0 : prev.cashPart),
      onlinePart: prev.paymentMode === 'ONLINE' ? total : (prev.paymentMode === 'CASH' ? 0 : prev.onlinePart),
      endDate: newEndDate,
      isCustomMode: false,
      isCustomEndDate: false
    }));

    setActiveSection(2);
    if (formLayoutMode === 'WIZARD') {
      setWizardStep(2);
    }
    // Smoothly focus on Section 2 (Validity Dates) so user sees both Start Date and End Date without skipping
    setTimeout(() => {
      sectionActivationRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 150);
  };

  const handleCustomDurationDirect = (months: number, shouldAdvance: boolean = false) => {
    const safeMonths = Math.max(1, Math.min(60, months));
    const matchedPlan = customPlans.find(p => p.months === safeMonths);
    const customRate = matchedPlan 
      ? (activationData.membershipClass === 'PERMANENT' ? matchedPlan.permAmount : matchedPlan.tempAmount)
      : (activationData.membershipClass === 'PERMANENT' ? (appSettings?.permanentpricep || 400) * safeMonths : (appSettings?.temporarypricet || 250) * safeMonths);

    let addon = 0;
    if (facilities.locker) addon += 100 * safeMonths;
    if (facilities.cabinPriority) addon += 200 * safeMonths;
    const total = customRate + addon;

    const start = new Date(activationData.startDate);
    const end = new Date(start);
    end.setMonth(end.getMonth() + safeMonths);
    const newEndDate = end.toISOString().split('T')[0];

    setActivationData(prev => ({
      ...prev,
      duration: safeMonths,
      basePrice: customRate,
      totalValue: total,
      cashPart: prev.paymentMode === 'CASH' ? total : (prev.paymentMode === 'ONLINE' ? 0 : prev.cashPart),
      onlinePart: prev.paymentMode === 'ONLINE' ? total : (prev.paymentMode === 'CASH' ? 0 : prev.onlinePart),
      endDate: newEndDate,
      isCustomMode: !matchedPlan,
      isCustomEndDate: false
    }));


    if (shouldAdvance) {
      setActiveSection(2);
      if (formLayoutMode === 'WIZARD') {
        setWizardStep(2);
      }
      setTimeout(() => {
        sectionActivationRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 150);
    }
  };

  const handleCustomAmountDirect = (amount: number) => {
    const safeAmount = Math.max(0, amount);
    setActivationData(prev => ({
      ...prev,
      basePrice: safeAmount,
      totalValue: safeAmount,
      cashPart: prev.paymentMode === 'CASH' ? safeAmount : (prev.paymentMode === 'ONLINE' ? 0 : Math.min(prev.cashPart, safeAmount)),
      onlinePart: prev.paymentMode === 'ONLINE' ? safeAmount : (prev.paymentMode === 'CASH' ? 0 : Math.max(0, safeAmount - Math.min(prev.cashPart, safeAmount))),
      isCustomMode: true
    }));
  };

  const handleQuickDiscount = (discount: number) => {
    const nextAmount = Math.max(0, activationData.totalValue - discount);
    handleCustomAmountDirect(nextAmount);
  };

  const handleQuickRoundOff = () => {
    const rounded = Math.round(activationData.totalValue / 50) * 50;
    handleCustomAmountDirect(rounded);
  };

  const handleSaveCurrentAsPreset = () => {
    const months = activationData.duration;
    const amount = activationData.totalValue;
    const perm = activationData.membershipClass === 'PERMANENT' ? amount : Math.round(amount * 1.6);
    const temp = activationData.membershipClass === 'TEMPORARY' ? amount : Math.round(amount * 0.625);

    const existingIndex = customPlans.findIndex(p => p.months === months);
    if (existingIndex >= 0) {
      const updated = [...customPlans];
      updated[existingIndex] = {
        ...updated[existingIndex],
        permAmount: perm,
        tempAmount: temp,
        isShown: true
      };
      saveCustomPlans(updated);
    } else {
      const newPlan: CustomPlanItem = {
        id: `cp-${Date.now()}`,
        months,
        permAmount: perm,
        tempAmount: temp,
        isShown: true,
        tag: 'Custom Preset'
      };
      const updated = [...customPlans, newPlan].sort((a, b) => a.months - b.months);
      saveCustomPlans(updated);
    }
    setPlanActionFeedback(`Saved ${months}M (₹${amount}) as a shown Quick Button!`);
    setTimeout(() => setPlanActionFeedback(null), 3000);
  };

  const handleReturnToDirectory = () => {
    setCurrentStep('DIRECTORY');
    setSelectedMember(null);
    setLastCreatedBooking(null);
    clearSearch();
    clearActivationDraft();
    if (onClearInitial) onClearInitial();
  };

  // Multi-layer Back Navigation inside Membership Activation Hub (Modals -> Form Steps -> Directory)
  useBackHandler(dialogConfig.isOpen, () => setDialogConfig(prev => ({ ...prev, isOpen: false })), 42, 'hubDialog');
  useBackHandler(quickRenewModal.isOpen, () => setQuickRenewModal(prev => ({ ...prev, isOpen: false })), 39, 'hubQuickRenew');
  useBackHandler(startDatePromptData.isOpen, () => setStartDatePromptData(prev => ({ ...prev, isOpen: false })), 38, 'hubStartDatePrompt');
  useBackHandler(vacateConfirmModal.isOpen, () => setVacateConfirmModal(prev => ({ ...prev, isOpen: false })), 38, 'hubVacateConfirm');
  useBackHandler(isScannerOpen, () => { stopScanner(); }, 36, 'hubScanner');
  useBackHandler(isPhotoModalOpen, () => setIsPhotoModalOpen(false), 36, 'hubPhotoModal');
  useBackHandler(isReceiptModalOpen, () => setIsReceiptModalOpen(false), 36, 'hubReceiptModal');
  useBackHandler(currentStep !== 'DIRECTORY', () => {
    if (currentStep === 'DOSSIER_PREVIEW') {
      setCurrentStep('PLAN_CONFIG');
      return;
    }
    if (currentStep === 'PLAN_CONFIG') {
      if (formLayoutMode === 'WIZARD' && wizardStep > 1) {
        setWizardStep(s => Math.max(1, s - 1));
        return;
      }
      handleReturnToDirectory();
      return;
    }
    handleReturnToDirectory();
  }, 15, 'hubWizardSteps');

  // Handle auto-trigger from AddMemberModal or Floating Menu
  useEffect(() => {
    if (initialMember) {
      wasInitialMemberTriggeredRef.current = true;
      hasRestoredInitialDraftRef.current = true;
      try {
        localStorage.removeItem(ACTIVATION_DRAFT_KEY);
      } catch (e) {}
      setDraftRestoredNotice(false);

      const preferredForm = (initialMember as any).preferredActivationForm as ('DIRECT_INSTANT' | 'FULL_FORM' | undefined);
      if (preferredForm === 'DIRECT_INSTANT') {
        openQuickRenewModal(initialMember, undefined, { forceOpen: true });
      } else {
        startActivationFlow(initialMember);
      }
      if (onClearInitial) onClearInitial();
    } else if (autoStartScanner) {
      startScanner();
      if (onClearAutoScanner) onClearAutoScanner();
    }
  }, [initialMember, autoStartScanner]);

  const getReceiptStyle = (booking: Booking) => {
    const isExpired = booking.status === 'EXPIRED' || new Date() > new Date(booking.endDate);
    
    if (isExpired) {
      return {
        primary: 'text-red-600',
        bg: 'bg-red-600',
        lightBg: 'bg-red-50',
        border: 'border-red-500',
        accent: 'text-red-700',
        label: 'EXPIRED RECEIPT',
        headerBg: 'bg-red-700',
        badge: 'bg-red-700',
        watermark: 'EXPIRED',
        icon: <AlertCircle className="w-4 h-4" />
      };
    }

    const isExtension = booking.id.startsWith('b-ext-');
    const type = isExtension ? 'EXTENSION' : booking.bookingType;

    switch (type) {
      case 'RENEWAL':
        return {
          primary: 'text-indigo-700',
          bg: 'bg-indigo-700',
          lightBg: 'bg-indigo-50',
          border: 'border-indigo-200',
          accent: 'text-indigo-800',
          label: 'RENEWAL MEMBERSHIP',
          headerBg: 'bg-indigo-900',
          badge: 'bg-indigo-700',
          watermark: 'RENEWED',
          icon: <RefreshCw className="w-4 h-4" />
        };
      case 'TEMPORARY':
        return {
          primary: 'text-amber-600',
          bg: 'bg-amber-600',
          lightBg: 'bg-amber-50',
          border: 'border-amber-200',
          accent: 'text-amber-700',
          label: 'TEMPORARY PASS',
          headerBg: 'bg-amber-600',
          badge: 'bg-amber-600',
          watermark: 'TEMP',
          icon: <Clock className="w-4 h-4" />
        };
      case 'EXTENSION':
        return {
          primary: 'text-emerald-600',
          bg: 'bg-emerald-600',
          lightBg: 'bg-emerald-50',
          border: 'border-emerald-100',
          accent: 'text-emerald-700',
          label: 'MEMBERSHIP EXTENSION',
          headerBg: 'bg-emerald-600',
          badge: 'bg-emerald-600',
          watermark: 'EXTENDED',
          icon: <PlusCircle className="w-4 h-4" />
        };
      default: // NEW, SWAP, FUTURE
        return {
          primary: 'text-brand-600',
          bg: 'bg-brand-600',
          lightBg: 'bg-brand-50',
          border: 'border-brand-100',
          accent: 'text-brand-700',
          label: booking.bookingType === 'NEW' ? 'NEW MEMBERSHIP' : booking.bookingType,
          headerBg: 'bg-black',
          badge: 'bg-emerald-600',
          watermark: 'PAID',
          icon: <UserPlus className="w-4 h-4" />
        };
    }
  };

  const getTieredPrice = (type: 'PERMANENT' | 'TEMPORARY', months: number): number => {
    const matchedPlan = customPlans.find(p => p.months === months);
    if (matchedPlan) {
      const customPrice = type === 'PERMANENT' ? matchedPlan.permAmount : matchedPlan.tempAmount;
      if (typeof customPrice === 'number' && customPrice >= 0) return customPrice;
    }
    if (!appSettings?.pricingTiers) return 0;
    const tier = type === 'PERMANENT' ? appSettings.pricingTiers.permanent : appSettings.pricingTiers.temporary;
    
    if (months === 3 && tier.m3 > 0) return tier.m3;
    if (months === 6 && tier.m6 > 0) return tier.m6;
    if (months === 12 && tier.m12 > 0) return tier.m12;
    
    const base = type === 'PERMANENT' ? (appSettings.permanentpricep || 400) : (appSettings.temporarypricet || 250);
    return base * months;
  };

  useEffect(() => {
    if (!selectedMember) return;
    
    let total = activationData.totalValue;
    if (!activationData.isCustomMode) {
        const basePriceVal = getTieredPrice(activationData.membershipClass, activationData.duration);
        let addon = 0;
        if (facilities.locker) addon += 100 * activationData.duration;
        if (facilities.cabinPriority) addon += 200 * activationData.duration;
        total = basePriceVal + addon;
    }
    
    const start = new Date(activationData.startDate);
    const end = new Date(start);
    end.setMonth(end.getMonth() + activationData.duration);
    
    let cash = activationData.cashPart;
    let online = activationData.onlinePart;
    
    if (activationData.hasInstallments) {
        // In installment mode, the deposit amount must not be forced to 100% full total
        const currentDeposit = cash + online;
        const deposit = currentDeposit > 0 ? Math.min(total, currentDeposit) : Math.max(100, Math.min(total, Math.round(total / 2)));
        if (activationData.paymentMode === 'CASH') {
            cash = deposit;
            online = 0;
        } else if (activationData.paymentMode === 'ONLINE') {
            online = deposit;
            cash = 0;
        } else if (activationData.paymentMode === 'SPLIT') {
            if (cash + online !== deposit || (cash === 0 && online === 0)) {
                cash = Math.min(deposit, cash);
                online = Math.max(0, deposit - cash);
            }
        }
    } else {
        if (activationData.paymentMode === 'CASH') { 
            cash = total; 
            online = 0; 
        } else if (activationData.paymentMode === 'ONLINE') { 
            online = total; 
            cash = 0; 
        } else if (activationData.paymentMode === 'SPLIT' && !activationData.isCustomMode && (cash + online !== total)) {
            if (cash === 0 && online === 0) { cash = total; online = 0; }
        }
    }
    
    const computedEndDate = end.toISOString().split('T')[0];
    
    setActivationData(prev => {
        const nextTotal = prev.isCustomMode ? prev.totalValue : total;
        const targetEndDate = (prev.isCustomEndDate && prev.endDate) ? prev.endDate : computedEndDate;
        if (
            prev.totalValue === nextTotal &&
            prev.cashPart === cash &&
            prev.onlinePart === online &&
            prev.endDate === targetEndDate
        ) {
            return prev;
        }
        return { 
            ...prev, 
            totalValue: nextTotal, 
            cashPart: cash, 
            onlinePart: online, 
            endDate: targetEndDate 
        };
    });
  }, [activationData.membershipClass, activationData.duration, activationData.paymentMode, activationData.startDate, activationData.isCustomMode, activationData.isCustomEndDate, activationData.hasInstallments, appSettings, selectedMember, facilities, customPlans]);

  // Automatically pre-fill the first available receipt serial suggestion if none is set
  useEffect(() => {
    if (nextSerials && nextSerials.length > 0 && selectedMember) {
      setActivationData(prev => {
        if (!prev.receiptSerial) {
          return {
            ...prev,
            receiptSerial: nextSerials[0]
          };
        }
        return prev;
      });
    }
  }, [nextSerials, selectedMember]);

  const handleCashAdjustment = (val: number) => {
    const total = activationData.totalValue;
    const sanitizedVal = Math.max(0, Math.min(total, val));
    if (activationData.hasInstallments) {
      setActivationData(prev => ({ ...prev, cashPart: sanitizedVal, onlinePart: 0, paymentMode: 'CASH' }));
    } else {
      const online = Math.max(0, total - sanitizedVal);
      const nextMode: PaymentMode = (sanitizedVal > 0 && sanitizedVal < total) ? 'SPLIT' : (sanitizedVal === total ? 'CASH' : activationData.paymentMode);
      setActivationData(prev => ({ ...prev, cashPart: sanitizedVal, onlinePart: online, paymentMode: nextMode }));
    }
  };

  const handleOnlineAdjustment = (val: number) => {
    const total = activationData.totalValue;
    const sanitizedVal = Math.max(0, Math.min(total, val));
    if (activationData.hasInstallments) {
      setActivationData(prev => ({ ...prev, onlinePart: sanitizedVal, cashPart: 0, paymentMode: 'ONLINE' }));
    } else {
      const cash = Math.max(0, total - sanitizedVal);
      const nextMode: PaymentMode = (sanitizedVal > 0 && sanitizedVal < total) ? 'SPLIT' : (sanitizedVal === total ? 'ONLINE' : activationData.paymentMode);
      setActivationData(prev => ({ ...prev, onlinePart: sanitizedVal, cashPart: cash, paymentMode: nextMode }));
    }
  };

  const stopScanner = async () => {
    if (scannerRef.current) {
      try {
        if (scannerRef.current.isScanning) await scannerRef.current.stop();
        await scannerRef.current.clear();
      } catch (e) {
        console.warn("Scanner shutdown suppressed", e);
      } finally {
        scannerRef.current = null;
      }
    }
    setIsScannerOpen(false);
    setIsCameraLoading(false);
  };

  // Real-time seat allocation safety validation for candidate member
  const checkSeatSafetyForMember = (seatIdOrNum: string, memberId: string, startDateStr: string, endDateStr?: string) => {
    if (!seatIdOrNum) return { isSafe: false, reason: 'सीट निर्दिष्ट नहीं है', conflictUser: null };
    const targetSeat = (seats || []).find(s => s.id === seatIdOrNum || s.seatNumber === seatIdOrNum);
    if (!targetSeat) return { isSafe: false, reason: 'सीट सिस्टम में नहीं मिली', conflictUser: null };

    if (targetSeat.isLocked || (targetSeat as any).isLocked) {
      return { isSafe: false, reason: `Seat #${targetSeat.seatNumber} एडमिन द्वारा लॉक (Locked) है: ${targetSeat.lockedReason || 'उपलब्ध नहीं'}`, conflictUser: null };
    }

    if (targetSeat.status === 'MAINTENANCE') {
      return { isSafe: false, reason: `Seat #${targetSeat.seatNumber} वर्तमान में मरम्मत (Maintenance) में है`, conflictUser: null };
    }

    const pStart = new Date(startDateStr || MockDb.getISTDate().split('T')[0]);
    const pEnd = new Date(endDateStr || startDateStr || MockDb.getISTDate().split('T')[0]);

    // 1. Check if another member has an active or overlapping approved booking on this seat
    const conflictingBooking = (bookings || []).find(b => {
      if (!b || b.status !== 'APPROVED') return false;
      if (b.userId === memberId) return false; // Self is safe (current or future booking of the SAME member is completely safe)
      const matchesSeat = b.seatId === targetSeat.id || b.seatId === targetSeat.seatNumber;
      if (!matchesSeat) return false;
      const bStart = new Date(b.startDate);
      const bEnd = new Date(b.endDate);
      return bStart <= pEnd && bEnd >= pStart;
    });

    if (conflictingBooking) {
      const occupant = (users || []).find(u => u.id === conflictingBooking.userId);
      const occupantName = occupant?.name || (conflictingBooking as any).name || 'अन्य सदस्य (Another Member)';
      const fromD = new Date(conflictingBooking.startDate).toLocaleDateString('en-IN');
      const toD = new Date(conflictingBooking.endDate).toLocaleDateString('en-IN');
      return {
        isSafe: false,
        reason: `Seat #${targetSeat.seatNumber} वर्तमान में ${occupantName} के नाम पर बुक है (${fromD} से ${toD})`,
        conflictUser: occupant || { name: occupantName, id: conflictingBooking.userId }
      };
    }

    // 2. Check if another member is actively occupying currentUserId in seats table
    if (targetSeat.currentUserId && targetSeat.currentUserId !== memberId) {
      const activeUserBooking = (bookings || []).find(b => 
        b.userId === targetSeat.currentUserId && 
        (b.seatId === targetSeat.id || b.seatId === targetSeat.seatNumber) &&
        b.status === 'APPROVED' &&
        new Date(b.endDate) >= pStart
      );
      if (activeUserBooking || targetSeat.status === SeatStatus.BOOKED || (targetSeat.status as any) === 'OCCUPIED' || (targetSeat.status as any) === 'ACTIVE') {
        const occupant = (users || []).find(u => u.id === targetSeat.currentUserId);
        const occupantName = occupant?.name || (targetSeat as any).currentUserName || 'अन्य सदस्य';
        return {
          isSafe: false,
          reason: `Seat #${targetSeat.seatNumber} वर्तमान में ${occupantName} (ID: ${targetSeat.currentUserId}) द्वारा व्यस्त है`,
          conflictUser: occupant || { name: occupantName, id: targetSeat.currentUserId }
        };
      }
    }

    // 3. Check if another member has an active/pending flexible booking
    const activeFlexList = flexibleBookings || [];
    const conflictingFlex = activeFlexList.find((fb: any) => {
      if (!fb || (fb.status !== 'APPROVED' && fb.status !== 'PENDING')) return false;
      if (fb.userId === memberId) return false; // Self is safe
      return fb.seatId === targetSeat.id || fb.seatId === targetSeat.seatNumber;
    });

    if (conflictingFlex) {
      return {
        isSafe: false,
        reason: `Seat #${targetSeat.seatNumber} पर ${conflictingFlex.userName || 'अन्य सदस्य'} की प्री-बुकिंग है`,
        conflictUser: { name: conflictingFlex.userName }
      };
    }

    return { isSafe: true, reason: 'सीट उपलब्ध है (Vacant & Free)', conflictUser: null };
  };

  const handleConfirmVacateAndAssign = async () => {
    if (!vacateConfirmModal.seat || !selectedMember) return;
    setVacateConfirmModal(prev => ({ ...prev, isProcessing: true }));
    try {
      const targetSeat = vacateConfirmModal.seat;
      const occId = vacateConfirmModal.occupant?.id || targetSeat.currentUserId || targetSeat.seattemporaryuserid;
      const occName = vacateConfirmModal.occupantName || 'पूर्व सदस्य';
      
      // 1. Force release the existing occupant from this seat
      if (occId) {
        await MockDb.releaseSeat(occId, currentUser.id, targetSeat.id, false, true);
      }
      if (targetSeat.currentUserId && targetSeat.currentUserId !== occId) {
        await MockDb.releaseSeat(targetSeat.currentUserId, currentUser.id, targetSeat.id, false, true);
      }
      if (targetSeat.seattemporaryuserid && targetSeat.seattemporaryuserid !== occId) {
        await MockDb.releaseSeat(targetSeat.seattemporaryuserid, currentUser.id, targetSeat.id, false, true);
      }

      // Also release any active flexible booking on this seat
      const activeFlexList = flexibleBookings || [];
      const conflictingFlex = activeFlexList.find((fb: any) => 
        (fb.status === 'APPROVED' || fb.status === 'PENDING') &&
        (fb.seatId === targetSeat.id || fb.seatId === targetSeat.seatNumber)
      );
      if (conflictingFlex) {
        try {
          await MockDb.deleteBooking(conflictingFlex.id, currentUser.id);
        } catch (e) {}
      }

      // 2. Select this seat for current member being activated
      setActivationData(prev => ({ ...prev, seatId: targetSeat.id }));
      
      setVacateConfirmModal({
        isOpen: false,
        seat: null,
        occupant: null,
        occupantName: '',
        occupantPhone: '',
        occupantBooking: null,
        isProcessing: false
      });

      setDialogConfig({
        isOpen: true,
        type: 'SUCCESS',
        title: 'सीट सफलतापूर्वक खाली की गई',
        message: `सीट #${targetSeat.seatNumber} से ${occName} को हटा दिया गया है और ${selectedMember.name} के लिए चुन ली गई है।`
      });

      if (onRefresh) {
        await onRefresh();
      }
    } catch (err: any) {
      console.error("Vacate error:", err);
      setVacateConfirmModal(prev => ({ ...prev, isProcessing: false }));
      setDialogConfig({
        isOpen: true,
        type: 'ERROR',
        title: 'त्रुटि (Error)',
        message: 'सीट खाली करने में समस्या आई, कृपया पुनः प्रयास करें।'
      });
    }
  };

  const startActivationFlow = (user: User) => {
    const userBookings = bookings.filter(b => b.userId === user.id && (b.status === 'APPROVED' || b.status === 'EXPIRED'));
    const latestPlan = [...userBookings].sort((a, b) => new Date(b.endDate).getTime() - new Date(a.endDate).getTime())[0];
    
    setSelectedMember(user);
    setIsExtensionMode(!!latestPlan);
    setPreviousPlan(latestPlan || null);

    const today = MockDb.getISTDate().split('T')[0];
    let calcStart = today;
    let isOlderThan2Months = false;
    let lateDays = 0;
    let isOverdue = false;
    let previousExpiryStr = '';

    if (latestPlan && latestPlan.endDate) {
      previousExpiryStr = latestPlan.endDate.split('T')[0];
      const prevExpDate = new Date(previousExpiryStr);
      const todayDate = new Date(today);
      const diffTime = todayDate.getTime() - prevExpDate.getTime();
      const diffDays = Math.floor(diffTime / (1000 * 60 * 60 * 24));
      
      if (diffDays > 0) {
        lateDays = diffDays;
        isOverdue = true;
      }

      // 1-month+ late return: default Start Date to today, while preserving continuous extension for recent renewals & letting staff customize anytime
      if (diffDays >= 25) {
        isOlderThan2Months = true;
        calcStart = today;
      } else {
        // Within ~1 month or active/upcoming: continuous extension from previous end date
        calcStart = previousExpiryStr;
      }
    }

    const initialType = (latestPlan?.memberstypetp as any) || 'PERMANENT';
    const initialPrice = getTieredPrice(initialType, 1);
    
    // Check if the user has a pending or approved pre-booking (flexible booking)
    const activeFlexList = flexibleBookings || [];
    const userFlexBooking = activeFlexList.find((fb: any) => 
        fb.userId === user.id && 
        (fb.status === 'APPROVED' || fb.status === 'PENDING') && 
        fb.seatId && 
        fb.seatId !== 'PENDING'
    );
    const preBookedSeatId = userFlexBooking?.seatId;
    const currentSeat = (seats || []).find(s => s.currentUserId === user.id);
    
    // Find previous seat from seat history (SeatHistory sheet)
    const userHistory = MockDb.getSeatHistory()
      .filter(h => h.userId === user.id)
      .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
    const histSeat = userHistory.find(h => h.seatId);
    const lastSeatFromHistory = histSeat ? histSeat.seatId : '';

    const targetSeatCandidate = (user as any).targetSeatId || (user as any).targetSeatNumber || '';
    const candidateSeatId = targetSeatCandidate || preBookedSeatId || currentSeat?.id || latestPlan?.seatId || lastSeatFromHistory || '';
    
    // Verification: Purani seat tabhi auto-select hogi jab wo khali ho ya usi member ke naam ho (future booking of self is fine).
    // Agar kisi dusre member ki hai to auto-select mat karo (seatId = '')
    let initialSeatId = '';
    if (initialType !== 'TEMPORARY' && candidateSeatId) {
      const seatSafety = checkSeatSafetyForMember(candidateSeatId, user.id, calcStart, calcStart);
      if (seatSafety.isSafe) {
        const matched = (seats || []).find(s => s.id === candidateSeatId || s.seatNumber === candidateSeatId);
        initialSeatId = matched?.id || candidateSeatId;
      }
    }

    const initialReceiptSerial = (nextSerials && nextSerials.length > 0 && nextSerials[0]) 
      ? nextSerials[0] 
      : (lastSerial ? String((parseInt(lastSerial.replace(/\D/g, ''), 10) || 304) + 1) : '305');

    // Calculate default 1-month end date
    const startObj = new Date(calcStart);
    const endObj = new Date(startObj);
    endObj.setMonth(endObj.getMonth() + 1);
    const calcEnd = endObj.toISOString().split('T')[0];

    const freshActivationData = {
        membershipClass: initialType, 
        duration: 1, 
        startDate: calcStart, 
        endDate: calcEnd, 
        paymentMode: 'CASH' as PaymentMode, 
        cashPart: initialPrice,
        onlinePart: 0, 
        receiptBookId: (openBooks || [])[0]?.id || 'rb-main-2025', 
        receiptSerial: initialReceiptSerial, 
        basePrice: initialPrice, 
        totalValue: initialPrice,
        seatId: initialSeatId, 
        isCustomMode: false, 
        isCustomEndDate: false,
        customTimestamp: MockDb.getISTDate().substring(0, 16),
        hasInstallments: false, 
        installmentDueDate: '', 
        installmentNotes: ''
    };

    setActivationData(freshActivationData);

    // Immediately replace any old draft in localStorage with this member's fresh draft
    hasRestoredInitialDraftRef.current = true;
    try {
      const immediateDraft = {
        selectedMemberId: user.id,
        activationData: freshActivationData,
        facilities,
        activeSection: 1,
        wizardStep: 1,
        updatedAt: new Date().toISOString()
      };
      localStorage.setItem(ACTIVATION_DRAFT_KEY, JSON.stringify(immediateDraft));
    } catch (e) {}

    // "Agar member purana hai jiski koi purani membership thi uski last latest membership details form say pahale pop-up msg me dena sirf old members ki jinki membership hoo naye members jinki membership nhi thi unke isme mat dena ....."
    if (latestPlan) {
      setStartDatePromptData({
        isOpen: true,
        member: user,
        previousPlan: latestPlan,
        calculatedStartDate: calcStart,
        selectedStartDate: calcStart,
        lateDays,
        isOverdue,
        isOlderThan2Months,
        previousExpiryStr,
        isEditingDate: false
      });
    } else {
      setStartDatePromptData({
        isOpen: false,
        member: user,
        previousPlan: null,
        calculatedStartDate: calcStart,
        selectedStartDate: calcStart,
        lateDays: 0,
        isOverdue: false,
        isOlderThan2Months: false,
        previousExpiryStr: '',
        isEditingDate: false
      });
    }

    setWizardStep(1);
    setIsTempSeatMatrixOpen(initialType === 'PERMANENT');
    setCurrentStep('PLAN_CONFIG');
  };

  // Optional Direct Quick Renew Eligibility: expired <= 10 days ago OR expiring within <= 5 days (-5 <= diffDays <= 10)
  const isEligibleForQuickRenew = (endDateStr?: string | null): boolean => {
    if (!endDateStr) return false;
    const diff = getDayDifferenceFromToday(endDateStr);
    if (!diff) return false;
    return diff.diffDays >= -5 && diff.diffDays <= 10;
  };

  const openQuickRenewModal = (user: User, planOverride?: Booking | null, options?: { forceOpen?: boolean }) => {
    const userBookings = (bookings || []).filter(b => b.userId === user.id && (b.status === 'APPROVED' || b.status === 'EXPIRED'));
    const latestPlan = planOverride !== undefined
      ? planOverride
      : [...userBookings].sort((a, b) => new Date(b.endDate).getTime() - new Date(a.endDate).getTime())[0] || null;

    const todayStr = MockDb.getISTDate().split('T')[0];
    const hasPreviousPlan = Boolean(latestPlan && latestPlan.endDate);

    // If not force-opened and member has a previous plan, enforce renewal eligibility window
    let diffDays = 0;
    let prevEndDateStr = '';
    let initialStartDate = todayStr;

    if (hasPreviousPlan && latestPlan) {
      const diff = getDayDifferenceFromToday(latestPlan.endDate);
      if (!options?.forceOpen && (!diff || diff.diffDays < -5 || diff.diffDays > 10)) return;
      diffDays = diff ? diff.diffDays : 0;
      prevEndDateStr = latestPlan.endDate.split('T')[0];
      // If expired >= 25 days ago, default start date to today (admin can still pick old end date); otherwise continue seamlessly
      initialStartDate = diffDays >= 25 ? todayStr : prevEndDateStr;
    } else {
      // Brand new member entry (no previous plan)
      if (!options?.forceOpen && latestPlan === undefined) {
        // Always allowed for new member quick entry
      }
      initialStartDate = todayStr;
      prevEndDateStr = '';
      diffDays = 0;
    }

    const startObj = new Date(initialStartDate);
    const endObj = new Date(startObj);
    endObj.setMonth(endObj.getMonth() + 1);
    const defaultEndStr = endObj.toISOString().split('T')[0];

    // Identify target seat (from Seat Map / AddMemberModal) OR old member's last used seat
    const targetSeatCandidate = (user as any).targetSeatId || (user as any).targetSeatNumber || '';
    const currentSeat = (seats || []).find(s => s.currentUserId === user.id);
    const userHistory = MockDb.getSeatHistory()
      .filter(h => h.userId === user.id)
      .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
    const histSeat = userHistory.find(h => h.seatId);
    const pastSeatBooking = [...userBookings]
      .sort((a, b) => new Date(b.endDate || b.startDate || 0).getTime() - new Date(a.endDate || a.startDate || 0).getTime())
      .find(b => b.seatId);
    const candidateSeatId = targetSeatCandidate || currentSeat?.id || latestPlan?.seatId || histSeat?.seatId || pastSeatBooking?.seatId || '';

    let seatIsSafe = false;
    let seatConflictReason = '';
    let seatCandidateNumber = '';
    let resolvedCandidateId = '';
    if (candidateSeatId) {
      const matched = (seats || []).find(s => s.id === candidateSeatId || s.seatNumber === candidateSeatId);
      resolvedCandidateId = matched?.id || candidateSeatId;
      seatCandidateNumber = matched?.seatNumber || candidateSeatId;
      const safety = checkSeatSafetyForMember(resolvedCandidateId, user.id, initialStartDate, defaultEndStr);
      seatIsSafe = safety.isSafe;
      seatConflictReason = safety.reason;
    }

    const defaultClass: 'PERMANENT' | 'TEMPORARY' =
      latestPlan && (latestPlan.memberstypetp === 'TEMPORARY' || latestPlan.bookingType === 'TEMPORARY')
        ? 'TEMPORARY'
        : 'PERMANENT';
    const defaultPay: PaymentMode = latestPlan?.paymentMode === 'ONLINE' ? 'ONLINE' : 'CASH';

    const runningBookId = activationData.receiptBookId || (openBooks || [])[0]?.id || 'rb-main-2025';
    const autoSerial = (nextSerials && nextSerials.length > 0 && nextSerials[0])
      ? nextSerials[0]
      : (lastSerial ? String((parseInt(lastSerial.replace(/\D/g, ''), 10) || 304) + 1) : '305');

    const autoSelectPrevSeat = defaultClass === 'PERMANENT' && seatIsSafe && Boolean(resolvedCandidateId);

    setQuickRenewModal({
      isOpen: true,
      member: user,
      previousPlan: hasPreviousPlan ? latestPlan : null,
      membershipClass: defaultClass,
      duration: 1,
      startDate: initialStartDate,
      isEditingStartDate: false,
      receiptBookId: runningBookId,
      receiptSerial: autoSerial,
      isEditingReceipt: false,
      paymentMode: defaultPay,
      keepPrevSeat: autoSelectPrevSeat,
      seatCandidateId: resolvedCandidateId,
      seatCandidateNumber,
      seatIsSafe,
      seatConflictReason,
      selectedSeatId: autoSelectPrevSeat ? resolvedCandidateId : '',
      selectedSeatNumber: autoSelectPrevSeat ? seatCandidateNumber : '',
      seatSearchQuery: '',
      customAmount: null,
      isEditingAmount: false,
      prevEndDateStr,
      diffDays
    });
  };

  const handleConfirmQuickRenewToPreview = () => {
    const {
      member,
      previousPlan: prevPlan,
      membershipClass,
      duration,
      startDate,
      receiptBookId,
      receiptSerial,
      paymentMode,
      selectedSeatId,
      customAmount,
      prevEndDateStr
    } = quickRenewModal;
    if (!member) return;

    const todayStr = MockDb.getISTDate().split('T')[0];
    const safeDuration = Math.max(1, duration || 1);
    const effectiveStart = (startDate && /^\d{4}-\d{2}-\d{2}$/.test(startDate)) ? startDate : (prevEndDateStr || todayStr);
    const startObj = new Date(effectiveStart);
    const endObj = new Date(startObj);
    endObj.setMonth(endObj.getMonth() + safeDuration);
    const calcEnd = endObj.toISOString().split('T')[0];

    const matchedPlan = customPlans.find(p => p.months === safeDuration);
    const calculatedPrice = matchedPlan
      ? (membershipClass === 'PERMANENT' ? matchedPlan.permAmount : matchedPlan.tempAmount)
      : getTieredPrice(membershipClass, safeDuration);
    const finalPrice = customAmount !== null && !isNaN(customAmount) && customAmount >= 0
      ? customAmount
      : calculatedPrice;

    const runningBookId = receiptBookId || activationData.receiptBookId || (openBooks || [])[0]?.id || 'rb-main-2025';
    const fallbackSerial = (nextSerials && nextSerials.length > 0 && nextSerials[0])
      ? nextSerials[0]
      : (lastSerial ? String((parseInt(lastSerial.replace(/\D/g, ''), 10) || 304) + 1) : '305');
    const finalSerial = (receiptSerial || '').trim() || fallbackSerial;

    let finalSeatId = '';
    if (membershipClass === 'PERMANENT' && selectedSeatId) {
      const matched = (seats || []).find(s => s.id === selectedSeatId || s.seatNumber === selectedSeatId);
      const seatCheck = checkSeatSafetyForMember(matched?.id || selectedSeatId, member.id, effectiveStart, calcEnd);
      if (seatCheck.isSafe) {
        finalSeatId = matched?.id || selectedSeatId;
      }
    }

    const updatedData = {
      membershipClass,
      duration: safeDuration,
      startDate: effectiveStart,
      endDate: calcEnd,
      paymentMode,
      cashPart: paymentMode === 'ONLINE' ? 0 : finalPrice,
      onlinePart: paymentMode === 'ONLINE' ? finalPrice : 0,
      receiptBookId: runningBookId,
      receiptSerial: finalSerial,
      basePrice: calculatedPrice,
      totalValue: finalPrice,
      seatId: finalSeatId,
      isCustomMode: customAmount !== null && customAmount !== calculatedPrice,
      isCustomEndDate: false,
      customTimestamp: MockDb.getISTDate().substring(0, 16),
      hasInstallments: false,
      installmentDueDate: '',
      installmentNotes: ''
    };

    setSelectedMember(member);
    setPreviousPlan(prevPlan || null);
    setIsExtensionMode(Boolean(prevPlan));
    setFacilities(prev => ({ ...prev, locker: false, cabinPriority: false }));
    setActivationData(updatedData);
    hasRestoredInitialDraftRef.current = true;
    try {
      localStorage.setItem(ACTIVATION_DRAFT_KEY, JSON.stringify({
        selectedMemberId: member.id,
        activationData: updatedData,
        facilities: { wifi: true, ac: true, locker: false, cabinPriority: false },
        activeSection: 5,
        wizardStep: 5,
        updatedAt: new Date().toISOString()
      }));
    } catch {}

    setStartDatePromptData(prev => ({ ...prev, isOpen: false }));
    setQuickRenewModal(prev => ({ ...prev, isOpen: false }));
    setCurrentStep('DOSSIER_PREVIEW');
  };

  const renderQuickRenewModal = () => {
    if (!quickRenewModal.isOpen || !quickRenewModal.member) return null;
    const {
      member,
      previousPlan: prevPlan,
      membershipClass,
      duration,
      startDate,
      isEditingStartDate,
      receiptBookId,
      receiptSerial,
      isEditingReceipt,
      paymentMode,
      seatCandidateId,
      seatCandidateNumber,
      seatIsSafe,
      seatConflictReason,
      selectedSeatId,
      selectedSeatNumber,
      seatSearchQuery,
      customAmount,
      isEditingAmount,
      prevEndDateStr,
      diffDays
    } = quickRenewModal;

    const isNewEntry = !prevPlan;
    const todayStr = MockDb.getISTDate().split('T')[0];
    const previewStart = (startDate && /^\d{4}-\d{2}-\d{2}$/.test(startDate)) ? startDate : (prevEndDateStr || todayStr);
    const endObj = new Date(previewStart);
    endObj.setMonth(endObj.getMonth() + Math.max(1, duration || 1));
    const previewEnd = endObj.toISOString().split('T')[0];

    const matchedPlan = customPlans.find(p => p.months === duration);
    const calculatedPrice = matchedPlan
      ? (membershipClass === 'PERMANENT' ? matchedPlan.permAmount : matchedPlan.tempAmount)
      : getTieredPrice(membershipClass, duration);
    const finalDisplayPrice = customAmount !== null && !isNaN(customAmount) && customAmount >= 0
      ? customAmount
      : calculatedPrice;
    const perMonthRate = Math.round(calculatedPrice / Math.max(1, duration));

    const runningBook = openBooks.find(b => b.id === receiptBookId) || openBooks[0];
    const cleanSerial = (receiptSerial || '').trim();
    const isDuplicateReceipt = Boolean(
      cleanSerial &&
      (bookings || []).some(
        b => b.status !== 'CANCELLED' && b.status !== 'REJECTED' && String(b.receiptNo || '').trim().toLowerCase() === cleanSerial.toLowerCase()
      )
    );

    // Re-evaluate candidate seat safety live for current chosen startDate -> previewEnd
    const liveCandidateSafety = seatCandidateId
      ? checkSeatSafetyForMember(seatCandidateId, member.id, previewStart, previewEnd)
      : { isSafe: false, reason: seatConflictReason };

    // Seat search results — ONLY computed and shown AFTER the user types in seatSearchQuery
    const trimmedSeatQuery = seatSearchQuery.trim().toLowerCase();
    const searchedSeats = trimmedSeatQuery.length > 0
      ? (seats || [])
          .filter(s => {
            const num = String(s.seatNumber || '').toLowerCase();
            const idStr = String(s.id || '').toLowerCase();
            const cabin = String(s.cabinId || '').toLowerCase();
            return num.includes(trimmedSeatQuery) || idStr.includes(trimmedSeatQuery) || cabin.includes(trimmedSeatQuery);
          })
          .slice(0, 18)
          .map(s => {
            const safety = checkSeatSafetyForMember(s.id, member.id, previewStart, previewEnd);
            return { seat: s, isSafe: safety.isSafe, reason: safety.reason };
          })
          .sort((a, b) => Number(b.isSafe) - Number(a.isSafe))
      : [];

    const monthOptions = Array.from(
      new Set([
        1, 2, 3, 6, 12,
        ...customPlans.filter(p => p.isShown).map(p => p.months)
      ])
    ).sort((a, b) => a - b);

    const cardSurface = isRoyal
      ? 'bg-white/5 border-[#D4AF37]/25'
      : isLuxury
        ? 'bg-neutral-800/80 border-amber-500/25'
        : isDark
          ? 'bg-neutral-800/80 border-neutral-700'
          : 'bg-slate-50 border-slate-200';

    const inputSurface = isDark || isRoyal || isLuxury
      ? 'bg-neutral-900 border-neutral-700 text-white placeholder-slate-400'
      : 'bg-white border-slate-300 text-slate-900 placeholder-slate-400';

    return (
      <div
        className="fixed inset-0 z-[125] bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-2.5 sm:p-4 animate-in fade-in duration-200"
        onClick={() => setQuickRenewModal(prev => ({ ...prev, isOpen: false }))}
      >
        <div
          className={`w-full max-w-lg rounded-3xl border shadow-2xl overflow-hidden flex flex-col max-h-[93vh] animate-in zoom-in-95 duration-200 ${
            isRoyal ? 'bg-[#051129] border-[#D4AF37]/40 text-slate-100' :
            isLuxury ? 'bg-neutral-900 border-amber-500/40 text-amber-50' :
            isDark ? 'bg-neutral-900 border-neutral-700 text-white' :
            'bg-white border-slate-200 text-slate-900'
          }`}
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header */}
          <div className="bg-gradient-to-r from-amber-500 via-orange-500 to-rose-500 p-4 text-slate-950 flex items-center justify-between gap-3 shrink-0 shadow-md">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-2xl bg-white/30 flex items-center justify-center shrink-0">
                <Zap className="w-5 h-5 text-slate-950 fill-slate-950" />
              </div>
              <div className="min-w-0">
                <h3 className="font-black text-sm sm:text-base uppercase tracking-tight leading-tight truncate">
                  {isNewEntry ? '⚡ Instant Direct Entry (New)' : '⚡ Instant Quick Renew'}
                </h3>
                <p className="text-[11px] font-bold text-slate-900/90 truncate mt-0.5">
                  {member.name} • {member.phone}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setQuickRenewModal(prev => ({ ...prev, isOpen: false }))}
              className="p-2 rounded-xl bg-black/15 hover:bg-black/25 text-slate-950 transition-all cursor-pointer shrink-0"
              aria-label="Close Instant Form"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Body — Exact Ordered Sequential Steps */}
          <div className="p-4 sm:p-5 overflow-y-auto space-y-4">
            {/* Compact Status Bar + Optional Switch to Full Form */}
            <div className={`px-3 py-2 rounded-2xl border flex flex-wrap items-center justify-between gap-2 text-xs ${
              isNewEntry
                ? 'bg-emerald-500/15 border-emerald-500/35'
                : 'bg-amber-500/15 border-amber-500/35'
            }`}>
              <span className={`font-black ${isNewEntry ? 'text-emerald-700 dark:text-emerald-300' : 'text-amber-800 dark:text-amber-300'}`}>
                {isNewEntry
                  ? '✨ नया सदस्य प्रवेश (New Member Entry)'
                  : diffDays > 0
                    ? `${diffDays} दिन पहले समाप्त`
                    : diffDays === 0
                      ? 'आज समाप्त हो रही है'
                      : `${Math.abs(diffDays)} दिन शेष`}
              </span>
              <div className="flex items-center gap-1.5 flex-wrap">
                {!isNewEntry && prevPlan && (
                  <span className="font-mono font-bold text-[10.5px] px-2 py-0.5 rounded-lg bg-white/80 dark:bg-black/40 text-slate-900 dark:text-amber-200 border border-amber-400/40">
                    Last #{prevPlan.receiptNo || 'N/A'}
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setQuickRenewModal(prev => ({ ...prev, isOpen: false }));
                    startActivationFlow(member);
                  }}
                  className="text-[10px] font-black uppercase px-2 py-0.5 rounded-lg bg-indigo-600/15 text-indigo-600 dark:text-indigo-300 border border-indigo-500/30 hover:bg-indigo-600/25 cursor-pointer"
                  title="Switch to Full Regular Activation Form"
                >
                  Full Form ➔
                </button>
              </div>
            </div>

            {/* 1. MEMBERSHIP TYPE */}
            <div className="space-y-1.5">
              <label className="text-[10.5px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                <span className="w-5 h-5 rounded-full bg-brand-600 text-white text-[10px] inline-flex items-center justify-center font-black">1</span>
                <span>Membership Type चुनें</span>
              </label>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    const shouldAutoSeat = liveCandidateSafety.isSafe && Boolean(seatCandidateId);
                    setQuickRenewModal(prev => ({
                      ...prev,
                      membershipClass: 'PERMANENT',
                      keepPrevSeat: shouldAutoSeat,
                      selectedSeatId: prev.selectedSeatId || (shouldAutoSeat ? prev.seatCandidateId : ''),
                      selectedSeatNumber: prev.selectedSeatNumber || (shouldAutoSeat ? prev.seatCandidateNumber : ''),
                      customAmount: null
                    }));
                  }}
                  className={`min-h-[46px] p-2.5 rounded-2xl border-2 font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 transition-all cursor-pointer ${
                    membershipClass === 'PERMANENT'
                      ? 'bg-brand-600 border-brand-600 text-white shadow-md ring-2 ring-brand-400/40'
                      : `${cardSurface} text-slate-700 dark:text-slate-200`
                  }`}
                >
                  <ShieldCheck className="w-4 h-4" />
                  <span>Permanent</span>
                </button>
                <button
                  type="button"
                  onClick={() => setQuickRenewModal(prev => ({
                    ...prev,
                    membershipClass: 'TEMPORARY',
                    keepPrevSeat: false,
                    selectedSeatId: '',
                    selectedSeatNumber: '',
                    seatSearchQuery: '',
                    customAmount: null
                  }))}
                  className={`min-h-[46px] p-2.5 rounded-2xl border-2 font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 transition-all cursor-pointer ${
                    membershipClass === 'TEMPORARY'
                      ? 'bg-indigo-600 border-indigo-600 text-white shadow-md ring-2 ring-indigo-400/40'
                      : `${cardSurface} text-slate-700 dark:text-slate-200`
                  }`}
                >
                  <Zap className="w-4 h-4" />
                  <span>Temporary</span>
                </button>
              </div>
            </div>

            {/* 2. MONTHS */}
            <div className="space-y-1.5">
              <label className="text-[10.5px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                <span className="w-5 h-5 rounded-full bg-emerald-600 text-white text-[10px] inline-flex items-center justify-center font-black">2</span>
                <span>Months चुनें (अवधि)</span>
              </label>
              <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
                {monthOptions.map(m => {
                  const planItem = customPlans.find(p => p.months === m);
                  const rate = planItem
                    ? (membershipClass === 'PERMANENT' ? planItem.permAmount : planItem.tempAmount)
                    : getTieredPrice(membershipClass, m);
                  const isSel = duration === m;
                  return (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setQuickRenewModal(prev => ({ ...prev, duration: m, customAmount: null }))}
                      className={`min-h-[52px] p-2 rounded-xl border-2 flex flex-col items-center justify-center transition-all cursor-pointer ${
                        isSel
                          ? 'bg-emerald-600 border-emerald-600 text-white shadow-md scale-[1.03]'
                          : `${cardSurface} text-slate-800 dark:text-slate-100 hover:border-emerald-400`
                      }`}
                    >
                      <span className="text-xs font-black tabular-nums">{m}M</span>
                      <span className={`text-[11px] font-mono font-black tabular-nums ${isSel ? 'text-white' : 'text-emerald-600 dark:text-emerald-400'}`}>
                        ₹{rate}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 3. START DATE (EDITABLE) */}
            <div className={`p-3.5 rounded-2xl border space-y-2.5 ${cardSurface}`}>
              <div className="flex items-center justify-between gap-2">
                <label className="text-[10.5px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                  <span className="w-5 h-5 rounded-full bg-blue-600 text-white text-[10px] inline-flex items-center justify-center font-black">3</span>
                  <span>Start Date &amp; Validity</span>
                </label>
                <button
                  type="button"
                  onClick={() => setQuickRenewModal(prev => ({ ...prev, isEditingStartDate: !prev.isEditingStartDate }))}
                  className="px-2.5 py-1 rounded-lg text-[10px] font-black uppercase flex items-center gap-1 bg-blue-500/15 text-blue-600 dark:text-blue-300 hover:bg-blue-500/25 cursor-pointer"
                >
                  <Edit3 className="w-3 h-3" />
                  <span>{isEditingStartDate ? 'Done' : 'Edit Date'}</span>
                </button>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 font-mono text-xs font-black tabular-nums">
                  <Calendar className="w-4 h-4 text-blue-500 shrink-0" />
                  <span>{previewStart}</span>
                  <span className="opacity-50">➔</span>
                  <span className="text-emerald-600 dark:text-emerald-400">{previewEnd}</span>
                </div>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-lg bg-blue-500/10 text-blue-700 dark:text-blue-300 tabular-nums">
                  {duration} Month{duration > 1 ? 's' : ''}
                </span>
              </div>

              {isEditingStartDate && (
                <div className="pt-1 space-y-2">
                  <input
                    type="date"
                    value={previewStart}
                    onChange={(e) => {
                      const nextDate = e.target.value;
                      if (!nextDate) return;
                      setQuickRenewModal(prev => ({ ...prev, startDate: nextDate }));
                    }}
                    className={`w-full min-h-[42px] px-3 py-2 rounded-xl border text-xs font-mono font-bold ${inputSurface}`}
                  />
                  <div className="flex items-center gap-2">
                    {!isNewEntry && prevEndDateStr && (
                      <button
                        type="button"
                        onClick={() => setQuickRenewModal(prev => ({ ...prev, startDate: prevEndDateStr }))}
                        className={`flex-1 py-1.5 px-2.5 rounded-xl text-[10.5px] font-black border cursor-pointer transition-all ${
                          previewStart === prevEndDateStr
                            ? 'bg-blue-600 border-blue-600 text-white'
                            : `${inputSurface} hover:border-blue-400`
                        }`}
                      >
                        Old End Date ({prevEndDateStr})
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setQuickRenewModal(prev => ({ ...prev, startDate: todayStr }))}
                      className={`flex-1 py-1.5 px-2.5 rounded-xl text-[10.5px] font-black border cursor-pointer transition-all ${
                        previewStart === todayStr
                          ? 'bg-blue-600 border-blue-600 text-white'
                          : `${inputSurface} hover:border-blue-400`
                      }`}
                    >
                      Today ({todayStr})
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* 4. RECEIPT NUMBER (CLEARLY DISPLAYED + EDITABLE) */}
            <div className={`p-3.5 rounded-2xl border space-y-2.5 ${
              isDuplicateReceipt
                ? 'bg-rose-500/10 border-rose-500/50'
                : cardSurface
            }`}>
              <div className="flex items-center justify-between gap-2">
                <label className="text-[10.5px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                  <span className="w-5 h-5 rounded-full bg-indigo-600 text-white text-[10px] inline-flex items-center justify-center font-black">4</span>
                  <span>Receipt Number</span>
                </label>
                <button
                  type="button"
                  onClick={() => setQuickRenewModal(prev => ({ ...prev, isEditingReceipt: !prev.isEditingReceipt }))}
                  className="px-2.5 py-1 rounded-lg text-[10px] font-black uppercase flex items-center gap-1 bg-indigo-500/15 text-indigo-600 dark:text-indigo-300 hover:bg-indigo-500/25 cursor-pointer"
                >
                  <Edit3 className="w-3 h-3" />
                  <span>{isEditingReceipt ? 'Done' : 'Edit Receipt'}</span>
                </button>
              </div>

              <div className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-indigo-500/10 border border-indigo-500/25">
                <div className="min-w-0">
                  <span className="text-[9.5px] font-bold uppercase opacity-70 block truncate">
                    Book: {runningBook?.name || 'Main Receipt Book'}
                  </span>
                  <span className="text-base font-mono font-black text-indigo-700 dark:text-indigo-300 tabular-nums">
                    #{cleanSerial || '---'}
                  </span>
                </div>
                {isDuplicateReceipt ? (
                  <span className="text-[10px] font-black px-2 py-1 rounded-lg bg-rose-600 text-white shrink-0">
                    Already Used!
                  </span>
                ) : (
                  <span className="text-[10px] font-black px-2 py-1 rounded-lg bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 shrink-0">
                    Ready ✓
                  </span>
                )}
              </div>

              {isEditingReceipt && (
                <div className="space-y-2 pt-1">
                  {openBooks.length > 1 && (
                    <select
                      value={receiptBookId}
                      onChange={(e) => setQuickRenewModal(prev => ({ ...prev, receiptBookId: e.target.value }))}
                      className={`w-full min-h-[40px] px-3 py-2 rounded-xl border text-xs font-bold ${inputSurface}`}
                    >
                      {openBooks.map(bk => (
                        <option key={bk.id} value={bk.id}>
                          {bk.name}
                        </option>
                      ))}
                    </select>
                  )}
                  <div className="relative">
                    <Hash className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      value={receiptSerial}
                      onChange={(e) => setQuickRenewModal(prev => ({ ...prev, receiptSerial: e.target.value }))}
                      placeholder="Receipt Number दर्ज करें..."
                      className={`w-full min-h-[42px] pl-8 pr-3 py-2 rounded-xl border text-xs font-mono font-black ${inputSurface}`}
                    />
                  </div>
                  {nextSerials && nextSerials.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[9.5px] font-bold opacity-65">Next Series:</span>
                      {nextSerials.slice(0, 4).map(srl => (
                        <button
                          key={srl}
                          type="button"
                          onClick={() => setQuickRenewModal(prev => ({ ...prev, receiptSerial: srl }))}
                          className={`px-2 py-1 rounded-lg text-[10px] font-mono font-black border cursor-pointer ${
                            cleanSerial === srl
                              ? 'bg-indigo-600 border-indigo-600 text-white'
                              : `${inputSurface} hover:border-indigo-400`
                          }`}
                        >
                          #{srl}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* 5. SEAT SELECT (AUTO-SELECT LAST VACANT SEAT + SEARCH-ONLY SEAT PICKER) */}
            <div className={`p-3.5 rounded-2xl border space-y-2.5 ${cardSurface}`}>
              <div className="flex items-center justify-between gap-2">
                <label className="text-[10.5px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                  <span className="w-5 h-5 rounded-full bg-amber-500 text-slate-950 text-[10px] inline-flex items-center justify-center font-black">5</span>
                  <span>Seat Select</span>
                </label>
                {membershipClass === 'PERMANENT' && selectedSeatId && (
                  <button
                    type="button"
                    onClick={() => setQuickRenewModal(prev => ({
                      ...prev,
                      selectedSeatId: '',
                      selectedSeatNumber: '',
                      keepPrevSeat: false
                    }))}
                    className="text-[10px] font-black text-rose-500 hover:underline cursor-pointer"
                  >
                    Clear Seat
                  </button>
                )}
              </div>

              {membershipClass === 'TEMPORARY' ? (
                <div className="p-2.5 rounded-xl bg-indigo-500/10 border border-indigo-500/20 text-xs font-bold text-indigo-700 dark:text-indigo-300">
                  Temporary Plan — Roaming Seat (No Fixed Seat Required)
                </div>
              ) : (
                <div className="space-y-2.5">
                  {/* Currently Selected Seat Display */}
                  {selectedSeatId ? (
                    <div className="p-2.5 rounded-xl bg-emerald-500/15 border border-emerald-500/40 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <Armchair className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                        <div className="min-w-0">
                          <p className="text-xs font-black text-emerald-800 dark:text-emerald-200 truncate">
                            Seat #{selectedSeatNumber || selectedSeatId} Selected ✓
                          </p>
                          <p className="text-[10px] font-bold text-emerald-700/80 dark:text-emerald-300/80 truncate">
                            {selectedSeatId === seatCandidateId
                              ? (isNewEntry ? 'Target Seat (Vacant & Auto-Selected)' : 'Last Used Seat (Vacant & Auto-Selected)')
                              : 'Custom Selected Seat'}
                          </p>
                        </div>
                      </div>
                      <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                    </div>
                  ) : seatCandidateId ? (
                    <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-[11px] font-black truncate">
                          {isNewEntry ? `Target Seat #${seatCandidateNumber}` : `Last Seat #${seatCandidateNumber}`}
                        </p>
                        <p className={`text-[10px] font-bold truncate ${liveCandidateSafety.isSafe ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-500'}`}>
                          {liveCandidateSafety.isSafe ? 'Vacant — Tap to select' : liveCandidateSafety.reason || 'Currently Occupied'}
                        </p>
                      </div>
                      {liveCandidateSafety.isSafe && (
                        <button
                          type="button"
                          onClick={() => setQuickRenewModal(prev => ({
                            ...prev,
                            selectedSeatId: seatCandidateId,
                            selectedSeatNumber: seatCandidateNumber,
                            keepPrevSeat: true
                          }))}
                          className="px-2.5 py-1.5 rounded-xl bg-emerald-600 text-white text-[10px] font-black uppercase cursor-pointer shrink-0"
                        >
                          Select #{seatCandidateNumber}
                        </button>
                      )}
                    </div>
                  ) : (
                    <p className="text-[11px] font-semibold opacity-70">
                      नीचे सीट नंबर सर्च करके मनपसंद खाली सीट चुनें।
                    </p>
                  )}

                  {/* Search-Only Seat Picker (Shows results ONLY after typing a seat number) */}
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      value={seatSearchQuery}
                      onChange={(e) => setQuickRenewModal(prev => ({ ...prev, seatSearchQuery: e.target.value }))}
                      placeholder="Seat Number सर्च करें (जैसे: 12, A-05)..."
                      className={`w-full min-h-[42px] pl-9 pr-8 py-2 rounded-xl border text-xs font-bold ${inputSurface}`}
                    />
                    {seatSearchQuery && (
                      <button
                        type="button"
                        onClick={() => setQuickRenewModal(prev => ({ ...prev, seatSearchQuery: '' }))}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-lg hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
                        aria-label="Clear seat search"
                      >
                        <X className="w-3.5 h-3.5 opacity-60" />
                      </button>
                    )}
                  </div>

                  {trimmedSeatQuery.length > 0 && (
                    <div className="space-y-1.5">
                      {searchedSeats.length === 0 ? (
                        <p className="text-[11px] font-bold text-rose-500 px-1">
                          "{seatSearchQuery}" से कोई सीट नहीं मिली।
                        </p>
                      ) : (
                        <div className="grid grid-cols-3 sm:grid-cols-4 gap-1.5 max-h-40 overflow-y-auto pr-0.5">
                          {searchedSeats.map(({ seat, isSafe, reason }) => {
                            const isPicked = selectedSeatId === seat.id;
                            return (
                              <button
                                key={seat.id}
                                type="button"
                                disabled={!isSafe}
                                onClick={() => setQuickRenewModal(prev => ({
                                  ...prev,
                                  selectedSeatId: seat.id,
                                  selectedSeatNumber: seat.seatNumber,
                                  keepPrevSeat: seat.id === prev.seatCandidateId,
                                  seatSearchQuery: ''
                                }))}
                                title={isSafe ? `Select Seat #${seat.seatNumber}` : reason || 'Occupied'}
                                className={`min-h-[42px] px-2 py-1.5 rounded-xl border text-left transition-all flex flex-col justify-center ${
                                  isPicked
                                    ? 'bg-emerald-600 border-emerald-600 text-white shadow-sm cursor-pointer'
                                    : isSafe
                                      ? `${inputSurface} hover:border-emerald-500 cursor-pointer`
                                      : 'bg-rose-500/10 border-rose-500/25 opacity-55 cursor-not-allowed'
                                }`}
                              >
                                <span className="text-xs font-black tabular-nums truncate">
                                  #{seat.seatNumber}
                                </span>
                                <span className={`text-[9px] font-bold truncate ${
                                  isPicked ? 'text-emerald-100' : isSafe ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-500'
                                }`}>
                                  {isPicked ? 'Selected ✓' : isSafe ? 'Vacant' : 'Busy'}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* 6. FINAL AMOUNT SUMMARY & PAYMENT MODE (BOTTOM) */}
            <div className="p-4 rounded-2xl bg-gradient-to-br from-emerald-500/15 via-teal-500/10 to-indigo-500/10 border border-emerald-500/35 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <span className="text-[10px] font-black uppercase tracking-wider text-emerald-700 dark:text-emerald-300 block">
                    6. Final Payable Amount
                  </span>
                  <span className="text-[11px] font-bold opacity-75 tabular-nums">
                    {duration} Month{duration > 1 ? 's' : ''} × {membershipClass} (~₹{perMonthRate}/mo)
                  </span>
                </div>
                <div className="text-right">
                  <div className="text-2xl font-mono font-black text-emerald-700 dark:text-emerald-300 tabular-nums leading-none">
                    ₹{finalDisplayPrice.toLocaleString('en-IN')}
                  </div>
                  <button
                    type="button"
                    onClick={() => setQuickRenewModal(prev => ({
                      ...prev,
                      isEditingAmount: !prev.isEditingAmount,
                      customAmount: prev.customAmount !== null ? prev.customAmount : calculatedPrice
                    }))}
                    className="text-[10px] font-black text-indigo-600 dark:text-indigo-300 hover:underline mt-1 cursor-pointer"
                  >
                    {isEditingAmount ? 'Hide Edit' : '✏️ Edit Amount'}
                  </button>
                </div>
              </div>

              {isEditingAmount && (
                <div className="flex items-center gap-2">
                  <div className="relative flex-1">
                    <IndianRupee className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-emerald-500" />
                    <input
                      type="number"
                      min={0}
                      value={customAmount !== null ? customAmount : calculatedPrice}
                      onChange={(e) => {
                        const val = parseFloat(e.target.value);
                        setQuickRenewModal(prev => ({
                          ...prev,
                          customAmount: isNaN(val) ? 0 : Math.max(0, val)
                        }));
                      }}
                      className={`w-full min-h-[40px] pl-8 pr-3 py-1.5 rounded-xl border text-xs font-mono font-black tabular-nums ${inputSurface}`}
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => setQuickRenewModal(prev => ({ ...prev, customAmount: null, isEditingAmount: false }))}
                    className="px-3 min-h-[40px] rounded-xl border border-slate-300 dark:border-neutral-700 text-[10.5px] font-black cursor-pointer"
                  >
                    Reset (₹{calculatedPrice})
                  </button>
                </div>
              )}

              {/* Payment Mode Toggle */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setQuickRenewModal(prev => ({ ...prev, paymentMode: 'CASH' }))}
                  className={`min-h-[42px] rounded-xl text-xs font-black uppercase cursor-pointer transition-all ${
                    paymentMode === 'CASH'
                      ? 'bg-emerald-600 text-white shadow-sm'
                      : `${inputSurface}`
                  }`}
                >
                  💵 Cash
                </button>
                <button
                  type="button"
                  onClick={() => setQuickRenewModal(prev => ({ ...prev, paymentMode: 'ONLINE' }))}
                  className={`min-h-[42px] rounded-xl text-xs font-black uppercase cursor-pointer transition-all ${
                    paymentMode === 'ONLINE'
                      ? 'bg-blue-600 text-white shadow-sm'
                      : `${inputSurface}`
                  }`}
                >
                  💳 Online
                </button>
              </div>
            </div>
          </div>

          {/* Footer */}
          <div className="p-4 border-t border-slate-200 dark:border-neutral-800 flex items-center justify-between gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setQuickRenewModal(prev => ({ ...prev, isOpen: false }))}
              className="min-h-[44px] px-4 py-2.5 rounded-2xl border border-slate-300 dark:border-neutral-700 text-xs font-black uppercase cursor-pointer hover:bg-slate-100 dark:hover:bg-neutral-800"
            >
              बंद करें
            </button>
            <button
              type="button"
              onClick={handleConfirmQuickRenewToPreview}
              className="flex-1 min-h-[44px] px-5 py-2.5 rounded-2xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:brightness-110 text-white font-black text-xs uppercase tracking-wider shadow-lg cursor-pointer flex items-center justify-center gap-2 transition-all active:scale-95"
            >
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>Direct Preview (₹{finalDisplayPrice.toLocaleString('en-IN')}) ➔</span>
            </button>
          </div>
        </div>
      </div>
    );
  };

  const handleSuccessfulScan = async (scannedText: string) => {
    const user = findMemberByIdOrPhone(scannedText, users || [], bookings || []);
    if (!user) {
        await stopScanner();
        setDialogConfig({
            isOpen: true,
            type: 'ERROR',
            title: 'Member Not Found',
            message: `Scanned ID/Phone ("${scannedText}") registry me nahi mila. Kripya valid Member ID ya Mobile Number check karein.`
        });
        return;
    }
    await stopScanner();
    startActivationFlow(user);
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
        } catch (e: any) {
            console.error("Scanner startup error in MembershipActivationHub:", e);
            setIsCameraLoading(false);
        }
    }, 300);
  };

  const [receiptVerification, setReceiptVerification] = useState<{ status: 'IDLE' | 'VALID' | 'INVALID', message: string | null }>({ status: 'IDLE', message: null });

  useEffect(() => {
    const serial = activationData.receiptSerial.trim();
    if (!serial) {
      setReceiptVerification({ status: 'IDLE', message: null });
      return;
    }

    // Check if used in bookings
    const existingBooking = bookings.find(b => String(b.receiptNo || '').trim() === serial && b.status !== 'REJECTED');
    if (existingBooking) {
        // Find user name
        const user = users.find(u => u.id === existingBooking.userId);
        const userName = user ? user.name : 'Unknown User';
        setReceiptVerification({ 
            status: 'INVALID', 
            message: `Used by: ${userName} (${existingBooking.status})` 
        });
    } else {
        setReceiptVerification({ status: 'VALID', message: 'Verified: Unique Serial' });
    }
  }, [activationData.receiptSerial, bookings, users]);

  const seatsExpiredWithin10Days = useMemo(() => {
    const map: Record<string, { expired: boolean; daysAgo: number; userName: string; userId: string }> = {};
    const todayStr = MockDb.getISTDate().split('T')[0];
    const today = new Date(todayStr);

    const seatHistory = MockDb.getSeatHistory();
    seats.forEach(s => {
      // Find the most recent EXPIRED or VACATED action for this seat
      const hRecords = seatHistory
        .filter(h => h.seatId === s.id && (h.action === 'EXPIRED' || h.action === 'VACATED'))
        .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
      
      if (hRecords.length > 0) {
        const lastRec = hRecords[0];
        const expiryStr = lastRec.endDate || lastRec.timestamp.split('T')[0];
        const expDate = new Date(expiryStr);
        const actualDiffDays = Math.max(0, Math.floor((today.getTime() - expDate.getTime()) / (1000 * 60 * 60 * 24)));
        
        if (actualDiffDays >= 0 && actualDiffDays <= 10) {
          map[s.id] = {
            expired: true,
            daysAgo: actualDiffDays,
            userName: lastRec.userName || 'Previous Member',
            userId: lastRec.userId
          };
        }
      }
    });

    return map;
  }, [seats, bookings]);

  const memberPreviousSeat = useMemo(() => {
    if (!selectedMember) return null;
    
    // 1. Check current seat assignment in seats
    const currentSeat = (seats || []).find(s => s.currentUserId === selectedMember.id);
    if (currentSeat) return currentSeat;

    // 2. Check latest approved or expired bookings with seat
    const userBookings = (bookings || [])
      .filter(b => b.userId === selectedMember.id && (b.status === 'APPROVED' || b.status === 'EXPIRED') && b.seatId)
      .sort((a, b) => new Date(b.endDate || b.timestamp || 0).getTime() - new Date(a.endDate || a.timestamp || 0).getTime());
    
    if (userBookings.length > 0) {
      const bSeat = (seats || []).find(s => s.id === userBookings[0].seatId || s.seatNumber === userBookings[0].seatId);
      if (bSeat) return bSeat;
    }

    // 3. Check seat history records (SeatHistory sheet)
    const history = MockDb.getSeatHistory()
      .filter(h => h.userId === selectedMember.id)
      .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
    
    if (history.length > 0) {
      const lastSeat = history.find(h => h.seatId || (h as any).seatNumber);
      if (lastSeat) {
        return (seats || []).find(s => s.id === lastSeat.seatId || s.seatNumber === lastSeat.seatId || s.seatNumber === (lastSeat as any).seatNumber) || null;
      }
    }
    return null;
  }, [selectedMember, seats, bookings]);

  const seatStatusMap = useMemo(() => {
    const map: Record<string, {
      isPermanentBooked: boolean;
      isFlexibleBooked: boolean;
      conflicts: string[];
    }> = {};

    const planStart = new Date(activationData.startDate);
    const planEnd = new Date(activationData.endDate || activationData.startDate);

    const planDates: string[] = [];
    const tempDate = new Date(planStart);
    let limit = 0;
    while (tempDate <= planEnd && limit < 1000) {
      planDates.push(tempDate.toISOString().split('T')[0]);
      tempDate.setDate(tempDate.getDate() + 1);
      limit++;
    }

    seats.forEach(s => {
      const conflicts: string[] = [];
      
      const pBooking = bookings.find(b => {
        if (b.userId === selectedMember?.id) return false; // Exclude self
        if ((b.seatId !== s.id && b.seatId !== s.seatNumber) || b.status !== 'APPROVED') return false;
        const bStart = new Date(b.startDate);
        const bEnd = new Date(b.endDate);
        return bStart <= planEnd && bEnd >= planStart;
      });

      const isCurrentOccupantOther = Boolean(
        (s.currentUserId && s.currentUserId !== selectedMember?.id) || 
        (s.seattemporaryuserid && s.seattemporaryuserid !== selectedMember?.id)
      );

      if (pBooking) {
        const usr = users.find(u => u.id === pBooking.userId);
        conflicts.push(`Currently Occupied by ${usr ? usr.name : 'Unknown User'} (${new Date(pBooking.startDate).toLocaleDateString('en-IN')} to ${new Date(pBooking.endDate).toLocaleDateString('en-IN')})`);
      } else if (isCurrentOccupantOther) {
        const occId = s.currentUserId || s.seattemporaryuserid;
        const usr = users.find(u => u.id === occId);
        conflicts.push(`Currently Occupied by ${usr ? usr.name : s.tempUserName || 'Current Occupant'}`);
      }

      const activeFlexList = flexibleBookings || [];
      const fBooking = activeFlexList.find((fb: any) => {
        if (fb.userId === selectedMember?.id) return false; // Exclude self
        if ((fb.seatId !== s.id && fb.seatId !== s.seatNumber) || (fb.status !== 'APPROVED' && fb.status !== 'PENDING')) return false;
        return fb.selectedDates && fb.selectedDates.some((d: string) => planDates.includes(d));
      });

      if (fBooking) {
        conflicts.push(`Pre-booked Flexibly by ${fBooking.userName} (${fBooking.status === 'PENDING' ? 'Pending Approval' : 'Approved'})`);
      }

      map[s.id] = {
        isPermanentBooked: !!pBooking || isCurrentOccupantOther || s.status === 'BOOKED',
        isFlexibleBooked: !!fBooking,
        conflicts
      };
    });

    return map;
  }, [seats, bookings, flexibleBookings, activationData.startDate, activationData.endDate, users, selectedMember]);

  const filteredSeats = useMemo(() => {
    const filtered = seats.filter(s => {
        // Exclude locked and maintenance seats completely from membership activation form
        if (s.isLocked || (s as any).isLocked) return false;
        if (s.status === 'MAINTENANCE') return false;

        const matchesCabin = !cabinFilter || cabinFilter === 'ALL' || s?.cabinId === cabinFilter ||
          String(s?.cabinId || '').toUpperCase().replace('CABIN-', '').replace('CABIN ', '').replace('CABIN', '').trim() === 
          String(cabinFilter || '').toUpperCase().replace('CABIN-', '').replace('CABIN ', '').replace('CABIN', '').trim();
        const matchesSearch = !seatSearch || String(s.seatNumber ?? '').toLowerCase().includes(seatSearch.toLowerCase());
        
        // If seatOnlyFreeFilter is active, only show available/vacant seats
        if (seatOnlyFreeFilter) {
          const isExpiredRecently = !!seatsExpiredWithin10Days[s.id];
          const status = seatStatusMap[s.id];
          const isFree = (s.status === 'ACTIVE' || s.currentUserId === selectedMember?.id || isExpiredRecently) && !status?.isPermanentBooked && !status?.isFlexibleBooked;
          return matchesCabin && matchesSearch && isFree;
        }

        return matchesCabin && matchesSearch;
    });
    return sortSeatsSequence(filtered);
  }, [seats, cabinFilter, seatSearch, selectedMember, seatsExpiredWithin10Days, seatOnlyFreeFilter, seatStatusMap]);

  const handleReviewDossier = () => {
    if (!activationData.duration || activationData.duration < 1) {
        setDialogConfig({
            isOpen: true,
            type: 'ERROR',
            title: 'Invalid Duration',
            message: 'माह की अवधि (Duration) कम से कम 1 माह होनी चाहिए।'
        });
        return;
    }

    if (!activationData.startDate || !activationData.endDate || activationData.endDate <= activationData.startDate) {
        setDialogConfig({
            isOpen: true,
            type: 'ERROR',
            title: 'Invalid Date Range',
            message: 'समाप्ति तारीख (End Date), शुरुआती तारीख (Start Date) से आगे होनी चाहिए। कृपया तारीख जांचें।'
        });
        return;
    }

    const totalPaid = (activationData.cashPart || 0) + (activationData.onlinePart || 0);
    if (!activationData.hasInstallments && totalPaid !== activationData.totalValue) {
        setDialogConfig({
            isOpen: true,
            type: 'ERROR',
            title: 'Payment Mismatch',
            message: `नकद + ऑनलाइन राशि (₹${totalPaid}) कुल शुल्क (₹${activationData.totalValue}) के बराबर होनी चाहिए, या किश्त (Installment) मोड चालू करें।`
        });
        return;
    }

    if (!activationData.receiptSerial.trim()) {
        setDialogConfig({
            isOpen: true,
            type: 'ERROR',
            title: 'Serial Number Required',
            message: 'रसीद नंबर (Receipt Serial #) दर्ज करना अनिवार्य है।'
        });
        return;
    }

    if (receiptVerification.status === 'INVALID') {
        setDialogConfig({
            isOpen: true,
            type: 'ERROR',
            title: 'Duplicate Serial',
            message: `यह रसीद नंबर पहले से ${receiptVerification.message?.replace('Used by: ', '')} द्वारा इस्तेमाल किया जा चुका है।`
        });
        return;
    }

    setCurrentStep('DOSSIER_PREVIEW');
  };

  const registryData = useMemo(() => {
    const now = new Date();
    const nowTime = now.getTime();
    const s = debouncedSearch.toLowerCase().trim();
    const seatHistory = MockDb.getSeatHistory() || [];

    // Pre-index bookings by userId for O(1) retrieval
    const bookingsByUserId = new Map<string, Booking[]>();
    for (const b of (bookings || [])) {
      if (b.status === 'APPROVED' || b.status === 'EXPIRED') {
        const arr = bookingsByUserId.get(b.userId);
        if (arr) arr.push(b);
        else bookingsByUserId.set(b.userId, [b]);
      }
    }

    // Pre-index seats by ID, seatNumber and currentUserId for O(1) retrieval
    const seatByIdMap = new Map<string, Seat>();
    const seatByNumberMap = new Map<string, Seat>();
    const curSeatByUserId = new Map<string, Seat>();
    for (const seat of (seats || [])) {
      if (seat?.id) seatByIdMap.set(seat.id, seat);
      if (seat?.seatNumber) seatByNumberMap.set(seat.seatNumber, seat);
      if (seat?.currentUserId) curSeatByUserId.set(seat.currentUserId, seat);
    }

    // Pre-index newest seat history by userId
    const latestSeatHistoryByUserId = new Map<string, any>();
    for (const h of seatHistory) {
      if (!h.userId) continue;
      const existing = latestSeatHistoryByUserId.get(h.userId);
      if (!existing || new Date(h.timestamp).getTime() > new Date(existing.timestamp).getTime()) {
        latestSeatHistoryByUserId.set(h.userId, h);
      }
    }

    const members = (users || []).filter(u => u.role === Role.USER).map(u => {
        const userBookings = bookingsByUserId.get(u.id) || [];
        let latest: Booking | null = null;
        let maxTime = -1;
        for (const b of userBookings) {
          const t = new Date(b.endDate || b.timestamp || 0).getTime();
          if (t > maxTime) {
            maxTime = t;
            latest = b;
          }
        }

        const isActive = latest && new Date(latest.endDate) > now && latest.status === 'APPROVED';

        // Resolve previous/current seat
        let resolvedSeatNumber: string | null = null;
        let resolvedCabinId: string | null = null;

        // 1. Current assigned active seat
        const curSeat = curSeatByUserId.get(u.id);
        if (curSeat) {
          resolvedSeatNumber = curSeat.seatNumber;
          resolvedCabinId = curSeat.cabinId;
        }

        // 2. Latest booking seat
        if (!resolvedSeatNumber && latest?.seatId) {
          const bSeat = seatByIdMap.get(latest.seatId) || seatByNumberMap.get(latest.seatId);
          if (bSeat) {
            resolvedSeatNumber = bSeat.seatNumber;
            resolvedCabinId = bSeat.cabinId;
          } else {
            resolvedSeatNumber = String(latest.seatId);
          }
        }

        // 3. Seat history records (purani seat history)
        if (!resolvedSeatNumber) {
          const lastH = latestSeatHistoryByUserId.get(u.id);
          if (lastH) {
            const hSeat = (lastH.seatId && seatByIdMap.get(lastH.seatId)) ||
                          (lastH.seatId && seatByNumberMap.get(lastH.seatId)) ||
                          (lastH.seatNumber && seatByNumberMap.get(lastH.seatNumber));
            if (hSeat) {
              resolvedSeatNumber = hSeat.seatNumber;
              resolvedCabinId = hSeat.cabinId;
            } else if (lastH.seatId || lastH.seatNumber) {
              resolvedSeatNumber = String(lastH.seatId || lastH.seatNumber);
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
    });
    
    const activeQuery = (searchTerm || debouncedSearch).trim().toLowerCase();
    const filtered = activeQuery ? members.filter(m => 
      fastMultiMatch([
        m.user.name,
        m.user.phone,
        m.seatNumber,
        m.cabinId,
        m.user.username,
        m.user.pin,
        m.user.parentIdname,
        m.user.email
      ], activeQuery)
    ) : members;
    
    const awaitingOrdered = filtered.filter(m => !m.isActive).sort((a, b) => {
        const aExpiredRec = a.latest ? (nowTime - new Date(a.latest.endDate).getTime()) / (1000 * 60 * 60 * 24) : 999999;
        const bExpiredRec = b.latest ? (nowTime - new Date(b.latest.endDate).getTime()) / (1000 * 60 * 60 * 24) : 999999;
        
        const aPri = aExpiredRec >= 0 && aExpiredRec <= 10;
        const bPri = bExpiredRec >= 0 && bExpiredRec <= 10;
        
        if (aPri && !bPri) return -1;
        if (!aPri && bPri) return 1;
        if (aPri && bPri) {
            // Both expired within last 10 days, show more recently expired first
            return new Date(b.latest!.endDate).getTime() - new Date(a.latest!.endDate).getTime();
        }
        
        // Neither expired within 10 days, retain alphabetical sort
        return a.user.name.localeCompare(b.user.name);
    });

    const activeOrdered = filtered.filter(m => m.isActive).sort((a, b) => a.user.name.localeCompare(b.user.name));
    
    return { awaiting: awaitingOrdered, active: activeOrdered };
  }, [users, bookings, seats, debouncedSearch, searchTerm]);

  const matchingSuggestions = useMemo(() => {
    const s = (searchTerm || debouncedSearch).toLowerCase().trim();
    if (!s) return [];
    const now = new Date();
    const seatHistory = MockDb.getSeatHistory();

    return users
      .filter(u => u.role === Role.USER)
      .map(u => {
        const userBookings = bookings.filter(b => b.userId === u.id && (b.status === 'APPROVED' || b.status === 'EXPIRED'));
        const latest = [...userBookings].sort((a, b) => new Date(b.endDate || b.timestamp || 0).getTime() - new Date(a.endDate || a.timestamp || 0).getTime())[0];
        const isActive = latest && new Date(latest.endDate) > now && latest.status === 'APPROVED';

        let resolvedSeatNumber: string | null = null;
        let resolvedCabinId: string | null = null;

        const curSeat = (seats || []).find(seat => seat.currentUserId === u.id);
        if (curSeat) {
          resolvedSeatNumber = curSeat.seatNumber;
          resolvedCabinId = curSeat.cabinId;
        }

        if (!resolvedSeatNumber && latest?.seatId) {
          const bSeat = (seats || []).find(seat => seat.id === latest.seatId || seat.seatNumber === latest.seatId);
          if (bSeat) {
            resolvedSeatNumber = bSeat.seatNumber;
            resolvedCabinId = bSeat.cabinId;
          } else {
            resolvedSeatNumber = String(latest.seatId);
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
              resolvedSeatNumber = hSeat.seatNumber;
              resolvedCabinId = hSeat.cabinId;
            } else if (lastH.seatId || (lastH as any).seatNumber) {
              resolvedSeatNumber = String(lastH.seatId || (lastH as any).seatNumber);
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
        item.user.name.toLowerCase().includes(s) || 
        String(item.user.phone).includes(s) || 
        (item.seatNumber && String(item.seatNumber).toLowerCase().includes(s)) ||
        (item.user.username && item.user.username.toLowerCase().includes(s)) ||
        (item.user.parentIdname && item.user.parentIdname.toLowerCase().includes(s)) ||
        (item.user.pin && String(item.user.pin).includes(s))
      )
      .slice(0, 8);
  }, [users, bookings, seats, debouncedSearch]);

  const handleExecuteSync = async () => {
    if (!selectedMember) return;
    const selectedBook = (openBooks || []).find(b => b.id === activationData.receiptBookId) || (openBooks || [])[0];
    if (!activationData.receiptSerial) {
        setDialogConfig({ isOpen: true, type: 'ERROR', title: 'Registry Collision', message: 'Serial # is required.' });
        return;
    }

    if (isSubmitting) return;
    setIsSubmitting(true);

    const type: BookingType = activationData.membershipClass === 'TEMPORARY' ? 'TEMPORARY' : (isExtensionMode ? 'RENEWAL' : 'NEW');
    const seatId = activationData.membershipClass === 'TEMPORARY'
      ? ''
      : (activationData.seatId || (seats || []).find(s => s.currentUserId === selectedMember.id)?.id || '');
    const totalFee = activationData.totalValue;
    const currentPaid = activationData.cashPart + activationData.onlinePart;
    const dueAmount = activationData.hasInstallments ? Math.max(0, totalFee - currentPaid) : 0;
    
    // Snapshot active values for background upload
    const currentMemberObj = selectedMember;
    const currentSerial = activationData.receiptSerial;
    const currentBookId = selectedBook?.id || activationData.receiptBookId || 'rb-main-2025';
    const currentBookName = selectedBook?.name || 'General Admission & Renewal Ledger (Book #1)';
    const currentMode = activationData.paymentMode;
    const currentClass = activationData.membershipClass;
    const currentStart = activationData.startDate;
    const currentEnd = activationData.endDate;
    const currentCash = activationData.cashPart;
    const currentOnline = activationData.onlinePart;
    const currentHasInst = activationData.hasInstallments;
    const currentInstDue = activationData.installmentDueDate;
    const currentInstNotes = activationData.installmentNotes;
    const currentCustomTime = activationData.customTimestamp;

    // 1. INSTANT NEXT PAGE OPENING - Optimistic booking created immediately with 0 delay!
    const optimisticBookingId = 'BK_' + Date.now();
    const optimisticBooking: Booking = {
        id: optimisticBookingId,
        userId: currentMemberObj.id,
        seatId: seatId || '',
        status: 'APPROVED',
        bookingType: type,
        timestamp: currentCustomTime ? currentCustomTime + ":00.000Z" : MockDb.getISTDate(),
        startDate: currentStart,
        endDate: currentEnd,
        amount: currentPaid,
        cashAmount: currentCash,
        onlineAmount: currentOnline,
        receiptNo: currentSerial,
        receiptBookId: currentBookId,
        receiptBookName: currentBookName,
        paymentMode: currentMode,
        approvedBy: currentUser.id,
        memberstypetp: currentClass,
        hasInstallments: currentHasInst,
        totalFeeAmount: totalFee,
        paidAmount: currentPaid,
        dueAmount: dueAmount,
        nextDueDate: currentHasInst ? (currentInstDue || undefined) : undefined,
        installmentStatus: currentHasInst ? (dueAmount === 0 ? 'PAID_IN_FULL' : 'PENDING_DUE') : undefined,
        installmentNotes: currentHasInst ? (currentInstNotes || undefined) : undefined
    };

    setLastCreatedBooking(optimisticBooking);
    setBgSyncMemberName(currentMemberObj.name);
    setBgSyncStatus('SYNCING');
    setBgSyncMessage('ऑनलाइन शीट में अपलोड बैकग्राउंड में जारी है... (Background upload in progress)');
    clearActivationDraft();

    try {
        // 1. Update local memory & localStorage immediately (<2ms) so all dashboards show the entry right away
        const booking = await MockDb.requestBooking(
            currentMemberObj.id, 
            seatId, 
            type, 
            currentCustomTime ? currentCustomTime + ":00.000Z" : undefined,
            currentUser.id,
            true // skipInitialSync = true so only the final APPROVED booking is synced once!
        );

        await MockDb.approveBooking(booking.id, currentUser.id, {
            userId: currentMemberObj.id,
            seatId,
            bookingType: type,
            startDate: currentStart, 
            endDate: currentEnd, 
            cashAmount: currentCash,
            onlineAmount: currentOnline, 
            amount: currentPaid,
            receiptNo: currentSerial, 
            receiptBookId: currentBookId,
            receiptBookName: currentBookName,
            paymentMode: currentMode,
            memberstypetp: currentClass,
            hasInstallments: currentHasInst,
            totalFeeAmount: totalFee,
            paidAmount: currentPaid,
            dueAmount: dueAmount,
            nextDueDate: currentHasInst ? (currentInstDue || undefined) : undefined,
            installmentStatus: currentHasInst ? (dueAmount === 0 ? 'PAID_IN_FULL' : 'PENDING_DUE') : 'PAID_IN_FULL',
            installmentNotes: currentHasInst ? (currentInstNotes || undefined) : undefined
        });

        if (seatId) {
            const activeFlexList = flexibleBookings || [];
            const userPendingFlex = activeFlexList.find((fb: any) => 
                fb.userId === currentMemberObj.id && 
                fb.seatId === seatId && 
                fb.status === 'PENDING'
            );
            if (userPendingFlex) {
                await MockDb.approveFlexibleBooking(userPendingFlex.id, currentUser.id, { seatId });
            }
        }

        const updatedBookings = await MockDb.getBookings();
        const finalBooking = (updatedBookings || []).find(b => b.id === booking.id) || booking;
        if (finalBooking) {
            setLastCreatedBooking(finalBooking);
        }

        // Save this Admin's last used receipt serial to persistent local storage
        if (typeof window !== 'undefined' && currentUser?.id && currentSerial) {
          try {
            localStorage.setItem(`super100_last_receipt_${currentUser.id}`, String(currentSerial).trim());
          } catch (_) {}
        }

        setIsSubmitting(false);
        setCurrentStep('SYNC_COMPLETE');

        try {
            window.scrollTo({ top: 0, behavior: 'smooth' });
        } catch {}

        if (onRefresh) {
            await onRefresh();
        }

        // 2. Flush online cloud queue in background and update banner status
        setTimeout(async () => {
            try {
                await MockDb.processSyncQueue(false);
                setBgSyncStatus('SUCCESS');
                setBgSyncMessage('ऑनलाइन शीट में 100% सफलतापूर्वक अपलोड हो गया (Cloud Sheet Synced & Live)');
            } catch {
                setBgSyncStatus('SUCCESS');
                setBgSyncMessage('लोकल कैश में सुरक्षित एवं बैकग्राउंड सिंक सक्रिय (Saved & Queued)');
            }
        }, 80);
    } catch (err: any) {
        console.error("Activation sync error:", err);
        setIsSubmitting(false);
        setCurrentStep('SYNC_COMPLETE');
        setBgSyncStatus('ERROR');
        setBgSyncMessage(err?.message || 'बैकग्राउंड अपलोड में समस्या, कतार में सुरक्षित (Retrying sync)');
    }
  };

  const handleWhatsAppDispatch = () => {
    if (!selectedMember) return;
    const appLink = appSettings?.Sharelink || window.location.origin;
    const customTemplates = getStoredWhatsAppTemplates();
    const allocatedSeatObj = seats.find(s => s.id === activationData.seatId || s.seatNumber === activationData.seatId);
    const seatNum = allocatedSeatObj ? allocatedSeatObj.seatNumber : (activationData.seatId || 'Assigned Seat');
    const cabinName = allocatedSeatObj?.cabinId ? `Cabin ${allocatedSeatObj.cabinId}` : 'Main Hall';
    
    let msg = '';
    if (customTemplates && customTemplates.activation) {
      msg = compileWhatsAppTemplate(customTemplates.activation, {
        libraryName: (appSettings?.app_name || 'SUPER 100 LIBRARY').toUpperCase(),
        name: selectedMember.name,
        phone: selectedMember.phone,
        username: selectedMember.username || selectedMember.phone,
        pin: selectedMember.pin,
        receiptNo: activationData.receiptSerial,
        amount: activationData.totalValue,
        paymentMode: activationData.paymentMode,
        plan: `${activationData.duration} Month(s) Plan`,
        seatNumber: seatNum,
        cabin: cabinName,
        startDate: new Date(activationData.startDate).toLocaleDateString('en-GB'),
        endDate: new Date(activationData.endDate).toLocaleDateString('en-GB'),
        expiryDate: new Date(activationData.endDate).toLocaleDateString('en-GB'),
        portalLink: appLink,
        helpline: appSettings?.owner_contact_phone || '9876543210',
        approverName: currentUser.name || 'Management Desk'
      });
    }

    if (!msg) {
      msg = `
*${appSettings?.app_name?.toUpperCase() || 'SUPER 100'} - OFFICIAL RECEIPT*
-----------------------------------------
Hello *${selectedMember.name.toUpperCase()}*,
Your membership has been successfully activated.

📜 *TRANSACTION DETAILS:*
• Receipt No: *#${activationData.receiptSerial}*
• Date: ${new Date().toLocaleDateString()}
• Amount: *₹${activationData.totalValue}*
• Mode: ${activationData.paymentMode}

🔑 *ACCESS PARAMETERS:*
• System ID: *${selectedMember.username}*
• Secure PIN: *${selectedMember.pin}*
• Valid Until: *${new Date(activationData.endDate).toLocaleDateString()}*

📊 *REGISTRY INFO:*
• Authorized By: ${currentUser.name}
• Status: *PAID & APPROVED*

🔗 *MEMBER PORTAL:*
${appLink}

_Thank you for being a part of our community!_
-----------------------------------------
      `.trim();
    }

    const cleanPhone = String(selectedMember.phone).replace(/\D/g, '');
    const finalPhone = cleanPhone.length === 10 ? '91' + cleanPhone : cleanPhone;
    window.open(`https://wa.me/${finalPhone}?text=${encodeURIComponent(msg)}`, '_blank');
  };


  const handleDownloadJpg = async () => {
    if (!lastCreatedBooking) return;
    const element = document.getElementById('receipt-printable-area');
    if (!element) return;

    setIsGenerating(true);
    try {
      await safeHtml2Jpg(element, {
        filename: `Receipt_${lastCreatedBooking.receiptNo || 'Sync'}.jpg`,
        scale: 2,
        quality: 0.92,
        backgroundColor: '#ffffff'
      });
    } catch (err: any) {
      console.error("JPG Export Error:", err);
    } finally {
      setIsGenerating(false);
    }
  };

  const handleDownloadIdCard = async () => {
    if (!selectedMember || !lastCreatedBooking) return;
    const element = document.getElementById('member-id-card-area');
    if (!element) return;

    setIsGenerating(true);
    try {
      await safeHtml2Jpg(element, {
        filename: `ID_Card_${selectedMember.username || selectedMember.id.substring(0, 8)}.jpg`,
        scale: 2,
        quality: 0.92,
        backgroundColor: '#ffffff'
      });
    } catch (err) {
      console.error("ID Card Export Error:", err);
    } finally {
      setIsGenerating(false);
    }
  };

  const handleDownloadBoth = async () => {
    if (!lastCreatedBooking || !selectedMember) return;
    setIsGenerating(true);
    try {
      const receiptElement = document.getElementById('receipt-printable-area');
      if (receiptElement) {
        await safeHtml2Jpg(receiptElement, {
          filename: `Receipt_${lastCreatedBooking.receiptNo || 'Sync'}.jpg`,
          scale: 2.5,
          quality: 0.95,
          backgroundColor: '#ffffff'
        });
      }

      const idCardElement = document.getElementById('member-id-card-area');
      if (idCardElement) {
        await safeHtml2Jpg(idCardElement, {
          filename: `ID_Card_${selectedMember.username || selectedMember.id.substring(0, 8)}.jpg`,
          scale: 2,
          quality: 0.92,
          backgroundColor: '#ffffff'
        });
      }
    } catch (err) {
      console.error("Dual Download Error:", err);
    } finally {
      setIsGenerating(false);
    }
  };

  const fullDirectoryList = activeTab === 'AWAITING' ? registryData.awaiting : registryData.active;
  const activationBatch = useIncrementalBatchList(fullDirectoryList, {
    batchSize: 10,
    searchQuery: searchTerm || debouncedSearch,
    resetKey: activeTab
  });

  if (isMounting) {
    return (
      <div className="w-full max-w-7xl mx-auto py-2">
        <MembershipHubSkeleton theme={theme} />
      </div>
    );
  }

  if (currentStep === 'DIRECTORY') {
    const fullList = fullDirectoryList;
    const slicedList = activationBatch.visibleItems;
    return (
        <div className="w-full max-w-full space-y-4 sm:space-y-6 animate-in fade-in duration-500 pb-20 px-0 sm:px-1 pt-1">
            <AlertDialog config={dialogConfig} onClose={() => setDialogConfig({...dialogConfig, isOpen: false})} theme={theme} />

            {/* BACKGROUND CLOUD SYNC LIVE STATUS BANNER */}
            {bgSyncStatus === 'SYNCING' && (
                <div className="p-3 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-between gap-3 text-amber-500 text-xs font-bold animate-pulse">
                    <div className="flex items-center gap-2">
                        <Loader2 className="w-4 h-4 animate-spin shrink-0 text-amber-500" />
                        <span>पिछले सदस्य ({bgSyncMemberName || 'सदस्य'}) की एंट्री ऑनलाइन शीट में बैकग्राउंड में अपलोड हो रही है... आप बिना रुके नए सदस्य की एंट्री करें!</span>
                    </div>
                    <span className="text-[9.5px] px-2.5 py-1 rounded-full bg-amber-500/20 uppercase font-black tracking-wider shrink-0">
                        ☁️ Uploading Online
                    </span>
                </div>
            )}
            {bgSyncStatus === 'SUCCESS' && (
                <div className="p-2.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-between gap-3 text-emerald-600 dark:text-emerald-400 text-xs font-bold animate-in fade-in">
                    <div className="flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                        <span>पिछले सदस्य ({bgSyncMemberName || 'सदस्य'}) का डेटा ऑनलाइन शीट में सफलतापूर्वक 100% अपलोड हो गया है।</span>
                    </div>
                    <button 
                        type="button" 
                        onClick={() => setBgSyncStatus('IDLE')}
                        className="text-[10px] font-black uppercase text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer"
                    >
                        ✕ Dismiss
                    </button>
                </div>
            )}
            <div className="flex flex-col sm:flex-row justify-between items-stretch sm:items-center gap-3 w-full">
                {/* Saved Form Style Customizer outside in Membership Hub — Single-Line Compact Mobile */}
                <div className="flex items-center gap-1 sm:gap-2 flex-nowrap w-full sm:w-auto min-w-0 overflow-x-auto scrollbar-none">
                    <span className="text-[10px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1 shrink-0" title="Form Style">
                        <Sliders className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-brand-500 shrink-0" />
                        <span className="hidden sm:inline">Form Style:</span>
                    </span>
                    <div className="inline-flex flex-nowrap items-center p-0.5 sm:p-1 bg-slate-200/80 dark:bg-neutral-800 rounded-xl sm:rounded-2xl border border-slate-300/80 dark:border-neutral-700/80 shadow-xs gap-0.5 flex-1 sm:flex-initial min-w-0">
                        <button
                            type="button"
                            onClick={() => handleSetFormLayoutMode('DIAMOND')}
                            className={`flex-1 sm:flex-initial justify-center px-1.5 py-1 sm:px-2.5 sm:py-1.5 rounded-lg sm:rounded-xl text-[9px] sm:text-[11px] font-black uppercase tracking-tight sm:tracking-wide transition-all flex items-center gap-0.5 sm:gap-1 cursor-pointer whitespace-nowrap shrink-0 ${
                                formLayoutMode === 'DIAMOND'
                                    ? 'bg-gradient-to-r from-cyan-600 to-blue-600 text-white shadow-sm'
                                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                            }`}
                            title="Diamond Full-Width Style (फुल स्क्रीन चमकदार स्टाइल)"
                        >
                            <Diamond className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
                            <span>Diamond<span className="hidden sm:inline"> Full</span></span>
                        </button>
                        <button
                            type="button"
                            onClick={() => handleSetFormLayoutMode('CLASSIC')}
                            className={`flex-1 sm:flex-initial justify-center px-1.5 py-1 sm:px-2.5 sm:py-1.5 rounded-lg sm:rounded-xl text-[9px] sm:text-[11px] font-black uppercase tracking-tight sm:tracking-wide transition-all flex items-center gap-0.5 sm:gap-1 cursor-pointer whitespace-nowrap shrink-0 ${
                                formLayoutMode === 'CLASSIC'
                                    ? 'bg-white dark:bg-neutral-900 text-brand-600 dark:text-brand-400 shadow-sm ring-1 ring-black/5 dark:ring-white/10'
                                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                            }`}
                            title="Classic Split View (साइड समरी के साथ)"
                        >
                            <ScrollText className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
                            <span>Split</span>
                        </button>
                        <button
                            type="button"
                            onClick={() => handleSetFormLayoutMode('COMPACT')}
                            className={`flex-1 sm:flex-initial justify-center px-1.5 py-1 sm:px-2.5 sm:py-1.5 rounded-lg sm:rounded-xl text-[9px] sm:text-[11px] font-black uppercase tracking-tight sm:tracking-wide transition-all flex items-center gap-0.5 sm:gap-1 cursor-pointer whitespace-nowrap shrink-0 ${
                                formLayoutMode === 'COMPACT'
                                    ? 'bg-emerald-600 text-white shadow-sm'
                                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                            }`}
                            title="Compact Rapid Entry (तेज़ एंट्री कॉम्पैक्ट फॉर्म)"
                        >
                            <Zap className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
                            <span>Compact</span>
                        </button>
                        <button
                            type="button"
                            onClick={() => handleSetFormLayoutMode('WIZARD')}
                            className={`flex-1 sm:flex-initial justify-center px-1.5 py-1 sm:px-2.5 sm:py-1.5 rounded-lg sm:rounded-xl text-[9px] sm:text-[11px] font-black uppercase tracking-tight sm:tracking-wide transition-all flex items-center gap-0.5 sm:gap-1 cursor-pointer whitespace-nowrap shrink-0 ${
                                formLayoutMode === 'WIZARD'
                                    ? 'bg-brand-600 text-white shadow-sm'
                                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                            }`}
                            title="Step-by-Step Wizard (हर स्टेप अलग पेज)"
                        >
                            <Layers className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
                            <span>Wizard</span>
                        </button>
                    </div>
                    {formLayoutMode === 'DIAMOND' && (
                        <button
                            type="button"
                            onClick={handleToggleDiamondShine}
                            className={`px-1.5 py-1 sm:px-2.5 sm:py-1.5 rounded-lg sm:rounded-xl text-[9px] sm:text-[10.5px] font-black uppercase tracking-tight sm:tracking-wider border transition-all flex items-center gap-0.5 sm:gap-1 cursor-pointer whitespace-nowrap shrink-0 ${
                                diamondShineEnabled
                                    ? 'bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 border-cyan-500/40'
                                    : 'bg-slate-100 dark:bg-neutral-800 text-slate-600 dark:text-slate-400 border-slate-300 dark:border-neutral-700'
                            }`}
                            title="Diamond Shine चमक चालू या बंद करें (Saved)"
                        >
                            <Sparkles className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
                            <span><span className="hidden sm:inline">Shine: </span>{diamondShineEnabled ? 'ON' : 'OFF'}</span>
                        </button>
                    )}
                </div>

                <div className="flex items-center gap-2 w-full sm:w-96">
                    <div className="relative flex-1">
                        <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 opacity-30" />
                        <input 
                            type="text" 
                            placeholder="Search registry..." 
                            className={inputClass + " pl-11 pr-11 shadow-lg h-12 w-full"} 
                            value={searchTerm} 
                            onChange={(e) => {
                                setSearchTerm(e.target.value);
                                setShowSearchSuggestions(true);
                            }}
                            onFocus={() => setShowSearchSuggestions(true)}
                        />
                        {searchTerm && (
                            <button 
                                type="button"
                                onClick={() => {
                                    clearSearch();
                                    setShowSearchSuggestions(false);
                                }} 
                                className="absolute right-3.5 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-gray-400 hover:text-red-500 hover:bg-red-500/10 active:scale-95 transition-all cursor-pointer z-10"
                                title="Clear search"
                            >
                                <X className="w-4 h-4" />
                            </button>
                        )}

                        <SearchSuggestionsPopover
                            isOpen={showSearchSuggestions && Boolean(searchTerm.trim())}
                            isLoading={isSearchLoading}
                            theme={theme}
                            title="Registry Matches"
                            totalCount={matchingSuggestions.length}
                            onClose={() => setShowSearchSuggestions(false)}
                            onViewDetailsBelow={() => {
                                setShowSearchSuggestions(false);
                                memberListContainerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                            }}
                        >
                            {matchingSuggestions.map(({ user, latest, isActive, seatNumber, cabinId, endDate }) => (
                                <button
                                    key={user.id}
                                    type="button"
                                    onClick={() => {
                                        setShowSearchSuggestions(false);
                                        startActivationFlow(user);
                                    }}
                                    className={`w-full text-left px-4 py-3 flex items-center justify-between border-b last:border-b-0 transition-all hover:bg-brand-500/10 cursor-pointer ${
                                        (theme === 'DARK' || theme === 'ROYAL' || theme === 'LUXURY')
                                            ? 'border-zinc-800/40 text-zinc-100 hover:text-brand-400' 
                                            : 'border-slate-100 text-slate-750 hover:bg-brand-50 hover:text-brand-600'
                                    }`}
                                >
                                    <div className="flex items-center gap-3 min-w-0">
                                        <div className="w-10 h-12 rounded-xl overflow-hidden border border-brand-500/40 shrink-0 shadow-xs bg-slate-100 dark:bg-neutral-800">
                                            <StudentPassportThumbnail
                                                photoUrl={user.photoUrl}
                                                name={user.name}
                                                theme={theme}
                                                className="w-full h-full"
                                                shape="passport"
                                                showBadge={false}
                                            />
                                        </div>
                                        <div className="min-w-0">
                                            <div className="flex items-center gap-2 flex-wrap">
                                                <p className="font-extrabold text-xs truncate uppercase leading-tight text-gray-900 dark:text-gray-100">{user.name}</p>
                                                {seatNumber ? (
                                                    <span className="text-[8.5px] font-black px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/20">
                                                        🪑 #{seatNumber} {cabinId ? `(${cabinId})` : ''}
                                                    </span>
                                                ) : (
                                                    <span className="text-[8px] font-bold px-1.5 py-0.5 rounded bg-black/5 dark:bg-white/5 text-gray-400">
                                                        No Seat
                                                    </span>
                                                )}
                                            </div>
                                            <div className="flex flex-wrap items-center gap-1.5 mt-1">
                                                <span className="text-[8px] font-bold px-1.5 py-0.5 rounded bg-black/10 dark:bg-white/10 text-gray-600 dark:text-gray-400">
                                      📞 {user.phone}
                                                </span>
                                                {endDate && (() => {
                                                    const diff = getDayDifferenceFromToday(endDate);
                                                    return (
                                                        <span className={`text-[8px] font-black px-1.5 py-0.5 rounded border ${
                                                            isActive 
                                                                ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/20' 
                                                                : 'bg-red-500/10 text-red-600 dark:text-red-400 border-red-500/20'
                                                        }`}>
                                                            📅 {isActive ? 'Valid:' : 'End:'} {formatDayDateMonthYear(endDate)}
                                                            {diff && diff.diffDays > 0 ? ` (${diff.diffDays} दिन बाद फीस)` : ''}
                                                        </span>
                                                    );
                                                })()}
                                                {user.pin && (
                                                    <span className="text-[8px] font-mono font-bold px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                                                        PIN: {user.pin}
                                                    </span>
                                                )}
                                            </div>
                                        </div>
                                    </div>
                                    <div className="flex flex-col items-end shrink-0 pl-2">
                                        <span className={`text-[8px] font-black uppercase tracking-wider px-2 py-0.5 rounded leading-none ${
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
                    <button 
                        onClick={startScanner} 
                        className="w-12 h-12 rounded-2xl bg-brand-600 hover:bg-brand-700 text-white flex items-center justify-center shadow-lg active:scale-95 transition-all shrink-0"
                        title="Scan QR/Bar Code"
                    >
                        <Scan className="w-4.5 h-4.5" />
                    </button>
                </div>
            </div>
            
            {isScannerOpen && (
                <div className="fixed inset-0 bg-black/95 backdrop-blur-2xl z-[150] flex items-center justify-center p-6 animate-in fade-in duration-300">
                    <div className="w-full max-w-md space-y-8">
                        <div className="flex justify-between items-center text-white">
                            <h2 className="font-black text-2xl uppercase tracking-tighter flex items-center gap-3"><Camera className="w-8 h-8 text-brand-500" /> Identity Matrix Scan</h2>
                            <button onClick={stopScanner} className="p-4 bg-white/10 rounded-full hover:bg-white/20 transition-all"><X className="w-6 h-6" /></button>
                        </div>
                        <div className="relative aspect-square w-full rounded-[60px] overflow-hidden border-4 border-white/10 bg-black flex items-center justify-center shadow-2xl">
                            <div id={scannerContainerId} className="w-full h-full"></div>
                            {isCameraLoading && (
                                <div className="absolute inset-0 flex flex-col items-center justify-center gap-6 text-white bg-black/70 backdrop-blur-md">
                                    <Loader2 className="w-12 h-12 animate-spin text-brand-500" />
                                    <p className="text-[10px] font-black uppercase tracking-[0.4em] opacity-50">Syncing Optical Grid...</p>
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            )}

            <div ref={memberListContainerRef} className="scroll-mt-6 flex flex-col sm:flex-row items-center justify-between gap-2 sm:gap-3 bg-gray-100/60 dark:bg-white/5 border border-gray-200/80 dark:border-white/10 p-1.5 sm:p-2.5 rounded-2xl sm:rounded-3xl shadow-inner min-w-0 w-full">
                <div className="flex p-0.5 sm:p-1 rounded-xl sm:rounded-2xl bg-white/80 dark:bg-black/30 border border-gray-200/60 dark:border-white/5 w-full sm:w-auto min-w-0 sm:min-w-[280px]">
                    <button onClick={() => setActiveTab('AWAITING')} className={`flex-1 px-3 py-1.5 sm:px-4 sm:py-2.5 rounded-lg sm:rounded-xl text-[9.5px] sm:text-[10px] font-black uppercase tracking-wider sm:tracking-widest transition-all flex items-center justify-center gap-1.5 sm:gap-2 cursor-pointer whitespace-nowrap ${activeTab === 'AWAITING' ? 'bg-brand-600 text-white shadow-lg' : 'opacity-60 hover:opacity-100'}`}><UserPlus className="w-3.5 h-3.5 shrink-0" /> Awaiting ({registryData.awaiting.length})</button>
                    <button onClick={() => setActiveTab('ACTIVE')} className={`flex-1 px-3 py-1.5 sm:px-4 sm:py-2.5 rounded-lg sm:rounded-xl text-[9.5px] sm:text-[10px] font-black uppercase tracking-wider sm:tracking-widest transition-all flex items-center justify-center gap-1.5 sm:gap-2 cursor-pointer whitespace-nowrap ${activeTab === 'ACTIVE' ? 'bg-indigo-600 text-white shadow-lg' : 'opacity-60 hover:opacity-100'}`}><ShieldCheck className="w-3.5 h-3.5 shrink-0" /> Active ({registryData.active.length})</button>
                </div>

                {/* Persistent Card & Photo Style Switcher — Single-Line Compact Mobile */}
                <div className="flex items-center gap-1 sm:gap-1.5 flex-nowrap justify-between sm:justify-center w-full sm:w-auto min-w-0 overflow-x-auto scrollbar-none">
                    <span className="text-[9px] font-black uppercase tracking-wider opacity-60 hidden md:inline mr-1 shrink-0">Photo Style:</span>
                    {([
                        { id: 'STANDARD', shortLabel: '🪪 Standard', extraLabel: '' },
                        { id: 'BIG_PORTRAIT', shortLabel: '🖼️ Big Photo', extraLabel: ' Card' },
                        { id: 'SPLIT_PASS', shortLabel: '💳 Split ID', extraLabel: ' Pass' },
                    ] as const).map(st => (
                        <button
                            key={st.id}
                            type="button"
                            onClick={() => setHubCardStyle(st.id)}
                            className={`flex-1 sm:flex-initial px-1.5 py-1 sm:px-3 sm:py-2 rounded-lg sm:rounded-xl text-[9px] sm:text-[10px] font-black uppercase tracking-tight sm:tracking-wider transition-all cursor-pointer border whitespace-nowrap shrink-0 text-center ${
                                hubCardStyle === st.id
                                    ? 'bg-emerald-600 text-white border-emerald-500 shadow-md'
                                    : 'bg-white/70 dark:bg-white/5 border-gray-200 dark:border-white/10 opacity-75 hover:opacity-100'
                            }`}
                        >
                            {st.shortLabel}
                            {st.extraLabel && <span className="hidden sm:inline">{st.extraLabel}</span>}
                        </button>
                    ))}
                    <span className="text-[8px] sm:text-[8.5px] font-black uppercase tracking-tight sm:tracking-wider px-1.5 py-1 sm:px-2 sm:py-1 rounded-lg bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/25 whitespace-nowrap shrink-0">
                        ✓<span className="hidden sm:inline"> Style</span> Saved
                    </span>
                </div>
            </div>

            <div className={`grid gap-5 ${
                hubCardStyle === 'SPLIT_PASS'
                    ? 'grid-cols-1 lg:grid-cols-2'
                    : 'grid-cols-1 md:grid-cols-2 lg:grid-cols-3'
            }`}>
                {slicedList.map(({ user, latest, isActive, seatNumber, cabinId, endDate }) => {
                    const isExpiredRecently = !isActive && latest && (() => {
                        const diffTime = new Date().getTime() - new Date(latest.endDate).getTime();
                        const diffDays = Math.floor(diffTime / (1000 * 60 * 60 * 24));
                        return diffDays >= 0 && diffDays <= 10;
                    })();

                    const handleZoomPhoto = (e: React.MouseEvent) => {
                        e.stopPropagation();
                        if (user.photoUrl) {
                            openStudentPhotoLightbox({
                                photoUrl: user.photoUrl,
                                studentName: user.name,
                                studentPhone: user.phone,
                                seatNumber: seatNumber || undefined,
                                cabinId: cabinId || undefined,
                                expiryDate: endDate || undefined,
                                status: isActive ? 'LIVE' : latest ? 'EXPIRED' : 'NEW',
                                user
                            });
                        }
                    };

                    if (hubCardStyle === 'SPLIT_PASS') {
                        return (
                            <Card
                                key={user.id}
                                theme={theme}
                                className={`group border-2 p-0 overflow-hidden hover:scale-[1.01] transition-all shadow-md rounded-2xl flex flex-row ${
                                    isActive ? 'border-indigo-500/30' : isExpiredRecently ? 'border-red-500/40 bg-red-500/[0.02]' : 'border-gray-200/60 dark:border-white/10'
                                }`}
                            >
                                {/* Left Tall Photo Column */}
                                <div
                                    onClick={handleZoomPhoto}
                                    title={user.photoUrl ? "बड़ा फोटो देखें (Click to view full photo)" : user.name}
                                    className="w-28 sm:w-36 min-h-[190px] relative shrink-0 cursor-pointer group/cardphoto bg-slate-100 dark:bg-neutral-800 border-r border-gray-200/60 dark:border-white/10 overflow-hidden"
                                >
                                    <StudentPassportThumbnail
                                        photoUrl={user.photoUrl}
                                        name={user.name}
                                        theme={theme}
                                        className="w-full h-full object-cover"
                                        shape="square"
                                        showBadge={true}
                                    />
                                    {user.photoUrl && (
                                        <div className="absolute inset-0 bg-black/40 opacity-0 group-hover/cardphoto:opacity-100 transition-opacity flex items-center justify-center text-white">
                                            <ZoomIn className="w-6 h-6 drop-shadow-md text-amber-300" />
                                        </div>
                                    )}
                                    <div className="absolute top-2 left-2">
                                        <Badge status={isActive ? 'LIVE' : latest ? 'EXPIRED' : 'NEW'} />
                                    </div>
                                </div>

                                {/* Right Content Column */}
                                <div className="flex-1 p-4 flex flex-col justify-between min-w-0">
                                    <div>
                                        <div className="flex items-start justify-between gap-2 mb-2.5">
                                            <div className="min-w-0">
                                                <h4 className="font-black text-sm sm:text-base truncate uppercase text-gray-900 dark:text-white leading-tight">{user.name}</h4>
                                                <p className="text-[10px] font-bold opacity-60 uppercase tracking-wider mt-0.5">📞 {user.phone}</p>
                                            </div>
                                            {isExpiredRecently && (
                                                <span className="text-[7.5px] font-black uppercase text-red-700 bg-red-100 dark:bg-red-950/40 dark:text-red-400 px-2 py-0.5 rounded-md border border-red-200/50 animate-pulse tracking-wide leading-none shrink-0">
                                                    Priority
                                                </span>
                                            )}
                                        </div>

                                        <div className="space-y-1.5 mb-3">
                                            <div className={`px-2.5 py-1.5 rounded-xl border flex items-center justify-between text-xs ${
                                                seatNumber
                                                    ? 'bg-amber-500/10 border-amber-500/25 text-amber-900 dark:text-amber-200'
                                                    : 'bg-slate-100/70 dark:bg-neutral-800/60 border-slate-200/60 dark:border-neutral-700/60 text-slate-500 dark:text-slate-400'
                                            }`}>
                                                <span className="font-black text-[11px] truncate text-gray-900 dark:text-white">
                                                    🪑 {seatNumber ? `Seat #${seatNumber} ${cabinId ? `(${cabinId})` : ''}` : 'No Seat Assigned'}
                                                </span>
                                                {seatNumber && (
                                                    <span className="text-[8px] font-mono font-black uppercase px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-800 dark:text-amber-200 shrink-0">
                                                        {isActive ? 'ACTIVE' : 'HIST'}
                                                    </span>
                                                )}
                                            </div>

                                            <div className={`px-2.5 py-1.5 rounded-xl border flex flex-col gap-1 text-xs ${
                                                endDate
                                                    ? isActive
                                                        ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-900 dark:text-emerald-200'
                                                        : 'bg-rose-500/10 border-rose-500/25 text-rose-900 dark:text-rose-200'
                                                    : 'bg-indigo-500/10 border-indigo-500/25 text-indigo-900 dark:text-indigo-200'
                                            }`}>
                                                <div className="flex items-center justify-between gap-1">
                                                    <span className={`font-black text-[11px] truncate ${isActive ? 'text-emerald-700 dark:text-emerald-300' : endDate ? 'text-rose-600 dark:text-rose-400' : 'text-indigo-700 dark:text-indigo-300'}`}>
                                                        📅 {endDate ? formatDayDateMonthYear(endDate) : 'No Prior Plan'}
                                                    </span>
                                                </div>
                                                {endDate && (() => {
                                                    const diff = getDayDifferenceFromToday(endDate);
                                                    if (!diff) return null;
                                                    return (
                                                        <span className="text-[9px] font-extrabold opacity-90 truncate">
                                                            {diff.status === 'EXPIRED' ? '⚠️ ' : diff.status === 'TODAY' ? '⏰ ' : '✅ '}{diff.labelHindi}
                                                        </span>
                                                    );
                                                })()}
                                            </div>
                                        </div>
                                    </div>

                                    <div className="flex flex-col gap-1.5">
                                        <button
                                            onClick={() => startActivationFlow(user)}
                                            disabled={appSettings?.gov?.extensionRequestPageLock && currentUser.role === Role.ADMIN && !!latest}
                                            className={`w-full py-2.5 rounded-xl text-white font-black text-[9.5px] uppercase tracking-widest flex items-center justify-center gap-2 transition-all cursor-pointer ${
                                                isActive ? 'bg-indigo-600 hover:bg-indigo-700' : isExpiredRecently ? 'bg-red-600 hover:bg-red-700' : 'bg-brand-600 hover:bg-brand-700'
                                            } shadow-md active:scale-95 disabled:opacity-30 disabled:cursor-not-allowed`}
                                        >
                                            {isActive ? <RefreshCw className="w-3.5 h-3.5" /> : <ShieldCheck className="w-3.5 h-3.5" />}
                                            {isActive ? 'Extend Plan' : latest ? 'Renew Plan' : 'Activate Identity'}
                                        </button>
                                        {(!latest || isEligibleForQuickRenew(endDate)) && !(appSettings?.gov?.extensionRequestPageLock && currentUser.role === Role.ADMIN && !!latest) && (
                                            <button
                                                type="button"
                                                onClick={() => openQuickRenewModal(user, latest || null, { forceOpen: true })}
                                                className="w-full py-2 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:brightness-110 text-slate-950 font-black text-[9.5px] uppercase tracking-wider flex items-center justify-center gap-1.5 shadow-sm active:scale-95 transition-all cursor-pointer"
                                                title={latest ? "Optional: सीधे चालू रसीद नंबर और पुरानी तारीख से प्रीव्यू खोलें" : "Optional: नए सदस्य के लिए तेज़ 1-पेज डायरेक्ट एंट्री फॉर्म"}
                                            >
                                                <Zap className="w-3.5 h-3.5 fill-slate-950" />
                                                <span>{latest ? '⚡ Direct Quick Renew' : '⚡ Direct Quick Entry'}</span>
                                            </button>
                                        )}
                                    </div>
                                </div>
                            </Card>
                        );
                    }

                    return (
                        <Card 
                            key={user.id} 
                            theme={theme} 
                            className={`group border-2 p-5 hover:scale-[1.02] transition-all shadow-md rounded-2xl flex flex-col justify-between ${
                                isActive ? 'border-indigo-500/20' : isExpiredRecently ? 'border-red-500/30 bg-red-500/[0.02]' : 'border-gray-150/10'
                            }`}
                        >
                            <div>
                                {hubCardStyle === 'BIG_PORTRAIT' ? (
                                    <div className="flex flex-col items-center text-center mb-4">
                                        <div className="w-full flex items-center justify-between mb-2">
                                            <Badge status={isActive ? 'LIVE' : latest ? 'EXPIRED' : 'NEW'} />
                                            {isExpiredRecently && (
                                                <span className="text-[7.5px] font-black uppercase text-red-700 bg-red-100 dark:bg-red-950/40 dark:text-red-400 px-2 py-0.5 rounded-md border border-red-200/50 animate-pulse tracking-wide leading-none">
                                                    Priority
                                                </span>
                                            )}
                                        </div>
                                        <div
                                            onClick={handleZoomPhoto}
                                            title={user.photoUrl ? "बड़ा फोटो देखें (Click to view full photo)" : user.name}
                                            className="w-28 h-36 sm:w-32 sm:h-40 rounded-2xl overflow-hidden border-2 border-brand-500/50 relative shrink-0 shadow-lg cursor-pointer group/cardphoto hover:scale-105 hover:ring-4 hover:ring-brand-500/30 transition-all bg-slate-100 dark:bg-neutral-800 mb-3"
                                        >
                                            <StudentPassportThumbnail
                                                photoUrl={user.photoUrl}
                                                name={user.name}
                                                theme={theme}
                                                className="w-full h-full"
                                                shape="passport"
                                                showBadge={true}
                                            />
                                            {user.photoUrl && (
                                                <div className="absolute inset-0 bg-black/40 opacity-0 group-hover/cardphoto:opacity-100 transition-opacity flex items-center justify-center text-white">
                                                    <ZoomIn className="w-6 h-6 drop-shadow-md text-amber-300" />
                                                </div>
                                            )}
                                        </div>
                                        <h4 className="font-black text-base truncate max-w-full uppercase text-gray-900 dark:text-white leading-tight">{user.name}</h4>
                                        <p className="text-[10px] font-bold opacity-60 uppercase tracking-wider mt-0.5">📞 ID: {user.phone}</p>
                                    </div>
                                ) : (
                                    <div className="flex items-start justify-between mb-4">
                                        <div className="flex items-center gap-3.5 min-w-0">
                                            <div 
                                                onClick={handleZoomPhoto}
                                                title={user.photoUrl ? "बड़ा फोटो देखें (Click to view full photo)" : user.name}
                                                className="w-16 h-20 rounded-xl overflow-hidden border-2 border-brand-500/40 relative shrink-0 shadow-sm cursor-pointer group/cardphoto hover:scale-105 hover:ring-2 hover:ring-brand-500 transition-all bg-slate-100 dark:bg-neutral-800"
                                            >
                                                <StudentPassportThumbnail
                                                    photoUrl={user.photoUrl}
                                                    name={user.name}
                                                    theme={theme}
                                                    className="w-full h-full"
                                                    shape="passport"
                                                    showBadge={true}
                                                />
                                                {user.photoUrl && (
                                                    <div className="absolute inset-0 bg-black/40 opacity-0 group-hover/cardphoto:opacity-100 transition-opacity flex items-center justify-center text-white">
                                                        <ZoomIn className="w-4 h-4 drop-shadow-md text-amber-300" />
                                                    </div>
                                                )}
                                            </div>
                                            <div className="min-w-0">
                                                <h4 className="font-black text-sm truncate uppercase text-gray-900 dark:text-white leading-tight">{user.name}</h4>
                                                <p className="text-[9.5px] font-bold opacity-50 uppercase tracking-wider mt-0.5">ID: {user.phone}</p>
                                                {!isActive && latest && (() => {
                                                    const diffTime = new Date().getTime() - new Date(latest.endDate).getTime();
                                                    const diffDays = Math.floor(diffTime / (1000 * 60 * 60 * 24));
                                                    if (diffDays >= 0 && diffDays <= 10) {
                                                        return (
                                                            <p className="text-[9.5px] font-black text-red-600 dark:text-red-400 uppercase mt-1 leading-none shrink-0">
                                                                ⚠️ Expired {diffDays === 0 ? "today" : diffDays === 1 ? "yesterday" : `${diffDays} days ago`}
                                                            </p>
                                                        );
                                                    }
                                                    return null;
                                                })()}
                                            </div>
                                        </div>
                                        <div className="flex flex-col items-end gap-1.5 shrink-0">
                                            <Badge status={isActive ? 'LIVE' : latest ? 'EXPIRED' : 'NEW'} />
                                            {isExpiredRecently && (
                                                <span className="text-[7.5px] font-black uppercase text-red-700 bg-red-100 dark:bg-red-950/40 dark:text-red-400 px-2 py-0.5 rounded-md border border-red-200/50 animate-pulse tracking-wide leading-none">
                                                    Priority
                                                </span>
                                            )}
                                        </div>
                                    </div>
                                )}

                                {/* Purani Seat History and Membership End Date Context Boxes */}
                                <div className="space-y-2 mb-4">
                                    {/* Purani Seat Box */}
                                    <div className={`p-2.5 rounded-xl border flex items-center justify-between text-xs ${
                                        seatNumber 
                                            ? 'bg-amber-500/10 border-amber-500/25 text-amber-900 dark:text-amber-200' 
                                            : 'bg-slate-100/70 dark:bg-neutral-800/60 border-slate-200/60 dark:border-neutral-700/60 text-slate-500 dark:text-slate-400'
                                    }`}>
                                        <div className="flex items-center gap-2 min-w-0">
                                            <span className="text-sm select-none">🪑</span>
                                            <div className="min-w-0">
                                                <p className="text-[8px] font-bold uppercase tracking-wider opacity-60 leading-none">
                                                    {isActive ? 'Current Seat' : 'Purani Seat History'}
                                                </p>
                                                <p className="font-black text-xs truncate mt-0.5 text-gray-900 dark:text-white">
                                                    {seatNumber ? `Seat #${seatNumber} ${cabinId ? `(${cabinId})` : ''}` : 'No Seat Assigned'}
                                                </p>
                                            </div>
                                        </div>
                                        {seatNumber && (
                                            <span className="text-[8px] font-mono font-black uppercase px-2 py-0.5 rounded bg-amber-500/20 text-amber-800 dark:text-amber-200 shrink-0">
                                                {isActive ? 'ACTIVE' : 'PURANI SEAT'}
                                            </span>
                                        )}
                                    </div>

                                    {/* Membership End Date Box */}
                                    <div className={`p-2.5 rounded-xl border flex flex-col gap-1.5 text-xs ${
                                        endDate 
                                            ? isActive 
                                                ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-900 dark:text-emerald-200' 
                                                : 'bg-rose-500/10 border-rose-500/25 text-rose-900 dark:text-rose-200'
                                            : 'bg-indigo-500/10 border-indigo-500/25 text-indigo-900 dark:text-indigo-200'
                                    }`}>
                                        <div className="flex items-center justify-between">
                                            <div className="flex items-center gap-2 min-w-0">
                                                <span className="text-sm select-none">📅</span>
                                                <div className="min-w-0">
                                                    <p className="text-[8px] font-bold uppercase tracking-wider opacity-60 leading-none">
                                                        {isActive ? 'Membership Valid Till' : endDate ? 'Membership End Date' : 'Membership Status'}
                                                    </p>
                                                    <p className={`font-black text-xs truncate mt-0.5 ${isActive ? 'text-emerald-700 dark:text-emerald-300' : endDate ? 'text-rose-600 dark:text-rose-400' : 'text-indigo-700 dark:text-indigo-300'}`}>
                                                        {endDate ? formatDayDateMonthYear(endDate) : 'No Prior Plan Recorded'}
                                                    </p>
                                                </div>
                                            </div>
                                            <span className={`text-[8px] font-mono font-black uppercase px-2 py-0.5 rounded shrink-0 ${
                                                isActive 
                                                    ? 'bg-emerald-500/20 text-emerald-800 dark:text-emerald-200' 
                                                    : endDate 
                                                        ? 'bg-rose-500/20 text-rose-800 dark:text-rose-200'
                                                        : 'bg-indigo-500/20 text-indigo-800 dark:text-indigo-200'
                                            }`}>
                                                {isActive ? 'LIVE' : endDate ? 'EXPIRED' : 'NEW'}
                                            </span>
                                        </div>

                                        {/* Days Difference & Fee Payment Delay Highlight */}
                                        {endDate && (() => {
                                            const diff = getDayDifferenceFromToday(endDate);
                                            if (!diff) return null;
                                            return (
                                                <div className={`px-2 py-1 rounded-lg text-[9px] font-bold flex items-center justify-between border ${
                                                    diff.status === 'EXPIRED'
                                                        ? 'bg-rose-500/20 dark:bg-rose-950/60 text-rose-900 dark:text-rose-200 border-rose-500/30 font-black'
                                                        : diff.status === 'TODAY'
                                                            ? 'bg-amber-500/20 dark:bg-amber-950/60 text-amber-900 dark:text-amber-200 border-amber-500/30 font-black'
                                                            : 'bg-emerald-500/20 dark:bg-emerald-950/60 text-emerald-900 dark:text-emerald-200 border-emerald-500/30 font-black'
                                                }`}>
                                                    <span className="flex items-center gap-1">
                                                        <span>{diff.status === 'EXPIRED' ? '⚠️' : diff.status === 'TODAY' ? '⏰' : '✅'}</span>
                                                        <span>{diff.status === 'EXPIRED' ? 'देरी अंतर:' : diff.status === 'TODAY' ? 'आज का अंतर:' : 'शेष अवधि:'}</span>
                                                    </span>
                                                    <span className="underline decoration-1 font-extrabold">{diff.labelHindi}</span>
                                                </div>
                                            );
                                        })()}
                                    </div>
                                </div>
                            </div>

                            <div className="flex flex-col gap-2">
                                <button 
                                    onClick={() => startActivationFlow(user)} 
                                    disabled={appSettings?.gov?.extensionRequestPageLock && currentUser.role === Role.ADMIN && !!latest}
                                    className={`w-full py-3.5 rounded-xl text-white font-black text-[9.5px] uppercase tracking-widest flex items-center justify-center gap-2 transition-all cursor-pointer ${
                                        isActive ? 'bg-indigo-600 hover:bg-indigo-700' : isExpiredRecently ? 'bg-red-600 hover:bg-red-700' : 'bg-brand-600 hover:bg-brand-700'
                                    } shadow-md active:scale-95 disabled:opacity-30 disabled:cursor-not-allowed`}
                                >
                                    {isActive ? <RefreshCw className="w-3.5 h-3.5" /> : <ShieldCheck className="w-3.5 h-3.5" />}
                                    {isActive ? 'Extend Plan' : latest ? 'Renew Plan' : 'Activate Identity'}
                                </button>
                                {(!latest || isEligibleForQuickRenew(endDate)) && !(appSettings?.gov?.extensionRequestPageLock && currentUser.role === Role.ADMIN && !!latest) && (
                                    <button
                                        type="button"
                                        onClick={() => openQuickRenewModal(user, latest || null, { forceOpen: true })}
                                        className="w-full py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:brightness-110 text-slate-950 font-black text-[9.5px] uppercase tracking-wider flex items-center justify-center gap-1.5 shadow-sm active:scale-95 transition-all cursor-pointer"
                                        title={latest ? "Optional: सीधे चालू रसीद नंबर और पुरानी तारीख से प्रीव्यू खोलें" : "Optional: नए सदस्य के लिए तेज़ 1-पेज डायरेक्ट एंट्री फॉर्म"}
                                    >
                                        <Zap className="w-3.5 h-3.5 fill-slate-950" />
                                        <span>{latest ? '⚡ Direct Quick Renew' : '⚡ Direct Quick Entry'}</span>
                                    </button>
                                )}
                            </div>
                        </Card>
                    );
                })}

                <div className="col-span-full">
                  <LoadNextBatchBar
                    shownCount={activationBatch.shownCount}
                    totalCount={activationBatch.totalCount}
                    remainingCount={activationBatch.remainingCount}
                    nextBatchSize={activationBatch.nextBatchSize}
                    hasMore={activationBatch.hasMore}
                    isSearchBypassActive={activationBatch.isSearchBypassActive}
                    canCollapse={activationBatch.canCollapse}
                    batchSize={activationBatch.batchSize}
                    itemLabel="members"
                    theme={theme}
                    onLoadNext={activationBatch.loadNextBatch}
                    onCollapse={activationBatch.resetToInitial}
                  />
                </div>
            </div>
            {renderQuickRenewModal()}
        </div>
    );
  }

  if ((currentStep === 'PLAN_CONFIG' || currentStep === 'DOSSIER_PREVIEW') && selectedMember) {
    const currentTier = activationData.membershipClass === 'PERMANENT' ? appSettings?.pricingTiers.permanent : appSettings?.pricingTiers.temporary;
    const offerInfo = currentTier?.offersDetail;
    const selectedBook = openBooks.find(b => b.id === activationData.receiptBookId) || openBooks[0];
    const baseVal = getTieredPrice(activationData.membershipClass, activationData.duration);
    const lockerVal = facilities.locker ? 100 * activationData.duration : 0;
    const cabinVal = facilities.cabinPriority ? 200 * activationData.duration : 0;
    
    // UPI QR LOGIC
    const showQR = (activationData.paymentMode === 'ONLINE' || activationData.paymentMode === 'SPLIT') && appSettings?.owner_upi_id;
    const upiLink = showQR ? `upi://pay?pa=${appSettings?.owner_upi_id}&pn=${encodeURIComponent(appSettings?.app_name || 'Super 100')}&am=${activationData.onlinePart}&cu=INR` : '';

    return (
        <div className="w-full max-w-full animate-in fade-in duration-300 pb-16 px-0 sm:px-1">
            <AlertDialog config={dialogConfig} onClose={() => setDialogConfig({...dialogConfig, isOpen: false})} theme={theme} />
            
            {/* Start Date Intelligence & Renewal Notification Modal (पुरानी सदस्यता विवरण एवं रिन्यूअल अलर्ट पॉपअप) */}
            {startDatePromptData.isOpen && startDatePromptData.previousPlan && (
              <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 animate-in fade-in duration-200">
                <div 
                  className="w-full max-w-lg rounded-3xl bg-white dark:bg-neutral-900 border border-slate-200 dark:border-neutral-800 shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200 flex flex-col max-h-[92vh]"
                  onClick={(e) => e.stopPropagation()}
                >
                  {/* Modal Header */}
                  <div className="bg-gradient-to-r from-indigo-700 via-indigo-800 to-brand-700 p-5 text-white flex items-center justify-between shrink-0 shadow-md">
                    <div className="flex items-center gap-3">
                      <div className="w-11 h-11 rounded-2xl bg-white/20 flex items-center justify-center shadow-inner shrink-0 text-xl">
                        📜
                      </div>
                      <div>
                        <div className="flex items-center gap-1.5">
                          <h3 className="font-black text-sm sm:text-base uppercase tracking-tight text-white leading-tight">
                            पुरानी सदस्यता का विवरण (Previous Membership)
                          </h3>
                        </div>
                        <p className="text-[11px] font-bold text-indigo-100 mt-0.5 flex items-center gap-1.5 flex-wrap">
                          <span>👤 {startDatePromptData.member?.name}</span>
                          <span className="opacity-60">•</span>
                          <span className="font-mono opacity-90">📱 {startDatePromptData.member?.phone}</span>
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={handleReturnToDirectory}
                      className="p-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-white transition-all cursor-pointer shrink-0"
                      title="रद्द करें / वापस"
                    >
                      <X className="w-5 h-5" />
                    </button>
                  </div>

                  {/* Modal Body */}
                  <div className="p-4 sm:p-5 overflow-y-auto space-y-3.5 text-slate-800 dark:text-slate-100">
                    {/* 1. Renewal Status & 1-Month+ Gap Alert */}
                    {startDatePromptData.isOlderThan2Months ? (
                      <div className="p-3.5 rounded-2xl bg-amber-500/15 border-2 border-amber-500/40 space-y-1.5 shadow-xs">
                        <div className="flex items-center gap-2 text-amber-900 dark:text-amber-200 font-black text-xs uppercase tracking-wider">
                          <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
                          <span>⚠️ 1 माह+ अंतराल ({startDatePromptData.lateDays} दिन बाद वापसी)</span>
                        </div>
                        <p className="text-xs font-bold text-slate-800 dark:text-slate-200 leading-relaxed">
                          पिछली सदस्यता <span className="font-mono font-black text-rose-700 dark:text-rose-300 underline">{formatDayDateMonthYear(startDatePromptData.previousExpiryStr)}</span> को समाप्त हुई थी (1 महीने से अधिक का अंतराल)।
                          नई सदस्यता की शुरुआती तारीख स्वतः **आज ({formatDayDateMonthYear(MockDb.getISTDate().split('T')[0])})** से सेट की गई है — चाहें तो नीचे से कस्टम तारीख चुन सकते हैं।
                        </p>
                      </div>
                    ) : startDatePromptData.isOverdue ? (
                      <div className="p-3.5 rounded-2xl bg-rose-500/15 border-2 border-rose-500/40 space-y-1.5 shadow-xs">
                        <div className="flex items-center gap-2 text-rose-800 dark:text-rose-300 font-black text-xs uppercase tracking-wider">
                          <AlertCircle className="w-4 h-4 text-rose-500 shrink-0" />
                          <span>⚠️ लेट रिन्यूअल अलर्ट ({startDatePromptData.lateDays} दिन देरी)</span>
                        </div>
                        <p className="text-xs font-bold text-slate-800 dark:text-slate-200 leading-relaxed">
                          पिछली सदस्यता <span className="font-mono font-black text-rose-700 dark:text-rose-300 underline">{formatDayDateMonthYear(startDatePromptData.previousExpiryStr)}</span> को समाप्त हो चुकी थी। 
                          सदस्य <span className="font-mono font-black text-rose-600 dark:text-rose-400 text-xs px-1.5 py-0.5 rounded bg-rose-100 dark:bg-rose-950/70 border border-rose-300 dark:border-rose-800">{startDatePromptData.lateDays} दिन बाद</span> रिन्यू कर रहे हैं।
                        </p>
                      </div>
                    ) : (
                      <div className="p-3.5 rounded-2xl bg-emerald-500/15 border-2 border-emerald-500/40 space-y-1.5 shadow-xs">
                        <div className="flex items-center gap-2 text-emerald-800 dark:text-emerald-300 font-black text-xs uppercase tracking-wider">
                          <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                          <span>✅ एक्टिव सदस्यता (Active Membership)</span>
                        </div>
                        <p className="text-xs font-bold text-slate-800 dark:text-slate-200 leading-relaxed">
                          पिछली सदस्यता <span className="font-mono font-black text-emerald-700 dark:text-emerald-300">{formatDayDateMonthYear(startDatePromptData.previousExpiryStr)}</span> तक सक्रिय है। नया प्लान इस समाप्ति तिथि से आगे जारी रहेगा।
                        </p>
                      </div>
                    )}

                    {/* 2. Old Membership Dossier Cards (पिछली सदस्यता का पूरा विवरण) */}
                    <div className="p-4 rounded-2xl bg-slate-50 dark:bg-neutral-800/80 border border-slate-200 dark:border-neutral-700 space-y-3">
                      <div className="flex items-center justify-between border-b border-slate-200/80 dark:border-neutral-700 pb-2.5">
                        <span className="text-[10px] font-black uppercase tracking-wider text-slate-600 dark:text-slate-400 flex items-center gap-1.5">
                          <FileText className="w-3.5 h-3.5 text-indigo-500" /> पिछली सदस्यता का विवरण
                        </span>
                        <span className="font-mono font-black text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/80 border border-indigo-200 dark:border-indigo-800 px-2 py-0.5 rounded text-[10px]">
                          रसीद #{startDatePromptData.previousPlan.receiptNo || startDatePromptData.previousPlan.id || 'N/A'}
                        </span>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-[11px]">
                        <div className="p-2.5 rounded-xl bg-white dark:bg-neutral-900 border border-slate-200/80 dark:border-neutral-800">
                          <span className="text-[9px] text-slate-400 uppercase font-bold block">पुरानी सीट</span>
                          <span className="font-black text-indigo-600 dark:text-indigo-400 text-xs block truncate mt-0.5">
                            {startDatePromptData.previousPlan.seatId 
                              ? `Seat #${seats.find(s => s.id === startDatePromptData.previousPlan?.seatId)?.seatNumber || startDatePromptData.previousPlan.seatId}` 
                              : 'No Seat (Roaming)'}
                          </span>
                        </div>
                        <div className="p-2.5 rounded-xl bg-white dark:bg-neutral-900 border border-slate-200/80 dark:border-neutral-800">
                          <span className="text-[9px] text-slate-400 uppercase font-bold block">सदस्यता प्रकार</span>
                          <span className="font-black text-slate-800 dark:text-slate-200 text-xs block truncate mt-0.5">
                            {startDatePromptData.previousPlan.memberstypetp || startDatePromptData.previousPlan.bookingType || 'PERMANENT'}
                          </span>
                        </div>
                        <div className="p-2.5 rounded-xl bg-white dark:bg-neutral-900 border border-slate-200/80 dark:border-neutral-800 col-span-2 sm:col-span-1">
                          <span className="text-[9px] text-slate-400 uppercase font-bold block">जमा राशि</span>
                          <span className="font-mono font-black text-emerald-600 dark:text-emerald-400 text-xs block mt-0.5">
                            ₹{startDatePromptData.previousPlan.paidAmount || (startDatePromptData.previousPlan as any).amount || (startDatePromptData.previousPlan as any).totalValue || 0} ({startDatePromptData.previousPlan.paymentMode || 'CASH'})
                          </span>
                        </div>
                      </div>

                      <div className="p-2.5 rounded-xl bg-white dark:bg-neutral-900 border border-slate-200/80 dark:border-neutral-800 text-[10.5px] space-y-1">
                        <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
                          <span>पिछली प्रारंभ तारीख:</span>
                          <span className="font-bold text-slate-800 dark:text-slate-200">
                            {formatDayDateMonthYear(startDatePromptData.previousPlan.startDate)}
                          </span>
                        </div>
                        <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
                          <span>पिछली समाप्ति तारीख:</span>
                          <span className="font-bold text-rose-600 dark:text-rose-400">
                            {formatDayDateMonthYear(startDatePromptData.previousPlan.endDate)}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* 3. New Start Date Selector */}
                    <div className="p-4 rounded-2xl bg-indigo-50/90 dark:bg-indigo-950/40 border-2 border-indigo-500/50 space-y-2.5">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-black uppercase tracking-wider text-indigo-900 dark:text-indigo-300 flex items-center gap-1.5">
                          <Calendar className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                          नई सदस्यता प्रारंभ तारीख (New Start Date)
                        </span>
                        <span className="px-2.5 py-0.5 rounded-md text-[10px] font-mono font-black bg-indigo-200 dark:bg-indigo-900 text-indigo-950 dark:text-indigo-200">
                          {startDatePromptData.selectedStartDate}
                        </span>
                      </div>
                      <p className="text-sm font-black text-slate-900 dark:text-white">
                        {formatDayDateMonthYear(startDatePromptData.selectedStartDate)}
                      </p>

                      <div className="pt-2 border-t border-indigo-200 dark:border-indigo-800/80 space-y-2">
                        <label className="text-[9.5px] font-black uppercase text-indigo-900 dark:text-indigo-300 block">
                          त्वरित चयन या तारीख बदलें:
                        </label>
                        <div className="flex items-center gap-2 flex-wrap">
                          <button
                            type="button"
                            onClick={() => setStartDatePromptData(prev => ({ ...prev, selectedStartDate: MockDb.getISTDate().split('T')[0] }))}
                            className={`px-3 py-1.5 rounded-xl text-xs font-black uppercase transition-all cursor-pointer ${
                              startDatePromptData.selectedStartDate === MockDb.getISTDate().split('T')[0]
                                ? 'bg-indigo-600 text-white shadow-xs'
                                : 'bg-white dark:bg-neutral-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-neutral-700 hover:bg-slate-50'
                            }`}
                          >
                            📅 आज से ({MockDb.getISTDate().split('T')[0]})
                          </button>
                          {startDatePromptData.previousExpiryStr && (
                            <button
                              type="button"
                              onClick={() => setStartDatePromptData(prev => ({ ...prev, selectedStartDate: startDatePromptData.previousExpiryStr }))}
                              className={`px-3 py-1.5 rounded-xl text-xs font-black uppercase transition-all cursor-pointer ${
                                startDatePromptData.selectedStartDate === startDatePromptData.previousExpiryStr
                                  ? 'bg-indigo-600 text-white shadow-xs'
                                  : 'bg-white dark:bg-neutral-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-neutral-700 hover:bg-slate-50'
                              }`}
                            >
                              ⏭️ पिछली समाप्ति से ({startDatePromptData.previousExpiryStr})
                            </button>
                          )}
                        </div>
                        <div>
                          <input
                            type="date"
                            value={startDatePromptData.selectedStartDate}
                            onChange={(e) => {
                              if (e.target.value) {
                                setStartDatePromptData(prev => ({ ...prev, selectedStartDate: e.target.value }));
                              }
                            }}
                            className="w-full px-4 py-2 rounded-xl border-2 border-indigo-400 bg-white dark:bg-neutral-900 font-mono font-bold text-sm text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-indigo-500 cursor-pointer shadow-inner"
                          />
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Modal Actions Footer */}
                  <div className="p-4 bg-slate-50 dark:bg-neutral-900 border-t border-slate-200 dark:border-neutral-800 shrink-0 flex flex-col gap-2.5">
                    {startDatePromptData.member && isEligibleForQuickRenew(startDatePromptData.previousExpiryStr) && (
                      <button
                        type="button"
                        onClick={() => openQuickRenewModal(startDatePromptData.member!, startDatePromptData.previousPlan)}
                        className="w-full px-4 py-2.5 rounded-2xl bg-gradient-to-r from-amber-500 to-orange-500 hover:brightness-110 text-slate-950 font-black text-xs uppercase tracking-wider shadow-md cursor-pointer flex items-center justify-center gap-2 transition-all active:scale-95"
                      >
                        <Zap className="w-4 h-4 fill-slate-950 shrink-0" />
                        <span>⚡ Direct Quick Renew (सीधे रसीद प्रीव्यू - Optional)</span>
                      </button>
                    )}
                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5">
                      <button
                        type="button"
                        onClick={handleReturnToDirectory}
                        className="px-5 py-3 rounded-2xl bg-white hover:bg-slate-100 dark:bg-neutral-800 dark:hover:bg-neutral-700 text-slate-700 dark:text-slate-300 font-black text-xs uppercase tracking-wider transition-all cursor-pointer border border-slate-300 dark:border-neutral-700 flex items-center justify-center gap-1.5 shadow-xs"
                      >
                        <ArrowLeft className="w-4 h-4" />
                        <span>रद्द करें / वापस (Back)</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const chosenStart = startDatePromptData.selectedStartDate;
                          const start = new Date(chosenStart);
                          const end = new Date(start);
                          end.setMonth(end.getMonth() + activationData.duration);
                          const computedEnd = end.toISOString().split('T')[0];

                          setActivationData(prev => ({
                            ...prev,
                            startDate: chosenStart,
                            endDate: prev.isCustomEndDate && prev.endDate ? prev.endDate : computedEnd
                          }));
                          setStartDatePromptData(prev => ({ ...prev, isOpen: false }));
                        }}
                        className="flex-1 px-6 py-3.5 rounded-2xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-black text-xs uppercase tracking-wider shadow-lg cursor-pointer flex items-center justify-center gap-2 transition-all hover:scale-[1.02] active:scale-95"
                      >
                        <CheckCircle2 className="w-4.5 h-4.5" />
                        <span>स्वीकार करें व फ़ॉर्म भरें (Proceed to Form) ➔</span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* CONFIRMATION DIALOG FOR VACATING OCCUPANT & ASSIGNING SEAT TO CURRENT MEMBER (हिंदी कन्फर्मेशन डायलॉग) */}
            {vacateConfirmModal.isOpen && vacateConfirmModal.seat && selectedMember && (
              <div className="fixed inset-0 z-[120] bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 animate-in fade-in duration-200">
                <div 
                  className={`w-full max-w-md rounded-3xl p-5 sm:p-6 shadow-2xl border space-y-4 animate-in zoom-in-95 duration-200 ${
                    isRoyal ? 'bg-[#051129] border-[#D4AF37]/40 text-slate-100' :
                    isLuxury ? 'bg-neutral-900 border-amber-500/30 text-amber-50' :
                    isDark ? 'bg-neutral-900 border-neutral-700 text-white' :
                    'bg-white border-slate-200 text-slate-900'
                  }`}
                  onClick={e => e.stopPropagation()}
                >
                  <div className="flex items-center gap-3">
                    <div className="w-12 h-12 rounded-2xl bg-rose-500/20 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0 border border-rose-500/30 text-2xl">
                      🪑
                    </div>
                    <div>
                      <h3 className="text-base font-black uppercase tracking-tight text-rose-600 dark:text-rose-400">
                        सीट खाली करने की पुष्टि (Vacate Seat)
                      </h3>
                      <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                        सीट #{vacateConfirmModal.seat.seatNumber} • Zone {vacateConfirmModal.seat.cabinId || 'General'}
                      </p>
                    </div>
                  </div>

                  <div className="p-4 rounded-2xl bg-rose-500/10 border-2 border-rose-500/30 space-y-2">
                    <p className="text-sm font-black text-rose-950 dark:text-rose-200 leading-snug">
                      क्या आप वाकई <span className="underline font-black text-rose-600 dark:text-rose-400">{vacateConfirmModal.occupantName}</span> को सीट #{vacateConfirmModal.seat.seatNumber} से हटाना चाहते हैं?
                    </p>
                    <p className="text-xs font-semibold text-slate-700 dark:text-slate-300 leading-relaxed">
                      यह सदस्य सीट से हट जाएगा अगर आपने पुष्टि की तो, और जिस सदस्य (<span className="font-bold text-slate-900 dark:text-white underline">{selectedMember.name}</span>) का आप फॉर्म भर रहे हैं, उनके लिए सीट #{vacateConfirmModal.seat.seatNumber} चुन ली जाएगी।
                    </p>
                  </div>

                  {(vacateConfirmModal.occupant || vacateConfirmModal.occupantName) && (
                    <div className="p-3.5 rounded-2xl bg-slate-100 dark:bg-neutral-800/90 border border-slate-200 dark:border-neutral-700 flex items-center gap-3.5 text-xs">
                      <div
                        onClick={() => {
                          if (vacateConfirmModal.occupant?.photoUrl) {
                            openStudentPhotoLightbox({
                              photoUrl: vacateConfirmModal.occupant.photoUrl,
                              studentName: vacateConfirmModal.occupantName,
                              studentPhone: vacateConfirmModal.occupantPhone,
                              seatNumber: vacateConfirmModal.seat?.seatNumber,
                              cabinId: vacateConfirmModal.seat?.cabinId,
                              user: vacateConfirmModal.occupant,
                              booking: vacateConfirmModal.occupantBooking || undefined,
                              seat: vacateConfirmModal.seat || undefined
                            });
                          }
                        }}
                        className="w-16 h-20 rounded-xl overflow-hidden border-2 border-rose-500/40 shadow-md shrink-0 bg-slate-200 dark:bg-neutral-900 flex items-center justify-center cursor-pointer"
                        title={vacateConfirmModal.occupant?.photoUrl ? "बड़ा फोटो देखने के लिए क्लिक करें" : undefined}
                      >
                        <StudentPassportThumbnail
                          photoUrl={vacateConfirmModal.occupant?.photoUrl}
                          name={vacateConfirmModal.occupantName || 'M'}
                          theme={theme}
                          className="w-full h-full"
                          shape="passport"
                          showBadge={false}
                        />
                      </div>
                      <div className="flex-1 min-w-0 space-y-1">
                        <span className="text-[9px] font-black uppercase text-rose-600 dark:text-rose-400 block">
                          वर्तमान सीट धारक (Current Seat Occupant)
                        </span>
                        <p className="font-black text-sm text-slate-900 dark:text-white truncate">
                          {vacateConfirmModal.occupantName}
                        </p>
                        {vacateConfirmModal.occupantPhone && (
                          <p className="font-mono font-bold text-xs text-slate-600 dark:text-slate-300">
                            📱 {vacateConfirmModal.occupantPhone}
                          </p>
                        )}
                        {vacateConfirmModal.occupantBooking?.endDate && (
                          <p className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                            वैधता: {new Date(vacateConfirmModal.occupantBooking.endDate).toLocaleDateString('en-IN')} तक
                          </p>
                        )}
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-3 pt-2">
                    <button
                      type="button"
                      disabled={vacateConfirmModal.isProcessing}
                      onClick={() => setVacateConfirmModal({ isOpen: false, seat: null, occupant: null, occupantName: '', isProcessing: false })}
                      className="w-full py-3 px-4 rounded-2xl border border-slate-300 dark:border-neutral-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-neutral-800 font-black text-xs uppercase tracking-wider transition-all cursor-pointer disabled:opacity-50"
                    >
                      रद्द करें (Cancel)
                    </button>
                    <button
                      type="button"
                      disabled={vacateConfirmModal.isProcessing}
                      onClick={handleConfirmVacateAndAssign}
                      className="w-full py-3 px-4 rounded-2xl bg-rose-600 hover:bg-rose-700 text-white font-black text-xs uppercase tracking-wider shadow-lg transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                    >
                      {vacateConfirmModal.isProcessing ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          <span>हटा रहे हैं...</span>
                        </>
                      ) : (
                        <>
                          <Trash2 className="w-4 h-4" />
                          <span>हाँ, सीट से हटाएं</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </div>
            )}

            {draftRestoredNotice && (
              <div className="p-3 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-between gap-3 text-emerald-800 dark:text-emerald-200 text-xs font-bold shadow-xs">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-emerald-500 shrink-0" />
                  <span>💾 पिछला फ़ॉर्म ड्राफ्ट लोकल कैश से स्वतः रीस्टोर हो गया (Draft Restored from Local Cache)</span>
                </div>
                <button
                  type="button"
                  onClick={clearActivationDraft}
                  className="px-2.5 py-1 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-[10px] font-black uppercase tracking-wider cursor-pointer transition-all"
                >
                  नया शुरू करें (Reset)
                </button>
              </div>
            )}

            <Card
                theme={theme}
                className={`p-0 overflow-hidden rounded-2xl sm:rounded-3xl shadow-lg w-full max-w-full ${
                    isDiamondMode
                        ? 'diamond-form-shell bg-gradient-to-b from-sky-50/70 via-white to-cyan-50/40 dark:from-[#061326] dark:via-[#071120] dark:to-[#040c18]'
                        : 'border-none bg-white dark:bg-neutral-900'
                }`}
            >
                <div className={`${
                    isDiamondMode
                        ? `diamond-header-facet ${diamondShineEnabled ? 'diamond-shine-active' : ''}`
                        : isExtensionMode ? 'bg-indigo-600' : 'bg-brand-600'
                } p-3 sm:p-5 text-white flex flex-col gap-3`}>
                    {/* TOP-LEFT BAR: Back Button + Saved Multi-Style Switcher + Optional Diamond Shine Toggle */}
                    <div className="relative z-10 w-full flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-white/20">
                        <button 
                            type="button"
                            onClick={handleReturnToDirectory} 
                            className="px-3.5 py-2 sm:px-5 sm:py-2.5 rounded-xl bg-gradient-to-r from-red-600 via-rose-600 to-red-700 hover:from-red-500 hover:to-rose-600 text-white border border-red-200/80 shadow-md text-xs font-black uppercase tracking-wider flex items-center gap-2 transition-all active:scale-95 cursor-pointer w-fit"
                        >
                            <ArrowLeft className="w-4 h-4 stroke-[3] text-white shrink-0" />
                            <span>Directory (वापस)</span>
                        </button>

                        <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap justify-end ml-auto">
                            {/* Saved Multi-Style Form Switcher */}
                            <div className="inline-flex flex-wrap p-1 bg-black/30 rounded-xl border border-white/20 shadow-inner gap-0.5">
                                <button
                                    type="button"
                                    onClick={() => handleSetFormLayoutMode('DIAMOND')}
                                    className={`px-2 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider flex items-center gap-1 transition-all cursor-pointer ${
                                        formLayoutMode === 'DIAMOND' ? 'bg-gradient-to-r from-cyan-300 to-sky-100 text-slate-950 shadow-sm' : 'text-white/80 hover:text-white'
                                    }`}
                                    title="Diamond Full-Width Style (Saved)"
                                >
                                    <Diamond className="w-3 h-3" />
                                    <span>Diamond</span>
                                </button>
                                <button
                                    type="button"
                                    onClick={() => handleSetFormLayoutMode('CLASSIC')}
                                    className={`px-2 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider flex items-center gap-1 transition-all cursor-pointer ${
                                        formLayoutMode === 'CLASSIC' ? 'bg-white text-slate-900 shadow-sm' : 'text-white/80 hover:text-white'
                                    }`}
                                    title="Split Layout (Saved)"
                                >
                                    <ScrollText className="w-3 h-3" />
                                    <span>Split</span>
                                </button>
                                <button
                                    type="button"
                                    onClick={() => handleSetFormLayoutMode('COMPACT')}
                                    className={`px-2 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider flex items-center gap-1 transition-all cursor-pointer ${
                                        formLayoutMode === 'COMPACT' ? 'bg-emerald-300 text-slate-950 shadow-sm' : 'text-white/80 hover:text-white'
                                    }`}
                                    title="Compact Rapid Entry (Saved)"
                                >
                                    <Zap className="w-3 h-3" />
                                    <span>Compact</span>
                                </button>
                                <button
                                    type="button"
                                    onClick={() => {
                                        handleSetFormLayoutMode('WIZARD');
                                        setWizardStep(1);
                                    }}
                                    className={`px-2 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider flex items-center gap-1 transition-all cursor-pointer ${
                                        formLayoutMode === 'WIZARD' ? 'bg-white text-slate-900 shadow-sm' : 'text-white/80 hover:text-white'
                                    }`}
                                    title="Step-by-Step Wizard (Saved)"
                                >
                                    <Layers className="w-3 h-3" />
                                    <span>Wizard</span>
                                </button>
                            </div>
                            {/* Simple Form Mode Toggle + Optional Direct Quick Renew */}
                            <button
                                type="button"
                                onClick={handleToggleSimpleView}
                                className={`px-2.5 py-1.5 rounded-xl text-[10px] font-black uppercase tracking-wider border transition-all flex items-center gap-1 cursor-pointer ${
                                    isSimpleView
                                        ? 'bg-emerald-400 text-slate-950 border-emerald-200 shadow-sm'
                                        : 'bg-black/30 border-white/20 text-white/85 hover:text-white'
                                }`}
                                title="सरल फॉर्म व्यू (Simple Form) या पूरा एडवांस व्यू बदलें"
                            >
                                <Sparkles className="w-3 h-3" />
                                <span>{isSimpleView ? 'सरल व्यू (Simple)' : 'एडवांस (Full)'}</span>
                            </button>
                            {(!previousPlan || isEligibleForQuickRenew(previousPlan.endDate)) && (
                                <button
                                    type="button"
                                    onClick={() => selectedMember && openQuickRenewModal(selectedMember, previousPlan || null, { forceOpen: true })}
                                    className="px-2.5 py-1.5 rounded-xl text-[10px] font-black uppercase tracking-wider bg-gradient-to-r from-amber-400 to-orange-400 text-slate-950 border border-amber-200 shadow-sm hover:brightness-110 transition-all flex items-center gap-1 cursor-pointer"
                                    title={previousPlan ? "Optional: सीधे चालू रसीद नंबर और पुरानी तारीख से प्रीव्यू खोलें" : "Optional: नए सदस्य के लिए तेज़ 1-पेज डायरेक्ट एंट्री फॉर्म"}
                                >
                                    <Zap className="w-3 h-3 fill-slate-950" />
                                    <span>{previousPlan ? '⚡ Quick Renew' : '⚡ Quick Entry'}</span>
                                </button>
                            )}
                            {isDiamondMode && (
                                <button
                                    type="button"
                                    onClick={handleToggleDiamondShine}
                                    className={`px-2.5 py-1.5 rounded-xl text-[10px] font-black uppercase tracking-wider border transition-all flex items-center gap-1 cursor-pointer ${
                                        diamondShineEnabled
                                            ? 'bg-cyan-300/25 border-cyan-200/70 text-cyan-100 shadow-sm'
                                            : 'bg-black/30 border-white/20 text-white/70 hover:text-white'
                                    }`}
                                    title="चमक (Diamond Shine) चालू / बंद करें"
                                >
                                    <Sparkles className="w-3 h-3" />
                                    <span>Shine {diamondShineEnabled ? 'ON' : 'OFF'}</span>
                                </button>
                            )}
                        </div>
                    </div>

                    <div className="flex flex-col sm:flex-row items-center sm:items-start gap-4 sm:gap-5 w-full">
                        {/* Large Student Passport Photo with Tap-to-Zoom Lightbox / Upload on Click */}
                        <div 
                            onClick={() => {
                                if (selectedMember.photoUrl) {
                                    openStudentPhotoLightbox({
                                        photoUrl: selectedMember.photoUrl,
                                        studentName: selectedMember.name,
                                        studentPhone: selectedMember.phone,
                                        seatNumber: memberPreviousSeat?.seatNumber || seats.find(s => s.id === (activationData.seatId || previousPlan?.seatId))?.seatNumber,
                                        cabinId: memberPreviousSeat?.cabinId,
                                        expiryDate: previousPlan?.endDate,
                                        planType: activationData.membershipClass,
                                        durationMonths: activationData.duration,
                                        user: selectedMember
                                    });
                                } else {
                                    setIsPhotoModalOpen(true);
                                }
                            }}
                            title={selectedMember.photoUrl ? "बड़ा फोटो देखें (Click to Zoom)" : "फोटो अपलोड करने के लिए क्लिक करें"}
                            className="w-22 h-28 sm:w-26 sm:h-34 rounded-2xl border-2 border-white/60 shadow-2xl relative overflow-hidden shrink-0 group/hdrphoto transition-transform hover:scale-[1.03] active:scale-95 bg-black/30 flex items-center justify-center cursor-pointer"
                        >
                            <StudentPassportThumbnail
                                photoUrl={selectedMember.photoUrl}
                                name={selectedMember.name}
                                theme={theme}
                                className="w-full h-full"
                                shape="square"
                                showBadge={true}
                            />
                            {selectedMember.photoUrl ? (
                                <>
                                    <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent opacity-0 group-hover/hdrphoto:opacity-100 transition-opacity flex flex-col justify-end p-1.5 items-center">
                                        <span className="text-[8.5px] font-black uppercase text-white flex items-center gap-1 bg-black/60 px-2 py-0.5 rounded-md backdrop-blur-xs">
                                            <Eye className="w-3 h-3 text-amber-300" /> बड़ा देखें
                                        </span>
                                    </div>
                                    <div className="absolute top-1.5 right-1.5 bg-black/60 text-white rounded-md p-1 backdrop-blur-xs shadow-xs">
                                        <ZoomIn className="w-3 h-3 text-amber-300" />
                                    </div>
                                </>
                            ) : (
                                <div className="absolute inset-0 flex flex-col items-center justify-center text-white/90 p-2 text-center group-hover/hdrphoto:scale-105 transition-transform bg-black/40">
                                    <span className="font-black text-3xl sm:text-4xl leading-none">{selectedMember.name.charAt(0)}</span>
                                    <span className="text-[8px] font-bold uppercase tracking-wider opacity-90 mt-1 bg-brand-500/80 px-2 py-0.5 rounded flex items-center gap-1">
                                        <Camera className="w-2.5 h-2.5" /> + फोटो डालें
                                    </span>
                                </div>
                            )}
                        </div>

                        <div className="flex-1 text-center sm:text-left">
                            <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 mb-1">
                                <h3 className="text-xl sm:text-2xl font-black uppercase tracking-tight leading-none">
                                    {selectedMember.name}
                                </h3>
                                {selectedMember.photoUrl && (
                                    <button
                                        type="button"
                                        onClick={() => openStudentPhotoLightbox({
                                            photoUrl: selectedMember.photoUrl!,
                                            studentName: selectedMember.name,
                                            studentPhone: selectedMember.phone,
                                            seatNumber: memberPreviousSeat?.seatNumber,
                                            user: selectedMember
                                        })}
                                        className="px-2 py-0.5 rounded-lg bg-white/20 hover:bg-white/30 text-white text-[9px] font-black uppercase tracking-wider flex items-center gap-1 transition-all cursor-pointer shadow-xs"
                                    >
                                        <Eye className="w-3 h-3 text-amber-300" /> बड़ा फोटो
                                    </button>
                                )}
                                <button
                                    type="button"
                                    onClick={() => setIsPhotoModalOpen(true)}
                                    className="px-2 py-0.5 rounded-lg bg-emerald-500/80 hover:bg-emerald-500 text-white text-[9px] font-black uppercase tracking-wider flex items-center gap-1 transition-all cursor-pointer shadow-xs"
                                    title="छात्र की फोटो अपलोड या अपडेट करें"
                                >
                                    <Camera className="w-3 h-3" />
                                    <span>{selectedMember.photoUrl ? 'फोटो बदलें (Update)' : '+ फोटो अपलोड करें'}</span>
                                </button>
                            </div>
                            <p className="text-xs font-semibold opacity-90 mb-2">
                                {currentStep === 'DOSSIER_PREVIEW' 
                                    ? 'Review & Verify Dossier (समीक्षा एवं अंतिम पुष्टि)'
                                    : isExtensionMode ? 'Plan Extension / Renewal (प्लान नवीनीकरण)' : 'Initial Member Activation (नई सदस्यता)'}
                            </p>
                            <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                                <span className="text-xs font-mono font-bold px-2 py-0.5 rounded bg-black/25">ID: {selectedMember.phone}</span>
                                {memberPreviousSeat ? (
                                    <span className="text-[10px] font-black px-2 py-0.5 rounded-lg bg-black/25 text-amber-300 border border-amber-400/30">
                                        🪑 Purani Seat: #{memberPreviousSeat.seatNumber} {memberPreviousSeat.cabinId ? `(${memberPreviousSeat.cabinId})` : ''}
                                    </span>
                                ) : previousPlan?.seatId ? (
                                    <span className="text-[10px] font-black px-2 py-0.5 rounded-lg bg-black/25 text-amber-300 border border-amber-400/30">
                                        🪑 Purani Seat: #{seats.find(s => s.id === previousPlan.seatId)?.seatNumber || previousPlan.seatId}
                                    </span>
                                ) : null}
                                {previousPlan?.endDate && (() => {
                                    const diff = getDayDifferenceFromToday(previousPlan.endDate);
                                    return (
                                        <span className={`text-[10px] font-black px-2.5 py-1 rounded-lg border shadow-sm flex items-center gap-1.5 ${
                                            diff && diff.diffDays > 0 
                                                ? 'bg-rose-950/80 text-rose-200 border-rose-400/60 ring-1 ring-rose-400/40' 
                                                : diff && diff.diffDays === 0
                                                    ? 'bg-amber-950/80 text-amber-200 border-amber-400/60'
                                                    : 'bg-emerald-950/80 text-emerald-200 border-emerald-400/60'
                                        }`}>
                                            <span>📅 Last End: {formatDayDateMonthYear(previousPlan.endDate)}</span>
                                            {diff && (
                                                <>
                                                    <span className="opacity-60">•</span>
                                                    <span className="font-extrabold underline decoration-1">
                                                        {diff.diffDays > 0 
                                                            ? `⚠️ ${diff.diffDays} दिन बाद फीस भर रहे हैं (${diff.diffDays}d Late)` 
                                                            : diff.diffDays === 0 
                                                                ? '⏰ आज ही खत्म हुआ (Due Today)' 
                                                                : `✅ ${Math.abs(diff.diffDays)} दिन बाकी`}
                                                    </span>
                                                </>
                                            )}
                                        </span>
                                    );
                                })()}
                            </div>
                        </div>
                    </div>
                </div>
                <div className={
                    formLayoutMode === 'CLASSIC'
                        ? "p-2 sm:p-4 lg:p-5 grid grid-cols-1 lg:grid-cols-12 gap-3.5 sm:gap-5 w-full max-w-full"
                        : isCompactMode
                            ? "p-1.5 sm:p-3.5 w-full max-w-full space-y-3"
                            : "p-2 sm:p-4 w-full max-w-full space-y-3.5 sm:space-y-4"
                }>
                    <div className={
                        formLayoutMode === 'CLASSIC'
                            ? "lg:col-span-8 space-y-4"
                            : isCompactMode
                                ? "w-full space-y-3"
                                : "w-full space-y-3.5 sm:space-y-4"
                    }>
                        {/* WIZARD MODE: Interactive 5-Step Stepper Header */}
                        {formLayoutMode === 'WIZARD' && (
                            <div className={`p-3.5 sm:p-4 rounded-2xl border shadow-sm space-y-3 ${
                                isRoyal ? 'bg-[#051129]/95 border-[#1e335e]' :
                                isLuxury ? 'bg-neutral-900 border-neutral-800' :
                                isDark ? 'bg-neutral-900 border-neutral-800' :
                                'bg-white border-slate-200'
                            }`}>
                                <div className="flex items-center justify-between">
                                    <span className={`text-[10px] font-black uppercase tracking-wider ${
                                        isRoyal ? 'text-amber-200/90' :
                                        isLuxury ? 'text-amber-400' :
                                        isDark ? 'text-slate-300' :
                                        'text-slate-600'
                                    }`}>
                                        Step-by-Step Activation Wizard • Step {wizardStep} of 5
                                    </span>
                                    <span className={`text-[10px] font-black px-2.5 py-0.5 rounded-full border ${
                                        isRoyal ? 'bg-[#D4AF37]/20 text-[#D4AF37] border-[#D4AF37]/40' :
                                        isLuxury ? 'bg-amber-500/20 text-amber-400 border-amber-500/40' :
                                        isDark ? 'bg-amber-500/15 text-amber-400 border-amber-500/30' :
                                        'bg-indigo-50 text-indigo-700 border-indigo-200'
                                    }`}>
                                        {wizardStep === 1 && 'Step 1: Type & Months'}
                                        {wizardStep === 2 && 'Step 2: Validity Dates'}
                                        {wizardStep === 3 && 'Step 3: Seat Matrix'}
                                        {wizardStep === 4 && 'Step 4: Payment & Receipt'}
                                        {wizardStep === 5 && 'Step 5: Review & Confirm'}
                                    </span>
                                </div>
                                <div className="flex sm:grid sm:grid-cols-5 gap-2 overflow-x-auto pb-1 no-scrollbar">
                                    {[
                                        { step: 1, label: '1. Type & Months', icon: ShieldCheck, desc: `${activationData.membershipClass} • ${activationData.duration}M` },
                                        { step: 2, label: '2. Validity Dates', icon: Calendar, desc: `${activationData.startDate ? formatDayDateMonthYear(activationData.startDate).split(',')[0] : 'Today'}` },
                                        { step: 3, label: '3. Seat Matrix', icon: Armchair, desc: activationData.seatId ? `Seat #${seats.find(s => s.id === activationData.seatId)?.seatNumber || activationData.seatId}` : (activationData.membershipClass === 'TEMPORARY' ? 'Roaming Desk' : 'No Seat') },
                                        { step: 4, label: '4. Pay & Receipt', icon: CreditCard, desc: `₹${activationData.totalValue} • #${activationData.receiptSerial || '---'}` },
                                        { step: 5, label: '5. Confirm', icon: CheckCircle2, desc: 'Final Sync' },
                                    ].map(item => {
                                        const IconComponent = item.icon;
                                        const isActive = wizardStep === item.step;
                                        const isPassed = wizardStep > item.step;
                                        return (
                                            <button
                                                key={item.step}
                                                type="button"
                                                onClick={() => setWizardStep(item.step)}
                                                className={`min-w-[130px] sm:min-w-0 p-2.5 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between gap-1.5 shrink-0 sm:shrink ${
                                                    isActive
                                                        ? (isRoyal 
                                                            ? 'bg-[#D4AF37] border-[#D4AF37] text-slate-950 font-black shadow-lg ring-2 ring-[#D4AF37]/50'
                                                            : isLuxury 
                                                                ? 'bg-amber-500 border-amber-500 text-slate-950 font-black shadow-lg ring-2 ring-amber-500/50'
                                                                : 'bg-indigo-600 border-indigo-600 text-white shadow-md ring-2 ring-indigo-500/30 font-black')
                                                        : isPassed
                                                        ? (isRoyal 
                                                            ? 'bg-emerald-950/40 border-emerald-500/40 text-emerald-300' 
                                                            : 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300')
                                                        : (isRoyal 
                                                            ? 'bg-[#0a1e48] border-[#1e335e] text-slate-300 hover:border-[#D4AF37]/40' 
                                                            : isLuxury 
                                                                ? 'bg-neutral-800/80 border-neutral-700 text-neutral-300 hover:border-amber-500/40' 
                                                                : 'bg-slate-50 dark:bg-neutral-850 border-slate-200 dark:border-neutral-700 text-slate-700 dark:text-slate-300 hover:border-indigo-400')
                                                }`}
                                            >
                                                <div className="flex items-center justify-between w-full">
                                                    <span className="text-[9.5px] font-black uppercase">Step {item.step}</span>
                                                    {isPassed ? (
                                                        <Check className={`w-3.5 h-3.5 ${isRoyal ? 'text-emerald-400' : 'text-emerald-600 dark:text-emerald-400'}`} />
                                                    ) : (
                                                        <IconComponent className={`w-3.5 h-3.5 ${isActive ? (isRoyal || isLuxury ? 'text-slate-950' : 'text-white') : 'opacity-70'}`} />
                                                    )}
                                                </div>
                                                <div>
                                                    <p className="text-xs font-black truncate leading-tight">{item.label}</p>
                                                    <p className={`text-[9px] font-semibold truncate ${isActive ? (isRoyal || isLuxury ? 'text-slate-900' : 'text-white/90') : 'opacity-75'}`}>{item.desc}</p>
                                                </div>
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>
                        )}

                        {(currentStep === 'PLAN_CONFIG' && !(formLayoutMode === 'WIZARD' && wizardStep === 5)) ? (
                            <>
                                {/* STREAMLINED QUICK RE-USE PREVIOUS SEAT BAR (EXTRA CLUTTER REMOVED) */}
                                {(isSinglePageMode || wizardStep === 1) && (memberPreviousSeat?.seatNumber || previousPlan?.seatId) && (
                                    <div className={`px-3 py-2 rounded-xl border flex flex-wrap items-center justify-between gap-2 ${
                                        isDiamondMode
                                            ? 'bg-cyan-500/10 border-cyan-500/35 text-cyan-950 dark:text-cyan-100'
                                            : 'bg-amber-500/10 border-amber-500/30 text-amber-950 dark:text-amber-100'
                                    }`}>
                                        <span className="text-[11px] font-black flex items-center gap-1.5 flex-wrap">
                                            <span>🪑 पुरानी सीट: #{memberPreviousSeat?.seatNumber || seats.find(s => s.id === previousPlan?.seatId)?.seatNumber || previousPlan?.seatId}</span>
                                            {previousPlan?.receiptNo && (
                                                <span className="text-[10px] font-mono opacity-75">• पिछली रसीद #{previousPlan.receiptNo}</span>
                                            )}
                                        </span>
                                        <button
                                            type="button"
                                            onClick={() => {
                                                const prevSeatObj = memberPreviousSeat || (previousPlan?.seatId ? seats.find(s => s.id === previousPlan.seatId) : null);
                                                if (prevSeatObj) {
                                                    setActivationData(prev => ({ ...prev, seatId: prevSeatObj.id, membershipClass: 'PERMANENT' }));
                                                    setActiveSection(3);
                                                    setTimeout(() => {
                                                        sectionSeatRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                                                    }, 150);
                                                }
                                            }}
                                            className="px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-[9.5px] uppercase tracking-wider transition-all cursor-pointer shadow-xs"
                                        >
                                            यही सीट चुनें (Select)
                                        </button>
                                    </div>
                                )}

                                {/* Live Mistake-Prevention Guardrail Strip (गलती रोकथाम जांच) */}
                                {(() => {
                                    const isDateValid = Boolean(activationData.startDate && activationData.endDate && activationData.endDate > activationData.startDate);
                                    const isSeatOk = activationData.membershipClass === 'TEMPORARY' || Boolean(activationData.seatId);
                                    const isSerialOk = Boolean(activationData.receiptSerial.trim()) && receiptVerification.status !== 'INVALID';
                                    const paidSum = (activationData.cashPart || 0) + (activationData.onlinePart || 0);
                                    const isPayOk = activationData.hasInstallments || paidSum === activationData.totalValue;
                                    return (
                                        <div className="p-2.5 rounded-2xl bg-slate-100/80 dark:bg-neutral-800/70 border border-slate-200 dark:border-neutral-700/80 flex flex-wrap items-center gap-1.5 text-[10px] font-black">
                                            <span className="uppercase tracking-wider text-slate-500 dark:text-slate-400 mr-1 flex items-center gap-1">
                                                <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
                                                <span>त्वरित जांच:</span>
                                            </span>
                                            <span className="px-2 py-0.5 rounded-lg bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
                                                ✓ {activationData.membershipClass} • {activationData.duration}M
                                            </span>
                                            <span className={`px-2 py-0.5 rounded-lg border ${
                                                isDateValid
                                                    ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
                                                    : 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/40 animate-pulse'
                                            }`}>
                                                {isDateValid ? '✓ तारीख सही है' : '⚠️ समाप्ति तारीख जांचें!'}
                                            </span>
                                            <span className={`px-2 py-0.5 rounded-lg border ${
                                                isSeatOk
                                                    ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
                                                    : 'bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/40'
                                            }`}>
                                                {activationData.membershipClass === 'TEMPORARY'
                                                    ? '✓ Roaming Desk'
                                                    : activationData.seatId
                                                        ? `✓ Seat #${seats.find(s => s.id === activationData.seatId)?.seatNumber || activationData.seatId}`
                                                        : '⚠️ सीट चुनना बाकी'}
                                            </span>
                                            <span className={`px-2 py-0.5 rounded-lg border ${
                                                isSerialOk
                                                    ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
                                                    : 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/40 animate-pulse'
                                            }`}>
                                                {isSerialOk ? `✓ रसीद #${activationData.receiptSerial}` : '⚠️ रसीद नंबर जांचें!'}
                                            </span>
                                            <span className={`px-2 py-0.5 rounded-lg border tabular-nums ${
                                                isPayOk
                                                    ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
                                                    : 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/40 animate-pulse'
                                            }`}>
                                                {isPayOk ? `✓ ₹${paidSum}` : `⚠️ ₹${paidSum} ≠ ₹${activationData.totalValue}`}
                                            </span>
                                        </div>
                                    );
                                })()}

                                {/* Compact Section Jump Bar for Diamond & Classic Modes (Hidden in Simple View to avoid clutter) */}
                                {isSinglePageMode && !isCompactMode && !isSimpleView && (
                                    <div className={`flex flex-wrap items-center justify-between gap-1.5 p-2 rounded-xl border text-[9.5px] font-black uppercase tracking-wider ${
                                        isDiamondMode
                                            ? 'bg-sky-500/8 dark:bg-cyan-950/35 border-cyan-400/30'
                                            : 'bg-neutral-900/5 dark:bg-white/5 border-black/[0.04] dark:border-white/5'
                                    }`}>
                                        <button type="button" onClick={() => { setActiveSection(1); sectionClassificationRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }); }} className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer ${activeSection === 1 ? 'bg-cyan-600 text-white shadow-sm' : 'hover:bg-black/5 dark:hover:bg-white/5 text-slate-600 dark:text-slate-300'}`}>1. Type & Plan</button>
                                        <button type="button" onClick={() => { setActiveSection(2); sectionActivationRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }); }} className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer ${activeSection === 2 ? 'bg-cyan-600 text-white shadow-sm' : 'hover:bg-black/5 dark:hover:bg-white/5 text-slate-600 dark:text-slate-300'}`}>2. Dates</button>
                                        <button type="button" onClick={() => { setActiveSection(3); sectionSeatRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }); }} className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer ${activeSection === 3 ? 'bg-cyan-600 text-white shadow-sm' : 'hover:bg-black/5 dark:hover:bg-white/5 text-slate-600 dark:text-slate-300'}`}>3. Seat</button>
                                        <button type="button" onClick={() => { setActiveSection(4); sectionCreditRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }); }} className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer ${activeSection === 4 ? 'bg-cyan-600 text-white shadow-sm' : 'hover:bg-black/5 dark:hover:bg-white/5 text-slate-600 dark:text-slate-300'}`}>4. Payment</button>
                                        <button type="button" onClick={() => { setActiveSection(5); sectionLedgerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }); }} className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer ${activeSection === 5 ? 'bg-cyan-600 text-white shadow-sm' : 'hover:bg-black/5 dark:hover:bg-white/5 text-slate-600 dark:text-slate-300'}`}>5. Receipt</button>
                                    </div>
                                )}

                        {/* SECTION 1: Membership Type & Plan Months Duration */}
                        {(isSinglePageMode || wizardStep === 1) && (
                        <div 
                            ref={sectionClassificationRef}
                            onClick={() => setActiveSection(1)}
                            className={`p-4 sm:p-5 rounded-2xl border-2 transition-all duration-300 space-y-4 shadow-sm ${activeSection === 1 ? 'bg-white dark:bg-neutral-900 border-brand-500 ring-4 ring-brand-500/10 shadow-md' : 'bg-white dark:bg-neutral-900/90 border-slate-200 dark:border-neutral-800'}`}
                        >
                            {/* 1.1: Type: Permanent vs Temporary */}
                            <div className="space-y-2">
                                <div className="flex items-center justify-between">
                                    <label className={labelClass + " flex items-center gap-1.5 !mb-0"}>
                                        <ShieldCheck className="w-4 h-4 text-brand-500" />
                                        <span>1. Membership Type</span>
                                        <InfoTip text="Permanent members get fixed reserved seat nodes and priority renewals. Temporary members get roaming seats or temporary flex desks. Changing type updates monthly rates automatically." />
                                    </label>
                                    <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400">
                                        Selected: <strong className="text-slate-900 dark:text-white uppercase">{activationData.membershipClass}</strong>
                                    </span>
                                </div>

                                <div className="grid grid-cols-2 gap-3">
                                    <button 
                                        type="button"
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            handleToggleClass('PERMANENT');
                                        }} 
                                        className={`p-3.5 sm:p-4 rounded-xl border-2 transition-all flex flex-col items-center gap-1.5 cursor-pointer ${activationData.membershipClass === 'PERMANENT' ? 'bg-brand-600 border-brand-600 text-white shadow-md scale-105 font-black ring-4 ring-brand-500/20' : 'bg-white dark:bg-neutral-800 border-slate-200 dark:border-neutral-700 text-slate-800 dark:text-slate-100 hover:border-brand-400'}`}
                                    >
                                        <div className="flex items-center gap-1.5">
                                            <ShieldCheck className="w-5 h-5" />
                                            <span className="font-extrabold text-xs uppercase tracking-wider">Permanent</span>
                                        </div>
                                        <span className={`text-[10.5px] font-black ${activationData.membershipClass === 'PERMANENT' ? 'text-white/95' : 'text-slate-600 dark:text-slate-300'}`}>
                                            ₹{appSettings?.permanentpricep || 400} / Mo
                                        </span>
                                    </button>
                                    <button 
                                        type="button"
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            handleToggleClass('TEMPORARY');
                                        }} 
                                        className={`p-3.5 sm:p-4 rounded-xl border-2 transition-all flex flex-col items-center gap-1.5 cursor-pointer ${activationData.membershipClass === 'TEMPORARY' ? 'bg-indigo-600 border-indigo-600 text-white shadow-md scale-105 font-black ring-4 ring-indigo-500/20' : 'bg-white dark:bg-neutral-800 border-slate-200 dark:border-neutral-700 text-slate-800 dark:text-slate-100 hover:border-indigo-400'}`}
                                    >
                                        <div className="flex items-center gap-1.5">
                                            <Zap className="w-5 h-5" />
                                            <span className="font-extrabold text-xs uppercase tracking-wider">Temporary</span>
                                        </div>
                                        <span className={`text-[10.5px] font-black ${activationData.membershipClass === 'TEMPORARY' ? 'text-white/95' : 'text-slate-600 dark:text-slate-300'}`}>
                                            ₹{appSettings?.temporarypricet || 250} / Mo
                                        </span>
                                    </button>
                                </div>
                            </div>

                            {/* 1.2: DIRECT MONTH SELECTION (Immediately after Permanent/Temporary) */}
                            <div ref={sectionDurationRef} className="pt-3 border-t border-slate-200/80 dark:border-neutral-700/80 space-y-3">
                                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                                    <div className="flex items-center gap-1.5">
                                        <Clock className="w-4 h-4 text-brand-500" />
                                        <span className="text-xs font-black uppercase tracking-wider text-slate-900 dark:text-white">
                                            Select Plan Months (अवधि चुनें)
                                        </span>
                                        <InfoTip text="Click a quick month pill or pick from the dropdown. Price is calculated automatically for your chosen membership type. Selecting a month advances to seat allocation." />
                                    </div>

                                    <div className="flex items-center gap-2">
                                        <select
                                            value={activationData.duration}
                                            onChange={(e) => {
                                                const m = parseInt(e.target.value, 10) || 1;
                                                handleCustomDurationDirect(m, true);
                                            }}
                                            className="px-2.5 py-1.5 rounded-xl bg-white dark:bg-neutral-800 border border-slate-300 dark:border-neutral-700 text-slate-900 dark:text-white text-xs font-black font-mono outline-none focus:border-brand-500 cursor-pointer shadow-xs"
                                            title="Select month from dropdown"
                                        >
                                            {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 18, 24].map((m) => {
                                                const matched = customPlans.find(p => p.months === m);
                                                const price = matched 
                                                    ? (activationData.membershipClass === 'PERMANENT' ? matched.permAmount : matched.tempAmount)
                                                    : (activationData.membershipClass === 'PERMANENT' ? (appSettings?.permanentpricep || 400) * m : (appSettings?.temporarypricet || 250) * m);
                                                return (
                                                    <option key={m} value={m}>
                                                        {m} {m === 1 ? 'Month' : 'Months'} (₹{price})
                                                    </option>
                                                );
                                            })}
                                        </select>

                                        <button
                                            type="button"
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                setShowDirectCustomInputs(prev => !prev);
                                            }}
                                            className={`px-2.5 py-1.5 rounded-xl text-[11px] font-black uppercase tracking-wider flex items-center gap-1 border transition-all cursor-pointer ${showDirectCustomInputs ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs' : 'bg-white dark:bg-neutral-800 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-neutral-700 hover:border-indigo-400'}`}
                                        >
                                            <Edit3 className="w-3 h-3" />
                                            <span>{showDirectCustomInputs ? 'Close' : 'Custom'}</span>
                                        </button>

                                        <button
                                            type="button"
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                setIsPlanConfigModalOpen(true);
                                            }}
                                            className="p-1.5 rounded-xl bg-amber-500/10 hover:bg-amber-500/20 text-amber-800 dark:text-amber-300 border border-amber-400/40 cursor-pointer transition-all"
                                            title="Configure plan rates"
                                        >
                                            <Settings2 className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                                        </button>
                                    </div>
                                </div>

                                {/* Action / Toast Feedback */}
                                {planActionFeedback && (
                                    <div className="p-2.5 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-900 dark:text-emerald-300 text-xs font-bold flex items-center gap-2 animate-in fade-in">
                                        <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0" />
                                        <span>{planActionFeedback}</span>
                                    </div>
                                )}

                                {/* 1-Click Fast Month Pills */}
                                <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                                    {(customPlans.filter(p => p.isShown).length > 0 ? customPlans.filter(p => p.isShown) : customPlans)
                                        .sort((a, b) => a.months - b.months)
                                        .map(plan => {
                                            const rate = activationData.membershipClass === 'PERMANENT' ? plan.permAmount : plan.tempAmount;
                                            const isSelected = !activationData.isCustomMode && activationData.duration === plan.months;
                                            const perMonth = Math.round(rate / (plan.months || 1));
                                            
                                            return (
                                                <button
                                                    key={plan.id}
                                                    type="button"
                                                    onClick={(e) => {
                                                        e.stopPropagation();
                                                        handleSelectPlan(plan);
                                                    }}
                                                    className={`relative p-2.5 rounded-xl flex flex-col items-center justify-center gap-0.5 transition-all border cursor-pointer ${
                                                        isSelected 
                                                            ? 'bg-brand-600 border-brand-600 text-white shadow-md scale-105 font-black ring-2 ring-brand-400/40' 
                                                            : 'bg-white dark:bg-neutral-800 border-slate-200 dark:border-neutral-700 hover:border-brand-500 hover:shadow-xs text-slate-900 dark:text-slate-100'
                                                    }`}
                                                >
                                                    {plan.tag && (
                                                        <span className={`text-[6.5px] font-black uppercase px-1 rounded-full absolute -top-1.5 tracking-tight ${
                                                            isSelected 
                                                                ? 'bg-amber-300 text-slate-950' 
                                                                : 'bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-200 border border-amber-300 dark:border-amber-700'
                                                        }`}>
                                                            {plan.tag}
                                                        </span>
                                                    )}
                                                    <span className="text-sm font-black">{plan.months}M</span>
                                                    <span className={`text-[11px] font-mono font-black ${isSelected ? 'text-white' : 'text-emerald-600 dark:text-emerald-400'}`}>
                                                        ₹{rate.toLocaleString('en-IN')}
                                                    </span>
                                                    <span className={`text-[8px] font-medium ${isSelected ? 'text-white/80' : 'text-slate-500 dark:text-slate-400'}`}>
                                                        ₹{perMonth}/mo
                                                    </span>
                                                </button>
                                            );
                                        })}
                                </div>

                                {/* Custom Input Drawer (if open) */}
                                {showDirectCustomInputs && (
                                    <div className="p-3.5 rounded-xl bg-white dark:bg-neutral-800/90 border-2 border-indigo-500/30 dark:border-indigo-500/40 space-y-3 shadow-xs animate-in fade-in duration-200">
                                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                                            <div className="flex items-center gap-2">
                                                <div className="w-6 h-6 rounded-lg bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center font-black">
                                                    <Edit3 className="w-3.5 h-3.5" />
                                                </div>
                                                <h5 className="text-xs font-black uppercase tracking-wider text-slate-900 dark:text-white">
                                                    Custom Duration & Fee
                                                </h5>
                                            </div>
                                            <button
                                                type="button"
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    handleSaveCurrentAsPreset();
                                                }}
                                                className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-black text-[10px] uppercase tracking-wider flex items-center gap-1 shadow-xs cursor-pointer active:scale-95 transition-all self-start sm:self-auto"
                                                title="Save into quick presets"
                                            >
                                                <Plus className="w-3 h-3" />
                                                <span>Save Quick Button</span>
                                            </button>
                                        </div>

                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                            <div className="space-y-1">
                                                <label className="text-[10px] font-black uppercase tracking-wider text-slate-600 dark:text-slate-300 flex items-center justify-between">
                                                    <span>Duration (Months)</span>
                                                    <span className="font-mono text-indigo-600 dark:text-indigo-400">{activationData.duration} Month(s)</span>
                                                </label>
                                                <div className="flex items-center gap-1.5">
                                                    <button
                                                        type="button"
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            handleCustomDurationDirect(Math.max(1, activationData.duration - 1));
                                                        }}
                                                        className="w-9 h-9 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-neutral-700 dark:hover:bg-neutral-600 text-slate-900 dark:text-white font-black text-base flex items-center justify-center cursor-pointer active:scale-90 transition-all border border-slate-200 dark:border-neutral-600"
                                                    >
                                                        -
                                                    </button>
                                                    <div className="relative flex-1">
                                                        <input 
                                                            type="number"
                                                            min={1}
                                                            max={60}
                                                            value={activationData.duration}
                                                            onChange={(e) => handleCustomDurationDirect(parseInt(e.target.value, 10) || 1)}
                                                            className="w-full px-3 py-2 rounded-lg border-2 border-slate-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-slate-950 dark:text-white font-mono font-black text-center text-sm focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 outline-none shadow-inner"
                                                            placeholder="1"
                                                        />
                                                        <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[10px] font-bold text-slate-400 pointer-events-none">
                                                            Mo
                                                        </span>
                                                    </div>
                                                    <button
                                                        type="button"
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            handleCustomDurationDirect(activationData.duration + 1);
                                                        }}
                                                        className="w-9 h-9 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-neutral-700 dark:hover:bg-neutral-600 text-slate-900 dark:text-white font-black text-base flex items-center justify-center cursor-pointer active:scale-90 transition-all border border-slate-200 dark:border-neutral-600"
                                                    >
                                                        +
                                                    </button>
                                                </div>
                                            </div>

                                            <div className="space-y-1">
                                                <label className="text-[10px] font-black uppercase tracking-wider text-slate-600 dark:text-slate-300 flex items-center justify-between">
                                                    <span>Custom Total Fee (₹)</span>
                                                    <span className="font-mono text-emerald-600 dark:text-emerald-400 font-black">₹{activationData.totalValue}</span>
                                                </label>
                                                <div className="relative">
                                                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-black text-slate-400">
                                                        ₹
                                                    </span>
                                                    <input 
                                                        type="number"
                                                        min={0}
                                                        step={50}
                                                        value={activationData.totalValue}
                                                        onChange={(e) => handleCustomAmountDirect(Math.max(0, parseInt(e.target.value, 10) || 0))}
                                                        className="w-full pl-7 pr-3 py-2 rounded-lg border-2 border-slate-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-slate-950 dark:text-white font-mono font-black text-sm focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 outline-none shadow-inner"
                                                        placeholder="400"
                                                    />
                                                </div>
                                            </div>
                                        </div>

                                        <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-200/60 dark:border-neutral-700/60">
                                            <span className="text-[9px] font-black uppercase text-slate-400 mr-1">Adjust:</span>
                                            <button
                                                type="button"
                                                onClick={(e) => { e.stopPropagation(); handleQuickDiscount(50); }}
                                                className="px-2 py-0.5 rounded bg-slate-100 hover:bg-slate-200 dark:bg-neutral-700 text-slate-800 dark:text-slate-200 text-[10px] font-black cursor-pointer"
                                            >
                                                -₹50
                                            </button>
                                            <button
                                                type="button"
                                                onClick={(e) => { e.stopPropagation(); handleQuickDiscount(100); }}
                                                className="px-2 py-0.5 rounded bg-slate-100 hover:bg-slate-200 dark:bg-neutral-700 text-slate-800 dark:text-slate-200 text-[10px] font-black cursor-pointer"
                                            >
                                                -₹100
                                            </button>
                                            <button
                                                type="button"
                                                onClick={(e) => { e.stopPropagation(); handleQuickRoundOff(); }}
                                                className="px-2 py-0.5 rounded bg-slate-100 hover:bg-slate-200 dark:bg-neutral-700 text-slate-800 dark:text-slate-200 text-[10px] font-black cursor-pointer"
                                            >
                                                Round Off
                                            </button>
                                            <button
                                                type="button"
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    const baseRate = getTieredPrice(activationData.membershipClass, activationData.duration);
                                                    let addon = 0;
                                                    if (facilities.locker) addon += 100 * activationData.duration;
                                                    if (facilities.cabinPriority) addon += 200 * activationData.duration;
                                                    handleCustomAmountDirect(baseRate + addon);
                                                }}
                                                className="px-2 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 text-[10px] font-black cursor-pointer ml-auto"
                                            >
                                                Reset Standard
                                            </button>
                                        </div>
                                    </div>
                                )}

                                {/* Live Plan Projection Strip */}
                                <div className="p-3 rounded-xl bg-slate-100/90 dark:bg-neutral-800/80 border border-slate-200 dark:border-neutral-700 flex flex-wrap items-center justify-between gap-2.5 text-xs">
                                    <div className="flex items-center gap-2.5">
                                        <div className="w-8 h-8 rounded-lg bg-brand-500/15 text-brand-600 dark:text-brand-400 flex items-center justify-center font-black text-xs">
                                            {activationData.duration}M
                                        </div>
                                        <div>
                                            <div className="flex items-center gap-1.5">
                                                <span className="font-black text-slate-900 dark:text-white">
                                                    {activationData.duration} Month ({activationData.membershipClass})
                                                </span>
                                                <span className="px-1.5 py-0.5 rounded bg-brand-500/10 text-brand-700 dark:text-brand-300 font-mono font-bold text-[9.5px]">
                                                    ₹{Math.round(activationData.totalValue / (activationData.duration || 1))}/Mo
                                                </span>
                                            </div>
                                            <p className="text-[10.5px] text-slate-500 dark:text-slate-400 mt-0.5">
                                                Valid: <strong className="text-slate-900 dark:text-white">{formatDayDateMonthYear(activationData.startDate)}</strong> ➔ <strong className="text-rose-600 dark:text-rose-400">{formatDayDateMonthYear(activationData.endDate)}</strong>
                                            </p>
                                        </div>
                                    </div>

                                    <div className="flex items-center gap-2.5">
                                        <div className="text-right">
                                            <p className="text-[8.5px] font-black uppercase text-slate-400">Total Fee</p>
                                            <p className="text-sm font-mono font-black text-emerald-600 dark:text-emerald-400">
                                                ₹{activationData.totalValue.toLocaleString('en-IN')}
                                            </p>
                                        </div>
                                        <button
                                            type="button"
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                setActiveSection(2);
                                                if (formLayoutMode === 'WIZARD') setWizardStep(2);
                                                setTimeout(() => sectionActivationRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 150);
                                            }}
                                            className="px-3 py-1.5 rounded-lg bg-brand-600 hover:bg-brand-500 text-white font-black text-[10px] uppercase tracking-wider flex items-center gap-1 cursor-pointer transition-all shadow-xs"
                                        >
                                            <span>Next: Validity Dates</span>
                                            <ArrowRight className="w-3 h-3" />
                                        </button>
                                    </div>
                                </div>
                            </div>
                        </div>
                        )}



                        {/* PLAN CONFIGURATION & SHOWN MONTHS MODAL */}
                        {isPlanConfigModalOpen && (
                            <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 animate-in fade-in duration-200">
                                <div className="bg-white dark:bg-neutral-900 rounded-3xl border border-slate-200 dark:border-neutral-800 shadow-2xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden animate-in zoom-in-95">
                                    {/* Modal Header */}
                                    <div className="p-4 sm:p-5 border-b border-slate-200 dark:border-neutral-800 flex items-center justify-between bg-slate-50 dark:bg-neutral-950/50">
                                        <div className="flex items-center gap-3">
                                            <div className="w-10 h-10 rounded-2xl bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center font-black">
                                                <Settings2 className="w-5 h-5" />
                                            </div>
                                            <div>
                                                <h3 className="text-sm sm:text-base font-black uppercase tracking-tight text-slate-900 dark:text-white">
                                                    Configure Plans & Shown Months
                                                </h3>
                                                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                                    Select which months appear in the quick bar and set custom rates.
                                                </p>
                                            </div>
                                        </div>
                                        <button
                                            type="button"
                                            onClick={() => setIsPlanConfigModalOpen(false)}
                                            className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 dark:bg-neutral-800 dark:hover:bg-neutral-700 flex items-center justify-center text-slate-500 hover:text-slate-800 dark:hover:text-white cursor-pointer"
                                        >
                                            <X className="w-4 h-4" />
                                        </button>
                                    </div>

                                    {/* Modal Body */}
                                    <div className="p-4 sm:p-5 overflow-y-auto space-y-5 flex-1 text-xs">
                                        {/* Table of plans */}
                                        <div className="space-y-2">
                                            <div className="flex items-center justify-between text-[10.5px] font-black uppercase tracking-wider text-slate-500 px-1">
                                                <span>Plan Presets & Visibility (दिखाएं या छुपाएं)</span>
                                                <span>Showing {customPlans.filter(p => p.isShown).length} of {customPlans.length}</span>
                                            </div>

                                            <div className="space-y-2">
                                                {customPlans.sort((a, b) => a.months - b.months).map(plan => (
                                                    <div 
                                                        key={plan.id}
                                                        className={`p-3 rounded-2xl border transition-all flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 ${plan.isShown ? 'bg-white dark:bg-neutral-850 border-brand-500/40 shadow-xs' : 'bg-slate-50/70 dark:bg-neutral-900/40 border-slate-200 dark:border-neutral-800 opacity-70'}`}
                                                    >
                                                        <div className="flex items-center gap-3">
                                                            <button
                                                                type="button"
                                                                onClick={() => handleTogglePlanShown(plan.id)}
                                                                className={`w-6 h-6 rounded-lg flex items-center justify-center transition-all cursor-pointer ${plan.isShown ? 'bg-brand-600 text-white shadow-xs' : 'border border-slate-300 dark:border-neutral-700 bg-white dark:bg-neutral-800 text-transparent'}`}
                                                                title={plan.isShown ? "Hide from quick select" : "Show in quick select"}
                                                            >
                                                                <Check className="w-3.5 h-3.5" />
                                                            </button>
                                                            <div>
                                                                <div className="flex items-center gap-2">
                                                                    <span className="text-sm font-black text-slate-900 dark:text-white">
                                                                        {plan.months} Month{plan.months > 1 ? 's' : ''} ({plan.months}M)
                                                                    </span>
                                                                    {plan.isShown ? (
                                                                        <span className="text-[8px] font-black uppercase px-2 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300">
                                                                            Visible in Bar
                                                                        </span>
                                                                    ) : (
                                                                        <span className="text-[8px] font-bold uppercase px-2 py-0.5 rounded bg-slate-200 dark:bg-neutral-800 text-slate-500">
                                                                            Hidden
                                                                        </span>
                                                                    )}
                                                                </div>
                                                                <input 
                                                                    type="text"
                                                                    value={plan.tag || ''}
                                                                    onChange={(e) => handleUpdatePlan(plan.id, { tag: e.target.value })}
                                                                    placeholder="Optional Tag (e.g. Offer)"
                                                                    className="text-[10px] text-amber-600 dark:text-amber-400 placeholder:text-slate-400 bg-transparent outline-none mt-0.5 border-b border-transparent hover:border-slate-300 focus:border-brand-500"
                                                                />
                                                            </div>
                                                        </div>

                                                        <div className="flex items-center gap-3 w-full sm:w-auto justify-between sm:justify-end">
                                                            <div className="flex items-center gap-2">
                                                                <div>
                                                                    <label className="text-[8px] font-black uppercase text-slate-400 block">Permanent ₹</label>
                                                                    <input 
                                                                        type="number"
                                                                        value={plan.permAmount}
                                                                        onChange={(e) => handleUpdatePlan(plan.id, { permAmount: Number(e.target.value) || 0 })}
                                                                        className="w-20 px-2 py-1.5 rounded-lg border border-slate-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 font-mono font-bold text-slate-900 dark:text-white text-xs outline-none focus:border-brand-500"
                                                                    />
                                                                </div>
                                                                <div>
                                                                    <label className="text-[8px] font-black uppercase text-slate-400 block">Temporary ₹</label>
                                                                    <input 
                                                                        type="number"
                                                                        value={plan.tempAmount}
                                                                        onChange={(e) => handleUpdatePlan(plan.id, { tempAmount: Number(e.target.value) || 0 })}
                                                                        className="w-20 px-2 py-1.5 rounded-lg border border-slate-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 font-mono font-bold text-slate-900 dark:text-white text-xs outline-none focus:border-brand-500"
                                                                    />
                                                                </div>
                                                            </div>

                                                            <button
                                                                type="button"
                                                                onClick={() => handleDeleteCustomPlan(plan.id)}
                                                                className="text-slate-400 hover:text-rose-500 p-1.5 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-all cursor-pointer"
                                                                title="Delete this plan"
                                                            >
                                                                <Trash2 className="w-4 h-4" />
                                                            </button>
                                                        </div>
                                                    </div>
                                                ))}
                                            </div>
                                        </div>

                                        {/* ADD NEW PLAN ROW */}
                                        <div className="p-4 rounded-2xl bg-indigo-50/50 dark:bg-indigo-950/20 border border-indigo-200 dark:border-indigo-800/40 space-y-3">
                                            <h4 className="text-xs font-black uppercase tracking-wider text-indigo-950 dark:text-indigo-200 flex items-center gap-1.5">
                                                <Plus className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                                                <span>Add New Custom Month & Rate (नया महीना व रेट जोड़ें)</span>
                                            </h4>
                                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                                                <div>
                                                    <label className="text-[8.5px] font-bold uppercase text-slate-500 block mb-1">Months (महीने)</label>
                                                    <input 
                                                        type="number"
                                                        min={1}
                                                        max={60}
                                                        value={newCustomPlanMonth}
                                                        onChange={(e) => setNewCustomPlanMonth(parseInt(e.target.value, 10) || 1)}
                                                        className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 font-mono font-bold text-slate-900 dark:text-white text-xs outline-none focus:border-indigo-500"
                                                        placeholder="4"
                                                    />
                                                </div>
                                                <div>
                                                    <label className="text-[8.5px] font-bold uppercase text-slate-500 block mb-1">Permanent Fee (₹)</label>
                                                    <input 
                                                        type="number"
                                                        min={0}
                                                        value={newCustomPlanPermRate}
                                                        onChange={(e) => setNewCustomPlanPermRate(parseInt(e.target.value, 10) || 0)}
                                                        className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 font-mono font-bold text-slate-900 dark:text-white text-xs outline-none focus:border-indigo-500"
                                                        placeholder="1500"
                                                    />
                                                </div>
                                                <div>
                                                    <label className="text-[8.5px] font-bold uppercase text-slate-500 block mb-1">Temporary Fee (₹)</label>
                                                    <input 
                                                        type="number"
                                                        min={0}
                                                        value={newCustomPlanTempRate}
                                                        onChange={(e) => setNewCustomPlanTempRate(parseInt(e.target.value, 10) || 0)}
                                                        className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 font-mono font-bold text-slate-900 dark:text-white text-xs outline-none focus:border-indigo-500"
                                                        placeholder="950"
                                                    />
                                                </div>
                                                <div>
                                                    <label className="text-[8.5px] font-bold uppercase text-slate-500 block mb-1">Tag / Label</label>
                                                    <input 
                                                        type="text"
                                                        value={newCustomPlanTag}
                                                        onChange={(e) => setNewCustomPlanTag(e.target.value)}
                                                        className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-slate-900 dark:text-white text-xs outline-none focus:border-indigo-500"
                                                        placeholder="e.g. Special Deal"
                                                    />
                                                </div>
                                            </div>
                                            <button
                                                type="button"
                                                onClick={handleAddNewCustomPlan}
                                                className="w-full sm:w-auto px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-black text-xs uppercase tracking-wider flex items-center justify-center gap-1.5 shadow-sm cursor-pointer transition-all active:scale-95"
                                            >
                                                <Plus className="w-4 h-4" />
                                                <span>Add Plan to Presets</span>
                                            </button>
                                        </div>
                                    </div>

                                    {/* Modal Footer */}
                                    <div className="p-4 border-t border-slate-200 dark:border-neutral-800 flex items-center justify-between bg-slate-50 dark:bg-neutral-950/50">
                                        <button
                                            type="button"
                                            onClick={handleResetPlansToDefault}
                                            className="px-3.5 py-2 rounded-xl text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white text-xs font-bold transition-all cursor-pointer"
                                        >
                                            Reset Defaults
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => {
                                                saveCustomPlans(customPlans);
                                                setIsPlanConfigModalOpen(false);
                                                setPlanActionFeedback('मंथ प्लान्स स्थानीय कैश (Local Storage) में सुरक्षित हो गए!');
                                                setTimeout(() => setPlanActionFeedback(null), 3500);
                                            }}
                                            className="px-5 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-500 text-white font-black text-xs uppercase tracking-wider shadow-md cursor-pointer transition-all active:scale-95"
                                        >
                                            Done & Save
                                        </button>
                                    </div>
                                </div>
                            </div>
                        )}

                        {/* SECTION 2: Dates & Activation period */}
                        {(isSinglePageMode || wizardStep === 2) && (
                        <div 
                            ref={sectionActivationRef}
                            onClick={() => setActiveSection(2)}
                            className={`p-4 sm:p-5 rounded-2xl border-2 transition-all duration-300 space-y-4 shadow-sm ${activeSection === 2 ? 'bg-white dark:bg-neutral-900 border-indigo-500 ring-4 ring-indigo-500/10 shadow-md' : 'bg-white dark:bg-neutral-900/90 border-slate-200 dark:border-neutral-800'}`}
                        >
                            <div className="flex items-center justify-between border-b border-slate-200/80 dark:border-neutral-800 pb-3">
                                <div className="flex items-center gap-2.5">
                                    <div className="w-8 h-8 rounded-xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center font-bold">
                                        <Calendar className="w-4.5 h-4.5" />
                                    </div>
                                    <div>
                                        <label className="text-xs font-black uppercase tracking-wider text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                                            Plan Validity & Activation Dates (वैधता व तारीख)
                                        </label>
                                        <p className="text-[10px] font-semibold text-slate-700 dark:text-slate-300 tracking-wide mt-0.5">
                                            सदस्यता शुरू होने और समाप्त होने की तारीख निर्धारित करें
                                        </p>
                                    </div>
                                </div>
                                <span className="text-[9.5px] font-black uppercase tracking-wider text-indigo-600 dark:text-indigo-400 bg-indigo-500/10 px-2.5 py-1 rounded-full border border-indigo-500/20">
                                    Day, Date Month Year Format
                                </span>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                {/* Highlighted Registry Activation Date Card */}
                                <div 
                                    onClick={() => {
                                        if (appSettings?.gov?.flexlock && currentUser.role === Role.ADMIN) return;
                                        try {
                                            startDatePickerRef.current?.showPicker();
                                        } catch {
                                            startDatePickerRef.current?.focus();
                                        }
                                    }}
                                    className="p-4 rounded-2xl border-2 border-indigo-500 bg-indigo-50/80 dark:bg-indigo-950/40 ring-4 ring-indigo-500/15 shadow-sm hover:border-indigo-600 transition-all cursor-pointer relative group"
                                >
                                    <div className="flex items-center justify-between mb-2">
                                        <label className="text-xs font-black uppercase tracking-wider text-indigo-950 dark:text-indigo-200 flex items-center gap-1.5 cursor-pointer">
                                            <Calendar className="w-4 h-4 text-indigo-600 dark:text-indigo-400" /> Registry Activation (शुरुआती तारीख)
                                        </label>
                                        <span className="px-2.5 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider bg-indigo-600 text-white shadow-xs animate-pulse">
                                            🟢 बदलें (Click to Edit)
                                        </span>
                                    </div>

                                    <div className="relative">
                                        <input 
                                            ref={startActivationDateInputRef}
                                            type="text" 
                                            readOnly
                                            className="w-full py-2.5 px-3.5 rounded-xl border-2 border-indigo-400 dark:border-indigo-500/80 bg-white dark:bg-neutral-900 font-mono font-black text-sm text-slate-950 dark:text-white cursor-pointer shadow-inner pr-10 hover:border-indigo-600 transition-all outline-none" 
                                            value={formatDayDateMonthYear(activationData.startDate)} 
                                        />
                                        <input 
                                            ref={startDatePickerRef}
                                            type="date" 
                                            value={activationData.startDate} 
                                            disabled={appSettings?.gov?.flexlock && currentUser.role === Role.ADMIN}
                                            onChange={e => {
                                                if (!e.target.value) return;
                                                const newStart = e.target.value;
                                                const start = new Date(newStart);
                                                const end = new Date(start);
                                                end.setMonth(end.getMonth() + activationData.duration);
                                                const newEnd = end.toISOString().split('T')[0];
                                                setActivationData(prev => ({
                                                    ...prev, 
                                                    startDate: newStart,
                                                    endDate: prev.isCustomEndDate && prev.endDate ? prev.endDate : newEnd
                                                }));
                                            }} 
                                            className="absolute inset-0 w-full h-full opacity-0 cursor-pointer disabled:cursor-not-allowed"
                                            title="तारीख चुनने के लिए क्लिक करें"
                                        />
                                        <div className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none p-1 rounded-md text-indigo-600 dark:text-indigo-400">
                                            <Calendar className="w-4 h-4" />
                                        </div>
                                    </div>

                                    <div className="flex items-center justify-between mt-2 px-1 text-[10px]">
                                        <p className="font-bold text-indigo-900 dark:text-indigo-200 flex items-center gap-1">
                                            <span>👉 सदस्यता इसी तारीख से शुरू होगी</span>
                                        </p>
                                        <span className="font-mono font-black text-indigo-950 dark:text-indigo-200 bg-indigo-200/80 dark:bg-indigo-900/70 px-2 py-0.5 rounded-md border border-indigo-300 dark:border-indigo-700">
                                            📅 {activationData.startDate}
                                        </span>
                                    </div>
                                    {/* 1-Tap Quick Switch: Today vs Previous Expiry */}
                                    <div className="flex flex-wrap items-center gap-1.5 mt-2 pt-2 border-t border-indigo-200/70 dark:border-indigo-800/60">
                                        {(() => {
                                            const todayStr = MockDb.getISTDate().split('T')[0];
                                            const prevExpStr = previousPlan?.endDate ? previousPlan.endDate.split('T')[0] : '';
                                            const applyStart = (targetStr: string) => {
                                                const start = new Date(targetStr);
                                                const end = new Date(start);
                                                end.setMonth(end.getMonth() + activationData.duration);
                                                const computedEnd = end.toISOString().split('T')[0];
                                                setActivationData(prev => ({
                                                    ...prev,
                                                    startDate: targetStr,
                                                    endDate: prev.isCustomEndDate && prev.endDate ? prev.endDate : computedEnd
                                                }));
                                            };
                                            return (
                                                <>
                                                    <button
                                                        type="button"
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            if (!(appSettings?.gov?.flexlock && currentUser.role === Role.ADMIN)) {
                                                                applyStart(todayStr);
                                                            }
                                                        }}
                                                        className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase cursor-pointer transition-all ${
                                                            activationData.startDate === todayStr
                                                                ? 'bg-indigo-600 text-white shadow-xs'
                                                                : 'bg-white dark:bg-neutral-900 text-indigo-900 dark:text-indigo-200 border border-indigo-300 dark:border-indigo-700'
                                                        }`}
                                                    >
                                                        📅 आज से
                                                    </button>
                                                    {prevExpStr && (
                                                        <button
                                                            type="button"
                                                            onClick={(e) => {
                                                                e.stopPropagation();
                                                                if (!(appSettings?.gov?.flexlock && currentUser.role === Role.ADMIN)) {
                                                                    applyStart(prevExpStr);
                                                                }
                                                            }}
                                                            className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase cursor-pointer transition-all ${
                                                                activationData.startDate === prevExpStr
                                                                    ? 'bg-indigo-600 text-white shadow-xs'
                                                                    : 'bg-white dark:bg-neutral-900 text-indigo-900 dark:text-indigo-200 border border-indigo-300 dark:border-indigo-700'
                                                            }`}
                                                        >
                                                            ⏭️ पिछली समाप्ति ({prevExpStr})
                                                        </button>
                                                    )}
                                                </>
                                            );
                                        })()}
                                    </div>
                                    {appSettings?.gov?.flexlock && currentUser.role === Role.ADMIN && (
                                        <p className="text-[8.5px] font-black text-amber-700 dark:text-amber-400 uppercase mt-1">Date selection locked by governance</p>
                                    )}
                                </div>

                                {/* Interactive Termination Target Date Card with Clickable Picker */}
                                <div 
                                    onClick={() => {
                                        try {
                                            endDatePickerRef.current?.showPicker();
                                        } catch {
                                            endDatePickerRef.current?.focus();
                                        }
                                    }}
                                    className="p-4 rounded-2xl border-2 border-rose-400 dark:border-rose-900/70 bg-rose-50/70 dark:bg-rose-950/30 shadow-xs relative cursor-pointer group hover:border-rose-500 transition-all"
                                >
                                    <div className="flex items-center justify-between mb-2">
                                        <label className="text-xs font-black uppercase tracking-wider text-rose-950 dark:text-rose-200 flex items-center gap-1.5 cursor-pointer">
                                            <Calendar className="w-4 h-4 text-rose-600 dark:text-rose-400" /> Termination Target (समाप्ति तारीख)
                                        </label>
                                        <span className="px-2.5 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider bg-rose-600 text-white shadow-xs">
                                            🟢 बदलें (Click to Edit)
                                        </span>
                                    </div>

                                    <div className="relative">
                                        <input 
                                            type="text" 
                                            readOnly 
                                            className="w-full py-2.5 px-3.5 rounded-xl border-2 border-rose-300 dark:border-rose-900/60 bg-white dark:bg-neutral-900 font-mono font-black text-sm text-slate-950 dark:text-white cursor-pointer shadow-inner pr-10 hover:border-rose-500 transition-all outline-none" 
                                            value={formatDayDateMonthYear(activationData.endDate)} 
                                        />
                                        <input 
                                            ref={endDatePickerRef}
                                            type="date" 
                                            value={activationData.endDate} 
                                            onChange={e => {
                                                if (!e.target.value) return;
                                                setActivationData(prev => ({
                                                    ...prev, 
                                                    endDate: e.target.value,
                                                    isCustomEndDate: true
                                                }));
                                            }} 
                                            className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                                            title="समाप्ति तारीख बदलने के लिए क्लिक करें"
                                        />
                                        <div className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none p-1 rounded-md text-rose-500">
                                            <Calendar className="w-4 h-4" />
                                        </div>
                                    </div>

                                    <div className="flex items-center justify-between mt-2 px-1 text-[10px]">
                                        <p className="font-bold text-rose-900 dark:text-rose-200">
                                            {activationData.isCustomEndDate ? '✏️ कस्टम समाप्ति तारीख' : `चयनित ${activationData.duration} माह की समाप्ति तारीख`}
                                        </p>
                                        <span className="font-mono font-black text-rose-950 dark:text-rose-200 bg-rose-200/80 dark:bg-rose-900/70 px-2 py-0.5 rounded-md border border-rose-300 dark:border-rose-700">
                                            🏁 {activationData.endDate}
                                        </span>
                                    </div>
                                </div>
                            </div>

                            {/* Previous Plan End Date & Fee Payment Delay Highlight */}
                            {previousPlan?.endDate && (() => {
                                const diff = getDayDifferenceFromToday(previousPlan.endDate);
                                if (!diff) return null;
                                return (
                                    <div className={`p-3 rounded-xl border flex items-center justify-between gap-2.5 text-xs ${
                                        diff.status === 'EXPIRED' 
                                            ? 'bg-rose-500/10 dark:bg-rose-950/40 border-rose-500/30 text-rose-950 dark:text-rose-200' 
                                            : diff.status === 'TODAY'
                                                ? 'bg-amber-500/10 dark:bg-amber-950/40 border-amber-500/30 text-amber-950 dark:text-amber-200'
                                                : 'bg-emerald-500/10 dark:bg-emerald-950/40 border-emerald-500/30 text-emerald-950 dark:text-emerald-200'
                                    }`}>
                                        <div className="flex items-center gap-2">
                                            <span className="text-base">{diff.status === 'EXPIRED' ? '⚠️' : diff.status === 'TODAY' ? '⏰' : '✅'}</span>
                                            <div>
                                                <p className="font-extrabold text-[11px] leading-tight">
                                                    {diff.status === 'EXPIRED' 
                                                        ? `पिछली समाप्ति (${formatDayDateMonthYear(previousPlan.endDate)}) के ${diff.diffDays} दिन बाद फीस जमा की जा रही है`
                                                        : diff.status === 'TODAY'
                                                            ? `पिछली वैधता आज ही समाप्त हुई है (${formatDayDateMonthYear(previousPlan.endDate)})`
                                                            : `पिछली वैधता अभी एक्टिव है (${formatDayDateMonthYear(previousPlan.endDate)}) • अग्रिम रिन्यूअल`}
                                                </p>
                                                <p className="text-[9.5px] opacity-75 font-semibold mt-0.5">
                                                    आज की तारीख: {formatDayDateMonthYear(MockDb.getISTDate().split('T')[0])}
                                                </p>
                                            </div>
                                        </div>
                                        <span className={`px-2.5 py-1 rounded-lg text-[9.5px] font-mono font-black uppercase whitespace-nowrap shadow-xs ${
                                            diff.status === 'EXPIRED'
                                                ? 'bg-rose-600 text-white'
                                                : diff.status === 'TODAY'
                                                    ? 'bg-amber-500 text-slate-900'
                                                    : 'bg-emerald-600 text-white'
                                        }`}>
                                            {diff.status === 'EXPIRED' ? `${diff.diffDays} Days Overdue` : diff.status === 'TODAY' ? 'Due Today' : `${Math.abs(diff.diffDays)} Days Active`}
                                        </span>
                                    </div>
                                );
                            })()}

                            {(!isSimpleView || showSimpleTimestamp) ? (
                                <div className="pt-2 relative">
                                    <div className="flex items-center justify-between mb-1.5">
                                        <label className="text-xs font-black uppercase tracking-wider text-slate-800 dark:text-slate-200 flex items-center gap-2">
                                            <History className="w-4 h-4 text-slate-500 dark:text-slate-400" /> Online Timestamp (Optional Edit)
                                        </label>
                                        {isSimpleView && (
                                            <button
                                                type="button"
                                                onClick={(e) => { e.stopPropagation(); setShowSimpleTimestamp(false); }}
                                                className="text-[9.5px] font-black text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white cursor-pointer"
                                            >
                                                ▲ छुपाएं
                                            </button>
                                        )}
                                    </div>
                                    <input 
                                        type="text" 
                                        readOnly 
                                        className="w-full py-2.5 px-3.5 rounded-xl border-2 border-slate-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 font-bold text-xs text-slate-950 dark:text-white cursor-pointer pr-10 outline-none focus:border-indigo-500 shadow-inner" 
                                        value={formatDayDateTime(activationData.customTimestamp)} 
                                        onClick={() => {
                                            try {
                                                timestampPickerRef.current?.showPicker();
                                            } catch {
                                                timestampPickerRef.current?.focus();
                                            }
                                        }}
                                    />
                                    <input 
                                        ref={timestampPickerRef}
                                        type="datetime-local" 
                                        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer" 
                                        value={activationData.customTimestamp} 
                                        onChange={e => setActivationData({...activationData, customTimestamp: e.target.value})} 
                                        title="Click to edit timestamp"
                                    />
                                    <div className="absolute right-3.5 top-9 pointer-events-none p-1 rounded-md text-indigo-500">
                                        <History className="w-4 h-4" />
                                    </div>
                                    <div className="flex items-center justify-between mt-1 px-1">
                                        <p className="text-[9px] font-bold text-slate-500 dark:text-slate-400">
                                            {activationData.customTimestamp ? `🕒 ${formatDayDateTime(activationData.customTimestamp)}` : ''}
                                        </p>
                                        <span className="text-[8px] font-mono text-slate-400 font-bold">({activationData.customTimestamp})</span>
                                    </div>
                                </div>
                            ) : (
                                <button
                                    type="button"
                                    onClick={(e) => { e.stopPropagation(); setShowSimpleTimestamp(true); }}
                                    className="text-[10px] font-bold text-slate-500 dark:text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 flex items-center gap-1.5 pt-1 cursor-pointer"
                                >
                                    <History className="w-3.5 h-3.5" />
                                    <span>🕒 एंट्री समय बदलना है? (Optional Timestamp Edit)</span>
                                </button>
                            )}

                            {/* Section 2 Next Action */}
                            <div className="flex items-center justify-between pt-3 border-t border-slate-200/70 dark:border-neutral-800">
                                <div className="text-[10px] text-slate-500 font-bold">
                                    Step 2 Complete • Valid: {formatDayDateMonthYear(activationData.startDate)} ➔ {formatDayDateMonthYear(activationData.endDate)}
                                </div>
                                <button
                                    type="button"
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        setActiveSection(3);
                                        if (formLayoutMode === 'WIZARD') setWizardStep(3);
                                        setTimeout(() => sectionSeatRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 150);
                                    }}
                                    className="px-3 py-1.5 rounded-lg bg-brand-600 hover:bg-brand-500 text-white font-black text-[10px] uppercase tracking-wider flex items-center gap-1 cursor-pointer transition-all shadow-xs"
                                >
                                    <span>Next: Seat Matrix</span>
                                    <ArrowRight className="w-3 h-3" />
                                </button>
                            </div>
                        </div>
                        )}

                        {/* SECTION 3: Seat Allocation & Hardware Matrix */}
                        {(isSinglePageMode || wizardStep === 3) && (
                        <>
                        {activationData.membershipClass === 'TEMPORARY' ? (
                            <div 
                                ref={sectionSeatRef}
                                onClick={() => setActiveSection(3)}
                                className={`p-4 sm:p-5 rounded-2xl border border-dashed transition-all duration-300 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 shadow-xs ${
                                    activeSection === 3 
                                        ? 'bg-indigo-500/[0.06] border-indigo-500 ring-2 ring-indigo-500/20' 
                                        : 'bg-slate-50/80 dark:bg-neutral-900/60 border-slate-300 dark:border-neutral-700'
                                }`}
                            >
                                <div className="flex items-start sm:items-center gap-3.5">
                                    <div className="w-10 h-10 rounded-xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center font-bold shrink-0 mt-0.5 sm:mt-0">
                                        <Armchair className="w-5 h-5" />
                                    </div>
                                    <div>
                                        <div className="flex items-center gap-2 flex-wrap">
                                          <h4 className="text-xs font-black uppercase tracking-wider text-slate-800 dark:text-slate-200">
                                              Seat Allocation Disabled (Permanent Only)
                                          </h4>
                                          <span className="text-[9px] font-bold text-slate-600 dark:text-slate-300 bg-slate-200/80 dark:bg-neutral-800 px-2 py-0.5 rounded-lg">
                                              Roaming Pass · No Fixed Seat
                                          </span>
                                        </div>
                                        <p className="text-[10.5px] text-slate-500 dark:text-slate-400 mt-1 font-medium">
                                            भौतिक सीटें केवल Permanent सदस्यों के लिए आरक्षित हैं। Temporary सदस्यता में कोई सीट आवंटित नहीं की जाती।
                                        </p>
                                    </div>
                                </div>
                            </div>
                        ) : (
                        <div 
                            ref={sectionSeatRef}
                            onClick={() => setActiveSection(3)}
                            className={`p-4 sm:p-5 rounded-2xl border-2 transition-all duration-300 space-y-4 shadow-sm ${activeSection === 3 ? 'bg-white dark:bg-neutral-900 border-indigo-500 ring-4 ring-indigo-500/10 shadow-md' : 'bg-white dark:bg-neutral-900/90 border-slate-200 dark:border-neutral-800'}`}
                        >
                            {/* Section Header */}
                            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/80 dark:border-neutral-800 pb-3">
                                <div className="flex items-center gap-2.5">
                                  <div className="w-8 h-8 rounded-xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center font-bold">
                                    <Armchair className="w-4.5 h-4.5" />
                                  </div>
                                  <div>
                                    <div className="flex items-center gap-2">
                                      <label className="text-xs font-black uppercase tracking-wider text-slate-900 dark:text-slate-100">
                                        Seat Allocation & Hardware Matrix
                                      </label>
                                      <span className="text-[9px] font-bold text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/60 px-2 py-0.5 rounded-full border border-indigo-200 dark:border-indigo-800">
                                        Sequence Sorted (क्रम अनुसार)
                                      </span>
                                    </div>
                                    <p className="text-[10px] font-semibold text-slate-700 dark:text-slate-300 tracking-wide mt-0.5">
                                      Real-time schedule overlap verification & sequence-ordered seat selection
                                    </p>
                                  </div>
                                </div>
                                <div className="flex items-center gap-2">
                                  {activationData.seatId ? (
                                    <div className="flex items-center gap-1.5 text-[10px] font-mono font-black text-emerald-700 dark:text-emerald-300 bg-emerald-500/15 px-3 py-1.5 rounded-xl border border-emerald-500/30 shadow-sm animate-in fade-in">
                                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                                      <span>SEAT #{seats.find(s => s.id === activationData.seatId)?.seatNumber || activationData.seatId} LOCKED</span>
                                    </div>
                                  ) : (
                                    <span className="text-[10px] font-bold text-slate-700 dark:text-slate-300 bg-slate-200/80 dark:bg-neutral-800 px-2.5 py-1 rounded-lg border border-slate-300 dark:border-neutral-700">
                                      NO SEAT LOCKED (ROAMING)
                                    </span>
                                  )}
                                </div>
                            </div>
                            
                            {/* Previous Seat recommendation / auto-select block */}
                            {memberPreviousSeat && (() => {
                              const seatSafety = checkSeatSafetyForMember(
                                memberPreviousSeat.id, 
                                selectedMember.id, 
                                activationData.startDate, 
                                activationData.endDate || activationData.startDate
                              );

                              if (!seatSafety.isSafe) {
                                return (
                                  <div className="p-4 rounded-2xl bg-rose-500/10 border-2 border-rose-500/40 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 animate-in fade-in shadow-sm">
                                    <div className="flex items-center gap-3">
                                      <div className="w-10 h-10 rounded-xl bg-rose-500/20 text-rose-600 dark:text-rose-400 flex items-center justify-center font-bold text-lg select-none ring-2 ring-rose-500/30 shrink-0">
                                        ⚠️
                                      </div>
                                      <div>
                                        <div className="flex items-center gap-2 flex-wrap">
                                          <span className="text-[9px] font-black uppercase text-rose-900 dark:text-rose-300 bg-rose-200 dark:bg-rose-950/80 px-2 py-0.5 rounded tracking-widest leading-none">
                                            OLD SEAT OCCUPIED (पुरानी सीट अन्य छात्र के पास है)
                                          </span>
                                          <span className="text-[9px] font-mono font-bold text-rose-700 dark:text-rose-400">
                                            Auto-Select Blocked
                                          </span>
                                        </div>
                                        <h4 className="text-sm font-black text-rose-950 dark:text-rose-200 mt-1">
                                          Cabin {memberPreviousSeat.cabinId || 'General'} — Seat #{memberPreviousSeat.seatNumber}
                                        </h4>
                                        <p className="text-[11px] font-bold text-rose-700 dark:text-rose-300 mt-0.5">
                                          {seatSafety.reason}. सदस्य की पुरानी सीट किसी अन्य छात्र द्वारा उपयोग में है। कृपया नीचे दी गई हरी (🟢 Free) सीटों में से कोई अन्य सीट चुनें।
                                        </p>
                                      </div>
                                    </div>
                                    <div className="shrink-0 self-end sm:self-center">
                                      <span className="px-3.5 py-2 rounded-xl bg-rose-600/20 border border-rose-500/40 text-rose-700 dark:text-rose-300 text-xs font-black uppercase flex items-center gap-1.5 shadow-xs">
                                        <AlertTriangle className="w-3.5 h-3.5 text-rose-500" />
                                        <span>Select Other Seat (अन्य सीट चुनें)</span>
                                      </span>
                                    </div>
                                  </div>
                                );
                              }

                              return (
                                <div className="p-3.5 rounded-2xl bg-amber-500/10 border-2 border-amber-500/40 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 animate-in fade-in duration-300 shadow-sm">
                                  <div className="flex items-center gap-3">
                                    <div className="w-10 h-10 rounded-xl bg-amber-500/20 text-amber-600 dark:text-amber-300 flex items-center justify-center font-bold text-lg select-none ring-2 ring-amber-500/30 shrink-0">
                                      ⭐
                                    </div>
                                    <div>
                                      <div className="flex items-center gap-2 flex-wrap">
                                        <span className="text-[9px] font-black uppercase text-amber-900 dark:text-amber-300 bg-amber-200 dark:bg-amber-900/80 px-2 py-0.5 rounded tracking-widest leading-none">
                                          RECOMMENDED OLD SEAT (पुरानी सीट उपलब्ध)
                                        </span>
                                        <span className="text-[9px] font-mono font-bold text-amber-800 dark:text-amber-400">
                                          Member's Previous Allocation
                                        </span>
                                      </div>
                                      <h4 className="text-sm font-black text-slate-900 dark:text-amber-100 mt-1">
                                        Cabin {memberPreviousSeat.cabinId || 'General'} — Seat #{memberPreviousSeat.seatNumber}
                                      </h4>
                                      <p className="text-[10px] text-slate-700 dark:text-slate-300 mt-0.5 font-semibold">
                                        {seatsExpiredWithin10Days[memberPreviousSeat.id] 
                                          ? `Expired ${seatsExpiredWithin10Days[memberPreviousSeat.id].daysAgo} days ago • Grace period active for re-allocation`
                                          : 'Available for immediate renewal and coupling'
                                        }
                                      </p>
                                    </div>
                                  </div>
                                  <div className="flex items-center gap-2 self-end sm:self-center shrink-0">
                                    {activationData.seatId === memberPreviousSeat.id ? (
                                      <div className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-black uppercase shadow-sm">
                                        <Check className="w-3.5 h-3.5" />
                                        <span>✓ Selected (Old Seat)</span>
                                      </div>
                                    ) : (
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          setActivationData({ ...activationData, seatId: memberPreviousSeat.id });
                                        }}
                                        className="px-4 py-2 text-xs font-black uppercase tracking-wider text-slate-950 bg-gradient-to-r from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 rounded-xl hover:scale-102 active:scale-98 transition-all shadow-md cursor-pointer flex items-center gap-1.5"
                                      >
                                        <span>✨ Re-Claim Old Seat (पुरानी सीट चुनें)</span>
                                      </button>
                                    )}
                                  </div>
                                </div>
                              );
                            })()}

                            {/* Zone Selector Tabs */}
                            <div className="space-y-2">
                              <div className="flex items-center justify-between">
                                <label className="text-[10px] font-black uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                                  <Layers className="w-3.5 h-3.5 text-indigo-500" />
                                  <span>Zone / Cabin Tabs</span>
                                </label>
                                <span className="text-[9.5px] font-mono font-bold text-slate-700 dark:text-slate-300">
                                  Showing {filteredSeats.length} of {seats.length} total seats
                                </span>
                              </div>
                              <div className="flex items-center gap-1.5 overflow-x-auto pb-1 custom-scrollbar">
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setCabinFilter('');
                                  }}
                                  className={`px-3 py-1.5 rounded-xl text-xs font-black uppercase transition-all whitespace-nowrap cursor-pointer border ${
                                    !cabinFilter || cabinFilter === 'ALL'
                                      ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                                      : 'bg-white dark:bg-neutral-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-neutral-700 hover:bg-slate-100 dark:hover:bg-neutral-700'
                                  }`}
                                >
                                  All Zones ({seats.length})
                                </button>
                                {Array.from(new Set(seats.map(s => s?.cabinId))).filter(Boolean).sort().map(cabin => {
                                  const cabinSeats = seats.filter(s => s.cabinId === cabin);
                                  const freeCount = cabinSeats.filter(s => {
                                    if (s.isLocked || (s as any).isLocked) return false;
                                    const status = seatStatusMap[s.id];
                                    return !status?.isPermanentBooked && !status?.isFlexibleBooked && s.status !== 'MAINTENANCE';
                                  }).length;
                                  const isSelectedCabin = cabinFilter === cabin || 
                                    (cabinFilter || '').toUpperCase().replace('CABIN-', '').replace('CABIN ', '').replace('CABIN', '').trim() === 
                                    (cabin || '').toUpperCase().replace('CABIN-', '').replace('CABIN ', '').replace('CABIN', '').trim();

                                  return (
                                    <button
                                      key={cabin}
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setCabinFilter(cabin);
                                      }}
                                      className={`px-3 py-1.5 rounded-xl text-xs font-black uppercase transition-all whitespace-nowrap cursor-pointer border flex items-center gap-1.5 ${
                                        isSelectedCabin
                                          ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                                          : 'bg-white dark:bg-neutral-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-neutral-700 hover:bg-slate-100 dark:hover:bg-neutral-700'
                                      }`}
                                    >
                                      <span>Zone {cabin}</span>
                                      <span className={`text-[9px] font-mono px-1.5 py-0.2 rounded-md ${
                                        isSelectedCabin 
                                          ? 'bg-indigo-700 text-white' 
                                          : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/80 dark:text-emerald-300 font-bold'
                                      }`}>
                                        {freeCount} Free
                                      </span>
                                    </button>
                                  );
                                })}
                              </div>
                            </div>

                            {/* Filters and Controls Toolbar */}
                            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-center bg-white dark:bg-neutral-850 p-3 rounded-2xl border border-slate-200 dark:border-neutral-700">
                                {/* Search input */}
                                <div className="sm:col-span-6 relative">
                                  <input 
                                      type="text" 
                                      placeholder="Search Seat # (e.g. 5, A-12, C-320)..." 
                                      className={inputClass + " py-2 pl-9 pr-8 text-xs font-semibold"}
                                      value={seatSearch}
                                      onChange={e => setSeatSearch(e.target.value)}
                                  />
                                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400 dark:text-neutral-500" />
                                  {seatSearch && (
                                    <button 
                                      type="button" 
                                      onClick={() => setSeatSearch('')}
                                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                                    >
                                      <X className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                </div>

                                {/* Free seat filter toggle */}
                                <div className="sm:col-span-6 flex items-center justify-start sm:justify-end gap-2 flex-wrap">
                                  <button
                                    type="button"
                                    onClick={() => setSeatOnlyFreeFilter(!seatOnlyFreeFilter)}
                                    className={`text-xs font-black uppercase px-3 py-2 rounded-xl border transition-all flex items-center gap-1.5 cursor-pointer ${
                                      seatOnlyFreeFilter 
                                        ? 'bg-emerald-600 text-white border-emerald-500 shadow-sm ring-2 ring-emerald-500/30' 
                                        : 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-200 border-emerald-400 hover:bg-emerald-100'
                                    }`}
                                  >
                                    <span className="w-2 h-2 rounded-full bg-emerald-400 inline-block animate-pulse"></span>
                                    {seatOnlyFreeFilter ? 'Showing Free Only (केवल खाली)' : '🟢 Free Seats Only (केवल खाली)'}
                                  </button>

                                  <button
                                    type="button"
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        setActivationData({...activationData, seatId: ''});
                                    }}
                                    className={`text-xs font-black uppercase px-3 py-2 rounded-xl border transition-all cursor-pointer ${
                                      !activationData.seatId 
                                        ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm ring-2 ring-indigo-500/30' 
                                        : 'bg-slate-100 dark:bg-neutral-800 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-neutral-700 hover:bg-slate-200'
                                    }`}
                                  >
                                    🚫 Roaming (No Seat)
                                  </button>
                                </div>
                            </div>

                            {/* Quick Legend indicators */}
                            <div className="p-2.5 bg-slate-100/90 dark:bg-neutral-850 rounded-xl flex flex-wrap items-center justify-between gap-2 text-[9px] font-black uppercase tracking-wider text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-neutral-700">
                              <div className="flex items-center gap-1 font-bold text-emerald-700 dark:text-emerald-300">
                                <span className="w-3 h-3 bg-emerald-500 rounded border border-emerald-600 shrink-0"></span> 
                                <span>🟢 Free (खाली सीट)</span>
                              </div>
                              <div className="flex items-center gap-1 font-bold text-amber-800 dark:text-amber-300">
                                <span className="w-3 h-3 bg-amber-500 rounded shrink-0"></span> 
                                <span>🟡 Chosen (चयनित)</span>
                              </div>
                              <div className="flex items-center gap-1 font-bold text-red-700 dark:text-red-300">
                                <span className="w-3 h-3 bg-red-500 rounded shrink-0"></span> 
                                <span>🔴 Occupied (व्यस्त)</span>
                              </div>
                              <div className="flex items-center gap-1 font-bold text-indigo-700 dark:text-indigo-300">
                                <span className="w-3 h-3 bg-indigo-500 rounded shrink-0"></span> 
                                <span>⏳ Flex Booked</span>
                              </div>
                              <div className="flex items-center gap-1 font-bold text-emerald-800 dark:text-emerald-200">
                                <span className="w-3 h-3 bg-emerald-400 border border-emerald-600 rounded shrink-0"></span> 
                                <span>Vacated (&lt;10d)</span>
                              </div>
                              <div className="flex items-center gap-1 font-bold text-yellow-700 dark:text-yellow-400">
                                <span className="w-3 h-3 bg-yellow-500/50 rounded shrink-0"></span> 
                                <span>🛠️ Maintenance</span>
                              </div>
                            </div>

                            {/* Sequential Seat Matrix Grid */}
                            <div className="space-y-2">
                              <div className="flex items-center justify-between text-xs font-bold text-slate-800 dark:text-slate-200">
                                <span>Sequence-Sorted Seat Grid (क्रम अनुसार सीट मैट्रिक्स)</span>
                                <span className="text-[10px] text-slate-700 dark:text-slate-300">Click any seat to select / tap to view collision scan</span>
                              </div>

                              <div className="max-h-[300px] overflow-y-auto p-3 border border-slate-200 dark:border-neutral-800 rounded-2xl bg-white dark:bg-neutral-900/90 custom-scrollbar shadow-inner">
                                  {filteredSeats.length === 0 ? (
                                    <div className="p-8 text-center space-y-2">
                                      <Armchair className="w-8 h-8 text-slate-300 dark:text-neutral-600 mx-auto" />
                                      <p className="text-xs font-bold text-slate-500 uppercase">No seats match the current filter or search</p>
                                      <button
                                        type="button"
                                        onClick={() => { setCabinFilter(''); setSeatSearch(''); setSeatOnlyFreeFilter(false); }}
                                        className="text-[10px] font-black uppercase text-indigo-600 hover:underline"
                                      >
                                        Reset All Filters (फ़िल्टर हटाएं)
                                      </button>
                                    </div>
                                  ) : (
                                    <div className="grid grid-cols-3 sm:grid-cols-5 md:grid-cols-6 lg:grid-cols-8 gap-2">
                                        {/* Quick No-Seat button in grid */}
                                        <button
                                            type="button"
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                setActivationData({...activationData, seatId: ''});
                                            }}
                                            className={`p-2 rounded-xl text-[10px] uppercase font-black border transition-all flex flex-col items-center justify-center min-h-[68px] cursor-pointer ${
                                              !activationData.seatId 
                                                ? 'bg-indigo-600 text-white border-indigo-600 shadow-md scale-102 ring-2 ring-indigo-500/40' 
                                                : 'bg-slate-100 dark:bg-neutral-800 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-neutral-700 hover:border-indigo-300'
                                            }`}
                                        >
                                            <span className="text-base leading-none mb-1">🚫</span>
                                            <span className="leading-tight">No Seat</span>
                                            <span className="text-[7.5px] opacity-75 font-semibold mt-0.5">Roaming</span>
                                        </button>

                                        {filteredSeats.map(s => {
                                            const seatStatus = seatStatusMap[s.id] || { isPermanentBooked: false, isFlexibleBooked: false, conflicts: [] };
                                            const isSelected = activationData.seatId === s.id;
                                            const isUnderMaintenance = s.status === 'MAINTENANCE';
                                            const isRecentExpiry = seatsExpiredWithin10Days[s.id];
                                            const isOldSeat = memberPreviousSeat?.id === s.id;

                                            // Resolve occupant for booked seats so mini photo / first name appears right on the grid tile
                                            const tileOccId = s.currentUserId || s.seattemporaryuserid;
                                            const tileOccUser = tileOccId ? users.find(u => u.id === tileOccId) : null;
                                            const tileFirstName = tileOccUser?.name ? tileOccUser.name.split(' ')[0] : null;

                                            let btnColor = "bg-emerald-50/80 hover:bg-emerald-100 border-2 border-emerald-500 text-emerald-950 dark:bg-emerald-950/40 dark:border-emerald-500/80 dark:text-emerald-200 shadow-sm";
                                            let badgeIcon = "🟢";
                                            let subBadge = "FREE";

                                            if (isSelected) {
                                              btnColor = "bg-amber-500 text-white border-2 border-amber-600 ring-4 ring-amber-500/30 scale-105 font-black shadow-lg shadow-amber-500/25 z-10";
                                              badgeIcon = "✓";
                                              subBadge = "CHOSEN";
                                            } else if (isUnderMaintenance) {
                                              btnColor = "bg-yellow-500/10 border-2 border-yellow-500/30 text-yellow-600 opacity-60 cursor-not-allowed";
                                              badgeIcon = "🛠️";
                                              subBadge = "MAINT";
                                            } else if (seatStatus.isPermanentBooked) {
                                              btnColor = "bg-red-50 hover:bg-red-100 border-2 border-red-400 text-red-700 dark:bg-red-950/30 dark:border-red-500/60 dark:text-red-300 cursor-pointer font-bold";
                                              badgeIcon = "🔴";
                                              subBadge = tileFirstName ? tileFirstName.slice(0, 7).toUpperCase() : "BOOKED";
                                            } else if (seatStatus.isFlexibleBooked) {
                                              btnColor = "bg-indigo-50 hover:bg-indigo-100 border-2 border-indigo-400 text-indigo-700 dark:bg-indigo-950/30 dark:border-indigo-500/60 dark:text-indigo-300 font-black cursor-pointer";
                                              badgeIcon = "⏳";
                                              subBadge = "FLEX";
                                            } else if (isRecentExpiry) {
                                              btnColor = "bg-emerald-100 hover:bg-emerald-200 border-2 border-emerald-600 text-emerald-900 dark:bg-emerald-900/40 dark:border-emerald-400 dark:text-emerald-200 font-extrabold cursor-pointer shadow-sm";
                                              badgeIcon = "🟢";
                                              subBadge = "VACATED";
                                            } else {
                                              btnColor = "bg-emerald-50/80 hover:bg-emerald-100 border-2 border-emerald-500 text-emerald-950 dark:bg-emerald-950/40 dark:border-emerald-500/80 dark:text-emerald-200 shadow-sm hover:scale-102 active:scale-98 cursor-pointer font-black";
                                              badgeIcon = "🟢";
                                              subBadge = "FREE";
                                            }

                                            return (
                                                <button
                                                    key={s.id}
                                                    type="button"
                                                    disabled={isUnderMaintenance}
                                                    onClick={(e) => {
                                                        e.stopPropagation();
                                                        setActivationData({...activationData, seatId: s.id});
                                                    }}
                                                    className={`p-1.5 sm:p-2 rounded-xl flex flex-col items-center justify-between min-h-[68px] transition-all relative cursor-pointer ${btnColor}`}
                                                    title={
                                                      isRecentExpiry 
                                                        ? `Vacant (Expired ${isRecentExpiry.daysAgo} days ago - Previous: ${isRecentExpiry.userName})`
                                                        : seatStatus.conflicts.join(', ') || `Seat #${s.seatNumber} • Zone ${s.cabinId || 'General'} • 🟢 Available for allocation`
                                                    }
                                                >
                                                    {/* Top header badge */}
                                                    <div className="w-full flex items-center justify-between text-[7px] font-mono font-bold leading-none opacity-80">
                                                      <span>{s.cabinId ? `Z-${s.cabinId}` : 'GEN'}</span>
                                                      {isOldSeat && (
                                                        <span className="text-amber-500 dark:text-amber-300 text-[9px] font-black" title="Previous Seat">⭐</span>
                                                      )}
                                                      <span>{badgeIcon}</span>
                                                    </div>

                                                    {/* Seat Number & Mini Photo Avatar if Booked */}
                                                    <div className="my-0.5 flex items-center justify-center gap-1">
                                                      {seatStatus.isPermanentBooked && tileOccUser?.photoUrl && (
                                                        <img
                                                          src={convertGoogleDriveUrlToDirect(tileOccUser.photoUrl)}
                                                          alt={tileOccUser.name}
                                                          referrerPolicy="no-referrer"
                                                          className="w-5 h-5 rounded-full object-cover border border-red-400 shrink-0"
                                                        />
                                                      )}
                                                      <span className="text-xs sm:text-sm font-black tracking-tight leading-none block tabular-nums">
                                                        {s.seatNumber}
                                                      </span>
                                                    </div>

                                                    {/* Sub status badge */}
                                                    <div className="w-full text-center">
                                                      <span className="text-[7.5px] font-black tracking-wider leading-none block truncate opacity-95">
                                                        {subBadge}
                                                      </span>
                                                    </div>
                                                </button>
                                            );
                                        })}
                                    </div>
                                  )}
                              </div>
                            </div>

                            {/* Selected Seat Real-Time Clearance & Occupant Photo Dossier */}
                            {activationData.seatId ? (
                              <div className="animate-in fade-in slide-in-from-top-2 duration-300">
                                {(() => {
                                  const selSeat = seats.find(s => s.id === activationData.seatId);
                                  const seatStatus = seatStatusMap[activationData.seatId] || { isPermanentBooked: false, isFlexibleBooked: false, conflicts: [] };
                                  
                                  // Resolve current occupant & active booking on this seat
                                  const targetUserId = selSeat?.currentUserId || selSeat?.seattemporaryuserid;
                                  const directOccUser = targetUserId ? (users.find(u => u.id === targetUserId) || null) : null;
                                  const occBooking = bookings.find(b => 
                                    (b.seatId === selSeat?.id || b.seatId === selSeat?.seatNumber) &&
                                    b.userId !== selectedMember?.id &&
                                    b.status !== 'CANCELLED' && b.status !== 'REJECTED' &&
                                    (b.status === 'APPROVED' || b.status === 'COMING_SOON')
                                  );
                                  const bookingOccUser = occBooking ? (users.find(u => u.id === occBooking.userId) || null) : null;
                                  const effectiveOccupant = directOccUser || bookingOccUser;
                                  const occupantName = effectiveOccupant?.name || (occBooking as any)?.userName || selSeat?.tempUserName || (targetUserId ? `सदस्य (ID: ${targetUserId})` : '');
                                  const occupantPhone = effectiveOccupant?.phone || (occBooking as any)?.userPhone || '';
                                  const isOccupiedByOther = Boolean(
                                    (effectiveOccupant && effectiveOccupant.id !== selectedMember?.id) || 
                                    (selSeat?.currentUserId && selSeat.currentUserId !== selectedMember?.id) || 
                                    (selSeat?.seattemporaryuserid && selSeat.seattemporaryuserid !== selectedMember?.id) || 
                                    (occBooking && occBooking.userId !== selectedMember?.id)
                                  );
                                  const hasConflict = seatStatus.conflicts.length > 0 || isOccupiedByOther;
                                  const occPaid = Number(occBooking?.paidAmount !== undefined ? occBooking.paidAmount : (occBooking?.amount || 0));
                                  const occTotal = Number(occBooking?.totalFeeAmount || occBooking?.amount || 0);
                                  const occDue = Number(occBooking?.dueAmount !== undefined ? occBooking.dueAmount : Math.max(0, occTotal - occPaid));

                                  return (
                                    <div className="space-y-3">
                                      <div className={`p-3.5 sm:p-4 rounded-2xl border text-xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 ${
                                        hasConflict 
                                          ? 'bg-rose-500/10 border-rose-500/30 text-rose-800 dark:text-rose-200' 
                                          : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-800 dark:text-emerald-300 font-extrabold'
                                      }`}>
                                        <div className="flex items-center gap-3">
                                          <div className={`w-9 h-9 rounded-xl flex items-center justify-center font-bold text-base shrink-0 ${
                                            hasConflict ? 'bg-rose-500/20 text-rose-600 dark:text-rose-400' : 'bg-emerald-500/20 text-emerald-600 dark:text-emerald-300'
                                          }`}>
                                            {hasConflict ? <AlertTriangle className="w-5 h-5" /> : <CheckCircle2 className="w-5 h-5" />}
                                          </div>
                                          <div>
                                            <p className="font-extrabold uppercase text-[9.5px] tracking-wider">
                                              {isOccupiedByOther 
                                                ? '⚠️ सीट पहले से बुक है (BOOKED SEAT - नीचे वर्तमान सदस्य की फोटो व विवरण देखें)' 
                                                : (hasConflict ? '⚠️ SCHEDULING COLLISION / OVERLAP DETECTED' : '✨ 100% CLEAR ALLOCATION PATH (स्वीकृत खाली सीट)')}
                                            </p>
                                            <p className="text-sm font-black mt-0.5 tabular-nums">
                                              Seat #{selSeat?.seatNumber} • Zone {selSeat?.cabinId || 'General'}
                                              {selSeat?.price ? ` • ₹${selSeat.price}/month` : ''}
                                            </p>
                                          </div>
                                        </div>

                                        <div className="flex items-center gap-2 self-end sm:self-center">
                                          <button
                                            type="button"
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              setActivationData({ ...activationData, seatId: '' });
                                            }}
                                            className="px-3 py-1.5 text-[10px] font-black uppercase text-slate-700 dark:text-slate-300 hover:text-red-600 bg-white dark:bg-neutral-800 rounded-xl border border-slate-200 dark:border-neutral-700 cursor-pointer shadow-xs transition-all"
                                          >
                                            Deselect Seat
                                          </button>
                                        </div>
                                      </div>

                                      {/* BOOKED SEAT OCCUPANT PHOTO & COMPLETE DETAILS DOSSIER (सीट पर बैठे सदस्य की फोटो, विवरण और हटाने का विकल्प) */}
                                      {isOccupiedByOther && (
                                        <div className="p-3.5 sm:p-4 rounded-2xl bg-gradient-to-br from-rose-500/10 via-amber-500/5 to-rose-500/10 border-2 border-rose-500/35 space-y-3.5 shadow-md animate-in fade-in duration-200">
                                          <div className="flex flex-col sm:flex-row items-center sm:items-start gap-3.5 sm:gap-4 pb-3 border-b border-rose-500/20">
                                            {/* Occupant Clickable Passport Photo */}
                                            <div className="flex flex-col items-center shrink-0">
                                              <div
                                                onClick={(e) => {
                                                  e.stopPropagation();
                                                  if (effectiveOccupant?.photoUrl) {
                                                    openStudentPhotoLightbox({
                                                      photoUrl: effectiveOccupant.photoUrl,
                                                      studentName: occupantName || 'Occupant',
                                                      studentPhone: occupantPhone,
                                                      seatNumber: selSeat?.seatNumber,
                                                      cabinId: selSeat?.cabinId,
                                                      status: selSeat?.status,
                                                      user: effectiveOccupant,
                                                      booking: occBooking || undefined,
                                                      seat: selSeat
                                                    });
                                                  }
                                                }}
                                                title={effectiveOccupant?.photoUrl ? `बड़ा फोटो देखने के लिए क्लिक करें (${occupantName})` : occupantName}
                                                className="w-24 h-30 sm:w-28 sm:h-34 rounded-2xl overflow-hidden border-2 border-rose-500 shadow-lg relative bg-slate-900 flex items-center justify-center group/occphoto cursor-pointer ring-4 ring-rose-500/15"
                                              >
                                                <StudentPassportThumbnail
                                                  photoUrl={effectiveOccupant?.photoUrl}
                                                  name={occupantName || 'M'}
                                                  theme={theme}
                                                  className="w-full h-full"
                                                  shape="passport"
                                                  showBadge={true}
                                                />
                                                {effectiveOccupant?.photoUrl && (
                                                  <div className="absolute inset-0 bg-black/50 opacity-0 group-hover/occphoto:opacity-100 transition-opacity flex flex-col items-center justify-center text-white gap-1 p-1.5">
                                                    <ZoomIn className="w-5 h-5 text-amber-300" />
                                                    <span className="text-[8.5px] font-black uppercase bg-black/75 px-2 py-0.5 rounded">
                                                      बड़ा फोटो
                                                    </span>
                                                  </div>
                                                )}
                                              </div>
                                              {effectiveOccupant?.photoUrl && (
                                                <button
                                                  type="button"
                                                  onClick={(e) => {
                                                    e.stopPropagation();
                                                    openStudentPhotoLightbox({
                                                      photoUrl: effectiveOccupant.photoUrl!,
                                                      studentName: occupantName || 'Occupant',
                                                      studentPhone: occupantPhone,
                                                      seatNumber: selSeat?.seatNumber,
                                                      cabinId: selSeat?.cabinId,
                                                      status: selSeat?.status,
                                                      user: effectiveOccupant,
                                                      booking: occBooking || undefined,
                                                      seat: selSeat
                                                    });
                                                  }}
                                                  className="mt-1.5 w-full py-1 px-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[9px] font-black uppercase tracking-wider flex items-center justify-center gap-1 cursor-pointer shadow-xs"
                                                >
                                                  <Eye className="w-3 h-3 text-amber-300" />
                                                  <span>Zoom Photo</span>
                                                </button>
                                              )}
                                            </div>

                                            {/* Occupant Full Details & Quick Call/WhatsApp */}
                                            <div className="flex-1 w-full space-y-2.5">
                                              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                                                <div className="text-center sm:text-left">
                                                  <span className="text-[9.5px] font-black uppercase tracking-wider text-rose-600 dark:text-rose-400 block">
                                                    🪑 वर्तमान सीट धारक (Booked Seat Occupant)
                                                  </span>
                                                  <h5 className="text-base sm:text-lg font-black text-slate-900 dark:text-white leading-tight mt-0.5">
                                                    {occupantName || 'आरक्षित सदस्य'}
                                                  </h5>
                                                  {effectiveOccupant?.fatherName && (
                                                    <p className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                                                      पिता का नाम: {effectiveOccupant.fatherName}
                                                    </p>
                                                  )}
                                                </div>

                                                {occupantPhone && (
                                                  <div className="flex items-center justify-center sm:justify-end gap-1.5 flex-wrap">
                                                    <a
                                                      href={`tel:${occupantPhone}`}
                                                      onClick={(e) => e.stopPropagation()}
                                                      className="px-3 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-[10px] font-black uppercase tracking-wider flex items-center gap-1.5 shadow-xs transition-all"
                                                    >
                                                      <Phone className="w-3.5 h-3.5" />
                                                      <span>{occupantPhone}</span>
                                                    </a>
                                                    <a
                                                      href={`https://wa.me/91${String(occupantPhone).replace(/\D/g, '').slice(-10)}`}
                                                      target="_blank"
                                                      rel="noreferrer"
                                                      onClick={(e) => e.stopPropagation()}
                                                      className="px-2.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-[10px] font-black uppercase tracking-wider flex items-center gap-1 shadow-xs transition-all"
                                                    >
                                                      <MessageCircle className="w-3.5 h-3.5" />
                                                      <span>WhatsApp</span>
                                                    </a>
                                                  </div>
                                                )}
                                              </div>

                                              {/* Occupant Plan, Validity, Fee & Due Grid */}
                                              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                                                <div className="p-2.5 rounded-xl bg-white/95 dark:bg-neutral-900/95 border border-rose-500/25 shadow-xs">
                                                  <span className="text-[8.5px] font-black uppercase text-slate-500 dark:text-slate-400 block">सदस्यता व प्लान</span>
                                                  <span className="font-black text-slate-900 dark:text-white text-xs block truncate">
                                                    {occBooking?.memberstypetp || (selSeat?.seattemporaryuserid ? 'TEMPORARY' : 'PERMANENT')} • {(occBooking as any)?.planName || occBooking?.bookingType || 'Standard'}
                                                  </span>
                                                </div>
                                                <div className="p-2.5 rounded-xl bg-white/95 dark:bg-neutral-900/95 border border-rose-500/25 shadow-xs">
                                                  <span className="text-[8.5px] font-black uppercase text-slate-500 dark:text-slate-400 block">वैधता (Validity)</span>
                                                  <span className="font-black text-slate-900 dark:text-white text-xs block truncate tabular-nums">
                                                    {occBooking?.startDate ? `${new Date(occBooking.startDate).toLocaleDateString('en-IN')} - ${new Date(occBooking.endDate).toLocaleDateString('en-IN')}` : 'वर्तमान में सक्रिय'}
                                                  </span>
                                                </div>
                                                <div className="p-2.5 rounded-xl bg-white/95 dark:bg-neutral-900/95 border border-rose-500/25 shadow-xs">
                                                  <span className="text-[8.5px] font-black uppercase text-slate-500 dark:text-slate-400 block">फीस व किश्त स्थिति</span>
                                                  <span className="font-mono font-black text-xs block tabular-nums">
                                                    <span className="text-emerald-600 dark:text-emerald-400">₹{occPaid} जमा</span>
                                                    {occDue > 0 && (
                                                      <span className="ml-1.5 text-rose-600 dark:text-rose-400 font-black">• ₹{occDue} बाकी</span>
                                                    )}
                                                  </span>
                                                </div>
                                                <div className="p-2.5 rounded-xl bg-white/95 dark:bg-neutral-900/95 border border-rose-500/25 shadow-xs">
                                                  <span className="text-[8.5px] font-black uppercase text-slate-500 dark:text-slate-400 block">रसीद सं. (Receipt #)</span>
                                                  <span className="font-mono font-black text-slate-900 dark:text-white text-xs tabular-nums">#{occBooking?.receiptNo || 'N/A'}</span>
                                                </div>
                                              </div>
                                            </div>
                                          </div>

                                          {/* Vacate Occupant & Assign Action Bar */}
                                          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-white/85 dark:bg-neutral-900/85 p-3 rounded-xl border border-rose-500/35">
                                            <p className="text-[11px] font-bold text-rose-950 dark:text-rose-200">
                                              ⚠️ क्या आप <span className="font-black underline">{occupantName || 'वर्तमान सदस्य'}</span> को सीट #{selSeat?.seatNumber} से हटाकर <span className="font-black underline">{selectedMember?.name}</span> को यह सीट देना चाहते हैं?
                                            </p>
                                            <button
                                              type="button"
                                              onClick={(e) => {
                                                e.stopPropagation();
                                                setVacateConfirmModal({
                                                  isOpen: true,
                                                  seat: selSeat || null,
                                                  occupant: effectiveOccupant || null,
                                                  occupantName: occupantName || 'वर्तमान सदस्य',
                                                  occupantPhone: occupantPhone,
                                                  occupantBooking: occBooking || null,
                                                  isProcessing: false
                                                });
                                              }}
                                              className="px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 shadow-md hover:shadow-lg transition-all cursor-pointer ring-2 ring-rose-500/40 shrink-0"
                                            >
                                              <UserMinus className="w-4 h-4" />
                                              <span>{occupantName || 'इस सदस्य'} को सीट से हटाएं और चुनें</span>
                                            </button>
                                          </div>
                                        </div>
                                      )}
                                      
                                      {hasConflict && !isOccupiedByOther && (
                                        <div className="p-3.5 bg-red-500/10 border border-red-500/20 rounded-xl space-y-1.5 text-xs text-red-700 dark:text-red-300 font-bold">
                                          <p className="font-extrabold text-[9px] uppercase tracking-wider text-red-800 dark:text-red-200 flex items-center gap-1.5">
                                            <AlertTriangle className="w-3.5 h-3.5" />
                                            <span>Active Conflict details for chosen date horizon:</span>
                                          </p>
                                          <ul className="list-disc pl-5 space-y-1 font-medium text-[11px]">
                                            {seatStatus.conflicts.map((c, i) => <li key={i}>{c}</li>)}
                                          </ul>
                                          <p className="text-[8.5px] uppercase tracking-wider opacity-85 mt-1 font-black">
                                            🚨 Double booking will occur on this node. It is recommended to choose a green-stamped seat instead.
                                          </p>
                                        </div>
                                      )}
                                    </div>
                                  );
                                })()}
                              </div>
                            ) : (
                              <div className="p-3 rounded-2xl bg-indigo-50/70 dark:bg-neutral-850 border border-dashed border-indigo-200 dark:border-neutral-700 text-center text-xs text-slate-500 dark:text-slate-400 font-semibold uppercase tracking-wider">
                                💡 Tap on any vacant seat above (displayed in strict sequence: 1, 2, 3...) to link it to this membership.
                              </div>
                            )}

                            {/* Section 3 Next Action */}
                            <div className="flex items-center justify-between pt-3 border-t border-slate-200/70 dark:border-neutral-800">
                                <div className="text-[10px] text-slate-500 font-bold">
                                    Step 3 Complete • {activationData.seatId ? `Seat #${seats.find(s => s.id === activationData.seatId)?.seatNumber || activationData.seatId} Selected` : 'No Seat Assigned'}
                                </div>
                                <button
                                    type="button"
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        setActiveSection(4);
                                        if (formLayoutMode === 'WIZARD') setWizardStep(4);
                                        setTimeout(() => sectionCreditRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 150);
                                    }}
                                    className="px-3 py-1.5 rounded-lg bg-brand-600 hover:bg-brand-500 text-white font-black text-[10px] uppercase tracking-wider flex items-center gap-1 cursor-pointer transition-all shadow-xs"
                                >
                                    <span>Next: Payment Settlement</span>
                                    <ArrowRight className="w-3 h-3" />
                                </button>
                            </div>
                        </div>
                        )}
                        </>
                        )}

                        {/* SECTION 4: Credit Settlement */}
                        {(isSinglePageMode || wizardStep === 4) && (
                        <div 
                            ref={sectionCreditRef}
                            onClick={() => setActiveSection(4)}
                            className={`p-5 rounded-2xl border-2 transition-all duration-300 space-y-4.5 shadow-sm ${activeSection === 4 ? 'bg-white dark:bg-neutral-900 border-emerald-500 ring-4 ring-emerald-500/10 shadow-md' : 'bg-white dark:bg-neutral-900/90 border-slate-200 dark:border-neutral-800'}`}
                        >
                            {/* Header & Quick Action Buttons */}
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 border-b border-emerald-200 dark:border-emerald-900/40 pb-3">
                                <div className="flex items-center gap-2">
                                    <div className="w-8 h-8 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center font-bold">
                                        <IndianRupee className="w-4.5 h-4.5" />
                                    </div>
                                    <div>
                                        <h4 className="font-black text-xs uppercase tracking-wider text-slate-900 dark:text-white">
                                            Credit Settlement
                                        </h4>
                                        <p className="text-[9.5px] font-bold text-slate-600 dark:text-slate-300 uppercase tracking-tight">
                                            Total Payable: <span className="text-emerald-700 dark:text-emerald-400 font-black">₹{activationData.totalValue}</span>
                                        </p>
                                    </div>
                                </div>
                                <div className="flex items-center gap-2">
                                    <button 
                                        type="button"
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            handleCashAdjustment(activationData.totalValue);
                                            setActiveSection(5);
                                            setTimeout(() => {
                                                sectionLedgerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                                            }, 200);
                                        }}
                                        className={`px-3 py-1.5 rounded-xl text-[9px] font-black uppercase tracking-wider transition-all border cursor-pointer ${activationData.paymentMode === 'CASH' ? 'bg-emerald-600 border-emerald-600 text-white shadow-md scale-105' : 'bg-white text-emerald-800 border-emerald-300 hover:bg-emerald-50 dark:bg-neutral-850 dark:text-emerald-300 dark:border-emerald-700'}`}
                                    >
                                        Full Cash (₹{activationData.totalValue})
                                    </button>
                                    <button 
                                        type="button"
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            handleOnlineAdjustment(activationData.totalValue);
                                            setActiveSection(5);
                                            setTimeout(() => {
                                                sectionLedgerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                                            }, 200);
                                        }}
                                        className={`px-3 py-1.5 rounded-xl text-[9px] font-black uppercase tracking-wider transition-all border cursor-pointer ${activationData.paymentMode === 'ONLINE' ? 'bg-blue-600 border-blue-600 text-white shadow-md scale-105' : 'bg-white text-blue-800 border-blue-300 hover:bg-blue-50 dark:bg-neutral-850 dark:text-blue-300 dark:border-blue-700'}`}
                                    >
                                        Full Online (₹{activationData.totalValue})
                                    </button>
                                </div>
                            </div>

                            {/* CUSTOM MODE SWITCH INSIDE SETTLEMENT BOX */}
                            <div className={`p-3.5 rounded-xl border transition-all ${
                                activationData.isCustomMode 
                                    ? (isRoyal 
                                        ? 'bg-[#0a1e48] border-[#D4AF37]/60 ring-2 ring-[#D4AF37]/30 shadow-md' 
                                        : isLuxury 
                                            ? 'bg-neutral-850 border-amber-500/60 ring-2 ring-amber-500/30 shadow-md' 
                                            : isDark 
                                                ? 'bg-amber-950/30 border-amber-500/50 ring-2 ring-amber-500/20' 
                                                : 'bg-amber-500/10 border-amber-500/50 ring-2 ring-amber-500/20')
                                    : (isRoyal 
                                        ? 'bg-[#051129] border-[#1e335e]' 
                                        : isLuxury 
                                            ? 'bg-neutral-900 border-neutral-700' 
                                            : isDark 
                                                ? 'bg-neutral-850 border-neutral-700' 
                                                : 'bg-white border-slate-200')
                            }`}>
                                <div className="flex items-center justify-between">
                                    <div className="flex items-center gap-2.5">
                                        <div className={`w-8 h-8 rounded-xl flex items-center justify-center font-bold ${
                                            activationData.isCustomMode 
                                                ? (isRoyal ? 'bg-[#D4AF37] text-slate-950 shadow-md' : 'bg-amber-500 text-white shadow-md')
                                                : (isRoyal ? 'bg-[#1e335e] text-[#D4AF37]' : isLuxury ? 'bg-neutral-800 text-amber-400' : 'bg-slate-200 dark:bg-neutral-700 text-slate-700 dark:text-slate-200')
                                        }`}>
                                            <SlidersHorizontal className="w-4 h-4" />
                                        </div>
                                        <div>
                                            <div className="flex items-center gap-2">
                                                <span className={`text-[10px] font-black uppercase tracking-wider ${
                                                    activationData.isCustomMode
                                                        ? (isRoyal ? 'text-[#D4AF37]' : isLuxury ? 'text-amber-400' : isDark ? 'text-amber-300' : 'text-amber-950')
                                                        : (isRoyal ? 'text-white' : isLuxury ? 'text-neutral-100' : isDark ? 'text-white' : 'text-slate-900')
                                                }`}>
                                                    Custom Mode / Override
                                                </span>
                                                {activationData.isCustomMode && (
                                                    <span className={`px-1.5 py-0.5 rounded text-[7.5px] font-black uppercase animate-pulse ${
                                                        isRoyal ? 'bg-[#D4AF37] text-slate-950' : 'bg-amber-500 text-white'
                                                    }`}>
                                                        Active
                                                    </span>
                                                )}
                                            </div>
                                            <p className={`text-[8.5px] font-semibold ${
                                                isRoyal ? 'text-amber-200/90' : isLuxury ? 'text-neutral-300' : isDark ? 'text-slate-300' : 'text-slate-600'
                                            }`}>
                                                {activationData.isCustomMode ? 'Custom total amount and plan duration are enabled' : 'Toggle ON to manually enter custom total fee or duration'}
                                            </p>
                                        </div>
                                    </div>
                                    <button 
                                        type="button"
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            const nextMode = !activationData.isCustomMode;
                                            if (nextMode) {
                                                setActivationData(prev => ({ ...prev, isCustomMode: true }));
                                                setTimeout(() => customAmountInputRef.current?.focus(), 150);
                                            } else {
                                                // Reset back to system pricing
                                                const basePriceVal = getTieredPrice(activationData.membershipClass, activationData.duration);
                                                let addon = 0;
                                                if (facilities.locker) addon += 100 * activationData.duration;
                                                if (facilities.cabinPriority) addon += 200 * activationData.duration;
                                                const sysTotal = basePriceVal + addon;
                                                setActivationData(prev => {
                                                    let nextCash = prev.cashPart;
                                                    let nextOnline = prev.onlinePart;
                                                    if (prev.hasInstallments) {
                                                        const cur = nextCash + nextOnline;
                                                        const deposit = cur > 0 ? Math.min(cur, sysTotal) : Math.max(100, Math.min(sysTotal, Math.round(sysTotal / 2)));
                                                        if (prev.paymentMode === 'ONLINE') {
                                                            nextOnline = deposit;
                                                            nextCash = 0;
                                                        } else {
                                                            nextCash = deposit;
                                                            nextOnline = 0;
                                                        }
                                                    } else {
                                                        nextCash = prev.paymentMode === 'CASH' ? sysTotal : (prev.paymentMode === 'ONLINE' ? 0 : prev.cashPart);
                                                        nextOnline = prev.paymentMode === 'ONLINE' ? sysTotal : (prev.paymentMode === 'CASH' ? 0 : prev.onlinePart);
                                                    }
                                                    return {
                                                        ...prev,
                                                        isCustomMode: false,
                                                        totalValue: sysTotal,
                                                        cashPart: nextCash,
                                                        onlinePart: nextOnline
                                                    };
                                                });
                                            }
                                        }}
                                        className={`w-12 h-7 rounded-full transition-all relative cursor-pointer ${
                                            activationData.isCustomMode 
                                                ? (isRoyal ? 'bg-[#D4AF37] shadow-md' : 'bg-amber-500 shadow-md')
                                                : (isRoyal ? 'bg-[#1e335e]' : isLuxury ? 'bg-neutral-700' : 'bg-slate-300 dark:bg-neutral-600')
                                        }`}
                                    >
                                        <div className={`absolute top-0.5 w-6 h-6 rounded-full transition-all shadow ${
                                            isRoyal ? (activationData.isCustomMode ? 'left-5.5 bg-slate-950' : 'left-0.5 bg-slate-200') : (activationData.isCustomMode ? 'left-5.5 bg-white' : 'left-0.5 bg-white')
                                        }`} />
                                    </button>
                                </div>

                                {/* Custom Mode Expanded Inputs */}
                                {activationData.isCustomMode && (
                                    <div className="mt-3.5 pt-3 border-t border-amber-500/30 space-y-3 animate-in fade-in duration-200">
                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                            <div>
                                                <label className="text-[10px] font-black uppercase text-amber-950 dark:text-amber-300 flex items-center gap-1 mb-1">
                                                    <IndianRupee className="w-3 h-3" /> Custom Total Fee (₹)
                                                </label>
                                                <input 
                                                    ref={customAmountInputRef}
                                                    type="number"
                                                    min={0}
                                                    className="w-full px-3 py-2.5 rounded-xl border-2 border-amber-500 bg-white dark:bg-neutral-900 font-mono font-black text-sm text-slate-950 dark:text-white outline-none focus:ring-2 focus:ring-amber-500 shadow-inner placeholder:text-slate-400 dark:placeholder:text-neutral-500"
                                                    placeholder="Enter custom amount (₹)"
                                                    value={activationData.totalValue === 0 ? '' : activationData.totalValue}
                                                    onChange={e => {
                                                        const newTotal = parseInt(e.target.value) || 0;
                                                        setActivationData(prev => {
                                                            let newCash = prev.cashPart;
                                                            let newOnline = prev.onlinePart;
                                                            if (prev.hasInstallments) {
                                                                const currentPaid = newCash + newOnline;
                                                                const targetDeposit = currentPaid > 0 ? Math.min(currentPaid, newTotal) : Math.max(100, Math.min(newTotal, Math.round(newTotal / 2)));
                                                                if (prev.paymentMode === 'ONLINE') {
                                                                    newOnline = targetDeposit;
                                                                    newCash = 0;
                                                                } else if (prev.paymentMode === 'SPLIT') {
                                                                    newCash = Math.min(newCash, targetDeposit);
                                                                    newOnline = Math.max(0, targetDeposit - newCash);
                                                                } else {
                                                                    newCash = targetDeposit;
                                                                    newOnline = 0;
                                                                }
                                                            } else {
                                                                if (prev.paymentMode === 'CASH') {
                                                                    newCash = newTotal;
                                                                    newOnline = 0;
                                                                } else if (prev.paymentMode === 'ONLINE') {
                                                                    newOnline = newTotal;
                                                                    newCash = 0;
                                                                } else {
                                                                    newCash = Math.min(newCash, newTotal);
                                                                    newOnline = Math.max(0, newTotal - newCash);
                                                                }
                                                            }
                                                            return { ...prev, totalValue: newTotal, cashPart: newCash, onlinePart: newOnline };
                                                        });
                                                    }}
                                                    onKeyDown={e => {
                                                        if (e.key === 'Enter') {
                                                            customDurationInputRef.current?.focus();
                                                        }
                                                    }}
                                                />
                                                {/* Quick Presets for Custom Fee */}
                                                <div className="flex flex-wrap gap-1 mt-1.5">
                                                    {[200, 250, 400, 500, 800, 1000, 1200, 1500].map(amt => (
                                                        <button
                                                            key={amt}
                                                            type="button"
                                                            onClick={() => {
                                                                setActivationData(prev => {
                                                                    let newCash = prev.cashPart;
                                                                    let newOnline = prev.onlinePart;
                                                                    if (prev.hasInstallments) {
                                                                        const currentPaid = newCash + newOnline;
                                                                        const targetDeposit = currentPaid > 0 ? Math.min(currentPaid, amt) : Math.max(100, Math.min(amt, Math.round(amt / 2)));
                                                                        if (prev.paymentMode === 'ONLINE') {
                                                                            newOnline = targetDeposit;
                                                                            newCash = 0;
                                                                        } else {
                                                                            newCash = targetDeposit;
                                                                            newOnline = 0;
                                                                        }
                                                                    } else {
                                                                        newCash = prev.paymentMode === 'CASH' ? amt : (prev.paymentMode === 'ONLINE' ? 0 : prev.cashPart);
                                                                        newOnline = prev.paymentMode === 'ONLINE' ? amt : (prev.paymentMode === 'CASH' ? 0 : Math.max(0, amt - prev.cashPart));
                                                                    }
                                                                    return { ...prev, totalValue: amt, cashPart: newCash, onlinePart: newOnline };
                                                                });
                                                            }}
                                                            className={`px-2 py-0.5 rounded-md text-[8.5px] font-black border transition-all cursor-pointer ${activationData.totalValue === amt ? 'bg-amber-600 text-white border-amber-600 font-black' : 'bg-white dark:bg-neutral-800 text-slate-800 dark:text-slate-200 border-slate-300 dark:border-neutral-700 hover:border-amber-400'}`}
                                                        >
                                                            ₹{amt}
                                                        </button>
                                                    ))}
                                                </div>
                                            </div>

                                            <div>
                                                <label className="text-[10px] font-black uppercase text-amber-950 dark:text-amber-300 flex items-center gap-1 mb-1">
                                                    <Clock className="w-3 h-3" /> Custom Duration (Months)
                                                </label>
                                                <input 
                                                    ref={customDurationInputRef}
                                                    type="number"
                                                    min={1}
                                                    className="w-full px-3 py-2.5 rounded-xl border-2 border-amber-500 bg-white dark:bg-neutral-900 font-mono font-black text-sm text-slate-950 dark:text-white outline-none focus:ring-2 focus:ring-amber-500 shadow-inner placeholder:text-slate-400 dark:placeholder:text-neutral-500"
                                                    placeholder="Enter months (e.g. 1)"
                                                    value={activationData.duration === 0 ? '' : activationData.duration}
                                                    onChange={e => {
                                                        const newDur = parseInt(e.target.value) || 0;
                                                        setActivationData(prev => ({ ...prev, duration: newDur }));
                                                    }}
                                                    onKeyDown={e => {
                                                        if (e.key === 'Enter') {
                                                            setActiveSection(5);
                                                            setTimeout(() => {
                                                                sectionLedgerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                                                            }, 200);
                                                        }
                                                    }}
                                                />
                                                {/* Quick Month Chips */}
                                                <div className="flex flex-wrap gap-1 mt-1.5">
                                                    {[1, 2, 3, 6, 10, 12].map(m => (
                                                        <button
                                                            key={m}
                                                            type="button"
                                                            onClick={() => setActivationData(prev => ({ ...prev, duration: m }))}
                                                            className={`px-2 py-0.5 rounded-md text-[8.5px] font-black border transition-all cursor-pointer ${activationData.duration === m ? 'bg-amber-600 text-white border-amber-600 font-black' : 'bg-white dark:bg-neutral-800 text-slate-800 dark:text-slate-200 border-slate-300 dark:border-neutral-700 hover:border-amber-400'}`}
                                                        >
                                                            {m}M
                                                        </button>
                                                    ))}
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                )}
                            </div>

                            {/* Cash & Online Split Inputs */}
                            <div className="grid grid-cols-2 gap-4">
                                <div>
                                    <label className={labelClass}>Cash Part (₹)</label>
                                    <input 
                                        type="number" 
                                        className={inputClass + " py-2 px-3 rounded-xl text-xs font-black"} 
                                        value={activationData.cashPart || ''} 
                                        onChange={e => handleCashAdjustment(parseInt(e.target.value) || 0)} 
                                        onKeyDown={e => {
                                            if (e.key === 'Enter') {
                                                setActiveSection(5);
                                                setTimeout(() => {
                                                    sectionLedgerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                                                }, 200);
                                            }
                                        }}
                                    />
                                </div>
                                <div>
                                    <label className={labelClass}>Online Part (₹)</label>
                                    <input 
                                        type="number" 
                                        className={inputClass + " py-2 px-3 rounded-xl text-xs font-black"} 
                                        value={activationData.onlinePart || ''} 
                                        onChange={e => handleOnlineAdjustment(parseInt(e.target.value) || 0)} 
                                        onKeyDown={e => {
                                            if (e.key === 'Enter') {
                                                setActiveSection(5);
                                                setTimeout(() => {
                                                    sectionLedgerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                                                }, 200);
                                            }
                                        }}
                                    />
                                </div>
                            </div>

                            {/* Split Status indicator */}
                            {activationData.paymentMode === 'SPLIT' && (
                                <div className="flex items-center justify-between text-[9.5px] font-black text-amber-900 dark:text-amber-300 bg-amber-100 dark:bg-amber-950/60 px-3 py-1.5 rounded-xl border border-amber-300 dark:border-amber-700">
                                    <span>Split Payment Breakdown:</span>
                                    <span>₹{activationData.cashPart} Cash + ₹{activationData.onlinePart} Online = ₹{activationData.totalValue}</span>
                                </div>
                            )}

                            {/* FEE INSTALLMENT SYSTEM SWITCH & CONTROLS (किश्त सुविधा) */}
                            <div className={`p-3.5 rounded-2xl border transition-all ${
                                activationData.hasInstallments 
                                    ? (isRoyal 
                                        ? 'bg-[#0a1e48] border-[#D4AF37]/60 ring-2 ring-[#D4AF37]/30 shadow-md' 
                                        : isLuxury 
                                            ? 'bg-neutral-850 border-amber-500/60 ring-2 ring-amber-500/30 shadow-md' 
                                            : isDark 
                                                ? 'bg-indigo-950/40 border-indigo-500/50 ring-2 ring-indigo-500/30 shadow-md' 
                                                : 'bg-gradient-to-br from-indigo-500/10 via-purple-500/5 to-amber-500/10 border-indigo-500/50 ring-2 ring-indigo-500/20 shadow-md')
                                    : (isRoyal 
                                        ? 'bg-[#051129] border-[#1e335e]' 
                                        : isLuxury 
                                            ? 'bg-neutral-900 border-neutral-700' 
                                            : isDark 
                                                ? 'bg-neutral-850 border-neutral-700' 
                                                : 'bg-white border-slate-200')
                            }`}>
                                <div className="flex items-center justify-between">
                                    <div className="flex items-center gap-2.5">
                                        <div className={`w-8 h-8 rounded-xl flex items-center justify-center font-bold ${
                                            activationData.hasInstallments 
                                                ? (isRoyal ? 'bg-[#D4AF37] text-slate-950 shadow-md' : 'bg-indigo-600 text-white shadow-md ring-2 ring-indigo-400/30')
                                                : (isRoyal ? 'bg-[#1e335e] text-[#D4AF37]' : isLuxury ? 'bg-neutral-800 text-amber-400' : 'bg-slate-200 dark:bg-neutral-700 text-slate-700 dark:text-slate-200')
                                        }`}>
                                            <Banknote className="w-4 h-4" />
                                        </div>
                                        <div>
                                            <div className="flex items-center gap-2">
                                                <span className={`text-[11px] font-black uppercase tracking-wider ${
                                                    activationData.hasInstallments 
                                                        ? (isRoyal ? 'text-[#D4AF37]' : isLuxury ? 'text-amber-400' : isDark ? 'text-indigo-300' : 'text-indigo-950')
                                                        : (isRoyal ? 'text-white' : isLuxury ? 'text-neutral-100' : isDark ? 'text-white' : 'text-slate-900')
                                                }`}>
                                                    Fee Installment / किश्त सुविधा
                                                </span>
                                                {activationData.hasInstallments ? (
                                                    <span className={`px-2 py-0.5 rounded-full text-[8px] font-black uppercase tracking-wider animate-pulse ${
                                                        isRoyal ? 'bg-[#D4AF37] text-slate-950' : 'bg-indigo-600 text-white'
                                                    }`}>
                                                        Active • किश्त मोड
                                                    </span>
                                                ) : (
                                                    <span className={`px-1.5 py-0.5 rounded text-[7.5px] font-bold uppercase ${
                                                        isRoyal ? 'bg-[#1e335e] text-amber-200/70' : isLuxury ? 'bg-neutral-800 text-neutral-400' : isDark ? 'bg-neutral-700 text-slate-400' : 'bg-slate-100 text-slate-500'
                                                    }`}>
                                                        Full Pay
                                                    </span>
                                                )}
                                            </div>
                                            <p className={`text-[9px] font-semibold ${
                                                isRoyal ? 'text-amber-200/90' : isLuxury ? 'text-neutral-300' : isDark ? 'text-slate-300' : 'text-slate-600'
                                            }`}>
                                                {activationData.hasInstallments 
                                                    ? 'किश्तों में भुगतान: अभी आंशिक फीस जमा करें, शेष बकाया बाद में ली जाएगी' 
                                                    : 'अगर छात्र किश्तों (Installments) में फीस दे रहा है तो यह Switch चालू करें'}
                                            </p>
                                        </div>
                                    </div>
                                    <button 
                                        type="button"
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            const nextState = !activationData.hasInstallments;
                                            if (nextState) {
                                                // Enable Installment mode
                                                const total = activationData.totalValue;
                                                const half = Math.max(100, Math.min(total, Math.round(total / 2)));
                                                // Default due date to +15 days from start date
                                                const d = new Date(activationData.startDate || MockDb.getISTDate().split('T')[0]);
                                                d.setDate(d.getDate() + 15);
                                                const defaultDue = d.toISOString().split('T')[0];
                                                
                                                setActivationData(prev => ({
                                                    ...prev,
                                                    hasInstallments: true,
                                                    cashPart: prev.paymentMode === 'ONLINE' ? 0 : half,
                                                    onlinePart: prev.paymentMode === 'ONLINE' ? half : 0,
                                                    installmentDueDate: prev.installmentDueDate || defaultDue,
                                                    installmentNotes: prev.installmentNotes || 'बाकी फीस देय तिथि तक जमा होगी'
                                                }));
                                            } else {
                                                // Disable Installment mode -> restore full payment
                                                const full = activationData.totalValue;
                                                setActivationData(prev => ({
                                                    ...prev,
                                                    hasInstallments: false,
                                                    cashPart: prev.paymentMode === 'ONLINE' ? 0 : full,
                                                    onlinePart: prev.paymentMode === 'ONLINE' ? full : 0,
                                                    installmentDueDate: '',
                                                    installmentNotes: ''
                                                }));
                                            }
                                        }}
                                        className={`w-12 h-7 rounded-full transition-all relative cursor-pointer ${
                                            activationData.hasInstallments 
                                                ? (isRoyal ? 'bg-[#D4AF37] shadow-md ring-2 ring-[#D4AF37]/30' : 'bg-indigo-600 shadow-md ring-2 ring-indigo-500/30')
                                                : (isRoyal ? 'bg-[#1e335e]' : isLuxury ? 'bg-neutral-700' : 'bg-slate-300 dark:bg-neutral-600')
                                        }`}
                                    >
                                        <div className={`absolute top-0.5 w-6 h-6 rounded-full transition-all shadow ${
                                            isRoyal ? (activationData.hasInstallments ? 'left-5.5 bg-slate-950' : 'left-0.5 bg-slate-200') : (activationData.hasInstallments ? 'left-5.5 bg-white' : 'left-0.5 bg-white')
                                        }`} />
                                    </button>
                                </div>

                                {/* Expanded Installment Controls */}
                                {activationData.hasInstallments && (
                                    <div className="mt-3.5 pt-3.5 border-t border-indigo-200 dark:border-indigo-900/50 space-y-3.5 animate-in fade-in duration-200">
                                        {/* Financial Summary Pill Row */}
                                        <div className="grid grid-cols-3 gap-2 text-center">
                                            <div className="p-2 rounded-xl bg-slate-100 dark:bg-neutral-800 border border-slate-200 dark:border-neutral-700">
                                                <p className="text-[8.5px] font-black uppercase text-slate-500 dark:text-slate-400">Total Fee (कुल फीस)</p>
                                                <p className="text-sm font-black text-slate-900 dark:text-white">₹{activationData.totalValue}</p>
                                            </div>
                                            <div className="p-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-800">
                                                <p className="text-[8.5px] font-black uppercase text-emerald-700 dark:text-emerald-300">Amount Paid (कितने जमा हैं)</p>
                                                <p className="text-sm font-black text-emerald-600 dark:text-emerald-400">
                                                    ₹{activationData.cashPart + activationData.onlinePart}
                                                </p>
                                            </div>
                                            <div className="p-2 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800">
                                                <p className="text-[8.5px] font-black uppercase text-amber-700 dark:text-amber-300">Due Amount (कितने लेने हैं)</p>
                                                <p className="text-sm font-black text-amber-600 dark:text-amber-400">
                                                    ₹{Math.max(0, activationData.totalValue - (activationData.cashPart + activationData.onlinePart))}
                                                </p>
                                            </div>
                                        </div>

                                        {/* Custom Initial Deposit & Quick Preset Chips */}
                                        <div className="space-y-2.5">
                                            <div className="flex items-center justify-between">
                                                <label className="text-[10px] font-black uppercase text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                                                    <CreditCard className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                                                    <span>अभी कितना जमा कर रहे हैं? (Initial Advance Deposit)</span>
                                                </label>
                                                <span className="text-[8.5px] font-bold text-indigo-600 dark:text-indigo-400">
                                                    मनचाहा (Custom) या नीचे से चुनें
                                                </span>
                                            </div>

                                            {/* Custom Deposit Input Box */}
                                            <div className="p-3 rounded-xl border-2 border-indigo-400 dark:border-indigo-600 bg-white dark:bg-neutral-900 shadow-sm space-y-2">
                                                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                                                    <div className="relative flex-1">
                                                        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm font-black text-slate-400 dark:text-slate-500">₹</span>
                                                        <input 
                                                            type="number"
                                                            min={0}
                                                            max={activationData.totalValue}
                                                            className="w-full pl-8 pr-3 py-2 rounded-xl border-2 border-indigo-300 dark:border-indigo-700 bg-slate-50/50 dark:bg-neutral-800 font-mono font-black text-base text-slate-950 dark:text-white outline-none focus:border-indigo-600 focus:ring-2 focus:ring-indigo-500/20 shadow-inner placeholder:text-slate-400"
                                                            placeholder="मनचाही जमा राशि दर्ज करें (उदा. 350, 750)"
                                                            value={(activationData.cashPart + activationData.onlinePart) === 0 ? '' : (activationData.cashPart + activationData.onlinePart)}
                                                            onChange={e => {
                                                                const val = Math.min(activationData.totalValue, Math.max(0, parseInt(e.target.value, 10) || 0));
                                                                if (activationData.paymentMode === 'ONLINE') {
                                                                    setActivationData(prev => ({ ...prev, onlinePart: val, cashPart: 0 }));
                                                                } else if (activationData.paymentMode === 'SPLIT') {
                                                                    setActivationData(prev => ({ ...prev, cashPart: val, onlinePart: 0 }));
                                                                } else {
                                                                    setActivationData(prev => ({ ...prev, cashPart: val, onlinePart: 0 }));
                                                                }
                                                            }}
                                                        />
                                                    </div>

                                                    {/* Payment Mode for this deposit */}
                                                    <div className="flex items-center gap-1 bg-slate-100 dark:bg-neutral-800 p-1 rounded-xl border border-slate-200 dark:border-neutral-700 shrink-0">
                                                        <button
                                                            type="button"
                                                            onClick={() => {
                                                                const cur = activationData.cashPart + activationData.onlinePart;
                                                                setActivationData(prev => ({ ...prev, paymentMode: 'CASH', cashPart: cur, onlinePart: 0 }));
                                                            }}
                                                            className={`px-2.5 py-1.5 rounded-lg text-[9px] font-black uppercase transition-all cursor-pointer ${
                                                                activationData.paymentMode === 'CASH' 
                                                                    ? 'bg-emerald-600 text-white shadow-xs' 
                                                                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-neutral-700'
                                                            }`}
                                                        >
                                                            💵 Cash
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() => {
                                                                const cur = activationData.cashPart + activationData.onlinePart;
                                                                setActivationData(prev => ({ ...prev, paymentMode: 'ONLINE', onlinePart: cur, cashPart: 0 }));
                                                            }}
                                                            className={`px-2.5 py-1.5 rounded-lg text-[9px] font-black uppercase transition-all cursor-pointer ${
                                                                activationData.paymentMode === 'ONLINE' 
                                                                    ? 'bg-blue-600 text-white shadow-xs' 
                                                                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-neutral-700'
                                                            }`}
                                                        >
                                                            💳 Online
                                                        </button>
                                                    </div>
                                                </div>

                                                {/* Live Mini QR for Online Installment */}
                                                {activationData.paymentMode === 'ONLINE' && activationData.onlinePart > 0 && appSettings?.owner_upi_id && (
                                                    <div className="p-2.5 rounded-xl bg-slate-900 text-white flex items-center justify-between gap-3 border border-blue-500/40 animate-in fade-in">
                                                        <div className="flex items-center gap-2.5">
                                                            <div className="bg-white p-1 rounded-lg shrink-0">
                                                                <OfflineQrImg 
                                                                    value={upiLink}
                                                                    size={100}
                                                                    margin={1}
                                                                    alt="UPI QR" 
                                                                    className="w-14 h-14 object-contain"
                                                                />
                                                            </div>
                                                            <div>
                                                                <span className="text-[8.5px] font-black uppercase tracking-widest text-emerald-400">किश्त ऑनलाइन QR (Instant Scan)</span>
                                                                <p className="text-sm font-black text-white">₹{activationData.onlinePart} <span className="text-[9px] font-normal opacity-70 font-mono">({appSettings.owner_upi_id})</span></p>
                                                                <p className="text-[8.5px] text-slate-300">स्कैन करने पर GPay/PhonePe में ₹{activationData.onlinePart} स्वतः भरेगा</p>
                                                            </div>
                                                        </div>
                                                        <span className="text-[8px] text-emerald-400 font-bold px-2 py-1 rounded bg-emerald-500/10 border border-emerald-500/20 shrink-0">
                                                            Live QR
                                                        </span>
                                                    </div>
                                                )}

                                                <div className="flex items-center justify-between text-[9.5px] font-bold text-slate-600 dark:text-slate-400 px-0.5">
                                                    <span>जमा (Paid Now): <strong className="text-emerald-600 dark:text-emerald-400">₹{activationData.cashPart + activationData.onlinePart}</strong></span>
                                                    <span>बाकी (Due): <strong className="text-amber-600 dark:text-amber-400">₹{Math.max(0, activationData.totalValue - (activationData.cashPart + activationData.onlinePart))}</strong></span>
                                                </div>
                                            </div>

                                            {/* Quick Deposit Preset Chips */}
                                            <div>
                                                <div className="flex items-center justify-between mb-1">
                                                    <label className="text-[9px] font-black uppercase text-slate-500 dark:text-slate-400 flex items-center gap-1">
                                                        <span>⚡ या त्वरित सुझाव चुनें (Quick Presets)</span>
                                                    </label>
                                                </div>
                                                <div className="flex flex-wrap gap-1.5">
                                                    {[
                                                        { label: '50% किश्त', amt: Math.round(activationData.totalValue * 0.5) },
                                                        { label: '25% टोकन', amt: Math.round(activationData.totalValue * 0.25) },
                                                        { label: '₹200', amt: 200 },
                                                        { label: '₹300', amt: 300 },
                                                        { label: '₹400', amt: 400 },
                                                        { label: '₹500', amt: 500 },
                                                        { label: '₹1000', amt: 1000 },
                                                        { label: 'पूर्ण (Full)', amt: activationData.totalValue }
                                                    ].filter(chip => chip.amt > 0 && chip.amt <= activationData.totalValue).map((chip, idx) => {
                                                        const curPaid = activationData.cashPart + activationData.onlinePart;
                                                        const isSelected = curPaid === chip.amt;
                                                        return (
                                                            <button
                                                                key={idx}
                                                                type="button"
                                                                onClick={() => {
                                                                    if (activationData.paymentMode === 'ONLINE') {
                                                                        setActivationData(prev => ({ ...prev, onlinePart: chip.amt, cashPart: 0 }));
                                                                    } else {
                                                                        setActivationData(prev => ({ ...prev, cashPart: chip.amt, onlinePart: 0 }));
                                                                    }
                                                                }}
                                                                className={`px-2.5 py-1 rounded-lg text-[9px] font-black border transition-all cursor-pointer ${
                                                                    isSelected 
                                                                        ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm scale-105' 
                                                                        : 'bg-white dark:bg-neutral-800 text-slate-800 dark:text-slate-200 border-slate-300 dark:border-neutral-700 hover:border-indigo-400'
                                                                }`}
                                                            >
                                                                {chip.label} (₹{chip.amt})
                                                            </button>
                                                        );
                                                    })}
                                                </div>
                                            </div>
                                        </div>

                                        {/* Next Due Date (कब तक देंगे) & Installment Notes */}
                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                                            <div>
                                                <label className="text-[10px] font-black uppercase text-slate-800 dark:text-slate-200 flex items-center justify-between mb-1">
                                                    <span className="flex items-center gap-1 text-rose-600 dark:text-rose-400">
                                                        <Calendar className="w-3.5 h-3.5" /> कब तक देंगे? (Next Due Date)
                                                    </span>
                                                    <span className="text-[8px] font-bold text-rose-500 uppercase">देय तिथि</span>
                                                </label>
                                                <input 
                                                    type="date" 
                                                    className="w-full px-3 py-2.5 rounded-xl border-2 border-rose-400 dark:border-rose-600 bg-white dark:bg-neutral-900 font-bold text-xs text-slate-950 dark:text-white outline-none focus:ring-2 focus:ring-rose-500 shadow-inner"
                                                    value={activationData.installmentDueDate}
                                                    onChange={e => setActivationData({ ...activationData, installmentDueDate: e.target.value })}
                                                />
                                                {/* Quick Date Presets */}
                                                <div className="flex flex-wrap gap-1 mt-1.5">
                                                    {[
                                                        { label: '+7 दिन', days: 7 },
                                                        { label: '+10 दिन', days: 10 },
                                                        { label: '+15 दिन', days: 15 },
                                                        { label: '+30 दिन', days: 30 }
                                                    ].map((p, idx) => (
                                                        <button
                                                            key={idx}
                                                            type="button"
                                                            onClick={() => {
                                                                const base = new Date(activationData.startDate || MockDb.getISTDate().split('T')[0]);
                                                                base.setDate(base.getDate() + p.days);
                                                                setActivationData({ ...activationData, installmentDueDate: base.toISOString().split('T')[0] });
                                                            }}
                                                            className="px-2 py-0.5 rounded text-[8px] font-black bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800 hover:bg-rose-100"
                                                        >
                                                            {p.label}
                                                        </button>
                                                    ))}
                                                </div>
                                            </div>

                                            <div>
                                                <label className="text-[10px] font-black uppercase text-slate-800 dark:text-slate-200 flex items-center justify-between mb-1">
                                                    <span className="flex items-center gap-1">
                                                        <ScrollText className="w-3.5 h-3.5 text-indigo-500" /> वादा व टिप्पणी (Promise / Notes)
                                                    </span>
                                                    <span className="text-[8px] font-bold text-slate-500 uppercase">Optional</span>
                                                </label>
                                                <input 
                                                    type="text" 
                                                    className="w-full px-3 py-2.5 rounded-xl border-2 border-slate-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 font-semibold text-xs text-slate-950 dark:text-white outline-none focus:ring-2 focus:ring-indigo-500 shadow-inner placeholder:text-slate-400 dark:placeholder:text-neutral-500"
                                                    placeholder="उदा. बाकी 500 रुपये 15 तारीख को देंगे"
                                                    value={activationData.installmentNotes}
                                                    onChange={e => setActivationData({ ...activationData, installmentNotes: e.target.value })}
                                                />
                                                <p className="text-[8.5px] font-bold text-slate-500 dark:text-slate-400 mt-1">
                                                    यह विवरण रसीद व एक्सेल स्प्रेडशीट दोनों में दर्ज होगा
                                                </p>
                                            </div>
                                        </div>
                                    </div>
                                )}
                            </div>

                            {/* WIZARD MODE: Compact UPI QR Code for instant scanning */}
                            {formLayoutMode === 'WIZARD' && showQR && (
                                <div className="p-4 rounded-xl bg-slate-900 text-white flex flex-col sm:flex-row items-center justify-between gap-4">
                                    <div className="flex items-center gap-3">
                                        <div className="bg-white p-2 rounded-xl shrink-0">
                                            <OfflineQrImg 
                                                value={upiLink}
                                                size={120}
                                                margin={1}
                                                alt="UPI QR" 
                                                className="w-20 h-20 object-contain"
                                            />
                                        </div>
                                        <div>
                                            <span className="text-[9px] font-black uppercase tracking-widest text-emerald-400">Scan & Pay via UPI</span>
                                            <p className="text-xl font-black text-white">₹{activationData.onlinePart}</p>
                                            <p className="text-[10px] opacity-60 font-mono mt-0.5">{appSettings.owner_upi_id}</p>
                                        </div>
                                    </div>
                                    <span className="text-[10px] text-emerald-400/80 font-bold px-3 py-1.5 rounded-lg bg-emerald-500/10 border border-emerald-500/20">
                                        Auto-fills on GPay/PhonePe/Paytm
                                    </span>
                                </div>
                            )}

                            {/* Section 4 Next Action */}
                            <div className="flex items-center justify-between pt-3 border-t border-slate-200/70 dark:border-neutral-800">
                                <div className="text-[10px] text-slate-500 font-bold">
                                    Step 4 Complete • Paid: ₹{activationData.totalValue} ({activationData.paymentMode})
                                </div>
                                <button
                                    type="button"
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        setActiveSection(5);
                                        setTimeout(() => sectionLedgerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 150);
                                    }}
                                    className="px-3 py-1.5 rounded-lg bg-brand-600 hover:bg-brand-500 text-white font-black text-[10px] uppercase tracking-wider flex items-center gap-1 cursor-pointer transition-all shadow-xs"
                                >
                                    <span>Next: Ledger & Book Serials</span>
                                    <ArrowRight className="w-3 h-3" />
                                </button>
                            </div>
                        </div>
                        )}

                        {/* SECTION 5: Ledger Books & Receipt Serials */}
                        {(isSinglePageMode || wizardStep === 4) && (
                        <div 
                            ref={sectionLedgerRef}
                            onClick={() => setActiveSection(5)}
                            className={`p-5 rounded-2xl border-2 transition-all duration-300 space-y-4 shadow-sm ${activeSection === 5 ? 'bg-white dark:bg-neutral-900 border-brand-500 ring-4 ring-brand-500/10 shadow-md' : 'bg-white dark:bg-neutral-900/90 border-slate-200 dark:border-neutral-800'}`}
                        >
                            <div className="flex items-center justify-between">
                                <label className={labelClass + " flex items-center gap-1.5 mb-0 font-black"}><BookOpen className="w-4 h-4 text-brand-500" /> Registry Ledger Book & Serial Record</label>
                                <span className="text-[9px] font-black text-indigo-700 dark:text-indigo-300 bg-indigo-100 dark:bg-indigo-950/60 px-2 py-0.5 rounded-full border border-indigo-300 dark:border-indigo-700">
                                    Series: {currentUser.name || 'Manager'}
                                </span>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                <div>
                                    <div className="flex items-center justify-between mb-1">
                                        <label className={labelClass + " mb-0"}>Target Ledger Book</label>
                                        <span className="text-[8.5px] font-black uppercase tracking-wider text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded-md border border-emerald-500/20">
                                            Default Selected
                                        </span>
                                    </div>
                                    <select 
                                        className={inputClass + " py-2 px-3 rounded-xl text-xs font-bold"} 
                                        value={activationData.receiptBookId || openBooks[0]?.id || 'rb-main-2025'} 
                                        onChange={e => {
                                            setActivationData({...activationData, receiptBookId: e.target.value});
                                            setTimeout(() => {
                                                receiptSerialInputRef.current?.focus();
                                            }, 200);
                                        }}
                                    >
                                        {openBooks.map(rb => <option key={rb.id} value={rb.id}>{rb.name}</option>)}
                                    </select>
                                </div>
                                <div>
                                    <div className="flex items-center justify-between mb-1">
                                        <label className={labelClass + " mb-0"}>Receipt Serial # <span className="text-red-500">*</span></label>
                                        {lastSerial && (
                                            <span className="text-[8.5px] font-bold text-slate-600 dark:text-slate-300">
                                                {currentUser.name || 'Admin'} Last: <strong className="text-indigo-700 dark:text-indigo-300 font-black">#{lastSerial}</strong>
                                            </span>
                                        )}
                                    </div>

                                    <div className="relative">
                                        <input 
                                            ref={receiptSerialInputRef}
                                            type="text" 
                                            className={`${inputClass} py-2 px-3 rounded-xl text-xs font-black tracking-wide ${receiptVerification.status === 'INVALID' ? 'border-red-500 focus:border-red-500 bg-red-50 text-red-900 dark:bg-red-950/50 dark:text-red-200' : receiptVerification.status === 'VALID' ? 'border-emerald-500 focus:border-emerald-500 bg-emerald-50 text-emerald-950 dark:bg-emerald-950/50 dark:text-emerald-200' : !activationData.receiptSerial.trim() ? 'border-red-300 dark:border-red-800' : ''}`} 
                                            placeholder="e.g. 5315" 
                                            value={activationData.receiptSerial} 
                                            onChange={e => setActivationData({...activationData, receiptSerial: e.target.value})} 
                                        />
                                        {receiptVerification.status === 'VALID' && <CheckCircle className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-emerald-600" />}
                                        {receiptVerification.status === 'INVALID' && <AlertCircle className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-red-600" />}
                                    </div>

                                     {/* Quick 4 Suggestions based on Manager's Last Entry */}
                                    <div className="mt-2 p-2.5 rounded-xl bg-indigo-50 dark:bg-neutral-850 border border-indigo-200 dark:border-neutral-700">
                                        <div className="flex items-center justify-between mb-1.5">
                                            <span className="text-[8.5px] font-black uppercase tracking-wider text-indigo-900 dark:text-indigo-300 flex items-center gap-1.5">
                                                <span>Next 4 Suggested Serials:</span>
                                            </span>
                                            <span className="text-[8px] font-black text-slate-500 dark:text-slate-400">1-Click Auto-Fill</span>
                                        </div>
                                        <div className="grid grid-cols-4 gap-1.5">
                                            {nextSerials.map((srl, idx) => (
                                                <button
                                                    key={srl}
                                                    type="button"
                                                    onClick={(e) => {
                                                        e.stopPropagation();
                                                        setActivationData({ ...activationData, receiptSerial: srl });
                                                    }}
                                                    className={`py-1.5 px-1 rounded-lg border text-center transition-all active:scale-95 cursor-pointer flex flex-col items-center justify-center ${
                                                        activationData.receiptSerial === srl 
                                                            ? 'bg-indigo-600 text-white border-indigo-600 shadow-md scale-105 font-black ring-2 ring-indigo-400/30' 
                                                            : 'bg-white dark:bg-neutral-800 text-indigo-900 dark:text-indigo-200 border-indigo-200 dark:border-neutral-700 hover:border-indigo-400 hover:bg-indigo-50/80 dark:hover:bg-neutral-700'
                                                    }`}
                                                >
                                                    <span className="text-[7.5px] opacity-75 font-black">+{idx + 1}</span>
                                                    <span className="text-[11px] font-black tracking-tight">{srl}</span>
                                                </button>
                                            ))}
                                        </div>
                                    </div>

                                    {receiptVerification.status === 'VALID' && <p className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400 mt-1.5 flex items-center gap-1"><CheckCircle className="w-3 h-3" /> {receiptVerification.message}</p>}
                                    {receiptVerification.status === 'INVALID' && <p className="text-[10px] font-bold text-red-600 dark:text-red-400 mt-1.5 flex items-center gap-1"><AlertCircle className="w-3 h-3" /> {receiptVerification.message}</p>}
                                </div>
                            </div>
                        </div>
                        )}

                        {/* WIZARD MODE: Persistent Bottom Navigation Bar for Steps 1 - 4 */}
                        {formLayoutMode === 'WIZARD' && wizardStep < 5 && (
                            <div className={`pt-4 border-t flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 p-4 rounded-2xl shadow-md border ${
                                isRoyal 
                                    ? 'bg-[#051129] border-[#1e335e]' 
                                    : isLuxury 
                                        ? 'bg-neutral-900 border-neutral-800' 
                                        : isDark 
                                            ? 'bg-neutral-900 border-neutral-800' 
                                            : 'bg-white border-slate-200'
                            }`}>
                                <button
                                    type="button"
                                    onClick={() => {
                                        if (wizardStep > 1) {
                                            setWizardStep(prev => prev - 1);
                                        } else {
                                            handleReturnToDirectory();
                                        }
                                    }}
                                    className={`px-4 py-2.5 rounded-xl border text-xs font-black uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer transition-all active:scale-95 ${
                                        isRoyal 
                                            ? 'border-[#1e335e] text-amber-200 hover:bg-[#0a1e48]' 
                                            : isLuxury 
                                                ? 'border-neutral-700 text-amber-300 hover:bg-neutral-800' 
                                                : isDark 
                                                    ? 'border-neutral-700 text-slate-300 hover:bg-neutral-800' 
                                                    : 'border-slate-200 text-slate-700 hover:bg-slate-100'
                                    }`}
                                >
                                    <ArrowLeft className="w-4 h-4" />
                                    <span>{wizardStep === 1 ? 'Exit to Directory' : 'Previous Step'}</span>
                                </button>

                                <div className="flex items-center justify-center gap-2 text-[10px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 flex-wrap">
                                    <span className={`px-2.5 py-1 rounded-lg font-bold ${
                                        isRoyal ? 'bg-[#0a1e48] text-amber-300' : isLuxury ? 'bg-neutral-800 text-amber-400' : 'bg-slate-100 dark:bg-neutral-800 text-slate-700 dark:text-slate-300'
                                    }`}>{activationData.membershipClass}</span>
                                    <span>•</span>
                                    <span className={`px-2.5 py-1 rounded-lg font-bold ${
                                        isRoyal ? 'bg-[#0a1e48] text-amber-300' : isLuxury ? 'bg-neutral-800 text-amber-400' : 'bg-slate-100 dark:bg-neutral-800 text-slate-700 dark:text-slate-300'
                                    }`}>{activationData.duration} Mo</span>
                                    <span>•</span>
                                    <span className="px-2.5 py-1 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-black">₹{activationData.totalValue}</span>
                                    <span>•</span>
                                    <span className={`px-2.5 py-1 rounded-lg font-bold ${
                                        isRoyal ? 'bg-[#0a1e48] text-[#D4AF37]' : isLuxury ? 'bg-amber-500/15 text-amber-400' : 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400'
                                    }`}>
                                        {activationData.seatId ? `Seat #${seats.find(s => s.id === activationData.seatId)?.seatNumber || activationData.seatId}` : (activationData.membershipClass === 'TEMPORARY' ? 'Roaming Desk' : 'No Seat Assigned')}
                                    </span>
                                </div>

                                <button
                                    type="button"
                                    onClick={() => {
                                        if (wizardStep === 1) {
                                            setWizardStep(2);
                                        } else if (wizardStep === 2) {
                                            setWizardStep(3);
                                        } else if (wizardStep === 3) {
                                            setWizardStep(4);
                                        } else if (wizardStep === 4) {
                                            if (!activationData.receiptSerial.trim()) {
                                                setDialogConfig({
                                                    isOpen: true,
                                                    type: 'ERROR',
                                                    title: 'Serial Number Required',
                                                    message: 'रसीद नंबर (Receipt Serial #) दर्ज करना अनिवार्य है।'
                                                });
                                                return;
                                            }
                                            if (receiptVerification.status === 'INVALID') {
                                                setDialogConfig({
                                                    isOpen: true,
                                                    type: 'ERROR',
                                                    title: 'Duplicate Serial',
                                                    message: `यह रसीद नंबर पहले से ${receiptVerification.message?.replace('Used by: ', '')} द्वारा इस्तेमाल किया जा चुका है।`
                                                });
                                                return;
                                            }
                                            setWizardStep(5);
                                        }
                                    }}
                                    className={`px-6 py-3 rounded-xl text-xs font-black uppercase tracking-wider flex items-center justify-center gap-2 shadow-lg cursor-pointer transition-all active:scale-95 ${
                                        isRoyal 
                                            ? 'bg-gradient-to-r from-[#D4AF37] to-amber-500 text-slate-950 hover:brightness-110' 
                                            : isLuxury 
                                                ? 'bg-gradient-to-r from-amber-500 to-amber-600 text-slate-950 hover:brightness-110' 
                                                : 'bg-brand-600 hover:bg-brand-700 text-white'
                                    }`}
                                >
                                    <span>
                                        {wizardStep === 1 && 'Next: Validity Dates ➔'}
                                        {wizardStep === 2 && 'Next: Seat Matrix ➔'}
                                        {wizardStep === 3 && 'Next: Payment & Ledger ➔'}
                                        {wizardStep === 4 && 'Next: Review Dossier ➔'}
                                    </span>
                                    <ChevronRight className="w-4 h-4" />
                                </button>
                            </div>
                        )}
                        </>
                        ) : (
                            /* DOSSIER_PREVIEW STEP DETAILS */
                            <div className="space-y-6 animate-in fade-in duration-300">
                                <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/25 flex items-center justify-between">
                                    <div className="flex items-center gap-3">
                                        <div className="w-10 h-10 rounded-xl bg-amber-500/20 text-amber-600 dark:text-amber-400 flex items-center justify-center">
                                            <ShieldCheck className="w-6 h-6" />
                                        </div>
                                        <div>
                                            <h4 className="text-xs font-black uppercase tracking-wider text-amber-900 dark:text-amber-200">
                                                Verified Membership Dossier
                                            </h4>
                                            <p className="text-[10px] text-amber-700 dark:text-amber-400 font-medium">
                                                Please review all parameters below before confirming allocation.
                                            </p>
                                        </div>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => setCurrentStep('PLAN_CONFIG')}
                                        className="px-3 py-1.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 text-amber-900 dark:text-amber-200 text-[10px] font-black uppercase tracking-wider flex items-center gap-1.5 transition-all cursor-pointer"
                                    >
                                        <ArrowLeft className="w-3 h-3" /> ✏️ बदलाव करें (Edit Details)
                                    </button>
                                </div>

                                {/* Section 1: Member Credentials & Classification with Photo */}
                                <div className="p-5 rounded-2xl bg-white dark:bg-neutral-900 border-2 border-slate-200 dark:border-neutral-800 space-y-4 shadow-xs">
                                    <div className="flex items-center justify-between border-b border-slate-100 dark:border-neutral-800 pb-2.5">
                                        <h5 className="text-xs font-black uppercase tracking-wider text-slate-900 dark:text-white flex items-center gap-2">
                                            <UserCheck className="w-4 h-4 text-brand-500" /> 1. Member Identity & Photo (सदस्य विवरण एवं फोटो)
                                        </h5>
                                        <div className="flex items-center gap-2">
                                            {selectedMember.photoUrl && (
                                                <button
                                                    type="button"
                                                    onClick={() => openStudentPhotoLightbox({
                                                        photoUrl: selectedMember.photoUrl!,
                                                        studentName: selectedMember.name,
                                                        studentPhone: selectedMember.phone,
                                                        seatNumber: activationData.seatId ? seats.find(s => s.id === activationData.seatId)?.seatNumber : undefined,
                                                        user: selectedMember
                                                    })}
                                                    className="px-2.5 py-1 rounded-xl bg-slate-100 dark:bg-neutral-800 hover:bg-slate-200 dark:hover:bg-neutral-700 text-slate-800 dark:text-slate-200 text-[9.5px] font-black uppercase tracking-wider flex items-center gap-1.5 transition-all cursor-pointer"
                                                >
                                                    <Eye className="w-3.5 h-3.5 text-brand-500" /> बड़ा फोटो देखें
                                                </button>
                                            )}
                                            <button
                                                type="button"
                                                onClick={() => setIsPhotoModalOpen(true)}
                                                className="px-2.5 py-1 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-[9.5px] font-black uppercase tracking-wider flex items-center gap-1.5 transition-all cursor-pointer shadow-xs"
                                                title="छात्र की फोटो बदलें या अपलोड करें"
                                            >
                                                <Camera className="w-3.5 h-3.5 text-amber-300" />
                                                <span>{selectedMember.photoUrl ? 'फोटो बदलें' : '+ फोटो डालें'}</span>
                                            </button>
                                        </div>
                                    </div>

                                    <div className="flex flex-col sm:flex-row items-center sm:items-start gap-4">
                                        {/* Large Passport Photo */}
                                        <div 
                                            onClick={() => {
                                                if (selectedMember.photoUrl) {
                                                    openStudentPhotoLightbox({
                                                        photoUrl: selectedMember.photoUrl,
                                                        studentName: selectedMember.name,
                                                        studentPhone: selectedMember.phone,
                                                        seatNumber: activationData.seatId ? seats.find(s => s.id === activationData.seatId)?.seatNumber : undefined,
                                                        user: selectedMember
                                                    });
                                                } else {
                                                    setIsPhotoModalOpen(true);
                                                }
                                            }}
                                            className="w-24 h-32 sm:w-28 sm:h-36 rounded-2xl border-2 overflow-hidden shadow-md relative bg-slate-100 dark:bg-neutral-800 shrink-0 flex items-center justify-center border-brand-500/40 ring-2 ring-brand-500/20 cursor-pointer group/dossierphoto"
                                        >
                                            <StudentPassportThumbnail
                                                photoUrl={selectedMember.photoUrl}
                                                name={selectedMember.name}
                                                theme={theme}
                                                className="w-full h-full"
                                                shape="passport"
                                                showBadge={true}
                                            />
                                            {selectedMember.photoUrl && (
                                                <div className="absolute inset-0 bg-black/40 opacity-0 group-hover/dossierphoto:opacity-100 transition-opacity flex items-center justify-center text-white">
                                                    <ZoomIn className="w-5 h-5 drop-shadow-md text-amber-300" />
                                                </div>
                                            )}
                                        </div>

                                        {/* Credentials Grid */}
                                        <div className="flex-1 w-full grid grid-cols-2 sm:grid-cols-4 gap-3">
                                            <div className="p-3 rounded-xl bg-slate-50 dark:bg-neutral-800 border border-slate-200/80 dark:border-neutral-700/80">
                                                <p className="text-[9px] font-bold opacity-50 uppercase tracking-widest text-slate-500 dark:text-slate-400">Full Name</p>
                                                <p className="text-xs font-black text-slate-900 dark:text-white mt-0.5">{selectedMember.name}</p>
                                            </div>
                                            <div className="p-3 rounded-xl bg-slate-50 dark:bg-neutral-800 border border-slate-200/80 dark:border-neutral-700/80">
                                                <p className="text-[9px] font-bold opacity-50 uppercase tracking-widest text-slate-500 dark:text-slate-400">Phone / User ID</p>
                                                <p className="text-xs font-mono font-bold text-slate-900 dark:text-white mt-0.5">{selectedMember.phone}</p>
                                            </div>
                                            <div className="p-3 rounded-xl bg-slate-50 dark:bg-neutral-800 border border-slate-200/80 dark:border-neutral-700/80">
                                                <p className="text-[9px] font-bold opacity-50 uppercase tracking-widest text-slate-500 dark:text-slate-400">System PIN</p>
                                                <p className="text-xs font-mono font-bold text-slate-900 dark:text-white mt-0.5">{selectedMember.pin || '1234'}</p>
                                            </div>
                                            <div className="p-3 rounded-xl bg-slate-50 dark:bg-neutral-800 border border-slate-200/80 dark:border-neutral-700/80">
                                                <p className="text-[9px] font-bold opacity-50 uppercase tracking-widest text-slate-500 dark:text-slate-400">Classification</p>
                                                <div className="mt-0.5"><Badge status={activationData.membershipClass} /></div>
                                            </div>
                                            {selectedMember.fatherName && (
                                                <div className="p-3 rounded-xl bg-slate-50 dark:bg-neutral-800 border border-slate-200/80 dark:border-neutral-700/80">
                                                    <p className="text-[9px] font-bold opacity-50 uppercase tracking-widest text-slate-500 dark:text-slate-400">Father's Name</p>
                                                    <p className="text-xs font-black text-slate-900 dark:text-white mt-0.5">{selectedMember.fatherName}</p>
                                                </div>
                                            )}
                                            <div className="p-3 rounded-xl bg-slate-50 dark:bg-neutral-800 border border-slate-200/80 dark:border-neutral-700/80">
                                                <p className="text-[9px] font-bold opacity-50 uppercase tracking-widest text-slate-500 dark:text-slate-400">Plan Duration</p>
                                                <p className="text-xs font-black text-brand-600 dark:text-brand-400 mt-0.5">{activationData.duration} Month(s)</p>
                                            </div>
                                            <div className="p-3 rounded-xl bg-slate-50 dark:bg-neutral-800 border border-slate-200/80 dark:border-neutral-700/80">
                                                <p className="text-[9px] font-bold opacity-50 uppercase tracking-widest text-slate-500 dark:text-slate-400">Total Fee</p>
                                                <p className="text-xs font-mono font-black text-emerald-600 dark:text-emerald-400 mt-0.5">₹{activationData.totalValue}</p>
                                            </div>
                                            <div className="p-3 rounded-xl bg-slate-50 dark:bg-neutral-800 border border-slate-200/80 dark:border-neutral-700/80">
                                                <p className="text-[9px] font-bold opacity-50 uppercase tracking-widest text-slate-500 dark:text-slate-400">Payment Mode</p>
                                                <p className="text-xs font-black uppercase text-slate-900 dark:text-white mt-0.5">{activationData.paymentMode}</p>
                                            </div>
                                        </div>
                                    </div>
                                </div>

                                {/* Section 2: Seat Allocation Clearance */}
                                <div className="p-5 rounded-2xl bg-slate-50 dark:bg-neutral-900/60 border border-slate-200 dark:border-neutral-800 space-y-4">
                                    <h5 className="text-[10px] font-black uppercase tracking-widest text-slate-500 flex items-center gap-2">
                                        <Layers className="w-4 h-4 text-emerald-500" /> 2. Seat Node Allocation Clearance
                                    </h5>
                                    <div className="p-4 rounded-xl bg-white dark:bg-neutral-800 border border-emerald-500/30 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                                        <div className="flex items-center gap-3.5">
                                            <div className="w-12 h-12 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center font-black text-lg border border-emerald-500/20">
                                                {activationData.seatId ? (seats.find(s => s.id === activationData.seatId)?.seatNumber || 'R') : 'R'}
                                            </div>
                                            <div>
                                                <p className="text-xs font-black uppercase tracking-tight text-slate-900 dark:text-white">
                                                    {activationData.seatId ? `Seat #${seats.find(s => s.id === activationData.seatId)?.seatNumber}` : 'Roaming Node (No Fixed Desk)'}
                                                </p>
                                                <p className="text-[10px] text-slate-500 dark:text-slate-400">
                                                    {activationData.seatId ? `Zone: ${seats.find(s => s.id === activationData.seatId)?.cabinId || 'General Area'}` : 'Open Flex Roaming Access'}
                                                </p>
                                            </div>
                                        </div>
                                        <span className="px-3 py-1.5 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400 text-[10px] font-black uppercase tracking-wider flex items-center gap-1.5">
                                            <CheckCircle className="w-3.5 h-3.5" /> 100% Conflict Free Clearance
                                        </span>
                                    </div>
                                </div>

                                {/* Section 3: Plan Span & Timeline */}
                                <div className="p-5 rounded-2xl bg-slate-50 dark:bg-neutral-900/60 border border-slate-200 dark:border-neutral-800 space-y-4">
                                    <h5 className="text-[10px] font-black uppercase tracking-widest text-slate-500 flex items-center gap-2">
                                        <Calendar className="w-4 h-4 text-indigo-500" /> 3. Plan Validity & Dates
                                    </h5>
                                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                        <div className="p-3 rounded-xl bg-white dark:bg-neutral-800 border border-slate-200/80 dark:border-neutral-700/80">
                                            <p className="text-[9px] font-bold opacity-50 uppercase tracking-widest">Commence Date</p>
                                            <p className="text-xs font-black text-slate-900 dark:text-white mt-0.5">{formatDayDateMonthYear(activationData.startDate)}</p>
                                        </div>
                                        <div className="p-3 rounded-xl bg-white dark:bg-neutral-800 border border-slate-200/80 dark:border-neutral-700/80">
                                            <p className="text-[9px] font-bold opacity-50 uppercase tracking-widest">Subscribed Duration</p>
                                            <p className="text-xs font-black text-brand-600 dark:text-brand-400 mt-0.5">{activationData.duration} Month(s)</p>
                                        </div>
                                        <div className="p-3 rounded-xl bg-white dark:bg-neutral-800 border border-rose-500/30">
                                            <p className="text-[9px] font-bold text-rose-500 uppercase tracking-widest">Termination Date</p>
                                            <p className="text-xs font-black text-rose-600 dark:text-rose-400 mt-0.5">{formatDayDateMonthYear(activationData.endDate)}</p>
                                        </div>
                                    </div>
                                    {previousPlan?.endDate && (() => {
                                        const diff = getDayDifferenceFromToday(previousPlan.endDate);
                                        if (!diff) return null;
                                        return (
                                            <div className={`p-2.5 rounded-xl border flex items-center justify-between text-xs ${
                                                diff.status === 'EXPIRED'
                                                    ? 'bg-rose-500/15 border-rose-500/30 text-rose-950 dark:text-rose-200'
                                                    : diff.status === 'TODAY'
                                                        ? 'bg-amber-500/15 border-amber-500/30 text-amber-950 dark:text-amber-200'
                                                        : 'bg-emerald-500/15 border-emerald-500/30 text-emerald-950 dark:text-emerald-200'
                                            }`}>
                                                <span className="font-bold text-[11px] flex items-center gap-1.5">
                                                    <span>{diff.status === 'EXPIRED' ? '⚠️' : diff.status === 'TODAY' ? '⏰' : '✅'}</span>
                                                    <span>पिछली समाप्ति: {formatDayDateMonthYear(previousPlan.endDate)}</span>
                                                </span>
                                                <span className="font-black px-2 py-0.5 rounded text-[10px] bg-black/10 dark:bg-white/10">
                                                    {diff.labelHindi}
                                                </span>
                                            </div>
                                        );
                                    })()}
                                </div>

                                {/* Section 4: Itemized Financial Breakdown */}
                                <div className="p-5 rounded-2xl bg-slate-50 dark:bg-neutral-900/60 border border-slate-200 dark:border-neutral-800 space-y-4">
                                    <div className="flex items-center justify-between">
                                        <h5 className="text-[10px] font-black uppercase tracking-widest text-slate-500 flex items-center gap-2">
                                            <CreditCard className="w-4 h-4 text-amber-500" /> 4. Itemized Financial Ledger Breakdown
                                        </h5>
                                        {activationData.hasInstallments && (
                                            <span className="px-2.5 py-1 rounded-full bg-amber-500/15 border border-amber-500/30 text-amber-950 dark:text-amber-200 text-[9.5px] font-black uppercase tracking-wider flex items-center gap-1">
                                                <Coins className="w-3 h-3 text-amber-500" />
                                                किश्त सुविधा सक्रिय (Installments Plan)
                                            </span>
                                        )}
                                    </div>
                                    <div className="p-4 rounded-xl bg-white dark:bg-neutral-800 border border-slate-200/80 dark:border-neutral-700/80 space-y-2.5 text-xs">
                                        <div className="flex justify-between items-center text-slate-600 dark:text-slate-400">
                                            <span>
                                                Base Class Rate ({activationData.duration} Mo.)
                                                {activationData.isCustomMode && (
                                                    <span className="ml-1.5 px-1.5 py-0.5 rounded text-[9px] font-black bg-amber-500/20 text-amber-950 dark:text-amber-300">
                                                        CUSTOM OVERRIDE
                                                    </span>
                                                )}
                                            </span>
                                            <span className="font-mono font-bold text-slate-900 dark:text-white">₹{baseVal}</span>
                                        </div>
                                        {facilities.locker && (
                                            <div className="flex justify-between items-center text-amber-600 dark:text-amber-400">
                                                <span>🔐 Elective Security Locker</span>
                                                <span className="font-mono font-bold">+₹{lockerVal}</span>
                                            </div>
                                        )}
                                        {facilities.cabinPriority && (
                                            <div className="flex justify-between items-center text-amber-600 dark:text-amber-400">
                                                <span>⭐ Premium Cabin Desk Priority</span>
                                                <span className="font-mono font-bold">+₹{cabinVal}</span>
                                            </div>
                                        )}
                                        <div className="flex justify-between items-center pt-2.5 border-t border-slate-100 dark:border-neutral-700 font-black text-sm text-slate-900 dark:text-white">
                                            <span>Total Package / Course Fee (कुल शुल्क):</span>
                                            <span className="font-mono text-base font-black">₹{activationData.totalValue}</span>
                                        </div>

                                        {/* Dedicated Installment Breakdown Box */}
                                        {activationData.hasInstallments && (
                                            <div className="mt-3 pt-3 border-t border-dashed border-amber-500/30 space-y-2">
                                                <div className="p-3 rounded-xl bg-amber-500/5 dark:bg-amber-500/10 border border-amber-500/20 space-y-2">
                                                    <div className="flex justify-between items-center">
                                                        <span className="text-emerald-600 dark:text-emerald-400 font-black flex items-center gap-1.5">
                                                            <CheckCircle2 className="w-3.5 h-3.5" /> 1st Installment Deposit (अभी जमा राशि):
                                                        </span>
                                                        <span className="font-mono font-black text-emerald-600 dark:text-emerald-400 text-sm">
                                                            ₹{activationData.cashPart + activationData.onlinePart}
                                                        </span>
                                                    </div>
                                                    <div className="flex justify-between items-center text-[10.5px] text-slate-500 dark:text-slate-400 pl-5">
                                                        <span>Payment Split:</span>
                                                        <span className="font-mono font-bold">
                                                            Cash: ₹{activationData.cashPart} | Online/UPI: ₹{activationData.onlinePart}
                                                        </span>
                                                    </div>
                                                    <div className="flex justify-between items-center pt-1.5 border-t border-amber-500/20">
                                                        <span className="text-rose-600 dark:text-rose-400 font-black flex items-center gap-1.5">
                                                            <AlertCircle className="w-3.5 h-3.5" /> Remaining Due (शेष बकाया राशि):
                                                        </span>
                                                        <span className="font-mono font-black text-rose-600 dark:text-rose-400 text-sm">
                                                            ₹{Math.max(0, activationData.totalValue - (activationData.cashPart + activationData.onlinePart))}
                                                        </span>
                                                    </div>
                                                    <div className="flex justify-between items-center text-[10.5px] text-slate-600 dark:text-slate-400 pl-5">
                                                        <span>Next Due Date (अगली किश्त देय तिथि):</span>
                                                        <span className="font-bold text-amber-600 dark:text-amber-400">
                                                            {activationData.installmentDueDate ? formatDayDateMonthYear(activationData.installmentDueDate) : 'Not specified'}
                                                        </span>
                                                    </div>
                                                    {activationData.installmentNotes && (
                                                        <div className="text-[10px] text-slate-500 dark:text-slate-400 italic pl-5 pt-1">
                                                            "Notes / Promise: {activationData.installmentNotes}"
                                                        </div>
                                                    )}
                                                </div>
                                            </div>
                                        )}
                                    </div>
                                </div>

                                {/* Section 5: Receipt Book & Parameters */}
                                <div className="p-5 rounded-2xl bg-slate-50 dark:bg-neutral-900/60 border border-slate-200 dark:border-neutral-800 space-y-4">
                                    <h5 className="text-[10px] font-black uppercase tracking-widest text-slate-500 flex items-center gap-2">
                                        <FileText className="w-4 h-4 text-brand-500" /> 5. Assigned Receipt Book & Settlement
                                    </h5>
                                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                                        <div className="p-3 rounded-xl bg-white dark:bg-neutral-800 border border-slate-200/80 dark:border-neutral-700/80">
                                            <p className="text-[9px] font-bold opacity-50 uppercase tracking-widest">Receipt Book</p>
                                            <p className="text-xs font-black text-slate-900 dark:text-white mt-0.5 truncate">{selectedBook?.name || 'Open Ledger Book'}</p>
                                        </div>
                                        <div className="p-3 rounded-xl bg-white dark:bg-neutral-800 border border-slate-200/80 dark:border-neutral-700/80">
                                            <p className="text-[9px] font-bold opacity-50 uppercase tracking-widest">Serial Number</p>
                                            <p className="text-xs font-mono font-black text-emerald-600 dark:text-emerald-400 mt-0.5">#{activationData.receiptSerial}</p>
                                        </div>
                                        <div className="p-3 rounded-xl bg-white dark:bg-neutral-800 border border-slate-200/80 dark:border-neutral-700/80">
                                            <p className="text-[9px] font-bold opacity-50 uppercase tracking-widest">Payment Mode</p>
                                            <p className="text-xs font-black text-amber-600 dark:text-amber-400 mt-0.5 uppercase">{activationData.paymentMode}</p>
                                        </div>
                                        <div className="p-3 rounded-xl bg-white dark:bg-neutral-800 border border-slate-200/80 dark:border-neutral-700/80">
                                            <p className="text-[9px] font-bold opacity-50 uppercase tracking-widest">Settlement Paid</p>
                                            <p className="text-xs font-mono font-black text-emerald-600 dark:text-emerald-400 mt-0.5">
                                                ₹{activationData.cashPart + activationData.onlinePart}
                                            </p>
                                        </div>
                                    </div>
                                </div>

                                {/* Guaranteed Amenities */}
                                <div className="p-4 rounded-2xl bg-white dark:bg-neutral-800 border border-slate-200/80 dark:border-neutral-700/80 flex flex-wrap items-center gap-2">
                                    <span className="text-[9px] font-black uppercase tracking-widest text-slate-400 mr-1">Facility Passes:</span>
                                    <span className="px-2.5 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400 text-[9px] font-bold uppercase">✓ 500Mbps WiFi</span>
                                    <span className="px-2.5 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400 text-[9px] font-bold uppercase">✓ AC Room Access</span>
                                    {facilities.locker && <span className="px-2.5 py-1 rounded-full bg-amber-500/10 border border-amber-500/20 text-amber-600 dark:text-amber-400 text-[9px] font-bold uppercase">✓ Locker Assigned</span>}
                                    {facilities.cabinPriority && <span className="px-2.5 py-1 rounded-full bg-amber-500/10 border border-amber-500/20 text-amber-600 dark:text-amber-400 text-[9px] font-bold uppercase">✓ Cabin Desk Priority</span>}
                                </div>

                                {/* WIZARD MODE: Dedicated Review & Confirm Action Bar */}
                                {formLayoutMode === 'WIZARD' && (
                                    <div className="pt-4 border-t border-slate-200 dark:border-neutral-800 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4 bg-white dark:bg-neutral-900 p-5 rounded-2xl shadow-sm border border-slate-200/80 dark:border-neutral-800">
                                        <button
                                            type="button"
                                            onClick={() => setWizardStep(4)}
                                            className="px-5 py-3 rounded-2xl border border-slate-300 dark:border-neutral-700 hover:bg-slate-100 dark:hover:bg-neutral-800 text-slate-700 dark:text-slate-300 text-xs font-black uppercase tracking-wider flex items-center justify-center gap-2 transition-all cursor-pointer"
                                        >
                                            <ArrowLeft className="w-4 h-4" />
                                            <span>Back to Step 4 (Payment)</span>
                                        </button>
                                        <Button
                                            theme={theme}
                                            onClick={handleExecuteSync}
                                            disabled={isSubmitting}
                                            className="flex-1 sm:flex-initial px-8 py-4 rounded-2xl font-black text-xs uppercase tracking-wider shadow-xl bg-gradient-to-r from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 !text-slate-950 border-none transition-all hover:scale-[1.02] active:scale-95 flex items-center justify-center gap-2.5 cursor-pointer disabled:opacity-50"
                                        >
                                            {isSubmitting ? (
                                                <Loader2 className="w-5 h-5 animate-spin text-slate-950" />
                                            ) : (
                                                <ShieldCheck className="w-5 h-5 text-slate-950" />
                                            )}
                                            <span>{isSubmitting ? 'पुष्टि की जा रही है... (Saving Registry)' : 'Confirm & Update Registry (पुष्टि करें)'}</span>
                                        </Button>
                                    </div>
                                )}
                            </div>
                        )}
                    </div>
                    {(isDiamondMode || isCompactMode) && (
                    <div className="w-full pt-2">
                        <div className={`p-3.5 sm:p-5 rounded-2xl border shadow-xl flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4 relative overflow-hidden ${
                            isDiamondMode
                                ? `bg-gradient-to-r from-slate-950 via-[#0a2240] to-slate-950 text-white border-cyan-400/45 ${diamondShineEnabled ? 'diamond-shine-active' : ''}`
                                : 'bg-slate-950 text-white border-slate-800'
                        }`}>
                            <div className="relative z-10 flex flex-wrap items-center gap-4 sm:gap-6">
                                <div>
                                    <p className="text-[9px] font-black uppercase tracking-widest text-cyan-300/80">Total Payable</p>
                                    <p className="text-2xl sm:text-3xl font-black font-mono tabular-nums leading-none mt-0.5">
                                        ₹{activationData.totalValue}
                                    </p>
                                </div>
                                <div className="h-8 w-px bg-white/15 hidden sm:block" />
                                <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
                                    <Badge status={activationData.membershipClass} />
                                    <span className="px-2.5 py-1 rounded-lg bg-white/10 border border-white/15 font-mono">
                                        {activationData.duration}M • {activationData.paymentMode}
                                    </span>
                                    <span className="px-2.5 py-1 rounded-lg bg-rose-500/20 text-rose-200 border border-rose-400/30 font-mono">
                                        End: {new Date(activationData.endDate).toLocaleDateString('en-IN')}
                                    </span>
                                    {activationData.hasInstallments && (
                                        <span className="px-2.5 py-1 rounded-lg bg-amber-500/20 text-amber-200 border border-amber-400/35 font-mono font-black">
                                            जमा: ₹{activationData.cashPart + activationData.onlinePart} • बाकी: ₹{Math.max(0, activationData.totalValue - (activationData.cashPart + activationData.onlinePart))}
                                        </span>
                                    )}
                                </div>
                            </div>

                            <div className="relative z-10 flex items-center gap-2.5 shrink-0">
                                {currentStep === 'PLAN_CONFIG' ? (
                                    <Button 
                                        theme={theme} 
                                        onClick={handleReviewDossier} 
                                        className="w-full md:w-auto px-6 py-3.5 rounded-xl bg-gradient-to-r from-cyan-400 via-sky-400 to-teal-400 hover:brightness-110 !text-slate-950 border-none text-xs font-black tracking-wider uppercase shadow-lg active:scale-95 cursor-pointer flex items-center justify-center gap-2 transition-all"
                                    >
                                        <span>Review & Save (समीक्षा करें)</span>
                                        <ChevronRight className="w-4 h-4" />
                                    </Button>
                                ) : (
                                    <div className="flex items-center gap-2 w-full md:w-auto">
                                        <button 
                                            type="button"
                                            onClick={() => setCurrentStep('PLAN_CONFIG')} 
                                            className="px-4 py-3 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-black uppercase tracking-wider cursor-pointer"
                                        >
                                            ✏️ Edit Details
                                        </button>
                                        <Button 
                                            theme={theme} 
                                            onClick={handleExecuteSync} 
                                            disabled={isSubmitting} 
                                            className="flex-1 md:flex-initial px-6 py-3.5 rounded-xl font-black text-xs uppercase tracking-wider shadow-xl bg-gradient-to-r from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 !text-slate-950 border-none transition-all active:scale-95 flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                                        >
                                            {isSubmitting ? <Loader2 className="w-4 h-4 animate-spin text-slate-950" /> : <ShieldCheck className="w-4 h-4 text-slate-950" />}
                                            <span>{isSubmitting ? 'Saving...' : 'Confirm & Save Registry'}</span>
                                        </Button>
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>
                    )}
                    {formLayoutMode === 'CLASSIC' && (
                    <div className="lg:col-span-4 space-y-5">
                        <div className="sticky top-20 space-y-5 animate-in fade-in duration-350">
                            <Card theme={theme} className="p-5 rounded-2xl bg-slate-950 text-white shadow-xl border-none">
                                <div className="space-y-6">
                                    <div className="text-center space-y-1.5">
                                        <p className="text-[9px] font-black uppercase tracking-[0.4em] text-white/30">Registry Value</p>
                                        <p className="text-4xl font-black tracking-tighter leading-none">₹{activationData.totalValue}</p>
                                        <div className="flex flex-col gap-0.5 mt-1">
                                            <Badge status={activationData.membershipClass} />
                                            <span className="text-[8px] font-black text-brand-500 uppercase tracking-[0.2em]">{activationData.duration} Month(s) Horizon</span>
                                        </div>
                                    </div>

                                    {/* Installment Summary Pills if Active */}
                                    {activationData.hasInstallments && (
                                        <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/20 space-y-2 text-xs">
                                            <div className="flex items-center justify-between text-emerald-400 font-black">
                                                <span className="text-[10px] uppercase">Deposit Paid (जमा):</span>
                                                <span className="font-mono text-sm">₹{activationData.cashPart + activationData.onlinePart}</span>
                                            </div>
                                            <div className="flex items-center justify-between text-rose-400 font-black">
                                                <span className="text-[10px] uppercase">Balance Due (बकाया):</span>
                                                <span className="font-mono text-sm">₹{Math.max(0, activationData.totalValue - (activationData.cashPart + activationData.onlinePart))}</span>
                                            </div>
                                            {activationData.installmentDueDate && (
                                                <div className="flex items-center justify-between text-amber-300 text-[10px] font-bold pt-1 border-t border-amber-500/20">
                                                    <span>Due Date:</span>
                                                    <span>{formatDayDateMonthYear(activationData.installmentDueDate)}</span>
                                                </div>
                                            )}
                                        </div>
                                    )}

                                    {/* UPI QR CODE DISPLAY BLOCK */}
                                    {showQR && (
                                        <div className="p-4 rounded-xl bg-white/5 border border-white/10 flex flex-col items-center gap-3 animate-in zoom-in-95 duration-500">
                                            <p className="text-[8px] font-black uppercase tracking-[0.3em] text-emerald-400">Scan to Authorize</p>
                                            <div className="bg-white p-2 rounded-xl shadow-xl border-2 border-emerald-500/20">
                                                <OfflineQrImg 
                                                    value={upiLink}
                                                    size={140}
                                                    margin={1}
                                                    alt="UPI QR" 
                                                    className="w-28 h-28 object-contain"
                                                />
                                            </div>
                                            <div className="text-center">
                                                <p className="text-lg font-black text-emerald-400">₹{activationData.onlinePart}</p>
                                                <p className="text-[7.5px] font-bold opacity-40 uppercase tracking-widest mt-0.5">{appSettings.owner_upi_id}</p>
                                            </div>
                                        </div>
                                    )}

                                    <div className="space-y-4 pt-4 border-t border-white/5">
                                        <div className="flex justify-between items-center"><span className="text-[9px] font-black uppercase opacity-40">Payment Mode</span><span className="font-black text-xs uppercase text-brand-500">{activationData.paymentMode}</span></div>
                                        <div className="flex justify-between items-center"><span className="text-[9px] font-black uppercase text-red-500">Terminates</span><span className="font-black text-xs text-red-500">{new Date(activationData.endDate).toLocaleDateString()}</span></div>
                                    </div>
                                    
                                    {/* ACTION BUTTON AREA - PERFECT POSITION ALIGNMENT */}
                                    {currentStep === 'PLAN_CONFIG' ? (
                                        <Button 
                                            theme={theme} 
                                            onClick={handleReviewDossier} 
                                            className="w-full py-4 rounded-2xl bg-brand-600 hover:bg-brand-700 text-white border-none text-xs font-black tracking-wider uppercase shadow-xl active:scale-95 cursor-pointer flex items-center justify-center gap-2 transition-all"
                                        >
                                            <span>Review Dossier (समीक्षा करें)</span>
                                            <ChevronRight className="w-4 h-4" />
                                        </Button>
                                    ) : (
                                        <div className="space-y-2.5 animate-in fade-in duration-200">
                                            <Button 
                                                theme={theme} 
                                                onClick={handleExecuteSync} 
                                                disabled={isSubmitting} 
                                                className="w-full py-4 rounded-2xl font-black text-xs uppercase tracking-wider shadow-xl bg-gradient-to-r from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 !text-slate-950 border-none transition-all hover:scale-[1.02] active:scale-95 flex items-center justify-center gap-2.5 cursor-pointer disabled:opacity-50"
                                            >
                                                {isSubmitting ? (
                                                    <Loader2 className="w-5 h-5 animate-spin text-slate-950" />
                                                ) : (
                                                    <ShieldCheck className="w-5 h-5 text-slate-950" />
                                                )}
                                                <span>{isSubmitting ? 'पुष्टि की जा रही है... (Saving Registry)' : 'Confirm & Update Registry'}</span>
                                            </Button>
                                            <button 
                                                type="button"
                                                onClick={() => setCurrentStep('PLAN_CONFIG')} 
                                                className="w-full py-2 text-[11px] font-black uppercase tracking-wider text-amber-400 hover:text-amber-300 hover:underline transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                                            >
                                                <ArrowLeft className="w-3.5 h-3.5" /> Back to Edit Configurations
                                            </button>
                                        </div>
                                    )}
                                </div>
                            </Card>
                            {(offerInfo && offerInfo.trim() !== "") && (
                                <div className="p-4 rounded-xl bg-amber-500/5 border border-amber-500/10 flex items-start gap-3.5">
                                    <Info className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
                                    <div><p className="text-[9px] font-black uppercase text-amber-600 mb-0.5">Tiered Offer Pulse</p><p className="text-[10px] font-bold uppercase leading-relaxed text-slate-500">{offerInfo}</p></div>
                                </div>
                            )}
                        </div>
                    </div>
                    )}
                </div>
            </Card>
            {renderQuickRenewModal()}

            {/* PHOTO UPLOAD & UPDATE MODAL */}
            {isPhotoModalOpen && selectedMember && (
                <div className="fixed inset-0 bg-black/80 backdrop-blur-md z-[120] flex items-center justify-center p-3 sm:p-4 animate-in fade-in duration-200">
                    <div className={`w-full max-w-lg rounded-3xl shadow-2xl border overflow-hidden flex flex-col max-h-[92vh] ${
                        isRoyal ? 'bg-[#051129] border-[#D4AF37]/40 text-slate-100' :
                        isLuxury ? 'bg-neutral-900 border-neutral-800 text-neutral-100' :
                        isDark ? 'bg-neutral-900 border-neutral-800 text-white' :
                        'bg-white border-slate-200 text-slate-900'
                    }`}>
                        {/* Modal Header */}
                        <div className="p-4 sm:p-5 border-b border-slate-200 dark:border-neutral-800 flex items-center justify-between bg-slate-50 dark:bg-neutral-850">
                            <div className="flex items-center gap-2.5">
                                <div className="w-9 h-9 rounded-xl bg-brand-500/10 text-brand-600 dark:text-brand-400 flex items-center justify-center font-bold">
                                    <Camera className="w-5 h-5" />
                                </div>
                                <div>
                                    <h3 className="text-sm font-black uppercase tracking-wider">
                                        {selectedMember.photoUrl ? 'छात्र की फोटो बदलें (Update Photo)' : 'छात्र की फोटो अपलोड करें (Upload Photo)'}
                                    </h3>
                                    <p className="text-[10px] text-slate-500 dark:text-slate-400 font-semibold">
                                        {selectedMember.name} • {selectedMember.phone}
                                    </p>
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={() => setIsPhotoModalOpen(false)}
                                className="p-2 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-neutral-800 transition-colors cursor-pointer"
                            >
                                <X className="w-5 h-5" />
                            </button>
                        </div>

                        {/* Modal Body */}
                        <div className="p-4 sm:p-5 overflow-y-auto space-y-4">
                            {photoSaveFeedback && (
                                <div className={`p-3 rounded-xl text-xs font-bold flex items-center gap-2 animate-in fade-in ${
                                    photoSaveFeedback.startsWith('✅') 
                                        ? 'bg-emerald-500/15 border border-emerald-500/30 text-emerald-800 dark:text-emerald-300' 
                                        : 'bg-rose-500/15 border border-rose-500/30 text-rose-800 dark:text-rose-300'
                                }`}>
                                    <span>{photoSaveFeedback}</span>
                                </div>
                            )}

                            <StudentPhotoUploadBox
                                currentPhotoUrl={selectedMember.photoUrl}
                                studentName={selectedMember.name}
                                studentPhone={selectedMember.phone}
                                userId={selectedMember.id}
                                drivePhotoId={selectedMember.drivePhotoId}
                                drivePhotoUrl={selectedMember.drivePhotoUrl}
                                onPhotoChanged={async (url, driveId, dUrl) => {
                                    await handleUpdateMemberPhoto(url, driveId, dUrl);
                                }}
                                theme={theme}
                                compact={false}
                                label="PASSPORT PHOTO CAMERA & GALLERY / कैमरा व गैलरी से फोटो चुनें"
                            />

                            {isSavingPhoto && (
                                <div className="flex items-center justify-center gap-2 py-2 text-xs font-bold text-brand-600 dark:text-brand-400">
                                    <Loader2 className="w-4 h-4 animate-spin" />
                                    <span>फोटो सेव हो रही है...</span>
                                </div>
                            )}
                        </div>

                        {/* Modal Footer */}
                        <div className="p-3.5 sm:p-4 border-t border-slate-200 dark:border-neutral-800 flex items-center justify-between bg-slate-50 dark:bg-neutral-850">
                            <span className="text-[10px] text-slate-500 dark:text-slate-400 font-medium">
                                फोटो तुरंत एक्टिवेशन फॉर्म व आईडी कार्ड में सेव हो जाएगी
                            </span>
                            <button
                                type="button"
                                onClick={() => setIsPhotoModalOpen(false)}
                                className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white dark:bg-neutral-800 dark:hover:bg-neutral-700 text-xs font-black uppercase tracking-wider transition-all cursor-pointer shadow-xs"
                            >
                                पूर्ण (Done)
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
  }

  if (currentStep === 'SYNC_COMPLETE') {
    const member = selectedMember || (lastCreatedBooking ? users.find(u => u.id === lastCreatedBooking.userId) : null) || users[0];
    
    const memberHistory = member ? bookings
      .filter(b => b.userId === member.id)
      .sort((a, b) => new Date(b.timestamp || b.startDate).getTime() - new Date(a.timestamp || a.startDate).getTime()) : [];
    
    const latestBooking = memberHistory[0] || lastCreatedBooking;
    const previousBooking = memberHistory[1];
    const assignedSeat = seats.find(s => s.id === (latestBooking?.seatId || activationData.seatId));
    const activeReceiptBook = openBooks.find(b => b.id === (latestBooking?.receiptBookId || activationData.receiptBookId)) || openBooks[0];

    if (!member) {
        return (
            <div className="w-full max-w-lg mx-auto py-6 sm:py-12 px-3 text-center animate-in fade-in">
                <Card theme={theme} className="p-6 sm:p-8 rounded-2xl shadow-xl space-y-4">
                    <CheckCircle className="w-12 h-12 text-emerald-500 mx-auto" />
                    <h3 className="text-lg font-black uppercase text-slate-900 dark:text-white">Registry Synchronized</h3>
                    <p className="text-xs text-slate-500">The membership entry has been successfully recorded.</p>
                    <Button 
                        theme={theme} 
                        onClick={handleReturnToDirectory} 
                        className="w-full py-3 rounded-xl bg-brand-600 text-white font-black text-xs uppercase cursor-pointer"
                    >
                        Return to Member Directory
                    </Button>
                </Card>
            </div>
        );
    }

    return (
        <div className="w-full max-w-4xl mx-auto py-3 sm:py-8 animate-in fade-in duration-300 px-2 sm:px-4 space-y-4 sm:space-y-6">
            <Card theme={theme} className="p-4 sm:p-8 space-y-5 sm:space-y-7 rounded-2xl sm:rounded-3xl shadow-xl border border-emerald-500/20 bg-white dark:bg-neutral-900">
                {/* Header Banner */}
                <div className="text-center space-y-2 sm:space-y-3 pb-4 sm:pb-6 border-b border-slate-100 dark:border-neutral-800">
                    <div className="w-12 h-12 sm:w-16 sm:h-16 rounded-2xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 mx-auto flex items-center justify-center border border-emerald-500/20 shadow-md">
                        <CheckCircle className="w-7 h-7 sm:w-9 sm:h-9" />
                    </div>
                    <div className="space-y-0.5 sm:space-y-1">
                        <h3 className="text-xl sm:text-2xl md:text-3xl font-black uppercase tracking-tight text-slate-900 dark:text-white">
                            Membership Activated & Live
                        </h3>
                        <p className="text-[11px] sm:text-xs font-bold text-emerald-600 dark:text-emerald-400 uppercase tracking-wider">
                            Identity {member.name} is now LIVE in the registry
                        </p>
                    </div>
                </div>

                {/* LIVE BACKGROUND CLOUD SYNC STATUS BADGE */}
                {bgSyncStatus === 'SYNCING' && (
                    <div className="p-3 sm:p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-between gap-3 text-amber-500 text-xs font-bold animate-pulse">
                        <div className="flex items-center gap-2.5">
                            <Loader2 className="w-4 h-4 animate-spin shrink-0 text-amber-500" />
                            <span>ऑनलाइन शीट में अपलोड बैकग्राउंड में जारी है... (Background upload in progress)</span>
                        </div>
                        <span className="text-[9.5px] px-2.5 py-1 rounded-full bg-amber-500/20 uppercase font-black tracking-wider shrink-0">
                            Cloud Syncing...
                        </span>
                    </div>
                )}

                {bgSyncStatus === 'SUCCESS' && (
                    <div className="p-3 sm:p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-between gap-3 text-emerald-600 dark:text-emerald-400 text-xs font-bold animate-in fade-in">
                        <div className="flex items-center gap-2.5">
                            <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                            <span>ऑनलाइन शीट में 100% सुरक्षित अपलोड पूरा हो गया (Online Sheet Live & Updated)</span>
                        </div>
                        <span className="text-[9.5px] px-2.5 py-1 rounded-full bg-emerald-500/20 uppercase font-black tracking-wider shrink-0">
                            ✓ Online Live
                        </span>
                    </div>
                )}

                {bgSyncStatus === 'ERROR' && (
                    <div className="p-3 sm:p-3.5 rounded-2xl bg-rose-500/10 border border-rose-500/30 flex items-center justify-between gap-3 text-rose-500 text-xs font-bold">
                        <div className="flex items-center gap-2.5">
                            <AlertCircle className="w-4 h-4 text-rose-500 shrink-0" />
                            <span>{bgSyncMessage || 'कतार में सुरक्षित (Retrying upload in background)'}</span>
                        </div>
                        <span className="text-[9.5px] px-2.5 py-1 rounded-full bg-rose-500/20 uppercase font-black tracking-wider shrink-0">
                            Offline Queue
                        </span>
                    </div>
                )}

                {/* PROMINENT INSTANT NEXT MEMBER ENTRY ACTION BAR */}
                <div className="p-3.5 sm:p-4 rounded-2xl bg-gradient-to-r from-emerald-500/10 via-teal-500/10 to-emerald-500/10 border border-emerald-500/30 flex flex-col sm:flex-row items-center justify-between gap-3 shadow-xs">
                    <div className="flex items-center gap-3 text-left w-full sm:w-auto">
                        <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white flex items-center justify-center font-black text-base shrink-0 shadow-md">
                            ⚡
                        </div>
                        <div>
                            <p className="text-xs sm:text-sm font-black text-slate-900 dark:text-white uppercase tracking-tight">
                                अगले सदस्य की एंट्री तुरंत करें (Next Member Entry)
                            </p>
                            <p className="text-[10px] sm:text-[11px] text-slate-500 dark:text-slate-400 font-bold">
                                पुराना डेटा ऑनलाइन शीट में स्वतः सेव हो रहा है, बिना रुके अगले सदस्य को जोड़ें
                            </p>
                        </div>
                    </div>
                    <Button 
                        theme={theme} 
                        onClick={handleReturnToDirectory} 
                        className="w-full sm:w-auto px-6 py-3 rounded-xl sm:rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs uppercase tracking-wider shadow-lg hover:scale-105 active:scale-95 transition-all flex items-center justify-center gap-2 cursor-pointer shrink-0"
                    >
                        <UserPlus className="w-4 h-4" />
                        <span>Next Member Entry ➔</span>
                    </Button>
                </div>

                {/* Main Information Panels */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6 text-left">
                    {/* Left: Active Record & Node Summary */}
                    <div className="p-3.5 sm:p-5 rounded-2xl bg-slate-50 dark:bg-neutral-950/50 border border-slate-200/80 dark:border-neutral-800 space-y-3.5 sm:space-y-4">
                        <h4 className="text-[9.5px] sm:text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                            <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0" /> Active Membership Record
                        </h4>

                        {/* Member Identity Card */}
                        <div className="p-3 sm:p-3.5 rounded-xl bg-white dark:bg-neutral-900 border border-slate-200/80 dark:border-neutral-700 flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2.5 min-w-0">
                                <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-brand-600 text-white flex items-center justify-center font-black text-base shrink-0">
                                    {member.name.charAt(0)}
                                </div>
                                <div className="min-w-0 truncate">
                                    <p className="text-xs sm:text-sm font-black uppercase text-slate-900 dark:text-white truncate">{member.name}</p>
                                    <p className="text-[10px] font-mono text-slate-500 truncate">ID: {member.phone} • PIN: {member.pin || '1234'}</p>
                                </div>
                            </div>
                            <div className="shrink-0">
                                <Badge status={activationData.membershipClass} />
                            </div>
                        </div>

                        {/* Seat Assignment Card */}
                        <div className="p-3 sm:p-3.5 rounded-xl bg-white dark:bg-neutral-900 border border-emerald-500/30 flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2.5 min-w-0">
                                <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center font-black text-sm sm:text-base border border-emerald-500/20 shrink-0">
                                    {assignedSeat ? assignedSeat.seatNumber : 'R'}
                                </div>
                                <div className="min-w-0 truncate">
                                    <p className="text-xs font-black uppercase text-slate-900 dark:text-white truncate">
                                        {assignedSeat ? `Seat #${assignedSeat.seatNumber} (${assignedSeat.cabinId || 'General'})` : 'Roaming Seat'}
                                    </p>
                                    <p className="text-[9.5px] sm:text-[10px] font-bold text-slate-500 truncate">
                                        {new Date(latestBooking?.startDate || activationData.startDate).toLocaleDateString('en-IN')} - {new Date(latestBooking?.endDate || activationData.endDate).toLocaleDateString('en-IN')}
                                    </p>
                                </div>
                            </div>
                            <span className="px-2 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400 text-[8.5px] sm:text-[9px] font-black uppercase shrink-0">
                                🟢 ACTIVE
                            </span>
                        </div>

                        {/* Financial Ledger Record */}
                        <div className="p-3 rounded-xl bg-white dark:bg-neutral-900 border border-slate-200/80 dark:border-neutral-700 grid grid-cols-2 gap-2 text-xs">
                            <div>
                                <p className="text-[8px] sm:text-[8.5px] font-bold uppercase opacity-50 tracking-wider">Receipt No.</p>
                                <p className="font-mono font-black text-emerald-600 dark:text-emerald-400 truncate">#{latestBooking?.receiptNo || activationData.receiptSerial}</p>
                            </div>
                            <div>
                                <p className="text-[8px] sm:text-[8.5px] font-bold uppercase opacity-50 tracking-wider">Settled Amount</p>
                                <p className="font-mono font-black text-slate-900 dark:text-white truncate">₹{latestBooking?.amount || activationData.totalValue} ({latestBooking?.paymentMode || activationData.paymentMode})</p>
                            </div>
                        </div>

                        {previousBooking && (
                            <div className="p-2.5 rounded-xl bg-slate-100/60 dark:bg-neutral-800/40 border border-dashed border-slate-200 dark:border-neutral-700 flex items-center justify-between opacity-70">
                                <div className="flex items-center gap-2 min-w-0">
                                    <History className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                    <p className="text-[9.5px] sm:text-[10px] font-bold text-slate-600 dark:text-slate-400 truncate">
                                        Prev: Seat #{seats.find(s => s.id === previousBooking.seatId)?.seatNumber || 'R'}
                                    </p>
                                </div>
                                <span className="text-[8px] font-black uppercase text-slate-400 shrink-0">History</span>
                            </div>
                        )}
                    </div>

                    {/* Right: Dispatch, Receipts & Actions */}
                    <div className="p-3.5 sm:p-5 rounded-2xl bg-slate-50 dark:bg-neutral-950/50 border border-slate-200/80 dark:border-neutral-800 space-y-3.5 sm:space-y-4 flex flex-col justify-between">
                        <div className="space-y-3">
                            <h4 className="text-[9.5px] sm:text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                                <Layers className="w-4 h-4 text-brand-500 shrink-0" /> Dispatch & Digital Assets
                            </h4>

                            <div className="space-y-2.5">
                                {/* WhatsApp Dispatch */}
                                <Button 
                                    theme={theme} 
                                    onClick={handleWhatsAppDispatch} 
                                    className="w-full py-3.5 rounded-xl sm:rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs uppercase tracking-wider shadow-md flex items-center justify-center gap-2 transition-all cursor-pointer"
                                >
                                    <MessageCircle className="w-4.5 h-4.5" />
                                    <span>Dispatch WhatsApp Receipt</span>
                                </Button>

                                {/* View & Download Options */}
                                <div className="grid grid-cols-2 gap-2 sm:gap-3">
                                    <Button 
                                        theme={theme} 
                                        onClick={() => setIsReceiptModalOpen(true)} 
                                        className="py-3 sm:py-3.5 rounded-xl sm:rounded-2xl bg-brand-600 hover:bg-brand-700 text-white font-black text-[10px] sm:text-[11px] uppercase tracking-wider shadow-md flex items-center justify-center gap-1.5 cursor-pointer"
                                    >
                                        <FileText className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                                        <span>View Receipt</span>
                                    </Button>
                                    <Button 
                                        theme={theme} 
                                        onClick={handleDownloadBoth} 
                                        disabled={isGenerating}
                                        className="py-3 sm:py-3.5 rounded-xl sm:rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white font-black text-[10px] sm:text-[11px] uppercase tracking-wider shadow-md disabled:opacity-50 flex items-center justify-center gap-1.5 cursor-pointer"
                                    >
                                        {isGenerating ? <Loader2 className="w-3.5 h-3.5 sm:w-4 sm:h-4 animate-spin" /> : <Download className="w-3.5 h-3.5 sm:w-4 sm:h-4" />}
                                        <span>Download Both</span>
                                    </Button>
                                </div>

                                {/* Download ID Card */}
                                <Button 
                                    theme={theme} 
                                    onClick={handleDownloadIdCard} 
                                    disabled={isGenerating}
                                    className="w-full py-2.5 sm:py-3 rounded-xl bg-slate-200 dark:bg-neutral-800 hover:bg-slate-300 dark:hover:bg-neutral-700 text-slate-800 dark:text-slate-200 font-bold text-[10px] sm:text-[11px] uppercase tracking-wider flex items-center justify-center gap-1.5 cursor-pointer"
                                >
                                    <IdCard className="w-3.5 h-3.5" />
                                    <span>Download Member ID Card</span>
                                </Button>
                            </div>
                        </div>

                        {/* Navigation Buttons */}
                        <div className="space-y-2 pt-3 border-t border-slate-200 dark:border-neutral-800">
                            <Button 
                                theme={theme} 
                                onClick={handleReturnToDirectory} 
                                className="w-full py-3 sm:py-3.5 rounded-xl sm:rounded-2xl bg-slate-900 hover:bg-black text-white font-black text-xs uppercase tracking-wider shadow-md cursor-pointer flex items-center justify-center gap-2"
                            >
                                <UserCheck className="w-4 h-4" />
                                <span>Activate Another Member</span>
                            </Button>
                            <button
                                type="button"
                                onClick={handleReturnToDirectory}
                                className="w-full py-1.5 text-[11px] font-bold text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200 uppercase tracking-wider transition-all"
                            >
                                Return to Member Directory
                            </button>
                        </div>
                    </div>
                </div>
            </Card>

            {/* Hidden areas for capturing */}
            <div className="fixed -left-[9999px] -top-[9999px] pointer-events-none opacity-0 overflow-hidden w-[800px] h-[600px] -z-50 select-none">
                {latestBooking && member && (
                    <ReceiptContent 
                        booking={latestBooking}
                        user={member}
                        users={users}
                        seats={seats}
                        appSettings={appSettings}
                        receiptStyle={getReceiptStyle(latestBooking)}
                        isExpired={latestBooking.status === 'EXPIRED'}
                        approver={users.find(u => u.id === latestBooking.approvedBy)?.name || 'Authorized Admin'}
                    />
                )}
                {member && (
                    <MemberIDCard 
                        user={member}
                        appSettings={appSettings}
                        theme={theme}
                        seat={seats.find(s => s.id === (latestBooking?.seatId || activationData.seatId))}
                        validUntil={latestBooking?.endDate || activationData.endDate}
                    />
                )}
            </div>

            {(latestBooking || lastCreatedBooking) && member && (
                <ReceiptModal 
                    isOpen={isReceiptModalOpen}
                    onClose={() => setIsReceiptModalOpen(false)}
                    booking={latestBooking || lastCreatedBooking!}
                    user={member}
                    users={users}
                    seats={seats}
                    appSettings={appSettings}
                    theme={theme}
                    isGenerating={isGenerating}
                    onDownloadJpg={handleDownloadJpg}
                    onDownloadBoth={handleDownloadBoth}
                    onDownloadIdCard={handleDownloadIdCard}
                />
            )}
        </div>
    );
  }
  return null;
};

export default MembershipActivationHub;