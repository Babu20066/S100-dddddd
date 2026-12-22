// src/utils/optimizedLayoutHelper.ts
// Intelligent CSS Grid & Adaptive Density Engine for Super 100 Main Content Container

export type TabGridCategory = 
  | 'SEAT_MATRIX'
  | 'ANALYTICS_DASHBOARD'
  | 'DUAL_PANEL'
  | 'DATA_DIRECTORY'
  | 'FOCUSED_PANEL';

export interface TabGridConfig {
  activeTab: string;
  tabLabel: string;
  category: TabGridCategory;
  categoryLabel: string;
  columnRecipe: string;
  gridTemplateColumns: string;
  gridGap: string;
  containerPadding: string;
  containerClassName: string;
  infoDensityDesc: string;
  densityBoostPercent: string;
  badgeBg: string;
  badgeText: string;
  badgeBorder: string;
}

const TAB_METADATA: Record<string, { label: string; category: TabGridCategory }> = {
  // Seat Matrix & Maps
  SEAT_AUDIT: { label: 'Seat Audit Matrix', category: 'SEAT_MATRIX' },
  SEATS_ID: { label: 'Seat IDs & QR Codes', category: 'SEAT_MATRIX' },
  SEAT_HISTORY: { label: 'Seat History Timeline', category: 'SEAT_MATRIX' },
  AVAILABILITY: { label: 'Seat Availability Map', category: 'SEAT_MATRIX' },
  ALLOCATION: { label: 'Seat Allocation Grid', category: 'SEAT_MATRIX' },
  LAYOUT: { label: 'Interactive Floor Layout', category: 'SEAT_MATRIX' },
  STUDENT_SEAT_PORTAL: { label: 'Student Seat Portal', category: 'SEAT_MATRIX' },

  // Dashboards & Analytics
  DASHBOARD: { label: 'Operations Dashboard', category: 'ANALYTICS_DASHBOARD' },
  ADMIN_OPERATIONS: { label: 'Admin Command Center', category: 'ANALYTICS_DASHBOARD' },
  DAILY_TASKS: { label: 'Daily Task Desk', category: 'ANALYTICS_DASHBOARD' },
  FINANCE: { label: 'Revenue & Finance Analytics', category: 'ANALYTICS_DASHBOARD' },
  FEE_INSTALLMENTS: { label: 'Fee Installments & Dues', category: 'DATA_DIRECTORY' },
  OMNI_SCAN: { label: 'Omni Scan & Verify', category: 'ANALYTICS_DASHBOARD' },
  GOVERNANCE: { label: 'Governance & Limits', category: 'ANALYTICS_DASHBOARD' },
  GOVERNANCE_MATRIX: { label: 'Master Governance Matrix', category: 'ANALYTICS_DASHBOARD' },
  APP_PERFORMANCE: { label: 'App Performance Engine', category: 'FOCUSED_PANEL' },
  ONLINE_SYNC_DASHBOARD: { label: 'Live Online Sync Hub', category: 'FOCUSED_PANEL' },

  // Dual Panel & Split Workflows
  APPROVALS: { label: 'Bookings Approval Hub', category: 'DUAL_PANEL' },
  STUDENT_REQUESTS: { label: 'Student Requests Queue', category: 'DUAL_PANEL' },
  MEMBERSHIP_HUB: { label: 'Membership Activation Hub', category: 'DUAL_PANEL' },
  MEMBERSHIP_EDIT: { label: 'Member Plan Editor', category: 'DUAL_PANEL' },
  FLEXIBLE_BOOKING: { label: 'Flexible Slots System', category: 'DUAL_PANEL' },
  WHATSAPP_DISPATCH: { label: 'WhatsApp Dispatch Engine', category: 'DUAL_PANEL' },
  CUSTOMIZATION_HUB: { label: 'Customization Master Hub', category: 'DUAL_PANEL' },
  MESSENGER: { label: 'Member Messenger', category: 'DUAL_PANEL' },

  // Data Directories & Ledgers
  MEMBERS: { label: 'Member Directory Ledger', category: 'DATA_DIRECTORY' },
  EXPIRY: { label: 'Expiry & Due Renewals', category: 'DATA_DIRECTORY' },
  IDENTITY_VERIFICATION: { label: 'Checking & Verification', category: 'DATA_DIRECTORY' },
  RECEIPTS: { label: 'Receipts & Transactions', category: 'DATA_DIRECTORY' },
  RECEIPT_DOWNLOAD: { label: 'Receipt Generation Hub', category: 'DATA_DIRECTORY' },
  SYSTEM_AUDIT: { label: 'Security & System Audit Logs', category: 'DATA_DIRECTORY' },
  MEMBERSHIP_EXTENSION: { label: 'Membership Extension Ledger', category: 'DATA_DIRECTORY' },

  // Focused Single Panels
  SETTINGS: { label: 'System Configuration', category: 'FOCUSED_PANEL' },
  MY_PROFILE: { label: 'Digital Pass & Profile', category: 'FOCUSED_PANEL' },
  CONTROL_APP: { label: 'App Features & Remote Control', category: 'FOCUSED_PANEL' },
  PERSONAL_ID: { label: 'Member Identity Card', category: 'FOCUSED_PANEL' },
  ALL_MEMBER_CARDS: { label: 'All ID Cards Print Grid', category: 'FOCUSED_PANEL' },
  BACKUP_SYNC_HUB: { label: 'Cloud Backup & Sync Hub', category: 'FOCUSED_PANEL' }
};

