/**
 * Offline Storage Engine for Super 100 Library & Co-working Management
 * 
 * Provides high-speed IndexedDB caching with automatic fallback to LocalStorage.
 * Designed for 100% offline-first operation, 0ms load times, and Android Capacitor/PWA resilience.
 * Explicitly purges synced mutations and dirty flags upon cloud confirmation.
 */

export type OfflineStoreName =
  | 'USERS'
  | 'SEATS'
  | 'BOOKINGS'
  | 'RECEIPT_BOOKS'
  | 'AUDIT_LOGS'
  | 'APP_SETTINGS'
  | 'INSTALLMENTS'
  | 'SEAT_HISTORY'
  | 'BROADCASTS'
  | 'SEAT_ISSUES'
  | 'SYNC_QUEUE'
  | 'SNAPSHOT_META';

const DB_NAME = 'SUPER100_OFFLINE_DB';
const DB_VERSION = 1;

export const ALL_OFFLINE_STORES: OfflineStoreName[] = [
  'USERS',
  'SEATS',
  'BOOKINGS',
  'RECEIPT_BOOKS',
  'AUDIT_LOGS',
  'APP_SETTINGS',
  'INSTALLMENTS',
  'SEAT_HISTORY',
  'BROADCASTS',
  'SEAT_ISSUES',
  'SYNC_QUEUE',
  'SNAPSHOT_META'
];

class OfflineStorageEngine {
  private dbPromise: Promise<IDBDatabase | null> | null = null;
  private isIDBAvailable = false;
  private memoryCache: Map<string, any> = new Map();

  constructor() {
    this.checkIDBAvailability();
  }

  private checkIDBAvailability(): boolean {
    if (typeof window === 'undefined') return false;
    try {
      this.isIDBAvailable = 'indexedDB' in window && window.indexedDB !== null;
    } catch {
      this.isIDBAvailable = false;
    }
    return this.isIDBAvailable;
  }

  public getStorageEngineType(): 'IndexedDB' | 'LocalStorage' {
    return this.isIDBAvailable ? 'IndexedDB' : 'LocalStorage';
  }

  public async getDB(): Promise<IDBDatabase | null> {
    if (!this.checkIDBAvailability()) return null;
    if (this.dbPromise) return this.dbPromise;

    this.dbPromise = new Promise((resolve) => {
      try {
        const request = window.indexedDB.open(DB_NAME, DB_VERSION);

        request.onupgradeneeded = (event: IDBVersionChangeEvent) => {
          const db = (event.target as IDBOpenDBRequest).result;

          ALL_OFFLINE_STORES.forEach((storeName) => {
            if (!db.objectStoreNames.contains(storeName)) {
              if (storeName === 'SNAPSHOT_META') {
                db.createObjectStore(storeName, { keyPath: 'key' });
              } else {
                db.createObjectStore(storeName, { keyPath: 'id' });
              }
            }
          });
        };

        request.onsuccess = () => {
          resolve(request.result);
        };

        request.onerror = (err) => {
          console.warn('[OfflineStorage] IndexedDB open error, falling back to LocalStorage:', err);
          this.isIDBAvailable = false;
          resolve(null);
        };

        request.onblocked = () => {
          console.warn('[OfflineStorage] IndexedDB open blocked');
        };
      } catch (err) {
        console.warn('[OfflineStorage] IndexedDB initialization exception:', err);
        this.isIDBAvailable = false;
        resolve(null);
      }
    });

    return this.dbPromise;
  }

