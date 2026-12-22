import React, { useState, useMemo, useEffect } from 'react';
import { 
  Megaphone, Pin, Clock, Trash2, Edit, AlertCircle, Zap, Tag, 
  ChevronLeft, ChevronRight, ShieldCheck, MessageSquare, EyeOff, Eye,
  Wifi, Copy, Check, QrCode, X, Search, Share2, CheckCheck, Bell
} from 'lucide-react';
import { Broadcast, Role } from '../../types';
import { AppTheme, formatIST } from '../../UI';
import OfflineQrImg from './OfflineQrImg';

interface BroadcastSectionProps {
  broadcasts?: Broadcast[];
  currentUserRole?: Role;
  currentUserId?: string;
  theme?: AppTheme;
  onEdit?: (broadcast: Broadcast) => void;
  onDelete?: (id: string) => void;
}

type CategoryFilter = 'ALL' | 'UNREAD' | 'PINNED' | 'ALERT' | 'WIFI' | 'UPDATE' | 'OFFER';

const BroadcastSection: React.FC<BroadcastSectionProps> = ({ 
  broadcasts = [], 
  currentUserRole = Role.USER, 
  currentUserId = '',
  theme = 'STANDARD', 
  onEdit, 
  onDelete 
}) => {
  const storageKey = `s100_read_broadcasts_v1_${currentUserId || 'guest'}`;

  const [isMinimized, setIsMinimized] = useState<boolean>(() => {
    try {
      return localStorage.getItem('SUPER100_BROADCAST_MINIMIZED') === 'true';
    } catch {
      return false;
    }
  });

  const [readIds, setReadIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      setReadIds(raw ? JSON.parse(raw) : []);
    } catch {
      setReadIds([]);
    }
  }, [storageKey]);

  const [activeTickerIdx, setActiveTickerIdx] = useState(0);
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('ALL');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [qrModalWifi, setQrModalWifi] = useState<{ ssid: string; password?: string } | null>(null);

  const persistReadIds = (next: string[]) => {
    setReadIds(next);
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
    } catch {}
  };

  const toggleReadStatus = (id: string) => {
    if (readIds.includes(id)) {
      persistReadIds(readIds.filter(r => r !== id));
    } else {
      persistReadIds([...readIds, id]);
    }
  };

  const handleCopyText = (text: string, copyKey: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(copyKey);
    setTimeout(() => {
      setCopiedId(prev => (prev === copyKey ? null : prev));
    }, 2000);
  };

  const isDark = theme !== 'STANDARD' && theme !== 'LIGHT';
  const isAdmin = currentUserRole === Role.ADMIN || currentUserRole === Role.OWNER || currentUserRole === Role.MASTER;

  const parseBroadcastDetails = (b: Broadcast) => {
    if (!b?.message) return { cleanMessage: '', wifiName: b?.wifiName, wifiPassword: b?.wifiPassword };
    const wifiMatch = b.message.match(/\[WIFI_HOTSPOT:SSID="([^"]*)" PASS="([^"]*)"\]/);
    if (wifiMatch) {
      const ssid = wifiMatch[1];
      const password = wifiMatch[2];
      const cleanMessage = b.message.replace(/\[WIFI_HOTSPOT:SSID="[^"]*" PASS="[^"]*"\]/, '').trim();
      return { cleanMessage, wifiName: ssid, wifiPassword: password };
    }
    return {
      cleanMessage: b.message,
      wifiName: b.wifiName,
      wifiPassword: b.wifiPassword
    };
  };

  const activeBroadcasts = useMemo(() => {
    return (broadcasts || [])
      .filter(b => {
        if (!b) return false;
        const hasRole = isAdmin || (b.targetRoles && b.targetRoles.includes(currentUserRole));
        const isNotExpired = !b.expiryDate || new Date(b.expiryDate) > new Date();
        return hasRole && isNotExpired;
      })
      .sort((a, b) => {
        if (a.isPinned && !b.isPinned) return -1;
        if (!a.isPinned && b.isPinned) return 1;
        return new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime();
      });
  }, [broadcasts, isAdmin, currentUserRole]);

  const unreadCount = useMemo(
    () => activeBroadcasts.filter(b => !readIds.includes(b.id)).length,
    [activeBroadcasts, readIds]
  );

  const visibleBroadcasts = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return activeBroadcasts.filter(b => {
      if (categoryFilter === 'UNREAD' && readIds.includes(b.id)) return false;
      if (categoryFilter === 'PINNED' && !b.isPinned) return false;
      if (
        (categoryFilter === 'ALERT' || categoryFilter === 'WIFI' || categoryFilter === 'UPDATE' || categoryFilter === 'OFFER') &&
        b.type !== categoryFilter
      ) {
        return false;
      }
      if (q) {
        const hay = `${b.title || ''} ${b.message || ''} ${b.senderName || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [activeBroadcasts, categoryFilter, readIds, searchQuery]);

  if (activeBroadcasts.length === 0) return null;

  const safeTickerIdx = activeTickerIdx % activeBroadcasts.length;
  const tickerNotice = activeBroadcasts[safeTickerIdx];
  const tickerParsed = parseBroadcastDetails(tickerNotice);

  const handleMarkAllRead = () => {
    const allIds = Array.from(new Set([...readIds, ...activeBroadcasts.map(b => b.id)]));
    persistReadIds(allIds);
  };

  const handleToggleMinimize = () => {
    const newVal = !isMinimized;
    setIsMinimized(newVal);
    try {
      localStorage.setItem('SUPER100_BROADCAST_MINIMIZED', String(newVal));
    } catch {}
  };

  const getTypeStyles = (broadcast: Broadcast) => {
    if (broadcast.id.startsWith('msg-broadcast-')) {
      return {
        bg: 'bg-indigo-500/10',
        border: 'border-indigo-500/30',
        text: 'text-indigo-600 dark:text-indigo-400',
        icon: MessageSquare,
        label: 'DIRECT NOTICE'
      };
    }
    switch (broadcast.type) {
      case 'ALERT':
        return {
          bg: 'bg-red-500/10',
          border: 'border-red-500/35',
          text: 'text-red-600 dark:text-red-400',
          icon: AlertCircle,
          label: 'PRIORITY ALERT'
        };
      case 'WIFI':
        return {
          bg: 'bg-emerald-500/10',
          border: 'border-emerald-500/35',
          text: 'text-emerald-600 dark:text-emerald-400',
          icon: Wifi,
          label: 'LIBRARY WIFI'
        };
      case 'UPDATE':
        return {
          bg: 'bg-cyan-500/10',
          border: 'border-cyan-500/35',
          text: 'text-cyan-600 dark:text-cyan-400',
          icon: Zap,
          label: 'UPDATE'
        };
      case 'OFFER':
        return {
          bg: 'bg-amber-500/10',
          border: 'border-amber-500/35',
          text: 'text-amber-600 dark:text-amber-400',
          icon: Tag,
          label: 'SPECIAL OFFER'
        };
      default:
        return {
          bg: 'bg-blue-500/10',
          border: 'border-blue-500/30',
          text: 'text-blue-600 dark:text-blue-400',
          icon: Megaphone,
          label: 'ANNOUNCEMENT'
        };
    }
  };

  const getExpiryBadge = (expiryDate?: string) => {
    if (!expiryDate) return null;
    const daysLeft = Math.ceil((new Date(expiryDate).getTime() - Date.now()) / (1000 * 60 * 60 * 24));
    if (daysLeft <= 0) return 'Expires Today';
    if (daysLeft <= 3) return `${daysLeft}d left`;
    return `Till ${formatIST(expiryDate, { dateOnly: true })}`;
  };

  const shareOnWhatsApp = (b: Broadcast, cleanMessage: string, wifiName?: string, wifiPassword?: string) => {
    let text = `📢 *${b.title}*\n\n${cleanMessage}`;
    if (wifiName) {
      text += `\n\n📶 WiFi: ${wifiName}${wifiPassword ? `\n🔑 Pass: ${wifiPassword}` : ''}`;
    }
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer');
  };

  // Minimized Live Notice Ticker View
  if (isMinimized) {
    const alertCount = activeBroadcasts.filter(b => b.type === 'ALERT').length;
    const dotColor = alertCount > 0 ? 'bg-red-500' : unreadCount > 0 ? 'bg-cyan-500' : 'bg-emerald-500';
    const isTickerUnread = !readIds.includes(tickerNotice.id);

    return (
      <div className={`p-3.5 sm:p-4 rounded-2xl border transition-all shadow-sm ${
        isDark ? 'bg-slate-900/95 border-slate-800 text-white' : 'bg-white border-slate-200 text-slate-900'
      }`}>
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          {/* Live Notice Preview Ticker */}
          <div className="flex items-start sm:items-center gap-3 min-w-0 flex-1">
            <div className="relative mt-1 sm:mt-0 shrink-0">
              <div className={`w-3 h-3 rounded-full ${dotColor}`} />
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-1.5 mb-0.5">
                <span className="text-[10px] font-black uppercase tracking-wider text-cyan-600 dark:text-cyan-400">
                  Notice Board
                </span>
                <span className={`px-1.5 py-0.2 rounded-full text-[9px] font-black uppercase tabular-nums border ${
                  unreadCount > 0
                    ? 'bg-cyan-500/15 text-cyan-600 dark:text-cyan-300 border-cyan-500/30'
                    : (isDark ? 'bg-slate-800 text-slate-400 border-slate-700' : 'bg-slate-100 text-slate-600 border-slate-200')
                }`}>
                  {unreadCount > 0 ? `${unreadCount} Unread` : 'All Read'}
                </span>
                {alertCount > 0 && (
                  <span className="px-1.5 py-0.2 rounded-full bg-red-500/15 text-red-600 dark:text-red-300 border border-red-500/30 text-[9px] font-black uppercase tabular-nums">
                    {alertCount} Priority
                  </span>
                )}
                {tickerNotice.isPinned && (
                  <span className="px-1.5 py-0.2 rounded-full bg-amber-500/20 text-amber-700 dark:text-amber-300 text-[9px] font-black uppercase flex items-center gap-0.5">
                    <Pin className="w-2.5 h-2.5 fill-current" /> Pinned
                  </span>
                )}
              </div>

              <div className="flex items-center gap-1.5 min-w-0">
                {isTickerUnread && <span className="w-1.5 h-1.5 rounded-full bg-cyan-500 shrink-0" />}
                <p className="text-xs sm:text-sm font-black truncate">
                  {tickerNotice.title}
                </p>
              </div>
              {tickerParsed.cleanMessage && (
                <p className={`text-[11px] truncate ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                  {tickerParsed.cleanMessage}
                </p>
              )}
            </div>
          </div>

          {/* Controls */}
          <div className="flex items-center justify-between sm:justify-end gap-1.5 shrink-0">
            {activeBroadcasts.length > 1 && (
              <div className={`flex items-center gap-1 px-1.5 py-1 rounded-xl border ${
                isDark ? 'bg-slate-950 border-slate-800' : 'bg-slate-50 border-slate-200'
              }`}>
                <button
                  type="button"
                  onClick={() => setActiveTickerIdx(prev => (prev - 1 + activeBroadcasts.length) % activeBroadcasts.length)}
                  className="p-1 rounded-lg hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
                  title="Previous notice"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <span className="text-[10px] font-mono font-black tabular-nums px-1">
                  {safeTickerIdx + 1}/{activeBroadcasts.length}
                </span>
                <button
                  type="button"
                  onClick={() => setActiveTickerIdx(prev => (prev + 1) % activeBroadcasts.length)}
                  className="p-1 rounded-lg hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
                  title="Next notice"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {unreadCount > 0 && (
              <button
                type="button"
                onClick={handleMarkAllRead}
                className={`px-2.5 py-2 rounded-xl text-[10px] font-black uppercase tracking-wider border whitespace-nowrap shrink-0 flex items-center gap-1 cursor-pointer transition-all ${
                  isDark ? 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700' : 'bg-slate-100 border-slate-200 text-slate-800 hover:bg-slate-200'
                }`}
              >
                <CheckCheck className="w-3.5 h-3.5 text-emerald-500" />
                <span>Mark Read</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleToggleMinimize}
              className="px-3.5 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-[10px] font-black uppercase tracking-wider whitespace-nowrap shrink-0 flex items-center gap-1.5 shadow-sm cursor-pointer transition-all"
            >
              <Eye className="w-3.5 h-3.5" />
              <span>View All ({activeBroadcasts.length})</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Expanded Notice Board View
  return (
    <div className="space-y-3 animate-in fade-in duration-200">
      {/* Header Bar */}
      <div className={`p-3 sm:p-4 rounded-2xl border shadow-xs space-y-3 ${
        isDark ? 'bg-slate-900/90 border-slate-800 text-white' : 'bg-white border-slate-200 text-slate-900'
      }`}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5">
            <div className={`p-2 rounded-xl border ${
              isDark ? 'bg-cyan-500/15 border-cyan-500/30 text-cyan-400' : 'bg-cyan-50 border-cyan-200 text-cyan-700'
            }`}>
              <Bell className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-xs sm:text-sm font-black uppercase tracking-tight">
                  Announcements & Library Notices
                </h3>
                <span className={`px-2 py-0.5 rounded-full text-[9px] font-black uppercase tabular-nums border ${
                  unreadCount > 0
                    ? 'bg-cyan-500/15 text-cyan-600 dark:text-cyan-300 border-cyan-500/30'
                    : (isDark ? 'bg-slate-800 text-slate-400 border-slate-700' : 'bg-slate-100 text-slate-600 border-slate-200')
                }`}>
                  {unreadCount} Unread · {activeBroadcasts.length} Active
                </span>
              </div>
              <p className={`text-[10px] font-semibold ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                सूचना पट्ट — नवीनतम घोषणाएं, नियम व वाई-फाई विवरण
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 self-end sm:self-auto">
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={handleMarkAllRead}
                className={`px-2.5 py-1.5 rounded-xl border text-[10px] font-black uppercase tracking-wider whitespace-nowrap shrink-0 flex items-center gap-1 cursor-pointer transition-all ${
                  isDark ? 'bg-slate-800 border-slate-700 text-emerald-400 hover:bg-slate-700' : 'bg-emerald-50 border-emerald-200 text-emerald-700 hover:bg-emerald-100'
                }`}
              >
                <CheckCheck className="w-3.5 h-3.5" />
                <span>Mark All Read</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleToggleMinimize}
              className={`px-2.5 py-1.5 rounded-xl border text-[10px] font-black uppercase tracking-wider whitespace-nowrap shrink-0 flex items-center gap-1 cursor-pointer transition-all ${
                isDark ? 'bg-slate-800 border-slate-700 text-slate-300 hover:text-white' : 'bg-slate-100 border-slate-200 text-slate-700 hover:bg-slate-200'
              }`}
              title="Minimize Notice Board"
            >
              <EyeOff className="w-3.5 h-3.5" />
              <span>Minimize</span>
            </button>
          </div>
        </div>

        {/* Search & Category Chips */}
        <div className="flex flex-col md:flex-row gap-2 items-stretch md:items-center justify-between pt-2 border-t border-slate-200 dark:border-slate-800">
          <div className="relative flex-1 max-w-md">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder="Search announcements, notices or WiFi..."
              className={`w-full pl-8 pr-7 py-1.5 rounded-xl border text-xs font-bold outline-none ${
                isDark ? 'bg-slate-950 border-slate-800 text-white placeholder:text-slate-500' : 'bg-slate-50 border-slate-200 text-slate-900 placeholder:text-slate-400'
              }`}
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-1 overflow-x-auto no-scrollbar pb-0.5">
            {(
              [
                { id: 'ALL', label: `All (${activeBroadcasts.length})` },
                { id: 'UNREAD', label: `Unread (${unreadCount})` },
                { id: 'PINNED', label: 'Pinned' },
                { id: 'ALERT', label: 'Alerts' },
                { id: 'WIFI', label: 'WiFi' },
                { id: 'UPDATE', label: 'Updates' },
                { id: 'OFFER', label: 'Offers' }
              ] as const
            ).map(cf => (
              <button
                key={cf.id}
                type="button"
                onClick={() => setCategoryFilter(cf.id)}
                className={`px-2.5 py-1 rounded-lg text-[9.5px] font-black uppercase tracking-wider border whitespace-nowrap shrink-0 cursor-pointer transition-all ${
                  categoryFilter === cf.id
                    ? (isDark ? 'bg-cyan-500 text-black border-cyan-400' : 'bg-slate-900 text-white border-slate-900')
                    : (isDark ? 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white' : 'bg-slate-50 border-slate-200 text-slate-600 hover:text-slate-900')
                }`}
              >
                {cf.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Notices Feed */}
      <div className="grid grid-cols-1 gap-3">
        {visibleBroadcasts.map((b) => {
          const styles = getTypeStyles(b);
          const Icon = styles.icon;
          const { cleanMessage, wifiName, wifiPassword } = parseBroadcastDetails(b);
          const isRead = readIds.includes(b.id);
          const expiryLabel = getExpiryBadge(b.expiryDate);
          const copyNoticePayload = `${b.title}\n\n${cleanMessage}${wifiName ? `\n\nWiFi: ${wifiName}${wifiPassword ? `\nPassword: ${wifiPassword}` : ''}` : ''}`;

          return (
            <div 
              key={b.id} 
              className={`group relative p-3.5 sm:p-4 rounded-2xl border transition-all shadow-xs ${
                b.isPinned 
                  ? (isDark ? 'bg-amber-950/15 border-amber-500/40' : 'bg-amber-50/50 border-amber-300')
                  : (isDark ? 'bg-slate-900/80 border-slate-800 hover:border-slate-700' : 'bg-white border-slate-200 hover:border-slate-300')
              }`}
            >
              <div className="flex gap-3 items-start">
                <div className={`w-10 h-10 rounded-xl shrink-0 flex items-center justify-center border ${styles.bg} ${styles.border} ${styles.text}`}>
                  <Icon className="w-5 h-5" />
                </div>

                <div className="flex-1 min-w-0 space-y-2">
                  {/* Meta Header */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {!isRead && (
                        <span className="px-1.5 py-0.5 rounded-md bg-cyan-500 text-slate-950 text-[8.5px] font-black uppercase">
                          New
                        </span>
                      )}
                      {b.isPinned && (
                        <span className="px-1.5 py-0.5 rounded-md bg-amber-500 text-slate-950 text-[8.5px] font-black uppercase flex items-center gap-0.5">
                          <Pin className="w-2.5 h-2.5 fill-current" /> Pinned
                        </span>
                      )}
                      <span className={`text-[9px] font-black uppercase tracking-wider px-2 py-0.5 rounded-md border ${styles.bg} ${styles.border} ${styles.text}`}>
                        {styles.label}
                      </span>
                      <span className="flex items-center gap-1 text-[10px] font-semibold opacity-65 tabular-nums">
                        <Clock className="w-3 h-3" />
                        {formatIST(b.timestamp)}
                      </span>
                      {expiryLabel && (
                        <span className="text-[9.5px] font-bold text-rose-600 dark:text-rose-400 bg-rose-500/10 border border-rose-500/20 px-1.5 py-0.5 rounded tabular-nums">
                          {expiryLabel}
                        </span>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => toggleReadStatus(b.id)}
                      className={`px-2 py-0.5 rounded-lg text-[9px] font-black uppercase border whitespace-nowrap shrink-0 flex items-center gap-1 cursor-pointer transition-all ${
                        isRead
                          ? (isDark ? 'bg-slate-800 border-slate-700 text-emerald-400' : 'bg-emerald-50 border-emerald-200 text-emerald-700')
                          : (isDark ? 'bg-cyan-500/15 border-cyan-500/30 text-cyan-300 hover:bg-cyan-500/25' : 'bg-cyan-50 border-cyan-200 text-cyan-700 hover:bg-cyan-100')
                      }`}
                    >
                      <Check className="w-3 h-3" />
                      <span>{isRead ? 'Read' : 'Mark Read'}</span>
                    </button>
                  </div>

                  <h4 className={`text-sm sm:text-base font-black tracking-tight ${isDark ? 'text-white' : 'text-slate-900'}`}>
                    {b.title}
                  </h4>

                  {cleanMessage && (
                    <p className={`text-xs sm:text-[13px] font-medium leading-relaxed whitespace-pre-wrap border-l-2 pl-3 ${
                      isDark ? 'text-slate-300 border-slate-700' : 'text-slate-700 border-slate-200'
                    }`}>
                      {cleanMessage}
                    </p>
                  )}

                  {/* WiFi Special Credentials Box */}
                  {wifiName && (
                    <div className="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/25 max-w-md">
                      <div className="flex items-center justify-between gap-2.5">
                        <div
                          className="space-y-0.5 cursor-pointer hover:opacity-80 transition-opacity min-w-0"
                          onClick={() => setQrModalWifi({ ssid: wifiName, password: wifiPassword })}
                          title="Click to view WiFi QR Code"
                        >
                          <div className="flex items-center gap-1 text-[9px] font-black text-emerald-600 dark:text-emerald-400 uppercase tracking-wider">
                            <Wifi className="w-3 h-3" />
                            <span>Library WiFi Credentials</span>
                          </div>
                          <div className="text-xs font-bold text-slate-800 dark:text-slate-200 truncate">
                            <span className="opacity-60">SSID:</span> <span className="text-emerald-600 dark:text-emerald-400 font-black">{wifiName}</span>
                          </div>
                          {wifiPassword && (
                            <div className="text-xs font-bold text-slate-800 dark:text-slate-200 truncate">
                              <span className="opacity-60">PASS:</span> <span className="font-mono select-all">{wifiPassword}</span>
                            </div>
                          )}
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => setQrModalWifi({ ssid: wifiName, password: wifiPassword })}
                            className="px-2 py-1.5 rounded-lg text-[9px] font-black uppercase tracking-wider flex items-center gap-1 border bg-emerald-500/15 hover:bg-emerald-500/30 text-emerald-600 dark:text-emerald-400 border-emerald-500/30 transition-all cursor-pointer"
                          >
                            <QrCode className="w-3.5 h-3.5" />
                            <span className="hidden sm:inline">QR</span>
                          </button>

                          {wifiPassword && (
                            <button
                              type="button"
                              onClick={() => handleCopyText(wifiPassword, `wifi-${b.id}`)}
                              className={`px-2 py-1.5 rounded-lg text-[9px] font-black uppercase tracking-wider flex items-center gap-1 border transition-all cursor-pointer ${
                                copiedId === `wifi-${b.id}`
                                  ? 'bg-emerald-600 border-emerald-600 text-white'
                                  : 'bg-emerald-500/15 hover:bg-emerald-500/30 text-emerald-600 dark:text-emerald-400 border-emerald-500/30'
                              }`}
                            >
                              {copiedId === `wifi-${b.id}` ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                              <span>{copiedId === `wifi-${b.id}` ? 'Copied' : 'Copy'}</span>
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Card Footer */}
                  <div className="pt-2 flex flex-wrap items-center justify-between gap-2 border-t border-black/5 dark:border-white/5">
                    <div className="flex items-center gap-1.5">
                      <ShieldCheck className="w-3.5 h-3.5 text-cyan-500" />
                      <span className="text-[10px] font-bold opacity-65">
                        Posted by: {b.senderName || 'Library Staff'}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleCopyText(copyNoticePayload, `msg-${b.id}`)}
                        className={`px-2 py-1 rounded-lg text-[9px] font-black uppercase border flex items-center gap-1 cursor-pointer transition-all ${
                          copiedId === `msg-${b.id}`
                            ? 'bg-cyan-600 border-cyan-600 text-white'
                            : (isDark ? 'bg-slate-800 border-slate-700 text-slate-300 hover:text-white' : 'bg-slate-100 border-slate-200 text-slate-700 hover:bg-slate-200')
                        }`}
                      >
                        {copiedId === `msg-${b.id}` ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                        <span>{copiedId === `msg-${b.id}` ? 'Copied' : 'Copy'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => shareOnWhatsApp(b, cleanMessage, wifiName, wifiPassword)}
                        className="px-2 py-1 rounded-lg text-[9px] font-black uppercase bg-emerald-500/15 hover:bg-emerald-600 text-emerald-600 dark:text-emerald-400 hover:text-white border border-emerald-500/30 flex items-center gap-1 cursor-pointer transition-all"
                      >
                        <Share2 className="w-3 h-3" />
                        <span>Share</span>
                      </button>

                      {isAdmin && !b.id.startsWith('msg-broadcast-') && (
                        <>
                          {onEdit && (
                            <button
                              type="button"
                              onClick={() => onEdit(b)}
                              className="px-2 py-1 rounded-lg text-[9px] font-black uppercase bg-blue-500/10 hover:bg-blue-600 text-blue-500 hover:text-white transition-all border border-blue-500/20 flex items-center gap-1 cursor-pointer"
                            >
                              <Edit className="w-3 h-3" />
                              <span>Edit</span>
                            </button>
                          )}
                          {onDelete && (
                            confirmDeleteId === b.id ? (
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setConfirmDeleteId(null);
                                    onDelete(b.id);
                                  }}
                                  className="px-2 py-1 rounded-lg text-[9px] font-black uppercase bg-red-600 text-white cursor-pointer"
                                >
                                  Confirm
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(null)}
                                  className={`px-2 py-1 rounded-lg text-[9px] font-black uppercase border cursor-pointer ${
                                    isDark ? 'border-slate-700 text-slate-300' : 'border-slate-300 text-slate-700'
                                  }`}
                                >
                                  Cancel
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(b.id)}
                                className="px-2 py-1 rounded-lg text-[9px] font-black uppercase bg-red-500/10 hover:bg-red-600 text-red-500 hover:text-white transition-all border border-red-500/20 flex items-center gap-1 cursor-pointer"
                              >
                                <Trash2 className="w-3 h-3" />
                                <span>Delete</span>
                              </button>
                            )
                          )}
                        </>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          );
        })}

        {visibleBroadcasts.length === 0 && (
          <div className={`p-8 rounded-2xl border text-center ${
            isDark ? 'bg-slate-900/50 border-slate-800 text-slate-400' : 'bg-white border-slate-200 text-slate-500'
          }`}>
            <p className="text-xs font-black uppercase">No announcements match this filter</p>
            <button
              type="button"
              onClick={() => { setCategoryFilter('ALL'); setSearchQuery(''); }}
              className="mt-2 px-3 py-1 rounded-lg bg-cyan-600 text-white text-[10px] font-black uppercase cursor-pointer"
            >
              Reset Filters
            </button>
          </div>
        )}
      </div>

      {/* WiFi QR Code Modal */}
      {qrModalWifi && (
        <div className="fixed inset-0 z-[1000] flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-md animate-in fade-in duration-200 font-sans">
          <div className={`w-full max-w-sm rounded-3xl border shadow-2xl overflow-hidden p-5 flex flex-col items-center text-center ${
            isDark ? 'bg-slate-900 border-emerald-500/30 text-white' : 'bg-white border-slate-200 text-slate-900'
          }`}>
            <div className="w-full flex items-center justify-between pb-3 border-b border-black/5 dark:border-white/10 mb-4">
              <div className="flex items-center gap-2">
                <div className="p-2 rounded-xl bg-emerald-500/10 text-emerald-500 border border-emerald-500/20">
                  <Wifi className="w-4 h-4" />
                </div>
                <div className="text-left">
                  <h4 className="text-xs font-black uppercase tracking-tight">Library WiFi Connection</h4>
                  <p className="text-[9px] font-bold text-emerald-600 dark:text-emerald-400">Scan to connect instantly</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setQrModalWifi(null)}
                className="p-1.5 rounded-xl hover:bg-black/5 dark:hover:bg-white/10 text-slate-400 hover:text-slate-600 dark:hover:text-white transition-all cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 rounded-2xl bg-white border-2 border-emerald-500/30 shadow-inner my-1 flex flex-col items-center">
              {(() => {
                const wifiPayload = `WIFI:T:WPA;S:${qrModalWifi.ssid};P:${qrModalWifi.password || ''};;`;
                return (
                  <OfflineQrImg
                    value={wifiPayload}
                    size={220}
                    margin={1}
                    alt={`WiFi QR: ${qrModalWifi.ssid}`}
                    className="w-44 h-44 object-contain rounded-lg"
                  />
                );
              })()}
              <span className="text-[9px] font-mono font-black text-slate-500 mt-2">
                Scan with phone camera
              </span>
            </div>

            <div className="w-full mt-4 space-y-2 text-left font-mono">
              <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-black/40 border border-black/5 dark:border-white/5 space-y-1">
                <div className="flex items-center justify-between text-[9px] font-bold uppercase tracking-wider text-slate-400">
                  <span>Network (SSID)</span>
                  <span className="text-emerald-500">Library WiFi</span>
                </div>
                <div className="text-xs font-black text-slate-900 dark:text-emerald-400 break-all select-all">
                  {qrModalWifi.ssid}
                </div>
              </div>

              {qrModalWifi.password && (
                <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-black/40 border border-black/5 dark:border-white/5 flex items-center justify-between">
                  <div>
                    <div className="text-[9px] font-bold uppercase tracking-wider text-slate-400">
                      Password (पासवर्ड)
                    </div>
                    <div className="text-xs font-black text-slate-900 dark:text-white break-all select-all">
                      {qrModalWifi.password}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCopyText(qrModalWifi.password || '', 'modal-copy')}
                    className={`px-2.5 py-1.5 rounded-lg text-[9px] font-black uppercase tracking-wider flex items-center gap-1 border transition-all cursor-pointer ${
                      copiedId === 'modal-copy'
                        ? 'bg-emerald-600 border-emerald-600 text-white'
                        : 'bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 border-emerald-500/30'
                    }`}
                  >
                    {copiedId === 'modal-copy' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                    <span>{copiedId === 'modal-copy' ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>
              )}
            </div>

            <div className="w-full mt-4">
              <button
                type="button"
                onClick={() => setQrModalWifi(null)}
                className="w-full py-2.5 rounded-xl text-xs font-black bg-emerald-600 hover:bg-emerald-500 text-white transition-all shadow-md cursor-pointer"
              >
                Close (बंद करें)
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default BroadcastSection;

