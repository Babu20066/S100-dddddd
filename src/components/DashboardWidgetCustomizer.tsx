import React, { useState } from 'react';
import { 
  Sliders, Eye, EyeOff, RotateCcw, Check, Sparkles, X, 
  BarChart3, Grid, Wifi, Megaphone, Zap, DollarSign, 
  Clock, AlertTriangle, Users, BookOpen, ShieldCheck, Activity,
  ArrowUp, ArrowDown, ChevronsUp, ChevronsDown, GripVertical,
  ListOrdered, ArrowUpDown, Search, Layers, Coins
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { AppTheme } from '../../UI';

export type WidgetKey = 
  | 'keyMetrics'
  | 'cabinMap'
  | 'wifiStatus'
  | 'broadcastAlerts'
  | 'quickActions'
  | 'revenuePortfolio'
  | 'todayLedger'
  | 'feeInstallments'
  | 'extensionQueue'
  | 'expiredRegistry'
  | 'activeNodes'
  | 'ownerDiagnostics'
  | 'receiptBooksWidget';

export interface DashboardWidgetConfig {
  keyMetrics: boolean;
  quickActions: boolean;
  cabinMap: boolean;
  wifiStatus: boolean;
  broadcastAlerts: boolean;
  revenuePortfolio: boolean;
  todayLedger: boolean;
  feeInstallments: boolean;
  extensionQueue: boolean;
  expiredRegistry: boolean;
  activeNodes: boolean;
  ownerDiagnostics: boolean;
  receiptBooksWidget: boolean;
  order?: WidgetKey[];
}

export const DEFAULT_DASHBOARD_WIDGET_ORDER: WidgetKey[] = [
  'keyMetrics',
  'cabinMap',
  'wifiStatus',
  'broadcastAlerts',
  'quickActions',
  'revenuePortfolio',
  'todayLedger',
  'feeInstallments',
  'extensionQueue',
  'expiredRegistry',
  'activeNodes',
  'ownerDiagnostics',
  'receiptBooksWidget',
];

export const DEFAULT_DASHBOARD_WIDGET_CONFIG: DashboardWidgetConfig = {
  keyMetrics: true,
  quickActions: true,
  cabinMap: true,
  wifiStatus: true,
  broadcastAlerts: true,
  revenuePortfolio: true,
  todayLedger: true,
  feeInstallments: true,
  extensionQueue: true,
  expiredRegistry: true,
  activeNodes: true,
  ownerDiagnostics: true,
  receiptBooksWidget: true,
  order: [...DEFAULT_DASHBOARD_WIDGET_ORDER],
};

const STORAGE_KEY = 'super100_custom_dashboard_widgets_v4';

export const getCleanWidgetOrder = (customOrder?: WidgetKey[]): WidgetKey[] => {
  if (!customOrder || !Array.isArray(customOrder)) return [...DEFAULT_DASHBOARD_WIDGET_ORDER];
  const validKeys = new Set(DEFAULT_DASHBOARD_WIDGET_ORDER);
  const result: WidgetKey[] = [];
  
  for (const k of customOrder) {
    if (validKeys.has(k as WidgetKey) && !result.includes(k as WidgetKey)) {
      result.push(k as WidgetKey);
    }
  }
  
  for (const k of DEFAULT_DASHBOARD_WIDGET_ORDER) {
    if (!result.includes(k)) {
      result.push(k);
    }
  }
  
  return result;
};

export const getCachedDashboardWidgetConfig = (): DashboardWidgetConfig => {
  try {
    const saved = localStorage.getItem(STORAGE_KEY) || localStorage.getItem('super100_custom_dashboard_widgets_v3');
    if (saved) {
      const parsed = JSON.parse(saved);
      const order = getCleanWidgetOrder(parsed.order);
      return { ...DEFAULT_DASHBOARD_WIDGET_CONFIG, ...parsed, order };
    }
  } catch (e) {
    console.error('Failed to read cached dashboard config', e);
  }
  return { ...DEFAULT_DASHBOARD_WIDGET_CONFIG, order: [...DEFAULT_DASHBOARD_WIDGET_ORDER] };
};

export const saveCachedDashboardWidgetConfig = (config: DashboardWidgetConfig): void => {
  try {
    const cleanConfig: DashboardWidgetConfig = {
      ...config,
      order: getCleanWidgetOrder(config.order)
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(cleanConfig));
  } catch (e) {
    console.error('Failed to save dashboard config', e);
  }
};

export interface WidgetItemMeta {
  key: WidgetKey;
  title: string;
  hindiTitle: string;
  desc: string;
  icon: React.ElementType;
  iconColor: string;
  iconBg: string;
  category: 'ANALYTICS' | 'OPERATIONS' | 'FINANCIAL' | 'ALERTS';
}

export const WIDGET_DEFINITIONS: WidgetItemMeta[] = [
  {
    key: 'keyMetrics',
    title: 'Key Analytics Stat Cards',
    hindiTitle: 'मुख्य मेट्रिक्स कार्ड्स (Live Analytics)',
    desc: 'Total members, active seats, revenue & occupancy counters',
    icon: BarChart3,
    iconColor: 'text-emerald-500',
    iconBg: 'bg-emerald-500/10',
    category: 'ANALYTICS'
  },
  {
    key: 'cabinMap',
    title: 'Live Cabin Seat Mini Map',
    hindiTitle: 'केबिन सीट मैप (Live Physical Seat Map)',
    desc: 'Live interactive overview of all cabin seat statuses',
    icon: Grid,
    iconColor: 'text-brand-500',
    iconBg: 'bg-brand-500/10',
    category: 'OPERATIONS'
  },
  {
    key: 'wifiStatus',
    title: 'Wireless Hotspot Monitor',
    hindiTitle: 'लाइव वाईफाई नेटवर्क कार्ड (Live WiFi)',
    desc: 'Broadcasted WiFi SSIDs and passwords for members',
    icon: Wifi,
    iconColor: 'text-emerald-400',
    iconBg: 'bg-emerald-500/10',
    category: 'OPERATIONS'
  },
  {
    key: 'broadcastAlerts',
    title: 'Broadcasts & Notice Board',
    hindiTitle: 'सूचना व प्रसारण बोर्ड (Notice Board)',
    desc: 'Important announcements and alerts for members and staff',
    icon: Megaphone,
    iconColor: 'text-amber-500',
    iconBg: 'bg-amber-500/10',
    category: 'ALERTS'
  },
  {
    key: 'quickActions',
    title: 'Executive Quick Launchers',
    hindiTitle: 'त्वरित कार्य मेनू (Quick Actions)',
    desc: 'Instant admission, seat allocation, WiFi & sync buttons',
    icon: Zap,
    iconColor: 'text-orange-500',
    iconBg: 'bg-orange-500/10',
    category: 'OPERATIONS'
  },
  {
    key: 'revenuePortfolio',
    title: 'Revenue Analytics Portfolio',
    hindiTitle: 'राजस्व और आय विश्लेषण (Revenue Portfolio)',
    desc: 'Financial chart matrix (Daily, Monthly, Yearly & Range breakdown)',
    icon: Activity,
    iconColor: 'text-indigo-500',
    iconBg: 'bg-indigo-500/10',
    category: 'FINANCIAL'
  },
  {
    key: 'todayLedger',
    title: "Today's Ledger & Active Node Matrix",
    hindiTitle: 'आज का लेजर व एक्टिव नोड्स मैट्रिक्स (Combined Console)',
    desc: 'Combined real-time collections, live active workstation nodes & entry operator tracking',
    icon: DollarSign,
    iconColor: 'text-blue-500',
    iconBg: 'bg-blue-500/10',
    category: 'FINANCIAL'
  },
  {
    key: 'feeInstallments',
    title: 'Fee Installments & Dues Ledger',
    hindiTitle: 'किश्त व बकाया बहीखाता (Fee Installments & Dues)',
    desc: 'Pending dues, next installment due dates, quick pay & payment reminders',
    icon: Coins,
    iconColor: 'text-amber-500',
    iconBg: 'bg-amber-500/10',
    category: 'FINANCIAL'
  },
  {
    key: 'extensionQueue',
    title: 'Extension Request Queue',
    hindiTitle: 'रिन्यूअल / एक्सटेंशन अनुरोध (Extension Queue)',
    desc: 'Pending membership days extension and renewals',
    icon: Clock,
    iconColor: 'text-amber-500',
    iconBg: 'bg-amber-500/10',
    category: 'ALERTS'
  },
  {
    key: 'expiredRegistry',
    title: 'Expired Membership Sentinel',
    hindiTitle: 'समाप्त सदस्यता सूची (Expired Registry)',
    desc: 'Members whose plans have expired and need renewal',
    icon: AlertTriangle,
    iconColor: 'text-red-500',
    iconBg: 'bg-red-500/10',
    category: 'ALERTS'
  },
  {
    key: 'activeNodes',
    title: 'Active Seat Nodes & Occupants',
    hindiTitle: 'सक्रिय सीट नोड्स व सदस्य (Active Nodes)',
    desc: 'Live occupant allocations and real-time seat assignment feed',
    icon: Users,
    iconColor: 'text-indigo-500',
    iconBg: 'bg-indigo-500/10',
    category: 'OPERATIONS'
  },
  {
    key: 'ownerDiagnostics',
    title: 'Financial & Member Health Matrix',
    hindiTitle: 'मालिक वित्तीय व सदस्य स्वास्थ्य (Health Matrix)',
    desc: 'Executive summary metrics for Owner / Super Admin',
    icon: ShieldCheck,
    iconColor: 'text-purple-500',
    iconBg: 'bg-purple-500/10',
    category: 'ANALYTICS'
  },
  {
    key: 'receiptBooksWidget',
    title: 'Receipt Book Register',
    hindiTitle: 'रसीद बुक प्रबंधन रजिस्टर (Receipt Books)',
    desc: 'Active physical and digital receipt book stacks',
    icon: BookOpen,
    iconColor: 'text-emerald-600',
    iconBg: 'bg-emerald-600/10',
    category: 'FINANCIAL'
  },
];

interface DashboardWidgetCustomizerModalProps {
  isOpen: boolean;
  onClose: () => void;
  config: DashboardWidgetConfig;
  onChange: (newConfig: DashboardWidgetConfig) => void;
  theme: AppTheme;
}

export const DashboardWidgetCustomizerModal: React.FC<DashboardWidgetCustomizerModalProps> = ({
  isOpen,
  onClose,
  config,
  onChange,
  theme
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [draggedKey, setDraggedKey] = useState<WidgetKey | null>(null);
  const [activeTab, setActiveTab] = useState<'ALL' | 'SEQUENCE'>('ALL');

  const isDark = theme === 'DARK' || theme === 'LUXURY' || theme === 'ROYAL';

  if (!isOpen) return null;

  const currentOrder = getCleanWidgetOrder(config.order);
  const activeCount = DEFAULT_DASHBOARD_WIDGET_ORDER.filter(k => config[k]).length;
  const totalCount = DEFAULT_DASHBOARD_WIDGET_ORDER.length;

  // Lookup map for fast meta access
  const widgetMetaMap = new Map<WidgetKey, WidgetItemMeta>();
  WIDGET_DEFINITIONS.forEach(w => widgetMetaMap.set(w.key, w));

  // Ordered list of widget metadata items
  const orderedItems: WidgetItemMeta[] = currentOrder
    .map(key => widgetMetaMap.get(key)!)
    .filter(Boolean);

  // Filtered by search if active
  const displayedItems = orderedItems.filter(item => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      item.title.toLowerCase().includes(q) ||
      item.hindiTitle.toLowerCase().includes(q) ||
      item.desc.toLowerCase().includes(q) ||
      item.category.toLowerCase().includes(q)
    );
  });

  const toggleWidget = (key: WidgetKey) => {
    const updated: DashboardWidgetConfig = { 
      ...config, 
      [key]: !config[key],
      order: currentOrder
    };
    onChange(updated);
    saveCachedDashboardWidgetConfig(updated);
  };

  const setAll = (enabled: boolean) => {
    const updated: DashboardWidgetConfig = { ...config, order: currentOrder };
    DEFAULT_DASHBOARD_WIDGET_ORDER.forEach(k => {
      updated[k] = enabled;
    });
    onChange(updated);
    saveCachedDashboardWidgetConfig(updated);
  };

  const moveWidget = (key: WidgetKey, direction: 'UP' | 'DOWN' | 'TOP' | 'BOTTOM') => {
    const index = currentOrder.indexOf(key);
    if (index === -1) return;

    const newOrder = [...currentOrder];
    
    if (direction === 'UP' && index > 0) {
      const temp = newOrder[index - 1];
      newOrder[index - 1] = newOrder[index];
      newOrder[index] = temp;
    } else if (direction === 'DOWN' && index < newOrder.length - 1) {
      const temp = newOrder[index + 1];
      newOrder[index + 1] = newOrder[index];
      newOrder[index] = temp;
    } else if (direction === 'TOP') {
      newOrder.splice(index, 1);
      newOrder.unshift(key);
    } else if (direction === 'BOTTOM') {
      newOrder.splice(index, 1);
      newOrder.push(key);
    }

    const updated: DashboardWidgetConfig = {
      ...config,
      order: newOrder
    };
    onChange(updated);
    saveCachedDashboardWidgetConfig(updated);
  };

  const moveActiveToTop = () => {
    const activeKeys = currentOrder.filter(k => config[k]);
    const inactiveKeys = currentOrder.filter(k => !config[k]);
    const newOrder = [...activeKeys, ...inactiveKeys];

    const updated: DashboardWidgetConfig = {
      ...config,
      order: newOrder
    };
    onChange(updated);
    saveCachedDashboardWidgetConfig(updated);
  };

  const resetOrder = () => {
    const updated: DashboardWidgetConfig = {
      ...config,
      order: [...DEFAULT_DASHBOARD_WIDGET_ORDER]
    };
    onChange(updated);
    saveCachedDashboardWidgetConfig(updated);
  };

  const resetDefault = () => {
    onChange(DEFAULT_DASHBOARD_WIDGET_CONFIG);
    saveCachedDashboardWidgetConfig(DEFAULT_DASHBOARD_WIDGET_CONFIG);
  };

  const handleDrop = (targetKey: WidgetKey) => {
    if (!draggedKey || draggedKey === targetKey) return;

    const sourceIdx = currentOrder.indexOf(draggedKey);
    const targetIdx = currentOrder.indexOf(targetKey);

    if (sourceIdx === -1 || targetIdx === -1) return;

    const newOrder = [...currentOrder];
    newOrder.splice(sourceIdx, 1);
    newOrder.splice(targetIdx, 0, draggedKey);

    const updated: DashboardWidgetConfig = {
      ...config,
      order: newOrder
    };
    onChange(updated);
    saveCachedDashboardWidgetConfig(updated);
    setDraggedKey(null);
  };

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/75 backdrop-blur-md">
        <motion.div
          initial={{ opacity: 0, scale: 0.95, y: 10 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 10 }}
          transition={{ duration: 0.2 }}
          className={`w-full max-w-2xl max-h-[92vh] rounded-3xl border shadow-2xl flex flex-col overflow-hidden ${
            isDark 
              ? 'bg-zinc-950 border-zinc-800 text-white' 
              : 'bg-white border-slate-200 text-slate-900'
          }`}
        >
          {/* Modal Header */}
          <div className="p-4 sm:p-5 border-b border-black/10 dark:border-white/10 flex items-center justify-between flex-shrink-0">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-2xl bg-brand-500/15 text-brand-500 border border-brand-500/20">
                <Sliders className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base sm:text-lg font-black uppercase tracking-tight flex items-center gap-2">
                  Customize Dashboard & Sequence
                  <span className="text-[9px] px-2 py-0.5 rounded-full bg-brand-500/15 text-brand-500 dark:text-brand-400 font-mono font-bold border border-brand-500/20">
                    {activeCount}/{totalCount} Active
                  </span>
                </h3>
                <p className="text-[10px] sm:text-xs text-slate-500 dark:text-slate-400 font-medium">
                  विजेट्स का क्रम (Sequence / Order ⬆️ ⬇️) बदलें और चालू/बंद करें। बदलाव तुरंत लागू होते हैं।
                </p>
              </div>
            </div>
            <button
              onClick={onClose}
              className="p-2 rounded-xl bg-black/5 dark:bg-white/5 hover:bg-black/10 dark:hover:bg-white/10 transition-all text-slate-400 hover:text-white cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Search & Sequence Toolbar */}
          <div className="px-4 py-2.5 bg-black/5 dark:bg-white/5 border-b border-black/5 dark:border-white/5 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2 text-xs flex-shrink-0">
            {/* Search Box */}
            <div className="relative flex-1 min-w-0 sm:min-w-[180px]">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search widgets (सर्च करें)..."
                className="w-full pl-8 pr-3 py-1.5 rounded-xl border border-black/10 dark:border-white/10 bg-white dark:bg-zinc-900 text-xs font-semibold focus:outline-none focus:border-brand-500 transition-all placeholder:text-slate-400"
              />
              {searchQuery && (
                <button 
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>

            {/* Quick Action Presets */}
            <div className="flex items-center gap-1.5 flex-wrap">
              <button
                type="button"
                onClick={resetOrder}
                title="Reset sequence to system default order"
                className="px-2.5 py-1.5 rounded-lg bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 border border-indigo-500/25 hover:bg-indigo-500/25 text-[10px] font-black uppercase flex items-center gap-1 transition-all cursor-pointer"
              >
                <ArrowUpDown className="w-3 h-3" />
                <span>Default Order (डिफ़ॉल्ट क्रम)</span>
              </button>

              <button
                type="button"
                onClick={moveActiveToTop}
                title="Move all enabled widgets to the top"
                className="px-2.5 py-1.5 rounded-lg bg-brand-500/15 text-brand-600 dark:text-brand-400 border border-brand-500/25 hover:bg-brand-500/25 text-[10px] font-black uppercase flex items-center gap-1 transition-all cursor-pointer"
              >
                <ChevronsUp className="w-3 h-3" />
                <span>Active First (चालू ऊपर)</span>
              </button>
            </div>
          </div>

          {/* Visibility Controls Bar */}
          <div className="px-4 py-2 bg-black/[0.02] dark:bg-white/[0.02] border-b border-black/5 dark:border-white/5 flex items-center justify-between gap-2 text-xs flex-shrink-0">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setAll(true)}
                className="px-2 py-1 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 hover:bg-emerald-500/20 text-[10px] font-black uppercase flex items-center gap-1 transition-all cursor-pointer"
              >
                <Eye className="w-3 h-3" />
                <span>Show All</span>
              </button>
              <button
                type="button"
                onClick={() => setAll(false)}
                className="px-2 py-1 rounded-lg bg-slate-500/10 text-slate-600 dark:text-slate-400 border border-slate-500/20 hover:bg-slate-500/20 text-[10px] font-black uppercase flex items-center gap-1 transition-all cursor-pointer"
              >
                <EyeOff className="w-3 h-3" />
                <span>Hide All</span>
              </button>
            </div>
            
            <button
              type="button"
              onClick={resetDefault}
              className="px-2 py-1 rounded-lg bg-brand-500/10 text-brand-500 hover:bg-brand-500/20 text-[10px] font-black uppercase flex items-center gap-1 transition-all cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Full Reset</span>
            </button>
          </div>

          {/* Widgets List with Sequence Reorder Controls */}
          <div className="p-3 sm:p-5 overflow-y-auto space-y-2.5 custom-scrollbar flex-1">
            {displayedItems.map((widget) => {
              const fullIndex = currentOrder.indexOf(widget.key);
              const isEnabled = Boolean(config[widget.key]);
              const Icon = widget.icon;
              const isFirst = fullIndex === 0;
              const isLast = fullIndex === currentOrder.length - 1;
              const isDragging = draggedKey === widget.key;

              return (
                <motion.div
                  layout
                  key={widget.key}
                  draggable
                  onDragStart={() => setDraggedKey(widget.key)}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => handleDrop(widget.key)}
                  onDragEnd={() => setDraggedKey(null)}
                  className={`p-2.5 sm:p-3 rounded-2xl border transition-all flex items-center justify-between gap-2.5 sm:gap-3 ${
                    isDragging ? 'opacity-40 border-dashed border-brand-500 scale-[0.98]' : ''
                  } ${
                    isEnabled
                      ? isDark
                        ? 'bg-brand-950/25 border-brand-500/35 shadow-sm'
                        : 'bg-brand-50/70 border-brand-200 shadow-sm'
                      : isDark
                        ? 'bg-zinc-900/40 border-zinc-800/80 opacity-60 hover:opacity-100'
                        : 'bg-slate-50/80 border-slate-200 opacity-60 hover:opacity-100'
                  }`}
                >
                  {/* Left: Sequence Rank & Drag / Reorder Controls */}
                  <div className="flex items-center gap-1 sm:gap-1.5 flex-shrink-0">
                    {/* Rank Badge */}
                    <div 
                      className={`w-7 h-7 rounded-xl flex items-center justify-center font-mono font-black text-xs shadow-xs ${
                        isEnabled
                          ? 'bg-brand-500 text-white shadow-brand-500/30'
                          : 'bg-slate-200 dark:bg-zinc-800 text-slate-500 dark:text-zinc-400'
                      }`}
                      title={`Current position on Dashboard: #${fullIndex + 1}`}
                    >
                      #{fullIndex + 1}
                    </div>

                    {/* Move Up / Down Buttons */}
                    <div className="flex flex-col gap-0.5">
                      <button
                        type="button"
                        disabled={isFirst}
                        onClick={(e) => {
                          e.stopPropagation();
                          moveWidget(widget.key, 'UP');
                        }}
                        title="Move widget 1 step UP (ऊपर ले जाएं)"
                        className={`p-1 rounded-md transition-all ${
                          isFirst 
                            ? 'opacity-20 cursor-not-allowed text-slate-400' 
                            : 'bg-black/5 dark:bg-white/10 hover:bg-brand-500 hover:text-white text-slate-600 dark:text-slate-300 active:scale-90 cursor-pointer'
                        }`}
                      >
                        <ArrowUp className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        disabled={isLast}
                        onClick={(e) => {
                          e.stopPropagation();
                          moveWidget(widget.key, 'DOWN');
                        }}
                        title="Move widget 1 step DOWN (नीचे ले जाएं)"
                        className={`p-1 rounded-md transition-all ${
                          isLast 
                            ? 'opacity-20 cursor-not-allowed text-slate-400' 
                            : 'bg-black/5 dark:bg-white/10 hover:bg-brand-500 hover:text-white text-slate-600 dark:text-slate-300 active:scale-90 cursor-pointer'
                        }`}
                      >
                        <ArrowDown className="w-3 h-3" />
                      </button>
                    </div>

                    {/* Quick Move to Top/Bottom */}
                    <div className="hidden sm:flex flex-col gap-0.5">
                      <button
                        type="button"
                        disabled={isFirst}
                        onClick={(e) => {
                          e.stopPropagation();
                          moveWidget(widget.key, 'TOP');
                        }}
                        title="Move directly to TOP (#1)"
                        className={`p-1 rounded-md transition-all ${
                          isFirst 
                            ? 'opacity-20 cursor-not-allowed text-slate-400' 
                            : 'bg-black/5 dark:bg-white/10 hover:bg-brand-500 hover:text-white text-slate-600 dark:text-slate-300 active:scale-90 cursor-pointer'
                        }`}
                      >
                        <ChevronsUp className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        disabled={isLast}
                        onClick={(e) => {
                          e.stopPropagation();
                          moveWidget(widget.key, 'BOTTOM');
                        }}
                        title="Move directly to BOTTOM (Last)"
                        className={`p-1 rounded-md transition-all ${
                          isLast 
                            ? 'opacity-20 cursor-not-allowed text-slate-400' 
                            : 'bg-black/5 dark:bg-white/10 hover:bg-brand-500 hover:text-white text-slate-600 dark:text-slate-300 active:scale-90 cursor-pointer'
                        }`}
                      >
                        <ChevronsDown className="w-3 h-3" />
                      </button>
                    </div>
                  </div>

                  {/* Middle: Widget Icon & Information */}
                  <div 
                    onClick={() => toggleWidget(widget.key)}
                    className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1 cursor-pointer select-none"
                  >
                    <div className={`p-2 sm:p-2.5 rounded-xl ${widget.iconBg} ${widget.iconColor} flex-shrink-0`}>
                      <Icon className="w-4 h-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <h4 className="text-xs sm:text-sm font-black uppercase tracking-tight truncate">
                          {widget.title}
                        </h4>
                        <span className="text-[8px] font-bold text-slate-400 truncate hidden md:inline">
                          • {widget.hindiTitle}
                        </span>
                      </div>
                      <p className="text-[10px] text-slate-500 dark:text-slate-400 font-medium line-clamp-1">
                        {widget.desc}
                      </p>
                    </div>
                  </div>

                  {/* Right: Toggle Switch */}
                  <div className="flex items-center gap-2 flex-shrink-0">
                    <span className={`text-[9px] font-black uppercase font-mono hidden sm:inline ${isEnabled ? 'text-emerald-500' : 'text-slate-400'}`}>
                      {isEnabled ? 'ACTIVE' : 'OFF'}
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleWidget(widget.key);
                      }}
                      aria-label={`Toggle ${widget.title}`}
                      className={`w-11 sm:w-12 h-6 rounded-full transition-colors relative p-0.5 flex items-center cursor-pointer ${
                        isEnabled ? 'bg-brand-500' : 'bg-slate-300 dark:bg-zinc-700'
                      }`}
                    >
                      <motion.div
                        layout
                        transition={{ type: 'spring', stiffness: 500, damping: 30 }}
                        className={`w-5 h-5 rounded-full bg-white shadow-md flex items-center justify-center ${
                          isEnabled ? 'ml-auto' : 'mr-auto'
                        }`}
                      >
                        {isEnabled && <Check className="w-3 h-3 text-brand-600 font-black" />}
                      </motion.div>
                    </button>
                  </div>
                </motion.div>
              );
            })}

            {displayedItems.length === 0 && (
              <div className="p-8 text-center text-slate-400 dark:text-slate-500">
                <Search className="w-8 h-8 mx-auto mb-2 opacity-50" />
                <p className="text-xs font-bold">No widgets match "{searchQuery}"</p>
              </div>
            )}
          </div>

          {/* Modal Footer */}
          <div className="p-3 sm:p-4 border-t border-black/10 dark:border-white/10 bg-black/5 dark:bg-white/5 flex items-center justify-between flex-shrink-0">
            <div className="flex items-center gap-1.5 text-[10px] font-bold text-slate-500 dark:text-slate-400">
              <Sparkles className="w-3.5 h-3.5 text-brand-400" />
              <span>क्रम (Order) व सेटिंग्स तुरंत सेव हो रहे हैं</span>
            </div>
            <button
              onClick={onClose}
              className="px-5 py-2 rounded-xl bg-brand-500 hover:bg-brand-600 text-white font-black text-xs uppercase tracking-wider transition-all shadow-md shadow-brand-500/20 active:scale-95 cursor-pointer"
            >
              Done (संपन्न)
            </button>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};

