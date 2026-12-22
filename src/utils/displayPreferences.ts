import { useEffect, useState } from 'react';

export type FontStylePreset = 'MODERN' | 'DISPLAY' | 'MONO' | 'CLASSIC' | 'SYSTEM';
export type TextWeightPreset = 'NORMAL' | 'BOLD';
export type LetterSpacingPreset = 'TIGHT' | 'NORMAL' | 'WIDE';
export type UiDensityPreset = 'COMPACT' | 'BALANCED' | 'SPACIOUS';

export interface DisplayPreferences {
    fontStyle: FontStylePreset;
    textWeight: TextWeightPreset;
    letterSpacing: LetterSpacingPreset;
    autoDpi: boolean; // Automatically scales root DPI based on viewport width & device pixel ratio
    dpiScale: number; // Manual fallback 80 to 125 (%)
    customMaxWidthPx: number | null; // null = follow screenDpWidth / FULL, otherwise explicit px (360-1600)
    density: UiDensityPreset;
    reduceMotion: boolean;
    highContrast: boolean;
    performanceView: boolean;
}

export const DISPLAY_PREFS_STORAGE_KEY = 's100_display_preferences_v1';
export const PERFORMANCE_VIEW_EVENT = 's100_performance_view_changed';
export const DISPLAY_PREFS_CHANGED_EVENT = 's100_display_prefs_changed';

export const DEFAULT_DISPLAY_PREFERENCES: DisplayPreferences = {
    fontStyle: 'MODERN',
    textWeight: 'NORMAL',
    letterSpacing: 'NORMAL',
    autoDpi: true,
    dpiScale: 100,
    customMaxWidthPx: null,
    density: 'BALANCED',
    reduceMotion: false,
    highContrast: false,
    performanceView: false
};

export const FONT_STYLE_META: Record<FontStylePreset, { label: string; sample: string; stack: string; desc: string }> = {
    MODERN: {
        label: 'Modern Sans',
        sample: 'Aa Bb 123',
        stack: "'Plus Jakarta Sans', 'Outfit', system-ui, -apple-system, sans-serif",
        desc: 'Clean geometric UI'
    },
    DISPLAY: {
        label: 'Sci-Fi Display',
        sample: 'Aa Bb 123',
        stack: "'Outfit', 'Plus Jakarta Sans', system-ui, sans-serif",
        desc: 'Futuristic HUD style'
    },
    MONO: {
        label: 'Tech Mono',
        sample: 'Aa Bb 123',
        stack: "'JetBrains Mono', ui-monospace, SFMono-Regular, monospace",
        desc: 'Precision tabular'
    },
    CLASSIC: {
        label: 'Editorial Serif',
        sample: 'Aa Bb 123',
        stack: "Georgia, 'Times New Roman', serif",
        desc: 'Classic reading feel'
    },
    SYSTEM: {
        label: 'Native Crisp',
        sample: 'Aa Bb 123',
        stack: "system-ui, -apple-system, 'Segoe UI', sans-serif",
        desc: 'Device default font'
    }
};

/**
 * Computes an ergonomic DPI root scale (%) automatically based on viewport width and DPR.
 * Keeps compact Android/iPhone screens crisp and dense without shrinking touch targets.
 */
export function computeAutoDpiScale(windowWidth?: number, devicePixelRatio?: number): number {
    const w =
        typeof windowWidth === 'number' && windowWidth > 0
            ? windowWidth
            : typeof window !== 'undefined'
              ? window.innerWidth
              : 1024;
    const dpr =
        typeof devicePixelRatio === 'number' && devicePixelRatio > 0
            ? devicePixelRatio
            : typeof window !== 'undefined' && window.devicePixelRatio
              ? window.devicePixelRatio
              : 1;

    if (w < 360) return 85;
    if (w < 395) return dpr >= 2.5 ? 90 : 92;
    if (w < 460) return 95;
    if (w < 640) return 96;
    if (w < 1024) return 98;
    if (w < 1440) return 100;
    return 102;
}

export function getEffectiveDpiScale(prefs: DisplayPreferences, windowWidth?: number): number {
    if (prefs.autoDpi) {
        return computeAutoDpiScale(windowWidth);
    }
    return Math.max(80, Math.min(125, Math.round(prefs.dpiScale || 100)));
}

