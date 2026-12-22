import { User, Booking, Seat, Role } from '../../types';
import { AndroidBridge } from '../../services/AndroidBridge';
import { getBookingDueAmount, buildMemberRenewalIndex, toISTDateStr } from '../utils/bookingHelper';

export interface StaffDailyRoutineTask {
  id: string;
  title: string;
  category: 'OPENING' | 'NETWORK' | 'EXPIRY' | 'FINANCE' | 'HYGIENE' | 'CLOSING' | 'CUSTOM';
  targetTime?: string;
  completed: boolean;
  completedAt?: string;
  completedBy?: string;
  assignedToUserId?: string; // 'ALL' | specific staff user.id
  assignedToName?: string;
  assignedBy?: string;
  priority?: 'HIGH' | 'MEDIUM' | 'LOW';
  notes?: string;
  createdAt?: string;
}

export interface TaskNotificationItem {
  id: string;
  kind: 'ROUTINE' | 'ASSIGNED' | 'EXPIRY' | 'FINANCE' | 'APPROVAL';
  priority: 'HIGH' | 'MEDIUM' | 'LOW';
  title: string;
  body: string;
  category: string;
  targetTime?: string;
  assignedBy?: string;
  dateKey: string;
}

export interface SeenNotifEntry {
  id: string;
  seenAt?: number;
  notifiedAt?: number;
  dateKey: string;
}

export interface DailyTaskNotificationSummary {
  allItems: TaskNotificationItem[];
  unseenItems: TaskNotificationItem[];
  seenItems: TaskNotificationItem[];
  unseenCount: number;
  todayTotalCount: number;
  seenCount: number;
  assignedToMeCount: number;
}

export const TASK_NOTIFS_UPDATED_EVENT = 's100-task-notifs-updated';

const MUTE_KEY_PREFIX = 's100_task_notifs_muted_v1_';
const SEEN_KEY_PREFIX = 's100_seen_task_notifs_v2_';

export function getTodayISTDateKey(): string {
  try {
    const nowIST = new Date(Date.now() + 5.5 * 60 * 60 * 1000);
    return nowIST.toISOString().split('T')[0];
  } catch {
    return new Date().toISOString().split('T')[0];
  }
}

export function getStoredRoutineTasksForToday(): StaffDailyRoutineTask[] {
  const todayKey = getTodayISTDateKey();
  const isoLocalKey = new Date().toISOString().split('T')[0];
  try {
    const raw =
      localStorage.getItem(`s100_tasks_${todayKey}`) ||
      localStorage.getItem(`s100_tasks_${isoLocalKey}`);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // fallback
  }
  return [];
}

export function emitTaskNotificationsUpdated(): void {
  if (typeof window === 'undefined') return;
  setTimeout(() => {
    try {
      window.dispatchEvent(new CustomEvent(TASK_NOTIFS_UPDATED_EVENT));
    } catch {
      // ignore
    }
  }, 0);
}

export function isTaskNotificationsMuted(userId: string): boolean {
  try {
    return localStorage.getItem(`${MUTE_KEY_PREFIX}${userId}`) === '1';
  } catch {
    return false;
  }
}

export function setTaskNotificationsMuted(userId: string, muted: boolean): void {
  try {
    localStorage.setItem(`${MUTE_KEY_PREFIX}${userId}`, muted ? '1' : '0');
  } catch {
    // ignore
  }
  emitTaskNotificationsUpdated();
}

export function loadSeenNotifLedger(userId: string): Record<string, SeenNotifEntry> {
  try {
    const raw = localStorage.getItem(`${SEEN_KEY_PREFIX}${userId}`);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return {};

    // Auto-prune entries older than 14 days
    const cutoff = Date.now() - 14 * 24 * 60 * 60 * 1000;
    const cleaned: Record<string, SeenNotifEntry> = {};
    Object.keys(parsed).forEach((k) => {
      const entry = parsed[k];
      const ts = entry?.seenAt || entry?.notifiedAt || 0;
      if (ts === 0 || ts >= cutoff) {
        cleaned[k] = entry;
      }
    });
    return cleaned;
  } catch {
    return {};
  }
}

