
import React, { useState, useRef, useEffect, useMemo } from 'react';
import { 
  Cpu, UserCheck, Clock, Plus, X, 
  Zap, Shield, RefreshCw,
  MessageCircle, Grid, UserPlus, Users,
  Search, FileText, ShieldCheck, LayoutGrid, Smartphone, Activity, Sparkles,
  Command, Terminal, ShieldAlert, CreditCard, Layers, Key,
  Monitor, Settings, Layout, Phone, Send, ExternalLink, User as UserIcon,
  ChevronRight, Globe, IndianRupee, BookOpen, AlertCircle, ArrowLeftRight,
  Database, Fingerprint, Crown, Diamond, Boxes, ClipboardList, SlidersHorizontal,
  Home, IdCard, SearchCode, Lock, QrCode, MessageSquare, Share2, UserCog, Check,
  Palette, LogOut, Bell, Menu, Scan, Minimize2, Megaphone, Armchair, Sliders,
  Edit3, History, Calendar, UploadCloud, Receipt, Coins, Unlock
} from 'lucide-react';
import { Card, Button, AppTheme, Badge } from './UI';
import { User, Booking, AppSettings, Seat, Role, SeatStatus } from './types';
import FloatingShortcutsCustomizer, { 
  ALL_SHORTCUT_DEFINITIONS, 
  DEFAULT_SHORTCUT_SEQUENCE, 
  ShortcutDefinition 
} from './src/components/FloatingShortcutsCustomizer';
import { preloadTab, preloadPriorityMenuTabs } from './src/utils/dashboardPreloader';

import { lazyWithRetry } from './src/utils/lazyWithRetry';
const AIChatWindow = lazyWithRetry(() => import('./AIChatWindow'));
import { MockDb } from './services/mockDb';


interface FloatingAdminMenuProps {
  theme: AppTheme;
  activeTab?: string;
  setActiveTab: (tab: string) => void;
  onRefresh: () => Promise<void>;
  users: User[];
  bookings: Booking[];
  seats: Seat[];
  appSettings: AppSettings | null;
  onAddMember: () => void;
  currentUser: User;
  onOpenBroadcast?: () => void;
  unseenTaskCount?: number;
  bottomSafeOffset?: number;
}

