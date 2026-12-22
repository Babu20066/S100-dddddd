import React, { ComponentType } from 'react';

/**
 * Instant 0ms Synchronous TSX Component Vault + Resilient Lazy Loader
 * - Saves resolved .tsx components directly in memory so that once preloaded/installed,
 *   rendering any dashboard, modal, or view is 100% synchronous (0ms) and NEVER triggers
 *   a <Suspense> loading skeleton or delay.
 * - Registers every lazy factory so all .tsx modules can be warmed & saved immediately on app install/boot.
 */

type WarmFn = () => Promise<any>;
const REGISTERED_LAZY_WARMERS = new Set<WarmFn>();

export function warmAllLazyComponents(): Promise<any[]> {
  const promises: Promise<any>[] = [];
  REGISTERED_LAZY_WARMERS.forEach((warm) => {
    try {
      promises.push(warm().catch(() => null));
    } catch {}
  });
  return Promise.all(promises);
}

function extractComponentFromModule<T extends ComponentType<any>>(moduleExports: any): T {
  if (moduleExports && moduleExports.default) {
    return moduleExports.default as T;
  }
  if (moduleExports && typeof moduleExports === 'function') {
    return moduleExports as T;
  }
  if (moduleExports && typeof moduleExports === 'object') {
    const keys = Object.keys(moduleExports);
    for (const k of keys) {
      if (typeof moduleExports[k] === 'function') {
        return moduleExports[k] as T;
      }
    }
  }
  throw new Error('Module has no default or component export');
}

export function lazyWithRetry<T extends ComponentType<any>>(
  componentImport: () => Promise<{ default: T } | any>,
  maxRetries = 3,
  delayMs = 250
): ComponentType<React.ComponentProps<T>> {
  let resolvedComponent: T | null = null;
  let inFlightPromise: Promise<{ default: T }> | null = null;

  const loadAndSave = async (): Promise<{ default: T }> => {
    if (resolvedComponent) {
      return { default: resolvedComponent };
    }
    if (inFlightPromise) {
      return inFlightPromise;
    }

    inFlightPromise = (async () => {
      let lastError: any = null;
      for (let attempt = 0; attempt <= maxRetries; attempt++) {
        try {
          const rawModule = await componentImport();
          const comp = extractComponentFromModule<T>(rawModule);
          resolvedComponent = comp;
          return { default: comp };
        } catch (err: any) {
          lastError = err;
          console.warn(`[TSXVault] Attempt ${attempt + 1}/${maxRetries + 1} failed:`, err?.message || err);
          if (attempt < maxRetries) {
            await new Promise((resolve) => setTimeout(resolve, delayMs * Math.pow(1.4, attempt)));
          }
        }
      }
      inFlightPromise = null;
      throw lastError;
    })();

    return inFlightPromise;
  };

  // Register this .tsx loader so background idle preloader / install saver can warm it on demand
  REGISTERED_LAZY_WARMERS.add(loadAndSave);

  const LazyFallback = React.lazy(loadAndSave);

  // Synchronous 0ms Wrapper: bypasses React.lazy & Suspense completely once resolved in RAM!
  const InstantSavedComponent: React.FC<any> = (props) => {
    if (resolvedComponent) {
      const Comp = resolvedComponent as any;
      return React.createElement(Comp, props);
    }
    return React.createElement(LazyFallback, props);
  };

  return InstantSavedComponent as unknown as ComponentType<React.ComponentProps<T>>;
}
