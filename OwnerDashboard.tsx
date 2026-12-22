
import React, { useState, useMemo, useEffect } from 'react';
import { 
    Wallet, PlusCircle, Book, Lock, Unlock, DollarSign, TrendingUp, 
    Receipt, Bot, Zap, ShieldCheck, Users, Activity, Loader2, Sparkles, AlertCircle,
    UserPlus, UserCheck, UserX, UserMinus, LayoutGrid, Trash2, Shield, AlertTriangle, CheckCircle, BookOpen,
    Hash, FileText, Clock, Settings, ChevronUp, ChevronDown, Filter
} from 'lucide-react';
import { Card, Button, Badge, AppTheme, AlertDialog, DialogType } from './UI';
import { ReceiptBook, User, Seat, Booking, Role, Broadcast } from './types';
import { MockDb } from './services/mockDb';
import BroadcastSection from './src/components/BroadcastSection';
import { lazyWithRetry } from './src/utils/lazyWithRetry';
const BroadcastManager = lazyWithRetry(() => import('./src/components/BroadcastManager'));
import AdminCabinManager from './AdminCabinManager';
import { Megaphone } from 'lucide-react';
import { getCachedDashboardWidgetConfig, DashboardWidgetConfig } from './src/components/DashboardWidgetCustomizer';
import { getBookingPaidAmount } from './src/utils/bookingHelper';

interface OwnerDashboardProps {
    theme: AppTheme;
    receiptBooks: ReceiptBook[];
    onRefresh: () => void;
    adminId: string;
    users: User[];
    seats: Seat[];
    bookings: Booking[];
    currentUserRole: Role;
    broadcasts: Broadcast[];
    currentUser: User;
}

