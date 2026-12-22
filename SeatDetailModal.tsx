import React, { useMemo, useState } from 'react';
import { Seat, User, Booking, SeatStatus, SeatHistory } from './types';
import { 
  X, Calendar, User as UserIcon, Clock, CreditCard, LayoutGrid, Info, 
  Zap, History, Phone, MessageSquare, ShieldCheck, UserX, ArrowLeftRight, LogOut, 
  CheckCircle, ArrowRight, MapPin, Search, Filter, Sparkles, AlertTriangle,
  ZoomIn, Eye
} from 'lucide-react';
import { MockDb } from './services/mockDb';
import { formatIST } from './UI';
import { useBackHandler } from './src/utils/navigationManager';
import { openStudentPhotoLightbox } from './src/components/StudentPhotoLightboxModal';
import { PhotoSkeletonLoader } from './src/components/SkeletonLoader';


interface SeatDetailModalProps {
  isOpen: boolean;
  onClose: () => void;
  seat: Seat | null;
  user?: User | null;
  booking?: Booking | null;
  bookings?: Booking[]; 
  users?: User[];
  seatHistory?: SeatHistory[];
  pmSeatHistory?: any[];
  theme?: string;
  onBook?: () => void;
  onVacate?: (userId: string, seatId: string) => Promise<void>;
}

