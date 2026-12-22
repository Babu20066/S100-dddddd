import React, { memo, useMemo, useCallback, useState, useEffect } from 'react';
import {
  SlidersHorizontal, X, UserRound, UploadCloud,
  Maximize2, Database, Share2, LogOut, Sliders, Loader2, Sparkles,
  Palette, ShieldCheck, Activity, Smartphone, Eye, Type, Monitor,
  Minus, Plus, RotateCcw, Gauge, Cloud, LayoutGrid, Zap, Printer
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { Role, User } from '../../types';
import { AppTheme } from '../../UI';
import { AutoPaddingMode } from '../utils/optimizedLayoutHelper';
import {
  DisplayPreferences,
  DEFAULT_DISPLAY_PREFERENCES,
  FONT_STYLE_META,
  FontStylePreset,
  TextWeightPreset,
  LetterSpacingPreset,
  UiDensityPreset,
  getEffectiveSimulatedDp,
  getEffectiveDpiScale
} from '../utils/displayPreferences';
import {
  BottomNavConfig,
  BOTTOM_NAV_CHANGED_EVENT,
  loadBottomNavConfig,
  saveBottomNavConfig
} from '../utils/bottomNavConfig';

interface MiniSettingsMenuProps {
  isOpen: boolean;
  onClose: () => void;
  theme: AppTheme;
  isDark: boolean;
  user: User | null;
  syncQueuePendingCount: number;
  isFullscreen: boolean;
  isQuickDefragging: boolean;
  screenDpWidth: 'FULL' | '400' | '500' | '600';
  onScreenDpWidthChange: (dp: 'FULL' | '400' | '500' | '600') => void;
  is20_9Mode: boolean;
  onToggle20_9Mode: () => void;
  isOptimizedView: boolean;
  onToggleOptimizedView: () => void;
  autoPaddingMode?: AutoPaddingMode;
  onAutoPaddingModeChange?: (mode: AutoPaddingMode) => void;
  displayPrefs: DisplayPreferences;
  onUpdateDisplayPrefs: (patch: Partial<DisplayPreferences>) => void;
  onResetDisplayPrefs: () => void;
  windowWidth: number;
  onCycleTheme: (theme: AppTheme) => void;
  onToggleFullscreen: () => void;
  onQuickDefragment: () => void;
  onSelectTab: (tab: string) => void;
  onOpenMenuCustomizer: () => void;
  onShare: () => void;
  onLogout: () => void;
  onReplayIntro?: () => void;
}

type SettingsTab = 'DISPLAY' | 'TEXT_THEME' | 'HUBS' | 'SYSTEM';

interface ThemeOption {
  id: AppTheme;
  label: string;
  swatch: string;
}

const THEME_OPTIONS: ThemeOption[] = [
  { id: 'ROYAL', label: 'Royal Gold', swatch: '#D4AF37' },
  { id: 'LUXURY', label: 'Luxury Amber', swatch: '#F59E0B' },
  { id: 'DARK', label: 'Cyber Dark', swatch: '#22D3EE' },
  { id: 'LIGHT', label: 'Crisp Light', swatch: '#4F46E5' },
  { id: 'STANDARD', label: 'Classic Slate', swatch: '#0D9488' }
];

const DPI_PRESETS = [
  { value: 85, label: 'Compact', sub: '85%' },
  { value: 95, label: 'Snug', sub: '95%' },
  { value: 100, label: 'Default', sub: '100%' },
  { value: 110, label: 'Large', sub: '110%' },
  { value: 120, label: 'XL', sub: '120%' }
];

const WIDTH_PRESETS: Array<{ id: string; label: string; dpMode: 'FULL' | '400' | '500' | '600'; customPx: number | null }> = [
  { id: 'FULL', label: 'Full', dpMode: 'FULL', customPx: null },
  { id: '400', label: '400dp', dpMode: '400', customPx: null },
  { id: '500', label: '500dp', dpMode: '500', customPx: null },
  { id: '600', label: '600dp', dpMode: '600', customPx: null },
  { id: '960', label: '960px', dpMode: 'FULL', customPx: 960 },
  { id: '1200', label: '1200px', dpMode: 'FULL', customPx: 1200 }
];

export const MiniSettingsMenu: React.FC<MiniSettingsMenuProps> = memo(({
  isOpen,
  onClose,
  theme,
  isDark,
  user,
  syncQueuePendingCount,
  isFullscreen,
  isQuickDefragging,
  screenDpWidth,
  onScreenDpWidthChange,
  is20_9Mode,
  onToggle20_9Mode,
  isOptimizedView,
  onToggleOptimizedView,
  autoPaddingMode = 'AUTO',
  onAutoPaddingModeChange,
  displayPrefs,
  onUpdateDisplayPrefs,
  onResetDisplayPrefs,
  windowWidth,
  onCycleTheme,
  onToggleFullscreen,
  onQuickDefragment,
  onSelectTab,
  onOpenMenuCustomizer,
  onShare,
  onLogout,
  onReplayIntro
}) => {
  const [activeTab, setActiveTab] = useState<SettingsTab>('DISPLAY');
  const [bottomNavCfg, setBottomNavCfg] = useState<BottomNavConfig>(() => loadBottomNavConfig(user?.role));

  useEffect(() => {
    setBottomNavCfg(loadBottomNavConfig(user?.role));
    const onNavChanged = () => setBottomNavCfg(loadBottomNavConfig(user?.role));
    window.addEventListener(BOTTOM_NAV_CHANGED_EVENT, onNavChanged);
    return () => window.removeEventListener(BOTTOM_NAV_CHANGED_EVENT, onNavChanged);
  }, [user?.role]);

  const handleToggleBottomNav = useCallback(() => {
    setBottomNavCfg((prev) => {
      const next = { ...prev, enabled: !prev.enabled };
      saveBottomNavConfig(next);
      return next;
    });
  }, []);

  const isStaff = useMemo(() => {
    return Boolean(user && (user.role === Role.ADMIN || user.role === Role.OWNER || user.role === Role.MASTER));
  }, [user]);

  const effectiveDpiScale = useMemo(
    () => getEffectiveDpiScale(displayPrefs, windowWidth),
    [displayPrefs, windowWidth]
  );

  const effectiveDp = useMemo(
    () => getEffectiveSimulatedDp(effectiveDpiScale, windowWidth),
    [effectiveDpiScale, windowWidth]
  );

  const activeWidthLabel = useMemo(() => {
    if (is20_9Mode) return '440px (20:9)';
    if (displayPrefs.customMaxWidthPx) return `${displayPrefs.customMaxWidthPx}px`;
    if (screenDpWidth !== 'FULL') return `${screenDpWidth}dp`;
    return 'Full Fluid';
  }, [is20_9Mode, displayPrefs.customMaxWidthPx, screenDpWidth]);

  const sliderWidthValue = useMemo(() => {
    if (displayPrefs.customMaxWidthPx) return displayPrefs.customMaxWidthPx;
    if (screenDpWidth !== 'FULL') return parseInt(screenDpWidth, 10);
    return 1440;
  }, [displayPrefs.customMaxWidthPx, screenDpWidth]);

  const isCustomModified = useMemo(() => {
    return (
      displayPrefs.fontStyle !== DEFAULT_DISPLAY_PREFERENCES.fontStyle ||
      displayPrefs.textWeight !== DEFAULT_DISPLAY_PREFERENCES.textWeight ||
      displayPrefs.letterSpacing !== DEFAULT_DISPLAY_PREFERENCES.letterSpacing ||
      displayPrefs.dpiScale !== DEFAULT_DISPLAY_PREFERENCES.dpiScale ||
      displayPrefs.customMaxWidthPx !== null ||
      displayPrefs.density !== DEFAULT_DISPLAY_PREFERENCES.density ||
      displayPrefs.reduceMotion !== false ||
      displayPrefs.highContrast !== false ||
      Boolean(displayPrefs.performanceView) !== false ||
      screenDpWidth !== 'FULL'
    );
  }, [displayPrefs, screenDpWidth]);

  const handleSelectProfile = useCallback(() => {
    onSelectTab('MY_PROFILE');
    onClose();
  }, [onSelectTab, onClose]);

  const handleSelectPerformance = useCallback(() => {
    onSelectTab('APP_PERFORMANCE');
    onClose();
  }, [onSelectTab, onClose]);

  const handleSelectBackupSync = useCallback(() => {
    onSelectTab('BACKUP_SYNC_HUB');
    onClose();
  }, [onSelectTab, onClose]);

  const handleSelectOnlineSync = useCallback(() => {
    onSelectTab('ONLINE_SYNC_DASHBOARD');
    onClose();
  }, [onSelectTab, onClose]);

  const handleSelectCustomizationHub = useCallback(() => {
    onSelectTab('CUSTOMIZATION_HUB');
    onClose();
  }, [onSelectTab, onClose]);

  const handleOpenMenuCustomizer = useCallback(() => {
    onOpenMenuCustomizer();
    onClose();
  }, [onOpenMenuCustomizer, onClose]);

  const handleResetAll = useCallback(() => {
    onResetDisplayPrefs();
    if (screenDpWidth !== 'FULL') {
      onScreenDpWidthChange('FULL');
    }
  }, [onResetDisplayPrefs, screenDpWidth, onScreenDpWidthChange]);

  const handleStepDpi = useCallback((delta: number) => {
    const next = Math.max(80, Math.min(125, effectiveDpiScale + delta));
    onUpdateDisplayPrefs({ autoDpi: false, dpiScale: next });
  }, [effectiveDpiScale, onUpdateDisplayPrefs]);

  const handleWidthPresetClick = useCallback((preset: typeof WIDTH_PRESETS[number]) => {
    if (is20_9Mode) onToggle20_9Mode();
    onScreenDpWidthChange(preset.dpMode);
    onUpdateDisplayPrefs({ customMaxWidthPx: preset.customPx });
  }, [is20_9Mode, onToggle20_9Mode, onScreenDpWidthChange, onUpdateDisplayPrefs]);

  const panelThemeClass = useMemo(() => {
    if (theme === 'ROYAL') {
      return 'bg-[#04102b]/98 border border-[#D4AF37]/50 text-slate-100 shadow-[0_20px_60px_rgba(0,0,0,0.85)]';
    }
    if (theme === 'LUXURY') {
      return 'bg-[#120e0a]/98 border border-amber-500/45 text-amber-50 shadow-[0_20px_60px_rgba(0,0,0,0.9)]';
    }
    if (isDark) {
      return 'bg-[#070e1d]/98 border border-cyan-500/35 text-slate-100 shadow-[0_20px_60px_rgba(0,0,0,0.9)]';
    }
    return 'bg-white/98 border border-slate-200 text-slate-900 shadow-[0_20px_50px_rgba(15,23,42,0.18)]';
  }, [theme, isDark]);

  const subSurface = isDark
    ? 'bg-white/[0.04] border-white/10'
    : 'bg-slate-50 border-slate-200/90';

  const mutedText = isDark ? 'text-slate-400' : 'text-slate-500';

  const activeChip = theme === 'ROYAL'
    ? 'bg-[#D4AF37] text-slate-950 border-[#D4AF37] font-bold'
    : theme === 'LUXURY'
      ? 'bg-amber-400 text-slate-950 border-amber-400 font-bold'
      : isDark
        ? 'bg-cyan-400 text-slate-950 border-cyan-400 font-bold'
        : 'bg-teal-600 text-white border-teal-600 font-bold';

  const inactiveChip = isDark
    ? 'bg-white/5 hover:bg-white/10 border-white/10 text-slate-300'
    : 'bg-white hover:bg-slate-100 border-slate-200 text-slate-700';

  const tabs: Array<{ id: SettingsTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'DISPLAY', label: 'Display', icon: Monitor },
    { id: 'TEXT_THEME', label: 'Text & Look', icon: Type },
    { id: 'HUBS', label: 'Hubs', icon: LayoutGrid },
    { id: 'SYSTEM', label: 'System', icon: Sliders }
  ];

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-40 bg-slate-950/55 backdrop-blur-md transform-gpu"
            onClick={onClose}
          />

          <motion.div
            initial={{ opacity: 0, y: 12, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.96 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className={`fixed sm:absolute right-2 sm:right-0 top-14 sm:top-auto sm:mt-2.5 w-[calc(100vw-16px)] max-w-[400px] sm:w-[420px] max-h-[84dvh] flex flex-col overflow-hidden z-50 rounded-3xl transform-gpu ${panelThemeClass}`}
          >
            {/* Top Luminous Accent Hairline */}
            <div className={`h-[2px] w-full shrink-0 ${
              theme === 'ROYAL'
                ? 'bg-gradient-to-r from-transparent via-[#D4AF37] to-transparent'
                : theme === 'LUXURY'
                  ? 'bg-gradient-to-r from-transparent via-amber-400 to-transparent'
                  : 'bg-gradient-to-r from-transparent via-cyan-400 to-transparent'
            }`} />

            {/* Header Bar */}
            <div className={`px-4 pt-3.5 pb-3 border-b shrink-0 ${isDark ? 'border-white/10' : 'border-slate-200'}`}>
              <div className="flex items-center justify-between gap-2 mb-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 shadow-sm ${
                    theme === 'ROYAL' ? 'bg-[#D4AF37] text-slate-950' :
                    theme === 'LUXURY' ? 'bg-amber-400 text-slate-950' :
                    isDark ? 'bg-cyan-400 text-slate-950' : 'bg-teal-600 text-white'
                  }`}>
                    <SlidersHorizontal className="w-4 h-4 stroke-[2.5]" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="font-display text-sm font-bold tracking-tight truncate">
                        Advanced Settings
                      </span>
                      <span className={`text-[11px] font-mono ${mutedText} shrink-0`}>
                        · {user?.role || 'USER'}
                      </span>
                    </div>
                    <span className={`text-[11px] block truncate ${mutedText}`}>
                      {user?.name || 'Workspace Profile'} · {displayPrefs.autoDpi ? `Auto ${effectiveDpiScale}%` : `${effectiveDpiScale}%`} DPI · {activeWidthLabel}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {isCustomModified && (
                    <button
                      type="button"
                      onClick={handleResetAll}
                      className={`h-8 px-2 rounded-lg border text-[11px] font-semibold flex items-center gap-1 cursor-pointer transition-colors ${inactiveChip}`}
                      title="Reset display, text & width to defaults"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>Reset</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={onClose}
                    className={`w-8 h-8 rounded-lg border flex items-center justify-center cursor-pointer transition-colors ${inactiveChip}`}
                    aria-label="Close settings menu"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* 4-Tab Segmented Control */}
              <div className={`grid grid-cols-4 gap-1 p-1 rounded-xl border ${subSurface}`}>
                {tabs.map((t) => {
                  const IconComp = t.icon;
                  const active = activeTab === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setActiveTab(t.id)}
                      className={`py-1.5 px-1 rounded-lg text-[11px] font-semibold flex items-center justify-center gap-1 transition-all cursor-pointer whitespace-nowrap ${
                        active
                          ? isDark
                            ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-400/40'
                            : 'bg-white text-teal-700 border border-slate-200 shadow-xs'
                          : `${mutedText} hover:opacity-100 border border-transparent`
                      }`}
                    >
                      <IconComp className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{t.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Scrollable Body */}
            <div className="flex-1 overflow-y-auto overflow-x-hidden custom-scrollbar p-4 space-y-4">
              {/* TAB 1: DISPLAY (DISPLAY OVER ICON, DPI, WIDTH, DENSITY, VIEWPORT) */}
              {activeTab === 'DISPLAY' && (
                <div className="space-y-4">

                  {/* DPI & UI Scale Engine */}
                  <div className={`p-3.5 rounded-2xl border space-y-3 ${subSurface}`}>
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <Gauge className="w-4 h-4 text-cyan-500 shrink-0" />
                        <div className="min-w-0">
                          <h4 className="text-xs font-bold leading-tight">DPI & Display Scale</h4>
                          <p className={`text-[10.5px] ${mutedText} font-mono tabular-nums`}>
                            {displayPrefs.autoDpi ? 'Auto' : 'Manual'} · ~{effectiveDp} dp · {((effectiveDpiScale / 100) * 16).toFixed(1)}px
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => onUpdateDisplayPrefs({ autoDpi: !displayPrefs.autoDpi })}
                          className={`h-7 px-2 rounded-lg border text-[10px] font-bold cursor-pointer transition-colors ${
                            displayPrefs.autoDpi ? activeChip : inactiveChip
                          }`}
                          title="Automatically adjust DPI scale based on viewport size"
                        >
                          Auto
                        </button>
                        <button
                          type="button"
                          onClick={() => handleStepDpi(-5)}
                          disabled={effectiveDpiScale <= 80}
                          className={`w-7 h-7 rounded-lg border flex items-center justify-center cursor-pointer disabled:opacity-40 ${inactiveChip}`}
                          aria-label="Decrease DPI scale"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <span className="w-10 text-center font-mono text-xs font-bold tabular-nums">
                          {effectiveDpiScale}%
                        </span>
                        <button
                          type="button"
                          onClick={() => handleStepDpi(5)}
                          disabled={effectiveDpiScale >= 125}
                          className={`w-7 h-7 rounded-lg border flex items-center justify-center cursor-pointer disabled:opacity-40 ${inactiveChip}`}
                          aria-label="Increase DPI scale"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <input
                      type="range"
                      min={80}
                      max={125}
                      step={5}
                      value={effectiveDpiScale}
                      onChange={(e) => onUpdateDisplayPrefs({ autoDpi: false, dpiScale: Number(e.target.value) })}
                      className="w-full accent-cyan-500 cursor-pointer h-1.5 rounded-lg"
                      aria-label="DPI scale percentage"
                    />

                    <div className="grid grid-cols-5 gap-1">
                      {DPI_PRESETS.map((p) => {
                        const selected = !displayPrefs.autoDpi && displayPrefs.dpiScale === p.value;
                        return (
                          <button
                            key={p.value}
                            type="button"
                            onClick={() => onUpdateDisplayPrefs({ autoDpi: false, dpiScale: p.value })}
                            className={`py-1.5 px-1 rounded-lg border text-center transition-all cursor-pointer ${
                              selected ? activeChip : inactiveChip
                            }`}
                          >
                            <span className="block text-[10px] font-mono leading-none tabular-nums">{p.sub}</span>
                            <span className="block text-[9px] opacity-75 mt-0.5 truncate">{p.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Viewport Width & DP Container Control */}
                  <div className={`p-3.5 rounded-2xl border space-y-3 ${subSurface}`}>
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <Monitor className="w-4 h-4 text-teal-500 shrink-0" />
                        <div className="min-w-0">
                          <h4 className="text-xs font-bold leading-tight">Screen Width & DP Layout</h4>
                          <p className={`text-[10.5px] ${mutedText}`}>
                            Active: <span className="font-mono font-semibold">{activeWidthLabel}</span>
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          if (is20_9Mode) onToggle20_9Mode();
                          onScreenDpWidthChange('FULL');
                          onUpdateDisplayPrefs({ customMaxWidthPx: null });
                        }}
                        className={`px-2 py-1 rounded-lg border text-[10px] font-semibold cursor-pointer ${inactiveChip}`}
                      >
                        Auto Full
                      </button>
                    </div>

                    <div className="grid grid-cols-3 gap-1.5">
                      {WIDTH_PRESETS.map((preset) => {
                        const isSelected = !is20_9Mode && (
                          preset.customPx !== null
                            ? displayPrefs.customMaxWidthPx === preset.customPx
                            : displayPrefs.customMaxWidthPx === null && screenDpWidth === preset.dpMode
                        );
                        return (
                          <button
                            key={preset.id}
                            type="button"
                            onClick={() => handleWidthPresetClick(preset)}
                            className={`py-1.5 px-2 rounded-lg border text-[11px] font-mono transition-all cursor-pointer whitespace-nowrap ${
                              isSelected ? activeChip : inactiveChip
                            }`}
                          >
                            {preset.label}
                          </button>
                        );
                      })}
                    </div>

                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-[10.5px] font-mono tabular-nums">
                        <span className={mutedText}>Custom Max Width</span>
                        <span className="font-semibold">
                          {displayPrefs.customMaxWidthPx ? `${displayPrefs.customMaxWidthPx}px` : 'Fluid (100%)'}
                        </span>
                      </div>
                      <input
                        type="range"
                        min={360}
                        max={1600}
                        step={20}
                        value={sliderWidthValue}
                        onChange={(e) => {
                          const val = Number(e.target.value);
                          if (is20_9Mode) onToggle20_9Mode();
                          onScreenDpWidthChange('FULL');
                          onUpdateDisplayPrefs({ customMaxWidthPx: val >= 1580 ? null : val });
                        }}
                        className="w-full accent-teal-500 cursor-pointer h-1.5 rounded-lg"
                        aria-label="Custom container width in pixels"
                      />
                    </div>
                  </div>

                  {/* UI Density, Auto-Padding Adjustment & Quick Layout Modes */}
                  <div className={`p-3.5 rounded-2xl border space-y-3 ${subSurface}`}>
                    {onAutoPaddingModeChange && (
                      <div>
                        <div className="flex items-center justify-between gap-2 mb-2">
                          <h4 className="text-xs font-bold">Auto-Padding Adjustment</h4>
                          <span className={`text-[10px] font-mono ${mutedText}`}>{windowWidth}px viewport</span>
                        </div>
                        <div className="grid grid-cols-5 gap-1">
                          {(['AUTO', 'ULTRA', 'COMPACT', 'NORMAL', 'COMFY'] as AutoPaddingMode[]).map((m) => (
                            <button
                              key={m}
                              type="button"
                              onClick={() => onAutoPaddingModeChange(m)}
                              className={`py-1.5 px-1 rounded-lg border text-[10px] font-bold transition-all cursor-pointer truncate ${
                                autoPaddingMode === m ? activeChip : inactiveChip
                              }`}
                            >
                              {m}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    <div>
                      <h4 className="text-xs font-bold mb-2">Card Spacing &amp; Density</h4>
                      <div className="grid grid-cols-3 gap-1.5">
                        {(['COMPACT', 'BALANCED', 'SPACIOUS'] as UiDensityPreset[]).map((d) => (
                          <button
                            key={d}
                            type="button"
                            onClick={() => onUpdateDisplayPrefs({ density: d })}
                            className={`py-1.5 px-2 rounded-lg border text-[11px] font-semibold capitalize transition-all cursor-pointer ${
                              displayPrefs.density === d ? activeChip : inactiveChip
                            }`}
                          >
                            {d.toLowerCase()}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className={`pt-2.5 border-t grid grid-cols-2 gap-2 ${isDark ? 'border-white/10' : 'border-slate-200'}`}>
                      <button
                        type="button"
                        onClick={onToggle20_9Mode}
                        className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                          is20_9Mode ? activeChip : inactiveChip
                        }`}
                      >
                        <div className="flex items-center justify-between mb-1">
                          <Smartphone className="w-3.5 h-3.5" />
                          <span className="text-[10px] font-mono">{is20_9Mode ? 'ON' : 'OFF'}</span>
                        </div>
                        <div className="text-[11px] font-bold">20:9 Frame</div>
                      </button>

                      <button
                        type="button"
                        onClick={onToggleOptimizedView}
                        className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                          isOptimizedView ? activeChip : inactiveChip
                        }`}
                      >
                        <div className="flex items-center justify-between mb-1">
                          <LayoutGrid className="w-3.5 h-3.5" />
                          <span className="text-[10px] font-mono">{isOptimizedView ? 'ON' : 'OFF'}</span>
                        </div>
                        <div className="text-[11px] font-bold">Auto Grid</div>
                      </button>
                    </div>
                  </div>

                  {/* Bottom Navigation Bar Quick Control */}
                  <div className={`p-3.5 rounded-2xl border space-y-2.5 ${subSurface}`}>
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <h4 className="text-xs font-bold leading-tight">Bottom Navigation Menu</h4>
                        <p className={`text-[10.5px] ${mutedText}`}>
                          {bottomNavCfg.enabled
                            ? `${bottomNavCfg.slotIds.length} active slots · ${bottomNavCfg.showOnDesktop ? 'All screens' : 'Mobile'}`
                            : 'Currently hidden (removed)'}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={handleToggleBottomNav}
                        className={`px-2.5 py-1 rounded-lg border text-[10.5px] font-bold cursor-pointer transition-colors shrink-0 ${
                          bottomNavCfg.enabled ? activeChip : inactiveChip
                        }`}
                      >
                        {bottomNavCfg.enabled ? 'ON' : 'OFF'}
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        onSelectTab('SETTINGS');
                        onClose();
                      }}
                      className={`w-full py-2 px-3 rounded-xl border text-[11px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${inactiveChip}`}
                    >
                      <Sliders className="w-3.5 h-3.5" />
                      <span>Customize Bottom Menu Slots &amp; Forms</span>
                    </button>
                  </div>
                </div>
              )}

              {/* TAB 2: TEXT STYLE & VISUAL THEMES */}
              {activeTab === 'TEXT_THEME' && (
                <div className="space-y-4">
                  {/* Live Typography Preview Box */}
                  <div className={`p-3.5 rounded-2xl border ${subSurface}`}>
                    <div className="flex items-center justify-between text-[10.5px] mb-1.5">
                      <span className={mutedText}>Live Text Preview</span>
                      <span className="font-mono font-semibold text-cyan-500">
                        {FONT_STYLE_META[displayPrefs.fontStyle].label} · {displayPrefs.dpiScale}%
                      </span>
                    </div>
                    <p
                      className="text-sm leading-snug"
                      style={{
                        fontFamily: FONT_STYLE_META[displayPrefs.fontStyle].stack,
                        fontWeight: displayPrefs.textWeight === 'BOLD' ? 700 : 500,
                        letterSpacing:
                          displayPrefs.letterSpacing === 'TIGHT'
                            ? '-0.025em'
                            : displayPrefs.letterSpacing === 'WIDE'
                              ? '0.04em'
                              : '0em'
                      }}
                    >
                      Super 100 Library Command · Seat #A-12 · ₹1,200 Paid
                    </p>
                  </div>

                  {/* Font Family / Text Style Picker */}
                  <div className={`p-3.5 rounded-2xl border space-y-2.5 ${subSurface}`}>
                    <div className="flex items-center gap-2">
                      <Type className="w-4 h-4 text-indigo-500" />
                      <h4 className="text-xs font-bold">Text Style & Font Family</h4>
                    </div>
                    <div className="grid grid-cols-1 gap-1.5">
                      {(Object.keys(FONT_STYLE_META) as FontStylePreset[]).map((key) => {
                        const meta = FONT_STYLE_META[key];
                        const selected = displayPrefs.fontStyle === key;
                        return (
                          <button
                            key={key}
                            type="button"
                            onClick={() => onUpdateDisplayPrefs({ fontStyle: key })}
                            className={`px-3 py-2 rounded-xl border flex items-center justify-between gap-2 text-left transition-all cursor-pointer ${
                              selected ? activeChip : inactiveChip
                            }`}
                          >
                            <span className="text-xs font-bold truncate" style={{ fontFamily: meta.stack }}>
                              {meta.label}
                            </span>
                            <span className="text-xs font-semibold shrink-0 opacity-80" style={{ fontFamily: meta.stack }}>
                              {meta.sample}
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    {/* Font Weight & Letter Spacing */}
                    <div className={`pt-2.5 border-t grid grid-cols-2 gap-2.5 ${isDark ? 'border-white/10' : 'border-slate-200'}`}>
                      <div>
                        <span className={`text-[10.5px] font-semibold block mb-1.5 ${mutedText}`}>Text Weight</span>
                        <div className="grid grid-cols-2 gap-1">
                          {(['NORMAL', 'BOLD'] as TextWeightPreset[]).map((w) => (
                            <button
                              key={w}
                              type="button"
                              onClick={() => onUpdateDisplayPrefs({ textWeight: w })}
                              className={`py-1.5 rounded-lg border text-[11px] cursor-pointer ${
                                displayPrefs.textWeight === w ? activeChip : inactiveChip
                              }`}
                            >
                              {w === 'NORMAL' ? 'Regular' : 'Bold'}
                            </button>
                          ))}
                        </div>
                      </div>
                      <div>
                        <span className={`text-[10.5px] font-semibold block mb-1.5 ${mutedText}`}>Letter Spacing</span>
                        <div className="grid grid-cols-3 gap-1">
                          {(['TIGHT', 'NORMAL', 'WIDE'] as LetterSpacingPreset[]).map((sp) => (
                            <button
                              key={sp}
                              type="button"
                              onClick={() => onUpdateDisplayPrefs({ letterSpacing: sp })}
                              className={`py-1.5 rounded-lg border text-[10px] cursor-pointer ${
                                displayPrefs.letterSpacing === sp ? activeChip : inactiveChip
                              }`}
                            >
                              {sp === 'TIGHT' ? 'Tight' : sp === 'NORMAL' ? 'Std' : 'Wide'}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Visual Theme Switcher */}
                  <div className={`p-3.5 rounded-2xl border space-y-2.5 ${subSurface}`}>
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold flex items-center gap-2">
                        <Palette className="w-4 h-4 text-purple-500" />
                        <span>Visual Theme</span>
                      </span>
                      <span className={`text-[10.5px] font-mono ${mutedText}`}>{theme}</span>
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      {THEME_OPTIONS.map((opt) => {
                        const isSelected = theme === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => onCycleTheme(opt.id)}
                            className={`p-2.5 rounded-xl border text-left flex items-center gap-2.5 transition-all cursor-pointer ${
                              isSelected ? activeChip : inactiveChip
                            }`}
                          >
                            <span
                              className="w-3.5 h-3.5 rounded-full shrink-0 border border-black/15"
                              style={{ backgroundColor: opt.swatch }}
                            />
                            <span className="text-[11px] font-bold truncate">{opt.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 3: QUICK HUBS & SHORTCUTS */}
              {activeTab === 'HUBS' && (
                <div className="space-y-3">
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={handleSelectProfile}
                      className={`p-3 rounded-2xl border text-left transition-all cursor-pointer hover:border-violet-400/60 flex items-center gap-2.5 ${subSurface}`}
                    >
                      <div className="p-2 rounded-xl bg-violet-500/15 text-violet-500 shrink-0">
                        <UserRound className="w-4 h-4" />
                      </div>
                      <div className="text-xs font-bold truncate">Profile & ID</div>
                    </button>

                    <button
                      type="button"
                      onClick={handleOpenMenuCustomizer}
                      className={`p-3 rounded-2xl border text-left transition-all cursor-pointer hover:border-indigo-400/60 flex items-center gap-2.5 ${subSurface}`}
                    >
                      <div className="p-2 rounded-xl bg-indigo-500/15 text-indigo-500 shrink-0">
                        <SlidersHorizontal className="w-4 h-4" />
                      </div>
                      <div className="text-xs font-bold truncate">Menu Order</div>
                    </button>

                    <button
                      type="button"
                      onClick={handleSelectPerformance}
                      className={`p-3 rounded-2xl border text-left transition-all cursor-pointer hover:border-emerald-400/60 flex items-center gap-2.5 ${subSurface}`}
                    >
                      <div className="p-2 rounded-xl bg-emerald-500/15 text-emerald-500 shrink-0">
                        <Activity className="w-4 h-4" />
                      </div>
                      <div className="text-xs font-bold truncate">App Speed</div>
                    </button>

                    {isStaff ? (
                      <button
                        type="button"
                        onClick={handleSelectOnlineSync}
                        className={`p-3 rounded-2xl border text-left transition-all cursor-pointer hover:border-cyan-400/60 flex items-center gap-2.5 ${subSurface}`}
                      >
                        <div className="p-2 rounded-xl bg-cyan-500/15 text-cyan-500 shrink-0">
                          <Cloud className="w-4 h-4" />
                        </div>
                        <div className="text-xs font-bold truncate">Online Sync</div>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          onSelectTab('STUDENT_SEAT_PORTAL');
                          onClose();
                        }}
                        className={`p-3 rounded-2xl border text-left transition-all cursor-pointer hover:border-cyan-400/60 flex items-center gap-2.5 ${subSurface}`}
                      >
                        <div className="p-2 rounded-xl bg-cyan-500/15 text-cyan-500 shrink-0">
                          <ShieldCheck className="w-4 h-4" />
                        </div>
                        <div className="text-xs font-bold truncate">Seat Portal</div>
                      </button>
                    )}
                  </div>

                  {isStaff && (
                    <div className="space-y-2">
                      <button
                        type="button"
                        onClick={handleSelectBackupSync}
                        className={`w-full p-3 rounded-2xl border flex items-center justify-between gap-2 text-left cursor-pointer hover:border-cyan-400/60 ${subSurface}`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="p-2 rounded-xl bg-cyan-500/15 text-cyan-500 shrink-0">
                            <UploadCloud className="w-4 h-4" />
                          </div>
                          <div className="min-w-0">
                            <div className="text-xs font-bold truncate">Cloud Backup & Sync</div>
                            {syncQueuePendingCount > 0 && (
                              <div className="text-[10.5px] text-amber-500 font-semibold truncate">
                                {syncQueuePendingCount} pending
                              </div>
                            )}
                          </div>
                        </div>
                        <span className="text-[11px] font-semibold text-cyan-500 shrink-0">Open →</span>
                      </button>

                      <button
                        type="button"
                        id="btn-menu-customization-hub"
                        onClick={handleSelectCustomizationHub}
                        className="w-full p-3 rounded-2xl bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/35 flex items-center justify-between gap-2 text-left cursor-pointer transition-colors"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="p-2 rounded-xl bg-amber-400 text-slate-950 shrink-0">
                            <Sliders className="w-4 h-4" />
                          </div>
                          <div className="text-xs font-bold truncate">Customization Hub</div>
                        </div>
                        <span className="text-[11px] font-bold text-amber-500 shrink-0">Open →</span>
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* TAB 4: SYSTEM TOOLS & ACCESSIBILITY */}
              {activeTab === 'SYSTEM' && (
                <div className="space-y-2">
                  {/* Fullscreen Toggle */}
                  <div className={`flex items-center justify-between px-3.5 py-2.5 rounded-2xl border ${subSurface}`}>
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Maximize2 className="w-4 h-4 text-cyan-500 shrink-0" />
                      <span className="text-xs font-bold truncate">Fullscreen Mode</span>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleFullscreen();
                      }}
                      className={`px-3 py-1.5 rounded-xl border text-[11px] font-semibold cursor-pointer whitespace-nowrap ${
                        isFullscreen ? activeChip : inactiveChip
                      }`}
                    >
                      {isFullscreen ? 'Exit' : 'Expand'}
                    </button>
                  </div>

                  {/* Quick Print Current Page */}
                  <div className={`flex items-center justify-between px-3.5 py-2.5 rounded-2xl border ${subSurface}`}>
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Printer className="w-4 h-4 text-teal-500 shrink-0" />
                      <span className="text-xs font-bold truncate">Print Current View</span>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onClose();
                        setTimeout(() => window.print(), 120);
                      }}
                      className={`px-3 py-1.5 rounded-xl border text-[11px] font-semibold cursor-pointer whitespace-nowrap ${inactiveChip}`}
                    >
                      Print
                    </button>
                  </div>

                  {/* Performance View */}
                  <div className={`flex items-center justify-between px-3.5 py-2.5 rounded-2xl border ${subSurface}`}>
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Zap className={`w-4 h-4 shrink-0 ${displayPrefs.performanceView ? 'text-emerald-500 fill-current' : 'text-emerald-500'}`} />
                      <span className="text-xs font-bold truncate">Performance View</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => onUpdateDisplayPrefs({ performanceView: !displayPrefs.performanceView })}
                      className={`px-3 py-1.5 rounded-xl border text-[11px] font-semibold cursor-pointer whitespace-nowrap ${
                        displayPrefs.performanceView ? activeChip : inactiveChip
                      }`}
                    >
                      {displayPrefs.performanceView ? 'On' : 'Off'}
                    </button>
                  </div>

                  {/* Reduced Motion */}
                  <div className={`flex items-center justify-between px-3.5 py-2.5 rounded-2xl border ${subSurface}`}>
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Zap className="w-4 h-4 text-amber-500 shrink-0" />
                      <span className="text-xs font-bold truncate">Reduce Animations</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => onUpdateDisplayPrefs({ reduceMotion: !displayPrefs.reduceMotion })}
                      className={`px-3 py-1.5 rounded-xl border text-[11px] font-semibold cursor-pointer whitespace-nowrap ${
                        displayPrefs.reduceMotion ? activeChip : inactiveChip
                      }`}
                    >
                      {displayPrefs.reduceMotion ? 'On' : 'Off'}
                    </button>
                  </div>

                  {/* High Contrast Mode */}
                  <div className={`flex items-center justify-between px-3.5 py-2.5 rounded-2xl border ${subSurface}`}>
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Eye className="w-4 h-4 text-indigo-500 shrink-0" />
                      <span className="text-xs font-bold truncate">High Contrast</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => onUpdateDisplayPrefs({ highContrast: !displayPrefs.highContrast })}
                      className={`px-3 py-1.5 rounded-xl border text-[11px] font-semibold cursor-pointer whitespace-nowrap ${
                        displayPrefs.highContrast ? activeChip : inactiveChip
                      }`}
                    >
                      {displayPrefs.highContrast ? 'On' : 'Off'}
                    </button>
                  </div>

                  {/* Replay Intro */}
                  {onReplayIntro && (
                    <button
                      type="button"
                      onClick={onReplayIntro}
                      className={`w-full px-3.5 py-2.5 rounded-2xl border flex items-center justify-between gap-2 text-left cursor-pointer transition-colors hover:border-cyan-400/50 ${subSurface}`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Sparkles className="w-4 h-4 text-cyan-500 shrink-0" />
                        <span className="text-xs font-bold truncate">Replay Intro</span>
                      </div>
                      <span className="text-[11px] font-semibold text-cyan-500 shrink-0">Play</span>
                    </button>
                  )}

                  {/* Storage Cleaner */}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onQuickDefragment();
                    }}
                    disabled={isQuickDefragging}
                    className="w-full px-3.5 py-2.5 rounded-2xl bg-emerald-500/10 hover:bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-between gap-2 text-left cursor-pointer disabled:opacity-50 transition-colors"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="p-1.5 rounded-lg bg-emerald-500/20 text-emerald-500 shrink-0">
                        {isQuickDefragging ? <Loader2 className="w-4 h-4 animate-spin" /> : <Database className="w-4 h-4" />}
                      </div>
                      <span className="text-xs font-bold truncate">Storage Cleaner</span>
                    </div>
                    <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 shrink-0">
                      {isQuickDefragging ? 'Cleaning...' : 'Clean'}
                    </span>
                  </button>

                  {/* Reset Display Defaults */}
                  <button
                    type="button"
                    onClick={handleResetAll}
                    className={`w-full p-2.5 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${inactiveChip}`}
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Reset Display Defaults</span>
                  </button>
                </div>
              )}
            </div>

            {/* Pinned Footer Actions: Share & Logout */}
            <div className={`grid grid-cols-2 gap-2 px-4 py-3 border-t shrink-0 ${
              isDark ? 'border-white/10 bg-black/25' : 'border-slate-200 bg-slate-50/80'
            }`}>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onClose();
                  onShare();
                }}
                className={`py-2.5 px-3 rounded-xl border font-semibold transition-all flex items-center justify-center gap-1.5 cursor-pointer text-xs active:scale-95 ${
                  isDark
                    ? 'bg-white/5 hover:bg-cyan-500/20 border-white/10 text-cyan-300'
                    : 'bg-white hover:bg-teal-50 border-slate-200 text-teal-700'
                }`}
              >
                <Share2 className="w-3.5 h-3.5" />
                <span>Share App</span>
              </button>

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onClose();
                  onLogout();
                }}
                className={`py-2.5 px-3 rounded-xl border font-semibold transition-all flex items-center justify-center gap-1.5 cursor-pointer text-xs active:scale-95 ${
                  isDark
                    ? 'bg-rose-500/10 hover:bg-rose-500/20 border-rose-500/30 text-rose-300'
                    : 'bg-rose-50 hover:bg-rose-100 border-rose-200 text-rose-700'
                }`}
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Log Out</span>
              </button>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
});

MiniSettingsMenu.displayName = 'MiniSettingsMenu';
