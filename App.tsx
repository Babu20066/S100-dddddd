
import React, { useState, useEffect, useMemo, useCallback, useRef, Suspense, startTransition } from 'react';
import { 
  LogOut, User as UserIcon, Armchair,
  Settings, MessageSquare, Clock, Menu, X, ChevronRight,
  Shield, Users, Layout, TrendingUp, UserCheck, FileText, Grid, RefreshCw, Loader2, UploadCloud, Cloud,
  IdCard, Activity, Sparkles, Home, Share2, Code, Cpu, Maximize2, Minimize2,
  QrCode, AlertCircle, Power, Sun, Moon, Palette, ShieldCheck, Zap, Calendar,
  Search, ShieldAlert, Receipt, ListTodo, ClipboardList, SlidersHorizontal, Lock, ArrowLeftRight, LayoutGrid,
  Command, UserPlus, Monitor, UserRound, History, Edit3, Pin, CheckCheck,
  Database, HardDrive, Check, CheckCircle2, ArrowLeft, Contrast, Eye, Sliders,
  Smartphone, Tablet, MessageCircle, Coins, Download, ArrowRight, CheckSquare, PhoneCall,
  Bell, BellRing, ArrowUp, Volume2, VolumeX, Flame
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { User, Seat, Booking, Role, ReceiptBook, AppSettings, Notification, Log, Broadcast, AdminConfig, SeatHistory } from './types';
import { MockDb } from './services/mockDb';
import { Button, AlertDialog, AppTheme, DialogType, BrandLogo, UniversalDashboardSkeleton } from './UI';
import { NavigationManager, useBackHandler } from './src/utils/navigationManager';
import { InstallGuideModal } from './src/components/InstallGuideModal';

import FrontPage from './FrontPage';
import LoginView from './LoginView';
import FloatingAdminMenu from './FloatingAdminMenu';
import AddMemberModal from './AddMemberModal';
import SciFiIntroScreen, { getSciFiIntroCache, SciFiIntroMode } from './src/components/SciFiIntroScreen';
import type { NavItemConfig } from './MenuCustomizerModal';
import { lazyWithRetry } from './src/utils/lazyWithRetry';

// Code-split auxiliary and secondary modules with resilient lazyWithRetry for instant startup and zero lag
const ReceiptBookDashboard = lazyWithRetry(() => import('./ReceiptBookDashboard'));
const IncomeDataView = lazyWithRetry(() => import('./IncomeDataView'));
const MemberDirectoryView = lazyWithRetry(() => import('./MemberDirectoryView'));
const MembershipEditDashboard = lazyWithRetry(() => import('./MembershipEditDashboard'));
const FeeInstallmentDashboard = lazyWithRetry(() => import('./FeeInstallmentDashboard'));
const WhatsAppDispatchDashboard = lazyWithRetry(() => import('./WhatsAppDispatchDashboard'));
const MemberEditView = lazyWithRetry(() => import('./MemberEditView'));
const CheckingMembers = lazyWithRetry(() => import('./CheckingMembers'));
const Seatchecking = lazyWithRetry(() => import('./Seatchecking'));
const SeatAvailability = lazyWithRetry(() => import('./SeatAvailability'));
const VacancyAuditReportDashboard = lazyWithRetry(() => import('./VacancyAuditReportDashboard'));
const ApprovalDashboard = lazyWithRetry(() => import('./ApprovalDashboard'));
const MembershipActivationHub = lazyWithRetry(() => import('./MembershipActivationHub'));
const SettingsView = lazyWithRetry(() => import('./SettingsView'));
const IdentityReceiptView = lazyWithRetry(() => import('./IdentityReceiptView'));
const AllMemberCardsView = lazyWithRetry(() => import('./AllMemberCardsView'));
const ExpiryViewTp = lazyWithRetry(() => import('./Expiryviewtp'));
const AllInOneDashboard = lazyWithRetry(() => import('./AllInOneDashboard'));
const BroadcastManager = lazyWithRetry(() => import('./src/components/BroadcastManager'));
const LayoutManager = lazyWithRetry(() => import('./LayoutManager'));
const SeatsIdView = lazyWithRetry(() => import('./SeatsIdView'));
const ReceiptDownload = lazyWithRetry(() => import('./ReceiptDownload'));
const SystemAuditLog = lazyWithRetry(() => import('./SystemAuditLog'));
const ControlApp = lazyWithRetry(() => import('./ControlApp'));
const GovernanceDashboard = lazyWithRetry(() => import('./GovernanceDashboard'));
const SeatSelectSection = lazyWithRetry(() => import('./SeatSelectSection'));
const MasterGovernancePanel = lazyWithRetry(() => import('./MasterGovernancePanel'));
const YourDetailsView = lazyWithRetry(() => import('./YourDetailsView'));
const AIChatWindow = lazyWithRetry(() => import('./AIChatWindow'));
const AdminOperationsView = lazyWithRetry(() => import('./AdminOperationsView'));
const MembershipExtensionView = lazyWithRetry(() => import('./MembershipExtensionView'));
const SeatHistoryDashboard = lazyWithRetry(() => import('./SeatHistoryDashboard'));
const FlexibleBookingSystem = lazyWithRetry(() => import('./FlexibleBookingSystem'));
const Messenger = lazyWithRetry(() => import('./src/components/Messenger'));
const BackupSyncHub = lazyWithRetry(() => import('./src/components/BackupSyncHub').then(m => ({ default: m.BackupSyncHub })));
const OnlineSyncDashboard = lazyWithRetry(() => import('./src/components/OnlineSyncDashboard').then(m => ({ default: m.OnlineSyncDashboard })));
const MenuCustomizerModal = lazyWithRetry(() => import('./MenuCustomizerModal'));
const StudentSeatPortal = lazyWithRetry(() => import('./StudentSeatPortal'));
const StudentRequestsApprovalDashboard = lazyWithRetry(() => import('./src/components/StudentRequestsApprovalDashboard').then(m => ({ default: m.StudentRequestsApprovalDashboard })));
const CustomizationMasterHub = lazyWithRetry(() => import('./src/components/CustomizationMasterHub'));
const AppPerformanceDashboard = lazyWithRetry(() => import('./src/components/AppPerformanceDashboard'));
const DailyTaskDashboard = lazyWithRetry(() => import('./src/components/DailyTaskDashboard').then(m => ({ default: m.DailyTaskDashboard })));
import { MiniSettingsMenu } from './src/components/MiniSettingsMenu';
import {
    DisplayPreferences,
    DEFAULT_DISPLAY_PREFERENCES,
    DISPLAY_PREFS_CHANGED_EVENT,
    loadDisplayPreferences,
    saveDisplayPreferences,
    applyDisplayPreferencesToDom
} from './src/utils/displayPreferences';
import { BottomNavigationBar } from './src/components/BottomNavigationBar';
import {
    BottomNavConfig,
    BOTTOM_NAV_CHANGED_EVENT,
    dispatchCloseBottomSheets,
    loadBottomNavConfig,
    isBottomNavVisibleForViewport
} from './src/utils/bottomNavConfig';
import { OfflineSyncBanner } from './src/components/OfflineSyncBanner';
import { initGlobalKeyboardAutoAdjust } from './src/utils/keyboardAutoAdjust';
import { HeaderSyncProgressButton } from './src/components/HeaderSyncProgressButton';
import { onlineSyncProgressEngine } from './src/services/onlineSyncProgressEngine';
import { 
  getTabGridConfig, 
  getSavedOptimizedViewMode, 
  saveOptimizedViewMode, 
  AutoPaddingMode,
  getSavedAutoPaddingMode,
  saveAutoPaddingMode,
  getAdaptivePaddingStyle,
  AUTO_PADDING_CHANGED_EVENT,
  TabGridConfig 
} from './src/utils/optimizedLayoutHelper';

import { NotificationService } from './services/notificationService';
import {
    computeStaffDailyTaskSummary,
    syncAndDispatchStaffTaskNotifications,
    registerBackgroundTaskSync,
    markTaskNotificationsSeen,
    TASK_NOTIFS_UPDATED_EVENT
} from './src/services/taskNotificationEngine';
import { AndroidBridge } from './services/AndroidBridge';
import { fpsOptimizer } from './src/utils/fpsOptimizer';
import { startDashboardBackgroundPreloader, preloadTab, preloadPriorityMenuTabs, saveAllTsxFilesOnInstall } from './src/utils/dashboardPreloader';
import { AdvancedWorkspaceHub } from './src/components/AdvancedWorkspaceHub';
import { CommandPaletteModal } from './src/components/CommandPaletteModal';
import StudentPhotoLightboxModal, { StudentPhotoLightboxData, openStudentPhotoLightbox } from './src/components/StudentPhotoLightboxModal';
import MemberPhotoPromptModal, { hasValidMemberPhoto } from './src/components/MemberPhotoPromptModal';
import { convertGoogleDriveUrlToDirect } from './src/utils/studentPhotoHelper';

export interface PaddingConfig {
    level: number;
    tag: string;
    name: string;
    nameHindi: string;
    desc: string;
    mainPadStyle: string;
    mainPadClass: string;
    headerPadClass: string;
}

const PADDING_CONFIGS: PaddingConfig[] = [
    {
        level: 0,
        tag: 'RATIO_20_9',
        name: '20:9 Mobile Screen Standard',
        nameHindi: '20:9 स्मार्टफोन आस्पेक्ट (ऊंचाई 20 : चौड़ाई 9)',
        desc: 'आधुनिक स्मार्टफोन के लिए 20:9 आस्पेक्ट रेशियो व थंब-रीच पैडिंग',
        mainPadStyle: '10px',
        mainPadClass: 'pad-20-9-standard',
        headerPadClass: 'px-3 sm:px-5 py-2.5 sm:py-3',
    },
    {
        level: 1,
        tag: 'ULTRA',
        name: 'Ultra Compact',
        nameHindi: 'अल्ट्रा कॉम्पैक्ट (2px)',
        desc: 'छोटी मोबाइल स्क्रीन के लिए अधिकतम स्पेस (Zero Waste)',
        mainPadStyle: '2px',
        mainPadClass: 'px-0.5 py-0.5 sm:px-1 sm:py-1 pb-14',
        headerPadClass: 'px-2.5 sm:px-4 py-2 sm:py-2.5',
    },
    {
        level: 2,
        tag: 'COMPACT',
        name: 'Compact',
        nameHindi: 'कॉम्पैक्ट (4px)',
        desc: 'टाइट पैडिंग - अधिक डेटा व फॉर्म फील्ड्स स्क्रीन पर दिखेंगे',
        mainPadStyle: '5px',
        mainPadClass: 'p-0.5 xs:p-1 sm:p-2 pb-16',
        headerPadClass: 'px-3 sm:px-5 py-2.5 sm:py-3',
    },
    {
        level: 3,
        tag: 'NORMAL',
        name: 'Balanced Normal',
        nameHindi: 'संतुलित (सामान्य)',
        desc: 'डिफ़ॉल्ट स्टैंडर्ड पैडिंग',
        mainPadStyle: '10px',
        mainPadClass: 'p-1 xs:p-2 sm:p-3 md:p-4 pb-16',
        headerPadClass: 'px-3.5 sm:px-6 lg:px-8 py-3 sm:py-3.5',
    },
    {
        level: 4,
        tag: 'COMFY',
        name: 'Comfortable',
        nameHindi: 'आरामदायक (16px)',
        desc: 'बड़ी स्क्रीन व आसान फिंगर-टच के लिए खुला लेआउट',
        mainPadStyle: '18px',
        mainPadClass: 'p-2 xs:p-3 sm:p-5 md:p-6 pb-16',
        headerPadClass: 'px-4 sm:px-7 lg:px-9 py-3.5 sm:py-4',
    },
    {
        level: 5,
        tag: 'WIDE',
        name: 'Spacious Wide',
        nameHindi: 'खुला / बड़ा (24px)',
        desc: 'अधिकतम मार्जिन व बड़ी स्क्रीन के लिए',
        mainPadStyle: '26px',
        mainPadClass: 'p-3 xs:p-5 sm:p-7 md:p-8 pb-16',
        headerPadClass: 'px-5 sm:px-8 lg:px-10 py-4 sm:py-4.5',
    },
];

const LiveISTClockCapsule: React.FC = React.memo(() => {
    const [clock, setClock] = useState(() => new Date());
    useEffect(() => {
        const timer = setInterval(() => setClock(new Date()), 30000);
        return () => clearInterval(timer);
    }, []);

    const liveISTTime = clock.toLocaleTimeString('en-IN', {
        timeZone: 'Asia/Kolkata',
        hour: '2-digit',
        minute: '2-digit',
        hour12: true
    });

    const liveISTDate = clock.toLocaleDateString('en-IN', {
        timeZone: 'Asia/Kolkata',
        weekday: 'short',
        day: 'numeric',
        month: 'short'
    });

    return (
        <div className="hidden md:flex items-center gap-2 px-3 py-1.5 rounded-lg border bg-slate-100/90 dark:bg-white/5 border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-200 font-mono text-[11px] select-none shrink-0">
            <span className="font-semibold opacity-80">{liveISTDate}</span>
            <span className="opacity-30">·</span>
            <span className="font-bold text-teal-700 dark:text-teal-300 tabular-nums">{liveISTTime}</span>
        </div>
    );
});

const resolveRememberedUserFromStorage = (currentUsers: User[]): User | null => {
    if (typeof window === 'undefined') return null;
    try {
        const rememberFlag = localStorage.getItem('SUPER100_REMEMBER_LOGIN');
        const storedUserId = localStorage.getItem('SUPER100_USER_ID');
        const storedAuthPin = localStorage.getItem('SUPER100_AUTH_PIN');
        if (!storedUserId || !storedAuthPin || rememberFlag === 'false') {
            return null;
        }
        const storedPhone = (localStorage.getItem('SUPER100_USER_PHONE') || '').replace(/\D/g, '').slice(-10);

        // 1. Check in current loaded users list (by id or 10-digit phone)
        const foundInList = currentUsers.find(u => 
            u.id === storedUserId || 
            (storedPhone.length === 10 && String(u.phone || '').replace(/\D/g, '').slice(-10) === storedPhone)
        );
        if (foundInList) {
            if (String(foundInList.status || 'ACTIVE').trim().toUpperCase() !== 'ACTIVE') return null;
            const dbPin = String(foundInList.pin ?? foundInList.password ?? '').trim();
            if (dbPin && dbPin !== String(storedAuthPin).trim()) {
                return null;
            }
            return foundInList;
        }

        // 2. Fallback to saved user snapshot while live Google Sheet data is still fetching in background
        const snapshotRaw = localStorage.getItem('SUPER100_USER_SNAPSHOT');
        if (snapshotRaw) {
            const parsed = JSON.parse(snapshotRaw) as User;
            if (parsed && parsed.id && String(parsed.status || 'ACTIVE').trim().toUpperCase() !== 'INACTIVE') {
                return parsed;
            }
        }

        // 3. Minimal fallback from stored fields while live Google Sheet data is still fetching
        const storedName = localStorage.getItem('SUPER100_USER_NAME');
        const storedRole = localStorage.getItem('SUPER100_USER_ROLE') as Role | null;
        if (storedName && storedRole) {
            return {
                id: storedUserId,
                name: storedName,
                username: storedPhone || storedUserId,
                phone: storedPhone,
                pin: storedAuthPin,
                password: storedAuthPin,
                role: storedRole,
                status: 'ACTIVE'
            };
        }
    } catch (e) {
        console.warn('Failed to resolve remembered user session:', e);
    }
    return null;
};

const App = () => {
    const [showSciFiIntro, setShowSciFiIntro] = useState<boolean>(() => {
        try {
            return getSciFiIntroCache().mode !== 'SKIP_ALWAYS';
        } catch {
            return true;
        }
    });
    const [introForceMode, setIntroForceMode] = useState<SciFiIntroMode | undefined>(undefined);
    const lastSavedUserSnapKeyRef = useRef<string>('');
    const [user, setUser] = useState<User | null>(() => resolveRememberedUserFromStorage(MockDb.getUsers()));
    const [view, setView] = useState<'FRONT' | 'LOGIN' | 'APP'>(() => {
        const initialUser = resolveRememberedUserFromStorage(MockDb.getUsers());
        return initialUser ? 'APP' : 'LOGIN';
    });
    const [theme, setTheme] = useState<AppTheme>(() => {
        try {
            const stored = localStorage.getItem('s100_app_theme');
            return (stored as AppTheme) || 'ROYAL';
        } catch {
            return 'ROYAL';
        }
    });

    useEffect(() => {
        try {
            localStorage.setItem('s100_app_theme', theme);
        } catch (err) {}

        const root = document.documentElement;
        const isDarkTheme = theme === 'DARK' || theme === 'LUXURY' || theme === 'ROYAL';

        if (isDarkTheme) {
            root.classList.add('dark');
            root.classList.remove('light');
        } else {
            root.classList.remove('dark');
            root.classList.add('light');
        }

        root.classList.remove('theme-royal', 'theme-luxury', 'theme-dark', 'theme-light', 'theme-standard');
        root.classList.add(`theme-${theme.toLowerCase()}`);
        root.style.colorScheme = isDarkTheme ? 'dark' : 'light';
    }, [theme]);
    const [activeTab, setActiveTab] = useState<string>(() => {
        try {
            const savedTab = localStorage.getItem('s100_saved_active_tab_v1');
            if (savedTab && typeof savedTab === 'string') return savedTab;
        } catch {}
        return 'DASHBOARD';
    });
    const [tabHistory, setTabHistory] = useState<string[]>([]);
    const [backToastMessage, setBackToastMessage] = useState<string | null>(null);

    // Enforce strict Role.USER navigation guard so students can never land on staff-only tabs via cached storage
    useEffect(() => {
        if (!user) return;
        const memberAllowedTabs = new Set([
            'DASHBOARD',
            'STUDENT_SEAT_PORTAL',
            'AVAILABILITY',
            'MY_PROFILE',
            'FLEXIBLE_BOOKING',
            'PERSONAL_ID',
            'MEMBERSHIP_EXTENSION',
            'RECEIPT_DOWNLOAD',
            'FEE_INSTALLMENTS',
            'MESSENGER',
            'APP_PERFORMANCE'
        ]);
        if (user.role === Role.USER && !memberAllowedTabs.has(activeTab)) {
            setActiveTab('DASHBOARD');
            return;
        }
        if (activeTab) {
            try {
                localStorage.setItem('s100_saved_active_tab_v1', activeTab);
            } catch {}
        }
    }, [activeTab, user]);

    const mainScrollContainerRef = React.useRef<HTMLElement | null>(null);
    const [showScrollTop, setShowScrollTop] = useState(false);

    useEffect(() => {
        const el = mainScrollContainerRef.current;
        if (!el) return;
        let lastShown = false;
        const onScroll = () => {
            const shouldShow = el.scrollTop > 420;
            if (shouldShow !== lastShown) {
                lastShown = shouldShow;
                setShowScrollTop(shouldShow);
            }
        };
        el.addEventListener('scroll', onScroll, { passive: true });
        return () => el.removeEventListener('scroll', onScroll);
    }, [user]);

    const handleScrollToTop = useCallback(() => {
        if (mainScrollContainerRef.current) {
            mainScrollContainerRef.current.scrollTo({ top: 0, behavior: 'smooth' });
        }
    }, []);

    const handleNavigateTab = useCallback((nextTab: string) => {
        if (nextTab === 'CIRCUIT_BABU') {
            if (user?.role !== Role.USER) {
                setIsAIChatOpen(true);
            }
            return;
        }
        preloadTab(nextTab);
        setActiveTab(currentTab => {
            if (currentTab !== nextTab) {
                setTabHistory(prev => {
                    if (prev[prev.length - 1] === currentTab) return prev;
                    return [...prev.slice(-15), currentTab];
                });
                NavigationManager.primeHistory();
            }
            return nextTab;
        });
        setMobileMenuOpen(false);
        // Always scroll the new page cleanly back to the top
        if (mainScrollContainerRef.current) {
            mainScrollContainerRef.current.scrollTo({ top: 0, behavior: 'auto' });
        }
        setShowScrollTop(false);
    }, [user?.role]);

    useEffect(() => {
        if (mainScrollContainerRef.current) {
            mainScrollContainerRef.current.scrollTop = 0;
        }
        setShowScrollTop(false);
    }, [activeTab]);

    const handleGoHome = useCallback(() => {
        setTabHistory([]);
        setActiveTab('DASHBOARD');
        setMobileMenuOpen(false);
        NavigationManager.primeHistory();
    }, []);

    const handleResetHomeNavigation = useCallback(() => {
        setTabHistory([]);
        setActiveTab('DASHBOARD');
        setMobileMenuOpen(false);
        setIsMiniMenuOpen(false);
        setIsAIChatOpen(false);
        setIsCommandPaletteOpen(false);
        setIsStaffNotifDrawerOpen(false);
        dispatchCloseBottomSheets('HOME_RESET');
        NavigationManager.resetAllBackHistory('Home · सभी Back Navigation Reset हो गए');
        if (mainScrollContainerRef.current) {
            mainScrollContainerRef.current.scrollTo({ top: 0, behavior: 'smooth' });
        }
        try {
            window.scrollTo({ top: 0, behavior: 'smooth' });
        } catch {}
        setShowScrollTop(false);
    }, []);

    // Global AI Chat & Direct Member Edit Event Listeners (Only Staff / Admin / Owner / Master)
    useEffect(() => {
        const handleOpenAi = () => {
            if (user?.role !== Role.USER) {
                setIsAIChatOpen(true);
            }
        };
        const handleOpenMemberEdit = (e: Event) => {
            if (user?.role === Role.USER) return;
            const targetUser = (e as CustomEvent<User>).detail;
            if (targetUser && targetUser.id) {
                setEditingMember(targetUser);
                setIsEditModalOpen(true);
            }
        };
        window.addEventListener('OPEN_AI_CHAT', handleOpenAi);
        window.addEventListener('OPEN_MEMBER_EDIT_MODAL', handleOpenMemberEdit);
        return () => {
            window.removeEventListener('OPEN_AI_CHAT', handleOpenAi);
            window.removeEventListener('OPEN_MEMBER_EDIT_MODAL', handleOpenMemberEdit);
        };
    }, [user?.role]);

    const [appName, setAppName] = useState('Super 100');
    const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

    useEffect(() => {
        if (mobileMenuOpen) {
            preloadPriorityMenuTabs();
        }
    }, [mobileMenuOpen]);

    const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
    const [isFullscreen, setIsFullscreen] = useState(false);
    const [isAIChatOpen, setIsAIChatOpen] = useState(false);
    const [isMiniMenuOpen, setIsMiniMenuOpen] = useState(false);
    const [isQuickDefragging, setIsQuickDefragging] = useState(false);
    const [isCommandPaletteOpen, setIsCommandPaletteOpen] = useState(false);

    // 20:9 Smartphone Pro Standard Viewport Mode (Height 20 : Width 9)
    const [is20_9Mode, setIs20_9Mode] = useState<boolean>(() => {
        try {
            const saved = localStorage.getItem('s100_viewport_20_9_mode');
            if (saved !== null) return saved === 'true';
        } catch {}
        return false; // Fluid responsive width adapts automatically to mobile & desktop screens
    });

    const handleToggle20_9Mode = useCallback(() => {
        setIs20_9Mode(prev => {
            const next = !prev;
            try {
                localStorage.setItem('s100_viewport_20_9_mode', String(next));
            } catch {}
            if (AndroidBridge.isAndroid()) {
                AndroidBridge.showToast(next ? '20:9 Smartphone Ratio: Active' : 'Fluid Responsive Ratio: Active');
            }
            return next;
        });
    }, []);

    const [autoPaddingMode, setAutoPaddingMode] = useState<AutoPaddingMode>(() => getSavedAutoPaddingMode());
    const [isStaffNotifDrawerOpen, setIsStaffNotifDrawerOpen] = useState(false);
    const [staffNotifTab, setStaffNotifTab] = useState<'UNSEEN' | 'ALL'>('UNSEEN');
    const [staffNotifKindFilter, setStaffNotifKindFilter] = useState<'ALL' | 'EXPIRY' | 'FINANCE' | 'APPROVAL' | 'TASK'>('ALL');
    const [staffNotifSearch, setStaffNotifSearch] = useState('');
    const [staffNotifUrgentOnly, setStaffNotifUrgentOnly] = useState(false);
    const [notifSoundEnabled, setNotifSoundEnabled] = useState<boolean>(() => {
        try { return localStorage.getItem('s100_notif_sound_v1') !== 'false'; } catch { return true; }
    });

    useEffect(() => {
        if (!isStaffNotifDrawerOpen) return;
        const onKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') setIsStaffNotifDrawerOpen(false);
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [isStaffNotifDrawerOpen]);

    useEffect(() => {
        const syncPad = () => setAutoPaddingMode(getSavedAutoPaddingMode());
        window.addEventListener(AUTO_PADDING_CHANGED_EVENT, syncPad);
        return () => {
            window.removeEventListener(AUTO_PADDING_CHANGED_EVENT, syncPad);
        };
    }, []);

    const handleAutoPaddingChange = useCallback((mode: AutoPaddingMode) => {
        setAutoPaddingMode(mode);
        saveAutoPaddingMode(mode);
        if (AndroidBridge.isAndroid()) {
            AndroidBridge.showToast(`Auto Padding: ${mode}`);
        }
    }, []);

    const currentPadding = PADDING_CONFIGS[0];

    // Prioritize active screen module immediately without blocking startup/intro paint
    useEffect(() => {
        if (activeTab) {
            preloadTab(activeTab);
        }
    }, []);

    useEffect(() => {
        if (activeTab) {
            preloadTab(activeTab);
        }
    }, [activeTab]);

    // Global Command Palette Shortcut (Cmd+K / Ctrl+K)
    useEffect(() => {
        const handleCmdK = (e: KeyboardEvent) => {
            if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
                e.preventDefault();
                setIsCommandPaletteOpen(prev => !prev);
            }
        };
        window.addEventListener('keydown', handleCmdK);
        return () => window.removeEventListener('keydown', handleCmdK);
    }, []);

    // Global Screen Viewport DP Width Mode ('FULL' | '400' | '500' | '600') - Persisted in Device Cache / LocalStorage
    const [screenDpWidth, setScreenDpWidth] = useState<'FULL' | '400' | '500' | '600'>(() => {
        try {
            const saved = localStorage.getItem('s100_screen_dp_width');
            if (saved === '400' || saved === '500' || saved === '600' || saved === 'FULL') return saved;
        } catch {}
        return 'FULL';
    });

    // Live Display Preferences (Text Style, Weight, Letter Spacing, Auto/Manual DPI Scale, Custom Max Width, Density, Contrast, Motion)
    const [displayPrefs, setDisplayPrefs] = useState<DisplayPreferences>(() => loadDisplayPreferences());
    const [bottomNavConfig, setBottomNavConfig] = useState<BottomNavConfig>(() => loadBottomNavConfig(user?.role));

    useEffect(() => {
        setBottomNavConfig(loadBottomNavConfig(user?.role));
    }, [user?.role]);

    useEffect(() => {
        const onBottomNavChanged = () => setBottomNavConfig(loadBottomNavConfig(user?.role));
        const onDisplayPrefsChanged = () => setDisplayPrefs(loadDisplayPreferences());
        window.addEventListener(BOTTOM_NAV_CHANGED_EVENT, onBottomNavChanged);
        window.addEventListener(DISPLAY_PREFS_CHANGED_EVENT, onDisplayPrefsChanged);
        return () => {
            window.removeEventListener(BOTTOM_NAV_CHANGED_EVENT, onBottomNavChanged);
            window.removeEventListener(DISPLAY_PREFS_CHANGED_EVENT, onDisplayPrefsChanged);
        };
    }, [user?.role]);

    // Global mobile keyboard auto-adjust: keeps whichever input is focused cleanly above the soft keyboard
    useEffect(() => {
        return initGlobalKeyboardAutoAdjust();
    }, []);

    const handleUpdateDisplayPrefs = useCallback((patch: Partial<DisplayPreferences>) => {
        setDisplayPrefs(prev => {
            const next = { ...prev, ...patch };
            saveDisplayPreferences(next);
            return next;
        });
    }, []);

    const handleResetDisplayPrefs = useCallback(() => {
        const next = { ...DEFAULT_DISPLAY_PREFERENCES };
        setDisplayPrefs(next);
        saveDisplayPreferences(next);
    }, []);

    const handleScreenDpChange = useCallback((dp: 'FULL' | '400' | '500' | '600') => {
        setScreenDpWidth(dp);
        try {
            localStorage.setItem('s100_screen_dp_width', dp);
            localStorage.setItem('SUPER100_SCREEN_DP', dp);
            sessionStorage.setItem('s100_screen_dp_width', dp);
        } catch {}

        if (AndroidBridge.isAndroid()) {
            AndroidBridge.showToast(dp === 'FULL' ? 'Screen View: Full Responsive (Cached)' : `Screen View: ${dp} DP Mode (Saved)`);
        }
    }, []);

    // Viewport window width tracking for accurate DP scaling on mobile (debounced to avoid layout thrashing)
    const [windowWidth, setWindowWidth] = useState<number>(() => typeof window !== 'undefined' ? window.innerWidth : 500);

    useEffect(() => {
        let resizeTimer: any = null;
        const handleResize = () => {
            if (typeof window === 'undefined') return;
            if (resizeTimer) clearTimeout(resizeTimer);
            resizeTimer = setTimeout(() => {
                setWindowWidth(window.innerWidth);
            }, 120);
        };
        window.addEventListener('resize', handleResize, { passive: true });
        return () => {
            if (resizeTimer) clearTimeout(resizeTimer);
            window.removeEventListener('resize', handleResize);
        };
    }, []);

    // Apply Auto/Manual DPI and display preferences whenever displayPrefs or viewport width changes
    useEffect(() => {
        applyDisplayPreferencesToDom(displayPrefs, windowWidth);
    }, [displayPrefs, windowWidth]);

    // Clean zero-lag responsive container configuration: auto-fits mobile with zero horizontal overflow, honors custom width / DP / 20:9
    const dpViewportConfig = useMemo(() => {
        if (is20_9Mode) {
            return {
                style: {
                    width: '100%',
                    maxWidth: 'min(100%, 440px)',
                    minWidth: 0,
                    overflowX: 'clip',
                    margin: '0 auto'
                } as React.CSSProperties,
                isScaled: false,
                scale: 1,
                targetDp: 430
            };
        }

        if (displayPrefs.customMaxWidthPx) {
            return {
                style: {
                    width: '100%',
                    maxWidth: `min(100%, ${displayPrefs.customMaxWidthPx}px)`,
                    minWidth: 0,
                    overflowX: 'clip',
                    margin: '0 auto'
                } as React.CSSProperties,
                isScaled: false,
                scale: 1,
                targetDp: displayPrefs.customMaxWidthPx
            };
        }

        if (screenDpWidth === 'FULL') {
            return {
                style: {
                    width: '100%',
                    maxWidth: '100%',
                    minWidth: 0,
                    overflowX: 'clip',
                    margin: '0 auto'
                } as React.CSSProperties,
                isScaled: false,
                scale: 1,
                targetDp: null
            };
        }

        const dpNum = parseInt(screenDpWidth, 10);
        return {
            style: {
                width: '100%',
                maxWidth: `min(100%, ${dpNum}px)`,
                minWidth: 0,
                overflowX: 'clip',
                margin: '0 auto'
            } as React.CSSProperties,
            isScaled: false,
            scale: 1,
            targetDp: dpNum
        };
    }, [screenDpWidth, windowWidth, is20_9Mode, displayPrefs.customMaxWidthPx]);

    // Optimized View Mode (Dynamic CSS Grid Layout with Auto Tab-Based Column Adjustment & Zero Clipping)
    const [isOptimizedView, setIsOptimizedView] = useState<boolean>(() => getSavedOptimizedViewMode());

    const handleToggleOptimizedView = useCallback(() => {
        setIsOptimizedView(prev => {
            const next = !prev;
            saveOptimizedViewMode(next);
            if (AndroidBridge.isAndroid()) {
                AndroidBridge.showToast(next ? 'Optimized Grid View: चालू (ON)' : 'Standard View: सक्रिय (OFF)');
            }
            return next;
        });
    }, []);

    const tabGridConfig = useMemo(() => {
        return getTabGridConfig(activeTab, screenDpWidth, windowWidth);
    }, [activeTab, screenDpWidth, windowWidth]);

    const isBottomNavVisibleNow = useMemo(() => {
        return isBottomNavVisibleForViewport(bottomNavConfig, windowWidth);
    }, [bottomNavConfig, windowWidth]);

    const adaptivePadding = useMemo(() => {
        return getAdaptivePaddingStyle(autoPaddingMode, windowWidth, activeTab, isBottomNavVisibleNow);
    }, [autoPaddingMode, windowWidth, activeTab, isBottomNavVisibleNow]);

    const handleCloseMiniMenu = useCallback(() => {
        setIsMiniMenuOpen(false);
    }, []);

    const handleOpenMenuCustomizer = useCallback(() => {
        setIsMenuCustomizerOpen(true);
    }, []);

    const handleSelectTab = useCallback((tab: string) => {
        handleNavigateTab(tab);
    }, [handleNavigateTab]);

    // Menu Customization (Order & Visibility) State
    const [isMenuCustomizerOpen, setIsMenuCustomizerOpen] = useState(false);
    const [customMenuOrder, setCustomMenuOrder] = useState<string[]>(() => {
        try {
            const stored = localStorage.getItem('s100_custom_menu_order');
            return stored ? JSON.parse(stored) : [];
        } catch {
            return [];
        }
    });
    const [hiddenMenuItemIds, setHiddenMenuItemIds] = useState<string[]>(() => {
        try {
            const stored = localStorage.getItem('s100_hidden_menu_items');
            return stored ? JSON.parse(stored) : [];
        } catch {
            return [];
        }
    });

    useEffect(() => {
        if (!user) return;
        try {
            const userOrderKey = 's100_custom_menu_order_' + user.id;
            const userHiddenKey = 's100_hidden_menu_items_' + user.id;
            const storedOrder = localStorage.getItem(userOrderKey) || localStorage.getItem('s100_custom_menu_order');
            const storedHidden = localStorage.getItem(userHiddenKey) || localStorage.getItem('s100_hidden_menu_items');
            if (storedOrder) setCustomMenuOrder(JSON.parse(storedOrder));
            if (storedHidden) setHiddenMenuItemIds(JSON.parse(storedHidden));
        } catch (e) {}
    }, [user?.id]);

    const handleSaveMenuCustomization = (orderIds: string[], hiddenIds: string[]) => {
        setCustomMenuOrder(orderIds);
        setHiddenMenuItemIds(hiddenIds);
        try {
            localStorage.setItem('s100_custom_menu_order', JSON.stringify(orderIds));
            localStorage.setItem('s100_hidden_menu_items', JSON.stringify(hiddenIds));
            if (user?.id) {
                localStorage.setItem('s100_custom_menu_order_' + user.id, JSON.stringify(orderIds));
                localStorage.setItem('s100_hidden_menu_items_' + user.id, JSON.stringify(hiddenIds));
            }
        } catch (e) {}
        if (AndroidBridge.isAndroid()) {
            AndroidBridge.showToast("Navigation menu layout updated!");
        }
    };

    const handleResetMenuCustomization = () => {
        setCustomMenuOrder([]);
        setHiddenMenuItemIds([]);
        try {
            localStorage.removeItem('s100_custom_menu_order');
            localStorage.removeItem('s100_hidden_menu_items');
            if (user?.id) {
                localStorage.removeItem('s100_custom_menu_order_' + user.id);
                localStorage.removeItem('s100_hidden_menu_items_' + user.id);
            }
        } catch (e) {}
        if (AndroidBridge.isAndroid()) {
            AndroidBridge.showToast("Navigation menu reset to defaults!");
        }
    };

    // Sidebar pin layout and search state
    const [pinnedItemIds, setPinnedItemIds] = useState<string[]>(() => {
        try {
            const stored = localStorage.getItem('s100_pinned_nav_items');
            return stored ? JSON.parse(stored) : [];
        } catch {
            return [];
        }
    });
    const [menuSearchQuery, setMenuSearchQuery] = useState('');

    const togglePin = (id: string, e?: React.MouseEvent) => {
        if (e) {
            e.preventDefault();
            e.stopPropagation();
        }
        setPinnedItemIds(prev => {
            const isPinned = prev.includes(id);
            const next = isPinned ? prev.filter(pId => pId !== id) : [...prev, id];
            try {
                localStorage.setItem('s100_pinned_nav_items', JSON.stringify(next));
            } catch (err) {}
            return next;
        });
    };
    
    // PWA Installation & Real-Time Installed Detection
    const checkIsInstalled = () => {
        if (typeof window === 'undefined') return false;
        const isStandalone = window.matchMedia('(display-mode: standalone)').matches;
        const isIosStandalone = (window.navigator as any).standalone === true;
        const isStoredInstalled = localStorage.getItem('SUPER100_PWA_INSTALLED') === 'true' || 
                                  localStorage.getItem('APP_INSTALLED_STATUS') === 'true';
        return Boolean(isStandalone || isIosStandalone || isStoredInstalled);
    };

    const [isAppInstalled, setIsAppInstalled] = useState<boolean>(() => checkIsInstalled());
    const [deferredPrompt, setDeferredPrompt] = useState<any>(null);
    const [canInstall, setCanInstall] = useState(false);
    const [showInstallGuideModal, setShowInstallGuideModal] = useState(false);

    // Global Student Photo Lightbox Modal
    const [globalLightboxData, setGlobalLightboxData] = useState<StudentPhotoLightboxData | null>(null);
    const [isGlobalLightboxOpen, setIsGlobalLightboxOpen] = useState(false);

    useEffect(() => {
        const handleOpenLightbox = (e: any) => {
            if (e.detail) {
                setGlobalLightboxData(e.detail);
                setIsGlobalLightboxOpen(true);
            }
        };
        window.addEventListener('OPEN_STUDENT_PHOTO_LIGHTBOX', handleOpenLightbox);
        return () => window.removeEventListener('OPEN_STUDENT_PHOTO_LIGHTBOX', handleOpenLightbox);
    }, []);

    useEffect(() => {
        // Double check standalone mode on mount
        if (checkIsInstalled()) {
            setIsAppInstalled(true);
        }

        const handleBeforeInstallPrompt = (e: any) => {
            e.preventDefault();
            setDeferredPrompt(e);
            setCanInstall(true);
            // If browser gives an install prompt and not running in standalone, allow showing install option
            const isStandalone = window.matchMedia('(display-mode: standalone)').matches || (window.navigator as any).standalone === true;
            if (!isStandalone) {
                const isStored = localStorage.getItem('SUPER100_PWA_INSTALLED') === 'true' || localStorage.getItem('APP_INSTALLED_STATUS') === 'true';
                if (!isStored) {
                    setIsAppInstalled(false);
                }
            }
        };

        const handleAppInstalled = () => {
            setCanInstall(false);
            setDeferredPrompt(null);
            setIsAppInstalled(true);
            try {
                localStorage.setItem('APP_INSTALLED_STATUS', 'true');
                localStorage.setItem('SUPER100_PWA_INSTALLED', 'true');
            } catch {}
            saveAllTsxFilesOnInstall().catch(() => {});
            if (AndroidBridge.isAndroid()) {
                AndroidBridge.showToast("Super 100 App Installed! Sabhi TSX Dashboards Save Ho Gaye!");
            }
        };

        const mql = window.matchMedia('(display-mode: standalone)');
        const handleMqlChange = (e: MediaQueryListEvent) => {
            if (e.matches) {
                setIsAppInstalled(true);
                try {
                    localStorage.setItem('APP_INSTALLED_STATUS', 'true');
                    localStorage.setItem('SUPER100_PWA_INSTALLED', 'true');
                } catch {}
                saveAllTsxFilesOnInstall().catch(() => {});
            }
        };

        window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
        window.addEventListener('appinstalled', handleAppInstalled);
        if (mql.addEventListener) {
            mql.addEventListener('change', handleMqlChange);
        } else if ((mql as any).addListener) {
            (mql as any).addListener(handleMqlChange);
        }

        return () => {
            window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
            window.removeEventListener('appinstalled', handleAppInstalled);
            if (mql.removeEventListener) {
                mql.removeEventListener('change', handleMqlChange);
            } else if ((mql as any).removeListener) {
                (mql as any).removeListener(handleMqlChange);
            }
        };
    }, []);

    // Post-intro & post-install zero-lag dashboard preloader:
    // Downloads all TSX dashboards once into local CacheStorage after install so internet data is only used for live details.
    useEffect(() => {
        if (showSciFiIntro) return;
        if (activeTab) {
            preloadTab(activeTab);
        }
        const timer = window.setTimeout(() => {
            if (isAppInstalled && typeof navigator !== 'undefined' && navigator.onLine) {
                try {
                    const vaultSaved = localStorage.getItem('SUPER100_ALL_TSX_SAVED_VAULT_V2');
                    if (!vaultSaved) {
                        saveAllTsxFilesOnInstall().catch(() => {});
                        return;
                    }
                } catch {}
            }
            startDashboardBackgroundPreloader(false);
        }, 1800);
        return () => window.clearTimeout(timer);
    }, [showSciFiIntro, isAppInstalled]);

    const handleInstall = async () => {
        saveAllTsxFilesOnInstall().catch(() => {});
        if (deferredPrompt) {
            try {
                deferredPrompt.prompt();
                const { outcome } = await deferredPrompt.userChoice;
                if (outcome === 'accepted') {
                    setCanInstall(false);
                    setDeferredPrompt(null);
                    setIsAppInstalled(true);
                    try {
                        localStorage.setItem('APP_INSTALLED_STATUS', 'true');
                        localStorage.setItem('SUPER100_PWA_INSTALLED', 'true');
                    } catch {}
                    if (AndroidBridge.isAndroid()) {
                        AndroidBridge.showToast("Super 100 App Installed! Sabhi TSX Dashboards Save Ho Gaye!");
                    }
                }
            } catch (err) {
                console.warn("Deferred install prompt error:", err);
                setShowInstallGuideModal(true);
            }
        } else {
            setShowInstallGuideModal(true);
        }
    };

    const handleMarkInstalled = () => {
        setIsAppInstalled(true);
        try {
            localStorage.setItem('APP_INSTALLED_STATUS', 'true');
            localStorage.setItem('SUPER100_PWA_INSTALLED', 'true');
        } catch {}
        saveAllTsxFilesOnInstall().catch(() => {});
        setShowInstallGuideModal(false);
        if (AndroidBridge.isAndroid()) {
            AndroidBridge.showToast("App status updated: Installed & All TSX Saved!");
        }
    };
    
    // NEW: Automatic activation & direct edit target states
    const [activationTargetMember, setActivationTargetMember] = useState<User | null>(null);
    const [membershipEditTargetMember, setMembershipEditTargetMember] = useState<User | null>(null);
    const [admissionTargetSeat, setAdmissionTargetSeat] = useState<Seat | null>(null);
    const [hubAutoScanner, setHubAutoScanner] = useState(false);

    const logoUrl = "/app-icon.png";

    const [dbStatus, setDbStatus] = useState(() => MockDb.hasSavedLocalSnapshot());
    const [isSyncing, setIsSyncing] = useState(false);
    const [isInitialLoad, setIsInitialLoad] = useState(() => !MockDb.hasSavedLocalSnapshot());
    const [syncQueueStatus, setSyncQueueStatus] = useState(() => ({
        pendingCount: MockDb.getPendingSyncCount(),
        isSyncing: MockDb.isSyncing()
    }));
    const [users, setUsers] = useState<User[]>(() => MockDb.getUsers());
    const [seats, setSeats] = useState<Seat[]>(() => MockDb.getSeats());
    const [bookings, setBookings] = useState<Booking[]>(() => MockDb.getBookings());
    const [notifications, setNotifications] = useState<Notification[]>(() => MockDb.getNotifications());
    const [receiptBooks, setReceiptBooks] = useState<ReceiptBook[]>(() => MockDb.getReceiptBooks());
    const [logs, setLogs] = useState<Log[]>(() => MockDb.getLogs());
    const [broadcasts, setBroadcasts] = useState<Broadcast[]>(() => MockDb.getBroadcasts());
    const [extensionRequests, setExtensionRequests] = useState<any[]>(() => MockDb.getExtensionRequests());
    const [flexibleBookings, setFlexibleBookings] = useState<any[]>(() => MockDb.getFlexibleBookings());
    const [adminConfigs, setAdminConfigs] = useState<AdminConfig[]>(() => MockDb.getAdminConfigs());
    const [pmSeatHistory, setPmSeatHistory] = useState<any[]>(() => MockDb.getPmSeatHistory());
    const [seatHistory, setSeatHistory] = useState<SeatHistory[]>(() => MockDb.getSeatHistory());
    const [appSettings, setAppSettings] = useState<AppSettings | null>(() => MockDb.getSettings());
    const [isEditModalOpen, setIsEditModalOpen] = useState(false);
    const [editingMember, setEditingMember] = useState<User | null>(null);
    const [isAddMemberOpen, setIsAddMemberOpen] = useState(false);
    const [isGlobalBroadcastOpen, setIsGlobalBroadcastOpen] = useState(false);
    
    const [dialogConfig, setDialogConfig] = useState<{ isOpen: boolean, type: DialogType, title: string, message: string, onConfirm?: () => void }>({
        isOpen: false, type: 'INFO', title: '', message: ''
    });

    // Check if any active user/booking has overdue fee installments
    const hasOverduePayments = useMemo(() => {
        const todayStr = new Date().toISOString().split('T')[0];
        return bookings.some(b => {
            if (b.status === 'CANCELLED') return false;
            const tot = Number(b.totalFeeAmount || b.amount || 0);
            const pd = Number(b.paidAmount !== undefined ? b.paidAmount : (b.amount || 0));
            const due = Number(b.dueAmount !== undefined ? b.dueAmount : Math.max(0, tot - pd));
            return due > 0 && Boolean(b.nextDueDate && b.nextDueDate < todayStr);
        });
    }, [bookings]);

    // Real-Time Daily Task Notification Badge & Background Mobile PWA Engine
    const [taskNotifRevision, setTaskNotifRevision] = useState(0);

    const dailyTaskSummary = useMemo(() => {
        return computeStaffDailyTaskSummary(user, users, bookings, seats);
    }, [user, users, bookings, seats, taskNotifRevision]);

    const dailyTaskBadgeCount = dailyTaskSummary.unseenCount;

    // Initialize Notifications & PWA Background Sync on Load
    useEffect(() => {
        const initNotifications = async () => {
            try {
                await NotificationService.requestPermission();
                await registerBackgroundTaskSync();
                if (AndroidBridge.isAndroid()) {
                    AndroidBridge.showToast("App Initialized in Android Environment");
                }
            } catch (err) {
                // Ignore permission rejections in iframe or restricted web views
            }
        };
        initNotifications();

        // Deep-link support when user taps a mobile PWA task notification (/?tab=DAILY_TASKS)
        try {
            const params = new URLSearchParams(window.location.search);
            const targetTab = params.get('tab');
            if (targetTab === 'DAILY_TASKS') {
                setActiveTab('DAILY_TASKS');
                window.history.replaceState({}, '', window.location.pathname);
            }
        } catch {}
    }, []);

    // Deep-link support for PWA Home Shortcuts (/?quickAction=ADD_MEMBER | MEMBERSHIP_HUB | IDENTITY_VERIFICATION)
    useEffect(() => {
        if (!user || user.role === Role.USER) return;
        try {
            const params = new URLSearchParams(window.location.search);
            const quickAction = params.get('quickAction');
            if (!quickAction) return;
            window.history.replaceState({}, '', window.location.pathname);

            if (quickAction === 'ADD_MEMBER') {
                setIsAddMemberOpen(true);
            } else if (quickAction !== 'OPEN_OVERLAY') {
                preloadTab(quickAction);
                setActiveTab(quickAction);
            }
        } catch {}
    }, [user?.id, user?.role]);

    // Sync task snapshot to SW IndexedDB & fire non-repeating mobile notifications when online
    useEffect(() => {
        if (!user || user.role === Role.USER) return;

        const runSync = (dispatchAlerts: boolean) => {
            syncAndDispatchStaffTaskNotifications({
                currentUser: user,
                users,
                bookings,
                seats,
                appName: appSettings?.app_name || 'Super 100',
                dispatchNativeAlerts: dispatchAlerts,
            }).catch(() => {});
        };

        // Debounce initial sync so startup/data hydration never stalls the main UI thread
        const initialSyncTimer = window.setTimeout(() => {
            runSync(true);
        }, 900);

        const bumpRevision = () => setTaskNotifRevision((v) => v + 1);
        const onOnline = () => {
            bumpRevision();
            runSync(true);
            registerBackgroundTaskSync().catch(() => {});
        };
        const onVisibility = () => {
            if (!document.hidden) {
                bumpRevision();
                runSync(true);
            }
        };
        const onSwMessage = (event: MessageEvent) => {
            const msg = event.data;
            if (!msg || typeof msg !== 'object') return;
            if (msg.type === 'SW_OPEN_DAILY_TASKS') {
                if (Array.isArray(msg.ids) && msg.ids.length > 0) {
                    markTaskNotificationsSeen(user.id, msg.ids);
                }
                setActiveTab('DAILY_TASKS');
                bumpRevision();
            } else if (msg.type === 'SW_NOTIF_MARKED_SEEN') {
                if (Array.isArray(msg.ids) && msg.ids.length > 0) {
                    markTaskNotificationsSeen(user.id, msg.ids);
                }
                bumpRevision();
            } else if (msg.type === 'SW_QUICK_OVERLAY_ACTION' && typeof msg.quickAction === 'string') {
                const action = msg.quickAction;
                if (action === 'ADD_MEMBER') {
                    setIsAddMemberOpen(true);
                } else if (action !== 'OPEN_OVERLAY') {
                    preloadTab(action);
                    setActiveTab(action);
                }
            }
        };

        window.addEventListener(TASK_NOTIFS_UPDATED_EVENT, bumpRevision);
        window.addEventListener('storage', bumpRevision);
        window.addEventListener('online', onOnline);
        document.addEventListener('visibilitychange', onVisibility);
        if ('serviceWorker' in navigator) {
            navigator.serviceWorker.addEventListener('message', onSwMessage);
        }

        // Periodic live foreground check every 60s for real-time updates
        const intervalId = window.setInterval(() => {
            if (!document.hidden) {
                bumpRevision();
                runSync(true);
            }
        }, 60000);

        return () => {
            window.clearTimeout(initialSyncTimer);
            window.removeEventListener(TASK_NOTIFS_UPDATED_EVENT, bumpRevision);
            window.removeEventListener('storage', bumpRevision);
            window.removeEventListener('online', onOnline);
            document.removeEventListener('visibilitychange', onVisibility);
            if ('serviceWorker' in navigator) {
                navigator.serviceWorker.removeEventListener('message', onSwMessage);
            }
            window.clearInterval(intervalId);
        };
    }, [user, users, bookings, seats, appSettings?.app_name]);

    // Session-only skip tracker for members who have not uploaded a photo yet (resets on login, logout, or photo removal)
    const [photoPromptSkippedForUserId, setPhotoPromptSkippedForUserId] = useState<string | null>(null);
    const prevMemberHasPhotoRef = useRef<boolean | null>(null);

    const handleLogout = useCallback(() => {
        localStorage.removeItem('SUPER100_USER_ID');
        localStorage.removeItem('SUPER100_AUTH_PIN');
        localStorage.removeItem('SUPER100_USER_NAME');
        localStorage.removeItem('SUPER100_USER_ROLE');
        localStorage.removeItem('SUPER100_USER_PHONE');
        localStorage.removeItem('SUPER100_USER_SNAPSHOT');
        setPhotoPromptSkippedForUserId(null);
        prevMemberHasPhotoRef.current = null;
        setUser(null);
        setView('LOGIN');
    }, []);

    // Check for persistent login with STRICT PIN verification against live database once loaded
    useEffect(() => {
        const rememberFlag = localStorage.getItem('SUPER100_REMEMBER_LOGIN');
        const storedUserId = localStorage.getItem('SUPER100_USER_ID');
        const storedAuthPin = localStorage.getItem('SUPER100_AUTH_PIN');
        const storedPhone = (localStorage.getItem('SUPER100_USER_PHONE') || '').replace(/\D/g, '').slice(-10);

        // If a user ID is stored but no auth PIN exists, purge stale auto-login credentials immediately
        if (storedUserId && !storedAuthPin) {
            console.warn('[AUTH] Purging stale session without auth PIN.');
            handleLogout();
            return;
        }

        if (!isInitialLoad && storedUserId && rememberFlag !== 'false' && users.length > 0) {
            const foundUser = users.find(u => 
                u.id === storedUserId || 
                (storedPhone.length === 10 && String(u.phone || '').replace(/\D/g, '').slice(-10) === storedPhone)
            );
            if (!foundUser) {
                // If live Google Sheet sync has completed and this stored user is no longer in USERS (deleted from another device),
                // immediately revoke local session & purge SUPER100_USER_SNAPSHOT so ghost sessions cannot survive.
                if (
                    MockDb.hasSyncedWithServerInSession() &&
                    !MockDb.hasPendingMutationForUser(storedUserId, storedPhone)
                ) {
                    console.warn('[AUTH] Auto-login revoked: Member no longer exists in live Google Sheet (deleted remotely).');
                    handleLogout();
                    setDialogConfig({
                        isOpen: true,
                        type: 'WARNING',
                        title: 'खाता हटाया गया (Account Removed)',
                        message: 'आपका रिकॉर्ड Google Sheet से हटा दिया गया है। सुरक्षा कारणों से यह सत्र और लोकल कैश समाप्त कर दिया गया है।'
                    });
                }
                return;
            }
            if (String(foundUser.status || 'ACTIVE').trim().toUpperCase() !== 'ACTIVE') {
                handleLogout();
                return;
            }

            const currentDbPin = String(foundUser.pin ?? foundUser.password ?? '').trim();
            const sessionPin = String(storedAuthPin || '').trim();

            // 🔒 Strict Multi-Device Security: If PIN in database does NOT match this device's stored session PIN,
            // immediately revoke access and prevent auto-login until user enters the new PIN.
            if (!sessionPin || (currentDbPin && sessionPin !== currentDbPin)) {
                console.warn(`[AUTH] Auto-login revoked: PIN was modified in database for user ${foundUser.name}. Clearing stale session.`);
                handleLogout();
                setDialogConfig({
                    isOpen: true,
                    type: 'WARNING',
                    title: 'सुरक्षा सूचना (Security Alert)',
                    message: 'आपका सुरक्षा पिन बदल दिया गया है। अन्य सभी डिवाइस से ऑटो-लॉगिन समाप्त कर दिया गया है। कृपया अपने नए पिन के साथ पुनः लॉगिन करें।'
                });
                return;
            }

            if (!user || user.id !== foundUser.id) {
                setUser(foundUser);
            }
            const nextSnapKey = `${foundUser.id}|${foundUser.name || ''}|${foundUser.role || ''}|${foundUser.phone || ''}|${foundUser.photoUrl || ''}|${foundUser.status || ''}`;
            if (lastSavedUserSnapKeyRef.current !== nextSnapKey) {
                lastSavedUserSnapKeyRef.current = nextSnapKey;
                try {
                    localStorage.setItem('SUPER100_REMEMBER_LOGIN', 'true');
                    localStorage.setItem('SUPER100_USER_ID', foundUser.id);
                    localStorage.setItem('SUPER100_USER_PHONE', foundUser.phone || '');
                    localStorage.setItem('SUPER100_USER_NAME', foundUser.name || '');
                    localStorage.setItem('SUPER100_USER_ROLE', foundUser.role || '');
                    localStorage.setItem('SUPER100_USER_SNAPSHOT', JSON.stringify(foundUser));
                } catch {}
            }
            if (view === 'LOGIN') {
                setView('APP');
            }
        }
    }, [isInitialLoad, dbStatus, users, user, view, handleLogout]);

    // 🔒 Real-time security watchdog: If PIN is changed on another device or by admin while this session is active,
    // immediately log out this device in real-time.
    useEffect(() => {
        if (!user || !users.length || isInitialLoad) return;
        const userPhoneClean = String(user.phone || '').replace(/\D/g, '').slice(-10);
        const currentUserInDb = users.find(u => 
            u.id === user.id || 
            (userPhoneClean.length === 10 && String(u.phone || '').replace(/\D/g, '').slice(-10) === userPhoneClean)
        );
        if (!currentUserInDb) {
            if (
                MockDb.hasSyncedWithServerInSession() &&
                !MockDb.hasPendingMutationForUser(user.id, userPhoneClean)
            ) {
                console.warn(`[AUTH] Active session revoked: Member ${user.name} was deleted remotely in Google Sheet.`);
                handleLogout();
                setDialogConfig({
                    isOpen: true,
                    type: 'WARNING',
                    title: 'खाता हटाया गया (Account Removed)',
                    message: 'आपका खाता किसी अन्य डिवाइस से डिलीट कर दिया गया है और Google Sheet अपडेट हो चुकी है। यह सत्र तुरंत समाप्त कर दिया गया है।'
                });
            }
            return;
        }

        if (String(currentUserInDb.status || 'ACTIVE').trim().toUpperCase() !== 'ACTIVE') {
            handleLogout();
            return;
        }

        const storedAuthPin = localStorage.getItem('SUPER100_AUTH_PIN');
        const currentDbPin = String(currentUserInDb.pin ?? currentUserInDb.password ?? '').trim();

        if (storedAuthPin && currentDbPin && storedAuthPin !== currentDbPin) {
            console.warn(`[AUTH] Active session revoked: PIN was changed remotely for ${user.name}`);
            handleLogout();
            setDialogConfig({
                isOpen: true,
                type: 'WARNING',
                title: 'सुरक्षा सूचना (PIN Changed)',
                message: 'आपका सुरक्षा पिन किसी अन्य डिवाइस से बदल दिया गया है। सुरक्षा कारणों से यह सत्र समाप्त कर दिया गया है। कृपया नए पिन से पुनः लॉगिन करें।'
            });
        }
    }, [users, user, isInitialLoad, handleLogout]);

    // Check Expiry when user and bookings are loaded
    useEffect(() => {
        if (!user || bookings.length === 0) return;
        const timer = window.setTimeout(() => {
            NotificationService.checkExpiryAndNotify(user, bookings);
        }, 2000);
        return () => window.clearTimeout(timer);
    }, [user?.id, bookings.length]);

    const handleLoginSuccess = (u: User, remember: boolean = true, enteredPin?: string) => { 
        const activePin = String(enteredPin ?? u.pin ?? u.password ?? '').trim();
        if (remember) {
            try {
                localStorage.setItem('SUPER100_REMEMBER_LOGIN', 'true');
                localStorage.setItem('SUPER100_USER_ID', u.id);
                localStorage.setItem('SUPER100_AUTH_PIN', activePin);
                localStorage.setItem('SUPER100_USER_NAME', u.name);
                localStorage.setItem('SUPER100_USER_ROLE', u.role);
                localStorage.setItem('SUPER100_USER_PHONE', u.phone || '');
                localStorage.setItem('SUPER100_USER_SNAPSHOT', JSON.stringify(u));
            } catch {}
        } else {
            try {
                localStorage.setItem('SUPER100_REMEMBER_LOGIN', 'false');
                localStorage.removeItem('SUPER100_USER_ID');
                localStorage.removeItem('SUPER100_AUTH_PIN');
                localStorage.removeItem('SUPER100_USER_NAME');
                localStorage.removeItem('SUPER100_USER_ROLE');
                localStorage.removeItem('SUPER100_USER_PHONE');
                localStorage.removeItem('SUPER100_USER_SNAPSHOT');
            } catch {}
        }
        setPhotoPromptSkippedForUserId(null);
        prevMemberHasPhotoRef.current = null;
        setUser(u); 
        setActiveTab('DASHBOARD');
        setView('APP'); 
    };

    const handleLogoutFromMini = useCallback(() => {
        setDialogConfig({ 
            isOpen: true, 
            type: 'CONFIRM', 
            title: 'Confirm Logout', 
            message: 'Are you sure you want to log out of Super 100?', 
            onConfirm: handleLogout 
        });
    }, [handleLogout]);

    const cycleTheme = useCallback((t?: AppTheme) => {
        if (t) { setTheme(t); return; }
        const themes: AppTheme[] = ['STANDARD', 'LIGHT', 'DARK', 'LUXURY', 'ROYAL'];
        const currentIdx = themes.indexOf(theme);
        const nextIdx = (currentIdx + 1) % themes.length;
        setTheme(themes[nextIdx]);
    }, [theme]);

    // Full Screen Persistence (Skip in standalone installed PWA mode to prevent layout freeze)
    useEffect(() => {
        const isStandalone = window.matchMedia('(display-mode: standalone)').matches || (window.navigator as any).standalone === true;
        if (isStandalone) return;
        const fsPref = localStorage.getItem('SUPER100_FS_PREF');
        if (fsPref === 'true') {
            const restoreFs = () => {
                if (!document.fullscreenElement) {
                    document.documentElement.requestFullscreen().catch(() => {});
                }
                document.removeEventListener('click', restoreFs);
                document.removeEventListener('touchstart', restoreFs);
            };
            document.addEventListener('click', restoreFs);
            document.addEventListener('touchstart', restoreFs);
            return () => {
                document.removeEventListener('click', restoreFs);
                document.removeEventListener('touchstart', restoreFs);
            };
        }
    }, []);

    const toggleFullscreen = useCallback(() => {
        if (!document.fullscreenElement) {
            document.documentElement.requestFullscreen().catch(e => console.error(e));
            localStorage.setItem('SUPER100_FS_PREF', 'true');
        } else {
            if (document.exitFullscreen) {
                document.exitFullscreen().catch(e => console.error(e));
            }
            localStorage.setItem('SUPER100_FS_PREF', 'false');
        }
    }, []);

    const handleShare = useCallback(async () => {
        const url = appSettings?.Sharelink || window.location.href;
        
        if (AndroidBridge.isAndroid()) {
            AndroidBridge.share(appName, 'Super 100 Matrix - Intelligent Seating System', url);
            return;
        }

        if (navigator.share) {
            try {
                await navigator.share({
                    title: appName,
                    text: 'Super 100 Matrix - Intelligent Seating System',
                    url: url
                });
            } catch (err) {}
        } else {
            setDialogConfig({
                isOpen: true, type: 'INFO', title: 'Share Hub',
                message: `Copy Link: ${url}`
            });
        }
    }, [appSettings?.Sharelink, appName]);

    // Back-press handlers for App-level elements (modals, drawers, and active states)
    useBackHandler(isGlobalLightboxOpen, () => setIsGlobalLightboxOpen(false), 55, 'globalLightbox');
    useBackHandler(dialogConfig.isOpen, () => setDialogConfig(prev => ({ ...prev, isOpen: false })), 50, 'dialog');
    useBackHandler(isCommandPaletteOpen, () => setIsCommandPaletteOpen(false), 48, 'commandPalette');
    useBackHandler(showInstallGuideModal, () => setShowInstallGuideModal(false), 45, 'installGuide');
    useBackHandler(isAddMemberOpen, () => setIsAddMemberOpen(false), 40, 'addMember');
    useBackHandler(isEditModalOpen, () => setIsEditModalOpen(false), 40, 'editMember');
    useBackHandler(isGlobalBroadcastOpen, () => setIsGlobalBroadcastOpen(false), 40, 'broadcast');
    useBackHandler(isMenuCustomizerOpen, () => setIsMenuCustomizerOpen(false), 35, 'menuCustomizer');
    useBackHandler(isAIChatOpen, () => setIsAIChatOpen(false), 30, 'aiChat');
    useBackHandler(isStaffNotifDrawerOpen, () => setIsStaffNotifDrawerOpen(false), 31, 'staffNotifDrawer');
    useBackHandler(isMiniMenuOpen, () => setIsMiniMenuOpen(false), 30, 'miniMenu');
    useBackHandler(mobileMenuOpen, () => setMobileMenuOpen(false), 25, 'mobileMenu');
    useBackHandler(!!activationTargetMember, () => setActivationTargetMember(null), 20, 'activationTarget');

    // Subscribe to exit prevention toasts (e.g. "Press BACK again to exit app")
    useEffect(() => {
        return NavigationManager.subscribeToast((msg) => {
            setBackToastMessage(msg);
            setTimeout(() => {
                setBackToastMessage(curr => (curr === msg ? null : curr));
            }, 2600);
        });
    }, []);

    // Set tab back handler to navigate back in history or return to root dashboard
    useEffect(() => {
        NavigationManager.setTabBackHandler(() => {
            if (tabHistory.length > 0) {
                const prevTab = tabHistory[tabHistory.length - 1];
                setTabHistory(prev => prev.slice(0, -1));
                setActiveTab(prevTab);
                return true;
            }
            if (view === 'APP' && activeTab !== 'DASHBOARD') {
                setActiveTab('DASHBOARD');
                return true;
            }
            if (view === 'LOGIN') {
                setView('FRONT');
                return true;
            }
            return false;
        });
    }, [tabHistory, activeTab, view]);

    useEffect(() => {
        const handleFsChange = () => setIsFullscreen(!!document.fullscreenElement);
        document.addEventListener('fullscreenchange', handleFsChange);
        return () => {
            document.removeEventListener('fullscreenchange', handleFsChange);
        };
    }, []);

    const userRef = useRef<User | null>(user);
    userRef.current = user;

    const silentRefreshData = useCallback(() => {
        const fetchedUsers = MockDb.getUsers();
        const fetchedSeats = MockDb.getSeats();
        const fetchedBookings = MockDb.getBookings();
        const fetchedNotifications = MockDb.getNotifications();
        const fetchedReceiptBooks = MockDb.getReceiptBooks();
        const fetchedLogs = MockDb.getLogs();
        const fetchedBroadcasts = MockDb.getBroadcasts();
        
        // Fetch Messenger Broadcasts from Global Room
        const chatRooms = MockDb.getChatRooms();
        const globalRoom = chatRooms.find(r => r.type === 'GLOBAL');
        let messengerBroadcasts: Broadcast[] = [];
        if (globalRoom) {
            const globalMessages = MockDb.getChatMessages(globalRoom.id);
            messengerBroadcasts = globalMessages
                .filter(m => m.isBroadcast)
                .map(m => ({
                    id: `msg-broadcast-${m.id}`,
                    title: 'Messenger Signal',
                    message: m.message,
                    type: 'ANNOUNCEMENT',
                    timestamp: m.timestamp,
                    targetRoles: [Role.USER, Role.ADMIN, Role.OWNER, Role.MASTER],
                    isPinned: false,
                    senderId: m.senderId,
                    senderName: m.senderName
                }));
        }

        const combinedBroadcasts = [...fetchedBroadcasts, ...messengerBroadcasts].sort((a, b) => 
            new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
        );

        const fetchedExtensionRequests = MockDb.getExtensionRequests();
        const fetchedFlexibleBookings = MockDb.getFlexibleBookings();
        const fetchedAdminConfigs = MockDb.getAdminConfigs();
        const fetchedPmSeatHistory = MockDb.getPmSeatHistory();
        const fetchedSeatHistory = MockDb.getSeatHistory();
        const settings = MockDb.getSettings();
        const activeUser = userRef.current;

        // Non-blocking transition update keeps active typing, taps, and scrolling 100% lag-free
        startTransition(() => {
            setUsers(fetchedUsers);
            setSeats(fetchedSeats);
            setBookings(fetchedBookings);
            setNotifications(fetchedNotifications);
            setReceiptBooks(fetchedReceiptBooks);
            setLogs(fetchedLogs);
            setBroadcasts(combinedBroadcasts);
            setExtensionRequests(fetchedExtensionRequests);
            setFlexibleBookings(fetchedFlexibleBookings);
            setAdminConfigs(fetchedAdminConfigs);
            setPmSeatHistory(fetchedPmSeatHistory);
            setSeatHistory(fetchedSeatHistory);
            setAppSettings(settings);
            if (settings?.app_name) setAppName(settings.app_name);
            setDbStatus(true);

            if (activeUser) {
                const freshUser = fetchedUsers.find(u => u.id === activeUser.id);
                if (freshUser && (
                    freshUser.photoUrl !== activeUser.photoUrl || 
                    freshUser.name !== activeUser.name || 
                    freshUser.pin !== activeUser.pin || 
                    freshUser.status !== activeUser.status || 
                    freshUser.role !== activeUser.role || 
                    freshUser.photoEditLocked !== activeUser.photoEditLocked ||
                    freshUser.phone !== activeUser.phone
                )) {
                    setUser(freshUser);
                }
            }
        });

        // Trigger Broadcast Notifications if user is logged in
        if (activeUser) {
            NotificationService.checkBroadcastsAndNotify(fetchedBroadcasts, activeUser.role);
        }
    }, []);

    const refreshData = useCallback(async (forceCloudFetch: boolean = false) => {
        const shouldFetchCloud = forceCloudFetch === true;
        silentRefreshData();

        if (typeof navigator !== 'undefined' && !navigator.onLine) {
            setDbStatus(MockDb.hasSavedLocalSnapshot());
            setIsSyncing(false);
            setIsInitialLoad(false);
            return;
        }

        try {
            if (shouldFetchCloud || MockDb.getPendingSyncCount() > 0 || !MockDb.hasSavedLocalSnapshot()) {
                setIsSyncing(true);
                // Strictly executes queued offline tasks FIRST, then fetches fresh data and saves it locally
                await MockDb.runPrioritySyncAndRefresh(shouldFetchCloud);
                silentRefreshData();
            }
        } catch (e) {
            console.warn("Live sheet refresh check:", e);
            silentRefreshData();
        } finally {
            setIsSyncing(false);
            setIsInitialLoad(false);
        }
    }, [silentRefreshData]);

    const handleQuickDefragment = useCallback(async () => {
        setIsQuickDefragging(true);
        try {
            const res = await MockDb.runSmartDataDefragmentation('ADMIN_MINI_MENU');
            silentRefreshData();
            if (AndroidBridge.isAndroid()) {
                AndroidBridge.showToast(`Defragmented: ${res.removedStaleNotifs} pruned, ${res.savedKb}KB freed!`);
            } else {
                setDialogConfig({
                    isOpen: true,
                    type: 'INFO',
                    title: 'Smart Defragmentation Complete',
                    message: `Storage optimized successfully!\n• Freed: ${res.savedKb} KB\n• Duplicate logs removed: ${res.removedDuplicateLogs}\n• Stale items pruned: ${res.removedStaleNotifs}\n• Storage health: ${res.memoryHealth}`
                });
            }
        } catch (err) {
            console.error("Defrag error:", err);
        } finally {
            setIsQuickDefragging(false);
        }
    }, [silentRefreshData]);
  
    // Instant local boot; defer cloud verification briefly when local snapshot is ready so first paint & first tap have 0ms contention
    useEffect(() => {
        const hasLocal = MockDb.hasSavedLocalSnapshot();
        if (hasLocal) {
            silentRefreshData();
            setIsInitialLoad(false);
        }

        const runStartupSync = () => {
            if (typeof navigator === 'undefined' || navigator.onLine) {
                onlineSyncProgressEngine
                    .triggerAutoStartupCheck()
                    .then(() => {
                        silentRefreshData();
                        setIsSyncing(false);
                        setIsInitialLoad(false);
                    })
                    .catch(() => {
                        silentRefreshData();
                        setIsSyncing(false);
                        setIsInitialLoad(false);
                    });
            } else {
                onlineSyncProgressEngine.triggerAutoStartupCheck().catch(() => {});
                setIsSyncing(false);
                setIsInitialLoad(false);
            }
        };

        if (hasLocal) {
            const delayId = window.setTimeout(runStartupSync, 650);
            return () => window.clearTimeout(delayId);
        } else {
            runStartupSync();
        }
    }, [silentRefreshData]);

    // Subscribe to Offline Sync Status & Background Sync Processing
    useEffect(() => {
        const unsubscribe = MockDb.subscribeToSyncStatus((status) => {
            setSyncQueueStatus(prev => (prev.pendingCount === status.pendingCount && prev.isSyncing === status.isSyncing) ? prev : status);
        });
        return unsubscribe;
    }, []);

    // Subscribe to background database updates loaded from Google Sheets (fully silent, no UI lock)
    useEffect(() => {
        const unsubscribe = MockDb.subscribeToServerUpdate(() => {
            silentRefreshData();
        });
        return unsubscribe;
    }, [silentRefreshData]);

    // Background Polling for Broadcasts & Data (Dynamic interval based on user fetch speed config, non-blocking)
    useEffect(() => {
        if (!user) return;
        let interval: any = null;

        const setupInterval = () => {
            if (interval) clearInterval(interval);
            const cfg = MockDb.getFetchConfig();
            if (cfg.intervalSec > 0 && cfg.mode !== 'MANUAL') {
                const safeIntervalSec = Math.max(20, cfg.intervalSec);
                interval = setInterval(() => {
                    if (typeof document !== 'undefined' && document.hidden) return;
                    if (!MockDb.isSyncing()) {
                        MockDb.fetchFromServerBackground(false);
                    }
                }, safeIntervalSec * 1000);
            }
        };

        setupInterval();

        const handleConfigChange = () => {
            setupInterval();
        };

        window.addEventListener('SUPER100_FETCH_CONFIG_CHANGED', handleConfigChange);

        return () => {
            if (interval) clearInterval(interval);
            window.removeEventListener('SUPER100_FETCH_CONFIG_CHANGED', handleConfigChange);
        };
    }, [user?.id]);
  
    const allMasterNavItems = useMemo(() => {
        if (!user) return [];
        const gov = appSettings?.gov;

        return [
            // WORKSPACE (All roles)
            { group: 'Workspace', id: 'DASHBOARD', icon: Home, label: 'Workspace Hub', roles: [Role.USER, Role.ADMIN, Role.OWNER, Role.MASTER] },
            { group: 'Workspace', id: 'CIRCUIT_BABU', icon: Sparkles, label: 'Workspace AI', roles: [Role.ADMIN, Role.OWNER, Role.MASTER], action: () => setIsAIChatOpen(true) },

            // OPERATIONS DESK (Admin, Owner, Master)
            { group: 'Operations Desk', id: 'DAILY_TASKS', icon: CheckSquare, label: 'Daily Tasks & Expiry Desk', roles: [Role.ADMIN, Role.OWNER, Role.MASTER] },
            { group: 'Operations Desk', id: 'WHATSAPP_DISPATCH', icon: MessageCircle, label: 'WhatsApp Dispatch Hub', roles: [Role.ADMIN, Role.OWNER, Role.MASTER] },
            { group: 'Operations Desk', id: 'MEMBERSHIP_HUB', icon: Users, label: 'Membership Desk', roles: [Role.ADMIN, Role.OWNER, Role.MASTER] },
            { group: 'Operations Desk', id: 'FEE_INSTALLMENTS', icon: Coins, label: 'Fee Installments & Dues', roles: [Role.ADMIN, Role.OWNER, Role.MASTER] },
            { group: 'Operations Desk', id: 'STUDENT_REQUESTS', icon: CheckCheck, label: 'Seat Shift Approvals', roles: [Role.ADMIN, Role.OWNER, Role.MASTER] },
            { group: 'Operations Desk', id: 'MEMBERSHIP_EDIT', icon: Edit3, label: 'Membership Editor', roles: [Role.ADMIN, Role.OWNER, Role.MASTER], lock: gov?.membershipEditPageLock },
            { group: 'Operations Desk', id: 'MEMBERS', icon: Users, label: 'Members Registry', roles: [Role.ADMIN, Role.OWNER, Role.MASTER], lock: gov?.registrypagelock },
            { group: 'Operations Desk', id: 'APPROVALS', icon: UserCheck, label: 'Approvals Queue', roles: [Role.ADMIN, Role.OWNER, Role.MASTER] },
            { group: 'Operations Desk', id: 'IDENTITY_VERIFICATION', icon: UserCheck, label: 'Checking Members (सदस्य चेकिंग)', roles: [Role.ADMIN, Role.OWNER, Role.MASTER] },
            { group: 'Operations Desk', id: 'OMNI_SCAN', icon: Cpu, label: 'Omni Scan & QR', roles: [Role.ADMIN, Role.OWNER, Role.MASTER] },
            { group: 'Operations Desk', id: 'EXPIRY', icon: Clock, label: 'Expiry Sentinel', roles: [Role.ADMIN, Role.OWNER, Role.MASTER] },
            { group: 'Operations Desk', id: 'MESSENGER', icon: MessageSquare, label: 'Messenger Chat', roles: [Role.USER, Role.ADMIN, Role.OWNER, Role.MASTER], lock: gov?.messangerpagelock },

            // SEAT MATRIX (All/Admin/Owner/Master depending on items)
            { group: 'Seat Matrix', id: 'ALLOCATION', icon: Grid, label: 'Seat Allocator & Map', roles: [Role.ADMIN, Role.OWNER, Role.MASTER], lock: gov?.adminManualSeatpagelock },
            { group: 'Seat Matrix', id: 'SEAT_HISTORY', icon: History, label: 'Historic Seat Logs', roles: [Role.ADMIN, Role.OWNER, Role.MASTER] },
            { group: 'Seat Matrix', id: 'LAYOUT', icon: Layout, label: 'Hardware Setup', roles: [Role.OWNER, Role.MASTER] },
            { group: 'Seat Matrix', id: 'SEATS_ID', icon: QrCode, label: 'Seat QR Engine', roles: [Role.OWNER, Role.MASTER] },

            // DYNAMIC CLIENT SERVICES (For Role.USER, Role.ADMIN, Role.OWNER, Role.MASTER)
            { group: 'My Services', id: 'STUDENT_SEAT_PORTAL', icon: Armchair, label: 'My Seat & Vacant Seats', roles: [Role.USER] },
            { group: 'My Services', id: 'MY_PROFILE', icon: UserRound, label: 'My Vault Profile', roles: [Role.USER, Role.ADMIN, Role.OWNER, Role.MASTER] },
            { group: 'My Services', id: 'FLEXIBLE_BOOKING', icon: Calendar, label: 'Flexible Booking', roles: [Role.USER, Role.ADMIN, Role.OWNER, Role.MASTER], lock: gov?.flexlock },
            { group: 'Seat Matrix', id: 'AVAILABILITY', icon: Grid, label: 'Interactive Grid', roles: [Role.ADMIN, Role.OWNER, Role.MASTER] },
            { group: 'Seat Matrix', id: 'VACANCY_AUDIT_REPORT', icon: FileText, label: 'Vacancy & Expiry Audit Report', roles: [Role.ADMIN, Role.OWNER, Role.MASTER] },
            { group: 'My Services', id: 'PERSONAL_ID', icon: IdCard, label: 'Identity Card ID', roles: [Role.USER] },
            { group: 'My Services', id: 'MEMBERSHIP_EXTENSION', icon: Zap, label: 'Extend Membership', roles: [Role.USER], lock: gov?.extensionRequestPageLock },
            { group: 'My Services', id: 'RECEIPT_DOWNLOAD', icon: Receipt, label: 'My Receipts', roles: [Role.USER] },
            { group: 'My Services', id: 'FEE_INSTALLMENTS', icon: Coins, label: 'My Fee Installments', roles: [Role.USER] },

            // SYSTEM ADMINISTRATION (For privileged roles)
            { group: 'Administration', id: 'APP_PERFORMANCE', icon: Activity, label: 'App Speed & Performance', roles: [Role.USER, Role.ADMIN, Role.OWNER, Role.MASTER] },
            { group: 'Administration', id: 'ONLINE_SYNC_DASHBOARD', icon: Cloud, label: 'Online Sync & Verification', roles: [Role.ADMIN, Role.OWNER, Role.MASTER] },
            { group: 'Administration', id: 'CUSTOMIZATION_HUB', icon: Sliders, label: 'Customization Master Hub', roles: [Role.ADMIN, Role.OWNER, Role.MASTER] },
            { group: 'Administration', id: 'BACKUP_SYNC_HUB', icon: UploadCloud, label: 'Cloud Backup & Sync Hub', roles: [Role.ADMIN, Role.OWNER, Role.MASTER] },
            { group: 'Administration', id: 'FINANCE', icon: TrendingUp, label: 'Financial Ledgers', roles: [Role.OWNER, Role.MASTER, Role.ADMIN] },
            { group: 'Administration', id: 'RECEIPTS', icon: FileText, label: 'Registry Ledger', roles: [Role.ADMIN, Role.OWNER, Role.MASTER] },
            { group: 'Administration', id: 'CONTROL_APP', icon: SlidersHorizontal, label: 'Console Control', roles: [Role.OWNER, Role.MASTER] },
            { group: 'Administration', id: 'GOVERNANCE_MATRIX', icon: Command, label: 'Master Governance', roles: [Role.OWNER, Role.MASTER] },
            { group: 'Administration', id: 'GOVERNANCE', icon: Lock, label: 'Permissions Matrix', roles: [Role.ADMIN, Role.OWNER, Role.MASTER], lock: gov?.adminRegistryGuardpagelock },
            { group: 'Administration', id: 'SYSTEM_AUDIT', icon: ClipboardList, label: 'System Audit Logs', roles: [Role.OWNER, Role.MASTER] },
            { group: 'Administration', id: 'SETTINGS', icon: Settings, label: 'System Config', roles: [Role.MASTER] },
        ];
    }, [user, appSettings?.gov]);

    const customizableNavItems = useMemo<NavItemConfig[]>(() => {
        if (!user) return [];
        const eligible = allMasterNavItems.filter(item => {
            const hasRole = item.roles.includes(user.role);
            const isLocked = item.lock === true && (user.role === Role.USER || user.role === Role.ADMIN);
            return hasRole && !isLocked;
        });

        let sorted = [...eligible];
        if (customMenuOrder.length > 0) {
            sorted.sort((a, b) => {
                const idxA = customMenuOrder.indexOf(a.id);
                const idxB = customMenuOrder.indexOf(b.id);
                if (idxA !== -1 && idxB !== -1) return idxA - idxB;
                if (idxA !== -1) return -1;
                if (idxB !== -1) return 1;
                return 0;
            });
        }

        return sorted.map((item, idx) => ({
            id: item.id,
            label: item.label,
            group: item.group,
            icon: item.icon,
            visible: !hiddenMenuItemIds.includes(item.id),
            order: idx + 1
        }));
    }, [user, allMasterNavItems, customMenuOrder, hiddenMenuItemIds]);

    const navGroups = useMemo(() => {
        if (!user) return [];

        const eligible = allMasterNavItems.filter(item => {
            const hasRole = item.roles.includes(user.role);
            const isLocked = item.lock === true && (user.role === Role.USER || user.role === Role.ADMIN);
            return hasRole && !isLocked;
        });

        // 1. Sort according to custom menu order if specified
        let sorted = [...eligible];
        if (customMenuOrder.length > 0) {
            sorted.sort((a, b) => {
                const idxA = customMenuOrder.indexOf(a.id);
                const idxB = customMenuOrder.indexOf(b.id);
                if (idxA !== -1 && idxB !== -1) return idxA - idxB;
                if (idxA !== -1) return -1;
                if (idxB !== -1) return 1;
                return 0;
            });
        }

        // 2. Filter by search or hidden state
        const filtered = sorted.filter(item => {
            const matchesSearch = item.label.toLowerCase().includes(menuSearchQuery.toLowerCase());
            if (menuSearchQuery.trim()) {
                return matchesSearch;
            }
            const isHidden = hiddenMenuItemIds.includes(item.id);
            return !isHidden && matchesSearch;
        });

        // Grouping logic
        const groups: { [key: string]: typeof allMasterNavItems } = {};
        
        // Pin Group Injection if active
        const pinnedList = filtered.filter(item => pinnedItemIds.includes(item.id));
        if (pinnedList.length > 0) {
            groups['📌 PINNED CHANNELS'] = pinnedList;
        }

        filtered.forEach(item => {
            if (!groups[item.group]) groups[item.group] = [];
            groups[item.group].push(item);
        });

        return Object.entries(groups).map(([title, items]) => ({ title, items }));
    }, [user, allMasterNavItems, customMenuOrder, hiddenMenuItemIds, pinnedItemIds, menuSearchQuery]);

    const activeNavInfo = useMemo(() => {
        const item = allMasterNavItems.find(i => i.id === activeTab);
        return {
            label: item?.label || activeTab,
            group: item?.group || 'Workspace',
            icon: item?.icon || LayoutGrid
        };
    }, [allMasterNavItems, activeTab]);

    const rememberedAutoUser = user || resolveRememberedUserFromStorage(users);
    const isUserAutoLoggedIn = Boolean(rememberedAutoUser);

    // Memoized member-scoped collections & stable callbacks so React.memo dashboards never re-render needlessly
    const scopedUsersForCurrentRole = useMemo(() => {
        if (!user || user.role !== Role.USER) return users;
        return users.filter(u => u.id === user.id || u.role !== Role.USER);
    }, [user?.id, user?.role, users]);

    const scopedBookingsForCurrentRole = useMemo(() => {
        if (!user || user.role !== Role.USER) return bookings;
        return bookings.filter(b => b.userId === user.id);
    }, [user?.id, user?.role, bookings]);

    const handleOpenAddMember = useCallback(() => setIsAddMemberOpen(true), []);
    const handleOpenBroadcast = useCallback(() => setIsGlobalBroadcastOpen(true), []);
    const handleReplayIntro = useCallback(() => {
        setIntroForceMode('STANDARD_3S');
        setShowSciFiIntro(true);
    }, []);
    const handleOpenOnlineSync = useCallback(() => handleNavigateTab('ONLINE_SYNC_DASHBOARD'), [handleNavigateTab]);

    // Live member record for accurate real-time photo presence check (handles uploads and admin photo removals)
    const liveMemberRecord = useMemo(() => {
        if (!user) return null;
        const matched = users.find(u => u.id === user.id);
        return matched || user;
    }, [user, users]);

    const isMemberUserOnly = Boolean(
        liveMemberRecord && (liveMemberRecord.role === Role.USER || !liveMemberRecord.role)
    );
    const memberHasPhoto = hasValidMemberPhoto(liveMemberRecord);

    // If a member's photo is later removed/deleted, automatically re-enable the upload prompt
    useEffect(() => {
        if (!isMemberUserOnly || !liveMemberRecord) {
            prevMemberHasPhotoRef.current = null;
            return;
        }
        if (prevMemberHasPhotoRef.current === true && !memberHasPhoto) {
            setPhotoPromptSkippedForUserId(null);
        }
        prevMemberHasPhotoRef.current = memberHasPhoto;
    }, [isMemberUserOnly, liveMemberRecord, memberHasPhoto]);

    const shouldShowMemberPhotoPrompt = Boolean(
        view === 'APP' &&
        !showSciFiIntro &&
        activeTab === 'DASHBOARD' &&
        isMemberUserOnly &&
        liveMemberRecord &&
        !memberHasPhoto &&
        photoPromptSkippedForUserId !== liveMemberRecord.id
    );

    const autoLoginUserInfo = rememberedAutoUser 
        ? { 
            id: rememberedAutoUser.id, 
            name: rememberedAutoUser.name, 
            role: rememberedAutoUser.role,
            photoUrl: rememberedAutoUser.photoUrl,
            phone: rememberedAutoUser.phone
          }
        : null;

    if (showSciFiIntro) {
        return (
            <SciFiIntroScreen
                appName={appName || appSettings?.app_name || 'Super 💯'}
                isAutoLogin={isUserAutoLoggedIn}
                autoLoginUser={autoLoginUserInfo}
                forceMode={introForceMode}
                onComplete={() => {
                    setIntroForceMode(undefined);
                    setShowSciFiIntro(false);
                    setPhotoPromptSkippedForUserId(null);
                    const targetUser = user || resolveRememberedUserFromStorage(users);
                    if (targetUser && String(targetUser.status || 'ACTIVE').trim().toUpperCase() === 'ACTIVE') {
                        setUser(targetUser);
                        setActiveTab('DASHBOARD');
                        setView('APP');
                        return;
                    }
                    // New user or no remembered login -> go directly to Login Page
                    setView('LOGIN');
                }}
            />
        );
    }

    if (view === 'FRONT') return (
        <>
            <FrontPage theme={theme} onEnter={() => {
                setPhotoPromptSkippedForUserId(null);
                const targetUser = user || resolveRememberedUserFromStorage(users);
                if (targetUser && String(targetUser.status || 'ACTIVE').trim().toUpperCase() === 'ACTIVE') {
                    setUser(targetUser);
                    setActiveTab('DASHBOARD');
                    setView('APP');
                    return;
                }
                setView('LOGIN');
            }} appSettings={appSettings} canInstall={canInstall} onInstall={handleInstall} onReplayIntro={handleReplayIntro} />
            <InstallGuideModal
                isOpen={showInstallGuideModal}
                onClose={() => setShowInstallGuideModal(false)}
                onInstall={handleInstall}
                onMarkInstalled={handleMarkInstalled}
                theme={theme}
                canInstall={canInstall}
            />
        </>
    );
    
    if (view === 'LOGIN' || !user) return (
        <>
            <LoginView 
                onLogin={handleLoginSuccess} 
                theme={theme} 
                toggleTheme={() => cycleTheme()} 
                dbStatus={dbStatus} 
                isSyncing={isSyncing} 
                appSettings={appSettings} 
                onOpenFrontPage={() => setView('FRONT')} 
                onInstallApp={handleInstall}
                canInstall={canInstall}
                isAppInstalled={isAppInstalled}
            />
            <InstallGuideModal
                isOpen={showInstallGuideModal}
                onClose={() => setShowInstallGuideModal(false)}
                onInstall={handleInstall}
                onMarkInstalled={handleMarkInstalled}
                theme={theme}
                canInstall={canInstall}
            />
            <AlertDialog config={dialogConfig} onClose={() => setDialogConfig({ ...dialogConfig, isOpen: false })} theme={theme} />
        </>
    );

    const isDark = theme === 'DARK' || theme === 'LUXURY' || theme === 'ROYAL';
    const isStaff = user.role !== Role.USER;
    const appBg = theme === 'LUXURY' 
        ? 'bg-[#121110] text-[#fffdf5] theme-luxury' 
        : theme === 'ROYAL' 
            ? 'bg-[#001438] text-[#ffffff] theme-royal' 
            : theme === 'DARK' 
                ? 'bg-[#090d16] text-[#f8fafc] theme-dark' 
                : theme === 'LIGHT' 
                    ? 'bg-slate-100 text-slate-900 border-slate-200 theme-light' 
                    : 'bg-slate-100 text-slate-900 theme-standard';
    const sideBarBg = isDark 
        ? (theme === 'ROYAL' 
            ? 'bg-gradient-to-b from-[#001033] via-[#000c26] to-[#00071a] border-r-2 border-[#D4AF37]/40 shadow-[8px_0_36px_rgba(212,175,55,0.18)]' 
            : theme === 'LUXURY'
                ? 'bg-gradient-to-b from-[#121118] via-[#0d0c12] to-[#08070a] border-r-2 border-amber-500/40 shadow-[8px_0_36px_rgba(245,158,11,0.18)]'
                : 'bg-gradient-to-b from-[#0b101c] via-[#080c16] to-[#04060c] border-r-2 border-teal-500/35 shadow-[8px_0_36px_rgba(13,148,136,0.2)]') 
        : (theme === 'LIGHT' 
            ? 'bg-gradient-to-b from-white via-slate-50 to-slate-100/95 border-r-2 border-teal-600/35 shadow-[6px_0_30px_rgba(13,148,136,0.15)]' 
            : 'bg-gradient-to-b from-slate-50 via-white to-slate-100 border-r-2 border-slate-300 shadow-[6px_0_30px_rgba(0,0,0,0.1)]');
    const headerBg = isDark ? (theme === 'ROYAL' ? 'bg-[#001033]/90 border-b-2 border-[#D4AF37]/25 shadow-[0_4px_25px_rgba(0,0,0,0.6)]' : 'bg-[#0e0e0f]/90 border-b border-zinc-800/80 shadow-[0_4px_25px_rgba(0,0,0,0.4)]') : (theme === 'LIGHT' ? 'bg-white/95 border-b border-slate-200 shadow-xs' : 'bg-white/95 border-gray-100 shadow-xs');

    const logoContainerBg = theme === 'ROYAL' 
        ? 'bg-gradient-to-r from-[#001440] to-[#001c5a] border-2 border-[#D4AF37]/50 shadow-[0_0_20px_rgba(212,175,55,0.2)]' 
        : theme === 'LUXURY' 
            ? 'bg-gradient-to-r from-neutral-900 to-neutral-850 border-2 border-amber-500/40 shadow-[0_0_20px_rgba(245,158,11,0.2)]' 
            : isDark 
                ? 'bg-gradient-to-r from-zinc-900 to-zinc-850 border-2 border-teal-500/30 shadow-[0_0_20px_rgba(13,148,136,0.15)]' 
                : 'bg-gradient-to-r from-teal-50 to-emerald-50 border-2 border-teal-500/40 shadow-[0_4px_16px_rgba(13,148,136,0.1)]';

    const profileCardBg = theme === 'ROYAL' 
        ? 'bg-gradient-to-b from-[#001440]/98 to-[#000d26]/98 border-2 border-[#D4AF37]/45 shadow-[0_6px_25px_rgba(212,175,55,0.15)] ring-1 ring-[#D4AF37]/30' 
        : theme === 'LUXURY' 
            ? 'bg-gradient-to-b from-neutral-900/98 to-black/98 border-2 border-amber-500/35 shadow-[0_6px_25px_rgba(245,158,11,0.15)] ring-1 ring-amber-500/20' 
            : isDark 
                ? 'bg-gradient-to-b from-zinc-900/98 to-zinc-950/98 border-2 border-teal-500/30 shadow-[0_6px_25px_rgba(13,148,136,0.15)] ring-1 ring-teal-500/20' 
                : 'bg-white border-2 border-slate-200/90 shadow-sm';

    const searchInputClass = theme === 'ROYAL' 
        ? 'bg-[#001440] border-2 border-[#D4AF37]/40 text-[#ffffff] placeholder:text-[#fef08a]/60 focus:border-[#D4AF37] focus:ring-2 focus:ring-[#D4AF37]/30' 
        : theme === 'LUXURY' 
            ? 'bg-neutral-900 border-2 border-amber-500/30 text-[#fffdf5] placeholder:text-amber-200/50 focus:border-amber-400 focus:ring-2 focus:ring-amber-500/30' 
            : isDark 
                ? 'bg-zinc-900/80 border-2 border-zinc-700/80 text-white placeholder:text-slate-400 focus:border-teal-400 focus:ring-2 focus:ring-teal-500/30' 
                : 'bg-white border-2 border-slate-300 text-[#090d16] placeholder:text-slate-500 focus:border-teal-600 focus:ring-2 focus:ring-teal-500/20';

    const profileNameColor = isDark 
        ? (theme === 'ROYAL' ? 'text-[#ffd700]' : theme === 'LUXURY' ? 'text-amber-400' : 'text-white') 
        : 'text-[#090d16]';

    return (
        <div className={`w-full max-w-full min-w-0 h-screen h-[100dvh] max-h-screen max-h-[100dvh] flex flex-row transition-colors duration-200 overflow-hidden pb-safe high-contrast-text ${appBg}`}>
            <AlertDialog config={dialogConfig} onClose={() => setDialogConfig({ ...dialogConfig, isOpen: false })} theme={theme} />
            
            <CommandPaletteModal 
                isOpen={isCommandPaletteOpen}
                onClose={() => setIsCommandPaletteOpen(false)}
                onNavigateTab={handleNavigateTab}
                onOpenAIChat={user?.role && user.role !== Role.USER ? () => setIsAIChatOpen(true) : undefined}
                onOpenAddMember={user?.role && user.role !== Role.USER ? handleOpenAddMember : undefined}
                onSyncCloud={user?.role && user.role !== Role.USER ? () => refreshData(true) : undefined}
                onToggleFullscreen={toggleFullscreen}
                theme={theme}
                users={user?.role === Role.USER ? [] : users}
                seats={seats}
                currentRole={user?.role}
                onSelect20_9Ratio={handleToggle20_9Mode}
            />

            <Suspense fallback={null}>
                {isAIChatOpen && user?.role && user.role !== Role.USER && (
                    <AIChatWindow 
                        isOpen={isAIChatOpen} 
                        onClose={() => setIsAIChatOpen(false)} 
                        theme={theme} 
                        currentUser={user} 
                        contextData={{ 
                            users, 
                            seats, 
                            bookings, 
                            settings: appSettings, 
                            broadcasts,
                            seatHistory,
                            receiptBooks,
                            feeInstallments: MockDb.getInstallments(),
                            flexibleBookings: MockDb.getFlexibleBookings(),
                            pmSeatHistory: MockDb.getPmSeatHistory(),
                            logs: MockDb.getLogs(),
                            extensionRequests: MockDb.getExtensionRequests(),
                            seatShiftRequests: MockDb.getSeatShiftRequests()
                        }} 
                        appSettings={appSettings} 
                        onNavigateTab={handleNavigateTab}
                    />
                )}

                {isEditModalOpen && (
                    <MemberEditView isOpen={isEditModalOpen} onClose={() => setIsEditModalOpen(false)} member={editingMember} theme={theme} currentUser={user} users={users} onSave={async (id, updates) => { await MockDb.updateUser(id, updates, user?.id || 'ADMIN'); await refreshData(); }} />
                )}

                {isStaff && isAddMemberOpen && (
                    <AddMemberModal 
                        isOpen={isAddMemberOpen} 
                        onClose={() => {
                            setIsAddMemberOpen(false);
                            setAdmissionTargetSeat(null);
                        }} 
                        theme={theme} 
                        currentUser={user} 
                        targetSeat={admissionTargetSeat}
                        onSuccess={(newUser) => {
                            refreshData();
                            const memberWithSeat = admissionTargetSeat 
                                ? { ...newUser, targetSeatId: admissionTargetSeat.id, targetSeatNumber: admissionTargetSeat.seatNumber } 
                                : newUser;
                            setAdmissionTargetSeat(null);
                            setActivationTargetMember(memberWithSeat);
                            handleNavigateTab('MEMBERSHIP_HUB');
                        }} 
                        users={users} 
                    />
                )}

                {isStaff && isGlobalBroadcastOpen && (
                    <BroadcastManager 
                        theme={theme} 
                        currentUser={user!} 
                        onRefresh={refreshData} 
                        onClose={() => setIsGlobalBroadcastOpen(false)} 
                    />
                )}
            </Suspense>

            {isStaff && (
                <>
                    <FloatingAdminMenu 
                        theme={theme} 
                        activeTab={activeTab}
                        setActiveTab={handleNavigateTab} 
                        onRefresh={refreshData} 
                        users={users} 
                        bookings={bookings} 
                        seats={seats} 
                        appSettings={appSettings} 
                        onAddMember={handleOpenAddMember} 
                        currentUser={user} 
                        onOpenBroadcast={handleOpenBroadcast}
                        unseenTaskCount={dailyTaskBadgeCount}
                        bottomSafeOffset={isBottomNavVisibleNow ? (bottomNavConfig.compact ? 114 : 122) : 44}
                    />
                </>
            )}

            {/* Member Missing Photo Login Prompt (Only for Members without a photo; hides permanently once uploaded until photo is removed) */}
            {shouldShowMemberPhotoPrompt && liveMemberRecord && (
                <MemberPhotoPromptModal
                    isOpen={shouldShowMemberPhotoPrompt}
                    user={liveMemberRecord}
                    theme={theme}
                    appSettings={appSettings}
                    onPhotoUploaded={(updatedMember) => {
                        setUser(updatedMember);
                        setPhotoPromptSkippedForUserId(null);
                        refreshData(false);
                    }}
                    onSkip={() => setPhotoPromptSkippedForUserId(liveMemberRecord.id)}
                />
            )}

            {/* Mobile Sidebar Overlay */}
            <AnimatePresence>
                {mobileMenuOpen && (
                    <motion.div 
                        initial={{ opacity: 0 }} 
                        animate={{ opacity: 1 }} 
                        exit={{ opacity: 0 }}
                        transition={{ duration: 0.15 }}
                        className="fixed inset-0 z-40 bg-black/75 lg:hidden transform-gpu" 
                        onClick={() => setMobileMenuOpen(false)} 
                    />
                )}
            </AnimatePresence>

            {/* Sidebar Navigation - Clean, Fast, High-Contrast Workspace Rail */}
            <aside 
                className={`fixed inset-y-0 left-0 z-50 transition-transform duration-200 ease-out lg:relative lg:block lg:shrink-0 max-w-full overflow-x-hidden ${isSidebarCollapsed ? 'w-20' : 'w-[min(86vw,296px)] sm:w-72'} ${mobileMenuOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'} ${sideBarBg} border-r ${isDark ? 'border-white/10' : 'border-slate-200'} shadow-xl lg:shadow-none transform-gpu`}
            >
                <div className={`relative z-10 h-full flex flex-col overflow-x-hidden ${isSidebarCollapsed ? 'p-3' : 'p-3.5 sm:p-4'}`}>
                    {/* Top Close Bar for Mobile Devices */}
                    <div className="flex lg:hidden items-center justify-between pb-2.5 mb-2.5 border-b border-current/10">
                        <span className="font-display text-xs font-bold uppercase tracking-wider opacity-75">Menu Navigation</span>
                        <button
                            type="button"
                            onClick={() => setMobileMenuOpen(false)}
                            className="p-1.5 rounded-lg bg-current/10 hover:bg-rose-500/15 hover:text-rose-500 transition-colors cursor-pointer"
                            title="Close Menu"
                        >
                            <X className="w-4 h-4" />
                        </button>
                    </div>

                    {/* Brand Identity Block */}
                    <div 
                        className={`flex items-center gap-3 mb-3.5 p-2.5 rounded-xl border ${isSidebarCollapsed ? 'justify-center' : ''} ${logoContainerBg}`}
                    >
                        <BrandLogo 
                            theme={theme}
                            logoUrl={logoUrl}
                            className={`${isSidebarCollapsed ? 'w-9 h-9' : 'w-10 h-10'} rounded-xl shrink-0`}
                        />
                        {!isSidebarCollapsed && (
                            <div className="min-w-0 flex-1">
                                <h1 
                                    className={`font-display text-sm font-extrabold tracking-tight leading-tight truncate ${
                                        theme === 'ROYAL' 
                                            ? 'text-[#FFE885]' 
                                            : theme === 'LUXURY' 
                                                ? 'text-amber-300' 
                                                : isDark
                                                    ? 'text-white'
                                                    : 'text-slate-900'
                                    }`}
                                >
                                    {appName}
                                </h1>
                                <button
                                    type="button"
                                    onClick={() => {
                                        if (user?.role !== Role.USER) {
                                            handleNavigateTab('BACKUP_SYNC_HUB');
                                            setMobileMenuOpen(false);
                                        }
                                    }}
                                    className={`flex items-center gap-1.5 mt-0.5 text-[10px] font-semibold ${user?.role !== Role.USER ? 'cursor-pointer hover:underline' : 'cursor-default'}`}
                                    title={user?.role !== Role.USER ? "Open Cloud Sync & Backup" : "Cloud Sync Status"}
                                >
                                    <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                                        syncQueueStatus.pendingCount > 0
                                            ? 'bg-amber-500'
                                            : syncQueueStatus.isSyncing
                                                ? 'bg-sky-500'
                                                : 'bg-emerald-500'
                                    }`} />
                                    <span className={
                                        syncQueueStatus.pendingCount > 0
                                            ? 'text-amber-600 dark:text-amber-400'
                                            : syncQueueStatus.isSyncing
                                                ? 'text-sky-600 dark:text-sky-400'
                                                : 'text-emerald-600 dark:text-emerald-400'
                                    }>
                                        {syncQueueStatus.pendingCount > 0
                                            ? `${syncQueueStatus.pendingCount} pending sync`
                                            : syncQueueStatus.isSyncing
                                                ? 'Syncing...'
                                                : 'Synced & Ready'}
                                    </span>
                                </button>
                            </div>
                        )}
                    </div>
                    
                    <div className="flex-1 overflow-y-auto custom-scrollbar pr-0.5 pb-4">
                        {/* Compact App Install Prompt */}
                        {!isAppInstalled && (
                            !isSidebarCollapsed ? (
                                <div 
                                    id="slidebar-app-install-banner"
                                    className={`mb-3.5 p-3 rounded-xl border transition-colors ${
                                        isDark
                                            ? 'bg-emerald-500/10 border-emerald-500/25 text-white'
                                            : 'bg-emerald-50 border-emerald-200 text-slate-900'
                                    }`}
                                >
                                    <div className="flex items-center justify-between gap-2 mb-2">
                                        <div className="min-w-0">
                                            <h4 className="text-xs font-bold leading-snug truncate">Install Super 100 App</h4>
                                            <p className={`text-[10px] leading-tight truncate ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
                                                Offline-ready fast launcher
                                            </p>
                                        </div>
                                        <Download className="w-4 h-4 text-emerald-500 shrink-0" />
                                    </div>
                                    <button
                                        type="button"
                                        id="btn-sidebar-install-app"
                                        onClick={handleInstall}
                                        className={`w-full py-1.5 px-3 rounded-lg font-bold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                                            theme === 'ROYAL'
                                                ? 'bg-[#D4AF37] hover:bg-[#e5c352] text-slate-950'
                                                : theme === 'LUXURY'
                                                    ? 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                                                    : 'bg-emerald-600 hover:bg-emerald-500 text-white'
                                        }`}
                                    >
                                        <span>Install App (इंस्टॉल करें)</span>
                                        <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                                    </button>
                                </div>
                            ) : (
                                <div className="mb-3 flex justify-center">
                                    <button
                                        type="button"
                                        id="btn-sidebar-install-app-collapsed"
                                        onClick={handleInstall}
                                        title="Install Super 100 App"
                                        className="p-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white transition-colors cursor-pointer"
                                    >
                                        <Download className="w-4 h-4" />
                                    </button>
                                </div>
                            )
                        )}

                        {/* Compact User Profile Card */}
                        {isSidebarCollapsed ? (
                            <div className="mb-3.5 flex flex-col items-center gap-1.5">
                                <button
                                    type="button"
                                    onClick={() => handleNavigateTab('MY_PROFILE')}
                                    title={`${user.name || 'User'} (${user.role})`}
                                    className="p-0.5 rounded-xl border border-teal-500/40 hover:border-teal-400 transition-colors cursor-pointer"
                                >
                                    {user.photoUrl ? (
                                        <img
                                            src={convertGoogleDriveUrlToDirect(user.photoUrl)}
                                            alt={user.name || 'User'}
                                            className="w-10 h-10 rounded-lg object-cover"
                                        />
                                    ) : (
                                        <div className="w-10 h-10 rounded-lg bg-teal-600 flex items-center justify-center font-bold text-white text-sm">
                                            {user.name?.charAt(0)?.toUpperCase() || '?'}
                                        </div>
                                    )}
                                </button>
                            </div>
                        ) : (
                            <div 
                                className={`mb-3.5 p-3 rounded-xl border transition-colors ${
                                    isDark
                                        ? 'bg-white/[0.04] border-white/10 text-white'
                                        : 'bg-slate-50 border-slate-200 text-slate-900'
                                }`}
                            >
                                <div className="flex items-center gap-2.5">
                                    <div 
                                        onClick={() => {
                                            handleNavigateTab('MY_PROFILE');
                                            setMobileMenuOpen(false);
                                        }}
                                        className="shrink-0 cursor-pointer"
                                        title="Open Profile"
                                    >
                                        {user.photoUrl ? (
                                            <img
                                                src={convertGoogleDriveUrlToDirect(user.photoUrl)}
                                                alt={user.name || 'User'}
                                                className="w-11 h-11 rounded-xl object-cover border border-teal-500/40"
                                            />
                                        ) : (
                                            <div className="w-11 h-11 rounded-xl bg-teal-600 flex items-center justify-center font-bold text-white text-base">
                                                {user.name?.charAt(0)?.toUpperCase() || '?'}
                                            </div>
                                        )}
                                    </div>

                                    <div className="min-w-0 flex-1">
                                        <h3 
                                            onClick={() => {
                                                handleNavigateTab('MY_PROFILE');
                                                setMobileMenuOpen(false);
                                            }}
                                            className={`text-sm font-bold truncate leading-tight hover:text-teal-500 transition-colors cursor-pointer ${profileNameColor}`}
                                        >
                                            {user.name || 'User'}
                                        </h3>
                                        {user.phone && (
                                            <p className="text-[11px] font-mono opacity-70 truncate mt-0.5 tabular-nums">
                                                {user.phone}
                                            </p>
                                        )}
                                        <span className={`inline-block mt-1 px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wide ${
                                            user.role === Role.MASTER 
                                                ? 'bg-purple-500/15 text-purple-600 dark:text-purple-300' 
                                                : user.role === Role.OWNER 
                                                    ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300' 
                                                    : user.role === Role.ADMIN 
                                                        ? 'bg-sky-500/15 text-sky-700 dark:text-sky-300' 
                                                        : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                        }`}>
                                            {user.role === Role.MASTER ? 'Master Admin' :
                                             user.role === Role.OWNER ? 'Owner' :
                                             user.role === Role.ADMIN ? 'Admin' : 'Member'}
                                        </span>
                                    </div>
                                </div>

                                <div className={`mt-2.5 pt-2 border-t flex items-center gap-1.5 ${isDark ? 'border-white/10' : 'border-slate-200'}`}>
                                    <button
                                        type="button"
                                        onClick={() => {
                                            handleNavigateTab('MY_PROFILE');
                                            setMobileMenuOpen(false);
                                        }}
                                        className={`flex-1 py-1 px-2 rounded-lg text-[11px] font-semibold transition-colors text-center cursor-pointer ${
                                            isDark ? 'bg-white/5 hover:bg-white/10 text-slate-200' : 'bg-white hover:bg-slate-100 text-slate-700 border border-slate-200'
                                        }`}
                                    >
                                        Profile
                                    </button>
                                    {isStaff && (
                                        <button
                                            type="button"
                                            onClick={() => {
                                                handleNavigateTab('SETTINGS');
                                                setMobileMenuOpen(false);
                                            }}
                                            className={`flex-1 py-1 px-2 rounded-lg text-[11px] font-semibold transition-colors text-center cursor-pointer ${
                                                isDark ? 'bg-white/5 hover:bg-white/10 text-slate-200' : 'bg-white hover:bg-slate-100 text-slate-700 border border-slate-200'
                                            }`}
                                        >
                                            Settings
                                        </button>
                                    )}
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setMobileMenuOpen(false);
                                            handleLogoutFromMini();
                                        }}
                                        className="py-1 px-2 rounded-lg text-[11px] font-semibold bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-300 transition-colors cursor-pointer"
                                        title="Log Out"
                                    >
                                        <LogOut className="w-3.5 h-3.5" />
                                    </button>
                                </div>
                            </div>
                        )}

                        {/* Search & Customizer Bar */}
                        {!isSidebarCollapsed ? (
                            <div className="mb-3.5 flex items-center gap-1.5">
                                <div className="relative flex-1">
                                    <div className="absolute inset-y-0 left-2.5 flex items-center pointer-events-none text-slate-400">
                                        <Search className="w-3.5 h-3.5" />
                                    </div>
                                    <input
                                        type="text"
                                        value={menuSearchQuery}
                                        onChange={(e) => setMenuSearchQuery(e.target.value)}
                                        placeholder="Find section..."
                                        className={`w-full pl-8 pr-7 py-1.5 rounded-lg text-xs outline-none font-medium ${searchInputClass}`}
                                    />
                                    {menuSearchQuery && (
                                        <button
                                            type="button"
                                            onClick={() => setMenuSearchQuery('')}
                                            className="absolute inset-y-0 right-2 flex items-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                                        >
                                            <X className="w-3.5 h-3.5" />
                                        </button>
                                    )}
                                </div>
                                <button
                                    type="button"
                                    onClick={() => setIsMenuCustomizerOpen(true)}
                                    title="Customize Menu Order"
                                    className={`p-2 rounded-lg border transition-colors shrink-0 cursor-pointer ${
                                        isDark
                                            ? 'bg-white/5 border-white/10 hover:bg-white/10 text-slate-300'
                                            : 'bg-white border-slate-200 hover:bg-slate-100 text-slate-600'
                                    }`}
                                >
                                    <SlidersHorizontal className="w-3.5 h-3.5" />
                                </button>
                            </div>
                        ) : (
                            <div className="mb-3 flex justify-center">
                                <button
                                    type="button"
                                    onClick={() => setIsMenuCustomizerOpen(true)}
                                    title="Customize Menu Order"
                                    className={`p-2 rounded-lg border transition-colors cursor-pointer ${
                                        isDark
                                            ? 'bg-white/5 border-white/10 hover:bg-white/10 text-slate-300'
                                            : 'bg-white border-slate-200 hover:bg-slate-100 text-slate-600'
                                    }`}
                                >
                                    <SlidersHorizontal className="w-4 h-4" />
                                </button>
                            </div>
                        )}
                        
                        <nav className="space-y-4">
                            {navGroups.map((group, idx) => {
                                const isPinnedGroup = group.title.includes('📌');
                                return (
                                <div 
                                    key={idx} 
                                    className={`space-y-1 ${
                                        isPinnedGroup && !isSidebarCollapsed 
                                            ? 'p-2 rounded-xl bg-amber-500/5 border border-amber-500/20' 
                                            : ''
                                    }`}
                                >
                                    {!isSidebarCollapsed && (
                                        <div className="flex items-center justify-between px-2 mb-1 select-none">
                                            <p className={`text-[10px] font-bold uppercase tracking-wider ${
                                                isPinnedGroup
                                                    ? 'text-amber-600 dark:text-amber-400'
                                                    : isDark ? 'text-slate-400' : 'text-slate-500'
                                            }`}>
                                                {group.title.replace('📌 ', '')}
                                            </p>
                                            <span className={`text-[10px] font-mono tabular-nums ${isDark ? 'text-slate-500' : 'text-slate-400'}`}>
                                                {group.items.length}
                                            </span>
                                        </div>
                                    )}
                                    {group.items.map((item) => {
                                        const isItemActive = activeTab === item.id;
                                        const isPinned = pinnedItemIds.includes(item.id);
                                        let buttonStyle = "";
                                        let iconStyle = "";
                                        let activeBarStyle = "";

                                        if (isItemActive) {
                                            if (theme === 'ROYAL') {
                                                buttonStyle = "bg-[#D4AF37]/20 text-[#FFFBEB] border-[#D4AF37]/60 font-bold";
                                                iconStyle = "text-[#FFE885]";
                                                activeBarStyle = "bg-[#D4AF37]";
                                            } else if (theme === 'LUXURY') {
                                                buttonStyle = "bg-amber-500/20 text-amber-50 border-amber-500/60 font-bold";
                                                iconStyle = "text-amber-400";
                                                activeBarStyle = "bg-amber-400";
                                            } else if (isDark) {
                                                buttonStyle = "bg-teal-500/20 text-white border-teal-400/50 font-bold";
                                                iconStyle = "text-teal-300";
                                                activeBarStyle = "bg-teal-400";
                                            } else {
                                                buttonStyle = "bg-teal-50 text-teal-950 border-teal-500/50 font-bold";
                                                iconStyle = "text-teal-700";
                                                activeBarStyle = "bg-teal-600";
                                            }
                                        } else {
                                            if (isDark) {
                                                buttonStyle = "bg-transparent text-slate-300 border-transparent hover:bg-white/[0.06] hover:text-white font-medium";
                                                iconStyle = "text-slate-400 group-hover:text-teal-300";
                                            } else {
                                                buttonStyle = "bg-transparent text-slate-700 border-transparent hover:bg-slate-100 hover:text-slate-950 font-medium";
                                                iconStyle = "text-slate-500 group-hover:text-teal-700";
                                            }
                                        }

                                        return (
                                            <div key={item.id} className="relative group">
                                                {isSidebarCollapsed && isPinned && (
                                                    <span className="absolute top-1 right-1 w-1.5 h-1.5 rounded-full bg-amber-400 z-20" />
                                                )}
                                                
                                                <div 
                                                    role="button"
                                                    tabIndex={0}
                                                    onMouseEnter={() => preloadTab(item.id)}
                                                    onTouchStart={() => preloadTab(item.id)}
                                                    onFocus={() => preloadTab(item.id)}
                                                    onClick={() => { 
                                                        if (item.action) { item.action(); setMobileMenuOpen(false); }
                                                        else { handleNavigateTab(item.id); setMobileMenuOpen(false); }
                                                    }} 
                                                    onKeyDown={(e) => {
                                                        if (e.key === 'Enter' || e.key === ' ') {
                                                            e.preventDefault();
                                                            if (item.action) { item.action(); setMobileMenuOpen(false); }
                                                            else { handleNavigateTab(item.id); setMobileMenuOpen(false); }
                                                        }
                                                    }}
                                                    className={`relative w-full flex items-center cursor-pointer select-none ${isSidebarCollapsed ? 'justify-center p-2.5' : 'justify-between px-3 py-2'} rounded-xl text-[13px] transition-colors duration-150 border ${buttonStyle}`}
                                                    title={isSidebarCollapsed ? item.label : ''}
                                                >
                                                    {isItemActive && (
                                                        <span className={`absolute left-0 inset-y-1.5 w-1 rounded-r-full ${activeBarStyle}`} />
                                                    )}

                                                    <div className="flex items-center gap-2.5 min-w-0">
                                                        <div className="relative shrink-0">
                                                            <item.icon className={`w-4 h-4 transition-colors ${iconStyle}`} />
                                                            {item.id === 'DAILY_TASKS' && dailyTaskBadgeCount > 0 && isSidebarCollapsed && (
                                                                <span className="absolute -top-1.5 -right-1.5 min-w-[16px] h-[16px] px-1 rounded-full bg-rose-500 text-white font-mono text-[9px] font-bold flex items-center justify-center tabular-nums">
                                                                    {dailyTaskBadgeCount > 99 ? '99+' : dailyTaskBadgeCount}
                                                                </span>
                                                            )}
                                                        </div>
                                                        {!isSidebarCollapsed && (
                                                            <div className="flex items-center gap-1.5 min-w-0">
                                                                <span className="truncate leading-snug">
                                                                    {item.label}
                                                                </span>
                                                                {item.id === 'DAILY_TASKS' && dailyTaskBadgeCount > 0 && (
                                                                    <span className="px-1.5 py-0.5 rounded-md bg-rose-500 text-white font-mono text-[10px] font-bold shrink-0 tabular-nums leading-none">
                                                                        {dailyTaskBadgeCount > 99 ? '99+' : dailyTaskBadgeCount}
                                                                    </span>
                                                                )}
                                                            </div>
                                                        )}
                                                    </div>
                                                    
                                                    {!isSidebarCollapsed && (
                                                        <button
                                                            type="button"
                                                            onClick={(e) => togglePin(item.id, e)}
                                                            className={`p-1 rounded-md transition-opacity shrink-0 cursor-pointer ${
                                                                isPinned 
                                                                    ? 'text-amber-500 opacity-100' 
                                                                    : 'opacity-0 group-hover:opacity-100 text-slate-400 hover:text-amber-500'
                                                            }`}
                                                            title={isPinned ? "Unpin item" : "Pin item to top"}
                                                        >
                                                            <Pin className={`w-3.5 h-3.5 ${isPinned ? 'fill-amber-400 rotate-45' : ''}`} />
                                                        </button>
                                                    )}
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                                );
                            })}
                        </nav>
                    </div>
                    
                    <div className={`mt-auto pt-3 border-t space-y-2 ${isDark ? 'border-white/10' : 'border-slate-200'}`}>
                        <div className="flex gap-2">
                            <button 
                                type="button"
                                onClick={() => setIsSidebarCollapsed(!isSidebarCollapsed)}
                                className={`hidden lg:flex items-center justify-center p-2 rounded-lg transition-colors border cursor-pointer ${
                                    isDark
                                        ? 'bg-white/5 hover:bg-white/10 text-slate-300 border-white/10'
                                        : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
                                } ${isSidebarCollapsed ? 'w-full' : 'flex-1'}`}
                                title={isSidebarCollapsed ? "Expand Menu" : "Collapse Menu"}
                            >
                                {isSidebarCollapsed ? <ChevronRight className="w-4 h-4" /> : <ArrowLeftRight className="w-4 h-4" />}
                            </button>
                            
                            {!isSidebarCollapsed && (
                                <button 
                                    type="button"
                                    onClick={() => cycleTheme()}
                                    className={`hidden lg:flex items-center justify-center gap-1.5 p-2 rounded-lg transition-colors flex-1 border text-xs font-semibold cursor-pointer ${
                                        isDark
                                            ? 'bg-white/5 hover:bg-white/10 text-slate-200 border-white/10'
                                            : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
                                    }`}
                                    title="Switch Theme"
                                >
                                    <Palette className="w-4 h-4 text-teal-500" />
                                    <span>Theme</span>
                                </button>
                            )}
                        </div>

                        <Button variant="secondary" theme={theme} className={`w-full py-2.5 rounded-xl text-xs font-bold hover:bg-rose-500/15 hover:text-rose-500 ${isSidebarCollapsed ? 'px-0 justify-center' : ''}`} onClick={handleLogoutFromMini}>
                            <LogOut className="w-4 h-4" /> 
                            {!isSidebarCollapsed && <span>Log Out</span>}
                        </Button>
                    </div>
                </div>
            </aside>

            <main ref={mainScrollContainerRef} className="flex-1 w-full max-w-full min-w-0 overflow-y-auto overflow-x-clip h-full min-h-0 custom-scrollbar relative" style={{ WebkitOverflowScrolling: 'touch', touchAction: 'pan-y' }}>
                <header className={`sticky top-0 z-40 border-b min-h-[56px] sm:min-h-[68px] flex flex-col justify-center transition-colors duration-200 ${headerBg} w-full max-w-full`}>
                    {/* Top accent hairline */}
                    <div className={`h-[2px] w-full ${
                        theme === 'ROYAL' 
                            ? 'bg-gradient-to-r from-transparent via-[#D4AF37] to-transparent' 
                            : theme === 'LUXURY'
                                ? 'bg-gradient-to-r from-transparent via-amber-400 to-transparent'
                                : isDark
                                    ? 'bg-gradient-to-r from-transparent via-cyan-400 to-transparent'
                                    : 'bg-gradient-to-r from-transparent via-teal-600 to-transparent'
                    }`} />
                    
                    <div className={`px-2 sm:px-5 py-1.5 sm:py-2.5 ${screenDpWidth !== 'FULL' ? 'max-w-[500px] mx-auto' : 'w-full max-w-full'} min-w-0 flex items-center justify-between gap-1.5 sm:gap-3 transition-all duration-200`}>
                        {/* LEFT SECTION: Back Action + Slide Menu Button + Clean Readable Title */}
                        <div className="flex items-center gap-1.5 sm:gap-3 min-w-0 flex-1">
                            {/* Contextual Back Button whenever not on Home Root */}
                            {(activeTab !== 'DASHBOARD' || tabHistory.length > 0) && (
                                <button
                                    id="btn-header-back-action"
                                    type="button"
                                    onClick={() => NavigationManager.handleBack()}
                                    className={`flex items-center justify-center gap-1 w-9 h-9 sm:w-auto sm:h-auto sm:px-3 sm:py-2 rounded-xl border text-[11px] font-black uppercase tracking-wider transition-all duration-150 cursor-pointer active:scale-95 shadow-xs shrink-0 ${
                                        theme === 'ROYAL'
                                            ? 'bg-[#D4AF37]/20 border-[#D4AF37]/50 text-[#FFE885] hover:bg-[#D4AF37]/30'
                                            : theme === 'LUXURY'
                                                ? 'bg-amber-500/20 border-amber-500/50 text-amber-200 hover:bg-amber-500/30'
                                                : isDark
                                                    ? 'bg-cyan-500/20 border-cyan-500/50 text-cyan-200 hover:bg-cyan-500/30'
                                                    : 'bg-slate-100 border-slate-300 text-slate-800 hover:bg-slate-200'
                                    }`}
                                    title="Back (वापस जाएं)"
                                >
                                    <ArrowLeft className="w-4 h-4 stroke-[2.5]" />
                                    <span className="hidden sm:inline font-mono">BACK</span>
                                </button>
                            )}

                            {/* Slide Drawer Menu Button */}
                            <button 
                                id="btn-header-slidebar-menu"
                                type="button"
                                onClick={() => setMobileMenuOpen(true)} 
                                className={`lg:hidden relative w-9 h-9 sm:w-auto sm:h-auto sm:px-3 sm:py-2 rounded-xl border transition-all duration-150 shrink-0 cursor-pointer flex items-center justify-center gap-1.5 select-none active:scale-95 ${
                                    theme === 'ROYAL' 
                                        ? 'bg-[#001440] border-[#D4AF37]/70 text-[#FFE885] shadow-xs font-black' 
                                        : theme === 'LUXURY'
                                            ? 'bg-neutral-900 border-amber-400/70 text-amber-200 shadow-xs font-black'
                                            : isDark 
                                                ? 'bg-zinc-900 border-teal-500/50 text-teal-300 shadow-xs font-black' 
                                                : 'bg-teal-600 border-teal-700 text-white shadow-xs font-black'
                                }`}
                                title="Open Menu (मेनू खोलें)"
                            >
                                <Menu className="w-4.5 h-4.5 stroke-[2.5] shrink-0" />
                                <span className="hidden xs:inline text-[11px] font-black uppercase tracking-wider font-mono">MENU</span>
                            </button>

                            {/* Active Tab Icon (Tablet & Desktop) */}
                            <div className={`hidden sm:flex p-2 rounded-xl border shrink-0 shadow-xs ${
                                theme === 'ROYAL'
                                    ? 'bg-[#D4AF37]/20 border-[#D4AF37]/40 text-[#D4AF37]'
                                    : theme === 'LUXURY'
                                        ? 'bg-amber-500/20 border-amber-500/40 text-amber-400'
                                        : isDark
                                            ? 'bg-cyan-500/20 border-cyan-500/40 text-cyan-300'
                                            : 'bg-teal-50 border-teal-300 text-teal-700'
                            }`}>
                                <activeNavInfo.icon className="w-4 h-4 stroke-[2.2]" />
                            </div>

                            {/* Clean Breadcrumbs (sm+) & Single-Line Readable Title */}
                            <div className="min-w-0 flex-1">
                                <div className="hidden sm:flex items-center gap-1.5 text-[9.5px] font-mono uppercase tracking-wider opacity-70 leading-none mb-1">
                                    <span className="truncate">{activeNavInfo.group}</span>
                                    <span className="opacity-40">/</span>
                                    <span className={`font-black truncate ${
                                        theme === 'ROYAL' ? 'text-[#D4AF37]' :
                                        theme === 'LUXURY' ? 'text-amber-400' :
                                        isDark ? 'text-cyan-400' : 'text-teal-700'
                                    }`}>{activeNavInfo.label}</span>
                                </div>
                                <h2 className={`text-[13px] sm:text-base md:text-lg font-black uppercase tracking-tight leading-tight truncate ${
                                    theme === 'ROYAL' 
                                        ? 'text-[#FFFBEB]' 
                                        : theme === 'LUXURY' 
                                            ? 'text-amber-200' 
                                            : isDark 
                                                ? 'text-white' 
                                                : 'text-slate-900'
                                }`}>
                                    {activeNavInfo.label}
                                </h2>
                                <p className="sm:hidden text-[9px] font-mono uppercase tracking-wider opacity-60 truncate leading-none mt-0.5">
                                    {activeNavInfo.group}
                                </p>
                            </div>
                        </div>

                        {/* CENTER SECTION: Live IST Clock & Global Search (⌘K) - Desktop */}
                        <div className="hidden lg:flex items-center gap-2 shrink-0">
                            <LiveISTClockCapsule />
                            <button
                                id="btn-header-command-palette"
                                type="button"
                                onClick={() => setIsCommandPaletteOpen(true)}
                                className={`flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs transition-colors cursor-pointer ${
                                    isDark
                                        ? 'border-white/10 bg-white/5 hover:border-teal-400/50 hover:bg-white/10 text-slate-300'
                                        : 'border-slate-200 bg-slate-100/80 hover:border-teal-500/50 hover:bg-white text-slate-600'
                                }`}
                                title="Quick Search (⌘K / Ctrl+K)"
                            >
                                <Search className="w-3.5 h-3.5 text-teal-500" />
                                <span className="text-xs font-medium">Search...</span>
                                <kbd className={`px-1.5 py-0.5 rounded text-[10px] font-mono font-semibold ${isDark ? 'bg-white/10 text-slate-300' : 'bg-slate-200 text-slate-600'}`}>⌘K</kbd>
                            </button>
                        </div>

                        {/* RIGHT SECTION: Ergonomic Mobile Controls + Desktop Control Hub */}
                        <div className="flex items-center gap-1 sm:gap-2 shrink-0">
                            {/* Direct Home Shortcut on Sub-Tabs */}
                            {activeTab !== 'DASHBOARD' && (
                                <button
                                    id="btn-header-home-shortcut"
                                    type="button"
                                    onClick={handleGoHome}
                                    className={`w-9 h-9 sm:w-auto sm:px-2.5 sm:py-1.5 rounded-xl border flex items-center justify-center gap-1 transition-all cursor-pointer active:scale-95 ${
                                        isDark
                                            ? 'bg-white/5 border-white/10 text-slate-300 hover:text-white hover:border-teal-400/50'
                                            : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50 shadow-xs'
                                    }`}
                                    title="Go to Home Dashboard (मुख्य डैशबोर्ड)"
                                >
                                    <Home className="w-4 h-4 text-teal-500" />
                                    <span className="hidden md:inline text-[10px] font-black uppercase font-mono">Home</span>
                                </button>
                            )}

                            {/* Mobile & Tablet Command Search Trigger */}
                            <button
                                id="btn-mobile-command-search"
                                type="button"
                                onClick={() => setIsCommandPaletteOpen(true)}
                                className={`lg:hidden w-9 h-9 rounded-xl border flex items-center justify-center transition-all cursor-pointer active:scale-95 ${
                                    isDark
                                        ? 'border-white/10 bg-white/5 hover:border-teal-400 text-teal-300'
                                        : 'border-slate-200 bg-white hover:border-teal-500 text-teal-700 shadow-xs'
                                }`}
                                title="Search modules, seats & members"
                            >
                                <Search className="w-4 h-4" />
                            </button>

                            {/* Live Online Check & Cloud Sync Indicator (Staff Only) */}
                            {user?.role !== Role.USER && (
                                <HeaderSyncProgressButton
                                    theme={theme}
                                    isActive={activeTab === 'ONLINE_SYNC_DASHBOARD'}
                                    pendingOutboxCount={syncQueueStatus.pendingCount}
                                    onOpenDashboard={handleOpenOnlineSync}
                                />
                            )}

                            {/* User Profile Avatar Pill */}
                            <button
                                type="button"
                                onClick={() => handleNavigateTab('MY_PROFILE')}
                                className={`flex items-center justify-center gap-2 w-9 h-9 sm:w-auto sm:h-auto sm:p-1 sm:pr-2.5 rounded-xl border transition-all duration-150 cursor-pointer shrink-0 ${
                                    activeTab === 'MY_PROFILE'
                                        ? 'bg-teal-500/20 border-teal-400 text-teal-300'
                                        : isDark
                                            ? 'bg-white/5 border-white/10 hover:bg-white/10 hover:border-teal-500/40'
                                            : 'bg-white border-slate-200 hover:bg-slate-50 shadow-xs'
                                }`}
                                title={`Open Profile: ${user.name || 'User'} (${user.role})`}
                            >
                                {user.photoUrl ? (
                                    <img
                                        src={convertGoogleDriveUrlToDirect(user.photoUrl)}
                                        alt={user.name || 'User'}
                                        referrerPolicy="no-referrer"
                                        className="w-7 h-7 rounded-lg object-cover border border-teal-400/50 shrink-0"
                                    />
                                ) : (
                                    <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-teal-600 to-indigo-600 flex items-center justify-center text-white text-[11px] font-black font-mono shrink-0">
                                        {user.name?.charAt(0)?.toUpperCase() || 'U'}
                                    </div>
                                )}
                                <div className="text-left leading-none hidden sm:block">
                                    <div className="text-[11px] font-black max-w-[95px] truncate">
                                        {user.name || 'User'}
                                    </div>
                                    <span className="text-[8px] font-mono font-bold uppercase opacity-65">
                                        {user.role}
                                    </span>
                                </div>
                            </button>

                            {/* 1-Click Fast Theme Cycle Switcher (sm+ in header; also inside MiniSettingsMenu on mobile) */}
                            <button
                                id="btn-header-theme-toggle"
                                type="button"
                                onClick={() => cycleTheme()}
                                className={`hidden sm:flex items-center justify-center p-2 rounded-xl border transition-all cursor-pointer select-none active:scale-95 ${
                                    theme === 'ROYAL'
                                        ? 'bg-[#D4AF37]/20 border-[#D4AF37]/50 text-[#FFE885] hover:bg-[#D4AF37]/30'
                                        : theme === 'LUXURY'
                                            ? 'bg-amber-500/20 border-amber-500/50 text-amber-200 hover:bg-amber-500/30'
                                            : isDark
                                                ? 'bg-white/5 border-white/10 text-cyan-300 hover:text-white'
                                                : 'bg-white border-slate-200 text-slate-700 hover:text-teal-700 shadow-xs'
                                }`}
                                title={`Visual Theme: ${theme} (Click to switch)`}
                            >
                                {theme === 'ROYAL' ? <Sparkles className="w-4 h-4 text-[#FFE885]" /> :
                                 theme === 'LUXURY' ? <Sparkles className="w-4 h-4 text-amber-400" /> :
                                 theme === 'DARK' ? <Moon className="w-4 h-4 text-cyan-400" /> :
                                 theme === 'LIGHT' ? <Sun className="w-4 h-4 text-amber-500" /> :
                                 <Palette className="w-4 h-4 text-purple-400" />}
                            </button>

                            {/* PERSISTENT STAFF NOTIFICATION CENTER & QUICK LAUNCH DRAWER */}
                            {user?.role !== Role.USER && (
                                <div className="relative">
                                    <button
                                        id="btn-header-staff-notifications"
                                        type="button"
                                        onClick={() => setIsStaffNotifDrawerOpen(prev => !prev)}
                                        className={`relative w-9 h-9 sm:w-auto sm:h-auto sm:p-2 rounded-xl border transition-all duration-150 flex items-center justify-center cursor-pointer select-none active:scale-95 ${
                                            isStaffNotifDrawerOpen
                                                ? 'bg-rose-500/20 border-rose-400 text-rose-400 shadow-xs'
                                                : dailyTaskBadgeCount > 0
                                                    ? isDark
                                                        ? 'bg-rose-500/15 border-rose-400/50 text-rose-300 hover:bg-rose-500/25'
                                                        : 'bg-rose-50 border-rose-300 text-rose-700 hover:bg-rose-100 shadow-xs'
                                                    : isDark
                                                        ? 'bg-white/5 border-white/10 text-slate-300 hover:text-white hover:bg-white/10'
                                                        : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50 shadow-xs'
                                        }`}
                                        title="Notifications & Quick Launch"
                                    >
                                        {dailyTaskBadgeCount > 0 ? (
                                            <BellRing className="w-4 h-4" />
                                        ) : (
                                            <Bell className="w-4 h-4" />
                                        )}
                                        {dailyTaskBadgeCount > 0 && (
                                            <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 text-white font-mono text-[9px] font-black flex items-center justify-center shadow border border-white/60 tabular-nums">
                                                {dailyTaskBadgeCount > 99 ? '99+' : dailyTaskBadgeCount}
                                            </span>
                                        )}
                                    </button>

                                    {isStaffNotifDrawerOpen && (() => {
                                        const baseList = staffNotifTab === 'UNSEEN' ? dailyTaskSummary.unseenItems : dailyTaskSummary.allItems;
                                        const countByKind = {
                                            ALL: baseList.length,
                                            EXPIRY: baseList.filter(i => i.kind === 'EXPIRY').length,
                                            FINANCE: baseList.filter(i => i.kind === 'FINANCE').length,
                                            APPROVAL: baseList.filter(i => i.kind === 'APPROVAL').length,
                                            TASK: baseList.filter(i => i.kind !== 'EXPIRY' && i.kind !== 'FINANCE' && i.kind !== 'APPROVAL').length,
                                        };
                                        const urgentCount = baseList.filter(i => i.priority === 'HIGH').length;
                                        const q = staffNotifSearch.trim().toLowerCase();
                                        const filteredNotifList = baseList.filter(i => {
                                            if (staffNotifUrgentOnly && i.priority !== 'HIGH') return false;
                                            if (staffNotifKindFilter !== 'ALL') {
                                                if (staffNotifKindFilter === 'TASK') {
                                                    if (i.kind === 'EXPIRY' || i.kind === 'FINANCE' || i.kind === 'APPROVAL') return false;
                                                } else if (i.kind !== staffNotifKindFilter) {
                                                    return false;
                                                }
                                            }
                                            if (q && !`${i.title} ${i.body} ${i.kind}`.toLowerCase().includes(q)) return false;
                                            return true;
                                        });
                                        const launchAndClose = (tab: string) => {
                                            setIsStaffNotifDrawerOpen(false);
                                            handleNavigateTab(tab);
                                        };
                                        const openNotifTarget = (kind: string) => {
                                            if (kind === 'EXPIRY') launchAndClose('EXPIRY');
                                            else if (kind === 'FINANCE') launchAndClose('FEE_INSTALLMENTS');
                                            else if (kind === 'APPROVAL') launchAndClose('APPROVALS');
                                            else launchAndClose('DAILY_TASKS');
                                        };
                                        const toggleNotifSound = () => {
                                            setNotifSoundEnabled(prev => {
                                                const next = !prev;
                                                try { localStorage.setItem('s100_notif_sound_v1', String(next)); } catch {}
                                                return next;
                                            });
                                        };
                                        const handleMarkAllSeenClick = () => {
                                            const ids = dailyTaskSummary.unseenItems.map(i => i.id);
                                            if (ids.length === 0) return;
                                            if (ids.length === 1) {
                                                markTaskNotificationsSeen(user.id, ids);
                                                return;
                                            }
                                            setDialogConfig({
                                                isOpen: true,
                                                type: 'CONFIRM',
                                                title: 'Mark All Seen?',
                                                message: `Clear ${ids.length} unread alerts?`,
                                                onConfirm: () => markTaskNotificationsSeen(user.id, ids)
                                            });
                                        };

                                        return (
                                            <>
                                                <div
                                                    aria-hidden="true"
                                                    onClick={() => setIsStaffNotifDrawerOpen(false)}
                                                    className="fixed inset-0 z-[115] bg-slate-950/55 backdrop-blur-md animate-in fade-in duration-150"
                                                />

                                                <div
                                                    role="dialog"
                                                    aria-label="Notifications"
                                                    className={`fixed sm:absolute right-2 sm:right-0 top-[58px] sm:top-full sm:mt-2 w-[calc(100vw-16px)] sm:w-[390px] max-h-[82vh] flex flex-col rounded-2xl border shadow-2xl z-[120] overflow-hidden animate-in fade-in zoom-in-95 duration-150 ${
                                                        isDark
                                                            ? 'bg-slate-950/95 border-white/15 text-slate-100'
                                                            : 'bg-white border-slate-200 text-slate-900'
                                                    }`}
                                                >
                                                    {/* Pro Header Bar */}
                                                    <div className={`px-3 py-2 border-b flex items-center justify-between gap-2 ${isDark ? 'border-white/10 bg-white/[0.03]' : 'border-slate-200 bg-slate-50/90'}`}>
                                                        <div className="flex items-center gap-2 min-w-0">
                                                            <div className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${dailyTaskSummary.unseenCount > 0 ? 'bg-rose-500/15 text-rose-500' : 'bg-teal-500/15 text-teal-500'}`}>
                                                                {dailyTaskSummary.unseenCount > 0 ? <BellRing className="w-3.5 h-3.5" /> : <Bell className="w-3.5 h-3.5" />}
                                                            </div>
                                                            <h3 className="text-xs font-black uppercase tracking-wider truncate">Notifications</h3>
                                                            {dailyTaskSummary.unseenCount > 0 && (
                                                                <span className="px-1.5 py-0.5 rounded-md bg-rose-600 text-white text-[9.5px] font-black tabular-nums">
                                                                    {dailyTaskSummary.unseenCount}
                                                                </span>
                                                            )}
                                                        </div>
                                                        <div className="flex items-center gap-1 shrink-0">
                                                            <button
                                                                type="button"
                                                                onClick={() => refreshData(false)}
                                                                className={`p-1.5 rounded-lg cursor-pointer transition-colors ${isDark ? 'hover:bg-white/10 text-slate-400 hover:text-white' : 'hover:bg-slate-200 text-slate-600'}`}
                                                                title="Refresh"
                                                            >
                                                                <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin text-teal-400' : ''}`} />
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={toggleNotifSound}
                                                                className={`p-1.5 rounded-lg cursor-pointer transition-colors ${
                                                                    notifSoundEnabled
                                                                        ? isDark ? 'bg-teal-500/15 text-teal-400 hover:bg-teal-500/25' : 'bg-teal-50 text-teal-700 hover:bg-teal-100'
                                                                        : isDark ? 'hover:bg-white/10 text-slate-500' : 'hover:bg-slate-200 text-slate-400'
                                                                }`}
                                                                title={notifSoundEnabled ? 'Sound On' : 'Muted'}
                                                            >
                                                                {notifSoundEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
                                                            </button>
                                                            {dailyTaskSummary.unseenItems.length > 0 && (
                                                                <button
                                                                    type="button"
                                                                    onClick={handleMarkAllSeenClick}
                                                                    className="p-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer transition-colors"
                                                                    title="Mark All Seen"
                                                                >
                                                                    <CheckCheck className="w-3.5 h-3.5" />
                                                                </button>
                                                            )}
                                                            <button
                                                                type="button"
                                                                onClick={() => setIsStaffNotifDrawerOpen(false)}
                                                                className={`p-1.5 rounded-lg cursor-pointer transition-colors ${isDark ? 'hover:bg-white/10 text-slate-400' : 'hover:bg-slate-200 text-slate-600'}`}
                                                                title="Close"
                                                            >
                                                                <X className="w-3.5 h-3.5" />
                                                            </button>
                                                        </div>
                                                    </div>

                                                    {/* Compact Controls: Unread/All + Urgent + Search + Category Tabs */}
                                                    <div className={`px-2.5 py-2 border-b space-y-1.5 ${isDark ? 'border-white/10' : 'border-slate-200'}`}>
                                                        <div className="flex items-center justify-between gap-1.5">
                                                            <div className={`inline-flex p-0.5 rounded-lg ${isDark ? 'bg-white/5' : 'bg-slate-100'}`}>
                                                                <button
                                                                    type="button"
                                                                    onClick={() => setStaffNotifTab('UNSEEN')}
                                                                    className={`px-2.5 py-1 rounded-md text-[10px] font-black uppercase cursor-pointer tabular-nums transition-colors ${
                                                                        staffNotifTab === 'UNSEEN'
                                                                            ? 'bg-rose-600 text-white shadow-xs'
                                                                            : isDark ? 'text-slate-400 hover:text-white' : 'text-slate-600 hover:text-slate-900'
                                                                    }`}
                                                                >
                                                                    Unread {dailyTaskSummary.unseenCount}
                                                                </button>
                                                                <button
                                                                    type="button"
                                                                    onClick={() => setStaffNotifTab('ALL')}
                                                                    className={`px-2.5 py-1 rounded-md text-[10px] font-black uppercase cursor-pointer tabular-nums transition-colors ${
                                                                        staffNotifTab === 'ALL'
                                                                            ? 'bg-teal-600 text-white shadow-xs'
                                                                            : isDark ? 'text-slate-400 hover:text-white' : 'text-slate-600 hover:text-slate-900'
                                                                    }`}
                                                                >
                                                                    All {dailyTaskSummary.todayTotalCount}
                                                                </button>
                                                            </div>
                                                            <button
                                                                type="button"
                                                                onClick={() => setStaffNotifUrgentOnly(v => !v)}
                                                                className={`px-2 py-1 rounded-lg text-[10px] font-black uppercase flex items-center gap-1 cursor-pointer border transition-all tabular-nums ${
                                                                    staffNotifUrgentOnly
                                                                        ? 'bg-rose-600 text-white border-rose-500'
                                                                        : isDark ? 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10' : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                                                                }`}
                                                            >
                                                                <Flame className="w-3 h-3" />
                                                                Urgent {urgentCount}
                                                            </button>
                                                        </div>

                                                        {(baseList.length > 3 || staffNotifSearch.length > 0) && (
                                                            <div className="relative">
                                                                <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 opacity-50 pointer-events-none" />
                                                                <input
                                                                    type="text"
                                                                    value={staffNotifSearch}
                                                                    onChange={(e) => setStaffNotifSearch(e.target.value)}
                                                                    placeholder="Search..."
                                                                    className={`w-full pl-8 pr-7 py-1.5 rounded-lg text-[11px] font-semibold outline-none border ${
                                                                        isDark
                                                                            ? 'bg-white/5 border-white/10 text-white placeholder:text-slate-500 focus:border-teal-500/60'
                                                                            : 'bg-slate-50 border-slate-200 text-slate-900 placeholder:text-slate-400 focus:border-teal-500'
                                                                    }`}
                                                                />
                                                                {staffNotifSearch && (
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => setStaffNotifSearch('')}
                                                                        className="absolute right-2 top-1/2 -translate-y-1/2 opacity-60 hover:opacity-100 cursor-pointer"
                                                                    >
                                                                        <X className="w-3 h-3" />
                                                                    </button>
                                                                )}
                                                            </div>
                                                        )}

                                                        <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
                                                            {([
                                                                { key: 'ALL', label: 'All' },
                                                                { key: 'EXPIRY', label: 'Expiry' },
                                                                { key: 'FINANCE', label: 'Dues' },
                                                                { key: 'APPROVAL', label: 'Approval' },
                                                                { key: 'TASK', label: 'Tasks' }
                                                            ] as const).map(({ key, label }) => (
                                                                <button
                                                                    key={key}
                                                                    type="button"
                                                                    onClick={() => setStaffNotifKindFilter(key)}
                                                                    className={`px-2 py-0.5 rounded-md text-[9.5px] font-black uppercase tracking-wide shrink-0 cursor-pointer transition-colors tabular-nums ${
                                                                        staffNotifKindFilter === key
                                                                            ? isDark
                                                                                ? 'bg-teal-500/25 text-teal-300 border border-teal-500/50'
                                                                                : 'bg-teal-50 text-teal-700 border border-teal-300'
                                                                            : isDark
                                                                                ? 'text-slate-400 hover:bg-white/5 border border-transparent'
                                                                                : 'text-slate-500 hover:bg-slate-100 border border-transparent'
                                                                    }`}
                                                                >
                                                                    {label} {countByKind[key] > 0 ? `(${countByKind[key]})` : ''}
                                                                </button>
                                                            ))}
                                                        </div>
                                                    </div>

                                                    {/* Clean Zero-Fluff Alerts List */}
                                                    <div className="flex-1 overflow-y-auto p-2 space-y-1.5 custom-scrollbar max-h-[275px]">
                                                        {filteredNotifList.length === 0 ? (
                                                            <div className="py-7 text-center opacity-60 text-[11px] font-bold">
                                                                No alerts
                                                            </div>
                                                        ) : (
                                                            filteredNotifList.slice(0, 30).map((item) => {
                                                                const isSeen = dailyTaskSummary.seenItems.some(s => s.id === item.id);
                                                                const combined = `${item.title || ''} ${item.body || ''}`;
                                                                const phoneMatch = combined.match(/\b([6-9]\d{9})\b/);
                                                                const phone = phoneMatch ? phoneMatch[1] : null;
                                                                const rupeeMatch = combined.match(/₹[\d,]+/);
                                                                const seatMatch = combined.match(/Seat\s*#?[A-Za-z0-9-]+/i);
                                                                const factChip = rupeeMatch?.[0] || seatMatch?.[0] || null;
                                                                const accentBar = item.priority === 'HIGH' && !isSeen
                                                                    ? 'bg-rose-500'
                                                                    : item.kind === 'EXPIRY' ? 'bg-amber-500'
                                                                    : item.kind === 'FINANCE' ? 'bg-emerald-500'
                                                                    : item.kind === 'APPROVAL' ? 'bg-purple-500'
                                                                    : 'bg-cyan-500';
                                                                return (
                                                                    <div
                                                                        key={item.id}
                                                                        onClick={() => openNotifTarget(item.kind)}
                                                                        className={`relative pl-3 pr-2 py-2 rounded-xl border transition-all cursor-pointer flex items-center justify-between gap-2 overflow-hidden ${
                                                                            item.priority === 'HIGH' && !isSeen
                                                                                ? isDark ? 'bg-rose-500/10 border-rose-500/35 hover:bg-rose-500/15' : 'bg-rose-50 border-rose-200 hover:bg-rose-100/70'
                                                                                : isDark ? 'bg-white/[0.035] border-white/10 hover:bg-white/[0.08]' : 'bg-slate-50/90 border-slate-200 hover:bg-slate-100'
                                                                        }`}
                                                                    >
                                                                        <span className={`absolute left-0 top-0 bottom-0 w-1 ${accentBar}`} />
                                                                        <div className="min-w-0 flex-1 flex items-center gap-1.5">
                                                                            <span className={`px-1.5 py-0.5 rounded text-[8.5px] font-black uppercase shrink-0 ${
                                                                                item.kind === 'EXPIRY' ? 'bg-amber-500/20 text-amber-500' :
                                                                                item.kind === 'FINANCE' ? 'bg-emerald-500/20 text-emerald-500' :
                                                                                item.kind === 'APPROVAL' ? 'bg-purple-500/20 text-purple-400' :
                                                                                'bg-cyan-500/20 text-cyan-400'
                                                                            }`}>
                                                                                {item.kind === 'FINANCE' ? 'DUE' : item.kind}
                                                                            </span>
                                                                            <span className="text-[11px] font-bold leading-tight truncate">{item.title}</span>
                                                                            {factChip && (
                                                                                <span className={`px-1.5 py-0.5 rounded text-[9px] font-black font-mono shrink-0 ${isDark ? 'bg-white/10 text-amber-300' : 'bg-slate-200 text-slate-800'}`}>
                                                                                    {factChip}
                                                                                </span>
                                                                            )}
                                                                        </div>
                                                                        <div className="flex items-center gap-1 shrink-0">
                                                                            {phone && (
                                                                                <>
                                                                                    <a
                                                                                        href={`tel:+91${phone}`}
                                                                                        onClick={(e) => e.stopPropagation()}
                                                                                        className="w-6 h-6 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 text-sky-500 flex items-center justify-center transition-colors"
                                                                                        title={`Call ${phone}`}
                                                                                    >
                                                                                        <PhoneCall className="w-3 h-3" />
                                                                                    </a>
                                                                                    <a
                                                                                        href={`https://wa.me/91${phone}`}
                                                                                        target="_blank"
                                                                                        rel="noopener noreferrer"
                                                                                        onClick={(e) => e.stopPropagation()}
                                                                                        className="w-6 h-6 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-500 flex items-center justify-center transition-colors"
                                                                                        title={`WhatsApp ${phone}`}
                                                                                    >
                                                                                        <MessageCircle className="w-3 h-3" />
                                                                                    </a>
                                                                                </>
                                                                            )}
                                                                            {!isSeen && (
                                                                                <button
                                                                                    type="button"
                                                                                    onClick={(e) => {
                                                                                        e.stopPropagation();
                                                                                        markTaskNotificationsSeen(user.id, [item.id]);
                                                                                    }}
                                                                                    className="w-6 h-6 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/35 border border-emerald-500/40 text-emerald-500 dark:text-emerald-400 flex items-center justify-center cursor-pointer transition-colors"
                                                                                    title="Mark Seen"
                                                                                >
                                                                                    <Check className="w-3.5 h-3.5" />
                                                                                </button>
                                                                            )}
                                                                        </div>
                                                                    </div>
                                                                );
                                                            })
                                                        )}
                                                    </div>

                                                    {/* Compact 4-Col Quick Launch Dock */}
                                                    <div className={`p-2 border-t ${isDark ? 'border-white/10 bg-white/[0.03]' : 'border-slate-200 bg-slate-50'}`}>
                                                        <div className="grid grid-cols-4 gap-1.5">
                                                            <button
                                                                type="button"
                                                                onClick={() => {
                                                                    setIsStaffNotifDrawerOpen(false);
                                                                    setIsAddMemberOpen(true);
                                                                }}
                                                                className="py-1.5 px-1 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-[9.5px] font-black flex flex-col items-center justify-center gap-0.5 cursor-pointer transition-all"
                                                            >
                                                                <UserPlus className="w-3.5 h-3.5" />
                                                                <span>Add</span>
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={() => launchAndClose('MEMBERSHIP_HUB')}
                                                                className="py-1.5 px-1 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-[9.5px] font-black flex flex-col items-center justify-center gap-0.5 cursor-pointer transition-all"
                                                            >
                                                                <Zap className="w-3.5 h-3.5" />
                                                                <span>Renew</span>
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={() => launchAndClose('IDENTITY_VERIFICATION')}
                                                                className={`py-1.5 px-1 rounded-xl border text-[9.5px] font-bold flex flex-col items-center justify-center gap-0.5 cursor-pointer transition-all ${isDark ? 'bg-white/5 border-white/10 hover:bg-white/10' : 'bg-white border-slate-200 hover:bg-slate-100'}`}
                                                            >
                                                                <UserCheck className="w-3.5 h-3.5 text-violet-400" />
                                                                <span>Check</span>
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={() => launchAndClose('DAILY_TASKS')}
                                                                className={`py-1.5 px-1 rounded-xl border text-[9.5px] font-bold flex flex-col items-center justify-center gap-0.5 cursor-pointer transition-all ${isDark ? 'bg-white/5 border-white/10 hover:bg-white/10' : 'bg-white border-slate-200 hover:bg-slate-100'}`}
                                                            >
                                                                <CheckSquare className="w-3.5 h-3.5 text-rose-400" />
                                                                <span>Tasks</span>
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={() => launchAndClose('FEE_INSTALLMENTS')}
                                                                className={`py-1.5 px-1 rounded-xl border text-[9.5px] font-bold flex flex-col items-center justify-center gap-0.5 cursor-pointer transition-all ${isDark ? 'bg-white/5 border-white/10 hover:bg-white/10' : 'bg-white border-slate-200 hover:bg-slate-100'}`}
                                                            >
                                                                <Coins className="w-3.5 h-3.5 text-amber-400" />
                                                                <span>Kist</span>
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={() => launchAndClose('AVAILABILITY')}
                                                                className={`py-1.5 px-1 rounded-xl border text-[9.5px] font-bold flex flex-col items-center justify-center gap-0.5 cursor-pointer transition-all ${isDark ? 'bg-white/5 border-white/10 hover:bg-white/10' : 'bg-white border-slate-200 hover:bg-slate-100'}`}
                                                            >
                                                                <Grid className="w-3.5 h-3.5 text-teal-400" />
                                                                <span>Seats</span>
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={() => launchAndClose('EXPIRY')}
                                                                className={`py-1.5 px-1 rounded-xl border text-[9.5px] font-bold flex flex-col items-center justify-center gap-0.5 cursor-pointer transition-all ${isDark ? 'bg-white/5 border-white/10 hover:bg-white/10' : 'bg-white border-slate-200 hover:bg-slate-100'}`}
                                                            >
                                                                <Clock className="w-3.5 h-3.5 text-orange-400" />
                                                                <span>Expiry</span>
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={() => launchAndClose('WHATSAPP_DISPATCH')}
                                                                className={`py-1.5 px-1 rounded-xl border text-[9.5px] font-bold flex flex-col items-center justify-center gap-0.5 cursor-pointer transition-all ${isDark ? 'bg-white/5 border-white/10 hover:bg-white/10' : 'bg-white border-slate-200 hover:bg-slate-100'}`}
                                                            >
                                                                <MessageCircle className="w-3.5 h-3.5 text-emerald-400" />
                                                                <span>WA Hub</span>
                                                            </button>
                                                        </div>
                                                    </div>
                                                </div>
                                            </>
                                        );
                                    })()}
                                </div>
                            )}

                            {/* MINI MENU / QUICK SETTINGS DROPDOWN */}
                            <div className="relative">
                                <button 
                                    id="btn-header-quick-settings"
                                    type="button"
                                    onClick={() => setIsMiniMenuOpen(!isMiniMenuOpen)} 
                                    className={`relative w-9 h-9 sm:w-auto sm:h-auto sm:p-2.5 rounded-xl sm:rounded-2xl border transition-all duration-200 flex items-center justify-center cursor-pointer select-none group active:scale-95 ${
                                        isMiniMenuOpen 
                                            ? theme === 'ROYAL'
                                                ? 'bg-[#D4AF37]/25 text-[#D4AF37] border-[#D4AF37]'
                                                : theme === 'LUXURY'
                                                    ? 'bg-amber-500/25 text-amber-300 border-amber-400'
                                                    : 'bg-cyan-500/25 text-cyan-200 border-cyan-400'
                                            : isDark
                                                ? 'bg-white/5 border-white/10 text-slate-300 hover:text-white hover:bg-white/10 shadow-xs'
                                                : 'bg-white border-slate-200 text-slate-700 hover:text-teal-600 hover:bg-slate-50 shadow-xs'
                                    }`}
                                    title="Quick Settings & Controls"
                                >
                                    <SlidersHorizontal className={`w-4 h-4 transition-transform duration-300 ${isMiniMenuOpen ? 'rotate-90 text-cyan-400' : ''}`} />
                                </button>

                                <MiniSettingsMenu
                                    isOpen={isMiniMenuOpen}
                                    onClose={handleCloseMiniMenu}
                                    theme={theme}
                                    isDark={isDark}
                                    user={user}
                                    syncQueuePendingCount={syncQueueStatus.pendingCount}
                                    isFullscreen={isFullscreen}
                                    isQuickDefragging={isQuickDefragging}
                                    screenDpWidth={screenDpWidth}
                                    onScreenDpWidthChange={handleScreenDpChange}
                                    is20_9Mode={is20_9Mode}
                                    onToggle20_9Mode={handleToggle20_9Mode}
                                    isOptimizedView={isOptimizedView}
                                    onToggleOptimizedView={handleToggleOptimizedView}
                                    autoPaddingMode={autoPaddingMode}
                                    onAutoPaddingModeChange={handleAutoPaddingChange}
                                    displayPrefs={displayPrefs}
                                    onUpdateDisplayPrefs={handleUpdateDisplayPrefs}
                                    onResetDisplayPrefs={handleResetDisplayPrefs}
                                    windowWidth={windowWidth}
                                    onCycleTheme={cycleTheme}
                                    onToggleFullscreen={toggleFullscreen}
                                    onQuickDefragment={handleQuickDefragment}
                                    onSelectTab={handleSelectTab}
                                    onOpenMenuCustomizer={handleOpenMenuCustomizer}
                                    onShare={handleShare}
                                    onLogout={handleLogoutFromMini}
                                    onReplayIntro={() => {
                                        handleCloseMiniMenu();
                                        handleReplayIntro();
                                    }}
                                />
                            </div>
                        </div>
                    </div>
                </header>

                <div 
                    id="main-app-content-container"
                    data-optimized-view={isOptimizedView ? "true" : "false"}
                    data-active-tab={activeTab}
                    data-auto-padding={autoPaddingMode}
                    style={{
                        padding: adaptivePadding.paddingCss,
                        display: isOptimizedView ? 'grid' : 'block',
                        gridTemplateColumns: isOptimizedView ? tabGridConfig.gridTemplateColumns : undefined,
                        gap: isOptimizedView ? adaptivePadding.gapCss : undefined,
                        alignItems: 'start',
                        width: '100%',
                        minWidth: 0,
                        ...dpViewportConfig.style
                    }}
                    className={`${currentPadding.mainPadClass} ${isOptimizedView ? `optimized-view-mode ${tabGridConfig.containerClassName}` : ''} w-full max-w-full min-w-0 overflow-x-clip pb-32 sm:pb-20 min-h-[calc(100dvh-100px)] transition-[max-width,padding] duration-200`}
                >
                    {screenDpWidth !== 'FULL' && (
                        <div className="col-span-full mb-2 px-2.5 py-1 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-between text-[9px] font-mono text-amber-600 dark:text-amber-400">
                            <div className="flex items-center gap-1.5">
                                <Smartphone className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                                <span className="font-extrabold uppercase tracking-wider">
                                    Screen Viewport: {screenDpWidth} DP ({dpViewportConfig.targetDp}px Mode)
                                    {dpViewportConfig.isScaled && ` • Fitted ${Math.round(dpViewportConfig.scale * 100)}%`}
                                </span>
                            </div>
                            <div className="flex items-center gap-1">
                                <button 
                                    onClick={() => handleScreenDpChange(screenDpWidth === '400' ? '500' : screenDpWidth === '500' ? '600' : '400')}
                                    className="px-2 py-0.5 rounded-md bg-amber-500/20 hover:bg-amber-500/30 text-[8.5px] font-black uppercase transition-all cursor-pointer"
                                    title="Switch to next DP mode"
                                >
                                    Cycle DP
                                </button>
                                <button 
                                    onClick={() => handleScreenDpChange('FULL')}
                                    className="px-2 py-0.5 rounded-md bg-black/10 dark:bg-white/10 hover:bg-black/20 text-[8.5px] font-black uppercase transition-all cursor-pointer text-slate-500 dark:text-slate-300"
                                    title="Reset to Full Responsive View"
                                >
                                    Full
                                </button>
                            </div>
                        </div>
                    )}

                    {/* Instant 0ms Dashboard Rendering */}
                    <div className="col-span-full w-full min-w-0">
                      <Suspense fallback={<UniversalDashboardSkeleton tab={activeTab} theme={theme} />}>
                    {activeTab === 'DASHBOARD' && (
                        <div className="block w-full">
                            <AdvancedWorkspaceHub 
                                theme={theme}
                                currentUser={user}
                                users={scopedUsersForCurrentRole}
                                seats={seats}
                                bookings={scopedBookingsForCurrentRole}
                                receiptBooks={receiptBooks}
                                broadcasts={broadcasts}
                                extensionRequests={extensionRequests}
                                onRefresh={refreshData}
                                setActiveTab={handleNavigateTab}
                                onAddMember={handleOpenAddMember}
                                onReplayIntro={handleReplayIntro}
                                appName={appName}
                                logs={logs}
                                dbStatus={dbStatus}
                                appSettings={appSettings}
                                notifications={notifications}
                                onUpdateAppName={setAppName}
                            />
                        </div>
                    )}
                    {activeTab === 'DAILY_TASKS' && (
                        <div className="block w-full">
                            <DailyTaskDashboard 
                                theme={theme} 
                                users={users} 
                                bookings={bookings} 
                                seats={seats} 
                                appSettings={appSettings} 
                                receiptBooks={receiptBooks} 
                                currentUser={user!} 
                                onRefresh={refreshData} 
                                setActiveTab={handleNavigateTab} 
                                seatHistory={seatHistory}
                                pmSeatHistory={pmSeatHistory}
                            />
                        </div>
                    )}
                    {activeTab === 'GOVERNANCE_MATRIX' && (
                        <div className="block w-full">
                            <MasterGovernancePanel theme={theme} appSettings={appSettings} onRefresh={refreshData} currentUser={user!} />
                        </div>
                    )}
                    {activeTab === 'ALLOCATION' && (
                        <div className="block w-full">
                            <SeatSelectSection 
                                theme={theme} 
                                users={users} 
                                seats={seats} 
                                bookings={bookings} 
                                onRefresh={refreshData} 
                                currentUser={user!} 
                                seatHistory={seatHistory}
                                pmSeatHistory={pmSeatHistory}
                            />
                        </div>
                    )}
                    {activeTab === 'GOVERNANCE' && (
                        <div className="block w-full">
                            <GovernanceDashboard theme={theme} users={users} bookings={bookings} onRefresh={refreshData} currentUser={user!} />
                        </div>
                    )}
                    {activeTab === 'CONTROL_APP' && (
                        <div className="block w-full">
                            <ControlApp theme={theme} currentUser={user!} appSettings={appSettings} onUpdate={refreshData} />
                        </div>
                    )}
                    {activeTab === 'PERSONAL_ID' && (
                        <div className="block w-full">
                            <IdentityReceiptView user={user!} bookings={bookings} seats={seats} theme={theme} appSettings={appSettings} />
                        </div>
                    )}
                    {activeTab === 'ALL_MEMBER_CARDS' && (
                        <div className="block w-full">
                            <AllMemberCardsView users={users} bookings={bookings} seats={seats} appSettings={appSettings} theme={theme} />
                        </div>
                    )}
                    {activeTab === 'RECEIPT_DOWNLOAD' && (
                        <div className="block w-full">
                            <ReceiptDownload user={user!} bookings={scopedBookingsForCurrentRole} users={scopedUsersForCurrentRole} seats={seats} receiptBooks={receiptBooks} theme={theme} appSettings={appSettings} />
                        </div>
                    )}
                    {activeTab === 'MEMBERSHIP_EXTENSION' && (
                        <div className="block w-full">
                            <MembershipExtensionView user={user!} bookings={bookings} appSettings={appSettings} theme={theme} onUpdate={refreshData} seats={seats} />
                        </div>
                    )}
                    {activeTab === 'IDENTITY_VERIFICATION' && (
                        <div className="block w-full">
                            <CheckingMembers users={users} bookings={bookings} theme={theme} currentUser={user || undefined} onRefresh={refreshData} />
                        </div>
                    )}
                    {activeTab === 'SEAT_AUDIT' && (
                        <div className="block w-full">
                            <Seatchecking 
                                users={users} 
                                seats={seats} 
                                bookings={bookings} 
                                theme={theme} 
                                currentUser={user!} 
                                onRefresh={refreshData} 
                                seatHistory={seatHistory}
                                pmSeatHistory={pmSeatHistory}
                            />
                        </div>
                    )}
                    {activeTab === 'SEAT_HISTORY' && user?.role !== Role.USER && (
                        <div className="block w-full">
                            <SeatHistoryDashboard 
                                currentUser={user!} 
                                allUsers={users} 
                                seats={seats} 
                                theme={theme} 
                                bookings={bookings}
                                onRefresh={refreshData}
                                appSettings={appSettings}
                                pmSeatHistory={pmSeatHistory}
                            />
                        </div>
                    )}
                    {activeTab === 'SEATS_ID' && (
                        <div className="block w-full">
                            <SeatsIdView seats={seats} theme={theme} />
                        </div>
                    )}
                    {activeTab === 'OMNI_SCAN' && (
                        <div className="block w-full">
                            <AllInOneDashboard users={users} seats={seats} bookings={bookings} theme={theme} onRefresh={refreshData} currentUser={user!} />
                        </div>
                    )}
                    {activeTab === 'ADMIN_OPERATIONS' && (
                        <div className="block w-full">
                            <AdminOperationsView 
                                users={users} 
                                seats={seats} 
                                receiptBooks={receiptBooks} 
                                theme={theme} 
                                onRefresh={refreshData} 
                                showDialog={(type, title, message, onConfirm) => setDialogConfig({ isOpen: true, type: type as any, title, message, onConfirm })} 
                                currentUser={user!} 
                            />
                        </div>
                    )}
                    {activeTab === 'STUDENT_REQUESTS' && (
                        <div className="block w-full">
                            <StudentRequestsApprovalDashboard currentUser={user!} theme={theme} seats={seats} users={users} bookings={bookings} onRefresh={refreshData} />
                        </div>
                    )}
                    {activeTab === 'APPROVALS' && (
                        <div className="block w-full">
                            <ApprovalDashboard 
                                users={users} 
                                bookings={bookings} 
                                receiptBooks={receiptBooks} 
                                theme={theme} 
                                currentUser={user!} 
                                onRefresh={refreshData} 
                                onOpenAddMember={() => setIsAddMemberOpen(true)}
                                seats={seats}
                                appSettings={appSettings}
                                setActiveTab={setActiveTab}
                                flexibleBookings={flexibleBookings}
                            />
                        </div>
                    )}
                    {activeTab === 'MEMBERSHIP_HUB' && (
                        <div className="block w-full">
                            <MembershipActivationHub 
                                users={users} 
                                bookings={bookings} 
                                seats={seats} 
                                theme={theme} 
                                currentUser={user!} 
                                onRefresh={refreshData} 
                                receiptBooks={receiptBooks} 
                                appSettings={appSettings}
                                initialMember={activationTargetMember}
                                onClearInitial={() => setActivationTargetMember(null)}
                                autoStartScanner={hubAutoScanner}
                                onClearAutoScanner={() => setHubAutoScanner(false)}
                                flexibleBookings={flexibleBookings}
                            />
                        </div>
                    )}
                    {activeTab === 'MEMBERSHIP_EDIT' && (
                        <div className="block w-full">
                            <MembershipEditDashboard 
                                currentUser={user!} 
                                theme={theme} 
                                appSettings={appSettings} 
                                setActiveTab={setActiveTab} 
                                setActivationTargetMember={setActivationTargetMember}
                                targetEditMember={membershipEditTargetMember}
                                onClearTargetEditMember={() => setMembershipEditTargetMember(null)}
                            />
                        </div>
                    )}
                    {activeTab === 'FEE_INSTALLMENTS' && (
                        <div className="block w-full">
                            <FeeInstallmentDashboard 
                                bookings={scopedBookingsForCurrentRole}
                                users={scopedUsersForCurrentRole}
                                seats={seats}
                                theme={theme}
                                currentUser={user!}
                                onRefresh={refreshData}
                                setActiveTab={handleNavigateTab}
                            />
                        </div>
                    )}
                    {activeTab === 'EXPIRY' && (
                        <div className="block w-full">
                            <ExpiryViewTp users={users} bookings={bookings} seats={seats} theme={theme} onRefresh={refreshData} appSettings={appSettings} currentUser={user!} pmSeatHistory={pmSeatHistory} />
                        </div>
                    )}
                    {activeTab === 'STUDENT_SEAT_PORTAL' && (
                        <div className="block w-full">
                            <StudentSeatPortal 
                                currentUser={user!} 
                                seats={seats} 
                                bookings={bookings} 
                                theme={theme} 
                                appSettings={appSettings} 
                                onRefresh={refreshData} 
                                setActiveTab={setActiveTab} 
                            />
                        </div>
                    )}
                    {activeTab === 'AVAILABILITY' && (
                        <div className="block w-full">
                            {user?.role === Role.USER ? (
                                <StudentSeatPortal 
                                    currentUser={user!} 
                                    seats={seats} 
                                    bookings={bookings} 
                                    theme={theme} 
                                    appSettings={appSettings} 
                                    onRefresh={refreshData} 
                                    setActiveTab={setActiveTab} 
                                />
                            ) : (
                                <SeatAvailability 
                                    seats={seats} 
                                    bookings={bookings} 
                                    flexibleBookings={flexibleBookings} 
                                    theme={theme} 
                                    currentUser={user} 
                                    onRefresh={refreshData} 
                                    users={users} 
                                    onOpenAddMember={(seat) => {
                                        setAdmissionTargetSeat(seat || null);
                                        setIsAddMemberOpen(true);
                                    }}
                                    onOpenActivationHub={(member, targetSeat) => {
                                        if (member) {
                                            const memberWithSeat = targetSeat 
                                                ? { ...member, targetSeatId: targetSeat.id, targetSeatNumber: targetSeat.seatNumber } 
                                                : member;
                                            setActivationTargetMember(memberWithSeat);
                                        }
                                        setActiveTab('MEMBERSHIP_HUB');
                                    }}
                                    setActiveTab={setActiveTab}
                                />
                            )}
                        </div>
                    )}
                    {activeTab === 'VACANCY_AUDIT_REPORT' && user?.role !== Role.USER && (
                        <div className="block w-full">
                            <VacancyAuditReportDashboard
                                theme={theme}
                                users={users}
                                seats={seats}
                                bookings={bookings}
                                appSettings={appSettings}
                                currentUser={user!}
                                onRefresh={refreshData}
                                onOpenActivation={(u) => {
                                    setActivationTargetMember(u);
                                    setActiveTab('MEMBERSHIP_HUB');
                                }}
                                onRenewMembership={(u) => {
                                    setActivationTargetMember(u);
                                    setActiveTab('MEMBERSHIP_HUB');
                                }}
                                onOpenAdmission={(seat) => {
                                    setAdmissionTargetSeat(seat || null);
                                    setIsAddMemberOpen(true);
                                }}
                            />
                        </div>
                    )}
                    {activeTab === 'WHATSAPP_DISPATCH' && (
                        <div className="block w-full">
                            <WhatsAppDispatchDashboard 
                                theme={theme} 
                                setTheme={setTheme}
                                users={users} 
                                bookings={bookings} 
                                seats={seats} 
                                appSettings={appSettings} 
                                currentUser={user!} 
                                onRefresh={refreshData} 
                                setActiveTab={setActiveTab}
                            />
                        </div>
                    )}
                    {activeTab === 'MESSENGER' && (
                        <div className="block w-full">
                            <Messenger currentUser={user!} theme={theme} onRefresh={refreshData} />
                        </div>
                    )}
                    {activeTab === 'FLEXIBLE_BOOKING' && (
                        <div className="block w-full">
                            <FlexibleBookingSystem 
                                theme={theme} 
                                currentUser={user!} 
                                users={user?.role === Role.USER ? users.filter(u => u.id === user.id || u.role !== Role.USER) : users} 
                                seats={seats} 
                                bookings={user?.role === Role.USER ? bookings.filter(b => b.userId === user.id) : bookings} 
                                flexibleBookings={user?.role === Role.USER ? flexibleBookings.filter(fb => fb.userId === user.id) : flexibleBookings} 
                                receiptBooks={receiptBooks} 
                                appSettings={appSettings} 
                                onRefresh={refreshData} 
                                adminConfigs={adminConfigs}
                            />
                        </div>
                    )}
                    {activeTab === 'FINANCE' && (
                        <div className="block w-full">
                            <IncomeDataView bookings={bookings} users={users} seats={seats} theme={theme as any} currentUser={user!} appSettings={appSettings} onRefresh={refreshData} />
                        </div>
                    )}
                    {activeTab === 'RECEIPTS' && (
                        <div className="block w-full">
                            <ReceiptBookDashboard bookings={bookings} users={users} seats={seats} theme={theme} currentUser={user!} onRefresh={refreshData} extensionRequests={extensionRequests} appSettings={appSettings} />
                        </div>
                    )}
                    {activeTab === 'SYSTEM_AUDIT' && (
                        <div className="block w-full">
                            <SystemAuditLog logs={logs} users={users} seats={seats} bookings={bookings} theme={theme} onRefresh={refreshData} />
                        </div>
                    )}
                    {activeTab === 'MEMBERS' && (
                        <div className="block w-full">
                            <MemberDirectoryView 
                                users={users} 
                                bookings={bookings} 
                                seats={seats} 
                                theme={theme} 
                                currentUser={user!} 
                                onEdit={(u) => { setEditingMember(u); setIsEditModalOpen(true); }} 
                                appSettings={appSettings} 
                                onOpenActivation={(u) => { setActivationTargetMember(u); handleNavigateTab('MEMBERSHIP_HUB'); }} 
                                onOpenMembershipEditor={(u) => { setMembershipEditTargetMember(u); handleNavigateTab('MEMBERSHIP_EDIT'); }}
                                onRefresh={refreshData} 
                            />
                        </div>
                    )}
                    {activeTab === 'LAYOUT' && (
                        <div className="block w-full">
                            <LayoutManager 
                                seats={seats} 
                                onUpdate={refreshData} 
                                theme={theme} 
                                showDialog={(t, title, msg, confirm) => setDialogConfig({isOpen: true, type: t as any, title, message: msg, onConfirm: confirm})} 
                                bookings={bookings} 
                                users={users} 
                                appSettings={appSettings} 
                            />
                        </div>
                    )}
                    {activeTab === 'SETTINGS' && (
                        <div className="block w-full">
                            <SettingsView 
                                theme={theme} 
                                currentUser={user} 
                                onUpdate={refreshData} 
                                onThemeSelect={setTheme} 
                                screenDpWidth={screenDpWidth}
                                onScreenDpWidthChange={handleScreenDpChange}
                                isOptimizedView={isOptimizedView}
                                onToggleOptimizedView={handleToggleOptimizedView}
                            />
                        </div>
                    )}
                    {activeTab === 'MY_PROFILE' && (
                        <div className="block w-full">
                            <YourDetailsView user={user!} theme={theme} onRefresh={refreshData} bookings={bookings} seats={seats} appSettings={appSettings} />
                        </div>
                    )}
                    {activeTab === 'ONLINE_SYNC_DASHBOARD' && user?.role !== Role.USER && (
                        <div className="block w-full">
                            <OnlineSyncDashboard
                                theme={theme}
                                currentUser={user!}
                                onRefreshData={refreshData}
                                onNavigateTab={handleNavigateTab}
                                onBack={handleGoHome}
                            />
                        </div>
                    )}
                    {activeTab === 'BACKUP_SYNC_HUB' && user?.role !== Role.USER && (
                        <div className="block w-full">
                            <BackupSyncHub 
                                theme={theme} 
                                currentUser={user!} 
                                onRefresh={refreshData} 
                                onBack={handleGoHome} 
                            />
                        </div>
                    )}
                    {activeTab === 'BACKUP_SYNC_HUB' && user?.role === Role.USER && (
                        <div className="block w-full">
                            <div className="p-8 text-center text-slate-400 font-mono">
                                <div className="p-6 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-rose-300 max-w-md mx-auto">
                                    <h3 className="font-bold text-base mb-1">Access Restricted / अनुमति प्रतिबंधित</h3>
                                    <p className="text-xs">Cloud Backup & Sync Hub केवल एडमिनिस्ट्रेटर व ओनर्स के लिए उपलब्ध है।</p>
                                    <button 
                                        onClick={handleGoHome}
                                        className="mt-4 px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold transition-all cursor-pointer"
                                    >
                                        डैशबोर्ड पर वापस जाएं
                                    </button>
                                </div>
                            </div>
                        </div>
                    )}
                    {activeTab === 'CUSTOMIZATION_HUB' && (
                        <div className="block w-full">
                            <CustomizationMasterHub 
                                currentUser={user!} 
                                appSettings={appSettings} 
                                theme={theme} 
                                setActiveTab={handleNavigateTab} 
                                onRefresh={refreshData} 
                            />
                        </div>
                    )}
                    {activeTab === 'APP_PERFORMANCE' && (
                        <div className="block w-full">
                            <AppPerformanceDashboard 
                                theme={theme} 
                                currentUser={user!} 
                                onRefresh={refreshData} 
                                setActiveTab={handleNavigateTab} 
                                onReplayIntro={handleReplayIntro} 
                            />
                        </div>
                    )}
                      </Suspense>
                    </div>
                </div>
            </main>

            {/* Navigation Menu Reorder & Visibility Customizer Modal */}
            <Suspense fallback={null}>
                {isMenuCustomizerOpen && (
                    <MenuCustomizerModal
                        isOpen={isMenuCustomizerOpen}
                        onClose={() => setIsMenuCustomizerOpen(false)}
                        items={customizableNavItems}
                        onSave={handleSaveMenuCustomization}
                        onReset={handleResetMenuCustomization}
                        theme={theme}
                    />
                )}
            </Suspense>

            {/* PWA Direct Installation Guide & Fallback Modal */}
            <InstallGuideModal
                isOpen={showInstallGuideModal}
                onClose={() => setShowInstallGuideModal(false)}
                onInstall={handleInstall}
                onMarkInstalled={handleMarkInstalled}
                theme={theme}
                canInstall={canInstall}
            />

            {/* Global Full-Page Student Photo & Details Lightbox Modal */}
            <StudentPhotoLightboxModal
                isOpen={isGlobalLightboxOpen}
                onClose={() => setIsGlobalLightboxOpen(false)}
                data={globalLightboxData}
                theme={theme}
                currentUserRole={user?.role}
                onEditMember={(u) => {
                    setEditingMember(u);
                    setIsEditModalOpen(true);
                }}
            />

            {/* Smart Back Action & Exit Warning Toast */}
            <AnimatePresence>
                {backToastMessage && (
                    <motion.div
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: 12 }}
                        transition={{ duration: 0.16 }}
                        className={`fixed left-1/2 -translate-x-1/2 z-[9999] pointer-events-none px-3 w-max max-w-[92vw] ${
                            isBottomNavVisibleNow ? 'bottom-[94px]' : 'bottom-6'
                        }`}
                    >
                        <div className="bg-slate-900/95 backdrop-blur-md text-white border border-white/15 px-4 py-2 rounded-2xl shadow-2xl flex items-center gap-2 text-xs font-semibold">
                            <span className="w-2 h-2 rounded-full bg-amber-400 shrink-0" />
                            <span className="truncate">{backToastMessage}</span>
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>

            {/* Lightweight Scroll-to-Top Button for Long Dashboards & Tables */}
            {showScrollTop && (
                <button
                    id="s100-scroll-top-btn"
                    type="button"
                    data-no-print="true"
                    onClick={handleScrollToTop}
                    aria-label="Scroll to top"
                    title="Back to top"
                    className={`fixed left-4 ${isBottomNavVisibleNow ? 'bottom-[120px]' : 'bottom-16 sm:bottom-12'} z-40 w-10 h-10 rounded-full border shadow-lg flex items-center justify-center transition-transform active:scale-95 cursor-pointer ${
                        theme === 'ROYAL'
                            ? 'bg-[#04102b]/95 border-[#D4AF37]/60 text-[#D4AF37] hover:bg-[#081b47]'
                            : theme === 'LUXURY'
                                ? 'bg-[#14110e]/95 border-amber-500/50 text-amber-400 hover:bg-[#1f1914]'
                                : isDark
                                    ? 'bg-slate-900/95 border-cyan-500/40 text-cyan-300 hover:bg-slate-800'
                                    : 'bg-white/95 border-slate-300 text-slate-700 hover:bg-slate-50'
                    }`}
                >
                    <ArrowUp className="w-4 h-4 stroke-[2.5]" />
                </button>
            )}

            {/* Customizable Floating Glass Bottom Navigation Dock with Expandable All-Menu Drawer */}
            <BottomNavigationBar
                theme={theme}
                config={bottomNavConfig}
                userRole={user?.role}
                appSettings={appSettings}
                activeTab={activeTab}
                onSelectTab={handleNavigateTab}
                onHomeDoubleTap={handleResetHomeNavigation}
                onOpenAddMember={isStaff ? handleOpenAddMember : undefined}
                onOpenBroadcast={isStaff ? handleOpenBroadcast : undefined}
                dailyTaskBadgeCount={dailyTaskBadgeCount}
                pendingApprovalCount={(bookings || []).filter(b => b.status === 'PENDING').length}
            />

            {/* Global Offline-First Cloud Synchronizer Status Strip (Cleanly Docked Above Bottom Navigation) */}
            <OfflineSyncBanner
                theme={theme}
                position="bottom"
                dockedAboveBottomNav={isBottomNavVisibleNow}
                bottomNavCompact={bottomNavConfig.compact}
            />
        </div>
    );
};


export default App;
