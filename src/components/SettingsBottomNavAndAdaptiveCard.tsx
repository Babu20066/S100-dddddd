import React, { useEffect, useMemo, useState } from 'react';
import {
  Smartphone,
  Sliders,
  Gauge,
  LayoutGrid,
  ArrowLeft,
  ArrowRight,
  X,
  RotateCcw,
  Check,
  Eye,
  EyeOff,
  Maximize2,
  Monitor,
  FileText,
  Layers
} from 'lucide-react';
import { AppTheme } from '../../UI';
import { Role } from '../../types';
import {
  BottomNavCatalogItem,
  BottomNavConfig,
  BOTTOM_NAV_CHANGED_EVENT,
  getCatalogForRole,
  getDefaultBottomNavConfig,
  loadBottomNavConfig,
  saveBottomNavConfig
} from '../utils/bottomNavConfig';
import {
  DisplayPreferences,
  DISPLAY_PREFS_CHANGED_EVENT,
  UiDensityPreset,
  applyDisplayPreferencesToDom,
  computeAutoDpiScale,
  getEffectiveDpiScale,
  loadDisplayPreferences,
  saveDisplayPreferences
} from '../utils/displayPreferences';
import {
  AUTO_PADDING_CHANGED_EVENT,
  AutoPaddingMode,
  getAdaptivePaddingStyle,
  getSavedAutoPaddingMode,
  saveAutoPaddingMode
} from '../utils/optimizedLayoutHelper';

interface SettingsBottomNavAndAdaptiveCardProps {
  theme: AppTheme;
  userRole?: Role;
}

const PADDING_MODES: Array<{ id: AutoPaddingMode; label: string; sub: string }> = [
  { id: 'AUTO', label: 'Auto', sub: 'Smart' },
  { id: 'ULTRA', label: 'Ultra', sub: '6px' },
  { id: 'COMPACT', label: 'Compact', sub: '8-12px' },
  { id: 'NORMAL', label: 'Standard', sub: '12-18px' },
  { id: 'COMFY', label: 'Spacious', sub: '16-26px' }
];

const DENSITY_OPTIONS: Array<{ id: UiDensityPreset; label: string }> = [
  { id: 'COMPACT', label: 'Compact' },
  { id: 'BALANCED', label: 'Balanced' },
  { id: 'SPACIOUS', label: 'Spacious' }
];

const DPI_QUICK_PRESETS = [85, 92, 100, 108, 115];

