import { useState, useEffect, useMemo, useCallback, useRef } from 'react';

export interface UseIncrementalBatchListOptions {
  /** Initial & incremental batch size (defaults to 10). */
  batchSize?: number;
  /** Active search query. When non-empty after trim, all matching results are returned immediately. */
  searchQuery?: string;
  /** Explicit boolean override when multiple search fields exist. */
  isSearching?: boolean;
  /** Change this key whenever tabs, filters, or sort order change to reset visibleCount back to batchSize. */
  resetKey?: string | number;
}

export interface UseIncrementalBatchListResult<T> {
  visibleItems: T[];
  visibleCount: number;
  shownCount: number;
  totalCount: number;
  remainingCount: number;
  hasMore: boolean;
  nextBatchSize: number;
  isSearchBypassActive: boolean;
  canCollapse: boolean;
  batchSize: number;
  loadNextBatch: () => void;
  resetToInitial: () => void;
}

/**
 * Unified 10-by-10 incremental batch loading hook.
 * - Starts with `batchSize` items (default 10) to prevent DOM/UI freeze on large datasets.
 * - Appends +10 items on each `loadNextBatch()` call without resetting scroll position.
 * - Automatically displays ALL matching records while a search query is active.
 * - Automatically resets back to `batchSize` when search clears or tabs/filters change.
 */
export function useIncrementalBatchList<T>(
  items: readonly T[],
  options: UseIncrementalBatchListOptions = {}
): UseIncrementalBatchListResult<T> {
  const {
    batchSize = 10,
    searchQuery = '',
    isSearching = false,
    resetKey = ''
  } = options;

  const safeBatchSize = Math.max(1, Math.floor(batchSize));
  const [visibleCount, setVisibleCount] = useState<number>(safeBatchSize);

  const isSearchBypassActive = Boolean(
    isSearching || String(searchQuery || '').trim().length > 0
  );

  const prevResetKeyRef = useRef(resetKey);
  const prevSearchActiveRef = useRef(isSearchBypassActive);

  useEffect(() => {
    const resetKeyChanged = prevResetKeyRef.current !== resetKey;
    const searchJustCleared = prevSearchActiveRef.current && !isSearchBypassActive;

    if (resetKeyChanged || searchJustCleared) {
      setVisibleCount(safeBatchSize);
    }

    prevResetKeyRef.current = resetKey;
    prevSearchActiveRef.current = isSearchBypassActive;
  }, [resetKey, isSearchBypassActive, safeBatchSize]);

  const totalCount = items.length;

  const visibleItems = useMemo(() => {
    if (isSearchBypassActive) {
      return items as T[];
    }
    if (visibleCount >= totalCount) {
      return items as T[];
    }
    return items.slice(0, visibleCount);
  }, [items, isSearchBypassActive, visibleCount, totalCount]);

  const shownCount = visibleItems.length;
  const remainingCount = Math.max(0, totalCount - shownCount);
  const hasMore = !isSearchBypassActive && remainingCount > 0;
  const nextBatchSize = Math.min(safeBatchSize, remainingCount);
  const canCollapse = !isSearchBypassActive && shownCount > safeBatchSize * 2 && totalCount > safeBatchSize;

  const loadNextBatch = useCallback(() => {
    setVisibleCount((prev) => Math.min(totalCount, prev + safeBatchSize));
  }, [totalCount, safeBatchSize]);

  const resetToInitial = useCallback(() => {
    setVisibleCount(safeBatchSize);
  }, [safeBatchSize]);

  return {
    visibleItems,
    visibleCount,
    shownCount,
    totalCount,
    remainingCount,
    hasMore,
    nextBatchSize,
    isSearchBypassActive,
    canCollapse,
    batchSize: safeBatchSize,
    loadNextBatch,
    resetToInitial
  };
}