const FloatingAdminMenu: React.FC<FloatingAdminMenuProps> = React.memo(({ 
  theme, activeTab, setActiveTab, onRefresh, users, bookings, seats, appSettings, onAddMember, currentUser, onOpenBroadcast, unseenTaskCount = 0, bottomSafeOffset = 12
}) => {
  const [isRadialArcOpen, setIsRadialArcOpen] = useState(false);
  const [isQuickMenuOpen, setIsQuickMenuOpen] = useState(false);
  const [isFullMatrixOpen, setIsFullMatrixOpen] = useState(false);
  const [activeMatrixCategory, setActiveMatrixCategory] = useState<string>('ALL');
  const [showAIChat, setShowAIChat] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [menuSearch, setMenuSearch] = useState('');
  const [isCustomizerOpen, setIsCustomizerOpen] = useState(false);
  const [quickMemberQuery, setQuickMemberQuery] = useState('');
  const [fabNotice, setFabNotice] = useState<string | null>(null);

  useEffect(() => {
    if (isRadialArcOpen || isQuickMenuOpen || isFullMatrixOpen) {
      preloadPriorityMenuTabs();
    }
  }, [isRadialArcOpen, isQuickMenuOpen, isFullMatrixOpen]);

  useEffect(() => {
    if (!isFullMatrixOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsFullMatrixOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isFullMatrixOpen]);

  const [isPositionLocked, setIsPositionLocked] = useState<boolean>(() => {
    try {
      return localStorage.getItem('s100_fab_locked_v1') === 'true';
    } catch {
      return false;
    }
  });

  const [isQuickGrid, setIsQuickGrid] = useState<boolean>(() => {
    try {
      return localStorage.getItem('s100_fab_view_grid_v1') === 'true';
    } catch {
      return false;
    }
  });

  const togglePositionLock = () => {
    setIsPositionLocked(prev => {
      const next = !prev;
      try { localStorage.setItem('s100_fab_locked_v1', String(next)); } catch {}
      return next;
    });
  };

  const toggleQuickGrid = () => {
    setIsQuickGrid(prev => {
      const next = !prev;
      try { localStorage.setItem('s100_fab_view_grid_v1', String(next)); } catch {}
      return next;
    });
  };
  
  // DRAGGABLE LOGIC WITH PERSISTENCE, ACTUAL-SIZE VIEWPORT CLAMP & ROCK-SOLID TAP VS DRAG
  const [viewport, setViewport] = useState<{ w: number; h: number }>(() => ({
    w: typeof window !== 'undefined' ? window.innerWidth : 400,
    h: typeof window !== 'undefined' ? window.innerHeight : 800
  }));

  const fabRef = useRef<HTMLDivElement>(null);

  const getFabMetrics = () => {
    const w = fabRef.current?.offsetWidth || (typeof window !== 'undefined' && window.innerWidth >= 640 ? 148 : 88);
    const h = fabRef.current?.offsetHeight || 48;
    return { w, h };
  };

  const clampFabPosition = (x: number, y: number, vw?: number, vh?: number) => {
    const winW = vw ?? (typeof window !== 'undefined' ? window.innerWidth : 400);
    const winH = vh ?? (typeof window !== 'undefined' ? window.innerHeight : 800);
    const { w, h } = getFabMetrics();
    const margin = 12;
    const bottomMargin = Math.max(margin, bottomSafeOffset);
    const maxX = Math.max(margin, winW - w - margin);
    const maxY = Math.max(margin, winH - h - bottomMargin);
    return {
      x: Math.max(margin, Math.min(maxX, x)),
      y: Math.max(margin, Math.min(maxY, y))
    };
  };

  const [position, setPosition] = useState<{ x: number; y: number }>(() => {
    const winW = typeof window !== 'undefined' ? window.innerWidth : 400;
    const winH = typeof window !== 'undefined' ? window.innerHeight : 800;
    const estW = winW >= 640 ? 148 : 88;
    const bottomPad = Math.max(16, bottomSafeOffset + 8);
    const fallback = {
      x: Math.max(12, winW - estW - 16),
      y: Math.max(12, winH - 56 - bottomPad)
    };
    try {
      const raw = localStorage.getItem('s100_fab_position_v1');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (typeof parsed?.x === 'number' && typeof parsed?.y === 'number') {
          return {
            x: Math.max(12, Math.min(Math.max(12, winW - estW - 12), parsed.x)),
            y: Math.max(12, Math.min(Math.max(12, winH - 48 - Math.max(12, bottomSafeOffset)), parsed.y))
          };
        }
      }
    } catch {}
    return fallback;
  });

  const [isDragging, setIsDragging] = useState(false);
  const latestPosRef = useRef(position);
  const dragOffset = useRef({ x: 0, y: 0 });
  const dragStartPos = useRef({ x: 0, y: 0 });
  const hasDraggedRef = useRef(false);
  const lastDragEndAtRef = useRef(0);
  const activePointerIdRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);
  const cleanupDragListenersRef = useRef<(() => void) | null>(null);

  const [isMinimized, setIsMinimized] = useState(() => {
    try {
      return localStorage.getItem('s100_fab_minimized') === 'true';
    } catch {
      return false;
    }
  });
  const [showTopIconPicker, setShowTopIconPicker] = useState(false);
  const [fabActivityTick, setFabActivityTick] = useState(0);
  const bumpFabActivity = React.useCallback(() => {
    setFabActivityTick((t) => t + 1);
  }, []);

  // Auto-minimize main floating button after 10s of inactivity
  useEffect(() => {
    if (isMinimized || isRadialArcOpen || isQuickMenuOpen || isFullMatrixOpen || isCustomizerOpen || showAIChat || isDragging || showTopIconPicker) {
      return;
    }
    const timer = window.setTimeout(() => {
      setIsMinimized(true);
    }, 10000);
    return () => window.clearTimeout(timer);
  }, [isMinimized, isRadialArcOpen, isQuickMenuOpen, isFullMatrixOpen, isCustomizerOpen, showAIChat, isDragging, showTopIconPicker, fabActivityTick]);

  useEffect(() => {
    latestPosRef.current = position;
  }, [position]);

  // Keep FAB fully inside viewport on mount, resize, orientation change, or bottom nav visibility changes
  useEffect(() => {
    const syncBounds = () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      setViewport({ w, h });
      setPosition(prev => {
        const clamped = clampFabPosition(prev.x, prev.y, w, h);
        latestPosRef.current = clamped;
        return clamped.x === prev.x && clamped.y === prev.y ? prev : clamped;
      });
    };
    const rafId = requestAnimationFrame(syncBounds);
    window.addEventListener('resize', syncBounds);
    window.addEventListener('orientationchange', syncBounds);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', syncBounds);
      window.removeEventListener('orientationchange', syncBounds);
    };
  }, [isMinimized, isQuickMenuOpen, isRadialArcOpen, bottomSafeOffset]);

  // Clean up any active window drag listeners on unmount
  useEffect(() => {
    return () => {
      cleanupDragListenersRef.current?.();
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  // Close Radial Arc, Quick Menu or Command Matrix cleanly on Escape
  useEffect(() => {
    if (!isRadialArcOpen && !isQuickMenuOpen && !isFullMatrixOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsRadialArcOpen(false);
        setIsQuickMenuOpen(false);
        setIsFullMatrixOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isRadialArcOpen, isQuickMenuOpen, isFullMatrixOpen]);

  // SPEED DIAL SHORTCUTS CONFIG PERSISTENCE
  const [enabledShortcutIds, setEnabledShortcutIds] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('s100_fab_shortcuts_enabled');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch (err) {
      console.error('Error loading enabled shortcuts:', err);
    }
    return DEFAULT_SHORTCUT_SEQUENCE;
  });

  const [shortcutOrder, setShortcutOrder] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('s100_fab_shortcuts_order');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch (err) {
      console.error('Error loading shortcut order:', err);
    }
    return DEFAULT_SHORTCUT_SEQUENCE;
  });

  const handleSaveShortcutsConfig = (enabled: string[], order: string[]) => {
    setEnabledShortcutIds(enabled);
    setShortcutOrder(order);
    try {
      localStorage.setItem('s100_fab_shortcuts_enabled', JSON.stringify(enabled));
      localStorage.setItem('s100_fab_shortcuts_order', JSON.stringify(order));
    } catch (err) {
      console.error('Error saving shortcut config:', err);
    }
  };

  const handleResetShortcuts = () => {
    setEnabledShortcutIds(DEFAULT_SHORTCUT_SEQUENCE);
    setShortcutOrder(DEFAULT_SHORTCUT_SEQUENCE);
    try {
      localStorage.removeItem('s100_fab_shortcuts_enabled');
      localStorage.removeItem('s100_fab_shortcuts_order');
    } catch (err) {}
  };

  // ACTIVE SHORTCUTS IN USER-DEFINED SEQUENCE - ONLY WHAT USER ENABLED
  const activeSatelliteShortcuts = useMemo(() => {
    const itemMap = new Map<string, ShortcutDefinition>();
    ALL_SHORTCUT_DEFINITIONS.forEach(def => itemMap.set(def.id, def));

    const orderedAllowed: ShortcutDefinition[] = [];
    const seen = new Set<string>();

    // 1. User sequence
    shortcutOrder.forEach(id => {
      if (enabledShortcutIds.includes(id) && itemMap.has(id)) {
        const def = itemMap.get(id)!;
        if (def.roles.includes(currentUser.role)) {
          orderedAllowed.push(def);
          seen.add(id);
        }
      }
    });

    // 2. Any remaining enabled
    enabledShortcutIds.forEach(id => {
      if (!seen.has(id) && itemMap.has(id)) {
        const def = itemMap.get(id)!;
        if (def.roles.includes(currentUser.role)) {
          orderedAllowed.push(def);
          seen.add(id);
        }
      }
    });

    return orderedAllowed;
  }, [shortcutOrder, enabledShortcutIds, currentUser.role]);

  // CIRCULAR SIDE ARC ICONS AROUND FLOATING BUTTON — Configurable 1-tap dashboard/page/form launchers (up to 4 + Menu orb)
  const [topPinnedIds, setTopPinnedIds] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('s100_fab_top_pinned_v2');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed.slice(0, 4);
      }
    } catch {}
    return ['ADD_MEMBER', 'DAILY_TASKS', 'AVAILABILITY', 'MEMBERSHIP_HUB'];
  });

  const toggleTopPinnedId = (id: string) => {
    setTopPinnedIds(prev => {
      let next: string[];
      if (prev.includes(id)) {
        next = prev.filter(x => x !== id);
      } else {
        // Keep up to 4 pinned icons in the circular side arc (+ 1 built-in Menu button = 5 total radial orbs)
        next = [...prev.slice(-3), id];
      }
      try {
        localStorage.setItem('s100_fab_top_pinned_v2', JSON.stringify(next));
      } catch {}
      return next;
    });
  };

  const allowedAllShortcuts = useMemo(() => {
    return ALL_SHORTCUT_DEFINITIONS.filter(def => def.roles.includes(currentUser.role));
  }, [currentUser.role]);

  const topSatelliteItems = useMemo(() => {
    const map = new Map<string, ShortcutDefinition>();
    allowedAllShortcuts.forEach(d => map.set(d.id, d));
    return topPinnedIds
      .map(id => map.get(id))
      .filter((d): d is ShortcutDefinition => Boolean(d));
  }, [topPinnedIds, allowedAllShortcuts]);

  const toggleMinimize = () => {
    const val = !isMinimized;
    setIsMinimized(val);
    if (!val) {
      bumpFabActivity();
    }
    try {
      localStorage.setItem('s100_fab_minimized', String(val));
    } catch (err) {}
    if (val) {
      setIsRadialArcOpen(false);
      setIsQuickMenuOpen(false);
      setIsFullMatrixOpen(false);
    }
  };

  // WhatsApp Direct State
  const [targetPhone, setTargetPhone] = useState('');

  const isRoyal = theme === 'ROYAL';

  const onPointerDown = (e: React.PointerEvent) => {
    // Only primary mouse button or touch/pen
    if (e.pointerType === 'mouse' && e.button !== 0) return;

    // Clean up any stale listeners first
    cleanupDragListenersRef.current?.();
    cleanupDragListenersRef.current = null;

    hasDraggedRef.current = false;
    if (isPositionLocked) return;

    const pointerId = e.pointerId;
    activePointerIdRef.current = pointerId;
    dragStartPos.current = { x: e.clientX, y: e.clientY };
    dragOffset.current = {
      x: e.clientX - latestPosRef.current.x,
      y: e.clientY - latestPosRef.current.y
    };

    const handleWindowMove = (ev: PointerEvent) => {
      if (activePointerIdRef.current !== ev.pointerId) return;
      // Guard against mouse button released outside window
      if (ev.pointerType === 'mouse' && ev.buttons === 0) {
        finishDrag();
        return;
      }
      const dist = Math.hypot(ev.clientX - dragStartPos.current.x, ev.clientY - dragStartPos.current.y);
      if (!hasDraggedRef.current && dist > 8) {
        hasDraggedRef.current = true;
        setIsDragging(true);
        setIsRadialArcOpen(false);
      }
      if (hasDraggedRef.current) {
        const clamped = clampFabPosition(
          ev.clientX - dragOffset.current.x,
          ev.clientY - dragOffset.current.y
        );
        latestPosRef.current = clamped;
        if (rafRef.current) cancelAnimationFrame(rafRef.current);
        rafRef.current = requestAnimationFrame(() => {
          setPosition(clamped);
        });
      }
    };

    const finishDrag = () => {
      if (activePointerIdRef.current === null) return;
      activePointerIdRef.current = null;
      cleanup();
      if (rafRef.current) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      if (hasDraggedRef.current) {
        lastDragEndAtRef.current = Date.now();
        setPosition(latestPosRef.current);
        try { localStorage.setItem('s100_fab_position_v1', JSON.stringify(latestPosRef.current)); } catch {}
      }
      hasDraggedRef.current = false;
      setIsDragging(false);
    };

    const handleWindowUp = (ev: PointerEvent) => {
      if (activePointerIdRef.current !== ev.pointerId) return;
      finishDrag();
    };

    const cleanup = () => {
      window.removeEventListener('pointermove', handleWindowMove);
      window.removeEventListener('pointerup', handleWindowUp);
      window.removeEventListener('pointercancel', handleWindowUp);
      window.removeEventListener('blur', finishDrag);
      if (cleanupDragListenersRef.current === cleanup) {
        cleanupDragListenersRef.current = null;
      }
    };

    cleanupDragListenersRef.current = cleanup;
    window.addEventListener('pointermove', handleWindowMove, { passive: true });
    window.addEventListener('pointerup', handleWindowUp);
    window.addEventListener('pointercancel', handleWindowUp);
    window.addEventListener('blur', finishDrag);
  };

  const handleFabClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (hasDraggedRef.current || Date.now() - lastDragEndAtRef.current < 220) return;
    if (isQuickMenuOpen) {
      setIsQuickMenuOpen(false);
      return;
    }
    setIsRadialArcOpen(prev => !prev);
  };

  const isStaff = currentUser.role !== Role.USER;

  // LIVE LIBRARY PULSE METRICS (FOR STAFF QUICK NAVIGATION)
  const pulseMetrics = useMemo(() => {
    if (!isStaff) return null;
    const pendingApprovals = (bookings || []).filter(b => b.status === 'PENDING').length;
    const vacantSeats = (seats || []).filter(
      s => s.status !== SeatStatus.BOOKED && s.status !== SeatStatus.TEMPORARY_BOOKED && !s.currentUserId && !s.seattemporaryuserid
    ).length;
    const todayStr = new Date().toISOString().split('T')[0];
    const overdueInstallments = (MockDb.getInstallments() || []).filter(
      inst => inst.status === 'PENDING' && inst.dueDate && String(inst.dueDate).split('T')[0] < todayStr
    ).length;
    return { pendingApprovals, vacantSeats, overdueInstallments };
  }, [isStaff, bookings, seats, isQuickMenuOpen]);

  // INSTANT MEMBER / SEAT SEARCH IN POPOVER
  const instantMemberMatches = useMemo(() => {
    if (!isStaff) return [];
    const q = quickMemberQuery.trim().toLowerCase();
    if (!q) return [];
    const results: { user: User; seatLabel?: string }[] = [];
    for (const u of users || []) {
      if (String(u.status || 'ACTIVE').trim().toUpperCase() !== 'ACTIVE') continue;
      const userSeat = (seats || []).find(s => s.currentUserId === u.id || s.seattemporaryuserid === u.id);
      const seatNum = userSeat ? String(userSeat.seatNumber || '') : '';
      const nameMatch = String(u.name || '').toLowerCase().includes(q);
      const phoneMatch = String(u.phone || '').includes(q);
      const seatMatch = seatNum && (seatNum.toLowerCase() === q || seatNum.toLowerCase().includes(q));
      if (nameMatch || phoneMatch || seatMatch) {
        results.push({
          user: u,
          seatLabel: userSeat ? `Seat ${userSeat.seatNumber} (Cab ${userSeat.cabinId})` : undefined
        });
      }
      if (results.length >= 3) break;
    }
    return results;
  }, [isStaff, quickMemberQuery, users, seats]);

  // AUTO-LOOKUP MEMBER
  const matchedMember = useMemo(() => {
    if (targetPhone.length < 10) return null;
    const clean = targetPhone.replace(/\D/g, '').slice(-10);
    return (users || []).find(u => String(u.phone || '').replace(/\D/g, '').slice(-10) === clean) || null;
  }, [targetPhone, users]);

  const sendWhatsAppToUser = (member: User) => {
    const clean = String(member.phone || '').replace(/\D/g, '');
    if (clean.length < 10) {
      setFabNotice(`Valid 10-digit phone number not found for ${member.name}.`);
      setTimeout(() => setFabNotice(null), 3500);
      return;
    }
    const finalPhone = clean.length === 10 ? '91' + clean : clean;
    const restrictedRoles = [Role.ADMIN, Role.MASTER, Role.OWNER];
    const message = restrictedRoles.includes(member.role)
      ? `Hello ${member.name}, quick message from ${appSettings?.app_name || 'Super 100 Library'}.`
      : `🚀 *${appSettings?.app_name || 'Super 100'}* 🧠\n` +
        `Hello *${member.name.toUpperCase()}*,\n` +
        `🔑 *Login ID:* ${member.username}\n` +
        `🔑 *Secure PIN:* ${member.pin || 'Ask Admin'}\n` +
        `🔗 *App Link:* ${appSettings?.Sharelink || window.location.origin}`;
    window.open(`https://wa.me/${finalPhone}?text=${encodeURIComponent(message)}`, '_blank', 'noopener,noreferrer');
  };

  const handleQuickWA = () => {
    const phone = targetPhone.replace(/\D/g, '');
    if (phone.length < 10) return;
    const finalPhone = phone.length === 10 ? '91' + phone : phone;
    
    let message = '';
    if (matchedMember) {
        const restrictedRoles = [Role.ADMIN, Role.MASTER, Role.OWNER];
        if (restrictedRoles.includes(matchedMember.role)) {
            setFabNotice(`Security Protocol: Cannot dispatch credentials to ${matchedMember.role} accounts.`);
            setTimeout(() => setFabNotice(null), 4000);
            return;
        }

        message = `🚀 *IDENTITY AUTH: ${appSettings?.app_name || 'Super 100'}* 🧠\n` +
                  `-------------------------------------------------\n` +
                  `Hello *${matchedMember.name.toUpperCase()}*,\n` +
                  `Registry link established. Use below credentials to access your node:\n\n` +
                  `🔑 *Login ID:* ${matchedMember.username}\n` +
                  `🔑 *Secure PIN:* ${matchedMember.pin}\n\n` +
                  `🔗 *App Link:* ${appSettings?.Sharelink || 'Login here'}\n` +
                  `-------------------------------------------------\n` +
                  `Architect: ${appSettings?.developer_name || 'Bhupendra Parte'}`;
    } else {
        message = `🌟 *WELCOME TO ${appSettings?.app_name?.toUpperCase() || 'SUPER 100 LIBRARY'}* 🌟\n` +
                  `-------------------------------------------------\n` +
                  `Experience the Next-Gen Intelligence Hub with premium features:\n\n` +
                  `✅ *Smart QR Seat Linkage*\n` +
                  `✅ *Digital ID Card & Receipt Vault*\n` +
                  `✅ *Real-time Expiry Tracking*\n` +
                  `✅ *Authority Audit Protocol*\n\n` +
                  `🚀 *Access our platform here:*\n` +
                  `${appSettings?.Sharelink || 'App Link'}\n\n` +
                  `-------------------------------------------------\n` +
                  `Developed by: *${appSettings?.developer_name || 'Bhupendra Parte'}*`;
    }
    window.open(`https://wa.me/${finalPhone}?text=${encodeURIComponent(message)}`, '_blank', 'noopener,noreferrer');
  };

  const handleExecuteShortcut = async (item: ShortcutDefinition) => {
    setIsRadialArcOpen(false);
    setIsQuickMenuOpen(false);
    switch (item.actionType) {
      case 'COMMAND_MATRIX':
        setIsFullMatrixOpen(true);
        break;
      case 'CUSTOMIZE_SHORTCUTS':
        setIsCustomizerOpen(true);
        break;
      case 'MINIMIZE':
        toggleMinimize();
        break;
      case 'ADD_MEMBER':
        onAddMember();
        break;
      case 'BROADCAST':
        if (onOpenBroadcast) onOpenBroadcast();
        else setActiveTab('MEMBERSHIP_HUB');
        break;
      case 'AI_CHAT':
        if (currentUser?.role && currentUser.role !== Role.USER) {
          setShowAIChat(true);
        }
        break;
      case 'FORCE_SYNC':
        setIsSyncing(true);
        await onRefresh();
        setIsSyncing(false);
        break;
      case 'TAB':
        if (item.tabTarget) {
          preloadTab(item.tabTarget);
          setActiveTab(item.tabTarget);
        }
        break;
      default:
        break;
    }
  };

  // Immediate eager preheating when menu opens so tab transitions feel 0ms instantaneous
  useEffect(() => {
    if (isFullMatrixOpen || isQuickMenuOpen) {
      preloadTab('AVAILABILITY');
      preloadTab('ALLOCATION');
      preloadTab('CHECKING_MEMBERS');
      preloadTab('SEAT_CHECKING');
      preloadTab('MEMBERS');
    }
  }, [isFullMatrixOpen, isQuickMenuOpen]);

  const allPossibleItems = useMemo(() => {
    const gov = appSettings?.gov;
    return [
      { id: 'DASHBOARD', icon: Home, label: 'Dashboard', sub: 'Overview', roles: [Role.USER, Role.ADMIN, Role.OWNER, Role.MASTER], color: 'bg-slate-600' },
      { id: 'DAILY_TASKS', icon: Check, label: 'Daily Tasks & Expiry Desk', sub: 'Outreach & Checklist', roles: [Role.ADMIN, Role.OWNER, Role.MASTER], color: 'bg-teal-600' },
      { id: 'AVAILABILITY', icon: Grid, label: 'Interactive Grid', sub: 'Seat Vacancy Matrix', roles: [Role.USER, Role.ADMIN, Role.OWNER, Role.MASTER], color: 'bg-emerald-600' },
      { id: 'VACANCY_AUDIT_REPORT', icon: FileText, label: 'Vacancy & Expiry Audit', sub: 'Print & Excel Report', roles: [Role.ADMIN, Role.OWNER, Role.MASTER], color: 'bg-rose-600' },
      { id: 'OMNI_SCAN', icon: Scan, label: 'Omni Scan', sub: 'Scan QR', roles: [Role.ADMIN, Role.OWNER, Role.MASTER], color: 'bg-indigo-600' },
      { id: 'ADD_MEMBER', icon: UserPlus, label: 'Enrollment Form', sub: 'New Admit', roles: [Role.ADMIN, Role.OWNER, Role.MASTER], color: 'bg-emerald-600', action: onAddMember },
      { id: 'BROADCAST_UPDATE', icon: Megaphone, label: 'Broadcast', sub: 'Update', roles: [Role.ADMIN, Role.OWNER, Role.MASTER], color: 'bg-amber-500', action: onOpenBroadcast },
      { id: 'APPROVALS', icon: UserCheck, label: 'Approvals', sub: 'Pending', roles: [Role.ADMIN, Role.OWNER, Role.MASTER], color: 'bg-amber-600' },
      { id: 'MEMBERSHIP_HUB', icon: RefreshCw, label: 'Membership Hub', sub: 'Dashboard', roles: [Role.ADMIN, Role.OWNER, Role.MASTER], color: 'bg-cyan-600' },
      { id: 'FEE_INSTALLMENTS', icon: Coins, label: 'Fee Installments', sub: 'Dues & Ledger', roles: [Role.ADMIN, Role.OWNER, Role.MASTER], color: 'bg-amber-500' },
      { id: 'MEMBERSHIP_EDIT', icon: Edit3, label: 'Membership Editor', sub: 'Plan & Dates', roles: [Role.ADMIN, Role.OWNER, Role.MASTER], color: 'bg-amber-600' },
      { id: 'EXPIRY', icon: Clock, label: 'Sentinel', sub: 'Expiry', roles: [Role.ADMIN, Role.OWNER, Role.MASTER], color: 'bg-rose-600' },
      { id: 'MEMBERS', icon: Users, label: 'Registry', sub: 'Students', roles: [Role.ADMIN, Role.OWNER, Role.MASTER], color: 'bg-blue-600', lock: gov?.registrypagelock },
      { id: 'ALLOCATION', icon: ArrowLeftRight, label: 'Allocation', sub: 'Seat Link', roles: [Role.ADMIN, Role.OWNER, Role.MASTER], color: 'bg-cyan-600', lock: gov?.adminManualSeatpagelock },
      { id: 'SEAT_HISTORY', icon: History, label: 'Historic Seat Logs', sub: 'Audit Trail', roles: [Role.USER, Role.ADMIN, Role.OWNER, Role.MASTER], color: 'bg-indigo-600' },
      { id: 'FLEXIBLE_BOOKING', icon: Calendar, label: 'Flexible Booking', sub: 'Hourly / Slot System', roles: [Role.USER, Role.ADMIN, Role.OWNER, Role.MASTER], color: 'bg-teal-600' },
      { id: 'GOVERNANCE', icon: Lock, label: 'Access', sub: 'Admin Ops', roles: [Role.ADMIN, Role.OWNER, Role.MASTER], color: 'bg-violet-600', lock: gov?.adminRegistryGuardpagelock },
      { id: 'IDENTITY_VERIFICATION', icon: ShieldCheck, label: 'Verifier', sub: 'Verification', roles: [Role.ADMIN, Role.OWNER, Role.MASTER], color: 'bg-emerald-700' },
      { id: 'ADMIN_OPERATIONS', icon: Sliders, label: 'Admin Operations', sub: 'Batch Actions', roles: [Role.ADMIN, Role.OWNER, Role.MASTER], color: 'bg-fuchsia-600' },
      { id: 'RECEIPTS', icon: BookOpen, label: 'Ledger', sub: 'Books', roles: [Role.ADMIN, Role.OWNER, Role.MASTER], color: 'bg-sky-700' },
      { id: 'RECEIPT_DOWNLOAD', icon: Receipt, label: 'My Receipts', sub: 'Invoices & Slips', roles: [Role.USER], color: 'bg-emerald-700' },
      { id: 'FINANCE', icon: IndianRupee, label: 'Analytics', sub: 'Revenue', roles: [Role.OWNER, Role.MASTER, Role.ADMIN], color: 'bg-purple-600' },
      { id: 'BACKUP_SYNC_HUB', icon: UploadCloud, label: 'Cloud Backup & Sync', sub: 'Data Hub', roles: [Role.ADMIN, Role.OWNER, Role.MASTER], color: 'bg-sky-600' },
      { id: 'GOVERNANCE_MATRIX', icon: Command, label: 'Gov Matrix', sub: 'Authority', roles: [Role.OWNER, Role.MASTER], color: 'bg-red-600' },
      { id: 'CONTROL_APP', icon: SlidersHorizontal, label: 'Settings', sub: 'Config', roles: [Role.OWNER, Role.MASTER], color: 'bg-slate-800' },
      { id: 'SYSTEM_AUDIT', icon: ClipboardList, label: 'Audit Logs', sub: 'Action History', roles: [Role.OWNER, Role.MASTER], color: 'bg-stone-700' },
      { id: 'LAYOUT', icon: Layers, label: 'Architecture', sub: 'Build Cabins', roles: [Role.OWNER, Role.MASTER], color: 'bg-lime-700' },
      { id: 'SEATS_ID', icon: QrCode, label: 'Label Gen', sub: 'Print QRs', roles: [Role.OWNER, Role.MASTER], color: 'bg-teal-700' },
      { id: 'SETTINGS', icon: Settings, label: 'Core', sub: 'Master Setup', roles: [Role.MASTER], color: 'bg-gray-900' },
      { id: 'STUDENT_SEAT_PORTAL', icon: Armchair, label: 'My Seat & Vacancy', sub: 'Seat Portal', roles: [Role.USER], color: 'bg-emerald-600' },
      { id: 'MEMBERSHIP_EXTENSION', icon: Zap, label: 'Extend Plan', sub: 'Renewal Request', roles: [Role.USER], color: 'bg-amber-500' },
      { id: 'PERSONAL_ID', icon: IdCard, label: 'My ID', sub: 'Credentials', roles: [Role.USER, Role.ADMIN, Role.OWNER, Role.MASTER], color: 'bg-indigo-500' },
      { id: 'MESSENGER', icon: MessageSquare, label: 'Messenger', sub: 'Signals', roles: [Role.USER, Role.ADMIN, Role.OWNER, Role.MASTER], color: 'bg-brand-500', lock: gov?.messangerpagelock },
    ];
  }, [appSettings, onAddMember, onOpenBroadcast]);

  const filteredItems = useMemo(() => {
    return allPossibleItems.filter(item => {
      const hasRole = item.roles.includes(currentUser.role);
      const isLocked = item.lock === true && (currentUser.role === Role.USER || currentUser.role === Role.ADMIN);
      const matchesSearch = item.label.toLowerCase().includes(menuSearch.toLowerCase()) || item.sub.toLowerCase().includes(menuSearch.toLowerCase());
      return hasRole && !isLocked && matchesSearch;
    });
  }, [allPossibleItems, currentUser.role, menuSearch]);

  const categories = [
    { name: "Seat Matrix", ids: ['AVAILABILITY', 'VACANCY_AUDIT_REPORT', 'ALLOCATION', 'SEAT_HISTORY', 'STUDENT_SEAT_PORTAL', 'LAYOUT', 'SEATS_ID'] },
    { name: "Ops & Desk", ids: ['DAILY_TASKS', 'WHATSAPP_DISPATCH', 'OMNI_SCAN', 'ADD_MEMBER', 'BROADCAST_UPDATE', 'APPROVALS', 'IDENTITY_VERIFICATION', 'ADMIN_OPERATIONS'] },
    { name: "Members & Registry", ids: ['MEMBERSHIP_HUB', 'FEE_INSTALLMENTS', 'MEMBERSHIP_EDIT', 'EXPIRY', 'MEMBERS', 'FLEXIBLE_BOOKING', 'RECEIPTS', 'MESSENGER'] },
    { name: "Finance & Cloud", ids: ['FINANCE', 'BACKUP_SYNC_HUB', 'SYSTEM_AUDIT', 'GOVERNANCE_MATRIX', 'GOVERNANCE', 'CONTROL_APP', 'SETTINGS'] },
    { name: "Personal & Access", ids: ['DASHBOARD', 'PERSONAL_ID', 'MEMBERSHIP_EXTENSION', 'RECEIPT_DOWNLOAD'] }
  ];

  // Screen quadrant detection & viewport-clamped popover geometry (prevents clipping on narrow mobile screens)
  const vw = viewport.w;
  const vh = viewport.h;
  const { w: fabW, h: fabH } = getFabMetrics();
  const fabCenterX = position.x + fabW / 2;
  const fabCenterY = position.y + fabH / 2;
  const isRightSide = fabCenterX > vw / 2;
  const isBottomSide = fabCenterY > vh / 2;
  const safeBottomPx = Math.max(12, bottomSafeOffset);
  const popoverWidth = Math.min(Math.max(248, vw - 16), 332);
  const rawPopoverLeft = isRightSide ? (position.x + fabW - popoverWidth) : position.x;
  const clampedPopoverLeft = Math.max(8, Math.min(rawPopoverLeft, Math.max(8, vw - popoverWidth - 8)));
  const clampedPopoverBottom = Math.max(safeBottomPx, Math.min(vh - position.y + 10, Math.max(safeBottomPx, vh - 120)));
  const clampedPopoverTop = Math.max(12, Math.min(position.y + fabH + 10, Math.max(12, vh - 220 - safeBottomPx)));

  // Viewport-aware circular radial arc geometry around the open side of the FAB
  type RadialArcNode = {
    id: string;
    label: string;
    shortLabel: string;
    icon: React.ComponentType<{ className?: string }>;
    colorClass: string;
    isActive: boolean;
    badgeCount?: number;
    onClick: () => void;
    onPreload?: () => void;
    left: number;
    top: number;
    dx: number;
    dy: number;
  };

  const radialArcNodes = useMemo<RadialArcNode[]>(() => {
    const rawItems: Array<Omit<RadialArcNode, 'left' | 'top' | 'dx' | 'dy'>> = [
      ...topSatelliteItems.map((item) => ({
        id: item.id,
        label: item.label,
        shortLabel: item.label
          .replace(' & Expiry Desk', '')
          .replace(' Enrollment', '')
          .replace(' Form', '')
          .replace('Interactive ', '')
          .replace('Membership ', ''),
        icon: item.icon,
        colorClass: item.colorClass,
        isActive: item.actionType === 'TAB' && activeTab === item.tabTarget,
        badgeCount: item.tabTarget === 'DAILY_TASKS' && unseenTaskCount > 0 ? unseenTaskCount : undefined,
        onPreload: () => {
          if (item.tabTarget) preloadTab(item.tabTarget);
        },
        onClick: () => {
          handleExecuteShortcut(item);
        }
      })),
      {
        id: '__RADIAL_MENU__',
        label: 'Full Menu & Search',
        shortLabel: 'Menu',
        icon: LayoutGrid,
        colorClass: isRoyal ? 'bg-[#D4AF37] text-slate-950' : 'bg-slate-800',
        isActive: isQuickMenuOpen,
        onClick: () => {
          setIsRadialArcOpen(false);
          setIsQuickMenuOpen(true);
        }
      }
    ];

    const count = rawItems.length;
    const nearBottom = fabCenterY > vh - safeBottomPx - 128;
    const nearTop = fabCenterY < 132;

    // Pick angular sweep (in degrees, screen coords: 0=right, 90=down, 180=left, 270=-90=up)
    let startDeg: number;
    let endDeg: number;
    if (isRightSide) {
      if (nearBottom) {
        // Fan cleanly into upper-left quadrant above bottom bar
        startDeg = 266;
        endDeg = 166;
      } else if (nearTop) {
        // Fan cleanly into lower-left quadrant
        startDeg = 194;
        endDeg = 94;
      } else {
        // Full side semi-arc on the left side
        startDeg = 248;
        endDeg = 112;
      }
    } else {
      if (nearBottom) {
        // Fan cleanly into upper-right quadrant above bottom bar
        startDeg = -86;
        endDeg = 14;
      } else if (nearTop) {
        // Fan cleanly into lower-right quadrant
        startDeg = -14;
        endDeg = 86;
      } else {
        // Full side semi-arc on the right side
        startDeg = -68;
        endDeg = 68;
      }
    }

    const totalSpanRad = (Math.abs(endDeg - startDeg) * Math.PI) / 180;
    const stepRad = count > 1 ? totalSpanRad / (count - 1) : 0;
    const minChordRadius =
      count > 1 && stepRad > 0.05
        ? Math.ceil(54 / (2 * Math.sin(stepRad / 2)))
        : 84;
    const radius = Math.max(84, Math.min(118, minChordRadius));

    const nodeSize = 44;
    const minX = 12;
    const maxX = Math.max(minX, vw - nodeSize - 12);
    const minY = 12;
    const maxY = Math.max(minY, vh - safeBottomPx - nodeSize - 14);

    return rawItems.map((item, idx) => {
      const t = count === 1 ? 0.5 : idx / (count - 1);
      const deg = startDeg + (endDeg - startDeg) * t;
      const rad = (deg * Math.PI) / 180;
      const rawCenterX = fabCenterX + Math.cos(rad) * radius;
      const rawCenterY = fabCenterY + Math.sin(rad) * radius;
      const clampedLeft = Math.max(minX, Math.min(maxX, rawCenterX - nodeSize / 2));
      const clampedTop = Math.max(minY, Math.min(maxY, rawCenterY - nodeSize / 2));
      return {
        ...item,
        left: clampedLeft,
        top: clampedTop,
        dx: fabCenterX - (clampedLeft + nodeSize / 2),
        dy: fabCenterY - (clampedTop + nodeSize / 2)
      };
    });
  }, [topSatelliteItems, activeTab, unseenTaskCount, isRoyal, isQuickMenuOpen, fabCenterX, fabCenterY, vw, vh, safeBottomPx, isRightSide]);

  return (
    <>
      {/* AI COMPANION DIALOG (Management Only) */}
      {showAIChat && currentUser?.role && currentUser.role !== Role.USER && (
        <React.Suspense fallback={null}>
          <AIChatWindow 
            isOpen={showAIChat} 
            onClose={() => setShowAIChat(false)} 
            theme={theme} 
            currentUser={currentUser} 
            contextData={{ 
              users, 
              seats, 
              bookings, 
              settings: appSettings,
              seatHistory: MockDb.getSeatHistory(),
              pmSeatHistory: MockDb.getPmSeatHistory(),
              receiptBooks: MockDb.getReceiptBooks(),
              feeInstallments: MockDb.getInstallments(),
              flexibleBookings: MockDb.getFlexibleBookings(),
              logs: MockDb.getLogs(),
              extensionRequests: MockDb.getExtensionRequests(),
              seatShiftRequests: MockDb.getSeatShiftRequests(),
              broadcasts: MockDb.getBroadcasts()
            }} 
            appSettings={appSettings} 
            onNavigateTab={setActiveTab}
          />
        </React.Suspense>
      )}


      {/* FLOATING SHORTCUTS CUSTOMIZER MODAL */}
      {isCustomizerOpen && (
        <FloatingShortcutsCustomizer
          isOpen={isCustomizerOpen}
          onClose={() => setIsCustomizerOpen(false)}
          theme={theme}
          currentUserRole={currentUser?.role || Role.ADMIN}
          enabledShortcutIds={enabledShortcutIds}
          shortcutOrder={shortcutOrder}
          onSaveConfig={handleSaveShortcutsConfig}
          onResetToDefault={handleResetShortcuts}
        />
      )}

      {/* FULL COMMAND MATRIX MODAL — EXECUTIVE SCI-FI COMMAND LAUNCHER */}
      {isFullMatrixOpen && (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center p-2 sm:p-4 animate-in fade-in duration-200">
          <div 
            className="fixed inset-0 bg-slate-950/80 backdrop-blur-md" 
            onClick={() => setIsFullMatrixOpen(false)} 
          />

          <section className={`relative w-full max-w-3xl max-h-[90dvh] overflow-hidden rounded-3xl shadow-[0_28px_80px_rgba(0,0,0,0.65)] border flex flex-col z-10 ${
            isRoyal 
              ? 'bg-[#031236]/95 border-[#D4AF37]/45 text-white' 
              : 'bg-white/95 dark:bg-[#060f1e]/95 border-teal-500/30 dark:border-cyan-400/35 text-slate-900 dark:text-white'
          }`}>
            {/* Sci-Fi Micro Grid + Top Luminous Laser Hairline */}
            <div className="absolute inset-0 scifi-hud-grid opacity-35 pointer-events-none" />
            <div className={`absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-transparent ${
              isRoyal ? 'via-[#FFE885]' : 'via-cyan-400'
            } to-transparent pointer-events-none`} />

            {/* Tactical Corner Reticles */}
            <div className="absolute top-2.5 left-2.5 w-3 h-3 border-t-2 border-l-2 border-cyan-400/60 pointer-events-none" />
            <div className="absolute top-2.5 right-2.5 w-3 h-3 border-t-2 border-r-2 border-cyan-400/60 pointer-events-none" />

            {/* Executive Header */}
            <div className={`relative z-10 p-3 sm:p-4 border-b flex flex-wrap items-center justify-between gap-2.5 ${
              isRoyal ? 'border-[#D4AF37]/25 bg-[#D4AF37]/10' : 'border-slate-200/80 dark:border-cyan-500/20 bg-slate-50/80 dark:bg-slate-950/60'
            }`}>
              <div className="flex items-center gap-3 min-w-0 flex-1">
                <div className="relative shrink-0">
                  <svg viewBox="0 0 44 44" className="absolute -inset-1 w-[calc(100%+8px)] h-[calc(100%+8px)] scifi-orbital-fast pointer-events-none opacity-80" aria-hidden="true">
                    <circle cx="22" cy="22" r="20" fill="none" stroke={isRoyal ? '#FFE885' : '#22d3ee'} strokeWidth="1.4" strokeDasharray="8 5" />
                  </svg>
                  <div className={`w-9 h-9 rounded-xl flex items-center justify-center font-display font-black text-sm shadow-md relative z-10 ${
                    isRoyal ? 'bg-gradient-to-br from-[#FFE885] to-[#D4AF37] text-slate-950' : 'bg-gradient-to-br from-cyan-400 to-teal-500 text-slate-950'
                  }`}>
                    {currentUser.name.charAt(0).toUpperCase()}
                  </div>
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="font-display text-sm sm:text-base font-black uppercase tracking-tight truncate">
                      Quantum Command Matrix
                    </h3>
                    <Badge status={currentUser.role} />
                  </div>
                  <p className="font-mono text-[9.5px] opacity-65 truncate">
                    {currentUser.name} · {filteredItems.length} Active Modules Online
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button 
                  type="button"
                  onClick={() => { setIsCustomizerOpen(true); setIsFullMatrixOpen(false); }}
                  className="px-2.5 py-1.5 rounded-xl bg-cyan-500/15 text-cyan-600 dark:text-cyan-300 border border-cyan-500/30 hover:bg-cyan-500/25 text-[10px] font-mono font-black uppercase tracking-wider flex items-center gap-1.5 transition-colors cursor-pointer"
                  title="Configure Floating Shortcuts"
                >
                  <Sliders className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Customize</span>
                </button>
                <button 
                  type="button"
                  onClick={() => setIsFullMatrixOpen(false)}
                  className="p-1.5 rounded-xl bg-current/5 hover:bg-rose-500/20 hover:text-rose-400 border border-current/10 transition-colors cursor-pointer"
                  title="Close Matrix (Esc)"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Live Executive Telemetry Strip (Staff Quick-Jump Metrics) */}
            {isStaff && pulseMetrics && (
              <div className="relative z-10 px-3 sm:px-4 pt-3 grid grid-cols-2 sm:grid-cols-4 gap-2">
                <button
                  type="button"
                  onClick={() => { preloadTab('DAILY_TASKS'); setActiveTab('DAILY_TASKS'); setIsFullMatrixOpen(false); }}
                  className={`p-2.5 rounded-2xl border text-left transition-all cursor-pointer flex items-center justify-between gap-2 ${
                    unseenTaskCount > 0
                      ? 'bg-rose-500/12 border-rose-500/40 hover:bg-rose-500/20'
                      : 'bg-cyan-500/10 border-cyan-500/25 hover:bg-cyan-500/15'
                  }`}
                >
                  <div className="min-w-0">
                    <span className="font-mono text-[8.5px] font-black uppercase tracking-wider opacity-70 block truncate">Daily Tasks</span>
                    <span className={`font-display text-lg font-black tabular-nums leading-tight ${unseenTaskCount > 0 ? 'text-rose-500 dark:text-rose-300' : 'text-cyan-600 dark:text-cyan-300'}`}>
                      {unseenTaskCount} New
                    </span>
                  </div>
                  <Bell className={`w-4 h-4 shrink-0 ${unseenTaskCount > 0 ? 'text-rose-500 animate-bounce' : 'text-cyan-400'}`} />
                </button>

                <button
                  type="button"
                  onClick={() => { preloadTab('APPROVALS'); setActiveTab('APPROVALS'); setIsFullMatrixOpen(false); }}
                  className="p-2.5 rounded-2xl bg-amber-500/10 hover:bg-amber-500/18 border border-amber-500/30 text-left transition-all cursor-pointer flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <span className="font-mono text-[8.5px] font-black uppercase tracking-wider opacity-70 block truncate">Approvals</span>
                    <span className="font-display text-lg font-black text-amber-600 dark:text-amber-300 tabular-nums leading-tight">
                      {pulseMetrics.pendingApprovals}
                    </span>
                  </div>
                  <ShieldAlert className="w-4 h-4 text-amber-500 shrink-0" />
                </button>

                <button
                  type="button"
                  onClick={() => { preloadTab('AVAILABILITY'); setActiveTab('AVAILABILITY'); setIsFullMatrixOpen(false); }}
                  className="p-2.5 rounded-2xl bg-emerald-500/10 hover:bg-emerald-500/18 border border-emerald-500/30 text-left transition-all cursor-pointer flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <span className="font-mono text-[8.5px] font-black uppercase tracking-wider opacity-70 block truncate">Vacant Seats</span>
                    <span className="font-display text-lg font-black text-emerald-600 dark:text-emerald-300 tabular-nums leading-tight">
                      {pulseMetrics.vacantSeats}
                    </span>
                  </div>
                  <Armchair className="w-4 h-4 text-emerald-500 shrink-0" />
                </button>

                <button
                  type="button"
                  onClick={() => { preloadTab('FEE_INSTALLMENTS'); setActiveTab('FEE_INSTALLMENTS'); setIsFullMatrixOpen(false); }}
                  className="p-2.5 rounded-2xl bg-indigo-500/10 hover:bg-indigo-500/18 border border-indigo-500/30 text-left transition-all cursor-pointer flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <span className="font-mono text-[8.5px] font-black uppercase tracking-wider opacity-70 block truncate">Overdue Dues</span>
                    <span className="font-display text-lg font-black text-indigo-600 dark:text-indigo-300 tabular-nums leading-tight">
                      {pulseMetrics.overdueInstallments}
                    </span>
                  </div>
                  <Coins className="w-4 h-4 text-indigo-400 shrink-0" />
                </button>
              </div>
            )}

            {/* Search + Category Filter Bar */}
            <div className="relative z-10 px-3 sm:px-4 py-2.5 border-b border-current/10 space-y-2">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-cyan-500" />
                <input 
                  type="text" 
                  placeholder="Instant command search (e.g. Daily Tasks, Seats, Finance, Backup)..." 
                  className="w-full pl-9 pr-8 py-2 rounded-xl text-xs font-semibold outline-none bg-slate-100/90 dark:bg-black/40 border border-slate-200 dark:border-cyan-500/25 focus:border-cyan-400 focus:ring-2 focus:ring-cyan-400/20 transition-all"
                  value={menuSearch}
                  onChange={e => setMenuSearch(e.target.value)}
                />
                {menuSearch && (
                  <button
                    type="button"
                    onClick={() => setMenuSearch('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 rounded text-slate-400 hover:text-slate-200 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 custom-scrollbar">
                <button
                  type="button"
                  onClick={() => setActiveMatrixCategory('ALL')}
                  className={`px-2.5 py-1 rounded-lg font-mono text-[10px] font-black uppercase tracking-wider whitespace-nowrap transition-all cursor-pointer border ${
                    activeMatrixCategory === 'ALL'
                      ? isRoyal
                        ? 'bg-[#D4AF37] text-slate-950 border-[#FFE885]'
                        : 'bg-cyan-400 text-slate-950 border-cyan-300 shadow-xs'
                      : 'bg-current/[0.04] border-current/10 opacity-70 hover:opacity-100'
                  }`}
                >
                  All Modules ({filteredItems.length})
                </button>
                {categories.map((cat) => {
                  const count = filteredItems.filter((item) => cat.ids.includes(item.id)).length;
                  if (count === 0) return null;
                  const active = activeMatrixCategory === cat.name;
                  return (
                    <button
                      key={cat.name}
                      type="button"
                      onClick={() => setActiveMatrixCategory(cat.name)}
                      className={`px-2.5 py-1 rounded-lg font-mono text-[10px] font-black uppercase tracking-wider whitespace-nowrap transition-all cursor-pointer border ${
                        active
                          ? isRoyal
                            ? 'bg-[#D4AF37] text-slate-950 border-[#FFE885]'
                            : 'bg-cyan-400 text-slate-950 border-cyan-300 shadow-xs'
                          : 'bg-current/[0.04] border-current/10 opacity-70 hover:opacity-100'
                      }`}
                    >
                      {cat.name} ({count})
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Matrix Command Tiles */}
            <div className="relative z-10 flex-1 overflow-y-auto p-3 sm:p-4 space-y-4 custom-scrollbar">
              {categories
                .filter((cat) => activeMatrixCategory === 'ALL' || activeMatrixCategory === cat.name)
                .map((cat, idx) => {
                  const itemsInCategory = filteredItems.filter(item => cat.ids.includes(item.id));
                  if (itemsInCategory.length === 0) return null;

                  return (
                    <div key={idx} className="space-y-2">
                      <div className="flex items-center gap-2">
                        <span className="w-1.5 h-1.5 rounded-full bg-cyan-400" />
                        <span className="font-mono text-[9.5px] font-black uppercase tracking-[0.18em] opacity-65">
                          {cat.name}
                        </span>
                        <div className="h-[1px] flex-1 bg-current/10" />
                        <span className="font-mono text-[9px] opacity-45 tabular-nums">{itemsInCategory.length}</span>
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
                        {itemsInCategory.map((item) => {
                          const isCurrentActive = activeTab === item.id;
                          const isDailyTasks = item.id === 'DAILY_TASKS';
                          return (
                            <button
                              key={item.id}
                              type="button"
                              onMouseEnter={() => preloadTab(item.id)}
                              onTouchStart={() => preloadTab(item.id)}
                              onClick={() => {
                                if (item.action) item.action();
                                else setActiveTab(item.id);
                                setIsFullMatrixOpen(false);
                              }}
                              className={`relative flex items-center gap-2.5 p-2.5 rounded-2xl transition-all text-left group cursor-pointer border ${
                                isCurrentActive
                                  ? isRoyal
                                    ? 'bg-[#D4AF37]/20 border-[#D4AF37] shadow-[0_0_18px_rgba(212,175,55,0.28)]'
                                    : 'bg-cyan-500/15 border-cyan-400 shadow-[0_0_18px_rgba(34,211,238,0.22)]'
                                  : 'bg-current/[0.03] border-current/10 hover:border-cyan-400/50 hover:bg-cyan-500/10 active:scale-[0.98]'
                              }`}
                            >
                              <div className={`relative w-9 h-9 rounded-xl flex items-center justify-center text-white shrink-0 ${item.color} shadow-sm ${isCurrentActive ? 'scale-105 ring-2 ring-white/50' : 'group-hover:scale-105'} transition-transform`}>
                                <item.icon className="w-4 h-4" />
                                {isDailyTasks && unseenTaskCount > 0 && (
                                  <span className="absolute -top-1.5 -right-1.5 min-w-[16px] h-[16px] px-1 rounded-full bg-rose-500 text-white font-mono text-[8.5px] font-black flex items-center justify-center ring-2 ring-slate-950 animate-pulse tabular-nums">
                                    {unseenTaskCount > 99 ? '99+' : unseenTaskCount}
                                  </span>
                                )}
                              </div>
                              <div className="min-w-0 flex-1">
                                <p className={`font-display text-[11px] leading-tight truncate ${
                                  isCurrentActive
                                    ? isRoyal ? 'font-black text-[#FFE885]' : 'font-black text-cyan-600 dark:text-cyan-300'
                                    : 'font-bold'
                                }`}>
                                  {item.label}
                                </p>
                                {(isCurrentActive || (isDailyTasks && unseenTaskCount > 0)) && (
                                  <p className="font-mono text-[8.5px] opacity-65 uppercase truncate mt-0.5">
                                    {isCurrentActive ? 'Active' : `${unseenTaskCount} Unseen`}
                                  </p>
                                )}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
            </div>

            {/* Executive Footer */}
            <div className={`relative z-10 px-3 sm:px-4 py-2.5 border-t flex flex-wrap items-center justify-between gap-2 text-xs ${
              isRoyal ? 'border-[#D4AF37]/25 bg-[#D4AF37]/10' : 'border-current/10 bg-slate-50/80 dark:bg-slate-950/60'
            }`}>
              <button
                type="button"
                onClick={async () => { setIsSyncing(true); await onRefresh(); setIsSyncing(false); }}
                className="px-3 py-1.5 rounded-xl bg-current/5 hover:bg-cyan-500/15 border border-current/10 flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-wider transition-colors cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin text-cyan-400' : 'text-cyan-500'}`} />
                <span>{isSyncing ? 'Syncing...' : 'Cloud Sync'}</span>
              </button>
              <span className="font-mono text-[9.5px] opacity-55 hidden sm:inline">ESC</span>
            </div>
          </section>
        </div>
      )}

      {/* QUICK ACTIONS BACKDROP */}
      {isQuickMenuOpen && (
        <div 
          className="fixed inset-0 bg-black/40 z-[9990] animate-in fade-in duration-150" 
          onClick={() => setIsQuickMenuOpen(false)} 
        />
      )}

      {/* SLEEK QUICK ACTIONS POPOVER CARD — RENDERED OUTSIDE FAB WRAPPER SO FIXED POSITIONING NEVER CLIPS */}
      {!isMinimized && isQuickMenuOpen && !isDragging && (
        <div 
          onClick={(e) => e.stopPropagation()}
          onPointerDown={(e) => e.stopPropagation()}
          style={{
            left: `${clampedPopoverLeft}px`,
            width: `${popoverWidth}px`,
            ...(isBottomSide
              ? { bottom: `${clampedPopoverBottom}px` }
              : { top: `${clampedPopoverTop}px` }),
          }}
          className={`fixed max-h-[min(76dvh,540px)] overflow-y-auto overflow-x-hidden rounded-2xl p-2.5 sm:p-3 shadow-[0_24px_60px_rgba(0,0,0,0.48)] border backdrop-blur-2xl z-[9998] flex flex-col gap-2 animate-in zoom-in-95 duration-200 cursor-default ${
            isRoyal 
              ? 'bg-[#031236]/95 border-[#D4AF37]/45 text-white' 
              : 'bg-white/95 dark:bg-[#071121]/95 border-teal-500/30 dark:border-cyan-400/35 text-slate-900 dark:text-white'
          }`}
        >
          {/* Top Luminous Accent Hairline */}
          <div className={`absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-transparent ${
            isRoyal ? 'via-[#FFE885]' : 'via-cyan-400'
          } to-transparent pointer-events-none`} />

          {/* Popover Header */}
          <div className="flex items-center justify-between pb-1.5 border-b border-current/10">
            <div className="flex items-center gap-2">
              <div className={`relative w-7 h-7 rounded-lg flex items-center justify-center ${
                isRoyal ? 'bg-gradient-to-br from-[#FFE885] to-[#D4AF37] text-slate-950' : 'bg-gradient-to-br from-cyan-400 to-teal-500 text-slate-950 shadow-[0_0_12px_rgba(34,211,238,0.4)]'
              }`}>
                <Zap className="w-3.5 h-3.5" />
              </div>
              <h4 className="font-display text-[11.5px] font-black uppercase tracking-wider leading-none">
                Quick Actions
              </h4>
            </div>

            <div className="flex items-center gap-0.5">
              <button
                type="button"
                onClick={toggleQuickGrid}
                className={`p-1 rounded-md transition-colors cursor-pointer ${
                  isQuickGrid
                    ? 'bg-teal-500/15 text-teal-600 dark:text-teal-400'
                    : 'hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400'
                }`}
                title={isQuickGrid ? 'Switch to List View' : 'Switch to 2-Col Grid View'}
              >
                <LayoutGrid className="w-3 h-3" />
              </button>
              <button
                type="button"
                onClick={togglePositionLock}
                className={`p-1 rounded-md transition-colors cursor-pointer ${
                  isPositionLocked
                    ? 'bg-amber-500/20 text-amber-600 dark:text-amber-400'
                    : 'hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400'
                }`}
                title={isPositionLocked ? 'Unlock FAB Drag Position' : 'Lock FAB Drag Position'}
              >
                {isPositionLocked ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsCustomizerOpen(true);
                  setIsQuickMenuOpen(false);
                }}
                className="p-1 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-teal-600 dark:hover:text-teal-400 transition-colors cursor-pointer"
                title="Manage / Customize Shortcuts"
              >
                <Sliders className="w-3 h-3" />
              </button>
              <button
                type="button"
                onClick={() => setIsQuickMenuOpen(false)}
                className="p-1 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors cursor-pointer"
                title="Close"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {fabNotice && (
            <div className="px-2.5 py-1.5 rounded-lg bg-amber-500/15 border border-amber-500/30 text-amber-700 dark:text-amber-300 text-[10px] font-bold">
              {fabNotice}
            </div>
          )}

          {/* LIVE LIBRARY PULSE STRIP (STAFF ONLY) */}
          {isStaff && pulseMetrics && (
            <div className="grid grid-cols-3 gap-1">
              <button
                type="button"
                onClick={() => { preloadTab('APPROVALS'); setActiveTab('APPROVALS'); setIsQuickMenuOpen(false); }}
                className="p-1.5 rounded-xl bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/25 text-center transition-colors cursor-pointer"
              >
                <div className="text-xs font-black text-amber-600 dark:text-amber-400 tabular-nums leading-tight">{pulseMetrics.pendingApprovals}</div>
                <div className="text-[8px] font-black uppercase text-slate-500 dark:text-slate-400 truncate">Approvals</div>
              </button>
              <button
                type="button"
                onClick={() => { preloadTab('AVAILABILITY'); setActiveTab('AVAILABILITY'); setIsQuickMenuOpen(false); }}
                className="p-1.5 rounded-xl bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/25 text-center transition-colors cursor-pointer"
              >
                <div className="text-xs font-black text-emerald-600 dark:text-emerald-400 tabular-nums leading-tight">{pulseMetrics.vacantSeats}</div>
                <div className="text-[8px] font-black uppercase text-slate-500 dark:text-slate-400 truncate">Vacant</div>
              </button>
              <button
                type="button"
                onClick={() => { preloadTab('FEE_INSTALLMENTS'); setActiveTab('FEE_INSTALLMENTS'); setIsQuickMenuOpen(false); }}
                className="p-1.5 rounded-xl bg-indigo-500/10 hover:bg-indigo-500/20 border border-indigo-500/25 text-center transition-colors cursor-pointer"
              >
                <div className="text-xs font-black text-indigo-600 dark:text-indigo-400 tabular-nums leading-tight">{pulseMetrics.overdueInstallments}</div>
                <div className="text-[8px] font-black uppercase text-slate-500 dark:text-slate-400 truncate">Overdue</div>
              </button>
            </div>
          )}

          {/* INSTANT MEMBER / SEAT FINDER (STAFF ONLY) */}
          {isStaff && (
            <div className="space-y-1">
              <div className="relative">
                <Search className="w-3 h-3 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={quickMemberQuery}
                  onChange={(e) => setQuickMemberQuery(e.target.value)}
                  placeholder="Quick Member / Phone / Seat lookup..."
                  className="w-full pl-7 pr-6 py-1.5 rounded-xl text-[11px] font-bold bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 outline-none focus:border-teal-500"
                />
                {quickMemberQuery && (
                  <button
                    type="button"
                    onClick={() => setQuickMemberQuery('')}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>

              {instantMemberMatches.length > 0 && (
                <div className="space-y-1 max-h-36 overflow-y-auto pr-0.5">
                  {instantMemberMatches.map(({ user: m, seatLabel }) => (
                    <div
                      key={`fab-match-${m.id}`}
                      className="p-1.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700 flex items-center justify-between gap-1.5"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="text-[11px] font-black truncate">{m.name}</div>
                        <div className="text-[9px] font-mono text-slate-500 dark:text-slate-400 truncate">
                          {seatLabel || 'No Seat'} • {m.phone || 'N/A'}
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        {m.phone && (
                          <a
                            href={`tel:${m.phone}`}
                            className="p-1 rounded-lg bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-500/25"
                            title="Call Member"
                          >
                            <Phone className="w-3 h-3" />
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={() => sendWhatsAppToUser(m)}
                          className="p-1 rounded-lg bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/25 cursor-pointer"
                          title="WhatsApp Message / Login Info"
                        >
                          <MessageCircle className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* CIRCULAR SIDE ARC CONFIGURATOR (PIN ANY DASHBOARD / PAGE / FORM INTO THE SIDE RADIAL ARC) */}
          <div className="p-2 rounded-xl bg-slate-100/80 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-800 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[10px] font-black uppercase tracking-wider text-teal-600 dark:text-teal-400">
                  Circular Side Icons ({topSatelliteItems.length}/4)
                </p>
                <p className="text-[8.5px] opacity-65 truncate">
                  Tap floating button to open icons in a circular side arc
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowTopIconPicker(prev => !prev)}
                className="px-2 py-1 rounded-lg bg-teal-600 hover:bg-teal-500 text-white text-[9.5px] font-black uppercase tracking-wider shrink-0 cursor-pointer"
              >
                {showTopIconPicker ? 'Done' : 'Customize'}
              </button>
            </div>

            {/* Active Top Pinned Chips */}
            {topSatelliteItems.length > 0 && !showTopIconPicker && (
              <div className="flex flex-wrap items-center gap-1 pt-0.5">
                {topSatelliteItems.map(tItem => {
                  const TIcon = tItem.icon;
                  return (
                    <span
                      key={`top-chip-${tItem.id}`}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[9.5px] font-bold"
                    >
                      <TIcon className="w-2.5 h-2.5 text-teal-500 shrink-0" />
                      <span className="truncate max-w-[92px]">{tItem.label}</span>
                      <button
                        type="button"
                        onClick={() => toggleTopPinnedId(tItem.id)}
                        className="text-slate-400 hover:text-rose-500 ml-0.5 cursor-pointer"
                        title="Remove from top of floating button"
                      >
                        <X className="w-2.5 h-2.5" />
                      </button>
                    </span>
                  );
                })}
              </div>
            )}

            {/* Dropdown Picker for any Dashboard / Page / Form */}
            {showTopIconPicker && (
              <div className="max-h-36 overflow-y-auto custom-scrollbar grid grid-cols-2 gap-1 pt-1">
                {allowedAllShortcuts
                  .filter(s => s.actionType === 'TAB' || s.actionType === 'ADD_MEMBER' || s.actionType === 'BROADCAST')
                  .map(s => {
                    const SIcon = s.icon;
                    const isPinned = topPinnedIds.includes(s.id);
                    return (
                      <button
                        key={`pick-top-${s.id}`}
                        type="button"
                        onClick={() => toggleTopPinnedId(s.id)}
                        className={`flex items-center gap-1.5 p-1.5 rounded-lg border text-left text-[10px] font-bold transition-all cursor-pointer ${
                          isPinned
                            ? 'bg-teal-500/15 border-teal-500 text-teal-700 dark:text-teal-300'
                            : 'bg-white/70 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 opacity-75 hover:opacity-100'
                        }`}
                      >
                        <span className={`w-5 h-5 rounded-md flex items-center justify-center text-white shrink-0 ${s.colorClass}`}>
                          <SIcon className="w-3 h-3" />
                        </span>
                        <span className="truncate flex-1">{s.label}</span>
                        {isPinned && <Check className="w-3 h-3 text-teal-500 shrink-0" />}
                      </button>
                    );
                  })}
              </div>
            )}
          </div>

          {/* Body: Custom Shortcuts (Grid or Compact List) */}
          <div className={`max-h-[240px] overflow-y-auto custom-scrollbar pr-0.5 ${isQuickGrid ? 'grid grid-cols-2 gap-1.5' : 'space-y-1'}`}>
            {activeSatelliteShortcuts.length === 0 ? (
              <div className={`py-4 px-2 text-center space-y-1.5 ${isQuickGrid ? 'col-span-2' : ''}`}>
                <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">No custom shortcuts selected yet.</p>
                <button
                  type="button"
                  onClick={() => { setIsCustomizerOpen(true); setIsQuickMenuOpen(false); }}
                  className="px-2.5 py-1 rounded-lg bg-teal-600 text-white text-[11px] font-bold shadow-xs hover:bg-teal-500 cursor-pointer"
                >
                  Choose Shortcuts
                </button>
              </div>
            ) : (
              activeSatelliteShortcuts.map((item) => {
                const ItemIcon = item.icon;
                const isCurrentActive = item.actionType === 'TAB' && activeTab === item.tabTarget;
                const isTopPinned = topPinnedIds.includes(item.id);
                return (
                  <div
                    key={item.id}
                    className={`w-full flex items-center gap-1.5 p-1.5 rounded-xl transition-all border text-left group ${
                      isCurrentActive
                        ? isRoyal
                          ? 'bg-[#D4AF37]/20 border-[#D4AF37] shadow-[0_0_12px_rgba(212,175,55,0.25)]'
                          : 'bg-teal-500/15 border-teal-500/60 dark:border-teal-400 shadow-[0_0_12px_rgba(20,184,166,0.2)]'
                        : 'border-transparent hover:bg-slate-100 dark:hover:bg-slate-800/70 hover:border-slate-200/80 dark:hover:border-slate-700'
                    }`}
                  >
                    <button
                      type="button"
                      onMouseEnter={() => { if (item.tabTarget) preloadTab(item.tabTarget); }}
                      onTouchStart={() => { if (item.tabTarget) preloadTab(item.tabTarget); }}
                      onClick={() => handleExecuteShortcut(item)}
                      className="flex items-center gap-2 flex-1 min-w-0 text-left cursor-pointer"
                    >
                      <div className={`relative w-7 h-7 rounded-lg flex items-center justify-center text-white shrink-0 ${item.colorClass} shadow-xs ${isCurrentActive ? 'scale-105 ring-2 ring-white/40' : 'group-hover:scale-105'} transition-transform`}>
                        <ItemIcon className="w-3.5 h-3.5" />
                        {item.tabTarget === 'DAILY_TASKS' && unseenTaskCount > 0 && (
                          <span className="absolute -top-1.5 -right-1.5 min-w-[14px] h-[14px] px-0.5 rounded-full bg-rose-500 text-white font-mono text-[8px] font-black flex items-center justify-center ring-1 ring-slate-950 tabular-nums">
                            {unseenTaskCount > 9 ? '9+' : unseenTaskCount}
                          </span>
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1">
                          <p className={`text-[11px] truncate transition-colors ${
                            isCurrentActive 
                              ? 'font-black text-teal-600 dark:text-teal-300' 
                              : 'font-bold text-slate-800 dark:text-slate-100 group-hover:text-teal-600 dark:group-hover:text-teal-400'
                          }`}>
                            {item.label}
                          </p>
                          {isCurrentActive && (
                            <span className="w-1.5 h-1.5 rounded-full bg-teal-500 shrink-0"></span>
                          )}
                        </div>
                        {!isQuickGrid && (
                          <p className="text-[8.5px] text-slate-400 dark:text-slate-500 truncate font-mono">
                            {item.subLabel || item.category}
                          </p>
                        )}
                      </div>
                    </button>
                    {!isQuickGrid && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleTopPinnedId(item.id);
                        }}
                        className={`px-1.5 py-0.5 rounded-md text-[8.5px] font-black uppercase tracking-wider shrink-0 transition-colors cursor-pointer ${
                          isTopPinned
                            ? 'bg-teal-500/20 text-teal-600 dark:text-teal-300 border border-teal-500/30'
                            : 'bg-slate-200/70 dark:bg-slate-800 text-slate-500 hover:text-teal-500'
                        }`}
                        title={isTopPinned ? 'Pinned in circular side arc (Click to remove)' : 'Pin icon in circular side arc'}
                      >
                        {isTopPinned ? '★ Arc' : '+ Arc'}
                      </button>
                    )}
                  </div>
                );
              })
            )}
          </div>

          {/* QUICK UTILITY FOOTER BAR */}
          <div className="pt-1.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-1">
            <button
              type="button"
              onClick={async () => {
                setIsSyncing(true);
                await onRefresh();
                setIsSyncing(false);
              }}
              className="px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-teal-500/15 text-[10px] font-black flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
              title="Force Cloud Sync"
            >
              <RefreshCw className={`w-3 h-3 ${isSyncing ? 'animate-spin text-teal-500' : ''}`} />
              <span>Sync</span>
            </button>
            {isStaff && (
              <button
                type="button"
                onClick={() => { setIsQuickMenuOpen(false); onAddMember(); }}
                className="px-2 py-1 rounded-lg bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/25 text-[10px] font-black flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                title="Add New Member"
              >
                <UserPlus className="w-3 h-3" />
                <span>Member</span>
              </button>
            )}
            {isStaff && (
              <button
                type="button"
                onClick={() => { setIsQuickMenuOpen(false); setShowAIChat(true); }}
                className="px-2 py-1 rounded-lg bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-500/25 text-[10px] font-black flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                title="Open Assistant Chat"
              >
                <Sparkles className="w-3 h-3" />
                <span>Chat</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => { setIsQuickMenuOpen(false); setIsFullMatrixOpen(true); }}
              className="px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-[10px] font-black flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
              title="All Commands Matrix"
            >
              <Grid className="w-3 h-3" />
              <span>Matrix</span>
            </button>
            <button
              type="button"
              onClick={toggleMinimize}
              className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-rose-500/15 text-slate-500 hover:text-rose-500 shrink-0 cursor-pointer"
              title="Minimize FAB"
            >
              <Minimize2 className="w-3 h-3" />
            </button>
          </div>
        </div>
      )}

      {/* TAP-TO-OPEN CIRCULAR RADIAL ARC BACKDROP + SIDE SATELLITE ORBS */}
      {isRadialArcOpen && !isQuickMenuOpen && !isFullMatrixOpen && !isCustomizerOpen && (
        <>
          <div
            data-no-print="true"
            onClick={() => setIsRadialArcOpen(false)}
            className="fixed inset-0 z-[9993] bg-slate-950/25 backdrop-blur-[1.5px] transition-opacity duration-150"
          />

          <div data-no-print="true" className="fixed inset-0 z-[9994] pointer-events-none">
            {radialArcNodes.map((node, idx) => {
              const NodeIcon = node.icon;
              const isMenuNode = node.id === '__RADIAL_MENU__';
              return (
                <div
                  key={`radial-arc-node-${node.id}`}
                  style={{
                    left: `${node.left}px`,
                    top: `${node.top}px`,
                    transitionDelay: `${idx * 22}ms`
                  }}
                  className="fixed pointer-events-auto flex flex-col items-center gap-1 transition-all duration-150 ease-out"
                >
                  <button
                    type="button"
                    onMouseEnter={() => {
                      bumpFabActivity();
                      node.onPreload?.();
                    }}
                    onTouchStart={() => {
                      bumpFabActivity();
                      node.onPreload?.();
                    }}
                    onClick={(e) => {
                      e.stopPropagation();
                      bumpFabActivity();
                      node.onClick();
                    }}
                    aria-label={node.label}
                    title={node.label}
                    className={`relative w-11 h-11 rounded-full flex items-center justify-center shadow-2xl border transition-transform duration-150 hover:scale-110 active:scale-95 cursor-pointer ${
                      node.isActive
                        ? isRoyal
                          ? 'bg-[#031236] border-[#FFE885] text-[#FFE885] ring-2 ring-[#D4AF37]/50'
                          : 'bg-slate-950 border-cyan-400 text-cyan-300 ring-2 ring-cyan-400/40'
                        : isMenuNode
                          ? isRoyal
                            ? 'bg-[#081b44] border-[#D4AF37]/75 text-[#FFE885]'
                            : 'bg-slate-900 border-white/25 text-white hover:border-cyan-400'
                          : 'bg-slate-950/95 border-white/20 text-white hover:border-cyan-400/70'
                    }`}
                  >
                    <span className={`w-8 h-8 rounded-full flex items-center justify-center ${
                      isMenuNode && isRoyal ? 'bg-[#D4AF37] text-slate-950' : `${node.colorClass} text-white`
                    } shadow-xs`}>
                      <NodeIcon className="w-4 h-4 stroke-[2.25]" />
                    </span>

                    {typeof node.badgeCount === 'number' && node.badgeCount > 0 && (
                      <span className="absolute -top-1 -right-1 min-w-[17px] h-[17px] px-1 rounded-full bg-rose-500 text-white font-mono text-[9px] font-bold flex items-center justify-center ring-2 ring-slate-950 tabular-nums">
                        {node.badgeCount > 99 ? '99+' : node.badgeCount}
                      </span>
                    )}
                  </button>

                  <span className="px-1.5 py-0.5 rounded-md bg-slate-950/90 text-white border border-white/15 text-[9.5px] font-semibold leading-none tracking-tight whitespace-nowrap max-w-[76px] truncate shadow-md">
                    {node.shortLabel}
                  </span>
                </div>
              );
            })}
          </div>
        </>
      )}

      {/* DRAGGABLE FLOATING ACTION HUB — TAP TO OPEN CIRCULAR SIDE ARC */}
      <div 
        ref={fabRef}
        data-no-print="true"
        onPointerDown={(e) => {
          bumpFabActivity();
          onPointerDown(e);
        }}
        onMouseEnter={bumpFabActivity}
        style={{ left: `${position.x}px`, top: `${position.y}px`, touchAction: 'none' }}
        className={`fixed z-[9995] flex flex-col items-end ${
          isQuickMenuOpen || isFullMatrixOpen || isCustomizerOpen
            ? 'opacity-0 pointer-events-none scale-90 transition-all duration-150'
            : 'opacity-100 scale-100'
        } ${isPositionLocked ? 'cursor-pointer' : 'cursor-grab active:cursor-grabbing'} select-none ${isDragging ? 'scale-105' : 'transition-transform duration-150'}`}
      >
        <div className="relative flex flex-col items-end">
          {isMinimized && !isRadialArcOpen ? (
            /* Compact Auto-Minimized Floating Orb — 1 tap opens Circular Side Arc */
            <button 
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                if (hasDraggedRef.current || Date.now() - lastDragEndAtRef.current < 220) return;
                setIsMinimized(false);
                try { localStorage.setItem('s100_fab_minimized', 'false'); } catch {}
                bumpFabActivity();
                setIsRadialArcOpen(true);
              }}
              aria-label="Open Quick Radial Actions"
              className={`relative w-11 h-11 rounded-full flex items-center justify-center shadow-xl border transition-all duration-150 hover:scale-105 active:scale-95 cursor-pointer ${
                isRoyal
                  ? 'bg-[#031236]/95 text-[#FFE885] border-[#D4AF37]/70'
                  : 'bg-slate-900/95 text-cyan-400 border-cyan-400/55'
              }`}
              title="Tap to open circular quick icons"
            >
              <Zap className="w-4 h-4 stroke-[2.5]" />
              {unseenTaskCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[16px] h-[16px] px-1 rounded-full bg-rose-500 text-white font-mono text-[8.5px] font-bold flex items-center justify-center ring-2 ring-slate-950 tabular-nums">
                  {unseenTaskCount > 9 ? '9+' : unseenTaskCount}
                </span>
              )}
            </button>
          ) : (
            /* THE MAIN FLOATING BUTTON (FAB) */
            <button 
              type="button"
              onClick={(e) => {
                bumpFabActivity();
                handleFabClick(e);
              }}
              aria-expanded={isRadialArcOpen || isQuickMenuOpen}
              aria-label={isRadialArcOpen ? 'Close Circular Menu' : 'Open Circular Quick Menu'}
              className={`relative overflow-hidden h-11 min-w-11 rounded-full flex items-center justify-center gap-2 shadow-2xl transition-all duration-150 border active:scale-95 cursor-pointer select-none group ${
                isRadialArcOpen
                  ? isRoyal
                    ? 'w-11 px-0 bg-[#031236] text-[#FFE885] border-[#FFE885] ring-2 ring-[#D4AF37]/45'
                    : 'w-11 px-0 bg-slate-950 text-cyan-300 border-cyan-400 ring-2 ring-cyan-400/40'
                  : isRoyal
                    ? 'px-3 sm:px-3.5 bg-gradient-to-r from-[#FFE885] via-[#D4AF37] to-[#B8891F] text-slate-950 border-white/40 shadow-[0_0_24px_rgba(212,175,55,0.4)] ring-2 ring-[#D4AF37]/30 hover:scale-105'
                    : 'px-3 sm:px-3.5 bg-gradient-to-r from-cyan-400 via-teal-400 to-emerald-400 text-slate-950 border-white/40 shadow-[0_0_24px_rgba(34,211,238,0.4)] ring-2 ring-cyan-400/30 hover:scale-105'
              }`}
              title={isRadialArcOpen ? 'Close Circular Icons' : 'Tap for Circular Quick Icons'}
            >
              <span className="relative flex items-center justify-center w-6 h-6 shrink-0">
                {isRadialArcOpen ? (
                  <X className="w-5 h-5 relative z-10 stroke-[2.5]" />
                ) : (
                  <Zap className="w-4 h-4 text-slate-950 relative z-10 stroke-[2.5]" />
                )}
              </span>

              {!isRadialArcOpen && (
                <span className="font-display text-xs font-black uppercase tracking-wider hidden sm:inline relative z-10">
                  Command
                </span>
              )}

              {!isRadialArcOpen && topSatelliteItems.length > 0 && (
                <span className={`relative z-10 px-1.5 py-0.5 rounded-full font-mono text-[10px] font-black leading-none tabular-nums ${
                  isRoyal ? 'bg-slate-950 text-[#FFE885]' : 'bg-slate-950/90 text-cyan-300'
                }`}>
                  {topSatelliteItems.length + 1}
                </span>
              )}
            </button>
          )}
        </div>
      </div>
    </>
  );
});

export default FloatingAdminMenu;