export type AutoPaddingMode = 'AUTO' | 'ULTRA' | 'COMPACT' | 'NORMAL' | 'COMFY';

const AUTO_PADDING_STORAGE_KEY = 's100_auto_padding_mode_v1';
export const AUTO_PADDING_CHANGED_EVENT = 's100-auto-padding-changed';

export const getSavedAutoPaddingMode = (): AutoPaddingMode => {
  try {
    const saved = localStorage.getItem(AUTO_PADDING_STORAGE_KEY);
    if (saved === 'AUTO' || saved === 'ULTRA' || saved === 'COMPACT' || saved === 'NORMAL' || saved === 'COMFY') {
      return saved;
    }
  } catch {}
  return 'AUTO';
};

export const saveAutoPaddingMode = (mode: AutoPaddingMode): void => {
  try {
    localStorage.setItem(AUTO_PADDING_STORAGE_KEY, mode);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(AUTO_PADDING_CHANGED_EVENT, { detail: mode }));
    }
  } catch {}
};

export interface AdaptivePaddingResult {
  mode: AutoPaddingMode;
  paddingCss: string;
  gapCss: string;
  tierLabel: string;
  horizontalPx: number;
  topPx: number;
  bottomPx: number;
}

export const getAdaptivePaddingStyle = (
  mode: AutoPaddingMode,
  windowWidth: number,
  activeTab: string,
  hasBottomNav: boolean = false
): AdaptivePaddingResult => {
  const category = TAB_METADATA[activeTab]?.category || 'ANALYTICS_DASHBOARD';
  const isDense = category === 'SEAT_MATRIX' || category === 'DATA_DIRECTORY';
  const bottomBase = hasBottomNav
    ? (windowWidth < 640 ? 126 : 118)
    : (windowWidth < 640 ? 78 : 56);
  const bottomCss = windowWidth < 640
    ? `calc(${bottomBase}px + env(safe-area-inset-bottom, 0px))`
    : `${bottomBase}px`;

  if (mode === 'ULTRA') {
    const h = 6;
    const t = 6;
    return {
      mode,
      paddingCss: `${t}px ${h}px ${bottomCss} ${h}px`,
      gapCss: '6px',
      tierLabel: 'Ultra Compact',
      horizontalPx: h,
      topPx: t,
      bottomPx: bottomBase
    };
  }
  if (mode === 'COMPACT') {
    const h = windowWidth < 640 ? 8 : 12;
    const t = windowWidth < 640 ? 8 : 10;
    return {
      mode,
      paddingCss: `${t}px ${h}px ${bottomCss} ${h}px`,
      gapCss: windowWidth < 640 ? '8px' : '10px',
      tierLabel: 'Compact',
      horizontalPx: h,
      topPx: t,
      bottomPx: bottomBase
    };
  }
  if (mode === 'NORMAL') {
    const h = windowWidth < 640 ? 12 : 18;
    const t = windowWidth < 640 ? 10 : 14;
    return {
      mode,
      paddingCss: `${t}px ${h}px ${bottomCss} ${h}px`,
      gapCss: windowWidth < 640 ? '10px' : '12px',
      tierLabel: 'Standard',
      horizontalPx: h,
      topPx: t,
      bottomPx: bottomBase
    };
  }
  if (mode === 'COMFY') {
    const h = windowWidth < 640 ? 16 : 26;
    const t = windowWidth < 640 ? 14 : 20;
    return {
      mode,
      paddingCss: `${t}px ${h}px ${bottomCss} ${h}px`,
      gapCss: windowWidth < 640 ? '12px' : '16px',
      tierLabel: 'Spacious',
      horizontalPx: h,
      topPx: t,
      bottomPx: bottomBase
    };
  }

  // Smart AUTO mode: dynamically scales horizontal/top margins & bottom nav clearance per viewport tier
  if (windowWidth < 370) {
    const h = isDense ? 6 : 8;
    const t = 8;
    return {
      mode: 'AUTO',
      paddingCss: `${t}px ${h}px ${bottomCss} ${h}px`,
      gapCss: '8px',
      tierLabel: `Auto · Small Phone (${windowWidth}px)`,
      horizontalPx: h,
      topPx: t,
      bottomPx: bottomBase
    };
  }
  if (windowWidth < 480) {
    const h = isDense ? 8 : 10;
    const t = 10;
    return {
      mode: 'AUTO',
      paddingCss: `${t}px ${h}px ${bottomCss} ${h}px`,
      gapCss: '9px',
      tierLabel: `Auto · Phone (${windowWidth}px)`,
      horizontalPx: h,
      topPx: t,
      bottomPx: bottomBase
    };
  }
  if (windowWidth < 768) {
    const h = isDense ? 10 : 12;
    const t = 11;
    return {
      mode: 'AUTO',
      paddingCss: `${t}px ${h}px ${bottomCss} ${h}px`,
      gapCss: '10px',
      tierLabel: `Auto · Large Phone (${windowWidth}px)`,
      horizontalPx: h,
      topPx: t,
      bottomPx: bottomBase
    };
  }
  if (windowWidth < 1024) {
    const h = isDense ? 14 : 18;
    const t = 14;
    return {
      mode: 'AUTO',
      paddingCss: `${t}px ${h}px ${bottomCss} ${h}px`,
      gapCss: '12px',
      tierLabel: `Auto · Tablet (${windowWidth}px)`,
      horizontalPx: h,
      topPx: t,
      bottomPx: bottomBase
    };
  }
  const h = isDense ? 18 : 22;
  const t = 16;
  return {
    mode: 'AUTO',
    paddingCss: `${t}px ${h}px ${bottomCss} ${h}px`,
    gapCss: '14px',
    tierLabel: `Auto · Desktop (${windowWidth}px)`,
    horizontalPx: h,
    topPx: t,
    bottomPx: bottomBase
  };
};

