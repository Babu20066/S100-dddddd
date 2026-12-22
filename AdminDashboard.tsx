
import React, { useState, useMemo, useEffect, useCallback, useDeferredValue, useRef } from 'react';
import { motion } from 'framer-motion';
import { 
    Clock, UserPlus, DollarSign, Scan, Search, Filter, AlertTriangle, CheckCircle, 
    ArrowRight, UserCheck, IndianRupee, TrendingUp, BarChart3, Info, BookOpen, 
    Tag, Grid, Zap, RefreshCw, Settings, Users, Activity, Calendar, PieChart,
    ChevronUp, ChevronDown, Wifi, Sliders, Sparkles, LayoutGrid, Eye, PhoneCall,
    Armchair, FileText, Coins, X, Minimize2, Maximize2, RotateCw, Cpu
} from 'lucide-react';
import scifiLibraryPortal from './src/assets/images/scifi_library_portal_1795661255784.jpg';
import { Card, Button, Badge, AppTheme, formatIST, AlertDialog, DialogType, APP_ICON_URL, DASHBOARD_BANNER_URL } from './UI';
import { MockDb } from './services/mockDb';
import { User, Booking, Seat, Role, Broadcast, ExtensionRequest } from './types';
import AdminCabinManager from './AdminCabinManager';
import { lazyWithRetry } from './src/utils/lazyWithRetry';
const BroadcastManager = lazyWithRetry(() => import('./src/components/BroadcastManager'));


import { Megaphone } from 'lucide-react';
import SeatDetailModal from './SeatDetailModal';
import { 
    DashboardWidgetCustomizerModal, 
    DashboardWidgetConfig, 
    WidgetKey,
    DEFAULT_DASHBOARD_WIDGET_ORDER,
    getCleanWidgetOrder,
    getCachedDashboardWidgetConfig 
} from './src/components/DashboardWidgetCustomizer';
import { AdminDashboardWidgetsRenderer } from './src/components/AdminDashboardWidgetsRenderer';
import { AdminGraphicalAnalyticsDeck } from './src/components/AdminGraphicalAnalyticsDeck';
import { getBookingPaidAmount } from './src/utils/bookingHelper';
import { 
    CommandDeckCustomizerModal, 
    ALL_COMMAND_ACTIONS, 
    DEFAULT_COMMAND_DECK_IDS 
} from './src/components/CommandDeckCustomizerModal';
import {
    OpsCommandCentreConfig,
    DEFAULT_OPS_COMMAND_CENTRE_CONFIG,
    EVENT_OPS_COMMAND_CENTRE_UPDATED,
    getOpsCommandCentreConfig,
    saveOpsCommandCentreConfig,
    resetOpsCommandCentreConfig
} from './src/utils/commandCentreConfigHelper';
import { AdminBentoHeaderDeck, AdminBentoSection } from './src/components/AdminBentoHeaderDeck';

interface AdminDashboardProps {
    users: User[];
    bookings: Booking[];
    seats: Seat[];
    theme: AppTheme;
    broadcasts: Broadcast[];
    extensionRequests: ExtensionRequest[];
    onRefresh: () => void;
    currentUser: User;
    setActiveTab?: (tab: string) => void;
    onAddMember?: () => void;
}

