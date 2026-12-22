import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Home,
  Grid,
  UserPlus,
  RefreshCw,
  CheckSquare,
  Users,
  Clock,
  Coins,
  UserCheck,
  Calendar,
  Edit3,
  BookOpen,
  TrendingUp,
  ArrowLeftRight,
  Scan,
  MessageCircle,
  Megaphone,
  Settings,
  Armchair,
  IdCard,
  Zap,
  Receipt,
  Sliders,
  FileText,
  History,
  ShieldCheck,
  UploadCloud,
  Command,
  SlidersHorizontal,
  ClipboardList,
  Layers,
  QrCode,
  Lock,
  MessageSquare,
  User as UserIcon,
  Palette,
  Activity,
  Inbox,
  SearchCheck,
  CreditCard,
  LayoutGrid,
  Search,
  X
} from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import { AppTheme } from '../../UI';
import { AppSettings, Role } from '../../types';
import {
  BOTTOM_NAV_CATEGORY_META,
  BottomNavAccent,
  BottomNavCatalogItem,
  BottomNavCategory,
  BottomNavIconName,
  getCatalogForRole
} from '../utils/bottomNavConfig';
import { preloadPriorityMenuTabs, preloadTab } from '../utils/dashboardPreloader';

export const BOTTOM_NAV_ICON_MAP: Record<
  BottomNavIconName,
  React.ComponentType<{ className?: string }>
> = {
  Home,
  Grid,
  UserPlus,
  RefreshCw,
  CheckSquare,
  Users,
  Clock,
  Coins,
  UserCheck,
  Calendar,
  Edit3,
  BookOpen,
  TrendingUp,
  ArrowLeftRight,
  Scan,
  MessageCircle,
  Megaphone,
  Settings,
  Armchair,
  IdCard,
  Zap,
  Receipt,
  Sliders,
  FileText,
  History,
  ShieldCheck,
  UploadCloud,
  Command,
  SlidersHorizontal,
  ClipboardList,
  Layers,
  QrCode,
  Lock,
  MessageSquare,
  User: UserIcon,
  Palette,
  Activity,
  Inbox,
  SearchCheck,
  CreditCard
};

const getAccentTileClasses = (accent: BottomNavAccent, isDark: boolean): string => {
  if (isDark) {
    switch (accent) {
      case 'emerald':
        return 'bg-emerald-500/15 text-emerald-300 border-emerald-500/25';
      case 'teal':
        return 'bg-teal-500/15 text-teal-300 border-teal-500/25';
      case 'amber':
        return 'bg-amber-500/15 text-amber-300 border-amber-500/25';
      case 'sky':
        return 'bg-sky-500/15 text-sky-300 border-sky-500/25';
      case 'indigo':
        return 'bg-indigo-500/15 text-indigo-300 border-indigo-500/25';
      case 'rose':
        return 'bg-rose-500/15 text-rose-300 border-rose-500/25';
      case 'violet':
        return 'bg-violet-500/15 text-violet-300 border-violet-500/25';
      case 'cyan':
        return 'bg-cyan-500/15 text-cyan-300 border-cyan-500/25';
      default:
        return 'bg-slate-700/45 text-slate-200 border-slate-600/40';
    }
  }
  switch (accent) {
    case 'emerald':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200/80';
    case 'teal':
      return 'bg-teal-50 text-teal-700 border-teal-200/80';
    case 'amber':
      return 'bg-amber-50 text-amber-700 border-amber-200/80';
    case 'sky':
      return 'bg-sky-50 text-sky-700 border-sky-200/80';
    case 'indigo':
      return 'bg-indigo-50 text-indigo-700 border-indigo-200/80';
    case 'rose':
      return 'bg-rose-50 text-rose-700 border-rose-200/80';
    case 'violet':
      return 'bg-violet-50 text-violet-700 border-violet-200/80';
    case 'cyan':
      return 'bg-cyan-50 text-cyan-700 border-cyan-200/80';
    default:
      return 'bg-slate-100 text-slate-700 border-slate-200/90';
  }
};

interface BottomMenuDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  theme: AppTheme;
  userRole?: Role;
  appSettings?: AppSettings | null;
  activeTab: string;
  onSelectItem: (item: BottomNavCatalogItem) => void;
  onOpenSettings?: () => void;
  dailyTaskBadgeCount?: number;
  pendingApprovalCount?: number;
}