function saveSeenNotifLedger(userId: string, ledger: Record<string, SeenNotifEntry>): void {
  try {
    localStorage.setItem(`${SEEN_KEY_PREFIX}${userId}`, JSON.stringify(ledger));
  } catch {
    // ignore quota errors
  }
}

export function markTaskNotificationsSeen(userId: string, ids: string[]): void {
  if (!userId || !ids || ids.length === 0) return;
  const ledger = loadSeenNotifLedger(userId);
  const nowTs = Date.now();
  const todayKey = getTodayISTDateKey();

  ids.forEach((id) => {
    const prev = ledger[id];
    ledger[id] = {
      id,
      seenAt: nowTs,
      notifiedAt: prev?.notifiedAt || nowTs,
      dateKey: prev?.dateKey || todayKey,
    };
  });

  saveSeenNotifLedger(userId, ledger);
  postMessageToSW({ type: 'MARK_NOTIF_SEEN', ids });
  emitTaskNotificationsUpdated();
}

export function markTaskNotificationsNotified(userId: string, ids: string[]): void {
  if (!userId || !ids || ids.length === 0) return;
  const ledger = loadSeenNotifLedger(userId);
  const nowTs = Date.now();
  const todayKey = getTodayISTDateKey();

  ids.forEach((id) => {
    const prev = ledger[id];
    ledger[id] = {
      id,
      seenAt: prev?.seenAt,
      notifiedAt: nowTs,
      dateKey: prev?.dateKey || todayKey,
    };
  });

  saveSeenNotifLedger(userId, ledger);
}

export function resetSeenTaskNotifications(userId: string): void {
  if (!userId) return;
  try {
    localStorage.removeItem(`${SEEN_KEY_PREFIX}${userId}`);
  } catch {
    // ignore
  }
  postMessageToSW({ type: 'CLEAR_SEEN_NOTIFS' });
  emitTaskNotificationsUpdated();
}

