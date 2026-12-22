import { AppSettings, Role } from '../../types';

export type BottomNavItemKind = 'DASHBOARD' | 'FORM';
export type BottomNavActionType = 'TAB' | 'ADD_MEMBER' | 'BROADCAST';

export type BottomNavCategory =
  | 'OPERATIONS'
  | 'SEATS'
  | 'MEMBERS'
  | 'FINANCE_CLOUD'
  | 'SYSTEM'
  | 'PERSONAL';

export type BottomNavAccent =
  | 'teal'
  | 'emerald'
  | 'amber'
  | 'sky'
  | 'indigo'
  | 'rose'
  | 'violet'
  | 'cyan'
  | 'slate';

export type BottomNavIconName =
  | 'Home'
  | 'Grid'
  | 'UserPlus'
  | 'RefreshCw'
  | 'CheckSquare'
  | 'Users'
  | 'Clock'
  | 'Coins'
  | 'UserCheck'
  | 'Calendar'
  | 'Edit3'
  | 'BookOpen'
  | 'TrendingUp'
  | 'ArrowLeftRight'
  | 'Scan'
  | 'MessageCircle'
  | 'Megaphone'
  | 'Settings'
  | 'Armchair'
  | 'IdCard'
  | 'Zap'
  | 'Receipt'
  | 'Sliders'
  | 'FileText'
  | 'History'
  | 'ShieldCheck'
  | 'UploadCloud'
  | 'Command'
  | 'SlidersHorizontal'
  | 'ClipboardList'
  | 'Layers'
  | 'QrCode'
  | 'Lock'
  | 'MessageSquare'
  | 'User'
  | 'Palette'
  | 'Activity'
  | 'Inbox'
  | 'SearchCheck'
  | 'CreditCard';

export interface BottomNavCatalogItem {
  id: string;
  label: string;
  shortLabel: string;
  kind: BottomNavItemKind;
  category: BottomNavCategory;
  accent: BottomNavAccent;
  actionType: BottomNavActionType;
  tabTarget?: string;
  iconName: BottomNavIconName;
  roles: Role[];
  description: string;
  govLockKey?: keyof NonNullable<AppSettings['gov']>;
}

export interface BottomNavConfig {
  enabled: boolean;
  showOnDesktop: boolean;
  showLabels: boolean;
  compact: boolean;
  showMenuButton: boolean;
  slotIds: string[];
}

export const BOTTOM_NAV_STORAGE_KEY = 's100_bottom_nav_config_v1';
export const BOTTOM_NAV_CHANGED_EVENT = 's100-bottom-nav-changed';
export const CLOSE_BOTTOM_SHEETS_EVENT = 's100-close-bottom-sheets';

export const STAFF_ROLES: Role[] = [Role.ADMIN, Role.OWNER, Role.MASTER];
export const OWNER_MASTER_ROLES: Role[] = [Role.OWNER, Role.MASTER];
export const ALL_ROLES: Role[] = [Role.USER, Role.ADMIN, Role.OWNER, Role.MASTER];

export const BOTTOM_NAV_CATEGORY_META: Record<
  BottomNavCategory,
  { title: string; order: number }
> = {
  OPERATIONS: { title: 'Operations & Desk', order: 1 },
  SEATS: { title: 'Seats & Registry', order: 2 },
  MEMBERS: { title: 'Members & Billing', order: 3 },
  FINANCE_CLOUD: { title: 'Finance & Cloud', order: 4 },
  SYSTEM: { title: 'Governance & System', order: 5 },
  PERSONAL: { title: 'Personal & Portal', order: 6 }
};

