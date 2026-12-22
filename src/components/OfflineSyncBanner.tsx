import React, { useEffect, useState } from 'react';
import { 
  WifiOff, 
  RefreshCw, 
  CloudCheck, 
  AlertTriangle, 
  Database, 
  ChevronUp, 
  ChevronDown, 
  CheckCircle2, 
  X,
  Layers,
  Clock,
  Trash2,
  ShieldCheck,
  Sparkles
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { useOfflineSync } from '../hooks/useOfflineSync';
import { AppTheme } from '../../UI';
import {
  CLOSE_BOTTOM_SHEETS_EVENT,
  dispatchCloseBottomSheets
} from '../utils/bottomNavConfig';

interface OfflineSyncBannerProps {
  theme?: AppTheme;
  position?: 'top' | 'bottom' | 'floating';
  compactOnly?: boolean;
  dockedAboveBottomNav?: boolean;
  bottomNavCompact?: boolean;
}

export const OfflineSyncBanner: React.FC<OfflineSyncBannerProps> = ({
  theme = 'ROYAL',
  position = 'bottom',
  compactOnly = false,
  dockedAboveBottomNav = false,
  bottomNavCompact = false
}) => {
  const { 
    isOnline, 
    isSyncing, 
    pendingSyncCount, 
    lastSyncTime, 
    syncError,
    lastPurgedCount,
    queue, 
    storageEngine, 
    triggerManualSync,
    clearFailedMutations,
    purgeAllLocalSyncCache,
    removeMutationById
  } = useOfflineSync();

  const [isExpanded, setIsExpanded] = useState(false);
  const [syncFeedback, setSyncFeedback] = useState<string | null>(null);

  useEffect(() => {
    const onExternalClose = (e: Event) => {
      const detail = (e as CustomEvent<{ source?: string }>).detail;
      if (detail?.source && detail.source !== 'CLOUD_SYNC') {
        setIsExpanded(false);
      }
    };
    window.addEventListener(CLOSE_BOTTOM_SHEETS_EVENT, onExternalClose);
    return () => window.removeEventListener(CLOSE_BOTTOM_SHEETS_EVENT, onExternalClose);
  }, []);

  useEffect(() => {
    if (!isExpanded) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsExpanded(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isExpanded]);

  const toggleExpanded = () => {
    setIsExpanded((prev) => {
      const next = !prev;
      if (next) {
        dispatchCloseBottomSheets('CLOUD_SYNC');
      }
      return next;
    });
  };

  const isRoyal = theme === 'ROYAL';
  const isLuxury = theme === 'LUXURY';
  const isDark = theme === 'DARK' || isRoyal || isLuxury;

  const handleSyncNow = async (e?: React.MouseEvent) => {
    e?.stopPropagation();
    setSyncFeedback('Uploading pending updates & purging local sync cache...');
    const res = await triggerManualSync();
    setSyncFeedback(res.message);
    setTimeout(() => {
      setSyncFeedback(null);
    }, 4000);
  };

  const handlePurgeLocalCache = async () => {
    await purgeAllLocalSyncCache();
    setSyncFeedback('Local outbox sync cache completely purged & reset.');
    setTimeout(() => {
      setSyncFeedback(null);
    }, 3500);
  };

  const formattedLastSync = lastSyncTime 
    ? new Date(lastSyncTime).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true })
    : 'Ready';

  const isDockedAboveNav = position === 'bottom' && !compactOnly && dockedAboveBottomNav;

  const dockedSyncedTone = isRoyal
    ? 'bg-[#041436]/88 text-emerald-300 border-[#D4AF37]/25 shadow-[0_6px_18px_rgba(2,10,32,0.4)]'
    : isLuxury
      ? 'bg-[#17110c]/90 text-emerald-300 border-amber-500/25 shadow-[0_6px_18px_rgba(10,6,2,0.45)]'
      : isDark
        ? 'bg-slate-900/90 text-emerald-300 border-emerald-500/25 shadow-[0_6px_18px_rgba(0,0,0,0.4)]'
        : 'bg-white/92 text-emerald-700 border-slate-200/95 shadow-[0_6px_16px_rgba(15,23,42,0.1)]';

  const dockedStatusTone = !isOnline
    ? 'bg-amber-600/95 text-amber-50 border-amber-400/50 shadow-amber-900/25'
    : isSyncing
      ? 'bg-teal-600/95 text-teal-50 border-teal-400/50 shadow-teal-900/25'
      : pendingSyncCount > 0
        ? 'bg-sky-600/95 text-sky-50 border-sky-400/50 shadow-sky-900/25'
        : dockedSyncedTone;

  return (
    <>
      {/* Floating Sticky Pill / Docked Strip / Full Bottom Bar */}
      <aside
        aria-label="Offline and Cloud Synchronization Status"
        data-no-print="true"
        data-hide-on-keyboard="true"
        style={
          isDockedAboveNav
            ? {
                bottom: `calc(${bottomNavCompact ? 74 : 82}px + env(safe-area-inset-bottom, 0px))`
              }
            : undefined
        }
        className={`fixed transition-all duration-200 ${
          isDockedAboveNav
            ? 'z-[39] inset-x-0 px-3 sm:px-4 pointer-events-none'
            : position === 'top'
              ? 'z-40 top-2 right-2 sm:right-4'
              : position === 'floating'
                ? 'z-40 bottom-20 right-3 sm:right-6'
                : 'z-40 bottom-0 left-0 right-0'
        }`}
      >
        {isDockedAboveNav ? (
          // Slim Floating Cloud Synced Strip cleanly docked above Floating Glass Bottom Navigation
          <div className="mx-auto max-w-lg pointer-events-auto">
            <div
              role="button"
              tabIndex={0}
              onClick={toggleExpanded}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  toggleExpanded();
                }
              }}
              aria-expanded={isExpanded}
              title="Tap to open Cloud Synchronizer Console"
              className={`w-full h-[30px] px-2.5 sm:px-3 rounded-xl backdrop-blur-lg border flex items-center justify-between gap-2 text-[11px] font-semibold select-none cursor-pointer transition-colors ${dockedStatusTone}`}
            >
              <div className="flex items-center gap-1.5 min-w-0 truncate">
                {!isOnline ? (
                  <>
                    <WifiOff className="w-3.5 h-3.5 shrink-0 text-amber-200" />
                    <span className="font-bold truncate">Offline Mode</span>
                    <span className="opacity-80 text-[10px] truncate">
                      · {pendingSyncCount} queued
                    </span>
                  </>
                ) : isSyncing ? (
                  <>
                    <RefreshCw className="w-3 h-3 shrink-0 animate-spin" />
                    <span className="font-bold truncate">Syncing Cloud...</span>
                  </>
                ) : pendingSyncCount > 0 ? (
                  <>
                    <CloudCheck className="w-3.5 h-3.5 shrink-0" />
                    <span className="font-bold truncate">
                      {pendingSyncCount} Queued Update{pendingSyncCount > 1 ? 's' : ''}
                    </span>
                  </>
                ) : (
                  <>
                    <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
                    <span className="font-bold truncate">Cloud Synced</span>
                    <span className="opacity-70 text-[10px] hidden xs:inline truncate">
                      · {formattedLastSync}
                    </span>
                  </>
                )}
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {isOnline && (
                  <button
                    type="button"
                    onClick={handleSyncNow}
                    disabled={isSyncing}
                    className={`px-2 py-0.5 rounded-lg text-[10px] font-bold flex items-center gap-1 transition active:scale-95 cursor-pointer border ${
                      !isOnline || isSyncing || pendingSyncCount > 0
                        ? 'bg-white/15 hover:bg-white/25 border-white/20 text-white'
                        : isDark
                          ? 'bg-emerald-500/15 hover:bg-emerald-500/25 border-emerald-500/30 text-emerald-300'
                          : 'bg-emerald-50 hover:bg-emerald-100 border-emerald-200 text-emerald-700'
                    }`}
                    title="Force synchronization and purge local sync cache"
                  >
                    <RefreshCw className={`w-2.5 h-2.5 ${isSyncing ? 'animate-spin' : ''}`} />
                    <span>Sync</span>
                  </button>
                )}

                <span
                  aria-hidden="true"
                  className="p-0.5 rounded-md opacity-75 flex items-center justify-center"
                >
                  {isExpanded ? (
                    <ChevronDown className="w-3.5 h-3.5" />
                  ) : (
                    <ChevronUp className="w-3.5 h-3.5" />
                  )}
                </span>
              </div>
            </div>
          </div>
        ) : position === 'bottom' && !compactOnly ? (
          // Standard Sticky Bottom Notification Strip (when Bottom Navigation is OFF)
          <div 
            onClick={toggleExpanded}
            className={`w-full px-3 py-1.5 flex items-center justify-between text-xs font-semibold backdrop-blur-md border-t transition-colors select-none cursor-pointer ${
              !isOnline
                ? 'bg-amber-600/95 dark:bg-amber-950/95 text-amber-50 border-amber-500/40'
                : isSyncing
                ? 'bg-teal-600/95 dark:bg-teal-950/95 text-teal-50 border-teal-500/40'
                : pendingSyncCount > 0
                ? 'bg-sky-600/95 dark:bg-sky-950/95 text-sky-50 border-sky-500/40'
                : 'bg-slate-900/92 dark:bg-slate-950/92 text-emerald-300 border-emerald-500/20'
            }`}
          >
            <div className="flex items-center gap-2 overflow-hidden text-ellipsis whitespace-nowrap">
              {!isOnline ? (
                <span className="flex items-center gap-1.5 text-amber-200">
                  <WifiOff className="w-3.5 h-3.5 shrink-0 text-amber-300" />
                  <span className="font-bold">Offline Mode</span>
                  <span className="opacity-80 hidden xs:inline">
                    ({pendingSyncCount} changes queued in {storageEngine})
                  </span>
                </span>
              ) : isSyncing ? (
                <span className="flex items-center gap-1.5 text-teal-200">
                  <RefreshCw className="w-3.5 h-3.5 shrink-0 animate-spin text-teal-300" />
                  <span className="font-bold">Syncing & Purging Cache...</span>
                  <span className="opacity-80 hidden xs:inline">Verifying with Cloud Matrix</span>
                </span>
              ) : pendingSyncCount > 0 ? (
                <span className="flex items-center gap-1.5 text-sky-200">
                  <CloudCheck className="w-3.5 h-3.5 shrink-0 text-sky-300" />
                  <span className="font-bold">{pendingSyncCount} Queued Update{pendingSyncCount > 1 ? 's' : ''}</span>
                  <span className="opacity-80 hidden xs:inline">Auto-syncing to Cloud</span>
                </span>
              ) : (
                <span className="flex items-center gap-1.5 text-emerald-300">
                  <span className="w-2 h-2 rounded-full bg-emerald-400" />
                  <span className="font-bold">Cloud Synced</span>
                  <span className="opacity-75 text-[10px] hidden sm:inline">
                    · {storageEngine} 0ms Cache Clean
                  </span>
                </span>
              )}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {isOnline && (
                <button
                  type="button"
                  onClick={handleSyncNow}
                  disabled={isSyncing}
                  className="px-2.5 py-0.5 rounded-md text-[11px] font-bold bg-white/15 hover:bg-white/25 active:scale-95 transition flex items-center gap-1 cursor-pointer border border-white/10"
                  title="Force synchronization and purge local sync cache"
                >
                  <RefreshCw className={`w-3 h-3 ${isSyncing ? 'animate-spin' : ''}`} />
                  <span>Sync Now</span>
                </button>
              )}
              
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  toggleExpanded();
                }}
                className="p-1 rounded-md hover:bg-white/20 active:scale-90 transition text-white/80 cursor-pointer"
                title="Open Cloud Synchronizer Console"
              >
                {isExpanded ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
              </button>
            </div>
          </div>
        ) : (
          // Compact Floating Pill
          <motion.button
            type="button"
            whileTap={{ scale: 0.96 }}
            onClick={toggleExpanded}
            className={`flex items-center gap-2 px-3.5 py-1.5 rounded-xl shadow-lg backdrop-blur-md text-xs font-bold border transition cursor-pointer select-none ${
              !isOnline
                ? 'bg-amber-600/95 text-white border-amber-400 shadow-amber-500/20'
                : isSyncing
                ? 'bg-teal-600/95 text-white border-teal-400 shadow-teal-500/20'
                : pendingSyncCount > 0
                ? 'bg-sky-600/95 text-white border-sky-400 shadow-sky-500/20'
                : 'bg-slate-900/95 text-emerald-400 border-emerald-500/30 shadow-emerald-500/10'
            }`}
          >
            {!isOnline ? (
              <>
                <WifiOff className="w-3.5 h-3.5 text-amber-200" />
                <span>Offline {pendingSyncCount > 0 ? `(${pendingSyncCount})` : ''}</span>
              </>
            ) : isSyncing ? (
              <>
                <RefreshCw className="w-3.5 h-3.5 animate-spin text-teal-200" />
                <span>Syncing...</span>
              </>
            ) : pendingSyncCount > 0 ? (
              <>
                <CloudCheck className="w-3.5 h-3.5 text-sky-200" />
                <span>{pendingSyncCount} Pending</span>
              </>
            ) : (
              <>
                <span className="w-2 h-2 rounded-full bg-emerald-400" />
                <span>Cloud Synced</span>
              </>
            )}
          </motion.button>
        )}
      </aside>

      {/* Executive Cloud Synchronizer Console Modal */}
      <AnimatePresence>
        {isExpanded && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={() => setIsExpanded(false)}
            data-no-print="true"
            className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/60 backdrop-blur-xs"
          >
            <motion.div
              onClick={(e) => e.stopPropagation()}
              initial={{ opacity: 0, y: 40, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 36, scale: 0.98 }}
              transition={{ type: 'spring', stiffness: 430, damping: 35, mass: 0.78 }}
              className={`w-full max-w-lg rounded-t-3xl sm:rounded-2xl p-5 pt-3 sm:pt-5 shadow-2xl border flex flex-col max-h-[86vh] ${
                isDark 
                  ? 'bg-slate-950 border-slate-800 text-slate-100' 
                  : 'bg-white border-slate-200 text-slate-800'
              }`}
            >
              {/* Mobile Drag Handle */}
              <div className="pb-2.5 flex justify-center sm:hidden">
                <span className={`w-10 h-1 rounded-full ${isDark ? 'bg-white/20' : 'bg-slate-300'}`} />
              </div>

              {/* Header */}
              <div className="flex items-center justify-between pb-3.5 border-b border-slate-200 dark:border-slate-800">
                <div className="flex items-center gap-3">
                  <div className={`p-2.5 rounded-xl border ${
                    !isOnline 
                      ? 'bg-amber-500/15 text-amber-500 border-amber-500/30' 
                      : isSyncing
                      ? 'bg-teal-500/15 text-teal-400 border-teal-500/30'
                      : 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                  }`}>
                    {!isOnline ? (
                      <WifiOff className="w-5 h-5" />
                    ) : isSyncing ? (
                      <RefreshCw className="w-5 h-5 animate-spin" />
                    ) : (
                      <ShieldCheck className="w-5 h-5" />
                    )}
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-sm font-black tracking-wide uppercase">
                        {!isOnline ? 'Offline Storage Engine' : 'Cloud Synchronizer'}
                      </h3>
                      <span className={`px-2 py-0.5 rounded-md text-[9px] font-black uppercase tracking-wider border ${
                        pendingSyncCount === 0
                          ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                          : 'bg-amber-500/15 text-amber-400 border-amber-500/30'
                      }`}>
                        {pendingSyncCount === 0 ? 'Cache Clean' : `${pendingSyncCount} Queued`}
                      </span>
                    </div>
                    <p className="text-[11px] opacity-70 font-medium mt-0.5">
                      Local-First Architecture · Android Capacitor Ready
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setIsExpanded(false)}
                  className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-100 transition cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Status Metrics Grid */}
              <div className="grid grid-cols-3 gap-2.5 my-4">
                <div className="p-3 rounded-xl bg-slate-100/80 dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 flex flex-col">
                  <span className="text-[10px] font-bold opacity-60 uppercase flex items-center gap-1">
                    <Database className="w-3 h-3 text-cyan-400" /> Storage
                  </span>
                  <span className="text-xs font-black mt-1 text-cyan-600 dark:text-cyan-400 font-mono">
                    {storageEngine}
                  </span>
                  <span className="text-[9px] opacity-60 mt-0.5">0ms Cache-First</span>
                </div>

                <div className="p-3 rounded-xl bg-slate-100/80 dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 flex flex-col">
                  <span className="text-[10px] font-bold opacity-60 uppercase flex items-center gap-1">
                    <Clock className="w-3 h-3 text-amber-400" /> Last Sync
                  </span>
                  <span className="text-xs font-black mt-1 font-mono">
                    {formattedLastSync}
                  </span>
                  <span className="text-[9px] opacity-60 mt-0.5">
                    {lastPurgedCount > 0 ? `${lastPurgedCount} Auto-Purged` : 'Cloud Verified'}
                  </span>
                </div>

                <div className="p-3 rounded-xl bg-slate-100/80 dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 flex flex-col">
                  <span className="text-[10px] font-bold opacity-60 uppercase flex items-center gap-1">
                    <Layers className="w-3 h-3 text-indigo-400" /> Outbox
                  </span>
                  <span className={`text-xs font-black mt-1 font-mono ${pendingSyncCount > 0 ? 'text-amber-500 dark:text-amber-400' : 'text-emerald-600 dark:text-emerald-400'}`}>
                    {pendingSyncCount === 0 ? '0 Pending' : `${pendingSyncCount} Pending`}
                  </span>
                  <span className="text-[9px] opacity-60 mt-0.5">Auto-Purge Active</span>
                </div>
              </div>

              {syncFeedback && (
                <div className="mb-3 px-3 py-2 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-500 dark:text-emerald-400 text-xs font-bold flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{syncFeedback}</span>
                </div>
              )}

              {syncError && (
                <div className="mb-3 px-3 py-2 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-500 dark:text-rose-400 text-xs font-bold flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span className="truncate">{syncError}</span>
                  </div>
                  <button
                    onClick={handlePurgeLocalCache}
                    className="px-2 py-0.5 rounded bg-rose-500/20 hover:bg-rose-500/30 text-[10px] font-black uppercase shrink-0 cursor-pointer"
                  >
                    Clear Stuck
                  </button>
                </div>
              )}

              {/* Pending Queue List */}
              <div className="flex-1 overflow-y-auto space-y-2 min-h-[140px] max-h-[250px] pr-1 custom-scrollbar">
                <div className="flex items-center justify-between text-xs font-bold text-slate-500 dark:text-slate-400 pb-1">
                  <span className="uppercase tracking-wider text-[10px] font-black">
                    Outbox Mutation Queue ({queue.length})
                  </span>
                  <div className="flex items-center gap-2">
                    {queue.some(q => q.status === 'FAILED') && (
                      <button
                        onClick={clearFailedMutations}
                        className="text-[10px] font-black uppercase text-amber-500 hover:underline cursor-pointer"
                      >
                        Clear Failed
                      </button>
                    )}
                    {queue.length > 0 && (
                      <button
                        onClick={handlePurgeLocalCache}
                        className="text-[10px] font-black uppercase text-rose-500 hover:underline flex items-center gap-1 cursor-pointer"
                        title="Clear all items from local sync cache"
                      >
                        <Trash2 className="w-3 h-3" />
                        <span>Purge Cache</span>
                      </button>
                    )}
                  </div>
                </div>

                {queue.length === 0 ? (
                  <div className="text-center py-7 px-4 text-xs text-slate-400 border border-dashed border-slate-300 dark:border-slate-800 rounded-xl bg-slate-50/50 dark:bg-slate-900/40">
                    <div className="w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center mx-auto mb-2">
                      <Sparkles className="w-4 h-4 text-emerald-400" />
                    </div>
                    <p className="font-black text-slate-700 dark:text-slate-200 uppercase tracking-wide text-[11px]">
                      Local Sync Cache 100% Clean & Synchronized
                    </p>
                    <p className="text-[10px] opacity-70 mt-1">
                      All offline mutations have been uploaded to Google Sheets and purged from device cache.
                    </p>
                  </div>
                ) : (
                  queue.map((item) => (
                    <div 
                      key={item.id}
                      className="p-2.5 rounded-xl bg-slate-100/90 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs gap-2"
                    >
                      <div className="overflow-hidden min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 font-bold">
                          <span className={`px-1.5 py-0.5 rounded text-[9px] font-black uppercase ${
                            item.action === 'DELETE' || item.action === 'DELETE_RECORD'
                              ? 'bg-rose-500/20 text-rose-500 dark:text-rose-400'
                              : item.action === 'CREATE'
                              ? 'bg-emerald-500/20 text-emerald-600 dark:text-emerald-400'
                              : 'bg-sky-500/20 text-sky-600 dark:text-sky-400'
                          }`}>
                            {item.action}
                          </span>
                          <span className="truncate font-mono text-[11px]">{item.table}</span>
                          {item.entityId && (
                            <span className="text-[10px] opacity-50 font-mono truncate">#{item.entityId}</span>
                          )}
                        </div>
                        {item.title && (
                          <p className="text-[11px] opacity-75 truncate mt-0.5">{item.title}</p>
                        )}
                      </div>

                      <div className="shrink-0 flex items-center gap-1.5">
                        <span className={`px-2 py-0.5 rounded-md text-[9.5px] font-black uppercase ${
                          item.status === 'SYNCING'
                            ? 'bg-teal-500/20 text-teal-400 animate-pulse'
                            : item.status === 'FAILED'
                            ? 'bg-rose-500/20 text-rose-400'
                            : 'bg-amber-500/20 text-amber-400'
                        }`}>
                          {item.status}
                        </span>
                        <button
                          type="button"
                          onClick={() => removeMutationById(item.id, item.table, item.entityId)}
                          className="p-1 rounded-md hover:bg-rose-500/20 text-slate-400 hover:text-rose-400 transition cursor-pointer"
                          title="Remove from local cache"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>

              {/* Action Buttons */}
              <div className="mt-4 pt-3.5 border-t border-slate-200 dark:border-slate-800 flex items-center gap-2">
                <button
                  onClick={handleSyncNow}
                  disabled={!isOnline || isSyncing}
                  className={`flex-1 py-2.5 px-4 rounded-xl font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 transition cursor-pointer shadow-sm ${
                    !isOnline 
                      ? 'bg-slate-800 text-slate-500 cursor-not-allowed'
                      : 'bg-emerald-600 hover:bg-emerald-500 text-white'
                  }`}
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
                  <span>{isSyncing ? 'Uploading & Purging...' : 'Sync & Verify Cloud'}</span>
                </button>

                {queue.length > 0 && (
                  <button
                    onClick={handlePurgeLocalCache}
                    className="py-2.5 px-3 rounded-xl font-black text-xs uppercase tracking-wider bg-rose-500/15 hover:bg-rose-500/25 text-rose-500 dark:text-rose-400 border border-rose-500/30 transition cursor-pointer flex items-center gap-1"
                    title="Explicitly clear all local queued mutations"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Clear Cache</span>
                  </button>
                )}

                <button
                  onClick={() => setIsExpanded(false)}
                  className="py-2.5 px-4 rounded-xl font-bold text-xs bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 transition cursor-pointer"
                >
                  Close
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
};
