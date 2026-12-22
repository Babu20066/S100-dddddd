// Centralized Performance & Memory Settings Configuration Helper

export type PerformanceEngineProfile = 'BALANCED' | 'TURBO_GAMING' | 'ECO_SAVER' | 'ULTRA_LOW_LATENCY';

export interface PerformanceDashboardSettings {
  showRamGauge: boolean;
  showSpeedTest: boolean;
  showFpsMeter: boolean;
  showEventLoopLag: boolean;
  showStorageTelemetry: boolean;
  showNavTiming: boolean;
  showResourceBreakdown: boolean;
  refreshIntervalSeconds: number; // 1, 2, 5, 0 (manual)
  ramAlertThresholdPercent: number; // 70, 80, 90
  fpsAlertThreshold: number; // 30, 45, 55, 75
  pingAlertThresholdMs: number; // 60, 100, 150, 200
  skipIntroOnStartup: boolean;
  ecoMode: boolean;
  showFloatingHud: boolean;
  enable50PercentRamBoost: boolean; // 50% extra memory headroom allocation
  enable200MbRamBudget: boolean; // Permission to use 200MB - 512MB+ RAM freely for zero lag
  ramBudgetLimitMb: number; // 200, 256, 384, 512
  targetFps: number; // 60, 90, 120
  highRefreshRateMode: boolean; // Hardware sync for 90Hz / 120Hz displays
  preloadAllDashboards: boolean; // Keep all .tsx dashboard components in RAM for 0ms loading
  // Advanced Engine Controls
  engineProfile?: PerformanceEngineProfile;
  gpuCompositingBoost?: boolean;
  reduceBackdropBlur?: boolean;
  autoGarbageSweepMinutes?: number; // 0 (off), 5, 15, 30
  networkAutoPingProbe?: boolean;
  strictFramePacing?: boolean;
  dataSaverMode?: boolean;
}

export const DEFAULT_PERFORMANCE_SETTINGS: PerformanceDashboardSettings = {
  showRamGauge: true,
  showSpeedTest: true,
  showFpsMeter: true,
  showEventLoopLag: true,
  showStorageTelemetry: true,
  showNavTiming: true,
  showResourceBreakdown: true,
  refreshIntervalSeconds: 2,
  ramAlertThresholdPercent: 80,
  fpsAlertThreshold: 45,
  pingAlertThresholdMs: 120,
  skipIntroOnStartup: true,
  ecoMode: false,
  showFloatingHud: false,
  enable50PercentRamBoost: false,
  enable200MbRamBudget: false,
  ramBudgetLimitMb: 256,
  targetFps: 60,
  highRefreshRateMode: false,
  preloadAllDashboards: false,
  engineProfile: 'BALANCED',
  gpuCompositingBoost: true,
  reduceBackdropBlur: true,
  autoGarbageSweepMinutes: 15,
  networkAutoPingProbe: false,
  strictFramePacing: true,
  dataSaverMode: false
};

export const STORAGE_KEY_PERF_CONFIG = 's100_perf_dashboard_config_v1';

export const applyPerformanceRuntimeFlags = (settings: PerformanceDashboardSettings) => {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.dataset.perfProfile = settings.engineProfile || 'BALANCED';

  if (settings.gpuCompositingBoost) {
    root.classList.add('perf-gpu-boost');
  } else {
    root.classList.remove('perf-gpu-boost');
  }

  if (settings.reduceBackdropBlur || settings.ecoMode) {
    root.classList.add('perf-lite-blur');
  } else {
    root.classList.remove('perf-lite-blur');
  }

  if (settings.dataSaverMode) {
    root.dataset.dataSaver = 'true';
  } else {
    delete root.dataset.dataSaver;
  }
};

export const getStoredPerfSettings = (): PerformanceDashboardSettings => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_PERF_CONFIG);
    const skipIntro = localStorage.getItem('s100_disable_intro') === 'true';
    if (raw) {
      const parsed = JSON.parse(raw);
      const merged = { ...DEFAULT_PERFORMANCE_SETTINGS, ...parsed, skipIntroOnStartup: skipIntro };
      applyPerformanceRuntimeFlags(merged);
      return merged;
    }
    const fallback = { ...DEFAULT_PERFORMANCE_SETTINGS, skipIntroOnStartup: skipIntro };
    applyPerformanceRuntimeFlags(fallback);
    return fallback;
  } catch {
    return DEFAULT_PERFORMANCE_SETTINGS;
  }
};

export const saveStoredPerfSettings = (settings: PerformanceDashboardSettings) => {
  try {
    localStorage.setItem(STORAGE_KEY_PERF_CONFIG, JSON.stringify(settings));
    if (settings.skipIntroOnStartup) {
      localStorage.setItem('s100_disable_intro', 'true');
    } else {
      localStorage.removeItem('s100_disable_intro');
    }
    applyPerformanceRuntimeFlags(settings);
    window.dispatchEvent(new Event('s100_perf_settings_updated'));
  } catch (e) {
    console.warn('Failed to save performance settings', e);
  }
};