const AdminDashboard: React.FC<AdminDashboardProps> = React.memo(({ users, bookings, seats, theme, broadcasts, extensionRequests, onRefresh, currentUser, setActiveTab, onAddMember }) => {
    const [search, setSearch] = useState('');
    const [isBroadcastManagerOpen, setIsBroadcastManagerOpen] = useState(false);
    const [isAdminConfigOpen, setIsAdminConfigOpen] = useState(false);
    const [isCustomizerOpen, setIsCustomizerOpen] = useState(false);
    const [isOpsCustomizerOpen, setIsOpsCustomizerOpen] = useState(false);
    const [opsConfig, setOpsConfig] = useState<OpsCommandCentreConfig>(() => getOpsCommandCentreConfig(currentUser?.id));
    const [isCommandDeckCustomizerOpen, setIsCommandDeckCustomizerOpen] = useState(false);
    const [customCommandDeckIds, setCustomCommandDeckIds] = useState<string[]>(() => {
        try {
            const saved = localStorage.getItem('admin_command_deck_actions');
            return saved ? JSON.parse(saved) : DEFAULT_COMMAND_DECK_IDS;
        } catch {
            return DEFAULT_COMMAND_DECK_IDS;
        }
    });

    useEffect(() => {
        setOpsConfig(getOpsCommandCentreConfig(currentUser?.id));
    }, [currentUser?.id]);

    useEffect(() => {
        const onOpsUpdate = () => {
            setOpsConfig(getOpsCommandCentreConfig(currentUser?.id));
        };
        window.addEventListener(EVENT_OPS_COMMAND_CENTRE_UPDATED, onOpsUpdate);
        return () => window.removeEventListener(EVENT_OPS_COMMAND_CENTRE_UPDATED, onOpsUpdate);
    }, [currentUser?.id]);

    const handleUpdateOpsConfig = useCallback((updater: OpsCommandCentreConfig | ((prev: OpsCommandCentreConfig) => OpsCommandCentreConfig)) => {
        setOpsConfig(prev => {
            const next = typeof updater === 'function' ? updater(prev) : updater;
            return saveOpsCommandCentreConfig(next, currentUser?.id);
        });
    }, [currentUser?.id]);

    const handleApplyOpsPreset = useCallback((preset: 'EXECUTIVE' | 'COMPACT_OPS' | 'MINIMAL_FOCUS') => {
        if (preset === 'EXECUTIVE') {
            handleUpdateOpsConfig({
                ...DEFAULT_OPS_COMMAND_CENTRE_CONFIG,
                visibleKpis: { ...DEFAULT_OPS_COMMAND_CENTRE_CONFIG.visibleKpis },
                presetName: 'EXECUTIVE'
            });
        } else if (preset === 'COMPACT_OPS') {
            handleUpdateOpsConfig({
                density: 'COMPACT',
                showExecutiveBanner: true,
                showBannerArtwork: false,
                showQuickSearch: true,
                showHeaderShortcuts: true,
                showStatusPillRow: false,
                visibleKpis: {
                    totalSeats: true,
                    occupied: true,
                    available: true,
                    activeMembers: false,
                    todayRevenue: true,
                    pendingActions: true,
                },
                presetName: 'COMPACT_OPS'
            });
        } else {
            handleUpdateOpsConfig({
                density: 'COMPACT',
                showExecutiveBanner: false,
                showBannerArtwork: false,
                showQuickSearch: true,
                showHeaderShortcuts: false,
                showStatusPillRow: false,
                visibleKpis: {
                    totalSeats: false,
                    occupied: true,
                    available: true,
                    activeMembers: false,
                    todayRevenue: true,
                    pendingActions: true,
                },
                presetName: 'MINIMAL_FOCUS'
            });
        }
    }, [handleUpdateOpsConfig]);

    const handleSaveCommandDeck = useCallback((newIds: string[]) => {
        setCustomCommandDeckIds(newIds);
        try {
            localStorage.setItem('admin_command_deck_actions', JSON.stringify(newIds));
        } catch (e) {
            console.error(e);
        }
    }, []);

    const [selectedSeatForModal, setSelectedSeatForModal] = useState<Seat | null>(null);

    const handleCloseSeatModal = useCallback(() => {
        setSelectedSeatForModal(null);
    }, []);

    const handleBookSeatModal = useCallback(() => {
        setSelectedSeatForModal(null);
        if (setActiveTab) setActiveTab('ALLOCATION');
    }, [setActiveTab]);

    const [widgetConfig, setWidgetConfig] = useState<DashboardWidgetConfig>(() => getCachedDashboardWidgetConfig());
    const [editingBroadcast, setEditingBroadcast] = useState<Broadcast | undefined>(undefined);

    const activeWidgetsCount = useMemo(() => {
        return DEFAULT_DASHBOARD_WIDGET_ORDER.filter(k => widgetConfig[k]).length;
    }, [widgetConfig]);

    const effectiveWidgetOrder = useMemo(() => {
        return getCleanWidgetOrder(widgetConfig.order);
    }, [widgetConfig.order]);

    const SECTION_WIDGETS: Record<Exclude<AdminBentoSection, 'ALL'>, WidgetKey[]> = useMemo(() => ({
        OVERVIEW: ['quickActions', 'keyMetrics', 'broadcastAlerts', 'wifiStatus'],
        SEATS: ['cabinMap', 'activeNodes'],
        FINANCE: ['revenuePortfolio', 'todayLedger', 'feeInstallments', 'receiptBooksWidget'],
        QUEUE: ['extensionQueue', 'expiredRegistry', 'ownerDiagnostics'],
    }), []);

    const [activeSection, setActiveSection] = useState<AdminBentoSection>(() => {
        try {
            const saved = localStorage.getItem('s100_admin_bento_section_v1');
            if (saved === 'OVERVIEW' || saved === 'SEATS' || saved === 'FINANCE' || saved === 'QUEUE' || saved === 'ALL') {
                return saved;
            }
        } catch {}
        return 'OVERVIEW';
    });

    const [showVisualCharts, setShowVisualCharts] = useState<boolean>(() => {
        try {
            const saved = localStorage.getItem('s100_admin_show_charts_v1');
            if (saved !== null) return saved === 'true';
        } catch {}
        return typeof window !== 'undefined' ? window.innerWidth >= 768 : true;
    });

    const handleSelectSection = useCallback((sec: AdminBentoSection) => {
        setActiveSection(sec);
        if (sec === 'FINANCE') {
            setMinFeeInstallments(false);
        } else if (sec === 'QUEUE') {
            setMinExpiredRegistry(false);
        }
        try { localStorage.setItem('s100_admin_bento_section_v1', sec); } catch {}
    }, []);

    const handleToggleVisualCharts = useCallback(() => {
        setShowVisualCharts(prev => {
            const next = !prev;
            try { localStorage.setItem('s100_admin_show_charts_v1', String(next)); } catch {}
            return next;
        });
    }, []);

    const scopedWidgetOrder = useMemo(() => {
        if (activeSection === 'ALL') return effectiveWidgetOrder;
        const allowed = new Set(SECTION_WIDGETS[activeSection]);
        return effectiveWidgetOrder.filter(k => allowed.has(k));
    }, [activeSection, effectiveWidgetOrder, SECTION_WIDGETS]);

    const scopedActiveWidgetsCount = useMemo(() => {
        return scopedWidgetOrder.filter(k => widgetConfig[k]).length;
    }, [scopedWidgetOrder, widgetConfig]);

    const [dialogConfig, setDialogConfig] = useState<{ 
        isOpen: boolean, type: DialogType, title: string, message: string, onConfirm?: () => void 
    }>({ isOpen: false, type: 'INFO', title: '', message: '' });

    // Cacheable Minimization States for All Dashboard Views (Saved to localStorage)
    const [minKeyMetrics, setMinKeyMetrics] = useState(() => localStorage.getItem('admin_min_key_metrics') === 'true');
    const [minCabinMap, setMinCabinMap] = useState(() => localStorage.getItem('admin_min_cabin_map') === 'true');
    const [minBroadcast, setMinBroadcast] = useState(() => localStorage.getItem('admin_min_broadcast') === 'true');
    const [minQuickActions, setMinQuickActions] = useState(() => localStorage.getItem('admin_min_quick_actions') === 'true');
    const [minRevenuePortfolio, setMinRevenuePortfolio] = useState(() => localStorage.getItem('admin_min_revenue_portfolio') === 'true');
    const [minTodayLedger, setMinTodayLedger] = useState(() => localStorage.getItem('admin_min_today_ledger') === 'true');
    const [minFeeInstallments, setMinFeeInstallments] = useState(() => localStorage.getItem('admin_min_fee_installments') === 'true');
    const [minExtensionQueue, setMinExtensionQueue] = useState(() => localStorage.getItem('admin_min_extension_queue') === 'true');
    const [minExpiredRegistry, setMinExpiredRegistry] = useState(() => localStorage.getItem('admin_min_expired_registry') === 'true');
    const [minActiveNodes, setMinActiveNodes] = useState(() => localStorage.getItem('admin_min_active_nodes') === 'true');
    const [minWifiStatus, setMinWifiStatus] = useState(() => localStorage.getItem('admin_min_wifi_status') === 'true');
    const [minOwnerDiagnostics, setMinOwnerDiagnostics] = useState(() => localStorage.getItem('admin_min_owner_diagnostics') === 'true');
    const [minReceiptBooksWidget, setMinReceiptBooksWidget] = useState(() => localStorage.getItem('admin_min_receipt_books_widget') === 'true');

    const didMountMinPersistRef = useRef(false);
    useEffect(() => {
        if (!didMountMinPersistRef.current) {
            didMountMinPersistRef.current = true;
            return;
        }
        try {
            localStorage.setItem('admin_min_key_metrics', String(minKeyMetrics));
            localStorage.setItem('admin_min_cabin_map', String(minCabinMap));
            localStorage.setItem('admin_min_broadcast', String(minBroadcast));
            localStorage.setItem('admin_min_quick_actions', String(minQuickActions));
            localStorage.setItem('admin_min_revenue_portfolio', String(minRevenuePortfolio));
            localStorage.setItem('admin_min_today_ledger', String(minTodayLedger));
            localStorage.setItem('admin_min_fee_installments', String(minFeeInstallments));
            localStorage.setItem('admin_min_extension_queue', String(minExtensionQueue));
            localStorage.setItem('admin_min_expired_registry', String(minExpiredRegistry));
            localStorage.setItem('admin_min_active_nodes', String(minActiveNodes));
            localStorage.setItem('admin_min_wifi_status', String(minWifiStatus));
            localStorage.setItem('admin_min_owner_diagnostics', String(minOwnerDiagnostics));
            localStorage.setItem('admin_min_receipt_books_widget', String(minReceiptBooksWidget));
        } catch {}
    }, [
        minKeyMetrics, minCabinMap, minBroadcast, minQuickActions, minRevenuePortfolio,
        minTodayLedger, minFeeInstallments, minExtensionQueue, minExpiredRegistry,
        minActiveNodes, minWifiStatus, minOwnerDiagnostics, minReceiptBooksWidget
    ]);

    // Mechanical Transformation Assembly Replay Counter
    const [assemblyKey, setAssemblyKey] = useState(1);

    // Convenient Collapse All / Expand All for quick dashboard control
    const areAllMinimized = minKeyMetrics && minCabinMap && minQuickActions && minRevenuePortfolio && minTodayLedger && minExpiredRegistry;
    const handleToggleCollapseAll = () => {
        const nextState = !areAllMinimized;
        setMinKeyMetrics(nextState);
        setMinCabinMap(nextState);
        setMinBroadcast(nextState);
        setMinQuickActions(nextState);
        setMinRevenuePortfolio(nextState);
        setMinTodayLedger(nextState);
        setMinFeeInstallments(nextState);
        setMinExtensionQueue(nextState);
        setMinExpiredRegistry(nextState);
        setMinActiveNodes(nextState);
        setMinWifiStatus(nextState);
        setMinOwnerDiagnostics(nextState);
        setMinReceiptBooksWidget(nextState);
        if (!nextState) {
            setAssemblyKey(prev => prev + 1);
        }
    };

    const handleReplayTransform = () => {
        setMinKeyMetrics(false);
        setMinCabinMap(false);
        setMinBroadcast(false);
        setMinQuickActions(false);
        setMinRevenuePortfolio(false);
        setMinTodayLedger(false);
        setMinFeeInstallments(false);
        setMinExtensionQueue(false);
        setMinExpiredRegistry(false);
        setMinActiveNodes(false);
        setMinWifiStatus(false);
        setMinOwnerDiagnostics(false);
        setMinReceiptBooksWidget(false);
        setAssemblyKey(prev => prev + 1);
    };

    // Chart Filters
    const [chartFilterType, setChartFilterType] = useState<'MONTHLY' | 'DAILY' | 'YEARLY' | 'RANGE'>('MONTHLY');
    const [selectedYear, setSelectedYear] = useState(new Date().getFullYear());
    const [selectedMonth, setSelectedMonth] = useState(new Date().getMonth());
    const [dateRange, setDateRange] = useState({ 
        start: new Date(new Date().setDate(new Date().getDate() - 30)).toISOString().split('T')[0], 
        end: new Date().toISOString().split('T')[0] 
    });

    const isLuxury = theme === 'LUXURY';
    const isRoyal = theme === 'ROYAL';
    const isDark = theme === 'DARK' || theme === 'LUXURY' || theme === 'ROYAL';
    const deferredSearch = useDeferredValue(search);
    const sTerm = deferredSearch.toLowerCase();

    // Dynamically lookup matching users by name, phone, or active seat assignment (deferred so typing stays 100% instant)
    const searchMatches = useMemo(() => {
        if (!deferredSearch.trim()) return [];
        const query = deferredSearch.trim().toLowerCase();
        
        return users.filter(u => {
            const matchesProfile = String(u.name || '').toLowerCase().includes(query) || String(u.phone || '').includes(query);
            if (matchesProfile) return true;
            
            // Look up assigned seats for this user
            const userSeat = seats.find(s => (s.currentUserId === u.id || s.seattemporaryuserid === u.id) && String(s.seatNumber || '').toLowerCase().includes(query));
            return !!userSeat;
        });
    }, [users, seats, deferredSearch]);

    // --- DATA PROCESSING FOR CHARTS & STATS ---

    // 1. Revenue Data with Filters
    const revenueData = useMemo(() => {
        const data: Record<string, { name: string, revenue: number, extensions: number }> = {};
        const today = new Date();
        
        if (chartFilterType === 'MONTHLY') {
            // Last 6 months or specific year
            for (let i = 5; i >= 0; i--) {
                const d = new Date(selectedYear, selectedMonth - i, 1);
                const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
                const monthName = d.toLocaleString('default', { month: 'short' });
                data[key] = { name: `${monthName} ${d.getFullYear()}`, revenue: 0, extensions: 0 };
            }
        } else if (chartFilterType === 'DAILY') {
            // Days of selected month
            const daysInMonth = new Date(selectedYear, selectedMonth + 1, 0).getDate();
            for (let i = 1; i <= daysInMonth; i++) {
                const d = new Date(selectedYear, selectedMonth, i);
                const key = d.toISOString().split('T')[0];
                data[key] = { name: d.toLocaleDateString('default', { day: 'numeric', month: 'short' }), revenue: 0, extensions: 0 };
            }
        } else if (chartFilterType === 'YEARLY') {
            // Last 5 years
            for (let i = 4; i >= 0; i--) {
                const year = today.getFullYear() - i;
                const key = String(year);
                data[key] = { name: key, revenue: 0, extensions: 0 };
            }
        } else if (chartFilterType === 'RANGE') {
            // Custom Range
            const start = new Date(dateRange.start);
            const end = new Date(dateRange.end);
            const diffTime = Math.abs(end.getTime() - start.getTime());
            const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
            
            // Limit to 60 days for daily view, otherwise group by month
            if (diffDays <= 60) {
                for (let i = 0; i <= diffDays; i++) {
                    const d = new Date(start);
                    d.setDate(start.getDate() + i);
                    const key = d.toISOString().split('T')[0];
                    data[key] = { name: d.toLocaleDateString('default', { day: 'numeric', month: 'short' }), revenue: 0, extensions: 0 };
                }
            } else {
                // Group by month
                let current = new Date(start.getFullYear(), start.getMonth(), 1);
                while (current <= end) {
                    const key = `${current.getFullYear()}-${String(current.getMonth() + 1).padStart(2, '0')}`;
                    const monthName = current.toLocaleString('default', { month: 'short' });
                    data[key] = { name: `${monthName} ${current.getFullYear()}`, revenue: 0, extensions: 0 };
                    current.setMonth(current.getMonth() + 1);
                }
            }
        }

        // Process Bookings
        bookings.forEach(b => {
            if (b.status === 'APPROVED' && b.timestamp) {
                const d = new Date(b.timestamp);
                let key = '';
                if (chartFilterType === 'MONTHLY' || (chartFilterType === 'RANGE' && Object.keys(data)[0]?.includes('-') && Object.keys(data)[0]?.length === 7)) {
                    key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
                } else if (chartFilterType === 'DAILY' || (chartFilterType === 'RANGE' && Object.keys(data)[0]?.length === 10)) {
                    key = d.toISOString().split('T')[0];
                } else if (chartFilterType === 'YEARLY') {
                    key = String(d.getFullYear());
                }
                
                if (data[key]) {
                    data[key].revenue += Number(b.amount || 0);
                }
            }
        });

        // Process Extensions
        extensionRequests.forEach(e => {
            if (e.status === 'APPROVED' && e.timestamp) {
                const d = new Date(e.timestamp);
                let key = '';
                if (chartFilterType === 'MONTHLY' || (chartFilterType === 'RANGE' && Object.keys(data)[0]?.includes('-') && Object.keys(data)[0]?.length === 7)) {
                    key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
                } else if (chartFilterType === 'DAILY' || (chartFilterType === 'RANGE' && Object.keys(data)[0]?.length === 10)) {
                    key = d.toISOString().split('T')[0];
                } else if (chartFilterType === 'YEARLY') {
                    key = String(d.getFullYear());
                }

                if (data[key]) {
                    data[key].extensions += Number(e.amount || 0);
                }
            }
        });

        return Object.values(data);
    }, [bookings, extensionRequests, chartFilterType, selectedYear, selectedMonth, dateRange]);

    // 2. Occupancy Stats
    const occupancyStats = useMemo(() => {
        const totalSeats = seats.length;
        const occupied = seats.filter(s => s.status !== 'ACTIVE' && s.status !== 'MAINTENANCE').length;
        const maintenance = seats.filter(s => s.status === 'MAINTENANCE').length;
        const available = totalSeats - occupied - maintenance;
        return { totalSeats, occupied, maintenance, available };
    }, [seats]);

    // 3. Active Members Trend (Mock logic for demo, ideally based on historical logs)
    const activeMembersCount = users.filter(u => u.status === 'ACTIVE').length;

    // Fast O(1) lookups for performance optimization
    const userByIdMap = useMemo(() => {
        const map = new Map<string, User>();
        (users || []).forEach(u => { if (u?.id) map.set(u.id, u); });
        return map;
    }, [users]);

    const latestApprovedBookingByUser = useMemo(() => {
        const map = new Map<string, Booking>();
        (bookings || []).forEach(b => {
            if (!b || b.status !== 'APPROVED' || !b.userId) return;
            const existing = map.get(b.userId);
            if (!existing) {
                map.set(b.userId, b);
            } else {
                const timeExisting = existing.endDate ? new Date(existing.endDate).getTime() : 0;
                const timeB = b.endDate ? new Date(b.endDate).getTime() : 0;
                if (timeB > timeExisting) {
                    map.set(b.userId, b);
                }
            }
        });
        return map;
    }, [bookings]);

    const latestTimestampBookingByUser = useMemo(() => {
        const map = new Map<string, Booking>();
        (bookings || []).forEach(b => {
            if (!b || b.status !== 'APPROVED' || !b.userId) return;
            const existing = map.get(b.userId);
            if (!existing) {
                map.set(b.userId, b);
            } else {
                const timeExisting = existing.timestamp ? new Date(existing.timestamp).getTime() : 0;
                const timeB = b.timestamp ? new Date(b.timestamp).getTime() : 0;
                if (timeB > timeExisting) {
                    map.set(b.userId, b);
                }
            }
        });
        return map;
    }, [bookings]);

    // 4. Accurate Candidate Expired Memberships (Includes Today's Expiring + Past Expired, excludes Future Renewed & Cancelled)
    const expiredMembers = useMemo(() => {
        const todayStr = MockDb.getISTDate().split('T')[0];
        const sTermLower = sTerm.trim().toLowerCase();

        // Helper: Normalize any raw date (YYYY-MM-DD, UTC ISO string, DD/MM/YYYY) into IST YYYY-MM-DD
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

        // Helper: Check if a booking is cancelled or rejected
        const isCancelled = (b: Booking) => {
            if (!b) return true;
            if (b.status === 'CANCELLED' || b.status === 'REJECTED') return true;
            const rStatus = String(b.recieptstatus || b.receiptstatus || '').trim().toLowerCase();
            return rStatus === 'cancel' || rStatus === 'cancelled';
        };

        // 1. Identify users who have an ACTIVE future renewal (ending strictly AFTER today)
        // Members whose plan ends TODAY (endStr === todayStr) must NOT be excluded so they show in Today's Expired Registry!
        const usersWithActiveFutureRenewal = new Set<string>();
        (bookings || []).forEach(b => {
            if (isCancelled(b)) return;
            const endStr = toISTDateStr(b.endDate);
            const startStr = toISTDateStr(b.startDate);
            if (
                b.status !== 'EXPIRED' &&
                (b.status === 'APPROVED' || b.status === 'COMING_SOON' || (startStr && startStr > todayStr)) &&
                endStr && endStr > todayStr
            ) {
                if (b.userId) usersWithActiveFutureRenewal.add(b.userId);
            }
        });

        // 2. Group all valid non-cancelled bookings by member
        const bookingsByUser = new Map<string, Booking[]>();
        (bookings || []).forEach(b => {
            if (!b || !b.userId || isCancelled(b)) return;
            let list = bookingsByUser.get(b.userId);
            if (!list) {
                list = [];
                bookingsByUser.set(b.userId, list);
            }
            list.push(b);
        });

        const results: { booking: Booking; user?: User }[] = [];
        const seenUsers = new Set<string>();

        // 3. For each user without an active future renewal beyond today, pick their latest booking
        bookingsByUser.forEach((userBks, userId) => {
            if (usersWithActiveFutureRenewal.has(userId)) return;

            const user = userByIdMap.get(userId);
            if (!user || user.role !== Role.USER) return;

            userBks.sort((a, b) => {
                const endA = toISTDateStr(a.endDate);
                const endB = toISTDateStr(b.endDate);
                if (endB !== endA) return endB.localeCompare(endA);
                const tsA = a.timestamp ? new Date(a.timestamp).getTime() : 0;
                const tsB = b.timestamp ? new Date(b.timestamp).getTime() : 0;
                return tsB - tsA;
            });

            const latestB = userBks[0];
            if (!latestB) return;

            const bEnd = toISTDateStr(latestB.endDate || user.expiryDate);
            const bStart = toISTDateStr(latestB.startDate || user.joinedDate);
            const isExpiredOrToday = latestB.status === 'EXPIRED' || (Boolean(bEnd) && bEnd <= todayStr);

            if (isExpiredOrToday && bEnd) {
                seenUsers.add(userId);
                results.push({
                    booking: {
                        ...latestB,
                        endDate: bEnd,
                        startDate: bStart || latestB.startDate
                    },
                    user
                });
            }
        });

        // 4. Fallback for members with no booking rows but an explicit past/today expiryDate on their user record
        (users || []).forEach(u => {
            if (!u || !u.id || u.role !== Role.USER) return;
            if (seenUsers.has(u.id) || usersWithActiveFutureRenewal.has(u.id)) return;
            const uExp = toISTDateStr(u.expiryDate);
            if (uExp && uExp.length === 10 && uExp <= todayStr) {
                const isTemp = (u as any).memberstypetp === 'TEMPORARY' || (u as any).isTemporary;
                const dummyBooking: any = {
                    id: `exp-${u.id}`,
                    userId: u.id,
                    seatId: u.assignedSeat || '',
                    seatNumber: u.assignedSeat || '',
                    startDate: toISTDateStr(u.joinedDate) || todayStr,
                    endDate: uExp,
                    amount: Number((u as any).feeAmount || (u as any).paidAmount || 0),
                    status: 'EXPIRED',
                    bookingType: isTemp ? 'TEMPORARY' : 'MEMBERSHIP',
                    memberstypetp: isTemp ? 'TEMPORARY' : 'PERMANENT',
                    shift: u.shift,
                    timeSlot: u.timeSlot
                };
                results.push({ booking: dummyBooking, user: u });
            }
        });

        return results.filter(item => {
            if (!item.user) return false;
            if (!sTermLower) return true;
            const nameMatch = String(item.user.name || '').toLowerCase().includes(sTermLower);
            const phoneMatch = String(item.user.phone || '').includes(sTermLower);
            const seatMatch = String(item.booking?.seatNumber || item.booking?.seatId || item.user?.assignedSeat || '').toLowerCase().includes(sTermLower);
            return nameMatch || phoneMatch || seatMatch;
        }).sort((a, b) => {
            const endA = String(a.booking?.endDate || '');
            const endB = String(b.booking?.endDate || '');
            return endB.localeCompare(endA);
        });
    }, [bookings, users, userByIdMap, sTerm]);


    // 5. Pending Extension Requests
    const pendingExtensions = useMemo(() => {
        return (extensionRequests || []).filter(req => req && req.status === 'PENDING')
            .filter(req => String(req.userName || '').toLowerCase().includes(sTerm))
            .sort((a, b) => {
                const timeA = a?.timestamp ? new Date(a.timestamp).getTime() : 0;
                const timeB = b?.timestamp ? new Date(b.timestamp).getTime() : 0;
                return timeB - timeA;
            });
    }, [extensionRequests, sTerm]);

    // 6. Today's Income Breakdown
    const todayIncomeSplit = useMemo(() => {
        const today = new Date().toISOString().split('T')[0];
        const todayBookings = (bookings || []).filter(b => b && b.status === 'APPROVED' && String(b.timestamp || '').startsWith(today));
        
        const normal: any[] = [];
        const extensions: any[] = [];

        todayBookings.forEach(b => {
            if (!b) return;
            const user = userByIdMap.get(b.userId);
            const item = { booking: b, user };
            if (b.id && (String(b.id).startsWith('b-ext-') || (b.bookingType === 'RENEWAL' && b.durationMonths === 0))) {
                extensions.push(item);
            } else {
                normal.push(item);
            }
        });

        const todayExtensions = (extensionRequests || []).filter(req => 
            req && req.status === 'APPROVED' && String(req.timestamp || '').startsWith(today)
        );

        todayExtensions.forEach(req => {
            const user = userByIdMap.get(req.userId);
            const pseudoBooking: any = {
                id: req.id, userId: req.userId, seatId: 'EXT-VIRTUAL',
                startDate: req.currentEndDate, endDate: req.newEndDate,
                amount: req.amount, receiptNo: req.receiptNo || `EXT-${req.id.slice(-4)}`,
                status: 'APPROVED', bookingType: 'RENEWAL', timestamp: req.timestamp,
                paymentMode: req.paymentMode || 'CASH', durationMonths: 0,
                approvedBy: req.approvedBy
            };
            extensions.push({ booking: pseudoBooking, user });
        });

        const sortByTime = (a: any, b: any) => {
            const timeA = a.booking?.timestamp ? new Date(a.booking.timestamp).getTime() : 0;
            const timeB = b.booking?.timestamp ? new Date(b.booking.timestamp).getTime() : 0;
            return timeB - timeA;
        };

        return { normal: normal.sort(sortByTime), extensions: extensions.sort(sortByTime) };
    }, [bookings, users, extensionRequests]);

    const normalTotal = useMemo(() => (todayIncomeSplit.normal || []).reduce((acc, curr) => acc + getBookingPaidAmount(curr?.booking), 0), [todayIncomeSplit]);
    const extensionTotal = useMemo(() => (todayIncomeSplit.extensions || []).reduce((acc, curr) => acc + getBookingPaidAmount(curr?.booking), 0), [todayIncomeSplit]);
    
    // 7. Duplicate Transactions Count
    const duplicateCount = useMemo(() => {
        const allRefs: string[] = [];
        (bookings || []).forEach(b => { if (b && b.upiReference) allRefs.push(String(b.upiReference).trim().toUpperCase()); });
        (extensionRequests || []).forEach(r => { if (r && r.upiReference) allRefs.push(String(r.upiReference).trim().toUpperCase()); });
        const counts: Record<string, number> = {};
        allRefs.forEach(ref => { counts[ref] = (counts[ref] || 0) + 1; });
        return Object.values(counts).filter(c => c > 1).length;
    }, [bookings, extensionRequests]);

    // 8. Active Occupancy List
    const liveOccupancy = useMemo(() => {
        const sTermLower = sTerm.trim().toLowerCase();
        return (seats || []).filter(s => s && s.status !== 'ACTIVE' && s.status !== 'MAINTENANCE')
            .map(s => {
                const user = (s.currentUserId ? userByIdMap.get(s.currentUserId) : null) || { name: s.tempUserName || 'Visitor', id: 'temp' };
                const latestB = s.currentUserId ? latestTimestampBookingByUser.get(s.currentUserId) : undefined;
                return { seat: s, user, scanTime: latestB?.timestamp || s.tempExpiry || '0' };
            })
            .filter(item => {
                if (!sTermLower) return true;
                return String(item.user?.name || '').toLowerCase().includes(sTermLower);
            })
            .sort((a, b) => (b.scanTime ? new Date(b.scanTime).getTime() : 0) - (a.scanTime ? new Date(a.scanTime).getTime() : 0));
    }, [seats, userByIdMap, latestTimestampBookingByUser, sTerm]);

    const activeWifis = useMemo(() => {
        return (broadcasts || [])
            .filter(b => {
                const isNotExpired = !b.expiryDate || new Date(b.expiryDate) > new Date();
                return b.type === 'WIFI' && isNotExpired;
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
                    cleanMessage: cleanMessage || 'High speed WiFi Network Connection'
                };
            })
            .filter(b => b.wifiName);
    }, [broadcasts]);

    const isOfferApplied = (b: Booking) => {
        const amt = Number(b.amount || 0);
        return (amt > 0 && amt % 400 !== 0 && amt % 250 !== 0);
    };

    const todayStr = useMemo(() => new Date().toISOString().split('T')[0], []);
    const todayExpiredMembersCount = useMemo(() => {
        return bookings.filter(b => b.endDate?.split('T')[0] === todayStr && b.status !== 'CANCELLED').length;
    }, [bookings, todayStr]);

    const pendingInstallmentsCount = useMemo(() => {
        return (bookings || []).filter(b => {
            if (!b) return false;
            const st = String(b.status || '').toUpperCase();
            if (st === 'CANCELLED' || st === 'REJECTED') return false;
            const total = Number(b.totalFeeAmount || b.amount || 0);
            const paid = Number(b.paidAmount ?? b.amount ?? 0);
            const due = Number(b.dueAmount ?? Math.max(0, total - paid));
            return Boolean(b.hasInstallments || Number(b.dueAmount || 0) > 0 || (b.installments && b.installments.length > 0)) && due > 0;
        }).length;
    }, [bookings]);

    // Persist Dashboard KPI Snapshot in Local Cache non-blockingly for instant cross-session resilience
    useEffect(() => {
        const timer = setTimeout(() => {
            try {
                localStorage.setItem('s100_admin_dashboard_kpi_cache_v1', JSON.stringify({
                    totalSeats: occupancyStats.totalSeats,
                    occupied: occupancyStats.occupied,
                    available: occupancyStats.available,
                    activeMembersCount,
                    todayExpiredMembersCount,
                    todayRevenue: normalTotal + extensionTotal,
                    updatedAt: Date.now()
                }));
            } catch {}
        }, 120);
        return () => clearTimeout(timer);
    }, [occupancyStats, activeMembersCount, todayExpiredMembersCount, normalTotal, extensionTotal]);

    const headerClass = "text-[10px] font-black uppercase tracking-[0.2em] mb-4 flex items-center justify-between opacity-50";

    if (!currentUser) return null;

    return (
        <div className="space-y-3 sm:space-y-4 animate-in fade-in duration-300 pb-28 sm:pb-20">
            <AlertDialog config={dialogConfig} onClose={() => setDialogConfig({...dialogConfig, isOpen: false})} theme={theme} />
            
            {isBroadcastManagerOpen && (
                <React.Suspense fallback={null}>
                    <BroadcastManager 
                        theme={theme} 
                        currentUser={currentUser} 
                        broadcast={editingBroadcast}
                        onRefresh={onRefresh} 
                        onClose={() => {
                            setIsBroadcastManagerOpen(false);
                            setEditingBroadcast(undefined);
                        }} 
                    />
                </React.Suspense>
            )}


            {isAdminConfigOpen ? (
                <div className="space-y-6">
                    <Button variant="outline" onClick={() => setIsAdminConfigOpen(false)} className="mb-4">
                        <ArrowRight className="w-4 h-4 rotate-180 mr-2" /> Back to Dashboard
                    </Button>
                    <AdminCabinManager theme={theme} users={users} seats={seats} onRefresh={onRefresh} currentUser={currentUser} />
                </div>
            ) : (
                <>
                {/* DASHBOARD CUSTOMIZER MODAL */}
                <DashboardWidgetCustomizerModal
                    isOpen={isCustomizerOpen}
                    onClose={() => setIsCustomizerOpen(false)}
                    config={widgetConfig}
                    onChange={(newCfg) => setWidgetConfig(newCfg)}
                    theme={theme}
                />

                {/* MODERN EXECUTIVE BENTO HEADER, KPI STRIP & SMART SECTION TABS */}
                <AdminBentoHeaderDeck
                    theme={theme}
                    currentUser={currentUser}
                    opsConfig={opsConfig}
                    occupancyStats={occupancyStats}
                    activeMembersCount={activeMembersCount}
                    todayExpiredMembersCount={todayExpiredMembersCount}
                    normalTotal={normalTotal}
                    extensionTotal={extensionTotal}
                    todayIncomeCount={todayIncomeSplit.normal.length + todayIncomeSplit.extensions.length}
                    pendingExtensionsCount={pendingExtensions.length}
                    expiredMembersCount={expiredMembers.length}
                    pendingInstallmentsCount={pendingInstallmentsCount}
                    revenueData={revenueData}
                    search={search}
                    setSearch={setSearch}
                    searchMatches={searchMatches}
                    activeSection={activeSection}
                    onSelectSection={handleSelectSection}
                    showVisualCharts={showVisualCharts}
                    onToggleVisualCharts={handleToggleVisualCharts}
                    areAllMinimized={areAllMinimized}
                    onToggleCollapseAll={handleToggleCollapseAll}
                    activeWidgetsCount={activeWidgetsCount}
                    onOpenOpsCustomizer={() => setIsOpsCustomizerOpen(true)}
                    onOpenWidgetCustomizer={() => setIsCustomizerOpen(true)}
                    setActiveTab={setActiveTab}
                    onAddMember={onAddMember}
                />

                {/* GRAPHICAL ANALYTICS DECK — MOUNTED ONLY IN OVERVIEW OR ALL WHEN ENABLED */}
                {(activeSection === 'OVERVIEW' || activeSection === 'ALL') && showVisualCharts && (
                    <AdminGraphicalAnalyticsDeck
                        theme={theme}
                        seats={seats}
                        bookings={bookings}
                        users={users}
                        revenueData={revenueData}
                        chartFilterType={chartFilterType}
                        setChartFilterType={setChartFilterType}
                        occupancyStats={occupancyStats}
                        expiredMembers={expiredMembers}
                        normalTotal={normalTotal}
                        extensionTotal={extensionTotal}
                        setActiveTab={setActiveTab}
                        assemblyKey={assemblyKey}
                    />
                )}

                {/* EMPTY SECTION STATE IF USER HID ALL WIDGETS IN THIS TAB */}
                {scopedActiveWidgetsCount === 0 && (
                    <div className={`p-6 sm:p-10 text-center rounded-2xl border border-dashed flex flex-col items-center justify-center space-y-3 ${
                        isDark ? 'border-slate-800 bg-slate-900/40' : 'border-slate-300 bg-slate-50'
                    }`}>
                        <Sliders className="w-8 h-8 text-teal-500 opacity-80" />
                        <div>
                            <h3 className="font-display text-base font-bold">
                                No widgets enabled in {activeSection.toLowerCase()}
                            </h3>
                            <p className="text-xs opacity-65 mt-1 max-w-md mx-auto">
                                Enable widgets for this section or switch to another tab above.
                            </p>
                        </div>
                        <button
                            type="button"
                            onClick={() => setIsCustomizerOpen(true)}
                            className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
                        >
                            <Sliders className="w-3.5 h-3.5" />
                            <span>Configure Widgets</span>
                        </button>
                    </div>
                )}

                {/* RENDER SCOPED WIDGETS FOR THE ACTIVE SMART SECTION */}
                {scopedActiveWidgetsCount > 0 && (
                    <AdminDashboardWidgetsRenderer
                        users={users}
                        bookings={bookings}
                        widgetConfig={widgetConfig}
                        effectiveWidgetOrder={scopedWidgetOrder}
                        theme={theme}
                        currentUser={currentUser}
                        revenueData={revenueData}
                        activeMembersCount={activeMembersCount}
                        occupancyStats={occupancyStats}
                        pendingExtensions={pendingExtensions}
                        duplicateCount={duplicateCount}
                        seats={seats}
                        activeWifis={activeWifis}
                        broadcasts={broadcasts}
                        onRefresh={onRefresh}
                        onAddMember={onAddMember}
                        setActiveTab={setActiveTab}
                        setSelectedSeatForModal={setSelectedSeatForModal}
                        setEditingBroadcast={setEditingBroadcast}
                        setIsBroadcastManagerOpen={setIsBroadcastManagerOpen}
                        setDialogConfig={setDialogConfig}
                        chartFilterType={chartFilterType}
                        setChartFilterType={setChartFilterType}
                        selectedYear={selectedYear}
                        setSelectedYear={setSelectedYear}
                        selectedMonth={selectedMonth}
                        setSelectedMonth={setSelectedMonth}
                        dateRange={dateRange}
                        setDateRange={setDateRange}
                        todayIncomeSplit={todayIncomeSplit}
                        normalTotal={normalTotal}
                        extensionTotal={extensionTotal}
                        expiredMembers={expiredMembers}
                        liveOccupancy={liveOccupancy}
                        minKeyMetrics={minKeyMetrics}
                        setMinKeyMetrics={setMinKeyMetrics}
                        minCabinMap={minCabinMap}
                        setMinCabinMap={setMinCabinMap}
                        minQuickActions={minQuickActions}
                        setMinQuickActions={setMinQuickActions}
                        minRevenuePortfolio={minRevenuePortfolio}
                        setMinRevenuePortfolio={setMinRevenuePortfolio}
                        minTodayLedger={minTodayLedger}
                        setMinTodayLedger={setMinTodayLedger}
                        minFeeInstallments={minFeeInstallments}
                        setMinFeeInstallments={setMinFeeInstallments}
                        minExtensionQueue={minExtensionQueue}
                        setMinExtensionQueue={setMinExtensionQueue}
                        minExpiredRegistry={minExpiredRegistry}
                        setMinExpiredRegistry={setMinExpiredRegistry}
                        minActiveNodes={minActiveNodes}
                        setMinActiveNodes={setMinActiveNodes}
                        minWifiStatus={minWifiStatus}
                        setMinWifiStatus={setMinWifiStatus}
                        minOwnerDiagnostics={minOwnerDiagnostics}
                        setMinOwnerDiagnostics={setMinOwnerDiagnostics}
                        minReceiptBooksWidget={minReceiptBooksWidget}
                        setMinReceiptBooksWidget={setMinReceiptBooksWidget}
                        commandDeckActionIds={customCommandDeckIds}
                        onOpenCommandDeckCustomizer={() => setIsCommandDeckCustomizerOpen(true)}
                        assemblyKey={assemblyKey}
                    />
                )}
 
                </>
            )}

            {selectedSeatForModal && (
                <SeatDetailModal
                    isOpen={!!selectedSeatForModal}
                    onClose={handleCloseSeatModal}
                    seat={selectedSeatForModal}
                    users={users}
                    bookings={bookings}
                    theme={theme}
                    onBook={handleBookSeatModal}
                />
            )}

            <CommandDeckCustomizerModal
                isOpen={isCommandDeckCustomizerOpen}
                onClose={() => setIsCommandDeckCustomizerOpen(false)}
                selectedActionIds={customCommandDeckIds}
                onSave={handleSaveCommandDeck}
                theme={theme}
            />

            {/* OPERATIONS COMMAND CENTRE VIEW CUSTOMIZER MODAL */}
            {isOpsCustomizerOpen && (
                <div className="fixed inset-0 z-[1050] flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-xs animate-in fade-in duration-150">
                    <div className={`w-full max-w-xl rounded-3xl border shadow-2xl overflow-hidden flex flex-col max-h-[90vh] ${
                        isRoyal ? 'bg-[#001033] border-[#D4AF37]/30 text-white' :
                        isLuxury ? 'bg-[#141210] border-amber-500/30 text-amber-50' :
                        isDark ? 'bg-slate-900 border-white/10 text-white' : 'bg-white border-slate-200 text-slate-900'
                    }`}>
                        <div className="p-4 border-b border-black/10 dark:border-white/10 flex items-center justify-between">
                            <div className="flex items-center gap-2.5">
                                <div className="w-9 h-9 rounded-xl bg-amber-500 text-black flex items-center justify-center font-black">
                                    <Sliders className="w-4 h-4" />
                                </div>
                                <div>
                                    <h3 className="text-sm font-black uppercase tracking-tight">
                                        Operations Command Centre Customizer
                                    </h3>
                                    <p className="text-[11px] opacity-70">
                                        {currentUser.name} के लिए सेव्ड लेआउट व KPI सेटिंग्स
                                    </p>
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={() => setIsOpsCustomizerOpen(false)}
                                className="p-1.5 rounded-xl hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
                            >
                                <X className="w-4 h-4" />
                            </button>
                        </div>

                        <div className="p-4 sm:p-5 overflow-y-auto space-y-4 text-xs">
                            {/* 1-Click Presets */}
                            <div className="space-y-1.5">
                                <span className="text-[10px] font-black uppercase tracking-wider opacity-60 block">
                                    1-Click View Presets (त्वरित प्रीसेट)
                                </span>
                                <div className="grid grid-cols-3 gap-2">
                                    {[
                                        { id: 'EXECUTIVE', label: 'Executive Full', desc: 'Banner + Art + All KPIs' },
                                        { id: 'COMPACT_OPS', label: 'Compact Ops', desc: 'Tight Grid, No Art' },
                                        { id: 'MINIMAL_FOCUS', label: 'Minimal Focus', desc: 'Slim Strip + Key KPIs' },
                                    ].map(p => (
                                        <button
                                            key={p.id}
                                            type="button"
                                            onClick={() => handleApplyOpsPreset(p.id as any)}
                                            className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                                                opsConfig.presetName === p.id
                                                    ? 'bg-amber-500 text-black border-amber-600 font-black shadow-sm'
                                                    : 'bg-black/5 dark:bg-white/5 border-black/10 dark:border-white/10 hover:border-amber-500/40'
                                            }`}
                                        >
                                            <div className="text-[11px] font-black">{p.label}</div>
                                            <div className="text-[9.5px] opacity-75 mt-0.5">{p.desc}</div>
                                        </button>
                                    ))}
                                </div>
                            </div>

                            {/* Density Toggle */}
                            <div className="flex items-center justify-between p-3 rounded-2xl bg-black/5 dark:bg-white/5 border border-black/5 dark:border-white/10">
                                <div>
                                    <div className="font-black text-xs">Display Density (घनत्व)</div>
                                    <div className="text-[10px] opacity-65">Comfortable spacing vs Compact operations view</div>
                                </div>
                                <div className="flex items-center gap-1 bg-black/10 dark:bg-black/40 p-1 rounded-xl">
                                    {(['COMFORTABLE', 'COMPACT'] as const).map(d => (
                                        <button
                                            key={d}
                                            type="button"
                                            onClick={() => handleUpdateOpsConfig(prev => ({ ...prev, density: d, presetName: 'CUSTOM' }))}
                                            className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase cursor-pointer transition-all ${
                                                opsConfig.density === d ? 'bg-amber-500 text-black' : 'opacity-70 hover:opacity-100'
                                            }`}
                                        >
                                            {d}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            {/* Command Centre Elements */}
                            <div className="space-y-1.5">
                                <span className="text-[10px] font-black uppercase tracking-wider opacity-60 block">
                                    Command Centre Elements (बैनर व नियंत्रण)
                                </span>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                    {[
                                        { key: 'showExecutiveBanner', label: 'Executive Welcome Banner' },
                                        { key: 'showBannerArtwork', label: 'Hero Artwork Card (बैनर इमेज)' },
                                        { key: 'showQuickSearch', label: 'Quick Member/Seat Search' },
                                        { key: 'showHeaderShortcuts', label: 'Header Action Buttons' },
                                        { key: 'showStatusPillRow', label: 'Operational Status Label' },
                                    ].map(item => (
                                        <label
                                            key={item.key}
                                            className="flex items-center justify-between p-2.5 rounded-xl bg-black/5 dark:bg-white/5 border border-black/5 dark:border-white/10 cursor-pointer"
                                        >
                                            <span className="font-bold text-[11px]">{item.label}</span>
                                            <input
                                                type="checkbox"
                                                checked={Boolean((opsConfig as any)[item.key])}
                                                onChange={(e) => handleUpdateOpsConfig(prev => ({
                                                    ...prev,
                                                    [item.key]: e.target.checked,
                                                    presetName: 'CUSTOM'
                                                }))}
                                                className="w-4 h-4 accent-amber-500 cursor-pointer"
                                            />
                                        </label>
                                    ))}
                                </div>
                            </div>

                            {/* Individual KPI Toggles */}
                            <div className="space-y-1.5">
                                <span className="text-[10px] font-black uppercase tracking-wider opacity-60 block">
                                    Visible KPI Metrics (दिखने वाले KPI कार्ड)
                                </span>
                                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                                    {[
                                        { key: 'totalSeats', label: 'Total Seats' },
                                        { key: 'occupied', label: 'Occupied Seats' },
                                        { key: 'available', label: 'Vacant Seats' },
                                        { key: 'activeMembers', label: 'Active Members' },
                                        { key: 'todayRevenue', label: 'Today Revenue' },
                                        { key: 'pendingActions', label: 'Pending Queue' },
                                    ].map(kpi => (
                                        <label
                                            key={kpi.key}
                                            className="flex items-center justify-between p-2.5 rounded-xl bg-black/5 dark:bg-white/5 border border-black/5 dark:border-white/10 cursor-pointer"
                                        >
                                            <span className="font-bold text-[11px]">{kpi.label}</span>
                                            <input
                                                type="checkbox"
                                                checked={Boolean(opsConfig.visibleKpis[kpi.key as keyof typeof opsConfig.visibleKpis])}
                                                onChange={(e) => handleUpdateOpsConfig(prev => ({
                                                    ...prev,
                                                    visibleKpis: {
                                                        ...prev.visibleKpis,
                                                        [kpi.key]: e.target.checked
                                                    },
                                                    presetName: 'CUSTOM'
                                                }))}
                                                className="w-4 h-4 accent-emerald-500 cursor-pointer"
                                            />
                                        </label>
                                    ))}
                                </div>
                            </div>
                        </div>

                        <div className="p-3.5 border-t border-black/10 dark:border-white/10 flex items-center justify-between gap-2">
                            <button
                                type="button"
                                onClick={() => setOpsConfig(resetOpsCommandCentreConfig(currentUser?.id))}
                                className="px-3 py-2 rounded-xl text-xs font-bold opacity-75 hover:opacity-100 hover:text-rose-500 cursor-pointer"
                            >
                                Reset Default
                            </button>
                            <button
                                type="button"
                                onClick={() => setIsOpsCustomizerOpen(false)}
                                className="px-5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-black text-xs font-black uppercase cursor-pointer shadow-sm"
                            >
                                Save & Close
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
});

export default AdminDashboard;