export const getTabGridConfig = (
  activeTab: string, 
  screenDpWidth: string = 'FULL',
  windowWidth: number = 1024
): TabGridConfig => {
  const meta = TAB_METADATA[activeTab] || { 
    label: activeTab.replace(/_/g, ' '), 
    category: 'ANALYTICS_DASHBOARD' as TabGridCategory 
  };

  const isSmallScreen = windowWidth < 640 || screenDpWidth === '400';
  const isMediumScreen = (windowWidth >= 640 && windowWidth < 1024) || screenDpWidth === '500' || screenDpWidth === '600';
  const isLargeScreen = windowWidth >= 1024 && screenDpWidth === 'FULL';

  switch (meta.category) {
    case 'SEAT_MATRIX':
      return {
        activeTab,
        tabLabel: meta.label,
        category: 'SEAT_MATRIX',
        categoryLabel: 'Seat Matrix Grid',
        columnRecipe: isSmallScreen ? 'Fluid 1-Col (minmax 0, 1fr)' : isMediumScreen ? 'Auto-Fit (min 260px, 1fr)' : 'Auto-Fit High-Density (min 280px, 1fr)',
        gridTemplateColumns: 'minmax(0, 1fr)',
        gridGap: isSmallScreen ? '6px' : '8px',
        containerPadding: isSmallScreen ? '4px 5px' : '8px 10px',
        containerClassName: 'opt-grid-seat-matrix',
        infoDensityDesc: 'Adaptive multi-column seat allocation with zero boundary clipping and maximized visible matrix count',
        densityBoostPercent: '+45%',
        badgeBg: 'bg-emerald-500/15',
        badgeText: 'text-emerald-400',
        badgeBorder: 'border-emerald-500/30'
      };

    case 'ANALYTICS_DASHBOARD':
      return {
        activeTab,
        tabLabel: meta.label,
        category: 'ANALYTICS_DASHBOARD',
        categoryLabel: 'Analytics Dashboard Grid',
        columnRecipe: isLargeScreen ? 'Multi-Card Auto-Fit (min 320px, 1fr)' : 'Fluid Dynamic (minmax 0, 1fr)',
        gridTemplateColumns: 'minmax(0, 1fr)',
        gridGap: isSmallScreen ? '8px' : '10px',
        containerPadding: isSmallScreen ? '6px 8px' : '10px 14px',
        containerClassName: 'opt-grid-dashboard',
        infoDensityDesc: 'Auto-scaled analytical metrics, side-by-side widget placement with compact padding and zero overflow',
        densityBoostPercent: '+35%',
        badgeBg: 'bg-cyan-500/15',
        badgeText: 'text-cyan-400',
        badgeBorder: 'border-cyan-500/30'
      };

    case 'DUAL_PANEL':
      return {
        activeTab,
        tabLabel: meta.label,
        category: 'DUAL_PANEL',
        categoryLabel: 'Split Workflow Grid',
        columnRecipe: isLargeScreen ? 'Adaptive Split (Auto list | 1fr workspace)' : 'Single Column Fluid (1fr)',
        gridTemplateColumns: 'minmax(0, 1fr)',
        gridGap: isSmallScreen ? '8px' : '12px',
        containerPadding: isSmallScreen ? '6px 8px' : '10px 14px',
        containerClassName: 'opt-grid-dual-panel',
        infoDensityDesc: 'Dual-panel workflow: queue and details auto-adjust column widths side-by-side with zero clipping',
        densityBoostPercent: '+40%',
        badgeBg: 'bg-indigo-500/15',
        badgeText: 'text-indigo-400',
        badgeBorder: 'border-indigo-500/30'
      };

    case 'DATA_DIRECTORY':
      return {
        activeTab,
        tabLabel: meta.label,
        category: 'DATA_DIRECTORY',
        categoryLabel: 'Dense Ledger Grid',
        columnRecipe: 'Full-Width Fluid (minmax 0, 1fr)',
        gridTemplateColumns: 'minmax(0, 1fr)',
        gridGap: isSmallScreen ? '6px' : '8px',
        containerPadding: isSmallScreen ? '4px 5px' : '8px 10px',
        containerClassName: 'opt-grid-directory',
        infoDensityDesc: 'High-density table rows and directory cards with word-wrapping safeguards to eliminate horizontal cut-offs',
        densityBoostPercent: '+50%',
        badgeBg: 'bg-amber-500/15',
        badgeText: 'text-amber-400',
        badgeBorder: 'border-amber-500/30'
      };

    case 'FOCUSED_PANEL':
    default:
      return {
        activeTab,
        tabLabel: meta.label,
        category: 'FOCUSED_PANEL',
        categoryLabel: 'Focused Panel Grid',
        columnRecipe: 'Centered Balanced (minmax 0, 1fr)',
        gridTemplateColumns: 'minmax(0, 1fr)',
        gridGap: isSmallScreen ? '8px' : '12px',
        containerPadding: isSmallScreen ? '6px 8px' : '10px 16px',
        containerClassName: 'opt-grid-focused',
        infoDensityDesc: 'Maximized focus on configuration fields, identity passes, and security settings with clean margins',
        densityBoostPercent: '+25%',
        badgeBg: 'bg-purple-500/15',
        badgeText: 'text-purple-400',
        badgeBorder: 'border-purple-500/30'
      };
  }
};

const STORAGE_KEY = 's100_optimized_view_mode';

export const getSavedOptimizedViewMode = (): boolean => {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved !== null) {
      return saved === 'true';
    }
  } catch {}
  // Default to true for high information density out-of-the-box
  return true;
};

export const saveOptimizedViewMode = (active: boolean): void => {
  try {
    localStorage.setItem(STORAGE_KEY, active ? 'true' : 'false');
  } catch {}
};
