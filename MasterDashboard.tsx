import React, { useState, useMemo, useEffect } from 'react';
import { Database, Zap, Settings, ShieldCheck, Globe, Activity, Layout, Edit3, History, ShieldAlert, Key, CreditCard, Shield, ChevronUp, ChevronDown, Sliders, Server, Cpu, Layers } from 'lucide-react';
import { Card, Button, AppTheme, AlertDialog, DialogType, DashboardOverviewSkeleton } from './UI';
import { Log, User, Broadcast, Role } from './types';
import { MockDb } from './services/mockDb';
import BroadcastSection from './src/components/BroadcastSection';
import { lazyWithRetry } from './src/utils/lazyWithRetry';
const BroadcastManager = lazyWithRetry(() => import('./src/components/BroadcastManager'));
import { Megaphone } from 'lucide-react';

interface MasterDashboardProps {
    theme: AppTheme;
    dbStatus: boolean;
    systemStats: any;
    onUpdateAppName: (name: string) => void;
    appName: string;
    logs: Log[];
    users: User[];
    broadcasts: Broadcast[];
    onRefresh: () => void;
    currentUser: User;
}

const MasterDashboard: React.FC<MasterDashboardProps> = ({ 
    theme, dbStatus, systemStats, onUpdateAppName, appName, logs, users, broadcasts, onRefresh, currentUser 
}) => {
    const isLuxury = theme === 'LUXURY';
    const [editMode, setEditMode] = useState(false);
    const [newName, setNewName] = useState(appName);
    const [isBroadcastManagerOpen, setIsBroadcastManagerOpen] = useState(false);
    const [editingBroadcast, setEditingBroadcast] = useState<Broadcast | undefined>(undefined);
    const [dialogConfig, setDialogConfig] = useState<{ 
        isOpen: boolean, type: DialogType, title: string, message: string, onConfirm?: () => void 
    }>({ isOpen: false, type: 'INFO', title: '', message: '' });

    // Cacheable Minimized States
    const [minStatus, setMinStatus] = useState(() => localStorage.getItem('master_min_status') === 'true');
    const [minBroadcast, setMinBroadcast] = useState(() => localStorage.getItem('master_min_broadcast') === 'true');
    const [minBranding, setMinBranding] = useState(() => localStorage.getItem('master_min_branding') === 'true');
    const [minLogs, setMinLogs] = useState(() => localStorage.getItem('master_min_logs') === 'true');
    // Instant zero-lag mount without artificial delay
    const [isLoading, setIsLoading] = useState(false);

    useEffect(() => {
        localStorage.setItem('master_min_status', String(minStatus));
    }, [minStatus]);

    useEffect(() => {
        localStorage.setItem('master_min_broadcast', String(minBroadcast));
    }, [minBroadcast]);

    useEffect(() => {
        localStorage.setItem('master_min_branding', String(minBranding));
    }, [minBranding]);

    useEffect(() => {
        localStorage.setItem('master_min_logs', String(minLogs));
    }, [minLogs]);

    const saveName = () => {
        onUpdateAppName(newName);
        setEditMode(false);
    };

    const recentLogs = useMemo(() => {
        return (logs || []).filter(l => l && l.timestamp).sort((a, b) => {
            const tA = new Date(a.timestamp).getTime();
            const tB = new Date(b.timestamp).getTime();
            return tB - tA;
        }).slice(0, 5);
    }, [logs]);

    const securityScore = useMemo(() => {
        const last24h = new Date(Date.now() - 24 * 60 * 60 * 1000);
        const criticalLogs = (logs || []).filter(l => l && l.timestamp && new Date(l.timestamp) > last24h && (l.action.includes('SECURITY') || l.action.includes('PURGE')));
        if (criticalLogs.length > 5) return { label: 'Attention', color: 'text-amber-500', bg: 'bg-amber-500/10' };
        if (criticalLogs.length > 10) return { label: 'Warning', color: 'text-red-500', bg: 'bg-red-500/10' };
        return { label: 'Optimal', color: 'text-emerald-500', bg: 'bg-emerald-500/10' };
    }, [logs]);

    const getActionIcon = (action: string) => {
        if (action.includes('LOGIN')) return <Key className="w-4 h-4 text-amber-500" />;
        if (action.includes('PAYMENT') || action.includes('ADMISSION')) return <CreditCard className="w-4 h-4 text-emerald-500" />;
        if (action.includes('PURGE') || action.includes('DELETE')) return <ShieldAlert className="w-4 h-4 text-red-500" />;
        return <Zap className="w-4 h-4 text-brand-500" />;
    };

    if (isLoading) {
        return (
            <div className="w-full max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-4 sm:py-6 pb-24">
                <DashboardOverviewSkeleton theme={theme} />
            </div>
        );
    }

    return (
        <div id="master-dashboard-sci-fi" className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500 select-none overflow-x-hidden max-w-full">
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


            {/* SECTION 1: SYSTEM HEALTH NODES (MINIMIZABLE) */}
            <div className="border border-brand-500/10 rounded-2xl p-0.5 bg-black/5 dark:bg-black/20 backdrop-blur-md">
                <div className="flex items-center justify-between px-4 sm:px-5 py-2.5 font-mono text-[11px] font-semibold text-slate-500 dark:text-gray-400">
                    <span className="flex items-center gap-2"><Cpu className="w-4 h-4 text-brand-500" /> SYSTEM CORE SPECTROSCOPY</span>
                    <button 
                        onClick={() => setMinStatus(!minStatus)}
                        className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 dark:bg-white/5 dark:hover:bg-white/10 rounded-lg text-[9px] uppercase font-bold text-brand-600 transition-all flex items-center gap-1 border border-brand-500/10"
                    >
                        {minStatus ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
                        <span>{minStatus ? 'Expand Node' : 'Minimize'}</span>
                    </button>
                </div>
                
                {!minStatus && (
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4 p-3 pt-0.5 animate-in fade-in duration-300">
                        {/* Core Server Node */}
                        <Card theme={theme} className="relative overflow-hidden flex flex-col justify-between p-4 sm:p-4.5 border-l-4 border-l-emerald-500 rounded-2xl shadow-sm hover:shadow-md hover:shadow-emerald-500/10 hover:border-emerald-500/20 hover:-translate-y-0.5 transition-all duration-300">
                            <div className="absolute top-0 right-0 p-3 opacity-5 pointer-events-none">
                                <Server className="w-14 h-14 text-emerald-500" />
                            </div>
                            <div className="flex items-center justify-between z-10">
                                <Database className="w-6 h-6 text-emerald-500" />
                                <span className={`px-2 py-0.5 rounded-full text-[8.5px] font-black uppercase tracking-wider ${dbStatus ? 'bg-emerald-500/10 text-emerald-500 border border-emerald-500/20' : 'bg-red-500/10 text-red-500 border border-red-500/20'}`}>
                                    {dbStatus ? 'LIVE ARCHIVE' : 'PARTIAL LOG'}
                                </span>
                             </div>
                             <div className="mt-3.5 z-10">
                                 <h4 className="text-[9px] font-black uppercase tracking-widest opacity-40">Main DB Synapse</h4>
                                 <p className="text-lg font-black text-current uppercase tracking-tight">Cloud Secure V4.0</p>
                             </div>
                        </Card>

                        {/* Firewalled Shield Node */}
                        <Card theme={theme} className="relative overflow-hidden flex flex-col justify-between p-4 sm:p-4.5 border-l-4 border-l-amber-500 rounded-2xl shadow-sm hover:shadow-md hover:shadow-amber-500/10 hover:border-amber-500/20 hover:-translate-y-0.5 transition-all duration-300">
                            <div className="absolute top-0 right-0 p-3 opacity-5 pointer-events-none">
                                <Layers className="w-14 h-14 text-amber-500" />
                            </div>
                            <div className="flex justify-between items-center z-10">
                                <Activity className="w-6 h-6 text-amber-500" />
                                <span className={`px-2 py-0.5 rounded-full text-[8.5px] font-black uppercase tracking-wider ${securityScore.bg} ${securityScore.color} border border-amber-500/20`}>
                                    {securityScore.label} State
                                </span>
                            </div>
                            <div className="mt-3.5 z-10">
                                <h4 className="text-[9px] font-black uppercase tracking-widest opacity-40">Crypto Sentinel</h4>
                                <p className="text-lg font-black text-current uppercase tracking-tight">Active Pulse Link</p>
                            </div>
                        </Card>

                        {/* Root Master Authority Node */}
                        <Card theme={theme} className="relative overflow-hidden flex flex-col justify-between p-4 sm:p-4.5 border-l-4 border-l-indigo-500 rounded-2xl shadow-sm hover:shadow-md hover:shadow-indigo-500/10 hover:border-indigo-500/20 hover:-translate-y-0.5 transition-all duration-300">
                            <div className="absolute top-0 right-0 p-3 opacity-5 pointer-events-none">
                                <ShieldCheck className="w-14 h-14 text-indigo-500" />
                            </div>
                            <div className="flex items-center justify-between z-10">
                                <Shield className="w-6 h-6 text-indigo-500" />
                                <span className="px-2 py-0.5 rounded-full text-[8.5px] font-black bg-indigo-500/10 text-indigo-600 border border-indigo-500/20 uppercase tracking-wider">
                                    ROOT PRIVILEGE
                                </span>
                            </div>
                            <div className="mt-3.5 z-10">
                                <h4 className="text-[9px] font-black uppercase tracking-widest opacity-40">Master Authority Hub</h4>
                                <p className="text-lg font-black text-current uppercase tracking-tight">Infinite Credentials</p>
                            </div>
                        </Card>
                    </div>
                )}
            </div>
            
            {/* GRID OF COMPLEX CONTROLS */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* SECTION 2: GLOBAL BROADCAST DESPATCH MANAGER (MINIMIZABLE) */}
                <div className="lg:col-span-2">
                    <Card theme={theme} className="p-6 border-t-8 border-t-brand-600 shadow-2xl rounded-3xl overflow-hidden relative">
                        <div className="flex flex-wrap items-center justify-between gap-3 mb-5 pb-3 border-b border-slate-100 dark:border-white/5">
                            <div className="flex items-center gap-3 min-w-0">
                                <div className="p-2.5 sm:p-3 bg-brand-500/10 rounded-2xl shrink-0">
                                    <Megaphone className="w-5 h-5 sm:w-6 sm:h-6 text-brand-600 animate-pulse" />
                                </div>
                                <div className="min-w-0">
                                    <h3 className="text-base sm:text-lg font-black uppercase tracking-tight text-current truncate">Broadcast Dispatch Console</h3>
                                    <p className="text-[10px] opacity-40 font-black uppercase tracking-widest mt-0.5 truncate">Global Communications Matrix</p>
                                </div>
                            </div>
                            <div className="flex items-center gap-2 shrink-0 w-full sm:w-auto justify-between sm:justify-end">
                                <Button theme={theme} onClick={() => setIsBroadcastManagerOpen(true)} className="px-3.5 py-2 text-xs rounded-xl shadow-md border-none uppercase tracking-wider font-extrabold flex items-center gap-1 bg-brand-600 text-white">
                                    <Megaphone className="w-4 h-4 shrink-0" /> NEW DISPATCH
                                </Button>
                                <button 
                                    onClick={() => setMinBroadcast(!minBroadcast)}
                                    className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-white/5 dark:hover:bg-white/10 select-none text-slate-400"
                                >
                                    {minBroadcast ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
                                </button>
                            </div>
                        </div>

                        {!minBroadcast && (
                            <div className="animate-in fade-in duration-300">
                                <BroadcastSection 
                                    broadcasts={broadcasts} 
                                    currentUserRole={currentUser.role} 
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
                            </div>
                        )}
                    </Card>
                </div>

                {/* SECTION 3: APPLIANCE BRANDING & CREDENTIAL LOGS (MINIMIZABLE) */}
                <Card theme={theme} className="p-6 border-t-8 border-t-yellow-600 shadow-2xl rounded-3xl relative overflow-hidden">
                    <div className="flex items-center justify-between mb-6 pb-2 border-b border-slate-100 dark:border-white/5">
                        <div className="flex items-center gap-4">
                            <div className="p-3 bg-amber-500/10 rounded-2xl shrink-0">
                                <Settings className="w-6 h-6 text-amber-500" />
                            </div>
                            <div>
                                <h3 className="text-lg font-black uppercase tracking-tight text-current">Custom Brand Deck</h3>
                                <p className="text-[10px] opacity-40 font-black uppercase tracking-widest mt-0.5">System Identifiers & Suffix Config</p>
                            </div>
                        </div>
                        <button 
                            onClick={() => setMinBranding(!minBranding)}
                            className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-white/5 dark:hover:bg-white/10 text-slate-400"
                        >
                            {minBranding ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
                        </button>
                    </div>

                    {!minBranding && (
                        <div className="space-y-6 animate-in fade-in duration-300">
                            <div>
                                <label className="text-[9px] font-black uppercase tracking-widest opacity-40 mb-2 block px-1">Application Workspace Alias</label>
                                <div className="flex gap-2">
                                    <input 
                                        disabled={!editMode}
                                        type="text" 
                                        value={editMode ? newName : appName}
                                        onChange={(e) => setNewName(e.target.value)}
                                        className={`flex-1 px-5 py-3 rounded-2xl border font-bold outline-none transition-all text-sm ${
                                            isLuxury ? 'bg-neutral-900 border-neutral-800 text-white focus:border-amber-500' : 'bg-gray-50 border-gray-100 focus:border-brand-500'
                                        } ${!editMode ? 'opacity-50' : 'ring-2 ring-brand-500/20 shadow-inner'}`}
                                    />
                                    {editMode ? (
                                        <Button theme={theme} onClick={saveName} className="px-6 rounded-2xl text-xs font-black uppercase tracking-wider bg-brand-600 text-white">SAVE</Button>
                                    ) : (
                                        <Button variant="secondary" theme={theme} onClick={() => setEditMode(true)} className="px-6 rounded-2xl border-none text-xs bg-slate-100 text-slate-700">
                                            <Edit3 className="w-4 h-4 mr-1.5" /> EDIT
                                        </Button>
                                    )}
                                </div>
                            </div>

                            <div className="grid grid-cols-2 gap-4">
                                <div className="p-5 rounded-2xl bg-brand-500/5 border border-brand-500/10 text-center shadow-inner hover:bg-brand-500/10 transition-colors">
                                    <h5 className="text-[9px] font-black uppercase tracking-widest opacity-30 mb-1">Matrix Capacity</h5>
                                    <p className="text-3xl font-black text-brand-600 font-mono tracking-tighter">{systemStats.totalSeats || 0}</p>
                                    <p className="text-[8px] font-bold opacity-40 uppercase tracking-widest">Active Seats</p>
                                </div>
                                <div className="p-5 rounded-2xl bg-brand-500/5 border border-brand-500/10 text-center shadow-inner hover:bg-brand-500/10 transition-colors">
                                    <h5 className="text-[9px] font-black uppercase tracking-widest opacity-30 mb-1">Total Verified ID</h5>
                                    <p className="text-3xl font-black text-brand-600 font-mono tracking-tighter">{systemStats.totalUsers || 0}</p>
                                    <p className="text-[8px] font-bold opacity-40 uppercase tracking-widest">Identities Synced</p>
                                </div>
                            </div>
                        </div>
                    )}
                </Card>

                {/* SECTION 4: REAL TIME TRANSACTION FOOTPRINTS (MINIMIZABLE) */}
                <Card theme={theme} className="p-6 shadow-2xl border-t-8 border-t-indigo-600 rounded-3xl relative overflow-hidden">
                    <div className="flex items-center justify-between mb-6 pb-2 border-b border-slate-100 dark:border-white/5">
                        <div className="flex items-center gap-4">
                            <div className="p-3 bg-indigo-500/10 rounded-2xl shrink-0">
                                <History className="w-6 h-6 text-indigo-500" />
                            </div>
                            <div>
                                <h3 className="text-lg font-black uppercase tracking-tight text-current">Recent Security Logs</h3>
                                <p className="text-[10px] opacity-40 font-black uppercase tracking-widest mt-0.5">Real Time Transactions Footprint</p>
                            </div>
                        </div>
                        <button 
                            onClick={() => setMinLogs(!minLogs)}
                            className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-white/5 dark:hover:bg-white/10 text-slate-400"
                        >
                            {minLogs ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
                        </button>
                    </div>

                    {!minLogs && (
                        <div className="space-y-4 animate-in fade-in duration-300">
                            <div className="space-y-2.5 max-h-[300px] overflow-y-auto pr-1">
                                {recentLogs.map((log) => {
                                    const actor = users.find(u => u.id === log.userId);
                                    return (
                                        <div key={log.id} className="p-3.5 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-100 dark:border-white/5 flex items-center justify-between transition-all hover:bg-indigo-500/5">
                                            <div className="flex items-center gap-3.5 min-w-0">
                                                <div className="shrink-0 p-2 bg-white dark:bg-neutral-900 rounded-lg shadow-sm">{getActionIcon(log.action)}</div>
                                                <div className="min-w-0">
                                                    <p className="text-xs font-black uppercase truncate text-current">{log.action.replace(/_/g, ' ')}</p>
                                                    <p className="text-[9px] font-bold opacity-45 truncate text-slate-500 dark:text-gray-400">{log.details}</p>
                                                </div>
                                            </div>
                                            <div className="text-right shrink-0 ml-4">
                                                <p className="text-[9px] font-mono font-bold text-slate-400">{new Date(log.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</p>
                                                <p className="text-[8px] font-black text-indigo-500 uppercase tracking-wider">@{actor?.username || 'sys'}</p>
                                            </div>
                                        </div>
                                    );
                                })}
                                {recentLogs.length === 0 && <div className="py-12 text-center opacity-20 font-black uppercase text-xs tracking-widest">Matrix Log Port Is Idle</div>}
                            </div>

                            <div className="p-4 rounded-2xl bg-indigo-500/5 border border-indigo-500/10 flex items-start gap-4">
                                <Shield className="w-5 h-5 text-indigo-500 mt-0.5 shrink-0" />
                                <p className="text-[9px] font-black uppercase tracking-wider opacity-60 leading-relaxed text-slate-500 dark:text-gray-400">
                                    COMPLETE SYSTEM FOOTPRINTS ARE PROTECTED AND PERSISTED WITHIN EXCLUSIVE LEVEL-2 CONTROL ENCRYPTIONS.
                                </p>
                            </div>
                        </div>
                    )}
                </Card>
            </div>
        </div>
    );
};

export default MasterDashboard;
