
import { User, Booking, Broadcast } from '../types';
import { MockDb } from './mockDb';
import { AndroidBridge } from './AndroidBridge';

export const NotificationService = {
  // Request permission for both Web and check Android status
  requestPermission: async () => {
    if (AndroidBridge.isAndroid()) {
      // Android permission is handled natively in MainActivity
      console.log("Running in Android App Environment");
      return true;
    }

    if (!('Notification' in window)) {
      console.log("This browser does not support desktop notification");
      return false;
    }

    if (Notification.permission === 'granted') {
      return true;
    }

    if (Notification.permission !== 'denied') {
      try {
        const permission = await Notification.requestPermission();
        return permission === 'granted';
      } catch {
        return false;
      }
    }

    return false;
  },

  // Show notification using the best available method (Android APK -> Installed PWA SW -> Desktop Web)
  sendNotification: (title: string, body: string, tag?: string) => {
    // 1. Try Android Native Interface via Bridge
    if (AndroidBridge.isAndroid()) {
      AndroidBridge.showNotification(title, body);
      return;
    }

    // 2. Installed Mobile PWA Service Worker Registration (Required on Android Chrome PWAs)
    try {
      if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
        if ('serviceWorker' in navigator) {
          navigator.serviceWorker.ready
            .then((reg) => {
              if (reg && typeof reg.showNotification === 'function') {
                return reg.showNotification(title, {
                  body,
                  icon: '/pwa-192x192.png',
                  badge: '/pwa-192x192.png',
                  tag: tag || `s100-alert-${Date.now()}`,
                  data: { url: '/?tab=DAILY_TASKS' },
                });
              }
              new Notification(title, { body, icon: '/pwa-192x192.png', tag });
            })
            .catch(() => {
              try {
                new Notification(title, { body, icon: '/pwa-192x192.png', tag });
              } catch {}
            });
          return;
        }
        new Notification(title, {
          body: body,
          icon: '/pwa-192x192.png',
          tag,
        });
      }
    } catch {
      // Fallback for sandboxed or restricted contexts
    }
  },

  // Check for new broadcasts and notify
  checkBroadcastsAndNotify: (broadcasts: Broadcast[], userRole: string) => {
    if (!broadcasts || broadcasts.length === 0) return;

    const seenIdsRaw = localStorage.getItem('SUPER100_SEEN_BROADCASTS');
    
    // If this is the first time the app is run, mark all current broadcasts as seen
    if (seenIdsRaw === null) {
      try {
        const allIds = broadcasts.map(b => b.id).slice(-50);
        localStorage.setItem('SUPER100_SEEN_BROADCASTS', JSON.stringify(allIds));
      } catch {}
      return;
    }

    let seenIds: string[] = [];
    try {
      seenIds = JSON.parse(seenIdsRaw);
      if (!Array.isArray(seenIds)) seenIds = [];
    } catch {
      seenIds = [];
    }
    const newBroadcasts = broadcasts.filter(b => {
      // Check if it's a new broadcast for this user
      const isNew = !seenIds.includes(b.id);
      
      // Handle targetRoles which could be a string or array
      const roles = b.targetRoles;
      const isForMe = Array.isArray(roles) 
        ? roles.includes(userRole as any) 
        : roles === userRole;
      return isNew && isForMe;
    });

    if (newBroadcasts.length > 0) {
      newBroadcasts.forEach(b => {
        const emoji = b.type === 'ALERT' ? '🚨' : b.type === 'OFFER' ? '🎁' : b.type === 'UPDATE' ? '🔄' : '📢';
        NotificationService.sendNotification(
          `${emoji} ${b.title}`,
          b.message
        );
        seenIds.push(b.id);
      });
      // Keep only last 50 seen IDs to prevent localStorage bloat
      try {
        const updatedSeen = seenIds.slice(-50);
        localStorage.setItem('SUPER100_SEEN_BROADCASTS', JSON.stringify(updatedSeen));
      } catch {}
    }
  },

  // Check for expiry and notify
  checkExpiryAndNotify: (user: User, bookings: Booking[]) => {
    if (!user || !bookings) return;

    const now = new Date(MockDb.getISTDate());
    
    // Find active or recently expired booking
    const latestBooking = bookings
        .filter(b => b.userId === user.id && (b.status === 'APPROVED' || b.status === 'EXPIRED'))
        .sort((a, b) => new Date(b.endDate).getTime() - new Date(a.endDate).getTime())[0];

    if (latestBooking) {
        const endDate = new Date(latestBooking.endDate);
        const diffTime = endDate.getTime() - now.getTime();
        const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

        if (diffDays <= 0) {
            NotificationService.sendNotification(
                "⚠️ Membership Expired",
                `Hello ${user.name}, your membership expired on ${endDate.toLocaleDateString()}. Please renew immediately.`
            );
        } else if (diffDays <= 3) {
            NotificationService.sendNotification(
                "⏳ Membership Expiring Soon",
                `Hello ${user.name}, your membership expires in ${diffDays} days. Please renew to avoid interruption.`
            );
        }
    }
  }
};
