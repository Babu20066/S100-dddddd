// src/utils/keyboardAutoAdjust.ts
// Lightweight app-wide mobile keyboard auto-adjust engine:
// Keeps ONLY the currently focused input cleanly above the on-screen keyboard
// across all forms, modals, and screens without squashing or shifting layouts.

export const KEYBOARD_STATE_EVENT = 's100-keyboard-state-changed';

const NON_TEXT_INPUT_TYPES = new Set([
  'checkbox',
  'radio',
  'button',
  'submit',
  'reset',
  'range',
  'file',
  'color',
  'hidden',
  'image'
]);

const SAFE_BOTTOM_MARGIN_PX = 26;
const SAFE_TOP_MARGIN_PX = 16;
const KEYBOARD_MIN_HEIGHT_PX = 110;

function isEditableElement(el: Element | null): el is HTMLElement {
  if (!el || !(el instanceof HTMLElement)) return false;
  if ((el as HTMLInputElement).disabled || (el as HTMLInputElement).readOnly) return false;

  const tag = el.tagName.toLowerCase();
  if (tag === 'textarea' || tag === 'select') return true;
  if (tag === 'input') {
    const type = ((el as HTMLInputElement).type || 'text').toLowerCase();
    return !NON_TEXT_INPUT_TYPES.has(type);
  }
  return el.isContentEditable;
}

function isScrollableContainer(el: HTMLElement): boolean {
  if (el.dataset.keyboardScrollContainer === 'true') return true;
  const style = window.getComputedStyle(el);
  const overflowY = style.overflowY;
  if (overflowY !== 'auto' && overflowY !== 'scroll' && overflowY !== 'overlay') {
    return false;
  }
  return el.scrollHeight > el.clientHeight + 2;
}

function findNearestScrollContainer(el: HTMLElement): HTMLElement {
  let curr: HTMLElement | null = el.parentElement;
  while (curr && curr !== document.body && curr !== document.documentElement) {
    if (isScrollableContainer(curr)) {
      return curr;
    }
    curr = curr.parentElement;
  }
  return (document.scrollingElement as HTMLElement) || document.documentElement;
}