export function computeStaffDailyTaskSummary(
  currentUser: User | null,
  users: User[],
  bookings: Booking[],
  seats: Seat[],
  routineTasksOverride?: StaffDailyRoutineTask[]
): DailyTaskNotificationSummary {
  if (!currentUser || currentUser.role === Role.USER) {
    return {
      allItems: [],
      unseenItems: [],
      seenItems: [],
      unseenCount: 0,
      todayTotalCount: 0,
      seenCount: 0,
      assignedToMeCount: 0,
    };
  }

  const todayKey = getTodayISTDateKey();
  const items: TaskNotificationItem[] = [];
  const routineTasks = routineTasksOverride ?? getStoredRoutineTasksForToday();
  let assignedToMeCount = 0;

  // 1. Custom & Assigned Routine Tasks for this staff member
  routineTasks.forEach((task) => {
    if (!task || task.completed) return;
    const isDirectlyAssigned =
      Boolean(task.assignedToUserId) &&
      task.assignedToUserId !== 'ALL' &&
      task.assignedToUserId === currentUser.id;
    const isForAllStaff = !task.assignedToUserId || task.assignedToUserId === 'ALL';

    if (!isDirectlyAssigned && !isForAllStaff) return;

    if (isDirectlyAssigned) assignedToMeCount++;

    // Only treat explicitly assigned tasks or custom/high-priority tasks as real-time alerts
    // (while still surfacing pending routine checklist items cleanly)
    const isCustomOrAssigned = isDirectlyAssigned || task.category === 'CUSTOM' || task.priority === 'HIGH';
    if (!isCustomOrAssigned) return;

    items.push({
      id: `task:${todayKey}:${task.id}:${task.assignedToUserId || 'ALL'}`,
      kind: isDirectlyAssigned ? 'ASSIGNED' : 'ROUTINE',
      priority: task.priority || (isDirectlyAssigned ? 'HIGH' : 'MEDIUM'),
      title: isDirectlyAssigned
        ? `Assigned Task: ${task.title}`
        : `Today's Task: ${task.title}`,
      body: [
        task.targetTime ? `Time: ${task.targetTime}` : null,
        task.assignedBy ? `By: ${task.assignedBy}` : null,
        task.notes ? task.notes : `Category: ${task.category}`,
      ]
        .filter(Boolean)
        .join(' • '),
      category: task.category || 'CUSTOM',
      targetTime: task.targetTime,
      assignedBy: task.assignedBy,
      dateKey: todayKey,
    });
  });

  // Lookup maps for rich notification details
  const userMap = new Map<string, User>();
  (users || []).forEach((u) => {
    if (u?.id) userMap.set(u.id, u);
  });
  const seatMap = new Map<string, Seat>();
  (seats || []).forEach((s) => {
    if (s?.id) seatMap.set(s.id, s);
  });
  const renewalIndex = buildMemberRenewalIndex(users, bookings, seats, todayKey);
  const notifiedExpiryMembers = new Set<string>();

  // 2. Today's Expiries, Overdue Dues & Pending Approvals
  (bookings || []).forEach((b) => {
    if (!b || !b.id) return;
    const status = String(b.status || '').toUpperCase();
    const member = userMap.get(b.userId);
    const seat = seatMap.get(b.seatId);
    const memberName = member?.name || 'Member';
    const seatLabel = seat?.seatNumber
      ? `Seat #${seat.seatNumber}`
      : b.seatNumber
      ? `Seat #${b.seatNumber}`
      : 'Unassigned';
    const phonePart = member?.phone ? ` • 📞 ${member.phone}` : '';

    // Today's expiring membership (strictly skip if member already renewed beyond today)
    if (status === 'APPROVED' && b.endDate) {
      const endDateStr = toISTDateStr(b.endDate);
      if (endDateStr === todayKey) {
        const alreadyRenewed = renewalIndex.isMemberRenewedOrActive({
          userId: b.userId,
          phone: member?.phone || (b as any).userPhone,
          expiredEndDate: endDateStr,
          includeTodayAsActive: false,
        });
        const canonKey = renewalIndex.getMemberCanonicalKey(b.userId, member?.phone || (b as any).userPhone) || b.id;
        if (!alreadyRenewed && !notifiedExpiryMembers.has(canonKey)) {
          notifiedExpiryMembers.add(canonKey);
          items.push({
            id: `expiry:${todayKey}:${b.id}`,
            kind: 'EXPIRY',
            priority: 'HIGH',
            title: `Today Expiry: ${memberName} (${seatLabel})`,
            body: `Membership expires today (${todayKey})${phonePart}. Tap to call or renew.`,
            category: 'EXPIRY',
            targetTime: 'Today',
            dateKey: todayKey,
          });
        }
      }
    }

    // Pending approval requests
    if (status === 'PENDING') {
      items.push({
        id: `pending:${b.id}`,
        kind: 'APPROVAL',
        priority: 'HIGH',
        title: `Pending Approval: ${memberName}`,
        body: `${seatLabel}${phonePart} • Waiting for admin approval in desk.`,
        category: 'APPROVAL',
        targetTime: 'Urgent',
        dateKey: todayKey,
      });
    }

    // Overdue or Due-Today fee installment
    if (status === 'APPROVED') {
      const dueAmt = getBookingDueAmount(b);
      if (dueAmt > 0 && b.nextDueDate) {
        const dueDateStr = String(b.nextDueDate).split('T')[0];
        if (dueDateStr <= todayKey) {
          items.push({
            id: `due:${todayKey}:${b.id}`,
            kind: 'FINANCE',
            priority: 'HIGH',
            title: `Fee Due ₹${dueAmt}: ${memberName}`,
            body: `${seatLabel}${phonePart} • Installment due ${dueDateStr}.`,
            category: 'FINANCE',
            targetTime: dueDateStr,
            dateKey: todayKey,
          });
        }
      }
    }
  });

  const ledger = loadSeenNotifLedger(currentUser.id);
  const unseenItems: TaskNotificationItem[] = [];
  const seenItems: TaskNotificationItem[] = [];

  items.forEach((item) => {
    const entry = ledger[item.id];
    if (entry && entry.seenAt) {
      seenItems.push(item);
    } else {
      unseenItems.push(item);
    }
  });

  return {
    allItems: items,
    unseenItems,
    seenItems,
    unseenCount: unseenItems.length,
    todayTotalCount: items.length,
    seenCount: seenItems.length,
    assignedToMeCount,
  };
}

