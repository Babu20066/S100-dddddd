import React, { useState, useMemo, useEffect } from 'react';
import {
  Armchair, Shield, CheckCircle2, AlertCircle,
  Search, Filter, ArrowRight, ArrowLeftRight,
  QrCode, Zap, Clock, Wifi, Sparkles, RefreshCw,
  Lightbulb, Wind, ChevronRight, X, Send,
  Check, Lock, ShieldCheck, UserCheck, Layers,
  LayoutGrid, Grid, AlertTriangle, List, Calendar,
  Eye, SlidersHorizontal
} from 'lucide-react';
import { User, Seat, Booking, SeatStatus, AppSettings, SeatType, SeatShiftRequest } from './types';
import { Card, Badge, AlertDialog, DialogType, formatIST, AppTheme } from './UI';
import { MockDb } from './services/mockDb';

interface StudentSeatPortalProps {
  currentUser: User;
  seats: Seat[];
  bookings: Booking[];
  theme: AppTheme;
  appSettings: AppSettings | null;
  onRefresh: () => Promise<void>;
  setActiveTab?: (tab: string) => void;
}

export const StudentSeatPortal: React.FC<StudentSeatPortalProps> = ({
  currentUser,
  seats,
  bookings,
  theme,
  appSettings,
  onRefresh,
  setActiveTab
}) => {
  const [selectedCabin, setSelectedCabin] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [typeFilter, setTypeFilter] = useState<'ALL' | 'STANDARD' | 'PREMIUM'>('ALL');
  const [showVacantOnly, setShowVacantOnly] = useState<boolean>(false);
  const [displayMode, setDisplayMode] = useState<'GRID' | 'CARDS' | 'LIST'>('GRID');
  const [selectedSeatForPreview, setSelectedSeatForPreview] = useState<Seat | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [activeSubView, setActiveSubView] = useState<'SEATS_EXPLORER' | 'MY_REQUESTS'>('SEATS_EXPLORER');

  // Shift Request Modal State
  const [isShiftModalOpen, setIsShiftModalOpen] = useState(false);
  const [targetShiftSeat, setTargetShiftSeat] = useState<Seat | null>(null);
  const [shiftReason, setShiftReason] = useState('');
  const [isSubmittingShift, setIsSubmittingShift] = useState(false);

  // Digital Seat Pass Modal State
  const [isQrModalOpen, setIsQrModalOpen] = useState(false);

  const [dialogConfig, setDialogConfig] = useState<{
    isOpen: boolean;
    type: DialogType;
    title: string;
    message: string;
    onConfirm?: () => void;
  }>({
    isOpen: false,
    type: 'INFO',
    title: '',
    message: ''
  });

  // Helper: Anonymous occupancy check (never exposes any other member identity/data)
  const isSeatUnavailableForMember = (s: Seat): boolean => {
    const hasOccupant = Boolean(s.currentUserId || s.seattemporaryuserid);
    if (hasOccupant) return true;
    if (
      s.status === SeatStatus.BOOKED ||
      s.status === SeatStatus.TEMPORARY_BOOKED ||
      s.status === SeatStatus.MAINTENANCE ||
      s.isLocked
    ) {
      return true;
    }
    return false;
  };

  // Current student's active booking validation
  const activeBooking = useMemo(() => {
    const nowIST = new Date(new Date().getTime() + 5.5 * 60 * 60 * 1000);
    return bookings
      .filter(b => b.userId === currentUser.id && b.status === 'APPROVED' && new Date(b.endDate) > nowIST)
      .sort((a, b) => new Date(b.endDate).getTime() - new Date(a.endDate).getTime())[0];
  }, [bookings, currentUser.id]);

  const isMembershipActive = Boolean(activeBooking);

  // Days remaining countdown on active plan
  const daysRemaining = useMemo(() => {
    if (!activeBooking?.endDate) return null;
    const now = new Date();
    const end = new Date(activeBooking.endDate);
    const diff = Math.ceil((end.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
    return Math.max(0, diff);
  }, [activeBooking]);

  // Current student's assigned seat
  const mySeat = useMemo(() => {
    return seats.find(s => s.currentUserId === currentUser.id || s.seattemporaryuserid === currentUser.id);
  }, [seats, currentUser.id]);

  // Student's personal shift requests only
  const [myShiftRequests, setMyShiftRequests] = useState<SeatShiftRequest[]>([]);

  const activePendingShiftRequest = useMemo(() => {
    return myShiftRequests.find(r => r && r.status === 'PENDING');
  }, [myShiftRequests]);

  const fetchMyRequests = () => {
    const allShiftReqs = MockDb.getSeatShiftRequests() || [];
    const filteredShifts = allShiftReqs
      .filter(r => r && r.userId === currentUser.id)
      .sort((a, b) => new Date(b.timestamp || 0).getTime() - new Date(a.timestamp || 0).getTime());
    setMyShiftRequests(filteredShifts);
  };

  useEffect(() => {
    fetchMyRequests();
  }, [currentUser.id, mySeat, seats]);

  // Cabins list extracted from seats
  const cabins = useMemo(() => {
    const set = new Set<string>();
    seats.forEach(s => {
      if (s.cabinId) set.add(s.cabinId);
    });
    return Array.from(set).sort();
  }, [seats]);

  // Natural sort comparator for seats
  const compareSeats = (a: Seat, b: Seat) => {
    if ((a.cabinId || '') !== (b.cabinId || '')) return (a.cabinId || '').localeCompare(b.cabinId || '');
    const numA = parseInt((a.seatNumber || '').replace(/\D/g, ''), 10) || 0;
    const numB = parseInt((b.seatNumber || '').replace(/\D/g, ''), 10) || 0;
    return numA - numB;
  };

  // Vacant / Available Seats Only (matching filters)
  const vacantSeats = useMemo(() => {
    return seats
      .filter(s => {
        if (isSeatUnavailableForMember(s)) return false;
        if (selectedCabin !== 'ALL' && s.cabinId !== selectedCabin) return false;
        if (typeFilter === 'STANDARD' && s.type !== SeatType.STANDARD) return false;
        if (typeFilter === 'PREMIUM' && s.type !== SeatType.PREMIUM && s.type !== SeatType.PRIVATE_CABIN) return false;

        if (searchQuery.trim()) {
          const q = searchQuery.toLowerCase().trim();
          const seatNo = (s.seatNumber || '').toLowerCase();
          const cabin = (s.cabinId || '').toLowerCase();
          if (!seatNo.includes(q) && !cabin.includes(q)) return false;
        }
        return true;
      })
      .sort(compareSeats);
  }, [seats, selectedCabin, typeFilter, searchQuery]);

  // Filtered seats for Grid & List Views
  const explorerSeats = useMemo(() => {
    return seats
      .filter(s => {
        if (showVacantOnly && isSeatUnavailableForMember(s) && s.id !== mySeat?.id) return false;
        if (selectedCabin !== 'ALL' && s.cabinId !== selectedCabin) return false;
        if (typeFilter === 'STANDARD' && s.type !== SeatType.STANDARD) return false;
        if (typeFilter === 'PREMIUM' && s.type !== SeatType.PREMIUM && s.type !== SeatType.PRIVATE_CABIN) return false;

        if (searchQuery.trim()) {
          const q = searchQuery.toLowerCase().trim();
          const seatNo = (s.seatNumber || '').toLowerCase();
          const cabin = (s.cabinId || '').toLowerCase();
          if (!seatNo.includes(q) && !cabin.includes(q)) return false;
        }
        return true;
      })
      .sort(compareSeats);
  }, [seats, selectedCabin, typeFilter, searchQuery, showVacantOnly, mySeat]);

  // Grouped by Cabin for Floor Grid
  const seatsByCabin = useMemo(() => {
    const grouped: Record<string, Seat[]> = {};
    cabins.forEach(c => {
      if (selectedCabin === 'ALL' || selectedCabin === c) {
        grouped[c] = explorerSeats.filter(s => s.cabinId === c);
      }
    });
    return grouped;
  }, [explorerSeats, cabins, selectedCabin]);

  // Per-cabin occupancy & vacancy telemetry (strictly anonymous counts)
  const cabinStats = useMemo(() => {
    return cabins.map(c => {
      const cSeats = seats.filter(s => s.cabinId === c);
      const total = cSeats.length;
      const vacant = cSeats.filter(s => !isSeatUnavailableForMember(s)).length;
      const occupied = total - vacant;
      const vacantPct = total > 0 ? Math.round((vacant / total) * 100) : 0;
      return { cabinId: c, total, vacant, occupied, vacantPct };
    });
  }, [seats, cabins]);

  const cabinVacancyCounts = useMemo(() => {
    const map: Record<string, number> = {};
    cabinStats.forEach(cs => {
      map[cs.cabinId] = cs.vacant;
    });
    return map;
  }, [cabinStats]);

  const totalSeatsCount = seats.length;
  const totalVacantCount = useMemo(() => seats.filter(s => !isSeatUnavailableForMember(s)).length, [seats]);
  const totalOccupiedCount = Math.max(0, totalSeatsCount - totalVacantCount);
  const vacantPercentage = totalSeatsCount > 0 ? Math.round((totalVacantCount / totalSeatsCount) * 100) : 0;

  // Quick Recommended Vacant Picks (up to 4)
  const recommendedVacantSeats = useMemo(() => {
    return seats
      .filter(s => !isSeatUnavailableForMember(s))
      .sort(compareSeats)
      .slice(0, 4);
  }, [seats]);

  const handleManualRefresh = async () => {
    setIsRefreshing(true);
    try {
      await onRefresh();
      fetchMyRequests();
    } finally {
      setTimeout(() => setIsRefreshing(false), 400);
    }
  };

  // Safe Request Seat Handler (Enforces Active Membership & Single Request Rule)
  const handleOpenShiftModal = (seat?: Seat) => {
    if (!isMembershipActive) {
      setDialogConfig({
        isOpen: true,
        type: 'ERROR',
        title: 'Active Membership Required (सक्रिय सदस्यता आवश्यक)',
        message: 'Seat request या shift request केवल सक्रिय (Active) सदस्यता वाले सदस्यों के लिए उपलब्ध है। आपकी सदस्यता समाप्त हो चुकी है या अभी सक्रिय नहीं है।\n\nकृपया सीट अनुरोध करने के लिए अपनी सदस्यता का नवीनीकरण (Extend) करें।',
        onConfirm: () => {
          if (setActiveTab) setActiveTab('MEMBERSHIP_EXTENSION');
        }
      });
      return;
    }

    if (activePendingShiftRequest) {
      setDialogConfig({
        isOpen: true,
        type: 'INFO',
        title: '1 Active Request Pending (एकल अनुरोध सीमा)',
        message: `आपकी सीट #${activePendingShiftRequest.targetSeatNumber} (${activePendingShiftRequest.targetCabinId}) के लिए एक सीट बदलने की दरख्वास्त (Seat Shift Request) पहले से ही प्रबंधन के पास विचाराधीन (PENDING) है।\n\nयदि आप कोई अन्य सीट चुनना चाहते हैं, तो पहले "My Shift Requests" में जाकर वर्तमान अनुरोध को Cancel करें।`,
        onConfirm: () => {
          setActiveSubView('MY_REQUESTS');
        }
      });
      return;
    }

    setTargetShiftSeat(seat || null);
    setShiftReason('');
    setIsShiftModalOpen(true);
  };

  const handleCancelShiftRequest = async (requestId: string) => {
    try {
      await MockDb.cancelSeatShiftRequest(requestId, currentUser.id);
      await onRefresh();
      fetchMyRequests();
      setDialogConfig({
        isOpen: true,
        type: 'SUCCESS',
        title: 'Request Cancelled (अनुरोध वापस लिया गया)',
        message: 'आपका सीट स्थानांतरण अनुरोध सफलतापूर्वक रद्द कर दिया गया है। अब आप किसी भी खाली सीट के लिए नया अनुरोध भेज सकते हैं।'
      });
    } catch (err: any) {
      setDialogConfig({
        isOpen: true,
        type: 'ERROR',
        title: 'Cancellation Failed',
        message: err?.message || 'Failed to cancel request.'
      });
    }
  };

  const handleConfirmShiftRequest = async () => {
    if (!isMembershipActive) {
      setDialogConfig({
        isOpen: true,
        type: 'ERROR',
        title: 'Access Denied',
        message: 'Only members with an active membership plan can request seat reallocation.'
      });
      return;
    }

    if (activePendingShiftRequest) {
      setDialogConfig({
        isOpen: true,
        type: 'INFO',
        title: 'Active Request Pending',
        message: `आपकी सीट #${activePendingShiftRequest.targetSeatNumber} के लिए एक दरख्वास्त पहले से समीक्षाधीन है। कृपया इसके निर्णय का इंतजार करें या पहले इसे रद्द करें।`
      });
      return;
    }

    if (!targetShiftSeat) {
      setDialogConfig({
        isOpen: true,
        type: 'ERROR',
        title: 'Seat Selection Required',
        message: 'Please select an available vacant seat you wish to shift to.'
      });
      return;
    }

    setIsSubmittingShift(true);
    try {
      await MockDb.createSeatShiftRequest({
        userId: currentUser.id,
        targetSeatId: targetShiftSeat.id,
        reason: shiftReason.trim() || 'Member requested shift to vacant seat'
      });

      await onRefresh();
      fetchMyRequests();
      setIsShiftModalOpen(false);

      setDialogConfig({
        isOpen: true,
        type: 'SUCCESS',
        title: 'Seat Shift Request Submitted (अनुरोध भेजा गया)',
        message: `सीट #${targetShiftSeat.seatNumber} (${targetShiftSeat.cabinId}) के लिए आपका स्थानांतरण अनुरोध (Seat Shift Request) प्रबंधन को भेज दिया गया है।\n\nप्रबंधक द्वारा स्वीकृति मिलते ही आपकी सीट स्थानांतरित हो जाएगी।`
      });
    } catch (err: any) {
      setDialogConfig({
        isOpen: true,
        type: 'ERROR',
        title: 'Submission Failed',
        message: err?.message || 'Could not process your seat shift request. Please try again.'
      });
    } finally {
      setIsSubmittingShift(false);
    }
  };

  // Helper: Render Rich Seat Card (Strict Anonymous Occupancy Privacy — zero personal details shown for other seats)
  const renderSeatCard = (seat: Seat, isHighlighted: boolean = false) => {
    const isMine = mySeat?.id === seat.id;
    const isOccupied = !isMine && isSeatUnavailableForMember(seat);
    const isPremium = seat.type === SeatType.PREMIUM || seat.type === SeatType.PRIVATE_CABIN;
    const seatPrice = seat.price || (isPremium ? (appSettings?.permanentpricep || 1200) : (appSettings?.temporarypricet || 800));
    const isTargetOfPending = Boolean(
      activePendingShiftRequest &&
      (seat.id === activePendingShiftRequest.targetSeatId || seat.seatNumber === activePendingShiftRequest.targetSeatNumber)
    );

    return (
      <Card
        key={seat.id}
        theme={theme}
        className={`p-4 rounded-2xl bg-white dark:bg-neutral-900 border transition-all duration-300 flex flex-col justify-between group relative overflow-hidden ${
          isHighlighted ? 'ring-2 ring-brand-500 shadow-xl' : 'shadow-sm'
        } ${
          isMine
            ? 'border-amber-500/50 bg-amber-50/20 dark:bg-amber-950/10'
            : isTargetOfPending
            ? 'border-amber-500/60 bg-amber-50/30 dark:bg-amber-950/20 ring-2 ring-amber-500/30 shadow-md'
            : isOccupied
            ? 'border-slate-200 dark:border-white/5 opacity-85'
            : 'border-slate-200 dark:border-white/10 hover:border-emerald-500/50 hover:shadow-lg'
        }`}
      >
        {isMine && (
          <div className="absolute top-0 right-0 px-2.5 py-0.5 bg-amber-500 text-slate-950 font-black text-[8px] uppercase tracking-wider rounded-bl-lg">
            My Seat
          </div>
        )}
        {isTargetOfPending && !isMine && (
          <div className="absolute top-0 right-0 px-2.5 py-0.5 bg-amber-500 text-slate-950 font-black text-[8px] uppercase tracking-wider rounded-bl-lg animate-pulse">
            Requested
          </div>
        )}

        <div>
          {/* Top Seat Header */}
          <div className="flex items-center justify-between pb-2.5 border-b border-slate-100 dark:border-white/5">
            <div className="flex items-center gap-2">
              <div className={`w-8 h-8 rounded-xl flex items-center justify-center font-black ${
                isMine
                  ? 'bg-amber-500/20 text-amber-600 dark:text-amber-400'
                  : isTargetOfPending
                  ? 'bg-amber-500 text-white animate-pulse'
                  : isOccupied
                  ? 'bg-slate-200 dark:bg-white/10 text-slate-500 dark:text-slate-400'
                  : 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
              }`}>
                <Armchair className="w-4 h-4" />
              </div>
              <div>
                <p className="text-[8px] font-black uppercase text-slate-400 tracking-wider leading-none">
                  {seat.cabinId}
                </p>
                <h4 className="text-base font-black text-slate-900 dark:text-white tracking-tight leading-tight mt-0.5 tabular-nums">
                  Seat {seat.seatNumber}
                </h4>
              </div>
            </div>

            {isMine ? (
              <span className="px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950/50 border border-amber-500/30 text-amber-700 dark:text-amber-400 text-[8.5px] font-black uppercase tracking-wider">
                Assigned to You
              </span>
            ) : isTargetOfPending ? (
              <span className="px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950/50 border border-amber-500/50 text-amber-800 dark:text-amber-300 text-[8.5px] font-black uppercase tracking-wider flex items-center gap-1">
                <Clock className="w-2.5 h-2.5" />
                Pending
              </span>
            ) : isOccupied ? (
              <span className="px-2 py-0.5 rounded-full bg-slate-100 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-slate-500 dark:text-gray-400 text-[8.5px] font-black uppercase tracking-wider flex items-center gap-1">
                <Lock className="w-2.5 h-2.5" />
                Occupied
              </span>
            ) : (
              <span className="px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 text-[8.5px] font-black uppercase tracking-wider flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                Available
              </span>
            )}
          </div>

          {/* Workstation Type & Monthly Tier */}
          <div className="py-3 space-y-2">
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-slate-500 dark:text-gray-400 font-medium">Workstation Type:</span>
              <span className={`font-bold ${isPremium ? 'text-indigo-600 dark:text-indigo-400' : 'text-slate-700 dark:text-gray-300'}`}>
                {seat.type || 'Standard'}
              </span>
            </div>

            <div className="flex items-center justify-between text-[11px]">
              <span className="text-slate-500 dark:text-gray-400 font-medium">Monthly Tier:</span>
              <span className="font-black text-slate-900 dark:text-white tabular-nums">
                ₹{seatPrice} <span className="text-[9px] font-normal text-slate-400">/mo</span>
              </span>
            </div>

            <div className="flex flex-wrap gap-1.5 pt-1">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 dark:bg-white/5 text-[9px] font-semibold text-slate-600 dark:text-gray-300">
                <Zap className="w-2.5 h-2.5 text-amber-500" /> Power
              </span>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 dark:bg-white/5 text-[9px] font-semibold text-slate-600 dark:text-gray-300">
                <Lightbulb className="w-2.5 h-2.5 text-yellow-500" /> Lamp
              </span>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 dark:bg-white/5 text-[9px] font-semibold text-slate-600 dark:text-gray-300">
                <Wifi className="w-2.5 h-2.5 text-emerald-500" /> WiFi
              </span>
            </div>
          </div>
        </div>

        {/* Privacy-safe Action Footer */}
        <div className="pt-2 border-t border-slate-100 dark:border-white/5">
          {isMine ? (
            <button
              type="button"
              onClick={() => setIsQrModalOpen(true)}
              className="w-full py-2.5 px-3 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 text-amber-700 dark:text-amber-300 text-xs font-black uppercase tracking-wider flex items-center justify-center gap-1.5 transition-all cursor-pointer"
            >
              <QrCode className="w-3.5 h-3.5" />
              <span>View Digital Seat Pass</span>
            </button>
          ) : isTargetOfPending ? (
            <button
              type="button"
              onClick={() => setActiveSubView('MY_REQUESTS')}
              className="w-full py-2.5 px-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-black uppercase tracking-wider flex items-center justify-center gap-1.5 transition-all shadow-md cursor-pointer animate-pulse"
            >
              <Clock className="w-3.5 h-3.5" />
              <span>Pending Review (View Status)</span>
            </button>
          ) : isOccupied ? (
            <div className="w-full py-2 px-3 rounded-xl bg-slate-100 dark:bg-white/5 text-slate-400 text-center text-[10px] font-bold uppercase tracking-wider cursor-not-allowed flex items-center justify-center gap-1.5">
              <Shield className="w-3 h-3 opacity-70" />
              <span>Occupied · Private</span>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => handleOpenShiftModal(seat)}
              className={`w-full py-2.5 px-3 rounded-xl text-xs font-black uppercase tracking-wider flex items-center justify-center gap-1.5 transition-all shadow-md cursor-pointer ${
                isMembershipActive
                  ? activePendingShiftRequest
                    ? 'bg-slate-100 hover:bg-slate-200 dark:bg-white/10 dark:hover:bg-white/15 text-slate-700 dark:text-gray-300 border border-slate-300 dark:border-white/10'
                    : 'bg-emerald-600 hover:bg-emerald-500 active:scale-95 text-white group-hover:bg-emerald-500'
                  : 'bg-slate-200 dark:bg-white/10 text-slate-600 dark:text-gray-300 hover:bg-slate-300'
              }`}
            >
              {isMembershipActive ? (
                activePendingShiftRequest ? (
                  <>
                    <AlertCircle className="w-3.5 h-3.5 text-amber-500" />
                    <span>1 Request Pending</span>
                  </>
                ) : (
                  <>
                    <span>Request This Seat</span>
                    <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
                  </>
                )
              ) : (
                <>
                  <Lock className="w-3.5 h-3.5 text-amber-500" />
                  <span>Active Plan Required</span>
                </>
              )}
            </button>
          )}
        </div>
      </Card>
    );
  };

  return (
    <div className="space-y-4 animate-in fade-in duration-400 pb-12 max-w-7xl mx-auto">
      <AlertDialog
        config={dialogConfig}
        onClose={() => setDialogConfig({ ...dialogConfig, isOpen: false })}
        theme={theme}
      />

      {/* 🧭 TOP HERO BANNER WITH PRIVACY SHIELD & LIVE SEAT ANALYTICS */}
      <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 text-white shadow-xl border border-indigo-500/25 relative overflow-hidden">
        <div className="absolute top-0 right-0 p-6 opacity-10 pointer-events-none">
          <Armchair className="w-48 h-48 text-indigo-400" />
        </div>
        <div className="absolute -left-10 -bottom-10 w-40 h-40 bg-brand-500/20 rounded-full blur-3xl pointer-events-none" />

        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              {isMembershipActive ? (
                <span className="px-2.5 py-1 rounded-lg bg-emerald-500/20 border border-emerald-500/30 text-emerald-300 text-[9px] font-black uppercase tracking-wider flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping" />
                  Active Membership Verified
                </span>
              ) : (
                <span className="px-2.5 py-1 rounded-lg bg-amber-500/20 border border-amber-500/30 text-amber-300 text-[9px] font-black uppercase tracking-wider flex items-center gap-1.5">
                  <AlertTriangle className="w-3 h-3 text-amber-400" />
                  Membership Inactive / Expired
                </span>
              )}

              <span className="px-2.5 py-1 rounded-lg bg-indigo-500/20 border border-indigo-500/30 text-indigo-200 text-[9px] font-black uppercase tracking-wider flex items-center gap-1.5">
                <ShieldCheck className="w-3 h-3 text-indigo-300" />
                Privacy Protected · Zero Personal Info
              </span>
            </div>

            <h1 className="text-xl sm:text-2xl lg:text-3xl font-black uppercase tracking-tight text-white flex items-center gap-2.5">
              <span>My Seat & Vacant Seats</span>
            </h1>
            <p className="text-xs font-semibold text-indigo-200/75 max-w-2xl">
              Live anonymous cabin vacancy explorer — check open seats across every cabin sector, inspect facilities & fees, and request a seat shift in one click.
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleManualRefresh}
              disabled={isRefreshing}
              className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 active:scale-95 border border-white/10 text-xs font-bold text-white flex items-center gap-2 transition-all cursor-pointer shadow-sm whitespace-nowrap shrink-0"
              title="Refresh Live Seat Availability"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin text-brand-400' : ''}`} />
              <span>{isRefreshing ? 'Syncing...' : 'Refresh'}</span>
            </button>
            {setActiveTab && (
              <button
                type="button"
                onClick={() => setActiveTab('DASHBOARD')}
                className="px-3.5 py-2 rounded-xl bg-brand-600 hover:bg-brand-500 active:scale-95 text-xs font-bold text-white flex items-center gap-1.5 transition-all shadow-md cursor-pointer whitespace-nowrap shrink-0"
              >
                <span>Dashboard</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Live Analytics Ribbon + Occupancy Progress Bar */}
        <div className="mt-4 pt-3.5 border-t border-white/10 space-y-3 relative z-10">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="p-2.5 rounded-xl bg-white/5 border border-white/10 flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-emerald-500/20 text-emerald-400 flex items-center justify-center shrink-0">
                <Armchair className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="text-[8px] font-black uppercase text-indigo-200/60 tracking-wider">Vacant Seats</p>
                <p className="text-sm font-black text-emerald-400 tabular-nums truncate">{totalVacantCount} Available</p>
              </div>
            </div>

            <div className="p-2.5 rounded-xl bg-white/5 border border-white/10 flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-indigo-500/20 text-indigo-300 flex items-center justify-center shrink-0">
                <Layers className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="text-[8px] font-black uppercase text-indigo-200/60 tracking-wider">Occupied</p>
                <p className="text-sm font-black text-white tabular-nums truncate">{totalOccupiedCount} / {totalSeatsCount}</p>
              </div>
            </div>

            <div className="p-2.5 rounded-xl bg-white/5 border border-white/10 flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-amber-500/20 text-amber-400 flex items-center justify-center shrink-0">
                <UserCheck className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="text-[8px] font-black uppercase text-indigo-200/60 tracking-wider">Your Seat</p>
                <p className="text-sm font-black text-amber-300 tabular-nums truncate">
                  {mySeat ? `Seat ${mySeat.seatNumber}` : 'Unassigned'}
                </p>
              </div>
            </div>

            <div className="p-2.5 rounded-xl bg-white/5 border border-white/10 flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-cyan-500/20 text-cyan-300 flex items-center justify-center shrink-0">
                <ArrowLeftRight className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="text-[8px] font-black uppercase text-indigo-200/60 tracking-wider">Shift Requests</p>
                <p className="text-sm font-black text-cyan-300 tabular-nums truncate">
                  {activePendingShiftRequest ? '1 Pending' : `${myShiftRequests.length} Total`}
                </p>
              </div>
            </div>
          </div>

          {/* Vacancy Meter Bar */}
          <div className="p-2.5 rounded-xl bg-black/25 border border-white/10 space-y-1.5">
            <div className="flex items-center justify-between text-[10px] font-bold">
              <span className="text-indigo-200/80 uppercase tracking-wider">Live Library Availability Meter</span>
              <span className="text-emerald-300 font-black tabular-nums">{vacantPercentage}% Open ({totalVacantCount} / {totalSeatsCount})</span>
            </div>
            <div className="w-full h-2 rounded-full bg-white/10 overflow-hidden flex">
              <div
                className="h-full bg-gradient-to-r from-emerald-400 to-teal-400 transition-all duration-500"
                style={{ width: `${vacantPercentage}%` }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* 📊 CABIN VACANCY BREAKDOWN STRIP (CLICK TO FILTER) */}
      {cabinStats.length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-2.5">
          {cabinStats.map(cs => {
            const isActive = selectedCabin === cs.cabinId;
            return (
              <button
                key={cs.cabinId}
                type="button"
                onClick={() => {
                  setSelectedCabin(isActive ? 'ALL' : cs.cabinId);
                  setActiveSubView('SEATS_EXPLORER');
                }}
                className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                  isActive
                    ? 'bg-brand-600 text-white border-brand-500 shadow-lg ring-2 ring-brand-400/40'
                    : 'bg-white dark:bg-neutral-900 border-slate-200 dark:border-white/10 hover:border-brand-500/40'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className={`text-xs font-black uppercase tracking-tight ${isActive ? 'text-white' : 'text-slate-900 dark:text-white'}`}>
                    {cs.cabinId}
                  </span>
                  <span className={`text-[10px] font-black px-1.5 py-0.5 rounded-md tabular-nums ${
                    isActive
                      ? 'bg-white/20 text-white'
                      : cs.vacant > 0
                      ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                      : 'bg-slate-200 dark:bg-white/10 text-slate-500'
                  }`}>
                    {cs.vacant} Empty
                  </span>
                </div>
                <div className="mt-2 w-full h-1.5 rounded-full bg-black/10 dark:bg-white/10 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${isActive ? 'bg-white' : 'bg-emerald-500'}`}
                    style={{ width: `${cs.vacantPct}%` }}
                  />
                </div>
                <p className={`text-[9.5px] font-semibold mt-1 tabular-nums ${isActive ? 'text-white/80' : 'text-slate-500 dark:text-gray-400'}`}>
                  {cs.vacant} free of {cs.total} seats
                </p>
              </button>
            );
          })}
        </div>
      )}

      {/* ⚠️ MEMBERSHIP INACTIVE NOTIFICATION BANNER */}
      {!isMembershipActive && (
        <div className="p-4 rounded-2xl bg-gradient-to-r from-amber-500/10 via-rose-500/10 to-amber-500/10 border border-amber-500/30 flex flex-col sm:flex-row items-center justify-between gap-3 text-center sm:text-left">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500/20 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div>
              <h4 className="text-sm font-black uppercase text-slate-900 dark:text-white">
                Active Membership Required (सक्रिय सदस्यता आवश्यक है)
              </h4>
              <p className="text-xs text-slate-600 dark:text-gray-300 mt-0.5">
                सीट अनुरोध या शिफ्ट करने के लिए सक्रिय सदस्यता आवश्यक है। कृपया अपनी सदस्यता का नवीनीकरण (Extend) करें।
              </p>
            </div>
          </div>
          {setActiveTab && (
            <button
              type="button"
              onClick={() => setActiveTab('MEMBERSHIP_EXTENSION')}
              className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 active:scale-95 text-white text-xs font-black uppercase tracking-wider flex items-center gap-1.5 shrink-0 shadow-md cursor-pointer transition-all"
            >
              <Zap className="w-3.5 h-3.5" />
              <span>Extend Membership</span>
            </button>
          )}
        </div>
      )}

      {/* 📌 ACTIVE PENDING SEAT SHIFT REQUEST BANNER (SINGLE REQUEST RULE) */}
      {activePendingShiftRequest && (
        <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-r from-amber-500/15 via-indigo-500/10 to-amber-500/15 border-2 border-amber-500/40 shadow-lg space-y-3">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex items-start gap-3.5">
              <div className="w-10 h-10 rounded-xl bg-amber-500/20 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0 mt-0.5 animate-pulse">
                <ArrowLeftRight className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="px-2 py-0.5 rounded-full bg-amber-500 text-slate-950 font-black text-[9px] uppercase tracking-wider">
                    Active Request Pending (एकल अनुरोध विचाराधीन)
                  </span>
                  <span className="text-xs font-bold text-slate-500 dark:text-slate-400">
                    Requested on {formatIST(activePendingShiftRequest.timestamp)}
                  </span>
                </div>
                <h3 className="text-sm sm:text-base font-black text-slate-900 dark:text-white">
                  Seat Shift: {activePendingShiftRequest.currentSeatNumber ? `Seat #${activePendingShiftRequest.currentSeatNumber}` : 'Unassigned'} ➔ <span className="text-amber-600 dark:text-amber-400">Seat #{activePendingShiftRequest.targetSeatNumber} ({activePendingShiftRequest.targetCabinId})</span>
                </h3>
                <p className="text-xs text-slate-600 dark:text-gray-300">
                  यह अनुरोध प्रबंधन के पास विचाराधीन (PENDING) है। इसके निर्णय तक दूसरा अनुरोध नहीं भेजा जा सकता।
                </p>
                {activePendingShiftRequest.reason && (
                  <p className="text-[11px] text-slate-500 dark:text-gray-400 italic">
                    कारण: "{activePendingShiftRequest.reason}"
                  </p>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0 self-end md:self-center">
              <button
                type="button"
                onClick={() => setActiveSubView('MY_REQUESTS')}
                className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-white/10 dark:hover:bg-white/15 text-slate-800 dark:text-gray-200 text-xs font-bold uppercase tracking-wider transition-all cursor-pointer"
              >
                Track Status
              </button>
              <button
                type="button"
                onClick={() => {
                  setDialogConfig({
                    isOpen: true,
                    type: 'CONFIRM',
                    title: 'Cancel Seat Shift Request (अनुरोध रद्द करें)?',
                    message: `क्या आप वाकई सीट #${activePendingShiftRequest.targetSeatNumber} के लिए अपना स्थानांतरण अनुरोध वापस लेना चाहते हैं?\n\nरद्द करने के बाद आप किसी अन्य खाली सीट के लिए नया अनुरोध भेज सकेंगे।`,
                    onConfirm: () => handleCancelShiftRequest(activePendingShiftRequest.id)
                  });
                }}
                className="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-black uppercase tracking-wider flex items-center gap-1.5 shadow-sm transition-all cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                <span>Cancel Request</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 🪑 SECTION 1: MY ASSIGNED SEAT WORKSTATION CARD */}
      <div className="space-y-2">
        <div className="flex items-center justify-between px-1">
          <div className="flex items-center gap-2">
            <div className="p-1.5 rounded-lg bg-brand-500/10 text-brand-600 dark:text-brand-400">
              <Armchair className="w-4 h-4" />
            </div>
            <h2 className="text-base sm:text-lg font-black uppercase tracking-tight text-slate-900 dark:text-white">
              My Assigned Seat (मेरी सीट)
            </h2>
          </div>
          {mySeat && (
            <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/30 px-2.5 py-0.5 rounded-full border border-emerald-500/20 flex items-center gap-1">
              <CheckCircle2 className="w-3 h-3" /> Active Linkage
            </span>
          )}
        </div>

        {mySeat ? (
          <Card theme={theme} className="p-4 sm:p-5 rounded-2xl border-l-4 border-l-brand-600 shadow-md bg-white dark:bg-neutral-900 relative overflow-hidden">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
              {/* Left Seat Number Callout */}
              <div className="lg:col-span-4 flex flex-col items-center sm:items-start text-center sm:text-left space-y-2 border-b lg:border-b-0 lg:border-r border-slate-100 dark:border-white/5 pb-4 lg:pb-0 lg:pr-6">
                <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-brand-50 dark:bg-brand-950/40 border border-brand-500/20 text-brand-600 dark:text-brand-400 text-[8.5px] font-black uppercase tracking-wider">
                  <Sparkles className="w-2.5 h-2.5" /> Authenticated Workstation
                </div>
                <div className="flex items-baseline gap-2">
                  <h3 className="text-4xl sm:text-5xl font-black text-brand-600 dark:text-brand-400 tracking-tighter leading-none tabular-nums">
                    {mySeat.seatNumber}
                  </h3>
                  <span className="text-sm font-bold opacity-65 uppercase text-slate-600 dark:text-gray-300">
                    ({mySeat.cabinId})
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <Badge status={activeBooking?.memberstypetp === 'TEMPORARY' ? 'TEMPORARY' : 'PERMANENT'} />
                  <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-white/5 text-[9.5px] font-bold text-slate-700 dark:text-gray-300">
                    {mySeat.type || 'Standard'} Desk
                  </span>
                  {daysRemaining !== null && (
                    <span className={`px-2 py-0.5 rounded-md text-[9.5px] font-black tabular-nums ${
                      daysRemaining <= 3
                        ? 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                        : 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                    }`}>
                      {daysRemaining} Days Left
                    </span>
                  )}
                </div>
              </div>

              {/* Middle Validity & Workstation Facilities */}
              <div className="lg:col-span-5 space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-black/20 border border-slate-100 dark:border-white/5">
                    <p className="text-[8.5px] font-black uppercase opacity-55 text-slate-500 dark:text-gray-400">Validity Status</p>
                    <p className={`text-xs sm:text-sm font-black mt-0.5 ${isMembershipActive ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
                      {activeBooking ? `Until ${formatIST(activeBooking.endDate, { dateOnly: true })}` : 'Expired / Inactive'}
                    </p>
                  </div>
                  <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-black/20 border border-slate-100 dark:border-white/5">
                    <p className="text-[8.5px] font-black uppercase opacity-55 text-slate-500 dark:text-gray-400">Receipt / ID Ref</p>
                    <p className="text-xs sm:text-sm font-black text-indigo-600 dark:text-indigo-400 mt-0.5 tabular-nums truncate">
                      #{activeBooking?.receiptNo || currentUser.username}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3 pt-1 text-[11px] font-semibold text-slate-600 dark:text-gray-300">
                  <div className="flex items-center gap-1.5">
                    <Zap className="w-3.5 h-3.5 text-amber-500" />
                    <span>Dedicated Power</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Lightbulb className="w-3.5 h-3.5 text-yellow-500" />
                    <span>Study Lamp</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Wind className="w-3.5 h-3.5 text-blue-500" />
                    <span>Air Flow</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Wifi className="w-3.5 h-3.5 text-emerald-500" />
                    <span>5G WiFi Zone</span>
                  </div>
                </div>
              </div>

              {/* Right Quick Member Actions (No Repair Buttons) */}
              <div className="lg:col-span-3 flex flex-col gap-2">
                <button
                  type="button"
                  onClick={() => setIsQrModalOpen(true)}
                  className="w-full py-2.5 px-3 rounded-xl bg-brand-600 hover:bg-brand-500 active:scale-95 text-white text-xs font-black uppercase tracking-wider flex items-center justify-center gap-1.5 transition-all shadow-md cursor-pointer"
                >
                  <QrCode className="w-3.5 h-3.5" />
                  <span>Digital Seat Pass</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleOpenShiftModal(undefined)}
                  className={`w-full py-2.5 px-3 rounded-xl text-xs font-black uppercase tracking-wider flex items-center justify-center gap-2 transition-all cursor-pointer border ${
                    isMembershipActive
                      ? 'bg-indigo-500/10 hover:bg-indigo-500/20 border-indigo-500/25 text-indigo-600 dark:text-indigo-400 active:scale-95'
                      : 'bg-slate-100 dark:bg-white/5 border-slate-200 dark:border-white/10 text-slate-400'
                  }`}
                >
                  <ArrowLeftRight className="w-3.5 h-3.5" />
                  <span>Request Seat Shift</span>
                </button>
              </div>
            </div>
          </Card>
        ) : (
          <Card theme={theme} className="p-5 rounded-2xl border-dashed border-2 border-amber-500/30 bg-amber-500/5 shadow-sm">
            <div className="flex flex-col sm:flex-row items-center justify-between gap-4 text-center sm:text-left">
              <div className="flex items-center gap-3.5">
                <div className="w-12 h-12 rounded-2xl bg-amber-500/20 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                  <Armchair className="w-6 h-6" />
                </div>
                <div>
                  <h4 className="text-base font-black text-slate-900 dark:text-white uppercase">
                    No Seat Currently Assigned
                  </h4>
                  <p className="text-xs text-slate-600 dark:text-gray-400 mt-0.5">
                    Pick any green vacant seat below and click <strong>"Request This Seat"</strong> to request allocation.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  const element = document.getElementById('seat-explorer-section');
                  if (element) element.scrollIntoView({ behavior: 'smooth' });
                }}
                className="px-4 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-500 active:scale-95 text-white font-bold text-xs uppercase tracking-wider flex items-center gap-2 shrink-0 shadow-md cursor-pointer transition-all"
              >
                <span>Browse Vacant Seats</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </Card>
        )}
      </div>

      {/* ⚡ RECOMMENDED VACANT SEATS QUICK STRIP */}
      {recommendedVacantSeats.length > 0 && (
        <div className="p-3.5 rounded-2xl bg-emerald-500/5 dark:bg-emerald-950/15 border border-emerald-500/20 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-black uppercase tracking-wider text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5" /> Quick Available Picks (तुरंत खाली सीटें)
            </span>
            <button
              type="button"
              onClick={() => {
                setActiveSubView('SEATS_EXPLORER');
                setShowVacantOnly(true);
                const el = document.getElementById('seat-explorer-section');
                if (el) el.scrollIntoView({ behavior: 'smooth' });
              }}
              className="text-[10px] font-black uppercase text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
            >
              View All {totalVacantCount} Vacant →
            </button>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {recommendedVacantSeats.map(seat => {
              const isPremium = seat.type === SeatType.PREMIUM || seat.type === SeatType.PRIVATE_CABIN;
              return (
                <button
                  key={seat.id}
                  type="button"
                  onClick={() => {
                    setSelectedSeatForPreview(seat);
                    setActiveSubView('SEATS_EXPLORER');
                    const el = document.getElementById('seat-explorer-section');
                    if (el) el.scrollIntoView({ behavior: 'smooth' });
                  }}
                  className="p-2.5 rounded-xl bg-white dark:bg-neutral-900 border border-emerald-500/25 hover:border-emerald-500 hover:shadow-md transition-all text-left flex items-center justify-between gap-2 cursor-pointer"
                >
                  <div>
                    <p className="text-xs font-black text-slate-900 dark:text-white tabular-nums">Seat {seat.seatNumber}</p>
                    <p className="text-[10px] font-bold text-slate-500 dark:text-gray-400">
                      {seat.cabinId} · {isPremium ? 'Premium' : 'Standard'}
                    </p>
                  </div>
                  <span className="px-2 py-1 rounded-lg bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 text-[9px] font-black uppercase">
                    Open
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* 🔍 SECTION 2: ADVANCED SEAT EXPLORER & MY SHIFT REQUESTS */}
      <div id="seat-explorer-section" className="space-y-3 pt-1">
        {/* Sub-view switcher & Display Mode Bar */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 p-1 bg-slate-100 dark:bg-neutral-900 rounded-xl border border-slate-200 dark:border-white/10 w-fit overflow-x-auto max-w-full">
            <button
              type="button"
              onClick={() => setActiveSubView('SEATS_EXPLORER')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-black uppercase tracking-wider transition-all cursor-pointer flex items-center gap-2 whitespace-nowrap shrink-0 ${
                activeSubView === 'SEATS_EXPLORER'
                  ? 'bg-brand-600 text-white shadow-sm'
                  : 'text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Grid className="w-3.5 h-3.5" />
              <span>Seat Layout & Vacancy ({totalVacantCount})</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveSubView('MY_REQUESTS')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-black uppercase tracking-wider transition-all cursor-pointer flex items-center gap-2 whitespace-nowrap shrink-0 ${
                activeSubView === 'MY_REQUESTS'
                  ? 'bg-brand-600 text-white shadow-sm'
                  : 'text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <ArrowLeftRight className="w-3.5 h-3.5" />
              <span>My Shift Requests ({myShiftRequests.length})</span>
            </button>
          </div>

          {activeSubView === 'SEATS_EXPLORER' && (
            <div className="flex flex-wrap items-center gap-2">
              {/* Display Mode Toggle: Grid / Cards / Compact List */}
              <div className="flex items-center p-1 bg-slate-100 dark:bg-neutral-900 rounded-xl border border-slate-200 dark:border-white/10">
                <button
                  type="button"
                  onClick={() => setDisplayMode('GRID')}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-black uppercase tracking-wider transition-all cursor-pointer flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
                    displayMode === 'GRID'
                      ? 'bg-white dark:bg-white/10 text-brand-600 dark:text-brand-400 shadow-xs'
                      : 'text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <LayoutGrid className="w-3.5 h-3.5" />
                  <span>Grid</span>
                </button>

                <button
                  type="button"
                  onClick={() => setDisplayMode('CARDS')}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-black uppercase tracking-wider transition-all cursor-pointer flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
                    displayMode === 'CARDS'
                      ? 'bg-white dark:bg-white/10 text-brand-600 dark:text-brand-400 shadow-xs'
                      : 'text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <Armchair className="w-3.5 h-3.5" />
                  <span>Cards</span>
                </button>

                <button
                  type="button"
                  onClick={() => setDisplayMode('LIST')}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-black uppercase tracking-wider transition-all cursor-pointer flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
                    displayMode === 'LIST'
                      ? 'bg-white dark:bg-white/10 text-brand-600 dark:text-brand-400 shadow-xs'
                      : 'text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <List className="w-3.5 h-3.5" />
                  <span>List</span>
                </button>
              </div>

              <div className="hidden lg:flex text-[11px] font-bold text-slate-500 dark:text-gray-400 items-center gap-1.5">
                <Shield className="w-3.5 h-3.5 text-emerald-500" />
                <span>Anonymous Privacy Mode</span>
              </div>
            </div>
          )}
        </div>

        {activeSubView === 'SEATS_EXPLORER' && (
          <div className="space-y-4">
            {/* Filter and Search Bar */}
            <Card theme={theme} className="p-3.5 sm:p-4 rounded-2xl bg-white dark:bg-neutral-900 border border-slate-200 dark:border-white/10 shadow-sm space-y-3">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[10px] font-black uppercase tracking-wider text-slate-500 dark:text-gray-400">
                  <span className="flex items-center gap-1">
                    <Filter className="w-3 h-3 text-brand-500" /> Filter by Cabin / Sector
                  </span>
                  <span className="tabular-nums">{totalVacantCount} Vacant Seats Available</span>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => setSelectedCabin('ALL')}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                      selectedCabin === 'ALL'
                        ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900 shadow'
                        : 'bg-slate-100 dark:bg-white/5 text-slate-700 dark:text-gray-300 hover:bg-slate-200 dark:hover:bg-white/10'
                    }`}
                  >
                    <span>All Cabins</span>
                    <span className="px-1.5 py-0.2 rounded-full text-[9px] font-black bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 tabular-nums">
                      {totalVacantCount}
                    </span>
                  </button>

                  {cabins.map(cabin => {
                    const count = cabinVacancyCounts[cabin] || 0;
                    return (
                      <button
                        key={cabin}
                        type="button"
                        onClick={() => setSelectedCabin(cabin)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                          selectedCabin === cabin
                            ? 'bg-brand-600 text-white shadow'
                            : 'bg-slate-100 dark:bg-white/5 text-slate-700 dark:text-gray-300 hover:bg-slate-200 dark:hover:bg-white/10'
                        }`}
                      >
                        <span>{cabin}</span>
                        <span className={`px-1.5 py-0.2 rounded-full text-[9px] font-black tabular-nums ${
                          count > 0 ? 'bg-emerald-500/20 text-emerald-600 dark:text-emerald-400' : 'bg-slate-200 dark:bg-white/10 text-slate-400'
                        }`}>
                          {count}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Search, Vacant Only Toggle & Seat Type Row */}
              <div className="pt-2.5 border-t border-slate-100 dark:border-white/5 flex flex-col lg:flex-row items-stretch lg:items-center gap-2.5">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search seat number or cabin (e.g. 05, A-12, 14)..."
                    className="w-full pl-9 pr-8 py-2 rounded-xl bg-slate-50 dark:bg-black/20 border border-slate-200 dark:border-white/10 text-xs font-medium text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-hidden focus:ring-2 focus:ring-brand-500/30"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setShowVacantOnly(!showVacantOnly)}
                    className={`px-3 py-1.5 rounded-lg text-[11px] font-black transition-all cursor-pointer flex items-center gap-1.5 border ${
                      showVacantOnly
                        ? 'bg-emerald-600 border-emerald-500 text-white shadow-sm'
                        : 'bg-slate-100 dark:bg-white/5 border-slate-200 dark:border-white/10 text-slate-700 dark:text-gray-300'
                    }`}
                  >
                    <SlidersHorizontal className="w-3 h-3" />
                    <span>{showVacantOnly ? '✓ Vacant Only' : 'Vacant Only'}</span>
                  </button>

                  {(['ALL', 'STANDARD', 'PREMIUM'] as const).map(tp => (
                    <button
                      key={tp}
                      type="button"
                      onClick={() => setTypeFilter(tp)}
                      className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
                        typeFilter === tp
                          ? 'bg-slate-800 text-white dark:bg-white dark:text-slate-900'
                          : 'bg-slate-100 dark:bg-white/5 text-slate-600 dark:text-gray-400'
                      }`}
                    >
                      {tp === 'ALL' ? 'All Types' : tp === 'STANDARD' ? 'Standard' : 'Premium'}
                    </button>
                  ))}
                </div>
              </div>
            </Card>

            {/* Selected Seat Inspector Preview Card */}
            {selectedSeatForPreview && (
              <div className="animate-in slide-in-from-top-2 duration-300">
                <div className="flex items-center justify-between pb-1.5 px-1">
                  <span className="text-xs font-black uppercase tracking-wider text-brand-600 dark:text-brand-400 flex items-center gap-1.5">
                    <Eye className="w-3.5 h-3.5" /> Seat Preview (अनामिक दृश्य)
                  </span>
                  <button
                    type="button"
                    onClick={() => setSelectedSeatForPreview(null)}
                    className="text-xs font-bold text-slate-500 hover:text-slate-800 dark:hover:text-white cursor-pointer"
                  >
                    Close Preview ✕
                  </button>
                </div>
                {renderSeatCard(selectedSeatForPreview, true)}
              </div>
            )}

            {/* 🪟 1. GRID MATRIX VIEW */}
            {displayMode === 'GRID' && (
              <div className="space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-[11px] font-bold text-slate-600 dark:text-gray-400">
                  <div className="flex flex-wrap items-center gap-4">
                    <div className="flex items-center gap-1.5">
                      <span className="w-3.5 h-3.5 rounded-lg bg-emerald-500 border border-emerald-600 shadow-xs" />
                      <span>Available / Vacant (खाली)</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="w-3.5 h-3.5 rounded-lg bg-amber-500 border border-amber-600 shadow-xs" />
                      <span>My Seat (मेरी सीट)</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="w-3.5 h-3.5 rounded-lg bg-slate-300 dark:bg-neutral-700 border border-slate-400/30" />
                      <span>Occupied (बुक · निजी)</span>
                    </div>
                  </div>
                  <div className="text-[10px] text-slate-400">
                    Tap any vacant green seat to preview or request
                  </div>
                </div>

                {Object.keys(seatsByCabin).map(cabin => {
                  const cabinSeats = seatsByCabin[cabin] || [];
                  if (cabinSeats.length === 0) return null;

                  return (
                    <Card
                      key={cabin}
                      theme={theme}
                      className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-neutral-900 border border-slate-200 dark:border-white/10 shadow-sm space-y-3.5"
                    >
                      <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-white/5">
                        <div className="flex items-center gap-2">
                          <div className="p-1.5 rounded-lg bg-brand-500/10 text-brand-600 dark:text-brand-400 font-black text-xs">
                            {cabin}
                          </div>
                          <h3 className="text-sm sm:text-base font-black text-slate-900 dark:text-white uppercase tracking-tight">
                            Cabin Sector {cabin}
                          </h3>
                        </div>

                        <div className="flex items-center gap-2 text-xs font-bold tabular-nums">
                          <span className="px-2 py-0.5 rounded-md bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                            {cabinSeats.filter(s => !isSeatUnavailableForMember(s)).length} Vacant
                          </span>
                          <span className="text-slate-400">/ {cabinSeats.length} Shown</span>
                        </div>
                      </div>

                      <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8 xl:grid-cols-10 gap-2 sm:gap-2.5">
                        {cabinSeats.map(seat => {
                          const isMine = mySeat?.id === seat.id;
                          const isOccupied = !isMine && isSeatUnavailableForMember(seat);
                          const isSelected = selectedSeatForPreview?.id === seat.id;
                          const isPremium = seat.type === SeatType.PREMIUM || seat.type === SeatType.PRIVATE_CABIN;
                          const isTargetOfPending = Boolean(
                            activePendingShiftRequest &&
                            (seat.id === activePendingShiftRequest.targetSeatId || seat.seatNumber === activePendingShiftRequest.targetSeatNumber)
                          );

                          return (
                            <button
                              key={seat.id}
                              type="button"
                              onClick={() => setSelectedSeatForPreview(seat)}
                              className={`relative p-2 rounded-xl flex flex-col items-center justify-between min-h-[72px] transition-all duration-200 active:scale-95 text-center cursor-pointer border ${
                                isMine
                                  ? 'bg-amber-500 text-slate-950 border-amber-600 shadow-md ring-2 ring-amber-400/50 font-black'
                                  : isTargetOfPending
                                  ? 'bg-amber-400 dark:bg-amber-500 text-slate-950 border-amber-600 shadow-lg ring-2 ring-amber-300 font-black animate-pulse'
                                  : isOccupied
                                  ? 'bg-slate-100 dark:bg-neutral-800/80 text-slate-500 dark:text-slate-400 border-slate-200 dark:border-white/10 opacity-85 font-bold'
                                  : isSelected
                                  ? 'bg-emerald-600 text-white border-emerald-700 shadow-lg ring-2 ring-emerald-400 font-black'
                                  : 'bg-emerald-50 dark:bg-emerald-950/40 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 text-emerald-800 dark:text-emerald-200 border-emerald-300 dark:border-emerald-700/50 shadow-xs font-black'
                              }`}
                            >
                              <div className="w-full flex items-center justify-between">
                                <span className="text-[8px] font-black uppercase opacity-60">{seat.cabinId}</span>
                                {isPremium && (
                                  <span className="w-1.5 h-1.5 rounded-full bg-indigo-500" title="Premium Seat" />
                                )}
                              </div>

                              <div className="font-black text-sm sm:text-base tracking-tight my-0.5 tabular-nums">
                                {seat.seatNumber}
                              </div>

                              <div className="text-[7.5px] font-black uppercase tracking-wider truncate w-full">
                                {isMine ? 'MY SEAT' : isTargetOfPending ? 'REQUESTED' : isOccupied ? 'OCCUPIED' : 'VACANT'}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </Card>
                  );
                })}
              </div>
            )}

            {/* 📋 2. DETAILED CARDS VIEW (VACANT SEATS) */}
            {displayMode === 'CARDS' && (
              <div className="space-y-4">
                {vacantSeats.length > 0 ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
                    {vacantSeats.map(seat => renderSeatCard(seat, selectedSeatForPreview?.id === seat.id))}
                  </div>
                ) : (
                  <div className="p-10 rounded-2xl bg-white dark:bg-neutral-900 border border-slate-200 dark:border-white/10 text-center space-y-3">
                    <div className="w-14 h-14 rounded-2xl bg-slate-100 dark:bg-white/5 text-slate-400 flex items-center justify-center mx-auto">
                      <Armchair className="w-7 h-7" />
                    </div>
                    <div className="space-y-1">
                      <h4 className="text-base font-black text-slate-900 dark:text-white uppercase">
                        No Vacant Seats Matching Filter
                      </h4>
                      <p className="text-xs text-slate-500 dark:text-gray-400 max-w-sm mx-auto">
                        Try changing your cabin selection, resetting your search keyword, or choosing "All Cabins".
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedCabin('ALL');
                        setSearchQuery('');
                        setTypeFilter('ALL');
                        setShowVacantOnly(false);
                      }}
                      className="px-4 py-2 rounded-xl bg-slate-900 text-white dark:bg-white dark:text-slate-900 text-xs font-bold uppercase tracking-wider hover:opacity-90 transition-opacity cursor-pointer"
                    >
                      Clear All Filters
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* 📊 3. COMPACT TABLE / LIST VIEW */}
            {displayMode === 'LIST' && (
              <Card theme={theme} className="rounded-2xl bg-white dark:bg-neutral-900 border border-slate-200 dark:border-white/10 overflow-hidden shadow-sm">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-100 dark:bg-black/40 border-b border-slate-200 dark:border-white/10 text-[10px] font-black uppercase tracking-wider text-slate-500 dark:text-gray-400">
                        <th className="py-3 px-4">Seat</th>
                        <th className="py-3 px-4">Cabin</th>
                        <th className="py-3 px-4">Type</th>
                        <th className="py-3 px-4">Tier</th>
                        <th className="py-3 px-4">Status</th>
                        <th className="py-3 px-4 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                      {explorerSeats.map(seat => {
                        const isMine = mySeat?.id === seat.id;
                        const isOccupied = !isMine && isSeatUnavailableForMember(seat);
                        const isPremium = seat.type === SeatType.PREMIUM || seat.type === SeatType.PRIVATE_CABIN;
                        const seatPrice = seat.price || (isPremium ? (appSettings?.permanentpricep || 1200) : (appSettings?.temporarypricet || 800));
                        const isTargetOfPending = Boolean(
                          activePendingShiftRequest &&
                          (seat.id === activePendingShiftRequest.targetSeatId || seat.seatNumber === activePendingShiftRequest.targetSeatNumber)
                        );

                        return (
                          <tr key={seat.id} className="hover:bg-slate-50 dark:hover:bg-white/5 transition-colors">
                            <td className="py-2.5 px-4 font-black text-slate-900 dark:text-white tabular-nums">
                              Seat {seat.seatNumber}
                            </td>
                            <td className="py-2.5 px-4 font-bold text-slate-600 dark:text-gray-300">{seat.cabinId}</td>
                            <td className="py-2.5 px-4">
                              <span className={`text-[10px] font-bold ${isPremium ? 'text-indigo-600 dark:text-indigo-400' : 'text-slate-600 dark:text-gray-400'}`}>
                                {seat.type || 'Standard'}
                              </span>
                            </td>
                            <td className="py-2.5 px-4 font-black text-slate-800 dark:text-slate-200 tabular-nums">₹{seatPrice}/mo</td>
                            <td className="py-2.5 px-4">
                              {isMine ? (
                                <span className="px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300 text-[10px] font-black uppercase">
                                  My Seat
                                </span>
                              ) : isTargetOfPending ? (
                                <span className="px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300 text-[10px] font-black uppercase">
                                  Requested
                                </span>
                              ) : isOccupied ? (
                                <span className="px-2 py-0.5 rounded-full bg-slate-200/70 dark:bg-white/10 text-slate-500 dark:text-gray-400 text-[10px] font-black uppercase">
                                  Occupied
                                </span>
                              ) : (
                                <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 text-[10px] font-black uppercase">
                                  Available
                                </span>
                              )}
                            </td>
                            <td className="py-2.5 px-4 text-right">
                              {isMine ? (
                                <button
                                  type="button"
                                  onClick={() => setIsQrModalOpen(true)}
                                  className="px-2.5 py-1 rounded-lg bg-amber-500/15 text-amber-700 dark:text-amber-300 text-[10px] font-black uppercase cursor-pointer"
                                >
                                  Pass
                                </button>
                              ) : isOccupied ? (
                                <span className="text-[10px] font-bold text-slate-400">Private</span>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => handleOpenShiftModal(seat)}
                                  className="px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[10px] font-black uppercase cursor-pointer"
                                >
                                  Request
                                </button>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                      {explorerSeats.length === 0 && (
                        <tr>
                          <td colSpan={6} className="py-8 text-center text-slate-400 font-bold">
                            No seats match the current filter.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </Card>
            )}
          </div>
        )}

        {/* 🔄 SUBVIEW: MY SHIFT REQUESTS */}
        {activeSubView === 'MY_REQUESTS' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between px-1">
              <div className="flex items-center gap-2">
                <div className="p-1.5 rounded-lg bg-indigo-500/10 text-indigo-600 dark:text-indigo-400">
                  <ArrowLeftRight className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-black uppercase tracking-tight text-slate-900 dark:text-white">
                    My Seat Shift Requests (सीट बदलने के अनुरोध)
                  </h3>
                  <p className="text-[10px] text-slate-500 dark:text-gray-400">
                    प्रबंधक द्वारा स्वीकृति मिलते ही आपकी नई सीट सक्रिय हो जाएगी
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => handleOpenShiftModal()}
                className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold flex items-center gap-1.5 transition-all shadow-sm cursor-pointer whitespace-nowrap shrink-0"
              >
                <ArrowLeftRight className="w-3.5 h-3.5" />
                <span>New Shift Request</span>
              </button>
            </div>

            {myShiftRequests.length > 0 ? (
              <div className="space-y-2.5">
                {myShiftRequests.map(req => {
                  const isPending = req.status === 'PENDING';
                  const isApproved = req.status === 'APPROVED';
                  const isRejected = req.status === 'REJECTED';
                  const isCancelled = req.status === 'CANCELLED';

                  return (
                    <Card
                      key={req.id}
                      theme={theme}
                      className="p-4 rounded-2xl bg-white dark:bg-neutral-900 border border-slate-200 dark:border-white/10 shadow-xs space-y-3"
                    >
                      <div className="flex items-start justify-between gap-3 flex-wrap">
                        <div className="flex items-center gap-3">
                          <div className={`p-2.5 rounded-xl text-white ${
                            isApproved ? 'bg-emerald-500' : isRejected ? 'bg-rose-500' : isCancelled ? 'bg-slate-400' : 'bg-amber-500 animate-pulse'
                          }`}>
                            <ArrowLeftRight className="w-4 h-4" />
                          </div>
                          <div>
                            <div className="flex items-center gap-2">
                              <h4 className="text-sm font-black text-slate-900 dark:text-white">
                                {req.currentSeatNumber ? `Seat #${req.currentSeatNumber}` : 'Unassigned'} ➔ Seat #{req.targetSeatNumber}
                              </h4>
                              <span className="px-2 py-0.5 rounded-full text-[8.5px] font-black uppercase bg-slate-100 dark:bg-white/10 text-slate-700 dark:text-gray-300">
                                {req.targetCabinId}
                              </span>
                            </div>
                            <p className="text-[9.5px] font-medium text-slate-400 mt-0.5">
                              Requested on {formatIST(req.timestamp)}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          <span className={`px-2.5 py-1 rounded-full text-[9px] font-black uppercase tracking-wider ${
                            isApproved
                              ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20'
                              : isRejected
                              ? 'bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 border border-rose-500/20'
                              : isCancelled
                              ? 'bg-slate-100 dark:bg-white/10 text-slate-500 dark:text-gray-400 border border-slate-300 dark:border-white/10'
                              : 'bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400 border border-amber-500/20'
                          }`}>
                            {isApproved ? 'Approved & Shifted' : isRejected ? 'Rejected' : isCancelled ? 'Cancelled' : 'Awaiting Review (लंबित)'}
                          </span>

                          {isPending && (
                            <button
                              type="button"
                              onClick={() => {
                                setDialogConfig({
                                  isOpen: true,
                                  type: 'CONFIRM',
                                  title: 'Cancel Request (अनुरोध रद्द करें)?',
                                  message: `क्या आप वाकई सीट #${req.targetSeatNumber} के लिए अपना स्थानांतरण अनुरोध वापस लेना चाहते हैं?`,
                                  onConfirm: () => handleCancelShiftRequest(req.id)
                                });
                              }}
                              className="px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/30 text-rose-600 dark:text-rose-400 border border-rose-500/20 text-[9px] font-black uppercase tracking-wider transition-all cursor-pointer"
                            >
                              Cancel
                            </button>
                          )}
                        </div>
                      </div>

                      {isPending && (
                        <div className="p-2 rounded-xl bg-amber-500/10 border border-amber-500/20 text-[10px] text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                          <Clock className="w-3.5 h-3.5 shrink-0" />
                          <span>प्रबंधन द्वारा इसके निर्णय तक आप दूसरा अनुरोध नहीं कर सकते।</span>
                        </div>
                      )}

                      {req.reason && (
                        <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-black/20 text-xs text-slate-700 dark:text-gray-300">
                          <span className="font-bold text-slate-500">Reason:</span> "{req.reason}"
                        </div>
                      )}

                      {req.reviewedByName && (
                        <div className={`p-2.5 rounded-xl border text-[11px] space-y-1 ${
                          isApproved
                            ? 'bg-emerald-50/50 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-900/30'
                            : isRejected
                            ? 'bg-rose-50/50 dark:bg-rose-950/20 border-rose-200 dark:border-rose-900/30'
                            : 'bg-indigo-50/50 dark:bg-indigo-950/20 border-indigo-100 dark:border-indigo-900/30'
                        }`}>
                          <div className="flex items-center justify-between font-bold text-slate-900 dark:text-white">
                            <span>Action by Desk</span>
                            <span className="text-[9.5px] opacity-75">{req.reviewedAt ? formatIST(req.reviewedAt) : ''}</span>
                          </div>
                          {req.reviewNotes && (
                            <p className="text-slate-600 dark:text-gray-300 italic">Note: {req.reviewNotes}</p>
                          )}
                        </div>
                      )}
                    </Card>
                  );
                })}
              </div>
            ) : (
              <div className="p-8 rounded-2xl bg-white dark:bg-neutral-900 border border-dashed border-slate-200 dark:border-white/10 text-center space-y-2">
                <ArrowLeftRight className="w-8 h-8 text-indigo-400 mx-auto opacity-50" />
                <p className="text-xs font-bold text-slate-500 dark:text-gray-400">
                  No seat shift requests submitted yet.
                </p>
              </div>
            )}
          </div>
        )}
      </div>

      {/* 🚀 MODAL 1: SEAT SHIFT REQUEST MODAL */}
      {isShiftModalOpen && (
        <div className="fixed inset-0 z-[120] bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-neutral-900 border border-slate-200 dark:border-white/10 shadow-2xl p-5 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-white/5">
              <div className="flex items-center gap-2">
                <div className="p-2 rounded-xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400">
                  <ArrowLeftRight className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-base font-black uppercase tracking-tight text-slate-900 dark:text-white">
                    Request Seat Shift
                  </h3>
                  <p className="text-[10px] font-bold text-slate-400">
                    Submit change request to administration
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsShiftModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 dark:hover:bg-white/5 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-black/20 border border-slate-100 dark:border-white/5 text-center">
                <span className="text-[8px] font-black uppercase opacity-50 text-slate-500">Current Seat</span>
                <p className="text-sm font-black text-slate-900 dark:text-white mt-1">
                  {mySeat ? `Seat ${mySeat.seatNumber}` : 'Unassigned'}
                </p>
                <p className="text-[9px] text-slate-400 font-bold">{mySeat?.cabinId || 'N/A'}</p>
              </div>

              <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/20 border border-emerald-500/20 text-center">
                <span className="text-[8px] font-black uppercase opacity-60 text-emerald-600 dark:text-emerald-400">Desired Seat</span>
                <p className="text-sm font-black text-emerald-600 dark:text-emerald-400 mt-1">
                  {targetShiftSeat ? `Seat ${targetShiftSeat.seatNumber}` : 'Select Below'}
                </p>
                <p className="text-[9px] text-emerald-500 font-bold">{targetShiftSeat?.cabinId || 'Any available'}</p>
              </div>
            </div>

            <div className="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-between text-[11px]">
              <span className="text-emerald-700 dark:text-emerald-400 font-bold flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Active Membership Plan
              </span>
              <span className="text-slate-500 dark:text-gray-400 font-mono text-[10px]">
                {activeBooking ? formatIST(activeBooking.endDate, { dateOnly: true }) : 'Active'}
              </span>
            </div>

            {!targetShiftSeat && (
              <div className="space-y-1.5">
                <label className="text-[10px] font-black uppercase text-slate-600 dark:text-gray-300">
                  Select an Available Vacant Seat
                </label>
                <select
                  onChange={(e) => {
                    const found = seats.find(s => s.id === e.target.value);
                    setTargetShiftSeat(found || null);
                  }}
                  className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-black/30 border border-slate-200 dark:border-white/10 text-xs font-bold text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-brand-500"
                >
                  <option value="">-- Choose from available vacant seats --</option>
                  {vacantSeats.map(s => (
                    <option key={s.id} value={s.id}>
                      Seat {s.seatNumber} ({s.cabinId}) - {s.type || 'Standard'}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="space-y-1.5">
              <label className="text-[10px] font-black uppercase text-slate-600 dark:text-gray-300">
                Reason for Shift (Optional)
              </label>
              <textarea
                value={shiftReason}
                onChange={(e) => setShiftReason(e.target.value)}
                placeholder="e.g., Need a quieter corner, closer to charging point, timing adjustment..."
                rows={3}
                className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-black/30 border border-slate-200 dark:border-white/10 text-xs font-medium text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-hidden focus:ring-2 focus:ring-brand-500"
              />
            </div>

            <div className="flex items-center gap-2 pt-2">
              <button
                type="button"
                onClick={() => setIsShiftModalOpen(false)}
                className="flex-1 py-2.5 rounded-xl bg-slate-100 dark:bg-white/5 text-slate-700 dark:text-gray-300 text-xs font-bold uppercase tracking-wider hover:bg-slate-200 transition-all cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmShiftRequest}
                disabled={isSubmittingShift || !targetShiftSeat}
                className="flex-1 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-500 active:scale-95 disabled:opacity-50 text-white text-xs font-black uppercase tracking-wider flex items-center justify-center gap-1.5 transition-all shadow-md cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{isSubmittingShift ? 'Submitting...' : 'Send Request'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 📱 MODAL 2: DIGITAL SEAT PASS / QR MODAL */}
      {isQrModalOpen && mySeat && (
        <div className="fixed inset-0 z-[120] bg-black/75 backdrop-blur-md flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="w-full max-w-sm rounded-3xl bg-white dark:bg-neutral-900 border border-slate-200 dark:border-white/10 shadow-2xl p-6 text-center space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-white/5 pb-3">
              <span className="text-[10px] font-black uppercase tracking-widest text-brand-600 dark:text-brand-400">
                Digital Workstation Pass
              </span>
              <button
                type="button"
                onClick={() => setIsQrModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 rounded-2xl bg-slate-50 dark:bg-black/30 border border-slate-100 dark:border-white/10 space-y-3">
              <div className="w-28 h-28 mx-auto rounded-2xl bg-white dark:bg-neutral-950 p-3 border border-slate-200 dark:border-white/10 shadow-inner flex flex-col items-center justify-center">
                <QrCode className="w-16 h-16 text-brand-600 dark:text-brand-400" />
                <span className="text-[9px] font-mono font-bold text-slate-400 mt-1">
                  SEAT #{mySeat.seatNumber}
                </span>
              </div>
              <div>
                <h4 className="text-xl font-black text-slate-900 dark:text-white tracking-tight">
                  {currentUser.name}
                </h4>
                <p className="text-xs font-bold text-slate-500 dark:text-gray-400">
                  Cabin {mySeat.cabinId} · Desk #{mySeat.seatNumber}
                </p>
              </div>
              {activeBooking && (
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 text-[10px] font-black uppercase">
                  <Calendar className="w-3 h-3" />
                  Valid Till {formatIST(activeBooking.endDate, { dateOnly: true })}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => setIsQrModalOpen(false)}
              className="w-full py-2.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-black uppercase tracking-wider cursor-pointer"
            >
              Close Pass
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default StudentSeatPortal;
