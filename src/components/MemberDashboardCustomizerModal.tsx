import React, { useState, useMemo } from 'react';
import { 
  X, Check, RotateCcw, ArrowUp, ArrowDown, Eye, EyeOff, 
  Sparkles, Pin, PinOff, GripVertical, CheckCircle2, 
  Receipt, Armchair, Wifi, ShieldCheck, BarChart3, Globe, 
  Layers, Zap, History, Search, ArrowUpToLine, HelpCircle
} from 'lucide-react';
import { LucideIcon } from 'lucide-react';
import { useBackHandler } from '../utils/navigationManager';

export type MemberModuleKey = 
  | 'recentReceipts'
  | 'activeBooking'
  | 'wifiHotspots'
  | 'identityVault'
  | 'presenceAnalytics'
  | 'authorityLinks'
  | 'quickServices'
  | 'elitePerks'
  | 'activityLogs';

export interface MemberModuleMeta {
  id: MemberModuleKey;
  title: string;
  hindiTitle: string;
  desc: string;
  category: 'CORE' | 'FINANCIAL' | 'SERVICES' | 'ANALYTICS';
  icon: LucideIcon;
  iconBg: string;
  iconColor: string;
  recommended?: boolean;
}

export const MEMBER_MODULE_DEFINITIONS: MemberModuleMeta[] = [
  {
    id: 'recentReceipts',
    title: 'Recent Receipts',
    hindiTitle: 'हालिया रसीदें (Membership Dossier)',
    desc: 'Official authorized record, receipt token #, cash/digital split, validity dates, and digital token QR reveal',
    category: 'FINANCIAL',
    icon: Receipt,
    iconBg: 'bg-emerald-500/10 dark:bg-emerald-500/20',
    iconColor: 'text-emerald-500',
    recommended: true,
  },
  {
    id: 'activeBooking',
    title: 'Active Booking Status',
    hindiTitle: 'सक्रिय बुकिंग स्थिति (Live Node Hub)',
    desc: 'Physical seat assignment, real-time expiry countdown timer, pulse status, relocate scanner, and vacant seats portal',
    category: 'CORE',
    icon: Armchair,
    iconBg: 'bg-brand-500/10 dark:bg-brand-500/20',
    iconColor: 'text-brand-500',
    recommended: true,
  },
  {
    id: 'wifiHotspots',
    title: 'Live WiFi Hotspots',
    hindiTitle: 'हाई-स्पीड वाईफाई क्रेडेंशियल्स (5GHz Hotspots)',
    desc: 'Active 5.0 GHz workspace network SSIDs, secured credentials, and 1-click password copy',
    category: 'SERVICES',
    icon: Wifi,
    iconBg: 'bg-teal-500/10 dark:bg-teal-500/20',
    iconColor: 'text-teal-500',
  },
  {
    id: 'identityVault',
    title: 'Identity & Receipt Vault',
    hindiTitle: 'पहचान और रसीद वॉल्ट (Security Matrix)',
    desc: 'Encrypted tactical token card, dual member QR + receipt QR verification, and download vault card',
    category: 'CORE',
    icon: ShieldCheck,
    iconBg: 'bg-indigo-500/10 dark:bg-indigo-500/20',
    iconColor: 'text-indigo-500',
  },
  {
    id: 'presenceAnalytics',
    title: 'Presence Analytics',
    hindiTitle: 'उपस्थिति मैट्रिक्स (7-Day Attendance)',
    desc: '7-day activity chart, daily presence hours, peak day indicator, and consistency score',
    category: 'ANALYTICS',
    icon: BarChart3,
    iconBg: 'bg-blue-500/10 dark:bg-blue-500/20',
    iconColor: 'text-blue-500',
  },
  {
    id: 'authorityLinks',
    title: 'Authority Command Links',
    hindiTitle: 'प्रशासन संपर्क (Admin & Desk Support)',
    desc: 'Direct one-touch phone dialers to the Activation Admin and Official Library Management Desk',
    category: 'SERVICES',
    icon: Globe,
    iconBg: 'bg-purple-500/10 dark:bg-purple-500/20',
    iconColor: 'text-purple-500',
  },
  {
    id: 'quickServices',
    title: 'Quick Workspace Services',
    hindiTitle: 'त्वरित सेवाएं (Instant Action Hub)',
    desc: 'One-tap launch shortcuts for Vacant Seats Portal, Receipt Downloads, Identity Card, and AI Study Assistant',
    category: 'SERVICES',
    icon: Layers,
    iconBg: 'bg-amber-500/10 dark:bg-amber-500/20',
    iconColor: 'text-amber-500',
  },
  {
    id: 'elitePerks',
    title: 'Elite Perks & Renewals',
    hindiTitle: 'सदस्यता प्लान ऑफर्स (Subscription Matrix)',
    desc: 'Special extension perks and pricing tiers for Quarterly, Semi-Annual, and Annual Elite renewals',
    category: 'SERVICES',
    icon: Zap,
    iconBg: 'bg-amber-500/10 dark:bg-amber-500/20',
    iconColor: 'text-amber-500',
  },
  {
    id: 'activityLogs',
    title: 'Personal Activity Logs',
    hindiTitle: 'गतिविधि लॉग्स (Live Activity Matrix)',
    desc: 'Real-time chronological timeline of seat occupancy, check-in history, and member events',
    category: 'ANALYTICS',
    icon: History,
    iconBg: 'bg-emerald-500/10 dark:bg-emerald-500/20',
    iconColor: 'text-emerald-500',
  },
];