function postMessageToSW(msg: Record<string, unknown>): void {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
  try {
    if (navigator.serviceWorker.controller) {
      navigator.serviceWorker.controller.postMessage(msg);
    }
    navigator.serviceWorker.ready
      .then((reg) => {
        reg.active?.postMessage(msg);
      })
      .catch(() => {});
  } catch {
    // ignore
  }
}

export async function showPwaNativeNotification(
  title: string,
  body: string,
  options?: {
    tag?: string;
    notifIds?: string[];
    requireInteraction?: boolean;
  }
): Promise<boolean> {
  // 1. Android APK Native Bridge
  if (AndroidBridge.isAndroid()) {
    try {
      AndroidBridge.showNotification(title, body);
      return true;
    } catch {
      // fall through
    }
  }

  if (typeof window === 'undefined' || !('Notification' in window)) return false;
  if (Notification.permission !== 'granted') return false;

  const notifOptions: NotificationOptions & {
    actions?: Array<{ action: string; title: string }>;
    renotify?: boolean;
  } = {
    body,
    icon: '/pwa-192x192.png',
    badge: '/pwa-192x192.png',
    tag: options?.tag || `s100-${Date.now()}`,
    renotify: false,
    requireInteraction: options?.requireInteraction ?? false,
    data: {
      url: '/?tab=DAILY_TASKS',
      notifId: options?.tag,
      notifIds: options?.notifIds || (options?.tag ? [options.tag] : []),
    },
    actions: [
      { action: 'open', title: 'Open Task Desk' },
      { action: 'seen', title: 'Mark Seen ✓' },
    ],
  };

  // 2. Installed Mobile PWA Service Worker Registration (Required on Android Chrome)
  if ('serviceWorker' in navigator) {
    try {
      const reg = await navigator.serviceWorker.ready;
      if (reg && typeof reg.showNotification === 'function') {
        await reg.showNotification(title, notifOptions);
        return true;
      }
    } catch {
      // fall back to Window Notification constructor
    }
  }

  // 3. Desktop Web Notification Fallback
  try {
    const n = new Notification(title, {
      body,
      icon: '/pwa-192x192.png',
      tag: options?.tag,
    });
    n.onclick = () => {
      try {
        window.focus();
      } catch {}
    };
    return true;
  } catch {
    return false;
  }
}

export function updatePwaAppIconBadge(count: number): void {
  if (typeof navigator === 'undefined') return;
  try {
    const nav = navigator as Navigator & {
      setAppBadge?: (c?: number) => Promise<void>;
      clearAppBadge?: () => Promise<void>;
    };
    if (count > 0 && typeof nav.setAppBadge === 'function') {
      nav.setAppBadge(count).catch(() => {});
    } else if (count === 0 && typeof nav.clearAppBadge === 'function') {
      nav.clearAppBadge().catch(() => {});
    }
  } catch {
    // Unsupported browser — safe no-op
  }
}

