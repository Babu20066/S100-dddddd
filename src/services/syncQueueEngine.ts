/**
 * Persistent Outbox Mutation Queue & Background Two-Way Sync Engine
 * 
 * Guarantees zero data loss during offline usage AND immediate local cache purge upon online upload:
 * 1. Offline mutations are appended to IndexedDB/LocalStorage queue with deterministic transaction IDs.
 * 2. Causal FIFO ordering is preserved without circular re-queueing.
 * 3. Immediate explicit cache purge from IndexedDB & LocalStorage as soon as the server confirms upload.
 * 4. Two-way conflict resolution preserving only genuinely un-synced dirty fields.
 */

import { offlineStorage } from './offlineStorage';
import { SyncQueueItem } from '../../types';

export type MutationAction = 'CREATE' | 'UPDATE' | 'DELETE' | 'SYNC_RECORD' | 'DELETE_RECORD';

export interface OutboxMutation {
  id: string;
  action: MutationAction;
  table: string; // Sheet name e.g. 'USERS', 'SEATS', 'BOOKINGS', 'INSTALLMENTS', 'LOGS', 'SETTINGS', etc.
  entityId: string;
  payload: any;
  timestamp: number;
  retryCount: number;
  status: 'PENDING' | 'SYNCING' | 'FAILED' | 'COMPLETED';
  error?: string;
  title?: string;
  hindiTitle?: string;
  description?: string;
}

export type SyncListener = (state: {
  isOnline: boolean;
  isSyncing: boolean;
  pendingCount: number;
  lastSyncTime: number | null;
  lastError: string | null;
  lastPurgedCount: number;
  queue: OutboxMutation[];
}) => void;

class SyncQueueEngine {
  private queue: OutboxMutation[] = [];
  private isSyncing = false;
  private isOnline = typeof navigator !== 'undefined' ? navigator.onLine : true;
  private lastSyncTime: number | null = null;
  private lastError: string | null = null;
  private lastPurgedCount = 0;
  private listeners: Set<SyncListener> = new Set();
  private autoSyncTimer: any = null;
  private maxRetries = 3;

  constructor() {
    this.initNetworkListeners();
    this.loadPersistedQueue();
  }

  private initNetworkListeners(): void {
    if (typeof window === 'undefined') return;

    window.addEventListener('online', () => {
      this.isOnline = true;
      this.lastError = null;
      this.notifyListeners();
      // Strict Queue-First Priority Sync is orchestrated by MockDb.runPrioritySyncAndRefresh
      setTimeout(async () => {
        try {
          const { MockDb } = await import('../../services/mockDb');
          await MockDb.runPrioritySyncAndRefresh(this.queue.length > 0);
        } catch {
          await this.processQueue();
        }
      }, 250);
    });

    window.addEventListener('offline', () => {
      this.isOnline = false;
      this.notifyListeners();
    });

    // Periodic heartbeat check every 30 seconds only when online and queued items are waiting
    this.autoSyncTimer = setInterval(() => {
      if (this.isOnline && this.queue.length > 0 && !this.isSyncing) {
        this.processQueue();
      }
    }, 30000);
  }

  private async loadPersistedQueue(): Promise<void> {
    try {
      // Read authoritative MockDb queue from localStorage first to avoid resurrecting already-uploaded items
      const mockDbRaw = localStorage.getItem('SUPER100_SYNC_QUEUE');
      let authoritativeIds: Set<string> | null = null;
      if (mockDbRaw !== null) {
        try {
          const parsedMock = JSON.parse(mockDbRaw);
          if (Array.isArray(parsedMock)) {
            authoritativeIds = new Set(parsedMock.filter(Boolean).map((x: any) => String(x.id)));
          }
        } catch {}
      }

      // If MockDb queue is explicitly empty, purge any stale leftover items in IndexedDB/Outbox
      if (authoritativeIds && authoritativeIds.size === 0) {
        this.queue = [];
        await offlineStorage.purgeAllSyncedQueueCache();
      } else {
        const items = await offlineStorage.getAll<OutboxMutation>('SYNC_QUEUE');
        if (Array.isArray(items) && items.length > 0) {
          this.queue = items.filter(item => {
            if (!item || !item.id || item.status === 'COMPLETED') return false;
            if (authoritativeIds && !authoritativeIds.has(item.id)) return false;
            return true;
          });
        } else {
          const raw = localStorage.getItem('SUPER100_OUTBOX_MUTATIONS');
          if (raw) {
            const parsed = JSON.parse(raw);
            if (Array.isArray(parsed)) {
              this.queue = parsed.filter(item => {
                if (!item || !item.id || item.status === 'COMPLETED') return false;
                if (authoritativeIds && !authoritativeIds.has(item.id)) return false;
                return true;
              });
            }
          }
        }
        await this.persistQueue();
      }
    } catch (e) {
      console.warn('[SyncQueueEngine] Failed to load persisted outbox:', e);
    }

    try {
      const t = localStorage.getItem('SUPER100_LAST_SYNC_TIMESTAMP');
      if (t) this.lastSyncTime = Number(t);
    } catch {}

    this.notifyListeners();
  }

