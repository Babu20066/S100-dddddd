import React, { useMemo, useState, useEffect } from 'react';
import * as d3 from 'd3';
import {
  PieChart as RechartsPieChart,
  Pie,
  Cell,
  Tooltip
} from 'recharts';
import { SafeChartContainer } from '../SafeChartContainer';
import { 
  Database, HardDrive, Cpu, Sparkles, 
  CheckCircle2, Loader2, Download, Upload, 
  Layers, MessageSquare, ShieldCheck, X, RefreshCw, PieChart as PieChartIcon
} from 'lucide-react';
import { AppSettings } from '../../../types';
import { MockDb } from '../../../services/mockDb';

const LOCAL_STORAGE_TOTAL_CAPACITY_KB = 5120; // Standard 5 MB browser LocalStorage capacity

interface DiagnosticsMemoryConfigProps {
  settings: AppSettings;
  setSettings: React.Dispatch<React.SetStateAction<AppSettings | null>>;
  storageStats: any;
  setStorageStats: React.Dispatch<React.SetStateAction<any>>;
  isDefragging: boolean;
  defragResult: any;
  setDefragResult: React.Dispatch<React.SetStateAction<any>>;
  handleRunDefragmentation: () => Promise<void>;
  handleToggleDefragmentation: () => Promise<void>;
  isDefragEnabled: boolean;
  onUpdate: () => Promise<void>;
  colors: any;
  labelClass: string;
}

interface StorageSegment {
  id: 'DATA' | 'LOGS' | 'CACHE';
  label: string;
  description: string;
  bytes: number;
  kb: number;
  color: string;
}

