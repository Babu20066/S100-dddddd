import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  RefreshCw,
  CloudCheck,
  CloudDownload,
  HardDrive,
  Database,
  CheckCircle2,
  AlertTriangle,
  Wifi,
  WifiOff,
  FileSpreadsheet,
  FolderCheck,
  Image as ImageIcon,
  Search,
  Download,
  Clock,
  ArrowLeft,
  Layers,
  UploadCloud,
  LayoutGrid,
  List,
  Eye,
  X,
  SlidersHorizontal,
  Activity,
  ShieldCheck,
  ExternalLink
} from 'lucide-react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  AreaChart,
  Area,
  PieChart,
  Pie,
  Cell
} from 'recharts';
import { SafeChartContainer } from './SafeChartContainer';
import { AppTheme } from '../../UI';
import { User, Role } from '../../types';
import { MockDb } from '../../services/mockDb';
import { offlineStorage, ALL_OFFLINE_STORES, OfflineStoreName } from '../services/offlineStorage';
import { useOnlineSyncProgress } from '../hooks/useOnlineSyncProgress';
import { SyncModuleStatus, DrivePhotoCheckItem } from '../services/onlineSyncProgressEngine';

interface OnlineSyncDashboardProps {
  theme: AppTheme;
  currentUser: User;
  onRefreshData: (forceCloudFetch?: boolean) => Promise<void>;
  onNavigateTab?: (tab: string) => void;
  onBack?: () => void;
}

type DashboardView = 'OVERVIEW' | 'SHEETS' | 'DRIVE' | 'OFFLINE_VAULT' | 'TIMELINE';

const LOCAL_STORAGE_CAPACITY_KB = 5120; // Standard 5 MB browser LocalStorage capacity

function formatISTTime(ts: number | null): string {
  if (!ts) return 'Not yet verified';
  try {
    return new Date(ts).toLocaleString('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true
    });
  } catch {
    return new Date(ts).toLocaleTimeString();
  }
}

function formatShortTime(ts: number): string {
  try {
    return new Date(ts).toLocaleTimeString('en-IN', {
      timeZone: 'Asia/Kolkata',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true
    });
  } catch {
    return '';
  }
}