export function initGlobalKeyboardAutoAdjust(): () => void {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return () => {};
  }

  let baselineWidth = window.innerWidth;
  let baselineHeight = window.innerHeight;
  let activeEl: HTMLElement | null = null;
  let paddedContainer: HTMLElement | null = null;
  let originalPaddingBottom: string = '';
  let blurTimer: number | null = null;
  let adjustTimers: number[] = [];

  const clearAdjustTimers = () => {
    adjustTimers.forEach((id) => window.clearTimeout(id));
    adjustTimers = [];
  };

  const restoreContainerPadding = () => {
    if (paddedContainer) {
      paddedContainer.style.paddingBottom = originalPaddingBottom;
      paddedContainer = null;
      originalPaddingBottom = '';
    }
  };

  const getViewportMetrics = () => {
    const vv = window.visualViewport;
    const winW = window.innerWidth;
    const winH = window.innerHeight;

    // Reset baseline on orientation / major width change
    if (Math.abs(winW - baselineWidth) > 80) {
      baselineWidth = winW;
      baselineHeight = winH;
    } else if (winH > baselineHeight) {
      baselineHeight = winH;
    }

    const visibleHeight = vv ? vv.height : winH;
    const visibleTop = vv ? vv.offsetTop : 0;
    const visibleBottom = visibleTop + visibleHeight;

    // Supports both resizes-visual (iOS/Chrome) and resizes-content (Android WebView)
    const kbFromInner = Math.max(0, winH - visibleHeight - visibleTop);
    const kbFromBaseline = Math.max(0, baselineHeight - visibleHeight);
    const keyboardHeight = Math.round(Math.max(kbFromInner, kbFromBaseline));
    const isMobileViewport = winW < 1024;
    const isKeyboardOpen = isMobileViewport && keyboardHeight >= KEYBOARD_MIN_HEIGHT_PX;

    return {
      winW,
      winH,
      visibleHeight,
      visibleTop,
      visibleBottom,
      keyboardHeight,
      isMobileViewport,
      isKeyboardOpen
    };
  };

  const syncRootKeyboardState = (isKeyboardOpen: boolean, keyboardHeight: number) => {
    const root = document.documentElement;
    const prev = root.dataset.keyboardOpen === 'true';
    root.dataset.keyboardOpen = isKeyboardOpen ? 'true' : 'false';
    root.style.setProperty('--s100-keyboard-inset', isKeyboardOpen ? `${keyboardHeight}px` : '0px');
    if (prev !== isKeyboardOpen) {
      window.dispatchEvent(
        new CustomEvent(KEYBOARD_STATE_EVENT, {
          detail: { isKeyboardOpen, keyboardHeight }
        })
      );
    }
  };

  const adjustFocusedFieldIntoView = (target: HTMLElement | null) => {
    const metrics = getViewportMetrics();
    const isFocusedEditable = Boolean(target && document.activeElement === target && isEditableElement(target));

    syncRootKeyboardState(metrics.isKeyboardOpen && isFocusedEditable, metrics.keyboardHeight);

    if (!isFocusedEditable || !target || !metrics.isMobileViewport) {
      if (!metrics.isKeyboardOpen) {
        restoreContainerPadding();
      }
      return;
    }

    const container = findNearestScrollContainer(target);
    const isPageScroller =
      container === document.documentElement || container === document.body;

    // Apply temporary bottom scroll room ONLY while keyboard is open so lower fields can scroll above it
    if (metrics.isKeyboardOpen) {
      if (paddedContainer !== container) {
        restoreContainerPadding();
        paddedContainer = container;
        originalPaddingBottom = container.style.paddingBottom;
      }
      const neededBuffer = Math.min(420, metrics.keyboardHeight + 48);
      const computedPad = parseFloat(window.getComputedStyle(container).paddingBottom || '0') || 0;
      if (computedPad < neededBuffer) {
        container.style.paddingBottom = `${neededBuffer}px`;
      }
    } else {
      restoreContainerPadding();
    }

    // Measure active input position and scroll ONLY as much as needed to clear the keyboard
    const rect = target.getBoundingClientRect();
    const containerRect = isPageScroller
      ? { top: metrics.visibleTop, bottom: metrics.visibleBottom }
      : container.getBoundingClientRect();

    // Effective visible window is the intersection of the viewport above keyboard & scroll container
    const effectiveBottom = Math.min(metrics.visibleBottom, containerRect.bottom) - SAFE_BOTTOM_MARGIN_PX;
    const effectiveTop = Math.max(metrics.visibleTop, containerRect.top) + SAFE_TOP_MARGIN_PX;

    if (rect.bottom > effectiveBottom) {
      const neededUp = rect.bottom - effectiveBottom;
      const maxSafeUp = Math.max(0, rect.top - effectiveTop);
      const scrollDelta = Math.min(neededUp, maxSafeUp);

      if (scrollDelta > 4) {
        if (isPageScroller) {
          window.scrollBy({ top: scrollDelta, behavior: 'smooth' });
        } else {
          container.scrollBy({ top: scrollDelta, behavior: 'smooth' });
        }
      }
    } else if (rect.top < effectiveTop) {
      const scrollDelta = rect.top - effectiveTop;
      if (Math.abs(scrollDelta) > 4) {
        if (isPageScroller) {
          window.scrollBy({ top: scrollDelta, behavior: 'smooth' });
        } else {
          container.scrollBy({ top: scrollDelta, behavior: 'smooth' });
        }
      }
    }
  };

  const scheduleAdjust = (target: HTMLElement | null) => {
    clearAdjustTimers();
    requestAnimationFrame(() => adjustFocusedFieldIntoView(target));
    // Follow-up passes catch Android/iOS keyboard animation settling
    adjustTimers.push(window.setTimeout(() => adjustFocusedFieldIntoView(target), 120));
    adjustTimers.push(window.setTimeout(() => adjustFocusedFieldIntoView(target), 300));
  };

  const handleFocusIn = (e: FocusEvent) => {
    const target = e.target as Element | null;
    if (blurTimer !== null) {
      window.clearTimeout(blurTimer);
      blurTimer = null;
    }
    if (isEditableElement(target)) {
      activeEl = target;
      scheduleAdjust(activeEl);
    }
  };

  const handleFocusOut = () => {
    if (blurTimer !== null) window.clearTimeout(blurTimer);
    blurTimer = window.setTimeout(() => {
      const current = document.activeElement;
      if (!isEditableElement(current)) {
        activeEl = null;
        clearAdjustTimers();
        restoreContainerPadding();
        syncRootKeyboardState(false, 0);
      }
    }, 160);
  };

  const handleViewportChange = () => {
    const metrics = getViewportMetrics();
    const current = document.activeElement;
    if (isEditableElement(current)) {
      activeEl = current;
      adjustFocusedFieldIntoView(activeEl);
    } else if (!metrics.isKeyboardOpen) {
      activeEl = null;
      restoreContainerPadding();
      syncRootKeyboardState(false, 0);
    }
  };

  document.addEventListener('focusin', handleFocusIn, true);
  document.addEventListener('focusout', handleFocusOut, true);
  window.addEventListener('resize', handleViewportChange, { passive: true });
  window.visualViewport?.addEventListener('resize', handleViewportChange);
  window.visualViewport?.addEventListener('scroll', handleViewportChange);

  return () => {
    clearAdjustTimers();
    if (blurTimer !== null) window.clearTimeout(blurTimer);
    restoreContainerPadding();
    syncRootKeyboardState(false, 0);
    document.removeEventListener('focusin', handleFocusIn, true);
    document.removeEventListener('focusout', handleFocusOut, true);
    window.removeEventListener('resize', handleViewportChange);
    window.visualViewport?.removeEventListener('resize', handleViewportChange);
    window.visualViewport?.removeEventListener('scroll', handleViewportChange);
  };
}
