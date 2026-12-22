import React, { useMemo, useState } from 'react';
import {
  AreaChart,
  Area,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import { SafeChartContainer } from './SafeChartContainer';
import {
  BarChart3,
  PieChart as PieChartIcon,
  TrendingUp,
  Building2,
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Coins,
  Armchair,
  Sparkles,
} from 'lucide-react';
import { AppTheme } from '../../UI';
import { Seat, Booking, User } from '../../types';
import { MockDb } from '../../services/mockDb';
import MechaTransformCard from './MechaTransformCard';

export interface AdminGraphicalAnalyticsDeckProps {
  theme: AppTheme;
  seats: Seat[];
  bookings: Booking[];
  users: User[];
  revenueData: Array<{ name: string; revenue: number; extensions: number }>;
  chartFilterType: 'DAILY' | 'MONTHLY' | 'YEARLY' | 'RANGE';
  setChartFilterType: (t: 'DAILY' | 'MONTHLY' | 'YEARLY' | 'RANGE') => void;
  occupancyStats: { occupied: number; totalSeats: number; available: number };
  expiredMembers: Array<{ user?: User; booking?: Booking }>;
  normalTotal: number;
  extensionTotal: number;
  setActiveTab?: (tab: any) => void;
  assemblyKey?: number;
}

const OCCUPANCY_COLORS = {
  permanent: '#6366f1',
  temporary: '#f59e0b',
  vacant: '#10b981',
  maintenance: '#64748b',
};

const toISTDateStr = (raw: any): string => {
  if (!raw) return '';
  const str = String(raw).trim();
  if (!str) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) return str;
  const dmy = str.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
  if (dmy) return `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
  const parsed = new Date(str);
  if (isNaN(parsed.getTime())) return str.split('T')[0];
  return new Date(parsed.getTime() + 5.5 * 60 * 60 * 1000).toISOString().split('T')[0];
};

export const AdminGraphicalAnalyticsDeck: React.FC<AdminGraphicalAnalyticsDeckProps> = React.memo(({
  theme,
  seats,
  bookings,
  revenueData,
  chartFilterType,
  setChartFilterType,
  occupancyStats,
  expiredMembers,
  normalTotal,
  extensionTotal,
  setActiveTab,
  assemblyKey = 0,
}) => {
  const isRoyal = theme === 'ROYAL';
  const isLuxury = theme === 'LUXURY';
  const isDark = theme === 'DARK' || isRoyal || isLuxury;

  const [isCollapsed, setIsCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem('admin_graphical_deck_collapsed') === 'true';
    } catch {
      return false;
    }
  });

  const [activeChartView, setActiveChartView] = useState<'ALL' | 'REVENUE' | 'OCCUPANCY' | 'CABINS'>('ALL');

  const toggleCollapse = () => {
    setIsCollapsed(prev => {
      const next = !prev;
      try {
        localStorage.setItem('admin_graphical_deck_collapsed', String(next));
      } catch {}
      return next;
    });
  };

  // 1. Revenue Chart Series
  const revenueChartSeries = useMemo(() => {
    const slice = (revenueData || []).slice(-10);
    return slice.map(item => ({
      name: String(item.name || '').length > 10 ? String(item.name).slice(0, 10) : String(item.name || ''),
      fullName: String(item.name || ''),
      Admissions: Number(item.revenue || 0),
      Renewals: Number(item.extensions || 0),
      Total: Number(item.revenue || 0) + Number(item.extensions || 0),
    }));
  }, [revenueData]);

  const totalPeriodRevenue = useMemo(
    () => revenueChartSeries.reduce((acc, r) => acc + r.Total, 0),
    [revenueChartSeries]
  );

  // 2. Occupancy Donut Breakdown (Permanent vs Temporary vs Vacant vs Maintenance)
  const occupancyDonutData = useMemo(() => {
    let permanent = 0;
    let temporary = 0;
    let maintenance = 0;
    let vacant = 0;

    (seats || []).forEach(s => {
      if (!s) return;
      if (s.status === 'MAINTENANCE') {
        maintenance++;
      } else if (s.currentUserId) {
        permanent++;
      } else if (s.seattemporaryuserid) {
        temporary++;
      } else if (s.status !== 'ACTIVE') {
        permanent++;
      } else {
        vacant++;
      }
    });

    const data = [
      { name: 'Permanent', value: permanent, color: OCCUPANCY_COLORS.permanent },
      { name: 'Temporary', value: temporary, color: OCCUPANCY_COLORS.temporary },
      { name: 'Vacant', value: vacant, color: OCCUPANCY_COLORS.vacant },
      { name: 'Maintenance', value: maintenance, color: OCCUPANCY_COLORS.maintenance },
    ].filter(d => d.value > 0);

    return {
      data: data.length > 0 ? data : [{ name: 'No Seats', value: 1, color: '#334155' }],
      permanent,
      temporary,
      vacant,
      maintenance,
      rate: occupancyStats.totalSeats > 0
        ? Math.round((occupancyStats.occupied / occupancyStats.totalSeats) * 100)
        : 0,
    };
  }, [seats, occupancyStats]);

  // 3. Cabin-Wise Occupancy Bar Chart
  const cabinChartData = useMemo(() => {
    const map = new Map<string, { cabin: string; Occupied: number; Vacant: number; total: number }>();
    (seats || []).forEach(s => {
      if (!s) return;
      const cid = String(s.cabinId || 'MAIN').replace(/^CABIN-/i, '').trim() || 'MAIN';
      const entry = map.get(cid) || { cabin: `C-${cid}`, Occupied: 0, Vacant: 0, total: 0 };
      entry.total += 1;
      const isOcc = s.status !== 'ACTIVE' || Boolean(s.currentUserId) || Boolean(s.seattemporaryuserid);
      if (isOcc) entry.Occupied += 1;
      else entry.Vacant += 1;
      map.set(cid, entry);
    });
    return Array.from(map.values()).sort((a, b) => a.cabin.localeCompare(b.cabin, undefined, { numeric: true }));
  }, [seats]);

  // 4. Expiry Horizon & Installment Recovery Metrics
  const healthAnalytics = useMemo(() => {
    const todayStr = MockDb.getISTDate().split('T')[0];
    const today = new Date(`${todayStr}T00:00:00`);
    const monthPrefix = todayStr.slice(0, 7);

    const pastStr = (days: number) => {
      const d = new Date(today);
      d.setDate(today.getDate() - days);
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    };

    const p3 = pastStr(3);
    const p7 = pastStr(7);
    const p10 = pastStr(10);

    let todayExp = 0;
    let d3Exp = 0;
    let d7Exp = 0;
    let d10Exp = 0;
    let monthExp = 0;

    (expiredMembers || []).forEach(item => {
      const endStr = toISTDateStr(item?.booking?.endDate || item?.user?.expiryDate);
      if (!endStr) return;
      if (endStr === todayStr) todayExp++;
      if (endStr >= p3 && endStr <= todayStr) d3Exp++;
      if (endStr >= p7 && endStr <= todayStr) d7Exp++;
      if (endStr >= p10 && endStr <= todayStr) d10Exp++;
      if (endStr.startsWith(monthPrefix)) monthExp++;
    });

    // Fee Installment Collection Health
    let instPaid = 0;
    let instDue = 0;
    let overdueCount = 0;

    (bookings || []).forEach(b => {
      if (!b || b.status === 'CANCELLED') return;
      if (b.hasInstallments || (b.dueAmount && b.dueAmount > 0)) {
        const tot = Number(b.totalFeeAmount || b.amount || 0);
        const pd = Number(b.paidAmount !== undefined ? b.paidAmount : (b.amount || 0));
        const due = Number(b.dueAmount !== undefined ? b.dueAmount : Math.max(0, tot - pd));
        instPaid += pd;
        instDue += due;
        if (due > 0 && b.nextDueDate && b.nextDueDate < todayStr) overdueCount++;
      }
    });

    const recoveryPct = instPaid + instDue > 0 ? Math.round((instPaid / (instPaid + instDue)) * 100) : 100;

    return {
      expiryBars: [
        { label: 'Today', count: todayExp, fill: '#f43f5e' },
        { label: '3 Days', count: d3Exp, fill: '#fb7185' },
        { label: '7 Days', count: d7Exp, fill: '#f59e0b' },
        { label: '10 Days', count: d10Exp, fill: '#6366f1' },
        { label: 'Month', count: monthExp, fill: '#14b8a6' },
      ],
      instPaid,
      instDue,
      overdueCount,
      recoveryPct,
    };
  }, [expiredMembers, bookings]);

  const shellClass = isRoyal
    ? 'bg-[#001033]/95 border-[#D4AF37]/35 text-white'
    : isLuxury
      ? 'bg-[#141210]/95 border-amber-500/35 text-amber-50'
      : isDark
        ? 'bg-slate-900/95 border-white/10 text-white'
        : 'bg-white border-slate-200 text-slate-900';

  const subCardClass = isRoyal
    ? 'bg-[#041842]/80 border-[#D4AF37]/20'
    : isLuxury
      ? 'bg-neutral-900/80 border-amber-500/20'
      : isDark
        ? 'bg-slate-950/70 border-white/10'
        : 'bg-slate-50/80 border-slate-200/80';

  const axisTickColor = isDark ? '#94a3b8' : '#475569';
  const gridStroke = isDark ? 'rgba(255,255,255,0.07)' : 'rgba(15,23,42,0.08)';
  const tooltipStyle = {
    backgroundColor: isDark ? '#0f172a' : '#ffffff',
    border: isDark ? '1px solid rgba(255,255,255,0.12)' : '1px solid #e2e8f0',
    borderRadius: '12px',
    fontSize: '11px',
    fontWeight: 700,
    color: isDark ? '#f8fafc' : '#0f172a',
    boxShadow: '0 10px 25px rgba(0,0,0,0.25)',
  };

  const viewSwitcher = !isCollapsed ? (
    <div className="hidden sm:flex items-center gap-1 p-1 rounded-xl bg-black/5 dark:bg-white/5 border border-black/10 dark:border-white/10">
      {([
        { id: 'ALL', label: 'All' },
        { id: 'REVENUE', label: 'Revenue' },
        { id: 'OCCUPANCY', label: 'Seats' },
        { id: 'CABINS', label: 'Cabins' },
      ] as const).map(tab => (
        <button
          key={tab.id}
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setActiveChartView(tab.id);
          }}
          className={`px-2 py-1 rounded-lg text-[10px] font-bold transition-all cursor-pointer whitespace-nowrap ${
            activeChartView === tab.id
              ? isRoyal
                ? 'bg-[#D4AF37] text-slate-950'
                : 'bg-cyan-600 text-white'
              : 'opacity-70 hover:opacity-100'
          }`}
        >
          {tab.label}
        </button>
      ))}
    </div>
  ) : null;

  return (
    <div className="mb-3">
      <MechaTransformCard
        theme={theme}
        title="Graphical Analytics Studio"
        subtitle="Revenue Trends · Occupancy Mix · Cabin Load · Expiry Health"
        accent="cyan"
        icon={<BarChart3 className="w-4 h-4" />}
        isCollapsed={isCollapsed}
        onToggleCollapse={toggleCollapse}
        headerActions={viewSwitcher}
        compactSummary={`₹${(normalTotal + extensionTotal).toLocaleString()} Today · ${occupancyDonutData.rate}% Occupied`}
        assemblyIndex={0}
        assemblyKey={assemblyKey}
      >
        <div className="space-y-3 sm:space-y-4">
          {/* Mobile View Mode Switcher */}
          <div className="grid grid-cols-4 sm:hidden items-center gap-1 p-1 rounded-xl bg-black/5 dark:bg-white/5 border border-black/10 dark:border-white/10">
            {([
              { id: 'ALL', label: 'All' },
              { id: 'REVENUE', label: 'Revenue' },
              { id: 'OCCUPANCY', label: 'Seats' },
              { id: 'CABINS', label: 'Cabins' },
            ] as const).map(tab => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveChartView(tab.id)}
                className={`px-2 py-1 rounded-lg text-[10px] font-bold transition-all cursor-pointer text-center ${
                  activeChartView === tab.id
                    ? isRoyal
                      ? 'bg-[#D4AF37] text-slate-950'
                      : 'bg-cyan-600 text-white'
                    : 'opacity-70 hover:opacity-100'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
          {/* Row 1: Revenue Trend AreaChart + Occupancy Donut */}
          <div className={`grid grid-cols-1 ${activeChartView === 'ALL' ? 'lg:grid-cols-12' : ''} gap-3 sm:gap-4`}>
            {(activeChartView === 'ALL' || activeChartView === 'REVENUE') && (
              <div className={`${activeChartView === 'ALL' ? 'lg:col-span-7' : ''} p-3 sm:p-4 rounded-2xl border min-w-0 overflow-hidden ${subCardClass}`}>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <TrendingUp className="w-4 h-4 text-emerald-500 shrink-0" />
                      <h4 className="text-xs font-black uppercase tracking-wider truncate">
                        Revenue &amp; Renewal Cashflow
                      </h4>
                    </div>
                    <p className="text-[10px] opacity-65 font-mono tabular-nums mt-0.5">
                      Period Total: <strong className="text-emerald-500">₹{totalPeriodRevenue.toLocaleString()}</strong> · Today: <strong>₹{(normalTotal + extensionTotal).toLocaleString()}</strong>
                    </p>
                  </div>

                  {/* Period Filter Pills */}
                  <div className="grid grid-cols-3 sm:flex items-center gap-1 shrink-0">
                    {(['DAILY', 'MONTHLY', 'YEARLY'] as const).map(mode => (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => setChartFilterType(mode)}
                        className={`px-2 py-1 rounded-lg text-[9px] font-black uppercase tracking-wider transition-all cursor-pointer border ${
                          chartFilterType === mode
                            ? 'bg-emerald-600 text-white border-emerald-500 shadow-xs'
                            : 'bg-black/5 dark:bg-white/5 border-transparent opacity-70 hover:opacity-100'
                        }`}
                      >
                        {mode}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="h-[210px] sm:h-[235px] w-full min-w-0">
                  {revenueChartSeries.length === 0 ? (
                    <div className="h-full flex items-center justify-center text-xs font-bold opacity-50">
                      No revenue entries recorded for this period yet
                    </div>
                  ) : (
                    <SafeChartContainer minHeight={210}>
                      <AreaChart data={revenueChartSeries} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                        <defs>
                          <linearGradient id="gradAdminAdmissions" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#10b981" stopOpacity={0.45} />
                            <stop offset="95%" stopColor="#10b981" stopOpacity={0.02} />
                          </linearGradient>
                          <linearGradient id="gradAdminRenewals" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#f59e0b" stopOpacity={0.4} />
                            <stop offset="95%" stopColor="#f59e0b" stopOpacity={0.02} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                        <XAxis
                          dataKey="name"
                          tick={{ fill: axisTickColor, fontSize: 10, fontWeight: 700 }}
                          axisLine={false}
                          tickLine={false}
                        />
                        <YAxis
                          tick={{ fill: axisTickColor, fontSize: 10, fontWeight: 700 }}
                          axisLine={false}
                          tickLine={false}
                          tickFormatter={(v) => (Number(v) >= 1000 ? `₹${(Number(v) / 1000).toFixed(0)}k` : `₹${Number(v) || 0}`)}
                        />
                        <Tooltip
                          contentStyle={tooltipStyle}
                          formatter={(value: any, name: any) => [`₹${Number(value || 0).toLocaleString()}`, String(name ?? '')]}
                        />
                        <Area
                          type="monotone"
                          dataKey="Admissions"
                          stroke="#10b981"
                          strokeWidth={2.5}
                          fill="url(#gradAdminAdmissions)"
                        />
                        <Area
                          type="monotone"
                          dataKey="Renewals"
                          stroke="#f59e0b"
                          strokeWidth={2}
                          fill="url(#gradAdminRenewals)"
                        />
                      </AreaChart>
                    </SafeChartContainer>
                  )}
                </div>

                <div className="flex items-center justify-between gap-2 mt-2 pt-2 border-t border-black/5 dark:border-white/5 text-[10px] font-bold flex-wrap">
                  <div className="flex items-center gap-3">
                    <span className="flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 inline-block" />
                      Admissions
                    </span>
                    <span className="flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-full bg-amber-500 inline-block" />
                      Renewals
                    </span>
                  </div>
                  {setActiveTab && (
                    <button
                      type="button"
                      onClick={() => setActiveTab('FINANCE')}
                      className="text-emerald-500 hover:underline font-black uppercase text-[9.5px] cursor-pointer"
                    >
                      Open Finance Ledger →
                    </button>
                  )}
                </div>
              </div>
            )}

            {(activeChartView === 'ALL' || activeChartView === 'OCCUPANCY') && (
              <div className={`${activeChartView === 'ALL' ? 'lg:col-span-5' : ''} p-3 sm:p-4 rounded-2xl border min-w-0 overflow-hidden flex flex-col justify-between ${subCardClass}`}>
                <div className="flex items-center justify-between gap-2 mb-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <PieChartIcon className="w-4 h-4 text-indigo-500 shrink-0" />
                      <h4 className="text-xs font-black uppercase tracking-wider truncate">
                        Seat Occupancy Mix
                      </h4>
                    </div>
                    <p className="text-[10px] opacity-65 font-mono tabular-nums mt-0.5">
                      {occupancyStats.occupied} Occupied / {occupancyStats.totalSeats} Total Desks
                    </p>
                  </div>
                  {setActiveTab && (
                    <button
                      type="button"
                      onClick={() => setActiveTab('AVAILABILITY')}
                      className="px-2 py-1 rounded-lg bg-indigo-500/15 text-indigo-500 border border-indigo-500/30 text-[9px] font-black uppercase cursor-pointer shrink-0"
                    >
                      Grid →
                    </button>
                  )}
                </div>

                <div className="relative h-[185px] sm:h-[195px] w-full min-w-0">
                  <SafeChartContainer minHeight={185}>
                    <PieChart>
                      <Pie
                        data={occupancyDonutData.data}
                        cx="50%"
                        cy="50%"
                        innerRadius="56%"
                        outerRadius="82%"
                        paddingAngle={3}
                        dataKey="value"
                        stroke="none"
                      >
                        {occupancyDonutData.data.map((entry, idx) => (
                          <Cell key={`occ-cell-${idx}`} fill={entry.color} />
                        ))}
                      </Pie>
                      <Tooltip
                        contentStyle={tooltipStyle}
                        formatter={(value: any, name: any) => [`${Number(value || 0)} seats`, String(name ?? '')]}
                      />
                    </PieChart>
                  </SafeChartContainer>

                  {/* Rotating Tactical Calibration Ring + Center Live Percentage */}
                  <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                    <svg viewBox="0 0 110 110" className="absolute w-24 h-24 mecha-radar-spin opacity-45" aria-hidden="true">
                      <circle cx="55" cy="55" r="48" fill="none" stroke="#22d3ee" strokeWidth="1.2" strokeDasharray="10 8" />
                    </svg>
                    <span className="text-2xl font-black font-mono tabular-nums leading-none">
                      {occupancyDonutData.rate}%
                    </span>
                    <span className="text-[9px] font-bold uppercase tracking-widest opacity-60 mt-1">
                      Occupied
                    </span>
                  </div>
                </div>

                {/* Compact 2x2 Legend Grid */}
                <div className="grid grid-cols-2 gap-1.5 pt-2 border-t border-black/5 dark:border-white/5 text-[10px] font-bold tabular-nums">
                  <div className="flex items-center justify-between px-2 py-1 rounded-lg bg-indigo-500/10 border border-indigo-500/20">
                    <span className="flex items-center gap-1.5 truncate">
                      <span className="w-2 h-2 rounded-full bg-indigo-500 shrink-0" />
                      Perm
                    </span>
                    <span className="font-mono font-black text-indigo-500">{occupancyDonutData.permanent}</span>
                  </div>
                  <div className="flex items-center justify-between px-2 py-1 rounded-lg bg-amber-500/10 border border-amber-500/20">
                    <span className="flex items-center gap-1.5 truncate">
                      <span className="w-2 h-2 rounded-full bg-amber-500 shrink-0" />
                      Temp
                    </span>
                    <span className="font-mono font-black text-amber-500">{occupancyDonutData.temporary}</span>
                  </div>
                  <div className="flex items-center justify-between px-2 py-1 rounded-lg bg-emerald-500/10 border border-emerald-500/20">
                    <span className="flex items-center gap-1.5 truncate">
                      <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
                      Vacant
                    </span>
                    <span className="font-mono font-black text-emerald-500">{occupancyDonutData.vacant}</span>
                  </div>
                  <div className="flex items-center justify-between px-2 py-1 rounded-lg bg-slate-500/10 border border-slate-500/20">
                    <span className="flex items-center gap-1.5 truncate">
                      <span className="w-2 h-2 rounded-full bg-slate-500 shrink-0" />
                      Maint
                    </span>
                    <span className="font-mono font-black text-slate-400">{occupancyDonutData.maintenance}</span>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Row 2: Cabin-Wise Occupancy BarChart + Expiry & Installment Health */}
          {(activeChartView === 'ALL' || activeChartView === 'CABINS') && (
            <div className={`grid grid-cols-1 ${activeChartView === 'ALL' ? 'lg:grid-cols-12' : ''} gap-3 sm:gap-4`}>
              {/* Cabin-Wise Stacked Bar Chart */}
              <div className={`${activeChartView === 'ALL' ? 'lg:col-span-7' : ''} p-3 sm:p-4 rounded-2xl border min-w-0 overflow-hidden ${subCardClass}`}>
                <div className="flex items-center justify-between gap-2 mb-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <Building2 className="w-4 h-4 text-cyan-500 shrink-0" />
                      <h4 className="text-xs font-black uppercase tracking-wider truncate">
                        Cabin-Wise Load Distribution
                      </h4>
                    </div>
                    <p className="text-[10px] opacity-65 font-medium mt-0.5 truncate">
                      Occupied vs Vacant seats across {cabinChartData.length} cabin zone(s)
                    </p>
                  </div>
                  <div className="flex items-center gap-2 text-[9.5px] font-bold shrink-0">
                    <span className="flex items-center gap-1">
                      <span className="w-2 h-2 rounded-sm bg-cyan-500 inline-block" />
                      Used
                    </span>
                    <span className="flex items-center gap-1">
                      <span className="w-2 h-2 rounded-sm bg-emerald-500/60 inline-block" />
                      Free
                    </span>
                  </div>
                </div>

                <div className="h-[175px] sm:h-[190px] w-full min-w-0">
                  {cabinChartData.length === 0 ? (
                    <div className="h-full flex items-center justify-center text-xs font-bold opacity-50">
                      <Armchair className="w-4 h-4 mr-1.5" /> No cabin seats configured
                    </div>
                  ) : (
                    <SafeChartContainer minHeight={175}>
                      <BarChart data={cabinChartData} margin={{ top: 6, right: 8, left: -20, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                        <XAxis
                          dataKey="cabin"
                          tick={{ fill: axisTickColor, fontSize: 10, fontWeight: 700 }}
                          axisLine={false}
                          tickLine={false}
                        />
                        <YAxis
                          tick={{ fill: axisTickColor, fontSize: 10, fontWeight: 700 }}
                          axisLine={false}
                          tickLine={false}
                          allowDecimals={false}
                        />
                        <Tooltip contentStyle={tooltipStyle} />
                        <Bar dataKey="Occupied" stackId="a" fill="#06b6d4" radius={[0, 0, 4, 4]} maxBarSize={32} />
                        <Bar dataKey="Vacant" stackId="a" fill="#10b981" fillOpacity={0.55} radius={[6, 6, 0, 0]} maxBarSize={32} />
                      </BarChart>
                    </SafeChartContainer>
                  )}
                </div>
              </div>

              {/* Expiry Horizon & Installment Recovery Card */}
              {activeChartView === 'ALL' && (
                <div className="lg:col-span-5 p-3 sm:p-4 rounded-2xl border min-w-0 overflow-hidden flex flex-col justify-between gap-3 bg-gradient-to-br from-rose-500/[0.04] via-transparent to-amber-500/[0.04] border-black/10 dark:border-white/10">
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <AlertTriangle className="w-4 h-4 text-rose-500 shrink-0" />
                        <h4 className="text-xs font-black uppercase tracking-wider truncate">
                          Expiry Pulse &amp; Dues Health
                        </h4>
                      </div>
                      {setActiveTab && (
                        <button
                          type="button"
                          onClick={() => setActiveTab('EXPIRY')}
                          className="text-[9.5px] font-black uppercase text-rose-500 hover:underline cursor-pointer shrink-0"
                        >
                          Sentinel →
                        </button>
                      )}
                    </div>

                    <div className="h-[115px] w-full min-w-0">
                      <SafeChartContainer minHeight={115}>
                        <BarChart data={healthAnalytics.expiryBars} margin={{ top: 6, right: 4, left: -24, bottom: 0 }}>
                          <XAxis
                            dataKey="label"
                            tick={{ fill: axisTickColor, fontSize: 9.5, fontWeight: 700 }}
                            axisLine={false}
                            tickLine={false}
                          />
                          <YAxis
                            tick={{ fill: axisTickColor, fontSize: 9.5, fontWeight: 700 }}
                            axisLine={false}
                            tickLine={false}
                            allowDecimals={false}
                          />
                          <Tooltip
                            contentStyle={tooltipStyle}
                            formatter={(val: any) => [`${Number(val || 0)} expired`, 'Members']}
                          />
                          <Bar dataKey="count" radius={[6, 6, 0, 0]} maxBarSize={26}>
                            {healthAnalytics.expiryBars.map((entry, idx) => (
                              <Cell key={`exp-cell-${idx}`} fill={entry.fill} />
                            ))}
                          </Bar>
                        </BarChart>
                      </SafeChartContainer>
                    </div>
                  </div>

                  {/* Fee Installment Recovery Progress */}
                  <div className={`p-2.5 rounded-xl border ${subCardClass} space-y-1.5`}>
                    <div className="flex items-center justify-between gap-2 text-[10px]">
                      <span className="font-black uppercase tracking-wider flex items-center gap-1.5">
                        <Coins className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                        <span>Installment Recovery</span>
                      </span>
                      <span className="font-mono font-black text-emerald-500 tabular-nums">
                        {healthAnalytics.recoveryPct}%
                      </span>
                    </div>
                    <div className="w-full h-2 rounded-full bg-black/10 dark:bg-white/10 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-400 transition-all duration-500"
                        style={{ width: `${Math.min(100, Math.max(0, healthAnalytics.recoveryPct))}%` }}
                      />
                    </div>
                    <div className="flex items-center justify-between gap-2 text-[9.5px] font-mono tabular-nums flex-wrap">
                      <span className="text-emerald-500 font-bold">
                        Paid: ₹{healthAnalytics.instPaid.toLocaleString()}
                      </span>
                      <span className="text-rose-500 font-bold">
                        Due: ₹{healthAnalytics.instDue.toLocaleString()}
                        {healthAnalytics.overdueCount > 0 ? ` (${healthAnalytics.overdueCount} overdue)` : ''}
                      </span>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </MechaTransformCard>
    </div>
  );
});

AdminGraphicalAnalyticsDeck.displayName = 'AdminGraphicalAnalyticsDeck';
export default AdminGraphicalAnalyticsDeck;
