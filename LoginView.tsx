import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import {
    Loader2, User as UserIcon, Smartphone, Award, ShieldCheck,
    AlertCircle, Check, LogIn, ArrowRight, ArrowLeft, Eye, EyeOff,
    Database, Palette, CheckCircle2, KeyRound, RefreshCw,
    Download, Home, Sparkles, HelpCircle, X, MousePointerClick, Cpu, Fingerprint
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { User, Role, AppSettings } from './types';
import { MockDb } from './services/mockDb';
import { AppTheme, AlertDialog, DialogType, BrandLogo } from './UI';
import { AndroidBridge } from './services/AndroidBridge';
import memberHudBg from './src/assets/images/member_hud_chamber_1795661256428.jpg';
import { convertGoogleDriveUrlToDirect } from './src/utils/studentPhotoHelper';

interface LoginViewProps {
    onLogin: (u: User, remember?: boolean, enteredPin?: string) => void;
    theme: AppTheme;
    toggleTheme: () => void;
    dbStatus: boolean;
    isSyncing: boolean;
    appSettings: AppSettings | null;
    onOpenFrontPage?: () => void;
    onInstallApp?: () => void;
    canInstall?: boolean;
    isAppInstalled?: boolean;
}

type RoleCategory = 'MEMBER' | 'ADMIN' | 'AUTHORITY';

export const LoginView: React.FC<LoginViewProps> = ({
    onLogin,
    theme,
    toggleTheme,
    dbStatus,
    isSyncing: globalSyncing,
    appSettings,
    onOpenFrontPage,
    onInstallApp,
    canInstall = false,
    isAppInstalled = false
}) => {
    const [activeCategory, setActiveCategory] = useState<RoleCategory>('MEMBER');
    const [isLoading, setIsLoading] = useState(false);
    const [isFetching, setIsFetching] = useState(false);
    const [showPin, setShowPin] = useState(false);

    // Login Form State
    const [userId, setUserId] = useState('');
    const [pin, setPin] = useState('');
    const [mobileLookup, setMobileLookup] = useState('');
    const [inlinePinError, setInlinePinError] = useState<string | null>(null);
    const [autoSigningLabel, setAutoSigningLabel] = useState<string | null>(null);
    const [rememberMe, setRememberMe] = useState<boolean>(() => {
        try {
            const saved = localStorage.getItem('SUPER100_REMEMBER_LOGIN');
            if (saved !== null) return saved !== 'false';
        } catch {}
        return true;
    });

    const [allUsers, setAllUsers] = useState<User[]>(() => MockDb.getUsers());
    const autoAttemptedKeyRef = useRef<string>('');
    const isAuthenticatingRef = useRef<boolean>(false);

    // Interactive Login Tutorial State — shown ONLY for new/non-remembered users unless manually replayed
    const [showTutorial, setShowTutorial] = useState<boolean>(() => {
        try {
            const seen = localStorage.getItem('s100_login_tutorial_seen');
            const rememberedUser = localStorage.getItem('SUPER100_USER_ID');
            return !seen && !rememberedUser;
        } catch {
            return true;
        }
    });
    const [tutorialStep, setTutorialStep] = useState<0 | 1 | 2>(0);

    const dismissTutorial = useCallback(() => {
        setShowTutorial(false);
        try {
            localStorage.setItem('s100_login_tutorial_seen', '1');
        } catch {}
    }, []);

    const replayTutorial = useCallback(() => {
        setTutorialStep(0);
        setShowTutorial(true);
    }, []);

    const TUTORIAL_STEPS = [
        {
            title: '1. Mobile Number से तुरंत खोजें',
            subtitle: 'Type your 10-digit registered mobile number',
            hint: 'अपना 10 अंकों का मोबाइल नंबर लिखते ही आपका नाम और पद अपने आप चुन लिया जाएगा।',
            demoLabel: '98765 43210'
        },
        {
            title: '2. Role व Select Member Account चुनें',
            subtitle: 'Pick Student / Admin / Master, then choose your account',
            hint: 'मोबाइल नंबर के बिना लॉगिन करने के लिए ऊपर से अपनी भूमिका चुनें और नीचे सूची से अपना नाम चुनें।',
            demoLabel: 'Student → Rahul Sharma'
        },
        {
            title: '3. Security PIN से Auto Sign-In करें',
            subtitle: 'Enter 4 or 6 digit PIN — logs in automatically',
            hint: 'सही 4 या 6 अंकों का पिन डालते ही लॉगिन अपने आप हो जाएगा। "Remember my login" से अगली बार सीधे डैशबोर्ड खुलेगा।',
            demoLabel: '• • • •'
        }
    ];

    const [dialogConfig, setDialogConfig] = useState<{ isOpen: boolean; type: DialogType; title: string; message: string }>({
        isOpen: false,
        type: 'INFO',
        title: '',
        message: ''
    });

    const [isOnline, setIsOnline] = useState<boolean>(typeof navigator !== 'undefined' ? navigator.onLine : true);
    const [lastSyncTime, setLastSyncTime] = useState<string>(() => {
        const metrics = MockDb.getLastFetchMetrics();
        return metrics?.timestamp ? (metrics.timestamp.split('T')[1]?.substring(0, 8) || 'Live') : 'Live';
    });

    const refreshLocalUsers = useCallback(async () => {
        setIsFetching(true);
        try {
            await MockDb.fetchFromServerWithMetrics(true);
            setAllUsers(MockDb.getUsers());
            setLastSyncTime(new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
        } catch {
            setAllUsers(MockDb.getUsers());
        } finally {
            setIsFetching(false);
        }
    }, []);

    useEffect(() => {
        refreshLocalUsers();
    }, [globalSyncing, refreshLocalUsers]);

    useEffect(() => {
        const handleOnline = () => setIsOnline(true);
        const handleOffline = () => setIsOnline(false);
        window.addEventListener('online', handleOnline);
        window.addEventListener('offline', handleOffline);
        return () => {
            window.removeEventListener('online', handleOnline);
            window.removeEventListener('offline', handleOffline);
        };
    }, []);

    const activeUsers = useMemo(() => {
        return allUsers.filter(u => u && String(u.status || 'ACTIVE').trim().toUpperCase() === 'ACTIVE');
    }, [allUsers]);

    // Resolve user by 10-digit mobile number (or unique suffix match >= 4 digits)
    const phoneMatchedUser = useMemo(() => {
        const cleanLookup = mobileLookup.replace(/\D/g, '');
        if (cleanLookup.length < 4) return null;

        if (cleanLookup.length === 10) {
            return activeUsers.find(u => String(u.phone || '').replace(/\D/g, '').slice(-10) === cleanLookup) || null;
        }

        const tailMatches = activeUsers.filter(u => {
            const p = String(u.phone || '').replace(/\D/g, '').slice(-10);
            return p.endsWith(cleanLookup) || p.includes(cleanLookup);
        });
        return tailMatches.length === 1 ? tailMatches[0] : null;
    }, [mobileLookup, activeUsers]);

    // Sync category & selected userId when mobile lookup resolves a unique active account
    useEffect(() => {
        if (phoneMatchedUser) {
            setUserId(phoneMatchedUser.id);
            if (phoneMatchedUser.role === Role.MASTER || phoneMatchedUser.role === Role.OWNER) {
                setActiveCategory('AUTHORITY');
            } else if (phoneMatchedUser.role === Role.ADMIN) {
                setActiveCategory('ADMIN');
            } else {
                setActiveCategory('MEMBER');
            }
        }
    }, [phoneMatchedUser]);

    const filteredUsers = useMemo(() => {
        const seen = new Set<string>();
        return activeUsers
            .filter(u => {
                if (activeCategory === 'AUTHORITY') return u.role === Role.MASTER || u.role === Role.OWNER;
                if (activeCategory === 'ADMIN') return u.role === Role.ADMIN;
                return u.role === Role.USER;
            })
            .filter(u => {
                if (!u.id || seen.has(u.id)) return false;
                seen.add(u.id);
                return true;
            })
            .sort((a, b) => String(a.name || '').localeCompare(String(b.name || '')));
    }, [activeUsers, activeCategory]);

    const matchedUser = useMemo(() => {
        if (userId) {
            const byId = activeUsers.find(u => u.id === userId);
            if (byId) return byId;
        }
        return phoneMatchedUser;
    }, [userId, activeUsers, phoneMatchedUser]);

    const performLogin = useCallback(async (identifier: string, enteredPin: string, isAutoTrigger: boolean = false) => {
        if (!identifier || !enteredPin || isAuthenticatingRef.current) return;
        isAuthenticatingRef.current = true;
        setIsLoading(true);
        setInlinePinError(null);
        if (isAutoTrigger) {
            setAutoSigningLabel('PIN Verified • Signing In...');
        }

        try {
            const loggedInUser = await MockDb.login(identifier, enteredPin);
            if (loggedInUser) {
                try {
                    localStorage.setItem('SUPER100_REMEMBER_LOGIN', String(rememberMe));
                } catch {}
                onLogin(loggedInUser, rememberMe, enteredPin);
            } else {
                setAutoSigningLabel(null);
                setInlinePinError('गलत सुरक्षा पिन! कृपया सही 4 या 6 अंकों का पिन दर्ज करें।');
                if (!isAutoTrigger) {
                    setPin('');
                    if (typeof localStorage !== 'undefined') {
                        localStorage.removeItem('SUPER100_USER_ID');
                        localStorage.removeItem('SUPER100_AUTH_PIN');
                        localStorage.removeItem('SUPER100_USER_NAME');
                        localStorage.removeItem('SUPER100_USER_ROLE');
                    }
                    setDialogConfig({
                        isOpen: true,
                        type: 'ERROR',
                        title: 'प्रवेश अस्वीकृत (Access Denied)',
                        message: 'गलत सुरक्षा पिन! कृपया सही पिन दर्ज करें। सुरक्षा कारणों से विवरण पुनः जांचें।'
                    });
                }
                if (AndroidBridge.isAndroid()) {
                    AndroidBridge.vibrate(250);
                }
            }
        } finally {
            isAuthenticatingRef.current = false;
            setIsLoading(false);
        }
    }, [onLogin, rememberMe]);

    // Auto-Login immediately once complete valid 4-digit OR 6-digit PIN is entered
    useEffect(() => {
        const cleanPin = pin.replace(/\D/g, '');
        if (!matchedUser) {
            setInlinePinError(null);
            setAutoSigningLabel(null);
            return;
        }

        const expectedPin = String(matchedUser.pin ?? matchedUser.password ?? '').trim();
        if (!expectedPin) return;

        // Wait if PIN is shorter than expected (e.g., user typed 4 digits for a 6-digit PIN)
        if (cleanPin.length < expectedPin.length) {
            setInlinePinError(null);
            setAutoSigningLabel(null);
            return;
        }

        // Only auto-submit for standard complete 4-digit or 6-digit PINs (or exact expected PIN length)
        const isCompleteLength =
            cleanPin.length === expectedPin.length &&
            (cleanPin.length === 4 || cleanPin.length === 6 || cleanPin.length === expectedPin.length);

        if (isCompleteLength && cleanPin === expectedPin) {
            const attemptKey = `${matchedUser.id}:${cleanPin}`;
            if (autoAttemptedKeyRef.current !== attemptKey) {
                autoAttemptedKeyRef.current = attemptKey;
                performLogin(matchedUser.id, cleanPin, true);
            }
        } else if (cleanPin.length >= expectedPin.length && cleanPin !== expectedPin) {
            setAutoSigningLabel(null);
            setInlinePinError('गलत सुरक्षा पिन — कृपया दोबारा जांचें (Incorrect PIN)');
        }
    }, [pin, matchedUser, performLogin]);

    const handleFormSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        const cleanLookup = mobileLookup.replace(/\D/g, '');
        const loginIdentifier = matchedUser?.id || userId || (cleanLookup.length === 10 ? cleanLookup : '');
        const cleanPin = pin.replace(/\D/g, '');
        if (!loginIdentifier || !cleanPin) return;
        await performLogin(loginIdentifier, cleanPin, false);
    };

    const handleMobileChange = (val: string) => {
        const digits = val.replace(/\D/g, '').slice(0, 10);
        setMobileLookup(digits);
        setInlinePinError(null);
        autoAttemptedKeyRef.current = '';
        if (digits.length < 4 && phoneMatchedUser === null) {
            // Leave dropdown choice intact if user only cleared a short search, unless it was populated by phone
        }
    };

    const handleSelectUserChange = (nextId: string) => {
        setUserId(nextId);
        setInlinePinError(null);
        autoAttemptedKeyRef.current = '';
        // Clear mobile field so manual member selection works cleanly without mixing phone numbers
        if (mobileLookup) {
            setMobileLookup('');
        }
    };

    const handlePinChange = (val: string) => {
        const digits = val.replace(/\D/g, '').slice(0, 6);
        setPin(digits);
        setInlinePinError(null);
        if (digits.length === 0) {
            autoAttemptedKeyRef.current = '';
            setAutoSigningLabel(null);
        }
    };

    const isRoyal = theme === 'ROYAL';
    const isLuxury = theme === 'LUXURY';
    const isDark = theme === 'DARK' || isRoyal || isLuxury;

    const cleanMobileDigits = mobileLookup.replace(/\D/g, '');
    const noPhoneMatchNotice = cleanMobileDigits.length === 10 && !phoneMatchedUser && activeUsers.length > 0;
    const expectedPinLength = matchedUser ? String(matchedUser.pin ?? matchedUser.password ?? '').trim().length : 0;

    const pinSlotCount = expectedPinLength === 6 ? 6 : 4;

    return (
        <div className={`min-h-screen flex flex-col justify-between transition-colors duration-300 relative select-none overflow-x-hidden font-sans-modern ${
            isRoyal ? 'bg-[#02091d] text-amber-50' :
            isLuxury ? 'bg-[#0c0a09] text-neutral-100' :
            isDark ? 'bg-[#030914] text-slate-100' :
            'bg-slate-100 text-slate-900'
        }`}>
            {/* Cinematic Aerospace Sci-Fi Backdrop + Micro Grid */}
            <div className="fixed inset-0 z-0 pointer-events-none overflow-hidden">
                <img
                    src={memberHudBg}
                    alt=""
                    aria-hidden="true"
                    className={`w-full h-full object-cover object-center ${
                        isDark ? 'opacity-[0.28]' : 'opacity-[0.10]'
                    }`}
                />
                <div
                    className="absolute inset-0"
                    style={{
                        background: isDark
                            ? isRoyal
                                ? 'radial-gradient(circle at 50% 38%, rgba(12,35,92,0.55) 0%, rgba(2,9,29,0.92) 72%, rgba(1,6,20,0.98) 100%)'
                                : isLuxury
                                    ? 'radial-gradient(circle at 50% 38%, rgba(60,36,12,0.45) 0%, rgba(12,10,9,0.93) 72%, rgba(8,6,5,0.98) 100%)'
                                    : 'radial-gradient(circle at 50% 38%, rgba(8,51,68,0.52) 0%, rgba(3,9,20,0.92) 72%, rgba(2,6,14,0.98) 100%)'
                            : 'linear-gradient(135deg, rgba(248,250,252,0.94) 0%, rgba(240,253,250,0.88) 55%, rgba(241,245,249,0.95) 100%)'
                    }}
                />
                <div className={`absolute inset-0 ${isDark ? 'scifi-hud-grid opacity-75' : 'scifi-hud-grid-light opacity-65'}`} />
            </div>

            {/* Top Navigation Bar with Dedicated Side Install App Button */}
            <header className="w-full px-3 sm:px-6 py-3 flex items-center justify-between gap-2 z-30 max-w-7xl mx-auto">
                <div className="flex items-center gap-2.5 min-w-0">
                    <BrandLogo theme={theme} className="w-9 h-9 rounded-2xl shadow-md border border-cyan-400/30 shrink-0" />
                    <div className="min-w-0">
                        <h1 className="font-display text-sm sm:text-base font-black tracking-tight flex items-center gap-1.5 leading-tight truncate uppercase">
                            {appSettings?.app_name || 'Super 100 💯'}
                        </h1>
                        <p className="text-[9.5px] font-mono font-medium tracking-wider opacity-65 leading-none truncate uppercase">
                            Library Login Portal
                        </p>
                    </div>
                </div>

                <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                    {onInstallApp && (
                        <button
                            type="button"
                            onClick={onInstallApp}
                            className={`px-3 py-1.5 sm:py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors border ${
                                isAppInstalled
                                    ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-600 dark:text-emerald-300'
                                    : isRoyal
                                        ? 'bg-[#D4AF37] border-[#D4AF37] text-slate-950 hover:bg-[#e5c352]'
                                        : isLuxury
                                            ? 'bg-amber-500 border-amber-400 text-slate-950 hover:bg-amber-400'
                                            : 'bg-teal-600 border-teal-600 text-white hover:bg-teal-700'
                            }`}
                            title={isAppInstalled ? 'App Installed' : 'Install Super 100 App'}
                        >
                            {isAppInstalled ? (
                                <>
                                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                                    <span>Installed</span>
                                </>
                            ) : (
                                <>
                                    <Download className="w-3.5 h-3.5 shrink-0" />
                                    <span>{canInstall ? 'Install App' : 'Install App'}</span>
                                </>
                            )}
                        </button>
                    )}

                    <div className={`hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-xs font-medium whitespace-nowrap shrink-0 ${
                        isDark ? 'border-white/10 bg-white/5 text-slate-300' : 'border-slate-200 bg-white text-slate-600'
                    }`}>
                        <span className={`w-2 h-2 rounded-full ${dbStatus ? 'bg-emerald-500' : 'bg-amber-500'}`} />
                        <span>{dbStatus ? 'Online' : 'Offline Cache'}</span>
                    </div>

                    {onOpenFrontPage && (
                        <button
                            type="button"
                            onClick={onOpenFrontPage}
                            className={`p-2 rounded-xl border transition-colors cursor-pointer shrink-0 ${
                                isDark ? 'border-white/10 bg-white/5 hover:bg-white/10' : 'border-slate-200 bg-white hover:bg-slate-100'
                            }`}
                            title="Open Welcome Page"
                        >
                            <Home className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                        </button>
                    )}

                    <button
                        type="button"
                        onClick={toggleTheme}
                        className={`p-2 rounded-xl border transition-colors cursor-pointer shrink-0 ${
                            isDark ? 'border-white/10 bg-white/5 hover:bg-white/10' : 'border-slate-200 bg-white hover:bg-slate-100'
                        }`}
                        title={`Theme: ${theme}`}
                    >
                        <Palette className="w-4 h-4 text-amber-500 dark:text-amber-400" />
                    </button>
                </div>
            </header>

            <AlertDialog
                config={dialogConfig as any}
                onClose={() => setDialogConfig({ ...dialogConfig, isOpen: false })}
                theme={theme}
            />

            {/* Main Center Canvas */}
            <main className="flex-1 flex items-center justify-center px-3 sm:px-5 py-4 relative z-20">
                <section
                    className={`w-full max-w-[440px] rounded-2xl p-5 sm:p-6 shadow-xl border ${
                        isRoyal ? 'bg-[#081533] border-[#D4AF37]/35 text-amber-50' :
                        isLuxury ? 'bg-[#171411] border-amber-500/35 text-amber-100' :
                        isDark ? 'bg-slate-900 border-slate-800 text-slate-100' :
                        'bg-white border-slate-200 text-slate-900'
                    }`}
                >
                    {/* Header Row */}
                    <div className="flex items-center justify-between gap-3 mb-4 pb-3.5 border-b border-current/10">
                        <div className="flex items-center gap-3 min-w-0">
                            {matchedUser?.photoUrl ? (
                                <img
                                    src={convertGoogleDriveUrlToDirect(matchedUser.photoUrl)}
                                    alt={matchedUser.name}
                                    className="w-10 h-10 rounded-xl object-cover border border-emerald-500/50 shrink-0"
                                />
                            ) : (
                                <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border ${
                                    matchedUser
                                        ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/35'
                                        : 'bg-teal-500/15 text-teal-600 dark:text-teal-400 border-teal-500/30'
                                }`}>
                                    {matchedUser ? (
                                        <span className="font-display font-extrabold text-sm">{matchedUser.name?.charAt(0)?.toUpperCase()}</span>
                                    ) : (
                                        <Fingerprint className="w-5 h-5" />
                                    )}
                                </div>
                            )}

                            <div className="min-w-0">
                                <h2 className="font-display text-base sm:text-lg font-extrabold tracking-tight truncate">
                                    {matchedUser ? matchedUser.name : 'Sign In (लॉगिन करें)'}
                                </h2>
                                <p className="text-xs opacity-70 truncate">
                                    {matchedUser ? 'Account selected · Enter PIN below' : 'Enter mobile number or choose your name'}
                                </p>
                            </div>
                        </div>

                        <button
                            type="button"
                            onClick={showTutorial ? dismissTutorial : replayTutorial}
                            className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                                showTutorial
                                    ? 'bg-amber-500/15 border-amber-500/40 text-amber-700 dark:text-amber-300'
                                    : isDark
                                        ? 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10'
                                        : 'bg-slate-100 border-slate-200 text-slate-700 hover:bg-slate-200'
                            }`}
                            title="लॉगिन गाइड देखें / बंद करें"
                        >
                            <HelpCircle className="w-3.5 h-3.5" />
                            <span>{showTutorial ? 'Hide Guide' : 'Help'}</span>
                        </button>
                    </div>

                    {/* Interactive Step-by-Step Login Guide */}
                    {showTutorial && (
                        <div
                            className={`mb-4 p-3 rounded-xl border ${
                                isRoyal
                                    ? 'bg-[#001d5c] border-[#D4AF37]/50 text-amber-50'
                                    : isLuxury
                                        ? 'bg-amber-950/40 border-amber-500/40 text-amber-100'
                                        : isDark
                                            ? 'bg-teal-950/50 border-teal-500/35 text-teal-50'
                                            : 'bg-teal-50 border-teal-300 text-slate-900'
                            }`}
                        >
                            <div className="flex items-start justify-between gap-2 mb-1.5">
                                <div className="flex items-center gap-1.5">
                                    <span className="px-1.5 py-0.5 rounded bg-teal-600 text-white text-[10px] font-bold tabular-nums">
                                        Step {tutorialStep + 1}/3
                                    </span>
                                    <span className="text-xs font-bold leading-tight">
                                        {TUTORIAL_STEPS[tutorialStep].title}
                                    </span>
                                </div>
                                <button
                                    type="button"
                                    onClick={dismissTutorial}
                                    className="px-2 py-0.5 rounded-md bg-black/10 dark:bg-white/10 hover:bg-rose-500 hover:text-white text-[10px] font-bold flex items-center gap-1 cursor-pointer transition-colors shrink-0"
                                >
                                    <X className="w-3 h-3" />
                                    <span>Skip</span>
                                </button>
                            </div>

                            <p className="text-xs leading-snug opacity-90 mb-2.5">
                                {TUTORIAL_STEPS[tutorialStep].hint}
                            </p>

                            <div className="flex items-center justify-between gap-2 pt-2 border-t border-current/10">
                                <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold opacity-85">
                                    <MousePointerClick className="w-3.5 h-3.5 text-teal-500 shrink-0" />
                                    <span>{TUTORIAL_STEPS[tutorialStep].demoLabel}</span>
                                </span>

                                <div className="flex items-center gap-1.5">
                                    {tutorialStep > 0 && (
                                        <button
                                            type="button"
                                            onClick={() => setTutorialStep(prev => (prev - 1) as 0 | 1 | 2)}
                                            className="px-2.5 py-1 rounded-lg bg-black/10 dark:bg-white/10 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                                        >
                                            <ArrowLeft className="w-3 h-3" />
                                            <span>Back</span>
                                        </button>
                                    )}
                                    <button
                                        type="button"
                                        onClick={() => {
                                            if (tutorialStep < 2) {
                                                setTutorialStep(prev => (prev + 1) as 0 | 1 | 2);
                                            } else {
                                                dismissTutorial();
                                            }
                                        }}
                                        className="px-3 py-1 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                                    >
                                        <span>{tutorialStep < 2 ? 'Next' : 'Got It'}</span>
                                        {tutorialStep < 2 && <ArrowRight className="w-3 h-3" />}
                                    </button>
                                </div>
                            </div>
                        </div>
                    )}

                    <div className="space-y-3.5">
                        {/* Role Category Selector */}
                        <div className={`rounded-xl ${showTutorial && tutorialStep === 1 ? 'p-1.5 -m-1.5 ring-2 ring-teal-500 bg-teal-500/10' : ''}`}>
                            <label className="text-xs font-bold opacity-80 block mb-1.5">
                                Account Type (पद चुनें)
                            </label>
                            <div className="grid grid-cols-3 gap-2">
                                {[
                                    { id: 'MEMBER', label: 'Student', sub: 'Member', icon: UserIcon },
                                    { id: 'ADMIN', label: 'Admin', sub: 'Staff', icon: ShieldCheck },
                                    { id: 'AUTHORITY', label: 'Master', sub: 'Owner', icon: Award }
                                ].map((cat) => {
                                    const isSelected = activeCategory === cat.id;
                                    return (
                                        <button
                                            key={cat.id}
                                            type="button"
                                            onClick={() => {
                                                setActiveCategory(cat.id as RoleCategory);
                                                setUserId('');
                                                setMobileLookup('');
                                                setInlinePinError(null);
                                                autoAttemptedKeyRef.current = '';
                                            }}
                                            className={`py-2 px-2 rounded-xl border transition-colors text-center flex flex-col items-center gap-0.5 cursor-pointer ${
                                                isSelected
                                                    ? isRoyal
                                                        ? 'bg-[#D4AF37]/20 border-[#D4AF37] text-[#FFFBEB] font-bold'
                                                        : isLuxury
                                                            ? 'bg-amber-500/20 border-amber-400 text-amber-200 font-bold'
                                                            : isDark
                                                                ? 'bg-teal-500/20 border-teal-400 text-teal-200 font-bold'
                                                                : 'bg-teal-50 border-teal-600 text-teal-900 font-bold'
                                                    : isDark
                                                        ? 'border-white/10 bg-white/[0.03] text-slate-300 hover:bg-white/[0.07]'
                                                        : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                                            }`}
                                        >
                                            <cat.icon className="w-4 h-4" />
                                            <span className="text-xs font-bold">{cat.label}</span>
                                            <span className="text-[10px] opacity-70">{cat.sub}</span>
                                        </button>
                                    );
                                })}
                            </div>
                        </div>

                        {/* Compact Directory Sync Row */}
                        <div className={`px-3 py-2 rounded-xl border flex items-center justify-between gap-2 text-xs ${
                            isDark ? 'bg-white/[0.03] border-white/10' : 'bg-slate-50 border-slate-200'
                        }`}>
                            <div className="flex items-center gap-2 min-w-0">
                                <span className={`w-2 h-2 rounded-full shrink-0 ${
                                    (dbStatus && isOnline) ? 'bg-emerald-500' : isOnline ? 'bg-amber-500' : 'bg-rose-500'
                                }`} />
                                <span className="font-semibold truncate tabular-nums">
                                    {activeUsers.length > 0
                                        ? `${activeUsers.length} active accounts · ${lastSyncTime}`
                                        : isFetching
                                            ? 'Loading accounts...'
                                            : (dbStatus && isOnline) ? 'Connected' : 'Offline Mode'}
                                </span>
                            </div>
                            <button
                                type="button"
                                onClick={refreshLocalUsers}
                                disabled={isFetching}
                                className="text-[11px] px-2.5 py-1 rounded-lg bg-teal-500/15 text-teal-700 dark:text-teal-300 font-bold hover:bg-teal-500/25 transition-colors flex items-center gap-1 cursor-pointer disabled:opacity-50 shrink-0"
                                title="Refresh account list"
                            >
                                <RefreshCw className={`w-3 h-3 ${isFetching ? 'animate-spin' : ''}`} />
                                <span>{isFetching ? 'Syncing' : 'Refresh'}</span>
                            </button>
                        </div>

                        <form onSubmit={handleFormSubmit} className="space-y-3">
                            {/* Method 1: 10-Digit Mobile Number Input */}
                            <div className={`rounded-xl ${showTutorial && tutorialStep === 0 ? 'p-2 -m-1 ring-2 ring-teal-500 bg-teal-500/10' : ''}`}>
                                <div className="flex items-center justify-between mb-1">
                                    <label className="text-xs font-bold opacity-85">
                                        1. Mobile Number (मोबाइल नंबर)
                                    </label>
                                    <span className="text-[11px] opacity-65">
                                        {showTutorial && tutorialStep === 0 ? 'यहाँ 10 अंक लिखें' : 'or select name below'}
                                    </span>
                                </div>
                                <div className="relative">
                                    <div className="absolute left-3 top-1/2 -translate-y-1/2 opacity-50">
                                        <Smartphone className="w-4 h-4" />
                                    </div>
                                    <input
                                        type="tel"
                                        inputMode="numeric"
                                        placeholder="Enter 10-digit mobile number"
                                        maxLength={10}
                                        className={`w-full pl-9 pr-28 py-2.5 rounded-xl border text-sm font-semibold tabular-nums outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20 transition-colors ${
                                            isDark
                                                ? 'border-white/15 bg-black/30 text-white placeholder:text-slate-500'
                                                : 'border-slate-300 bg-white text-slate-900 placeholder:text-slate-400'
                                        }`}
                                        value={mobileLookup}
                                        onChange={e => handleMobileChange(e.target.value)}
                                    />
                                    {phoneMatchedUser && (
                                        <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1 text-emerald-700 dark:text-emerald-300 bg-emerald-500/15 px-2 py-0.5 rounded-lg text-[11px] font-bold border border-emerald-500/30 max-w-[115px] truncate">
                                            <Check className="w-3 h-3 shrink-0" />
                                            <span className="truncate">{phoneMatchedUser.name?.split(' ')[0]}</span>
                                        </div>
                                    )}
                                </div>
                                {noPhoneMatchNotice && (
                                    <p className="text-xs text-amber-600 dark:text-amber-400 font-semibold mt-1 flex items-center gap-1">
                                        <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                                        <span>इस मोबाइल नंबर का कोई सक्रिय खाता नहीं मिला</span>
                                    </p>
                                )}
                            </div>

                            {/* Method 2: Select Member Account Dropdown */}
                            <div className={`rounded-xl ${showTutorial && tutorialStep === 1 ? 'p-2 -m-1 ring-2 ring-teal-500 bg-teal-500/10' : ''}`}>
                                <div className="flex items-center justify-between mb-1">
                                    <label className="text-xs font-bold opacity-85">
                                        2. Select Name ({filteredUsers.length} active)
                                    </label>
                                    {matchedUser && (
                                        <span className="text-[11px] font-bold text-teal-600 dark:text-teal-400 truncate max-w-[160px]">
                                            ✓ {matchedUser.name}
                                        </span>
                                    )}
                                </div>
                                <div className="relative">
                                    <div className="absolute left-3 top-1/2 -translate-y-1/2 opacity-50 pointer-events-none">
                                        <UserIcon className="w-4 h-4" />
                                    </div>
                                    <select
                                        className={`w-full pl-9 pr-8 py-2.5 rounded-xl border text-sm font-semibold appearance-none cursor-pointer outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20 transition-colors ${
                                            isDark
                                                ? 'border-white/15 bg-slate-950 text-white'
                                                : 'border-slate-300 bg-white text-slate-900'
                                        }`}
                                        value={userId}
                                        onChange={e => handleSelectUserChange(e.target.value)}
                                    >
                                        <option value="" className={isDark ? 'bg-slate-900 text-slate-300' : 'bg-white text-slate-600'}>
                                            {isFetching ? 'Loading accounts...' : '-- Choose Your Account --'}
                                        </option>
                                        {filteredUsers.map((u, idx) => (
                                            <option key={`${u.id}-${idx}`} value={u.id} className={isDark ? 'bg-slate-900 text-white' : 'bg-white text-slate-900'}>
                                                {u.name}
                                            </option>
                                        ))}
                                    </select>
                                    <div className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none opacity-50">
                                        <ArrowRight className="w-4 h-4" />
                                    </div>
                                </div>
                            </div>

                            {/* Security PIN Input */}
                            <div className={`rounded-xl ${showTutorial && tutorialStep === 2 ? 'p-2 -m-1 ring-2 ring-teal-500 bg-teal-500/10' : ''}`}>
                                <div className="flex items-center justify-between mb-1">
                                    <label className="text-xs font-bold opacity-85">
                                        Security PIN (4 या 6 अंकों का पिन)
                                    </label>
                                    <span className="text-[11px] font-mono opacity-65">
                                        {expectedPinLength === 6
                                            ? '6 Digits'
                                            : expectedPinLength === 4
                                                ? '4 Digits'
                                                : 'Auto Sign-In'}
                                    </span>
                                </div>
                                <div className="relative">
                                    <div className="absolute left-3 top-1/2 -translate-y-1/2 opacity-50">
                                        <KeyRound className="w-4 h-4" />
                                    </div>
                                    <input
                                        type={showPin ? 'text' : 'password'}
                                        inputMode="numeric"
                                        autoComplete="current-password"
                                        placeholder="Enter 4 or 6 digit PIN"
                                        maxLength={6}
                                        className={`w-full pl-9 pr-10 py-2.5 rounded-xl border text-sm font-bold tracking-widest tabular-nums outline-none focus:ring-2 transition-colors ${
                                            inlinePinError
                                                ? 'border-rose-500 focus:border-rose-500 focus:ring-rose-500/20'
                                                : isDark
                                                    ? 'border-white/15 bg-black/30 text-white focus:border-teal-500 focus:ring-teal-500/20'
                                                    : 'border-slate-300 bg-white text-slate-900 focus:border-teal-500 focus:ring-teal-500/20'
                                        }`}
                                        value={pin}
                                        onChange={e => handlePinChange(e.target.value)}
                                    />
                                    <button
                                        type="button"
                                        onClick={() => setShowPin(!showPin)}
                                        className="absolute right-3 top-1/2 -translate-y-1/2 opacity-60 hover:opacity-100 transition-opacity p-1 cursor-pointer"
                                        aria-label={showPin ? 'Hide PIN' : 'Show PIN'}
                                    >
                                        {showPin ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                                    </button>
                                </div>

                                {/* Clean PIN Progress Slots */}
                                <div className="mt-2 grid gap-1.5" style={{ gridTemplateColumns: `repeat(${pinSlotCount}, minmax(0, 1fr))` }}>
                                    {Array.from({ length: pinSlotCount }).map((_, idx) => {
                                        const filled = idx < pin.length;
                                        return (
                                            <div
                                                key={idx}
                                                className={`h-1.5 rounded-full transition-colors duration-150 ${
                                                    inlinePinError
                                                        ? 'bg-rose-500'
                                                        : filled
                                                            ? autoSigningLabel
                                                                ? 'bg-emerald-500'
                                                                : isRoyal
                                                                    ? 'bg-[#D4AF37]'
                                                                    : 'bg-teal-500'
                                                            : isDark ? 'bg-white/10' : 'bg-slate-200'
                                                }`}
                                            />
                                        );
                                    })}
                                </div>

                                {autoSigningLabel && (
                                    <div className="mt-2 px-3 py-1.5 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-xs font-semibold flex items-center gap-1.5">
                                        <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                                        <span>{autoSigningLabel}</span>
                                    </div>
                                )}

                                {inlinePinError && (
                                    <div className="mt-2 px-3 py-1.5 rounded-lg bg-rose-500/15 border border-rose-500/30 text-rose-700 dark:text-rose-300 text-xs font-semibold flex items-center gap-1.5">
                                        <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                                        <span>{inlinePinError}</span>
                                    </div>
                                )}
                            </div>

                            {/* Remember My Login Info Checkbox */}
                            <label className={`flex items-start gap-2.5 p-2.5 rounded-xl border cursor-pointer select-none transition-colors ${
                                rememberMe
                                    ? isDark
                                        ? 'bg-emerald-500/10 border-emerald-500/35 text-emerald-300'
                                        : 'bg-emerald-50 border-emerald-300 text-emerald-900'
                                    : isDark
                                        ? 'bg-white/[0.03] border-white/10 text-slate-300'
                                        : 'bg-slate-50 border-slate-200 text-slate-700'
                            }`}>
                                <input
                                    type="checkbox"
                                    checked={rememberMe}
                                    onChange={e => {
                                        const checked = e.target.checked;
                                        setRememberMe(checked);
                                        try {
                                            localStorage.setItem('SUPER100_REMEMBER_LOGIN', String(checked));
                                        } catch {}
                                    }}
                                    className="mt-0.5 w-4 h-4 rounded text-teal-600 focus:ring-teal-500 cursor-pointer shrink-0"
                                />
                                <div className="flex flex-col leading-tight">
                                    <span className="text-xs font-bold">
                                        Remember my login (लॉगिन याद रखें)
                                    </span>
                                    <span className="text-[11px] opacity-80 mt-0.5">
                                        {rememberMe
                                            ? 'अगली बार सीधे Dashboard खुलेगा'
                                            : 'अगली बार फिर से लॉगिन करना होगा'}
                                    </span>
                                </div>
                            </label>

                            {/* Primary Login Action Button */}
                            <button
                                type="submit"
                                disabled={isLoading || (!matchedUser && cleanMobileDigits.length < 10) || pin.length < 4}
                                className={`w-full py-3 px-4 rounded-xl font-bold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                                    (!matchedUser && cleanMobileDigits.length < 10) || pin.length < 4
                                        ? 'opacity-50 bg-slate-400/30 text-slate-500 cursor-not-allowed'
                                        : isRoyal
                                            ? 'bg-[#D4AF37] hover:bg-[#e5c352] text-slate-950'
                                            : isLuxury
                                                ? 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                                                : 'bg-teal-600 hover:bg-teal-700 text-white'
                                }`}
                            >
                                {isLoading ? (
                                    <>
                                        <Loader2 className="w-4 h-4 animate-spin" />
                                        <span>Signing In...</span>
                                    </>
                                ) : (
                                    <>
                                        <LogIn className="w-4 h-4" />
                                        <span>Sign In (प्रवेश करें)</span>
                                        <ArrowRight className="w-4 h-4" />
                                    </>
                                )}
                            </button>
                        </form>
                    </div>

                    {/* Quiet Bottom Strip */}
                    <div className="mt-4 pt-3 border-t border-current/10 flex items-center justify-between gap-2 text-xs opacity-75">
                        <span className="flex items-center gap-1.5">
                            <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
                            <span>PIN Protected Login</span>
                        </span>
                        {onInstallApp && !isAppInstalled && (
                            <button
                                type="button"
                                onClick={onInstallApp}
                                className="text-teal-600 dark:text-teal-400 font-bold hover:underline flex items-center gap-1 cursor-pointer"
                            >
                                <Download className="w-3.5 h-3.5" />
                                <span>Install App</span>
                            </button>
                        )}
                    </div>
                </section>
            </main>

            <footer className="w-full py-3 text-center text-xs opacity-60 z-20">
                {appSettings?.app_name || 'Super 100'} · Library Management System
            </footer>
        </div>
    );
};

export default LoginView;
