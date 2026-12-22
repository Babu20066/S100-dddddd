import React, { useState, useMemo } from 'react';
import { 
  X, UserPlus, Armchair, User, Phone, CheckCircle2, 
  Search, ShieldCheck, Clock, Calendar, AlertCircle, FileText, Sparkles, RefreshCw
} from 'lucide-react';
import { Seat, User as UserType, Booking, SeatStatus, Role } from '../../types';
import { Card, Button, AppTheme } from '../../UI';
import { MockDb } from '../../services/mockDb';
import { useBackHandler } from '../utils/navigationManager';
import { buildMemberRenewalIndex } from '../utils/bookingHelper';

interface SeatAssignModalProps {
  isOpen: boolean;
  onClose: () => void;
  seat: Seat | null;
  allUsers: UserType[];
  allBookings: Booking[];
  currentManager: UserType;
  theme: AppTheme;
  onSuccess?: (seatNumber: string, memberName: string) => void;
  onAssignSuccess?: () => Promise<void> | void;
  onOpenAdmissionForm?: (seat: Seat) => void;
}

export const SeatAssignModal: React.FC<SeatAssignModalProps> = ({
  isOpen,
  onClose,
  seat,
  allUsers,
  allBookings,
  currentManager,
  theme,
  onSuccess,
  onAssignSuccess,
  onOpenAdmissionForm
}) => {
  useBackHandler(isOpen && !!seat, onClose, 35, 'seatAssignModal');

  const [selectedUserId, setSelectedUserId] = useState<string>('');
  const occupantType = 'PERMANENT' as const;
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [filterMode, setFilterMode] = useState<'ACTIVE_ONLY' | 'ALL'>('ACTIVE_ONLY');

  const isDark = theme === 'DARK' || theme === 'LUXURY' || theme === 'ROYAL';
  const isLuxury = theme === 'LUXURY';
  const isRoyal = theme === 'ROYAL';

  // Compute membership status for any user
  const getUserMembershipInfo = (userId: string) => {
    const userBookings = (allBookings || []).filter(b => b && b.userId === userId);
    if (!userBookings.length) {
      return { 
        status: 'NO_MEMBERSHIP', 
        label: 'No Plan (सदस्यता नहीं है)', 
        isEligible: false,
        badgeClass: isDark ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40' : 'bg-rose-100 text-rose-700 border border-rose-300'
      };
    }

    const todayStr = MockDb.getISTDate().split('T')[0];
    
    // Check all non-expired PERMANENT bookings (APPROVED or COMING_SOON where end date >= today)
    const validBookings = userBookings.filter(b => {
      if (!b.endDate || !b.startDate) return false;
      if (b.status === 'CANCELLED' || b.status === 'REJECTED') return false;
      if (b.memberstypetp === 'TEMPORARY' || b.bookingType === 'TEMPORARY') return false;
      const endStr = b.endDate.split('T')[0];
      const isApprovedOrComing = b.status === 'APPROVED' || b.status === 'COMING_SOON';
      return isApprovedOrComing && endStr >= todayStr;
    });

    if (validBookings.length > 0) {
      const hasActive = validBookings.some(b => {
        const startStr = b.startDate.split('T')[0];
        const endStr = b.endDate.split('T')[0];
        return startStr <= todayStr && endStr >= todayStr;
      });
      const hasFuture = validBookings.some(b => {
        const startStr = b.startDate.split('T')[0];
        return startStr > todayStr;
      });

      const activeBooking = validBookings.find(b => b.startDate.split('T')[0] <= todayStr) || validBookings[0];

      let label = `Valid till ${activeBooking.endDate ? activeBooking.endDate.split('T')[0] : ''}`;
      if (hasActive && hasFuture) {
        const futureItem = validBookings.find(b => b.startDate.split('T')[0] > todayStr);
        label = `Active + Future (Next Starts ${futureItem?.startDate?.split('T')[0] || ''})`;
      } else if (activeBooking.status === 'COMING_SOON' || activeBooking.startDate.split('T')[0] > todayStr) {
        label = `Future Booking (Starts ${activeBooking.startDate ? activeBooking.startDate.split('T')[0] : ''})`;
      }

      return {
        status: hasActive && hasFuture ? 'ACTIVE_AND_FUTURE' : (activeBooking.startDate.split('T')[0] > todayStr ? 'COMING_SOON' : 'ACTIVE'),
        label,
        isEligible: true,
        booking: activeBooking,
        badgeClass: isDark ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 font-black' : 'bg-emerald-100 text-emerald-800 border border-emerald-300 font-black'
      };
    }

    // Has booking but all expired
    const sorted = [...userBookings].sort((a, b) => new Date(b.endDate || 0).getTime() - new Date(a.endDate || 0).getTime());
    const lastB = sorted[0];
    return {
      status: 'EXPIRED',
      label: `Expired ${lastB?.endDate ? lastB.endDate.split('T')[0] : ''} (रिन्यू बाकी)`,
      isEligible: false,
      booking: lastB,
      badgeClass: isDark ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40 font-black' : 'bg-rose-100 text-rose-800 border border-rose-300 font-black'
    };
  };

  // Filter users based on search, role, and active membership
  const candidateUsers = useMemo(() => {
    const seen = new Set<string>();
    return allUsers.filter(u => {
      if (!u || u.role === Role.MASTER) return false;
      if (!u.id || seen.has(u.id)) return false;
      seen.add(u.id);
      
      const memberInfo = getUserMembershipInfo(u.id);

      // If active only filter is active, exclude expired/no-plan members for permanent assignment
      if (filterMode === 'ACTIVE_ONLY' && occupantType === 'PERMANENT' && !memberInfo.isEligible) {
        return false;
      }

      if (!searchQuery) return true;
      const q = searchQuery.toLowerCase();
      const matchName = u.name.toLowerCase().includes(q);
      const matchPhone = String(u.phone || '').includes(q);
      const matchUser = (u.username || '').toLowerCase().includes(q);
      return matchName || matchPhone || matchUser;
    });
  }, [allUsers, searchQuery, filterMode, occupantType, allBookings, isDark]);

  const selectedUser = useMemo(() => {
    return allUsers.find(u => u.id === selectedUserId) || null;
  }, [allUsers, selectedUserId]);

  const selectedUserMembership = useMemo(() => {
    if (!selectedUserId) return null;
    return getUserMembershipInfo(selectedUserId);
  }, [selectedUserId, allBookings, isDark]);

  // Last occupant detection for warning amber tooltip and banner (excludes members who already renewed)
  const lastExpiredInfo = useMemo(() => {
    if (!seat) return null;
    const todayStr = MockDb.getISTDate().split('T')[0];
    const renewalIndex = buildMemberRenewalIndex(allUsers, allBookings, [seat], todayStr);

    const seatBookings = (allBookings || []).filter(b => {
      if (b.status === 'CANCELLED' || b.status === 'REJECTED') return false;
      return b.seatId === seat.id || b.seatId === seat.seatNumber;
    });

    const expiredBks = seatBookings
      .filter(b => b.endDate && b.endDate.split('T')[0] < todayStr)
      .sort((a, b) => new Date(b.endDate!).getTime() - new Date(a.endDate!).getTime());

    const latestExpired = expiredBks[0];
    if (latestExpired && latestExpired.endDate) {
      const expDate = latestExpired.endDate.split('T')[0];
      const expUser = allUsers.find(u => u.id === latestExpired.userId);
      const alreadyRenewed = renewalIndex.isMemberRenewedOrActive({
        userId: latestExpired.userId,
        phone: expUser?.phone || (latestExpired as any).userPhone,
        expiredEndDate: expDate,
        includeTodayAsActive: true
      });
      if (!alreadyRenewed) {
        const diffDays = Math.round((new Date(expDate).getTime() - new Date(todayStr).getTime()) / (1000 * 60 * 60 * 24));
        return {
          member: expUser,
          name: expUser?.name || 'Member',
          phone: expUser?.phone,
          expiredDate: expDate,
          daysAgo: Math.abs(diffDays)
        };
      }
    }

    const hist = MockDb.getSeatHistory() || [];
    const seatHist = hist.filter(h => h && (h.seatId === seat.id || h.seatId === seat.seatNumber || h.seatNumber === seat.seatNumber))
      .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
    const latestH = seatHist[0];
    if (latestH) {
      const logDate = (latestH.endDate || latestH.timestamp || '').split('T')[0];
      const expUser = allUsers.find(u => u.id === latestH.userId);
      const alreadyRenewed = renewalIndex.isMemberRenewedOrActive({
        userId: latestH.userId,
        phone: expUser?.phone || latestH.actionBy,
        expiredEndDate: logDate,
        includeTodayAsActive: true
      });
      if (!alreadyRenewed) {
        const diffDays = Math.round((new Date(logDate).getTime() - new Date(todayStr).getTime()) / (1000 * 60 * 60 * 24));
        return {
          member: expUser,
          name: expUser?.name || latestH.userName || 'Member',
          phone: expUser?.phone || latestH.actionBy,
          expiredDate: logDate,
          daysAgo: Math.abs(diffDays)
        };
      }
    }

    return null;
  }, [seat, allBookings, allUsers]);

  if (!isOpen || !seat) return null;

  const handleExecuteAssign = async () => {
    setErrorMsg('');

    if (!selectedUserId) {
      setErrorMsg('Please select an active Permanent member to assign to this seat.');
      return;
    }

    const memInfo = getUserMembershipInfo(selectedUserId);
    if (!memInfo.isEligible) {
      setErrorMsg(`सीट आवंटित नहीं हो सकती: सदस्य "${selectedUser?.name || 'User'}" के पास सक्रिय Permanent सदस्यता नहीं है (या Temporary पास है / प्लान समाप्त है)।`);
      return;
    }

    setIsSubmitting(true);
    try {
      const managerId = currentManager?.id || 'SYSTEM';
      const managerName = currentManager?.name || 'Manager';
      const memberName = selectedUser?.name || 'Member';

      await MockDb.assignSeatDirect({
        seatId: seat.id,
        userId: selectedUserId,
        userName: memberName,
        occupantType: 'PERMANENT',
        managerId,
        managerName
      });

      if (onSuccess) {
        onSuccess(seat.seatNumber, memberName);
      }
      if (onAssignSuccess) {
        await onAssignSuccess();
      }
      onClose();
    } catch (err: any) {
      console.error('Assign seat error:', err);
      setErrorMsg(err.message || 'Failed to assign seat. Please try again.');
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
        className={`w-full max-w-lg rounded-3xl p-5 sm:p-7 shadow-2xl relative overflow-hidden flex flex-col max-h-[92vh] ${containerThemeClass}`}
      >
        {/* Top Header */}
        <div className={`flex items-start justify-between pb-4 border-b shrink-0 ${isDark ? 'border-slate-800' : 'border-slate-200'}`}>
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-emerald-600/15 border border-emerald-500/30 text-emerald-600 flex items-center justify-center font-black shadow-inner">
              <UserPlus className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className={`text-[8.5px] sm:text-[9.5px] font-black uppercase tracking-widest px-2.5 py-0.5 rounded ${
                  isDark ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30' : 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                }`}>
                  Direct Allocation (सीट आवंटन)
                </span>
              </div>
              <h3 className={`text-xl sm:text-2xl font-black leading-tight mt-0.5 ${
                isRoyal ? 'text-[#D4AF37]' : isLuxury ? 'text-amber-300' : isDark ? 'text-white' : 'text-slate-900'
              }`}>
                Assign Seat {seat.seatNumber}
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
          
          {/* Target Seat details Banner */}
          <div className={`p-3.5 rounded-2xl border flex items-center justify-between ${
            isDark ? 'bg-emerald-950/30 border-emerald-500/30 text-emerald-100' : 'bg-emerald-50 border-emerald-200 text-emerald-900'
          }`}>
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-xl bg-emerald-600 text-white shadow-sm">
                <Armchair className="w-5 h-5" />
              </div>
              <div>
                <span className={`text-[8.5px] font-black uppercase tracking-wider block ${isDark ? 'text-emerald-300' : 'text-emerald-700'}`}>
                  Target Seat (खाली सीट)
                </span>
                <p className={`font-black text-base ${isDark ? 'text-white' : 'text-slate-900'}`}>Seat {seat.seatNumber}</p>
              </div>
            </div>
            <span className={`text-[9.5px] font-black px-2.5 py-1 rounded-lg ${
              isDark ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-500/30' : 'bg-emerald-100 text-emerald-900 border border-emerald-300'
            }`}>
              Sector {seat?.cabinId} • ₹{seat.price}
            </span>
          </div>

          {/* Warning Amber: Last Occupant Banner */}
          {lastExpiredInfo && (
            <div className="p-3 rounded-2xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-between gap-2 shadow-xs">
              <div className="flex items-center gap-2 min-w-0">
                <span className="text-base shrink-0">🟡</span>
                <div className="min-w-0">
                  <span className="text-[8.5px] font-black uppercase text-amber-700 dark:text-amber-300 block tracking-wider">
                    अंतिम प्रयुक्त सदस्य (Last Occupant — Warning Amber)
                  </span>
                  <span className="font-black text-xs text-amber-950 dark:text-amber-100 truncate block">
                    {lastExpiredInfo.name} {lastExpiredInfo.phone ? `(📞 ${lastExpiredInfo.phone})` : ''}
                  </span>
                </div>
              </div>
              <span className="text-[9px] font-black font-mono px-2 py-0.5 rounded-lg bg-amber-500/25 text-amber-900 dark:text-amber-200 border border-amber-500/30 shrink-0">
                Exp: {lastExpiredInfo.expiredDate} ({lastExpiredInfo.daysAgo === 0 ? 'Today' : `${lastExpiredInfo.daysAgo}d ago`})
              </span>
            </div>
          )}

          {/* Direct Admission Button Option */}
          {onOpenAdmissionForm && (
            <div className={`p-3 rounded-2xl border flex flex-col sm:flex-row items-center justify-between gap-2.5 ${
              isRoyal
                ? 'bg-[#00173d] border-[#D4AF37]/35 text-[#FFF9E6]'
                : isLuxury
                ? 'bg-[#1c1815] border-amber-500/35 text-amber-100'
                : isDark
                ? 'bg-teal-950/40 border-teal-500/30 text-white'
                : 'bg-teal-50 border-teal-200 text-slate-900'
            }`}>
              <div className="flex items-center gap-2">
                <div className={`p-2 rounded-xl shrink-0 shadow-sm ${
                  isRoyal
                    ? 'bg-[#D4AF37]/20 text-[#D4AF37] border border-[#D4AF37]/40'
                    : isLuxury
                    ? 'bg-amber-500/20 text-amber-400 border border-amber-500/40'
                    : 'bg-teal-600 text-white'
                }`}>
                  <Sparkles className="w-4 h-4" />
                </div>
                <div>
                  <h4 className={`font-black text-[11px] ${
                    isRoyal ? 'text-[#D4AF37]' : isLuxury ? 'text-amber-400' : isDark ? 'text-white' : 'text-slate-900'
                  }`}>
                    New Student / Direct Admission? (नया एडमिशन)
                  </h4>
                  <p className={`text-[9.5px] ${
                    isRoyal ? 'text-[#FFF8E7]/80' : isLuxury ? 'text-amber-200/80' : isDark ? 'text-slate-300' : 'text-slate-600'
                  }`}>
                    यदि छात्र नया है या रिन्यू करवाना है, तो सीधा एडमिशन फॉर्म भरें।
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenAdmissionForm(seat);
                }}
                className={`w-full sm:w-auto px-3.5 py-2 rounded-xl font-black text-[9.5px] uppercase tracking-wider shadow-md flex items-center justify-center gap-1.5 shrink-0 transition-all cursor-pointer ${
                  isRoyal
                    ? 'bg-gradient-to-r from-[#D4AF37] to-[#B38F26] text-[#001438] hover:brightness-110 border border-[#D4AF37]/40'
                    : isLuxury
                    ? 'bg-gradient-to-r from-amber-500 to-amber-600 text-black hover:brightness-110 border border-amber-400/40'
                    : 'bg-gradient-to-r from-teal-600 to-emerald-600 hover:from-teal-500 hover:to-emerald-500 text-white border border-teal-400/30'
                }`}
              >
                <FileText className="w-3.5 h-3.5" />
                <span>Admission Form (एडमिशन करें)</span>
              </button>
            </div>
          )}

          {/* Permanent-Only Seat Allocation Policy Notice */}
          <div className={`p-3 rounded-2xl border flex items-center gap-2.5 ${
            isDark ? 'bg-slate-800/70 border-slate-700 text-slate-200' : 'bg-slate-100 border-slate-200 text-slate-800'
          }`}>
            <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0" />
            <div className="text-[10.5px] leading-snug">
              <span className="font-black uppercase tracking-wider text-emerald-600 dark:text-emerald-400">Permanent Members Only: </span>
              <span>भौतिक सीटें केवल Permanent सदस्यों के लिए हैं — Temporary सदस्य केवल सीट-मुक्त (Roaming) पास का उपयोग करते हैं।</span>
            </div>
          </div>

          {/* Search and Select Member */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className={`text-[9.5px] font-black uppercase tracking-wider block ${isDark ? 'text-slate-200' : 'text-slate-700'}`}>
                {occupantType === 'PERMANENT' ? 'Select Active Member (सक्रिय सदस्य चुनें)' : 'Or Link to Registered Member'}
              </span>

              {/* Filter tabs: Active only vs All */}
              {occupantType === 'PERMANENT' && (
                <div className={`flex items-center gap-1 p-0.5 rounded-lg text-[9px] font-bold border ${
                  isDark ? 'bg-slate-800 border-slate-700' : 'bg-slate-200 border-slate-300'
                }`}>
                  <button
                    type="button"
                    onClick={() => setFilterMode('ACTIVE_ONLY')}
                    className={`px-2 py-0.5 rounded transition-all cursor-pointer ${
                      filterMode === 'ACTIVE_ONLY'
                        ? 'bg-emerald-600 text-white font-black shadow-sm'
                        : isDark ? 'text-slate-300 hover:text-white' : 'text-slate-700 hover:text-slate-900'
                    }`}
                  >
                    Active Only (वैध सदस्य)
                  </button>
                  <button
                    type="button"
                    onClick={() => setFilterMode('ALL')}
                    className={`px-2 py-0.5 rounded transition-all cursor-pointer ${
                      filterMode === 'ALL'
                        ? 'bg-emerald-600 text-white font-black shadow-sm'
                        : isDark ? 'text-slate-300 hover:text-white' : 'text-slate-700 hover:text-slate-900'
                    }`}
                  >
                    All Members (सभी)
                  </button>
                </div>
              )}
            </div>

            {/* Search Input */}
            <div className="relative">
              <Search className={`absolute left-3 top-3 w-4 h-4 ${isDark ? 'text-slate-400' : 'text-slate-500'}`} />
              <input 
                type="text"
                placeholder="Search member by name, phone or username..."
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                className={`w-full pl-9 pr-3 py-2.5 rounded-xl text-xs font-bold border outline-none focus:ring-2 focus:ring-emerald-500 ${
                  isDark 
                    ? 'bg-slate-950 border-slate-700 text-white placeholder:text-slate-500' 
                    : 'bg-slate-50 border-slate-300 text-slate-900 placeholder:text-slate-400 focus:bg-white'
                }`}
              />
            </div>

            {/* Selected User Notice if Expired */}
            {selectedUser && selectedUserMembership && !selectedUserMembership.isEligible && occupantType === 'PERMANENT' && (
              <div className={`p-3 rounded-xl border flex items-start gap-2.5 ${
                isDark ? 'bg-rose-950/30 border-rose-500/40 text-rose-200' : 'bg-rose-50 border-rose-200 text-rose-900'
              }`}>
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-500" />
                <div className="text-[10px] space-y-1">
                  <p className="font-black">
                    ⚠️ सदस्यता समाप्त (Expired / Not Renewed)
                  </p>
                  <p className="opacity-90">
                    सदस्य <strong>{selectedUser.name}</strong> की सदस्यता समाप्त हो चुकी है या रिन्यू नहीं है। इन्हें सीट आवंटित नहीं की जा सकती।
                  </p>
                  {onOpenAdmissionForm && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenAdmissionForm(seat);
                      }}
                      className="mt-1 px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-black text-[9px] uppercase tracking-wider inline-flex items-center gap-1 cursor-pointer"
                    >
                      <RefreshCw className="w-3 h-3" />
                      <span>सदस्यता रिन्यू / एडमिशन करें</span>
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Member List */}
            <div className="max-h-[200px] overflow-y-auto space-y-1.5 pr-1">
              {candidateUsers.length === 0 ? (
                <div className={`py-6 text-center font-bold uppercase text-[10px] border border-dashed rounded-2xl p-4 space-y-2 ${
                  isDark ? 'border-slate-800 text-slate-400' : 'border-slate-300 text-slate-500'
                }`}>
                  <p>कोई सक्रिय सदस्य नहीं मिला।</p>
                  {filterMode === 'ACTIVE_ONLY' && (
                    <p className={`text-[9px] ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                      (केवल वे सदस्य दिख रहे हैं जिनकी सदस्यता एक्टिव है और एक्सपायर नहीं हुई है)
                    </p>
                  )}
                  {onOpenAdmissionForm && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenAdmissionForm(seat);
                      }}
                      className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-[9.5px] font-black uppercase inline-flex items-center gap-1 mt-1 cursor-pointer shadow-sm"
                    >
                      <UserPlus className="w-3.5 h-3.5" />
                      <span>नया एडमिशन फॉर्म खोलें</span>
                    </button>
                  )}
                </div>
              ) : (
                candidateUsers.map((u, idx) => {
                  const isSelected = selectedUserId === u.id;
                  const memInfo = getUserMembershipInfo(u.id);
                  const isEligible = memInfo.isEligible;

                  return (
                    <div 
                      key={`${u.id}-${idx}`}
                      onClick={() => {
                        setSelectedUserId(u.id);
                        if (!isEligible && occupantType === 'PERMANENT') {
                          setErrorMsg(`सदस्य "${u.name}" की सदस्यता समाप्त (Expired) हो चुकी है। सीट देने से पहले रिन्यू कराएं।`);
                        } else {
                          setErrorMsg('');
                        }
                      }}
                      className={`p-2.5 rounded-xl border transition-all cursor-pointer flex items-center justify-between ${
                        isSelected 
                          ? isEligible 
                            ? 'bg-emerald-600 border-emerald-600 text-white shadow-lg' 
                            : 'bg-rose-900 border-rose-500 text-white shadow-lg'
                          : isEligible
                            ? isDark 
                              ? 'bg-slate-950/60 border-slate-800 text-white hover:bg-slate-800' 
                              : 'bg-slate-50 border-slate-200 text-slate-900 hover:bg-emerald-50/60'
                            : isDark
                              ? 'bg-rose-950/20 border-rose-900/40 text-rose-300 opacity-80 hover:opacity-100'
                              : 'bg-rose-50 border-rose-200 text-rose-900 opacity-80 hover:opacity-100'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className={`w-8 h-8 rounded-lg flex items-center justify-center font-black text-xs shrink-0 ${
                          isSelected 
                            ? 'bg-white text-emerald-600' 
                            : isEligible 
                              ? isDark ? 'bg-slate-800 text-emerald-400' : 'bg-emerald-100 text-emerald-800'
                              : isDark ? 'bg-rose-900 text-rose-200' : 'bg-rose-100 text-rose-700'
                        }`}>
                          {u.name.charAt(0)}
                        </div>
                        <div className="min-w-0">
                          <h5 className={`font-black text-xs truncate leading-tight flex items-center gap-1.5 ${
                            isSelected ? 'text-white' : isDark ? 'text-white' : 'text-slate-900'
                          }`}>
                            <span>{u.name}</span>
                            {!isEligible && (
                              <span className={`text-[8px] font-black uppercase ${isSelected ? 'text-rose-200' : 'text-rose-500'}`}>
                                [Expired]
                              </span>
                            )}
                          </h5>
                          <p className={`text-[9px] font-mono ${
                            isSelected ? 'text-white/80' : isDark ? 'text-slate-400' : 'text-slate-600'
                          }`}>
                            @{u.username || 'user'} • 📞 {u.phone || 'N/A'}
                          </p>
                        </div>
                      </div>
                      <div className="text-right shrink-0 flex flex-col items-end gap-0.5">
                        <span className={`text-[8px] font-black px-2 py-0.5 rounded uppercase ${
                          isSelected ? 'bg-white/20 text-white' : memInfo.badgeClass
                        }`}>
                          {memInfo.label}
                        </span>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {errorMsg && (
            <div className={`p-3 rounded-xl border text-[10px] font-bold ${
              isDark ? 'bg-rose-950/30 border-rose-500/40 text-rose-300' : 'bg-rose-50 border-rose-200 text-rose-800'
            }`}>
              {errorMsg}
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
            onClick={handleExecuteAssign}
            disabled={isSubmitting || (occupantType === 'PERMANENT' && (!selectedUserId || (selectedUserMembership && !selectedUserMembership.isEligible)))}
            className="text-[10px] py-2.5 px-6 rounded-xl font-black uppercase bg-emerald-600 hover:bg-emerald-500 text-white shadow-lg shadow-emerald-600/30 flex items-center gap-2 disabled:opacity-50"
          >
            {isSubmitting ? (
              <span>Assigning...</span>
            ) : (
              <>
                <UserPlus className="w-3.5 h-3.5" />
                <span>Confirm Assignment (सीट आवंटित करें)</span>
              </>
            )}
          </Button>
        </div>
      </div>
    </div>
  );
};

