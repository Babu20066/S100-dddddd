import React, { useState, useMemo } from 'react';
import { 
    DollarSign, Users, PieChart, Activity, ChevronDown, ChevronUp,
    Grid, Wifi, Settings, UserPlus, RefreshCw, UserCheck, TrendingUp,
    BarChart3, Calendar, AlertTriangle, Scan, Zap, UserRound, Coins,
    FileSpreadsheet, MessageCircle, Clock, CheckCircle2, ChevronRight,
    FileText, X, Loader2, AlertCircle, CreditCard, Wallet, ExternalLink, Sparkles,
    Search, Filter, Smartphone, QrCode, Download, Copy, Check, Printer, Eye, EyeOff,
    Armchair, Phone, WifiOff, Sliders, Trash2, Megaphone, Save
} from 'lucide-react';
import { Card, Button, Badge, AppTheme, formatIST } from '../../UI';
import { User, Seat, Booking, Role, Broadcast, PaymentMode } from '../../types';
import { DashboardWidgetConfig, WidgetKey } from './DashboardWidgetCustomizer';
import BroadcastSection from './BroadcastSection';
import { MockDb } from '../../services/mockDb';
import { exportFeeInstallmentsExcel } from '../utils/spreadsheetExportHelper';
import { formatCleanSeatNumber, resolveMemberSeatWithHistory } from '../utils/seatHelper';
import {
    getBookingDueAmount,
    getBookingPaidAmount,
    getBookingTotalFee,
    getBookingInstallmentsList,
    isBookingCancelledOrRejected,
    getTodayISTStr,
    normalizePhone10,
    toISTDateStr
} from '../utils/bookingHelper';
import { FeeInstallmentReportModal } from './FeeInstallmentReportModal';
import { CombinedLedgerAndNodesConsole, resolveEntryOperator } from './CombinedLedgerAndNodesConsole';
import { openStudentPhotoLightbox } from './StudentPhotoLightboxModal';
import { convertGoogleDriveUrlToDirect } from '../utils/studentPhotoHelper';
import { ALL_COMMAND_ACTIONS } from './CommandDeckCustomizerModal';
import ReceiptModal from '../../ReceiptModal';
import { safeHtml2Canvas, safeHtml2Jpg } from '../utils/pdfExportHelper';
import { printHtmlElementDirect } from '../utils/directPrintHelper';
import { getStoredWhatsAppTemplates, compileWhatsAppTemplate } from '../utils/whatsappHelper';
import { MechaWidgetChassis } from './MechaWidgetChassis';
import { MechaAccent } from './MechaTransformCard';
import { OfflineQrImg } from './OfflineQrImg';

export interface AdminDashboardWidgetsRendererProps {
    users?: User[];
    bookings?: Booking[];
    widgetConfig: DashboardWidgetConfig;
    effectiveWidgetOrder: WidgetKey[];
    theme: AppTheme;
    currentUser: User;
    revenueData: any[];
    activeMembersCount: number;
    occupancyStats: { occupied: number; totalSeats: number; available: number };
    pendingExtensions: any[];
    duplicateCount: number;
    seats: Seat[];
    activeWifis: any[];
    broadcasts: Broadcast[];
    onRefresh: () => void;
    onAddMember: () => void;
    setActiveTab?: (tab: any) => void;
    setSelectedSeatForModal: (seat: Seat | null) => void;
    setEditingBroadcast: (b: Broadcast | undefined) => void;
    setIsBroadcastManagerOpen: (open: boolean) => void;
    setDialogConfig: (cfg: any) => void;
    chartFilterType: 'DAILY' | 'MONTHLY' | 'YEARLY' | 'RANGE';
    setChartFilterType: (t: 'DAILY' | 'MONTHLY' | 'YEARLY' | 'RANGE') => void;
    selectedYear: number;
    setSelectedYear: (y: number) => void;
    selectedMonth: number;
    setSelectedMonth: (m: number) => void;
    dateRange: { start: string; end: string };
    setDateRange: (r: { start: string; end: string }) => void;
    todayIncomeSplit: { normal: any[]; extensions: any[] };
    normalTotal: number;
    extensionTotal: number;
    expiredMembers: any[];
    liveOccupancy: any[];
    minKeyMetrics: boolean;
    setMinKeyMetrics: (v: boolean) => void;
    minCabinMap: boolean;
    setMinCabinMap: (v: boolean) => void;
    minQuickActions: boolean;
    setMinQuickActions: (v: boolean) => void;
    minRevenuePortfolio: boolean;
    setMinRevenuePortfolio: (v: boolean) => void;
    minTodayLedger: boolean;
    setMinTodayLedger: (v: boolean) => void;
    minFeeInstallments?: boolean;
    setMinFeeInstallments?: (v: boolean) => void;
    minExtensionQueue: boolean;
    setMinExtensionQueue: (v: boolean) => void;
    minExpiredRegistry: boolean;
    setMinExpiredRegistry: (v: boolean) => void;
    minActiveNodes: boolean;
    setMinActiveNodes: (v: boolean) => void;
    minWifiStatus?: boolean;
    setMinWifiStatus?: (v: boolean) => void;
    minOwnerDiagnostics?: boolean;
    setMinOwnerDiagnostics?: (v: boolean) => void;
    minReceiptBooksWidget?: boolean;
    setMinReceiptBooksWidget?: (v: boolean) => void;
    commandDeckActionIds?: string[];
    onOpenCommandDeckCustomizer?: () => void;
    assemblyKey?: number;
}