export const BOTTOM_NAV_CATALOG: BottomNavCatalogItem[] = [
  // ================= OPERATIONS & DESK =================
  {
    id: 'DASHBOARD',
    label: 'Home Dashboard',
    shortLabel: 'Home',
    kind: 'DASHBOARD',
    category: 'OPERATIONS',
    accent: 'teal',
    actionType: 'TAB',
    tabTarget: 'DASHBOARD',
    iconName: 'Home',
    roles: ALL_ROLES,
    description: 'Executive overview & live KPIs'
  },
  {
    id: 'FORM_ADD_MEMBER',
    label: 'New Admission Form',
    shortLabel: 'Admit',
    kind: 'FORM',
    category: 'OPERATIONS',
    accent: 'emerald',
    actionType: 'ADD_MEMBER',
    iconName: 'UserPlus',
    roles: STAFF_ROLES,
    description: 'Register a new student member'
  },
  {
    id: 'DAILY_TASKS',
    label: 'Daily Tasks & Outreach',
    shortLabel: 'Tasks',
    kind: 'DASHBOARD',
    category: 'OPERATIONS',
    accent: 'teal',
    actionType: 'TAB',
    tabTarget: 'DAILY_TASKS',
    iconName: 'CheckSquare',
    roles: STAFF_ROLES,
    description: 'Today’s expiries, dues & follow-ups'
  },
  {
    id: 'APPROVALS',
    label: 'Booking Approvals',
    shortLabel: 'Approvals',
    kind: 'DASHBOARD',
    category: 'OPERATIONS',
    accent: 'amber',
    actionType: 'TAB',
    tabTarget: 'APPROVALS',
    iconName: 'UserCheck',
    roles: STAFF_ROLES,
    description: 'Approve pending seat bookings'
  },
  {
    id: 'STUDENT_REQUESTS',
    label: 'Student Requests',
    shortLabel: 'Requests',
    kind: 'DASHBOARD',
    category: 'OPERATIONS',
    accent: 'sky',
    actionType: 'TAB',
    tabTarget: 'STUDENT_REQUESTS',
    iconName: 'Inbox',
    roles: STAFF_ROLES,
    description: 'Review incoming member requests'
  },
  {
    id: 'OMNI_SCAN',
    label: 'QR Omni Scanner',
    shortLabel: 'Scan QR',
    kind: 'FORM',
    category: 'OPERATIONS',
    accent: 'indigo',
    actionType: 'TAB',
    tabTarget: 'OMNI_SCAN',
    iconName: 'Scan',
    roles: STAFF_ROLES,
    description: 'Verify member & seat QR codes'
  },
  {
    id: 'WHATSAPP_DISPATCH',
    label: 'WhatsApp Dispatch',
    shortLabel: 'WhatsApp',
    kind: 'FORM',
    category: 'OPERATIONS',
    accent: 'emerald',
    actionType: 'TAB',
    tabTarget: 'WHATSAPP_DISPATCH',
    iconName: 'MessageCircle',
    roles: STAFF_ROLES,
    description: 'Send WhatsApp reminders & alerts'
  },
  {
    id: 'FORM_BROADCAST',
    label: 'Broadcast Notice',
    shortLabel: 'Notice',
    kind: 'FORM',
    category: 'OPERATIONS',
    accent: 'amber',
    actionType: 'BROADCAST',
    iconName: 'Megaphone',
    roles: STAFF_ROLES,
    description: 'Publish notice to all members'
  },
  {
    id: 'IDENTITY_VERIFICATION',
    label: 'Identity Verifier',
    shortLabel: 'Verify ID',
    kind: 'FORM',
    category: 'OPERATIONS',
    accent: 'emerald',
    actionType: 'TAB',
    tabTarget: 'IDENTITY_VERIFICATION',
    iconName: 'ShieldCheck',
    roles: STAFF_ROLES,
    description: 'Verify member cards & slips'
  },
  {
    id: 'ADMIN_OPERATIONS',
    label: 'Admin Operations',
    shortLabel: 'Ops Hub',
    kind: 'DASHBOARD',
    category: 'OPERATIONS',
    accent: 'violet',
    actionType: 'TAB',
    tabTarget: 'ADMIN_OPERATIONS',
    iconName: 'Sliders',
    roles: STAFF_ROLES,
    description: 'Batch operations & quick controls'
  },

  // ================= SEATS & REGISTRY =================
  {
    id: 'AVAILABILITY',
    label: 'Seat Grid & Vacancy',
    shortLabel: 'Seats',
    kind: 'DASHBOARD',
    category: 'SEATS',
    accent: 'emerald',
    actionType: 'TAB',
    tabTarget: 'AVAILABILITY',
    iconName: 'Grid',
    roles: ALL_ROLES,
    description: 'Interactive cabin & seat map'
  },
  {
    id: 'ALLOCATION',
    label: 'Seat Allocation',
    shortLabel: 'Allocate',
    kind: 'FORM',
    category: 'SEATS',
    accent: 'cyan',
    actionType: 'TAB',
    tabTarget: 'ALLOCATION',
    iconName: 'ArrowLeftRight',
    roles: STAFF_ROLES,
    description: 'Assign, shift & link seats',
    govLockKey: 'adminManualSeatpagelock'
  },
  {
    id: 'FLEXIBLE_BOOKING',
    label: 'Flexible Booking Form',
    shortLabel: 'Flex Slot',
    kind: 'FORM',
    category: 'SEATS',
    accent: 'teal',
    actionType: 'TAB',
    tabTarget: 'FLEXIBLE_BOOKING',
    iconName: 'Calendar',
    roles: ALL_ROLES,
    description: 'Hourly & custom slot booking'
  },
  {
    id: 'VACANCY_AUDIT_REPORT',
    label: 'Vacancy & Expiry Audit',
    shortLabel: 'Vacancy Audit',
    kind: 'DASHBOARD',
    category: 'SEATS',
    accent: 'rose',
    actionType: 'TAB',
    tabTarget: 'VACANCY_AUDIT_REPORT',
    iconName: 'FileText',
    roles: STAFF_ROLES,
    description: 'Print & Excel vacancy report'
  },
  {
    id: 'SEAT_AUDIT',
    label: 'Seat Audit Check',
    shortLabel: 'Seat Check',
    kind: 'DASHBOARD',
    category: 'SEATS',
    accent: 'indigo',
    actionType: 'TAB',
    tabTarget: 'SEAT_AUDIT',
    iconName: 'SearchCheck',
    roles: STAFF_ROLES,
    description: 'Cross-check active seat registry'
  },
  {
    id: 'SEAT_HISTORY',
    label: 'Seat History Logs',
    shortLabel: 'Seat Logs',
    kind: 'DASHBOARD',
    category: 'SEATS',
    accent: 'indigo',
    actionType: 'TAB',
    tabTarget: 'SEAT_HISTORY',
    iconName: 'History',
    roles: STAFF_ROLES,
    description: 'Historic seat shift & audit trail'
  },
  {
    id: 'LAYOUT',
    label: 'Cabin Floor Layout',
    shortLabel: 'Floor Map',
    kind: 'FORM',
    category: 'SEATS',
    accent: 'teal',
    actionType: 'TAB',
    tabTarget: 'LAYOUT',
    iconName: 'Layers',
    roles: OWNER_MASTER_ROLES,
    description: 'Build & arrange cabin architecture'
  },
  {
    id: 'SEATS_ID',
    label: 'Seat QR Label Gen',
    shortLabel: 'Seat QRs',
    kind: 'FORM',
    category: 'SEATS',
    accent: 'cyan',
    actionType: 'TAB',
    tabTarget: 'SEATS_ID',
    iconName: 'QrCode',
    roles: OWNER_MASTER_ROLES,
    description: 'Generate & print seat QR labels'
  },

  // ================= MEMBERS & BILLING =================
  {
    id: 'MEMBERS',
    label: 'Member Directory',
    shortLabel: 'Members',
    kind: 'DASHBOARD',
    category: 'MEMBERS',
    accent: 'sky',
    actionType: 'TAB',
    tabTarget: 'MEMBERS',
    iconName: 'Users',
    roles: STAFF_ROLES,
    description: 'Full student registry & search',
    govLockKey: 'registrypagelock'
  },
  {
    id: 'MEMBERSHIP_HUB',
    label: 'Activation & Renewal',
    shortLabel: 'Activate',
    kind: 'FORM',
    category: 'MEMBERS',
    accent: 'cyan',
    actionType: 'TAB',
    tabTarget: 'MEMBERSHIP_HUB',
    iconName: 'RefreshCw',
    roles: STAFF_ROLES,
    description: 'Activate membership & assign plan'
  },
  {
    id: 'MEMBERSHIP_EDIT',
    label: 'Membership Plan Editor',
    shortLabel: 'Edit Plan',
    kind: 'FORM',
    category: 'MEMBERS',
    accent: 'amber',
    actionType: 'TAB',
    tabTarget: 'MEMBERSHIP_EDIT',
    iconName: 'Edit3',
    roles: STAFF_ROLES,
    description: 'Modify dates, fees & shifts'
  },
  {
    id: 'FEE_INSTALLMENTS',
    label: 'Fee Installments',
    shortLabel: 'Fees',
    kind: 'DASHBOARD',
    category: 'MEMBERS',
    accent: 'amber',
    actionType: 'TAB',
    tabTarget: 'FEE_INSTALLMENTS',
    iconName: 'Coins',
    roles: STAFF_ROLES,
    description: 'Pending installments & dues ledger'
  },
  {
    id: 'EXPIRY',
    label: 'Expiry Monitor',
    shortLabel: 'Expiry',
    kind: 'DASHBOARD',
    category: 'MEMBERS',
    accent: 'rose',
    actionType: 'TAB',
    tabTarget: 'EXPIRY',
    iconName: 'Clock',
    roles: STAFF_ROLES,
    description: 'Expiring & overdue memberships'
  },
  {
    id: 'RECEIPTS',
    label: 'Receipt Ledger',
    shortLabel: 'Receipts',
    kind: 'DASHBOARD',
    category: 'MEMBERS',
    accent: 'sky',
    actionType: 'TAB',
    tabTarget: 'RECEIPTS',
    iconName: 'BookOpen',
    roles: STAFF_ROLES,
    description: 'Payment slips & receipt book'
  },
  {
    id: 'ALL_MEMBER_CARDS',
    label: 'All Member ID Cards',
    shortLabel: 'ID Cards',
    kind: 'DASHBOARD',
    category: 'MEMBERS',
    accent: 'indigo',
    actionType: 'TAB',
    tabTarget: 'ALL_MEMBER_CARDS',
    iconName: 'CreditCard',
    roles: STAFF_ROLES,
    description: 'Print grid of all student ID cards'
  },
  {
    id: 'MESSENGER',
    label: 'Member Messenger',
    shortLabel: 'Messages',
    kind: 'FORM',
    category: 'MEMBERS',
    accent: 'sky',
    actionType: 'TAB',
    tabTarget: 'MESSENGER',
    iconName: 'MessageSquare',
    roles: ALL_ROLES,
    description: 'Direct notices & member chat',
    govLockKey: 'messangerpagelock'
  },

  // ================= FINANCE & CLOUD =================
  {
    id: 'FINANCE',
    label: 'Revenue Analytics',
    shortLabel: 'Finance',
    kind: 'DASHBOARD',
    category: 'FINANCE_CLOUD',
    accent: 'violet',
    actionType: 'TAB',
    tabTarget: 'FINANCE',
    iconName: 'TrendingUp',
    roles: STAFF_ROLES,
    description: 'Income & collection analytics'
  },
  {
    id: 'ONLINE_SYNC_DASHBOARD',
    label: 'Live Online Sync Hub',
    shortLabel: 'Live Sync',
    kind: 'DASHBOARD',
    category: 'FINANCE_CLOUD',
    accent: 'emerald',
    actionType: 'TAB',
    tabTarget: 'ONLINE_SYNC_DASHBOARD',
    iconName: 'Activity',
    roles: STAFF_ROLES,
    description: 'Real-time cloud sync telemetry'
  },
  {
    id: 'BACKUP_SYNC_HUB',
    label: 'Cloud Backup & Sync',
    shortLabel: 'Backup',
    kind: 'DASHBOARD',
    category: 'FINANCE_CLOUD',
    accent: 'sky',
    actionType: 'TAB',
    tabTarget: 'BACKUP_SYNC_HUB',
    iconName: 'UploadCloud',
    roles: STAFF_ROLES,
    description: 'Export, restore & sync snapshots'
  },

  // ================= GOVERNANCE & SYSTEM =================
  {
    id: 'GOVERNANCE',
    label: 'Access Governance',
    shortLabel: 'Access',
    kind: 'DASHBOARD',
    category: 'SYSTEM',
    accent: 'violet',
    actionType: 'TAB',
    tabTarget: 'GOVERNANCE',
    iconName: 'Lock',
    roles: STAFF_ROLES,
    description: 'Admin access & page guard controls',
    govLockKey: 'adminRegistryGuardpagelock'
  },
  {
    id: 'GOVERNANCE_MATRIX',
    label: 'Master Gov Matrix',
    shortLabel: 'Gov Matrix',
    kind: 'DASHBOARD',
    category: 'SYSTEM',
    accent: 'rose',
    actionType: 'TAB',
    tabTarget: 'GOVERNANCE_MATRIX',
    iconName: 'Command',
    roles: OWNER_MASTER_ROLES,
    description: 'Authority matrix & lock overrides'
  },
  {
    id: 'CONTROL_APP',
    label: 'App Feature Control',
    shortLabel: 'App Control',
    kind: 'FORM',
    category: 'SYSTEM',
    accent: 'slate',
    actionType: 'TAB',
    tabTarget: 'CONTROL_APP',
    iconName: 'SlidersHorizontal',
    roles: OWNER_MASTER_ROLES,
    description: 'Toggle modules & remote switches'
  },
  {
    id: 'SYSTEM_AUDIT',
    label: 'System Audit Logs',
    shortLabel: 'Audit Logs',
    kind: 'DASHBOARD',
    category: 'SYSTEM',
    accent: 'slate',
    actionType: 'TAB',
    tabTarget: 'SYSTEM_AUDIT',
    iconName: 'ClipboardList',
    roles: OWNER_MASTER_ROLES,
    description: 'Security & staff action trail'
  },
  {
    id: 'CUSTOMIZATION_HUB',
    label: 'UI Customization Hub',
    shortLabel: 'Customize',
    kind: 'FORM',
    category: 'SYSTEM',
    accent: 'violet',
    actionType: 'TAB',
    tabTarget: 'CUSTOMIZATION_HUB',
    iconName: 'Palette',
    roles: ALL_ROLES,
    description: 'Themes, widgets & deck styling'
  },
  {
    id: 'APP_PERFORMANCE',
    label: 'App Performance Engine',
    shortLabel: 'Performance',
    kind: 'DASHBOARD',
    category: 'SYSTEM',
    accent: 'cyan',
    actionType: 'TAB',
    tabTarget: 'APP_PERFORMANCE',
    iconName: 'Zap',
    roles: ALL_ROLES,
    description: 'FPS, cache & speed diagnostics'
  },
  {
    id: 'SETTINGS',
    label: 'System Settings',
    shortLabel: 'Settings',
    kind: 'FORM',
    category: 'SYSTEM',
    accent: 'slate',
    actionType: 'TAB',
    tabTarget: 'SETTINGS',
    iconName: 'Settings',
    roles: STAFF_ROLES,
    description: 'Bottom menu, DPI & master setup'
  },

  // ================= PERSONAL & PORTAL =================
  {
    id: 'STUDENT_SEAT_PORTAL',
    label: 'My Seat Portal',
    shortLabel: 'My Seat',
    kind: 'DASHBOARD',
    category: 'PERSONAL',
    accent: 'emerald',
    actionType: 'TAB',
    tabTarget: 'STUDENT_SEAT_PORTAL',
    iconName: 'Armchair',
    roles: [Role.USER],
    description: 'Seat status & shift details'
  },
  {
    id: 'MEMBERSHIP_EXTENSION',
    label: 'Renewal Request Form',
    shortLabel: 'Renew',
    kind: 'FORM',
    category: 'PERSONAL',
    accent: 'amber',
    actionType: 'TAB',
    tabTarget: 'MEMBERSHIP_EXTENSION',
    iconName: 'Zap',
    roles: [Role.USER],
    description: 'Submit membership extension'
  },
  {
    id: 'RECEIPT_DOWNLOAD',
    label: 'My Receipts',
    shortLabel: 'Receipts',
    kind: 'DASHBOARD',
    category: 'PERSONAL',
    accent: 'emerald',
    actionType: 'TAB',
    tabTarget: 'RECEIPT_DOWNLOAD',
    iconName: 'Receipt',
    roles: [Role.USER],
    description: 'Download payment receipts'
  },
  {
    id: 'PERSONAL_ID',
    label: 'Digital ID Card',
    shortLabel: 'My ID',
    kind: 'DASHBOARD',
    category: 'PERSONAL',
    accent: 'indigo',
    actionType: 'TAB',
    tabTarget: 'PERSONAL_ID',
    iconName: 'IdCard',
    roles: ALL_ROLES,
    description: 'Your library QR identity pass'
  },
  {
    id: 'MY_PROFILE',
    label: 'My Profile & Pass',
    shortLabel: 'Profile',
    kind: 'DASHBOARD',
    category: 'PERSONAL',
    accent: 'teal',
    actionType: 'TAB',
    tabTarget: 'MY_PROFILE',
    iconName: 'User',
    roles: ALL_ROLES,
    description: 'Personal details & account info'
  }
];

