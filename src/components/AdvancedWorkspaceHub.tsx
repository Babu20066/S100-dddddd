import React, { useState, useMemo, useEffect, Suspense, lazy } from 'react';
import { 
  Armchair, ShieldCheck, Sparkles, TrendingUp, UserPlus, 
  Grid, Calendar, Coins, MessageSquare, UserCheck, Zap,
  BookOpen, Clock, Maximize2, AlertTriangle
} from 'lucide-react';
import { AppTheme, UniversalDashboardSkeleton } from '../../UI';
import { User, Seat, Booking, Role, Broadcast, ReceiptBook } from '../../types';
import {
  AutoPaddingMode,
  AUTO_PADDING_CHANGED_EVENT,
  getSavedAutoPaddingMode,
  saveAutoPaddingMode
} from '../utils/optimizedLayoutHelper';

const AdminDashboard = lazy(() => import('../../AdminDashboard'));
const OwnerDashboard = lazy(() => import('../../OwnerDashboard'));
const MemberDashboard = lazy(() => import('../../MemberDashboard'));
const MasterDashboard = lazy(() => import('../../MasterDashboard'));
const GoogleSheetSeatAuditModal = lazy(() => import('./GoogleSheetSeatAuditModal'));

interface AdvancedWorkspaceHubProps {
  theme: AppTheme;
  currentUser: User;
  users: User[];
  seats: Seat[];
  bookings: Booking[];
  receiptBooks: ReceiptBook[];
  broadcasts: Broadcast[];
  extensionRequests: any[];
  onRefresh: () => Promise<void>;
  setActiveTab: (tab: string) => void;
  onAddMember: () => void;
  onReplayIntro: () => void;
  appName: string;
  logs: any[];
  dbStatus: boolean;
  appSettings: any;
  notifications: any[];
  onUpdateAppName: (name: string) => void;
}

type WorkspaceViewMode = 'OPERATIONS' | 'FINANCIAL';

