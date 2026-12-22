
// Interface for the Android WebAppInterface
// The Android developer must implement a class with the name "Android" 
// and expose these methods using @JavascriptInterface

declare global {
    interface Window {
        Android?: {
            showToast: (message: string) => void;
            showNotification: (title: string, body: string) => void;
            vibrate: (milliseconds: number) => void;
            getDeviceId: () => string;
            shareContent: (title: string, text: string, url: string) => void;
            exitApp: () => void;
            copyToClipboard: (text: string) => void;
            startOverlayService?: (configJson: string) => void;
            stopOverlayService?: () => void;
            requestOverlayPermission?: () => void;
        }
    }
}

export const AndroidBridge = {
    // Check if running inside the Android WebView wrapper
    isAndroid: (): boolean => {
        return typeof window !== 'undefined' && !!window.Android;
    },

    startOverlayService: (configJson: string) => {
        try {
            window.Android?.startOverlayService?.(configJson);
        } catch {}
    },

    stopOverlayService: () => {
        try {
            window.Android?.stopOverlayService?.();
        } catch {}
    },

    requestOverlayPermission: () => {
        try {
            window.Android?.requestOverlayPermission?.();
        } catch {}
    },

    // Native Android Toast
    showToast: (message: string) => {
        if (window.Android?.showToast) {
            window.Android.showToast(message);
        } else {
            // Fallback for web testing
            console.log('[Android Toast]:', message);
        }
    },

    // Native Notification
    showNotification: (title: string, body: string) => {
        if (window.Android?.showNotification) {
            window.Android.showNotification(title, body);
        } else if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
            try {
                new Notification(title, { 
                    body,
                    icon: 'https://iili.io/n5CbjNp.md.png'
                });
            } catch {}
        }
    },

    // Haptic Feedback
    vibrate: (ms: number = 50) => {
        if (window.Android?.vibrate) {
            window.Android.vibrate(ms);
        } else if (typeof navigator !== 'undefined' && navigator.vibrate) {
            try {
                navigator.vibrate(ms);
            } catch {}
        }
    },

    // Native Share Sheet
    share: async (title: string, text: string, url: string) => {
        if (window.Android?.shareContent) {
            window.Android.shareContent(title, text, url);
        } else if (navigator.share) {
            try {
                await navigator.share({ title, text, url });
            } catch (err) {
                console.error('Web Share failed', err);
            }
        } else {
            // Fallback
            AndroidBridge.copyToClipboard(url);
            AndroidBridge.showToast("Link copied to clipboard");
        }
    },

    // Copy to Clipboard
    copyToClipboard: (text: string) => {
        if (window.Android?.copyToClipboard) {
            window.Android.copyToClipboard(text);
        } else {
            navigator.clipboard.writeText(text).catch(err => console.error('Clipboard error', err));
        }
    },

    // Exit App (e.g. on double back press at home)
    exitApp: () => {
        if (window.Android?.exitApp) {
            window.Android.exitApp();
        }
    }
};