const LEGACY_DEFAULT_STAFF_SLOTS = [
  'DASHBOARD',
  'AVAILABILITY',
  'FORM_ADD_MEMBER',
  'MEMBERSHIP_HUB',
  'DAILY_TASKS'
];

export const DEFAULT_STAFF_SLOT_IDS = [
  'DASHBOARD',
  'AVAILABILITY',
  'FORM_ADD_MEMBER',
  'DAILY_TASKS'
];

export const DEFAULT_USER_SLOT_IDS = [
  'DASHBOARD',
  'STUDENT_SEAT_PORTAL',
  'PERSONAL_ID',
  'MEMBERSHIP_EXTENSION'
];

export function getDefaultBottomNavConfig(role?: Role): BottomNavConfig {
  const isMember = role === Role.USER;
  return {
    enabled: true,
    showOnDesktop: false,
    showLabels: true,
    compact: false,
    showMenuButton: true,
    slotIds: isMember ? [...DEFAULT_USER_SLOT_IDS] : [...DEFAULT_STAFF_SLOT_IDS]
  };
}

export function getCatalogForRole(
  role?: Role,
  appSettings?: AppSettings | null
): BottomNavCatalogItem[] {
  const effectiveRole = role || Role.ADMIN;
  const gov = appSettings?.gov;
  const isRestrictedRole = effectiveRole === Role.USER || effectiveRole === Role.ADMIN;

  return BOTTOM_NAV_CATALOG.filter((item) => {
    if (!item.roles.includes(effectiveRole)) return false;
    if (item.govLockKey && isRestrictedRole && gov?.[item.govLockKey] === true) {
      return false;
    }
    return true;
  });
}

