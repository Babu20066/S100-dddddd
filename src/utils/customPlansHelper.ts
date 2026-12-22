// =====================================================================
// Membership Custom Month Plans Cache & Persistence Engine
// Provides high-reliability local caching (localStorage + backup)
// and instant reactive synchronization between CustomizationMasterHub
// and MembershipActivationHub so customized rates never need manual entry.
// =====================================================================

export interface CustomPlanItem {
  id: string;
  months: number;
  label?: string;
  permAmount: number;
  tempAmount: number;
  isShown: boolean;
  tag?: string;
}

export const STORAGE_KEY_CUSTOM_PLANS = 's100_membership_custom_plans_v3';
export const STORAGE_KEY_CUSTOM_PLANS_BACKUP = 's100_membership_custom_plans_backup_v3';
export const EVENT_CUSTOM_PLANS_UPDATED = 's100_custom_plans_updated';

export const DEFAULT_MEMBERSHIP_PLANS: CustomPlanItem[] = [
  { id: 'cp-1', months: 1, permAmount: 400, tempAmount: 250, isShown: true },
  { id: 'cp-2', months: 2, permAmount: 800, tempAmount: 500, isShown: true },
  { id: 'cp-3', months: 3, permAmount: 1150, tempAmount: 700, isShown: true, tag: 'Quarterly Offer' },
  { id: 'cp-4', months: 4, permAmount: 1550, tempAmount: 950, isShown: false },
  { id: 'cp-5', months: 5, permAmount: 1900, tempAmount: 1180, isShown: false },
  { id: 'cp-6', months: 6, permAmount: 2200, tempAmount: 1350, isShown: true, tag: 'Half-Yearly' },
  { id: 'cp-8', months: 8, permAmount: 2900, tempAmount: 1800, isShown: false },
  { id: 'cp-10', months: 10, permAmount: 3600, tempAmount: 2250, isShown: true },
  { id: 'cp-12', months: 12, permAmount: 4200, tempAmount: 2600, isShown: true, tag: 'Annual Saver' }
];

/**
 * Loads customized month plans from local cache with automatic fallback to backup and defaults
 */
export function loadSavedCustomPlans(): CustomPlanItem[] {
  if (typeof window === 'undefined') return [...DEFAULT_MEMBERSHIP_PLANS];

  const tryParse = (raw: string | null): CustomPlanItem[] | null => {
    if (!raw) return null;
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        // Sanitize items
        const sanitized: CustomPlanItem[] = parsed
          .filter(p => p && typeof p.months === 'number' && p.months > 0)
          .map((p, idx) => ({
            id: p.id || `cp-${p.months}-${idx}`,
            months: Number(p.months),
            label: p.label || `${p.months} Month${p.months > 1 ? 's' : ''}`,
            permAmount: Number(p.permAmount) || 0,
            tempAmount: Number(p.tempAmount) || 0,
            isShown: p.isShown ?? true,
            tag: p.tag ? String(p.tag).trim() : undefined
          }));
        if (sanitized.length > 0) {
          return sanitized.sort((a, b) => a.months - b.months);
        }
      }
    } catch (e) {
      console.warn('Error parsing cached custom plans:', e);
    }
    return null;
  };

  // 1. Try primary storage
  const primary = tryParse(localStorage.getItem(STORAGE_KEY_CUSTOM_PLANS));
  if (primary) return primary;

  // 2. Try backup storage
  const backup = tryParse(localStorage.getItem(STORAGE_KEY_CUSTOM_PLANS_BACKUP));
  if (backup) {
    try {
      localStorage.setItem(STORAGE_KEY_CUSTOM_PLANS, JSON.stringify(backup));
    } catch {}
    return backup;
  }

  // 3. Fallback to default plans and seed cache
  try {
    localStorage.setItem(STORAGE_KEY_CUSTOM_PLANS, JSON.stringify(DEFAULT_MEMBERSHIP_PLANS));
    localStorage.setItem(STORAGE_KEY_CUSTOM_PLANS_BACKUP, JSON.stringify(DEFAULT_MEMBERSHIP_PLANS));
  } catch {}

  return [...DEFAULT_MEMBERSHIP_PLANS];
}

/**
 * Persists customized month plans to local cache and broadcasts an update event
 */
export function saveCustomPlansToCache(plans: CustomPlanItem[]): CustomPlanItem[] {
  if (typeof window === 'undefined') return plans;

  const sanitized: CustomPlanItem[] = (plans || [])
    .filter(p => p && typeof p.months === 'number' && p.months > 0)
    .map((p, idx) => ({
      id: p.id || `cp-${p.months}-${idx}`,
      months: Number(p.months),
      label: p.label || `${p.months} Month${p.months > 1 ? 's' : ''}`,
      permAmount: Number(p.permAmount) || 0,
      tempAmount: Number(p.tempAmount) || 0,
      isShown: p.isShown ?? true,
      tag: p.tag ? String(p.tag).trim() : undefined
    }))
    .sort((a, b) => a.months - b.months);

  try {
    const jsonStr = JSON.stringify(sanitized);
    localStorage.setItem(STORAGE_KEY_CUSTOM_PLANS, jsonStr);
    localStorage.setItem(STORAGE_KEY_CUSTOM_PLANS_BACKUP, jsonStr);
    
    // Dispatch reactive sync events
    window.dispatchEvent(new Event(EVENT_CUSTOM_PLANS_UPDATED));
    window.dispatchEvent(new CustomEvent(EVENT_CUSTOM_PLANS_UPDATED, { detail: sanitized }));
  } catch (e) {
    console.error('Failed to write custom plans to local cache:', e);
  }

  return sanitized;
}

/**
 * Finds plan by month duration
 */
export function findPlanByMonths(months: number, plans?: CustomPlanItem[]): CustomPlanItem | undefined {
  const list = (plans && plans.length > 0) ? plans : loadSavedCustomPlans();
  return list.find(p => p.months === months);
}

/**
 * Accurately gets the price for a membership class and month duration
 */
export function getCustomPlanRate(
  type: 'PERMANENT' | 'TEMPORARY',
  months: number,
  plans?: CustomPlanItem[],
  fallbackPerm: number = 400,
  fallbackTemp: number = 250
): number {
  const plan = findPlanByMonths(months, plans);
  if (plan) {
    const rate = type === 'PERMANENT' ? plan.permAmount : plan.tempAmount;
    if (typeof rate === 'number' && rate >= 0) return rate;
  }
  const base = type === 'PERMANENT' ? fallbackPerm : fallbackTemp;
  return base * months;
}
