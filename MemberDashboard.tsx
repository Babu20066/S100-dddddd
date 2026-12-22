import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Scan, Armchair, Zap, ShieldCheck, Megaphone,
  Lock, Camera, X, Loader2, QrCode, Sparkles,
  Cpu, FileText, Receipt, Eye, Phone, ChevronRight,
  UserCog, Smartphone, Info, ShieldAlert,
  IdCard, MessageSquare, Copy, Check,
  Download, Key, Tag, SmartphoneIcon, BellRing, ArrowRight,
  Instagram, History, Crown, Globe, Activity, BarChart3,
  Fingerprint, ArrowLeftRight, Wifi, Pin, PinOff,
  SlidersHorizontal, Layers, Minimize2, Maximize2, RotateCw, Coins, Printer
} from 'lucide-react';
import { motion } from 'framer-motion';
import { AreaChart, Area, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts';
import { Button, Badge, AppTheme, AlertDialog, DialogType, formatIST } from './UI';
import { User, Seat, Booking, Notification, AppSettings, Role, Broadcast, PmSeatHistory, ReceiptBook } from './types';
import { MockDb } from './services/mockDb';
import BroadcastSection from './src/components/BroadcastSection';
import SafeChartContainer from './src/components/SafeChartContainer';
import MechaTransformCard from './src/components/MechaTransformCard';
import memberHudBg from './src/assets/images/member_hud_chamber_1795661256428.jpg';

import { safeHtml2Jpg } from './src/utils/pdfExportHelper';
import { printHtmlElementDirect } from './src/utils/directPrintHelper';
import OfflineQrImg from './src/components/OfflineQrImg';
import { findSeatByIdOrNumber, getHtml5QrcodeClass, startHtml5Camera } from './src/utils/scannerHelper';
import MemberDashboardCustomizerModal, {
  MemberModuleKey,
  DEFAULT_MEMBER_PINNED_MODULES
} from './src/components/MemberDashboardCustomizerModal';
import ReceiptModal from './ReceiptModal';
import { convertGoogleDriveUrlToDirect, compressAndCropToPassport } from './src/utils/studentPhotoHelper';
import { openStudentPhotoLightbox } from './src/components/StudentPhotoLightboxModal';
import { hasValidMemberPhoto } from './src/components/MemberPhotoPromptModal';
import {
  getBookingPaidAmount,
  getBookingTotalFee,
  getBookingDueAmount,
  getBookingInstallmentBreakdown,
  getBookingCashCollected,
  getBookingOnlineCollected
} from './src/utils/bookingHelper';

interface MemberDashboardProps {
    user: User;
    users: User[];
    seats: Seat[];
    bookings: Booking[];
    receiptBooks?: ReceiptBook[];
    notifications?: Notification[];
    theme: AppTheme;
    onRefresh: () => Promise<void>;
    appSettings: AppSettings | null;
    setActiveTab: (tab: string) => void;
    broadcasts: Broadcast[];
}

const CountdownTimer: React.FC<{ targetDate: string; label: string; color: string; showOnlyIfValid?: boolean }> = React.memo(({
    targetDate,
    label,
    color,
    showOnlyIfValid
}) => {
    const [timeLeft, setTimeLeft] = useState<number>(0);

    useEffect(() => {
        const compute = () => {
            if (typeof document !== 'undefined' && document.hidden) return;
            const nowIST = new Date().getTime() + (5.5 * 60 * 60 * 1000);
            const end = new Date(targetDate).getTime();
            setTimeLeft(Math.max(0, end - nowIST));
        };
        compute();
        const timer = setInterval(compute, 1000);
        return () => clearInterval(timer);
    }, [targetDate]);

    if (timeLeft <= 0) {
        return showOnlyIfValid ? null : (
            <span className="text-rose-500 font-mono font-bold text-xs uppercase tracking-wider">Expired</span>
        );
    }

    const s = Math.floor((timeLeft / 1000) % 60);
    const m = Math.floor((timeLeft / 1000 / 60) % 60);
    const h = Math.floor((timeLeft / (1000 * 60 * 60)) % 24);
    const d = Math.floor(timeLeft / (1000 * 60 * 60 * 24));

    const isCritical = d === 0 && h < 5;

    return (
        <div className="flex flex-col">
            <span className="text-[10px] font-medium opacity-60 tracking-wide leading-none mb-1.5">{label}</span>
            <span className={`font-mono font-bold tabular-nums ${isCritical ? 'text-rose-500' : color} text-base sm:text-xl tracking-tight flex items-center gap-1.5`}>
                {d > 0 && `${d}d `}{String(h).padStart(2, '0')}:{String(m).padStart(2, '0')}:{String(s).padStart(2, '0')}
            </span>
        </div>
    );
});

const MemberDashboard: React.FC<MemberDashboardProps> = React.memo(({
    user,
    users,
    seats,
    bookings,
    notifications = [],
    theme,
    onRefresh,
    appSettings,
    setActiveTab,
    broadcasts
}) => {
    const [, setIsBookingLoading] = useState(false);
    const [isScannerOpen, setIsScannerOpen] = useState(false);
    const [showReceiptQr, setShowReceiptQr] = useState(false);
    const [copied, setCopied] = useState(false);
    const [personalLogs, setPersonalLogs] = useState<any[]>([]);

    const [showPin, setShowPin] = useState(false);
    const [isDownloading, setIsDownloading] = useState(false);
    const [isUpdatingPhoto, setIsUpdatingPhoto] = useState(false);
    const [assemblyKey, setAssemblyKey] = useState(1);
    const photoInputRef = useRef<HTMLInputElement | null>(null);

    const isDark = theme === 'DARK' || theme === 'ROYAL' || theme === 'LUXURY';

    const memberHasPhoto = hasValidMemberPhoto(user);
    const isPhotoLocked = memberHasPhoto &&
        (user.role === Role.USER || !user.role) &&
        (user.photoEditLocked !== false || Boolean(appSettings?.gov?.memberPhotoEditLock));

    const handleMemberPhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        if (isPhotoLocked) {
            setDialogConfig({
                isOpen: true,
                type: 'WARNING',
                title: 'Photo Update Locked',
                message: 'फोटो अपडेट अनुमति मैट्रिक्स द्वारा लॉक है।'
            });
            if (photoInputRef.current) photoInputRef.current.value = '';
            return;
        }
        const file = e.target.files?.[0];
        if (!file) return;

        setIsUpdatingPhoto(true);
        try {
            const processed = await compressAndCropToPassport(file);
            await MockDb.updateUser(user.id, {
                photoUrl: processed.dataUrl,
                photoEditLocked: true
            });
            MockDb.uploadStudentPhoto({
                userId: user.id,
                studentName: user.name,
                studentPhone: user.phone,
                photoSource: file
            }).catch(err => console.warn('Drive photo sync notice:', err));

            await onRefresh();
        } catch (err: any) {
            console.error('Member photo upload failure:', err);
            setDialogConfig({
                isOpen: true,
                type: 'ERROR',
                title: 'Photo Update Failed',
                message: err?.message || 'Please choose a valid image file.'
            });
        } finally {
            setIsUpdatingPhoto(false);
            if (photoInputRef.current) photoInputRef.current.value = '';
        }
    };

    // Customizable Pinned Modules State
    const [isCustomizerOpen, setIsCustomizerOpen] = useState(false);
    const [filterMode, setFilterMode] = useState<'ALL' | 'PINNED_ONLY'>('ALL');
    const [pinnedModules, setPinnedModules] = useState<MemberModuleKey[]>(() => {
        try {
            const key = 's100_member_pinned_modules_' + user.id;
            const saved = localStorage.getItem(key) || localStorage.getItem('s100_member_pinned_modules');
            if (saved) {
                const parsed = JSON.parse(saved);
                if (Array.isArray(parsed) && parsed.length > 0) return parsed;
            }
        } catch {}
        return [...DEFAULT_MEMBER_PINNED_MODULES];
    });

    const handleSavePinnedModules = (newPinned: MemberModuleKey[]) => {
        setPinnedModules(newPinned);
        try {
            const key = 's100_member_pinned_modules_' + user.id;
            localStorage.setItem(key, JSON.stringify(newPinned));
            localStorage.setItem('s100_member_pinned_modules', JSON.stringify(newPinned));
        } catch {}
    };

    const handleTogglePin = (moduleId: MemberModuleKey) => {
        setPinnedModules(prev => {
            const updated = prev.includes(moduleId)
                ? prev.filter(id => id !== moduleId)
                : [...prev, moduleId];
            try {
                const key = 's100_member_pinned_modules_' + user.id;
                localStorage.setItem(key, JSON.stringify(updated));
                localStorage.setItem('s100_member_pinned_modules', JSON.stringify(updated));
            } catch {}
            return updated;
        });
    };

    // Persistence for fold/unfold states
    const [minDossier, setMinDossier] = useState(() => localStorage.getItem('s100_member_min_dossier') === 'true');
    const [minLiveNode, setMinLiveNode] = useState(() => localStorage.getItem('s100_member_min_livenode') === 'true');
    const [minPresence, setMinPresence] = useState(() => localStorage.getItem('s100_member_min_presence') === 'true');
    const [minAuthority, setMinAuthority] = useState(() => localStorage.getItem('s100_member_min_authority') === 'true');
    const [minElitePerks, setMinElitePerks] = useState(() => localStorage.getItem('s100_member_min_perks') === 'true');
    const [minIdentityVault, setMinIdentityVault] = useState(() => localStorage.getItem('s100_member_min_vault') === 'true');
    const [minActivityMatrix, setMinActivityMatrix] = useState(() => localStorage.getItem('s100_member_min_activity') === 'true');
    const [minWifiAccess, setMinWifiAccess] = useState(() => localStorage.getItem('s100_member_min_wifi') === 'true');
    const [minQuickServices, setMinQuickServices] = useState(() => localStorage.getItem('s100_member_min_quick') === 'true');

    const didMountFoldPersistRef = useRef(false);
    useEffect(() => {
        if (!didMountFoldPersistRef.current) {
            didMountFoldPersistRef.current = true;
            return;
        }
        try {
            localStorage.setItem('s100_member_min_dossier', String(minDossier));
            localStorage.setItem('s100_member_min_livenode', String(minLiveNode));
            localStorage.setItem('s100_member_min_presence', String(minPresence));
            localStorage.setItem('s100_member_min_authority', String(minAuthority));
            localStorage.setItem('s100_member_min_perks', String(minElitePerks));
            localStorage.setItem('s100_member_min_vault', String(minIdentityVault));
            localStorage.setItem('s100_member_min_activity', String(minActivityMatrix));
            localStorage.setItem('s100_member_min_wifi', String(minWifiAccess));
            localStorage.setItem('s100_member_min_quick', String(minQuickServices));
        } catch {}
    }, [
        minDossier, minLiveNode, minPresence, minAuthority, minElitePerks,
        minIdentityVault, minActivityMatrix, minWifiAccess, minQuickServices
    ]);

    // Global Mecha Transform Controls
    const setAllFoldState = (collapsed: boolean) => {
        setMinDossier(collapsed);
        setMinLiveNode(collapsed);
        setMinPresence(collapsed);
        setMinAuthority(collapsed);
        setMinElitePerks(collapsed);
        setMinIdentityVault(collapsed);
        setMinActivityMatrix(collapsed);
        setMinWifiAccess(collapsed);
        setMinQuickServices(collapsed);
    };

    const handleDeployAll = () => {
        setAllFoldState(false);
        setAssemblyKey(prev => prev + 1);
    };

    const handleFoldAll = () => {
        setAllFoldState(true);
    };

    const handleReplayTransform = () => {
        setAllFoldState(false);
        setAssemblyKey(prev => prev + 1);
    };

    const allFolded = minDossier && minLiveNode && minPresence && minAuthority && minElitePerks && minIdentityVault && minActivityMatrix && minWifiAccess && minQuickServices;

    const [dialogConfig, setDialogConfig] = useState<{ isOpen: boolean; type: DialogType; title: string; message: string }>({
        isOpen: false, type: 'INFO', title: '', message: ''
    });

    const [selectedReceiptForModal, setSelectedReceiptForModal] = useState<Booking | null>(null);
    const [isReceiptGenerating, setIsReceiptGenerating] = useState(false);

    const activeBooking = useMemo(() => {
        const nowIST = new Date(new Date().getTime() + (5.5 * 60 * 60 * 1000));
        return bookings
            .filter(b => b.userId === user.id && b.status === 'APPROVED' && new Date(b.endDate) > nowIST)
            .sort((a, b) => new Date(b.endDate).getTime() - new Date(a.endDate).getTime())[0];
    }, [bookings, user.id]);

    const approvedBookings = useMemo(() => {
        return bookings
            .filter(b => b.userId === user.id && b.status === 'APPROVED')
            .sort((a, b) => new Date(b.endDate).getTime() - new Date(a.endDate).getTime());
    }, [bookings, user.id]);

    const [selectedReceiptIndex, setSelectedReceiptIndex] = useState<number>(0);
    const displayedReceiptBooking = useMemo(() => {
        if (approvedBookings.length === 0) return null;
        return approvedBookings[selectedReceiptIndex] || approvedBookings[0];
    }, [approvedBookings, selectedReceiptIndex]);

    const isTempMember = activeBooking?.memberstypetp === 'TEMPORARY';

    const approverUser = useMemo(() => {
        const targetBooking = displayedReceiptBooking || activeBooking;
        if (!targetBooking?.approvedBy) return null;
        return users.find(u => u.id === targetBooking.approvedBy);
    }, [displayedReceiptBooking, activeBooking, users]);

    const managementMessages = useMemo(() => {
        return notifications
            .filter(n => n.receiverId === user.id)
            .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
            .slice(0, 2);
    }, [notifications, user.id]);

    const mySeat = useMemo(() => {
        return seats.find(s => s.currentUserId === user.id || s.seattemporaryuserid === user.id);
    }, [seats, user.id]);

    const [copiedWifiId, setCopiedWifiId] = useState<string | null>(null);
    const activeWifis = useMemo(() => {
        return (broadcasts || [])
            .filter(b => {
                const hasRole = b.targetRoles ? b.targetRoles.includes(user.role) : false;
                const isNotExpired = !b.expiryDate || new Date(b.expiryDate) > new Date();
                return b.type === 'WIFI' && isNotExpired && hasRole;
            })
            .map(b => {
                const wifiMatch = b.message?.match(/\[WIFI_HOTSPOT:SSID="([^"]*)" PASS="([^"]*)"\]/);
                const ssid = wifiMatch ? wifiMatch[1] : (b.wifiName || '');
                const pass = wifiMatch ? wifiMatch[2] : (b.wifiPassword || '');
                const cleanMessage = b.message
                    ? b.message.replace(/\[WIFI_HOTSPOT:SSID="[^"]*" PASS="[^"]*"\]/, '').trim()
                    : '';
                return {
                    ...b,
                    wifiName: ssid,
                    wifiPassword: pass,
                    cleanMessage: cleanMessage || 'High-speed library WiFi access'
                };
            })
            .filter(b => b.wifiName);
    }, [broadcasts, user.role]);

    const handleCopyWifiPassword = (password: string, id: string) => {
        navigator.clipboard.writeText(password);
        setCopiedWifiId(id);
        setTimeout(() => setCopiedWifiId(null), 1500);
    };

    // 7-Day Attendance / Study Presence Data
    const attendanceData = useMemo(() => {
        const data: Record<string, { day: string; hours: number }> = {};
        const today = new Date();
        for (let i = 6; i >= 0; i--) {
            const d = new Date(today);
            d.setDate(today.getDate() - i);
            const key = d.toISOString().split('T')[0];
            const dayName = d.toLocaleString('default', { weekday: 'short' });
            data[key] = { day: dayName, hours: 0 };
        }
        personalLogs.forEach(log => {
            if (log.timestamp) {
                const d = new Date(log.timestamp);
                const key = d.toISOString().split('T')[0];
                if (data[key]) {
                    data[key].hours = Math.min(12, data[key].hours + 1);
                }
            }
        });
        return Object.values(data);
    }, [personalLogs]);

    const scannerRef = useRef<any>(null);
    const scannerContainerId = 'member-universal-node-scanner';

    const stopScanner = async () => {
        if (scannerRef.current) {
            try {
                if (scannerRef.current.isScanning) await scannerRef.current.stop();
                await scannerRef.current.clear();
            } finally {
                scannerRef.current = null;
            }
        }
        setIsScannerOpen(false);
    };

    const startScanner = async () => {
        if (user.qrseatlock || appSettings?.membersystemstatus) {
            setDialogConfig({
                isOpen: true,
                type: 'ERROR',
                title: 'Scanner Locked',
                message: 'Seat relocation is restricted by administration.'
            });
            return;
        }
        if (!activeBooking) {
            setDialogConfig({
                isOpen: true,
                type: 'ERROR',
                title: 'Admission Required',
                message: 'Active membership is required for seat linkage.'
            });
            return;
        }
        setIsScannerOpen(true);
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
                    const seat = findSeatByIdOrNumber(text, seats, users);
                    if (seat) {
                        await stopScanner();
                        setIsBookingLoading(true);
                        try {
                            await MockDb.requestBooking(user.id, seat.id, 'SWAP', undefined, user.id);
                            await onRefresh();
                        } finally {
                            setIsBookingLoading(false);
                        }
                    } else {
                        await stopScanner();
                        setDialogConfig({
                            isOpen: true,
                            type: 'ERROR',
                            title: 'Seat Not Found',
                            message: `Seat ("${text}") registry me nahi mili.`
                        });
                    }
                });
            } catch (err) {
                console.error('MemberDashboard scanner error:', err);
                await stopScanner();
            }
        }, 300);
    };

    useEffect(() => {
        const logs = MockDb.getLogs()
            .filter(l => l.userId === user.id)
            .map(l => ({ ...l, type: 'LOG' }));

        const seatHistory = (MockDb.getPmSeatHistory() as PmSeatHistory[])
            .filter(h => h.permanentmemberid === user.id || h.temporarymemberid === user.id)
            .map(h => ({
                id: h.id,
                action: h.permanentmemberid === user.id ? 'GUEST HOSTED' : 'SEAT OCCUPIED',
                details: `Seat ${seats.find(s => s.id === h.seatid)?.seatNumber || h.seatid} - ${h.status}`,
                timestamp: h.timestamp,
                type: 'SEAT'
            }));

        const combined = [...logs, ...seatHistory].sort(
            (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
        );
        setPersonalLogs(combined);
    }, [user.id, seats]);

    const copyToClipboard = (text: string) => {
        navigator.clipboard.writeText(text);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
    };

    const downloadDashboardIDJpg = async () => {
        const element = document.getElementById('dashboard-id-capture-node');
        if (!element) return;
        setIsDownloading(true);
        try {
            await safeHtml2Jpg(element, {
                filename: `S100_VAULT_PASS_${user.username.toUpperCase() || 'MEMBER'}.jpg`,
                scale: 2,
                quality: 0.92,
                backgroundColor: '#020617'
            });
        } catch (err) {
            console.error('Dashboard ID JPG Download Failed', err);
        } finally {
            setIsDownloading(false);
        }
    };

    const handlePrintDashboardID = () => {
        printHtmlElementDirect('dashboard-id-capture-node', {
            title: `S100_VAULT_PASS_${user.username.toUpperCase() || 'MEMBER'}`,
            format: 'A4',
            extraCss: `
              @page { size: A4 portrait; margin: 12mm; }
              .print-content-host { padding-top: 10mm; justify-content: center; }
              #dashboard-id-capture-node { max-width: 105mm !important; break-inside: avoid !important; page-break-inside: avoid !important; }
            `
        });
    };

    const handleDownloadReceiptJpg = async () => {
        if (!selectedReceiptForModal) return;
        setIsReceiptGenerating(true);
        await new Promise(r => requestAnimationFrame(() => r(undefined)));
        const element = document.getElementById('receipt-printable-area');
        if (!element) {
            setIsReceiptGenerating(false);
            return;
        }
        try {
            await safeHtml2Jpg(element, {
                filename: `Receipt_${selectedReceiptForModal.receiptNo || selectedReceiptForModal.id.slice(-6).toUpperCase()}.jpg`,
                scale: 2,
                quality: 0.92,
                backgroundColor: '#ffffff'
            });
        } catch (err) {
            console.error('Receipt JPG download failed', err);
        } finally {
            setIsReceiptGenerating(false);
        }
    };

    const currentOfferTier = isTempMember ? appSettings?.pricingTiers?.temporary : appSettings?.pricingTiers?.permanent;

    // 1-click Pin Button for MechaTransformCard header
    const renderPinButton = (moduleId: MemberModuleKey) => {
        const isPinned = pinnedModules.includes(moduleId);
        return (
            <button
                id={`pin-btn-${moduleId}`}
                type="button"
                onClick={(e) => {
                    e.stopPropagation();
                    handleTogglePin(moduleId);
                }}
                title={isPinned ? 'Unpin from top' : 'Pin card to top'}
                className={`h-8 px-2.5 rounded-lg text-[11px] font-semibold flex items-center gap-1 transition-all cursor-pointer whitespace-nowrap shrink-0 border ${
                    isPinned
                        ? 'bg-amber-400 text-slate-950 border-amber-400 hover:bg-amber-300'
                        : isDark
                            ? 'bg-white/5 hover:bg-white/10 border-white/15 text-slate-300'
                            : 'bg-slate-100 hover:bg-slate-200 border-slate-200 text-slate-700'
                }`}
            >
                <Pin className={`w-3 h-3 ${isPinned ? 'fill-slate-950 rotate-45' : 'opacity-70'}`} />
                <span className="hidden sm:inline">{isPinned ? 'Pinned' : 'Pin'}</span>
            </button>
        );
    };

    // ==========================================
    // TRANSFORMING MECHA MODULE RENDERERS
    // ==========================================

    // 1. RECENT RECEIPTS MODULE
    const renderRecentReceiptsCard = (isPinnedCard: boolean, idx: number) => {
        const targetBooking = displayedReceiptBooking || activeBooking;
        const compactSummary = targetBooking
            ? `#${targetBooking.receiptNo || 'REC'} · ₹${getBookingPaidAmount(targetBooking)} Paid`
            : 'No approved receipts';

        return (
            <MechaTransformCard
                theme={theme}
                title="Recent Receipts"
                subtitle="Official Membership Ledger"
                accent="emerald"
                icon={<Receipt className="w-4 h-4" />}
                isCollapsed={minDossier}
                onToggleCollapse={() => setMinDossier(!minDossier)}
                isPinned={isPinnedCard}
                headerActions={renderPinButton('recentReceipts')}
                compactSummary={compactSummary}
                assemblyIndex={idx}
                assemblyKey={assemblyKey}
            >
                {!targetBooking ? (
                    <div className="py-8 text-center space-y-2">
                        <Receipt className="w-10 h-10 text-emerald-500/40 mx-auto" />
                        <p className="text-sm font-semibold">No Approved Receipts Yet</p>
                        <p className="text-xs opacity-65 max-w-xs mx-auto">
                            Once your membership booking is approved, your official receipt token and payment breakdown will appear here.
                        </p>
                    </div>
                ) : (
                    <div className="space-y-4">
                        {/* Multi-receipt Switcher */}
                        {approvedBookings.length > 1 && (
                            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 custom-scrollbar">
                                <span className="text-[11px] opacity-60 shrink-0 mr-1">Receipts:</span>
                                {approvedBookings.slice(0, 4).map((b, rIdx) => (
                                    <button
                                        key={b.id || rIdx}
                                        type="button"
                                        onClick={() => setSelectedReceiptIndex(rIdx)}
                                        className={`px-2.5 py-1 rounded-lg text-xs font-mono font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer border ${
                                            selectedReceiptIndex === rIdx
                                                ? 'bg-emerald-600 text-white border-emerald-500'
                                                : isDark
                                                    ? 'bg-white/5 text-slate-300 border-white/10 hover:bg-white/10'
                                                    : 'bg-slate-100 text-slate-700 border-slate-200 hover:bg-slate-200'
                                        }`}
                                    >
                                        #{b.receiptNo || `REC-${rIdx + 1}`} · {formatIST(b.endDate, { dateOnly: true })}
                                    </button>
                                ))}
                            </div>
                        )}

                        {/* Core Receipt Metadata Strip */}
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pb-3 border-b border-current/10">
                            <div>
                                <p className="text-[11px] opacity-55">Receipt No</p>
                                <p className="font-mono text-sm font-bold text-cyan-600 dark:text-cyan-300 tabular-nums">
                                    #{targetBooking.receiptNo || targetBooking.id.slice(-6).toUpperCase()}
                                </p>
                            </div>
                            <div>
                                <p className="text-[11px] opacity-55">Ledger Book</p>
                                <p className="text-sm font-semibold truncate">{targetBooking.receiptBookName || 'General Register'}</p>
                            </div>
                            <div>
                                <p className="text-[11px] opacity-55">Valid From</p>
                                <p className="font-mono text-sm font-semibold tabular-nums">{formatIST(targetBooking.startDate, { dateOnly: true })}</p>
                            </div>
                            <div>
                                <p className="text-[11px] text-rose-500/80">Valid Until</p>
                                <p className="font-mono text-sm font-bold text-rose-500 tabular-nums">{formatIST(targetBooking.endDate, { dateOnly: true })}</p>
                            </div>
                        </div>

                        {(() => {
                            const cashCollected = getBookingCashCollected(targetBooking);
                            const onlineCollected = getBookingOnlineCollected(targetBooking);
                            const paidAmt = getBookingPaidAmount(targetBooking);
                            const totalFee = getBookingTotalFee(targetBooking);
                            const dueAmt = getBookingDueAmount(targetBooking);
                            const breakdown = getBookingInstallmentBreakdown(targetBooking);
                            const paidPct = totalFee > 0 ? Math.min(100, Math.round((paidAmt / totalFee) * 100)) : 100;
                            const cashShare = paidAmt > 0 ? Math.round((cashCollected / paidAmt) * 100) : 0;
                            const onlineShare = paidAmt > 0 ? 100 - cashShare : 0;

                            return (
                                <>
                                    {/* Graphical Payment Telemetry Bar + Figures */}
                                    <div className="space-y-3">
                                        <div className="flex flex-wrap items-end justify-between gap-3">
                                            <div className="flex items-center gap-4">
                                                <div>
                                                    <p className="text-[11px] opacity-55">Cash Paid</p>
                                                    <p className="font-mono text-lg font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                                                        ₹{cashCollected}
                                                    </p>
                                                </div>
                                                <div className="h-7 w-[1px] bg-current opacity-15" />
                                                <div>
                                                    <p className="text-[11px] opacity-55">Online Paid</p>
                                                    <p className="font-mono text-lg font-bold text-cyan-600 dark:text-cyan-400 tabular-nums">
                                                        ₹{onlineCollected}
                                                    </p>
                                                </div>
                                            </div>

                                            <div className="text-right">
                                                <p className="text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold">
                                                    Total Authorized · {paidPct}% Settled
                                                </p>
                                                <p className="font-display text-3xl font-extrabold text-emerald-600 dark:text-emerald-400 tabular-nums leading-none mt-0.5">
                                                    ₹{paidAmt}
                                                </p>
                                            </div>
                                        </div>

                                        {/* Dual-channel Visual Split Meter */}
                                        <div className="space-y-1">
                                            <div className="h-2.5 w-full rounded-full bg-current/10 overflow-hidden flex">
                                                {cashShare > 0 && (
                                                    <div
                                                        style={{ width: `${(cashCollected / Math.max(1, totalFee)) * 100}%` }}
                                                        className="h-full bg-gradient-to-r from-emerald-500 to-teal-400 transition-all duration-500"
                                                        title={`Cash: ₹${cashCollected}`}
                                                    />
                                                )}
                                                {onlineShare > 0 && (
                                                    <div
                                                        style={{ width: `${(onlineCollected / Math.max(1, totalFee)) * 100}%` }}
                                                        className="h-full bg-gradient-to-r from-cyan-500 to-indigo-500 transition-all duration-500"
                                                        title={`Online: ₹${onlineCollected}`}
                                                    />
                                                )}
                                            </div>
                                            <div className="flex items-center justify-between text-[11px] font-mono opacity-65 tabular-nums">
                                                <span>Total Plan Fee: ₹{totalFee}</span>
                                                <span>{dueAmt > 0 ? `Remaining Due: ₹${dueAmt}` : 'All Dues Cleared'}</span>
                                            </div>
                                        </div>
                                    </div>

                                    {/* Installments Breakdown */}
                                    {(breakdown.hasInstallments || dueAmt > 0) && (
                                        <div className={`p-3 rounded-xl border ${
                                            dueAmt > 0
                                                ? 'bg-amber-500/10 border-amber-500/30'
                                                : 'bg-emerald-500/10 border-emerald-500/30'
                                        }`}>
                                            <div className="flex items-center justify-between gap-2 pb-2 mb-2 border-b border-current/10">
                                                <span className="text-xs font-semibold">
                                                    Fee Installment Plan / किश्त विवरण
                                                </span>
                                                <span className={`font-mono text-xs font-bold tabular-nums ${
                                                    dueAmt > 0 ? 'text-amber-500' : 'text-emerald-500'
                                                }`}>
                                                    {dueAmt > 0 ? `Pending ₹${dueAmt}` : 'Cleared'}
                                                </span>
                                            </div>
                                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs font-mono tabular-nums">
                                                <div>
                                                    <span className="text-[10px] opacity-60 block">Plan Fee</span>
                                                    <span className="font-bold">₹{totalFee}</span>
                                                </div>
                                                <div>
                                                    <span className="text-[10px] opacity-60 block">Paid</span>
                                                    <span className="font-bold text-emerald-500">₹{paidAmt}</span>
                                                </div>
                                                <div>
                                                    <span className="text-[10px] opacity-60 block">Due</span>
                                                    <span className={`font-bold ${dueAmt > 0 ? 'text-amber-500' : 'opacity-60'}`}>₹{dueAmt}</span>
                                                </div>
                                                <div>
                                                    <span className="text-[10px] opacity-60 block">Next Due</span>
                                                    <span className="font-bold">
                                                        {dueAmt > 0 && targetBooking.nextDueDate
                                                            ? formatIST(targetBooking.nextDueDate, { dateOnly: true })
                                                            : 'None'}
                                                    </span>
                                                </div>
                                            </div>
                                            {targetBooking.installments && targetBooking.installments.length > 0 && (
                                                <div className="mt-2.5 pt-2 border-t border-current/10 space-y-1">
                                                    {targetBooking.installments.map((inst, i) => (
                                                        <div key={inst.id || i} className="flex justify-between items-center text-[11px] font-mono tabular-nums py-1">
                                                            <span className="opacity-75">
                                                                #{inst.installmentNumber || (i + 1)} · {formatIST(inst.paidDate || inst.date || inst.dueDate, { dateOnly: true })} · {inst.paymentMode}
                                                            </span>
                                                            <span className="font-bold text-emerald-500">+₹{inst.amount}</span>
                                                        </div>
                                                    ))}
                                                </div>
                                            )}
                                        </div>
                                    )}
                                </>
                            );
                        })()}

                        {/* Actions */}
                        <div className="flex flex-col sm:flex-row gap-2 pt-1">
                            <button
                                id="open-full-receipt-modal-btn"
                                type="button"
                                onClick={() => setSelectedReceiptForModal(targetBooking)}
                                className="flex-1 py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-xs flex items-center justify-center gap-2 transition-all cursor-pointer whitespace-nowrap"
                            >
                                <Eye className="w-4 h-4" />
                                <span>View Official Receipt & Print</span>
                            </button>
                            <button
                                type="button"
                                onClick={() => setShowReceiptQr(!showReceiptQr)}
                                className={`px-4 py-2.5 rounded-xl border text-xs font-semibold flex items-center justify-center gap-2 transition-all cursor-pointer whitespace-nowrap ${
                                    isDark
                                        ? 'bg-white/5 border-white/15 hover:border-emerald-400/50 text-slate-200'
                                        : 'bg-slate-50 border-slate-200 hover:border-emerald-500/50 text-slate-700'
                                }`}
                            >
                                <QrCode className="w-4 h-4" />
                                <span>{showReceiptQr ? 'Hide QR' : 'Verify QR'}</span>
                            </button>
                        </div>

                        {showReceiptQr && (
                            <motion.div
                                initial={{ opacity: 0, scaleY: 0.8 }}
                                animate={{ opacity: 1, scaleY: 1 }}
                                className="flex flex-col items-center py-4 rounded-xl bg-black/5 dark:bg-black/40 border border-emerald-500/20"
                            >
                                <div className="p-2.5 bg-white rounded-xl shadow">
                                    <OfflineQrImg
                                        value={`S100-RECEIPT-${targetBooking.receiptNo || targetBooking.id}`}
                                        size={250}
                                        margin={1}
                                        className="w-32 h-32 object-contain"
                                        alt="Receipt Verification QR Code"
                                    />
                                </div>
                                <p className="mt-2.5 font-mono text-xs text-emerald-500 font-semibold">
                                    Receipt ID: {targetBooking.id}
                                </p>
                                <button
                                    type="button"
                                    onClick={() => setShowReceiptQr(false)}
                                    className="mt-2 px-3 py-1 rounded-lg text-xs font-semibold text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                                >
                                    Close QR
                                </button>
                            </motion.div>
                        )}
                    </div>
                )}
            </MechaTransformCard>
        );
    };

    // 2. ACTIVE BOOKING STATUS MODULE (WITH ROTATING SEAT REACTOR BLUEPRINT)
    const renderActiveBookingCard = (isPinnedCard: boolean, idx: number) => {
        const compactSummary = mySeat
            ? `Seat #${mySeat.seatNumber} · ${isTempMember ? 'Temporary' : 'Permanent'}`
            : 'No seat assigned';

        return (
            <MechaTransformCard
                theme={theme}
                title="Active Seat & Allocation"
                subtitle="Live Seat Reactor & Countdown"
                accent={isTempMember ? 'indigo' : 'cyan'}
                icon={<Cpu className="w-4 h-4" />}
                isCollapsed={minLiveNode}
                onToggleCollapse={() => setMinLiveNode(!minLiveNode)}
                isPinned={isPinnedCard}
                headerActions={renderPinButton('activeBooking')}
                compactSummary={compactSummary}
                assemblyIndex={idx}
                assemblyKey={assemblyKey}
            >
                {mySeat ? (
                    <div className="space-y-4">
                        <div className="flex flex-col sm:flex-row items-center justify-between gap-5">
                            {/* Graphical Rotating Seat Reactor Core */}
                            <div className="relative w-36 h-36 sm:w-40 sm:h-40 flex items-center justify-center shrink-0">
                                <svg viewBox="0 0 160 160" className="absolute inset-0 w-full h-full mecha-radar-spin" aria-hidden="true">
                                    <circle
                                        cx="80"
                                        cy="80"
                                        r="72"
                                        fill="none"
                                        stroke={isTempMember ? '#818cf8' : '#22d3ee'}
                                        strokeWidth="1.5"
                                        strokeDasharray="18 10 4 10"
                                        strokeOpacity="0.6"
                                    />
                                </svg>
                                <svg viewBox="0 0 160 160" className="absolute inset-0 w-full h-full mecha-radar-spin-rev" aria-hidden="true">
                                    <circle
                                        cx="80"
                                        cy="80"
                                        r="58"
                                        fill="none"
                                        stroke={isTempMember ? '#6366f1' : '#14b8a6'}
                                        strokeWidth="2.5"
                                        strokeDasharray="40 24"
                                        strokeOpacity="0.45"
                                    />
                                </svg>
                                <div className="relative z-10 text-center">
                                    <span className="block font-mono text-[10px] opacity-60 tracking-widest uppercase">Seat</span>
                                    <span className={`font-display text-4xl sm:text-5xl font-black tracking-tight tabular-nums leading-none ${
                                        isTempMember ? 'text-indigo-500 dark:text-indigo-300' : 'text-cyan-600 dark:text-cyan-300'
                                    }`}>
                                        {mySeat.seatNumber}
                                    </span>
                                    <span className="block font-mono text-[10px] opacity-65 mt-1">
                                        Cabin {mySeat.cabinId || 'Main'}
                                    </span>
                                </div>
                            </div>

                            {/* Live Telemetry Panel */}
                            <div className="flex-1 w-full space-y-3">
                                <div className={`p-3.5 rounded-xl border space-y-3 ${
                                    isDark ? 'bg-black/40 border-white/10' : 'bg-slate-50 border-slate-200/80'
                                }`}>
                                    <CountdownTimer
                                        label="Membership Remaining Time"
                                        targetDate={activeBooking?.endDate || ''}
                                        color={isTempMember ? 'text-indigo-500 dark:text-indigo-300' : 'text-cyan-600 dark:text-cyan-300'}
                                    />
                                    <div className="h-[1px] bg-current opacity-10" />
                                    <div className="grid grid-cols-2 gap-3 text-xs">
                                        <div>
                                            <span className="text-[10px] opacity-55 block">Allocation Mode</span>
                                            <span className="font-semibold">{isTempMember ? 'Temporary Seat' : 'Permanent Seat'}</span>
                                        </div>
                                        <div>
                                            <span className="text-[10px] opacity-55 block">Booking Ref</span>
                                            <span className="font-mono font-semibold tabular-nums">
                                                #{activeBooking?.id?.slice(-8).toUpperCase() || 'N/A'}
                                            </span>
                                        </div>
                                    </div>
                                    {isTempMember && (
                                        <div className="pt-2.5 border-t border-indigo-500/15">
                                            <CountdownTimer
                                                label="11:00 PM Daily Auto-Release"
                                                targetDate={new Date().setHours(23, 0, 0, 0).toString()}
                                                color="text-rose-500"
                                            />
                                        </div>
                                    )}
                                </div>
                            </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            <button
                                type="button"
                                onClick={startScanner}
                                className={`w-full py-2.5 px-4 rounded-xl font-semibold text-xs flex items-center justify-center gap-2 text-white transition-all cursor-pointer whitespace-nowrap ${
                                    isTempMember ? 'bg-indigo-600 hover:bg-indigo-500' : 'bg-cyan-600 hover:bg-cyan-500'
                                }`}
                            >
                                <ArrowLeftRight className="w-4 h-4" />
                                <span>Scan to Swap Seat</span>
                            </button>
                            <button
                                type="button"
                                onClick={() => setActiveTab('STUDENT_SEAT_PORTAL')}
                                className="w-full py-2.5 px-4 rounded-xl font-semibold text-xs flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-500 text-white transition-all cursor-pointer whitespace-nowrap"
                            >
                                <Armchair className="w-4 h-4" />
                                <span>Explore Vacant Seats</span>
                            </button>
                        </div>
                    </div>
                ) : (
                    <div className="py-8 flex flex-col items-center text-center space-y-3">
                        <div className="relative w-16 h-16 rounded-2xl bg-indigo-500/10 border border-indigo-500/25 flex items-center justify-center">
                            <Armchair className="w-7 h-7 text-indigo-500" />
                            <div className="absolute -top-1.5 -right-1.5 w-5 h-5 bg-rose-500 rounded-full flex items-center justify-center text-white">
                                <ShieldAlert className="w-3 h-3" />
                            </div>
                        </div>
                        <div className="space-y-1">
                            <h5 className="font-display text-base font-bold">No Seat Linked Yet</h5>
                            <p className="text-xs opacity-65 max-w-xs mx-auto">
                                Choose an available seat from the portal or scan a desk QR code to link your seat.
                            </p>
                        </div>
                        <div className="flex flex-wrap items-center justify-center gap-2">
                            <Button
                                theme={theme}
                                onClick={() => setActiveTab('STUDENT_SEAT_PORTAL')}
                                className="px-4 py-2 rounded-xl bg-emerald-600 text-white border-none text-xs font-semibold"
                            >
                                <Armchair className="w-4 h-4" /> View Vacant Seats
                            </Button>
                            <Button
                                theme={theme}
                                onClick={startScanner}
                                className="px-4 py-2 rounded-xl bg-indigo-600 text-white border-none text-xs font-semibold"
                            >
                                <Scan className="w-4 h-4" /> Scan Seat QR
                            </Button>
                        </div>
                    </div>
                )}
            </MechaTransformCard>
        );
    };

    // 3. PRESENCE ANALYTICS MODULE (GRAPHICAL STUDY WAVE + 7-DAY POWER COLUMNS)
    const renderPresenceAnalyticsCard = (isPinnedCard: boolean, idx: number) => {
        const totalWeekHours = attendanceData.reduce((acc, item) => acc + (Number(item.hours) || 0), 0);
        const activeDaysCount = attendanceData.filter((item) => item.hours > 0).length;
        const avgDailyHours = attendanceData.length > 0 ? totalWeekHours / attendanceData.length : 0;
        const peakEntry = attendanceData.reduce(
            (best, cur) => (cur.hours > best.hours ? cur : best),
            attendanceData[0] || { day: '—', hours: 0 }
        );
        const consistencyPct = attendanceData.length > 0
            ? Math.round((activeDaysCount / attendanceData.length) * 100)
            : 0;
        const maxHrs = Math.max(4, ...attendanceData.map(d => d.hours));

        return (
            <MechaTransformCard
                theme={theme}
                title="Presence Analytics"
                subtitle="7-Day Study Activity & Focus Curve"
                accent="cyan"
                icon={<BarChart3 className="w-4 h-4" />}
                isCollapsed={minPresence}
                onToggleCollapse={() => setMinPresence(!minPresence)}
                isPinned={isPinnedCard}
                headerActions={renderPinButton('presenceAnalytics')}
                compactSummary={`${totalWeekHours.toFixed(1)}h · ${consistencyPct}% Consistency`}
                assemblyIndex={idx}
                assemblyKey={assemblyKey}
            >
                <div className="space-y-4">
                    {/* Interactive Recharts Graphical Study Curve */}
                    <div className={`w-full min-w-0 overflow-hidden rounded-xl p-3 border ${
                        isDark ? 'bg-black/40 border-cyan-500/20' : 'bg-slate-50 border-slate-200/80'
                    }`}>
                        <div className="flex items-center justify-between mb-2">
                            <span className="text-xs font-semibold opacity-70">Daily Focus Hours (Last 7 Days)</span>
                            <span className="font-mono text-xs font-bold text-cyan-600 dark:text-cyan-300 tabular-nums">
                                {totalWeekHours.toFixed(1)} hrs total
                            </span>
                        </div>
                        <SafeChartContainer className="h-[160px]" minHeight={150}>
                            <AreaChart data={attendanceData} margin={{ top: 8, right: 8, left: -24, bottom: 0 }}>
                                <defs>
                                    <linearGradient id="memberMechaCyanGrad" x1="0" y1="0" x2="0" y2="1">
                                        <stop offset="5%" stopColor="#22d3ee" stopOpacity={0.55} />
                                        <stop offset="95%" stopColor="#06b6d4" stopOpacity={0.02} />
                                    </linearGradient>
                                </defs>
                                <CartesianGrid
                                    strokeDasharray="3 3"
                                    stroke={isDark ? 'rgba(148,163,184,0.12)' : 'rgba(15,23,42,0.08)'}
                                    vertical={false}
                                />
                                <XAxis
                                    dataKey="day"
                                    tick={{ fontSize: 10, fill: isDark ? '#94a3b8' : '#475569', fontWeight: 600 }}
                                    axisLine={false}
                                    tickLine={false}
                                />
                                <YAxis
                                    tick={{ fontSize: 10, fill: isDark ? '#94a3b8' : '#475569' }}
                                    axisLine={false}
                                    tickLine={false}
                                    allowDecimals={false}
                                />
                                <Tooltip
                                    contentStyle={{
                                        backgroundColor: isDark ? '#071121' : '#ffffff',
                                        borderColor: 'rgba(34,211,238,0.45)',
                                        borderRadius: '10px',
                                        fontSize: '11px',
                                        fontWeight: 600,
                                        color: isDark ? '#e2e8f0' : '#0f172a'
                                    }}
                                    formatter={(value: unknown) => {
                                        const n = typeof value === 'number' ? value : Number(value || 0);
                                        return [`${Number.isFinite(n) ? n.toFixed(1) : '0.0'} hrs`, 'Study Presence'];
                                    }}
                                />
                                <Area
                                    type="monotone"
                                    dataKey="hours"
                                    stroke="#22d3ee"
                                    strokeWidth={2.5}
                                    fill="url(#memberMechaCyanGrad)"
                                    activeDot={{ r: 5, fill: '#22d3ee', stroke: '#ffffff', strokeWidth: 2 }}
                                />
                            </AreaChart>
                        </SafeChartContainer>
                    </div>

                    {/* 7-Day Vertical Power-Cell Visualizer */}
                    <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
                        {attendanceData.map((item, index) => {
                            const fillPct = Math.max(8, Math.round((item.hours / maxHrs) * 100));
                            const isPresent = item.hours > 0;
                            return (
                                <div
                                    key={index}
                                    className={`p-2 rounded-xl border flex flex-col items-center gap-1.5 ${
                                        isPresent
                                            ? isDark
                                                ? 'bg-cyan-500/10 border-cyan-500/30'
                                                : 'bg-cyan-50 border-cyan-200'
                                            : isDark
                                                ? 'bg-white/[0.02] border-white/5 opacity-60'
                                                : 'bg-slate-50 border-slate-200/70 opacity-65'
                                    }`}
                                >
                                    <div className="w-3 h-12 rounded-full bg-current/10 overflow-hidden flex items-end">
                                        <motion.div
                                            initial={{ scaleY: 0 }}
                                            animate={{ scaleY: 1 }}
                                            transition={{ duration: 0.45, delay: index * 0.05 }}
                                            style={{ height: `${isPresent ? fillPct : 10}%`, transformOrigin: 'bottom' }}
                                            className={`w-full rounded-full ${
                                                isPresent ? 'bg-gradient-to-t from-teal-500 to-cyan-400' : 'bg-slate-400/40'
                                            }`}
                                        />
                                    </div>
                                    <span className="font-mono text-[10px] font-bold tabular-nums">
                                        {isPresent ? `${Math.round(item.hours)}h` : '0h'}
                                    </span>
                                    <span className="text-[9px] opacity-60 font-medium">{item.day}</span>
                                </div>
                            );
                        })}
                    </div>

                    {/* Summary Metrics */}
                    <div className="grid grid-cols-3 gap-2 pt-1 border-t border-current/10">
                        <div className="text-center py-1">
                            <p className="text-[11px] opacity-55">Avg. Daily</p>
                            <p className="font-display text-lg font-bold text-cyan-600 dark:text-cyan-300 tabular-nums">
                                {avgDailyHours.toFixed(1)}h
                            </p>
                        </div>
                        <div className="text-center py-1 border-x border-current/10">
                            <p className="text-[11px] opacity-55">Peak Day</p>
                            <p className="font-display text-lg font-bold text-teal-600 dark:text-teal-300">
                                {peakEntry.hours > 0 ? peakEntry.day : '—'}
                            </p>
                        </div>
                        <div className="text-center py-1">
                            <p className="text-[11px] opacity-55">Consistency</p>
                            <p className="font-display text-lg font-bold text-emerald-600 dark:text-emerald-300 tabular-nums">
                                {consistencyPct}%
                            </p>
                        </div>
                    </div>
                </div>
            </MechaTransformCard>
        );
    };

    // 4. LIVE WIFI HOTSPOTS MODULE (WITH SIGNAL WAVE SCHEMATIC)
    const renderWifiHotspotsCard = (isPinnedCard: boolean, idx: number) => {
        const compactSummary = activeWifis.length > 0
            ? `${activeWifis.length} Hotspot${activeWifis.length > 1 ? 's' : ''} Active`
            : 'No active hotspot';

        return (
            <MechaTransformCard
                theme={theme}
                title="Live WiFi Hotspots"
                subtitle="High-Speed Library Networks"
                accent="teal"
                icon={<Wifi className="w-4 h-4" />}
                isCollapsed={minWifiAccess}
                onToggleCollapse={() => setMinWifiAccess(!minWifiAccess)}
                isPinned={isPinnedCard}
                headerActions={renderPinButton('wifiHotspots')}
                compactSummary={compactSummary}
                assemblyIndex={idx}
                assemblyKey={assemblyKey}
            >
                <div className="space-y-3">
                    {activeWifis.length > 0 ? (
                        activeWifis.map((wifi, wIdx) => (
                            <div
                                key={wifi.id || wIdx}
                                className={`p-3.5 rounded-xl border space-y-2.5 ${
                                    isDark ? 'bg-teal-500/5 border-teal-500/20' : 'bg-teal-50/70 border-teal-200/80'
                                }`}
                            >
                                <div className="flex items-center justify-between gap-2">
                                    <div className="min-w-0">
                                        <p className="text-[11px] font-mono text-teal-600 dark:text-teal-300 font-semibold">
                                            5.0 GHz · Active Hotspot
                                        </p>
                                        <h5 className="font-display text-sm font-bold break-all select-all mt-0.5">
                                            {wifi.wifiName}
                                        </h5>
                                    </div>
                                    {/* Mini Signal Strength Arc Graphic */}
                                    <svg viewBox="0 0 40 32" className="w-9 h-7 shrink-0 text-teal-500" aria-hidden="true">
                                        <path d="M5 12 A 22 22 0 0 1 35 12" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" opacity="0.35" />
                                        <path d="M10 17 A 15 15 0 0 1 30 17" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" opacity="0.65" />
                                        <path d="M15 22 A 8 8 0 0 1 25 22" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
                                        <circle cx="20" cy="27" r="2.2" fill="currentColor" />
                                    </svg>
                                </div>

                                <div className="h-[1px] bg-current opacity-10" />

                                <div className="flex items-center justify-between gap-2">
                                    <div className="min-w-0 flex-1">
                                        <span className="text-[10px] opacity-60 block">Password</span>
                                        <p className="font-mono text-xs font-bold tracking-wider truncate select-all">
                                            {wifi.wifiPassword}
                                        </p>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => handleCopyWifiPassword(wifi.wifiPassword, wifi.id)}
                                        className={`h-8 px-3 shrink-0 rounded-lg border text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
                                            copiedWifiId === wifi.id
                                                ? 'bg-emerald-600 text-white border-emerald-500'
                                                : isDark
                                                    ? 'bg-white/10 hover:bg-white/15 border-white/15 text-teal-300'
                                                    : 'bg-white hover:bg-teal-50 border-teal-200 text-teal-700'
                                        }`}
                                    >
                                        {copiedWifiId === wifi.id ? (
                                            <>
                                                <Check className="w-3.5 h-3.5" />
                                                <span>Copied</span>
                                            </>
                                        ) : (
                                            <>
                                                <Copy className="w-3.5 h-3.5" />
                                                <span>Copy</span>
                                            </>
                                        )}
                                    </button>
                                </div>

                                {wifi.cleanMessage && (
                                    <p className="text-[11px] opacity-65 pt-1 border-t border-dashed border-current/15">
                                        {wifi.cleanMessage}
                                    </p>
                                )}
                            </div>
                        ))
                    ) : (
                        <div className="py-6 text-center space-y-2">
                            <Wifi className="w-8 h-8 opacity-30 mx-auto" />
                            <p className="text-xs font-semibold">No Active WiFi Broadcast</p>
                            <p className="text-[11px] opacity-60 max-w-xs mx-auto">
                                Library WiFi credentials will appear here when published by administration.
                            </p>
                        </div>
                    )}
                </div>
            </MechaTransformCard>
        );
    };

    // 5. IDENTITY & RECEIPT VAULT MODULE
    const renderIdentityVaultCard = (isPinnedCard: boolean, idx: number) => {
        return (
            <MechaTransformCard
                theme={theme}
                title="Identity & Receipt Vault"
                subtitle="Digital Pass & Dual QR Credentials"
                accent="indigo"
                icon={<ShieldCheck className="w-4 h-4" />}
                isCollapsed={minIdentityVault}
                onToggleCollapse={() => setMinIdentityVault(!minIdentityVault)}
                isPinned={isPinnedCard}
                headerActions={renderPinButton('identityVault')}
                compactSummary={`ID #${user.username} · Verified Pass`}
                assemblyIndex={idx}
                assemblyKey={assemblyKey}
            >
                <div className="space-y-3">
                    <div
                        id="dashboard-id-capture-node"
                        className="chamakila-card chamakila-card-active bg-[#020617] p-4 rounded-xl space-y-3.5 border border-indigo-500/35 relative overflow-hidden text-white shadow-xl"
                    >
                        {/* Precision Reticle Corners */}
                        <div className="absolute top-2.5 left-2.5 w-3 h-3 border-t border-l border-indigo-400/50 pointer-events-none" />
                        <div className="absolute top-2.5 right-2.5 w-3 h-3 border-t border-r border-indigo-400/50 pointer-events-none" />
                        <div className="absolute bottom-2.5 left-2.5 w-3 h-3 border-b border-l border-indigo-400/50 pointer-events-none" />
                        <div className="absolute bottom-2.5 right-2.5 w-3 h-3 border-b border-r border-indigo-400/50 pointer-events-none" />

                        {/* Sweeping Biometric Scanner Beam */}
                        <div
                            className="absolute inset-x-0 h-[1.5px] bg-gradient-to-r from-transparent via-cyan-400 to-transparent opacity-60 z-20 pointer-events-none"
                            style={{ animation: 'cyber-scan 5s linear infinite' }}
                        />

                        <div className="relative z-10 flex items-center justify-between gap-3 pb-3 border-b border-indigo-500/20">
                            <div className="flex items-center gap-3 min-w-0">
                                <div className="relative w-12 h-12 rounded-xl overflow-hidden border border-cyan-400/50 bg-slate-900 shrink-0">
                                    {user.photoUrl ? (
                                        <img
                                            src={convertGoogleDriveUrlToDirect(user.photoUrl)}
                                            alt={user.name}
                                            className="w-full h-full object-cover"
                                            referrerPolicy="no-referrer"
                                        />
                                    ) : (
                                        <div className="w-full h-full flex items-center justify-center font-bold text-white text-base bg-indigo-900">
                                            {user.name?.charAt(0) || 'U'}
                                        </div>
                                    )}
                                </div>
                                <div className="min-w-0">
                                    <p className="text-[10px] text-cyan-300 font-mono">Official Member Pass</p>
                                    <p className="font-display text-sm font-bold text-white truncate">{user.name}</p>
                                    <p className="font-mono text-[11px] text-emerald-400 tabular-nums">UID #{user.username}</p>
                                </div>
                            </div>
                            <ShieldCheck className="w-6 h-6 text-cyan-400 shrink-0" />
                        </div>

                        <div className="relative z-10 grid grid-cols-2 gap-3 items-center justify-center">
                            {/* Member QR */}
                            <div className="flex flex-col items-center space-y-1.5">
                                <div className="p-1.5 bg-white rounded-lg shadow w-28 h-28 flex items-center justify-center">
                                    <OfflineQrImg
                                        value={`S100-MEMBER-${user.id || user.phone}`}
                                        size={250}
                                        margin={1}
                                        className="w-full h-full object-contain"
                                        alt="Member ID QR"
                                    />
                                </div>
                                <p className="font-mono text-[10px] text-indigo-300">Member ID Token</p>
                            </div>

                            {/* Receipt QR */}
                            {activeBooking ? (
                                <div className="flex flex-col items-center space-y-1.5">
                                    <div className="p-1.5 bg-white rounded-lg shadow w-28 h-28 flex items-center justify-center">
                                        <OfflineQrImg
                                            value={`S100-RECEIPT-${activeBooking.receiptNo || activeBooking.id}`}
                                            size={250}
                                            margin={1}
                                            className="w-full h-full object-contain"
                                            alt="Receipt QR"
                                        />
                                    </div>
                                    <p className="font-mono text-[10px] text-emerald-300">Receipt #{activeBooking.receiptNo}</p>
                                </div>
                            ) : (
                                <div className="flex flex-col items-center justify-center p-3 rounded-lg bg-slate-900/70 border border-dashed border-indigo-500/25 w-28 h-28 mx-auto">
                                    <Receipt className="w-6 h-6 opacity-40 mb-1 text-indigo-300" />
                                    <p className="font-mono text-[10px] text-indigo-300 text-center">No Active Receipt</p>
                                </div>
                            )}
                        </div>

                        <div className="relative z-10 grid grid-cols-2 gap-3 pt-3 border-t border-indigo-500/20 font-mono text-xs">
                            <div>
                                <span className="text-[10px] text-indigo-300/70 block">Seat</span>
                                <span className="font-bold text-emerald-400">{mySeat ? `Seat ${mySeat.seatNumber}` : 'Unassigned'}</span>
                            </div>
                            <div>
                                <span className="text-[10px] text-indigo-300/70 block">Valid Until</span>
                                <span className="font-bold text-amber-400 tabular-nums">
                                    {activeBooking ? formatIST(activeBooking.endDate, { dateOnly: true }) : 'Inactive'}
                                </span>
                            </div>
                            <div className="col-span-2 flex items-center justify-between pt-2 border-t border-indigo-500/15 text-[11px]">
                                <span className="text-indigo-200/80">Approved By: {approverUser?.name || 'Administration'}</span>
                                <span className="text-emerald-400 font-bold">Verified</span>
                            </div>
                        </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <Button
                            theme={theme}
                            onClick={downloadDashboardIDJpg}
                            disabled={isDownloading}
                            className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-xs flex items-center justify-center gap-1.5 cursor-pointer border-none"
                        >
                            {isDownloading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
                            <span>{isDownloading ? 'Saving...' : 'Download Pass (JPG)'}</span>
                        </Button>
                        <Button
                            theme={theme}
                            onClick={handlePrintDashboardID}
                            className="w-full py-2.5 min-h-[44px] rounded-xl bg-slate-800 hover:bg-slate-700 text-amber-300 font-semibold text-xs flex items-center justify-center gap-1.5 cursor-pointer border border-amber-500/30"
                        >
                            <Printer className="w-3.5 h-3.5 text-amber-400" />
                            <span>Print Pass</span>
                        </Button>
                    </div>

                    <div className={`flex items-center justify-between p-2.5 rounded-xl border ${
                        isDark ? 'bg-white/[0.03] border-white/10' : 'bg-slate-50 border-slate-200'
                    }`}>
                        <div className="min-w-0">
                            <p className="text-[10px] opacity-55">Member Username</p>
                            <p className="font-mono text-xs font-bold text-indigo-500 dark:text-indigo-300 truncate">{user.username}</p>
                        </div>
                        <button
                            type="button"
                            onClick={() => copyToClipboard(user.username)}
                            className={`h-8 px-2.5 rounded-lg border text-xs font-semibold flex items-center gap-1 cursor-pointer ${
                                isDark ? 'bg-white/5 border-white/15 hover:bg-white/10' : 'bg-white border-slate-200 hover:bg-slate-100'
                            }`}
                        >
                            {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                            <span>{copied ? 'Copied' : 'Copy'}</span>
                        </button>
                    </div>
                </div>
            </MechaTransformCard>
        );
    };

    // 6. AUTHORITY COMMAND LINKS MODULE
    const renderAuthorityLinksCard = (isPinnedCard: boolean, idx: number) => {
        return (
            <MechaTransformCard
                theme={theme}
                title="Authority Support Desk"
                subtitle="Direct Management Contacts"
                accent="indigo"
                icon={<SmartphoneIcon className="w-4 h-4" />}
                isCollapsed={minAuthority}
                onToggleCollapse={() => setMinAuthority(!minAuthority)}
                isPinned={isPinnedCard}
                headerActions={renderPinButton('authorityLinks')}
                compactSummary={approverUser ? `Admin: ${approverUser.name}` : 'Library Desk'}
                assemblyIndex={idx}
                assemblyKey={assemblyKey}
            >
                <div className="space-y-2.5">
                    {approverUser && (
                        <div className={`p-3 rounded-xl border flex items-center justify-between gap-3 ${
                            isDark ? 'bg-emerald-500/5 border-emerald-500/20' : 'bg-emerald-50/70 border-emerald-200'
                        }`}>
                            <div className="flex items-center gap-3 min-w-0">
                                <div className="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
                                    <UserCog className="w-4 h-4" />
                                </div>
                                <div className="min-w-0">
                                    <p className="text-[11px] opacity-60">Activation Admin</p>
                                    <p className="text-sm font-semibold truncate">{approverUser.name}</p>
                                </div>
                            </div>
                            <a
                                href={`tel:${approverUser.phone}`}
                                className="h-9 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold flex items-center gap-1.5 shrink-0 transition-colors"
                            >
                                <Phone className="w-3.5 h-3.5" />
                                <span>Call</span>
                            </a>
                        </div>
                    )}

                    <div className={`p-3 rounded-xl border flex items-center justify-between gap-3 ${
                        isDark ? 'bg-cyan-500/5 border-cyan-500/20' : 'bg-cyan-50/70 border-cyan-200'
                    }`}>
                        <div className="flex items-center gap-3 min-w-0">
                            <div className="w-9 h-9 rounded-xl bg-cyan-600 text-white flex items-center justify-center shrink-0">
                                <Crown className="w-4 h-4" />
                            </div>
                            <div className="min-w-0">
                                <p className="text-[11px] opacity-60">Library Owner</p>
                                <p className="text-sm font-semibold truncate">Official Support Desk</p>
                            </div>
                        </div>
                        <a
                            href={`tel:${appSettings?.owner_contact_phone || ''}`}
                            className="h-9 px-3 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-semibold flex items-center gap-1.5 shrink-0 transition-colors"
                        >
                            <Phone className="w-3.5 h-3.5" />
                            <span>Call</span>
                        </a>
                    </div>
                </div>
            </MechaTransformCard>
        );
    };

    // 7. QUICK WORKSPACE SERVICES MODULE
    const renderQuickServicesCard = (isPinnedCard: boolean, idx: number) => {
        const shortcuts = [
            { tab: 'STUDENT_SEAT_PORTAL', label: 'Vacant Seats', desc: 'Explore & Select', icon: Armchair, color: 'text-emerald-500' },
            { tab: 'RECEIPT_DOWNLOAD', label: 'My Receipts', desc: 'Download & Print', icon: Receipt, color: 'text-cyan-500' },
            { tab: 'PERSONAL_ID', label: 'Identity Card', desc: 'Official Pass', icon: IdCard, color: 'text-indigo-500' },
            { tab: 'MEMBERSHIP_EXTENSION', label: 'Extend Plan', desc: 'Renew Dates', icon: Zap, color: 'text-amber-500' },
            { tab: 'FEE_INSTALLMENTS', label: 'Installments', desc: 'Fee Schedule', icon: Coins, color: 'text-teal-500' },
            { tab: 'MESSENGER', label: 'Desk Chat', desc: 'Live Support', icon: MessageSquare, color: 'text-rose-500' }
        ];

        return (
            <MechaTransformCard
                theme={theme}
                title="Quick Workspace Services"
                subtitle="Direct Launch Controls"
                accent="amber"
                icon={<Layers className="w-4 h-4" />}
                isCollapsed={minQuickServices}
                onToggleCollapse={() => setMinQuickServices(!minQuickServices)}
                isPinned={isPinnedCard}
                headerActions={renderPinButton('quickServices')}
                compactSummary="6 Quick Shortcuts"
                assemblyIndex={idx}
                assemblyKey={assemblyKey}
            >
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                    {shortcuts.map((item) => {
                        const IconComp = item.icon;
                        return (
                            <button
                                key={item.tab}
                                type="button"
                                onClick={() => setActiveTab(item.tab)}
                                className={`p-3 rounded-xl border text-left transition-all duration-200 cursor-pointer group/sc hover:-translate-y-0.5 ${
                                    isDark
                                        ? 'bg-white/[0.03] border-white/10 hover:border-cyan-400/45 hover:bg-cyan-500/10'
                                        : 'bg-slate-50 border-slate-200 hover:border-cyan-500/45 hover:bg-cyan-50/70'
                                }`}
                            >
                                <div className="flex items-center justify-between mb-2">
                                    <IconComp className={`w-4 h-4 ${item.color} transition-transform group-hover/sc:scale-110`} />
                                    <ChevronRight className="w-3.5 h-3.5 opacity-35 group-hover/sc:opacity-90 group-hover/sc:translate-x-0.5 transition-all" />
                                </div>
                                <h5 className="text-xs font-bold truncate">{item.label}</h5>
                                <p className="text-[10px] opacity-60 truncate mt-0.5">{item.desc}</p>
                            </button>
                        );
                    })}
                </div>
            </MechaTransformCard>
        );
    };

    // 8. ELITE PERKS & RENEWALS MODULE
    const renderElitePerksCard = (isPinnedCard: boolean, idx: number) => {
        const offers = currentOfferTier
            ? [
                  { m: 3, val: currentOfferTier.m3, label: 'Quarterly Plan', barPct: 38 },
                  { m: 6, val: currentOfferTier.m6, label: 'Semi-Annual Plan', barPct: 68 },
                  { m: 12, val: currentOfferTier.m12, label: 'Annual Elite Plan', barPct: 100 }
              ].filter(o => o.val > 0)
            : [];

        return (
            <MechaTransformCard
                theme={theme}
                title="Renewal Plans & Offers"
                subtitle="Subscription Pricing Matrix"
                accent="amber"
                icon={<Tag className="w-4 h-4" />}
                isCollapsed={minElitePerks}
                onToggleCollapse={() => setMinElitePerks(!minElitePerks)}
                isPinned={isPinnedCard}
                headerActions={renderPinButton('elitePerks')}
                compactSummary={offers.length > 0 ? `${offers.length} Renewal Plans` : 'View Plans'}
                assemblyIndex={idx}
                assemblyKey={assemblyKey}
            >
                <div className="space-y-2.5">
                    {offers.length > 0 ? (
                        offers.map(offer => (
                            <button
                                key={offer.m}
                                type="button"
                                onClick={() => setActiveTab('MEMBERSHIP_EXTENSION')}
                                className={`w-full p-3.5 rounded-xl border flex items-center justify-between gap-3 group/offer transition-all cursor-pointer ${
                                    isDark
                                        ? 'bg-amber-500/5 border-amber-500/20 hover:bg-amber-500/15 hover:border-amber-400/50'
                                        : 'bg-amber-50/70 border-amber-200 hover:bg-amber-100/80'
                                }`}
                            >
                                <div className="text-left flex-1 min-w-0 space-y-1.5">
                                    <div className="flex items-center justify-between gap-2">
                                        <span className="text-xs font-semibold opacity-80">{offer.label} ({offer.m} Months)</span>
                                        <span className="font-mono text-base font-bold text-amber-600 dark:text-amber-300 tabular-nums">
                                            ₹{offer.val}
                                        </span>
                                    </div>
                                    <div className="h-1.5 w-full rounded-full bg-current/10 overflow-hidden">
                                        <div
                                            style={{ width: `${offer.barPct}%` }}
                                            className="h-full rounded-full bg-gradient-to-r from-amber-500 to-yellow-400"
                                        />
                                    </div>
                                </div>
                                <div className="w-8 h-8 rounded-lg bg-amber-500/15 text-amber-500 flex items-center justify-center shrink-0 group-hover/offer:translate-x-0.5 transition-transform">
                                    <ArrowRight className="w-4 h-4" />
                                </div>
                            </button>
                        ))
                    ) : (
                        <div className="py-6 text-center space-y-2">
                            <p className="text-xs opacity-65">Visit Membership Extension to view available renewal packages.</p>
                            <button
                                type="button"
                                onClick={() => setActiveTab('MEMBERSHIP_EXTENSION')}
                                className="px-4 py-2 rounded-xl bg-amber-500 text-slate-950 font-semibold text-xs cursor-pointer"
                            >
                                Open Renewal Options
                            </button>
                        </div>
                    )}
                </div>
            </MechaTransformCard>
        );
    };

    // 9. PERSONAL ACTIVITY LOGS MODULE
    const renderActivityLogsCard = (isPinnedCard: boolean, idx: number) => {
        return (
            <MechaTransformCard
                theme={theme}
                title="Activity Timeline"
                subtitle="Personal Attendance & Seat History"
                accent="emerald"
                icon={<History className="w-4 h-4" />}
                isCollapsed={minActivityMatrix}
                onToggleCollapse={() => setMinActivityMatrix(!minActivityMatrix)}
                isPinned={isPinnedCard}
                headerActions={renderPinButton('activityLogs')}
                compactSummary={`${personalLogs.length} Events Logged`}
                assemblyIndex={idx}
                assemblyKey={assemblyKey}
            >
                <div className="space-y-2.5 max-h-[340px] overflow-y-auto pr-1 custom-scrollbar">
                    {personalLogs.length > 0 ? (
                        personalLogs.map((log) => (
                            <div
                                key={log.id}
                                className={`p-3 rounded-xl border space-y-1 transition-colors ${
                                    log.type === 'SEAT'
                                        ? isDark
                                            ? 'bg-indigo-500/5 border-indigo-500/20'
                                            : 'bg-indigo-50/60 border-indigo-200'
                                        : isDark
                                            ? 'bg-emerald-500/5 border-emerald-500/20'
                                            : 'bg-emerald-50/60 border-emerald-200'
                                }`}
                            >
                                <div className="flex justify-between items-center gap-2 text-[11px]">
                                    <span className={`font-semibold ${log.type === 'SEAT' ? 'text-indigo-500 dark:text-indigo-300' : 'text-emerald-600 dark:text-emerald-300'}`}>
                                        {log.action}
                                    </span>
                                    <span className="font-mono opacity-55 tabular-nums">{formatIST(log.timestamp)}</span>
                                </div>
                                <p className="text-xs font-medium opacity-85 leading-relaxed">{log.details}</p>
                                {log.Discriptionoflogsinfulldetails && (
                                    <p className="text-[11px] opacity-60 italic pt-1 border-t border-current/10">
                                        {log.Discriptionoflogsinfulldetails}
                                    </p>
                                )}
                            </div>
                        ))
                    ) : (
                        <div className="py-8 text-center space-y-1.5">
                            <History className="w-8 h-8 opacity-25 mx-auto" />
                            <p className="text-xs font-semibold opacity-65">No activity recorded yet</p>
                        </div>
                    )}
                </div>
            </MechaTransformCard>
        );
    };

    const renderModuleCard = (moduleId: MemberModuleKey, isPinnedCard: boolean, idx: number) => {
        switch (moduleId) {
            case 'recentReceipts':
                return renderRecentReceiptsCard(isPinnedCard, idx);
            case 'activeBooking':
                return renderActiveBookingCard(isPinnedCard, idx);
            case 'wifiHotspots':
                return renderWifiHotspotsCard(isPinnedCard, idx);
            case 'identityVault':
                return renderIdentityVaultCard(isPinnedCard, idx);
            case 'presenceAnalytics':
                return renderPresenceAnalyticsCard(isPinnedCard, idx);
            case 'authorityLinks':
                return renderAuthorityLinksCard(isPinnedCard, idx);
            case 'quickServices':
                return renderQuickServicesCard(isPinnedCard, idx);
            case 'elitePerks':
                return renderElitePerksCard(isPinnedCard, idx);
            case 'activityLogs':
                return renderActivityLogsCard(isPinnedCard, idx);
            default:
                return null;
        }
    };

    const allModuleKeys: MemberModuleKey[] = [
        'recentReceipts',
        'activeBooking',
        'presenceAnalytics',
        'wifiHotspots',
        'identityVault',
        'authorityLinks',
        'quickServices',
        'elitePerks',
        'activityLogs'
    ];
    const unpinnedModules = allModuleKeys.filter(id => !pinnedModules.includes(id));

    // Precompute hero graphical telemetry from real member data
    const heroTelemetry = useMemo(() => {
        const nowMs = Date.now() + 5.5 * 60 * 60 * 1000;
        const startMs = activeBooking?.startDate ? new Date(activeBooking.startDate).getTime() : 0;
        const endMs = activeBooking?.endDate ? new Date(activeBooking.endDate).getTime() : 0;
        const totalSpan = Math.max(1, endMs - startMs);
        const remainingMs = Math.max(0, endMs - nowMs);
        const remainingDays = activeBooking ? Math.max(0, Math.ceil(remainingMs / (1000 * 60 * 60 * 24))) : 0;
        const validityPct = activeBooking && endMs > startMs
            ? Math.max(4, Math.min(100, Math.round((remainingMs / totalSpan) * 100)))
            : 0;
        const weekTotalHrs = attendanceData.reduce((s, d) => s + (Number(d.hours) || 0), 0);
        const activeDays = attendanceData.filter(d => d.hours > 0).length;
        const activeDue = activeBooking ? getBookingDueAmount(activeBooking) : 0;
        const activePaid = activeBooking ? getBookingPaidAmount(activeBooking) : 0;
        const activeTotal = activeBooking ? getBookingTotalFee(activeBooking) : 0;
        const feeSettledPct = activeTotal > 0
            ? Math.max(0, Math.min(100, Math.round((activePaid / activeTotal) * 100)))
            : activePaid > 0 ? 100 : 0;

        // Build inline SVG sparkline polyline from real 7-day attendanceData
        const maxVal = Math.max(2, ...attendanceData.map(d => d.hours));
        const sparkPoints = attendanceData.map((d, i) => {
            const x = (i / Math.max(1, attendanceData.length - 1)) * 64 + 2;
            const y = 26 - (d.hours / maxVal) * 20;
            return `${x.toFixed(1)},${y.toFixed(1)}`;
        }).join(' ');

        return {
            remainingDays,
            validityPct,
            weekTotalHrs,
            activeDays,
            activeDue,
            activePaid,
            feeSettledPct,
            sparkPoints
        };
    }, [activeBooking, attendanceData]);

    const bannerSource =
        appSettings?.gov?.bannerimg && appSettings.gov.bannerimg !== 'https://iili.io/fDdUVXR.md.jpg'
            ? appSettings.gov.bannerimg
            : memberHudBg;

    const ringR = 18;
    const ringCirc = 2 * Math.PI * ringR;
    const validityDashOffset = ringCirc - (heroTelemetry.validityPct / 100) * ringCirc;
    const feeDashOffset = ringCirc - (heroTelemetry.feeSettledPct / 100) * ringCirc;

    return (
        <div className="space-y-4 pb-16">
            <AlertDialog
                config={dialogConfig}
                onClose={() => setDialogConfig({ ...dialogConfig, isOpen: false })}
                theme={theme}
            />

            {selectedReceiptForModal && (
                <ReceiptModal
                    isOpen={!!selectedReceiptForModal}
                    onClose={() => setSelectedReceiptForModal(null)}
                    booking={selectedReceiptForModal}
                    user={user}
                    users={users}
                    seats={seats}
                    appSettings={appSettings}
                    theme={theme}
                    isGenerating={isReceiptGenerating}
                    onDownloadJpg={handleDownloadReceiptJpg}
                />
            )}

            <MemberDashboardCustomizerModal
                isOpen={isCustomizerOpen}
                onClose={() => setIsCustomizerOpen(false)}
                pinnedModuleIds={pinnedModules}
                onSave={handleSavePinnedModules}
                theme={theme}
            />

            {/* CINEMATIC MECHA-CHAMBER IDENTITY HERO */}
            <motion.section
                key={`hero-transform-${assemblyKey}`}
                initial={{ opacity: 0, y: 16, rotateX: -10 }}
                animate={{ opacity: 1, y: 0, rotateX: 0 }}
                transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
                className="mecha-perspective px-1 space-y-3"
            >
                <div className="chamakila-card chamakila-card-active relative w-full rounded-3xl overflow-hidden shadow-2xl h-48 sm:h-56 md:h-64 border-2 border-cyan-400/45 bg-[#030b17] group">
                    <img
                        src={bannerSource}
                        onError={(e) => {
                            const img = e.currentTarget as HTMLImageElement;
                            if (img.src !== memberHudBg) {
                                img.src = memberHudBg;
                            }
                        }}
                        className="w-full h-full object-cover object-center opacity-70 brightness-95 transition-transform duration-1000 group-hover:scale-105"
                        alt="Member Command Chamber"
                        referrerPolicy="no-referrer"
                    />

                    {/* Measured Contrast Scrim + Blueprint Micro-Grid */}
                    <div className="absolute inset-0 bg-gradient-to-t from-[#030914] via-[#030914]/50 to-[#030914]/35" />
                    <div className="absolute inset-0 scifi-hud-grid opacity-55 pointer-events-none" />

                    {/* Rotating Mechanical Blueprint Schematic on Right */}
                    <svg
                        viewBox="0 0 260 260"
                        className="absolute -right-10 -top-10 w-60 h-60 sm:w-72 sm:h-72 pointer-events-none opacity-45"
                        aria-hidden="true"
                    >
                        <g className="mecha-radar-spin" style={{ transformOrigin: '130px 130px' }}>
                            <circle cx="130" cy="130" r="108" fill="none" stroke="#22d3ee" strokeWidth="1" strokeDasharray="16 12" />
                            <circle cx="130" cy="130" r="88" fill="none" stroke="#14b8a6" strokeWidth="1.5" strokeDasharray="36 18 6 18" />
                        </g>
                        <g className="mecha-radar-spin-rev" style={{ transformOrigin: '130px 130px' }}>
                            <polygon
                                points="130,52 197,91 197,169 130,208 63,169 63,91"
                                fill="none"
                                stroke="#38bdf8"
                                strokeWidth="1.2"
                                strokeOpacity="0.65"
                            />
                            <circle cx="130" cy="130" r="42" fill="none" stroke="#22d3ee" strokeWidth="1" strokeDasharray="6 6" />
                        </g>
                    </svg>

                    {/* Optical Scanline Sweep */}
                    <div className="absolute inset-x-0 top-0 h-16 bg-gradient-to-b from-cyan-400/20 via-teal-400/5 to-transparent scifi-scanline-beam pointer-events-none" />

                    {/* Articulated 4-Corner Armor Clamps */}
                    <div className="absolute top-3 left-3 w-4 h-4 border-t-2 border-l-2 border-cyan-400/80 pointer-events-none" />
                    <div className="absolute top-3 right-3 w-4 h-4 border-t-2 border-r-2 border-cyan-400/80 pointer-events-none" />
                    <div className="absolute bottom-3 left-3 w-4 h-4 border-b-2 border-l-2 border-cyan-400/50 pointer-events-none" />
                    <div className="absolute bottom-3 right-3 w-4 h-4 border-b-2 border-r-2 border-cyan-400/50 pointer-events-none" />

                    {/* Top Metadata Line (clean, unboxed) */}
                    <div className="absolute top-4 left-5 right-5 flex items-center justify-between gap-3 text-xs">
                        <div className="flex items-center gap-2 text-cyan-200 font-mono">
                            <Cpu className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                            <span className="font-semibold tracking-wide truncate">Member Workspace</span>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                            <Badge status={isTempMember ? 'TEMPORARY' : 'PERMANENT'} />
                        </div>
                    </div>
                </div>

                {/* Overlapping Armored Avatar Pod & Identity Details */}
                <div className="relative -mt-16 sm:-mt-24 md:-mt-28 mx-3 sm:mx-6 flex flex-col sm:flex-row items-center sm:items-end gap-4 pb-1">
                    <div className="relative group/avatar cursor-pointer shrink-0">
                        {/* Dual Counter-Rotating Mechanical Rings */}
                        <svg
                            viewBox="0 0 180 180"
                            className="absolute -inset-2.5 w-[calc(100%+20px)] h-[calc(100%+20px)] mecha-radar-spin pointer-events-none opacity-85"
                            aria-hidden="true"
                        >
                            <rect
                                x="6"
                                y="6"
                                width="168"
                                height="168"
                                rx="34"
                                fill="none"
                                stroke={isTempMember ? '#818cf8' : '#22d3ee'}
                                strokeWidth="1.8"
                                strokeDasharray="22 10 6 10"
                                strokeOpacity="0.8"
                            />
                        </svg>

                        <div
                            onClick={() => {
                                if (user.photoUrl) {
                                    openStudentPhotoLightbox({
                                        photoUrl: user.photoUrl,
                                        studentName: user.name,
                                        studentPhone: user.phone,
                                        seatNumber: mySeat?.seatNumber,
                                        cabinId: mySeat?.cabinId,
                                        user: user,
                                        booking: activeBooking,
                                        seat: mySeat
                                    });
                                }
                            }}
                            className={`relative z-10 w-28 h-28 sm:w-36 sm:h-36 md:w-40 md:h-40 rounded-3xl overflow-hidden flex items-center justify-center font-display font-black text-4xl sm:text-5xl text-white shadow-2xl border-4 border-white dark:border-slate-950 ring-2 ring-cyan-400/55 transition-transform duration-300 hover:scale-105 active:scale-95 ${
                                isTempMember
                                    ? 'bg-gradient-to-br from-indigo-600 to-violet-700'
                                    : 'bg-gradient-to-br from-cyan-600 via-teal-600 to-emerald-700'
                            }`}
                            title={user.photoUrl ? 'Click to view full photo' : 'Member Profile'}
                        >
                            {user.photoUrl ? (
                                <img
                                    src={convertGoogleDriveUrlToDirect(user.photoUrl)}
                                    alt={user.name}
                                    className="w-full h-full object-cover select-none"
                                    referrerPolicy="no-referrer"
                                />
                            ) : (
                                user.name?.charAt(0) || '?'
                            )}

                            {user.photoUrl && (
                                <div className="absolute inset-0 bg-black/50 opacity-0 group-hover/avatar:opacity-100 transition-opacity flex flex-col items-center justify-center gap-1 text-white text-[11px] font-semibold">
                                    <Eye className="w-5 h-5 text-cyan-300" />
                                    <span>View Photo</span>
                                </div>
                            )}
                        </div>

                        {/* Verified Shield */}
                        <div className="absolute z-20 -top-1 -left-1 p-1.5 sm:p-2 bg-emerald-500 text-white rounded-xl border-2 sm:border-4 border-white dark:border-slate-950 shadow-md">
                            <ShieldCheck className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                        </div>

                        {/* Photo Permission Lock or Upload Camera */}
                        {isPhotoLocked ? (
                            <div
                                className="absolute z-20 -bottom-1 -right-1 p-2 sm:p-2.5 bg-amber-400 text-slate-950 rounded-xl border-2 sm:border-4 border-white dark:border-slate-950 shadow-lg flex items-center justify-center cursor-help"
                                title="Photo update locked by Administration"
                            >
                                <Lock className="w-4 h-4 text-slate-950" />
                            </div>
                        ) : (
                            <button
                                type="button"
                                onClick={(e) => {
                                    e.stopPropagation();
                                    photoInputRef.current?.click();
                                }}
                                disabled={isUpdatingPhoto}
                                className="absolute z-20 -bottom-1 -right-1 p-2 sm:p-2.5 bg-cyan-400 hover:bg-cyan-300 text-slate-950 rounded-xl border-2 sm:border-4 border-white dark:border-slate-950 shadow-lg flex items-center justify-center cursor-pointer transition-transform hover:scale-110 active:scale-95"
                                title="Update Photo"
                            >
                                {isUpdatingPhoto ? (
                                    <Loader2 className="w-4 h-4 animate-spin" />
                                ) : (
                                    <Camera className="w-4 h-4" />
                                )}
                            </button>
                        )}
                        <input
                            ref={photoInputRef}
                            type="file"
                            accept="image/jpeg,image/png,image/webp,image/jpg"
                            className="hidden"
                            onChange={handleMemberPhotoUpload}
                        />
                    </div>

                    <div className="flex-1 text-center sm:text-left space-y-1.5 mb-1 min-w-0">
                        <h2 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight leading-tight text-balance truncate">
                            {user.name || 'Member'}
                        </h2>
                        <div className="flex flex-wrap justify-center sm:justify-start items-center gap-x-3 gap-y-1.5 text-xs opacity-80">
                            <span className="inline-flex items-center gap-1 font-medium">
                                <Crown className={`w-3.5 h-3.5 ${isTempMember ? 'text-indigo-400' : 'text-cyan-500'}`} />
                                {isTempMember ? 'Temporary Member' : 'Permanent Member'}
                            </span>
                            <span aria-hidden="true" className="opacity-40">·</span>
                            <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                                <Fingerprint className="w-3.5 h-3.5 text-teal-500" />
                                ID #{user.username}
                            </span>
                            <span aria-hidden="true" className="opacity-40">·</span>
                            <button
                                type="button"
                                onClick={() => setShowPin(!showPin)}
                                className="inline-flex items-center gap-1.5 font-mono text-cyan-600 dark:text-cyan-300 hover:underline cursor-pointer"
                            >
                                <Key className="w-3 h-3" />
                                <span>PIN: {showPin ? user.pin : '••••'}</span>
                                {showPin ? <Eye className="w-3 h-3 opacity-70" /> : <Lock className="w-3 h-3 opacity-70" />}
                            </button>
                        </div>
                    </div>
                </div>

                {/* 4 TRANSFORMING GRAPHICAL TELEMETRY PODS (FULL-WIDTH ROW) */}
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3 pt-1">
                    {/* Pod 1: Assigned Seat Pod + Mini Desk Schematic */}
                    <motion.button
                        type="button"
                        initial={{ opacity: 0, y: 18, rotateX: -18 }}
                        animate={{ opacity: 1, y: 0, rotateX: 0 }}
                        transition={{ duration: 0.48, delay: 0.05, ease: [0.16, 1, 0.3, 1] }}
                        onClick={() => setActiveTab('STUDENT_SEAT_PORTAL')}
                        className={`chamakila-card chamakila-card-active text-left rounded-2xl p-3.5 border transition-all duration-200 flex items-center justify-between gap-2 cursor-pointer group/kpi hover:-translate-y-0.5 ${
                            isDark
                                ? 'bg-gradient-to-br from-[#07142a] to-[#0a1d3a] border-cyan-400/40 hover:border-cyan-300/80 shadow-lg shadow-cyan-500/10'
                                : 'bg-gradient-to-br from-white to-cyan-50/70 border-cyan-300 hover:border-cyan-500 shadow-sm'
                        }`}
                    >
                        <div className="min-w-0">
                            <p className="text-[11px] font-medium opacity-60">Assigned Seat</p>
                            <p className="font-display text-xl font-extrabold text-cyan-600 dark:text-cyan-300 tabular-nums truncate">
                                {mySeat ? `#${mySeat.seatNumber}` : 'Unassigned'}
                            </p>
                            <p className="text-[11px] opacity-60 truncate">
                                {mySeat ? `Cabin ${mySeat.cabinId || 'Main'}` : 'Choose a seat'}
                            </p>
                        </div>
                        <div className="w-11 h-11 rounded-xl bg-cyan-500/15 border border-cyan-400/30 flex items-center justify-center text-cyan-500 dark:text-cyan-300 shrink-0 group-hover/kpi:scale-105 transition-transform">
                            <Armchair className="w-5 h-5" />
                        </div>
                    </motion.button>

                    {/* Pod 2: Membership Validity SVG Reactor Gauge */}
                    <motion.div
                        initial={{ opacity: 0, y: 18, rotateX: -18 }}
                        animate={{ opacity: 1, y: 0, rotateX: 0 }}
                        transition={{ duration: 0.48, delay: 0.11, ease: [0.16, 1, 0.3, 1] }}
                        className={`chamakila-card chamakila-card-active rounded-2xl p-3.5 border flex items-center justify-between gap-2 ${
                            isDark
                                ? 'bg-gradient-to-br from-[#07142a] to-[#082625] border-emerald-400/40 shadow-lg shadow-emerald-500/10'
                                : 'bg-gradient-to-br from-white to-emerald-50/70 border-emerald-300 shadow-sm'
                        }`}
                    >
                        <div className="min-w-0">
                            <p className="text-[11px] font-medium opacity-60">Membership</p>
                            <p className={`font-display text-xl font-extrabold tabular-nums truncate ${
                                heroTelemetry.remainingDays > 5
                                    ? 'text-emerald-600 dark:text-emerald-300'
                                    : heroTelemetry.remainingDays > 0
                                        ? 'text-amber-500'
                                        : 'text-rose-500'
                            }`}>
                                {activeBooking ? `${heroTelemetry.remainingDays}d Left` : 'Inactive'}
                            </p>
                            <p className="font-mono text-[11px] opacity-60 truncate tabular-nums">
                                {activeBooking ? formatIST(activeBooking.endDate, { dateOnly: true }) : 'No active plan'}
                            </p>
                        </div>
                        <div className="relative w-12 h-12 shrink-0 flex items-center justify-center">
                            <svg viewBox="0 0 48 48" className="w-full h-full -rotate-90" aria-hidden="true">
                                <circle cx="24" cy="24" r={ringR} fill="none" stroke="currentColor" strokeOpacity="0.12" strokeWidth="4" />
                                <circle
                                    cx="24"
                                    cy="24"
                                    r={ringR}
                                    fill="none"
                                    stroke={heroTelemetry.remainingDays > 5 ? '#10b981' : heroTelemetry.remainingDays > 0 ? '#f59e0b' : '#f43f5e'}
                                    strokeWidth="4"
                                    strokeLinecap="round"
                                    strokeDasharray={ringCirc}
                                    strokeDashoffset={validityDashOffset}
                                />
                            </svg>
                            <span className="absolute font-mono text-[10px] font-bold tabular-nums">{heroTelemetry.validityPct}%</span>
                        </div>
                    </motion.div>

                    {/* Pod 3: 7-Day Focus Inline Sparkline Pod */}
                    <motion.div
                        initial={{ opacity: 0, y: 18, rotateX: -18 }}
                        animate={{ opacity: 1, y: 0, rotateX: 0 }}
                        transition={{ duration: 0.48, delay: 0.17, ease: [0.16, 1, 0.3, 1] }}
                        className={`chamakila-card chamakila-card-active rounded-2xl p-3.5 border flex items-center justify-between gap-2 ${
                            isDark
                                ? 'bg-gradient-to-br from-[#07142a] to-[#131438] border-indigo-400/40 shadow-lg shadow-indigo-500/10'
                                : 'bg-gradient-to-br from-white to-indigo-50/70 border-indigo-300 shadow-sm'
                        }`}
                    >
                        <div className="min-w-0">
                            <p className="text-[11px] font-medium opacity-60">7-Day Focus</p>
                            <p className="font-display text-xl font-extrabold text-indigo-600 dark:text-indigo-300 tabular-nums">
                                {heroTelemetry.weekTotalHrs.toFixed(1)}h
                            </p>
                            <p className="font-mono text-[11px] opacity-60 truncate tabular-nums">
                                {heroTelemetry.activeDays}/7 Active Days
                            </p>
                        </div>
                        <svg viewBox="0 0 68 30" className="w-16 h-9 shrink-0 overflow-visible" aria-hidden="true">
                            <polyline
                                fill="none"
                                stroke="#818cf8"
                                strokeWidth="2.2"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                points={heroTelemetry.sparkPoints}
                            />
                        </svg>
                    </motion.div>

                    {/* Pod 4: Fee Ledger Progress Ring Pod */}
                    <motion.button
                        type="button"
                        initial={{ opacity: 0, y: 18, rotateX: -18 }}
                        animate={{ opacity: 1, y: 0, rotateX: 0 }}
                        transition={{ duration: 0.48, delay: 0.23, ease: [0.16, 1, 0.3, 1] }}
                        onClick={() => {
                            if (displayedReceiptBooking || activeBooking) {
                                setSelectedReceiptForModal(displayedReceiptBooking || activeBooking);
                            } else {
                                setActiveTab('RECEIPT_DOWNLOAD');
                            }
                        }}
                        className={`chamakila-card chamakila-card-active text-left rounded-2xl p-3.5 border transition-all duration-200 flex items-center justify-between gap-2 cursor-pointer hover:-translate-y-0.5 ${
                            isDark
                                ? 'bg-gradient-to-br from-[#07142a] to-[#261b0b] border-amber-400/40 hover:border-amber-300/80 shadow-lg shadow-amber-500/10'
                                : 'bg-gradient-to-br from-white to-amber-50/70 border-amber-300 hover:border-amber-500 shadow-sm'
                        }`}
                    >
                        <div className="min-w-0">
                            <p className="text-[11px] font-medium opacity-60">Fee Ledger</p>
                            <p className={`font-display text-xl font-extrabold tabular-nums truncate ${
                                heroTelemetry.activeDue > 0 ? 'text-amber-500' : 'text-emerald-600 dark:text-emerald-300'
                            }`}>
                                {heroTelemetry.activeDue > 0 ? `₹${heroTelemetry.activeDue} Due` : `₹${heroTelemetry.activePaid} Paid`}
                            </p>
                            <p className="font-mono text-[11px] opacity-60 truncate tabular-nums">
                                {approvedBookings.length} Receipt{approvedBookings.length === 1 ? '' : 's'}
                            </p>
                        </div>
                        <div className="relative w-12 h-12 shrink-0 flex items-center justify-center">
                            <svg viewBox="0 0 48 48" className="w-full h-full -rotate-90" aria-hidden="true">
                                <circle cx="24" cy="24" r={ringR} fill="none" stroke="currentColor" strokeOpacity="0.12" strokeWidth="4" />
                                <circle
                                    cx="24"
                                    cy="24"
                                    r={ringR}
                                    fill="none"
                                    stroke={heroTelemetry.activeDue > 0 ? '#f59e0b' : '#10b981'}
                                    strokeWidth="4"
                                    strokeLinecap="round"
                                    strokeDasharray={ringCirc}
                                    strokeDashoffset={feeDashOffset}
                                />
                            </svg>
                            <span className="absolute font-mono text-[10px] font-bold tabular-nums">{heroTelemetry.feeSettledPct}%</span>
                        </div>
                    </motion.button>
                </div>
            </motion.section>

            {/* INLINE MISSING PHOTO PROMPT BANNER (SHOWS WHENEVER MEMBER HAS NO PROFILE PHOTO YET) */}
            {!memberHasPhoto && (
                <div className="px-1">
                    <div className={`chamakila-card chamakila-card-active p-4 rounded-2xl border-2 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 ${
                        isDark
                            ? 'bg-gradient-to-r from-amber-500/20 via-orange-500/10 to-cyan-500/15 border-amber-400/60 text-white shadow-lg'
                            : 'bg-gradient-to-r from-amber-50 via-orange-50 to-cyan-50 border-amber-400 text-slate-900 shadow-md'
                    }`}>
                        <div className="flex items-center gap-3 min-w-0">
                            <div className="w-11 h-11 rounded-xl bg-amber-500 text-slate-950 flex items-center justify-center shrink-0 shadow">
                                <Camera className="w-5 h-5" />
                            </div>
                            <div className="min-w-0">
                                <h4 className="text-sm font-black tracking-tight">
                                    प्रोफ़ाइल फ़ोटो अपलोड करें (Photo Required for ID Pass)
                                </h4>
                                <p className="text-xs opacity-80">
                                    आपका ID कार्ड व QR वेरिफिकेशन पूरा करने के लिए कृपया अपनी पासपोर्ट फ़ोटो अपलोड करें।
                                </p>
                            </div>
                        </div>
                        <button
                            type="button"
                            onClick={() => photoInputRef.current?.click()}
                            disabled={isUpdatingPhoto}
                            className="min-h-[42px] px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs uppercase tracking-wider flex items-center gap-2 shrink-0 cursor-pointer shadow-md active:scale-95 transition-all"
                        >
                            {isUpdatingPhoto ? <Loader2 className="w-4 h-4 animate-spin" /> : <Camera className="w-4 h-4" />}
                            <span>{isUpdatingPhoto ? 'Uploading...' : 'Upload Photo Now'}</span>
                        </button>
                    </div>
                </div>
            )}

            {/* PERSONAL DISPATCHES & GLOBAL BROADCASTS */}
            <div className="space-y-3">
                {managementMessages.length > 0 && (
                    <div className="px-1">
                        <div className="p-4 rounded-2xl bg-indigo-950 text-white shadow-lg relative overflow-hidden border border-indigo-400/25">
                            <div className="flex items-center gap-2 mb-3">
                                <div className="p-1.5 rounded-lg bg-indigo-500/25 text-cyan-300">
                                    <BellRing className="w-4 h-4" />
                                </div>
                                <h4 className="font-display text-sm font-bold tracking-wide">Personal Dispatch from Administration</h4>
                            </div>
                            <div className="space-y-2">
                                {managementMessages.map(msg => (
                                    <div key={msg.id} className="p-3 rounded-xl bg-white/5 border border-white/10">
                                        <p className="text-xs font-medium text-slate-100 whitespace-pre-wrap">{msg.message}</p>
                                        <div className="mt-1.5 flex justify-between items-center text-[10px] font-mono text-indigo-200/60 tabular-nums">
                                            <span>Library Administration</span>
                                            <span>{formatIST(msg.timestamp, { timeOnly: true })}</span>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    </div>
                )}

                <div className="px-1">
                    <BroadcastSection
                        broadcasts={broadcasts}
                        currentUserRole={user.role}
                        currentUserId={user.id}
                        theme={theme}
                    />
                </div>
            </div>

            {/* MECHA WORKSPACE CONTROL BAR (TRANSFORM / DEPLOY / FOLD / FILTER / CUSTOMIZE) */}
            <div className="px-1">
                <div className={`chamakila-card p-3.5 sm:p-4 rounded-2xl border flex flex-col md:flex-row items-start md:items-center justify-between gap-3 ${
                    isDark
                        ? 'bg-[#071022]/90 border-cyan-500/30'
                        : 'bg-white border-slate-200 shadow-sm'
                }`}>
                    <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-cyan-500 to-teal-600 text-white flex items-center justify-center shrink-0 shadow-md">
                            <Cpu className="w-5 h-5" />
                        </div>
                        <div>
                            <div className="flex items-center gap-2">
                                <h3 className="font-display text-sm sm:text-base font-bold tracking-tight">
                                    Modular Workspace Deck
                                </h3>
                                <span className="text-xs font-mono text-cyan-600 dark:text-cyan-300">
                                    · {pinnedModules.length} Pinned
                                </span>
                            </div>
                            <p className="text-xs opacity-65">
                                Unfold, fold, or replay mechanical card transformation across your dashboard
                            </p>
                        </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 w-full md:w-auto justify-end">
                        {/* Mechanical Transform Actions */}
                        <button
                            type="button"
                            onClick={handleReplayTransform}
                            className={`h-9 px-3 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                                isDark
                                    ? 'bg-cyan-500/15 border-cyan-400/40 text-cyan-300 hover:bg-cyan-500/25'
                                    : 'bg-cyan-50 border-cyan-300 text-cyan-700 hover:bg-cyan-100'
                            }`}
                            title="Replay full mechanical transformation sequence"
                        >
                            <RotateCw className="w-3.5 h-3.5" />
                            <span>Transform</span>
                        </button>

                        <button
                            type="button"
                            onClick={allFolded ? handleDeployAll : handleFoldAll}
                            className={`h-9 px-3 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                                isDark
                                    ? 'bg-white/5 border-white/15 text-slate-200 hover:bg-white/10'
                                    : 'bg-slate-100 border-slate-200 text-slate-700 hover:bg-slate-200'
                            }`}
                            title={allFolded ? 'Unfold all workspace cards' : 'Fold all cards into compact pods'}
                        >
                            {allFolded ? <Maximize2 className="w-3.5 h-3.5" /> : <Minimize2 className="w-3.5 h-3.5" />}
                            <span>{allFolded ? 'Unfold All' : 'Fold All'}</span>
                        </button>

                        {/* Segmented Filter Control */}
                        <div className={`p-1 rounded-xl border flex items-center text-xs font-semibold ${
                            isDark ? 'bg-black/40 border-white/10' : 'bg-slate-100 border-slate-200'
                        }`}>
                            <button
                                id="show-all-modules-btn"
                                type="button"
                                onClick={() => setFilterMode('ALL')}
                                className={`px-3 py-1 rounded-lg transition-all cursor-pointer whitespace-nowrap ${
                                    filterMode === 'ALL'
                                        ? isDark
                                            ? 'bg-slate-800 text-white shadow-sm'
                                            : 'bg-white text-slate-900 shadow-sm'
                                        : 'opacity-65 hover:opacity-100'
                                }`}
                            >
                                All Cards
                            </button>
                            <button
                                id="show-pinned-only-btn"
                                type="button"
                                onClick={() => setFilterMode('PINNED_ONLY')}
                                className={`px-3 py-1 rounded-lg transition-all flex items-center gap-1 cursor-pointer whitespace-nowrap ${
                                    filterMode === 'PINNED_ONLY'
                                        ? 'bg-cyan-600 text-white shadow-sm'
                                        : 'opacity-65 hover:opacity-100'
                                }`}
                            >
                                <Pin className="w-3 h-3" />
                                <span>Pinned ({pinnedModules.length})</span>
                            </button>
                        </div>

                        <button
                            id="open-customize-dashboard-btn"
                            type="button"
                            onClick={() => setIsCustomizerOpen(true)}
                            className="h-9 px-3.5 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-xs font-semibold shadow-sm transition-all flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                        >
                            <SlidersHorizontal className="w-3.5 h-3.5" />
                            <span>Customize</span>
                        </button>
                    </div>
                </div>
            </div>

            {/* SECTION 1: PINNED TRANSFORMING MODULES */}
            {pinnedModules.length > 0 ? (
                <div className="space-y-3 px-1">
                    <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 text-xs">
                            <Pin className="w-3.5 h-3.5 text-amber-500 fill-amber-500" />
                            <h4 className="font-display font-bold text-sm">Pinned Priority Modules</h4>
                            <span className="opacity-55 font-mono">· {pinnedModules.length} Active</span>
                        </div>
                        <button
                            type="button"
                            onClick={() => setIsCustomizerOpen(true)}
                            className="text-xs font-semibold text-cyan-600 dark:text-cyan-400 hover:underline flex items-center gap-1 cursor-pointer"
                        >
                            <span>Reorder</span>
                            <ChevronRight className="w-3.5 h-3.5" />
                        </button>
                    </div>

                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
                        {pinnedModules.map((modId, i) => (
                            <div key={modId} className="w-full">
                                {renderModuleCard(modId, true, i)}
                            </div>
                        ))}
                    </div>
                </div>
            ) : (
                <div className={`p-6 rounded-2xl border border-dashed border-amber-500/35 text-center space-y-3 mx-1 ${
                    isDark ? 'bg-slate-950/70' : 'bg-white'
                }`}>
                    <div className="w-12 h-12 rounded-2xl bg-amber-500/15 text-amber-500 flex items-center justify-center mx-auto">
                        <PinOff className="w-6 h-6" />
                    </div>
                    <div>
                        <h4 className="font-display text-base font-bold">No Modules Pinned</h4>
                        <p className="text-xs opacity-65 max-w-sm mx-auto mt-1">
                            Pin your frequently used cards such as Recent Receipts or Active Seat to keep them at the top.
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={() => handleSavePinnedModules([...DEFAULT_MEMBER_PINNED_MODULES])}
                        className="px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-semibold text-xs inline-flex items-center gap-1.5 cursor-pointer"
                    >
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>Restore Recommended Cards</span>
                    </button>
                </div>
            )}

            {/* SECTION 2: ADDITIONAL TRANSFORMING MODULES */}
            {filterMode === 'ALL' && unpinnedModules.length > 0 && (
                <div className="space-y-3 pt-4 border-t border-current/10 px-1">
                    <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 text-xs">
                            <Layers className="w-3.5 h-3.5 opacity-60" />
                            <h4 className="font-display font-bold text-sm">Additional Workspace Modules</h4>
                            <span className="opacity-55 font-mono">· {unpinnedModules.length} Modules</span>
                        </div>
                        <span className="text-[11px] opacity-55 hidden sm:inline">Click Pin on any card to prioritize it</span>
                    </div>

                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
                        {unpinnedModules.map((modId, i) => (
                            <div key={modId} className="w-full">
                                {renderModuleCard(modId, false, pinnedModules.length + i)}
                            </div>
                        ))}
                    </div>
                </div>
            )}

            {/* ARCHITECT SIGNATURE FOOTER */}
            <div className="pt-12 border-t border-current/10 flex flex-col items-center text-center space-y-4">
                <div className="p-4 rounded-2xl bg-slate-900 text-white shadow-xl flex flex-col items-center gap-3 w-full max-w-xs border border-cyan-500/20">
                    <div className="w-11 h-11 rounded-xl bg-teal-600 flex items-center justify-center font-display font-bold text-lg">
                        BP
                    </div>
                    <div>
                        <h5 className="font-display text-sm font-bold tracking-wide">{appSettings?.developer_name || 'Bhupendra Parte'}</h5>
                        <p className="text-[11px] opacity-60">Lead Systems Architect</p>
                    </div>
                    <div className="w-full h-[1px] bg-white/10" />
                    <div className="flex gap-3">
                        <a
                            href={`tel:${appSettings?.developer_contact_number || '7697665369'}`}
                            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/10 hover:bg-teal-600 transition-colors text-xs font-semibold"
                        >
                            <Phone className="w-3.5 h-3.5" />
                            <span>Call</span>
                        </a>
                        <a
                            href={`https://instagram.com/${appSettings?.developer_instragramid || 'circuit.babu'}`}
                            target="_blank"
                            rel="noreferrer"
                            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/10 hover:bg-teal-600 transition-colors text-xs font-semibold"
                        >
                            <Instagram className="w-3.5 h-3.5" />
                            <span>Instagram</span>
                        </a>
                    </div>
                </div>
            </div>

            {/* SEAT QR SCANNER MODAL */}
            {isScannerOpen && (
                <div className="fixed inset-0 bg-black/95 backdrop-blur-2xl z-[150] flex items-center justify-center p-5">
                    <div className="w-full max-w-md space-y-6 text-white">
                        <div className="flex justify-between items-center">
                            <h2 className="font-display text-2xl font-bold tracking-tight">Scan Seat QR Code</h2>
                            <button
                                type="button"
                                onClick={stopScanner}
                                className="p-3 bg-white/10 hover:bg-rose-500/30 rounded-full transition-all cursor-pointer"
                                aria-label="Close scanner"
                            >
                                <X className="w-6 h-6" />
                            </button>
                        </div>
                        <div className="relative aspect-square w-full rounded-3xl overflow-hidden border-2 border-cyan-400/50 bg-black shadow-[0_0_60px_rgba(34,211,238,0.25)]">
                            <div id={scannerContainerId} className="w-full h-full" />
                        </div>
                        <div className="p-4 rounded-2xl bg-white/5 border border-white/10 flex items-start gap-3 text-slate-300">
                            <Info className="w-5 h-5 text-cyan-400 mt-0.5 shrink-0" />
                            <p className="text-xs leading-relaxed">
                                Align the desk seat QR code inside the camera frame to request a seat swap.
                            </p>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
});

export default MemberDashboard;
