import React, { useState, useMemo } from 'react';
import { 
  X, ArrowLeftRight, Armchair, User, Phone, CheckCircle2, 
  Search, ShieldAlert, Sparkles, MapPin, AlertCircle, ArrowRight
} from 'lucide-react';
import { Seat, User as UserType, Booking, SeatStatus } from '../../types';
import { Card, Button, AppTheme } from '../../UI';
import { MockDb } from '../../services/mockDb';
import { useBackHandler } from '../utils/navigationManager';

interface SeatShiftModalProps {
  isOpen: boolean;
  onClose: () => void;
  seat?: Seat | null;
  currentSeat?: Seat | null;
  mode?: 'SHIFT_OUT' | 'SHIFT_IN';
  allSeats: Seat[];
  allUsers: UserType[];
  allBookings: Booking[];
  currentManager: UserType;
  theme: AppTheme;
  onSuccess?: (fromSeatNumber: string, toSeatNumber: string, memberName: string) => void;
  onShiftSuccess?: () => Promise<void> | void;
}

export const SeatShiftModal: React.FC<SeatShiftModalProps> = ({
  isOpen,
  onClose,
  seat,
  currentSeat,
  mode = 'SHIFT_OUT',
  allSeats,
  allUsers,
  allBookings,
  currentManager,
  theme,
  onSuccess,
  onShiftSuccess
}) => {
  useBackHandler(isOpen, onClose, 35, 'seatShiftModal');

  const activeSeat = currentSeat || seat || null;
  const [targetSeatId, setTargetSeatId] = useState<string>('');
  const [selectedOccupantUserId, setSelectedOccupantUserId] = useState<string>('');
  const [shiftReason, setShiftReason] = useState<string>('');
  const [cabinFilter, setCabinFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string>('');

  const isDark = theme === 'DARK' || theme === 'LUXURY' || theme === 'ROYAL';
  const isLuxury = theme === 'LUXURY';
  const isRoyal = theme === 'ROYAL';

  // If shifting OUT from occupied seat, find current occupant
  const currentOccupant = useMemo(() => {
    if (!activeSeat) return null;
    const userId = activeSeat.currentUserId || activeSeat.seattemporaryuserid;
    if (userId) {
      return allUsers.find(u => u.id === userId) || null;
    }
    const activeB = allBookings.find(b => b && b.seatId && (b.seatId === activeSeat.id || b.seatId === activeSeat.seatNumber) && b.memberstypetp !== 'TEMPORARY' && b.status === 'APPROVED');
    if (activeB) {
      return allUsers.find(u => u.id === activeB.userId) || null;
    }
    return null;
  }, [activeSeat, allUsers, allBookings]);

  const isCurrentOccupantTempOnly = useMemo(() => {
    if (!activeSeat) return false;
    if (activeSeat.seattemporaryuserid && !activeSeat.currentUserId) return true;
    if (!currentOccupant) return false;
    const todayStr = MockDb.getISTDate().split('T')[0];
    const uBookings = (allBookings || []).filter(b => b && b.userId === currentOccupant.id && b.status !== 'CANCELLED' && b.status !== 'REJECTED');
    const hasPerm = uBookings.some(b => b.memberstypetp !== 'TEMPORARY' && b.bookingType !== 'TEMPORARY' && (b.status === 'APPROVED' || b.status === 'COMING_SOON') && (!b.endDate || b.endDate.split('T')[0] >= todayStr));
    if (hasPerm) return false;
    return uBookings.some(b => b.memberstypetp === 'TEMPORARY' || b.bookingType === 'TEMPORARY');
  }, [activeSeat, currentOccupant, allBookings]);

  const [destinationFilter, setDestinationFilter] = useState<'ALL' | 'VACANT' | 'FUTURE'>('ALL');

  // List of all seats available for shifting TO (vacant or future booked)
  const availableDestinationSeats = useMemo(() => {
    const todayStr = MockDb.getISTDate().split('T')[0];
    const now = new Date(MockDb.getISTDate());

    return allSeats.map(s => {
      if (activeSeat && s.id === activeSeat.id) return null;

      // Find any Permanent future bookings strictly linked via non-empty seatId
      const futureBk = allBookings.find(b => 
        b && b.seatId &&
        b.memberstypetp !== 'TEMPORARY' && b.bookingType !== 'TEMPORARY' &&
        (b.seatId === s.id || b.seatId === s.seatNumber) &&
        (b.status === 'COMING_SOON' || (b.status === 'APPROVED' && ((b.startDate || '').split('T')[0] > todayStr || new Date(b.startDate) > now)))
      );
      const futureUser = futureBk ? allUsers.find(u => u.id === futureBk.userId) : null;
      
      const isCompletelyVacant = !s.currentUserId && !s.seattemporaryuserid && s.status !== SeatStatus.MAINTENANCE;
      const isFutureBooked = Boolean(futureBk);
      
      const isAvailable = isCompletelyVacant || (isFutureBooked && !s.currentUserId && !s.seattemporaryuserid);
      if (!isAvailable) return null;

      if (destinationFilter === 'VACANT' && isFutureBooked) return null;
      if (destinationFilter === 'FUTURE' && !isFutureBooked) return null;

      if (cabinFilter !== 'ALL') {
        const c1 = (s?.cabinId || '').toUpperCase().replace('CABIN-', '').replace('CABIN ', '').replace('CABIN', '').trim();
        const c2 = cabinFilter.toUpperCase().replace('CABIN-', '').replace('CABIN ', '').replace('CABIN', '').trim();
        if (s?.cabinId !== cabinFilter && c1 !== c2) return null;
      }

      if (searchQuery) {
        const q = searchQuery.toLowerCase();
        const matchSeat = String(s.seatNumber || '').toLowerCase().includes(q);
        const matchCabin = String(s?.cabinId || '').toLowerCase().includes(q);
        const matchFutureUser = futureUser ? String(futureUser.name || '').toLowerCase().includes(q) : false;
        if (!matchSeat && !matchCabin && !matchFutureUser) return null;
      }

      return {
        seat: s,
        isCompletelyVacant,
        isFutureBooked,
        futureBooking: futureBk,
        futureUser
      };
    })
    .filter(Boolean) as Array<{
      seat: Seat;
      isCompletelyVacant: boolean;
      isFutureBooked: boolean;
      futureBooking?: Booking;
      futureUser?: UserType | null;
    }>;
  }, [allSeats, allBookings, allUsers, activeSeat, destinationFilter, cabinFilter, searchQuery]);

  // List of all currently occupied Permanent members (for SHIFT_IN mode)
  const occupiedMembersList = useMemo(() => {
    const list: Array<{ user: UserType; currentSeat: Seat; booking?: Booking }> = [];
    allSeats.forEach(s => {
      const uId = s.currentUserId;
      if (uId && (!activeSeat || s.id !== activeSeat.id)) {
        const u = allUsers.find(user => user.id === uId);
        if (u) {
          const bk = allBookings.find(b => b.userId === u.id && b.seatId && (b.seatId === s.id || b.seatId === s.seatNumber) && b.memberstypetp !== 'TEMPORARY' && (b.status === 'APPROVED' || b.status === 'COMING_SOON'));
          const hasTempOnly = !bk && allBookings.some(b => b.userId === u.id && (b.memberstypetp === 'TEMPORARY' || b.bookingType === 'TEMPORARY'));
          if (hasTempOnly) return;
          if (searchQuery) {
            const q = searchQuery.toLowerCase();
            const matchName = String(u.name || '').toLowerCase().includes(q);
            const matchPhone = String(u.phone || '').includes(q);
            const matchSeat = String(s.seatNumber || '').toLowerCase().includes(q);
            if (!matchName && !matchPhone && !matchSeat) return;
          }
          list.push({ user: u, currentSeat: s, booking: bk });
        }
      }
    });
    return list;
  }, [allSeats, allUsers, allBookings, activeSeat, searchQuery]);

  const cabinsList = useMemo(() => {
    return Array.from(new Set(allSeats.map(s => s?.cabinId))).sort();
  }, [allSeats]);

  const targetSelectedSeatObj = useMemo(() => {
    if (!targetSeatId) return null;
    return availableDestinationSeats.find(item => item.seat.id === targetSeatId) || null;
  }, [availableDestinationSeats, targetSeatId]);

  if (!isOpen || !activeSeat) return null;

  const isShiftOut = mode === 'SHIFT_OUT' || Boolean(currentOccupant);

  const handleExecuteShift = async () => {
    setErrorMsg('');
    
    let userIdToShift = '';
    let fromSeatObj: Seat | null = null;
    let toSeatObj: Seat | null = null;

    if (isShiftOut) {
      if (!currentOccupant) {
        setErrorMsg('No active member found on this seat to shift.');
        return;
      }
      if (!targetSeatId) {
        setErrorMsg('Please select a target vacant seat to shift the member to.');
        return;
      }
      userIdToShift = currentOccupant.id;
      fromSeatObj = activeSeat;
      toSeatObj = allSeats.find(s => s.id === targetSeatId) || null;
    } else {
      if (!selectedOccupantUserId) {
        setErrorMsg('Please select a member to shift into this vacant seat.');
        return;
      }
      const memberEntry = occupiedMembersList.find(m => m.user.id === selectedOccupantUserId);
      if (!memberEntry) {
        setErrorMsg('Selected member not found.');
        return;
      }
      userIdToShift = selectedOccupantUserId;
      fromSeatObj = memberEntry.currentSeat;
      toSeatObj = activeSeat;
    }

    if (!fromSeatObj || !toSeatObj) {
      setErrorMsg('Invalid seat selection.');
      return;
    }

    setIsSubmitting(true);
    try {
      const managerId = currentManager?.id || 'SYSTEM';
      const managerName = currentManager?.name || 'Manager';

      await MockDb.shiftSeat({
        userId: userIdToShift,
        fromSeatId: fromSeatObj.id,
        toSeatId: toSeatObj.id,
        managerId,
        managerName,
        shiftReason: shiftReason.trim()
      });

      const memberName = isShiftOut ? (currentOccupant?.name || 'Member') : (occupiedMembersList.find(m => m.user.id === selectedOccupantUserId)?.user.name || 'Member');
      if (onSuccess) {
        onSuccess(fromSeatObj.seatNumber, toSeatObj.seatNumber, memberName);
      }
      if (onShiftSuccess) {
        await onShiftSuccess();
      }
      onClose();
    } catch (err: any) {
      console.error('Seat shift error:', err);
      setErrorMsg(err.message || 'Failed to shift seat. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Theme dynamic container background
  const containerThemeClass = isLuxury
    ? 'bg-neutral-950 border-2 border-amber-500/40 text-amber-50 shadow-2xl shadow-amber-950/80'
    : isRoyal
    ? 'bg-[#001438] border-2 border-[#D4AF37]/50 text-[#F5F5DC] shadow-2xl shadow-[#000510]/90'
    : isDark
    ? 'bg-slate-900 border-2 border-slate-700 text-white shadow-2xl shadow-black/80'
    : 'bg-white border-2 border-slate-200 text-slate-900 shadow-2xl shadow-slate-300/60';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-md animate-in fade-in duration-200">
      <div 
        className={`w-full max-w-2xl rounded-3xl p-5 sm:p-7 shadow-2xl relative overflow-hidden flex flex-col max-h-[92vh] ${containerThemeClass}`}
      >
        {/* Top Header */}
        <div className={`flex items-start justify-between pb-4 border-b shrink-0 ${isDark ? 'border-slate-800' : 'border-slate-200'}`}>
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-indigo-600/15 border border-indigo-500/30 text-indigo-500 flex items-center justify-center font-black shadow-inner">
              <ArrowLeftRight className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className={`text-[8.5px] sm:text-[9.5px] font-black uppercase tracking-widest px-2.5 py-0.5 rounded ${
                  isDark ? 'bg-indigo-500/20 text-indigo-300 border border-indigo-500/30' : 'bg-indigo-100 text-indigo-800 border border-indigo-300'
                }`}>
                  Seat Shift Console (सीट स्थानांतरण)
                </span>
                <span className={`text-[8.5px] sm:text-[9.5px] font-mono font-bold ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                  Sec-{activeSeat?.cabinId}
                </span>
              </div>
              <h3 className={`text-xl sm:text-2xl font-black leading-tight mt-0.5 ${
                isRoyal ? 'text-[#D4AF37]' : isLuxury ? 'text-amber-300' : isDark ? 'text-white' : 'text-slate-900'
              }`}>
                {isShiftOut ? `Shift Member from Seat ${activeSeat.seatNumber}` : `Shift Member to Vacant Seat ${activeSeat.seatNumber}`}
              </h3>
            </div>
          </div>
          <button 
            type="button"
            onClick={onClose}
            className={`p-2 rounded-xl transition-all cursor-pointer ${
              isDark ? 'bg-slate-800 text-slate-400 hover:text-white hover:bg-slate-700' : 'bg-slate-100 text-slate-500 hover:text-slate-900 hover:bg-slate-200'
            }`}
          >
            <X className="w-5 h-5 font-black" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="overflow-y-auto pr-1 py-4 space-y-4 text-xs">

          {isShiftOut && isCurrentOccupantTempOnly && (
            <div className="p-3.5 rounded-2xl bg-amber-500/15 border border-amber-500/40 text-amber-800 dark:text-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="text-[11px] font-bold">
                अस्थायी (Temporary) सदस्यता में सीट शिफ्ट नहीं होती — भौतिक सीटें केवल Permanent सदस्यों के लिए हैं। कृपया यह सीट तुरंत खाली (Vacate) करें।
              </div>
              <button
                type="button"
                onClick={async () => {
                  setIsSubmitting(true);
                  try {
                    await MockDb.releaseSeat(activeSeat.currentUserId || activeSeat.seattemporaryuserid || activeSeat.id, currentManager?.id || 'ADMIN', activeSeat.id, false, true);
                    if (onShiftSuccess) await onShiftSuccess();
                    onClose();
                  } finally {
                    setIsSubmitting(false);
                  }
                }}
                className="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-black text-[10px] uppercase shrink-0 cursor-pointer"
              >
                Vacate Temp Seat
              </button>
            </div>
          )}
          
          {/* Current Status Matrix */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {/* Origin Node Card */}
            <div className={`p-3.5 rounded-2xl border space-y-1.5 ${
              isDark ? 'bg-amber-950/30 border-amber-500/30 text-amber-100' : 'bg-amber-50 border-amber-200 text-amber-950'
            }`}>
              <span className={`text-[8.5px] font-black uppercase tracking-widest block ${isDark ? 'text-amber-300' : 'text-amber-800'}`}>
                {isShiftOut ? 'From (Current Occupied Seat / पुरानी सीट)' : 'Target Destination (New Seat / नई सीट)'}
              </span>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Armchair className="w-5 h-5 text-amber-600" />
                  <span className={`text-base font-black ${isDark ? 'text-white' : 'text-slate-900'}`}>Seat {activeSeat.seatNumber}</span>
                </div>
                <span className={`text-[9.5px] font-black px-2.5 py-0.5 rounded ${
                  isDark ? 'bg-amber-500/20 text-amber-200 border border-amber-500/30' : 'bg-amber-100 text-amber-900 border border-amber-300'
                }`}>
                  Sector {activeSeat?.cabinId}
                </span>
              </div>
              {isShiftOut && currentOccupant && (
                <div className={`pt-1.5 border-t text-[10.5px] ${isDark ? 'border-amber-500/20' : 'border-amber-200'}`}>
                  <p className={`font-black flex items-center gap-1.5 ${isDark ? 'text-white' : 'text-slate-900'}`}>
                    <User className="w-3.5 h-3.5 text-amber-600" /> {currentOccupant.name}
                  </p>
                  <p className={`text-[9px] font-mono mt-0.5 ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
                    📞 {currentOccupant.phone || 'No phone'}
                  </p>
                </div>
              )}
            </div>

            {/* Target Node Card */}
            <div className={`p-3.5 rounded-2xl border space-y-1.5 ${
              isDark ? 'bg-emerald-950/30 border-emerald-500/30 text-emerald-100' : 'bg-emerald-50 border-emerald-200 text-emerald-950'
            }`}>
              <span className={`text-[8.5px] font-black uppercase tracking-widest block ${isDark ? 'text-emerald-300' : 'text-emerald-800'}`}>
                {isShiftOut ? 'To (Selected Target Seat / नई मंजिल सीट)' : 'From (Current Member Seat / वर्तमान सीट)'}
              </span>
              {isShiftOut ? (
                targetSelectedSeatObj ? (
                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Armchair className="w-5 h-5 text-emerald-600" />
                        <span className={`text-base font-black ${isDark ? 'text-white' : 'text-slate-900'}`}>
                          Seat {targetSelectedSeatObj.seat.seatNumber}
                        </span>
                      </div>
                      <span className={`text-[9.5px] font-black px-2 py-0.5 rounded ${
                        targetSelectedSeatObj.isFutureBooked 
                          ? isDark ? 'bg-purple-500/20 text-purple-300 border border-purple-500/30' : 'bg-purple-100 text-purple-900 border border-purple-300'
                          : isDark ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-500/30' : 'bg-emerald-100 text-emerald-900 border border-emerald-300'
                      }`}>
                        Sector {targetSelectedSeatObj.seat?.cabinId} {targetSelectedSeatObj.isFutureBooked ? '(📅 Future Booked)' : '(🟢 Vacant)'}
                      </span>
                    </div>
                    {targetSelectedSeatObj.isFutureBooked && targetSelectedSeatObj.futureBooking && (
                      <div className={`text-[9.5px] p-2 rounded-lg border font-medium ${
                        isDark ? 'bg-purple-950/40 border-purple-500/30 text-purple-200' : 'bg-purple-50 border-purple-200 text-purple-900'
                      }`}>
                        📅 <strong>Future Reservation:</strong> Booked by {targetSelectedSeatObj.futureUser?.name || 'Member'} starting {new Date(targetSelectedSeatObj.futureBooking.startDate).toLocaleDateString()}. Shifting will reassign seat occupancy to current member.
                      </div>
                    )}
                  </div>
                ) : (
                  <p className={`text-[10px] font-bold italic pt-1 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                    Select a vacant or future-booked seat below to complete destination...
                  </p>
                )
              ) : (
                selectedOccupantUserId ? (
                  (() => {
                    const sel = occupiedMembersList.find(m => m.user.id === selectedOccupantUserId);
                    return sel ? (
                      <div>
                        <div className="flex items-center justify-between">
                          <span className={`font-black text-xs ${isDark ? 'text-white' : 'text-slate-900'}`}>{sel.user.name}</span>
                          <span className={`text-[9.5px] font-black px-2 py-0.5 rounded ${
                            isDark ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-500/30' : 'bg-emerald-100 text-emerald-900 border border-emerald-300'
                          }`}>
                            Current: Seat {sel.currentSeat.seatNumber}
                          </span>
                        </div>
                        <p className={`text-[9px] font-mono ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>📞 {sel.user.phone}</p>
                      </div>
                    ) : null;
                  })()
                ) : (
                  <p className={`text-[10px] font-bold italic pt-1 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                    Select an active seated member below to shift in...
                  </p>
                )
              )}
            </div>
          </div>

          {/* Selection Section */}
          {isShiftOut ? (
            /* SHIFT OUT: Choose Destination Seat (Vacant or Future Booked) */
            <div className={`space-y-3 p-4 rounded-3xl border ${
              isDark ? 'bg-slate-950/40 border-slate-800' : 'bg-slate-50 border-slate-200'
            }`}>
              <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2">
                <div>
                  <span className={`text-[10px] font-black uppercase tracking-wider block ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>
                    Select Destination Seat ({availableDestinationSeats.length} Available)
                  </span>
                  <span className={`text-[9px] ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                    Choose from Vacant Seats or Future Booking Seats
                  </span>
                </div>

                {/* Destination Category Filters */}
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setDestinationFilter('ALL')}
                    className={`px-2.5 py-1 rounded-lg text-[9px] font-black uppercase transition-all cursor-pointer ${
                      destinationFilter === 'ALL'
                        ? 'bg-indigo-600 text-white shadow-sm'
                        : isDark ? 'bg-slate-800 text-slate-300 border border-slate-700' : 'bg-white text-slate-700 border border-slate-300'
                    }`}
                  >
                    All ({availableDestinationSeats.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setDestinationFilter('VACANT')}
                    className={`px-2.5 py-1 rounded-lg text-[9px] font-black uppercase transition-all cursor-pointer ${
                      destinationFilter === 'VACANT'
                        ? 'bg-emerald-600 text-white shadow-sm'
                        : isDark ? 'bg-slate-800 text-slate-300 border border-slate-700' : 'bg-white text-slate-700 border border-slate-300'
                    }`}
                  >
                    🟢 Vacant
                  </button>
                  <button
                    type="button"
                    onClick={() => setDestinationFilter('FUTURE')}
                    className={`px-2.5 py-1 rounded-lg text-[9px] font-black uppercase transition-all cursor-pointer ${
                      destinationFilter === 'FUTURE'
                        ? 'bg-purple-600 text-white shadow-sm'
                        : isDark ? 'bg-slate-800 text-slate-300 border border-slate-700' : 'bg-white text-slate-700 border border-slate-300'
                    }`}
                  >
                    📅 Future
                  </button>
                </div>
              </div>

              {/* Sector / Cabin Filter & Search */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                <div className="flex items-center gap-1 overflow-x-auto py-1">
                  <button
                    type="button"
                    onClick={() => setCabinFilter('ALL')}
                    className={`px-2.5 py-1 rounded-lg text-[9px] font-black uppercase transition-all shrink-0 cursor-pointer ${
                      cabinFilter === 'ALL' 
                        ? isDark ? 'bg-white text-black shadow-sm' : 'bg-slate-900 text-white shadow-sm'
                        : isDark ? 'bg-slate-800 text-slate-300 border border-slate-700' : 'bg-white text-slate-700 border border-slate-300'
                    }`}
                  >
                    All Sectors
                  </button>
                  {cabinsList.map(cab => (
                    <button
                      key={cab}
                      type="button"
                      onClick={() => setCabinFilter(cab)}
                      className={`px-2.5 py-1 rounded-lg text-[9px] font-black uppercase transition-all shrink-0 cursor-pointer ${
                        cabinFilter === cab 
                          ? isDark ? 'bg-white text-black shadow-sm' : 'bg-slate-900 text-white shadow-sm'
                          : isDark ? 'bg-slate-800 text-slate-300 border border-slate-700' : 'bg-white text-slate-700 border border-slate-300'
                      }`}
                    >
                      Sec-{cab}
                    </button>
                  ))}
                </div>

                <div className="relative flex-1">
                  <Search className={`absolute left-3 top-2.5 w-3.5 h-3.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`} />
                  <input 
                    type="text"
                    placeholder="Search seat number or member..."
                    value={searchQuery}
                    onChange={e => setSearchQuery(e.target.value)}
                    className={`w-full pl-9 pr-3 py-1.5 rounded-xl text-xs font-bold border outline-none focus:ring-2 focus:ring-indigo-500 ${
                      isDark 
                        ? 'bg-slate-950 border-slate-700 text-white placeholder:text-slate-500' 
                        : 'bg-white border-slate-300 text-slate-900 placeholder:text-slate-400'
                    }`}
                  />
                </div>
              </div>

              {/* Grid of Destination Seats */}
              {availableDestinationSeats.length === 0 ? (
                <div className={`py-8 text-center font-bold uppercase text-[10px] border border-dashed rounded-2xl ${
                  isDark ? 'border-slate-800 text-slate-400' : 'border-slate-300 text-slate-500'
                }`}>
                  No seats available matching filter.
                </div>
              ) : (
                <div className="grid grid-cols-4 sm:grid-cols-6 md:grid-cols-8 gap-2 max-h-[190px] overflow-y-auto p-1">
                  {availableDestinationSeats.map(item => {
                    const isSelected = targetSeatId === item.seat.id;
                    return (
                      <button
                        key={item.seat.id}
                        type="button"
                        onClick={() => setTargetSeatId(item.seat.id)}
                        className={`p-2 rounded-xl border-2 flex flex-col items-center justify-center transition-all cursor-pointer relative ${
                          isSelected 
                            ? 'bg-indigo-600 border-indigo-600 text-white shadow-lg scale-105 font-black ring-2 ring-indigo-400' 
                            : item.isFutureBooked
                              ? isDark 
                                ? 'bg-purple-950/30 border-purple-500/40 text-purple-200 hover:border-purple-400 hover:bg-purple-900/40' 
                                : 'bg-purple-50 border-purple-300 text-purple-900 hover:border-purple-500 hover:bg-purple-100'
                              : isDark
                                ? 'bg-slate-950 border-emerald-500/40 text-emerald-300 hover:border-indigo-400 hover:bg-slate-800'
                                : 'bg-white border-emerald-300 text-emerald-800 hover:border-indigo-500 hover:bg-indigo-50/50'
                        }`}
                      >
                        <Armchair className="w-4 h-4 mb-0.5" />
                        <span className="text-[11px] font-black leading-none">{item.seat.seatNumber.split('-')[1] || item.seat.seatNumber}</span>
                        <span className={`text-[7.5px] uppercase font-mono mt-0.5 ${isSelected ? 'text-white/80' : isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                          S-{item.seat?.cabinId}
                        </span>
                        {item.isFutureBooked && (
                          <span className={`text-[7px] font-black uppercase px-1 rounded mt-0.5 ${
                            isSelected ? 'bg-white/20 text-white' : isDark ? 'bg-purple-900 text-purple-200' : 'bg-purple-200 text-purple-900'
                          }`}>
                            📅 Future
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          ) : (
            /* SHIFT IN: Choose an already occupied member to shift into this vacant seat */
            <div className={`space-y-3 p-4 rounded-3xl border ${
              isDark ? 'bg-slate-950/40 border-slate-800' : 'bg-slate-50 border-slate-200'
            }`}>
              <span className={`text-[10px] font-black uppercase tracking-wider block ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>
                Select Active Member to Shift Here ({occupiedMembersList.length} Seated Members)
              </span>

              {/* Search Member */}
              <div className="relative">
                <Search className={`absolute left-3 top-2.5 w-3.5 h-3.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`} />
                <input 
                  type="text"
                  placeholder="Search member name, phone or seat number..."
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  className={`w-full pl-9 pr-3 py-2 rounded-xl text-xs font-bold border outline-none focus:ring-2 focus:ring-indigo-500 ${
                    isDark 
                      ? 'bg-slate-950 border-slate-700 text-white placeholder:text-slate-500' 
                      : 'bg-white border-slate-300 text-slate-900 placeholder:text-slate-400'
                  }`}
                />
              </div>

              {/* Members List */}
              <div className="max-h-[200px] overflow-y-auto space-y-1.5 pr-1">
                {occupiedMembersList.length === 0 ? (
                  <div className={`py-8 text-center font-bold uppercase text-[10px] border border-dashed rounded-2xl ${
                    isDark ? 'border-slate-800 text-slate-400' : 'border-slate-300 text-slate-500'
                  }`}>
                    No matching seated members found.
                  </div>
                ) : (
                  occupiedMembersList.map((item, idx) => {
                    const isSelected = selectedOccupantUserId === item.user.id;
                    return (
                      <div 
                        key={`${item.user.id}-${item.currentSeat.id}-${idx}`}
                        onClick={() => setSelectedOccupantUserId(item.user.id)}
                        className={`p-2.5 rounded-xl border transition-all cursor-pointer flex items-center justify-between ${
                          isSelected 
                            ? 'bg-indigo-600 border-indigo-600 text-white shadow-lg' 
                            : isDark 
                              ? 'bg-slate-950/60 border-slate-800 text-white hover:bg-slate-800' 
                              : 'bg-white border-slate-200 text-slate-900 hover:bg-indigo-50/60'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className={`w-8 h-8 rounded-lg flex items-center justify-center font-black text-xs shrink-0 ${
                            isSelected ? 'bg-white text-indigo-600' : isDark ? 'bg-slate-800 text-indigo-400' : 'bg-indigo-100 text-indigo-800'
                          }`}>
                            {(item.user?.name || 'M').charAt(0).toUpperCase()}
                          </div>
                          <div className="min-w-0">
                            <h5 className={`font-black text-xs truncate leading-tight ${
                              isSelected ? 'text-white' : isDark ? 'text-white' : 'text-slate-900'
                            }`}>
                              {item.user.name}
                            </h5>
                            <p className={`text-[9px] font-mono ${
                              isSelected ? 'text-white/80' : isDark ? 'text-slate-400' : 'text-slate-600'
                            }`}>
                              📞 {item.user.phone || 'N/A'}
                            </p>
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <span className={`text-[9px] font-black px-2 py-0.5 rounded uppercase ${
                            isSelected ? 'bg-white/20 text-white' : isDark ? 'bg-indigo-500/20 text-indigo-200 border border-indigo-500/30' : 'bg-indigo-100 text-indigo-900 border border-indigo-300'
                          }`}>
                            Current: Seat {item.currentSeat.seatNumber}
                          </span>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}

          {/* Reason / Notes */}
          <div className="space-y-1.5">
            <label className={`text-[10px] font-black uppercase tracking-wider block ${isDark ? 'text-slate-200' : 'text-slate-700'}`}>
              Shift Reason / Manager Notes (स्थानांतरण का कारण - Optional)
            </label>
            <input 
              type="text"
              placeholder="Enter reason or notes for seat change..."
              value={shiftReason}
              onChange={e => setShiftReason(e.target.value)}
              className={`w-full px-3.5 py-2.5 rounded-xl text-xs font-bold border outline-none focus:ring-2 focus:ring-indigo-500 ${
                isDark 
                  ? 'bg-slate-950 border-slate-700 text-white placeholder:text-slate-500' 
                  : 'bg-white border-slate-300 text-slate-900 placeholder:text-slate-400'
              }`}
            />
          </div>

          {errorMsg && (
            <div className={`p-3 rounded-xl border text-[10px] font-bold flex items-center gap-2 ${
              isDark ? 'bg-rose-950/30 border-rose-500/40 text-rose-300' : 'bg-rose-50 border-rose-200 text-rose-800'
            }`}>
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-500" />
              <span>{errorMsg}</span>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className={`pt-4 border-t flex items-center justify-between gap-3 shrink-0 ${isDark ? 'border-slate-800' : 'border-slate-200'}`}>
          <Button 
            variant="secondary"
            theme={theme}
            onClick={onClose}
            disabled={isSubmitting}
            className="text-[10px] py-2.5 px-4 rounded-xl font-black uppercase"
          >
            Cancel
          </Button>

          <Button 
            variant="primary"
            theme={theme}
            onClick={handleExecuteShift}
            disabled={isSubmitting || (isShiftOut && isCurrentOccupantTempOnly) || (isShiftOut ? !targetSeatId : !selectedOccupantUserId)}
            className="text-[10px] py-2.5 px-6 rounded-xl font-black uppercase bg-indigo-600 hover:bg-indigo-500 text-white shadow-lg shadow-indigo-600/30 flex items-center gap-2"
          >
            {isSubmitting ? (
              <span>Syncing Shift...</span>
            ) : (
              <>
                <ArrowLeftRight className="w-3.5 h-3.5" />
                <span>Confirm Shift (सीट शिफ्ट करें)</span>
              </>
            )}
          </Button>
        </div>
      </div>
    </div>
  );
};
