import React, { useEffect, useRef } from 'react';
import { AndroidBridge } from '../../services/AndroidBridge';

export interface BackHandlerItem {
  id: string;
  handler: () => boolean | void;
  priority: number;
  timestamp: number;
}

type ToastCallback = (message: string) => void;

class NavigationManagerService {
  private handlers: BackHandlerItem[] = [];
  private tabBackHandler: (() => boolean) | null = null;
  private lastBackPressTime: number = 0;
  private lastHandledAt: number = 0;
  private toastListeners: Set<ToastCallback> = new Set();
  private initialized: boolean = false;

  constructor() {
    this.init();
  }

  public init() {
    if (this.initialized || typeof window === 'undefined') return;
    this.initialized = true;

    // Seed a 2-slot history guard buffer so rapid / double mobile Back presses stay inside the app
    this.ensureGuardBuffer(2);

    // Capture browser / Android hardware back navigation
    window.addEventListener('popstate', this.onPopState);

    // Capture Escape key for desktop back navigation
    window.addEventListener('keydown', this.onKeyDown);

    // Global hook for Android Webview direct interface
    (window as any).handleAndroidBack = () => {
      return this.handleBack();
    };
  }

  public destroy() {
    if (typeof window === 'undefined') return;
    window.removeEventListener('popstate', this.onPopState);
    window.removeEventListener('keydown', this.onKeyDown);
    delete (window as any).handleAndroidBack;
    this.initialized = false;
  }

  public subscribeToast(callback: ToastCallback): () => void {
    this.toastListeners.add(callback);
    return () => this.toastListeners.delete(callback);
  }

  private notifyToast(message: string) {
    if (AndroidBridge.isAndroid()) {
      AndroidBridge.showToast(message);
    }
    this.toastListeners.forEach(cb => cb(message));
  }

  public setTabBackHandler(handler: (() => boolean) | null) {
    this.tabBackHandler = handler;
  }

  public ensureGuardBuffer(count: number = 1) {
    if (typeof window === 'undefined') return;
    try {
      for (let i = 0; i < count; i++) {
        window.history.pushState(
          { app: 'super100', guard: true, slot: i + 1, ts: Date.now() },
          ''
        );
      }
    } catch (e) {
      // Ignore restricted sandboxed history environments
    }
  }

  /**
   * Register a modal / drawer / sub-view back handler.
   * Priority: higher numbers are executed first (default = 10).
   * Returns an unregister cleanup function.
   */
  public registerHandler(id: string, handler: () => boolean | void, priority: number = 10): () => void {
    this.handlers = this.handlers.filter(h => h.id !== id);

    this.handlers.push({
      id,
      handler,
      priority,
      timestamp: Date.now()
    });

    // Sort descending by priority, then by timestamp (LIFO)
    this.handlers.sort((a, b) => {
      if (b.priority !== a.priority) return b.priority - a.priority;
      return b.timestamp - a.timestamp;
    });

    // Keep history buffer primed so mobile back closes modal instead of app
    this.primeHistory();

    return () => this.unregisterHandler(id);
  }

  public unregisterHandler(id: string) {
    this.handlers = this.handlers.filter(h => h.id !== id);
  }

  public getActiveHandlersCount(): number {
    return this.handlers.length;
  }

  /**
   * Universal Back Action handler.
   * Priority order:
   * 1. Topmost modal / dialog / drawer / multi-step form stage.
   * 2. Previous screen in tab history or return to Home Dashboard.
   * 3. Strictly on Home Dashboard (no open overlays/steps): 1st Back warns, 2nd Back within 2.4s exits.
   */
  public handleBack(): boolean {
    const now = Date.now();
    // Deduplicate simultaneous popstate + hardware Android bridge fires (< 120ms)
    if (now - this.lastHandledAt < 120) {
      return true;
    }
    this.lastHandledAt = now;

    // 1. Try modal / dialog / drawer / step back handlers
    if (this.handlers.length > 0) {
      const top = this.handlers.shift();
      if (top) {
        this.lastBackPressTime = 0;
        try {
          const result = top.handler();
          // If handler explicitly returned false, treat as not consumed and fall through
          if (result !== false) {
            this.primeHistory();
            return true;
          }
        } catch (err) {
          console.error(`Back handler error in ${top.id}:`, err);
          this.primeHistory();
          return true;
        }
      }
    }

    // 2. Try Tab / View Navigation stack (sub-page -> prev tab -> DASHBOARD)
    if (this.tabBackHandler) {
      try {
        const tabPopped = this.tabBackHandler();
        if (tabPopped) {
          // Reset exit timer whenever stepping back between pages so rapid back to Home never exits!
          this.lastBackPressTime = 0;
          this.primeHistory();
          return true;
        }
      } catch (err) {
        console.error('Tab back handler error:', err);
      }
    }

    // 3. Strictly at Home Screen (zero modals, zero sub-steps, no tab history) -> 2-press exit guard
    if (this.lastBackPressTime > 0 && now - this.lastBackPressTime < 2400) {
      this.lastBackPressTime = 0;
      if (AndroidBridge.isAndroid()) {
        AndroidBridge.exitApp();
        return false;
      }
      this.notifyToast("Home पर सुरक्षित हैं • Exit app via browser tab");
      this.primeHistory();
      return true;
    } else {
      this.lastBackPressTime = now;
      this.notifyToast("ऐप बंद करने के लिए फिर से Back दबाएं (Press BACK again to exit)");
      this.primeHistory();
      return true;
    }
  }

  public primeHistory() {
    try {
      window.history.pushState({ app: 'super100', guard: true, timestamp: Date.now() }, '');
    } catch (e) {}
  }

  /**
   * Completely reset all accumulated back-navigation history and close any open
   * modal/drawer back handlers (triggered by double-tapping Home in Bottom Menu).
   */
  public resetAllBackHistory(toastMessage?: string) {
    // Drain and invoke any open modal/drawer handlers so overlays cleanly dismiss
    const pendingHandlers = [...this.handlers];
    this.handlers = [];
    for (const item of pendingHandlers) {
      try {
        item.handler();
      } catch (err) {
        console.warn(`Failed to dismiss handler ${item.id} during home reset:`, err);
      }
    }

    this.lastBackPressTime = 0;
    this.lastHandledAt = Date.now();

    if (typeof window !== 'undefined') {
      try {
        window.history.replaceState({ app: 'super100', root: true, resetAt: Date.now() }, '');
      } catch (e) {}
      this.ensureGuardBuffer(2);
    }

    if (toastMessage) {
      this.notifyToast(toastMessage);
    }
  }

  private onPopState = (_e: PopStateEvent) => {
    this.handleBack();
  };

  private onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      const activeEl = document.activeElement;
      if (activeEl && (activeEl.tagName === 'INPUT' || activeEl.tagName === 'TEXTAREA')) {
        (activeEl as HTMLElement).blur();
        return;
      }
      this.handleBack();
    }
  };
}

export const NavigationManager = new NavigationManagerService();

/**
 * Custom React Hook to automatically register and unregister a back handler
 * when a modal, popup, drawer, or sub-view is open.
 */
export function useBackHandler(
  isOpen: boolean,
  onBack: () => void | boolean,
  priority: number = 10,
  idPrefix: string = 'modal'
) {
  const onBackRef = useRef(onBack);
  onBackRef.current = onBack;

  useEffect(() => {
    if (!isOpen) return;

    const id = `${idPrefix}_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const unregister = NavigationManager.registerHandler(
      id,
      () => onBackRef.current(),
      priority
    );

    return () => {
      unregister();
    };
  }, [isOpen, priority, idPrefix]);
}