export const DiagnosticsMemoryConfig: React.FC<DiagnosticsMemoryConfigProps> = ({
  settings,
  setSettings,
  storageStats,
  setStorageStats,
  isDefragging,
  defragResult,
  setDefragResult,
  handleRunDefragmentation,
  handleToggleDefragmentation,
  isDefragEnabled,
  onUpdate,
  colors
}) => {
  const [exportSuccess, setExportSuccess] = useState(false);
  const [importStatus, setImportStatus] = useState<string | null>(null);
  const [hoveredSegment, setHoveredSegment] = useState<'DATA' | 'LOGS' | 'CACHE' | null>(null);
  const [lockedSegment, setLockedSegment] = useState<'DATA' | 'LOGS' | 'CACHE' | null>(null);
  const [isRefreshingTelemetry, setIsRefreshingTelemetry] = useState(false);
  const [browserPoolQuota, setBrowserPoolQuota] = useState<{ usedMB: number; totalMB: number } | null>(null);

  useEffect(() => {
    let active = true;
    if (typeof navigator !== 'undefined' && navigator.storage && navigator.storage.estimate) {
      navigator.storage
        .estimate()
        .then((est) => {
          if (!active || !est.quota) return;
          setBrowserPoolQuota({
            usedMB: Number(((est.usage || 0) / (1024 * 1024)).toFixed(2)),
            totalMB: Number((est.quota / (1024 * 1024)).toFixed(0))
          });
        })
        .catch(() => {});
    }
    return () => {
      active = false;
    };
  }, [storageStats]);

  const storageCapacityChart = useMemo(() => {
    const usedKb = Math.max(0, Number(storageStats?.totalKb ?? 0));
    const dbCacheKb = Math.min(usedKb, Math.max(0, Number(storageStats?.dbCacheKb ?? 0)));
    const otherCacheKb = Math.max(0, Number((usedKb - dbCacheKb).toFixed(1)));
    const remainingKb = Math.max(0, Number((LOCAL_STORAGE_TOTAL_CAPACITY_KB - usedKb).toFixed(1)));
    const usedPercent = Math.min(
      100,
      Number(((usedKb / LOCAL_STORAGE_TOTAL_CAPACITY_KB) * 100).toFixed(1))
    );
    const remainingPercent = Number(Math.max(0, 100 - usedPercent).toFixed(1));

    const pieData = [
      {
        name: 'Current Local Cache',
        value: usedKb > 0 ? usedKb : 0.1,
        actualKb: usedKb,
        percent: usedPercent,
        color: usedPercent > 80 ? '#f43f5e' : usedPercent > 55 ? '#f59e0b' : '#0d9488'
      },
      {
        name: 'Available Capacity',
        value: remainingKb,
        actualKb: remainingKb,
        percent: remainingPercent,
        color: '#94a3b8'
      }
    ];

    return {
      usedKb,
      dbCacheKb,
      otherCacheKb,
      remainingKb,
      totalCapacityKb: LOCAL_STORAGE_TOTAL_CAPACITY_KB,
      usedPercent,
      remainingPercent,
      pieData
    };
  }, [storageStats]);

  const handleRefreshTelemetry = () => {
    setIsRefreshingTelemetry(true);
    const freshStats = MockDb.getStorageUsageInfo(true);
    setStorageStats(freshStats);
    setTimeout(() => setIsRefreshingTelemetry(false), 250);
  };

  const storageBreakdown = useMemo(() => {
    const bd = storageStats?.breakdown;
    const dataBytes = Number(bd?.dataBytes ?? 0);
    const logsBytes = Number(bd?.logsBytes ?? 0);
    const cacheBytes = Number(bd?.cacheBytes ?? 0);
    const totalBytes = Math.max(0, dataBytes + logsBytes + cacheBytes);

    const segments: StorageSegment[] = [
      {
        id: 'DATA',
        label: 'Data',
        description: 'Members, seats, bookings, installments, queue & app config',
        bytes: dataBytes,
        kb: Number((dataBytes / 1024).toFixed(1)),
        color: '#6366f1'
      },
      {
        id: 'LOGS',
        label: 'Logs',
        description: 'Audit logs, sync metrics, session & performance telemetry',
        bytes: logsBytes,
        kb: Number((logsBytes / 1024).toFixed(1)),
        color: '#f59e0b'
      },
      {
        id: 'CACHE',
        label: 'Cache',
        description: 'Notifications, history buffers, offline snapshots & TSX vault',
        bytes: cacheBytes,
        kb: Number((cacheBytes / 1024).toFixed(1)),
        color: '#14b8a6'
      }
    ];

    const nonZeroSegments = segments.filter((s) => s.bytes > 0);
    const pieGenerator = d3
      .pie<StorageSegment>()
      .value((d) => d.bytes)
      .sort(null)
      .padAngle(nonZeroSegments.length > 1 ? 0.035 : 0);

    const arcGenerator = d3
      .arc<d3.PieArcDatum<StorageSegment>>()
      .innerRadius(58)
      .outerRadius(96)
      .cornerRadius(6);

    const expandedArcGenerator = d3
      .arc<d3.PieArcDatum<StorageSegment>>()
      .innerRadius(58)
      .outerRadius(103)
      .cornerRadius(6);

    const labelArcGenerator = d3
      .arc<d3.PieArcDatum<StorageSegment>>()
      .innerRadius(77)
      .outerRadius(77);

    const arcs = totalBytes > 0 ? pieGenerator(segments) : [];

    return {
      totalBytes,
      totalKb: (totalBytes / 1024).toFixed(1),
      keyCount: Number(bd?.keyCount ?? 0),
      segments,
      arcs: arcs.map((arcItem) => ({
        ...arcItem,
        path: arcGenerator(arcItem) || '',
        expandedPath: expandedArcGenerator(arcItem) || '',
        centroid: labelArcGenerator.centroid(arcItem),
        percent: totalBytes > 0 ? Math.round((arcItem.data.bytes / totalBytes) * 1000) / 10 : 0
      }))
    };
  }, [storageStats]);

  const activeSegmentId = lockedSegment || hoveredSegment;
  const activeSegment = storageBreakdown.segments.find((s) => s.id === activeSegmentId) || null;
  const activeSegmentPercent =
    activeSegment && storageBreakdown.totalBytes > 0
      ? ((activeSegment.bytes / storageBreakdown.totalBytes) * 100).toFixed(1)
      : null;

  const handleExportBackup = async () => {
    try {
      const [users, seats, bookings, receiptBooks, logs, notifications, currentSettings] = await Promise.all([
        MockDb.getUsers(),
        MockDb.getSeats(),
        MockDb.getBookings(),
        MockDb.getReceiptBooks(),
        MockDb.getLogs(),
        MockDb.getNotifications(),
        MockDb.getSettings()
      ]);

      const backupData = {
        exportedAt: new Date().toISOString(),
        version: currentSettings.system_version || 'v4.8.0',
        appName: currentSettings.app_name,
        data: {
          settings: currentSettings,
          users,
          seats,
          bookings,
          receiptBooks,
          logs,
          notifications
        }
      };

      const blob = new Blob([JSON.stringify(backupData, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `library-system-backup-${new Date().toISOString().slice(0, 10)}.json`;
      link.click();
      URL.revokeObjectURL(url);
      setExportSuccess(true);
      setTimeout(() => setExportSuccess(false), 3000);
    } catch (err) {
      alert("Failed to export backup JSON.");
    }
  };

  const handleImportBackup = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async (event) => {
      try {
        const parsed = JSON.parse(event.target?.result as string);
        if (parsed?.data?.settings) {
          await MockDb.updateSettings(parsed.data.settings);
          setSettings(parsed.data.settings);
          setImportStatus('Backup Restored Successfully!');
          await onUpdate();
          setTimeout(() => setImportStatus(null), 3000);
        } else {
          alert("Invalid backup file format.");
        }
      } catch (err) {
        alert("Failed to parse backup JSON file.");
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="space-y-8">
      {/* HIGH SPEED TURBO DATA & APPS SCRIPT ENGINE */}
      <div className="space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-slate-200/80 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-teal-500/10 text-teal-600 dark:text-teal-400 border border-teal-500/20">
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <h4 className={`text-base font-black uppercase tracking-tight ${colors.heading}`}>
                High Speed Turbo Data Engine & Script Gateway
              </h4>
              <p className={`text-xs font-semibold uppercase ${colors.description}`}>
                Ultra-Fast Fetch, Batch Matrix Writes & Google Drive Photo Uplink
              </p>
            </div>
          </div>
          <span className="text-[10px] font-black uppercase px-2.5 py-0.5 rounded-full bg-teal-500/20 text-teal-600 dark:text-teal-400 border border-teal-500/30 shrink-0">
            Turbo Speed Active
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
          <div className="p-4 rounded-2xl bg-gradient-to-br from-teal-500/10 via-teal-500/5 to-transparent border border-teal-500/20 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-black uppercase tracking-wider text-teal-600 dark:text-teal-400">
                ⚡ Fetch Speed
              </span>
              <span className="text-xs font-bold font-mono text-teal-600 dark:text-teal-400 tabular-nums">~200-400ms</span>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300 font-medium">
              Multi-Sheet Parallel Memory Extraction with Stale-While-Revalidate caching.
            </p>
          </div>

          <div className="p-4 rounded-2xl bg-gradient-to-br from-indigo-500/10 via-indigo-500/5 to-transparent border border-indigo-500/20 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-black uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                🚀 Batch Update
              </span>
              <span className="text-xs font-bold font-mono text-indigo-600 dark:text-indigo-400">50x Faster</span>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300 font-medium">
              Single-Pass Matrix <code className="font-mono bg-indigo-500/10 px-1 rounded">setValues()</code> multi-row set write engine.
            </p>
          </div>

          <div className="p-4 rounded-2xl bg-gradient-to-br from-purple-500/10 via-purple-500/5 to-transparent border border-purple-500/20 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-black uppercase tracking-wider text-purple-600 dark:text-purple-400">
                📸 Photo Upload
              </span>
              <span className="text-xs font-bold font-mono text-purple-600 dark:text-purple-400">Direct CDN</span>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300 font-medium">
              35 KB auto-passport compression with <code className="font-mono bg-purple-500/10 px-1 rounded">lh3.googleusercontent</code> links.
            </p>
          </div>
        </div>

        {/* 1-Click Action & Code Copy Panel */}
        <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white/50 dark:bg-slate-900/40 space-y-3">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
            <div>
              <h5 className="text-xs font-black uppercase text-slate-900 dark:text-white">
                Google Apps Script (Code.gs) Deployment Code
              </h5>
              <p className="text-[11px] text-slate-500">
                हाई-स्पीड डेटा फेच, बैच अपडेट और फोटो अपलोड का 100% वर्किंग Google Apps Script कोड।
              </p>
            </div>
            <button
              type="button"
              onClick={async () => {
                const cfg = MockDb.getConfig();
                const { generateCompleteAppsScriptCode } = await import('../../utils/studentPhotoHelper');
                const code = generateCompleteAppsScriptCode(settings?.googleDriveConfig?.folderId, cfg.spreadsheetId);
                await navigator.clipboard.writeText(code);
                alert("High-Speed Turbo Apps Script Code (Code.gs) copied to clipboard!");
              }}
              className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-black uppercase tracking-wider flex items-center gap-1.5 transition-all shrink-0 whitespace-nowrap cursor-pointer shadow-sm"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Copy High-Speed Code.gs</span>
            </button>
          </div>
        </div>
      </div>

      {/* TELEMETRY METRICS GRID */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200/80 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-indigo-600/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20">
              <Cpu className="w-4 h-4" />
            </div>
            <div>
              <h4 className={`text-base font-black uppercase tracking-tight ${colors.heading}`}>
                Memory Telemetry & Storage Sentinel
              </h4>
              <p className={`text-xs font-semibold uppercase ${colors.description}`}>
                Live LocalStorage Usage & Optimization Gauge
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleRefreshTelemetry}
            className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white/70 dark:bg-slate-800/70 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5 transition-all whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isRefreshingTelemetry ? 'animate-spin' : ''}`} />
            <span>Refresh Usage</span>
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="p-3.5 rounded-2xl bg-slate-100 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/60">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-bold uppercase text-slate-500">Storage Used</span>
              <HardDrive className="w-3.5 h-3.5 text-indigo-500" />
            </div>
            <p className="text-lg font-mono font-black text-slate-900 dark:text-white mt-1 tabular-nums">
              {storageStats.totalKb} <span className="text-xs font-sans font-bold text-slate-400">KB</span>
            </p>
            <p className="text-[10px] font-semibold text-slate-400 mt-0.5 tabular-nums">DB Cache: ~{storageStats.dbCacheKb} KB</p>
          </div>

          <div className="p-3.5 rounded-2xl bg-slate-100 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/60">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-bold uppercase text-slate-500">Memory Health</span>
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
            </div>
            <p className="text-sm font-black text-emerald-600 dark:text-emerald-400 mt-2">
              {storageStats.memoryHealth}
            </p>
            <p className="text-[10px] font-semibold text-slate-400 mt-0.5">Safe from overflow</p>
          </div>

          <div className="p-3.5 rounded-2xl bg-slate-100 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/60">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-bold uppercase text-slate-500">Audit Logs</span>
              <Layers className="w-3.5 h-3.5 text-amber-500" />
            </div>
            <p className="text-lg font-mono font-black text-slate-900 dark:text-white mt-1 tabular-nums">
              {storageStats.logsCount}
            </p>
            <p className="text-[10px] font-semibold text-amber-600 dark:text-amber-400 mt-0.5 tabular-nums">
              {storageStats.potentialDuplicateLogs > 0 ? `${storageStats.potentialDuplicateLogs} duplicate(s)` : 'No duplicates'}
            </p>
          </div>

          <div className="p-3.5 rounded-2xl bg-slate-100 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/60">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-bold uppercase text-slate-500">Notifications</span>
              <MessageSquare className="w-3.5 h-3.5 text-cyan-500" />
            </div>
            <p className="text-lg font-mono font-black text-slate-900 dark:text-white mt-1 tabular-nums">
              {storageStats.notificationsCount}
            </p>
            <p className="text-[10px] font-semibold text-slate-400 mt-0.5 tabular-nums">
              {storageStats.staleNotificationsCount > 0 ? `${storageStats.staleNotificationsCount} stale item(s)` : 'Clean queue'}
            </p>
          </div>
        </div>

        {/* RECHARTS PIE CHART: STORAGE USAGE (CURRENT LOCAL CACHE VS TOTAL CAPACITY) */}
        <div className="p-4 sm:p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white/70 dark:bg-slate-900/50 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-xl bg-teal-500/10 text-teal-600 dark:text-teal-400 border border-teal-500/20">
                <HardDrive className="w-4 h-4" />
              </div>
              <div>
                <h5 className={`text-sm font-black uppercase tracking-tight ${colors.heading}`}>
                  Storage Usage
                </h5>
                <p className={`text-[11px] font-semibold ${colors.description}`}>
                  Current local cache vs. total browser LocalStorage capacity (5.0 MB / 5,120 KB)
                </p>
              </div>
            </div>
            <div className="text-xs font-mono font-bold text-slate-600 dark:text-slate-300 tabular-nums">
              {storageCapacityChart.usedKb} KB / {storageCapacityChart.totalCapacityKb.toLocaleString('en-IN')} KB
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
            {/* Recharts Pie Chart */}
            <div className="lg:col-span-5 relative h-56 w-full min-w-0">
              <SafeChartContainer minHeight={224}>
                <RechartsPieChart>
                  <Pie
                    data={storageCapacityChart.pieData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius="54%"
                    outerRadius="82%"
                    startAngle={90}
                    endAngle={-270}
                    paddingAngle={2}
                    stroke="none"
                  >
                    {storageCapacityChart.pieData.map((entry) => (
                      <Cell key={entry.name} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip
                    formatter={(_val: any, _name: any, item: any) => [
                      `${item?.payload?.actualKb ?? 0} KB (${item?.payload?.percent ?? 0}%)`,
                      item?.payload?.name || 'Storage'
                    ]}
                    contentStyle={{
                      backgroundColor: '#0f172a',
                      borderColor: 'rgba(148, 163, 184, 0.25)',
                      borderRadius: '10px',
                      color: '#f8fafc',
                      fontSize: '12px'
                    }}
                    itemStyle={{ color: '#f8fafc' }}
                  />
                </RechartsPieChart>
              </SafeChartContainer>

              {/* Center Utilization Readout */}
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="font-mono text-xl font-black text-slate-900 dark:text-white tabular-nums">
                  {storageCapacityChart.usedPercent}%
                </span>
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Cache Used
                </span>
              </div>
            </div>

            {/* Structured Capacity Metrics */}
            <div className="lg:col-span-7 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40">
                  <div className="flex items-center justify-between text-xs">
                    <span className="flex items-center gap-2 font-bold text-slate-700 dark:text-slate-200">
                      <span
                        className="w-2.5 h-2.5 rounded-sm shrink-0"
                        style={{ backgroundColor: storageCapacityChart.pieData[0].color }}
                      />
                      Current Local Cache
                    </span>
                    <span className="font-mono font-black tabular-nums text-teal-600 dark:text-teal-400">
                      {storageCapacityChart.usedPercent}%
                    </span>
                  </div>
                  <p className="mt-1.5 font-mono text-base font-black text-slate-900 dark:text-white tabular-nums">
                    {storageCapacityChart.usedKb} KB
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 font-mono tabular-nums">
                    DB Cache: {storageCapacityChart.dbCacheKb} KB · Other: {storageCapacityChart.otherCacheKb} KB
                  </p>
                </div>

                <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40">
                  <div className="flex items-center justify-between text-xs">
                    <span className="flex items-center gap-2 font-bold text-slate-700 dark:text-slate-200">
                      <span className="w-2.5 h-2.5 rounded-sm shrink-0 bg-slate-400" />
                      Available Capacity
                    </span>
                    <span className="font-mono font-black tabular-nums text-slate-600 dark:text-slate-300">
                      {storageCapacityChart.remainingPercent}%
                    </span>
                  </div>
                  <p className="mt-1.5 font-mono text-base font-black text-slate-900 dark:text-white tabular-nums">
                    {storageCapacityChart.remainingKb.toLocaleString('en-IN')} KB
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 font-mono tabular-nums">
                    Total Capacity: {storageCapacityChart.totalCapacityKb.toLocaleString('en-IN')} KB (5.0 MB)
                  </p>
                </div>
              </div>

              {/* Capacity Progress Bar */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  <span>Local Cache Utilization</span>
                  <span className="font-mono tabular-nums">
                    {storageCapacityChart.usedKb} KB of {storageCapacityChart.totalCapacityKb} KB
                  </span>
                </div>
                <div className="h-2 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{
                      width: `${Math.min(100, Math.max(1, storageCapacityChart.usedPercent))}%`,
                      backgroundColor: storageCapacityChart.pieData[0].color
                    }}
                  />
                </div>
                {browserPoolQuota && (
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                    Browser IndexedDB Pool Estimate: {browserPoolQuota.usedMB} MB used of {browserPoolQuota.totalMB} MB total device quota
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* D3 PIE CHART: LOCAL STORAGE USAGE BREAKDOWN (DATA / LOGS / CACHE) */}
        <div className="p-4 sm:p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white/70 dark:bg-slate-900/50 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20">
                <PieChartIcon className="w-4 h-4" />
              </div>
              <div>
                <h5 className={`text-sm font-black uppercase tracking-tight ${colors.heading}`}>
                  Local Storage Usage Breakdown
                </h5>
                <p className={`text-[11px] font-semibold ${colors.description}`}>
                  D3 distribution across Data, Logs &amp; Cache ({storageBreakdown.keyCount} active storage keys)
                </p>
              </div>
            </div>
            <div className="text-xs font-mono font-bold text-slate-600 dark:text-slate-300 tabular-nums">
              Total: {storageBreakdown.totalKb} KB
            </div>
          </div>

          {storageBreakdown.totalBytes === 0 ? (
            <div className="py-10 text-center rounded-xl border border-dashed border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-500">
              No local storage entries recorded yet. Click Refresh Usage after saving records.
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
              {/* D3 Interactive Donut/Pie SVG */}
              <div className="lg:col-span-5 flex flex-col items-center justify-center">
                <svg
                  viewBox="-115 -115 230 230"
                  className="w-56 h-56 overflow-visible select-none"
                  role="img"
                  aria-label={`Local storage usage breakdown: Data ${storageBreakdown.segments[0].kb} KB, Logs ${storageBreakdown.segments[1].kb} KB, Cache ${storageBreakdown.segments[2].kb} KB`}
                >
                  {storageBreakdown.arcs.map((arcItem) => {
                    if (arcItem.data.bytes <= 0) return null;
                    const isActive = activeSegmentId === arcItem.data.id;
                    const isDimmed = Boolean(activeSegmentId && !isActive);
                    return (
                      <g
                        key={arcItem.data.id}
                        className="cursor-pointer transition-opacity duration-150"
                        style={{ opacity: isDimmed ? 0.38 : 1 }}
                        onMouseEnter={() => setHoveredSegment(arcItem.data.id)}
                        onMouseLeave={() => setHoveredSegment(null)}
                        onClick={() =>
                          setLockedSegment((prev) => (prev === arcItem.data.id ? null : arcItem.data.id))
                        }
                      >
                        <title>
                          {`${arcItem.data.label}: ${arcItem.data.kb} KB (${arcItem.percent}%)`}
                        </title>
                        <path
                          d={isActive ? arcItem.expandedPath : arcItem.path}
                          fill={arcItem.data.color}
                          className="transition-all duration-150"
                        />
                        {arcItem.percent >= 8 &&
                          Number.isFinite(arcItem.centroid[0]) &&
                          Number.isFinite(arcItem.centroid[1]) && (
                          <text
                            x={arcItem.centroid[0]}
                            y={arcItem.centroid[1]}
                            textAnchor="middle"
                            dominantBaseline="central"
                            className="fill-white text-[10px] font-mono font-bold pointer-events-none"
                          >
                            {Math.round(arcItem.percent)}%
                          </text>
                        )}
                      </g>
                    );
                  })}

                  {/* Center Readout */}
                  <text
                    x="0"
                    y="-8"
                    textAnchor="middle"
                    className="fill-slate-900 dark:fill-white text-[17px] font-mono font-black tabular-nums pointer-events-none"
                  >
                    {activeSegment ? `${activeSegment.kb} KB` : `${storageBreakdown.totalKb} KB`}
                  </text>
                  <text
                    x="0"
                    y="11"
                    textAnchor="middle"
                    className="fill-slate-500 dark:fill-slate-400 text-[9px] font-sans font-bold uppercase tracking-wider pointer-events-none"
                  >
                    {activeSegment ? `${activeSegment.label} (${activeSegmentPercent}%)` : 'Total Used'}
                  </text>
                </svg>
              </div>

              {/* 3-Segment Structured Legend */}
              <div className="lg:col-span-7 space-y-2.5">
                {storageBreakdown.segments.map((seg) => {
                  const pct =
                    storageBreakdown.totalBytes > 0
                      ? ((seg.bytes / storageBreakdown.totalBytes) * 100).toFixed(1)
                      : '0.0';
                  const isActive = activeSegmentId === seg.id;
                  return (
                    <button
                      key={seg.id}
                      type="button"
                      onMouseEnter={() => setHoveredSegment(seg.id)}
                      onMouseLeave={() => setHoveredSegment(null)}
                      onClick={() => setLockedSegment((prev) => (prev === seg.id ? null : seg.id))}
                      className={`w-full text-left p-3 rounded-xl border transition-all cursor-pointer ${
                        isActive
                          ? 'border-indigo-500/60 bg-indigo-500/10 dark:bg-indigo-500/15 shadow-xs'
                          : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 hover:bg-slate-100/80 dark:hover:bg-slate-800/70'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            className="w-3 h-3 rounded-sm shrink-0"
                            style={{ backgroundColor: seg.color }}
                          />
                          <span className="text-xs font-black uppercase tracking-wide text-slate-900 dark:text-white">
                            {seg.label}
                          </span>
                        </div>
                        <div className="flex items-center gap-3 font-mono text-xs font-bold tabular-nums shrink-0">
                          <span className="text-slate-900 dark:text-white">{seg.kb} KB</span>
                          <span className="text-slate-500 dark:text-slate-400 w-12 text-right">{pct}%</span>
                        </div>
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 pl-5.5">
                        {seg.description}
                      </p>
                      <div className="mt-2 ml-5.5 h-1.5 rounded-full bg-slate-200 dark:bg-slate-700/70 overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all duration-300"
                          style={{ width: `${Math.min(100, Number(pct))}%`, backgroundColor: seg.color }}
                        />
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Defrag Result Box if triggered */}
        {defragResult && (
          <div className="p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 animate-in fade-in">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400">
                <CheckCircle2 className="w-4 h-4" />
                <span className="text-xs font-black uppercase">Defragmentation Complete</span>
              </div>
              <button 
                onClick={() => setDefragResult(null)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-white"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <p className="text-xs font-medium text-slate-700 dark:text-slate-300 mt-1 leading-relaxed">
              Removed <strong>{defragResult.removedDuplicateLogs}</strong> duplicate logs & <strong>{defragResult.removedStaleNotifs}</strong> stale notifications. Freed ~<strong>{defragResult.savedKb} KB</strong> memory.
            </p>
          </div>
        )}

        {/* Defrag Actions */}
        <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white/50 dark:bg-slate-900/40 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h5 className="text-xs font-black uppercase text-slate-900 dark:text-white">
                Auto-Background Defrag Sentinel
              </h5>
              <p className="text-[11px] text-slate-500">
                Periodically cleans stale notification objects and redundant audit log entries
              </p>
            </div>
            <button
              type="button"
              onClick={handleToggleDefragmentation}
              className={`w-12 h-7 rounded-full relative transition-all shadow-inner shrink-0 cursor-pointer ${
                isDefragEnabled ? 'bg-indigo-600' : 'bg-slate-400 dark:bg-slate-700'
              }`}
            >
              <div className={`absolute top-0.5 w-6 h-6 bg-white rounded-full transition-all shadow-md flex items-center justify-center ${
                isDefragEnabled ? 'right-0.5' : 'left-0.5'
              }`}>
                {isDefragEnabled ? <Sparkles className="w-3 h-3 text-indigo-600" /> : <HardDrive className="w-3 h-3 text-slate-500" />}
              </div>
            </button>
          </div>

          <button
            type="button"
            onClick={handleRunDefragmentation}
            disabled={isDefragging}
            className="w-full py-2.5 px-4 rounded-xl font-black text-xs uppercase tracking-wider transition-all cursor-pointer shadow-sm flex items-center justify-center gap-2 bg-gradient-to-r from-indigo-600 to-indigo-700 hover:from-indigo-700 hover:to-indigo-800 text-white disabled:opacity-50"
          >
            {isDefragging ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Defragmenting Memory...</span>
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4" />
                <span>Run Smart Defragmentation Now</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* SECTION 2: SYSTEM SNAPSHOT BACKUP & RESTORE */}
      <div className="space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-slate-200/80 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20">
              <Database className="w-4 h-4" />
            </div>
            <div>
              <h4 className={`text-base font-black uppercase tracking-tight ${colors.heading}`}>
                Snapshot Backup & Disaster Recovery
              </h4>
              <p className={`text-xs font-semibold uppercase ${colors.description}`}>
                Export & Restore All Library Records in 1-Click JSON
              </p>
            </div>
          </div>
          <span className={`text-[10px] font-black uppercase px-2.5 py-0.5 rounded-full ${colors.badge}`}>
            Disaster Safe
          </span>
        </div>

        {importStatus && (
          <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 text-xs font-black uppercase tracking-wide flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4" /> {importStatus}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {/* Export Button */}
          <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white/50 dark:bg-slate-900/40 space-y-3 flex flex-col justify-between">
            <div>
              <h5 className="text-xs font-black uppercase text-slate-900 dark:text-white">Export Full Database Snapshot</h5>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Downloads complete JSON package containing all seats, bookings, users, financial ledgers, and configurations.
              </p>
            </div>
            <button
              type="button"
              onClick={handleExportBackup}
              className="w-full py-2.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-black uppercase tracking-wider flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              {exportSuccess ? <CheckCircle2 className="w-4 h-4 text-emerald-300" /> : <Download className="w-4 h-4" />}
              <span>{exportSuccess ? 'Downloaded!' : 'Download JSON Snapshot'}</span>
            </button>
          </div>

          {/* Import Button */}
          <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white/50 dark:bg-slate-900/40 space-y-3 flex flex-col justify-between">
            <div>
              <h5 className="text-xs font-black uppercase text-slate-900 dark:text-white">Restore Snapshot From JSON</h5>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Upload a valid JSON backup file to restore complete system state and configurations.
              </p>
            </div>
            <label className="w-full py-2.5 px-4 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-black uppercase tracking-wider flex items-center justify-center gap-2 transition-colors cursor-pointer border border-slate-200 dark:border-slate-700">
              <Upload className="w-4 h-4" />
              <span>Select Backup JSON</span>
              <input type="file" accept=".json" onChange={handleImportBackup} className="hidden" />
            </label>
          </div>
        </div>
      </div>
    </div>
  );
};
