import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Home, LayoutGrid, RotateCcw, X } from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import { AppTheme } from '../../UI';
import { AppSettings, Role } from '../../types';
import {
  BottomNavCatalogItem,
  BottomNavConfig,
  CLOSE_BOTTOM_SHEETS_EVENT,
  dispatchCloseBottomSheets,
  resolveBottomNavItems
} from '../utils/bottomNavConfig';
import { preloadTab } from '../utils/dashboardPreloader';
import BottomMenuDrawer, { BOTTOM_NAV_ICON_MAP } from './BottomMenuDrawer';

interface BottomNavigationBarProps {
  theme: AppTheme;
  config: BottomNavConfig;
  userRole?: Role;
  appSettings?: AppSettings | null;
  activeTab: string;
  onSelectTab: (tab: string) => void;
  onHomeDoubleTap?: () => void;
  onOpenAddMember?: () => void;
  onOpenBroadcast?: () => void;
  dailyTaskBadgeCount?: number;
  pendingApprovalCount?: number;
}

const GRID_COLS_CLASS: Record<number, string> = {
  2: 'grid-cols-2',
  3: 'grid-cols-3',
  4: 'grid-cols-4',
  5: 'grid-cols-5',
  6: 'grid-cols-6'
};

const DOUBLE_TAP_THRESHOLD_MS = 380;