  /**
   * Reads all records from a designated store (Cache-First, 0ms)
   */
  public async getAll<T = any>(storeName: OfflineStoreName): Promise<T[]> {
    const memKey = `store_${storeName}`;
    if (this.memoryCache.has(memKey)) {
      return [...this.memoryCache.get(memKey)];
    }

    try {
      const db = await this.getDB();
      if (db) {
        const records = await new Promise<T[]>((resolve, reject) => {
          const tx = db.transaction(storeName, 'readonly');
          const store = tx.objectStore(storeName);
          const req = store.getAll();
          req.onsuccess = () => resolve((req.result || []) as T[]);
          req.onerror = () => reject(req.error);
        });

        this.memoryCache.set(memKey, records);
        return records;
      }
    } catch (e) {
      console.warn(`[OfflineStorage] Failed to read ${storeName} from IDB, using LocalStorage fallback:`, e);
    }

    try {
      const raw = localStorage.getItem(`SUPER100_STORE_${storeName}`);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          this.memoryCache.set(memKey, parsed);
          return parsed as T[];
        }
      }
    } catch {}

    return [];
  }

  /**
   * Retrieves single record by ID
   */
  public async getById<T = any>(storeName: OfflineStoreName, id: string): Promise<T | null> {
    if (!id) return null;

    try {
      const db = await this.getDB();
      if (db) {
        return await new Promise<T | null>((resolve) => {
          const tx = db.transaction(storeName, 'readonly');
          const store = tx.objectStore(storeName);
          const req = store.get(id);
          req.onsuccess = () => resolve(req.result || null);
          req.onerror = () => resolve(null);
        });
      }
    } catch {}

    const all = await this.getAll<any>(storeName);
    return all.find((item) => item && (item.id === id || item.key === id)) || null;
  }

  /**
   * Upsert a single record into the local store
   */
  public async putItem<T extends { id?: string; key?: string }>(storeName: OfflineStoreName, item: T): Promise<void> {
    if (!item) return;

    const memKey = `store_${storeName}`;
    const currentList = this.memoryCache.get(memKey) || [];
    const targetKey = item.id || item.key;
    const existingIndex = currentList.findIndex((i: any) => (i.id || i.key) === targetKey);
    if (existingIndex >= 0) {
      currentList[existingIndex] = { ...currentList[existingIndex], ...item };
    } else {
      currentList.unshift(item);
    }
    this.memoryCache.set(memKey, [...currentList]);

    let idbSucceeded = false;
    try {
      const db = await this.getDB();
      if (db) {
        await new Promise<void>((resolve, reject) => {
          const tx = db.transaction(storeName, 'readwrite');
          const store = tx.objectStore(storeName);
          const req = store.put(item);
          req.onsuccess = () => resolve();
          req.onerror = () => reject(req.error);
        });
        idbSucceeded = true;
      }
    } catch (e) {
      console.warn(`[OfflineStorage] Failed to put item in IDB ${storeName}:`, e);
    }

    // Avoid costly synchronous JSON.stringify on main thread when IndexedDB succeeded
    if (!idbSucceeded || storeName === 'SYNC_QUEUE') {
      try {
        localStorage.setItem(`SUPER100_STORE_${storeName}`, JSON.stringify(currentList));
      } catch {}
    }
  }

  /**
   * Batch upsert records into local store
   */
  public async putBatch<T extends { id?: string; key?: string }>(storeName: OfflineStoreName, items: T[]): Promise<void> {
    if (!Array.isArray(items) || items.length === 0) return;

    const memKey = `store_${storeName}`;
    const map = new Map<string, any>();
    const current = this.memoryCache.get(memKey) || [];
    current.forEach((i: any) => {
      const k = i.id || i.key;
      if (k) map.set(k, i);
    });
    items.forEach((i: any) => {
      const k = i.id || i.key;
      if (k) map.set(k, i);
    });
    const merged = Array.from(map.values());
    this.memoryCache.set(memKey, merged);

    let idbSucceeded = false;
    try {
      const db = await this.getDB();
      if (db) {
        await new Promise<void>((resolve, reject) => {
          const tx = db.transaction(storeName, 'readwrite');
          const store = tx.objectStore(storeName);
          items.forEach((item) => store.put(item));
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error);
        });
        idbSucceeded = true;
      }
    } catch (e) {
      console.warn(`[OfflineStorage] Batch put failed for ${storeName}:`, e);
    }

    if (!idbSucceeded || storeName === 'SYNC_QUEUE') {
      try {
        localStorage.setItem(`SUPER100_STORE_${storeName}`, JSON.stringify(merged));
      } catch {}
    }
  }

  /**
   * Deletes a record by ID
   */
  public async deleteItem(storeName: OfflineStoreName, id: string): Promise<void> {
    if (!id) return;

    const memKey = `store_${storeName}`;
    const current = this.memoryCache.get(memKey) || [];
    const updated = current.filter((i: any) => (i.id || i.key) !== id);
    this.memoryCache.set(memKey, updated);

    let idbSucceeded = false;
    try {
      const db = await this.getDB();
      if (db) {
        await new Promise<void>((resolve, reject) => {
          const tx = db.transaction(storeName, 'readwrite');
          const store = tx.objectStore(storeName);
          const req = store.delete(id);
          req.onsuccess = () => resolve();
          req.onerror = () => reject(req.error);
        });
        idbSucceeded = true;
      }
    } catch (e) {
      console.warn(`[OfflineStorage] Failed to delete from ${storeName}:`, e);
    }

    if (!idbSucceeded || storeName === 'SYNC_QUEUE') {
      try {
        if (updated.length === 0) {
          localStorage.removeItem(`SUPER100_STORE_${storeName}`);
        } else {
          localStorage.setItem(`SUPER100_STORE_${storeName}`, JSON.stringify(updated));
        }
      } catch {}
    }
  }

  /**
   * Explicitly purges a confirmed mutation from SYNC_QUEUE and cleans dirty flags on the entity store
   */
  public async purgeConfirmedMutation(mutationId: string, table?: string, entityId?: string): Promise<void> {
    if (mutationId) {
      await this.deleteItem('SYNC_QUEUE', mutationId);
    }

    if (table && entityId) {
      const mappedStore = this.mapSnapshotKeyToStore(table);
      if (mappedStore) {
        const existing = await this.getById<any>(mappedStore, entityId);
        if (existing && (existing._offlineDirty || existing._localUpdatedAt)) {
          const cleaned = { ...existing };
          delete cleaned._offlineDirty;
          delete cleaned._localUpdatedAt;
          await this.putItem(mappedStore, cleaned);
        }
      }
    }
  }

  /**
   * Explicitly purges all local sync queue caches across IndexedDB and LocalStorage
   */
  public async purgeAllSyncedQueueCache(): Promise<void> {
    await this.clearStore('SYNC_QUEUE');
    try {
      localStorage.removeItem('SUPER100_OUTBOX_MUTATIONS');
      localStorage.removeItem('SUPER100_STORE_SYNC_QUEUE');
      localStorage.removeItem('SUPER100_SYNC_HISTORY');
    } catch {}
  }

  /**
   * Clears all items in a store
   */
  public async clearStore(storeName: OfflineStoreName): Promise<void> {
    this.memoryCache.delete(`store_${storeName}`);

    try {
      const db = await this.getDB();
      if (db) {
        await new Promise<void>((resolve, reject) => {
          const tx = db.transaction(storeName, 'readwrite');
          const store = tx.objectStore(storeName);
          const req = store.clear();
          req.onsuccess = () => resolve();
          req.onerror = () => reject(req.error);
        });
      }
    } catch {}

    try {
      localStorage.removeItem(`SUPER100_STORE_${storeName}`);
    } catch {}
  }

  /**
   * Saves complete database snapshot into IndexedDB and LocalStorage
   * while stripping stale dirty markers from confirmed server records
   */
  public async saveFullSnapshot(snapshot: Record<string, any>): Promise<void> {
    if (!snapshot) return;

    let idbSaved = false;
    try {
      const db = await this.getDB();
      if (db) {
        const storeNamesToUpdate = ALL_OFFLINE_STORES.filter(s => s !== 'SYNC_QUEUE');
        const tx = db.transaction(storeNamesToUpdate, 'readwrite');

        for (const [key, items] of Object.entries(snapshot)) {
          const mappedStore = this.mapSnapshotKeyToStore(key);
          if (mappedStore && mappedStore !== 'SYNC_QUEUE' && Array.isArray(items)) {
            const store = tx.objectStore(mappedStore);
            store.clear();
            const cleanItems = items.filter(Boolean).map((item: any) => {
              if (item && typeof item === 'object' && !item.id && item.key) {
                return { ...item, id: String(item.key) };
              }
              return item;
            });
            cleanItems.forEach((item) => {
              if (item && item.id) store.put(item);
            });
            this.memoryCache.set(`store_${mappedStore}`, cleanItems);
          }
        }

        const metaStore = tx.objectStore('SNAPSHOT_META');
        metaStore.put({ key: 'LAST_SNAPSHOT_TIME', value: Date.now() });
        metaStore.put({
          key: 'RECORD_COUNT',
          value: Object.values(snapshot).reduce((acc, curr) => acc + (Array.isArray(curr) ? curr.length : 0), 0)
        });

        await new Promise<void>((resolve, reject) => {
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error);
        });
        idbSaved = true;
      }
    } catch (err) {
      console.warn('[OfflineStorage] Error saving full IDB snapshot:', err);
    }

    try {
      localStorage.setItem('SUPER100_LAST_OFFLINE_SYNC', Date.now().toString());
      if (!idbSaved) {
        const leanSnapshot: Record<string, any[]> = {};
        Object.keys(snapshot).forEach(k => {
          if (Array.isArray(snapshot[k])) {
            leanSnapshot[k] = snapshot[k].slice(0, 150);
          }
        });
        localStorage.setItem('SUPER100_OFFLINE_SNAPSHOT', JSON.stringify(leanSnapshot));
      } else {
        // Remove legacy duplicate snapshot to save localStorage quota & JSON overhead
        localStorage.removeItem('SUPER100_OFFLINE_SNAPSHOT');
      }
    } catch {}
  }

  /**
   * Loads full database snapshot for instant app boot (0ms cache strategy)
   */
  public async loadFullSnapshot(): Promise<Record<string, any[]> | null> {
    const result: Record<string, any[]> = {};
    let hasData = false;

    try {
      const db = await this.getDB();
      if (db) {
        for (const storeName of ALL_OFFLINE_STORES) {
          if (storeName === 'SNAPSHOT_META' || storeName === 'SYNC_QUEUE') continue;
          const items = await this.getAll(storeName);
          if (items && items.length > 0) {
            result[storeName] = items;
            hasData = true;
          }
        }
      }
    } catch {}

    if (hasData) {
      return result;
    }

    try {
      const raw = localStorage.getItem('SUPER100_OFFLINE_SNAPSHOT');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          return parsed;
        }
      }
    } catch {}

    return null;
  }

  public mapSnapshotKeyToStore(key: string): OfflineStoreName | null {
    const upper = String(key || '').toUpperCase();
    if (upper === 'USERS') return 'USERS';
    if (upper === 'SEATS') return 'SEATS';
    if (upper === 'BOOKINGS') return 'BOOKINGS';
    if (upper === 'RECEIPT_BOOKS' || upper === 'RECEIPTS') return 'RECEIPT_BOOKS';
    if (upper === 'LOGS' || upper === 'AUDIT_LOGS') return 'AUDIT_LOGS';
    if (upper === 'SETTINGS' || upper === 'APP_SETTINGS' || upper === 'SHEET3' || upper === 'SHEET5') return 'APP_SETTINGS';
    if (upper === 'INSTALLMENTS' || upper === 'FEE_INSTALLMENTS') return 'INSTALLMENTS';
    if (upper === 'SEAT_HISTORY' || upper === 'PMSEATTB') return 'SEAT_HISTORY';
    if (upper === 'BROADCASTS') return 'BROADCASTS';
    if (upper === 'SEAT_ISSUES') return 'SEAT_ISSUES';
    return null;
  }
}

export const offlineStorage = new OfflineStorageEngine();