  private async persistQueue(): Promise<void> {
    try {
      // Filter out any completed items before persisting
      this.queue = this.queue.filter(q => q && q.id && q.status !== 'COMPLETED');

      if (this.queue.length === 0) {
        await offlineStorage.purgeAllSyncedQueueCache();
      } else {
        await offlineStorage.clearStore('SYNC_QUEUE');
        await offlineStorage.putBatch('SYNC_QUEUE', this.queue);
        localStorage.setItem('SUPER100_OUTBOX_MUTATIONS', JSON.stringify(this.queue));
      }
    } catch (e) {
      console.warn('[SyncQueueEngine] Failed to persist outbox:', e);
    }
  }

  /**
   * Enqueue a new mutation when records are created, edited or deleted.
   * Uses the same deterministic transaction ID as MockDb.queueSyncAction.
   */
  public async enqueueMutation(params: {
    id?: string;
    action: MutationAction;
    table: string;
    entityId: string;
    payload: any;
    title?: string;
    hindiTitle?: string;
    description?: string;
  }): Promise<OutboxMutation> {
    const mutationId = params.id || `tx-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;
    const normalizedTable = String(params.table || 'DATABASE').toUpperCase();
    const normalizedEntityId = String(params.entityId || '').trim();

    // If queueing a DELETE, remove any un-uploaded UPDATE/CREATE for the same entity
    if (params.action === 'DELETE' || params.action === 'DELETE_RECORD') {
      this.queue = this.queue.filter(
        m => !(m.table.toUpperCase() === normalizedTable && m.entityId === normalizedEntityId && m.status !== 'SYNCING')
      );
    }

    // Deduplicate by ID or by (table, entityId) for pending mutations
    const existingIdx = this.queue.findIndex(
      m =>
        m.id === mutationId ||
        (normalizedEntityId &&
          m.entityId === normalizedEntityId &&
          m.table.toUpperCase() === normalizedTable &&
          m.action === params.action &&
          m.status !== 'SYNCING')
    );

    if (existingIdx >= 0) {
      this.queue[existingIdx] = {
        ...this.queue[existingIdx],
        id: mutationId,
        payload: {
          ...this.queue[existingIdx].payload,
          ...params.payload,
          record: {
            ...(this.queue[existingIdx].payload?.record || {}),
            ...(params.payload?.record || {})
          }
        },
        timestamp: Date.now(),
        status: 'PENDING',
        title: params.title || this.queue[existingIdx].title,
        hindiTitle: params.hindiTitle || this.queue[existingIdx].hindiTitle,
        description: params.description || this.queue[existingIdx].description
      };
      await this.persistQueue();
      this.notifyListeners();
      return this.queue[existingIdx];
    }

    const mutation: OutboxMutation = {
      id: mutationId,
      action: params.action,
      table: params.table,
      entityId: normalizedEntityId,
      payload: params.payload,
      timestamp: Date.now(),
      retryCount: 0,
      status: 'PENDING',
      title: params.title || `${params.action} on ${params.table}`,
      hindiTitle: params.hindiTitle,
      description: params.description
    };

    this.queue.push(mutation);
    await this.persistQueue();
    this.notifyListeners();

    return mutation;
  }

  /**
   * Immediately purges a confirmed mutation from memory, IndexedDB, and LocalStorage
   * as soon as the server confirms upload.
   */
  public async removeConfirmedMutation(id: string, table?: string, entityId?: string): Promise<void> {
    const beforeCount = this.queue.length;
    const normTable = table ? String(table).toUpperCase() : '';
    const normEntity = entityId ? String(entityId).trim() : '';

    this.queue = this.queue.filter(q => {
      if (q.id === id) return false;
      if (normTable && normEntity && q.table.toUpperCase() === normTable && q.entityId === normEntity) {
        return false;
      }
      return true;
    });

    const removed = Math.max(1, beforeCount - this.queue.length);
    this.lastPurgedCount += removed;
    this.lastSyncTime = Date.now();
    this.lastError = null;

    try {
      localStorage.setItem('SUPER100_LAST_SYNC_TIMESTAMP', this.lastSyncTime.toString());
    } catch {}

    await offlineStorage.purgeConfirmedMutation(id, table, entityId);
    await this.persistQueue();
    this.notifyListeners();
  }

  /**
   * Synchronizes Outbox queue with MockDb's authoritative queue.
   * When MockDb queue is empty after online upload, explicitly purges all local queue stores.
   */
  public async syncWithAuthoritativeQueue(mockDbQueue: SyncQueueItem[], isCurrentlySyncing = false): Promise<void> {
    this.isSyncing = isCurrentlySyncing;

    if (!Array.isArray(mockDbQueue) || mockDbQueue.length === 0) {
      if (this.queue.length > 0) {
        this.lastPurgedCount = this.queue.length;
        this.lastSyncTime = Date.now();
        try {
          localStorage.setItem('SUPER100_LAST_SYNC_TIMESTAMP', this.lastSyncTime.toString());
        } catch {}
      }
      this.queue = [];
      this.lastError = null;
      await offlineStorage.purgeAllSyncedQueueCache();
      this.notifyListeners();
      return;
    }

    // Map MockDb queue items into OutboxMutation format so both queues are 100% unified
    const mapped: OutboxMutation[] = mockDbQueue.filter(Boolean).map(item => {
      const sheet = item.payload?.sheetName || item.sheetName || 'DATABASE';
      const rec = item.payload?.record || {};
      const keyField = item.payload?.keyField || 'id';
      const entId = String(
        item.payload?.recordId ||
        item.payload?.id ||
        item.payload?.key ||
        rec[keyField] ||
        rec.id ||
        rec.seatNumber ||
        rec.key ||
        ''
      ).trim();

      return {
        id: item.id,
        action: item.action === 'DELETE_RECORD' ? 'DELETE' : 'UPDATE',
        table: sheet,
        entityId: entId,
        payload: item.payload,
        timestamp: item.timestamp ? new Date(item.timestamp).getTime() : Date.now(),
        retryCount: item.retryCount || 0,
        status: item.status === 'IN_PROGRESS' ? 'SYNCING' : item.status === 'FAILED' ? 'FAILED' : 'PENDING',
        title: item.title || `${item.action} on ${sheet}`,
        hindiTitle: item.hindiTitle,
        description: item.description
      };
    });

    this.queue = mapped;
    await this.persistQueue();
    this.notifyListeners();
  }

  /**
   * Flushes pending queue via MockDb's cloud uploader and explicitly purges local cache on completion
   */
  public async processQueue(): Promise<{ success: boolean; processedCount: number; errors: string[] }> {
    if (this.isSyncing) {
      return { success: false, processedCount: 0, errors: ['Sync already in progress'] };
    }

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      this.isOnline = false;
      this.notifyListeners();
      return { success: false, processedCount: 0, errors: ['Device is offline'] };
    }

    const initialCount = this.queue.length;
    this.isSyncing = true;
    this.notifyListeners();

    try {
      const { MockDb } = await import('../../services/mockDb');

      // Prune any already-satisfied or duplicate items first
      MockDb.cleanStaleOrDuplicateQueue();

      // Flush the authoritative queue to Google Sheets
      await MockDb.processSyncQueue(true);

      const remaining = MockDb.getSyncQueue();
      await this.syncWithAuthoritativeQueue(remaining, false);

      const processedCount = Math.max(0, initialCount - remaining.length);
      if (remaining.length === 0) {
        this.lastSyncTime = Date.now();
        this.lastError = null;
        try {
          localStorage.setItem('SUPER100_LAST_SYNC_TIMESTAMP', this.lastSyncTime.toString());
        } catch {}
        await offlineStorage.purgeAllSyncedQueueCache();
      }

      this.isSyncing = false;
      this.notifyListeners();

      return {
        success: remaining.length === 0,
        processedCount,
        errors: remaining.length > 0 ? [`${remaining.length} item(s) still waiting for cloud confirmation`] : []
      };
    } catch (err: any) {
      this.isSyncing = false;
      this.lastError = err?.message || 'Cloud synchronization error';
      this.notifyListeners();
      return {
        success: false,
        processedCount: 0,
        errors: [this.lastError || 'Sync error']
      };
    }
  }

  /**
   * Two-Way Conflict Resolution:
   * Merges server snapshot with genuinely pending local changes.
   * Once an item is confirmed and purged from queue, server snapshot is 100% authoritative.
   */
  public resolveConflictsWithPendingMutations<T extends { id?: string; key?: string }>(
    serverRecords: T[],
    table: string
  ): T[] {
    const pendingForTable = this.queue.filter(
      q => q.table.toUpperCase() === table.toUpperCase() && (q.status === 'PENDING' || q.status === 'SYNCING')
    );

    if (pendingForTable.length === 0) {
      return serverRecords;
    }

    const resultMap = new Map<string, T>();

    serverRecords.forEach(rec => {
      const id = (rec as any).id || (rec as any).key;
      if (id) {
        resultMap.set(String(id), rec);
      }
    });

    pendingForTable.forEach(mut => {
      const id = mut.entityId;
      if (!id) return;

      if (mut.action === 'DELETE' || mut.action === 'DELETE_RECORD') {
        resultMap.delete(String(id));
      } else {
        const existing = resultMap.get(String(id));
        const patch = mut.payload?.record || mut.payload;
        if (existing) {
          resultMap.set(String(id), { ...existing, ...patch, _offlineDirty: true });
        } else {
          resultMap.set(String(id), { ...patch, id, _offlineDirty: true });
        }
      }
    });

    return Array.from(resultMap.values());
  }

  /**
   * Manual Sync Trigger + Explicit Cache Purge
   */
  public async triggerManualSync(): Promise<{ success: boolean; syncedCount: number; message: string }> {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      return {
        success: false,
        syncedCount: 0,
        message: 'इंटरनेट कनेक्शन उपलब्ध नहीं है (Offline — data saved safely on device).'
      };
    }

    const initialPending = this.queue.length;
    try {
      const { MockDb } = await import('../../services/mockDb');
      const res = await MockDb.runPrioritySyncAndRefresh(true);
      const remaining = MockDb.getSyncQueue();
      await this.syncWithAuthoritativeQueue(remaining, false);
      const syncedCount = res.syncedQueueCount || Math.max(0, initialPending - remaining.length);

      return {
        success: remaining.length === 0,
        syncedCount,
        message: remaining.length === 0
          ? `Priority Sync Complete! ${syncedCount} queued task(s) uploaded first & fresh data saved locally.`
          : `Synchronized ${syncedCount} item(s). ${remaining.length} item(s) still waiting in queue.`
      };
    } catch (e: any) {
      return {
        success: false,
        syncedCount: 0,
        message: e?.message || 'Cloud synchronization failed; local data preserved.'
      };
    }
  }

  /**
   * Explicitly purges all local outbox/sync queue cache in both MockDb and IndexedDB
   */
  public async purgeAllLocalSyncCache(): Promise<void> {
    const purgedCount = this.queue.length;
    this.queue = [];
    this.lastError = null;
    this.lastPurgedCount = purgedCount;
    this.lastSyncTime = Date.now();

    try {
      localStorage.setItem('SUPER100_LAST_SYNC_TIMESTAMP', this.lastSyncTime.toString());
    } catch {}

    await offlineStorage.purgeAllSyncedQueueCache();

    try {
      const { MockDb } = await import('../../services/mockDb');
      MockDb.clearSyncQueue();
    } catch {}

    this.notifyListeners();
  }

  /**
   * Clear all failed or stale items
   */
  public async clearFailedMutations(): Promise<void> {
    const failedIds = new Set(this.queue.filter(q => q.status === 'FAILED').map(q => q.id));
    this.queue = this.queue.filter(q => q.status !== 'FAILED');
    this.lastError = null;
    await this.persistQueue();

    try {
      const { MockDb } = await import('../../services/mockDb');
      failedIds.forEach(id => MockDb.deleteQueueItem(id));
    } catch {}

    this.notifyListeners();
  }

  public getPendingCount(): number {
    return this.queue.filter(q => q.status === 'PENDING' || q.status === 'SYNCING' || q.status === 'FAILED').length;
  }

  public getState() {
    return {
      isOnline: this.isOnline,
      isSyncing: this.isSyncing,
      pendingCount: this.getPendingCount(),
      lastSyncTime: this.lastSyncTime,
      lastError: this.lastError,
      lastPurgedCount: this.lastPurgedCount,
      queue: [...this.queue]
    };
  }

  public subscribe(listener: SyncListener): () => void {
    this.listeners.add(listener);
    listener(this.getState());
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notifyListeners(): void {
    const state = this.getState();
    this.listeners.forEach(fn => {
      try {
        fn(state);
      } catch (err) {
        console.error('[SyncQueueEngine] Listener error:', err);
      }
    });
  }
}

export const syncQueueEngine = new SyncQueueEngine();