export const DEFAULT_MEMBER_PINNED_MODULES: MemberModuleKey[] = [
  'recentReceipts',
  'activeBooking'
];

interface MemberDashboardCustomizerModalProps {
  isOpen: boolean;
  onClose: () => void;
  pinnedModuleIds: MemberModuleKey[];
  onSave: (pinnedIds: MemberModuleKey[]) => void;
  theme: string;
}

export const MemberDashboardCustomizerModal: React.FC<MemberDashboardCustomizerModalProps> = ({
  isOpen,
  onClose,
  pinnedModuleIds,
  onSave,
  theme,
}) => {
  useBackHandler(isOpen, onClose, 38, 'memberDashboardCustomizer');

  // Maintain local state of ordered module IDs (pinned ones ordered first, followed by unpinned)
  const [localOrder, setLocalOrder] = useState<MemberModuleKey[]>(() => {
    const validKeys = MEMBER_MODULE_DEFINITIONS.map(m => m.id);
    const pinned = pinnedModuleIds.filter(id => validKeys.includes(id));
    const unpinned = validKeys.filter(id => !pinned.includes(id));
    return [...pinned, ...unpinned];
  });

  const [localPinnedSet, setLocalPinnedSet] = useState<Set<MemberModuleKey>>(() => {
    return new Set(pinnedModuleIds);
  });

  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [hasSaved, setHasSaved] = useState(false);

  // Sync state if modal reopens
  React.useEffect(() => {
    if (isOpen) {
      const validKeys = MEMBER_MODULE_DEFINITIONS.map(m => m.id);
      const pinned = pinnedModuleIds.filter(id => validKeys.includes(id));
      const unpinned = validKeys.filter(id => !pinned.includes(id));
      setLocalOrder([...pinned, ...unpinned]);
      setLocalPinnedSet(new Set(pinnedModuleIds));
      setHasSaved(false);
    }
  }, [isOpen, pinnedModuleIds]);

  if (!isOpen) return null;

  const isDark = theme === 'DARK' || theme === 'LUXURY' || theme === 'ROYAL';

  const togglePin = (id: MemberModuleKey) => {
    setLocalPinnedSet(prev => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const handleMove = (index: number, direction: 'UP' | 'DOWN') => {
    const targetIndex = direction === 'UP' ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= localOrder.length) return;

    const newOrder = [...localOrder];
    const temp = newOrder[index];
    newOrder[index] = newOrder[targetIndex];
    newOrder[targetIndex] = temp;
    setLocalOrder(newOrder);
  };

  const handleMoveToTop = (index: number) => {
    if (index === 0) return;
    const newOrder = [...localOrder];
    const [item] = newOrder.splice(index, 1);
    newOrder.unshift(item);
    setLocalOrder(newOrder);
  };

  const handleApplyPreset = (preset: 'RECOMMENDED' | 'ALL' | 'CLEAR') => {
    if (preset === 'RECOMMENDED') {
      setLocalPinnedSet(new Set(DEFAULT_MEMBER_PINNED_MODULES));
      const unpinned = MEMBER_MODULE_DEFINITIONS.map(m => m.id).filter(id => !DEFAULT_MEMBER_PINNED_MODULES.includes(id));
      setLocalOrder([...DEFAULT_MEMBER_PINNED_MODULES, ...unpinned]);
    } else if (preset === 'ALL') {
      const allIds = MEMBER_MODULE_DEFINITIONS.map(m => m.id);
      setLocalPinnedSet(new Set(allIds));
    } else if (preset === 'CLEAR') {
      setLocalPinnedSet(new Set());
    }
  };

  const handleSave = () => {
    // Collect pinned IDs preserving their relative order in localOrder
    const finalPinned = localOrder.filter(id => localPinnedSet.has(id));
    onSave(finalPinned);
    setHasSaved(true);
    setTimeout(() => {
      onClose();
    }, 400);
  };

  const filteredModules = localOrder.filter(id => {
    const meta = MEMBER_MODULE_DEFINITIONS.find(m => m.id === id);
    if (!meta) return false;

    if (categoryFilter === 'PINNED' && !localPinnedSet.has(id)) return false;
    if (categoryFilter !== 'ALL' && categoryFilter !== 'PINNED' && meta.category !== categoryFilter) return false;

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      return (
        meta.title.toLowerCase().includes(q) ||
        meta.hindiTitle.toLowerCase().includes(q) ||
        meta.desc.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const pinnedCount = localPinnedSet.size;

  return (
    <div 
      id="member-dashboard-customizer-backdrop"
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-md animate-in fade-in duration-200"
    >
      <div 
        id="member-dashboard-customizer-modal"
        className={`w-full max-w-2xl max-h-[92vh] flex flex-col rounded-3xl shadow-2xl border overflow-hidden ${
          isDark 
            ? 'bg-[#0f172a] border-slate-700/60 text-white' 
            : 'bg-white border-slate-200 text-slate-900'
        }`}
      >
        {/* Header */}
        <div className={`p-4 sm:p-5 border-b flex items-center justify-between gap-3 ${
          isDark ? 'border-slate-800 bg-slate-900/50' : 'border-slate-100 bg-slate-50/70'
        }`}>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-brand-600 to-teal-400 text-white flex items-center justify-center shadow-lg shadow-brand-500/20">
              <Pin className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base sm:text-lg font-black tracking-tight uppercase">
                  Customize Workspace Hub
                </h3>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-brand-500/10 text-brand-500 border border-brand-500/20">
                  {pinnedCount} Pinned
                </span>
              </div>
              <p className="text-[11px] font-medium opacity-60">
                Pin your most-used modules as cards at the top of your workspace
              </p>
            </div>
          </div>

          <button
            id="close-member-customizer-btn"
            onClick={onClose}
            className={`p-2 rounded-xl transition-all ${
              isDark ? 'hover:bg-slate-800 text-slate-400 hover:text-white' : 'hover:bg-slate-100 text-slate-500'
            }`}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Search & Filter Bar */}
        <div className={`p-3 sm:p-4 border-b space-y-2.5 ${
          isDark ? 'border-slate-800 bg-slate-900/30' : 'border-slate-100 bg-slate-50/40'
        }`}>
          <div className="relative">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 opacity-40" />
            <input
              id="member-customizer-search-input"
              type="text"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder="Search modules (e.g., Receipts, Booking, WiFi)..."
              className={`w-full pl-9 pr-8 py-2 rounded-xl text-xs font-medium border outline-none transition-all ${
                isDark 
                  ? 'bg-slate-950/60 border-slate-700/60 text-white placeholder:text-slate-500 focus:border-brand-500' 
                  : 'bg-white border-slate-200 text-slate-900 placeholder:text-slate-400 focus:border-brand-500'
              }`}
            />
            {searchQuery && (
              <button 
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-white"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Filter Pills & Presets */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-[11px] font-bold">
              {[
                { key: 'ALL', label: 'All Modules' },
                { key: 'PINNED', label: `Pinned (${pinnedCount})` },
                { key: 'CORE', label: 'Core Status' },
                { key: 'FINANCIAL', label: 'Financial' },
                { key: 'SERVICES', label: 'Services' },
              ].map(tab => (
                <button
                  key={tab.key}
                  onClick={() => setCategoryFilter(tab.key)}
                  className={`px-2.5 py-1 rounded-lg transition-all whitespace-nowrap ${
                    categoryFilter === tab.key
                      ? 'bg-brand-600 text-white shadow-sm'
                      : isDark
                      ? 'bg-slate-800/70 text-slate-300 hover:bg-slate-800'
                      : 'bg-slate-200/70 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* Quick Presets */}
            <div className="flex items-center gap-1 text-[10px] font-black uppercase tracking-wider">
              <button
                id="preset-recommended-btn"
                onClick={() => handleApplyPreset('RECOMMENDED')}
                className="px-2 py-1 rounded-md bg-brand-500/10 text-brand-500 border border-brand-500/20 hover:bg-brand-500/20 transition-all flex items-center gap-1"
                title="Pin Recent Receipts & Active Booking Status"
              >
                <Sparkles className="w-3 h-3" /> Recommended
              </button>
              <button
                id="preset-all-btn"
                onClick={() => handleApplyPreset('ALL')}
                className="px-2 py-1 rounded-md bg-slate-500/10 text-slate-400 hover:text-slate-200 hover:bg-slate-500/20 transition-all"
              >
                Pin All
              </button>
              <button
                id="preset-clear-btn"
                onClick={() => handleApplyPreset('CLEAR')}
                className="px-2 py-1 rounded-md bg-red-500/10 text-red-400 hover:text-red-300 hover:bg-red-500/20 transition-all"
              >
                Clear
              </button>
            </div>
          </div>
        </div>

        {/* Module List Body */}
        <div className="flex-1 overflow-y-auto p-3 sm:p-4 space-y-2.5 custom-scrollbar">
          {filteredModules.length === 0 ? (
            <div className="py-12 text-center opacity-40">
              <HelpCircle className="w-10 h-10 mx-auto mb-2 opacity-50" />
              <p className="text-sm font-bold uppercase tracking-wider">No modules match your filter</p>
              <p className="text-xs">Try clearing search or choosing another category</p>
            </div>
          ) : (
            filteredModules.map((id, index) => {
              const meta = MEMBER_MODULE_DEFINITIONS.find(m => m.id === id);
              if (!meta) return null;
              const isPinned = localPinnedSet.has(id);
              const Icon = meta.icon;

              return (
                <div
                  key={id}
                  id={`module-item-${id}`}
                  className={`p-3 sm:p-3.5 rounded-2xl border transition-all flex items-center justify-between gap-3 ${
                    isPinned
                      ? isDark
                        ? 'bg-slate-800/80 border-brand-500/40 shadow-sm'
                        : 'bg-brand-50/40 border-brand-500/30 shadow-sm'
                      : isDark
                      ? 'bg-slate-900/40 border-slate-800/80 opacity-75 hover:opacity-100'
                      : 'bg-white border-slate-200/80 opacity-80 hover:opacity-100'
                  }`}
                >
                  {/* Left: Reorder controls + Module info */}
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    {/* Reorder Buttons (Active for pinned or ordered view) */}
                    <div className="flex flex-col gap-0.5 shrink-0">
                      <button
                        onClick={() => handleMove(index, 'UP')}
                        disabled={index === 0}
                        className={`p-1 rounded hover:bg-black/10 dark:hover:bg-white/10 transition-all disabled:opacity-20 disabled:hover:bg-transparent ${
                          isDark ? 'text-slate-400' : 'text-slate-500'
                        }`}
                        title="Move Up"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => handleMove(index, 'DOWN')}
                        disabled={index === localOrder.length - 1}
                        className={`p-1 rounded hover:bg-black/10 dark:hover:bg-white/10 transition-all disabled:opacity-20 disabled:hover:bg-transparent ${
                          isDark ? 'text-slate-400' : 'text-slate-500'
                        }`}
                        title="Move Down"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {/* Icon */}
                    <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${meta.iconBg} ${meta.iconColor}`}>
                      <Icon className="w-5 h-5" />
                    </div>

                    {/* Text */}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h4 className="text-xs sm:text-sm font-black uppercase tracking-tight truncate">
                          {meta.title}
                        </h4>
                        {meta.recommended && (
                          <span className="px-1.5 py-0.2 rounded text-[8px] font-black uppercase tracking-wider bg-amber-500/20 text-amber-500 border border-amber-500/30">
                            Recommended
                          </span>
                        )}
                        {isPinned && (
                          <span className="px-1.5 py-0.2 rounded text-[8px] font-black uppercase tracking-wider bg-emerald-500/20 text-emerald-500 border border-emerald-500/30">
                            Pinned #{localOrder.filter(k => localPinnedSet.has(k)).indexOf(id) + 1}
                          </span>
                        )}
                      </div>
                      <p className="text-[10.5px] font-medium opacity-60 leading-snug line-clamp-1 sm:line-clamp-2">
                        {meta.desc}
                      </p>
                    </div>
                  </div>

                  {/* Right: Pin Toggle Button */}
                  <div className="flex items-center gap-2 shrink-0">
                    {index > 0 && isPinned && (
                      <button
                        onClick={() => handleMoveToTop(index)}
                        className={`hidden sm:flex p-2 rounded-xl transition-all text-xs font-bold items-center gap-1 ${
                          isDark ? 'hover:bg-slate-800 text-slate-400 hover:text-white' : 'hover:bg-slate-100 text-slate-500'
                        }`}
                        title="Move to top"
                      >
                        <ArrowUpToLine className="w-3.5 h-3.5" />
                      </button>
                    )}

                    <button
                      id={`toggle-pin-${id}`}
                      onClick={() => togglePin(id)}
                      className={`px-3 sm:px-4 py-2 rounded-xl font-black text-[10px] sm:text-xs uppercase tracking-wider flex items-center gap-1.5 transition-all cursor-pointer ${
                        isPinned
                          ? 'bg-amber-500 text-slate-950 hover:bg-amber-400 shadow-md shadow-amber-500/20'
                          : isDark
                          ? 'bg-slate-800 text-slate-300 hover:bg-slate-700 hover:text-white border border-slate-700'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200 border border-slate-200'
                      }`}
                    >
                      {isPinned ? (
                        <>
                          <PinOff className="w-3.5 h-3.5" />
                          <span>Pinned</span>
                        </>
                      ) : (
                        <>
                          <Pin className="w-3.5 h-3.5 opacity-60" />
                          <span>Pin Card</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Footer */}
        <div className={`p-4 sm:p-5 border-t flex items-center justify-between gap-3 ${
          isDark ? 'border-slate-800 bg-slate-900/80' : 'border-slate-100 bg-slate-50'
        }`}>
          <div className="flex items-center gap-2 text-xs font-semibold opacity-70">
            <Pin className="w-4 h-4 text-brand-500" />
            <span>
              {pinnedCount} of {MEMBER_MODULE_DEFINITIONS.length} modules pinned as cards
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={onClose}
              className={`px-4 py-2.5 rounded-xl text-xs font-bold transition-all ${
                isDark ? 'hover:bg-slate-800 text-slate-300' : 'hover:bg-slate-200 text-slate-700'
              }`}
            >
              Cancel
            </button>

            <button
              id="save-member-dashboard-customizer-btn"
              onClick={handleSave}
              className="px-5 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-500 text-white font-black text-xs uppercase tracking-wider flex items-center gap-1.5 shadow-lg shadow-brand-500/25 transition-all hover:scale-105 active:scale-95"
            >
              {hasSaved ? (
                <>
                  <Check className="w-4 h-4 text-white animate-bounce" />
                  <span>Saved!</span>
                </>
              ) : (
                <>
                  <Check className="w-4 h-4" />
                  <span>Apply Cards</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default MemberDashboardCustomizerModal;
