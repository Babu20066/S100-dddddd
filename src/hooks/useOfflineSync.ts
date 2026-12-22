/**
 * React Hook for Real-Time Offline Sync & Connectivity Monitoring
 * 
 * Provides reactive network status, pending outbox mutation count,
 * sync progress, explicit local cache purge, and one-click manual synchronization trigger.
 */

import { useState, useEffect, useCallback } from 'react';
import { syncQueueEngine, OutboxMutation } from '../services/syncQueueEngine';
import { offlineStorage } from '../services/offlineStorage';

export interface OfflineSyncState {
  isOnline: boolean;
  isSyncing: boolean;
  pendingSyncCount: number;
  lastSyncTime: number | null;
  syncError: string | null;
  lastPurgedCount: number;
  queue: OutboxMutation[];
  storageEngine: 'IndexedDB' | 'LocalStorage';
  triggerManualSync: () => Promise<{ success: boolean; syncedCount: number; message: string }>;
  clearFailedMutations: () => Promise<void>;
  purgeAllLocalSyncCache: () => Promise<void>;
  removeMutationById: (id: string, table?: string, entityId?: string) => Promise<void>;
}

export function useOfflineSync(): OfflineSyncState {
  const [syncState, setSyncState] = useState(() => syncQueueEngine.getState());
  const [storageEngine] = useState<'IndexedDB' | 'LocalStorage'>(() => offlineStorage.getStorageEngineType());

  useEffect(() => {
    const unsubscribe = syncQueueEngine.subscribe((state) => {
      setSyncState(state);
    });
    return unsubscribe;
  }, []);

  const triggerManualSync = useCallback(async () => {
    return await syncQueueEngine.triggerManualSync();
  }, []);

  const clearFailedMutations = useCallback(async () => {
    await syncQueueEngine.clearFailedMutations();
  }, []);

  const purgeAllLocalSyncCache = useCallback(async () => {
    await syncQueueEngine.purgeAllLocalSyncCache();
  }, []);

  const removeMutationById = useCallback(async (id: string, table?: string, entityId?: string) => {
    await syncQueueEngine.removeConfirmedMutation(id, table, entityId);
  }, []);

  return {
    isOnline: syncState.isOnline,
    isSyncing: syncState.isSyncing,
    pendingSyncCount: syncState.pendingCount,
    lastSyncTime: syncState.lastSyncTime,
    syncError: syncState.lastError,
    lastPurgedCount: syncState.lastPurgedCount,
    queue: syncState.queue,
    storageEngine,
    triggerManualSync,
    clearFailedMutations,
    purgeAllLocalSyncCache,
    removeMutationById
  };
}