const OwnerDashboard: React.FC<OwnerDashboardProps> = React.memo(({ 
    theme, receiptBooks, onRefresh, adminId, users, seats, bookings, currentUserRole, broadcasts, currentUser
}) => {
    const [activeTab, setActiveTab] = useState<'OVERVIEW' | 'ADMIN_CONFIG'>('OVERVIEW');
    const [newBookName, setNewBookName] = useState('');
    const [newBookType, setNewBookType] = useState<'NORMAL' | 'EXTENSION'>('NORMAL');
    const [isPurgeEnabled, setIsPurgeEnabled] = useState(false);
    const [isBroadcastManagerOpen, setIsBroadcastManagerOpen] = useState(false);
    const [editingBroadcast, setEditingBroadcast] = useState<Broadcast | undefined>(undefined);
    const [widgetConfig, setWidgetConfig] = useState<DashboardWidgetConfig>(() => getCachedDashboardWidgetConfig());
    const isLuxury = theme === 'LUXURY';
    const isMaster = currentUserRole === Role.MASTER;
    const isOwner = currentUserRole === Role.OWNER;
    const isAdmin = currentUserRole === Role.ADMIN;

    const [dialogConfig, setDialogConfig] = useState<{ 
        isOpen: boolean, type: DialogType, title: string, message: string, onConfirm?: () => void 
    }>({ isOpen: false, type: 'INFO', title: '', message: '' });

    // Minimize and filter states for Diagnostics overview
    const [minStatsGrid, setMinStatsGrid] = useState(() => localStorage.getItem('owner_min_stats_grid') === 'true');
    const [statsFilter, setStatsFilter] = useState<'ALL' | 'TODAY' | 'THIS_MONTH'>('ALL');
    const [isFilterDropdownOpen, setIsFilterDropdownOpen] = useState(false);

    useEffect(() => { localStorage.setItem('owner_min_stats_grid', String(minStatsGrid)); }, [minStatsGrid]);

    const registryData = useMemo(() => {
        const now = new Date();
        const startOfToday = new Date();
        startOfToday.setHours(0,0,0,0);
        const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

        let filteredUsers = users || [];
        let filteredBookings = bookings || [];

        if (statsFilter === 'TODAY') {
            filteredUsers = (users || []).filter(u => u && u.joinedDate && new Date(u.joinedDate) >= startOfToday);
            filteredBookings = (bookings || []).filter(b => b && b.timestamp && new Date(b.timestamp) >= startOfToday);
        } else if (statsFilter === 'THIS_MONTH') {
            filteredUsers = (users || []).filter(u => u && u.joinedDate && new Date(u.joinedDate) >= startOfMonth);
            filteredBookings = (bookings || []).filter(b => b && b.timestamp && new Date(b.timestamp) >= startOfMonth);
        }

        const members = filteredUsers.filter(u => u && u.role === Role.USER);
        const total = members.length;
        const pending = members.filter(u => u && u.status === 'PENDING').length;

        const activePlans = new Set(
            filteredBookings.filter(b => b && b.status === 'APPROVED' && b.endDate && new Date(b.endDate) > now).map(b => b.userId)
        ).size;

        const expired = members.filter(u => {
            if (!u || u.status !== 'ACTIVE') return false;
            const userBookings = filteredBookings.filter(b => b && b.userId === u.id && b.status === 'APPROVED');
            if (userBookings.length === 0) return false; 
            return !userBookings.some(b => b && b.endDate && new Date(b.endDate) > now);
        }).length;

        return { total, pending, activePlans, expired };
    }, [users, bookings, statsFilter]);

    const matrixLoad = useMemo(() => {
        const total = (seats || []).length || 1;
        const occupied = (seats || []).filter(s => s.status === 'BOOKED').length;
        const percent = Math.round((occupied / total) * 100);
        return { percent, occupied, total };
    }, [seats]);

    const handleCreateBook = () => {
        if (!newBookName.trim()) return;
        setDialogConfig({
            isOpen: true,
            type: 'CONFIRM',
            title: 'Register New Book',
            message: `Initialize "${newBookName}" as a new ${newBookType === 'EXTENSION' ? 'Extension' : 'Normal'} financial registry?`,
            onConfirm: async () => {
                await MockDb.createReceiptBook(newBookName, adminId, newBookType);
                setNewBookName('');
                setNewBookType('NORMAL');
                onRefresh();
            }
        });
    };

    const toggleBook = (id: string, currentStatus: string) => {
        const nextStatus = currentStatus === 'OPEN' ? 'CLOSED' : 'OPEN';
        setDialogConfig({
            isOpen: true,
            type: 'CONFIRM',
            title: nextStatus === 'OPEN' ? 'Open for Referral?' : 'Close Registry?',
            message: nextStatus === 'OPEN' 
                ? 'This book will become selectable for new membership payments.' 
                : 'Closing this book will hide it from the activation forms. Historical records remain safe.',
            onConfirm: async () => {
                await MockDb.setReceiptBookStatus(id, nextStatus);
                onRefresh();
            }
        });
    };

    const handleDeleteBook = async (id: string, name: string) => {
        const hindiMsg = `
सावधान: आप रसीद बुक "${name}" को डिलीट करने जा रहे हैं। 

चेतावनी: बुक डिलीट करने से इसमें मौजूद सभी रसीद रिकॉर्ड और फाइनेंशियल डेटा हमेशा के लिए मिट जाएगा।

IRREVERSIBLE: All registry logs in this book will be purged.

क्या आप वास्तव में इसे हटाना चाहते हैं?
        `.trim();
        
        setDialogConfig({
            isOpen: true,
            type: 'CONFIRM',
            title: 'Registry Purge Alert',
            message: hindiMsg,
            onConfirm: async () => {
                await MockDb.deleteRecord('RECEIPT_BOOKS', id);
                onRefresh();
            }
        });
    };

    return (
        <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500 overflow-x-hidden max-w-full">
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


            {/* TAB NAVIGATION */}
            <div className="grid grid-cols-2 sm:inline-flex items-center gap-1.5 sm:gap-2 p-1 bg-gray-100 dark:bg-white/5 rounded-xl w-full sm:w-fit">
                <button 
                    onClick={() => setActiveTab('OVERVIEW')}
                    className={`px-3 sm:px-4 py-2 rounded-lg text-xs font-black uppercase tracking-wider transition-all text-center ${activeTab === 'OVERVIEW' ? 'bg-white dark:bg-white/10 shadow-sm text-brand-600' : 'opacity-50 hover:opacity-100'}`}
                >
                    Overview
                </button>
                <button 
                    onClick={() => setActiveTab('ADMIN_CONFIG')}
                    className={`px-3 sm:px-4 py-2 rounded-lg text-xs font-black uppercase tracking-wider transition-all flex items-center justify-center gap-2 ${activeTab === 'ADMIN_CONFIG' ? 'bg-white dark:bg-white/10 shadow-sm text-brand-600' : 'opacity-50 hover:opacity-100'}`}
                >
                    <Settings className="w-3 h-3 shrink-0" /> <span className="truncate">Admin Config</span>
                </button>
            </div>

            {activeTab === 'ADMIN_CONFIG' ? (
                <AdminCabinManager theme={theme} users={users} seats={seats} onRefresh={onRefresh} currentUser={currentUser} />
            ) : (
                <>
                    <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 px-2">
                <div className="flex items-center gap-3">
                    <div className="p-3 rounded-2xl bg-brand-600 text-white shadow-lg shadow-brand-500/20">
                        <Megaphone className="w-6 h-6" />
                    </div>
                    <div>
                        <h3 className="text-xl font-black uppercase tracking-tight">Broadcast Hub</h3>
                        <p className="text-[10px] font-black opacity-40 uppercase tracking-widest">Global Communication Control</p>
                    </div>
                </div>
                <Button theme={theme} onClick={() => setIsBroadcastManagerOpen(true)} className="w-full sm:w-auto px-8 rounded-2xl shadow-xl">
                    <Megaphone className="w-4 h-4" /> New Broadcast
                </Button>
            </div>

            <BroadcastSection 
                broadcasts={broadcasts} 
                currentUserRole={currentUserRole} 
                currentUserId={currentUser.id}
                theme={theme} 
                onEdit={(b) => {
                    setEditingBroadcast(b);
                    setIsBroadcastManagerOpen(true);
                }}
                onDelete={async (id) => {
                    setDialogConfig({
                        isOpen: true,
                        type: 'CONFIRM',
                        title: 'Delete Broadcast',
                        message: 'Are you sure you want to permanently remove this communication protocol?',
                        onConfirm: async () => {
                            await MockDb.deleteBroadcast(id);
                            onRefresh();
                        }
                    });
                }}
            />

            {/* SYSTEM DIAGNOSTICS MATRIX */}
            {widgetConfig.ownerDiagnostics && (
                <div className={`p-4 rounded-3xl border border-brand-500/10 ${isLuxury ? 'bg-neutral-900/40' : 'bg-slate-50/30'}`}>
                    <div className="flex items-center justify-between mb-4 px-1">
                        <div className="flex items-center gap-1.5 text-[10px] font-mono font-bold text-slate-500 dark:text-gray-400">
                            <Activity className="w-4 h-4 text-indigo-500 animate-pulse" />
                            <span className="uppercase tracking-widest font-black">SYSTEM DIAGNOSTICS MATRIX</span>
                            {statsFilter !== 'ALL' && (
                                <span className="ml-2 px-2 py-0.5 bg-indigo-500/10 text-indigo-500 text-[8px] font-black uppercase rounded-md tracking-wider">
                                    {statsFilter === 'TODAY' ? 'Today' : 'This Month'}
                                </span>
                            )}
                        </div>
                        <div className="flex items-center gap-2 relative">
                            {/* Selector/Filter Dropdown Toggle with Filter Icon */}
                            <button 
                                onClick={() => setIsFilterDropdownOpen(!isFilterDropdownOpen)} 
                                className={`p-2 rounded-lg border border-brand-500/10 text-[9px] uppercase font-black tracking-wider flex items-center gap-1 hover:bg-slate-50 dark:hover:bg-white/5 bg-white dark:bg-white/5 ${statsFilter !== 'ALL' ? 'text-indigo-600 border-indigo-500/30 font-extrabold' : 'text-slate-500 dark:text-gray-300'}`}
                                title="Filter stats period"
                            >
                                <Filter className="w-3.5 h-3.5" />
                                <span className="hidden sm:inline">Filter</span>
                            </button>

                            {isFilterDropdownOpen && (
                                <div className="absolute right-0 top-10 z-50 p-1.5 bg-white dark:bg-neutral-950 rounded-xl border border-gray-200 dark:border-neutral-800 shadow-2xl w-40 space-y-1 animate-in fade-in duration-100">
                                    <p className="text-[8px] font-black uppercase opacity-40 px-2 py-1 tracking-wider border-b border-gray-100 dark:border-white/5 mb-1">Timeframe Span</p>
                                    {[
                                        { key: 'ALL', label: 'Lifetime' },
                                        { key: 'TODAY', label: 'Today (24h)' },
                                        { key: 'THIS_MONTH', label: 'This Month' }
                                    ].map((opt) => (
                                        <button
                                            key={opt.key}
                                            onClick={() => {
                                                setStatsFilter(opt.key as any);
                                                setIsFilterDropdownOpen(false);
                                            }}
                                            className={`w-full font-black text-[10px] uppercase tracking-wide text-left px-2.5 py-1.5 rounded-lg transition-all ${statsFilter === opt.key ? 'bg-indigo-600 text-white' : 'hover:bg-slate-50 dark:hover:bg-white/5 text-slate-700 dark:text-gray-300'}`}
                                        >
                                            {opt.label}
                                        </button>
                                    ))}
                                </div>
                            )}

                            {/* Minimize toggle button */}
                            <button 
                                onClick={() => setMinStatsGrid(!minStatsGrid)} 
                                className="px-2.5 py-2 bg-white dark:bg-white/5 rounded-lg border border-brand-500/10 text-[9px] uppercase font-black tracking-wider flex items-center gap-1 hover:bg-slate-50 dark:hover:bg-white/5 text-slate-500 dark:text-gray-300"
                                title={minStatsGrid ? 'Expand Matrix' : 'Minimize Matrix'}
                            >
                                {minStatsGrid ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
                                <span className="hidden sm:inline">{minStatsGrid ? 'EXPAND' : 'MINIMIZE'}</span>
                            </button>
                        </div>
                    </div>

                    {!minStatsGrid && (
                        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 animate-in fade-in duration-350">
                            <Card theme={theme} className="relative overflow-hidden group border-2 border-brand-500/20 shadow-2xl">
                                <div className="absolute top-0 right-0 p-6 opacity-5 group-hover:opacity-10 transition-opacity">
                                    <LayoutGrid className="w-20 h-20 text-brand-600" />
                                </div>
                                <div className="relative z-10 space-y-4">
                                    <div className="flex items-center gap-2 mb-4">
                                        <Users className="w-4 h-4 text-brand-500" />
                                        <h4 className="text-[10px] font-black uppercase tracking-[0.2em] opacity-50">Registry Overview</h4>
                                    </div>
                                    <div className="grid grid-cols-2 gap-4">
                                        <div className="p-4 rounded-2xl bg-indigo-500/5 border border-indigo-500/10">
                                            <p className="text-2xl font-black text-indigo-600 leading-none">{registryData.total}</p>
                                            <p className="text-[8px] font-black uppercase opacity-40 mt-1 tracking-widest">Total Nodes</p>
                                        </div>
                                        <div className="p-4 rounded-2xl bg-amber-500/5 border border-amber-500/10">
                                            <p className="text-2xl font-black text-amber-600 leading-none">{registryData.pending}</p>
                                            <p className="text-[8px] font-black uppercase opacity-40 mt-1 tracking-widest">Pending Auth</p>
                                        </div>
                                        <div className="p-4 rounded-2xl bg-emerald-500/5 border border-emerald-500/10">
                                            <p className="text-2xl font-black text-emerald-600 leading-none">{registryData.activePlans}</p>
                                            <p className="text-[8px] font-black uppercase opacity-40 mt-1 tracking-widest">Active Plans</p>
                                        </div>
                                        <div className="p-4 rounded-2xl bg-red-500/5 border border-red-500/10">
                                            <p className="text-2xl font-black text-red-600 leading-none">{registryData.expired}</p>
                                            <p className="text-[8px] font-black uppercase opacity-40 mt-1 tracking-widest">Expired Plans</p>
                                        </div>
                                    </div>
                                </div>
                            </Card>

                            <Card theme={theme} className="relative overflow-hidden border-2 border-emerald-500/10">
                                <h4 className="text-[10px] font-black uppercase tracking-[0.2em] opacity-40 mb-4 flex items-center gap-2">
                                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" /> Matrix Security
                                </h4>
                                <div className="space-y-5">
                                    <div className="flex justify-between items-end">
                                        <div>
                                            <p className="text-3xl font-black text-emerald-600 leading-none">{registryData.total - registryData.pending}</p>
                                            <p className="text-[8px] font-black uppercase mt-1 tracking-widest">Verified Members</p>
                                        </div>
                                        <div className="text-right">
                                            <p className="text-xl font-black text-brand-500 leading-none">100%</p>
                                            <p className="text-[8px] font-black uppercase opacity-40 mt-1 tracking-widest">Cloud Sync</p>
                                        </div>
                                    </div>
                                    <div className="h-2 w-full bg-gray-100 rounded-full overflow-hidden">
                                        <div className="h-full bg-emerald-500" style={{ width: `${((registryData.total - registryData.pending) / (registryData.total || 1)) * 100}%` }}></div>
                                    </div>
                                </div>
                            </Card>

                            <Card theme={theme} className="relative overflow-hidden border-2 border-indigo-500/10">
                                <h4 className="text-[10px] font-black uppercase tracking-[0.2em] opacity-40 mb-4 flex items-center gap-2">
                                    <Activity className="w-3.5 h-3.5 text-indigo-500" /> Occupancy Load
                                </h4>
                                <div className="flex items-center justify-between gap-6">
                                    <div className="relative">
                                        <svg className="w-20 h-20 -rotate-90">
                                            <circle cx="40" cy="40" r="34" fill="transparent" stroke="currentColor" strokeWidth="6" className="text-gray-100" />
                                            <circle cx="40" cy="40" r="34" fill="transparent" stroke="currentColor" strokeWidth="6" 
                                                strokeDasharray={2 * Math.PI * 34} 
                                                strokeDashoffset={2 * Math.PI * 34 * (1 - matrixLoad.percent / 100)}
                                                className="text-indigo-600 transition-all duration-1000" />
                                        </svg>
                                        <div className="absolute inset-0 flex items-center justify-center">
                                            <span className="text-lg font-black text-indigo-600">{matrixLoad.percent}%</span>
                                        </div>
                                    </div>
                                    <div className="flex-1 space-y-3">
                                        <p className="text-xs font-black text-current tracking-tight">{matrixLoad.percent > 80 ? 'Heavy Capacity' : 'Stable Ops'}</p>
                                        <span className="text-[10px] font-black uppercase tracking-widest">{matrixLoad.total - matrixLoad.occupied} Nodes Available</span>
                                    </div>
                                </div>
                            </Card>
                        </div>
                    )}
                </div>
            )}

            {widgetConfig.receiptBooksWidget && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <Card theme={theme} className="flex flex-col p-8 sm:p-10 shadow-xl border-t-4 border-brand-500">
                    <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between mb-10 gap-6">
                        <div className="flex items-center gap-4">
                            <div className={`p-3 rounded-2xl ${isLuxury ? 'bg-amber-900/20 text-amber-50' : 'bg-brand-50 text-brand-600'}`}>
                                <BookOpen className="w-8 h-8" />
                            </div>
                            <div>
                                <h3 className="font-black text-2xl uppercase tracking-tighter">Financial Books</h3>
                                <p className="text-[10px] font-bold opacity-40 uppercase tracking-widest">Registry Referral Management</p>
                            </div>
                        </div>
                        
                        {/* FEATURE GATE: Masters and Owners can initialize new books */}
                        {(isMaster || isOwner) && (
                            <div className="flex flex-col sm:flex-row gap-3 w-full sm:w-auto">
                                <div className="flex flex-col sm:flex-row gap-2 w-full sm:w-auto">
                                    <input 
                                        type="text" 
                                        placeholder="Book Name..." 
                                        value={newBookName}
                                        onChange={(e) => setNewBookName(e.target.value)}
                                        className={`px-4 py-2.5 rounded-2xl border text-xs font-bold outline-none transition-all w-full sm:w-48 ${isLuxury ? 'bg-neutral-800 border-neutral-700 text-white focus:border-amber-500' : 'bg-white dark:bg-neutral-800 border-gray-300 dark:border-neutral-700 text-slate-900 dark:text-white focus:ring-1 focus:ring-brand-500'}`}
                                    />
                                    <select
                                        value={newBookType}
                                        onChange={(e) => setNewBookType(e.target.value as 'NORMAL' | 'EXTENSION')}
                                        className={`px-3 py-2.5 rounded-2xl border text-xs font-bold outline-none transition-all w-full sm:w-36 ${isLuxury ? 'bg-neutral-800 border-neutral-700 text-white focus:border-amber-500' : 'bg-white dark:bg-neutral-800 border-gray-300 dark:border-neutral-700 text-slate-900 dark:text-white focus:ring-1 focus:ring-brand-500'}`}
                                    >
                                        <option value="NORMAL">NORMAL BOOK</option>
                                        <option value="EXTENSION">EXTENSION BOOK</option>
                                    </select>
                                </div>
                                <Button theme={theme} onClick={handleCreateBook} className="py-2.5 px-6 rounded-2xl shadow-xl font-black text-xs uppercase tracking-widest">Register Book</Button>
                            </div>
                        )}
                    </div>

                    <div className="space-y-4 flex-1 overflow-y-auto max-h-[500px] pr-3 custom-scrollbar">
                        {(receiptBooks || []).length > 0 ? (receiptBooks || []).map((book, idx) => {
                            // Calculate Stats for this specific book
                            const bookBookings = (bookings || []).filter(b => b.receiptBookId === book.id && b.status === 'APPROVED');
                            const totalEntries = bookBookings.length;
                            const todayStr = new Date().toISOString().split('T')[0];
                            const todayEntries = bookBookings.filter(b => (b.timestamp || b.startDate).startsWith(todayStr)).length;

                            return (
                            <div key={book.id} className={`p-5 sm:p-6 rounded-[24px] border-2 flex flex-col sm:flex-row items-start sm:items-center justify-between transition-all group shadow-sm ${
                                book.status === 'OPEN' 
                                ? (isLuxury ? 'border-amber-500/30 bg-neutral-900/90 text-white' : 'border-emerald-500/30 bg-white dark:bg-neutral-900 text-slate-900 dark:text-white') 
                                : (isLuxury ? 'border-neutral-800 bg-neutral-950/60 text-slate-400 opacity-70' : 'border-slate-200 dark:border-neutral-800 bg-slate-50 dark:bg-neutral-950/60 text-slate-600 dark:text-slate-400 opacity-75')
                            }`}>
                                <div className="flex items-center gap-4 sm:gap-5 mb-4 sm:mb-0">
                                    <div className={`w-12 h-12 rounded-2xl flex items-center justify-center font-black ${
                                        book.status === 'OPEN' ? 'bg-brand-600 text-white shadow-lg' : 'bg-slate-200 dark:bg-neutral-800 text-slate-600 dark:text-slate-400'
                                    }`}>
                                        <Book className="w-6 h-6" />
                                    </div>
                                    <div className="space-y-1.5">
                                        <div className="flex items-center gap-2">
                                            <p className="font-black text-base sm:text-lg uppercase tracking-tight leading-none text-slate-900 dark:text-white">{book.name}</p>
                                            {book.type === 'EXTENSION' && (
                                                <span className="px-2 py-0.5 rounded-md bg-amber-500/10 text-amber-600 dark:text-amber-400 text-[8px] font-black uppercase tracking-widest border border-amber-500/20">Extension</span>
                                            )}
                                        </div>
                                        <div className="flex flex-wrap items-center gap-2">
                                            <div className="flex items-center gap-1 bg-slate-100 dark:bg-white/10 px-2 py-0.5 rounded-lg border border-slate-200 dark:border-white/10">
                                                <FileText className="w-2.5 h-2.5 opacity-50" />
                                                <span className="text-[9px] font-black uppercase text-slate-700 dark:text-slate-300">Total: {totalEntries}</span>
                                            </div>
                                            <div className={`flex items-center gap-1 px-2 py-0.5 rounded-lg border ${todayEntries > 0 ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-600 dark:text-emerald-400 font-bold' : 'bg-slate-100 dark:bg-white/10 border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-400'}`}>
                                                <Clock className="w-2.5 h-2.5 opacity-50" />
                                                <span className="text-[9px] font-black uppercase">Today: {todayEntries}</span>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                                
                                <div className="flex items-center gap-3 w-full sm:w-auto justify-between sm:justify-end border-t sm:border-t-0 pt-4 sm:pt-0 border-slate-100 dark:border-white/10">
                                    <Badge status={book.status} />
                                    
                                    <div className="flex gap-2">
                                        {/* Status Toggle: Master & Owner can open/close to decide referral */}
                                        {(isMaster || isOwner) && (
                                            <button 
                                                onClick={() => toggleBook(book.id, book.status)}
                                                className={`p-2.5 rounded-xl transition-all shadow-sm ${
                                                    book.status === 'OPEN' 
                                                    ? 'bg-red-100 dark:bg-red-950/60 text-red-600 dark:text-red-400 hover:bg-red-600 hover:text-white border border-red-200 dark:border-red-500/30' 
                                                    : 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-600 hover:text-white border border-emerald-200 dark:border-emerald-500/30'
                                                }`}
                                                title={book.status === 'OPEN' ? 'Close Registry' : 'Refer This Book'}
                                            >
                                                <span className="flex items-center justify-center">
                                                    {book.status === 'OPEN' ? <Lock className="w-4 h-4" /> : <Unlock className="w-4 h-4" />}
                                                </span>
                                            </button>
                                        )}

                                        {/* Owner/Master Purge Unlock Control */}
                                        {(isOwner || isMaster) && (
                                            <button 
                                                onClick={() => {
                                                    if (!isPurgeEnabled) {
                                                        setIsPurgeEnabled(true);
                                                        setTimeout(() => setIsPurgeEnabled(false), 5000); // Auto-lock after 5s
                                                    } else {
                                                        handleDeleteBook(book.id, book.name);
                                                    }
                                                }}
                                                className={`p-2.5 rounded-xl transition-all shadow-sm ${isPurgeEnabled ? 'bg-red-600 text-white animate-bounce' : 'bg-slate-100 dark:bg-neutral-800 text-slate-500 dark:text-slate-400 hover:text-red-500 border border-slate-200 dark:border-neutral-700'}`}
                                            >
                                                <Trash2 className="w-4 h-4" />
                                            </button>
                                        )}
                                    </div>
                                </div>
                            </div>
                        )}) : (
                            <div className="py-24 text-center opacity-20 border-2 border-dashed rounded-[40px] flex flex-col items-center">
                                <Book className="w-16 h-16 mx-auto mb-4" />
                                <p className="font-black uppercase tracking-[0.3em]">Registry Ledger Empty</p>
                            </div>
                        )}
                    </div>

                    {isPurgeEnabled && (
                        <div className="mt-8 p-4 rounded-2xl bg-red-600 text-white text-center animate-pulse">
                            <p className="text-[10px] font-black uppercase tracking-widest flex items-center justify-center gap-2">
                                <AlertTriangle className="w-4 h-4" /> <span className="text-[11px]">Purge Lock Released. Click trash again to delete.</span>
                            </p>
                        </div>
                    )}
                </Card>

                <Card theme={theme} className="flex flex-col justify-center text-center py-16 sm:py-24 border-t-8 border-t-brand-500 shadow-2xl rounded-[40px]">
                    <div className="mb-10">
                        <div className="w-24 h-24 rounded-[40px] bg-brand-500/10 flex items-center justify-center mx-auto mb-6">
                            <TrendingUp className="w-12 h-12 text-brand-600" />
                        </div>
                        <h3 className="text-5xl font-black tracking-tighter">₹{(bookings || []).filter(b => b.status === 'APPROVED').reduce((acc, curr) => acc + getBookingPaidAmount(curr), 0).toLocaleString()}</h3>
                        <p className="text-[10px] font-black opacity-40 uppercase tracking-[0.5em] mt-3">Total Registry Movement (LTD)</p>
                    </div>
                    
                    <div className="grid grid-cols-2 gap-4 px-8 sm:px-12">
                        <div className="p-5 rounded-[30px] bg-emerald-500/5 border border-emerald-500/10 text-center">
                            <p className="text-[9px] font-black uppercase opacity-40 mb-2">Matrix Health</p>
                            <p className="text-xl font-black text-emerald-600">Stable</p>
                        </div>
                        <div className="p-5 rounded-[30px] bg-indigo-500/5 border border-indigo-500/10 text-center">
                            <p className="text-[9px] font-black uppercase opacity-40 mb-2">Growth Index</p>
                            <p className="text-xl font-black text-brand-600">Optimal</p>
                        </div>
                    </div>
                </Card>
            </div>
            )}
            </>
            )}
        </div>
    );
});

export default OwnerDashboard;
