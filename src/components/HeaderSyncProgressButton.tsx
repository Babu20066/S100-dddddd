import React from 'react';
import {
  RefreshCw,
  CloudCheck,
  WifiOff,
  AlertTriangle,
  HardDriveDownload,
  CloudDownload
} from 'lucide-react';
import { AppTheme } from '../../UI';
import { useOnlineSyncProgress } from '../hooks/useOnlineSyncProgress';

interface HeaderSyncProgressButtonProps {
  theme: AppTheme;
  isActive: boolean;
  pendingOutboxCount?: number;
  onOpenDashboard: () => void;
}

export const HeaderSyncProgressButton: React.FC<HeaderSyncProgressButtonProps> = React.memo(({
  theme,
  isActive,
  pendingOutboxCount = 0,
  onOpenDashboard
}) => {
  const sync = useOnlineSyncProgress();

  const isDark = theme === 'DARK' || theme === 'ROYAL' || theme === 'LUXURY';
  const isRoyal = theme === 'ROYAL';
  const isLuxury = theme === 'LUXURY';

  const percent = Math.max(0, Math.min(100, sync.overallPercent));
  const isSyncing = sync.isRunning;
  const isOffline = !sync.isOnline || sync.status === 'OFFLINE';
  const hasError = sync.status === 'ERROR';
  const effectivePending = Math.max(pendingOutboxCount, sync.pendingOutboxCount);

  // SVG circular ring math (24x24 viewBox, r=9.5)
  const radius = 9.5;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (percent / 100) * circumference;

  const shortPhaseLabel = isOffline
    ? 'Offline'
    : isSyncing
    ? sync.phase === 'DRIVE_CHECK'
      ? 'Drive'
      : sync.phase === 'OFFLINE_COMMIT'
      ? 'Saving'
      : sync.phase === 'SPREADSHEET_FETCH' || sync.phase === 'SHEET_VERIFY'
      ? 'Sheets'
      : 'Checking'
    : hasError
    ? 'Retry'
    : effectivePending > 0
    ? `${effectivePending} Pending`
    : 'Verified';

  const ringStrokeColor = isOffline
    ? '#f59e0b'
    : hasError
    ? '#f43f5e'
    : isSyncing
    ? isRoyal
      ? '#D4AF37'
      : '#0ea5e9'
    : '#10b981';

  const containerClasses = isActive
    ? isRoyal
      ? 'bg-[#D4AF37] text-[#001033] border-[#FFE885] shadow-md'
      : isLuxury
      ? 'bg-amber-500 text-black border-amber-300 shadow-md'
      : 'bg-teal-600 text-white border-teal-400 shadow-md'
    : isOffline
    ? isDark
      ? 'bg-amber-500/15 border-amber-400/40 text-amber-300 hover:bg-amber-500/25'
      : 'bg-amber-50 border-amber-300 text-amber-800 hover:bg-amber-100'
    : hasError
    ? isDark
      ? 'bg-rose-500/15 border-rose-400/40 text-rose-300 hover:bg-rose-500/25'
      : 'bg-rose-50 border-rose-300 text-rose-800 hover:bg-rose-100'
    : isSyncing
    ? isDark
      ? 'bg-sky-500/15 border-sky-400/40 text-sky-200 hover:bg-sky-500/25'
      : 'bg-sky-50 border-sky-300 text-sky-900 hover:bg-sky-100'
    : isDark
    ? 'bg-emerald-500/10 border-emerald-400/35 text-emerald-300 hover:bg-emerald-500/20'
    : 'bg-emerald-50 border-emerald-300 text-emerald-800 hover:bg-emerald-100';

  const tooltipText = isOffline
    ? `Offline Mode (${percent}% saved locally) • Tap to open Sync & Offline Verification Dashboard`
    : isSyncing
    ? `${sync.phaseLabel} (${percent}%) • Tap to open Live Sync Progress Dashboard`
    : `${sync.phaseLabel} (${percent}%) • ${sync.totalRecordsSavedOffline} records saved offline • Tap to open Sync Dashboard`;

  return (
    <button
      id="btn-header-online-sync-progress"
      type="button"
      onClick={onOpenDashboard}
      title={tooltipText}
      aria-label={`Online Sync Progress ${percent} percent - ${shortPhaseLabel}. Open Sync Verification Dashboard`}
      className={`group relative overflow-hidden flex items-center gap-1.5 sm:gap-2 h-9 sm:h-auto px-2 sm:px-3 sm:py-1.5 rounded-xl border transition-all duration-200 cursor-pointer active:scale-95 shrink-0 whitespace-nowrap select-none ${containerClasses}`}
    >
      {/* Subtle GPU bottom progress sweep while syncing */}
      {isSyncing && (
        <span
          aria-hidden="true"
          className="absolute bottom-0 left-0 right-0 h-[2px] origin-left bg-current opacity-70 transition-transform duration-300"
          style={{ transform: `scaleX(${Math.max(0.05, percent / 100)})` }}
        />
      )}

      {/* Radial Progress Ring + Live Status Icon */}
      <span className="relative flex items-center justify-center w-6 h-6 shrink-0">
        <svg className="w-6 h-6 -rotate-90" viewBox="0 0 24 24" aria-hidden="true">
          <circle
            cx="12"
            cy="12"
            r={radius}
            fill="none"
            stroke="currentColor"
            strokeOpacity={isActive ? 0.25 : 0.18}
            strokeWidth="2.2"
          />
          <circle
            cx="12"
            cy="12"
            r={radius}
            fill="none"
            stroke={isActive ? 'currentColor' : ringStrokeColor}
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={strokeDashoffset}
            className="transition-[stroke-dashoffset] duration-300 ease-out"
          />
        </svg>
        <span className="absolute inset-0 flex items-center justify-center">
          {isOffline ? (
            <WifiOff className="w-3 h-3" />
          ) : hasError ? (
            <AlertTriangle className="w-3 h-3" />
          ) : isSyncing && sync.phase === 'OFFLINE_COMMIT' ? (
            <HardDriveDownload className="w-3 h-3" />
          ) : isSyncing && sync.phase === 'SPREADSHEET_FETCH' ? (
            <CloudDownload className="w-3 h-3" />
          ) : isSyncing ? (
            <RefreshCw className="w-3 h-3 animate-spin" />
          ) : (
            <CloudCheck className="w-3 h-3" />
          )}
        </span>
      </span>

      {/* Tabular Percentage + Stage Label */}
      <span className="flex flex-col items-start leading-none">
        <span className="font-mono text-[11px] sm:text-xs font-extrabold tabular-nums tracking-tight">
          {percent}%
        </span>
        <span className="hidden sm:inline text-[9px] font-semibold opacity-80 mt-0.5">
          {shortPhaseLabel}
        </span>
      </span>
    </button>
  );
});

export default HeaderSyncProgressButton;
