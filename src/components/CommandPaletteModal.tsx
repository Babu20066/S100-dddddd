import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Search, CornerDownLeft, Sparkles, Grid,
  Users, Receipt, CheckCheck, MessageSquare,
  UserRound, Coins, Activity, Layout, X, Zap,
  UserPlus, RefreshCw, Printer, Maximize2, QrCode, Phone, BadgeCheck
} from 'lucide-react';
import { AppTheme } from '../../UI';
import { User, Seat, Role } from '../../types';

interface CommandPaletteModalProps {
  isOpen: boolean;
  onClose: () => void;
  onNavigateTab: (tabId: string) => void;
  onOpenAIChat?: () => void;
  onOpenAddMember?: () => void;
  onSyncCloud?: () => void;
  onToggleFullscreen?: () => void;
  theme: AppTheme;
  users: User[];
  seats: Seat[];
  currentRole?: string;
  onSelect20_9Ratio?: () => void;
}

interface PaletteAction {
  id: string;
  title: string;
  category: 'QUICK' | 'GO TO' | 'MEMBER' | 'SEAT';
  icon: React.ComponentType<{ className?: string }>;
  perform: () => void;
  meta?: string;
  phone?: string;
  keywords?: string;
}

export const CommandPaletteModal: React.FC<CommandPaletteModalProps> = ({
  isOpen,
  onClose,
  onNavigateTab,
  onOpenAIChat,
  onOpenAddMember,
  onSyncCloud,
  onToggleFullscreen,
  theme,
  users,
  seats,
  currentRole,
  onSelect20_9Ratio
}) => {
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const itemRefs = useRef<Array<HTMLDivElement | null>>([]);

  useEffect(() => {
    if (isOpen) {
      setQuery('');
      setSelectedIndex(0);
      window.setTimeout(() => inputRef.current?.focus(), 50);
    }
  }, [isOpen]);

  const isDark = theme === 'DARK' || theme === 'LUXURY' || theme === 'ROYAL';
  const isRoyal = theme === 'ROYAL';
  const isLuxury = theme === 'LUXURY';
  const isMember = currentRole === Role.USER;

  const defaultActions = useMemo<PaletteAction[]>(() => {
    const list: PaletteAction[] = isMember
      ? [
          {
            id: 'nav-dashboard',
            title: 'My Workspace',
            keywords: 'home main dashboard',
            category: 'GO TO',
            icon: Layout,
            perform: () => onNavigateTab('DASHBOARD')
          },
          {
            id: 'nav-my-seat-portal',
            title: 'Seat Portal',
            keywords: 'vacant berth allocation',
            category: 'GO TO',
            icon: Grid,
            perform: () => onNavigateTab('STUDENT_SEAT_PORTAL')
          },
          {
            id: 'nav-installments',
            title: 'Fee Installments',
            keywords: 'kist due payment',
            category: 'GO TO',
            icon: Coins,
            perform: () => onNavigateTab('FEE_INSTALLMENTS')
          },
          {
            id: 'nav-receipts',
            title: 'My Receipts',
            keywords: 'slip bill print',
            category: 'GO TO',
            icon: Receipt,
            perform: () => onNavigateTab('RECEIPT_DOWNLOAD')
          },
          {
            id: 'nav-profile',
            title: 'Profile & ID Card',
            keywords: 'qr pass pin details',
            category: 'GO TO',
            icon: UserRound,
            perform: () => onNavigateTab('MY_PROFILE')
          },
          {
            id: 'nav-performance',
            title: 'App Speed',
            keywords: 'cache performance fps',
            category: 'GO TO',
            icon: Activity,
            perform: () => onNavigateTab('APP_PERFORMANCE')
          }
        ]
      : [
          {
            id: 'nav-dashboard',
            title: 'Dashboard',
            keywords: 'home overview main',
            category: 'GO TO',
            icon: Layout,
            perform: () => onNavigateTab('DASHBOARD')
          },
          {
            id: 'nav-membership-hub',
            title: 'Membership Activation',
            keywords: 'renew instant receipt plan',
            category: 'GO TO',
            icon: BadgeCheck,
            perform: () => onNavigateTab('MEMBERSHIP_HUB')
          },
          {
            id: 'nav-daily-tasks',
            title: 'Daily Tasks',
            keywords: 'expiry call whatsapp followup',
            category: 'GO TO',
            icon: CheckCheck,
            perform: () => onNavigateTab('DAILY_TASKS')
          },
          {
            id: 'nav-checking',
            title: 'Checking & QR Scanner',
            keywords: 'verify scan member entry',
            category: 'GO TO',
            icon: QrCode,
            perform: () => onNavigateTab('IDENTITY_VERIFICATION')
          },
          {
            id: 'nav-allocation',
            title: 'Seat Allocation',
            keywords: 'map grid berth cabin',
            category: 'GO TO',
            icon: Grid,
            perform: () => onNavigateTab('ALLOCATION')
          },
          {
            id: 'nav-installments',
            title: 'Fee Installments',
            keywords: 'kist dues pending balance',
            category: 'GO TO',
            icon: Coins,
            perform: () => onNavigateTab('FEE_INSTALLMENTS')
          },
          {
            id: 'nav-members',
            title: 'Members Registry',
            keywords: 'students directory search',
            category: 'GO TO',
            icon: Users,
            perform: () => onNavigateTab('MEMBERS')
          },
          {
            id: 'nav-receipts',
            title: 'Receipts Ledger',
            keywords: 'cash book income finance',
            category: 'GO TO',
            icon: Receipt,
            perform: () => onNavigateTab('RECEIPTS')
          },
          {
            id: 'nav-whatsapp',
            title: 'WhatsApp Dispatch',
            keywords: 'broadcast reminders notice',
            category: 'GO TO',
            icon: MessageSquare,
            perform: () => onNavigateTab('WHATSAPP_DISPATCH')
          },
          {
            id: 'nav-performance',
            title: 'App Speed',
            keywords: 'cache performance optimize',
            category: 'GO TO',
            icon: Activity,
            perform: () => onNavigateTab('APP_PERFORMANCE')
          }
        ];

    // High-value Quick Operational Actions at top
    const quickActions: PaletteAction[] = [];

    if (onOpenAddMember && !isMember) {
      quickActions.push({
        id: 'act-add-member',
        title: 'Add New Member',
        keywords: 'register join student new',
        category: 'QUICK',
        icon: UserPlus,
        perform: onOpenAddMember
      });
    }

    if (onSyncCloud && !isMember) {
      quickActions.push({
        id: 'act-sync-cloud',
        title: 'Sync Cloud Now',
        keywords: 'sheets refresh fetch upload backup',
        category: 'QUICK',
        icon: RefreshCw,
        perform: onSyncCloud
      });
    }

    if (onOpenAIChat && currentRole && currentRole !== Role.USER) {
      quickActions.push({
        id: 'act-ai-copilot',
        title: 'Workspace AI',
        keywords: 'assistant query chat',
        category: 'QUICK',
        icon: Sparkles,
        perform: onOpenAIChat
      });
    }

    quickActions.push({
      id: 'act-print',
      title: 'Print Current Page',
      keywords: 'pdf paper receipt ledger',
      category: 'QUICK',
      icon: Printer,
      perform: () => {
        window.setTimeout(() => window.print(), 140);
      }
    });

    if (onToggleFullscreen) {
      quickActions.push({
        id: 'act-fullscreen',
        title: 'Toggle Fullscreen',
        keywords: 'expand screen viewport',
        category: 'QUICK',
        icon: Maximize2,
        perform: onToggleFullscreen
      });
    }

    if (onSelect20_9Ratio) {
      quickActions.push({
        id: 'act-20-9',
        title: 'Toggle 20:9 Mobile Frame',
        keywords: 'aspect ratio phone layout',
        category: 'QUICK',
        icon: Zap,
        perform: onSelect20_9Ratio
      });
    }

    return [...quickActions, ...list];
  }, [onNavigateTab, onOpenAIChat, onOpenAddMember, onSyncCloud, onToggleFullscreen, onSelect20_9Ratio, currentRole, isMember]);

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return defaultActions;

    const matchedActions = defaultActions.filter(
      (a) =>
        a.title.toLowerCase().includes(q) ||
        (a.keywords && a.keywords.toLowerCase().includes(q)) ||
        (a.meta && a.meta.toLowerCase().includes(q))
    );

    const matchedUsers: PaletteAction[] =
      currentRole && currentRole !== Role.USER
        ? users
            .filter(
              (u) =>
                u.status === 'ACTIVE' &&
                (String(u.name || '').toLowerCase().includes(q) ||
                  (u.phone && String(u.phone).includes(q)))
            )
            .slice(0, 6)
            .map((u) => ({
              id: `user-${u.id}`,
              title: u.name || 'Unnamed Member',
              meta: u.phone ? String(u.phone) : u.role,
              phone: u.phone ? String(u.phone) : undefined,
              category: 'MEMBER',
              icon: UserRound,
              perform: () => onNavigateTab('MEMBERS')
            }))
        : [];

    const matchedSeats: PaletteAction[] = seats
      .filter((s) => String(s.seatNumber || '').toLowerCase().includes(q))
      .slice(0, 5)
      .map((s) => ({
        id: `seat-${s.id}`,
        title: `Seat #${s.seatNumber}`,
        meta: `${s.status} · ${s.cabinId || 'Main'}`,
        category: 'SEAT',
        icon: Grid,
        perform: () => onNavigateTab(currentRole === Role.USER ? 'STUDENT_SEAT_PORTAL' : 'ALLOCATION')
      }));

    return [...matchedUsers, ...matchedSeats, ...matchedActions];
  }, [query, defaultActions, users, seats, onNavigateTab, currentRole]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  useEffect(() => {
    const el = itemRefs.current[selectedIndex];
    if (el) {
      el.scrollIntoView({ block: 'nearest' });
    }
  }, [selectedIndex]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedIndex((prev) => (prev + 1) % Math.max(1, filteredItems.length));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedIndex((prev) => (prev - 1 + filteredItems.length) % Math.max(1, filteredItems.length));
      } else if (e.key === 'Enter') {
        e.preventDefault();
        const selected = filteredItems[selectedIndex];
        if (selected) {
          selected.perform();
          onClose();
        }
      } else if (e.key === 'Escape') {
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, filteredItems, selectedIndex, onClose]);

  if (!isOpen) return null;

  return (
    <div
      data-no-print="true"
      className="fixed inset-0 z-50 flex items-start justify-center pt-12 sm:pt-20 px-3 bg-black/60 backdrop-blur-sm"
    >
      <div className="fixed inset-0" onClick={onClose} />

      <div
        className={`relative w-full max-w-xl rounded-2xl border shadow-2xl overflow-hidden z-10 ${
          isRoyal
            ? 'bg-[#04102b] border-[#D4AF37]/50 text-white'
            : isLuxury
              ? 'bg-[#14110e] border-amber-500/40 text-amber-50'
              : isDark
                ? 'bg-slate-900 border-cyan-500/35 text-white'
                : 'bg-white border-slate-200 text-slate-900'
        }`}
      >
        {/* Top Search Input Bar */}
        <div className="flex items-center gap-3 px-4 py-3.5 border-b border-black/10 dark:border-white/10">
          <Search className="w-4 h-4 opacity-60 shrink-0 text-teal-500" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={isMember ? 'Jump to page, action, or seat...' : 'Search member, phone, seat, or action...'}
            className="w-full bg-transparent text-sm sm:text-[15px] font-medium outline-none placeholder:opacity-45"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              className="p-1.5 rounded-lg opacity-60 hover:opacity-100 hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
              aria-label="Clear search"
            >
              <X className="w-4 h-4" />
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="text-[10px] font-mono px-2 py-1 rounded-md border border-black/10 dark:border-white/15 opacity-70 hover:opacity-100 shrink-0 cursor-pointer"
          >
            ESC
          </button>
        </div>

        {/* Results List */}
        <div className="max-h-[62vh] overflow-y-auto custom-scrollbar p-2 space-y-1">
          {filteredItems.length === 0 ? (
            <div className="py-10 text-center text-sm opacity-55 font-medium">
              No matches for &ldquo;{query}&rdquo;
            </div>
          ) : (
            filteredItems.map((item, idx) => {
              const isSelected = idx === selectedIndex;
              const Icon = item.icon;

              return (
                <div
                  key={item.id}
                  ref={(el) => {
                    itemRefs.current[idx] = el;
                  }}
                  onClick={() => {
                    item.perform();
                    onClose();
                  }}
                  onMouseEnter={() => setSelectedIndex(idx)}
                  className={`flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl text-xs transition-colors cursor-pointer ${
                    isSelected
                      ? isRoyal
                        ? 'bg-[#D4AF37]/20 text-[#FFFBEB] font-semibold ring-1 ring-[#D4AF37]/70'
                        : isLuxury
                          ? 'bg-amber-500/20 text-amber-100 font-semibold ring-1 ring-amber-400/70'
                          : isDark
                            ? 'bg-teal-500/20 text-white font-semibold ring-1 ring-teal-400/60'
                            : 'bg-teal-50 text-teal-950 font-semibold ring-1 ring-teal-500/60'
                      : 'hover:bg-black/5 dark:hover:bg-white/5 opacity-90'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`p-2 rounded-lg shrink-0 ${
                        isSelected
                          ? 'bg-teal-500 text-slate-950'
                          : 'bg-black/5 dark:bg-white/10 opacity-75'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                    </div>
                    <div className="min-w-0 flex items-center gap-2">
                      <span className="truncate text-[13px] font-semibold">{item.title}</span>
                      {item.meta && (
                        <span className="text-[11px] font-mono tabular-nums opacity-60 truncate">
                          · {item.meta}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {item.phone && (
                      <a
                        href={`tel:${item.phone}`}
                        onClick={(e) => e.stopPropagation()}
                        className="p-1.5 rounded-lg bg-emerald-500/15 text-emerald-500 hover:bg-emerald-500/25 transition-colors"
                        title={`Call ${item.phone}`}
                      >
                        <Phone className="w-3.5 h-3.5" />
                      </a>
                    )}
                    <span className="text-[9.5px] font-mono uppercase tracking-wider opacity-55">
                      {item.category}
                    </span>
                    {isSelected && <CornerDownLeft className="w-3.5 h-3.5 opacity-70" />}
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Minimal Keyboard Hint Footer */}
        <div className="px-4 py-2 border-t border-black/10 dark:border-white/10 flex items-center justify-between text-[10px] font-mono opacity-55">
          <div className="flex items-center gap-3">
            <span>↑↓ Move</span>
            <span>↵ Open</span>
          </div>
          <span>Ctrl+K</span>
        </div>
      </div>
    </div>
  );
};