export const BottomMenuDrawer: React.FC<BottomMenuDrawerProps> = React.memo(({
  isOpen,
  onClose,
  theme,
  userRole,
  appSettings,
  activeTab,
  onSelectItem,
  onOpenSettings,
  dailyTaskBadgeCount = 0,
  pendingApprovalCount = 0
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [kindFilter, setKindFilter] = useState<'ALL' | 'FORM' | 'DASHBOARD'>('ALL');
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    preloadPriorityMenuTabs();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  useEffect(() => {
    if (!isOpen) {
      setSearchQuery('');
      setKindFilter('ALL');
    }
  }, [isOpen]);

  const isRoyal = theme === 'ROYAL';
  const isLuxury = theme === 'LUXURY';
  const isDark = theme === 'DARK' || isRoyal || isLuxury;

  const catalog = useMemo(
    () => getCatalogForRole(userRole, appSettings),
    [userRole, appSettings]
  );

  const counts = useMemo(() => {
    let forms = 0;
    let dashboards = 0;
    for (const item of catalog) {
      if (item.kind === 'FORM') forms += 1;
      else dashboards += 1;
    }
    return { all: catalog.length, forms, dashboards };
  }, [catalog]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return catalog.filter((item) => {
      if (kindFilter !== 'ALL' && item.kind !== kindFilter) return false;
      if (!q) return true;
      const catTitle = BOTTOM_NAV_CATEGORY_META[item.category]?.title.toLowerCase() || '';
      return (
        item.label.toLowerCase().includes(q) ||
        item.shortLabel.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        catTitle.includes(q)
      );
    });
  }, [catalog, kindFilter, searchQuery]);

  const groupedSections = useMemo(() => {
    const map = new Map<BottomNavCategory, BottomNavCatalogItem[]>();
    for (const item of filteredItems) {
      const list = map.get(item.category);
      if (list) list.push(item);
      else map.set(item.category, [item]);
    }
    return Array.from(map.entries())
      .map(([cat, items]) => ({
        category: cat,
        title: BOTTOM_NAV_CATEGORY_META[cat]?.title || cat,
        order: BOTTOM_NAV_CATEGORY_META[cat]?.order ?? 99,
        items
      }))
      .sort((a, b) => a.order - b.order);
  }, [filteredItems]);

  const sheetSurface = isRoyal
    ? 'bg-[#030f2b] border-[#D4AF37]/30 text-slate-100'
    : isLuxury
      ? 'bg-[#120e0a] border-amber-500/25 text-amber-50'
      : isDark
        ? 'bg-slate-950 border-slate-800 text-slate-100'
        : 'bg-white border-slate-200 text-slate-900';

  const dividerClass = isRoyal
    ? 'border-[#D4AF37]/20'
    : isLuxury
      ? 'border-amber-500/20'
      : isDark
        ? 'border-slate-800'
        : 'border-slate-200';

  const headerIconClass = isRoyal
    ? 'bg-[#D4AF37]/15 text-[#FFE885] border-[#D4AF37]/30'
    : isLuxury
      ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
      : isDark
        ? 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30'
        : 'bg-teal-50 text-teal-700 border-teal-200';

  const inputSurface = isRoyal
    ? 'bg-[#071a46] border-[#D4AF37]/25 text-slate-100 placeholder:text-slate-400 focus:border-[#D4AF37]/60'
    : isLuxury
      ? 'bg-[#1b150f] border-amber-500/25 text-amber-50 placeholder:text-amber-200/45 focus:border-amber-400/60'
      : isDark
        ? 'bg-slate-900 border-slate-800 text-slate-100 placeholder:text-slate-500 focus:border-cyan-500/50'
        : 'bg-slate-50 border-slate-200 text-slate-900 placeholder:text-slate-400 focus:border-teal-500';

  const segmentTrack = isRoyal
    ? 'bg-[#071a46] border-[#D4AF37]/20'
    : isLuxury
      ? 'bg-[#1b150f] border-amber-500/20'
      : isDark
        ? 'bg-slate-900 border-slate-800'
        : 'bg-slate-100 border-slate-200/80';

  const segmentActivePill = isRoyal
    ? 'bg-[#D4AF37] text-slate-950'
    : isLuxury
      ? 'bg-amber-400 text-slate-950'
      : isDark
        ? 'bg-cyan-400 text-slate-950'
        : 'bg-teal-600 text-white';

  const cardSurface = isRoyal
    ? 'bg-[#071a46]/75 border-[#D4AF37]/15 hover:border-[#D4AF37]/45 hover:bg-[#0a2258]'
    : isLuxury
      ? 'bg-[#1b150f]/80 border-amber-500/15 hover:border-amber-400/45 hover:bg-[#231b13]'
      : isDark
        ? 'bg-slate-900/80 border-slate-800/90 hover:border-slate-700 hover:bg-slate-900'
        : 'bg-slate-50/75 border-slate-200/80 hover:border-teal-300 hover:bg-white';

  const activeCardRing = isRoyal
    ? 'ring-1 ring-[#D4AF37] border-[#D4AF37]/70 bg-[#D4AF37]/12'
    : isLuxury
      ? 'ring-1 ring-amber-400 border-amber-400/70 bg-amber-500/12'
      : isDark
        ? 'ring-1 ring-cyan-400 border-cyan-400/70 bg-cyan-500/12'
        : 'ring-1 ring-teal-500 border-teal-500 bg-teal-50/70';

  const mutedText = isDark ? 'text-slate-400' : 'text-slate-500';

  const handleTileTap = (item: BottomNavCatalogItem) => {
    onSelectItem(item);
    onClose();
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          onClick={onClose}
          data-no-print="true"
          className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/60 backdrop-blur-xs"
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="All Forms and Dashboards Menu"
            onClick={(e) => e.stopPropagation()}
            initial={{ opacity: 0, y: 44, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 36, scale: 0.98 }}
            transition={{ type: 'spring', stiffness: 430, damping: 35, mass: 0.78 }}
            className={`w-full max-w-xl rounded-t-3xl sm:rounded-2xl shadow-2xl border flex flex-col max-h-[86vh] overflow-hidden ${sheetSurface}`}
          >
            {/* Mobile Drag Handle */}
            <div className="pt-2.5 pb-1 flex justify-center sm:hidden">
              <span
                className={`w-10 h-1 rounded-full ${
                  isDark ? 'bg-white/20' : 'bg-slate-300'
                }`}
              />
            </div>

            {/* Header */}
            <div className={`px-4 sm:px-5 pt-2 sm:pt-4 pb-3 border-b flex items-center justify-between gap-3 ${dividerClass}`}>
              <div className="flex items-center gap-3 min-w-0">
                <div className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${headerIconClass}`}>
                  <LayoutGrid className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h3 className="font-display text-sm sm:text-base font-bold tracking-tight truncate">
                    All Forms &amp; Dashboards
                  </h3>
                  <p className={`text-[11px] font-medium truncate ${mutedText}`}>
                    {counts.all} Modules · {counts.forms} Forms · {counts.dashboards} Dashboards
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {onOpenSettings && (
                  <button
                    type="button"
                    onClick={() => {
                      onOpenSettings();
                      onClose();
                    }}
                    className={`min-h-[34px] px-2.5 rounded-xl border text-[11px] font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
                      isDark
                        ? 'bg-white/5 border-white/10 text-slate-200 hover:bg-white/10'
                        : 'bg-slate-100 border-slate-200 text-slate-700 hover:bg-slate-200/70'
                    }`}
                    title="Customize Bottom Dock"
                  >
                    <Sliders className="w-3.5 h-3.5" />
                    <span className="hidden xs:inline">Customize</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close menu"
                  className={`w-9 h-9 rounded-xl flex items-center justify-center transition-colors cursor-pointer ${
                    isDark
                      ? 'hover:bg-white/10 text-slate-400 hover:text-white'
                      : 'hover:bg-slate-100 text-slate-500 hover:text-slate-900'
                  }`}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Search & Kind Segmented Filter */}
            <div className={`px-4 sm:px-5 py-3 border-b space-y-2.5 ${dividerClass}`}>
              <div className="relative">
                <Search className={`w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none ${mutedText}`} />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search form or dashboard..."
                  className={`w-full h-10 pl-9 pr-9 rounded-xl border text-xs font-medium outline-none transition-colors ${inputSurface}`}
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      searchInputRef.current?.focus();
                    }}
                    aria-label="Clear search"
                    className={`absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-lg cursor-pointer ${mutedText} hover:opacity-100`}
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <div className={`grid grid-cols-3 p-1 rounded-xl border ${segmentTrack}`}>
                {(
                  [
                    { id: 'ALL', label: 'All', count: counts.all },
                    { id: 'FORM', label: 'Forms', count: counts.forms },
                    { id: 'DASHBOARD', label: 'Dashboards', count: counts.dashboards }
                  ] as const
                ).map((tab) => {
                  const selected = kindFilter === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setKindFilter(tab.id)}
                      className={`relative min-h-[34px] rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer select-none ${
                        selected
                          ? isDark
                            ? 'text-slate-950'
                            : 'text-white'
                          : `${mutedText} hover:opacity-100`
                      }`}
                    >
                      {selected && (
                        <motion.span
                          layoutId="bottomMenuKindActiveBg"
                          transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                          className={`absolute inset-0 rounded-lg shadow-xs ${segmentActivePill}`}
                        />
                      )}
                      <span className="relative z-10">{tab.label}</span>
                      <span
                        className={`relative z-10 font-mono text-[10px] tabular-nums ${
                          selected ? 'opacity-85' : 'opacity-65'
                        }`}
                      >
                        {tab.count}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Categorized Icon Grid */}
            <div className="flex-1 overflow-y-auto px-4 sm:px-5 py-3.5 space-y-4 custom-scrollbar pb-safe">
              {groupedSections.length === 0 ? (
                <div className={`py-10 text-center rounded-2xl border border-dashed ${dividerClass}`}>
                  <p className="text-xs font-semibold">No matching forms or dashboards</p>
                  <p className={`text-[11px] mt-1 ${mutedText}`}>
                    Try searching a different keyword or switch back to All.
                  </p>
                </div>
              ) : (
                groupedSections.map((section) => (
                  <div key={section.category} className="space-y-2">
                    <div className="flex items-center justify-between px-0.5">
                      <h4 className={`text-[10.5px] font-bold uppercase tracking-wider ${mutedText}`}>
                        {section.title}
                      </h4>
                      <span className={`font-mono text-[10px] tabular-nums ${mutedText}`}>
                        {section.items.length}
                      </span>
                    </div>

                    <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                      {section.items.map((item) => {
                        const IconComp = BOTTOM_NAV_ICON_MAP[item.iconName] || Home;
                        const isActive =
                          item.actionType === 'TAB' && item.tabTarget === activeTab;
                        const badgeCount =
                          item.tabTarget === 'DAILY_TASKS'
                            ? dailyTaskBadgeCount
                            : item.tabTarget === 'APPROVALS'
                              ? pendingApprovalCount
                              : 0;

                        return (
                          <motion.button
                            key={`drawer-item-${item.id}`}
                            type="button"
                            whileTap={{ scale: 0.94 }}
                            onMouseEnter={() => {
                              if (item.tabTarget) preloadTab(item.tabTarget);
                            }}
                            onTouchStart={() => {
                              if (item.tabTarget) preloadTab(item.tabTarget);
                            }}
                            onClick={() => handleTileTap(item)}
                            title={`${item.label} — ${item.description}`}
                            className={`relative min-h-[86px] p-2.5 rounded-2xl border flex flex-col items-center justify-center gap-1.5 text-center transition-colors cursor-pointer select-none ${
                              isActive ? activeCardRing : cardSurface
                            }`}
                          >
                            {badgeCount > 0 && (
                              <span className="absolute top-1.5 right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 text-white font-mono text-[9.5px] font-bold flex items-center justify-center tabular-nums leading-none shadow-xs">
                                {badgeCount > 99 ? '99+' : badgeCount}
                              </span>
                            )}

                            <span
                              className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${getAccentTileClasses(
                                item.accent,
                                isDark
                              )}`}
                            >
                              <IconComp className="w-5 h-5" />
                            </span>

                            <span className="text-[11px] font-semibold leading-tight line-clamp-2 w-full">
                              {item.label}
                            </span>

                            <span
                              className={`text-[9px] uppercase tracking-wider font-semibold leading-none ${
                                isActive
                                  ? isRoyal
                                    ? 'text-[#FFE885]'
                                    : isLuxury
                                      ? 'text-amber-300'
                                      : isDark
                                        ? 'text-cyan-300'
                                        : 'text-teal-700'
                                  : `${mutedText} opacity-75`
                              }`}
                            >
                              {isActive ? 'Open' : item.kind === 'FORM' ? 'Form' : 'Dashboard'}
                            </span>
                          </motion.button>
                        );
                      })}
                    </div>
                  </div>
                ))
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
});

export default BottomMenuDrawer;