const SeatDetailModal: React.FC<SeatDetailModalProps> = ({ 
  isOpen, 
  onClose, 
  seat, 
  user: initialUser, 
  booking: initialBooking, 
  bookings: propBookings, 
  users: propUsers,
  seatHistory: propSeatHistory,
  pmSeatHistory: propPmSeatHistory,
  theme = 'STANDARD', 
  onBook,
  onVacate
}) => {
  useBackHandler(isOpen && !!seat, onClose, 35, 'seatDetailModal');

  const [activeTab, setActiveTab] = useState<'OVERVIEW' | 'HISTORY'>('OVERVIEW');
  const [historySearch, setHistorySearch] = useState('');
  const [historyFilter, setHistoryFilter] = useState<'ALL' | 'ASSIGNED' | 'MANUAL_ASSIGNED' | 'VACATED' | 'MANUAL_VACATED' | 'EXPIRED' | 'TECHNICAL_ERROR' | 'SWAPPED'>('ALL');
  const [isOccupantPhotoLoaded, setIsOccupantPhotoLoaded] = useState(false);

  const isLuxury = theme === 'LUXURY';
  const isRoyal = theme === 'ROYAL';
  const isDark = theme === 'DARK' || isLuxury || isRoyal;

  // Fast in-memory cache of users and bookings
  const allUsers = useMemo(() => (propUsers && propUsers.length > 0 ? propUsers : (isOpen ? MockDb.getUsers() : [])), [propUsers, isOpen]);
  const allBookings = useMemo(() => (propBookings && propBookings.length > 0 ? propBookings : (isOpen ? MockDb.getBookings() : [])), [propBookings, isOpen]);
  
  // Lazy evaluation: ONLY fetch history tables if the user actually clicks the HISTORY tab!
  const allSeatHistory = useMemo(() => (propSeatHistory && propSeatHistory.length > 0 ? propSeatHistory : (isOpen && activeTab === 'HISTORY' ? MockDb.getSeatHistory() : [])), [propSeatHistory, isOpen, activeTab]);
  const allPmSeatHistory = useMemo(() => (propPmSeatHistory && propPmSeatHistory.length > 0 ? propPmSeatHistory : (isOpen && activeTab === 'HISTORY' ? MockDb.getPmSeatHistory() : [])), [propPmSeatHistory, isOpen, activeTab]);

  // High performance Map lookup (Computed only when viewing HISTORY tab)
  const usersMap = useMemo(() => {
    const map = new Map<string, User>();
    if (activeTab === 'HISTORY' && allUsers) {
      for (let i = 0; i < allUsers.length; i++) {
        const u = allUsers[i];
        if (u && u.id) map.set(u.id, u);
      }
    }
    return map;
  }, [allUsers, activeTab]);

  // Current Occupant - Instant targeted single-user lookup
  const currentOccupant = useMemo(() => {
    if (!seat) return null;
    const targetUserId = seat.currentUserId || seat.seattemporaryuserid;
    if (!targetUserId) return null;
    if (initialUser && initialUser.id === targetUserId) return initialUser;
    const found = allUsers ? allUsers.find(u => u && u.id === targetUserId) : null;
    return found || initialUser || null;
  }, [seat?.currentUserId, seat?.seattemporaryuserid, allUsers, initialUser]);

  // Current Active Booking - Fast single-pass targeted search
  const activeBooking = useMemo(() => {
    if (!seat) return null;
    if (initialBooking) return initialBooking;
    const targetUserId = seat.currentUserId || seat.seattemporaryuserid;
    if (!targetUserId) return null;
    const sId = String(seat.id || '').trim();
    const sNum = String(seat.seatNumber || '').trim();
    return allBookings.find(b => b && b.userId === targetUserId && b.seatId && (b.seatId === sId || b.seatId === sNum || (b as any).seatNumber === sNum) && b.memberstypetp !== 'TEMPORARY' && (b.status === 'APPROVED' || b.status === 'COMING_SOON')) || null;
  }, [seat?.id, seat?.seatNumber, seat?.currentUserId, seat?.seattemporaryuserid, initialBooking, allBookings]);

  // Complete Past Seat History Timeline (Specific to this seat, lazy-loaded on HISTORY tab)
  const seatSpecificHistory = useMemo(() => {
    if (!seat || !isOpen || activeTab !== 'HISTORY') return [];

    const seatId = String(seat.id || '').trim();
    const seatNum = String(seat.seatNumber || '').trim();
    if (!seatId && !seatNum) return [];

    const matchesSeat = (t: any) => {
      if (!t) return false;
      const str = String(t).trim();
      return str === seatId || str === seatNum || (seatNum && str.includes(seatNum));
    };

    const combined: Array<{
      id: string;
      userId: string;
      userName: string;
      userPhone: string;
      action: string;
      actionByName: string;
      startDate?: string;
      endDate?: string;
      timestamp: string;
      userType?: string;
      previousSeatId?: string;
      notes?: string;
      source: string;
    }> = [];

    // 1. Logs from SEAT_HISTORY table (Fast O(1) user resolution)
    for (let i = 0; i < allSeatHistory.length; i++) {
      const h = allSeatHistory[i];
      if (!h) continue;
      if (matchesSeat(h.seatId)) {
        const u = h.userId ? usersMap.get(h.userId) : null;
        combined.push({
          id: h.id || `sh-${i}`,
          userId: h.userId,
          userName: h.userName || u?.name || 'Member',
          userPhone: u?.phone || '',
          action: h.action || 'ASSIGNED',
          actionByName: h.actionByName || h.actionBy || 'Admin',
          startDate: h.startDate,
          endDate: h.endDate,
          timestamp: h.timestamp || '',
          userType: h.userType || ((u as any)?.isTemporaryMember ? 'TEMPORARY' : 'PERMANENT'),
          previousSeatId: h.previousSeatId,
          notes: h.notes,
          source: 'SEAT_HISTORY'
        });
      }
    }

    // 2. Logs from PM_SEAT_HISTORY table
    for (let i = 0; i < allPmSeatHistory.length; i++) {
      const pm = allPmSeatHistory[i];
      if (!pm) continue;
      if (matchesSeat(pm.seatId) || matchesSeat(pm.seatNumber)) {
        const u = pm.userId ? usersMap.get(pm.userId) : null;
        combined.push({
          id: pm.id || `pm-${i}`,
          userId: pm.userId || '',
          userName: pm.userName || u?.name || 'Member',
          userPhone: u?.phone || pm.phone || '',
          action: (pm.action || 'ASSIGNED').toUpperCase(),
          actionByName: pm.assignedBy || pm.actionByName || 'Management',
          startDate: pm.startDate,
          endDate: pm.endDate,
          timestamp: pm.timestamp || pm.assignedAt || '',
          userType: pm.userType || 'PERMANENT',
          previousSeatId: pm.oldSeat,
          notes: pm.notes || pm.remark || pm.reason,
          source: 'PM_TABLE'
        });
      }
    }

    // 3. Past Bookings for this seat
    for (let i = 0; i < allBookings.length; i++) {
      const b = allBookings[i];
      if (!b || b.status === 'REJECTED') continue;
      if (matchesSeat(b.seatId) || matchesSeat((b as any).seatNumber)) {
        const u = b.userId ? usersMap.get(b.userId) : null;
        const approvedByObj = b.approvedBy ? usersMap.get(b.approvedBy) : null;
        combined.push({
          id: `bk-${b.id || i}`,
          userId: b.userId,
          userName: u?.name || `Member ${b.userId}`,
          userPhone: u?.phone || '',
          action: b.status === 'APPROVED' ? 'ASSIGNED' : b.status === 'EXPIRED' ? 'EXPIRED' : b.status,
          actionByName: approvedByObj?.name || b.approvedBy || 'System',
          startDate: b.startDate,
          endDate: b.endDate,
          timestamp: b.timestamp || b.startDate || '',
          userType: b.memberstypetp || (b.bookingType === 'TEMPORARY' ? 'TEMPORARY' : 'PERMANENT'),
          previousSeatId: undefined,
          notes: b.status === 'EXPIRED' ? 'सदस्यता अवधि समाप्त होने पर स्वतः खाली' : b.recieptremark || '',
          source: 'BOOKINGS'
        });
      }
    }

    // Deduplicate by (userId + action + date)
    const seen = new Set<string>();
    const unique: typeof combined = [];

    for (let i = 0; i < combined.length; i++) {
      const item = combined[i];
      const timeKey = (item.timestamp || item.startDate || '').substring(0, 10);
      const key = `${item.userId}_${item.action}_${timeKey}`;
      if (!seen.has(key)) {
        seen.add(key);
        unique.push(item);
      }
    }

    return unique.sort((a, b) => {
      const tA = a.timestamp ? new Date(a.timestamp).getTime() : 0;
      const tB = b.timestamp ? new Date(b.timestamp).getTime() : 0;
      return tB - tA;
    });
  }, [seat?.id, seat?.seatNumber, allSeatHistory, allPmSeatHistory, allBookings, usersMap, isOpen]);

  // Filtered History
  const filteredHistory = useMemo(() => {
    if (activeTab !== 'HISTORY') return [];
    return seatSpecificHistory.filter(item => {
      let matchesFilter = historyFilter === 'ALL' || item.action === historyFilter;
      if (historyFilter === 'ASSIGNED') {
        matchesFilter = item.action === 'ASSIGNED' || item.action === 'MANUAL_ASSIGNED';
      } else if (historyFilter === 'VACATED') {
        matchesFilter = item.action === 'VACATED' || item.action === 'MANUAL_VACATED';
      } else if (historyFilter === 'SWAPPED') {
        matchesFilter = item.action === 'SWAPPED' || item.action === 'CHANGED';
      }
      const matchesSearch = !historySearch.trim() || 
        String(item.userName || '').toLowerCase().includes(historySearch.toLowerCase()) ||
        String(item.userPhone || '').toLowerCase().includes(historySearch.toLowerCase()) ||
        String(item.actionByName || '').toLowerCase().includes(historySearch.toLowerCase()) ||
        String((item as any).notes || '').toLowerCase().includes(historySearch.toLowerCase());
      return matchesFilter && matchesSearch;
    });
  }, [seatSpecificHistory, historyFilter, historySearch, activeTab]);

  const daysRemaining = activeBooking ? Math.ceil((new Date(activeBooking.endDate).getTime() - new Date().getTime()) / (1000 * 60 * 60 * 24)) : 0;

  // Determine if seat was previously expired or vacated (only needed if seat is currently vacant)
  const lastHistoricalLog = useMemo(() => {
    if (!seat || currentOccupant) return null;
    for (let i = 0; i < seatSpecificHistory.length; i++) {
      const h = seatSpecificHistory[i];
      if (h.action === 'EXPIRED' || h.action === 'VACATED' || h.action === 'TECHNICAL_ERROR') {
        return h;
      }
    }
    return null;
  }, [seat, currentOccupant, seatSpecificHistory]);

  // 28-Day Occupancy Forecast - Pre-parsed ranges for 0ms execution
  const availabilityCalendar = useMemo(() => {
    if (!seat || !isOpen) return [];

    const seatId = String(seat.id || '').trim();
    const seatNum = String(seat.seatNumber || '').trim();

    // Pre-parse time ranges ONCE
    const ranges: { start: number; end: number }[] = [];
    for (let i = 0; i < allBookings.length; i++) {
      const b = allBookings[i];
      if (!b || (b.status !== 'APPROVED' && b.status !== 'COMING_SOON') || !b.startDate || !b.endDate) continue;
      const bSeat = String(b.seatId || '').trim();
      const bNum = String((b as any).seatNumber || '').trim();
      if (bSeat === seatId || bSeat === seatNum || (bNum && (bNum === seatId || bNum === seatNum))) {
        const s = new Date(b.startDate);
        s.setHours(0, 0, 0, 0);
        const e = new Date(b.endDate);
        e.setHours(23, 59, 59, 999);
        ranges.push({ start: s.getTime(), end: e.getTime() });
      }
    }

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const todayTime = today.getTime();
    const days = [];

    for (let i = 0; i < 28; i++) {
      const date = new Date(todayTime + i * 86400000);
      const time = date.getTime();
      let isBooked = false;
      for (let j = 0; j < ranges.length; j++) {
        if (time >= ranges[j].start && time <= ranges[j].end) {
          isBooked = true;
          break;
        }
      }
      days.push({ date, dayNum: date.getDate(), isBooked, isToday: i === 0 });
    }
    return days;
  }, [allBookings, seat?.id, seat?.seatNumber, isOpen]);

  if (!isOpen || !seat) return null;

  const isOccupied = seat.status !== SeatStatus.ACTIVE && seat.status !== SeatStatus.MAINTENANCE;
  const isGuest = !!seat.seattemporaryuserid;

  const cardBg = isRoyal 
    ? 'bg-[#001440] border-[#D4AF37]/35 text-[#F5F5DC]' 
    : isLuxury 
      ? 'bg-neutral-900 border-amber-900/50 text-amber-50' 
      : isDark 
        ? 'bg-neutral-900 border-neutral-800 text-white' 
        : 'bg-white border-slate-200 text-slate-900';

  const sectionBg = isRoyal
    ? 'bg-[#001033] border border-[#D4AF37]/20'
    : isLuxury 
      ? 'bg-neutral-800 border border-amber-900/30' 
      : isDark 
        ? 'bg-neutral-950 border border-neutral-800' 
        : 'bg-slate-50 border border-slate-100';

  const getActionBadge = (action: string) => {
    switch (action) {
      case 'ASSIGNED':
        return <span className="px-2 py-0.5 rounded text-[8px] font-black uppercase bg-emerald-500/10 text-emerald-600 border border-emerald-500/20">🟢 Assigned</span>;
      case 'MANUAL_ASSIGNED':
        return <span className="px-2 py-0.5 rounded text-[8px] font-black uppercase bg-teal-500/10 text-teal-600 border border-teal-500/20 font-bold">👤 Manual Assign</span>;
      case 'VACATED':
        return <span className="px-2 py-0.5 rounded text-[8px] font-black uppercase bg-amber-500/10 text-amber-600 border border-amber-500/20">🟡 Vacated</span>;
      case 'MANUAL_VACATED':
        return <span className="px-2 py-0.5 rounded text-[8px] font-black uppercase bg-orange-500/10 text-orange-600 border border-orange-500/20 font-bold">✋ Manual Vacate</span>;
      case 'EXPIRED':
        return <span className="px-2 py-0.5 rounded text-[8px] font-black uppercase bg-rose-500/10 text-rose-600 border border-rose-500/20 font-bold">🔴 Auto-Expired</span>;
      case 'TECHNICAL_ERROR':
        return <span className="px-2 py-0.5 rounded text-[8px] font-black uppercase bg-red-500/15 text-red-600 border border-red-500/30 font-black animate-pulse">⚠️ Technical Error</span>;
      case 'SWAPPED':
      case 'CHANGED':
        return <span className="px-2 py-0.5 rounded text-[8px] font-black uppercase bg-blue-500/10 text-blue-600 border border-blue-500/20">🔄 Swapped</span>;
      default:
        return <span className="px-2 py-0.5 rounded text-[8px] font-black uppercase bg-slate-500/10 text-slate-600 border border-slate-500/20">{action}</span>;
    }
  };

  return (
    <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-[999] flex items-center justify-center p-3 sm:p-4 animate-in zoom-in-95 duration-150 select-none">
      <div className={`w-full max-w-lg rounded-3xl shadow-2xl border overflow-hidden flex flex-col max-h-[92vh] ${cardBg}`}>
        
        {/* HEADER HERO */}
        <div className="relative p-4 sm:p-5 bg-gradient-to-r from-slate-900 via-brand-900 to-slate-900 text-white shrink-0">
          {isRoyal && <div className="absolute inset-0 bg-gradient-to-r from-[#001033] via-[#001f5c] to-[#001033] opacity-95"></div>}
          {isLuxury && <div className="absolute inset-0 bg-gradient-to-r from-amber-950 via-neutral-900 to-amber-950 opacity-95"></div>}
          
          <button 
            onClick={onClose} 
            className="absolute top-3.5 right-3.5 p-1.5 bg-black/30 hover:bg-black/50 rounded-full text-white/80 hover:text-white transition-all z-20"
            title="Close"
          >
            <X className="w-5 h-5" />
          </button>

          <div className="relative z-10 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className={`w-12 h-12 rounded-2xl border flex flex-col items-center justify-center font-black shadow-lg ${
                isOccupied 
                  ? (isGuest ? 'bg-amber-500/20 border-amber-400 text-amber-300' : 'bg-brand-500/20 border-brand-400 text-cyan-300') 
                  : 'bg-emerald-500/20 border-emerald-400 text-emerald-300'
              }`}>
                <span className="text-[7.5px] uppercase opacity-70 leading-none">SEAT</span>
                <span className="text-xl font-extrabold leading-none mt-0.5">{seat.seatNumber}</span>
              </div>
              <div>
                <h2 className="text-lg sm:text-xl font-black leading-tight flex items-center gap-2">
                  <span>Seat {seat.seatNumber}</span>
                  <span className="text-[9px] font-bold px-2 py-0.5 rounded-md bg-white/10 uppercase tracking-wider">
                    Cabin {seat.cabinId || '1'}
                  </span>
                </h2>
                <p className="text-[10px] text-white/70 font-semibold uppercase tracking-wider mt-0.5">
                  Type: {seat.type || 'Standard'} • Base: ₹{seat.price || 0}
                </p>
              </div>
            </div>

            <div className="text-right pr-6">
              <span className={`inline-flex items-center gap-1 text-[9px] font-black uppercase px-2.5 py-1 rounded-xl shadow-xs border ${
                seat.status === SeatStatus.ACTIVE 
                  ? 'bg-emerald-500 text-white border-emerald-400' 
                  : isGuest 
                    ? 'bg-amber-500 text-black border-amber-300' 
                    : seat.status === SeatStatus.MAINTENANCE
                      ? 'bg-slate-600 text-white border-slate-500'
                      : 'bg-brand-600 text-white border-brand-400'
              }`}>
                <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
                {isGuest ? 'GUEST OCCUPIED' : seat.status}
              </span>
            </div>
          </div>

          {/* TAB BAR */}
          <div className="relative z-10 flex gap-2 mt-4 pt-3 border-t border-white/10 text-xs font-bold uppercase tracking-wider">
            <button
              onClick={() => setActiveTab('OVERVIEW')}
              className={`flex-1 py-1.5 px-3 rounded-xl transition-all flex items-center justify-center gap-1.5 text-[10px] ${
                activeTab === 'OVERVIEW'
                  ? 'bg-white text-slate-900 shadow-md font-black'
                  : 'bg-white/10 text-white/70 hover:bg-white/20'
              }`}
            >
              <Info className="w-3.5 h-3.5" />
              <span>Current Status</span>
            </button>
            <button
              onClick={() => setActiveTab('HISTORY')}
              className={`flex-1 py-1.5 px-3 rounded-xl transition-all flex items-center justify-center gap-1.5 text-[10px] ${
                activeTab === 'HISTORY'
                  ? 'bg-white text-slate-900 shadow-md font-black'
                  : 'bg-white/10 text-white/70 hover:bg-white/20'
              }`}
            >
              <History className="w-3.5 h-3.5" />
              <span>Seat History ({seatSpecificHistory.length})</span>
            </button>
          </div>
        </div>

        {/* MODAL BODY */}
        <div className="p-4 sm:p-5 overflow-y-auto flex-1 space-y-4 custom-scrollbar">
          
          {/* 1. OVERVIEW TAB */}
          {activeTab === 'OVERVIEW' && (
            <div className="space-y-4 animate-in fade-in duration-200">
              
              {/* OCCUPANT DETAILS */}
              {isOccupied && currentOccupant ? (
                <div className={`p-4 rounded-2xl ${sectionBg} space-y-3`}>
                  <div className="flex items-center justify-between">
                    <span className="text-[9px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400 flex items-center gap-1">
                      <UserIcon className="w-3 h-3 text-brand-500" /> Currently Assigned Member
                    </span>
                    <span className={`text-[8px] font-black uppercase px-2 py-0.5 rounded-full ${
                      isGuest ? 'bg-amber-500/20 text-amber-600' : 'bg-brand-500/20 text-brand-600'
                    }`}>
                      {isGuest ? 'Temporary Guest' : 'Permanent Member'}
                    </span>
                  </div>

                  <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                    <div className="flex items-center gap-3.5">
                      {/* Prominent Passport Size Photo Card */}
                      <div 
                        onClick={() => {
                          openStudentPhotoLightbox({
                            photoUrl: currentOccupant.photoUrl || '',
                            studentName: currentOccupant.name,
                            studentPhone: currentOccupant.phone,
                            seatNumber: seat.seatNumber,
                            cabinId: seat.cabinId,
                            status: isGuest ? 'Guest Occupant' : 'Active Member',
                            user: currentOccupant,
                            booking: activeBooking || undefined,
                            seat: seat
                          });
                        }}
                        className="relative group cursor-pointer shrink-0"
                        title="Click to view full photo / फोटो बड़ा देखें"
                      >
                        <div className="w-16 h-22 sm:w-20 sm:h-26 rounded-2xl overflow-hidden bg-slate-900 border-2 border-brand-500/40 shadow-lg relative transition-transform duration-200 group-hover:scale-105 group-hover:border-brand-400">
                          {currentOccupant.photoUrl ? (
                            <>
                              {!isOccupantPhotoLoaded && (
                                <div className="absolute inset-0 z-10">
                                  <PhotoSkeletonLoader aspectRatio="passport" label="फोटो लोड हो रही है..." className="w-full h-full" />
                                </div>
                              )}
                              <img 
                                src={currentOccupant.photoUrl} 
                                alt={currentOccupant.name} 
                                onLoad={() => setIsOccupantPhotoLoaded(true)}
                                onError={() => setIsOccupantPhotoLoaded(true)}
                                className={`w-full h-full object-cover select-none transition-opacity duration-300 ${isOccupantPhotoLoaded ? 'opacity-100' : 'opacity-0'}`}
                                referrerPolicy="no-referrer" 
                              />
                              <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity flex flex-col justify-end p-1 items-center text-center">
                                <span className="text-[7.5px] font-black uppercase text-white flex items-center gap-0.5 bg-black/70 px-1.5 py-0.5 rounded-full">
                                  <ZoomIn className="w-2.5 h-2.5 text-brand-400" /> बड़ा देखें
                                </span>
                              </div>
                            </>
                          ) : (
                            <div className="w-full h-full flex flex-col items-center justify-center p-2 text-center bg-brand-950/30 text-brand-400">
                              <UserIcon className="w-6 h-6 mb-1 opacity-50 text-brand-400" />
                              <span className="text-lg font-black text-white">{currentOccupant.name.charAt(0)}</span>
                            </div>
                          )}
                        </div>
                        {currentOccupant.photoUrl && (
                          <div className="absolute -bottom-1 -right-1 p-1 bg-brand-600 text-white rounded-lg shadow-md group-hover:scale-110 transition-transform">
                            <ZoomIn className="w-2.5 h-2.5" />
                          </div>
                        )}
                      </div>

                      <div className="space-y-1">
                        <h3 className="text-base sm:text-lg font-black uppercase tracking-tight leading-tight">
                          {currentOccupant.name}
                        </h3>
                        <p className="text-xs font-mono font-bold text-brand-600 dark:text-cyan-400">
                          {currentOccupant.phone ? `📞 ${currentOccupant.phone}` : `ID: ${currentOccupant.id}`}
                        </p>
                        {currentOccupant.photoUrl && (
                          <button
                            type="button"
                            onClick={() => {
                              openStudentPhotoLightbox({
                                photoUrl: currentOccupant.photoUrl || '',
                                studentName: currentOccupant.name,
                                studentPhone: currentOccupant.phone,
                                seatNumber: seat.seatNumber,
                                cabinId: seat.cabinId,
                                status: isGuest ? 'Guest Occupant' : 'Active Member',
                                user: currentOccupant,
                                booking: activeBooking || undefined,
                                seat: seat
                              });
                            }}
                            className="text-[9.5px] font-bold text-brand-600 dark:text-cyan-400 hover:underline flex items-center gap-1 cursor-pointer"
                          >
                            <Eye className="w-3 h-3" />
                            <span>View Full Photo (फोटो फुल देखें)</span>
                          </button>
                        )}
                      </div>
                    </div>

                    {currentOccupant.phone && (
                      <div className="flex gap-2 w-full sm:w-auto self-end sm:self-center">
                        <a
                          href={`tel:${currentOccupant.phone}`}
                          className="flex-1 sm:flex-initial px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-[10px] font-black uppercase tracking-wider flex items-center justify-center gap-1.5 shadow-sm transition-all"
                        >
                          <Phone className="w-3.5 h-3.5" /> Call
                        </a>
                        <a
                          href={`https://wa.me/91${String(currentOccupant.phone).replace(/\D/g, '')}?text=${encodeURIComponent(`Namaste ${currentOccupant.name} ji, Super 100 Library me aapki Seat #${seat.seatNumber} active hai.`)}`}
                          target="_blank"
                          rel="noreferrer"
                          className="flex-1 sm:flex-initial px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-[10px] font-black uppercase tracking-wider flex items-center justify-center gap-1.5 shadow-sm transition-all"
                        >
                          <MessageSquare className="w-3.5 h-3.5" /> WhatsApp
                        </a>
                      </div>
                    )}
                  </div>


                  {/* ACTIVE PLAN METRICS */}
                  <div className="grid grid-cols-2 gap-2 pt-2 border-t border-black/5 dark:border-white/5">
                    <div className="p-2.5 rounded-xl bg-white/60 dark:bg-black/30 border border-black/5 dark:border-white/5">
                      <div className="flex items-center gap-1 text-[8px] font-bold uppercase opacity-50 mb-0.5">
                        <Clock className="w-3 h-3 text-brand-500" /> Validity Remaining
                      </div>
                      <p className={`text-xs font-black ${daysRemaining <= 3 ? 'text-red-500 animate-pulse' : 'text-emerald-600'}`}>
                        {daysRemaining > 0 ? `${daysRemaining} Days Left` : 'Expiring Today'}
                      </p>
                    </div>

                    <div className="p-2.5 rounded-xl bg-white/60 dark:bg-black/30 border border-black/5 dark:border-white/5">
                      <div className="flex items-center gap-1 text-[8px] font-bold uppercase opacity-50 mb-0.5">
                        <Calendar className="w-3 h-3 text-brand-500" /> Plan Expiry Date
                      </div>
                      <p className="text-xs font-bold text-slate-800 dark:text-slate-200">
                        {activeBooking ? formatIST(activeBooking.endDate, { dateOnly: true }) : 'Active Session'}
                      </p>
                    </div>
                  </div>
                </div>
              ) : lastHistoricalLog && (lastHistoricalLog.action === 'EXPIRED' || lastHistoricalLog.action === 'VACATED') ? (
                /* EXPIRED / PREVIOUSLY OCCUPIED SEAT CARD */
                <div className="p-4 rounded-2xl bg-amber-500/10 border-2 border-amber-500/30 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[9.5px] font-black uppercase tracking-wider text-amber-700 dark:text-amber-400 flex items-center gap-1.5 font-mono">
                      <AlertTriangle className="w-3.5 h-3.5 text-amber-500" />
                      {lastHistoricalLog.action === 'EXPIRED' ? 'Expired Seat (समाप्त सदस्यता)' : 'Recently Vacated Seat (खाली की गई सीट)'}
                    </span>
                    <span className="text-[8px] font-black uppercase px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-700 dark:text-amber-300 font-mono border border-amber-500/30">
                      Previous Member Details
                    </span>
                  </div>

                  <div className="p-3 rounded-xl bg-white/70 dark:bg-black/40 border border-amber-500/20 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-amber-500 text-slate-950 font-black flex items-center justify-center text-sm shadow-md shrink-0">
                        {(lastHistoricalLog.userName || 'M').charAt(0).toUpperCase()}
                      </div>
                      <div>
                        <span className="text-[7.5px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400 block">
                          पूर्व सदस्य (Previous User)
                        </span>
                        <h4 className="text-sm font-black text-slate-900 dark:text-white leading-tight">
                          {lastHistoricalLog.userName || 'सदस्य'}
                        </h4>
                        <p className="text-[10px] font-mono text-slate-600 dark:text-slate-400">
                          {lastHistoricalLog.userPhone ? `Phone: ${lastHistoricalLog.userPhone}` : `ID: ${lastHistoricalLog.userId}`}
                          {lastHistoricalLog.endDate ? ` • Expired: ${lastHistoricalLog.endDate.split('T')[0]}` : ''}
                        </p>
                      </div>
                    </div>

                    {lastHistoricalLog.userPhone && lastHistoricalLog.userPhone !== 'N/A' && (
                      <div className="flex items-center gap-1.5 w-full sm:w-auto">
                        <a
                          href={`tel:${lastHistoricalLog.userPhone}`}
                          className="flex-1 sm:flex-initial px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-[9.5px] font-bold uppercase tracking-wider flex items-center justify-center gap-1.5 shadow-sm transition-all shrink-0 cursor-pointer"
                          title="कॉल करें"
                        >
                          <Phone className="w-3.5 h-3.5" /> Call
                        </a>
                        <a
                          href={(() => {
                            const cfg = MockDb.getSettings();
                            const appLink = cfg?.Sharelink || cfg?.shareapp || (typeof window !== 'undefined' ? window.location.origin : '');
                            const libName = cfg?.app_name || 'Super 100 Smart Library';
                            const msg = `*${libName}*\nनमस्ते *${lastHistoricalLog.userName || 'Member'} जी*,\nआपकी सीट *#${seat.seatNumber}${seat.cabinId ? ` (Cabin ${seat.cabinId})` : ''}* की सदस्यता समाप्त (Expired) हो चुकी है।\n\nकृपया नवीनीकरण (Renewal) हेतु संपर्क करें।${appLink ? `\n\n🔗 *App Link:*\n${appLink}` : ''}\n\nधन्यवाद!`;
                            return `https://wa.me/91${String(lastHistoricalLog.userPhone).replace(/\D/g, '').slice(-10)}?text=${encodeURIComponent(msg)}`;
                          })()}
                          target="_blank"
                          rel="noreferrer"
                          className="flex-1 sm:flex-initial px-3 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-[9.5px] font-bold uppercase tracking-wider flex items-center justify-center gap-1.5 shadow-sm transition-all shrink-0 cursor-pointer"
                          title="व्हाट्सएप भेजें"
                        >
                          <MessageSquare className="w-3.5 h-3.5" /> WhatsApp
                        </a>
                      </div>
                    )}
                  </div>

                  <div className="text-[8.5px] text-amber-800 dark:text-amber-300 font-medium px-1 flex items-center justify-between">
                    <span>सीट अब नई आवंटन या नवीनीकरण (Renewal) हेतु उपलब्ध है।</span>
                    {lastHistoricalLog.timestamp && (
                      <span className="font-mono opacity-70">Log: {lastHistoricalLog.timestamp.split('T')[0]}</span>
                    )}
                  </div>
                </div>
              ) : (
                <div className={`p-5 rounded-2xl text-center border-2 border-dashed ${
                  isLuxury ? 'border-amber-900/30 bg-amber-900/5' : 'border-emerald-500/20 bg-emerald-500/5'
                }`}>
                  <div className="w-10 h-10 rounded-full bg-emerald-500/10 text-emerald-600 flex items-center justify-center mx-auto mb-2">
                    <CheckCircle className="w-5 h-5" />
                  </div>
                  <h4 className="text-xs font-extrabold uppercase text-emerald-600 mb-0.5">
                    Seat is Vacant & Ready (खाली सीट)
                  </h4>
                  <p className="text-[10px] text-slate-500 dark:text-slate-400 max-w-xs mx-auto">
                    This desk is completely free and available for immediate allocation.
                  </p>
                </div>
              )}

              {/* MONTHLY CALENDAR PREVIEW */}
              <div className="space-y-2">
                <div className="flex justify-between items-center px-1">
                  <p className="text-[9px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">
                    28-Day Occupancy Forecast
                  </p>
                  <div className="flex gap-3 text-[8px] font-bold uppercase">
                    <span className="flex items-center gap-1 text-emerald-600">
                      <span className="w-2 h-2 rounded-full bg-emerald-500 inline-block"></span> Available
                    </span>
                    <span className="flex items-center gap-1 text-red-500">
                      <span className="w-2 h-2 rounded-full bg-red-500 inline-block"></span> Booked
                    </span>
                  </div>
                </div>

                <div className={`grid grid-cols-7 gap-1 p-2.5 rounded-2xl ${sectionBg}`}>
                  {availabilityCalendar.map((day, idx) => (
                    <div 
                      key={idx} 
                      className={`aspect-square rounded-lg flex flex-col items-center justify-center text-[9px] font-black border transition-all ${
                        day.isBooked 
                          ? 'bg-red-500/10 border-red-500/30 text-red-500' 
                          : 'bg-emerald-500/10 border-emerald-500/20 text-emerald-600'
                      } ${day.isToday ? 'ring-2 ring-brand-500 ring-offset-1 dark:ring-offset-black' : ''}`}
                      title={`${day.date.toDateString()}: ${day.isBooked ? 'Booked' : 'Available'}`}
                    >
                      <span className="text-[6.5px] opacity-50 leading-none">
                        {['S','M','T','W','T','F','S'][day.date.getDay()]}
                      </span>
                      <span className="leading-tight mt-0.5">{day.dayNum}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* QUICK ACTIONS */}
              <div className="pt-2 flex flex-col sm:flex-row gap-2">
                {seat.status === SeatStatus.ACTIVE && onBook && (
                  <button 
                    onClick={onBook}
                    className="flex-1 py-3 px-4 rounded-xl font-black text-xs uppercase tracking-wider text-white bg-brand-600 hover:bg-brand-700 shadow-md transition-all active:scale-95 flex items-center justify-center gap-2"
                  >
                    <Zap className="w-4 h-4" /> Assign This Seat
                  </button>
                )}
                
                <button
                  onClick={() => setActiveTab('HISTORY')}
                  className="flex-1 py-3 px-4 rounded-xl font-bold text-xs uppercase tracking-wider border border-brand-500/20 bg-brand-500/10 text-brand-600 hover:bg-brand-500/20 transition-all flex items-center justify-center gap-2"
                >
                  <History className="w-4 h-4" /> View History ({seatSpecificHistory.length})
                </button>
              </div>
            </div>
          )}

          {/* 2. SEAT HISTORY TIMELINE TAB */}
          {activeTab === 'HISTORY' && (
            <div className="space-y-3 animate-in fade-in duration-200">
              
              {/* HISTORY SEARCH & FILTER BAR */}
              <div className="space-y-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-slate-400" />
                  <input
                    type="text"
                    value={historySearch}
                    onChange={(e) => setHistorySearch(e.target.value)}
                    placeholder="Search past members, phone, or admin name..."
                    className="w-full pl-9 pr-8 h-8 rounded-xl text-[10px] font-bold border border-black/10 dark:border-white/10 bg-white/50 dark:bg-black/30 outline-none focus:border-brand-500"
                  />
                  {historySearch && (
                    <button
                      onClick={() => setHistorySearch('')}
                      className="absolute right-2.5 top-2 text-slate-400 hover:text-slate-600"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                <div className="flex gap-1 overflow-x-auto no-scrollbar pb-0.5">
                  {(['ALL', 'ASSIGNED', 'MANUAL_ASSIGNED', 'VACATED', 'MANUAL_VACATED', 'EXPIRED', 'TECHNICAL_ERROR', 'SWAPPED'] as const).map(f => (
                    <button
                      key={f}
                      onClick={() => setHistoryFilter(f)}
                      className={`px-2 py-1 rounded-lg text-[8px] font-black uppercase whitespace-nowrap transition-all border ${
                        historyFilter === f
                          ? 'bg-brand-600 text-white border-brand-500 shadow-xs'
                          : 'bg-black/5 dark:bg-white/5 border-transparent text-slate-600 dark:text-slate-300 hover:bg-black/10'
                      }`}
                    >
                      {f === 'MANUAL_ASSIGNED' ? 'Manual Assign' : f === 'MANUAL_VACATED' ? 'Manual Vacate' : f === 'TECHNICAL_ERROR' ? '⚠️ Error' : f}
                    </button>
                  ))}
                </div>
              </div>

              {/* TIMELINE LIST */}
              <div className="space-y-2 max-h-[380px] overflow-y-auto pr-0.5 custom-scrollbar">
                {filteredHistory.length > 0 ? (
                  filteredHistory.map((item, idx) => (
                    <div 
                      key={item.id || idx}
                      className={`p-3 rounded-2xl border transition-all ${sectionBg} hover:border-brand-500/30`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-start gap-2.5 min-w-0">
                          <div className="w-8 h-8 rounded-xl bg-slate-200 dark:bg-neutral-800 text-slate-700 dark:text-slate-200 flex items-center justify-center font-black text-xs shrink-0 mt-0.5">
                            {item.userName.charAt(0)}
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <h4 className="text-xs font-black uppercase text-slate-900 dark:text-slate-100 truncate">
                                {item.userName}
                              </h4>
                              {getActionBadge(item.action)}
                              <span className="text-[7px] font-bold px-1.5 py-0.2 rounded bg-black/5 dark:bg-white/10 uppercase opacity-70">
                                {item.userType}
                              </span>
                            </div>

                            {item.userPhone && (
                              <p className="text-[9px] font-mono text-slate-500 dark:text-slate-400 mt-0.5">
                                Phone: {item.userPhone}
                              </p>
                            )}

                            {(item.startDate || item.endDate) && (
                              <div className="flex items-center gap-1 text-[8.5px] font-semibold text-slate-600 dark:text-slate-300 mt-1">
                                <Calendar className="w-2.5 h-2.5 text-brand-500 shrink-0" />
                                <span>
                                  {item.startDate ? formatIST(item.startDate, { dateOnly: true }) : 'N/A'}
                                  {' ➔ '}
                                  {item.endDate ? formatIST(item.endDate, { dateOnly: true }) : 'N/A'}
                                </span>
                              </div>
                            )}

                            {item.previousSeatId && (
                              <p className="text-[8px] text-blue-600 dark:text-blue-400 font-bold mt-0.5">
                                Shifted from: {item.previousSeatId}
                              </p>
                            )}

                            {item.notes && (
                              <p className="text-[8.5px] font-medium text-slate-700 dark:text-slate-300 mt-1.5 bg-black/5 dark:bg-white/5 p-1.5 rounded-lg border border-black/5 dark:border-white/5 leading-snug">
                                <span className="font-bold text-slate-500 mr-1">नोट:</span>
                                <span>{item.notes}</span>
                              </p>
                            )}
                          </div>
                        </div>

                        <div className="text-right shrink-0">
                          <p className="text-[8.5px] font-black text-slate-500 dark:text-slate-400 uppercase">
                            {item.timestamp ? formatIST(item.timestamp, { dateOnly: true }) : 'Recent'}
                          </p>
                          <p className="text-[7.5px] text-slate-400 font-mono">
                            {item.timestamp ? formatIST(item.timestamp, { timeOnly: true }) : ''}
                          </p>
                          <span className="text-[7px] font-bold px-1.5 py-0.5 rounded bg-black/5 dark:bg-white/10 text-slate-500 dark:text-slate-400 inline-block mt-1">
                            By: {item.actionByName.split(' ')[0]}
                          </span>
                        </div>
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="py-12 text-center text-slate-400 flex flex-col items-center gap-2">
                    <History className="w-8 h-8 opacity-30" />
                    <p className="text-xs font-bold uppercase tracking-wider">
                      {historySearch ? 'No matching history records found' : 'No previous assignment logs for this seat yet'}
                    </p>
                    <p className="text-[9px] opacity-60 max-w-xs">
                      All new seat assignments, vacates, and renewals will automatically be recorded here in real-time.
                    </p>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* MODAL FOOTER */}
        <div className="p-3 bg-black/5 dark:bg-black/20 border-t border-black/5 dark:border-white/5 flex items-center justify-between text-[9px] font-bold text-slate-500 dark:text-slate-400 shrink-0">
          <span>Seat ID: {seat.id}</span>
          <button
            onClick={onClose}
            className="px-3 py-1 rounded-lg bg-slate-200 dark:bg-neutral-800 text-slate-800 dark:text-slate-200 hover:bg-slate-300 uppercase tracking-wider font-extrabold"
          >
            Done
          </button>
        </div>

      </div>
    </div>
  );
};

export default React.memo(SeatDetailModal);