export const AdvancedWorkspaceHub: React.FC<AdvancedWorkspaceHubProps> = React.memo(({
  theme,
  currentUser,
  users,
  seats,
  bookings,
  receiptBooks,
  broadcasts,
  extensionRequests,
  onRefresh,
  setActiveTab,
  onAddMember,
  appName,
  logs,
  dbStatus,
  appSettings,
  notifications,
  onUpdateAppName
}) => {
  const isMaster = currentUser.role === Role.MASTER;
  const isOwner = currentUser.role === Role.OWNER;
  const isMember = currentUser.role === Role.USER;

  const [viewMode, setViewMode] = useState<WorkspaceViewMode>(() => {
    if (isOwner) return 'FINANCIAL';
    return 'OPERATIONS';
  });
  const [showGoogleSheetAuditModal, setShowGoogleSheetAuditModal] = useState(false);
  const [autoPaddingMode, setAutoPaddingMode] = useState<AutoPaddingMode>(() => getSavedAutoPaddingMode());

  useEffect(() => {
    const syncPad = () => setAutoPaddingMode(getSavedAutoPaddingMode());
    window.addEventListener(AUTO_PADDING_CHANGED_EVENT, syncPad);
    return () => window.removeEventListener(AUTO_PADDING_CHANGED_EVENT, syncPad);
  }, []);

  const handleCyclePaddingMode = () => {
    const order: AutoPaddingMode[] = ['AUTO', 'COMPACT', 'NORMAL', 'COMFY', 'ULTRA'];
    const next = order[(order.indexOf(autoPaddingMode) + 1) % order.length];
    setAutoPaddingMode(next);
    saveAutoPaddingMode(next);
  };

  const isDark = theme === 'DARK' || theme === 'LUXURY' || theme === 'ROYAL';
  const isRoyal = theme === 'ROYAL';
  const isLuxury = theme === 'LUXURY';

  const stats = useMemo(() => {
    const totalSeats = seats.length;
    const occupiedSeats = seats.filter(s => s.status === 'BOOKED' || s.status === 'TEMPORARY_BOOKED' || Boolean(s.currentUserId)).length;
    const availableSeats = Math.max(0, totalSeats - occupiedSeats);
    const occupancyRate = totalSeats > 0 ? Math.round((occupiedSeats / totalSeats) * 100) : 0;

    const nowIST = new Date(Date.now() + 5.5 * 60 * 60 * 1000);
    const todayStr = nowIST.toISOString().split('T')[0];

    let overdueCount = 0;
    let expiringTodayCount = 0;
    let pendingApprovalsCount = 0;

    bookings.forEach(b => {
      if (b.status === 'CANCELLED') return;
      if (b.status === 'PENDING') {
        pendingApprovalsCount++;
      }
      const tot = Number(b.totalFeeAmount || b.amount || 0);
      const pd = Number(b.paidAmount !== undefined ? b.paidAmount : (b.amount || 0));
      const due = Number(b.dueAmount !== undefined ? b.dueAmount : Math.max(0, tot - pd));
      if (due > 0 && b.nextDueDate && b.nextDueDate <= todayStr) {
        overdueCount++;
      }
      if (b.status === 'APPROVED' && b.endDate && String(b.endDate).split('T')[0] === todayStr) {
        expiringTodayCount++;
      }
    });

    return {
      totalSeats,
      occupiedSeats,
      availableSeats,
      occupancyRate,
      overdueCount,
      expiringTodayCount,
      pendingApprovalsCount
    };
  }, [seats, bookings]);

  if (isMaster) {
    return (
      <div className="space-y-4">
        <Suspense fallback={<UniversalDashboardSkeleton theme={theme} tab="DASHBOARD" />}>
          <MasterDashboard 
            theme={theme} 
            logs={logs} 
            users={users} 
            dbStatus={dbStatus} 
            appName={appName} 
            onUpdateAppName={onUpdateAppName} 
            systemStats={{ totalSeats: seats.length, totalUsers: users.length }} 
            broadcasts={broadcasts}
            onRefresh={onRefresh}
            currentUser={currentUser}
          />
        </Suspense>
      </div>
    );
  }

  if (isMember) {
    return (
      <div className="space-y-4">
        <Suspense fallback={<UniversalDashboardSkeleton theme={theme} tab="DASHBOARD" />}>
          <MemberDashboard 
            user={currentUser} 
            users={users} 
            seats={seats} 
            bookings={bookings} 
            receiptBooks={receiptBooks}
            theme={theme} 
            onRefresh={onRefresh} 
            notifications={notifications} 
            appSettings={appSettings} 
            setActiveTab={setActiveTab} 
            broadcasts={broadcasts}
          />
        </Suspense>
      </div>
    );
  }

  const cardSurface = isRoyal
    ? 'bg-[#081533] border-[#D4AF37]/30 text-white'
    : isLuxury
      ? 'bg-[#161310] border-amber-500/30 text-amber-50'
      : isDark
        ? 'bg-slate-900 border-slate-800 text-white'
        : 'bg-white border-slate-200 text-slate-900 shadow-xs';

  const quickActions = [
    {
      label: 'New Member',
      sub: 'नया प्रवेश',
      icon: UserPlus,
      onClick: onAddMember,
      style: isDark
        ? 'bg-emerald-500/12 hover:bg-emerald-500/20 border-emerald-500/30 text-emerald-300'
        : 'bg-emerald-50 hover:bg-emerald-100/80 border-emerald-200 text-emerald-800'
    },
    {
      label: 'Renew / Hub',
      sub: 'एक्टिवेशन',
      icon: Zap,
      onClick: () => setActiveTab('MEMBERSHIP_HUB'),
      style: isDark
        ? 'bg-cyan-500/12 hover:bg-cyan-500/20 border-cyan-500/30 text-cyan-300'
        : 'bg-cyan-50 hover:bg-cyan-100/80 border-cyan-200 text-cyan-800'
    },
    {
      label: 'Checking',
      sub: 'QR सत्यापन',
      icon: UserCheck,
      onClick: () => setActiveTab('IDENTITY_VERIFICATION'),
      style: isDark
        ? 'bg-violet-500/12 hover:bg-violet-500/20 border-violet-500/30 text-violet-300'
        : 'bg-violet-50 hover:bg-violet-100/80 border-violet-200 text-violet-800'
    },
    {
      label: 'Seat Map',
      sub: `${stats.availableSeats} Free`,
      icon: Armchair,
      onClick: () => setActiveTab('ALLOCATION'),
      style: isDark
        ? 'bg-teal-500/12 hover:bg-teal-500/20 border-teal-500/30 text-teal-300'
        : 'bg-teal-50 hover:bg-teal-100/80 border-teal-200 text-teal-800'
    },
    {
      label: 'Installments',
      sub: stats.overdueCount > 0 ? `${stats.overdueCount} Due` : 'All Clear',
      icon: Coins,
      onClick: () => setActiveTab('FEE_INSTALLMENTS'),
      style: isDark
        ? 'bg-amber-500/12 hover:bg-amber-500/20 border-amber-500/30 text-amber-300'
        : 'bg-amber-50 hover:bg-amber-100/80 border-amber-200 text-amber-900'
    },
    {
      label: 'Daily Tasks',
      sub: stats.expiringTodayCount > 0 ? `${stats.expiringTodayCount} Today` : 'Outreach',
      icon: Calendar,
      onClick: () => setActiveTab('DAILY_TASKS'),
      style: isDark
        ? 'bg-rose-500/12 hover:bg-rose-500/20 border-rose-500/30 text-rose-300'
        : 'bg-rose-50 hover:bg-rose-100/80 border-rose-200 text-rose-800'
    },
    {
      label: 'WhatsApp',
      sub: 'Bulk Send',
      icon: MessageSquare,
      onClick: () => setActiveTab('WHATSAPP_DISPATCH'),
      style: isDark
        ? 'bg-sky-500/12 hover:bg-sky-500/20 border-sky-500/30 text-sky-300'
        : 'bg-sky-50 hover:bg-sky-100/80 border-sky-200 text-sky-800'
    },
    {
      label: 'Receipts',
      sub: 'रसीद बही',
      icon: BookOpen,
      onClick: () => setActiveTab('RECEIPTS'),
      style: isDark
        ? 'bg-indigo-500/12 hover:bg-indigo-500/20 border-indigo-500/30 text-indigo-300'
        : 'bg-indigo-50 hover:bg-indigo-100/80 border-indigo-200 text-indigo-800'
    },
    {
      label: 'Sheet Audit',
      sub: 'Sync Check',
      icon: ShieldCheck,
      onClick: () => setShowGoogleSheetAuditModal(true),
      style: isDark
        ? 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-200'
        : 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-800'
    },
    {
      label: 'Workspace AI',
      sub: 'Smart Co-Pilot',
      icon: Sparkles,
      onClick: () => setActiveTab('CIRCUIT_BABU'),
      style: isDark
        ? 'bg-purple-500/12 hover:bg-purple-500/20 border-purple-500/30 text-purple-300'
        : 'bg-purple-50 hover:bg-purple-100/80 border-purple-200 text-purple-800'
    }
  ];

  return (
    <div className="space-y-2 sm:space-y-3.5 overflow-x-hidden max-w-full">
      {/* Unified Top Workspace Switcher & Quick Actions */}
      <div className={`p-2 sm:p-3.5 rounded-xl sm:rounded-2xl border ${cardSurface}`}>
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-1.5 sm:gap-2.5">
          <div className="min-w-0">
            <div className="flex items-center justify-between sm:justify-start gap-1.5 flex-nowrap min-w-0">
              <h3 className="font-display text-[13px] sm:text-base font-extrabold tracking-tight truncate">
                Workspace Command Hub
              </h3>
              <div className="flex items-center gap-1 shrink-0">
                <span className={`text-[9px] sm:text-[10px] font-bold px-1.5 py-0.5 rounded uppercase tracking-wide whitespace-nowrap ${
                  isRoyal ? 'bg-[#D4AF37]/20 text-[#FFE885]' :
                  isLuxury ? 'bg-amber-500/20 text-amber-300' :
                  isDark ? 'bg-teal-500/20 text-teal-300' : 'bg-teal-50 text-teal-700 border border-teal-200'
                }`}>
                  {currentUser.role}
                </span>
                <button
                  type="button"
                  onClick={handleCyclePaddingMode}
                  title="Auto-Padding Mode: Click to cycle (Auto / Compact / Normal / Comfy / Ultra)"
                  className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded border text-[9px] sm:text-[10px] font-mono font-bold whitespace-nowrap cursor-pointer transition-colors ${
                    isDark
                      ? 'bg-cyan-500/10 border-cyan-500/30 text-cyan-300 hover:bg-cyan-500/20'
                      : 'bg-cyan-50 border-cyan-200 text-cyan-700 hover:bg-cyan-100'
                  }`}
                >
                  <Maximize2 className="w-2.5 h-2.5 shrink-0" />
                  <span>Pad: {autoPaddingMode}</span>
                </button>
              </div>
            </div>
            
            <div className={`flex items-center gap-1.5 sm:gap-2.5 text-[10.5px] sm:text-xs mt-1 font-medium overflow-x-auto no-scrollbar whitespace-nowrap ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
              <span className="shrink-0">
                <span className="sm:hidden">Occ:</span>
                <span className="hidden sm:inline">Occupancy:</span>{' '}
                <strong className="font-mono tabular-nums text-emerald-600 dark:text-emerald-400">{stats.occupancyRate}%</strong>
              </span>
              <span className="opacity-40 shrink-0">·</span>
              <span className="shrink-0">
                <span className="sm:hidden">Free:</span>
                <span className="hidden sm:inline">Available:</span>{' '}
                <strong className="font-mono tabular-nums text-teal-600 dark:text-teal-400">{stats.availableSeats}</strong>/{stats.totalSeats}
              </span>
              <span className="opacity-40 shrink-0">·</span>
              <span className="shrink-0">
                <span className="sm:hidden">Used:</span>
                <span className="hidden sm:inline">Occupied:</span>{' '}
                <strong className="font-mono tabular-nums text-indigo-600 dark:text-indigo-400">{stats.occupiedSeats}</strong>
              </span>
              {stats.overdueCount > 0 && (
                <>
                  <span className="opacity-40 shrink-0">·</span>
                  <button
                    type="button"
                    onClick={() => setActiveTab('FEE_INSTALLMENTS')}
                    className="text-amber-600 dark:text-amber-400 font-bold font-mono tabular-nums hover:underline cursor-pointer shrink-0"
                  >
                    {stats.overdueCount} Overdue
                  </button>
                </>
              )}
              {stats.expiringTodayCount > 0 && (
                <>
                  <span className="opacity-40 shrink-0">·</span>
                  <button
                    type="button"
                    onClick={() => setActiveTab('DAILY_TASKS')}
                    className="text-rose-500 font-bold font-mono tabular-nums hover:underline cursor-pointer shrink-0"
                  >
                    {stats.expiringTodayCount} Expire Today
                  </button>
                </>
              )}
            </div>
          </div>

          <div className={`grid grid-cols-2 md:flex items-center gap-1 p-0.5 sm:p-1 rounded-lg sm:rounded-xl border w-full md:w-auto shrink-0 ${
            isDark ? 'bg-white/5 border-white/10' : 'bg-slate-100 border-slate-200'
          }`}>
            <button
              type="button"
              onClick={() => setViewMode('OPERATIONS')}
              className={`h-7 sm:h-9 px-2.5 sm:px-3.5 py-1 rounded-md sm:rounded-lg text-[11px] sm:text-xs font-bold transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer ${
                viewMode === 'OPERATIONS'
                  ? isRoyal
                    ? 'bg-[#D4AF37] text-slate-950'
                    : isLuxury
                      ? 'bg-amber-500 text-slate-950'
                      : 'bg-teal-600 text-white'
                  : isDark ? 'text-slate-300 hover:text-white' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Grid className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
              <span>Operations</span>
            </button>

            <button
              type="button"
              onClick={() => setViewMode('FINANCIAL')}
              className={`h-7 sm:h-9 px-2.5 sm:px-3.5 py-1 rounded-md sm:rounded-lg text-[11px] sm:text-xs font-bold transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer ${
                viewMode === 'FINANCIAL'
                  ? isRoyal
                    ? 'bg-[#D4AF37] text-slate-950'
                    : isLuxury
                      ? 'bg-amber-500 text-slate-950'
                      : 'bg-teal-600 text-white'
                  : isDark ? 'text-slate-300 hover:text-white' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <TrendingUp className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
              <span>Financials</span>
            </button>
          </div>
        </div>

        {/* High-Priority Live Ops Bar (Approvals / Today Expiries / Dues) */}
        {(stats.pendingApprovalsCount > 0 || stats.expiringTodayCount > 0 || stats.overdueCount > 0) && (
          <div className={`mt-1.5 pt-1.5 sm:mt-2.5 sm:pt-2.5 border-t flex items-center gap-1.5 overflow-x-auto no-scrollbar whitespace-nowrap ${isDark ? 'border-white/10' : 'border-slate-200'}`}>
            <span className="text-[9.5px] sm:text-[10px] font-black uppercase tracking-wider opacity-65 flex items-center gap-1 shrink-0">
              <AlertTriangle className="w-2.5 h-2.5 sm:w-3 sm:h-3 text-amber-500 shrink-0" />
              Priority:
            </span>
            {stats.pendingApprovalsCount > 0 && (
              <button
                type="button"
                onClick={() => setActiveTab('APPROVALS')}
                className="px-2 py-0.5 sm:px-2.5 sm:py-1 rounded-md sm:rounded-lg bg-orange-500/15 border border-orange-500/35 text-orange-600 dark:text-orange-300 text-[10px] sm:text-[11px] font-bold hover:bg-orange-500/25 cursor-pointer shrink-0 whitespace-nowrap"
              >
                {stats.pendingApprovalsCount} Approvals →
              </button>
            )}
            {stats.expiringTodayCount > 0 && (
              <button
                type="button"
                onClick={() => setActiveTab('DAILY_TASKS')}
                className="px-2 py-0.5 sm:px-2.5 sm:py-1 rounded-md sm:rounded-lg bg-rose-500/15 border border-rose-500/35 text-rose-600 dark:text-rose-300 text-[10px] sm:text-[11px] font-bold hover:bg-rose-500/25 cursor-pointer shrink-0 whitespace-nowrap"
              >
                <Clock className="w-2.5 h-2.5 sm:w-3 sm:h-3 inline mr-1" />
                {stats.expiringTodayCount} Expiring Today →
              </button>
            )}
            {stats.overdueCount > 0 && (
              <button
                type="button"
                onClick={() => setActiveTab('FEE_INSTALLMENTS')}
                className="px-2 py-0.5 sm:px-2.5 sm:py-1 rounded-md sm:rounded-lg bg-amber-500/15 border border-amber-500/35 text-amber-700 dark:text-amber-300 text-[10px] sm:text-[11px] font-bold hover:bg-amber-500/25 cursor-pointer shrink-0 whitespace-nowrap"
              >
                {stats.overdueCount} Overdue →
              </button>
            )}
          </div>
        )}

        {/* High-Contrast Quick Actions Single Line Horizontal Scroll */}
        <div className={`flex flex-row items-center gap-1.5 sm:gap-2 mt-1.5 pt-1.5 sm:mt-3 sm:pt-3 border-t overflow-x-auto custom-scrollbar shrink-0 ${isDark ? 'border-white/10' : 'border-slate-200'}`}>
          {quickActions.map((act) => (
            <button
              key={act.label}
              type="button"
              onClick={act.onClick}
              className={`min-h-[34px] sm:min-h-[42px] sm:min-w-[138px] px-2 sm:px-3 py-1 sm:py-1.5 rounded-lg sm:rounded-xl border transition-all active:scale-[0.98] flex items-center gap-1.5 sm:gap-2 cursor-pointer text-left shrink-0 ${act.style}`}
            >
              <act.icon className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
              <div className="min-w-0">
                <span className="text-[10.5px] sm:text-xs font-bold block whitespace-nowrap leading-tight">{act.label}</span>
                <span className="text-[9px] sm:text-[10px] opacity-75 block whitespace-nowrap leading-tight">{act.sub}</span>
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* Active Dashboard Perspective */}
      <Suspense fallback={<UniversalDashboardSkeleton theme={theme} tab="DASHBOARD" />}>
        {viewMode === 'OPERATIONS' ? (
          <AdminDashboard 
            theme={theme} 
            users={users} 
            bookings={bookings} 
            seats={seats} 
            broadcasts={broadcasts}
            extensionRequests={extensionRequests}
            onRefresh={onRefresh}
            currentUser={currentUser}
            setActiveTab={setActiveTab}
            onAddMember={onAddMember}
          />
        ) : (
          <OwnerDashboard 
            theme={theme} 
            receiptBooks={receiptBooks} 
            onRefresh={onRefresh} 
            adminId={currentUser.id} 
            users={users} 
            seats={seats} 
            bookings={bookings} 
            currentUserRole={currentUser.role} 
            broadcasts={broadcasts}
            currentUser={currentUser}
          />
        )}
      </Suspense>

      {showGoogleSheetAuditModal && (
        <Suspense fallback={null}>
          <GoogleSheetSeatAuditModal
            isOpen={showGoogleSheetAuditModal}
            onClose={() => setShowGoogleSheetAuditModal(false)}
            currentUser={currentUser}
            onRefreshData={onRefresh}
          />
        </Suspense>
      )}
    </div>
  );
});