export async function registerBackgroundTaskSync(): Promise<{
  periodicSupported: boolean;
  syncSupported: boolean;
}> {
  let periodicSupported = false;
  let syncSupported = false;
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
    return { periodicSupported, syncSupported };
  }

  try {
    const reg = (await navigator.serviceWorker.ready) as ServiceWorkerRegistration & {
      periodicSync?: {
        register: (tag: string, options: { minInterval: number }) => Promise<void>;
      };
      sync?: {
        register: (tag: string) => Promise<void>;
      };
    };

    if (reg.periodicSync && typeof reg.periodicSync.register === 'function') {
      try {
        await reg.periodicSync.register('s100-daily-task-check', {
          minInterval: 30 * 60 * 1000, // Every 30 minutes when online & installed
        });
        periodicSupported = true;
      } catch {
        // Browser may restrict periodicSync until installed as PWA
      }
    }

    if (reg.sync && typeof reg.sync.register === 'function') {
      try {
        await reg.sync.register('s100-task-online-sync');
        syncSupported = true;
      } catch {
        // Safe fallback
      }
    }
  } catch {
    // Ignore
  }

  return { periodicSupported, syncSupported };
}

export async function syncAndDispatchStaffTaskNotifications(params: {
  currentUser: User | null;
  users: User[];
  bookings: Booking[];
  seats: Seat[];
  appName?: string;
  dispatchNativeAlerts?: boolean;
}): Promise<DailyTaskNotificationSummary> {
  const { currentUser, users, bookings, seats, appName = 'Super 100', dispatchNativeAlerts = true } = params;

  const summary = computeStaffDailyTaskSummary(currentUser, users, bookings, seats);
  if (!currentUser || currentUser.role === Role.USER) {
    updatePwaAppIconBadge(0);
    return summary;
  }

  // Update mobile home-screen PWA icon badge
  updatePwaAppIconBadge(summary.unseenCount);

  // Sync latest snapshot + seen ledger to Service Worker IndexedDB so background checks work when app is closed
  const ledger = loadSeenNotifLedger(currentUser.id);
  const seenEntries = Object.values(ledger);
  const muted = isTaskNotificationsMuted(currentUser.id);
  let scriptUrl = '';
  try {
    scriptUrl = localStorage.getItem('YODHA_SCRIPT_URL') || '';
  } catch {}

  postMessageToSW({
    type: 'SYNC_TASK_SNAPSHOT',
    snapshot: {
      userId: currentUser.id,
      userName: currentUser.name,
      role: currentUser.role,
      isStaff: true,
      appName,
      scriptUrl,
      notificationsMuted: muted,
      tasks: summary.allItems,
      updatedAt: Date.now(),
    },
    seenIds: seenEntries,
  });

  // Dispatch native PWA notifications ONLY for unseen items that have NEVER been notified yet (zero repeats!)
  if (dispatchNativeAlerts && !muted && summary.unseenItems.length > 0) {
    const freshUnnotified = summary.unseenItems.filter((item) => {
      const entry = ledger[item.id];
      return !entry?.notifiedAt && !entry?.seenAt;
    });

    if (freshUnnotified.length > 0) {
      if (freshUnnotified.length <= 2) {
        for (const item of freshUnnotified) {
          const sent = await showPwaNativeNotification(`${appName} · ${item.title}`, item.body, {
            tag: item.id,
            notifIds: [item.id],
            requireInteraction: item.priority === 'HIGH',
          });
          if (sent) {
            markTaskNotificationsNotified(currentUser.id, [item.id]);
          }
        }
      } else {
        const preview = freshUnnotified
          .slice(0, 3)
          .map((t, i) => `${i + 1}. ${t.title}`)
          .join('\n');
        const extra = freshUnnotified.length - 3;
        const allIds = freshUnnotified.map((t) => t.id);
        const sent = await showPwaNativeNotification(
          `${appName} · ${freshUnnotified.length} Today's Admin Tasks`,
          `${preview}${extra > 0 ? `\n+${extra} more in Daily Task Desk` : ''}`,
          {
            tag: `s100-digest-${getTodayISTDateKey()}`,
            notifIds: allIds,
            requireInteraction: true,
          }
        );
        if (sent) {
          markTaskNotificationsNotified(currentUser.id, allIds);
        }
      }
    }
  }

  return summary;
}