export const BottomNavigationBar: React.FC<BottomNavigationBarProps> = React.memo(({
  theme,
  config,
  userRole,
  appSettings,
  activeTab,
  onSelectTab,
  onHomeDoubleTap,
  onOpenAddMember,
  onOpenBroadcast,
  dailyTaskBadgeCount = 0,
  pendingApprovalCount = 0
}) => {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [homeResetPulse, setHomeResetPulse] = useState(0);
  const [showResetBadge, setShowResetBadge] = useState(false);
  const lastHomeTapRef = useRef<number>(0);
  const resetBadgeTimerRef = useRef<number | null>(null);

  const items = useMemo(
    () => resolveBottomNavItems(config, userRole, appSettings),
    [config, userRole, appSettings]
  );

  useEffect(() => {
    const onExternalClose = (e: Event) => {
      const detail = (e as CustomEvent<{ source?: string }>).detail;
      if (detail?.source && detail.source !== 'BOTTOM_MENU') {
        setIsMenuOpen(false);
      }
    };
    window.addEventListener(CLOSE_BOTTOM_SHEETS_EVENT, onExternalClose);
    return () => {
      window.removeEventListener(CLOSE_BOTTOM_SHEETS_EVENT, onExternalClose);
      if (resetBadgeTimerRef.current) {
        window.clearTimeout(resetBadgeTimerRef.current);
      }
    };
  }, []);

  const handleToggleMenu = useCallback(() => {
    setIsMenuOpen((prev) => {
      const next = !prev;
      if (next) {
        dispatchCloseBottomSheets('BOTTOM_MENU');
      }
      return next;
    });
  }, []);

  const handleCloseMenu = useCallback(() => {
    setIsMenuOpen(false);
  }, []);

  const isHomeNavItem = (item: BottomNavCatalogItem) =>
    item.actionType === 'TAB' &&
    (item.tabTarget === 'DASHBOARD' || item.id === 'home' || item.iconName === 'Home');

  const triggerHomeResetFeedback = useCallback(() => {
    setHomeResetPulse((c) => c + 1);
    setShowResetBadge(true);
    if (resetBadgeTimerRef.current) {
      window.clearTimeout(resetBadgeTimerRef.current);
    }
    resetBadgeTimerRef.current = window.setTimeout(() => {
      setShowResetBadge(false);
    }, 1100);
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate([14, 30, 14]);
      }
    } catch {}
  }, []);

  const handlePress = useCallback(
    (item: BottomNavCatalogItem) => {
      setIsMenuOpen(false);

      // Detect Home double-tap to completely reset accumulated back navigation history
      if (isHomeNavItem(item)) {
        const now = Date.now();
        if (now - lastHomeTapRef.current <= DOUBLE_TAP_THRESHOLD_MS) {
          lastHomeTapRef.current = 0;
          triggerHomeResetFeedback();
          if (onHomeDoubleTap) {
            onHomeDoubleTap();
          } else {
            onSelectTab('DASHBOARD');
          }
          return;
        }
        lastHomeTapRef.current = now;
      } else {
        lastHomeTapRef.current = 0;
      }

      if (item.actionType === 'ADD_MEMBER') {
        onOpenAddMember?.();
        return;
      }
      if (item.actionType === 'BROADCAST') {
        onOpenBroadcast?.();
        return;
      }
      if (item.tabTarget) {
        preloadTab(item.tabTarget);
        onSelectTab(item.tabTarget);
      }
    },
    [onHomeDoubleTap, onOpenAddMember, onOpenBroadcast, onSelectTab, triggerHomeResetFeedback]
  );

  const handleOpenSettingsFromDrawer = useCallback(() => {
    const target = userRole === Role.USER ? 'CUSTOMIZATION_HUB' : 'SETTINGS';
    preloadTab(target);
    onSelectTab(target);
  }, [onSelectTab, userRole]);

  if (!config.enabled || items.length === 0) return null;

  const isRoyal = theme === 'ROYAL';
  const isLuxury = theme === 'LUXURY';
  const isDark = theme === 'DARK' || isRoyal || isLuxury;

  const showMenuBtn = config.showMenuButton !== false;
  const totalCols = Math.min(6, items.length + (showMenuBtn ? 1 : 0));
  const isActiveTabInDock = items.some(
    (item) => item.actionType === 'TAB' && item.tabTarget === activeTab
  );

  // Executive floating glass surface tailored cleanly per theme
  const dockSurface = isRoyal
    ? 'bg-[#041130]/92 border-[#D4AF37]/38 text-slate-200 shadow-[0_14px_40px_rgba(2,8,28,0.68),inset_0_1px_0_rgba(255,232,133,0.16)]'
    : isLuxury
      ? 'bg-[#16100a]/94 border-amber-500/35 text-amber-100 shadow-[0_14px_40px_rgba(8,4,1,0.72),inset_0_1px_0_rgba(251,191,36,0.16)]'
      : isDark
        ? 'bg-[#0b1220]/92 border-slate-700/80 text-slate-300 shadow-[0_14px_38px_rgba(0,0,0,0.62),inset_0_1px_0_rgba(255,255,255,0.08)]'
        : 'bg-white/94 border-slate-200/95 text-slate-700 shadow-[0_12px_34px_rgba(15,23,42,0.14),inset_0_1px_0_rgba(255,255,255,0.9)]';

  const topHairlineClass = isRoyal
    ? 'via-[#D4AF37]/70'
    : isLuxury
      ? 'via-amber-400/65'
      : isDark
        ? 'via-cyan-400/50'
        : 'via-teal-500/45';

  const activeText = isRoyal
    ? 'text-[#FFE885]'
    : isLuxury
      ? 'text-amber-300'
      : isDark
        ? 'text-cyan-300'
        : 'text-teal-700';

  const activePillClass = isRoyal
    ? 'bg-gradient-to-b from-[#D4AF37]/24 to-[#D4AF37]/10 border border-[#D4AF37]/42 shadow-[0_4px_14px_rgba(212,175,55,0.18)]'
    : isLuxury
      ? 'bg-gradient-to-b from-amber-500/24 to-amber-500/10 border border-amber-400/38 shadow-[0_4px_14px_rgba(245,158,11,0.18)]'
      : isDark
        ? 'bg-gradient-to-b from-cyan-500/22 to-cyan-500/8 border border-cyan-400/35 shadow-[0_4px_14px_rgba(34,211,238,0.16)]'
        : 'bg-gradient-to-b from-teal-500/16 to-teal-500/6 border border-teal-500/28 shadow-[0_4px_12px_rgba(13,148,136,0.12)]';

  const activeGlintClass = isRoyal
    ? 'bg-[#FFE885] shadow-[0_0_8px_rgba(255,232,133,0.85)]'
    : isLuxury
      ? 'bg-amber-300 shadow-[0_0_8px_rgba(252,211,77,0.8)]'
      : isDark
        ? 'bg-cyan-300 shadow-[0_0_8px_rgba(103,232,249,0.8)]'
        : 'bg-teal-600 shadow-[0_0_6px_rgba(13,148,136,0.5)]';

  const resetRingClass = isRoyal
    ? 'border-[#FFE885]'
    : isLuxury
      ? 'border-amber-400'
      : isDark
        ? 'border-cyan-400'
        : 'border-teal-500';

  const idleText = isDark
    ? 'text-slate-400 hover:text-slate-100'
    : 'text-slate-500 hover:text-slate-900';

  const menuActive = isMenuOpen || (!isActiveTabInDock && showMenuBtn);

  return (
    <>
      <motion.nav
        aria-label="Bottom Navigation"
        data-no-print="true"
        data-hide-on-keyboard="true"
        initial={{ y: 24, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ type: 'spring', stiffness: 360, damping: 30 }}
        style={{ paddingBottom: 'calc(10px + env(safe-area-inset-bottom, 0px))' }}
        className={`fixed inset-x-0 bottom-0 z-40 pointer-events-none px-2.5 sm:px-4 ${
          config.showOnDesktop ? '' : 'lg:hidden'
        }`}
      >
        <div
          className={`relative pointer-events-auto mx-auto max-w-lg rounded-[24px] backdrop-blur-2xl border px-1.5 py-1.5 transition-colors duration-200 overflow-visible ${dockSurface}`}
        >
          {/* Specular top hairline */}
          <div
            className={`pointer-events-none absolute inset-x-8 top-0 h-[1px] bg-gradient-to-r from-transparent ${topHairlineClass} to-transparent opacity-80`}
          />

          <div
            className={`grid items-center gap-1 ${GRID_COLS_CLASS[totalCols] || 'grid-cols-5'} ${
              config.compact ? 'h-[48px]' : 'h-[56px]'
            }`}
          >
            {items.map((item) => {
              const IconComp = BOTTOM_NAV_ICON_MAP[item.iconName] || Home;
              const isHome = isHomeNavItem(item);
              const isHighlighted =
                !isMenuOpen && item.actionType === 'TAB' && item.tabTarget === activeTab;
              const badgeCount =
                item.tabTarget === 'DAILY_TASKS'
                  ? dailyTaskBadgeCount
                  : item.tabTarget === 'APPROVALS'
                    ? pendingApprovalCount
                    : 0;

              return (
                <motion.button
                  key={`bottom-nav-${item.id}`}
                  type="button"
                  whileTap={{ scale: 0.9 }}
                  whileHover={{ y: -1 }}
                  transition={{ type: 'spring', stiffness: 520, damping: 28 }}
                  onMouseEnter={() => {
                    if (item.tabTarget) preloadTab(item.tabTarget);
                  }}
                  onTouchStart={() => {
                    if (item.tabTarget) preloadTab(item.tabTarget);
                  }}
                  onClick={() => handlePress(item)}
                  aria-current={isHighlighted ? 'page' : undefined}
                  title={isHome ? `${item.label} (Double-tap to reset back navigation)` : item.label}
                  className={`relative h-full min-h-[44px] rounded-[18px] flex flex-col items-center justify-center gap-0.5 px-1 transition-colors duration-150 cursor-pointer select-none outline-none focus-visible:ring-2 focus-visible:ring-teal-500/60 ${
                    isHighlighted ? activeText : idleText
                  }`}
                >
                  {isHighlighted && (
                    <motion.span
                      layoutId="floatingDockActivePill"
                      transition={{ type: 'spring', stiffness: 460, damping: 32, mass: 0.72 }}
                      className={`absolute inset-0 rounded-[18px] ${activePillClass}`}
                    >
                      <span
                        className={`absolute top-0 left-1/2 -translate-x-1/2 w-7 h-[2.5px] rounded-b-full ${activeGlintClass}`}
                      />
                    </motion.span>
                  )}

                  {/* Home double-tap reset expanding pulse ring */}
                  {isHome && (
                    <AnimatePresence>
                      {homeResetPulse > 0 && showResetBadge && (
                        <motion.span
                          key={`home-reset-ring-${homeResetPulse}`}
                          initial={{ scale: 0.6, opacity: 0.95 }}
                          animate={{ scale: 1.55, opacity: 0 }}
                          exit={{ opacity: 0 }}
                          transition={{ duration: 0.55, ease: 'easeOut' }}
                          className={`pointer-events-none absolute inset-1 rounded-2xl border-2 ${resetRingClass}`}
                        />
                      )}
                    </AnimatePresence>
                  )}

                  <motion.span
                    key={isHome ? `home-icon-${homeResetPulse}` : undefined}
                    initial={isHome && homeResetPulse > 0 ? { scale: 0.78, rotate: -20 } : false}
                    animate={{
                      y: isHighlighted ? -2 : 0,
                      scale: isHighlighted ? 1.1 : 1,
                      rotate: 0
                    }}
                    transition={{ type: 'spring', stiffness: 500, damping: 24 }}
                    className="relative z-10 flex items-center justify-center"
                  >
                    {isHome && showResetBadge ? (
                      <RotateCcw
                        className={config.compact ? 'w-[18px] h-[18px]' : 'w-[20px] h-[20px]'}
                        strokeWidth={2.4}
                      />
                    ) : (
                      <IconComp
                        className={`${config.compact ? 'w-[18px] h-[18px]' : 'w-[20px] h-[20px]'} ${
                          isHighlighted ? 'stroke-[2.35]' : 'stroke-[1.9]'
                        }`}
                      />
                    )}
                    {badgeCount > 0 && (
                      <motion.span
                        initial={{ scale: 0.6 }}
                        animate={{ scale: 1 }}
                        className="absolute -top-1.5 -right-2.5 min-w-[16px] h-[16px] px-1 rounded-full bg-rose-500 text-white font-mono text-[9px] font-bold flex items-center justify-center tabular-nums leading-none shadow-sm ring-1 ring-white/25"
                      >
                        {badgeCount > 99 ? '99+' : badgeCount}
                      </motion.span>
                    )}
                  </motion.span>

                  {config.showLabels && (
                    <motion.span
                      animate={{ opacity: isHighlighted ? 1 : 0.82 }}
                      className={`relative z-10 text-[10px] leading-tight tracking-tight whitespace-nowrap truncate max-w-full ${
                        isHighlighted ? 'font-bold' : 'font-medium'
                      }`}
                    >
                      {isHome && showResetBadge ? 'Reset' : item.shortLabel}
                    </motion.span>
                  )}
                </motion.button>
              );
            })}

            {showMenuBtn && (
              <motion.button
                key="bottom-nav-all-menu"
                type="button"
                whileTap={{ scale: 0.9 }}
                whileHover={{ y: -1 }}
                transition={{ type: 'spring', stiffness: 520, damping: 28 }}
                onClick={handleToggleMenu}
                aria-expanded={isMenuOpen}
                aria-label="All Forms and Dashboards Menu"
                title="All Forms & Dashboards"
                className={`relative h-full min-h-[44px] rounded-[18px] flex flex-col items-center justify-center gap-0.5 px-1 transition-colors duration-150 cursor-pointer select-none outline-none focus-visible:ring-2 focus-visible:ring-teal-500/60 ${
                  menuActive ? activeText : idleText
                }`}
              >
                {menuActive && (
                  <motion.span
                    layoutId="floatingDockActivePill"
                    transition={{ type: 'spring', stiffness: 460, damping: 32, mass: 0.72 }}
                    className={`absolute inset-0 rounded-[18px] ${activePillClass}`}
                  >
                    <span
                      className={`absolute top-0 left-1/2 -translate-x-1/2 w-7 h-[2.5px] rounded-b-full ${activeGlintClass}`}
                    />
                  </motion.span>
                )}

                <motion.span
                  animate={{
                    y: menuActive ? -2 : 0,
                    scale: menuActive ? 1.1 : 1
                  }}
                  transition={{ type: 'spring', stiffness: 480, damping: 26 }}
                  className="relative z-10 flex items-center justify-center"
                >
                  <AnimatePresence mode="wait" initial={false}>
                    {isMenuOpen ? (
                      <motion.span
                        key="menu-close-icon"
                        initial={{ rotate: -90, opacity: 0, scale: 0.7 }}
                        animate={{ rotate: 0, opacity: 1, scale: 1 }}
                        exit={{ rotate: 90, opacity: 0, scale: 0.7 }}
                        transition={{ duration: 0.16 }}
                        className="flex items-center justify-center"
                      >
                        <X
                          className={config.compact ? 'w-[18px] h-[18px]' : 'w-[20px] h-[20px]'}
                          strokeWidth={2.4}
                        />
                      </motion.span>
                    ) : (
                      <motion.span
                        key="menu-open-icon"
                        initial={{ rotate: 90, opacity: 0, scale: 0.7 }}
                        animate={{ rotate: 0, opacity: 1, scale: 1 }}
                        exit={{ rotate: -90, opacity: 0, scale: 0.7 }}
                        transition={{ duration: 0.16 }}
                        className="flex items-center justify-center"
                      >
                        <LayoutGrid
                          className={config.compact ? 'w-[18px] h-[18px]' : 'w-[20px] h-[20px]'}
                          strokeWidth={menuActive ? 2.35 : 1.9}
                        />
                      </motion.span>
                    )}
                  </AnimatePresence>
                </motion.span>

                {config.showLabels && (
                  <span
                    className={`relative z-10 text-[10px] leading-tight tracking-tight whitespace-nowrap truncate max-w-full ${
                      menuActive ? 'font-bold' : 'font-medium'
                    }`}
                  >
                    {isMenuOpen ? 'Close' : 'Menu'}
                  </span>
                )}
              </motion.button>
            )}
          </div>
        </div>
      </motion.nav>

      {/* Expandable All Forms & Dashboards Drawer */}
      <BottomMenuDrawer
        isOpen={isMenuOpen}
        onClose={handleCloseMenu}
        theme={theme}
        userRole={userRole}
        appSettings={appSettings}
        activeTab={activeTab}
        onSelectItem={handlePress}
        onOpenSettings={handleOpenSettingsFromDrawer}
        dailyTaskBadgeCount={dailyTaskBadgeCount}
        pendingApprovalCount={pendingApprovalCount}
      />
    </>
  );
});

export default BottomNavigationBar;
