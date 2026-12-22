import React from 'react';
import {
  Armchair,
  BarChart3,
  Clock,
  Coins,
  Grid,
  IndianRupee,
  Maximize2,
  Minimize2,
  Search,
  Settings,
  Sliders,
  UserPlus,
  Users,
  X,
  Zap
} from 'lucide-react';
import { motion } from 'framer-motion';
import { AppTheme, APP_ICON_URL, DASHBOARD_BANNER_URL } from '../../UI';
import { User } from '../../types';
import { MockDb } from '../../services/mockDb';
import { OpsCommandCentreConfig } from '../utils/commandCentreConfigHelper';
import scifiLibraryPortal from '../assets/images/scifi_library_portal_1795661255784.jpg';

export type AdminBentoSection = 'OVERVIEW' | 'SEATS' | 'FINANCE' | 'QUEUE' | 'ALL';

interface AdminBentoHeaderDeckProps {
  theme: AppTheme;
  currentUser: User;
  opsConfig: OpsCommandCentreConfig;
  occupancyStats: { occupied: number; totalSeats: number; available: number };
  activeMembersCount: number;
  todayExpiredMembersCount: number;
  normalTotal: number;
  extensionTotal: number;
  todayIncomeCount: number;
  pendingExtensionsCount: number;
  expiredMembersCount: number;
  pendingInstallmentsCount?: number;
  revenueData: Array<{ name: string; revenue: number; extensions: number }>;
  search: string;
  setSearch: (val: string) => void;
  searchMatches: User[];
  activeSection: AdminBentoSection;
  onSelectSection: (sec: AdminBentoSection) => void;
  showVisualCharts: boolean;
  onToggleVisualCharts: () => void;
  areAllMinimized: boolean;
  onToggleCollapseAll: () => void;
  activeWidgetsCount: number;
  onOpenOpsCustomizer: () => void;
  onOpenWidgetCustomizer: () => void;
  setActiveTab?: (tab: string) => void;
  onAddMember?: () => void;
}