export const SettingsBottomNavAndAdaptiveCard: React.FC<SettingsBottomNavAndAdaptiveCardProps> = ({
  theme,
  userRole
}) => {
  const [navConfig, setNavConfig] = useState<BottomNavConfig>(() => loadBottomNavConfig(userRole));
  const [catalogFilter, setCatalogFilter] = useState<'ALL' | 'DASHBOARD' | 'FORM'>('ALL');
  const [displayPrefs, setDisplayPrefs] = useState<DisplayPreferences>(() => loadDisplayPreferences());
  const [paddingMode, setPaddingMode] = useState<AutoPaddingMode>(() => getSavedAutoPaddingMode());
  const [winW, setWinW] = useState<number>(() => (typeof window !== 'undefined' ? window.innerWidth : 390));

  useEffect(() => {
    const onResize = () => setWinW(window.innerWidth);
    const onNavChanged = () => setNavConfig(loadBottomNavConfig(userRole));
    const onPrefsChanged = () => setDisplayPrefs(loadDisplayPreferences());
    const onPadChanged = () => setPaddingMode(getSavedAutoPaddingMode());

    window.addEventListener('resize', onResize, { passive: true });
    window.addEventListener(BOTTOM_NAV_CHANGED_EVENT, onNavChanged);
    window.addEventListener(DISPLAY_PREFS_CHANGED_EVENT, onPrefsChanged);
    window.addEventListener(AUTO_PADDING_CHANGED_EVENT, onPadChanged);
    return () => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener(BOTTOM_NAV_CHANGED_EVENT, onNavChanged);
      window.removeEventListener(DISPLAY_PREFS_CHANGED_EVENT, onPrefsChanged);
      window.removeEventListener(AUTO_PADDING_CHANGED_EVENT, onPadChanged);
    };
  }, [userRole]);

  const isRoyal = theme === 'ROYAL';
  const isLuxury = theme === 'LUXURY';
  const isDark = theme === 'DARK' || isRoyal || isLuxury;

  const surfaceClass = isRoyal
    ? 'bg-[#031233] border border-[#D4AF37]/30 text-slate-100'
    : isLuxury
      ? 'bg-[#14100b] border border-amber-500/25 text-amber-50'
      : isDark
        ? 'bg-slate-900 border border-slate-800 text-slate-100'
        : 'bg-white border border-slate-200 text-slate-900';

  const subSurface = isRoyal
    ? 'bg-[#061a44]/80 border border-[#D4AF37]/20'
    : isLuxury
      ? 'bg-amber-950/25 border border-amber-500/20'
      : isDark
        ? 'bg-slate-950/70 border border-slate-800'
        : 'bg-slate-50 border border-slate-200/90';

  const mutedText = isDark ? 'text-slate-400' : 'text-slate-500';

  const activeBtn = isRoyal
    ? 'bg-[#D4AF37] text-slate-950 border-[#D4AF37] font-bold'
    : isLuxury
      ? 'bg-amber-400 text-slate-950 border-amber-400 font-bold'
      : isDark
        ? 'bg-cyan-400 text-slate-950 border-cyan-400 font-bold'
        : 'bg-teal-600 text-white border-teal-600 font-bold';

  const inactiveBtn = isDark
    ? 'bg-slate-900/70 border-slate-700/80 text-slate-300 hover:border-slate-500'
    : 'bg-white border-slate-200 text-slate-700 hover:border-slate-300';

  const catalog = useMemo(() => getCatalogForRole(userRole), [userRole]);
  const catalogById = useMemo(() => new Map(catalog.map((i) => [i.id, i])), [catalog]);

  const activeSlots: BottomNavCatalogItem[] = useMemo(
    () => navConfig.slotIds.map((id) => catalogById.get(id)).filter((i): i is BottomNavCatalogItem => Boolean(i)),
    [navConfig.slotIds, catalogById]
  );

  const filteredCatalog = useMemo(() => {
    if (catalogFilter === 'ALL') return catalog;
    return catalog.filter((item) => item.kind === catalogFilter);
  }, [catalog, catalogFilter]);

  const commitNavConfig = (next: BottomNavConfig) => {
    setNavConfig(next);
    saveBottomNavConfig(next);
  };

  const toggleSlot = (id: string) => {
    const exists = navConfig.slotIds.includes(id);
    if (exists) {
      if (navConfig.slotIds.length <= 2) return;
      commitNavConfig({ ...navConfig, slotIds: navConfig.slotIds.filter((s) => s !== id) });
      return;
    }
    if (navConfig.slotIds.length >= 5) {
      const next = [...navConfig.slotIds.slice(0, 4), id];
      commitNavConfig({ ...navConfig, slotIds: next });
      return;
    }
    commitNavConfig({ ...navConfig, slotIds: [...navConfig.slotIds, id] });
  };

  const moveSlot = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= navConfig.slotIds.length) return;
    const next = [...navConfig.slotIds];
    const [moved] = next.splice(index, 1);
    next.splice(target, 0, moved);
    commitNavConfig({ ...navConfig, slotIds: next });
  };

  const resetNavDefaults = () => {
    commitNavConfig(getDefaultBottomNavConfig(userRole));
  };

  const updateDisplay = (patch: Partial<DisplayPreferences>) => {
    const next: DisplayPreferences = { ...displayPrefs, ...patch };
    setDisplayPrefs(next);
    saveDisplayPreferences(next);
    applyDisplayPreferencesToDom(next, winW);
  };

  const handlePaddingModeChange = (mode: AutoPaddingMode) => {
    setPaddingMode(mode);
    saveAutoPaddingMode(mode);
  };

  const effectiveDpi = getEffectiveDpiScale(displayPrefs, winW);
  const autoDpiRecommended = computeAutoDpiScale(winW);
  const livePadding = getAdaptivePaddingStyle(paddingMode, winW, 'DASHBOARD', navConfig.enabled);

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
      {/* LEFT / PRIMARY: BOTTOM NAVIGATION MENU CUSTOMIZER */}
      <section className={`xl:col-span-7 rounded-2xl p-4 sm:p-5 space-y-4 ${surfaceClass}`}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Smartphone className="w-4 h-4 text-teal-500 shrink-0" />
              <h3 className="font-display text-base font-bold tracking-tight">
                Bottom Navigation Menu
              </h3>
            </div>
            <p className={`text-xs mt-0.5 ${mutedText}`}>
              Enable or remove the floating glass dock, customize quick slots, and toggle the All Forms &amp; Dashboards Menu tab.
            </p>
          </div>

          <button
            type="button"
            onClick={() => commitNavConfig({ ...navConfig, enabled: !navConfig.enabled })}
            className={`min-h-[38px] px-3.5 py-1.5 rounded-xl border text-xs flex items-center gap-2 transition-colors cursor-pointer shrink-0 ${
              navConfig.enabled
                ? activeBtn
                : isDark
                  ? 'bg-rose-500/15 border-rose-500/40 text-rose-300 font-semibold'
                  : 'bg-rose-50 border-rose-200 text-rose-700 font-semibold'
            }`}
          >
            {navConfig.enabled ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
            <span>{navConfig.enabled ? 'Menu Enabled' : 'Menu Removed'}</span>
          </button>
        </div>

        {/* Display Behavior Toggles */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          <button
            type="button"
            onClick={() =>
              commitNavConfig({ ...navConfig, showMenuButton: !navConfig.showMenuButton })
            }
            disabled={!navConfig.enabled}
            className={`min-h-[40px] px-2.5 py-2 rounded-xl border text-[11px] flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-45 ${
              navConfig.showMenuButton ? activeBtn : inactiveBtn
            }`}
          >
            <LayoutGrid className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">{navConfig.showMenuButton ? 'Menu Tab On' : 'Menu Tab Off'}</span>
          </button>

          <button
            type="button"
            onClick={() => commitNavConfig({ ...navConfig, showOnDesktop: !navConfig.showOnDesktop })}
            disabled={!navConfig.enabled}
            className={`min-h-[40px] px-2.5 py-2 rounded-xl border text-[11px] flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-45 ${
              navConfig.showOnDesktop ? activeBtn : inactiveBtn
            }`}
          >
            <Monitor className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">{navConfig.showOnDesktop ? 'All Screens' : 'Mobile Only'}</span>
          </button>

          <button
            type="button"
            onClick={() => commitNavConfig({ ...navConfig, showLabels: !navConfig.showLabels })}
            disabled={!navConfig.enabled}
            className={`min-h-[40px] px-2.5 py-2 rounded-xl border text-[11px] flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-45 ${
              navConfig.showLabels ? activeBtn : inactiveBtn
            }`}
          >
            <FileText className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">{navConfig.showLabels ? 'Labels On' : 'Icons Only'}</span>
          </button>

          <button
            type="button"
            onClick={() => commitNavConfig({ ...navConfig, compact: !navConfig.compact })}
            disabled={!navConfig.enabled}
            className={`min-h-[40px] px-2.5 py-2 rounded-xl border text-[11px] flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-45 ${
              navConfig.compact ? activeBtn : inactiveBtn
            }`}
          >
            <Maximize2 className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">{navConfig.compact ? 'Slim Dock' : 'Standard Dock'}</span>
          </button>
        </div>

        {/* Active Slots Order */}
        <div className={`rounded-xl p-3 space-y-2.5 ${subSurface} ${!navConfig.enabled ? 'opacity-50 pointer-events-none' : ''}`}>
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold">
              Active Slots <span className={`font-mono tabular-nums ${mutedText}`}>({activeSlots.length}/5)</span>
            </span>
            <button
              type="button"
              onClick={resetNavDefaults}
              className={`text-[11px] font-semibold flex items-center gap-1 cursor-pointer hover:underline ${mutedText}`}
            >
              <RotateCcw className="w-3 h-3" />
              Reset defaults
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {activeSlots.map((slot, idx) => (
              <div
                key={`active-slot-${slot.id}`}
                className={`flex items-center justify-between gap-1.5 px-2.5 py-2 rounded-xl border ${
                  isDark ? 'bg-slate-900/90 border-slate-700/80' : 'bg-white border-slate-200'
                }`}
              >
                <div className="min-w-0">
                  <div className="text-xs font-semibold truncate">
                    <span className={`font-mono text-[10px] mr-1 ${mutedText}`}>{idx + 1}.</span>
                    {slot.shortLabel}
                  </div>
                  <div className={`text-[10px] truncate ${mutedText}`}>
                    {slot.kind === 'FORM' ? 'Form' : 'Dashboard'} · {slot.label}
                  </div>
                </div>
                <div className="flex items-center gap-0.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => moveSlot(idx, -1)}
                    disabled={idx === 0}
                    className="w-6 h-6 rounded-lg flex items-center justify-center hover:bg-slate-500/15 disabled:opacity-30 cursor-pointer"
                    title="Move left"
                  >
                    <ArrowLeft className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => moveSlot(idx, 1)}
                    disabled={idx === activeSlots.length - 1}
                    className="w-6 h-6 rounded-lg flex items-center justify-center hover:bg-slate-500/15 disabled:opacity-30 cursor-pointer"
                    title="Move right"
                  >
                    <ArrowRight className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleSlot(slot.id)}
                    disabled={activeSlots.length <= 2}
                    className="w-6 h-6 rounded-lg flex items-center justify-center text-rose-500 hover:bg-rose-500/15 disabled:opacity-30 cursor-pointer"
                    title="Remove slot"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Categorized Picker: Dashboards & Forms */}
        <div className={`space-y-2.5 ${!navConfig.enabled ? 'opacity-50 pointer-events-none' : ''}`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold">Choose Dashboards & Forms</span>
            <div className="flex items-center gap-1">
              {(['ALL', 'DASHBOARD', 'FORM'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setCatalogFilter(tab)}
                  className={`px-2.5 py-1 rounded-lg border text-[11px] transition-colors cursor-pointer ${
                    catalogFilter === tab ? activeBtn : inactiveBtn
                  }`}
                >
                  {tab === 'ALL' ? 'All' : tab === 'DASHBOARD' ? 'Dashboards' : 'Forms'}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-56 overflow-y-auto custom-scrollbar pr-0.5">
            {filteredCatalog.map((item) => {
              const isSelected = navConfig.slotIds.includes(item.id);
              return (
                <button
                  key={`catalog-item-${item.id}`}
                  type="button"
                  onClick={() => toggleSlot(item.id)}
                  className={`min-h-[44px] px-3 py-2 rounded-xl border text-left flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                    isSelected
                      ? isRoyal
                        ? 'bg-[#D4AF37]/15 border-[#D4AF37] text-[#FFE885]'
                        : isLuxury
                          ? 'bg-amber-500/15 border-amber-400 text-amber-200'
                          : isDark
                            ? 'bg-cyan-500/15 border-cyan-400 text-cyan-200'
                            : 'bg-teal-50 border-teal-500 text-teal-900'
                      : inactiveBtn
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-xs font-semibold truncate">{item.label}</div>
                    <div className={`text-[10.5px] truncate ${mutedText}`}>
                      {item.kind === 'FORM' ? 'Form' : 'Dashboard'} · {item.description}
                    </div>
                  </div>
                  <span
                    className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 ${
                      isSelected ? activeBtn : 'border-current/25 opacity-50'
                    }`}
                  >
                    {isSelected && <Check className="w-3 h-3" />}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* RIGHT: AUTO PADDING & AUTO DPI ENGINE */}
      <section className={`xl:col-span-5 rounded-2xl p-4 sm:p-5 space-y-4 ${surfaceClass}`}>
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Gauge className="w-4 h-4 text-cyan-500 shrink-0" />
              <h3 className="font-display text-base font-bold tracking-tight">
                Auto Padding & DPI Engine
              </h3>
            </div>
            <p className={`text-xs mt-0.5 ${mutedText}`}>
              Automatically adjusts page padding and interface DPI for your screen width.
            </p>
          </div>
        </div>

        {/* Live Telemetry Summary Strip */}
        <div className={`rounded-xl p-3 grid grid-cols-3 gap-2 text-center ${subSurface}`}>
          <div>
            <div className={`text-[10px] font-medium ${mutedText}`}>Screen</div>
            <div className="font-mono text-sm font-bold tabular-nums">{winW}px</div>
          </div>
          <div>
            <div className={`text-[10px] font-medium ${mutedText}`}>Active DPI</div>
            <div className="font-mono text-sm font-bold tabular-nums">
              {effectiveDpi}%
            </div>
          </div>
          <div>
            <div className={`text-[10px] font-medium ${mutedText}`}>Side Pad</div>
            <div className="font-mono text-sm font-bold tabular-nums">{livePadding.horizontalPx}px</div>
          </div>
        </div>

        {/* Auto DPI Control */}
        <div className={`rounded-xl p-3 space-y-3 ${subSurface}`}>
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-xs font-semibold">Automatic DPI Scaling</div>
              <div className={`text-[11px] font-mono tabular-nums ${mutedText}`}>
                {displayPrefs.autoDpi
                  ? `Auto active · Recommended ${autoDpiRecommended}%`
                  : `Manual override · ${displayPrefs.dpiScale}%`}
              </div>
            </div>
            <button
              type="button"
              onClick={() => updateDisplay({ autoDpi: !displayPrefs.autoDpi })}
              className={`min-h-[34px] px-3 rounded-lg border text-xs cursor-pointer transition-colors shrink-0 ${
                displayPrefs.autoDpi ? activeBtn : inactiveBtn
              }`}
            >
              {displayPrefs.autoDpi ? 'Auto ON' : 'Auto OFF'}
            </button>
          </div>

          <div className="space-y-2">
            <input
              type="range"
              min={80}
              max={125}
              step={1}
              value={effectiveDpi}
              onChange={(e) => updateDisplay({ autoDpi: false, dpiScale: Number(e.target.value) })}
              aria-label="Manual DPI percentage"
              className="w-full accent-teal-500 cursor-pointer h-1.5 rounded-lg"
            />
            <div className="grid grid-cols-5 gap-1">
              {DPI_QUICK_PRESETS.map((val) => {
                const selected = !displayPrefs.autoDpi && displayPrefs.dpiScale === val;
                return (
                  <button
                    key={val}
                    type="button"
                    onClick={() => updateDisplay({ autoDpi: false, dpiScale: val })}
                    className={`py-1.5 rounded-lg border font-mono text-[11px] tabular-nums cursor-pointer transition-colors ${
                      selected ? activeBtn : inactiveBtn
                    }`}
                  >
                    {val}%
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Automatic Padding Control */}
        <div className={`rounded-xl p-3 space-y-2.5 ${subSurface}`}>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <Sliders className="w-3.5 h-3.5 text-teal-500" />
              <span className="text-xs font-semibold">Page Padding Mode</span>
            </div>
            <span className={`text-[11px] font-mono ${mutedText}`}>{livePadding.tierLabel}</span>
          </div>

          <div className="grid grid-cols-5 gap-1">
            {PADDING_MODES.map((m) => {
              const selected = paddingMode === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => handlePaddingModeChange(m.id)}
                  className={`py-2 px-1 rounded-lg border text-center cursor-pointer transition-colors ${
                    selected ? activeBtn : inactiveBtn
                  }`}
                >
                  <span className="block text-[11px] leading-tight">{m.label}</span>
                  <span className="block text-[9.5px] opacity-70 mt-0.5 font-mono">{m.sub}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* UI Density Control */}
        <div className={`rounded-xl p-3 space-y-2 ${subSurface}`}>
          <div className="flex items-center gap-1.5">
            <Layers className="w-3.5 h-3.5 text-indigo-400" />
            <span className="text-xs font-semibold">Interface Density</span>
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            {DENSITY_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => updateDisplay({ density: opt.id })}
                className={`min-h-[36px] rounded-lg border text-xs cursor-pointer transition-colors ${
                  displayPrefs.density === opt.id ? activeBtn : inactiveBtn
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
};

export default SettingsBottomNavAndAdaptiveCard;