export const AdminDashboardWidgetsRenderer: React.FC<AdminDashboardWidgetsRendererProps> = React.memo((props) => {
    const {
        widgetConfig, effectiveWidgetOrder, theme, currentUser, revenueData, activeMembersCount,
        occupancyStats, pendingExtensions, duplicateCount, seats, activeWifis, broadcasts,
        onRefresh, onAddMember, setActiveTab, setSelectedSeatForModal, setEditingBroadcast,
        setIsBroadcastManagerOpen, setDialogConfig, chartFilterType, setChartFilterType,
        selectedYear, setSelectedYear, selectedMonth, setSelectedMonth, dateRange, setDateRange,
        todayIncomeSplit, normalTotal, extensionTotal, expiredMembers, liveOccupancy,
        minKeyMetrics, setMinKeyMetrics, minCabinMap, setMinCabinMap, minQuickActions, setMinQuickActions,
        minRevenuePortfolio, setMinRevenuePortfolio, minTodayLedger, setMinTodayLedger,
        minExtensionQueue, setMinExtensionQueue, minExpiredRegistry, setMinExpiredRegistry,
        minActiveNodes, setMinActiveNodes
    } = props;

    // Use minimize state passed from parent (or fallback) so it is persisted to localStorage
    const minFeeInstallments = props.minFeeInstallments ?? false;
    const setMinFeeInstallments = props.setMinFeeInstallments || (() => {});
    const minWifiStatus = props.minWifiStatus ?? false;
    const setMinWifiStatus = props.setMinWifiStatus || (() => {});

    // Seat History Sheet Data for historical/old seat resolution
    const allSeatHistory = useMemo(() => MockDb.getSeatHistory(), [props.currentUser, props.seats]);
    const pmSeatHistory = useMemo(() => MockDb.getPmSeatHistory(), [props.currentUser]);

    const isLuxury = theme === 'LUXURY';
    const isRoyal = theme === 'ROYAL';
    const isDark = theme === 'DARK' || isLuxury || isRoyal;
    const headerClass = "text-[10px] font-black uppercase tracking-[0.2em] mb-4 flex items-center justify-between opacity-50";

    const effectiveUsers = useMemo(() => (props.users && props.users.length > 0 ? props.users : MockDb.getUsers()), [props.users]);
    const effectiveBookings = useMemo(() => (props.bookings && props.bookings.length > 0 ? props.bookings : MockDb.getBookings()), [props.bookings]);

    // O(1) Lookup Maps for Zero-Lag Widget Rendering
    const userByIdMap = useMemo(() => {
        const m = new Map<string, User>();
        effectiveUsers.forEach(u => { if (u?.id) m.set(u.id, u); });
        return m;
    }, [effectiveUsers]);

    const seatLookupMap = useMemo(() => {
        const m = new Map<string, Seat>();
        (seats || []).forEach(s => {
            if (s?.id) m.set(s.id, s);
            if (s?.seatNumber !== undefined) m.set(String(s.seatNumber), s);
        });
        return m;
    }, [seats]);

    const [showFeeReportModal, setShowFeeReportModal] = useState(false);
    const [feeSearchTerm, setFeeSearchTerm] = useState('');
    const [feeFilterTab, setFeeFilterTab] = useState<'PENDING' | 'OVERDUE' | 'UPCOMING' | 'PAID' | 'ALL'>('PENDING');
    const [feeVisibleCount, setFeeVisibleCount] = useState(10);

    // Fee Installment Deposit & Details Modal State
    const [payingBooking, setPayingBooking] = useState<Booking | null>(null);
    const [viewingInstallmentReceiptBooking, setViewingInstallmentReceiptBooking] = useState<Booking | null>(null);
    const [payAmount, setPayAmount] = useState<number>(0);
    const [payMode, setPayMode] = useState<PaymentMode>('CASH');
    const [cashPortion, setCashPortion] = useState<number>(0);
    const [onlinePortion, setOnlinePortion] = useState<number>(0);
    const [nextDueDate, setNextDueDate] = useState<string>('');
    const [payReceiptNo, setPayReceiptNo] = useState<string>('');
    const [notes, setNotes] = useState<string>('');
    const [sendWhatsAppOnPay, setSendWhatsAppOnPay] = useState<boolean>(true);
    const [isSubmittingPay, setIsSubmittingPay] = useState(false);
    const [toastMessage, setToastMessage] = useState<{ type: 'SUCCESS' | 'ERROR'; text: string } | null>(null);

    // Direct Receipt Modal State for Active Nodes & Expired Registry
    const [selectedReceiptBooking, setSelectedReceiptBooking] = useState<Booking | null>(null);
    const [receiptTargetUser, setReceiptTargetUser] = useState<User | null>(null);
    const [isGeneratingReceiptJpg, setIsGeneratingReceiptJpg] = useState(false);

    // Interactive WiFi Hotspot Setup & Management Modal State (Fixes Setup WiFi & Manage buttons for all staff roles)
    const [wifiRefreshTick, setWifiRefreshTick] = useState(0);
    const [isWifiManagerOpen, setIsWifiManagerOpen] = useState(false);
    const [wifiSsid, setWifiSsid] = useState('');
    const [wifiPassword, setWifiPassword] = useState('');
    const [wifiSecurity, setWifiSecurity] = useState<'WPA2' | 'WPA' | 'WEP' | 'nopass'>('WPA2');
    const [wifiSpeed, setWifiSpeed] = useState('');
    const [wifiNotes, setWifiNotes] = useState('');
    const [isSavingWifi, setIsSavingWifi] = useState(false);
    const [isBroadcastingWifi, setIsBroadcastingWifi] = useState(false);

    const appSettings = useMemo(() => MockDb.getSettings(), [activeWifis, broadcasts, wifiRefreshTick]);

    const handleOpenWifiManager = () => {
        const latestSettings = MockDb.getSettings();
        const existingCfg = latestSettings?.wifiConfig;
        const primaryBroadcast = (activeWifis || [])[0];
        setWifiSsid(existingCfg?.ssid || primaryBroadcast?.wifiName || '');
        setWifiPassword(existingCfg?.password || primaryBroadcast?.wifiPassword || '');
        setWifiSecurity((existingCfg?.securityType as any) || 'WPA2');
        setWifiSpeed(existingCfg?.speedBandwidth || '300 Mbps Fiber 5G');
        setWifiNotes(existingCfg?.notes || 'High-speed library WiFi for active members.');
        setIsWifiManagerOpen(true);
    };

    const handleSaveWifiConfig = async (alsoBroadcast: boolean) => {
        const cleanSsid = wifiSsid.trim();
        if (!cleanSsid) {
            setToastMessage({ type: 'ERROR', text: 'कृपया Wi-Fi नेटवर्क का नाम (SSID) दर्ज करें।' });
            setTimeout(() => setToastMessage(null), 3500);
            return;
        }
        if (alsoBroadcast) setIsBroadcastingWifi(true);
        else setIsSavingWifi(true);

        try {
            const latestSettings = MockDb.getSettings();
            const updatedSettings = {
                ...latestSettings,
                wifiConfig: {
                    ...(latestSettings?.wifiConfig || {}),
                    ssid: cleanSsid,
                    password: wifiPassword.trim(),
                    securityType: wifiSecurity,
                    hidden: false,
                    speedBandwidth: wifiSpeed.trim() || 'High Speed Fiber',
                    notes: wifiNotes.trim(),
                    lastUpdated: new Date().toISOString()
                }
            };
            await MockDb.updateSettings(updatedSettings, currentUser?.id || 'ADMIN');

            if (alsoBroadcast) {
                await MockDb.createBroadcast({
                    title: `📶 Library Wi-Fi: ${cleanSsid}`,
                    message: `${wifiNotes.trim() || 'High-speed Library Wi-Fi credentials updated.'}${wifiSpeed.trim() ? ` (${wifiSpeed.trim()})` : ''}`,
                    type: 'WIFI',
                    isPinned: true,
                    targetRoles: [Role.USER, Role.ADMIN, Role.OWNER, Role.MASTER],
                    senderId: currentUser?.id || 'ADMIN',
                    senderName: currentUser?.name || 'Admin',
                    wifiName: cleanSsid,
                    wifiPassword: wifiPassword.trim()
                });
            }

            setWifiRefreshTick(t => t + 1);
            await onRefresh();
            setToastMessage({
                type: 'SUCCESS',
                text: alsoBroadcast
                    ? `Wi-Fi "${cleanSsid}" सेव व सभी सदस्यों को ब्रॉडकास्ट किया गया!`
                    : `Wi-Fi "${cleanSsid}" सेटिंग्स सफलतापूर्वक सेव हुईं!`
            });
            setTimeout(() => setToastMessage(null), 4000);
            if (!alsoBroadcast) setIsWifiManagerOpen(false);
        } catch (err: any) {
            setToastMessage({ type: 'ERROR', text: err?.message || 'Wi-Fi सेटिंग्स सेव करने में त्रुटि हुई।' });
            setTimeout(() => setToastMessage(null), 4000);
        } finally {
            setIsSavingWifi(false);
            setIsBroadcastingWifi(false);
        }
    };

    const handleDeleteWifiHotspot = async (broadcastId: string) => {
        try {
            await MockDb.deleteBroadcast(broadcastId);
            setWifiRefreshTick(t => t + 1);
            await onRefresh();
            setToastMessage({ type: 'SUCCESS', text: 'Wi-Fi हॉटस्पॉट ब्रॉडकास्ट हटाया गया।' });
            setTimeout(() => setToastMessage(null), 3000);
        } catch (err: any) {
            setToastMessage({ type: 'ERROR', text: err?.message || 'हटाने में त्रुटि हुई।' });
        }
    };

    const handleOpenReceiptForMember = (targetUser?: User | null, targetBooking?: Booking | null, seatNum?: string) => {
        if (!targetUser && !targetBooking) return;
        const u = targetUser || (targetBooking?.userId ? userByIdMap.get(targetBooking.userId) : null);
        
        // Find existing booking or synthesize a high-fidelity booking record with seat history
        const existingBooking = targetBooking || (u?.id ? (effectiveBookings.find(b => b.userId === u.id && b.status !== 'CANCELLED') || effectiveBookings.find(b => b.userId === u.id)) : null);

        const resolvedSeat = resolveMemberSeatWithHistory(u?.id, {
            booking: existingBooking || targetBooking,
            user: u,
            seatsList: seats,
            seatHistoryList: allSeatHistory,
            pmSeatHistoryList: pmSeatHistory
        });

        const effectiveSeatNum = seatNum || resolvedSeat.seatNumber || existingBooking?.seatNumber || existingBooking?.seatId || (u as any)?.assignedSeat || '';
        const isTemp = Boolean(
            existingBooking?.memberstypetp === 'TEMPORARY' ||
            existingBooking?.bookingType === 'TEMPORARY' ||
            (u as any)?.memberstypetp === 'TEMPORARY' ||
            (u as any)?.isTemporary
        );

        const syntheticBooking: Booking = existingBooking ? {
            ...existingBooking,
            seatNumber: effectiveSeatNum || existingBooking.seatNumber,
            seatId: existingBooking.seatId || effectiveSeatNum
        } : {
            id: `b-auto-${u?.id || Date.now()}`,
            userId: u?.id || 'usr-temp',
            seatId: effectiveSeatNum || '',
            seatNumber: effectiveSeatNum || '',
            startDate: u?.joinedDate || new Date().toISOString(),
            endDate: u?.expiryDate || new Date().toISOString(),
            timestamp: u?.joinedDate || new Date().toISOString(),
            status: ((u as any)?.status === 'EXPIRED' ? 'EXPIRED' : 'APPROVED') as any,
            bookingType: (isTemp ? 'TEMPORARY' : 'NORMAL') as any,
            memberstypetp: (isTemp ? 'TEMPORARY' : 'PERMANENT') as any,
            amount: Number((u as any)?.feeAmount || (isTemp ? appSettings.temporarypricet : appSettings.permanentpricep) || 400),
            receiptNo: (u as any)?.receiptNo || String(u?.id || Date.now()).slice(-6).toUpperCase(),
            approvedBy: props.currentUser?.id || 'admin',
            receiptBookName: 'MAIN REGISTRY'
        } as Booking;

        const effectiveUserObj: User = u || {
            id: syntheticBooking.userId,
            name: (syntheticBooking as any).userName || 'Library Member',
            phone: (syntheticBooking as any).phone || '',
            role: Role.USER,
            status: 'ACTIVE' as any,
            username: (syntheticBooking as any).phone || 'member',
            pin: '1234',
            password: '123',
            photoUrl: (syntheticBooking as any).photoUrl || ''
        } as User;

        setSelectedReceiptBooking(syntheticBooking);
        setReceiptTargetUser(effectiveUserObj);
    };

    const handleDownloadReceiptJpg = async () => {
        const element = document.getElementById('receipt-printable-area');
        if (!element) return;
        setIsGeneratingReceiptJpg(true);
        try {
            await safeHtml2Jpg(element, {
                filename: `Receipt_${selectedReceiptBooking?.receiptNo || 'Sync'}.jpg`,
                scale: 2,
                quality: 0.92,
                backgroundColor: '#ffffff'
            });
        } catch (err) {
            console.error("Receipt JPG generation failed:", err);
        } finally {
            setIsGeneratingReceiptJpg(false);
        }
    };

    // WiFi QR Popup Modal & Hotspot Control States
    const [selectedWifiForQr, setSelectedWifiForQr] = useState<{ ssid: string; password?: string; security?: string } | null>(null);
    const [copiedWifiText, setCopiedWifiText] = useState(false);
    const [showWifiPass, setShowWifiPass] = useState(false);
    const [copiedWifiCardId, setCopiedWifiCardId] = useState<string | null>(null);

    // Live Cabin Map Advanced Filter States
    const [cabinFilter, setCabinFilter] = useState<string>('ALL');
    const [cabinStatusFilter, setCabinStatusFilter] = useState<'ALL' | 'OCCUPIED' | 'AVAILABLE' | 'MAINTENANCE' | 'PERMANENT' | 'TEMPORARY'>('ALL');
    const [cabinSearch, setCabinSearch] = useState<string>('');

    // Expired Registry widget filter states (Default: TODAY, plus 3d/7d/10d, This Month, Date Range, Permanent/Temporary)
    const [expiredTimeFilter, setExpiredTimeFilter] = useState<'TODAY' | '3DAYS' | '7DAYS' | '10DAYS' | 'THIS_MONTH' | 'CUSTOM'>('TODAY');
    const [expiredFromDate, setExpiredFromDate] = useState<string>('');
    const [expiredToDate, setExpiredToDate] = useState<string>('');
    const [expiredTypeFilter, setExpiredTypeFilter] = useState<'ALL' | 'PERMANENT' | 'TEMPORARY'>('ALL');
    const [expiredSearchTerm, setExpiredSearchTerm] = useState<string>('');
    const [expiredVisibleCount, setExpiredVisibleCount] = useState<number>(10);

    React.useEffect(() => {
        setExpiredVisibleCount(10);
    }, [expiredTimeFilter, expiredFromDate, expiredToDate, expiredTypeFilter, expiredSearchTerm]);

    React.useEffect(() => {
        setFeeVisibleCount(10);
    }, [feeFilterTab, feeSearchTerm]);

    // Helper: Normalize any booking date string into IST YYYY-MM-DD
    const toISTDateString = (raw: any): string => {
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

    // Precalculate counts for UI tabs using Indian Standard Time (IST)
    const expiredHorizonCounts = useMemo(() => {
        const todayStr = MockDb.getISTDate().split('T')[0];
        const today = new Date(`${todayStr}T00:00:00`);
        const currentYearMonth = todayStr.slice(0, 7);
        
        const past3 = new Date(today); past3.setDate(today.getDate() - 3);
        const past3Str = `${past3.getFullYear()}-${String(past3.getMonth() + 1).padStart(2, '0')}-${String(past3.getDate()).padStart(2, '0')}`;
        
        const past7 = new Date(today); past7.setDate(today.getDate() - 7);
        const past7Str = `${past7.getFullYear()}-${String(past7.getMonth() + 1).padStart(2, '0')}-${String(past7.getDate()).padStart(2, '0')}`;

        const past10 = new Date(today); past10.setDate(today.getDate() - 10);
        const past10Str = `${past10.getFullYear()}-${String(past10.getMonth() + 1).padStart(2, '0')}-${String(past10.getDate()).padStart(2, '0')}`;

        let all = 0, todayCount = 0, threeDays = 0, sevenDays = 0, tenDays = 0, thisMonth = 0;
        let permCount = 0, tempCount = 0;

        for (const item of expiredMembers) {
            if (!item?.booking) continue;
            all++;
            const isTemp = item.booking.memberstypetp === 'TEMPORARY' || 
                           (item.booking.bookingType === 'TEMPORARY' && item.booking.memberstypetp !== 'PERMANENT') || 
                           item.user?.memberstypetp === 'TEMPORARY' ||
                           (Boolean(item.user?.isTemporary) && item.user?.memberstypetp !== 'PERMANENT');
            if (isTemp) tempCount++; else permCount++;

            const endStr = toISTDateString(item.booking.endDate || item.user?.expiryDate);
            if (!endStr) continue;

            if (endStr === todayStr) todayCount++;
            if (endStr >= past3Str && endStr <= todayStr) threeDays++;
            if (endStr >= past7Str && endStr <= todayStr) sevenDays++;
            if (endStr >= past10Str && endStr <= todayStr) tenDays++;
            if (endStr.startsWith(currentYearMonth)) thisMonth++;
        }

        return { all, todayCount, threeDays, sevenDays, tenDays, thisMonth, permCount, tempCount };
    }, [expiredMembers]);

    const filteredExpiredMembers = useMemo(() => {
        const todayStr = MockDb.getISTDate().split('T')[0];
        const today = new Date(`${todayStr}T00:00:00`);
        const currentYearMonth = todayStr.slice(0, 7);
        const searchLow = expiredSearchTerm.trim().toLowerCase();

        return expiredMembers.filter(item => {
            if (!item.booking) return false;

            // 1. Permanent vs Temporary Filter
            const isTemp = item.booking.memberstypetp === 'TEMPORARY' || 
                           (item.booking.bookingType === 'TEMPORARY' && item.booking.memberstypetp !== 'PERMANENT') || 
                           item.user?.memberstypetp === 'TEMPORARY' ||
                           (Boolean(item.user?.isTemporary) && item.user?.memberstypetp !== 'PERMANENT');
            if (expiredTypeFilter === 'PERMANENT' && isTemp) return false;
            if (expiredTypeFilter === 'TEMPORARY' && !isTemp) return false;

            const endStr = toISTDateString(item.booking.endDate || item.user?.expiryDate);

            // 2. Horizon Filter (If user is actively typing a search query, search across all expired records; otherwise enforce selected time filter)
            if (!searchLow) {
                if (expiredTimeFilter === 'TODAY') {
                    if (endStr !== todayStr) return false;
                } else if (expiredTimeFilter === '3DAYS') {
                    const pastDate = new Date(today); pastDate.setDate(today.getDate() - 3);
                    const pastStr = `${pastDate.getFullYear()}-${String(pastDate.getMonth() + 1).padStart(2, '0')}-${String(pastDate.getDate()).padStart(2, '0')}`;
                    if (!(endStr >= pastStr && endStr <= todayStr)) return false;
                } else if (expiredTimeFilter === '7DAYS') {
                    const pastDate = new Date(today); pastDate.setDate(today.getDate() - 7);
                    const pastStr = `${pastDate.getFullYear()}-${String(pastDate.getMonth() + 1).padStart(2, '0')}-${String(pastDate.getDate()).padStart(2, '0')}`;
                    if (!(endStr >= pastStr && endStr <= todayStr)) return false;
                } else if (expiredTimeFilter === '10DAYS') {
                    const pastDate = new Date(today); pastDate.setDate(today.getDate() - 10);
                    const pastStr = `${pastDate.getFullYear()}-${String(pastDate.getMonth() + 1).padStart(2, '0')}-${String(pastDate.getDate()).padStart(2, '0')}`;
                    if (!(endStr >= pastStr && endStr <= todayStr)) return false;
                } else if (expiredTimeFilter === 'THIS_MONTH') {
                    if (!endStr.startsWith(currentYearMonth)) return false;
                } else if (expiredTimeFilter === 'CUSTOM') {
                    if (expiredFromDate && endStr < expiredFromDate) return false;
                    if (expiredToDate && endStr > expiredToDate) return false;
                }
            }

            // 3. Search query filter (search by name, phone, seat number, cabin)
            if (searchLow) {
                const nameMatch = String(item.user?.name || '').toLowerCase().includes(searchLow);
                const phoneMatch = String(item.user?.phone || '').includes(searchLow);
                const seatMatch = String(item.booking?.seatNumber || item.booking?.seatId || '').toLowerCase().includes(searchLow);
                const userSeatMatch = String(item.user?.assignedSeat || '').toLowerCase().includes(searchLow);
                if (!nameMatch && !phoneMatch && !seatMatch && !userSeatMatch) return false;
            }

            return true;
        });
    }, [expiredMembers, expiredTimeFilter, expiredFromDate, expiredToDate, expiredTypeFilter, expiredSearchTerm]);


    const handleCopyWifiPassword = (pwd?: string) => {
        if (!pwd) return;
        navigator.clipboard.writeText(pwd);
        setCopiedWifiText(true);
        setTimeout(() => setCopiedWifiText(false), 2000);
    };

    const handleOpenPay = (b: Booking) => {
        if (isBookingCancelledOrRejected(b)) {
            setToastMessage({ type: 'ERROR', text: 'यह किश्त रसीद निरस्त (Cancelled) है।' });
            setTimeout(() => setToastMessage(null), 3500);
            return;
        }
        const due = getBookingDueAmount(b);
        if (due <= 0) {
            setViewingInstallmentReceiptBooking(b);
            return;
        }

        setPayingBooking(b);
        setPayAmount(due);
        setPayMode('CASH');
        setCashPortion(due);
        setOnlinePortion(0);

        const d = new Date();
        d.setDate(d.getDate() + 15);
        setNextDueDate(b.nextDueDate || d.toISOString().split('T')[0]);
        setPayReceiptNo('');
        setNotes('किश्त भुगतान (Installment Deposit)');
    };

    const handleConfirmPay = async () => {
        if (!payingBooking) return;
        const currentDue = getBookingDueAmount(payingBooking);
        if (payAmount <= 0) {
            setToastMessage({ type: 'ERROR', text: 'कृपया वैध किश्त राशि दर्ज करें (Enter valid amount).' });
            return;
        }
        if (currentDue > 0 && payAmount > currentDue) {
            setToastMessage({
                type: 'ERROR',
                text: `जमा राशि वर्तमान बकाया (₹${currentDue.toLocaleString()}) से अधिक नहीं हो सकती!`
            });
            return;
        }

        setIsSubmittingPay(true);
        try {
            const cleanInstReceiptNo = payReceiptNo.trim();
            await MockDb.recordInstallmentPayment({
                bookingId: payingBooking.id,
                amount: payAmount,
                paymentMode: payMode,
                cashAmount: payMode === 'SPLIT' ? cashPortion : (payMode === 'CASH' ? payAmount : 0),
                onlineAmount: payMode === 'SPLIT' ? onlinePortion : (payMode === 'ONLINE' ? payAmount : 0),
                paidDate: new Date().toISOString().split('T')[0],
                nextDueDate: nextDueDate || undefined,
                receiptNo: cleanInstReceiptNo || undefined,
                notes,
                adminId: currentUser.id,
                adminName: currentUser.name
            });

            const allUsersList = MockDb.getUsers();
            const user = allUsersList.find(u => u.id === payingBooking.userId);
            const seat = seats.find(s => s.id === payingBooking.seatId || s.seatNumber === payingBooking.seatId);

            if (sendWhatsAppOnPay && user?.phone) {
                const phone = String(user.phone).replace(/\D/g, '');
                const cleanPhone = phone.length === 10 ? `91${phone}` : phone;
                const tot = Number(payingBooking.totalFeeAmount || payingBooking.amount || 0);
                const prevPaid = Number(payingBooking.paidAmount || 0);
                const newPaid = prevPaid + payAmount;
                const newDue = Math.max(0, tot - newPaid);
                const nextDateFormatted = nextDueDate ? new Date(nextDueDate).toLocaleDateString('hi-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : 'शीघ्र';
                const modeLabel = payMode === 'CASH' ? 'नकद (CASH)' : payMode === 'ONLINE' ? 'ऑनलाइन (UPI)' : `मिश्रित (₹${cashPortion} नकद + ₹${onlinePortion} UPI)`;
                const seatStr = seat ? formatCleanSeatNumber(seat.seatNumber, seats) : String(payingBooking.seatNumber || payingBooking.seatId || '-');
                const effectiveRcpt = cleanInstReceiptNo || payingBooking.receiptNo || '-';

                const customTemplates = getStoredWhatsAppTemplates(currentUser?.id);
                const tplStr = customTemplates?.feeInstallmentReceipt;
                const compiledMessage = tplStr
                    ? compileWhatsAppTemplate(tplStr, {
                        libraryName: (appSettings?.app_name || 'SUPER 100 LIBRARY').toUpperCase(),
                        name: user.name || 'सदस्य',
                        amount: String(payAmount),
                        seatNumber: seatStr,
                        paymentMode: modeLabel,
                        totalFee: String(tot),
                        paidTillDate: String(newPaid),
                        dueAmount: String(newDue),
                        nextDueDate: newDue > 0 ? nextDateFormatted : 'कोई बकाया नहीं (पूर्ण चुकता)',
                        installmentBreakdown: `₹${prevPaid} + ₹${payAmount} = ₹${newPaid}`,
                        receiptNo: effectiveRcpt
                    })
                    : `*SUPER 100 LIBRARY - किश्त भुगतान रसीद*\n\n` +
                      `नमस्ते *${user.name || 'सदस्य'}*,\n` +
                      `आपकी किश्त राशि *₹${payAmount.toLocaleString()}* सफलतापूर्वक प्राप्त हुई।\n\n` +
                      `🧾 किश्त रसीद नं: *#${effectiveRcpt}*\n` +
                      `🪑 सीट: #${seatStr}\n` +
                      `💵 भुगतान माध्यम: ${modeLabel}\n` +
                      `📊 कुल फीस: ₹${tot.toLocaleString()}\n` +
                      `✅ कुल जमा: ₹${newPaid.toLocaleString()}\n` +
                      `${newDue > 0 ? `⚠️ शेष बकाया: *₹${newDue.toLocaleString()}*\n📅 अगली किश्त देय तारीख: *${nextDateFormatted}*` : '🎉 बधाई! आपकी सभी किश्तें पूर्ण रूप से चुकता हो चुकी हैं।'}\n\n` +
                      `धन्यवाद!\nSuper 100 Library Management`;

                const text = encodeURIComponent(compiledMessage);
                window.open(`https://wa.me/${cleanPhone}?text=${text}`, '_blank', 'noopener,noreferrer');
            }

            await onRefresh();
            setPayingBooking(null);
            setToastMessage({
                type: 'SUCCESS',
                text: `₹${payAmount.toLocaleString()} की किश्त सफलतापूर्वक जमा हुई (Installment Recorded)!`
            });
            setTimeout(() => setToastMessage(null), 4000);
        } catch (err: any) {
            setToastMessage({
                type: 'ERROR',
                text: err?.message || 'किश्त दर्ज करने में त्रुटि हुई (Failed).'
            });
        } finally {
            setIsSubmittingPay(false);
        }
    };

    const renderWidget = (key: WidgetKey) => {
        if (!widgetConfig[key]) return null;

        switch (key) {
            case 'keyMetrics':
                return (
                    <div 
                        key="keyMetrics"
                        className={`border rounded-xl sm:rounded-2xl p-2 sm:p-3.5 shadow-sm transition-colors duration-200 ${
                            theme === 'LUXURY' 
                                ? 'bg-neutral-950 border-amber-900/40 text-white' 
                                : theme === 'ROYAL' 
                                    ? 'bg-[#001033] border-[#D4AF37]/30 text-[#F5F5DC]' 
                                    : isDark 
                                        ? 'bg-zinc-950 border-white/5 text-white' 
                                        : 'bg-white border-slate-200/80 text-slate-900'
                        }`}
                    >
                        <div className="flex items-center justify-between gap-1.5 mb-1.5 sm:mb-2.5 px-0.5">
                            <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
                                <div className="p-1 sm:p-1.5 rounded-md sm:rounded-lg bg-emerald-500/15 text-emerald-500 shrink-0">
                                    <Activity className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                                </div>
                                <div className="min-w-0">
                                    <span className="text-[11px] sm:text-xs font-black uppercase tracking-wider text-slate-800 dark:text-slate-100 block truncate">Live Workspace Telemetry</span>
                                    <p className="text-[9px] font-bold text-slate-400 uppercase tracking-widest hidden sm:block">Key Performance & Operational Metrics</p>
                                </div>
                            </div>
                            <button 
                                type="button"
                                onClick={() => setMinKeyMetrics(!minKeyMetrics)} 
                                className="px-2 py-0.5 sm:px-2.5 sm:py-1 bg-black/5 dark:bg-white/5 rounded-md sm:rounded-lg border border-black/5 dark:border-white/5 text-[8.5px] sm:text-[9px] uppercase font-black tracking-wider flex items-center gap-1 hover:bg-black/10 dark:hover:bg-white/10 text-slate-600 dark:text-slate-300 cursor-pointer transition-colors shrink-0"
                            >
                                {minKeyMetrics ? <ChevronDown className="w-3 h-3 sm:w-3.5 sm:h-3.5" /> : <ChevronUp className="w-3 h-3 sm:w-3.5 sm:h-3.5" />}
                                <span>{minKeyMetrics ? 'EXPAND' : 'COLLAPSE'}</span>
                            </button>
                        </div>
                        {!minKeyMetrics && (
                            <div className="grid grid-cols-2 lg:grid-cols-4 gap-1.5 sm:gap-2.5 animate-in fade-in duration-300">
                                {[
                                    { label: 'Monthly Revenue', val: `₹${revenueData[revenueData.length-1]?.revenue.toLocaleString() || '0'}`, icon: DollarSign, color: 'text-emerald-500', bg: 'bg-emerald-500/10' },
                                    { label: 'Active Members', val: activeMembersCount, icon: Users, color: 'text-blue-500', bg: 'bg-blue-500/10' },
                                    { label: 'Occupancy Rate', val: `${occupancyStats.totalSeats > 0 ? Math.round((occupancyStats.occupied / occupancyStats.totalSeats) * 100) : 0}%`, icon: PieChart, color: 'text-indigo-500', bg: 'bg-indigo-500/10' },
                                    { label: 'Pending Actions', val: pendingExtensions.length + duplicateCount, icon: Zap, color: 'text-amber-500', bg: 'bg-amber-500/10' },
                                ].map((stat, idx) => {
                                    const cardStyleClass = isDark ? 'bg-zinc-900/60 border-white/5' : 'bg-slate-50/80 border-slate-200/80';
                                    const customCardClass = `!p-2 sm:!p-3 flex items-center justify-between gap-1.5 shadow-xs hover:shadow-md transition-all !rounded-lg sm:!rounded-xl border min-w-0 ${cardStyleClass}`;

                                    return (
                                        <Card key={idx} theme={theme} className={customCardClass}>
                                            <div className="min-w-0">
                                                <p className="text-[9px] sm:text-[10px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400 mb-0.5 truncate leading-tight">{stat.label}</p>
                                                <h3 className={`text-sm sm:text-xl font-extrabold font-mono tabular-nums ${stat.color} tracking-tight leading-tight truncate`}>{stat.val}</h3>
                                            </div>
                                            <div className={`p-1.5 sm:p-2 rounded-lg sm:rounded-xl shrink-0 ${stat.bg} ${stat.color} flex items-center justify-center`}>
                                                <stat.icon className="w-3.5 h-3.5 sm:w-5 sm:h-5" />
                                            </div>
                                        </Card>
                                    );
                                })}
                            </div>
                        )}
                    </div>
                );

            case 'cabinMap': {
                const cabinIds = Array.from(new Set((seats || []).map(s => String(s?.cabinId || 'MAIN').trim()))).sort();
                const cabinStatsMap = new Map<string, { total: number; occupied: number }>();
                (seats || []).forEach(s => {
                    const cid = String(s?.cabinId || 'MAIN').trim();
                    const cur = cabinStatsMap.get(cid) || { total: 0, occupied: 0 };
                    cur.total += 1;
                    const isOcc = (s.status !== 'ACTIVE' && s.status !== 'MAINTENANCE') || Boolean(s.currentUserId) || Boolean(s.seattemporaryuserid);
                    if (isOcc) cur.occupied += 1;
                    cabinStatsMap.set(cid, cur);
                });

                const q = cabinSearch.trim().toLowerCase();
                const filteredMapSeats = (seats || []).filter(seat => {
                    const cid = String(seat?.cabinId || 'MAIN').trim();
                    if (cabinFilter !== 'ALL' && cid !== cabinFilter) return false;

                    const isUnderMaintenance = seat.status === 'MAINTENANCE';
                    const hasPerm = Boolean(seat.currentUserId);
                    const hasTemp = Boolean(seat.seattemporaryuserid);
                    const isOccupied = !isUnderMaintenance && (seat.status !== 'ACTIVE' || hasPerm || hasTemp);

                    if (cabinStatusFilter === 'OCCUPIED' && !isOccupied) return false;
                    if (cabinStatusFilter === 'AVAILABLE' && (isOccupied || isUnderMaintenance)) return false;
                    if (cabinStatusFilter === 'MAINTENANCE' && !isUnderMaintenance) return false;
                    if (cabinStatusFilter === 'PERMANENT' && !hasPerm) return false;
                    if (cabinStatusFilter === 'TEMPORARY' && !hasTemp) return false;

                    if (q) {
                        const permUser = seat.currentUserId ? userByIdMap.get(seat.currentUserId) : undefined;
                        const tempUser = seat.seattemporaryuserid ? userByIdMap.get(seat.seattemporaryuserid) : undefined;
                        const seatNumMatch = String(seat.seatNumber || '').toLowerCase().includes(q);
                        const cabinMatch = cid.toLowerCase().includes(q);
                        const permMatch = String(permUser?.name || '').toLowerCase().includes(q) || String(permUser?.phone || '').includes(q);
                        const tempMatch = String(tempUser?.name || '').toLowerCase().includes(q) || String(tempUser?.phone || '').includes(q);
                        if (!seatNumMatch && !cabinMatch && !permMatch && !tempMatch) return false;
                    }
                    return true;
                });

                return (
                    <Card key="cabinMap" theme={theme} className="p-3 sm:p-4 shadow-md border border-slate-200/80 dark:border-white/10 hover:border-brand-500/30 transition-all rounded-2xl">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 mb-3">
                            <div className="flex items-center gap-2.5">
                                <div className="p-2 rounded-xl bg-brand-500/10 text-brand-500 border border-brand-500/20">
                                    <Grid className="w-4 h-4" />
                                </div>
                                <div>
                                    <h4 className="text-xs sm:text-sm font-black uppercase tracking-wider text-slate-800 dark:text-white flex items-center gap-2">
                                        <span>Live Physical Cabin Map</span>
                                        <span className="text-[9px] font-mono tabular-nums px-2 py-0.5 rounded-md bg-brand-500/10 text-brand-600 dark:text-brand-300 border border-brand-500/20">
                                            {occupancyStats.occupied}/{occupancyStats.totalSeats} OCCUPIED
                                        </span>
                                    </h4>
                                    <p className="text-[9.5px] text-slate-400 font-bold hidden sm:block">
                                        केबिन अनुसार लाइव सीट मैप • P = Permanent • T = Temporary • सीट दबाकर विवरण देखें
                                    </p>
                                </div>
                            </div>
                            <div className="flex items-center gap-2">
                                {setActiveTab && (
                                    <button
                                        type="button"
                                        onClick={() => setActiveTab('AVAILABILITY')}
                                        className="px-2.5 py-1.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-[10px] font-black uppercase tracking-wider flex items-center gap-1.5 transition-all shadow-xs active:scale-95 cursor-pointer"
                                        title="Open Interactive Grid Dashboard"
                                    >
                                        <Grid className="w-3.5 h-3.5" />
                                        <span>Full Grid Map</span>
                                    </button>
                                )}
                                <button
                                    type="button"
                                    onClick={() => setMinCabinMap(!minCabinMap)}
                                    className="p-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-white/5 dark:hover:bg-white/10 text-slate-500 cursor-pointer"
                                >
                                    {minCabinMap ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
                                </button>
                            </div>
                        </div>

                        {!minCabinMap && (
                            <div className="space-y-3 animate-in fade-in duration-200">
                                {/* Cabin Occupancy Tabs & Search */}
                                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2">
                                    <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none">
                                        <button
                                            type="button"
                                            onClick={() => setCabinFilter('ALL')}
                                            className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase whitespace-nowrap transition-all cursor-pointer border tabular-nums ${
                                                cabinFilter === 'ALL'
                                                    ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-slate-900 dark:border-white shadow-xs'
                                                    : 'bg-slate-100 dark:bg-white/5 text-slate-600 dark:text-slate-300 border-transparent hover:border-slate-300 dark:hover:border-white/10'
                                            }`}
                                        >
                                            All Cabins ({seats.length})
                                        </button>
                                        {cabinIds.map(cid => {
                                            const st = cabinStatsMap.get(cid) || { total: 0, occupied: 0 };
                                            const pct = st.total > 0 ? Math.round((st.occupied / st.total) * 100) : 0;
                                            return (
                                                <button
                                                    key={cid}
                                                    type="button"
                                                    onClick={() => setCabinFilter(cid)}
                                                    className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase whitespace-nowrap transition-all cursor-pointer border tabular-nums flex items-center gap-1.5 ${
                                                        cabinFilter === cid
                                                            ? 'bg-brand-600 text-white border-brand-600 shadow-xs'
                                                            : 'bg-slate-100 dark:bg-white/5 text-slate-600 dark:text-slate-300 border-transparent hover:border-brand-500/30'
                                                    }`}
                                                >
                                                    <span>Cabin {cid}</span>
                                                    <span className={`px-1 rounded text-[8.5px] font-mono ${
                                                        cabinFilter === cid ? 'bg-black/20 text-white' : 'bg-black/5 dark:bg-white/10 text-slate-500 dark:text-slate-300'
                                                    }`}>
                                                        {st.occupied}/{st.total} ({pct}%)
                                                    </span>
                                                </button>
                                            );
                                        })}
                                    </div>

                                    <div className="relative w-full lg:w-56 shrink-0">
                                        <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                                        <input
                                            type="text"
                                            value={cabinSearch}
                                            onChange={(e) => setCabinSearch(e.target.value)}
                                            placeholder="Seat # या नाम खोजें..."
                                            className={`w-full pl-8 pr-7 py-1.5 rounded-xl text-[11px] font-bold border outline-none transition-all ${
                                                isDark
                                                    ? 'bg-black/40 border-white/10 text-white placeholder-slate-500 focus:border-brand-500'
                                                    : 'bg-slate-50 border-slate-200 text-slate-900 placeholder-slate-400 focus:border-brand-500'
                                            }`}
                                        />
                                        {cabinSearch && (
                                            <button
                                                type="button"
                                                onClick={() => setCabinSearch('')}
                                                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                                            >
                                                <X className="w-3 h-3" />
                                            </button>
                                        )}
                                    </div>
                                </div>

                                {/* Status Filter Pills */}
                                <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 scrollbar-none">
                                    {([
                                        { id: 'ALL', label: 'All' },
                                        { id: 'OCCUPIED', label: 'Occupied' },
                                        { id: 'AVAILABLE', label: 'Available' },
                                        { id: 'PERMANENT', label: 'Permanent (P)' },
                                        { id: 'TEMPORARY', label: 'Temporary (T)' }
                                    ] as const).map(st => (
                                        <button
                                            key={st.id}
                                            type="button"
                                            onClick={() => setCabinStatusFilter(st.id)}
                                            className={`px-2 py-0.5 rounded-md text-[9px] font-black uppercase tracking-wider cursor-pointer transition-all whitespace-nowrap border ${
                                                cabinStatusFilter === st.id
                                                    ? 'bg-amber-500 text-slate-950 border-amber-500'
                                                    : 'bg-transparent border-slate-200 dark:border-white/10 text-slate-500 dark:text-slate-400 hover:border-amber-500/40'
                                            }`}
                                        >
                                            {st.label}
                                        </button>
                                    ))}
                                </div>

                                {/* Seat Tiles Grid */}
                                <div className="grid grid-cols-5 sm:grid-cols-8 md:grid-cols-10 lg:grid-cols-12 gap-1.5 max-h-[210px] overflow-y-auto pr-1">
                                    {filteredMapSeats.map((seat) => {
                                        const isUnderMaintenance = seat.status === 'MAINTENANCE';
                                        const hasPerm = Boolean(seat.currentUserId);
                                        const hasTemp = Boolean(seat.seattemporaryuserid);
                                        const isOccupied = !isUnderMaintenance && (seat.status !== 'ACTIVE' || hasPerm || hasTemp);
                                        const label = String(seat.seatNumber).includes('-') ? String(seat.seatNumber).split('-')[1] : seat.seatNumber;
                                        const permUser = seat.currentUserId ? userByIdMap.get(seat.currentUserId) : undefined;
                                        const tempUser = seat.seattemporaryuserid ? userByIdMap.get(seat.seattemporaryuserid) : undefined;
                                        const activeSeatBooking = (effectiveBookings || []).find(b =>
                                            b && b.status === 'APPROVED' &&
                                            (b.seatId === seat.id || b.seatNumber === seat.seatNumber || (seat.currentUserId && b.userId === seat.currentUserId))
                                        );
                                        const seatDueAmt = activeSeatBooking ? getBookingDueAmount(activeSeatBooking) : 0;
                                        const hasPendingDue = isOccupied && seatDueAmt > 0;
                                        const occTip = [
                                            permUser ? `P: ${permUser.name}` : null,
                                            tempUser ? `T: ${tempUser.name}` : null,
                                            hasPendingDue ? `Due: ₹${seatDueAmt}` : null
                                        ].filter(Boolean).join(' | ');

                                        return (
                                            <button
                                                key={seat.id}
                                                type="button"
                                                onClick={() => setSelectedSeatForModal(seat)}
                                                title={`Seat ${seat.seatNumber} (Cabin ${seat?.cabinId || 'MAIN'}) • ${seat.status}${occTip ? ` • ${occTip}` : ''}`}
                                                style={{ touchAction: 'manipulation' }}
                                                className={`relative p-2 rounded-xl text-[9px] font-black uppercase text-center transition-transform duration-75 gpu-smooth flex flex-col items-center justify-center border hover:scale-105 active:scale-90 cursor-pointer tabular-nums font-mono ${
                                                    isUnderMaintenance
                                                        ? 'bg-slate-200 dark:bg-slate-800 border-slate-400/50 text-slate-600 dark:text-slate-400'
                                                        : hasPendingDue
                                                            ? 'bg-purple-600 border-amber-400 text-white shadow-xs ring-1 ring-amber-400/60 hover:brightness-110'
                                                            : isOccupied
                                                                ? 'bg-brand-600 border-brand-700 text-white shadow-xs hover:brightness-110'
                                                                : 'bg-emerald-500/10 border-emerald-500/25 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-500/20'
                                                }`}
                                            >
                                                {hasPendingDue && (
                                                    <span className="absolute -top-1 -right-1 px-1 rounded-full bg-amber-400 text-slate-950 text-[6.5px] font-black leading-tight shadow-xs">
                                                        ₹
                                                    </span>
                                                )}
                                                {(hasPerm || hasTemp) && (
                                                    <div className="flex items-center gap-0.5 mb-0.5">
                                                        {hasPerm && <span className="px-1 rounded-[3px] bg-black/25 text-[6.5px] leading-tight font-black">P</span>}
                                                        {hasTemp && <span className="px-1 rounded-[3px] bg-amber-400 text-slate-950 text-[6.5px] leading-tight font-black">T</span>}
                                                    </div>
                                                )}
                                                {!hasPerm && !hasTemp && <span className="leading-none text-[7px] opacity-40">S</span>}
                                                <span className="font-extrabold text-[10px] leading-tight">{label}</span>
                                            </button>
                                        );
                                    })}
                                    {filteredMapSeats.length === 0 && (
                                        <div className="col-span-full py-6 text-center text-[11px] font-bold text-slate-400">
                                            चयनित फ़िल्टर से कोई सीट मेल नहीं खाती (No matching seats)
                                        </div>
                                    )}
                                </div>

                                <div className="flex flex-wrap items-center justify-between gap-3 pt-2.5 border-t border-slate-100 dark:border-white/5 text-[9px] font-bold uppercase">
                                    <div className="flex flex-wrap gap-3 opacity-85">
                                        <div className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded bg-brand-600 block"></span> Occupied</div>
                                        <div className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded bg-purple-600 border border-amber-400 block"></span> Due (किश्त बाकी)</div>
                                        <div className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded bg-emerald-500/20 border border-emerald-500/40 block"></span> Available</div>
                                        <div className="flex items-center gap-1"><span className="px-1 rounded bg-slate-700 text-white text-[7px]">P</span> Permanent</div>
                                        <div className="flex items-center gap-1"><span className="px-1 rounded bg-amber-400 text-slate-950 text-[7px]">T</span> Temporary</div>
                                    </div>
                                    {setActiveTab && (
                                        <button
                                            type="button"
                                            onClick={() => setActiveTab('AVAILABILITY')}
                                            className="px-2.5 py-1 rounded-lg bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-700 dark:text-cyan-300 border border-cyan-500/20 font-black text-[9.5px] flex items-center gap-1.5 transition-all cursor-pointer shadow-xs active:scale-95"
                                        >
                                            <Grid className="w-3.5 h-3.5 text-cyan-500" />
                                            <span>इंटरएक्टिव ग्रिड डैशबोर्ड खोलें &rarr;</span>
                                        </button>
                                    )}
                                </div>
                            </div>
                        )}
                    </Card>
                );
            }

            case 'wifiStatus': {
                const normalizedHotspots: Array<{ id: string; wifiName: string; wifiPassword?: string; security?: string; cabinLabel?: string }> = [
                    ...(activeWifis || []).map((w, idx) => ({
                        id: String(w.id || `wifi-${idx}`),
                        wifiName: String(w.wifiName || w.ssid || 'Library WiFi'),
                        wifiPassword: w.wifiPassword || w.password || '',
                        security: w.security || 'WPA',
                        cabinLabel: w.cabinId ? `Cabin ${w.cabinId}` : 'Library Floor'
                    })),
                    ...((activeWifis || []).length === 0 && (appSettings as any)?.wifiConfig?.ssid
                        ? [{
                            id: 'settings-wifi',
                            wifiName: String((appSettings as any).wifiConfig.ssid),
                            wifiPassword: String((appSettings as any).wifiConfig.password || ''),
                            security: 'WPA',
                            cabinLabel: 'Primary Router'
                        }]
                        : [])
                ];

                return (
                    <Card key="wifiStatus" theme={theme} className="p-3 sm:p-4 rounded-2xl border border-emerald-500/25 shadow-sm relative overflow-hidden bg-white dark:bg-neutral-900">
                        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                            <div className="flex items-center justify-between w-full lg:w-auto">
                                <div className="flex items-center gap-3">
                                    <div className="p-2.5 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                                        {normalizedHotspots.length > 0 ? <Wifi className="w-5 h-5" /> : <WifiOff className="w-5 h-5 text-slate-400" />}
                                    </div>
                                    <div className="space-y-0.5">
                                        <h4 className="text-xs sm:text-sm font-black uppercase tracking-tight text-slate-900 dark:text-neutral-100 flex items-center gap-2 flex-wrap">
                                            <span>Live Wireless Hotspots</span>
                                            <span className="text-[8px] px-1.5 py-0.5 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 rounded font-black font-mono tabular-nums">
                                                {normalizedHotspots.length} ACTIVE
                                            </span>
                                        </h4>
                                        <p className="text-[9px] font-bold uppercase opacity-65 tracking-wider text-slate-500 dark:text-slate-400">
                                            पासवर्ड देखें / कॉपी करें या मोबाइल कनेक्ट हेतु QR कोड खोलें
                                        </p>
                                    </div>
                                </div>

                                <div className="flex items-center gap-1.5 lg:hidden">
                                    <button
                                        type="button"
                                        onClick={() => setMinWifiStatus(!minWifiStatus)}
                                        className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-white/5 text-slate-500 cursor-pointer"
                                        title={minWifiStatus ? "Expand" : "Collapse"}
                                    >
                                        {minWifiStatus ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
                                    </button>
                                </div>
                            </div>

                            {!minWifiStatus && (
                                <div className="flex flex-col sm:flex-row sm:flex-wrap gap-2.5 sm:items-center w-full lg:w-auto min-w-0">
                                    {normalizedHotspots.map((wifi) => {
                                        const isCopied = copiedWifiCardId === wifi.id;
                                        return (
                                            <div
                                                key={wifi.id}
                                                className="p-2.5 px-3 rounded-xl bg-emerald-500/5 dark:bg-black/40 border border-emerald-500/20 flex flex-wrap sm:flex-nowrap items-center justify-between gap-2.5 text-[10px] font-bold font-mono transition-all shadow-2xs w-full sm:w-auto min-w-0"
                                            >
                                                <div className="flex items-center gap-2.5 flex-wrap min-w-0 flex-1">
                                                    <div className="space-y-0.5 min-w-0">
                                                        <span className="inline-flex items-center gap-1.5 text-[7.5px] font-black uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                                                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 block shrink-0" />
                                                            <span className="truncate">{wifi.cabinLabel}</span>
                                                        </span>
                                                        <p className="text-slate-900 dark:text-emerald-400 font-extrabold break-all">
                                                            {wifi.wifiName}
                                                        </p>
                                                    </div>

                                                    {wifi.wifiPassword && (
                                                        <div className="border-l border-emerald-500/20 dark:border-white/10 pl-2.5 space-y-0.5 min-w-0">
                                                            <span className="text-[7px] font-black uppercase tracking-wider text-slate-400 block">
                                                                Password
                                                            </span>
                                                            <p className="text-slate-700 dark:text-slate-200 font-bold break-all">
                                                                {showWifiPass ? wifi.wifiPassword : '••••••••'}
                                                            </p>
                                                        </div>
                                                    )}
                                                </div>

                                                <div className="flex items-center gap-1 shrink-0">
                                                    {wifi.wifiPassword && (
                                                        <button
                                                            type="button"
                                                            onClick={() => {
                                                                navigator.clipboard.writeText(wifi.wifiPassword || '');
                                                                setCopiedWifiCardId(wifi.id);
                                                                setTimeout(() => setCopiedWifiCardId(null), 1800);
                                                            }}
                                                            className={`p-1.5 rounded-lg border transition-all cursor-pointer ${
                                                                isCopied
                                                                    ? 'bg-emerald-600 border-emerald-600 text-white'
                                                                    : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:border-emerald-500/50'
                                                            }`}
                                                            title="पासवर्ड कॉपी करें (Copy Password)"
                                                        >
                                                            {isCopied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                                                        </button>
                                                    )}
                                                    <button
                                                        type="button"
                                                        onClick={() => setSelectedWifiForQr({ ssid: wifi.wifiName, password: wifi.wifiPassword, security: wifi.security || 'WPA' })}
                                                        className="p-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white transition-all cursor-pointer shadow-2xs"
                                                        title="Show WiFi QR Code"
                                                    >
                                                        <QrCode className="w-3.5 h-3.5" />
                                                    </button>
                                                </div>
                                            </div>
                                        );
                                    })}

                                    {normalizedHotspots.length === 0 && (
                                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-3 py-2.5 rounded-xl bg-slate-100 dark:bg-white/5 border border-dashed border-slate-300 dark:border-white/10 text-[10px] font-bold text-slate-500 w-full sm:w-auto">
                                            <span>कोई सक्रिय Wi-Fi नेटवर्क कॉन्फ़िगर नहीं है</span>
                                            <button
                                                type="button"
                                                onClick={handleOpenWifiManager}
                                                className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-black uppercase text-[9.5px] cursor-pointer active:scale-95 transition-all text-center shrink-0"
                                            >
                                                + Setup WiFi
                                            </button>
                                        </div>
                                    )}

                                    <div className="grid grid-cols-2 sm:flex items-center gap-1.5 w-full sm:w-auto">
                                        {normalizedHotspots.some(w => Boolean(w.wifiPassword)) && (
                                            <button
                                                type="button"
                                                onClick={() => setShowWifiPass(!showWifiPass)}
                                                className="px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-white/5 dark:hover:bg-white/10 text-slate-600 dark:text-slate-300 text-[9.5px] font-black uppercase flex items-center justify-center gap-1 cursor-pointer transition-colors"
                                                title={showWifiPass ? 'Hide Passwords' : 'Show Passwords'}
                                            >
                                                {showWifiPass ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                                                <span>{showWifiPass ? 'Hide' : 'Show'}</span>
                                            </button>
                                        )}

                                        <button
                                            type="button"
                                            onClick={handleOpenWifiManager}
                                            className={`px-2.5 py-1.5 rounded-xl bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20 text-[9.5px] font-black uppercase flex items-center justify-center gap-1 cursor-pointer transition-colors active:scale-95 ${
                                                !normalizedHotspots.some(w => Boolean(w.wifiPassword)) ? 'col-span-2 sm:col-span-1' : ''
                                            }`}
                                        >
                                            <Settings className="w-3.5 h-3.5" />
                                            <span>Manage</span>
                                        </button>

                                        <button
                                            type="button"
                                            onClick={() => setMinWifiStatus(!minWifiStatus)}
                                            className="hidden lg:flex p-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-white/5 text-slate-400 cursor-pointer items-center justify-center"
                                            title="Collapse"
                                        >
                                            <ChevronUp className="w-4 h-4" />
                                        </button>
                                    </div>
                                </div>
                            )}

                            {minWifiStatus && (
                                <button
                                    type="button"
                                    onClick={() => setMinWifiStatus(false)}
                                    className="hidden lg:flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-xs font-bold hover:bg-emerald-500/20 cursor-pointer tabular-nums"
                                >
                                    <span>{normalizedHotspots.length} Hotspots Active</span>
                                    <ChevronDown className="w-3.5 h-3.5" />
                                </button>
                            )}
                        </div>
                    </Card>
                );
            }

            case 'broadcastAlerts':
                return (
                    <div key="broadcastAlerts">
                        <BroadcastSection 
                            broadcasts={broadcasts} 
                            currentUserRole={currentUser.role} 
                            currentUserId={currentUser.id}
                            theme={theme} 
                            onEdit={(b) => { setEditingBroadcast(b); setIsBroadcastManagerOpen(true); }}
                            onDelete={async (id) => {
                                setDialogConfig({
                                    isOpen: true, type: 'CONFIRM', title: 'Delete Broadcast',
                                    message: 'Are you sure you want to remove this communication?',
                                    onConfirm: async () => { await MockDb.deleteBroadcast(id); onRefresh(); }
                                });
                            }}
                        />
                    </div>
                );

            case 'quickActions': {
                const resolvedActions = (props.commandDeckActionIds && props.commandDeckActionIds.length > 0)
                    ? props.commandDeckActionIds.map(id => {
                        const act = ALL_COMMAND_ACTIONS.find(a => a.id === id);
                        if (!act) return null;
                        return {
                            label: act.label,
                            icon: act.icon,
                            color: act.color,
                            tab: act.tab,
                            action: act.actionType === 'ADD_MEMBER' 
                                ? onAddMember 
                                : act.actionType === 'SEND_NOTICE' 
                                    ? () => setIsBroadcastManagerOpen(true) 
                                    : undefined
                        };
                    }).filter(Boolean) as Array<{ label: string; icon: any; color: string; tab?: string; action?: () => void }>
                    : [
                        { label: 'New Member', icon: UserPlus, color: 'bg-blue-600 text-white', action: onAddMember },
                        { label: 'Seat Matrix', icon: Grid, color: 'bg-cyan-600 text-white', tab: 'AVAILABILITY' },
                        { label: 'Member Check', icon: UserCheck, color: 'bg-emerald-600 text-white', tab: 'IDENTITY_VERIFICATION' },
                        { label: 'Member Hub', icon: RefreshCw, color: 'bg-amber-600 text-white', tab: 'MEMBERSHIP_HUB' },
                        { label: 'Seat Allocation', icon: Grid, color: 'bg-indigo-600 text-white', tab: 'ALLOCATION' },
                        { label: 'Approvals', icon: UserCheck, color: 'bg-orange-600 text-white', tab: 'MEMBERSHIP_HUB' },
                        { label: 'Ledgers', icon: TrendingUp, color: 'bg-emerald-600 text-white', tab: 'FINANCE' },
                        { label: 'Vault Profile', icon: UserRound, color: 'bg-violet-600 text-white', tab: 'MY_PROFILE' },
                    ];

                return (
                    <div key="quickActions" className="border border-black/5 dark:border-white/5 rounded-2xl p-3 sm:p-4 bg-white dark:bg-zinc-950 shadow-sm">
                        <div className="flex items-center justify-between flex-wrap gap-2 mb-3 px-1">
                            <div className="flex items-center gap-2 min-w-0">
                                <div className="p-1.5 rounded-lg bg-orange-500/15 text-orange-500 shrink-0">
                                    <Zap className="w-4 h-4" />
                                </div>
                                <div className="min-w-0">
                                    <div className="flex items-center gap-2 flex-wrap">
                                        <span className="text-xs font-black uppercase tracking-wider text-slate-800 dark:text-slate-100 truncate">Quick Action Deck</span>
                                        <span className="px-1.5 py-0.5 rounded bg-orange-500/10 text-orange-600 dark:text-orange-400 border border-orange-500/20 text-[8.5px] font-black font-mono tabular-nums shrink-0">
                                            {resolvedActions.length} ACTIVE
                                        </span>
                                    </div>
                                    <p className="text-[9px] font-bold text-slate-400 uppercase tracking-widest hidden sm:block">1-Click Unified Fast Navigation &amp; Common Tasks</p>
                                </div>
                            </div>
                            <div className="flex items-center gap-1.5 flex-wrap">
                                {props.onOpenCommandDeckCustomizer && (
                                    <button
                                        type="button"
                                        onClick={props.onOpenCommandDeckCustomizer}
                                        className="px-2.5 py-1 rounded-lg bg-orange-500/10 hover:bg-orange-500/20 text-orange-600 dark:text-orange-400 border border-orange-500/20 text-[9px] font-black uppercase flex items-center gap-1 transition-all cursor-pointer shadow-xs active:scale-95"
                                        title="क्विक एक्शन कस्टमाइज़ करें"
                                    >
                                        <Sliders className="w-3 h-3 text-orange-500" />
                                        <span>Customize</span>
                                    </button>
                                )}
                                <button 
                                    type="button"
                                    onClick={() => setMinQuickActions(!minQuickActions)} 
                                    className="px-2.5 py-1 bg-black/5 dark:bg-white/5 rounded-lg border border-black/5 dark:border-white/5 text-[9px] uppercase font-black tracking-wider flex items-center gap-1.5 hover:bg-black/10 dark:hover:bg-white/10 text-slate-600 dark:text-slate-300 cursor-pointer transition-colors"
                                >
                                    {minQuickActions ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
                                    <span>{minQuickActions ? 'EXPAND' : 'COLLAPSE'}</span>
                                </button>
                            </div>
                        </div>
                        {!minQuickActions && (
                            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5 animate-in fade-in duration-300">
                                {resolvedActions.map((action, idx) => (
                                    <button 
                                        key={idx}
                                        type="button"
                                        onClick={() => {
                                            if (action.action) action.action();
                                            else if (action.tab && setActiveTab) setActiveTab(action.tab);
                                        }}
                                        className={`p-3 rounded-xl border flex flex-col items-center justify-center gap-2 transition-all group cursor-pointer shadow-xs ${
                                            isLuxury 
                                                ? 'bg-neutral-900/80 border-neutral-800 hover:bg-neutral-800' 
                                                : isDark 
                                                    ? 'bg-zinc-900/60 border-white/5 hover:bg-zinc-800/80 hover:border-white/10' 
                                                    : 'bg-white border-slate-200/80 hover:bg-brand-50/50 hover:border-brand-500/30'
                                        }`}
                                    >
                                        <div className={`p-2 rounded-lg ${action.color} shadow-sm group-hover:scale-110 transition-transform`}>
                                            <action.icon className="w-4 h-4" />
                                        </div>
                                        <span className="text-[10px] font-extrabold uppercase tracking-tight text-slate-700 dark:text-slate-300 text-center truncate w-full">
                                            {action.label}
                                        </span>
                                    </button>
                                ))}
                            </div>
                        )}
                    </div>
                );
            }

            case 'revenuePortfolio':
                return (
                    <Card key="revenuePortfolio" theme={theme} className="p-2.5 sm:p-3.5 shadow-lg border border-emerald-500/20 overflow-hidden">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-3">
                            <div className="flex items-center gap-2">
                                <div className="p-2 bg-emerald-500/10 text-emerald-600 rounded-lg">
                                    <BarChart3 className="w-5 h-5" />
                                </div>
                                <div>
                                    <h3 className="text-sm font-black uppercase tracking-tighter text-slate-800 dark:text-slate-100">Revenue Analytics Portfolio</h3>
                                    <p className="text-[9px] font-black uppercase tracking-widest opacity-40">Financial Ledger Performance Metrics</p>
                                </div>
                            </div>
                            
                            <div className="flex flex-col sm:flex-row sm:items-center gap-2 w-full sm:w-auto">
                                <div className="grid grid-cols-2 sm:flex items-center gap-1.5 w-full sm:w-auto">
                                    {(['DAILY', 'MONTHLY', 'YEARLY', 'RANGE'] as const).map(type => (
                                        <button
                                            disabled={minRevenuePortfolio}
                                            key={type}
                                            onClick={() => setChartFilterType(type)}
                                            className={`px-2.5 sm:px-3 py-1.5 rounded-xl text-[9px] font-black uppercase tracking-widest transition-all cursor-pointer text-center ${
                                                chartFilterType === type 
                                                    ? 'bg-emerald-600 text-white shadow-lg' 
                                                    : 'bg-slate-100 dark:bg-white/5 opacity-60 hover:opacity-100'
                                            } ${minRevenuePortfolio ? 'opacity-30 cursor-not-allowed' : ''}`}
                                        >
                                            {type}
                                        </button>
                                    ))}
                                </div>
                                <button 
                                    onClick={() => setMinRevenuePortfolio(!minRevenuePortfolio)} 
                                    className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-white/5 dark:hover:bg-white/10 text-slate-400 cursor-pointer self-end sm:self-auto"
                                >
                                    {minRevenuePortfolio ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
                                </button>
                            </div>
                        </div>

                        {!minRevenuePortfolio && (
                            <div className="animate-in fade-in duration-350">
                                <div className="flex flex-wrap items-center gap-4 mb-6 p-4 rounded-2xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10">
                                    {chartFilterType === 'MONTHLY' && (
                                        <div className="flex items-center gap-2">
                                            <span className="text-[9px] font-black uppercase text-slate-600 dark:text-slate-400">Year:</span>
                                            <select 
                                                value={selectedYear}
                                                onChange={(e) => setSelectedYear(Number(e.target.value))}
                                                className="bg-white dark:bg-zinc-900 text-slate-900 dark:text-white text-xs font-black outline-none px-2.5 py-1 rounded-lg border border-slate-300 dark:border-zinc-700"
                                            >
                                                {[2024, 2025, 2026].map(y => <option key={y} value={y}>{y}</option>)}
                                            </select>
                                        </div>
                                    )}
                                    {chartFilterType === 'DAILY' && (
                                        <div className="flex items-center gap-2">
                                            <span className="text-[9px] font-black uppercase text-slate-600 dark:text-slate-400">Month:</span>
                                            <select 
                                                value={selectedMonth}
                                                onChange={(e) => setSelectedMonth(Number(e.target.value))}
                                                className="bg-white dark:bg-zinc-900 text-slate-900 dark:text-white text-xs font-black outline-none px-2.5 py-1 rounded-lg border border-slate-300 dark:border-zinc-700"
                                            >
                                                {Array.from({length: 12}).map((_, i) => (
                                                    <option key={i} value={i}>{new Date(0, i).toLocaleString('default', {month: 'long'})}</option>
                                                ))}
                                            </select>
                                        </div>
                                    )}
                                    {chartFilterType === 'RANGE' && (
                                        <div className="flex flex-wrap items-center gap-3">
                                            <div className="flex items-center gap-2">
                                                <span className="text-[9px] font-black uppercase text-slate-600 dark:text-slate-400">From:</span>
                                                <input 
                                                    type="date" 
                                                    value={dateRange.start}
                                                    onChange={(e) => setDateRange({...dateRange, start: e.target.value})}
                                                    className="bg-white dark:bg-zinc-900 text-slate-900 dark:text-white text-xs font-black outline-none px-2.5 py-1 rounded-lg border border-slate-300 dark:border-zinc-700"
                                                />
                                            </div>
                                            <div className="flex items-center gap-2">
                                                <span className="text-[9px] font-black uppercase text-slate-600 dark:text-slate-400">To:</span>
                                                <input 
                                                    type="date" 
                                                    value={dateRange.end}
                                                    onChange={(e) => setDateRange({...dateRange, end: e.target.value})}
                                                    className="bg-white dark:bg-zinc-900 text-slate-900 dark:text-white text-xs font-black outline-none px-2.5 py-1 rounded-lg border border-slate-300 dark:border-zinc-700"
                                                />
                                            </div>
                                        </div>
                                    )}
                                    <div className="ml-auto flex items-center gap-2">
                                        <Button 
                                            variant="secondary" 
                                            theme={theme} 
                                            onClick={() => {
                                                setChartFilterType('MONTHLY');
                                                setSelectedYear(new Date().getFullYear());
                                                setSelectedMonth(new Date().getMonth());
                                            }}
                                            className="px-3 py-1.5 rounded-xl text-[9px] font-black uppercase tracking-widest"
                                        >
                                            Reset
                                        </Button>
                                        <Badge status="LIVE" />
                                    </div>
                                </div>

                                <div className="space-y-3 max-h-[350px] overflow-y-auto pr-1">
                                    {revenueData.length === 0 ? (
                                        <div className="py-12 text-center text-slate-400 dark:text-slate-500 uppercase tracking-widest text-[10px] font-black">
                                            No metrics found for selected criteria.
                                        </div>
                                    ) : (
                                        (() => {
                                            const maxTotal = Math.max(...revenueData.map(item => Number(item.revenue || 0) + Number(item.extensions || 0)), 1);
                                            const overallCalculatedValue = revenueData.reduce((acc, curr) => acc + Number(curr.revenue || 0) + Number(curr.extensions || 0), 0);
                                            return (
                                                <>
                                                    <div className="p-4 rounded-2xl bg-brand-50/60 dark:bg-brand-950/40 border border-brand-200/60 dark:border-brand-500/20 flex items-center justify-between mb-4">
                                                        <div>
                                                            <p className="text-[9px] font-black uppercase tracking-widest text-slate-600 dark:text-slate-400">Accumulated Registry Revenue</p>
                                                            <h4 className="text-xl font-black text-slate-900 dark:text-brand-300">₹{overallCalculatedValue.toLocaleString()}</h4>
                                                        </div>
                                                        <div className="text-right">
                                                            <p className="text-[9px] font-black uppercase tracking-widest text-slate-600 dark:text-slate-400">Total Events</p>
                                                            <h4 className="text-sm font-black text-indigo-600 dark:text-indigo-400">{revenueData.length} records</h4>
                                                        </div>
                                                    </div>

                                                    <div className="space-y-2">
                                                        {revenueData.slice(-12).reverse().map((item, index) => {
                                                            const itemTotal = Number(item.revenue || 0) + Number(item.extensions || 0);
                                                            return (
                                                                <div 
                                                                    key={index} 
                                                                    className={`p-4 rounded-2xl border transition-all hover:scale-[1.01] flex flex-col gap-3 ${
                                                                        isLuxury 
                                                                            ? 'bg-neutral-900/80 border-neutral-800' 
                                                                            : 'bg-white dark:bg-neutral-900/90 hover:bg-slate-50 dark:hover:bg-neutral-800/90 border-slate-200 dark:border-neutral-800 shadow-sm'
                                                                    }`}
                                                                >
                                                                    <div className="flex items-center justify-between">
                                                                        <div className="flex items-center gap-2">
                                                                            <Calendar className="w-3.5 h-3.5 text-brand-500" />
                                                                            <span className="text-sm font-black uppercase text-slate-900 dark:text-white">{item.name}</span>
                                                                        </div>
                                                                        <div className="text-right">
                                                                            <span className="text-sm font-black text-emerald-600 dark:text-emerald-400">₹{itemTotal.toLocaleString()}</span>
                                                                        </div>
                                                                    </div>
                                                                    
                                                                    <div className="space-y-1">
                                                                        <div className="flex items-center justify-between text-[8px] font-black uppercase text-slate-500 dark:text-slate-400">
                                                                            <span>Rentals: ₹{item.revenue.toLocaleString()}</span>
                                                                            <span>Addons: ₹{item.extensions.toLocaleString()}</span>
                                                                        </div>
                                                                        <div className="w-full h-2 rounded-full bg-slate-100 dark:bg-white/10 overflow-hidden flex">
                                                                            <div className="h-full bg-emerald-500 rounded-l" style={{ width: `${itemTotal > 0 ? (item.revenue / itemTotal) * 100 : 0}%` }}></div>
                                                                            <div className="h-full bg-amber-500 rounded-r" style={{ width: `${itemTotal > 0 ? (item.extensions / itemTotal) * 100 : 0}%` }}></div>
                                                                        </div>
                                                                    </div>
                                                                </div>
                                                            );
                                                        })}
                                                    </div>
                                                </>
                                            );
                                        })()
                                    )}
                                </div>
                            </div>
                        )}
                    </Card>
                );

            case 'todayLedger':
                return (
                    <CombinedLedgerAndNodesConsole
                        key="todayLedgerCombined"
                        theme={theme}
                        todayIncomeSplit={todayIncomeSplit}
                        normalTotal={normalTotal}
                        extensionTotal={extensionTotal}
                        liveOccupancy={liveOccupancy}
                        users={effectiveUsers}
                        bookings={effectiveBookings}
                        seats={seats}
                        currentUser={currentUser}
                        isMinimized={minTodayLedger}
                        setIsMinimized={setMinTodayLedger}
                        setActiveTab={setActiveTab}
                        setSelectedSeatForModal={setSelectedSeatForModal}
                        onAddMember={onAddMember}
                        onOpenReceipt={handleOpenReceiptForMember}
                        defaultViewMode="COMBINED"
                    />
                );

            case 'extensionQueue':
                return (
                    <Card key="extensionQueue" theme={theme} className="border-t-4 border-t-amber-500 shadow-lg">
                        <div className={`${headerClass} flex items-center justify-between`}>
                            <span className="flex items-center gap-2 text-slate-900 dark:text-white"><Zap className="w-4 h-4 text-amber-500" /> Extension Queue</span>
                            <div className="flex items-center gap-2">
                                <Badge status={pendingExtensions.length > 0 ? 'PENDING' : 'CLEARED'} />
                                <button 
                                    onClick={() => setMinExtensionQueue(!minExtensionQueue)} 
                                    className="p-1 rounded bg-slate-100 hover:bg-slate-200 dark:bg-white/5 dark:hover:bg-white/10 text-slate-400 cursor-pointer"
                                >
                                    {minExtensionQueue ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
                                </button>
                            </div>
                        </div>
                        {!minExtensionQueue && (
                            <div className="space-y-3 max-h-[300px] overflow-y-auto pr-2 custom-scrollbar animate-in fade-in duration-300">
                                {pendingExtensions.length === 0 ? (
                                    <p className="text-center py-8 text-[10px] text-slate-400 dark:text-slate-500 font-black uppercase tracking-widest">All Clear</p>
                                ) : (
                                    pendingExtensions.map((req, idx) => (
                                        <div key={idx} className="p-3 rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-500/20 hover:bg-amber-100/60 dark:hover:bg-amber-900/40 transition-all cursor-pointer">
                                            <div className="flex justify-between items-start mb-2">
                                                <p className="text-xs font-black uppercase text-slate-900 dark:text-white">{req.userName}</p>
                                                <span className="text-[9px] font-black text-amber-700 dark:text-amber-300 bg-amber-100 dark:bg-amber-900/60 px-2 py-0.5 rounded-md border border-amber-200 dark:border-amber-500/30">+{req.extendedDays} DAYS</span>
                                            </div>
                                            <div className="flex justify-between items-center text-[9px] font-bold text-slate-600 dark:text-slate-400 uppercase">
                                                <span className="text-slate-900 dark:text-white font-black">₹{req.amount}</span>
                                                <span>{formatIST(req.timestamp, { dateOnly: true })}</span>
                                            </div>
                                        </div>
                                    ))
                                )}
                            </div>
                        )}
                    </Card>
                );

            case 'expiredRegistry': {
                const permExpiredCount = expiredHorizonCounts.permCount;
                const tempExpiredCount = expiredHorizonCounts.tempCount;
                const totalExpAll = Math.max(1, expiredMembers.length);
                const permExpPct = Math.round((permExpiredCount / totalExpAll) * 100);
                const tempExpPct = 100 - permExpPct;
                const isSearchingExpired = expiredSearchTerm.trim().length > 0;
                const visibleExpiredMembers = isSearchingExpired
                    ? filteredExpiredMembers
                    : filteredExpiredMembers.slice(0, expiredVisibleCount);
                const remainingExpiredCount = Math.max(0, filteredExpiredMembers.length - visibleExpiredMembers.length);

                const expCardSurface = isLuxury
                    ? 'bg-[#171310] border-amber-500/30 text-amber-50'
                    : isRoyal
                        ? 'bg-[#071535] border-[#D4AF37]/30 text-white'
                        : isDark
                            ? 'bg-slate-900 border-slate-800 text-white'
                            : 'bg-white border-slate-200 text-slate-900';

                const expSubPanelSurface = isLuxury
                    ? 'bg-black/35 border-amber-500/20'
                    : isRoyal
                        ? 'bg-[#040e24] border-[#D4AF37]/20'
                        : isDark
                            ? 'bg-slate-950/75 border-slate-800'
                            : 'bg-slate-50 border-slate-200/80';

                return (
                    <Card
                        key="expiredRegistry"
                        theme={theme}
                        className={`relative overflow-hidden rounded-2xl border p-3.5 sm:p-5 shadow-sm transition-colors ${expCardSurface}`}
                    >
                        {/* Clean Mobile-First Header */}
                        <div className="flex items-start sm:items-center justify-between gap-2.5 pb-3 border-b border-current/10">
                            <div className="flex items-center gap-2.5 min-w-0">
                                <div className="w-10 h-10 rounded-xl bg-rose-500/12 border border-rose-500/25 text-rose-500 flex items-center justify-center shrink-0">
                                    <AlertTriangle className="w-4.5 h-4.5" />
                                </div>
                                <div className="min-w-0">
                                    <div className="flex items-center gap-2 flex-wrap">
                                        <h3 className="font-display text-sm sm:text-base font-bold tracking-tight truncate">
                                            Expired Members
                                        </h3>
                                        <span className="font-mono text-xs font-bold text-rose-600 dark:text-rose-400 tabular-nums">
                                            {filteredExpiredMembers.length}
                                            {filteredExpiredMembers.length !== expiredMembers.length ? ` / ${expiredMembers.length}` : ''}
                                        </span>
                                    </div>
                                    <p className="text-xs opacity-65 tabular-nums truncate mt-0.5">
                                        {permExpiredCount} Permanent · {tempExpiredCount} Temporary · {expiredHorizonCounts.todayCount} today
                                    </p>
                                </div>
                            </div>

                            <div className="flex items-center gap-1.5 shrink-0">
                                {props.setActiveTab && (
                                    <button
                                        type="button"
                                        onClick={() => props.setActiveTab?.('EXPIRY')}
                                        className={`min-h-[38px] px-3 py-1.5 rounded-xl border text-xs font-semibold transition-all active:scale-95 cursor-pointer whitespace-nowrap ${
                                            isDark
                                                ? 'bg-rose-500/15 border-rose-500/30 text-rose-300 hover:bg-rose-500/25'
                                                : 'bg-rose-50 border-rose-200 text-rose-700 hover:bg-rose-100'
                                        }`}
                                        title="Open Full Expiry Sentinel"
                                    >
                                        Full List
                                    </button>
                                )}

                                <button
                                    type="button"
                                    onClick={() => setMinExpiredRegistry(!minExpiredRegistry)}
                                    className={`min-h-[38px] min-w-[38px] rounded-xl border flex items-center justify-center transition-colors cursor-pointer ${
                                        isDark
                                            ? 'bg-white/[0.04] border-white/10 text-slate-300 hover:bg-white/10'
                                            : 'bg-slate-100 border-slate-200 text-slate-600 hover:bg-slate-200'
                                    }`}
                                    aria-label={minExpiredRegistry ? 'Expand Expired Members' : 'Collapse Expired Members'}
                                    title={minExpiredRegistry ? 'Expand Widget' : 'Collapse Widget'}
                                >
                                    {minExpiredRegistry ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
                                </button>
                            </div>
                        </div>

                        {!minExpiredRegistry && (
                            <div className="space-y-3 pt-3">
                                {/* Interactive 4-Slot Horizon Summary Strip */}
                                <div className="grid grid-cols-4 gap-1.5 sm:gap-2">
                                    {([
                                        { id: 'TODAY', label: 'Today', val: expiredHorizonCounts.todayCount, activeCls: 'bg-rose-600 text-white border-rose-500', idleText: 'text-rose-600 dark:text-rose-400' },
                                        { id: '3DAYS', label: '3 Days', val: expiredHorizonCounts.threeDays, activeCls: 'bg-orange-600 text-white border-orange-500', idleText: 'text-orange-600 dark:text-orange-400' },
                                        { id: '7DAYS', label: '7 Days', val: expiredHorizonCounts.sevenDays, activeCls: 'bg-amber-500 text-slate-950 border-amber-500', idleText: 'text-amber-600 dark:text-amber-400' },
                                        { id: 'THIS_MONTH', label: 'Month', val: expiredHorizonCounts.thisMonth, activeCls: 'bg-teal-600 text-white border-teal-500', idleText: 'text-teal-600 dark:text-teal-400' }
                                    ] as const).map(slot => {
                                        const isActive = expiredTimeFilter === slot.id;
                                        return (
                                            <button
                                                key={slot.id}
                                                type="button"
                                                onClick={() => setExpiredTimeFilter(slot.id)}
                                                className={`min-h-[54px] py-2 px-1.5 rounded-xl border text-center transition-all active:scale-95 cursor-pointer flex flex-col items-center justify-center ${
                                                    isActive ? `${slot.activeCls} shadow-xs` : expSubPanelSurface
                                                }`}
                                            >
                                                <span className={`text-[11px] font-medium leading-tight ${isActive ? 'opacity-90' : 'opacity-65'}`}>
                                                    {slot.label}
                                                </span>
                                                <span className={`font-mono text-base sm:text-lg font-bold tabular-nums leading-tight mt-0.5 ${isActive ? '' : slot.idleText}`}>
                                                    {slot.val}
                                                </span>
                                            </button>
                                        );
                                    })}
                                </div>

                                {/* Compact Split Bar */}
                                <div className="space-y-1">
                                    <div className="flex items-center justify-between text-[11px] font-mono tabular-nums">
                                        <span className="font-semibold text-blue-600 dark:text-blue-400">Permanent {permExpiredCount} ({permExpPct}%)</span>
                                        <span className="font-semibold text-amber-600 dark:text-amber-400">Temporary {tempExpiredCount} ({tempExpPct}%)</span>
                                    </div>
                                    <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden flex">
                                        <div className="h-full bg-blue-500 transition-all duration-500" style={{ width: `${permExpPct}%` }} />
                                        <div className="h-full bg-amber-500 transition-all duration-500" style={{ width: `${tempExpPct}%` }} />
                                    </div>
                                </div>

                                {/* Mobile-Optimized Search + Segmented Type + Date Range Bar */}
                                <div className={`p-2.5 rounded-2xl border space-y-2.5 ${expSubPanelSurface}`}>
                                    {/* Search Input */}
                                    <div className="relative">
                                        <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 opacity-45" />
                                        <input
                                            type="text"
                                            value={expiredSearchTerm}
                                            onChange={e => setExpiredSearchTerm(e.target.value)}
                                            placeholder="Search expired member, phone, or seat..."
                                            className={`w-full min-h-[42px] pl-9 pr-9 py-2 rounded-xl border text-xs sm:text-sm font-medium outline-none transition-colors ${
                                                isDark
                                                    ? 'bg-slate-900 border-white/10 text-white placeholder:text-slate-400 focus:border-rose-400'
                                                    : 'bg-white border-slate-200 text-slate-900 placeholder:text-slate-400 focus:border-rose-500'
                                            }`}
                                        />
                                        {expiredSearchTerm && (
                                            <button
                                                type="button"
                                                onClick={() => setExpiredSearchTerm('')}
                                                aria-label="Clear expired search"
                                                className="absolute right-2.5 top-1/2 -translate-y-1/2 opacity-60 hover:opacity-100 p-1 cursor-pointer"
                                            >
                                                <X className="w-4 h-4" />
                                            </button>
                                        )}
                                    </div>

                                    {/* 3-Column Segmented Type Control (Zero wrap on mobile) */}
                                    <div className={`grid grid-cols-3 gap-1 p-1 rounded-xl border ${
                                        isDark ? 'bg-slate-900/90 border-white/10' : 'bg-white border-slate-200'
                                    }`}>
                                        {([
                                            { id: 'ALL', label: 'All', count: expiredHorizonCounts.all },
                                            { id: 'PERMANENT', label: 'Permanent', count: expiredHorizonCounts.permCount },
                                            { id: 'TEMPORARY', label: 'Temporary', count: expiredHorizonCounts.tempCount }
                                        ] as const).map(opt => {
                                            const active = expiredTypeFilter === opt.id;
                                            return (
                                                <button
                                                    key={opt.id}
                                                    type="button"
                                                    onClick={() => setExpiredTypeFilter(opt.id)}
                                                    className={`min-h-[36px] px-2 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer flex items-center justify-center gap-1 truncate ${
                                                        active
                                                            ? opt.id === 'PERMANENT'
                                                                ? 'bg-blue-600 text-white shadow-xs'
                                                                : opt.id === 'TEMPORARY'
                                                                    ? 'bg-amber-500 text-slate-950 shadow-xs'
                                                                    : isDark
                                                                        ? 'bg-white text-slate-950 shadow-xs'
                                                                        : 'bg-slate-900 text-white shadow-xs'
                                                            : 'opacity-70 hover:opacity-100'
                                                    }`}
                                                >
                                                    <span className="truncate">{opt.label}</span>
                                                    <span className="font-mono text-[10.5px] opacity-80 tabular-nums">{opt.count}</span>
                                                </button>
                                            );
                                        })}
                                    </div>

                                    {/* Extra Horizon Chips (10 Days + Custom Date) */}
                                    <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                                        <button
                                            type="button"
                                            onClick={() => setExpiredTimeFilter('10DAYS')}
                                            className={`min-h-[36px] px-3 py-1.5 rounded-xl border text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                                                expiredTimeFilter === '10DAYS'
                                                    ? 'bg-indigo-600 text-white border-indigo-500'
                                                    : isDark
                                                        ? 'bg-slate-900 border-white/10 text-slate-300'
                                                        : 'bg-white border-slate-200 text-slate-700'
                                            }`}
                                        >
                                            Last 10 Days ({expiredHorizonCounts.tenDays})
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => setExpiredTimeFilter('CUSTOM')}
                                            className={`min-h-[36px] px-3 py-1.5 rounded-xl border text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 flex items-center gap-1.5 ${
                                                expiredTimeFilter === 'CUSTOM'
                                                    ? 'bg-indigo-600 text-white border-indigo-500'
                                                    : isDark
                                                        ? 'bg-slate-900 border-white/10 text-slate-300'
                                                        : 'bg-white border-slate-200 text-slate-700'
                                            }`}
                                        >
                                            <Calendar className="w-3.5 h-3.5" />
                                            <span>Custom Date</span>
                                        </button>
                                        {(expiredTimeFilter !== 'TODAY' || expiredTypeFilter !== 'ALL' || expiredSearchTerm) && (
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setExpiredTimeFilter('TODAY');
                                                    setExpiredTypeFilter('ALL');
                                                    setExpiredFromDate('');
                                                    setExpiredToDate('');
                                                    setExpiredSearchTerm('');
                                                }}
                                                className="min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-semibold text-rose-500 hover:bg-rose-500/10 transition-colors cursor-pointer whitespace-nowrap shrink-0 ml-auto"
                                            >
                                                Reset
                                            </button>
                                        )}
                                    </div>

                                    {expiredTimeFilter === 'CUSTOM' && (
                                        <div className="grid grid-cols-2 gap-2 pt-2 border-t border-current/10">
                                            <label className="space-y-1">
                                                <span className="text-[11px] font-medium opacity-70 block">From Date</span>
                                                <input
                                                    type="date"
                                                    value={expiredFromDate}
                                                    onChange={e => setExpiredFromDate(e.target.value)}
                                                    className={`w-full min-h-[38px] px-2.5 py-1.5 rounded-xl border text-xs font-mono font-semibold outline-none ${
                                                        isDark ? 'bg-slate-900 border-slate-700 text-white' : 'bg-white border-slate-300 text-slate-900'
                                                    }`}
                                                />
                                            </label>
                                            <label className="space-y-1">
                                                <span className="text-[11px] font-medium opacity-70 block">To Date</span>
                                                <input
                                                    type="date"
                                                    value={expiredToDate}
                                                    onChange={e => setExpiredToDate(e.target.value)}
                                                    className={`w-full min-h-[38px] px-2.5 py-1.5 rounded-xl border text-xs font-mono font-semibold outline-none ${
                                                        isDark ? 'bg-slate-900 border-slate-700 text-white' : 'bg-white border-slate-300 text-slate-900'
                                                    }`}
                                                />
                                            </label>
                                        </div>
                                    )}
                                </div>

                                {/* MOBILE-FIRST MEMBER LIST */}
                                <div className="space-y-2.5">
                                    {filteredExpiredMembers.length === 0 ? (
                                        <div className={`text-center py-8 px-4 rounded-2xl border space-y-2.5 ${expSubPanelSurface}`}>
                                            <p className="text-xs sm:text-sm font-semibold opacity-75">
                                                चयनित फ़िल्टर में कोई एक्सपायर्ड सदस्य नहीं मिला
                                            </p>
                                            <div className="flex items-center justify-center gap-2 flex-wrap">
                                                {expiredHorizonCounts.threeDays > 0 && expiredTimeFilter !== '3DAYS' && (
                                                    <button
                                                        type="button"
                                                        onClick={() => setExpiredTimeFilter('3DAYS')}
                                                        className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold transition-colors cursor-pointer"
                                                    >
                                                        Last 3 Days ({expiredHorizonCounts.threeDays})
                                                    </button>
                                                )}
                                                {expiredHorizonCounts.thisMonth > 0 && expiredTimeFilter !== 'THIS_MONTH' && (
                                                    <button
                                                        type="button"
                                                        onClick={() => setExpiredTimeFilter('THIS_MONTH')}
                                                        className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold transition-colors cursor-pointer"
                                                    >
                                                        This Month ({expiredHorizonCounts.thisMonth})
                                                    </button>
                                                )}
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        setExpiredTimeFilter('TODAY');
                                                        setExpiredTypeFilter('ALL');
                                                        setExpiredFromDate('');
                                                        setExpiredToDate('');
                                                        setExpiredSearchTerm('');
                                                    }}
                                                    className={`min-h-[38px] px-3.5 py-1.5 rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
                                                        isDark ? 'bg-slate-800 border-slate-700 text-slate-200' : 'bg-white border-slate-200 text-slate-700'
                                                    }`}
                                                >
                                                    Reset to Today
                                                </button>
                                            </div>
                                        </div>
                                    ) : (
                                        <>
                                            {visibleExpiredMembers.map((item, idx) => {
                                                const resolvedSeat = resolveMemberSeatWithHistory(item.user?.id, {
                                                    booking: item.booking,
                                                    user: item.user,
                                                    seatsList: seats,
                                                    seatHistoryList: allSeatHistory,
                                                    pmSeatHistoryList: pmSeatHistory
                                                });

                                                const rawSeatNum = formatCleanSeatNumber(
                                                    resolvedSeat.seatNumber || item.booking?.seatNumber || item.booking?.seatId || item.user?.assignedSeat,
                                                    seats
                                                );
                                                const seatDisplay = rawSeatNum
                                                    ? (rawSeatNum.startsWith('#') ? rawSeatNum : `#${rawSeatNum}`)
                                                    : (resolvedSeat.hasSeat ? resolvedSeat.display : 'Roaming');

                                                const cleanCabin = String(resolvedSeat.cabinId || item.booking?.cabinId || item.user?.cabinId || '').replace(/^CABIN-/i, '');
                                                const cabinDisplay = cleanCabin ? `Cabin ${cleanCabin}` : '';
                                                const operator = resolveEntryOperator(item.booking, item.user, effectiveUsers);

                                                const rawPhoto = item.user?.photoUrl || '';
                                                const directPhoto = rawPhoto ? convertGoogleDriveUrlToDirect(rawPhoto) : '';

                                                const isTempMember = item.booking?.memberstypetp === 'TEMPORARY' ||
                                                    (item.booking?.bookingType === 'TEMPORARY' && item.booking?.memberstypetp !== 'PERMANENT') ||
                                                    item.user?.memberstypetp === 'TEMPORARY' ||
                                                    (Boolean(item.user?.isTemporary) && item.user?.memberstypetp !== 'PERMANENT');

                                                const startDate = item.booking?.startDate || item.user?.joinedDate;
                                                const endDate = item.booking?.endDate || item.user?.expiryDate;
                                                const displayAmount = Number(item.booking?.totalFeeAmount || item.booking?.amount || (item.booking as any)?.paidAmount || (item.user as any)?.feeAmount || 0);

                                                const calculateDurationStr = (): string => {
                                                    if (startDate && endDate) {
                                                        const s = new Date(startDate);
                                                        const e = new Date(endDate);
                                                        const diffDays = Math.max(1, Math.round((e.getTime() - s.getTime()) / (1000 * 60 * 60 * 24)));
                                                        if (diffDays >= 28 && diffDays <= 32) return '1 Month';
                                                        if (diffDays >= 58 && diffDays <= 63) return '2 Months';
                                                        if (diffDays >= 88 && diffDays <= 93) return '3 Months';
                                                        if (diffDays >= 175 && diffDays <= 185) return '6 Months';
                                                        if (diffDays >= 355 && diffDays <= 370) return '1 Year';
                                                        const approxMonths = Math.round(diffDays / 30);
                                                        if (approxMonths > 0 && diffDays % 30 <= 3) return `${approxMonths} Months`;
                                                        return `${diffDays} Days`;
                                                    }
                                                    return item.booking?.durationMonths ? `${item.booking.durationMonths} Month(s)` : '1 Month';
                                                };
                                                const durationFormatted = calculateDurationStr();

                                                const todayMs = new Date().getTime();
                                                const endMs = endDate ? new Date(endDate).getTime() : todayMs;
                                                const overdueDays = Math.max(0, Math.floor((todayMs - endMs) / (1000 * 60 * 60 * 24)));

                                                const handleOpenExpiredLightbox = () => {
                                                    openStudentPhotoLightbox({
                                                        photoUrl: rawPhoto,
                                                        studentName: item.user?.name,
                                                        studentPhone: item.user?.phone,
                                                        seatNumber: rawSeatNum || (resolvedSeat.hasSeat ? resolvedSeat.display : 'Roaming'),
                                                        cabinId: cleanCabin || resolvedSeat.cabinId || '',
                                                        shiftName: item.booking?.shift || item.user?.shift,
                                                        timeSlot: item.booking?.timeSlot || item.user?.timeSlot,
                                                        status: 'EXPIRED',
                                                        planType: item.booking?.bookingType || 'Membership Plan',
                                                        membershipType: isTempMember ? 'TEMPORARY' : 'PERMANENT',
                                                        startDate: startDate || item.booking?.startDate,
                                                        entryDate: item.booking?.timestamp || startDate || item.user?.joinedDate,
                                                        expiryDate: endDate || item.booking?.endDate,
                                                        durationMonths: item.booking?.durationMonths,
                                                        durationFormatted: durationFormatted,
                                                        paidAmount: displayAmount > 0 ? displayAmount : undefined,
                                                        totalAmount: displayAmount > 0 ? displayAmount : undefined,
                                                        receiptNo: item.booking?.receiptNo,
                                                        approvedBy: operator.name || (item.booking as any)?.approvedByName || 'Bhupendra Parte (प्रबंधक)',
                                                        receiptBookName: item.booking?.receiptBookName,
                                                        drivePhotoId: item.user?.drivePhotoId,
                                                        drivePhotoUrl: item.user?.drivePhotoUrl,
                                                        user: item.user,
                                                        booking: item.booking,
                                                        seat: seats.find(s => s.id === item.booking?.seatId || s.seatNumber === rawSeatNum || s.seatNumber === resolvedSeat.seatNumber)
                                                    });
                                                };

                                                return (
                                                    <div
                                                        key={item.booking?.id || item.user?.id || idx}
                                                        onClick={handleOpenExpiredLightbox}
                                                        className={`p-3 sm:p-3.5 rounded-2xl border transition-colors cursor-pointer space-y-2.5 ${
                                                            isLuxury
                                                                ? 'bg-[#1f1914] border-amber-500/25 hover:border-amber-500/50'
                                                                : isRoyal
                                                                    ? 'bg-[#0a1b42] border-[#D4AF37]/25 hover:border-[#D4AF37]/55'
                                                                    : isDark
                                                                        ? 'bg-slate-950/85 border-slate-800 hover:border-slate-700'
                                                                        : 'bg-white border-slate-200 hover:border-slate-300 shadow-[0_1px_3px_rgba(15,23,42,0.03)]'
                                                        }`}
                                                    >
                                                        {/* Top Section: Photo + Details + Overdue Indicator */}
                                                        <div className="flex items-start gap-3">
                                                            <div className="relative shrink-0 rounded-xl overflow-hidden">
                                                                {directPhoto ? (
                                                                    <div className="w-12 h-14 rounded-xl overflow-hidden border border-current/15 bg-slate-900">
                                                                        <img
                                                                            src={directPhoto}
                                                                            alt={item.user?.name || 'Member'}
                                                                            referrerPolicy="no-referrer"
                                                                            className="w-full h-full object-cover select-none"
                                                                            loading="lazy"
                                                                        />
                                                                    </div>
                                                                ) : (
                                                                    <div className={`w-12 h-14 rounded-xl border border-dashed flex items-center justify-center ${
                                                                        isTempMember
                                                                            ? 'border-amber-500/40 bg-amber-500/10 text-amber-500'
                                                                            : 'border-blue-500/40 bg-blue-500/10 text-blue-500'
                                                                    }`}>
                                                                        <UserRound className="w-5 h-5 opacity-75" />
                                                                    </div>
                                                                )}
                                                            </div>

                                                            <div className="min-w-0 flex-1 space-y-1">
                                                                <div className="flex items-start justify-between gap-2">
                                                                    <div className="min-w-0">
                                                                        <p className="text-sm font-bold leading-snug truncate">
                                                                            {item.user?.name || 'Library Member'}
                                                                        </p>
                                                                        <p className="text-xs opacity-70 font-mono tabular-nums truncate mt-0.5">
                                                                            <span className={isTempMember ? 'text-amber-600 dark:text-amber-400 font-sans font-semibold' : 'text-blue-600 dark:text-blue-400 font-sans font-semibold'}>
                                                                                {isTempMember ? 'Temporary' : 'Permanent'}
                                                                            </span>
                                                                            <span> · Seat {seatDisplay}</span>
                                                                            {resolvedSeat.isHistorical && (
                                                                                <span className="text-amber-600 dark:text-amber-400 font-sans"> (Old)</span>
                                                                            )}
                                                                            {cabinDisplay ? ` · ${cabinDisplay}` : ''}
                                                                        </p>
                                                                    </div>

                                                                    <div className="text-right shrink-0">
                                                                        <span className="font-mono text-xs font-bold text-rose-600 dark:text-rose-400 tabular-nums block">
                                                                            {overdueDays === 0 ? 'Expired Today' : `${overdueDays}d overdue`}
                                                                        </span>
                                                                        {displayAmount > 0 && (
                                                                            <span className="font-mono text-xs font-semibold opacity-75 tabular-nums block mt-0.5">
                                                                                ₹{displayAmount.toLocaleString()}
                                                                            </span>
                                                                        )}
                                                                    </div>
                                                                </div>

                                                                <div className="flex items-center justify-between gap-2 text-[11px] opacity-65 font-mono tabular-nums flex-wrap pt-0.5">
                                                                    <span>{item.user?.phone || 'No phone'}</span>
                                                                    <span>Exp: {formatIST(endDate, { dateOnly: true })} · {durationFormatted}</span>
                                                                </div>
                                                            </div>
                                                        </div>

                                                        {/* Mobile-First Touch Action Row (40px+ targets) */}
                                                        <div
                                                            className="grid grid-cols-2 sm:flex sm:items-center gap-1.5 pt-2.5 border-t border-current/10"
                                                            onClick={(e) => e.stopPropagation()}
                                                        >
                                                            {setActiveTab && (
                                                                <button
                                                                    type="button"
                                                                    onClick={() => setActiveTab('MEMBERSHIP_HUB')}
                                                                    className="col-span-2 sm:col-span-1 sm:flex-1 min-h-[40px] px-3 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold flex items-center justify-center gap-1.5 active:scale-[0.98] transition-all cursor-pointer"
                                                                    title="Renew Membership"
                                                                >
                                                                    <RefreshCw className="w-3.5 h-3.5 shrink-0" />
                                                                    <span>Renew Plan</span>
                                                                </button>
                                                            )}

                                                            {item.user?.phone && (
                                                                <a
                                                                    href={`tel:${item.user.phone}`}
                                                                    className="min-h-[40px] px-3 rounded-xl bg-sky-600/12 hover:bg-sky-600 text-sky-600 dark:text-sky-400 hover:text-white border border-sky-500/25 text-xs font-semibold flex items-center justify-center gap-1.5 active:scale-[0.98] transition-all cursor-pointer"
                                                                    title="Call Member"
                                                                >
                                                                    <Phone className="w-3.5 h-3.5 shrink-0" />
                                                                    <span>Call</span>
                                                                </a>
                                                            )}

                                                            {item.user?.phone && (
                                                                <button
                                                                    type="button"
                                                                    onClick={() => {
                                                                        const cleanPhone = (item.user?.phone || '').replace(/\D/g, '').slice(-10);
                                                                        const seatText = rawSeatNum
                                                                            ? `Seat #${rawSeatNum.replace(/^#/, '')} ${cabinDisplay ? `(${cabinDisplay})` : ''}`
                                                                            : (resolvedSeat.hasSeat ? resolvedSeat.display : 'लायब्रेरी सीट');
                                                                        const appLink = appSettings?.Sharelink || appSettings?.shareapp || (typeof window !== 'undefined' ? window.location.origin : '');
                                                                        const libName = appSettings?.app_name || 'Super 100 Smart Library';
                                                                        const msg = encodeURIComponent(
                                                                            `*${libName}*\n` +
                                                                            `नमस्ते *${item.user?.name || 'सदस्य'} जी*,\n` +
                                                                            `आपकी ${isTempMember ? 'अस्थायी (Temporary)' : 'स्थायी (Permanent)'} सदस्यता की अवधि समाप्त (Expired) हो चुकी है।\n\n` +
                                                                            `📋 *सदस्यता विवरण:*\n` +
                                                                            `👤 *नाम:* ${item.user?.name || 'सदस्य'}\n` +
                                                                            `📱 *मोबाइल:* +91 ${cleanPhone}\n` +
                                                                            `🪑 *पूर्व सीट:* ${seatText.trim()}\n` +
                                                                            `🏷️ *प्रकार:* ${isTempMember ? 'Temporary (अस्थायी)' : 'Permanent (स्थायी)'}\n` +
                                                                            `📅 *समाप्ति तारीख:* ${formatIST(endDate, { dateOnly: true })}\n` +
                                                                            `⏱️ *अवधि:* ${durationFormatted}\n` +
                                                                            `${displayAmount > 0 ? `💰 *पिछला शुल्क:* ₹${displayAmount.toLocaleString()}\n` : ''}` +
                                                                            `${item.booking?.receiptNo ? `🧾 *रसीद नं.:* #${item.booking.receiptNo}\n` : ''}\n` +
                                                                            `कृपया अपनी सीट चालू रखने अथवा नवीनीकरण (Renewal) कराने हेतु संपर्क करें।` +
                                                                            `${appLink ? `\n\n🔗 *App / Online Portal Link:*\n${appLink}` : ''}\n\n` +
                                                                            `धन्यवाद!`
                                                                        );
                                                                        window.open(`https://wa.me/91${cleanPhone}?text=${msg}`, '_blank');
                                                                    }}
                                                                    className="min-h-[40px] px-3 rounded-xl bg-emerald-600/12 hover:bg-emerald-600 text-emerald-600 dark:text-emerald-400 hover:text-white border border-emerald-500/25 text-xs font-semibold flex items-center justify-center gap-1.5 active:scale-[0.98] transition-all cursor-pointer"
                                                                    title="Send WhatsApp Renewal Reminder"
                                                                >
                                                                    <MessageCircle className="w-3.5 h-3.5 shrink-0" />
                                                                    <span>WhatsApp</span>
                                                                </button>
                                                            )}

                                                            <button
                                                                type="button"
                                                                onClick={() => handleOpenReceiptForMember(item.user, item.booking, rawSeatNum || resolvedSeat.seatNumber)}
                                                                className={`min-h-[40px] px-3 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 active:scale-[0.98] transition-all cursor-pointer ${
                                                                    isDark
                                                                        ? 'bg-amber-500/12 border-amber-500/25 text-amber-300 hover:bg-amber-500 hover:text-slate-950'
                                                                        : 'bg-amber-50 border-amber-200 text-amber-800 hover:bg-amber-500 hover:text-slate-950'
                                                                }`}
                                                                title="View Receipt"
                                                            >
                                                                <FileText className="w-3.5 h-3.5 shrink-0" />
                                                                <span>Receipt</span>
                                                            </button>

                                                            <button
                                                                type="button"
                                                                onClick={handleOpenExpiredLightbox}
                                                                className={`min-h-[40px] px-3 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 active:scale-[0.98] transition-all cursor-pointer ${
                                                                    isDark
                                                                        ? 'bg-white/[0.05] border-white/10 text-slate-200 hover:bg-white/10'
                                                                        : 'bg-slate-100 border-slate-200 text-slate-700 hover:bg-slate-200'
                                                                }`}
                                                                title="View Full Member Details"
                                                            >
                                                                <Eye className="w-3.5 h-3.5 shrink-0" />
                                                                <span>Details</span>
                                                            </button>
                                                        </div>
                                                    </div>
                                                );
                                            })}

                                            {/* 10-Item Incremental Load More Bar */}
                                            {remainingExpiredCount > 0 && (
                                                <button
                                                    type="button"
                                                    onClick={() => setExpiredVisibleCount(c => c + 10)}
                                                    className={`w-full min-h-[44px] rounded-xl border text-xs font-semibold flex items-center justify-center gap-2 transition-all active:scale-[0.99] cursor-pointer ${
                                                        isDark
                                                            ? 'bg-white/[0.04] hover:bg-white/[0.08] border-white/15 text-slate-200'
                                                            : 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-800'
                                                    }`}
                                                >
                                                    <span>Load Next {Math.min(10, remainingExpiredCount)} Expired</span>
                                                    <span className="font-mono text-[11px] opacity-65 tabular-nums">
                                                        ({visibleExpiredMembers.length} / {filteredExpiredMembers.length})
                                                    </span>
                                                </button>
                                            )}
                                        </>
                                    )}
                                </div>
                            </div>
                        )}
                    </Card>
                );
            }

            case 'activeNodes':
                // If todayLedger is already enabled, the Combined console handles both Ledger and Active Nodes
                if (widgetConfig.todayLedger) {
                    return null;
                }
                // If todayLedger is disabled in customizer, render the console in NODES view
                return (
                    <CombinedLedgerAndNodesConsole
                        key="activeNodesCombined"
                        theme={theme}
                        todayIncomeSplit={todayIncomeSplit}
                        normalTotal={normalTotal}
                        extensionTotal={extensionTotal}
                        liveOccupancy={liveOccupancy}
                        users={effectiveUsers}
                        bookings={effectiveBookings}
                        seats={seats}
                        currentUser={currentUser}
                        isMinimized={minActiveNodes}
                        setIsMinimized={setMinActiveNodes}
                        setActiveTab={setActiveTab}
                        setSelectedSeatForModal={setSelectedSeatForModal}
                        onAddMember={onAddMember}
                        onOpenReceipt={handleOpenReceiptForMember}
                        defaultViewMode="NODES"
                    />
                );

            case 'feeInstallments': {
                const allBookings = effectiveBookings;
                const todayStr = getTodayISTStr();

                const installmentBookings = allBookings.filter(b => {
                    const hasInst = Boolean(b.hasInstallments) || Number(b.dueAmount || 0) > 0 || (Array.isArray(b.installments) && b.installments.length > 0);
                    return hasInst && !isBookingCancelledOrRejected(b);
                });

                const memberCompletedReceiptsMap = new Map<string, string[]>();
                installmentBookings.forEach(b => {
                    if (getBookingDueAmount(b) <= 0) {
                        const u = userByIdMap.get(b.userId);
                        const p10 = normalizePhone10(u?.phone) || normalizePhone10((b as any).phone);
                        const key = p10 ? `ph:${p10}` : `uid:${b.userId}`;
                        const arr = memberCompletedReceiptsMap.get(key) || [];
                        arr.push(b.receiptNo || b.id.slice(-6).toUpperCase());
                        memberCompletedReceiptsMap.set(key, arr);
                    }
                });

                let totalFeePortfolio = 0;
                let totalPaid = 0;
                let totalDue = 0;
                let overdueCount = 0;
                let dueCount = 0;
                let paidCount = 0;

                installmentBookings.forEach(b => {
                    const tot = getBookingTotalFee(b);
                    const pd = getBookingPaidAmount(b);
                    const due = getBookingDueAmount(b);
                    totalFeePortfolio += tot;
                    totalPaid += pd;
                    totalDue += due;
                    if (due > 0) {
                        dueCount++;
                        if (b.nextDueDate && b.nextDueDate < todayStr) {
                            overdueCount++;
                        }
                    } else {
                        paidCount++;
                    }
                });

                const upcomingCount = Math.max(0, dueCount - overdueCount);

                const filteredInstallmentList = installmentBookings.filter(b => {
                    const due = getBookingDueAmount(b);
                    const isOverdue = Boolean(due > 0 && b.nextDueDate && b.nextDueDate < todayStr);

                    if (feeFilterTab === 'PENDING' && due <= 0) return false;
                    if (feeFilterTab === 'OVERDUE' && (!isOverdue || due <= 0)) return false;
                    if (feeFilterTab === 'UPCOMING' && (isOverdue || due <= 0)) return false;
                    if (feeFilterTab === 'PAID' && due > 0) return false;

                    if (feeSearchTerm.trim()) {
                        const term = feeSearchTerm.toLowerCase().trim();
                        const u = userByIdMap.get(b.userId);
                        const s = b.seatId ? seatLookupMap.get(String(b.seatId)) : undefined;
                        const nameMatch = u?.name?.toLowerCase().includes(term);
                        const phoneMatch = u?.phone?.toLowerCase().includes(term);
                        const seatMatch = s?.seatNumber?.toString().toLowerCase().includes(term);
                        const rcptMatch = String(b.receiptNo || '').toLowerCase().includes(term);
                        if (!nameMatch && !phoneMatch && !seatMatch && !rcptMatch) return false;
                    }

                    return true;
                }).sort((a, b) => {
                    const aDue = getBookingDueAmount(a);
                    const bDue = getBookingDueAmount(b);
                    const aOverdue = Boolean(aDue > 0 && a.nextDueDate && a.nextDueDate < todayStr);
                    const bOverdue = Boolean(bDue > 0 && b.nextDueDate && b.nextDueDate < todayStr);
                    if (aOverdue && !bOverdue) return -1;
                    if (!aOverdue && bOverdue) return 1;
                    const aDate = a.nextDueDate || '9999-99-99';
                    const bDate = b.nextDueDate || '9999-99-99';
                    return aDate.localeCompare(bDate);
                });

                const isSearchingFees = feeSearchTerm.trim().length > 0;
                const visibleInstallments = isSearchingFees
                    ? filteredInstallmentList
                    : filteredInstallmentList.slice(0, feeVisibleCount);
                const remainingFeeCount = Math.max(0, filteredInstallmentList.length - visibleInstallments.length);

                const collectedPct = totalFeePortfolio > 0
                    ? Math.min(100, Math.round((totalPaid / totalFeePortfolio) * 100))
                    : 100;
                const feeRingR = 18;
                const feeRingC = 2 * Math.PI * feeRingR;
                const feeRingOffset = feeRingC * (1 - collectedPct / 100);
                const feeAccentHex = isLuxury ? '#f59e0b' : theme === 'ROYAL' ? '#D4AF37' : '#f59e0b';

                const feeCardSurface = isLuxury
                    ? 'bg-[#171310] border-amber-500/30 text-amber-50'
                    : theme === 'ROYAL'
                        ? 'bg-[#071535] border-[#D4AF37]/30 text-white'
                        : isDark
                            ? 'bg-slate-900 border-slate-800 text-white'
                            : 'bg-white border-slate-200 text-slate-900';

                const feeSubSurface = isLuxury
                    ? 'bg-black/35 border-amber-500/20'
                    : theme === 'ROYAL'
                        ? 'bg-[#040e24] border-[#D4AF37]/20'
                        : isDark
                            ? 'bg-slate-950/75 border-slate-800'
                            : 'bg-slate-50 border-slate-200/80';

                return (
                    <Card
                        key="feeInstallments"
                        theme={theme}
                        className={`relative overflow-hidden p-3.5 sm:p-5 rounded-2xl border shadow-sm transition-colors ${feeCardSurface}`}
                    >
                        {/* Clean Mobile-First Header */}
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-current/10">
                            <div className="flex items-center gap-3 min-w-0">
                                <div className="relative w-11 h-11 flex items-center justify-center shrink-0">
                                    <svg viewBox="0 0 44 44" className="w-11 h-11 -rotate-90">
                                        <circle cx="22" cy="22" r={feeRingR} fill="none" stroke={isDark ? 'rgba(245,158,11,0.16)' : 'rgba(245,158,11,0.2)'} strokeWidth="3.5" />
                                        <circle
                                            cx="22"
                                            cy="22"
                                            r={feeRingR}
                                            fill="none"
                                            stroke={collectedPct >= 75 ? '#10b981' : feeAccentHex}
                                            strokeWidth="3.5"
                                            strokeLinecap="round"
                                            strokeDasharray={feeRingC}
                                            strokeDashoffset={feeRingOffset}
                                            className="transition-all duration-500"
                                        />
                                    </svg>
                                    <span className="absolute text-[10px] font-bold font-mono tabular-nums">{collectedPct}%</span>
                                </div>
                                <div className="min-w-0">
                                    <div className="flex items-center gap-2 flex-wrap">
                                        <h3 className="font-display text-sm sm:text-base font-bold tracking-tight truncate">
                                            Fee Installments &amp; Dues
                                        </h3>
                                        {dueCount > 0 && (
                                            <span className="font-mono text-xs font-bold text-rose-600 dark:text-rose-400 tabular-nums">
                                                ₹{totalDue.toLocaleString()} due
                                            </span>
                                        )}
                                    </div>
                                    <p className="text-xs opacity-65 font-mono tabular-nums mt-0.5">
                                        {dueCount} Pending · {overdueCount} Overdue · {paidCount} Paid
                                    </p>
                                </div>
                            </div>

                            <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                    type="button"
                                    onClick={() => setShowFeeReportModal(true)}
                                    className="min-h-[38px] px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-semibold flex items-center gap-1.5 active:scale-95 transition-all cursor-pointer whitespace-nowrap"
                                    title="Print or Export Installment Report"
                                >
                                    <Printer className="w-3.5 h-3.5 shrink-0" />
                                    <span>Report</span>
                                </button>

                                {setActiveTab && (
                                    <button
                                        type="button"
                                        onClick={() => setActiveTab('FEE_INSTALLMENTS')}
                                        className={`min-h-[38px] px-3 py-1.5 rounded-xl border text-xs font-semibold transition-all active:scale-95 cursor-pointer whitespace-nowrap ${
                                            isDark
                                                ? 'bg-amber-500/12 border-amber-500/30 text-amber-300 hover:bg-amber-500/20'
                                                : 'bg-amber-50 border-amber-200 text-amber-800 hover:bg-amber-100'
                                        }`}
                                        title="Open Full Fee Installments Hub"
                                    >
                                        Full Hub
                                    </button>
                                )}

                                <button
                                    type="button"
                                    onClick={() => setMinFeeInstallments(!minFeeInstallments)}
                                    className={`min-h-[38px] min-w-[38px] rounded-xl border flex items-center justify-center transition-colors cursor-pointer ${
                                        isDark
                                            ? 'bg-white/[0.04] border-white/10 text-slate-300 hover:bg-white/10'
                                            : 'bg-slate-100 border-slate-200 text-slate-600 hover:bg-slate-200'
                                    }`}
                                    aria-label={minFeeInstallments ? 'Expand Fee Installments' : 'Collapse Fee Installments'}
                                    title={minFeeInstallments ? 'Expand Widget' : 'Collapse Widget'}
                                >
                                    {minFeeInstallments ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
                                </button>
                            </div>
                        </div>

                        {!minFeeInstallments && (
                            <div className="space-y-3 pt-3">
                                {/* Interactive 3-Column Summary KPI Row */}
                                <div className="grid grid-cols-3 gap-2">
                                    <button
                                        type="button"
                                        onClick={() => setFeeFilterTab('PENDING')}
                                        className={`p-2.5 sm:p-3 rounded-xl border text-left transition-all active:scale-[0.98] cursor-pointer ${
                                            feeFilterTab === 'PENDING'
                                                ? isDark ? 'bg-rose-500/15 border-rose-500/45' : 'bg-rose-50 border-rose-300'
                                                : feeSubSurface
                                        }`}
                                    >
                                        <span className="text-[11px] font-medium opacity-70 block truncate">Total Due</span>
                                        <p className="font-mono text-sm sm:text-base font-bold text-rose-600 dark:text-rose-400 tabular-nums mt-0.5 truncate">
                                            ₹{totalDue.toLocaleString()}
                                        </p>
                                        <span className="text-[10.5px] opacity-60 font-mono tabular-nums block mt-0.5 truncate">
                                            {dueCount} pending
                                        </span>
                                    </button>

                                    <button
                                        type="button"
                                        onClick={() => setFeeFilterTab('PAID')}
                                        className={`p-2.5 sm:p-3 rounded-xl border text-left transition-all active:scale-[0.98] cursor-pointer ${
                                            feeFilterTab === 'PAID'
                                                ? isDark ? 'bg-emerald-500/15 border-emerald-500/45' : 'bg-emerald-50 border-emerald-300'
                                                : feeSubSurface
                                        }`}
                                    >
                                        <span className="text-[11px] font-medium opacity-70 block truncate">Collected</span>
                                        <p className="font-mono text-sm sm:text-base font-bold text-emerald-600 dark:text-emerald-400 tabular-nums mt-0.5 truncate">
                                            ₹{totalPaid.toLocaleString()}
                                        </p>
                                        <span className="text-[10.5px] opacity-60 font-mono tabular-nums block mt-0.5 truncate">
                                            {collectedPct}% recovered
                                        </span>
                                    </button>

                                    <button
                                        type="button"
                                        onClick={() => setFeeFilterTab('OVERDUE')}
                                        className={`p-2.5 sm:p-3 rounded-xl border text-left transition-all active:scale-[0.98] cursor-pointer ${
                                            feeFilterTab === 'OVERDUE'
                                                ? isDark ? 'bg-amber-500/15 border-amber-500/45' : 'bg-amber-50 border-amber-300'
                                                : feeSubSurface
                                        }`}
                                    >
                                        <span className="text-[11px] font-medium opacity-70 block truncate">Overdue</span>
                                        <p className="font-mono text-sm sm:text-base font-bold text-amber-600 dark:text-amber-400 tabular-nums mt-0.5">
                                            {overdueCount}
                                        </p>
                                        <span className="text-[10.5px] opacity-60 block mt-0.5 truncate">
                                            Urgent follow-up
                                        </span>
                                    </button>
                                </div>

                                {/* Mobile-Friendly Search & Filter Strip */}
                                <div className="space-y-2">
                                    <div className="relative">
                                        <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 opacity-45" />
                                        <input
                                            type="text"
                                            value={feeSearchTerm}
                                            onChange={e => setFeeSearchTerm(e.target.value)}
                                            placeholder="Search student, phone, seat, or receipt #..."
                                            className={`w-full min-h-[42px] pl-9 pr-9 py-2 rounded-xl border text-xs sm:text-sm font-medium outline-none transition-colors ${
                                                isDark
                                                    ? 'bg-slate-950/80 border-white/10 text-white placeholder:text-slate-400 focus:border-amber-400'
                                                    : 'bg-slate-50 border-slate-200 text-slate-900 placeholder:text-slate-400 focus:border-amber-500 focus:bg-white'
                                            }`}
                                        />
                                        {feeSearchTerm && (
                                            <button
                                                type="button"
                                                onClick={() => setFeeSearchTerm('')}
                                                aria-label="Clear fee search"
                                                className="absolute right-2.5 top-1/2 -translate-y-1/2 opacity-60 hover:opacity-100 p-1 cursor-pointer"
                                            >
                                                <X className="w-4 h-4" />
                                            </button>
                                        )}
                                    </div>

                                    <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                                        {([
                                            { id: 'PENDING', label: 'Pending', count: dueCount, activeCls: 'bg-rose-600 text-white border-rose-500' },
                                            { id: 'OVERDUE', label: 'Overdue', count: overdueCount, activeCls: 'bg-amber-500 text-slate-950 border-amber-500' },
                                            { id: 'UPCOMING', label: 'Upcoming', count: upcomingCount, activeCls: 'bg-blue-600 text-white border-blue-500' },
                                            { id: 'PAID', label: 'Paid', count: paidCount, activeCls: 'bg-emerald-600 text-white border-emerald-500' },
                                            { id: 'ALL', label: 'All', count: installmentBookings.length, activeCls: isDark ? 'bg-white text-slate-950 border-white' : 'bg-slate-900 text-white border-slate-900' }
                                        ] as const).map(tab => {
                                            const active = feeFilterTab === tab.id;
                                            return (
                                                <button
                                                    key={tab.id}
                                                    type="button"
                                                    onClick={() => setFeeFilterTab(tab.id)}
                                                    className={`min-h-[36px] px-3 py-1.5 rounded-xl border text-xs font-semibold transition-all cursor-pointer whitespace-nowrap shrink-0 flex items-center gap-1.5 ${
                                                        active
                                                            ? tab.activeCls
                                                            : isDark
                                                                ? 'bg-slate-950/70 border-slate-800 text-slate-300 hover:border-slate-700'
                                                                : 'bg-slate-100 border-slate-200 text-slate-600 hover:text-slate-900'
                                                    }`}
                                                >
                                                    <span>{tab.label}</span>
                                                    <span className={`font-mono text-[11px] tabular-nums ${active ? 'opacity-90' : 'opacity-60'}`}>
                                                        {tab.count}
                                                    </span>
                                                </button>
                                            );
                                        })}
                                    </div>
                                </div>

                                {/* Mobile-First Installments List */}
                                {filteredInstallmentList.length === 0 ? (
                                    <div className={`p-6 rounded-2xl border text-center space-y-2 ${feeSubSurface}`}>
                                        <CheckCircle2 className="w-7 h-7 text-emerald-500 mx-auto" />
                                        <p className="text-sm font-semibold">
                                            {feeSearchTerm ? 'खोज परिणाम में कोई किश्त नहीं मिली' : 'इस फ़िल्टर में कोई बकाया किश्त नहीं है'}
                                        </p>
                                        {(feeSearchTerm || feeFilterTab !== 'PENDING') && (
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setFeeSearchTerm('');
                                                    setFeeFilterTab('PENDING');
                                                }}
                                                className="min-h-[38px] px-4 py-1.5 rounded-xl text-xs font-semibold bg-amber-500 text-slate-950 hover:bg-amber-400 transition-colors cursor-pointer"
                                            >
                                                Reset Filter
                                            </button>
                                        )}
                                    </div>
                                ) : (
                                    <div className="space-y-2.5">
                                        {visibleInstallments.map(b => {
                                            const u = userByIdMap.get(b.userId);
                                            const s = b.seatId ? seatLookupMap.get(String(b.seatId)) : undefined;
                                            const tot = getBookingTotalFee(b);
                                            const pd = getBookingPaidAmount(b);
                                            const due = getBookingDueAmount(b);
                                            const isOverdue = Boolean(due > 0 && b.nextDueDate && b.nextDueDate < todayStr);
                                            const isFullyPaid = due <= 0;
                                            const studentPaidPct = tot > 0 ? Math.min(100, Math.round((pd / tot) * 100)) : 100;
                                            const instList = getBookingInstallmentsList(b);
                                            const p10 = normalizePhone10(u?.phone) || normalizePhone10((b as any).phone);
                                            const mKey = p10 ? `ph:${p10}` : `uid:${b.userId}`;
                                            const completedOtherReceipts = (memberCompletedReceiptsMap.get(mKey) || []).filter(r => r !== (b.receiptNo || b.id.slice(-6).toUpperCase()));
                                            const hasPriorCompletedNewPlan = !isFullyPaid && completedOtherReceipts.length > 0;
                                            const rawPhoto = u?.photoUrl || '';
                                            const directPhoto = rawPhoto ? convertGoogleDriveUrlToDirect(rawPhoto) : '';

                                            return (
                                                <div
                                                    key={b.id}
                                                    className={`p-3 sm:p-3.5 rounded-2xl border space-y-2.5 transition-colors ${
                                                        isLuxury
                                                            ? 'bg-[#1f1914] border-amber-500/25 hover:border-amber-500/50'
                                                            : theme === 'ROYAL'
                                                                ? 'bg-[#0a1b42] border-[#D4AF37]/25 hover:border-[#D4AF37]/50'
                                                                : isDark
                                                                    ? 'bg-slate-950/85 border-slate-800 hover:border-slate-700'
                                                                    : 'bg-white border-slate-200 hover:border-slate-300 shadow-[0_1px_3px_rgba(15,23,42,0.03)]'
                                                    }`}
                                                >
                                                    {/* Top Info Row */}
                                                    <div className="flex items-start gap-3">
                                                        <button
                                                            type="button"
                                                            onClick={() => {
                                                                openStudentPhotoLightbox({
                                                                    photoUrl: rawPhoto,
                                                                    studentName: u?.name,
                                                                    studentPhone: u?.phone,
                                                                    seatNumber: s?.seatNumber,
                                                                    cabinId: s?.cabinId,
                                                                    status: isFullyPaid ? 'PAID' : (isOverdue ? 'OVERDUE' : 'DUE'),
                                                                    planType: b.bookingType || 'Installment Plan',
                                                                    membershipType: b.bookingType || 'Standard Plan',
                                                                    startDate: b.startDate,
                                                                    entryDate: b.timestamp || b.startDate || u?.joinedDate,
                                                                    expiryDate: b.endDate,
                                                                    durationMonths: b.durationMonths,
                                                                    paidAmount: pd,
                                                                    totalAmount: tot,
                                                                    dueAmount: due,
                                                                    receiptNo: b.receiptNo || b.id,
                                                                    approvedBy: b.approvedBy || (b as any).recordedByName,
                                                                    receiptBookName: b.receiptBookName,
                                                                    drivePhotoId: u?.drivePhotoId,
                                                                    drivePhotoUrl: u?.drivePhotoUrl,
                                                                    user: u || null,
                                                                    booking: b,
                                                                    seat: s || null
                                                                });
                                                            }}
                                                            className="shrink-0 rounded-xl overflow-hidden cursor-pointer focus:outline-none"
                                                            title="View Member Photo & Details"
                                                        >
                                                            {directPhoto ? (
                                                                <div className="w-12 h-14 rounded-xl overflow-hidden border border-current/15 bg-slate-900">
                                                                    <img
                                                                        src={directPhoto}
                                                                        alt={u?.name || 'Member'}
                                                                        referrerPolicy="no-referrer"
                                                                        className="w-full h-full object-cover select-none"
                                                                        loading="lazy"
                                                                    />
                                                                </div>
                                                            ) : (
                                                                <div className={`w-12 h-14 rounded-xl flex items-center justify-center font-bold text-sm text-white ${
                                                                    isFullyPaid ? 'bg-emerald-600' : isOverdue ? 'bg-rose-600' : 'bg-amber-600'
                                                                }`}>
                                                                    {(u?.name || 'M').charAt(0).toUpperCase()}
                                                                </div>
                                                            )}
                                                        </button>

                                                        <div className="min-w-0 flex-1 space-y-1.5">
                                                            <div className="flex items-start justify-between gap-2">
                                                                <div className="min-w-0">
                                                                    <p className="text-sm font-bold leading-snug truncate">
                                                                        {u?.name || 'Member'}
                                                                    </p>
                                                                    <p className="text-xs opacity-65 font-mono tabular-nums truncate mt-0.5">
                                                                        {s ? `Seat #${formatCleanSeatNumber(s.seatNumber, seats)}` : 'No Seat'}
                                                                        {u?.phone ? ` · ${u.phone}` : ''}
                                                                        {b.receiptNo ? ` · #${b.receiptNo}` : ''}
                                                                    </p>
                                                                    {hasPriorCompletedNewPlan && (
                                                                        <p className="text-[11px] font-medium text-cyan-600 dark:text-cyan-400 mt-0.5">
                                                                            Prev #{completedOtherReceipts[0]} paid · New installment
                                                                        </p>
                                                                    )}
                                                                </div>

                                                                <div className="text-right shrink-0">
                                                                    {isFullyPaid ? (
                                                                        <span className="font-mono text-sm font-bold text-emerald-600 dark:text-emerald-400 tabular-nums block">
                                                                            Paid
                                                                        </span>
                                                                    ) : (
                                                                        <span className="font-mono text-sm font-bold text-rose-600 dark:text-rose-400 tabular-nums block">
                                                                            ₹{due.toLocaleString()}
                                                                        </span>
                                                                    )}
                                                                    <span className={`text-[11px] font-semibold block mt-0.5 ${
                                                                        isFullyPaid
                                                                            ? 'text-emerald-600 dark:text-emerald-400'
                                                                            : isOverdue
                                                                                ? 'text-rose-500'
                                                                                : 'text-amber-600 dark:text-amber-400'
                                                                    }`}>
                                                                        {isFullyPaid ? 'Cleared' : isOverdue ? 'Overdue' : (b.nextDueDate || 'Due soon')}
                                                                    </span>
                                                                </div>
                                                            </div>

                                                            {/* Clean Fee Progress Bar */}
                                                            <div className="space-y-1">
                                                                <div className="flex items-center justify-between text-[11px] font-mono tabular-nums opacity-75">
                                                                    <span>
                                                                        Paid <strong className="text-emerald-600 dark:text-emerald-400">₹{pd.toLocaleString()}</strong> / ₹{tot.toLocaleString()}
                                                                    </span>
                                                                    <span className="font-semibold">{studentPaidPct}%</span>
                                                                </div>
                                                                <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                                                                    <div
                                                                        className={`h-full rounded-full transition-all duration-300 ${
                                                                            isFullyPaid
                                                                                ? 'bg-emerald-500'
                                                                                : isOverdue
                                                                                    ? 'bg-rose-500'
                                                                                    : 'bg-amber-500'
                                                                        }`}
                                                                        style={{ width: `${studentPaidPct}%` }}
                                                                    />
                                                                </div>
                                                            </div>
                                                        </div>
                                                    </div>

                                                    {/* Mobile-First Touch Action Row (40px+ targets) */}
                                                    <div className="grid grid-cols-2 sm:flex sm:items-center gap-1.5 pt-2.5 border-t border-current/10">
                                                        {isFullyPaid ? (
                                                            <>
                                                                <button
                                                                    type="button"
                                                                    onClick={() => setViewingInstallmentReceiptBooking(b)}
                                                                    className="col-span-2 sm:flex-1 min-h-[40px] px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold flex items-center justify-center gap-1.5 active:scale-[0.98] transition-all cursor-pointer"
                                                                >
                                                                    <Eye className="w-3.5 h-3.5 shrink-0" />
                                                                    <span>View History ({instList.length})</span>
                                                                </button>
                                                                {u?.phone && (
                                                                    <a
                                                                        href={`tel:${u.phone}`}
                                                                        className="col-span-2 sm:col-span-1 min-h-[40px] px-3 rounded-xl bg-sky-600/12 hover:bg-sky-600 text-sky-600 dark:text-sky-400 hover:text-white border border-sky-500/25 text-xs font-semibold flex items-center justify-center gap-1.5 active:scale-[0.98] transition-all cursor-pointer"
                                                                    >
                                                                        <Phone className="w-3.5 h-3.5 shrink-0" />
                                                                        <span>Call</span>
                                                                    </a>
                                                                )}
                                                            </>
                                                        ) : (
                                                            <>
                                                                <button
                                                                    type="button"
                                                                    onClick={() => handleOpenPay(b)}
                                                                    className="col-span-2 sm:col-span-1 sm:flex-1 min-h-[40px] px-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold flex items-center justify-center gap-1.5 active:scale-[0.98] transition-all cursor-pointer"
                                                                    title="Collect Installment Payment"
                                                                >
                                                                    <Coins className="w-3.5 h-3.5 shrink-0" />
                                                                    <span>Collect · किश्त भरें</span>
                                                                </button>

                                                                {u?.phone && (
                                                                    <a
                                                                        href={`tel:${u.phone}`}
                                                                        className="min-h-[40px] px-3 rounded-xl bg-sky-600/12 hover:bg-sky-600 text-sky-600 dark:text-sky-400 hover:text-white border border-sky-500/25 text-xs font-semibold flex items-center justify-center gap-1.5 active:scale-[0.98] transition-all cursor-pointer"
                                                                        title="Call Member"
                                                                    >
                                                                        <Phone className="w-3.5 h-3.5 shrink-0" />
                                                                        <span>Call</span>
                                                                    </a>
                                                                )}

                                                                {u?.phone && (
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => {
                                                                            const cleanPhone = (u.phone || '').replace(/\D/g, '').slice(-10);
                                                                            const msg = encodeURIComponent(
                                                                                `*Super 100 Smart Library - किश्त रिमाइंडर*\n` +
                                                                                `नमस्ते *${u.name || 'सदस्य'}*,\n` +
                                                                                `आपकी फीस की बकाया किश्त *₹${due.toLocaleString()}* देय है।\n` +
                                                                                `• कुल फीस: ₹${tot.toLocaleString()}\n` +
                                                                                `• जमा राशि: ₹${pd.toLocaleString()}\n` +
                                                                                `• शेष बकाया: *₹${due.toLocaleString()}*\n` +
                                                                                `${b.nextDueDate ? `• देय तिथि: ${b.nextDueDate}\n` : ''}\n` +
                                                                                `कृपया समय पर अपनी किश्त जमा करें। धन्यवाद!`
                                                                            );
                                                                            window.open(`https://wa.me/91${cleanPhone}?text=${msg}`, '_blank');
                                                                        }}
                                                                        className="min-h-[40px] px-3 rounded-xl bg-emerald-600/12 hover:bg-emerald-600 text-emerald-600 dark:text-emerald-400 hover:text-white border border-emerald-500/25 text-xs font-semibold flex items-center justify-center gap-1.5 active:scale-[0.98] transition-all cursor-pointer"
                                                                        title="Send WhatsApp Due Reminder"
                                                                    >
                                                                        <MessageCircle className="w-3.5 h-3.5 shrink-0" />
                                                                        <span>WhatsApp</span>
                                                                    </button>
                                                                )}

                                                                <button
                                                                    type="button"
                                                                    onClick={() => setViewingInstallmentReceiptBooking(b)}
                                                                    className={`col-span-2 sm:col-span-1 min-h-[40px] px-3 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 active:scale-[0.98] transition-all cursor-pointer ${
                                                                        isDark
                                                                            ? 'bg-white/[0.05] border-white/10 text-slate-200 hover:bg-white/10'
                                                                            : 'bg-slate-100 border-slate-200 text-slate-700 hover:bg-slate-200'
                                                                    }`}
                                                                    title="View Installment History & Details"
                                                                >
                                                                    <Eye className="w-3.5 h-3.5 shrink-0" />
                                                                    <span>History ({instList.length})</span>
                                                                </button>
                                                            </>
                                                        )}
                                                    </div>
                                                </div>
                                            );
                                        })}

                                        {/* 10-Item Incremental Load More Bar */}
                                        {remainingFeeCount > 0 && (
                                            <button
                                                type="button"
                                                onClick={() => setFeeVisibleCount(c => c + 10)}
                                                className={`w-full min-h-[44px] rounded-xl border text-xs font-semibold flex items-center justify-center gap-2 transition-all active:scale-[0.99] cursor-pointer ${
                                                    isDark
                                                        ? 'bg-white/[0.04] hover:bg-white/[0.08] border-white/15 text-slate-200'
                                                        : 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-800'
                                                }`}
                                            >
                                                <span>Load Next {Math.min(10, remainingFeeCount)} Installments</span>
                                                <span className="font-mono text-[11px] opacity-65 tabular-nums">
                                                    ({visibleInstallments.length} / {filteredInstallmentList.length})
                                                </span>
                                            </button>
                                        )}

                                        {/* Clean Footer Summary */}
                                        <div className="flex items-center justify-between text-xs opacity-70 font-mono tabular-nums px-1 pt-1">
                                            <span>Showing {visibleInstallments.length} / {filteredInstallmentList.length}</span>
                                            <span className="font-bold text-rose-600 dark:text-rose-400">
                                                Due ₹{totalDue.toLocaleString()}
                                            </span>
                                        </div>
                                    </div>
                                )}
                            </div>
                        )}
                    </Card>
                );
            }

            default:
                return null;
        }
    };

    return (
        <div className="space-y-4">
            {/* Toast Notification */}
            {toastMessage && (
                <div className={`fixed top-5 right-5 z-[150] px-4 py-3 rounded-xl shadow-2xl flex items-center gap-3 border ${
                    toastMessage.type === 'SUCCESS' ? 'bg-emerald-600 text-white border-emerald-500' : 'bg-rose-600 text-white border-rose-500'
                }`}>
                    {toastMessage.type === 'SUCCESS' ? <CheckCircle2 className="w-5 h-5 shrink-0" /> : <AlertCircle className="w-5 h-5 shrink-0" />}
                    <span className="text-xs font-bold">{toastMessage.text}</span>
                    <button onClick={() => setToastMessage(null)} className="ml-2 hover:opacity-75">
                        <X className="w-4 h-4" />
                    </button>
                </div>
            )}

            {/* Dashboard Widgets wrapped in MechaWidgetChassis mechanical transformation armor */}
            {effectiveWidgetOrder.map((key, idx) => {
                const node = renderWidget(key);
                if (!node) return null;

                const widgetChassisMeta: Record<string, { accent: MechaAccent; isMinimized: boolean }> = {
                    keyMetrics: { accent: 'cyan', isMinimized: minKeyMetrics },
                    cabinMap: { accent: 'teal', isMinimized: minCabinMap },
                    wifiStatus: { accent: 'teal', isMinimized: minWifiStatus },
                    broadcastAlerts: { accent: 'indigo', isMinimized: false },
                    quickActions: { accent: 'amber', isMinimized: minQuickActions },
                    revenuePortfolio: { accent: 'emerald', isMinimized: minRevenuePortfolio },
                    todayLedger: { accent: 'emerald', isMinimized: minTodayLedger },
                    extensionQueue: { accent: 'indigo', isMinimized: minExtensionQueue },
                    expiredRegistry: { accent: 'rose', isMinimized: minExpiredRegistry },
                    activeNodes: { accent: 'cyan', isMinimized: minActiveNodes },
                    feeInstallments: { accent: 'amber', isMinimized: minFeeInstallments }
                };

                const meta = widgetChassisMeta[key] || { accent: 'cyan' as MechaAccent, isMinimized: false };

                return (
                    <MechaWidgetChassis
                        key={key}
                        theme={theme}
                        accent={meta.accent}
                        isMinimized={meta.isMinimized}
                        assemblyIndex={idx + 1}
                        assemblyKey={props.assemblyKey ?? 0}
                    >
                        {node}
                    </MechaWidgetChassis>
                );
            })}

            {/* Fee Installment Full Report Modal (Root Level) */}
            {showFeeReportModal && (
                <FeeInstallmentReportModal
                    isOpen={showFeeReportModal}
                    onClose={() => setShowFeeReportModal(false)}
                    bookings={effectiveBookings}
                    users={effectiveUsers}
                    seats={seats}
                    theme={theme}
                />
            )}

            {/* Receipt All Installments Detail Modal (When viewing completed/full installments from Admin Dashboard) */}
            {viewingInstallmentReceiptBooking && (() => {
                const vBooking = viewingInstallmentReceiptBooking;
                const vUser = userByIdMap.get(vBooking.userId);
                const vSeat = vBooking.seatId ? seatLookupMap.get(String(vBooking.seatId)) : undefined;
                const vTot = getBookingTotalFee(vBooking);
                const vPaid = getBookingPaidAmount(vBooking);
                const vDue = getBookingDueAmount(vBooking);
                const vInsts = getBookingInstallmentsList(vBooking);
                const modalCardBg = isLuxury
                    ? 'bg-neutral-900 border-amber-500/30 text-white'
                    : isRoyal
                        ? 'bg-[#051129] border-[#D4AF37]/40 text-[#F5F5DC]'
                        : isDark
                            ? 'bg-zinc-900 border-zinc-700 text-white'
                            : 'bg-white border-slate-200 text-slate-900';

                return (
                    <div className="fixed inset-0 z-[125] bg-black/80 flex items-center justify-center p-3 sm:p-4 animate-in fade-in duration-200 overflow-y-auto">
                        <div className={`w-full max-w-lg rounded-2xl border ${modalCardBg} shadow-2xl overflow-hidden my-auto max-h-[88vh] flex flex-col`}>
                            <div className="p-4 border-b border-white/10 flex items-center justify-between bg-emerald-500/10 shrink-0">
                                <div className="flex items-center gap-2.5 min-w-0">
                                    <div className="p-2 rounded-xl bg-emerald-600 text-white shrink-0">
                                        <CheckCircle2 className="w-5 h-5" />
                                    </div>
                                    <div className="min-w-0">
                                        <h3 className="text-sm sm:text-base font-black truncate">
                                            रसीद की सभी किश्तों का विवरण (Installments Detail)
                                        </h3>
                                        <p className="text-[10.5px] font-mono text-slate-400 truncate">
                                            {vUser?.name || 'Member'} • रसीद #{vBooking.receiptNo || vBooking.id.slice(-6).toUpperCase()}
                                        </p>
                                    </div>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => setViewingInstallmentReceiptBooking(null)}
                                    className="p-2 rounded-lg hover:bg-black/10 dark:hover:bg-white/10 text-slate-400 cursor-pointer shrink-0"
                                >
                                    <X className="w-5 h-5" />
                                </button>
                            </div>

                            <div className="p-4 space-y-3 overflow-y-auto custom-scrollbar flex-1">
                                <div className={`p-3 rounded-xl border ${isDark ? 'bg-black/30 border-white/10' : 'bg-slate-50 border-slate-200'} space-y-2`}>
                                    <div className="flex items-center justify-between gap-2 flex-wrap text-xs">
                                        <span className="font-bold">📞 {vUser?.phone || 'N/A'}</span>
                                        {vSeat && (
                                            <span className="px-2 py-0.5 rounded bg-amber-500/15 text-amber-500 font-black">
                                                🪑 Seat #{formatCleanSeatNumber(vSeat.seatNumber, seats)}
                                            </span>
                                        )}
                                        <span className="text-[10.5px] font-mono text-slate-400">
                                            {toISTDateStr(vBooking.startDate)} → {toISTDateStr(vBooking.endDate)}
                                        </span>
                                    </div>
                                    <div className="grid grid-cols-3 gap-2 pt-2 border-t border-white/10 text-center tabular-nums">
                                        <div>
                                            <span className="text-[9px] text-slate-400 block uppercase font-bold">कुल फीस</span>
                                            <span className="text-sm font-black">₹{vTot.toLocaleString()}</span>
                                        </div>
                                        <div>
                                            <span className="text-[9px] text-emerald-500 block uppercase font-bold">कुल जमा</span>
                                            <span className="text-sm font-black text-emerald-500">₹{vPaid.toLocaleString()}</span>
                                        </div>
                                        <div>
                                            <span className="text-[9px] text-rose-400 block uppercase font-bold">शेष बकाया</span>
                                            <span className={`text-sm font-black ${vDue > 0 ? 'text-rose-500' : 'text-emerald-500'}`}>
                                                ₹{vDue.toLocaleString()}
                                            </span>
                                        </div>
                                    </div>
                                </div>

                                <div className="space-y-2">
                                    <h4 className="text-[11px] font-black uppercase tracking-wider text-amber-500">
                                        जमा किश्तों की सूची ({vInsts.length} Installments)
                                    </h4>
                                    {vInsts.length === 0 ? (
                                        <div className="p-4 rounded-xl border border-dashed border-white/15 text-center text-xs text-slate-400">
                                            मुख्य रसीद #{vBooking.receiptNo || vBooking.id.slice(-6)} में एकमुश्त ₹{vPaid.toLocaleString()} जमा है।
                                        </div>
                                    ) : (
                                        vInsts.map((inst, idx) => {
                                            const iAmt = Number(inst.paidAmount || inst.amount || 0);
                                            const cAmt = Number(inst.cashAmount || 0);
                                            const oAmt = Number(inst.onlineAmount || 0);
                                            return (
                                                <div
                                                    key={inst.id || idx}
                                                    className={`p-3 rounded-xl border flex flex-col gap-1.5 ${
                                                        isDark ? 'bg-black/35 border-white/10' : 'bg-white border-slate-200'
                                                    }`}
                                                >
                                                    <div className="flex items-center justify-between gap-2">
                                                        <div className="flex items-center gap-2">
                                                            <span className="px-2 py-0.5 rounded-md bg-amber-500 text-slate-950 font-black text-[10px]">
                                                                किश्त #{inst.installmentNumber || idx + 1}
                                                            </span>
                                                            <span className="text-sm font-black text-emerald-500 tabular-nums">
                                                                ₹{iAmt.toLocaleString()}
                                                            </span>
                                                            <span className="px-1.5 py-0.5 rounded text-[9px] font-black bg-indigo-500/15 text-indigo-400 border border-indigo-500/25">
                                                                {inst.paymentMode || 'CASH'}
                                                            </span>
                                                        </div>
                                                        <span className="text-[10.5px] font-mono text-slate-400">
                                                            📅 {inst.paidDate || inst.date || toISTDateStr(vBooking.startDate) || '-'}
                                                        </span>
                                                    </div>
                                                    <div className="flex items-center justify-between gap-2 text-[10px] text-slate-400 flex-wrap">
                                                        <span>
                                                            🧾 सब-रसीद: <strong className="font-mono text-amber-400">#{inst.receiptNo || vBooking.receiptNo || '-'}</strong>
                                                            {inst.paymentMode === 'SPLIT' ? ` • Cash ₹${cAmt} + UPI ₹${oAmt}` : ''}
                                                        </span>
                                                        {inst.recordedByName && <span>👤 द्वारा: {inst.recordedByName}</span>}
                                                    </div>
                                                    {inst.notes && (
                                                        <p className="text-[10px] italic text-slate-400">📝 {inst.notes}</p>
                                                    )}
                                                </div>
                                            );
                                        })
                                    )}
                                </div>
                            </div>

                            <div className={`p-3.5 border-t border-white/10 flex gap-2 shrink-0 ${isDark ? 'bg-black/40' : 'bg-slate-50'}`}>
                                <button
                                    type="button"
                                    onClick={() => {
                                        const bRef = vBooking;
                                        setViewingInstallmentReceiptBooking(null);
                                        handleOpenReceiptForMember(vUser, bRef, vSeat?.seatNumber);
                                    }}
                                    className="flex-1 py-2.5 px-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer"
                                >
                                    <Printer className="w-4 h-4" />
                                    <span>मुख्य रसीद देखें / प्रिंट करें</span>
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setViewingInstallmentReceiptBooking(null)}
                                    className="px-4 py-2.5 rounded-xl border border-white/15 text-xs font-bold cursor-pointer"
                                >
                                    बंद करें
                                </button>
                            </div>
                        </div>
                    </div>
                );
            })()}

            {/* Direct Dashboard Fee Installment Deposit Modal (Root Level - Never navigates away) */}
            {payingBooking && (() => {
                const pUser = effectiveUsers.find(u => u.id === payingBooking.userId);
                const pSeat = seats.find(s => s.id === payingBooking.seatId || s.seatNumber === payingBooking.seatId);
                const tot = getBookingTotalFee(payingBooking);
                const pd = getBookingPaidAmount(payingBooking);
                const currentDue = getBookingDueAmount(payingBooking);
                const remainingAfterThis = Math.max(0, currentDue - payAmount);
                const validQuickAmounts = [500, 1000, 2000].filter(amt => amt < currentDue);
                const halfAmt = currentDue >= 400 ? Math.round(currentDue / 2) : 0;

                const modalCardBg = isLuxury
                    ? 'bg-neutral-900 border-amber-500/30 text-white shadow-2xl'
                    : isRoyal
                        ? 'bg-[#051129] border-[#D4AF37]/40 text-[#F5F5DC] shadow-2xl'
                        : isDark
                            ? 'bg-zinc-900 border-zinc-700 text-white shadow-2xl'
                            : 'bg-white border-slate-200 text-slate-900 shadow-2xl';

                const modalInputBg = isLuxury
                    ? 'bg-neutral-800 border-neutral-700 text-white focus:border-amber-500'
                    : isRoyal
                        ? 'bg-[#0a1b3d] border-[#1e335e] text-white focus:border-[#D4AF37]'
                        : isDark
                            ? 'bg-zinc-800 border-zinc-700 text-white focus:border-amber-500'
                            : 'bg-slate-50 border-slate-300 text-slate-900 focus:border-amber-500';

                return (
                    <div className="fixed inset-0 z-[120] bg-black/80 flex items-center justify-center p-3 sm:p-4 animate-in fade-in duration-200 overflow-y-auto">
                        <div className={`w-full max-w-lg rounded-2xl border ${modalCardBg} overflow-hidden my-auto shadow-2xl`}>
                            {/* Modal Header */}
                            <div className="p-4 border-b border-white/10 flex items-center justify-between bg-amber-500/10">
                                <div className="flex items-center gap-2.5">
                                    <div className="p-2 rounded-xl bg-amber-500 text-slate-950">
                                        <Coins className="w-5 h-5" />
                                    </div>
                                    <div>
                                        <h3 className="text-sm sm:text-base font-black text-amber-500">
                                            किश्त जमा प्रपत्र (Fee Installment Deposit)
                                        </h3>
                                        <p className="text-[10px] font-bold text-slate-500 dark:text-slate-400">
                                            सदस्य: {pUser?.name || 'सदस्य'} • रसीद: #{payingBooking.receiptNo || payingBooking.id.slice(-6).toUpperCase()}
                                        </p>
                                    </div>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => setPayingBooking(null)}
                                    className="p-1.5 rounded-lg hover:bg-black/10 dark:hover:bg-white/10 text-slate-400 hover:text-slate-800 dark:hover:text-white transition-colors cursor-pointer"
                                >
                                    <X className="w-5 h-5" />
                                </button>
                            </div>

                            {/* Modal Body */}
                            <div className="p-4 sm:p-5 space-y-4 max-h-[75vh] overflow-y-auto custom-scrollbar">
                                {/* Member Summary Card */}
                                <div className={`p-3 rounded-xl border ${isDark ? 'bg-black/30 border-white/10' : 'bg-slate-50 border-slate-200'} space-y-2`}>
                                    <div className="flex items-center justify-between gap-2">
                                        <div className="min-w-0">
                                            <p className="text-xs font-black truncate text-slate-900 dark:text-white">
                                                {pUser?.name || 'सदस्य'}
                                            </p>
                                            <p className="text-[10px] font-bold text-slate-500 dark:text-slate-400">
                                                📞 {pUser?.phone || 'फ़ोन नंबर उपलब्ध नहीं'}
                                            </p>
                                        </div>
                                        {pSeat && (
                                            <span className="px-2 py-0.5 rounded-lg bg-amber-500/20 text-amber-600 dark:text-amber-400 border border-amber-500/30 text-[10px] font-black shrink-0">
                                                🪑 #{formatCleanSeatNumber(pSeat.seatNumber, seats)}
                                            </span>
                                        )}
                                    </div>

                                    <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-200 dark:border-white/5 text-center">
                                        <div>
                                            <span className="text-[8.5px] font-bold text-slate-500 dark:text-slate-400 uppercase block">कुल फीस</span>
                                            <span className="text-xs font-black text-slate-800 dark:text-slate-200">₹{tot.toLocaleString()}</span>
                                        </div>
                                        <div>
                                            <span className="text-[8.5px] font-bold text-slate-500 dark:text-slate-400 uppercase block">अब तक जमा</span>
                                            <span className="text-xs font-black text-emerald-600 dark:text-emerald-400">₹{pd.toLocaleString()}</span>
                                        </div>
                                        <div>
                                            <span className="text-[8.5px] font-bold text-slate-500 dark:text-slate-400 uppercase block">वर्तमान बकाया</span>
                                            <span className="text-xs font-black text-rose-600 dark:text-rose-400">₹{currentDue.toLocaleString()}</span>
                                        </div>
                                    </div>
                                </div>

                                {/* Amount Input (Strictly capped to currentDue) */}
                                <div className="space-y-1.5">
                                    <div className="flex items-center justify-between gap-2">
                                        <label className="text-[10px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 block">
                                            जमा करने वाली किश्त राशि (Max ₹{currentDue.toLocaleString()}) *
                                        </label>
                                        <span className="text-[10px] font-black text-rose-500 tabular-nums">
                                            अधिकतम: ₹{currentDue.toLocaleString()}
                                        </span>
                                    </div>
                                    <div className="relative">
                                        <span className="absolute left-3 top-1/2 -translate-y-1/2 font-black text-amber-500 text-sm">₹</span>
                                        <input
                                            type="number"
                                            min={1}
                                            max={currentDue}
                                            value={payAmount || ''}
                                            onChange={e => {
                                                const rawVal = Math.max(0, Number(e.target.value));
                                                const val = currentDue > 0 ? Math.min(currentDue, rawVal) : 0;
                                                setPayAmount(val);
                                                if (payMode === 'CASH') {
                                                    setCashPortion(val);
                                                    setOnlinePortion(0);
                                                } else if (payMode === 'ONLINE') {
                                                    setOnlinePortion(val);
                                                    setCashPortion(0);
                                                } else {
                                                    const half = Math.round(val / 2);
                                                    setCashPortion(half);
                                                    setOnlinePortion(val - half);
                                                }
                                            }}
                                            className={`w-full pl-8 pr-3 py-2.5 rounded-xl text-sm font-black outline-none border ${modalInputBg}`}
                                            placeholder="राशि दर्ज करें"
                                        />
                                    </div>

                                    {/* Quick Amount Chips (Strictly <= currentDue) */}
                                    <div className="flex items-center gap-1.5 flex-wrap pt-1">
                                        <span className="text-[8.5px] font-bold text-slate-400">त्वरित:</span>
                                        {currentDue > 0 && (
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setPayAmount(currentDue);
                                                    if (payMode === 'CASH') {
                                                        setCashPortion(currentDue);
                                                        setOnlinePortion(0);
                                                    } else if (payMode === 'ONLINE') {
                                                        setOnlinePortion(currentDue);
                                                        setCashPortion(0);
                                                    } else {
                                                        const half = Math.round(currentDue / 2);
                                                        setCashPortion(half);
                                                        setOnlinePortion(currentDue - half);
                                                    }
                                                }}
                                                className="px-2 py-0.5 rounded-lg text-[9px] font-black bg-rose-500/15 hover:bg-rose-500/25 text-rose-600 dark:text-rose-400 border border-rose-500/30 cursor-pointer"
                                            >
                                                पूरा बकाया (₹{currentDue.toLocaleString()})
                                            </button>
                                        )}
                                        {halfAmt > 0 && halfAmt < currentDue && (
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setPayAmount(halfAmt);
                                                    if (payMode === 'CASH') {
                                                        setCashPortion(halfAmt);
                                                        setOnlinePortion(0);
                                                    } else if (payMode === 'ONLINE') {
                                                        setOnlinePortion(halfAmt);
                                                        setCashPortion(0);
                                                    } else {
                                                        const q = Math.round(halfAmt / 2);
                                                        setCashPortion(q);
                                                        setOnlinePortion(halfAmt - q);
                                                    }
                                                }}
                                                className="px-2 py-0.5 rounded-lg text-[9px] font-black bg-amber-500/15 hover:bg-amber-500/25 text-amber-700 dark:text-amber-400 border border-amber-500/30 cursor-pointer"
                                            >
                                                आधा (₹{halfAmt.toLocaleString()})
                                            </button>
                                        )}
                                        {validQuickAmounts.map(amt => (
                                            <button
                                                key={amt}
                                                type="button"
                                                onClick={() => {
                                                    setPayAmount(amt);
                                                    if (payMode === 'CASH') {
                                                        setCashPortion(amt);
                                                        setOnlinePortion(0);
                                                    } else if (payMode === 'ONLINE') {
                                                        setOnlinePortion(amt);
                                                        setCashPortion(0);
                                                    } else {
                                                        const half = Math.round(amt / 2);
                                                        setCashPortion(half);
                                                        setOnlinePortion(amt - half);
                                                    }
                                                }}
                                                className="px-2 py-0.5 rounded-lg text-[9px] font-black bg-slate-100 dark:bg-white/5 hover:bg-slate-200 dark:hover:bg-white/10 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-white/10 cursor-pointer"
                                            >
                                                ₹{amt.toLocaleString()}
                                            </button>
                                        ))}
                                    </div>
                                </div>

                                {/* Payment Mode */}
                                <div className="space-y-1.5">
                                    <label className="text-[10px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 block">
                                        भुगतान माध्यम (Payment Mode)
                                    </label>
                                    <div className="grid grid-cols-3 gap-2">
                                        {(['CASH', 'ONLINE', 'SPLIT'] as PaymentMode[]).map(mode => (
                                            <button
                                                key={mode}
                                                type="button"
                                                onClick={() => {
                                                    setPayMode(mode);
                                                    if (mode === 'CASH') {
                                                        setCashPortion(payAmount);
                                                        setOnlinePortion(0);
                                                    } else if (mode === 'ONLINE') {
                                                        setOnlinePortion(payAmount);
                                                        setCashPortion(0);
                                                    } else {
                                                        const half = Math.round(payAmount / 2);
                                                        setCashPortion(half);
                                                        setOnlinePortion(payAmount - half);
                                                    }
                                                }}
                                                className={`py-2 rounded-xl text-xs font-black border transition-all cursor-pointer ${
                                                    payMode === mode
                                                        ? 'bg-amber-500 text-slate-950 border-amber-500 shadow-md shadow-amber-500/20'
                                                        : isDark
                                                            ? 'bg-white/5 border-white/10 text-slate-300 hover:text-white'
                                                            : 'bg-slate-100 border-slate-200 text-slate-700 hover:text-slate-950'
                                                }`}
                                            >
                                                {mode === 'CASH' ? '💵 नकद (CASH)' : mode === 'ONLINE' ? '📱 ऑनलाइन (UPI)' : '⚡ मिश्रित (SPLIT)'}
                                            </button>
                                        ))}
                                    </div>

                                    {payMode === 'SPLIT' && (
                                        <div className={`p-2.5 rounded-xl border ${isDark ? 'bg-amber-500/5 border-amber-500/20' : 'bg-amber-50/70 border-amber-200'} space-y-2 animate-in slide-in-from-top-2 duration-200`}>
                                            <div className="grid grid-cols-2 gap-2.5">
                                                <div>
                                                    <label className="text-[8.5px] font-black uppercase tracking-wider mb-1 text-emerald-600 dark:text-emerald-400 block">
                                                        नकद भाग (Cash ₹)
                                                    </label>
                                                    <input
                                                        type="number"
                                                        min={0}
                                                        max={payAmount}
                                                        value={cashPortion}
                                                        onChange={e => {
                                                            const val = Math.max(0, Number(e.target.value));
                                                            const cappedCash = Math.min(payAmount, val);
                                                            setCashPortion(cappedCash);
                                                            setOnlinePortion(Math.max(0, payAmount - cappedCash));
                                                        }}
                                                        className={`w-full px-2.5 py-1.5 rounded-lg text-xs font-bold border ${modalInputBg}`}
                                                    />
                                                </div>
                                                <div>
                                                    <label className="text-[8.5px] font-black uppercase tracking-wider mb-1 text-indigo-600 dark:text-indigo-400 block">
                                                        ऑनलाइन भाग (Online ₹)
                                                    </label>
                                                    <input
                                                        type="number"
                                                        min={0}
                                                        max={payAmount}
                                                        value={onlinePortion}
                                                        onChange={e => {
                                                            const val = Math.max(0, Number(e.target.value));
                                                            const cappedOnline = Math.min(payAmount, val);
                                                            setOnlinePortion(cappedOnline);
                                                            setCashPortion(Math.max(0, payAmount - cappedOnline));
                                                        }}
                                                        className={`w-full px-2.5 py-1.5 rounded-lg text-xs font-bold border ${modalInputBg}`}
                                                    />
                                                </div>
                                            </div>
                                            <div className="text-[9px] text-slate-500 dark:text-slate-400 font-extrabold uppercase tracking-wider flex items-center justify-between px-1 pt-1 border-t border-slate-200 dark:border-white/5">
                                                <span>₹{cashPortion} नकद + ₹{onlinePortion} ऑनलाइन</span>
                                                <span className="text-emerald-600 dark:text-emerald-400 font-black">= ₹{payAmount} कुल किश्त</span>
                                            </div>
                                        </div>
                                    )}
                                </div>

                                {/* Next Due Date */}
                                <div className="space-y-1.5">
                                    <div className="flex items-center justify-between">
                                        <label className="text-[10px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400">
                                            अगली किश्त कब तक देंगे? (Next Due Date)
                                        </label>
                                        <span className={`text-[9px] font-black ${remainingAfterThis > 0 ? 'text-amber-500' : 'text-emerald-500'}`}>
                                            {remainingAfterThis > 0 ? `शेष बकाया: ₹${remainingAfterThis}` : '✓ पूरा चुकता होगा'}
                                        </span>
                                    </div>

                                    <input
                                        type="date"
                                        value={nextDueDate}
                                        onChange={e => setNextDueDate(e.target.value)}
                                        disabled={remainingAfterThis === 0}
                                        className={`w-full px-3 py-2 rounded-xl text-xs font-bold outline-none border ${modalInputBg} ${
                                            remainingAfterThis === 0 ? 'opacity-40 cursor-not-allowed' : ''
                                        }`}
                                    />

                                    {remainingAfterThis > 0 && (
                                        <div className="flex items-center gap-1.5 pt-1">
                                            <span className="text-[9px] font-bold text-slate-400">त्वरित दिन:</span>
                                            {[7, 15, 30].map(days => (
                                                <button
                                                    key={days}
                                                    type="button"
                                                    onClick={() => {
                                                        const d = new Date();
                                                        d.setDate(d.getDate() + days);
                                                        setNextDueDate(d.toISOString().split('T')[0]);
                                                    }}
                                                    className="px-2 py-0.5 rounded-md text-[9px] font-bold border border-amber-500/20 hover:bg-amber-500/10 text-amber-600 dark:text-amber-400 cursor-pointer"
                                                >
                                                    +{days} दिन
                                                </button>
                                            ))}
                                        </div>
                                    )}
                                </div>

                                {/* Separate Installment Receipt No */}
                                <div className="space-y-1">
                                    <div className="flex items-center justify-between gap-2">
                                        <label className="text-[10px] font-black uppercase tracking-wider text-amber-600 dark:text-amber-400">
                                            किश्त रसीद नंबर (2nd / New Receipt No)
                                        </label>
                                        <button
                                            type="button"
                                            onClick={() => {
                                                const nextNum = (Array.isArray(payingBooking.installments) ? payingBooking.installments.length : 1) + 1;
                                                setPayReceiptNo(`${payingBooking.receiptNo || payingBooking.id.slice(-4).toUpperCase()}-K${nextNum}`);
                                            }}
                                            className="text-[9px] font-black uppercase px-2 py-0.5 rounded-md bg-amber-500/15 hover:bg-amber-500/25 text-amber-700 dark:text-amber-300 border border-amber-500/30 cursor-pointer"
                                        >
                                            Auto Fill
                                        </button>
                                    </div>
                                    <input
                                        type="text"
                                        placeholder={`जैसे: 2045 या ${payingBooking.receiptNo || 'RCPT'}-K2 (शीट में अलग सेव होगा)`}
                                        value={payReceiptNo}
                                        onChange={e => setPayReceiptNo(e.target.value)}
                                        className={`w-full px-3 py-2 rounded-xl text-xs font-mono font-bold outline-none border ${modalInputBg}`}
                                    />
                                </div>

                                {/* Remarks */}
                                <div className="space-y-1">
                                    <label className="text-[10px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 block">
                                        टिप्पणी / विवरण (Remarks)
                                    </label>
                                    <input
                                        type="text"
                                        placeholder="उदा. किश्त PhonePe से प्राप्त हुई"
                                        value={notes}
                                        onChange={e => setNotes(e.target.value)}
                                        className={`w-full px-3 py-2 rounded-xl text-xs font-bold outline-none border ${modalInputBg}`}
                                    />
                                </div>

                                {/* WhatsApp Receipt Toggle */}
                                {pUser?.phone && (
                                    <label className={`flex items-center gap-2.5 p-2.5 rounded-xl border ${isDark ? 'bg-black/20 border-white/10' : 'bg-slate-50 border-slate-200'} cursor-pointer select-none`}>
                                        <input
                                            type="checkbox"
                                            checked={sendWhatsAppOnPay}
                                            onChange={e => setSendWhatsAppOnPay(e.target.checked)}
                                            className="w-4 h-4 rounded text-emerald-500 focus:ring-emerald-500 accent-emerald-500"
                                        />
                                        <div className="min-w-0 flex-1">
                                            <span className="text-xs font-black text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                                                <MessageCircle className="w-3.5 h-3.5" />
                                                <span>WhatsApp पर किश्त रसीद व संदेश भेजें</span>
                                            </span>
                                            <p className="text-[9px] text-slate-500 dark:text-slate-400">
                                                जमा राशि, शेष बकाया और अगली तारीख का संदेश छात्र को प्रेषित होगा।
                                            </p>
                                        </div>
                                    </label>
                                )}
                            </div>

                            {/* Modal Footer */}
                            <div className={`p-4 border-t border-slate-200 dark:border-white/10 flex gap-2.5 ${isDark ? 'bg-black/40' : 'bg-slate-100'}`}>
                                <button
                                    type="button"
                                    onClick={() => setPayingBooking(null)}
                                    disabled={isSubmittingPay}
                                    className="flex-1 px-4 py-2.5 rounded-xl text-xs font-bold border border-slate-300 dark:border-white/10 text-slate-700 dark:text-slate-300 hover:bg-black/5 dark:hover:bg-white/5 transition-all cursor-pointer"
                                >
                                    रद्द करें (Cancel)
                                </button>
                                <button
                                    type="button"
                                    onClick={handleConfirmPay}
                                    disabled={isSubmittingPay}
                                    className="flex-[2] px-4 py-2.5 rounded-xl text-xs font-black bg-amber-500 hover:bg-amber-400 text-slate-950 flex items-center justify-center gap-2 shadow-lg shadow-amber-500/20 transition-all cursor-pointer"
                                >
                                    {isSubmittingPay ? (
                                        <Loader2 className="w-4 h-4 animate-spin" />
                                    ) : (
                                        <CheckCircle2 className="w-4 h-4" />
                                    )}
                                    <span>किश्त जमा करें (Submit ₹{payAmount})</span>
                                </button>
                            </div>
                        </div>
                    </div>
                );
            })()}

            {/* WiFi QR Code Interactive Modal */}
            {selectedWifiForQr && (
                <div className="fixed inset-0 z-[1000] flex items-center justify-center p-3 sm:p-4 bg-black/80 animate-in fade-in duration-200">
                    <div className={`w-full max-w-sm rounded-3xl border shadow-2xl overflow-hidden p-5 flex flex-col items-center text-center ${
                        isDark ? 'bg-slate-900 border-emerald-500/30 text-white' : 'bg-white border-slate-200 text-slate-900'
                    }`}>
                        <div className="w-full flex items-center justify-between pb-3 border-b border-black/5 dark:border-white/10 mb-4">
                            <div className="flex items-center gap-2">
                                <div className="p-2 rounded-xl bg-emerald-500/10 text-emerald-500 border border-emerald-500/20">
                                    <Wifi className="w-4 h-4" />
                                </div>
                                <div className="text-left">
                                    <h4 className="text-xs font-black uppercase tracking-tight">WiFi QR Access Code</h4>
                                    <p className="text-[8px] font-bold text-emerald-600 dark:text-emerald-400">Scan with any mobile camera</p>
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={() => setSelectedWifiForQr(null)}
                                className="p-1.5 rounded-xl hover:bg-black/5 dark:hover:bg-white/10 text-slate-400 hover:text-slate-600 dark:hover:text-white transition-all cursor-pointer"
                            >
                                <X className="w-4 h-4" />
                            </button>
                        </div>

                        {/* QR Code Container (100% Offline Local Generator) */}
                        <div className="p-4 rounded-2xl bg-white border-2 border-emerald-500/30 shadow-inner my-1 flex flex-col items-center">
                            {(() => {
                                const wifiPayload = `WIFI:T:${selectedWifiForQr.security || 'WPA'};S:${selectedWifiForQr.ssid};P:${selectedWifiForQr.password || ''};;`;
                                return (
                                    <OfflineQrImg
                                        value={wifiPayload}
                                        size={176}
                                        alt={`WiFi QR: ${selectedWifiForQr.ssid}`}
                                        className="w-44 h-44 object-contain rounded-lg"
                                    />
                                );
                            })()}
                            <span className="text-[8.5px] font-mono font-black text-slate-500 mt-2">
                                Point camera to auto-connect
                            </span>
                        </div>

                        {/* Network Details */}
                        <div className="w-full mt-4 space-y-2 text-left font-mono">
                            <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-black/40 border border-black/5 dark:border-white/5 space-y-1">
                                <div className="flex items-center justify-between text-[8px] font-bold uppercase tracking-wider text-slate-400">
                                    <span>Network (SSID)</span>
                                    <span className="text-emerald-500">Active 5GHz</span>
                                </div>
                                <div className="text-xs font-black text-slate-900 dark:text-emerald-400 break-all select-all">
                                    {selectedWifiForQr.ssid}
                                </div>
                            </div>

                            {selectedWifiForQr.password && (
                                <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-black/40 border border-black/5 dark:border-white/5 flex items-center justify-between">
                                    <div>
                                        <div className="text-[8px] font-bold uppercase tracking-wider text-slate-400">
                                            Password (पासवर्ड)
                                        </div>
                                        <div className="text-xs font-black text-slate-900 dark:text-white break-all select-all">
                                            {selectedWifiForQr.password}
                                        </div>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => handleCopyWifiPassword(selectedWifiForQr.password)}
                                        className={`px-2.5 py-1.5 rounded-lg text-[9px] font-black uppercase tracking-wider flex items-center gap-1 border transition-all cursor-pointer ${
                                            copiedWifiText
                                                ? 'bg-emerald-600 border-emerald-600 text-white'
                                                : 'bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 border-emerald-500/30'
                                        }`}
                                    >
                                        {copiedWifiText ? (
                                            <>
                                                <Check className="w-3 h-3" />
                                                Copied
                                            </>
                                        ) : (
                                            <>
                                                <Copy className="w-3 h-3" />
                                                Copy
                                            </>
                                        )}
                                    </button>
                                </div>
                            )}
                        </div>

                        <div className="w-full mt-4 flex gap-2">
                            <button
                                type="button"
                                onClick={() => setSelectedWifiForQr(null)}
                                className="w-full py-2.5 rounded-xl text-xs font-black bg-emerald-600 hover:bg-emerald-500 text-white transition-all shadow-md cursor-pointer"
                            >
                                Done (पूर्ण)
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* WiFi Hotspot Setup & Management Modal (Works for Admin, Owner & Master) */}
            {isWifiManagerOpen && (
                <div className="fixed inset-0 z-[1050] flex items-center justify-center p-2.5 sm:p-4 bg-black/80 backdrop-blur-xs animate-in fade-in duration-150 overflow-y-auto">
                    <div className={`w-full max-w-lg rounded-3xl border shadow-2xl overflow-hidden flex flex-col max-h-[90vh] my-auto ${
                        isRoyal ? 'bg-[#001033] border-[#D4AF37]/40 text-white' :
                        isLuxury ? 'bg-[#141210] border-amber-500/40 text-amber-50' :
                        isDark ? 'bg-slate-900 border-emerald-500/30 text-white' : 'bg-white border-slate-200 text-slate-900'
                    }`}>
                        {/* Header */}
                        <div className="p-4 border-b border-black/10 dark:border-white/10 flex items-center justify-between gap-2 bg-emerald-500/10">
                            <div className="flex items-center gap-2.5 min-w-0">
                                <div className="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-sm">
                                    <Wifi className="w-5 h-5" />
                                </div>
                                <div className="min-w-0">
                                    <h3 className="text-sm font-black uppercase tracking-tight truncate">
                                        Wi-Fi Hotspot Setup &amp; Manager
                                    </h3>
                                    <p className="text-[10px] opacity-70 truncate">
                                        SSID, पासवर्ड अपडेट करें या सदस्यों को लाइव ब्रॉडकास्ट करें
                                    </p>
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={() => setIsWifiManagerOpen(false)}
                                className="p-1.5 rounded-xl hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer shrink-0"
                            >
                                <X className="w-4 h-4" />
                            </button>
                        </div>

                        {/* Body */}
                        <div className="p-4 space-y-3.5 overflow-y-auto custom-scrollbar text-xs">
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <div className="space-y-1">
                                    <label className="text-[10px] font-black uppercase tracking-wider opacity-70 block">
                                        Wi-Fi Network Name (SSID) *
                                    </label>
                                    <input
                                        type="text"
                                        value={wifiSsid}
                                        onChange={e => setWifiSsid(e.target.value)}
                                        placeholder="e.g. SUPER_100_5G"
                                        className={`w-full px-3 py-2 rounded-xl text-xs font-bold border outline-none ${
                                            isDark ? 'bg-black/40 border-white/15 text-white focus:border-emerald-400' : 'bg-slate-50 border-slate-300 text-slate-900 focus:border-emerald-500'
                                        }`}
                                    />
                                </div>
                                <div className="space-y-1">
                                    <label className="text-[10px] font-black uppercase tracking-wider opacity-70 block">
                                        Password (पासवर्ड)
                                    </label>
                                    <input
                                        type="text"
                                        value={wifiPassword}
                                        onChange={e => setWifiPassword(e.target.value)}
                                        placeholder="Enter WiFi password"
                                        className={`w-full px-3 py-2 rounded-xl text-xs font-bold border outline-none font-mono ${
                                            isDark ? 'bg-black/40 border-white/15 text-white focus:border-emerald-400' : 'bg-slate-50 border-slate-300 text-slate-900 focus:border-emerald-500'
                                        }`}
                                    />
                                </div>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <div className="space-y-1">
                                    <label className="text-[10px] font-black uppercase tracking-wider opacity-70 block">
                                        Security Type
                                    </label>
                                    <select
                                        value={wifiSecurity}
                                        onChange={e => setWifiSecurity(e.target.value as any)}
                                        className={`w-full px-3 py-2 rounded-xl text-xs font-bold border outline-none ${
                                            isDark ? 'bg-black/40 border-white/15 text-white focus:border-emerald-400' : 'bg-slate-50 border-slate-300 text-slate-900 focus:border-emerald-500'
                                        }`}
                                    >
                                        <option value="WPA2">WPA2 / WPA3 (Recommended)</option>
                                        <option value="WPA">WPA</option>
                                        <option value="WEP">WEP</option>
                                        <option value="nopass">Open (No Password)</option>
                                    </select>
                                </div>
                                <div className="space-y-1">
                                    <label className="text-[10px] font-black uppercase tracking-wider opacity-70 block">
                                        Speed / Bandwidth Label
                                    </label>
                                    <input
                                        type="text"
                                        value={wifiSpeed}
                                        onChange={e => setWifiSpeed(e.target.value)}
                                        placeholder="e.g. 300 Mbps Fiber 5G"
                                        className={`w-full px-3 py-2 rounded-xl text-xs font-bold border outline-none ${
                                            isDark ? 'bg-black/40 border-white/15 text-white focus:border-emerald-400' : 'bg-slate-50 border-slate-300 text-slate-900 focus:border-emerald-500'
                                        }`}
                                    />
                                </div>
                            </div>

                            <div className="space-y-1">
                                <label className="text-[10px] font-black uppercase tracking-wider opacity-70 block">
                                    Student Notice / Instructions
                                </label>
                                <input
                                    type="text"
                                    value={wifiNotes}
                                    onChange={e => setWifiNotes(e.target.value)}
                                    placeholder="Instructions for library members..."
                                    className={`w-full px-3 py-2 rounded-xl text-xs font-bold border outline-none ${
                                        isDark ? 'bg-black/40 border-white/15 text-white focus:border-emerald-400' : 'bg-slate-50 border-slate-300 text-slate-900 focus:border-emerald-500'
                                    }`}
                                />
                            </div>

                            {/* Action Buttons (2x1 on mobile) */}
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                                <button
                                    type="button"
                                    disabled={isSavingWifi || isBroadcastingWifi}
                                    onClick={() => handleSaveWifiConfig(false)}
                                    className="w-full py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black uppercase text-[11px] flex items-center justify-center gap-1.5 shadow-md cursor-pointer disabled:opacity-50 active:scale-95 transition-all"
                                >
                                    {isSavingWifi ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                                    <span>Save Wi-Fi Settings</span>
                                </button>
                                <button
                                    type="button"
                                    disabled={isSavingWifi || isBroadcastingWifi}
                                    onClick={() => handleSaveWifiConfig(true)}
                                    className="w-full py-2.5 px-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-black uppercase text-[11px] flex items-center justify-center gap-1.5 shadow-md cursor-pointer disabled:opacity-50 active:scale-95 transition-all"
                                >
                                    {isBroadcastingWifi ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Megaphone className="w-3.5 h-3.5" />}
                                    <span>Save &amp; Broadcast Live</span>
                                </button>
                            </div>

                            {/* Existing Active Wi-Fi Broadcasts List */}
                            {(activeWifis || []).length > 0 && (
                                <div className="pt-2 border-t border-black/10 dark:border-white/10 space-y-2">
                                    <span className="text-[10px] font-black uppercase tracking-wider opacity-65 block">
                                        Active Broadcasted Hotspots ({activeWifis.length})
                                    </span>
                                    <div className="space-y-1.5 max-h-40 overflow-y-auto custom-scrollbar pr-0.5">
                                        {activeWifis.map((w: any, idx: number) => (
                                            <div
                                                key={w.id || idx}
                                                className={`p-2.5 rounded-xl border flex items-center justify-between gap-2 ${
                                                    isDark ? 'bg-black/30 border-white/10' : 'bg-slate-50 border-slate-200'
                                                }`}
                                            >
                                                <div className="min-w-0 flex-1">
                                                    <div className="font-black text-xs text-emerald-500 truncate">{w.wifiName || w.ssid}</div>
                                                    <div className="text-[10px] font-mono opacity-70 truncate">
                                                        Pass: {w.wifiPassword || w.password || 'Open'}
                                                    </div>
                                                </div>
                                                <div className="flex items-center gap-1.5 shrink-0">
                                                    <button
                                                        type="button"
                                                        onClick={() => setSelectedWifiForQr({ ssid: w.wifiName || w.ssid, password: w.wifiPassword || w.password, security: 'WPA' })}
                                                        className="p-1.5 rounded-lg bg-emerald-500/15 text-emerald-500 hover:bg-emerald-500/25 cursor-pointer"
                                                        title="Show QR Code"
                                                    >
                                                        <QrCode className="w-3.5 h-3.5" />
                                                    </button>
                                                    {w.id && (
                                                        <button
                                                            type="button"
                                                            onClick={() => handleDeleteWifiHotspot(w.id)}
                                                            className="p-1.5 rounded-lg bg-rose-500/15 text-rose-500 hover:bg-rose-500/25 cursor-pointer"
                                                            title="Delete WiFi Broadcast"
                                                        >
                                                            <Trash2 className="w-3.5 h-3.5" />
                                                        </button>
                                                    )}
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )}
                        </div>

                        {/* Footer */}
                        <div className="p-3.5 border-t border-black/10 dark:border-white/10 flex items-center justify-between gap-2 flex-wrap">
                            {(currentUser?.role === Role.OWNER || currentUser?.role === Role.MASTER) && setActiveTab ? (
                                <button
                                    type="button"
                                    onClick={() => {
                                        setIsWifiManagerOpen(false);
                                        setActiveTab('CONTROL_APP');
                                    }}
                                    className="text-[10px] font-black uppercase text-emerald-500 hover:underline flex items-center gap-1 cursor-pointer"
                                >
                                    <ExternalLink className="w-3 h-3" />
                                    <span>Full Control Console</span>
                                </button>
                            ) : (
                                <span className="text-[10px] opacity-60 font-medium">Instant Cloud &amp; Offline Sync</span>
                            )}
                            <button
                                type="button"
                                onClick={() => setIsWifiManagerOpen(false)}
                                className="px-4 py-1.5 rounded-xl bg-black/10 dark:bg-white/10 hover:bg-black/20 dark:hover:bg-white/20 text-xs font-bold cursor-pointer"
                            >
                                Close
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Official Receipt Modal for Active Nodes & Expired Registry */}
            {selectedReceiptBooking && receiptTargetUser && (
                <ReceiptModal
                    isOpen={!!selectedReceiptBooking}
                    onClose={() => {
                        setSelectedReceiptBooking(null);
                        setReceiptTargetUser(null);
                    }}
                    booking={selectedReceiptBooking}
                    user={receiptTargetUser}
                    users={effectiveUsers}
                    seats={seats}
                    appSettings={appSettings}
                    theme={theme}
                    isGenerating={isGeneratingReceiptJpg}
                    onDownload={() =>
                        printHtmlElementDirect('receipt-printable-area', {
                            title: `Receipt_${selectedReceiptBooking.receiptNo || selectedReceiptBooking.id}`,
                            format: 'A4',
                            inkSafe: true
                        })
                    }
                    onDownloadJpg={handleDownloadReceiptJpg}
                />
            )}
        </div>
    );
});