export const AdminBentoHeaderDeck: React.FC<AdminBentoHeaderDeckProps> = React.memo(({
  theme,
  currentUser,
  opsConfig,
  occupancyStats,
  activeMembersCount,
  todayExpiredMembersCount,
  normalTotal,
  extensionTotal,
  todayIncomeCount,
  pendingExtensionsCount,
  expiredMembersCount,
  pendingInstallmentsCount = 0,
  revenueData,
  search,
  setSearch,
  searchMatches,
  activeSection,
  onSelectSection,
  showVisualCharts,
  onToggleVisualCharts,
  areAllMinimized,
  onToggleCollapseAll,
  activeWidgetsCount,
  onOpenOpsCustomizer,
  onOpenWidgetCustomizer,
  setActiveTab,
  onAddMember
}) => {
  const isRoyal = theme === 'ROYAL';
  const isLuxury = theme === 'LUXURY';
  const isDark = theme === 'DARK' || isRoyal || isLuxury;

  const occPct = occupancyStats.totalSeats > 0
    ? Math.min(100, Math.round((occupancyStats.occupied / occupancyStats.totalSeats) * 100))
    : 0;
  const vacPct = occupancyStats.totalSeats > 0
    ? Math.min(100, Math.round((occupancyStats.available / occupancyStats.totalSeats) * 100))
    : 0;

  const heroRingRadius = 21;
  const heroRingCircumference = 2 * Math.PI * heroRingRadius;
  const heroRingOffset = heroRingCircumference * (1 - occPct / 100);
  const heroAccentHex = isRoyal ? '#D4AF37' : isLuxury ? '#f59e0b' : '#0d9488';

  const surfaceCard = isRoyal
    ? 'bg-[#071535] border-[#D4AF37]/28 text-white shadow-[0_8px_28px_rgba(2,8,28,0.35)]'
    : isLuxury
      ? 'bg-[#171310] border-amber-500/28 text-amber-50 shadow-[0_8px_28px_rgba(8,4,1,0.38)]'
      : isDark
        ? 'bg-slate-900/95 border-slate-800 text-white shadow-sm'
        : 'bg-white border-slate-200/90 text-slate-900 shadow-[0_2px_12px_rgba(15,23,42,0.04)]';

  const podSurface = isRoyal
    ? 'bg-[#071535] border-[#D4AF37]/25 hover:border-[#D4AF37]/60 text-white'
    : isLuxury
      ? 'bg-[#171310] border-amber-500/25 hover:border-amber-500/60 text-amber-50'
      : isDark
        ? 'bg-slate-900/95 border-slate-800 hover:border-slate-700 text-white'
        : 'bg-white border-slate-200/90 hover:border-slate-300 text-slate-900 shadow-[0_1px_4px_rgba(15,23,42,0.03)]';

  const subtleActionBtn = isRoyal
    ? 'bg-white/[0.05] hover:bg-white/[0.11] border-[#D4AF37]/25 text-slate-100'
    : isLuxury
      ? 'bg-white/[0.05] hover:bg-white/[0.11] border-amber-500/25 text-amber-100'
      : isDark
        ? 'bg-slate-800/80 hover:bg-slate-800 border-slate-700 text-slate-200'
        : 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-700';

  const primaryCtaBtn = isRoyal
    ? 'bg-[#D4AF37] hover:bg-[#c59f2c] text-slate-950 shadow-xs'
    : isLuxury
      ? 'bg-amber-500 hover:bg-amber-400 text-slate-950 shadow-xs'
      : 'bg-teal-600 hover:bg-teal-700 text-white shadow-xs';

  const activeTabBg = isRoyal
    ? 'bg-[#D4AF37] text-slate-950 shadow-xs'
    : isLuxury
      ? 'bg-amber-500 text-slate-950 shadow-xs'
      : 'bg-teal-600 text-white shadow-xs';

  const sparkValues = (revenueData || []).slice(-8).map(d => Number(d?.revenue || 0) + Number(d?.extensions || 0));
  const sparkMax = Math.max(1, ...sparkValues);
  const sparkPoints = sparkValues.length > 1
    ? sparkValues.map((val, i) => {
        const x = (i / (sparkValues.length - 1)) * 100;
        const y = 24 - (val / sparkMax) * 20;
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      }).join(' ')
    : '0,20 50,12 100,8';

  const totalPendingQueue = pendingExtensionsCount + todayExpiredMembersCount;
  const compactPad = opsConfig.density === 'COMPACT' ? 'p-2.5 sm:p-3' : 'p-3 sm:p-4';

  const sectionTabs: Array<{ id: AdminBentoSection; label: string; count: number | null }> = [
    { id: 'OVERVIEW', label: 'Overview', count: null },
    { id: 'SEATS', label: 'Seats', count: occupancyStats.occupied },
    { id: 'FINANCE', label: 'Finance & Dues', count: pendingInstallmentsCount > 0 ? pendingInstallmentsCount : todayIncomeCount },
    { id: 'QUEUE', label: 'Expired & Queue', count: pendingExtensionsCount + expiredMembersCount },
    { id: 'ALL', label: 'All', count: activeWidgetsCount }
  ];

  return (
    <div className="space-y-3 sm:space-y-3.5">
      {/* 1. MODERN EXECUTIVE BENTO HERO */}
      {opsConfig.showExecutiveBanner ? (
        <section className={`rounded-2xl border transition-colors ${opsConfig.density === 'COMPACT' ? 'p-3 sm:p-4' : 'p-3.5 sm:p-5'} ${surfaceCard}`}>
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3.5 sm:gap-4">
            <div className="flex-1 min-w-0 space-y-3">
              {/* Identity + Occupancy Ring + View Controls */}
              <div className="flex items-center justify-between gap-2.5">
                <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                  <div className={`w-10 h-10 sm:w-11 sm:h-11 rounded-xl overflow-hidden shrink-0 border ${isRoyal ? 'border-[#D4AF37]/40' : 'border-teal-500/30'}`}>
                    <img
                      src={APP_ICON_URL}
                      onError={(e) => { (e.currentTarget as HTMLImageElement).src = '/app-icon.png'; }}
                      alt="Super 100"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="min-w-0">
                    <h2 className="font-display text-base sm:text-xl font-bold tracking-tight leading-tight truncate">
                      {currentUser.name}
                    </h2>
                    <div className="flex items-center gap-1.5 text-xs opacity-70 font-medium tabular-nums truncate mt-0.5">
                      <span>{occupancyStats.occupied}/{occupancyStats.totalSeats} Occupied</span>
                      <span aria-hidden="true">·</span>
                      <span>{occupancyStats.available} Free</span>
                      <span className="hidden sm:inline" aria-hidden="true">·</span>
                      <span className="hidden sm:inline">{activeMembersCount} Active</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                  <span className={`sm:hidden font-mono text-xs font-bold tabular-nums px-2 py-1 rounded-lg border ${
                    isDark ? 'bg-white/[0.05] border-white/10 text-teal-300' : 'bg-teal-50 border-teal-200 text-teal-700'
                  }`}>
                    {occPct}%
                  </span>

                  <div className={`hidden sm:flex items-center gap-2.5 px-3 py-1.5 rounded-xl border ${
                    isDark ? 'bg-white/[0.03] border-white/10' : 'bg-slate-50 border-slate-200'
                  }`}>
                    <div className="relative w-10 h-10 flex items-center justify-center">
                      <svg viewBox="0 0 52 52" className="w-10 h-10 -rotate-90">
                        <circle
                          cx="26"
                          cy="26"
                          r={heroRingRadius}
                          fill="none"
                          stroke={isDark ? 'rgba(255,255,255,0.12)' : 'rgba(15,23,42,0.1)'}
                          strokeWidth="4"
                        />
                        <circle
                          cx="26"
                          cy="26"
                          r={heroRingRadius}
                          fill="none"
                          stroke={heroAccentHex}
                          strokeWidth="4"
                          strokeLinecap="round"
                          strokeDasharray={heroRingCircumference}
                          strokeDashoffset={heroRingOffset}
                        />
                      </svg>
                      <span className="absolute text-[10px] font-bold font-mono tabular-nums">{occPct}%</span>
                    </div>
                    <div className="leading-tight">
                      <div className="text-[11px] opacity-65 font-medium">Capacity</div>
                      <div className="text-xs font-bold font-mono tabular-nums">
                        {occupancyStats.occupied}/{occupancyStats.totalSeats}
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={onOpenOpsCustomizer}
                    className={`min-h-[40px] min-w-[40px] rounded-xl border transition-colors cursor-pointer flex items-center justify-center active:scale-95 ${subtleActionBtn}`}
                    title="Customize Dashboard View"
                    aria-label="Customize Dashboard View"
                  >
                    <Sliders className="w-4 h-4 text-amber-500" />
                  </button>
                  <button
                    type="button"
                    onClick={onOpenWidgetCustomizer}
                    className={`min-h-[40px] min-w-[40px] rounded-xl border transition-colors cursor-pointer flex items-center justify-center active:scale-95 ${subtleActionBtn}`}
                    title={`Configure Widgets (${activeWidgetsCount}/13)`}
                    aria-label="Configure Widgets"
                  >
                    <Settings className="w-4 h-4 text-teal-500" />
                  </button>
                </div>
              </div>

              {/* Search + Primary Quick Action Row */}
              <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                {opsConfig.showQuickSearch && (
                  <div className="relative flex-1 min-w-0">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 opacity-45" />
                    <input
                      type="text"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Search member, phone, or seat..."
                      className={`w-full min-h-[42px] pl-9 pr-9 py-2 rounded-xl text-xs sm:text-sm font-medium outline-none transition-colors border ${
                        isDark
                          ? 'bg-slate-950/75 border-white/10 text-white placeholder-slate-400 focus:border-teal-400'
                          : 'bg-slate-50 border-slate-200 text-slate-900 placeholder-slate-400 focus:border-teal-500 focus:bg-white'
                      }`}
                    />
                    {search && (
                      <button
                        type="button"
                        onClick={() => setSearch('')}
                        aria-label="Clear search"
                        className="absolute right-2 top-1/2 -translate-y-1/2 opacity-60 hover:opacity-100 p-1.5 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                )}

                {opsConfig.showHeaderShortcuts && (
                  <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar shrink-0 pb-0.5 sm:pb-0">
                    {onAddMember && (
                      <button
                        type="button"
                        onClick={onAddMember}
                        className={`min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-all active:scale-95 cursor-pointer whitespace-nowrap shrink-0 ${primaryCtaBtn}`}
                      >
                        <UserPlus className="w-3.5 h-3.5 shrink-0" />
                        <span>Add Member</span>
                      </button>
                    )}
                    {setActiveTab && (
                      <>
                        <button
                          type="button"
                          onClick={() => setActiveTab('AVAILABILITY')}
                          className={`min-h-[40px] px-3 py-2 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition-all active:scale-95 cursor-pointer whitespace-nowrap shrink-0 ${subtleActionBtn}`}
                        >
                          <Grid className="w-3.5 h-3.5 text-teal-500 shrink-0" />
                          <span>Seats</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setActiveTab('MEMBERSHIP_HUB')}
                          className={`min-h-[40px] px-3 py-2 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition-all active:scale-95 cursor-pointer whitespace-nowrap shrink-0 ${subtleActionBtn}`}
                        >
                          <Zap className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                          <span>Activate</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onSelectSection('FINANCE')}
                          className={`min-h-[40px] px-3 py-2 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition-all active:scale-95 cursor-pointer whitespace-nowrap shrink-0 ${subtleActionBtn}`}
                        >
                          <Coins className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                          <span>Dues</span>
                          {pendingInstallmentsCount > 0 && (
                            <span className="font-mono text-[10.5px] font-bold text-amber-500 tabular-nums">
                              {pendingInstallmentsCount}
                            </span>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => setActiveTab('IDENTITY_VERIFICATION')}
                          className={`min-h-[40px] px-3 py-2 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition-all active:scale-95 cursor-pointer whitespace-nowrap shrink-0 ${subtleActionBtn}`}
                        >
                          <Users className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                          <span>Checking</span>
                        </button>
                      </>
                    )}
                  </div>
                )}
              </div>

              {searchMatches.length > 0 && (
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pt-0.5">
                  <span className="text-[11px] font-medium opacity-60 shrink-0">Matches:</span>
                  {searchMatches.slice(0, 6).map(match => (
                    <button
                      key={match.id}
                      type="button"
                      onClick={() => setActiveTab && setActiveTab('MEMBERS')}
                      className={`min-h-[34px] px-2.5 py-1 rounded-lg border text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors shrink-0 whitespace-nowrap ${subtleActionBtn}`}
                    >
                      <span>{match.name}</span>
                      <span className="font-mono text-[11px] opacity-65 tabular-nums">{match.phone}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {opsConfig.showBannerArtwork && (
              <div className="hidden lg:block lg:w-[240px] xl:w-[280px] aspect-[16/9] rounded-xl overflow-hidden border border-current/15 shrink-0 relative bg-slate-900">
                <img
                  src={(() => {
                    const b = MockDb.getSettings()?.gov?.bannerimg;
                    return (!b || b === 'https://iili.io/fDdUVXR.md.jpg') ? (DASHBOARD_BANNER_URL || scifiLibraryPortal) : b;
                  })()}
                  referrerPolicy="no-referrer"
                  onError={(e) => {
                    const img = e.currentTarget as HTMLImageElement;
                    if (img.src !== scifiLibraryPortal) img.src = scifiLibraryPortal;
                  }}
                  alt="Library Overview"
                  className="w-full h-full object-cover object-center"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-slate-950/80 via-slate-950/20 to-transparent pointer-events-none" />
                <div className="absolute bottom-2 inset-x-3 flex items-center justify-between text-xs font-semibold text-white pointer-events-none">
                  <span>Reading Hall</span>
                  <span className="font-mono tabular-nums">{occupancyStats.available} Free</span>
                </div>
              </div>
            )}
          </div>
        </section>
      ) : (
        <div className={`p-3 rounded-2xl border flex flex-wrap items-center justify-between gap-2.5 ${surfaceCard}`}>
          <div className="flex items-center gap-2 min-w-0 text-xs">
            <span className="font-display text-sm font-bold truncate">{currentUser.name}</span>
            <span aria-hidden="true" className="opacity-40">·</span>
            <span className="opacity-70 font-mono tabular-nums whitespace-nowrap">
              {occupancyStats.occupied}/{occupancyStats.totalSeats} Occupied
            </span>
          </div>
          {opsConfig.showQuickSearch && (
            <div className="relative flex-1 min-w-0 w-full sm:w-auto sm:min-w-[200px] max-w-sm">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 opacity-45" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search member, phone, seat..."
                className={`w-full min-h-[38px] pl-8 pr-8 py-1.5 rounded-xl text-xs font-medium outline-none border ${
                  isDark ? 'bg-slate-950 border-slate-800 text-white' : 'bg-slate-50 border-slate-200 text-slate-900'
                }`}
              />
              {search && (
                <button type="button" onClick={() => setSearch('')} className="absolute right-2.5 top-1/2 -translate-y-1/2 opacity-60 cursor-pointer">
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )}
          <button
            type="button"
            onClick={onOpenOpsCustomizer}
            className="min-h-[38px] px-3 py-1.5 rounded-xl border border-current/15 text-xs font-semibold flex items-center gap-1.5 cursor-pointer hover:bg-current/5 whitespace-nowrap"
          >
            <Sliders className="w-3.5 h-3.5 text-amber-500" />
            <span>Customize</span>
          </button>
        </div>
      )}

      {/* 2. MODERN EXECUTIVE BENTO KPI STRIP */}
      {Object.values(opsConfig.visibleKpis).some(Boolean) && (
        <section aria-label="Key Performance Metrics" className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
          {opsConfig.visibleKpis.totalSeats && (
            <button
              type="button"
              onClick={() => setActiveTab && setActiveTab('AVAILABILITY')}
              className={`${compactPad} rounded-2xl border text-left transition-all active:scale-[0.98] cursor-pointer min-w-0 flex flex-col justify-between ${podSurface}`}
            >
              <div className="flex items-center justify-between gap-1 w-full">
                <span className="text-xs font-medium opacity-65 truncate">Total Seats</span>
                <Armchair className="w-4 h-4 text-indigo-500 shrink-0" />
              </div>
              <div className="font-mono text-xl sm:text-2xl font-bold tabular-nums leading-tight mt-1.5">
                {occupancyStats.totalSeats}
              </div>
              <div className="mt-2 h-1.5 w-full rounded-full bg-indigo-500/15 overflow-hidden">
                <div className="h-full rounded-full bg-indigo-500 transition-all duration-300" style={{ width: `${occPct}%` }} />
              </div>
            </button>
          )}

          {opsConfig.visibleKpis.occupied && (
            <button
              type="button"
              onClick={() => onSelectSection('SEATS')}
              className={`${compactPad} rounded-2xl border text-left transition-all active:scale-[0.98] cursor-pointer min-w-0 flex flex-col justify-between ${podSurface}`}
            >
              <div className="flex items-center justify-between gap-1 w-full">
                <span className="text-xs font-medium opacity-65 truncate">Occupied</span>
                <span className="font-mono text-xs font-semibold text-emerald-500 tabular-nums">{occPct}%</span>
              </div>
              <div className="font-mono text-xl sm:text-2xl font-bold text-emerald-600 dark:text-emerald-400 tabular-nums leading-tight mt-1.5">
                {occupancyStats.occupied}
              </div>
              <div className="text-[11px] opacity-60 mt-1 truncate">View seat map</div>
            </button>
          )}

          {opsConfig.visibleKpis.available && (
            <button
              type="button"
              onClick={() => setActiveTab && setActiveTab('VACANCY_AUDIT_REPORT')}
              className={`${compactPad} rounded-2xl border text-left transition-all active:scale-[0.98] cursor-pointer min-w-0 flex flex-col justify-between ${podSurface}`}
            >
              <div className="flex items-center justify-between gap-1 w-full">
                <span className="text-xs font-medium opacity-65 truncate">Vacant</span>
                <span className="font-mono text-xs font-semibold text-sky-500 tabular-nums">{vacPct}%</span>
              </div>
              <div className="font-mono text-xl sm:text-2xl font-bold text-sky-600 dark:text-sky-400 tabular-nums leading-tight mt-1.5">
                {occupancyStats.available}
              </div>
              <div className="text-[11px] opacity-60 mt-1 truncate">Vacancy audit</div>
            </button>
          )}

          {opsConfig.visibleKpis.activeMembers && (
            <button
              type="button"
              onClick={() => setActiveTab && setActiveTab('MEMBERS')}
              className={`${compactPad} rounded-2xl border text-left transition-all active:scale-[0.98] cursor-pointer min-w-0 flex flex-col justify-between ${podSurface}`}
            >
              <div className="flex items-center justify-between gap-1 w-full">
                <span className="text-xs font-medium opacity-65 truncate">Members</span>
                <Users className="w-4 h-4 text-blue-500 shrink-0" />
              </div>
              <div className="font-mono text-xl sm:text-2xl font-bold text-blue-600 dark:text-blue-400 tabular-nums leading-tight mt-1.5">
                {activeMembersCount}
              </div>
              <div className="text-[11px] opacity-60 mt-1 tabular-nums truncate">
                {todayExpiredMembersCount} exp today
              </div>
            </button>
          )}

          {opsConfig.visibleKpis.todayRevenue && (
            <button
              type="button"
              onClick={() => onSelectSection('FINANCE')}
              className={`${compactPad} rounded-2xl border text-left transition-all active:scale-[0.98] cursor-pointer min-w-0 flex flex-col justify-between ${podSurface}`}
            >
              <div className="flex items-center justify-between gap-1 w-full">
                <span className="text-xs font-medium opacity-65 truncate">Today Revenue</span>
                <IndianRupee className="w-4 h-4 text-amber-500 shrink-0" />
              </div>
              <div className="font-mono text-xl sm:text-2xl font-bold text-amber-600 dark:text-amber-400 tabular-nums leading-tight mt-1.5 truncate">
                ₹{(normalTotal + extensionTotal).toLocaleString()}
              </div>
              <svg viewBox="0 0 100 26" preserveAspectRatio="none" className="w-full h-3 mt-1 overflow-visible" aria-hidden="true">
                <polyline
                  fill="none"
                  stroke="#f59e0b"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  points={sparkPoints}
                />
              </svg>
            </button>
          )}

          {opsConfig.visibleKpis.pendingActions && (
            <button
              type="button"
              onClick={() => onSelectSection('QUEUE')}
              className={`${compactPad} rounded-2xl border text-left transition-all active:scale-[0.98] cursor-pointer min-w-0 flex flex-col justify-between ${podSurface}`}
            >
              <div className="flex items-center justify-between gap-1 w-full">
                <span className="text-xs font-medium opacity-65 truncate">Expired & Queue</span>
                <Clock className="w-4 h-4 text-rose-500 shrink-0" />
              </div>
              <div className="font-mono text-xl sm:text-2xl font-bold text-rose-600 dark:text-rose-400 tabular-nums leading-tight mt-1.5">
                {totalPendingQueue}
              </div>
              <div className="text-[11px] opacity-60 mt-1 tabular-nums truncate">
                {pendingExtensionsCount} ext · {todayExpiredMembersCount} today
              </div>
            </button>
          )}
        </section>
      )}

      {/* 3. SMART ANIMATED TABBED SECTION SWITCHER */}
      <div className={`p-2 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${surfaceCard}`}>
        <div role="tablist" aria-label="Dashboard Sections" className="flex items-center gap-1 overflow-x-auto no-scrollbar">
          {sectionTabs.map(tab => {
            const isActive = activeSection === tab.id;
            return (
              <button
                key={tab.id}
                role="tab"
                aria-selected={isActive}
                type="button"
                onClick={() => onSelectSection(tab.id)}
                className={`relative min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 flex items-center gap-1.5 outline-none ${
                  isActive
                    ? isRoyal || isLuxury
                      ? 'text-slate-950'
                      : 'text-white'
                    : isDark
                      ? 'text-slate-300 hover:bg-white/5 hover:text-white'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                {isActive && (
                  <motion.span
                    layoutId="adminSectionActiveTab"
                    transition={{ type: 'spring', stiffness: 450, damping: 32 }}
                    className={`absolute inset-0 rounded-xl ${activeTabBg}`}
                  />
                )}
                <span className="relative z-10">{tab.label}</span>
                {tab.count !== null && (
                  <span className={`relative z-10 font-mono text-[11px] tabular-nums ${isActive ? 'opacity-90 font-bold' : 'opacity-60'}`}>
                    {tab.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="flex items-center justify-between sm:justify-end gap-1.5 pt-1 sm:pt-0 border-t sm:border-t-0 border-current/10">
          {(activeSection === 'OVERVIEW' || activeSection === 'ALL') && (
            <button
              type="button"
              onClick={onToggleVisualCharts}
              className={`min-h-[38px] px-3 py-1.5 rounded-xl border text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap flex items-center gap-1.5 ${
                showVisualCharts
                  ? isDark
                    ? 'bg-teal-500/15 border-teal-500/35 text-teal-300'
                    : 'bg-teal-50 border-teal-200 text-teal-700'
                  : 'border-current/15 opacity-75 hover:opacity-100'
              }`}
            >
              <BarChart3 className="w-3.5 h-3.5" />
              <span>{showVisualCharts ? 'Hide Charts' : 'Charts'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={onToggleCollapseAll}
            className="min-h-[38px] px-3 py-1.5 rounded-xl border border-current/15 text-xs font-semibold opacity-80 hover:opacity-100 transition-colors cursor-pointer whitespace-nowrap flex items-center gap-1.5"
            title={areAllMinimized ? 'Expand section cards' : 'Compact section cards'}
          >
            {areAllMinimized ? <Maximize2 className="w-3.5 h-3.5" /> : <Minimize2 className="w-3.5 h-3.5" />}
            <span>{areAllMinimized ? 'Expand' : 'Compact'}</span>
          </button>

          {setActiveTab && (
            <button
              type="button"
              onClick={() => setActiveTab('SETTINGS')}
              className="min-h-[38px] px-3 py-1.5 rounded-xl border border-current/15 text-xs font-semibold opacity-80 hover:opacity-100 transition-colors cursor-pointer whitespace-nowrap flex items-center gap-1.5"
              title="Configure Bottom Navigation Menu, Auto Padding & DPI"
            >
              <Sliders className="w-3.5 h-3.5 text-teal-500" />
              <span className="hidden sm:inline">Menu & DPI</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
});

export default AdminBentoHeaderDeck;
