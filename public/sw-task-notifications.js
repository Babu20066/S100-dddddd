/* ==========================================================================
   Super 100 PWA Background Task Notification Service Worker Extension
   Handles:
   - IndexedDB persistence for Staff Task Snapshot + Anti-Repeat Seen Store
   - Background periodicSync & online sync checks even when PWA app is closed
   - Rich mobile OS notifications with actions (Open Task Desk / Mark Seen)
   - notificationclick & notificationclose seen tracking (zero repeats!)
   ========================================================================== */

const S100_NOTIF_DB = 's100_task_notif_db_v1';
const S100_STORE_CONFIG = 'config';
const S100_STORE_SEEN = 'seen';

function openNotifDb() {
  return new Promise((resolve, reject) => {
    try {
      const req = indexedDB.open(S100_NOTIF_DB, 1);
      req.onupgradeneeded = (event) => {
        const db = event.target.result;
        if (!db.objectStoreNames.contains(S100_STORE_CONFIG)) {
          db.createObjectStore(S100_STORE_CONFIG, { keyPath: 'key' });
        }
        if (!db.objectStoreNames.contains(S100_STORE_SEEN)) {
          db.createObjectStore(S100_STORE_SEEN, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    } catch (err) {
      reject(err);
    }
  });
}

async function idbGet(storeName, key) {
  try {
    const db = await openNotifDb();
    return await new Promise((resolve) => {
      const tx = db.transaction(storeName, 'readonly');
      const store = tx.objectStore(storeName);
      const req = store.get(key);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

async function idbPut(storeName, value) {
  try {
    const db = await openNotifDb();
    return await new Promise((resolve) => {
      const tx = db.transaction(storeName, 'readwrite');
      const store = tx.objectStore(storeName);
      const req = store.put(value);
      req.onsuccess = () => resolve(true);
      req.onerror = () => resolve(false);
    });
  } catch {
    return false;
  }
}

async function idbClear(storeName) {
  try {
    const db = await openNotifDb();
    return await new Promise((resolve) => {
      const tx = db.transaction(storeName, 'readwrite');
      const store = tx.objectStore(storeName);
      const req = store.clear();
      req.onsuccess = () => resolve(true);
      req.onerror = () => resolve(false);
    });
  } catch {
    return false;
  }
}

async function idbGetAllSeenSet() {
  try {
    const db = await openNotifDb();
    return await new Promise((resolve) => {
      const tx = db.transaction(S100_STORE_SEEN, 'readonly');
      const store = tx.objectStore(S100_STORE_SEEN);
      const req = store.getAll();
      req.onsuccess = () => {
        const map = new Map();
        const items = req.result || [];
        items.forEach((entry) => {
          if (entry && entry.id) map.set(entry.id, entry);
        });
        resolve(map);
      };
      req.onerror = () => resolve(new Map());
    });
  } catch {
    return new Map();
  }
}

function getTodayISTDateKey() {
  try {
    const now = new Date(Date.now() + 5.5 * 60 * 60 * 1000);
    return now.toISOString().split('T')[0];
  } catch {
    return new Date().toISOString().split('T')[0];
  }
}

async function fetchLiveCloudTasksIfOnline(snapshot) {
  if (!snapshot || !snapshot.scriptUrl || !snapshot.isStaff) return [];
  try {
    const url = `${snapshot.scriptUrl}?action=getAllData&t=${Date.now()}`;
    const res = await fetch(url, { method: 'GET', cache: 'no-store' });
    if (!res.ok) return [];
    const json = await res.json();
    const data = json && json.data ? json.data : json;
    if (!data || !Array.isArray(data.bookings)) return [];

    const todayKey = getTodayISTDateKey();
    const userMap = new Map();
    (Array.isArray(data.users) ? data.users : []).forEach((u) => {
      if (u && u.id) userMap.set(String(u.id), u);
    });

    const dynamicAlerts = [];
    data.bookings.forEach((b) => {
      if (!b || !b.id) return;
      const status = String(b.status || '').toUpperCase();
      const member = userMap.get(String(b.userId));
      const memberName = (member && member.name) || 'Member';
      const seatLabel = b.seatNumber ? `Seat #${b.seatNumber}` : 'Seat';

      // 1. Today's Expiring Membership
      if (status === 'APPROVED' && b.endDate) {
        const endDateStr = String(b.endDate).split('T')[0];
        if (endDateStr === todayKey) {
          dynamicAlerts.push({
            id: `expiry:${todayKey}:${b.id}`,
            kind: 'EXPIRY',
            priority: 'HIGH',
            title: `Today Expiry Follow-up: ${memberName}`,
            body: `${seatLabel} • Plan expires today (${todayKey}). Tap to call or send renewal notice.`,
            targetTime: 'Today',
            dateKey: todayKey,
          });
        }
      }

      // 2. Pending Approval Request
      if (status === 'PENDING') {
        dynamicAlerts.push({
          id: `pending:${b.id}`,
          kind: 'APPROVAL',
          priority: 'HIGH',
          title: `New Approval Task: ${memberName}`,
          body: `${seatLabel} • Pending staff verification & approval.`,
          targetTime: 'Urgent',
          dateKey: todayKey,
        });
      }

      // 3. Due-Today / Overdue Fee Installment
      const dueAmt = Number(b.dueAmount || 0);
      if (status === 'APPROVED' && dueAmt > 0 && b.nextDueDate) {
        const dueDateStr = String(b.nextDueDate).split('T')[0];
        if (dueDateStr <= todayKey) {
          dynamicAlerts.push({
            id: `due:${todayKey}:${b.id}`,
            kind: 'FINANCE',
            priority: 'HIGH',
            title: `Fee Due Alert: ${memberName} (₹${dueAmt})`,
            body: `${seatLabel} • Installment due on ${dueDateStr}. Tap to collect or remind.`,
            targetTime: dueDateStr,
            dateKey: todayKey,
          });
        }
      }
    });

    return dynamicAlerts;
  } catch {
    return [];
  }
}

async function runBackgroundTaskCheck() {
  if (typeof Notification !== 'undefined' && Notification.permission !== 'granted') {
    return;
  }

  const record = await idbGet(S100_STORE_CONFIG, 'snapshot');
  if (!record || !record.value || !record.value.isStaff) return;

  const snapshot = record.value;
  if (snapshot.notificationsMuted) return;

  const todayKey = getTodayISTDateKey();
  const seenMap = await idbGetAllSeenSet();

  const cachedTasks = Array.isArray(snapshot.tasks) ? snapshot.tasks : [];
  const liveTasks = await fetchLiveCloudTasksIfOnline(snapshot);

  // Merge unique by id
  const mergedMap = new Map();
  cachedTasks.forEach((t) => {
    if (t && t.id && (!t.dateKey || t.dateKey === todayKey)) {
      mergedMap.set(t.id, t);
    }
  });
  liveTasks.forEach((t) => {
    if (t && t.id && !mergedMap.has(t.id)) {
      mergedMap.set(t.id, t);
    }
  });

  const unnotified = [];
  mergedMap.forEach((item) => {
    const seenEntry = seenMap.get(item.id);
    if (!seenEntry || (!seenEntry.seenAt && !seenEntry.notifiedAt)) {
      unnotified.push(item);
    }
  });

  if (unnotified.length === 0) return;

  // Dispatch up to 3 detailed notifications or 1 smart digest if >3 so mobile tray stays professional
  const appName = snapshot.appName || 'Super 100';

  if (unnotified.length <= 3) {
    for (const task of unnotified) {
      await self.registration.showNotification(`${appName} · ${task.title}`, {
        body: task.body || `${task.category || 'TASK'} · ${task.targetTime || 'Today'}`,
        icon: '/pwa-192x192.png',
        badge: '/pwa-192x192.png',
        tag: task.id,
        renotify: false,
        requireInteraction: task.priority === 'HIGH',
        data: {
          url: '/?tab=DAILY_TASKS',
          notifId: task.id,
          notifIds: [task.id],
        },
        actions: [
          { action: 'open', title: 'Open Task Desk' },
          { action: 'seen', title: 'Mark Seen ✓' },
        ],
      });

      await idbPut(S100_STORE_SEEN, {
        id: task.id,
        notifiedAt: Date.now(),
        seenAt: null,
        dateKey: todayKey,
      });
    }
  } else {
    const previewLines = unnotified
      .slice(0, 3)
      .map((t, i) => `${i + 1}. ${t.title}`)
      .join('\n');
    const extraCount = unnotified.length - 3;
    const digestId = `digest:${todayKey}:${unnotified.map((t) => t.id).sort().join('|').slice(0, 64)}`;
    const allIds = unnotified.map((t) => t.id);

    await self.registration.showNotification(
      `${appName} · ${unnotified.length} Today's Admin Tasks Pending`,
      {
        body: `${previewLines}${extraCount > 0 ? `\n+${extraCount} more task(s) in Daily Desk` : ''}`,
        icon: '/pwa-192x192.png',
        badge: '/pwa-192x192.png',
        tag: digestId,
        renotify: false,
        requireInteraction: true,
        data: {
          url: '/?tab=DAILY_TASKS',
          notifId: digestId,
          notifIds: allIds,
        },
        actions: [
          { action: 'open', title: 'View All Tasks' },
          { action: 'seen', title: 'Mark All Seen ✓' },
        ],
      }
    );

    const nowTs = Date.now();
    for (const id of allIds) {
      await idbPut(S100_STORE_SEEN, {
        id,
        notifiedAt: nowTs,
        seenAt: null,
        dateKey: todayKey,
      });
    }
  }
}

self.addEventListener('message', (event) => {
  const payload = event.data;
  if (!payload || typeof payload !== 'object') return;

  if (payload.type === 'SYNC_TASK_SNAPSHOT') {
    event.waitUntil(
      (async () => {
        await idbPut(S100_STORE_CONFIG, {
          key: 'snapshot',
          value: payload.snapshot,
          updatedAt: Date.now(),
        });
        if (Array.isArray(payload.seenIds)) {
          const nowTs = Date.now();
          for (const entry of payload.seenIds) {
            if (entry && entry.id) {
              await idbPut(S100_STORE_SEEN, {
                id: entry.id,
                seenAt: entry.seenAt || nowTs,
                notifiedAt: entry.notifiedAt || nowTs,
                dateKey: entry.dateKey || getTodayISTDateKey(),
              });
            }
          }
        }
      })()
    );
  } else if (payload.type === 'MARK_NOTIF_SEEN') {
    const ids = Array.isArray(payload.ids) ? payload.ids : payload.id ? [payload.id] : [];
    event.waitUntil(
      (async () => {
        const nowTs = Date.now();
        for (const id of ids) {
          await idbPut(S100_STORE_SEEN, {
            id,
            seenAt: nowTs,
            notifiedAt: nowTs,
            dateKey: getTodayISTDateKey(),
          });
        }
      })()
    );
  } else if (payload.type === 'CLEAR_SEEN_NOTIFS') {
    event.waitUntil(idbClear(S100_STORE_SEEN));
  } else if (payload.type === 'CHECK_TASKS_NOW') {
    event.waitUntil(runBackgroundTaskCheck());
  } else if (payload.type === 'PIN_QUICK_OVERLAY_BAR') {
    const info = payload.payload || {};
    const appName = info.appName || 'Super 100';
    const actionsList = Array.isArray(info.actions) ? info.actions : [];
    const previewNames = actionsList
      .slice(0, 5)
      .map((a) => a.shortLabel || a.label)
      .join(' · ');

    const primarySecond = actionsList.find((a) => a.id && a.id !== 'ADD_MEMBER') || {
      id: 'MEMBERSHIP_HUB',
      shortLabel: 'Activation',
    };

    event.waitUntil(
      self.registration.showNotification(`${appName} · Floating Quick Bar (Always Ready)`, {
        body: previewNames
          ? `App बंद होने पर भी खोलें: ${previewNames}`
          : 'Tap to open Add Member, Activation, Seat Grid & Dashboards directly',
        icon: '/pwa-192x192.png',
        badge: '/pwa-192x192.png',
        tag: 's100-quick-overlay-dock',
        silent: true,
        renotify: false,
        requireInteraction: true,
        data: {
          kind: 'QUICK_OVERLAY_DOCK',
          url: '/?quickAction=OPEN_OVERLAY',
          secondActionId: primarySecond.id || 'MEMBERSHIP_HUB',
          appName,
          actions: actionsList,
        },
        actions: [
          { action: 'quick_add_member', title: '+ Add Member' },
          { action: 'quick_second_action', title: `⚡ ${primarySecond.shortLabel || 'Dashboard'}` },
        ],
      })
    );
  } else if (payload.type === 'CACHE_URLS' && Array.isArray(payload.urls)) {
    const urls = payload.urls.filter((u) => typeof u === 'string' && u.length > 0);
    event.waitUntil(
      (async () => {
        try {
          const cache = await caches.open('super100-matrix-v11');
          const batchSize = 8;
          for (let i = 0; i < urls.length; i += batchSize) {
            const batch = urls.slice(i, i + batchSize);
            await Promise.allSettled(
              batch.map(async (u) => {
                const existing = await cache.match(u);
                if (!existing) {
                  await cache.add(u);
                }
              })
            );
          }
        } catch {}
      })()
    );
  } else if (payload.type === 'UNPIN_QUICK_OVERLAY_BAR') {
    event.waitUntil(
      self.registration
        .getNotifications({ tag: 's100-quick-overlay-dock' })
        .then((list) => list.forEach((n) => n.close()))
        .catch(() => {})
    );
  }
});

// Purge obsolete legacy offline cache vault on SW activation
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((k) => k === 'super100-matrix-v10' || k === 's100-student-photos-v1')
          .map((k) => caches.delete(k))
      )
    ).catch(() => {})
  );
});

// STRICT CACHE-FIRST for all TSX/JS/CSS dashboards, fonts, and static assets so zero internet
// is wasted re-downloading UI code and the app opens 100% offline. Only live data uses network.
self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (!req || req.method !== 'GET') return;

  let url;
  try {
    url = new URL(req.url);
  } catch {
    return;
  }

  // Never intercept Google Apps Script sync endpoints, external APIs, or backend API routes
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/')) return;

  const isNavigation = req.mode === 'navigate' || url.pathname === '/' || url.pathname === '/index.html';
  const isAppAsset =
    isNavigation ||
    url.pathname.endsWith('.js') ||
    url.pathname.endsWith('.mjs') ||
    url.pathname.endsWith('.tsx') ||
    url.pathname.endsWith('.ts') ||
    url.pathname.endsWith('.css') ||
    url.pathname.endsWith('.png') ||
    url.pathname.endsWith('.jpg') ||
    url.pathname.endsWith('.jpeg') ||
    url.pathname.endsWith('.webp') ||
    url.pathname.endsWith('.svg') ||
    url.pathname.endsWith('.ico') ||
    url.pathname.endsWith('.woff2') ||
    url.pathname.endsWith('.json') ||
    url.pathname.endsWith('.webmanifest') ||
    url.pathname.includes('/assets/') ||
    url.pathname.includes('/src/') ||
    url.pathname.includes('/node_modules/.vite/');

  if (!isAppAsset) return;

  event.respondWith(
    (async () => {
      const cache = await caches.open('super100-matrix-v11');

      if (isNavigation) {
        // Instant offline boot + fast network check (1.5s timeout) so app shell opens immediately
        const cachedShell =
          (await cache.match('/index.html')) ||
          (await cache.match('/')) ||
          (await caches.match('/index.html')) ||
          (await caches.match(req));

        try {
          const controller = new AbortController();
          const timer = setTimeout(() => controller.abort(), 1600);
          const netRes = await fetch(req, { signal: controller.signal });
          clearTimeout(timer);
          if (netRes && netRes.ok && netRes.status === 200) {
            cache.put('/index.html', netRes.clone()).catch(() => {});
            cache.put(req, netRes.clone()).catch(() => {});
            return netRes;
          }
          if (cachedShell) return cachedShell;
          return netRes;
        } catch {
          if (cachedShell) return cachedShell;
          return new Response('Offline cache unavailable', { status: 503, statusText: 'Offline' });
        }
      }

      // CACHE-FIRST for all dashboard chunks (.js/.tsx/.css/assets) — 0ms local load, 0 data re-download!
      const cachedAsset = (await cache.match(req)) || (await caches.match(req));
      if (cachedAsset) {
        return cachedAsset;
      }

      try {
        const networkRes = await fetch(req);
        if (networkRes && networkRes.ok && networkRes.status === 200) {
          cache.put(req, networkRes.clone()).catch(() => {});
        }
        return networkRes;
      } catch {
        const fallback = (await cache.match(req, { ignoreSearch: true })) || (await caches.match(req, { ignoreSearch: true }));
        if (fallback) return fallback;
        return new Response('Offline asset unavailable', { status: 503, statusText: 'Offline' });
      }
    })()
  );
});

