import React from 'react';
import { ChevronDown, RotateCcw, Search } from 'lucide-react';

export interface LoadNextBatchBarProps {
  shownCount: number;
  totalCount: number;
  remainingCount: number;
  nextBatchSize: number;
  hasMore: boolean;
  isSearchBypassActive?: boolean;
  canCollapse?: boolean;
  batchSize?: number;
  itemLabel?: string;
  theme?: string;
  isDark?: boolean;
  onLoadNext: () => void;
  onCollapse?: () => void;
  className?: string;
}

/**
 * Unified anti-freeze progressive loader bar ("Load Next 10").
 * Follows clean single-elevation SaaS styling, unboxed tabular counts,
 * touch-friendly 44px button height, and adapts to all 5 app themes.
 */
export const LoadNextBatchBar: React.FC<LoadNextBatchBarProps> = ({
  shownCount,
  totalCount,
  remainingCount,
  nextBatchSize,
  hasMore,
  isSearchBypassActive = false,
  canCollapse = false,
  batchSize = 10,
  itemLabel = 'records',
  theme,
  isDark,
  onLoadNext,
  onCollapse,
  className = ''
}) => {
  if (totalCount === 0) return null;
  if (!hasMore && !isSearchBypassActive && !canCollapse && totalCount <= batchSize) {
    return null;
  }

  const normalizedTheme = String(theme || '').toUpperCase();
  const darkSurface =
    typeof isDark === 'boolean'
      ? isDark
      : normalizedTheme === 'DARK' ||
        normalizedTheme === 'ROYAL' ||
        normalizedTheme === 'LUXURY';

  const containerSurface =
    normalizedTheme === 'LUXURY'
      ? 'bg-neutral-950/90 border-amber-500/25 text-neutral-100'
      : normalizedTheme === 'ROYAL'
        ? 'bg-indigo-950/85 border-amber-400/20 text-indigo-50'
        : darkSurface
          ? 'bg-slate-900/90 border-slate-800 text-slate-100'
          : 'bg-white border-slate-200 text-slate-900';

  const mutedText =
    normalizedTheme === 'LUXURY'
      ? 'text-neutral-400'
      : normalizedTheme === 'ROYAL'
        ? 'text-indigo-200/75'
        : darkSurface
          ? 'text-slate-400'
          : 'text-slate-500';

  const trackBg = darkSurface ? 'bg-slate-800/90' : 'bg-slate-100';

  const progressFill =
    normalizedTheme === 'LUXURY' || normalizedTheme === 'ROYAL'
      ? 'bg-amber-500'
      : 'bg-indigo-600 dark:bg-indigo-500';

  const primaryBtnClass =
    normalizedTheme === 'LUXURY'
      ? 'bg-amber-500 hover:bg-amber-400 text-black font-semibold'
      : normalizedTheme === 'ROYAL'
        ? 'bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold'
        : darkSurface
          ? 'bg-indigo-600 hover:bg-indigo-500 text-white font-semibold'
          : 'bg-slate-900 hover:bg-slate-800 text-white font-semibold';

  const secondaryBtnClass = darkSurface
    ? 'text-slate-300 hover:text-white hover:bg-slate-800 border-slate-700'
    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100 border-slate-200';

  const progressPercent = totalCount > 0 ? Math.min(100, Math.round((shownCount / totalCount) * 100)) : 100;
  const loadButtonLabel =
    nextBatchSize < batchSize
      ? `Load Remaining ${nextBatchSize}`
      : `Load Next ${nextBatchSize}`;

  return (
    <div
      className={`mt-4 rounded-xl border px-4 py-3 transition-colors ${containerSurface} ${className}`}
    >
      {/* Subtle 2px progress bar when batching */}
      {!isSearchBypassActive && totalCount > batchSize && (
        <div className={`w-full h-1 rounded-full overflow-hidden mb-3 ${trackBg}`}>
          <div
            className={`h-full rounded-full transition-all duration-200 ${progressFill}`}
            style={{ width: `${progressPercent}%` }}
          />
        </div>
      )}

      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        {/* Clean unboxed tabular progress summary */}
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs sm:text-sm tabular-nums">
          {isSearchBypassActive ? (
            <>
              <Search className={`w-3.5 h-3.5 shrink-0 ${mutedText}`} />
              <span className="font-semibold">
                Showing all {totalCount.toLocaleString()} matching {itemLabel}
              </span>
              <span className={mutedText} aria-hidden="true">·</span>
              <span className={mutedText}>Search mode</span>
            </>
          ) : (
            <>
              <span className="font-semibold">
                Showing {shownCount.toLocaleString()} of {totalCount.toLocaleString()} {itemLabel}
              </span>
              <span className={mutedText} aria-hidden="true">·</span>
              <span className={mutedText}>
                {hasMore
                  ? `${remainingCount.toLocaleString()} remaining`
                  : `All ${itemLabel} loaded`}
              </span>
            </>
          )}
        </div>

        {/* Action controls */}
        {(hasMore || (canCollapse && onCollapse)) && (
          <div className="flex items-center gap-2 shrink-0">
            {canCollapse && onCollapse && (
              <button
                type="button"
                onClick={onCollapse}
                className={`min-h-[40px] px-3 py-2 rounded-lg border text-xs font-medium inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${secondaryBtnClass}`}
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Show {batchSize}</span>
              </button>
            )}

            {hasMore && (
              <button
                type="button"
                onClick={onLoadNext}
                className={`min-h-[44px] flex-1 sm:flex-initial px-4 py-2 rounded-lg text-xs sm:text-sm inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 transition-all active:scale-[0.98] cursor-pointer ${primaryBtnClass}`}
              >
                <span>{loadButtonLabel}</span>
                <ChevronDown className="w-4 h-4" />
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