export const OnlineSyncDashboard: React.FC<OnlineSyncDashboardProps> = ({
  theme,
  currentUser,
  onRefreshData,
  onNavigateTab,
  onBack
}) => {
  const sync = useOnlineSyncProgress();

  const [activeView, setActiveView] = useState<DashboardView>('OVERVIEW');
  const [sheetSearch, setSheetSearch] = useState('');
  const [driveSearch, setDriveSearch] = useState('');
  const [driveFilter, setDriveFilter] = useState<'ALL' | 'VERIFIED' | 'CACHED' | 'UNREACHABLE'>('ALL');
  const [driveLayout, setDriveLayout] = useState<'GRID' | 'LIST'>('GRID');
  const [timelineFilter, setTimelineFilter] = useState<'ALL' | 'SHEETS' | 'DRIVE' | 'OFFLINE_DB' | 'OUTBOX' | 'LOCAL'>('ALL');
  const [timelineSearch, setTimelineSearch] = useState('');
  const [inspectSheetKey, setInspectSheetKey] = useState<string | null>(null);
  const [actionToast, setActionToast] = useState<string | null>(null);
  const [storageStats, setStorageStats] = useState(() => MockDb.getStorageUsageInfo(true));
  const [idbStoreCounts, setIdbStoreCounts] = useState<Record<string, number>>({});
  const [browserQuotaMB, setBrowserQuotaMB] = useState<{ usedMB: number; quotaMB: number } | null>(null);

  const isRoyal = theme === 'ROYAL';
  const isLuxury = theme === 'LUXURY';
  const isDark = theme === 'DARK' || isRoyal || isLuxury;
  const isStaff = currentUser?.role !== Role.USER;

  const surface = useMemo(() => {
    if (isRoyal) {
      return {
        pageText: 'text-[#FFFDF5]',
        mutedText: 'text-[#D4AF37]/80',
        subtleText: 'text-slate-300',
        panel: 'bg-[#001233] border-[#D4AF37]/25',
        panelAlt: 'bg-[#001A4D]/60 border-[#D4AF37]/20',
        divider: 'border-[#D4AF37]/20',
        input: 'bg-[#001845] border-[#D4AF37]/30 text-[#FFFDF5] placeholder:text-[#D4AF37]/50 focus:border-[#D4AF37]',
        tabBar: 'bg-[#001845] border-[#D4AF37]/25',
        tabActive: 'bg-[#D4AF37] text-[#001033]',
        tabIdle: 'text-slate-300 hover:text-white',
        primaryBtn: 'bg-[#D4AF37] hover:bg-[#e5c152] text-[#001033]',
        secondaryBtn: 'bg-[#001A4D] hover:bg-[#002466] text-[#FFFDF5] border-[#D4AF37]/30',
        accentText: 'text-[#D4AF37]',
        chartGrid: 'rgba(212, 175, 55, 0.12)',
        chartTick: '#cbd5e1',
        tooltipBg: '#001033',
        tooltipBorder: 'rgba(212, 175, 55, 0.4)'
      };
    }
    if (isLuxury) {
      return {
        pageText: 'text-amber-50',
        mutedText: 'text-amber-300/75',
        subtleText: 'text-zinc-400',
        panel: 'bg-[#14141b] border-amber-500/20',
        panelAlt: 'bg-[#1b1b25] border-amber-500/15',
        divider: 'border-amber-500/15',
        input: 'bg-[#1c1c26] border-amber-500/25 text-amber-50 placeholder:text-zinc-500 focus:border-amber-400',
        tabBar: 'bg-[#1a1a24] border-amber-500/20',
        tabActive: 'bg-amber-500 text-zinc-950',
        tabIdle: 'text-zinc-400 hover:text-amber-100',
        primaryBtn: 'bg-amber-500 hover:bg-amber-400 text-zinc-950',
        secondaryBtn: 'bg-[#1e1e2a] hover:bg-[#262635] text-amber-100 border-amber-500/25',
        accentText: 'text-amber-400',
        chartGrid: 'rgba(245, 158, 11, 0.12)',
        chartTick: '#a1a1aa',
        tooltipBg: '#14141b',
        tooltipBorder: 'rgba(245, 158, 11, 0.35)'
      };
    }
    if (isDark) {
      return {
        pageText: 'text-slate-100',
        mutedText: 'text-slate-400',
        subtleText: 'text-slate-400',
        panel: 'bg-slate-900 border-slate-800',
        panelAlt: 'bg-slate-950/60 border-slate-800',
        divider: 'border-slate-800',
        input: 'bg-slate-950 border-slate-700 text-slate-100 placeholder:text-slate-500 focus:border-teal-400',
        tabBar: 'bg-slate-950 border-slate-800',
        tabActive: 'bg-teal-500 text-slate-950',
        tabIdle: 'text-slate-400 hover:text-slate-100',
        primaryBtn: 'bg-teal-500 hover:bg-teal-400 text-slate-950',
        secondaryBtn: 'bg-slate-800 hover:bg-slate-700 text-slate-100 border-slate-700',
        accentText: 'text-teal-400',
        chartGrid: 'rgba(148, 163, 184, 0.12)',
        chartTick: '#94a3b8',
        tooltipBg: '#0f172a',
        tooltipBorder: 'rgba(51, 65, 85, 0.9)'
      };
    }
    return {
      pageText: 'text-slate-900',
      mutedText: 'text-slate-500',
      subtleText: 'text-slate-600',
      panel: 'bg-white border-slate-200',
      panelAlt: 'bg-slate-50 border-slate-200',
      divider: 'border-slate-200',
      input: 'bg-white border-slate-300 text-slate-900 placeholder:text-slate-400 focus:border-teal-600',
      tabBar: 'bg-slate-100 border-slate-200',
      tabActive: 'bg-slate-900 text-white',
      tabIdle: 'text-slate-600 hover:text-slate-900',
      primaryBtn: 'bg-teal-600 hover:bg-teal-700 text-white',
      secondaryBtn: 'bg-white hover:bg-slate-100 text-slate-800 border-slate-300',
      accentText: 'text-teal-700',
      chartGrid: 'rgba(15, 23, 42, 0.08)',
      chartTick: '#475569',
      tooltipBg: '#ffffff',
      tooltipBorder: '#cbd5e1'
    };
  }, [isRoyal, isLuxury, isDark]);

  const showToast = useCallback((msg: string) => {
    setActionToast(msg);
    setTimeout(() => setActionToast(null), 3500);
  }, []);

  const refreshStorageAudit = useCallback(async () => {
    setStorageStats(MockDb.getStorageUsageInfo(true));
    const counts: Record<string, number> = {};
    for (const store of ALL_OFFLINE_STORES) {
      try {
        const rows = await offlineStorage.getAll(store as OfflineStoreName);
        counts[store] = Array.isArray(rows) ? rows.length : 0;
      } catch {
        counts[store] = 0;
      }
    }
    setIdbStoreCounts(counts);

    try {
      if (typeof navigator !== 'undefined' && navigator.storage && navigator.storage.estimate) {
        const est = await navigator.storage.estimate();
        if (est.quota && est.quota > 0) {
          setBrowserQuotaMB({
            usedMB: Number(((est.usage || 0) / (1024 * 1024)).toFixed(2)),
            quotaMB: Number((est.quota / (1024 * 1024)).toFixed(0))
          });
        }
      }
    } catch {}
  }, []);

  useEffect(() => {
    refreshStorageAudit();
  }, [sync.lastVerifiedAt, activeView, refreshStorageAudit]);

  const handleTriggerSync = async (
    mode: 'MANUAL_FULL' | 'SHEETS_ONLY' | 'DRIVE_ONLY' | 'OFFLINE_SAVE_ONLY'
  ) => {
    const res = await sync.runSync(mode, true);
    await onRefreshData(false);
    await refreshStorageAudit();
    if (res.status === 'COMPLETED') {
      showToast(
        mode === 'DRIVE_ONLY'
          ? `Google Drive checked: ${res.driveStats.verifiedCount + res.driveStats.cachedCount}/${res.driveStats.totalPhotosLinked} photos verified`
          : mode === 'OFFLINE_SAVE_ONLY'
          ? `Offline snapshot saved: ${res.totalRecordsSavedOffline} records locked in local vault`
          : `100% Online Verified & Saved Offline (${res.totalRecordsSavedOffline} records in ${res.lastDurationMs}ms)`
      );
    } else if (res.status === 'OFFLINE') {
      showToast('Device is offline — local saved snapshot is active and intact.');
    } else {
      showToast(res.lastError || 'Verification finished with warnings — offline cache preserved.');
    }
  };

  const handleExportAuditJson = () => {
    try {
      const report = {
        exportedAt: new Date().toISOString(),
        status: sync.status,
        overallPercent: sync.overallPercent,
        isOnline: sync.isOnline,
        lastVerifiedAt: sync.lastVerifiedAt ? new Date(sync.lastVerifiedAt).toISOString() : null,
        lastDurationMs: sync.lastDurationMs,
        totals: {
          recordsChecked: sync.totalRecordsChecked,
          recordsFetched: sync.totalRecordsFetched,
          recordsSavedOffline: sync.totalRecordsSavedOffline,
          dataSizeKB: sync.totalDataSizeKB,
          pendingOutbox: sync.pendingOutboxCount
        },
        modules: sync.modules,
        driveStats: {
          ...sync.driveStats,
          checkedItemsCount: sync.driveStats.checkedItems.length
        },
        storageStats,
        historyRuns: sync.historyRuns
      };
      const blob = new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `sync-verification-report-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      showToast('Sync verification audit report exported as JSON.');
    } catch {
      showToast('Failed to export report.');
    }
  };

  // Derived sheet modules & charts data
  const sheetModules = useMemo(
    () => sync.modules.filter((m) => m.source === 'GOOGLE_SHEETS'),
    [sync.modules]
  );

  const filteredSheetModules = useMemo(() => {
    const q = sheetSearch.trim().toLowerCase();
    if (!q) return sheetModules;
    return sheetModules.filter(
      (m) =>
        m.label.toLowerCase().includes(q) ||
        m.hindiLabel.toLowerCase().includes(q) ||
        m.key.toLowerCase().includes(q) ||
        m.detail.toLowerCase().includes(q)
    );
  }, [sheetModules, sheetSearch]);

  const sheetChartData = useMemo(
    () =>
      sheetModules.map((m) => ({
        name: m.key === 'RECEIPT_BOOKS' ? 'Receipts' : m.key === 'SEAT_HISTORY' ? 'History' : m.key.charAt(0) + m.key.slice(1).toLowerCase(),
        Offline: m.offlineCountBefore,
        Synced: m.savedOfflineCount,
        sizeKB: m.sizeKB
      })),
    [sheetModules]
  );

  const historyChartData = useMemo(() => {
    return [...sync.historyRuns]
      .reverse()
      .slice(-10)
      .map((r, idx) => ({
        run: `#${idx + 1}`,
        time: formatShortTime(r.timestamp),
        durationMs: r.durationMs,
        records: r.totalRecords
      }));
  }, [sync.historyRuns]);

  const localCachePieData = useMemo(() => {
    const usedKb = Math.max(0, Number(storageStats?.totalKb || 0));
    const dbCacheKb = Math.min(usedKb, Math.max(0, Number(storageStats?.dbCacheKb || 0)));
    const otherCacheKb = Math.max(0, Number((usedKb - dbCacheKb).toFixed(1)));
    const remainingKb = Math.max(0, Number((LOCAL_STORAGE_CAPACITY_KB - usedKb).toFixed(1)));
    return [
      { name: 'Database Snapshot Cache', value: dbCacheKb, color: '#0d9488' },
      { name: 'Settings & Metadata Cache', value: otherCacheKb, color: '#6366f1' },
      { name: 'Available Capacity', value: remainingKb, color: isDark ? '#1e293b' : '#e2e8f0' }
    ];
  }, [storageStats, isDark]);

  const filteredDriveItems = useMemo(() => {
    const q = driveSearch.trim().toLowerCase();
    return sync.driveStats.checkedItems.filter((item) => {
      if (driveFilter !== 'ALL' && item.status !== driveFilter) return false;
      if (!q) return true;
      return (
        item.userName.toLowerCase().includes(q) ||
        item.userId.toLowerCase().includes(q) ||
        (item.phone || '').includes(q)
      );
    });
  }, [sync.driveStats.checkedItems, driveFilter, driveSearch]);

  const filteredTimeline = useMemo(() => {
    const q = timelineSearch.trim().toLowerCase();
    return sync.timelineLogs.filter((evt) => {
      if (timelineFilter !== 'ALL' && evt.source !== timelineFilter) return false;
      if (!q) return true;
      return (
        evt.title.toLowerCase().includes(q) ||
        evt.detail.toLowerCase().includes(q) ||
        evt.source.toLowerCase().includes(q)
      );
    });
  }, [sync.timelineLogs, timelineFilter, timelineSearch]);

  // Live preview records for Sheet Inspector
  const inspectedRecords = useMemo(() => {
    if (!inspectSheetKey) return [];
    try {
      switch (inspectSheetKey) {
        case 'USERS':
          return (MockDb.getUsers() || []).slice(0, 25).map((u) => ({
            ID: u.id,
            Name: u.name,
            Phone: u.phone || '-',
            Role: u.role,
            Status: u.status || 'ACTIVE',
            Photo: u.photoUrl ? 'Linked' : 'None'
          }));
        case 'SEATS':
          return (MockDb.getSeats() || []).slice(0, 25).map((s) => ({
            Seat: `#${s.seatNumber}`,
            Cabin: s.cabinId || '-',
            Type: s.type || 'STANDARD',
            Status: s.status || 'AVAILABLE',
            Occupant: s.currentUserId || s.seattemporaryuserid || '-'
          }));
        case 'BOOKINGS':
          return (MockDb.getBookings() || []).slice(0, 25).map((b) => ({
            ID: b.id,
            Member: b.paymentName || b.userId,
            Seat: b.seatNumber ? `#${b.seatNumber}` : '-',
            Amount: b.amount ?? '-',
            Expiry: b.endDate || '-',
            Status: b.status || '-'
          }));
        case 'INSTALLMENTS':
          return (MockDb.getInstallments ? MockDb.getInstallments() : []).slice(0, 25).map((ins: any) => ({
            ID: ins.id,
            Member: ins.userName || ins.userId,
            Total: ins.totalAmount ?? '-',
            Paid: ins.paidAmount ?? '-',
            Remaining: ins.remainingAmount ?? '-',
            Status: ins.installmentStatus || ins.status || '-'
          }));
        case 'RECEIPT_BOOKS':
          return (MockDb.getReceiptBooks ? MockDb.getReceiptBooks() : []).slice(0, 25).map((r: any) => ({
            ID: r.id,
            Book: r.name || r.bookName || '-',
            Series: `${r.startNo ?? '-'} - ${r.endNo ?? '-'}`,
            Current: r.currentNo ?? '-',
            Active: r.isActive ? 'Yes' : 'No'
          }));
        case 'SEAT_HISTORY':
          return (MockDb.getSeatHistory ? MockDb.getSeatHistory() : []).slice(0, 25).map((h: any) => ({
            ID: h.id,
            Seat: h.seatNumber || h.seatId || '-',
            Member: h.userName || h.userId || '-',
            Action: h.action || h.type || '-',
            Date: h.timestamp || h.date || '-'
          }));
        case 'SETTINGS': {
          const s = MockDb.getSettings ? MockDb.getSettings() : null;
          if (!s) return [];
          return [
            { Key: 'app_name', Value: s.app_name || '-' },
            { Key: 'owner_upi_id', Value: s.owner_upi_id || '-' },
            { Key: 'drive_folder', Value: s.googleDriveConfig?.folderId || 'Not Configured' },
            { Key: 'smart_defrag', Value: String(s.smartDataDefragmentation ?? true) }
          ];
        }
        default:
          return [];
      }
    } catch {
      return [];
    }
  }, [inspectSheetKey, sync.lastVerifiedAt]);

  // Pipeline 5-stage visual summary
  const pipelineStages = useMemo(() => {
    const localMod = sync.modules.find((m) => m.id === 'LOCAL_CACHE');
    const outboxMod = sync.modules.find((m) => m.id === 'OUTBOX_QUEUE');
    const driveMod = sync.modules.find((m) => m.id === 'GOOGLE_DRIVE');
    const commitMod = sync.modules.find((m) => m.id === 'OFFLINE_COMMIT');
    const sheetsAvg =
      sheetModules.length > 0
        ? Math.round(sheetModules.reduce((acc, m) => acc + m.percent, 0) / sheetModules.length)
        : 0;

    return [
      {
        id: 'local',
        step: '01',
        title: 'Local Cache Audit',
        sub: `${localMod?.offlineCountBefore || 0} local records`,
        percent: localMod?.percent || 0,
        icon: Database
      },
      {
        id: 'outbox',
        step: '02',
        title: 'Outbox Upload',
        sub: sync.pendingOutboxCount > 0 ? `${sync.pendingOutboxCount} pending` : 'Queue clean',
        percent: outboxMod?.percent || 0,
        icon: UploadCloud
      },
      {
        id: 'sheets',
        step: '03',
        title: 'Google Sheets Sync',
        sub: `${sheetModules.filter((m) => m.state === 'VERIFIED').length}/${sheetModules.length} tables`,
        percent: sheetsAvg,
        icon: FileSpreadsheet
      },
      {
        id: 'drive',
        step: '04',
        title: 'Google Drive Media',
        sub: `${sync.driveStats.verifiedCount + sync.driveStats.cachedCount}/${sync.driveStats.totalPhotosLinked} photos`,
        percent: driveMod?.percent || 0,
        icon: FolderCheck
      },
      {
        id: 'commit',
        step: '05',
        title: 'Offline Vault Save',
        sub: `${sync.totalRecordsSavedOffline} saved locally`,
        percent: commitMod?.percent || 0,
        icon: HardDrive
      }
    ];
  }, [sync, sheetModules]);

  const percent = Math.max(0, Math.min(100, sync.overallPercent));
  const heroRadius = 52;
  const heroCircumference = 2 * Math.PI * heroRadius;
  const heroDashoffset = heroCircumference - (percent / 100) * heroCircumference;

  const storagePercentUsed = Math.min(
    100,
    Number(((Number(storageStats?.totalKb || 0) / LOCAL_STORAGE_CAPACITY_KB) * 100).toFixed(1))
  );

  const renderStateLabel = (state: SyncModuleStatus['state']) => {
    switch (state) {
      case 'VERIFIED':
        return <span className="text-emerald-500 font-semibold">Verified Online</span>;
      case 'SAVED':
        return <span className="text-teal-500 font-semibold">Saved Offline</span>;
      case 'FETCHING':
        return <span className="text-sky-500 font-semibold">Fetching...</span>;
      case 'CHECKING':
        return <span className="text-amber-500 font-semibold">Checking...</span>;
      case 'CACHED_OFFLINE':
        return <span className="text-amber-500 font-semibold">Local Cache</span>;
      case 'ERROR':
        return <span className="text-rose-500 font-semibold">Attention Needed</span>;
      default:
        return <span className={surface.mutedText}>Queued</span>;
    }
  };

  return (
    <div className={`w-full max-w-7xl mx-auto px-2 sm:px-4 pb-20 space-y-6 ${surface.pageText}`}>
      {/* Toast Notification */}
      {actionToast && (
        <div className="fixed bottom-16 right-4 z-50 max-w-md px-4 py-3 rounded-xl bg-emerald-600 text-white shadow-xl flex items-center gap-2.5 text-xs font-semibold">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{actionToast}</span>
        </div>
      )}

      {/* TOP COMMAND HEADER */}
      <section className={`rounded-2xl border p-5 sm:p-6 ${surface.panel}`}>
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          {/* Left: Radial Progress Gauge + Title & Bilingual Phase */}
          <div className="flex flex-col sm:flex-row sm:items-center gap-5 min-w-0">
            <div className="relative w-32 h-32 shrink-0 self-start sm:self-center">
              <svg className="w-32 h-32 -rotate-90" viewBox="0 0 120 120" role="img" aria-label={`Sync verification progress ${percent} percent`}>
                <circle
                  cx="60"
                  cy="60"
                  r={heroRadius}
                  fill="none"
                  stroke="currentColor"
                  strokeOpacity={0.12}
                  strokeWidth="9"
                />
                <circle
                  cx="60"
                  cy="60"
                  r={heroRadius}
                  fill="none"
                  stroke={
                    !sync.isOnline
                      ? '#f59e0b'
                      : sync.status === 'ERROR'
                      ? '#f43f5e'
                      : sync.isRunning
                      ? isRoyal
                        ? '#D4AF37'
                        : '#0ea5e9'
                      : '#10b981'
                  }
                  strokeWidth="9"
                  strokeLinecap="round"
                  strokeDasharray={heroCircumference}
                  strokeDashoffset={heroDashoffset}
                  className="transition-[stroke-dashoffset] duration-300 ease-out"
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="font-mono text-3xl font-extrabold tabular-nums leading-none">
                  {percent}%
                </span>
                <span className={`text-[11px] font-medium mt-1 ${surface.mutedText}`}>
                  {sync.isRunning ? 'Syncing' : !sync.isOnline ? 'Offline' : 'Complete'}
                </span>
              </div>
            </div>

            <div className="min-w-0 space-y-2">
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs">
                <span className={`inline-flex items-center gap-1.5 font-semibold ${sync.isOnline ? 'text-emerald-500' : 'text-amber-500'}`}>
                  {sync.isOnline ? <Wifi className="w-3.5 h-3.5" /> : <WifiOff className="w-3.5 h-3.5" />}
                  {sync.isOnline ? 'Online Connected' : 'Offline Vault Active'}
                </span>
                <span className={surface.mutedText} aria-hidden="true">·</span>
                <span className={surface.mutedText}>
                  Google Sheets &amp; Drive Live Verification
                </span>
                <span className={surface.mutedText} aria-hidden="true">·</span>
                <span className={`font-mono tabular-nums ${surface.mutedText}`}>
                  Last Check: {formatISTTime(sync.lastVerifiedAt)}
                </span>
              </div>

              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-balance">
                Online Data Sync &amp; Offline Vault Dashboard
              </h1>

              <div className="space-y-0.5">
                <p className="text-sm font-medium">{sync.phaseLabel}</p>
                <p className={`text-xs ${surface.mutedText}`}>{sync.phaseHindiLabel}</p>
              </div>
            </div>
          </div>

          {/* Right: Action Buttons */}
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {onBack && (
              <button
                type="button"
                onClick={onBack}
                className={`px-3.5 py-2.5 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0 ${surface.secondaryBtn}`}
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => handleTriggerSync('MANUAL_FULL')}
              disabled={sync.isRunning}
              className={`px-4 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2 transition cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-60 ${surface.primaryBtn}`}
            >
              <RefreshCw className={`w-4 h-4 ${sync.isRunning ? 'animate-spin' : ''}`} />
              <span>{sync.isRunning ? `Checking ${percent}%...` : 'Verify & Sync All'}</span>
            </button>

            <button
              type="button"
              onClick={() => handleTriggerSync('SHEETS_ONLY')}
              disabled={sync.isRunning || !sync.isOnline}
              className={`px-3.5 py-2.5 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50 ${surface.secondaryBtn}`}
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>Check Sheets</span>
            </button>

            <button
              type="button"
              onClick={() => handleTriggerSync('DRIVE_ONLY')}
              disabled={sync.isRunning || !sync.isOnline}
              className={`px-3.5 py-2.5 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50 ${surface.secondaryBtn}`}
            >
              <FolderCheck className="w-3.5 h-3.5" />
              <span>Check Drive</span>
            </button>

            <button
              type="button"
              onClick={handleExportAuditJson}
              className={`px-3.5 py-2.5 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0 ${surface.secondaryBtn}`}
              title="Download sync verification audit report as JSON"
            >
              <Download className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Export Report</span>
            </button>
          </div>
        </div>

        {/* 5-STAGE PIPELINE STEPPER */}
        <div className={`mt-6 pt-5 border-t ${surface.divider}`}>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            {pipelineStages.map((stage) => {
              const Icon = stage.icon;
              const isDone = stage.percent >= 100;
              const isWorking = stage.percent > 0 && stage.percent < 100;
              return (
                <div
                  key={stage.id}
                  className={`rounded-xl border p-3 transition-colors ${surface.panelAlt}`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className={`font-mono text-[11px] font-semibold ${surface.mutedText}`}>
                      {stage.step}
                    </span>
                    <span className={`font-mono text-xs font-bold tabular-nums ${
                      isDone ? 'text-emerald-500' : isWorking ? 'text-sky-500' : surface.mutedText
                    }`}>
                      {stage.percent}%
                    </span>
                  </div>
                  <div className="flex items-center gap-2 mt-2">
                    <Icon className={`w-4 h-4 shrink-0 ${
                      isDone ? 'text-emerald-500' : isWorking ? 'text-sky-500' : surface.mutedText
                    }`} />
                    <span className="text-xs font-semibold truncate">{stage.title}</span>
                  </div>
                  <p className={`text-[11px] mt-1 truncate ${surface.mutedText}`}>{stage.sub}</p>
                  <div className="mt-2.5 h-1.5 w-full rounded-full bg-slate-500/20 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        isDone ? 'bg-emerald-500' : isWorking ? 'bg-sky-500' : 'bg-slate-400/50'
                      }`}
                      style={{ width: `${stage.percent}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 4-COLUMN EXECUTIVE KPI STRIP */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className={`rounded-2xl border p-4 ${surface.panel}`}>
          <div className="flex items-center justify-between">
            <span className={`text-xs font-medium ${surface.mutedText}`}>Online Sync Progress</span>
            <Activity className={`w-4 h-4 ${surface.accentText}`} />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-mono text-2xl font-bold tabular-nums">{percent}%</span>
            <span className={`text-xs font-mono tabular-nums ${surface.mutedText}`}>
              {sync.lastDurationMs > 0 ? `${(sync.lastDurationMs / 1000).toFixed(2)}s` : 'Ready'}
            </span>
          </div>
          <p className={`text-xs mt-1 ${surface.mutedText}`}>
            Trigger: {sync.trigger.replace(/_/g, ' ')}
          </p>
        </div>

        <div className={`rounded-2xl border p-4 ${surface.panel}`}>
          <div className="flex items-center justify-between">
            <span className={`text-xs font-medium ${surface.mutedText}`}>Google Sheets Checked</span>
            <FileSpreadsheet className="w-4 h-4 text-emerald-500" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-mono text-2xl font-bold tabular-nums">
              {sync.totalRecordsChecked.toLocaleString('en-IN')}
            </span>
            <span className={`text-xs ${surface.mutedText}`}>records</span>
          </div>
          <p className={`text-xs mt-1 font-mono tabular-nums ${surface.mutedText}`}>
            {sheetModules.filter((m) => m.state === 'VERIFIED').length}/{sheetModules.length} sheets verified · {sync.totalDataSizeKB} KB
          </p>
        </div>

        <div className={`rounded-2xl border p-4 ${surface.panel}`}>
          <div className="flex items-center justify-between">
            <span className={`text-xs font-medium ${surface.mutedText}`}>Google Drive Media</span>
            <FolderCheck className="w-4 h-4 text-sky-500" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-mono text-2xl font-bold tabular-nums">
              {sync.driveStats.verifiedCount + sync.driveStats.cachedCount}
            </span>
            <span className={`text-xs font-mono tabular-nums ${surface.mutedText}`}>
              / {sync.driveStats.totalPhotosLinked} photos
            </span>
          </div>
          <p className={`text-xs mt-1 ${surface.mutedText}`}>
            {sync.driveStats.folderConfigured ? 'Drive folder linked' : 'Direct photo links'} · {sync.driveStats.driveHostedCount} on Drive
          </p>
        </div>

        <div className={`rounded-2xl border p-4 ${surface.panel}`}>
          <div className="flex items-center justify-between">
            <span className={`text-xs font-medium ${surface.mutedText}`}>Offline Local Vault</span>
            <HardDrive className="w-4 h-4 text-indigo-500" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-mono text-2xl font-bold tabular-nums">
              {storageStats.totalKb}
            </span>
            <span className={`text-xs ${surface.mutedText}`}>KB cached</span>
          </div>
          <p className={`text-xs mt-1 font-mono tabular-nums ${surface.mutedText}`}>
            {offlineStorage.getStorageEngineType()} · {storagePercentUsed}% of 5 MB quota
          </p>
        </div>
      </section>

      {/* SEGMENTED MULTI-VIEW NAVIGATION BAR */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className={`flex items-center gap-1 p-1 rounded-xl border overflow-x-auto ${surface.tabBar}`}>
          {(
            [
              { id: 'OVERVIEW', label: 'Overview & Charts', icon: Activity },
              { id: 'SHEETS', label: 'Google Sheets Matrix', icon: FileSpreadsheet },
              { id: 'DRIVE', label: 'Google Drive Media', icon: ImageIcon },
              { id: 'OFFLINE_VAULT', label: 'Offline Storage Vault', icon: HardDrive },
              { id: 'TIMELINE', label: 'Sync Timeline & Runs', icon: Clock }
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = activeView === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveView(tab.id)}
                className={`px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-2 transition cursor-pointer whitespace-nowrap shrink-0 ${
                  active ? surface.tabActive : surface.tabIdle
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {isStaff && onNavigateTab && (
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onNavigateTab('BACKUP_SYNC_HUB')}
              className={`px-3 py-2 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0 ${surface.secondaryBtn}`}
            >
              <UploadCloud className="w-3.5 h-3.5" />
              <span>Outbox Queue ({sync.pendingOutboxCount})</span>
            </button>
            {(currentUser.role === Role.OWNER || currentUser.role === Role.MASTER) && (
              <button
                type="button"
                onClick={() => onNavigateTab('CONTROL_APP')}
                className={`px-3 py-2 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0 ${surface.secondaryBtn}`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>Diagnostics Config</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* ================================================================= */}
      {/* VIEW 1: OVERVIEW & ANALYTICS                                      */}
      {/* ================================================================= */}
      {activeView === 'OVERVIEW' && (
        <div className="space-y-6">
          {/* Analytics Row */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Recharts Bar Chart: Google Sheets Records Synced */}
            <div className={`lg:col-span-7 min-w-0 overflow-hidden rounded-2xl border p-5 ${surface.panel}`}>
              <div className="flex items-center justify-between gap-2 mb-4">
                <div>
                  <h2 className="text-sm font-bold">Records Verified per Google Sheet</h2>
                  <p className={`text-xs ${surface.mutedText}`}>
                    Comparison of previous offline cache vs. verified online records saved locally
                  </p>
                </div>
                <span className={`font-mono text-xs font-semibold tabular-nums ${surface.mutedText}`}>
                  7 Tables
                </span>
              </div>
              <div className="h-64 w-full min-w-0">
                <SafeChartContainer minHeight={256}>
                  <BarChart data={sheetChartData} margin={{ top: 8, right: 12, left: -12, bottom: 4 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke={surface.chartGrid} vertical={false} />
                    <XAxis
                      dataKey="name"
                      tick={{ fill: surface.chartTick, fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      tick={{ fill: surface.chartTick, fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: surface.tooltipBg,
                        borderColor: surface.tooltipBorder,
                        borderRadius: '10px',
                        fontSize: '12px'
                      }}
                    />
                    <Bar dataKey="Offline" name="Before Check (Offline)" fill="#64748b" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="Synced" name="Verified & Saved Offline" fill="#10b981" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </SafeChartContainer>
              </div>
            </div>

            {/* Recharts Area Chart: Sync Speed History */}
            <div className={`lg:col-span-5 min-w-0 overflow-hidden rounded-2xl border p-5 ${surface.panel}`}>
              <div className="flex items-center justify-between gap-2 mb-4">
                <div>
                  <h2 className="text-sm font-bold">Sync Speed Telemetry</h2>
                  <p className={`text-xs ${surface.mutedText}`}>
                    Duration (ms) across recent startup &amp; manual verification runs
                  </p>
                </div>
                <span className={`font-mono text-xs font-semibold tabular-nums ${surface.mutedText}`}>
                  {historyChartData.length} runs
                </span>
              </div>
              {historyChartData.length === 0 ? (
                <div className={`h-64 flex flex-col items-center justify-center text-center rounded-xl border border-dashed ${surface.divider}`}>
                  <Clock className={`w-6 h-6 mb-2 ${surface.mutedText}`} />
                  <p className="text-xs font-semibold">No run history recorded yet</p>
                  <p className={`text-xs mt-1 ${surface.mutedText}`}>
                    Click Verify &amp; Sync All to record baseline latency.
                  </p>
                </div>
              ) : (
                <div className="h-64 w-full min-w-0">
                  <SafeChartContainer minHeight={256}>
                    <AreaChart data={historyChartData} margin={{ top: 8, right: 12, left: -12, bottom: 4 }}>
                      <defs>
                        <linearGradient id="syncLatencyGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#0ea5e9" stopOpacity={0.35} />
                          <stop offset="95%" stopColor="#0ea5e9" stopOpacity={0.02} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke={surface.chartGrid} vertical={false} />
                      <XAxis
                        dataKey="run"
                        tick={{ fill: surface.chartTick, fontSize: 11 }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <YAxis
                        tick={{ fill: surface.chartTick, fontSize: 11 }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: surface.tooltipBg,
                          borderColor: surface.tooltipBorder,
                          borderRadius: '10px',
                          fontSize: '12px'
                        }}
                      />
                      <Area
                        type="monotone"
                        dataKey="durationMs"
                        name="Duration (ms)"
                        stroke="#0ea5e9"
                        strokeWidth={2}
                        fill="url(#syncLatencyGrad)"
                      />
                    </AreaChart>
                  </SafeChartContainer>
                </div>
              )}
            </div>
          </div>

          {/* Complete 11-Module Verification Matrix */}
          <div className={`rounded-2xl border overflow-hidden ${surface.panel}`}>
            <div className={`px-5 py-4 border-b flex flex-wrap items-center justify-between gap-2 ${surface.divider}`}>
              <div>
                <h2 className="text-sm font-bold">End-to-End Verification Checklist</h2>
                <p className={`text-xs ${surface.mutedText}`}>
                  Live percentage completion across Local Cache, Google Sheets, Google Drive &amp; Offline Commit
                </p>
              </div>
              <span className={`font-mono text-xs font-semibold tabular-nums ${surface.mutedText}`}>
                {sync.modules.filter((m) => m.percent >= 100).length} / {sync.modules.length} stages complete
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className={`border-b ${surface.divider} ${surface.mutedText}`}>
                    <th className="py-3 px-4 font-semibold">Module / Data Source</th>
                    <th className="py-3 px-4 font-semibold">Origin</th>
                    <th className="py-3 px-4 font-semibold text-right">Records</th>
                    <th className="py-3 px-4 font-semibold text-right">Size</th>
                    <th className="py-3 px-4 font-semibold">Progress</th>
                    <th className="py-3 px-4 font-semibold">Status</th>
                  </tr>
                </thead>
                <tbody className={`divide-y ${surface.divider}`}>
                  {sync.modules.map((mod) => (
                    <tr key={mod.id} className="hover:bg-slate-500/5 transition-colors">
                      <td className="py-3 px-4">
                        <div className="font-semibold">{mod.label}</div>
                        <div className={`text-[11px] ${surface.mutedText}`}>{mod.detail}</div>
                      </td>
                      <td className={`py-3 px-4 font-mono text-[11px] ${surface.mutedText}`}>
                        {mod.source.replace(/_/g, ' ')}
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-semibold tabular-nums">
                        {mod.savedOfflineCount.toLocaleString('en-IN')}
                        {mod.delta !== 0 && (
                          <span className={`ml-1.5 text-[11px] ${mod.delta > 0 ? 'text-emerald-500' : 'text-amber-500'}`}>
                            ({mod.delta > 0 ? `+${mod.delta}` : mod.delta})
                          </span>
                        )}
                      </td>
                      <td className={`py-3 px-4 text-right font-mono tabular-nums ${surface.mutedText}`}>
                        {mod.sizeKB > 0 ? `${mod.sizeKB} KB` : '—'}
                      </td>
                      <td className="py-3 px-4 min-w-[140px]">
                        <div className="flex items-center gap-2.5">
                          <div className="flex-1 h-1.5 rounded-full bg-slate-500/20 overflow-hidden">
                            <div
                              className={`h-full rounded-full transition-all duration-300 ${
                                mod.state === 'ERROR'
                                  ? 'bg-rose-500'
                                  : mod.percent >= 100
                                  ? 'bg-emerald-500'
                                  : 'bg-sky-500'
                              }`}
                              style={{ width: `${mod.percent}%` }}
                            />
                          </div>
                          <span className="font-mono text-[11px] font-bold tabular-nums w-9 text-right">
                            {mod.percent}%
                          </span>
                        </div>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">{renderStateLabel(mod.state)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* VIEW 2: GOOGLE SHEETS MATRIX & LIVE RECORD INSPECTOR              */}
      {/* ================================================================= */}
      {activeView === 'SHEETS' && (
        <div className={`rounded-2xl border overflow-hidden ${surface.panel}`}>
          <div className={`p-5 border-b flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${surface.divider}`}>
            <div>
              <h2 className="text-base font-bold">Google Spreadsheet Live Matrix</h2>
              <p className={`text-xs ${surface.mutedText}`}>
                Inspect synced worksheet row counts, offline diffs, payload sizes, and preview saved records
              </p>
            </div>
            <div className="flex items-center gap-2">
              <div className="relative">
                <Search className={`w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 ${surface.mutedText}`} />
                <input
                  type="text"
                  value={sheetSearch}
                  onChange={(e) => setSheetSearch(e.target.value)}
                  placeholder="Search worksheet..."
                  className={`pl-8 pr-3 py-2 rounded-xl border text-xs outline-none w-52 ${surface.input}`}
                />
              </div>
              <button
                type="button"
                onClick={() => handleTriggerSync('SHEETS_ONLY')}
                disabled={sync.isRunning || !sync.isOnline}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50 ${surface.primaryBtn}`}
              >
                <RefreshCw className={`w-3.5 h-3.5 ${sync.isRunning ? 'animate-spin' : ''}`} />
                <span>Re-Check Sheets</span>
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className={`border-b ${surface.divider} ${surface.mutedText}`}>
                  <th className="py-3 px-4 font-semibold">Worksheet</th>
                  <th className="py-3 px-4 font-semibold text-right">Offline Before</th>
                  <th className="py-3 px-4 font-semibold text-right">Online Verified</th>
                  <th className="py-3 px-4 font-semibold text-right">Diff</th>
                  <th className="py-3 px-4 font-semibold text-right">Payload</th>
                  <th className="py-3 px-4 font-semibold">Status</th>
                  <th className="py-3 px-4 font-semibold text-right">Inspect</th>
                </tr>
              </thead>
              <tbody className={`divide-y ${surface.divider}`}>
                {filteredSheetModules.map((sheet) => (
                  <tr key={sheet.id} className="hover:bg-slate-500/5 transition-colors">
                    <td className="py-3.5 px-4">
                      <div className="font-semibold">{sheet.label}</div>
                      <div className={`text-[11px] ${surface.mutedText}`}>
                        {sheet.hindiLabel} · Sheet: <span className="font-mono">{sheet.key}</span>
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums">
                      {sheet.offlineCountBefore.toLocaleString('en-IN')}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono font-bold tabular-nums">
                      {sheet.onlineCount.toLocaleString('en-IN')}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums">
                      {sheet.delta === 0 ? (
                        <span className={surface.mutedText}>0 (Matched)</span>
                      ) : sheet.delta > 0 ? (
                        <span className="text-emerald-500 font-semibold">+{sheet.delta}</span>
                      ) : (
                        <span className="text-amber-500 font-semibold">{sheet.delta}</span>
                      )}
                    </td>
                    <td className={`py-3.5 px-4 text-right font-mono tabular-nums ${surface.mutedText}`}>
                      {sheet.sizeKB} KB
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">{renderStateLabel(sheet.state)}</td>
                    <td className="py-3.5 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => setInspectSheetKey(sheet.key)}
                        className={`px-3 py-1.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap ${surface.secondaryBtn}`}
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>Preview</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* VIEW 3: GOOGLE DRIVE MEDIA & STUDENT PHOTO VERIFICATION           */}
      {/* ================================================================= */}
      {activeView === 'DRIVE' && (
        <div className="space-y-5">
          {/* Drive Config & Summary Header */}
          <div className={`rounded-2xl border p-5 ${surface.panel}`}>
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-xs">
                  <span className={`font-semibold ${sync.driveStats.folderConfigured ? 'text-emerald-500' : 'text-amber-500'}`}>
                    {sync.driveStats.folderConfigured ? 'Google Drive Folder Linked' : 'Direct Photo URLs Mode'}
                  </span>
                  <span className={surface.mutedText} aria-hidden="true">·</span>
                  <span className={`font-mono ${surface.mutedText}`}>
                    {sync.driveStats.folderId ? `ID: ${sync.driveStats.folderId}` : 'Configure folder in Control Console'}
                  </span>
                </div>
                <h2 className="text-base font-bold">Google Drive Student Photos &amp; Media Verification</h2>
                <p className={`text-xs ${surface.mutedText}`}>
                  {sync.driveStats.totalPhotosLinked} linked photos across {sync.driveStats.totalMembers} members · {sync.driveStats.verifiedCount} verified online · {sync.driveStats.cachedCount} locally cached · {sync.driveStats.missingPhotoMembers} members without photo
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => handleTriggerSync('DRIVE_ONLY')}
                  disabled={sync.isRunning || !sync.isOnline}
                  className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50 ${surface.primaryBtn}`}
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${sync.isRunning ? 'animate-spin' : ''}`} />
                  <span>Re-Verify Drive Photos</span>
                </button>
              </div>
            </div>

            {/* Filter & Search Bar */}
            <div className={`mt-4 pt-4 border-t flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${surface.divider}`}>
              <div className={`inline-flex items-center gap-1 p-1 rounded-lg border ${surface.tabBar}`}>
                {(['ALL', 'VERIFIED', 'CACHED', 'UNREACHABLE'] as const).map((statusKey) => (
                  <button
                    key={statusKey}
                    type="button"
                    onClick={() => setDriveFilter(statusKey)}
                    className={`px-3 py-1.5 rounded-md text-xs font-semibold transition cursor-pointer whitespace-nowrap ${
                      driveFilter === statusKey ? surface.tabActive : surface.tabIdle
                    }`}
                  >
                    {statusKey === 'ALL'
                      ? `All (${sync.driveStats.checkedItems.length})`
                      : statusKey === 'VERIFIED'
                      ? `Verified (${sync.driveStats.verifiedCount})`
                      : statusKey === 'CACHED'
                      ? `Cached (${sync.driveStats.cachedCount})`
                      : `Unreachable (${sync.driveStats.unreachableCount})`}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2">
                <div className="relative flex-1 sm:flex-initial">
                  <Search className={`w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 ${surface.mutedText}`} />
                  <input
                    type="text"
                    value={driveSearch}
                    onChange={(e) => setDriveSearch(e.target.value)}
                    placeholder="Search member photo..."
                    className={`pl-8 pr-3 py-2 rounded-xl border text-xs outline-none w-full sm:w-52 ${surface.input}`}
                  />
                </div>
                <div className={`inline-flex items-center p-1 rounded-lg border ${surface.tabBar}`}>
                  <button
                    type="button"
                    onClick={() => setDriveLayout('GRID')}
                    className={`p-1.5 rounded-md transition cursor-pointer ${driveLayout === 'GRID' ? surface.tabActive : surface.tabIdle}`}
                    title="Grid View"
                  >
                    <LayoutGrid className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDriveLayout('LIST')}
                    className={`p-1.5 rounded-md transition cursor-pointer ${driveLayout === 'LIST' ? surface.tabActive : surface.tabIdle}`}
                    title="Table View"
                  >
                    <List className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Photo Asset Grid or Table */}
          {filteredDriveItems.length === 0 ? (
            <div className={`rounded-2xl border border-dashed p-10 text-center ${surface.panel}`}>
              <ImageIcon className={`w-8 h-8 mx-auto mb-2 ${surface.mutedText}`} />
              <p className="text-sm font-semibold">No Google Drive photos match this filter</p>
              <p className={`text-xs mt-1 ${surface.mutedText}`}>
                Run Check Drive to scan member photos or adjust your search filter.
              </p>
            </div>
          ) : driveLayout === 'GRID' ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
              {filteredDriveItems.slice(0, 48).map((item: DrivePhotoCheckItem) => (
                <div key={item.userId} className={`rounded-xl border p-3.5 flex items-center gap-3 ${surface.panel}`}>
                  <div className="w-12 h-12 rounded-lg overflow-hidden bg-slate-500/15 shrink-0 flex items-center justify-center">
                    <img
                      src={item.directUrl}
                      alt={item.userName}
                      referrerPolicy="no-referrer"
                      loading="lazy"
                      className="w-full h-full object-cover"
                      onError={(e) => {
                        (e.currentTarget as HTMLImageElement).style.display = 'none';
                      }}
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-bold truncate">{item.userName}</div>
                    <div className={`text-[11px] font-mono truncate ${surface.mutedText}`}>
                      {item.source.replace('_', ' ')} {item.latencyMs ? `· ${item.latencyMs}ms` : ''}
                    </div>
                    <div className="text-[11px] mt-1 font-semibold">
                      {item.status === 'VERIFIED' ? (
                        <span className="text-emerald-500">Verified Online</span>
                      ) : item.status === 'CACHED' ? (
                        <span className="text-sky-500">Cached Locally</span>
                      ) : (
                        <span className="text-rose-500">Unreachable</span>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className={`rounded-2xl border overflow-hidden ${surface.panel}`}>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className={`border-b ${surface.divider} ${surface.mutedText}`}>
                      <th className="py-3 px-4 font-semibold">Member</th>
                      <th className="py-3 px-4 font-semibold">Source</th>
                      <th className="py-3 px-4 font-semibold text-right">Latency</th>
                      <th className="py-3 px-4 font-semibold">Status</th>
                      <th className="py-3 px-4 font-semibold text-right">Link</th>
                    </tr>
                  </thead>
                  <tbody className={`divide-y ${surface.divider}`}>
                    {filteredDriveItems.slice(0, 60).map((item) => (
                      <tr key={item.userId} className="hover:bg-slate-500/5">
                        <td className="py-3 px-4">
                          <div className="font-semibold">{item.userName}</div>
                          <div className={`text-[11px] font-mono ${surface.mutedText}`}>{item.userId}</div>
                        </td>
                        <td className={`py-3 px-4 font-mono text-[11px] ${surface.mutedText}`}>{item.source}</td>
                        <td className={`py-3 px-4 text-right font-mono tabular-nums ${surface.mutedText}`}>
                          {item.latencyMs ? `${item.latencyMs} ms` : '—'}
                        </td>
                        <td className="py-3 px-4 font-semibold">
                          {item.status === 'VERIFIED' ? (
                            <span className="text-emerald-500">Verified Online</span>
                          ) : item.status === 'CACHED' ? (
                            <span className="text-sky-500">Cached Locally</span>
                          ) : (
                            <span className="text-rose-500">Unreachable</span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right">
                          {item.directUrl.startsWith('http') ? (
                            <a
                              href={item.directUrl}
                              target="_blank"
                              rel="noreferrer"
                              className={`inline-flex items-center gap-1 text-xs font-semibold hover:underline ${surface.accentText}`}
                            >
                              <span>Open</span>
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          ) : (
                            <span className={surface.mutedText}>Local</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ================================================================= */}
      {/* VIEW 4: OFFLINE STORAGE VAULT & CAPACITY (RECHARTS PIE + IDB)     */}
      {/* ================================================================= */}
      {activeView === 'OFFLINE_VAULT' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left: Recharts Storage Usage Capacity Pie Chart */}
          <div className={`lg:col-span-5 min-w-0 overflow-hidden rounded-2xl border p-5 flex flex-col justify-between ${surface.panel}`}>
            <div>
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-bold">Offline Storage Usage vs. Capacity</h2>
                  <p className={`text-xs ${surface.mutedText}`}>
                    Local cache footprint out of 5,120 KB browser quota
                  </p>
                </div>
                <button
                  type="button"
                  onClick={refreshStorageAudit}
                  className={`p-2 rounded-lg border transition cursor-pointer ${surface.secondaryBtn}`}
                  title="Refresh local storage readings"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="relative h-60 w-full min-w-0 mt-3">
                <SafeChartContainer minHeight={240}>
                  <PieChart>
                    <Pie
                      data={localCachePieData}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius="54%"
                      outerRadius="80%"
                      paddingAngle={2}
                      stroke="none"
                    >
                      {localCachePieData.map((entry) => (
                        <Cell key={entry.name} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(val: any) => [`${Number(val || 0)} KB`, 'Storage']}
                      contentStyle={{
                        backgroundColor: surface.tooltipBg,
                        borderColor: surface.tooltipBorder,
                        borderRadius: '10px',
                        fontSize: '12px'
                      }}
                    />
                  </PieChart>
                </SafeChartContainer>
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                  <span className="font-mono text-xl font-bold tabular-nums">{storagePercentUsed}%</span>
                  <span className={`text-[11px] font-mono tabular-nums ${surface.mutedText}`}>
                    {storageStats.totalKb} / {LOCAL_STORAGE_CAPACITY_KB} KB
                  </span>
                </div>
              </div>

              <div className="space-y-2 mt-2">
                {localCachePieData.map((item) => (
                  <div key={item.name} className="flex items-center justify-between text-xs">
                    <span className="flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-sm shrink-0" style={{ backgroundColor: item.color }} />
                      <span>{item.name}</span>
                    </span>
                    <span className="font-mono font-semibold tabular-nums">{item.value} KB</span>
                  </div>
                ))}
                {browserQuotaMB && (
                  <div className={`pt-2 mt-2 border-t flex items-center justify-between text-xs ${surface.divider} ${surface.mutedText}`}>
                    <span>IndexedDB Browser Pool</span>
                    <span className="font-mono tabular-nums">
                      {browserQuotaMB.usedMB} MB / {browserQuotaMB.quotaMB} MB
                    </span>
                  </div>
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={() => handleTriggerSync('OFFLINE_SAVE_ONLY')}
              disabled={sync.isRunning}
              className={`mt-5 w-full py-2.5 px-4 rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition cursor-pointer disabled:opacity-50 ${surface.primaryBtn}`}
            >
              <ShieldCheck className="w-4 h-4" />
              <span>Force Save Offline Snapshot Now</span>
            </button>
          </div>

          {/* Right: IndexedDB Store-by-Store Table */}
          <div className={`lg:col-span-7 rounded-2xl border overflow-hidden ${surface.panel}`}>
            <div className={`px-5 py-4 border-b flex items-center justify-between ${surface.divider}`}>
              <div>
                <h2 className="text-sm font-bold">IndexedDB &amp; Offline Store Inventory</h2>
                <p className={`text-xs ${surface.mutedText}`}>
                  Active engine: {offlineStorage.getStorageEngineType()} · Dual redundancy with LocalStorage
                </p>
              </div>
              <span className={`font-mono text-xs font-semibold tabular-nums ${surface.mutedText}`}>
                {ALL_OFFLINE_STORES.length} stores
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className={`border-b ${surface.divider} ${surface.mutedText}`}>
                    <th className="py-3 px-4 font-semibold">Object Store</th>
                    <th className="py-3 px-4 font-semibold text-right">Saved Records</th>
                    <th className="py-3 px-4 font-semibold">Availability</th>
                  </tr>
                </thead>
                <tbody className={`divide-y ${surface.divider}`}>
                  {ALL_OFFLINE_STORES.map((store) => {
                    const count = idbStoreCounts[store] ?? 0;
                    return (
                      <tr key={store} className="hover:bg-slate-500/5">
                        <td className="py-2.5 px-4 font-mono font-semibold">{store}</td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums font-bold">
                          {count.toLocaleString('en-IN')}
                        </td>
                        <td className="py-2.5 px-4">
                          {store === 'SYNC_QUEUE' ? (
                            <span className={count === 0 ? 'text-emerald-500 font-semibold' : 'text-amber-500 font-semibold'}>
                              {count === 0 ? 'Clean (0 Pending)' : `${count} Queued`}
                            </span>
                          ) : count > 0 ? (
                            <span className="text-emerald-500 font-semibold">Ready Offline</span>
                          ) : (
                            <span className={surface.mutedText}>Empty</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* VIEW 5: LIVE SYNC TIMELINE & HISTORICAL RUN LOGS                  */}
      {/* ================================================================= */}
      {activeView === 'TIMELINE' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Live Event Stream */}
          <div className={`lg:col-span-7 rounded-2xl border overflow-hidden ${surface.panel}`}>
            <div className={`p-4 border-b space-y-3 ${surface.divider}`}>
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-bold">Live Sync Verification Log</h2>
                  <p className={`text-xs ${surface.mutedText}`}>
                    Real-time step trace of Google Sheets, Google Drive &amp; Offline DB saves
                  </p>
                </div>
                <span className={`font-mono text-xs tabular-nums ${surface.mutedText}`}>
                  {filteredTimeline.length} events
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className={`inline-flex items-center gap-1 p-1 rounded-lg border ${surface.tabBar}`}>
                  {(['ALL', 'SHEETS', 'DRIVE', 'OFFLINE_DB', 'OUTBOX'] as const).map((src) => (
                    <button
                      key={src}
                      type="button"
                      onClick={() => setTimelineFilter(src)}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition cursor-pointer whitespace-nowrap ${
                        timelineFilter === src ? surface.tabActive : surface.tabIdle
                      }`}
                    >
                      {src === 'ALL' ? 'All' : src.replace('_', ' ')}
                    </button>
                  ))}
                </div>
                <input
                  type="text"
                  value={timelineSearch}
                  onChange={(e) => setTimelineSearch(e.target.value)}
                  placeholder="Filter events..."
                  className={`px-3 py-1.5 rounded-lg border text-xs outline-none flex-1 min-w-[140px] ${surface.input}`}
                />
              </div>
            </div>

            <div className="max-h-[420px] overflow-y-auto divide-y divide-slate-500/10">
              {filteredTimeline.length === 0 ? (
                <div className="p-8 text-center text-xs opacity-70">No events logged yet.</div>
              ) : (
                filteredTimeline.map((evt) => (
                  <div key={evt.id} className="p-3.5 flex items-start justify-between gap-3 text-xs">
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-2">
                        <span className={`font-mono text-[11px] font-bold ${
                          evt.status === 'SUCCESS'
                            ? 'text-emerald-500'
                            : evt.status === 'WARN'
                            ? 'text-amber-500'
                            : evt.status === 'ERROR'
                            ? 'text-rose-500'
                            : 'text-sky-500'
                        }`}>
                          {evt.source}
                        </span>
                        <span className="font-semibold truncate">{evt.title}</span>
                      </div>
                      <p className={`text-[11px] ${surface.mutedText}`}>{evt.detail}</p>
                    </div>
                    <div className={`text-right font-mono text-[11px] tabular-nums shrink-0 ${surface.mutedText}`}>
                      <div>{formatShortTime(evt.timestamp)}</div>
                      <div>{evt.percent}% {evt.durationMs ? `· ${evt.durationMs}ms` : ''}</div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Historical Runs Table */}
          <div className={`lg:col-span-5 rounded-2xl border overflow-hidden ${surface.panel}`}>
            <div className={`p-4 border-b ${surface.divider}`}>
              <h2 className="text-sm font-bold">Recent Sync Sessions</h2>
              <p className={`text-xs ${surface.mutedText}`}>
                Last {sync.historyRuns.length} startup, reconnect &amp; manual verifications
              </p>
            </div>
            <div className="max-h-[460px] overflow-y-auto divide-y divide-slate-500/10">
              {sync.historyRuns.length === 0 ? (
                <div className="p-8 text-center text-xs opacity-70">No completed runs yet.</div>
              ) : (
                sync.historyRuns.map((run) => (
                  <div key={run.id} className="p-3.5 text-xs space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold">
                        {run.trigger.replace(/_/g, ' ')}
                      </span>
                      <span className={`font-mono text-[11px] font-bold ${
                        run.status === 'SUCCESS' ? 'text-emerald-500' : 'text-amber-500'
                      }`}>
                        {run.status} · {run.percent}%
                      </span>
                    </div>
                    <p className={`text-[11px] ${surface.mutedText}`}>{run.summary}</p>
                    <div className={`flex items-center justify-between text-[11px] font-mono tabular-nums ${surface.mutedText}`}>
                      <span>{formatISTTime(run.timestamp)}</span>
                      <span>{run.durationMs}ms · {run.dataSizeKB} KB</span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* LIVE SHEET RECORD INSPECTOR MODAL                                 */}
      {/* ================================================================= */}
      {inspectSheetKey && (
        <div
          onClick={() => setInspectSheetKey(null)}
          className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`w-full max-w-4xl max-h-[82vh] rounded-2xl border shadow-2xl flex flex-col overflow-hidden ${surface.panel}`}
          >
            <div className={`px-5 py-4 border-b flex items-center justify-between gap-3 ${surface.divider}`}>
              <div>
                <h3 className="text-sm font-bold">
                  Synced Records Preview: <span className="font-mono">{inspectSheetKey}</span>
                </h3>
                <p className={`text-xs ${surface.mutedText}`}>
                  Showing up to 25 live records currently saved in offline vault
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInspectSheetKey(null)}
                className={`p-2 rounded-lg border transition cursor-pointer ${surface.secondaryBtn}`}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="overflow-auto flex-1">
              {inspectedRecords.length === 0 ? (
                <div className="p-10 text-center text-xs opacity-70">No records stored in this sheet yet.</div>
              ) : (
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className={`border-b ${surface.divider} ${surface.mutedText}`}>
                      {Object.keys(inspectedRecords[0]).map((col) => (
                        <th key={col} className="py-2.5 px-4 font-semibold whitespace-nowrap">
                          {col}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className={`divide-y ${surface.divider}`}>
                    {inspectedRecords.map((row, rIdx) => (
                      <tr key={rIdx} className="hover:bg-slate-500/5">
                        {Object.values(row).map((val, cIdx) => (
                          <td key={cIdx} className="py-2.5 px-4 font-mono text-[11px] whitespace-nowrap max-w-[220px] truncate">
                            {String(val)}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default OnlineSyncDashboard;