// Fires periodically in background on installed Android / Chromium PWAs when online
self.addEventListener('periodicsync', (event) => {
  if (event.tag === 's100-daily-task-check') {
    event.waitUntil(runBackgroundTaskCheck());
  }
});

// Fires automatically when device regains internet connectivity
self.addEventListener('sync', (event) => {
  if (event.tag === 's100-task-online-sync') {
    event.waitUntil(runBackgroundTaskCheck());
  }
});

// Handle notification tap or action buttons
self.addEventListener('notificationclick', (event) => {
  const notif = event.notification;
  const data = (notif && notif.data) || {};
  const action = event.action;

  // Handle Management Display-Over Quick Launch Notification Dock
  if (data.kind === 'QUICK_OVERLAY_DOCK') {
    const quickAction =
      action === 'quick_add_member'
        ? 'ADD_MEMBER'
        : action === 'quick_second_action'
        ? (data.secondActionId || 'MEMBERSHIP_HUB')
        : action === 'quick_membership_hub'
        ? 'MEMBERSHIP_HUB'
        : 'OPEN_OVERLAY';

    event.waitUntil(
      (async () => {
        const clientList = await self.clients.matchAll({
          type: 'window',
          includeUncontrolled: true,
        });

        for (const client of clientList) {
          client.postMessage({
            type: 'SW_QUICK_OVERLAY_ACTION',
            quickAction,
          });
        }

        if (clientList.length > 0) {
          const targetClient = clientList[0];
          if ('focus' in targetClient) {
            return targetClient.focus();
          }
        }

        if (self.clients.openWindow) {
          return self.clients.openWindow(`/?quickAction=${encodeURIComponent(quickAction)}`);
        }
      })()
    );
    return;
  }

  const ids = Array.isArray(data.notifIds)
    ? data.notifIds
    : data.notifId
    ? [data.notifId]
    : [];

  if (action === 'seen') {
    notif.close();
  }

  event.waitUntil(
    (async () => {
      if (action === 'seen') {
        const nowTs = Date.now();
        for (const id of ids) {
          await idbPut(S100_STORE_SEEN, {
            id,
            seenAt: nowTs,
            notifiedAt: nowTs,
            dateKey: getTodayISTDateKey(),
          });
        }
      }

      const clientList = await self.clients.matchAll({
        type: 'window',
        includeUncontrolled: true,
      });

      // Notify all open app windows so localStorage & React badge update immediately
      for (const client of clientList) {
        client.postMessage({
          type: action === 'seen' ? 'SW_NOTIF_MARKED_SEEN' : 'SW_OPEN_DAILY_TASKS',
          ids: action === 'seen' ? ids : [],
        });
      }

      if (action === 'seen') {
        return;
      }

      if (clientList.length > 0) {
        const targetClient = clientList[0];
        if ('focus' in targetClient) {
          return targetClient.focus();
        }
      }

      if (self.clients.openWindow) {
        return self.clients.openWindow(data.url || '/?tab=DAILY_TASKS');
      }
    })()
  );
});

// Keep task notifications available in-app unless explicitly marked seen by staff; skip quick dock
self.addEventListener('notificationclose', (event) => {
  const data = (event.notification && event.notification.data) || {};
  if (data.kind === 'QUICK_OVERLAY_DOCK') return;
  const ids = Array.isArray(data.notifIds)
    ? data.notifIds
    : data.notifId
    ? [data.notifId]
    : [];
  if (ids.length === 0) return;

  event.waitUntil(
    (async () => {
      const nowTs = Date.now();
      for (const id of ids) {
        const existing = await idbGet(S100_STORE_SEEN, id);
        await idbPut(S100_STORE_SEEN, {
          id,
          notifiedAt: (existing && existing.notifiedAt) || nowTs,
          seenAt: (existing && existing.seenAt) || null,
          dateKey: getTodayISTDateKey(),
        });
      }
    })()
  );
});