export function loadDisplayPreferences(): DisplayPreferences {
    try {
        const raw = localStorage.getItem(DISPLAY_PREFS_STORAGE_KEY);
        if (!raw) return { ...DEFAULT_DISPLAY_PREFERENCES };
        const parsed = JSON.parse(raw);
        return {
            fontStyle: parsed.fontStyle && FONT_STYLE_META[parsed.fontStyle as FontStylePreset]
                ? parsed.fontStyle
                : DEFAULT_DISPLAY_PREFERENCES.fontStyle,
            textWeight: parsed.textWeight === 'BOLD' ? 'BOLD' : 'NORMAL',
            letterSpacing: parsed.letterSpacing === 'TIGHT' || parsed.letterSpacing === 'WIDE'
                ? parsed.letterSpacing
                : 'NORMAL',
            autoDpi: typeof parsed.autoDpi === 'boolean' ? parsed.autoDpi : DEFAULT_DISPLAY_PREFERENCES.autoDpi,
            dpiScale: typeof parsed.dpiScale === 'number'
                ? Math.max(80, Math.min(125, Math.round(parsed.dpiScale)))
                : 100,
            customMaxWidthPx: typeof parsed.customMaxWidthPx === 'number' && parsed.customMaxWidthPx >= 340
                ? Math.min(1600, Math.round(parsed.customMaxWidthPx))
                : null,
            density: parsed.density === 'COMPACT' || parsed.density === 'SPACIOUS'
                ? parsed.density
                : 'BALANCED',
            reduceMotion: Boolean(parsed.reduceMotion),
            highContrast: Boolean(parsed.highContrast),
            performanceView: Boolean(parsed.performanceView)
        };
    } catch {
        return { ...DEFAULT_DISPLAY_PREFERENCES };
    }
}

export function saveDisplayPreferences(prefs: DisplayPreferences): void {
    try {
        localStorage.setItem(DISPLAY_PREFS_STORAGE_KEY, JSON.stringify(prefs));
        if (typeof window !== 'undefined') {
            window.dispatchEvent(new CustomEvent(DISPLAY_PREFS_CHANGED_EVENT, { detail: prefs }));
        }
    } catch {}
}

/**
 * Applies typography, Auto/Manual DPI root scale, density, motion, contrast, and Performance View attributes
 * directly to <html> so the entire application updates instantaneously.
 */
export function applyDisplayPreferencesToDom(prefs: DisplayPreferences, windowWidth?: number): void {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;

    const effectiveDpi = getEffectiveDpiScale(prefs, windowWidth);
    // Root rem font-size scaling gives authentic DPI adjustment across Tailwind rem utilities
    root.style.fontSize = `${(effectiveDpi / 100) * 16}px`;
    root.style.setProperty('--app-font-family', FONT_STYLE_META[prefs.fontStyle]?.stack || FONT_STYLE_META.MODERN.stack);

    const perfEnabled = Boolean(prefs.performanceView);

    root.setAttribute('data-font-style', prefs.fontStyle);
    root.setAttribute('data-text-weight', prefs.textWeight);
    root.setAttribute('data-letter-spacing', prefs.letterSpacing);
    root.setAttribute('data-ui-density', prefs.density);
    root.setAttribute('data-auto-dpi', prefs.autoDpi ? 'true' : 'false');
    root.setAttribute('data-effective-dpi', String(effectiveDpi));
    root.setAttribute('data-reduce-motion', prefs.reduceMotion || perfEnabled ? 'true' : 'false');
    root.setAttribute('data-high-contrast', prefs.highContrast ? 'true' : 'false');
    root.setAttribute('data-performance-view', perfEnabled ? 'true' : 'false');
    root.classList.toggle('perf-view-active', perfEnabled);

    if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent(PERFORMANCE_VIEW_EVENT, { detail: { enabled: perfEnabled } }));
    }
}

export function isPerformanceViewActive(): boolean {
    if (typeof document === 'undefined') return false;
    return document.documentElement.getAttribute('data-performance-view') === 'true';
}

export function usePerformanceView(): boolean {
    const [enabled, setEnabled] = useState<boolean>(() => isPerformanceViewActive());

    useEffect(() => {
        setEnabled(isPerformanceViewActive());
        const onChange = (evt: Event) => {
            const custom = evt as CustomEvent<{ enabled?: boolean }>;
            if (typeof custom?.detail?.enabled === 'boolean') {
                setEnabled(custom.detail.enabled);
            } else {
                setEnabled(isPerformanceViewActive());
            }
        };
        window.addEventListener(PERFORMANCE_VIEW_EVENT, onChange);
        return () => window.removeEventListener(PERFORMANCE_VIEW_EVENT, onChange);
    }, []);

    return enabled;
}

export function getEffectiveSimulatedDp(dpiScale: number, windowWidth: number): number {
    const safeScale = Math.max(80, Math.min(125, dpiScale || 100)) / 100;
    return Math.round(windowWidth / safeScale);
}
