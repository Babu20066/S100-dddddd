/**
 * Per-User Operations Command Centre Configuration Helper
 * Allows customizing the Operational Command Center banner, KPIs, quick lookup bar,
 * and density saved per userId.
 */

export type CommandCentreDensity = 'COMFORTABLE' | 'COMPACT';

export interface CommandCentreKpiVisibility {
  totalSeats: boolean;
  occupied: boolean;
  available: boolean;
  activeMembers: boolean;
  todayRevenue: boolean;
  pendingActions: boolean;
}

export interface OpsCommandCentreConfig {
  density: CommandCentreDensity;
  showExecutiveBanner: boolean;
  showBannerArtwork: boolean;
  showQuickSearch: boolean;
  showHeaderShortcuts: boolean;
  showStatusPillRow: boolean;
  visibleKpis: CommandCentreKpiVisibility;
  presetName?: 'EXECUTIVE' | 'COMPACT_OPS' | 'MINIMAL_FOCUS' | 'CUSTOM';
  updatedAt?: string;
}

export const DEFAULT_OPS_COMMAND_CENTRE_CONFIG: OpsCommandCentreConfig = {
  density: 'COMFORTABLE',
  showExecutiveBanner: true,
  showBannerArtwork: true,
  showQuickSearch: true,
  showHeaderShortcuts: true,
  showStatusPillRow: true,
  visibleKpis: {
    totalSeats: true,
    occupied: true,
    available: true,
    activeMembers: true,
    todayRevenue: true,
    pendingActions: true,
  },
  presetName: 'EXECUTIVE',
};

const STORAGE_PREFIX = 's100_ops_command_centre_v1_';
export const EVENT_OPS_COMMAND_CENTRE_UPDATED = 's100-ops-command-centre-updated';

function resolveUserId(userId?: string): string {
  if (userId && String(userId).trim()) return String(userId).trim();
  try {
    const uid = localStorage.getItem('SUPER100_USER_ID');
    if (uid && uid.trim()) return uid.trim();
  } catch {
    // ignore
  }
  return 'global';
}

export function getOpsCommandCentreConfig(userId?: string): OpsCommandCentreConfig {
  const uid = resolveUserId(userId);
  try {
    const raw = localStorage.getItem(`${STORAGE_PREFIX}${uid}`) || localStorage.getItem(`${STORAGE_PREFIX}global`);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        ...DEFAULT_OPS_COMMAND_CENTRE_CONFIG,
        ...parsed,
        visibleKpis: {
          ...DEFAULT_OPS_COMMAND_CENTRE_CONFIG.visibleKpis,
          ...(parsed.visibleKpis || {}),
        },
      };
    }
  } catch (e) {
    console.warn('Failed to load ops command centre config:', e);
  }
  return {
    ...DEFAULT_OPS_COMMAND_CENTRE_CONFIG,
    visibleKpis: { ...DEFAULT_OPS_COMMAND_CENTRE_CONFIG.visibleKpis },
  };
}

export function saveOpsCommandCentreConfig(
  config: OpsCommandCentreConfig,
  userId?: string
): OpsCommandCentreConfig {
  const uid = resolveUserId(userId);
  const next: OpsCommandCentreConfig = {
    ...config,
    updatedAt: new Date().toISOString(),
  };
  try {
    localStorage.setItem(`${STORAGE_PREFIX}${uid}`, JSON.stringify(next));
    window.dispatchEvent(new CustomEvent(EVENT_OPS_COMMAND_CENTRE_UPDATED, { detail: { userId: uid, config: next } }));
  } catch (e) {
    console.error('Failed to save ops command centre config:', e);
  }
  return next;
}

export function resetOpsCommandCentreConfig(userId?: string): OpsCommandCentreConfig {
  const uid = resolveUserId(userId);
  const fresh: OpsCommandCentreConfig = {
    ...DEFAULT_OPS_COMMAND_CENTRE_CONFIG,
    visibleKpis: { ...DEFAULT_OPS_COMMAND_CENTRE_CONFIG.visibleKpis },
    updatedAt: new Date().toISOString(),
  };
  try {
    localStorage.setItem(`${STORAGE_PREFIX}${uid}`, JSON.stringify(fresh));
    window.dispatchEvent(new CustomEvent(EVENT_OPS_COMMAND_CENTRE_UPDATED, { detail: { userId: uid, config: fresh } }));
  } catch {
    // ignore
  }
  return fresh;
}