export function loadBottomNavConfig(role?: Role): BottomNavConfig {
  const fallback = getDefaultBottomNavConfig(role);
  try {
    const raw = localStorage.getItem(BOTTOM_NAV_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    const allowedIds = new Set(getCatalogForRole(role).map((i) => i.id));
    const showMenuButton =
      typeof parsed.showMenuButton === 'boolean' ? parsed.showMenuButton : true;

    let parsedSlots: string[] = Array.isArray(parsed.slotIds)
      ? parsed.slotIds
          .filter((id: unknown): id is string => typeof id === 'string' && allowedIds.has(id))
          .slice(0, 5)
      : fallback.slotIds;

    // Smoothly migrate unmodified legacy 5-slot staff default to clean 4 quick slots + Menu = 5 dock tabs
    if (
      parsed.showMenuButton === undefined &&
      parsedSlots.length === LEGACY_DEFAULT_STAFF_SLOTS.length &&
      parsedSlots.every((id, i) => id === LEGACY_DEFAULT_STAFF_SLOTS[i])
    ) {
      parsedSlots = [...DEFAULT_STAFF_SLOT_IDS];
    }

    return {
      enabled: typeof parsed.enabled === 'boolean' ? parsed.enabled : true,
      showOnDesktop: typeof parsed.showOnDesktop === 'boolean' ? parsed.showOnDesktop : false,
      showLabels: typeof parsed.showLabels === 'boolean' ? parsed.showLabels : true,
      compact: typeof parsed.compact === 'boolean' ? parsed.compact : false,
      showMenuButton,
      slotIds: parsedSlots.length >= 2 ? parsedSlots : fallback.slotIds
    };
  } catch {
    return fallback;
  }
}

export function saveBottomNavConfig(config: BottomNavConfig): void {
  try {
    localStorage.setItem(BOTTOM_NAV_STORAGE_KEY, JSON.stringify(config));
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(BOTTOM_NAV_CHANGED_EVENT, { detail: config }));
    }
  } catch {}
}

export function resolveBottomNavItems(
  config: BottomNavConfig,
  role?: Role,
  appSettings?: AppSettings | null
): BottomNavCatalogItem[] {
  const catalog = getCatalogForRole(role, appSettings);
  const byId = new Map(catalog.map((c) => [c.id, c]));
  const items = config.slotIds
    .map((id) => byId.get(id))
    .filter((i): i is BottomNavCatalogItem => Boolean(i))
    .slice(0, 5);
  if (items.length > 0) return items;
  return getDefaultBottomNavConfig(role)
    .slotIds.map((id) => byId.get(id))
    .filter((i): i is BottomNavCatalogItem => Boolean(i));
}

export function isBottomNavVisibleForViewport(
  config: BottomNavConfig,
  windowWidth: number
): boolean {
  if (!config.enabled) return false;
  if (config.showOnDesktop) return true;
  return windowWidth < 1024;
}

export function dispatchCloseBottomSheets(source: 'CLOUD_SYNC' | 'BOTTOM_MENU' | 'HOME_RESET'): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent(CLOSE_BOTTOM_SHEETS_EVENT, { detail: { source } })
    );
  }
}
