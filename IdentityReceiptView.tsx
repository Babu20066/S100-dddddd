import React, { useMemo, useState } from 'react';
import { User, Booking, Seat, Role, AppSettings } from './types';
import {
  ShieldCheck, FileText, Download, User as UserIcon,
  Calendar, Loader2, ImageIcon, Crown, Diamond, Shield,
  Check, Copy, Sparkles, Printer, RefreshCw, Search,
  Armchair, Clock, CheckCircle2, AlertTriangle, Receipt, X
} from 'lucide-react';
import { safeHtml2Jpg } from './src/utils/pdfExportHelper';
import { printHtmlElementDirect } from './src/utils/directPrintHelper';
import OfflineQrImg from './src/components/OfflineQrImg';
import { AppTheme, formatIST } from './UI';
import { convertGoogleDriveUrlToDirect } from './src/utils/studentPhotoHelper';
import { openStudentPhotoLightbox } from './src/components/StudentPhotoLightboxModal';
import { formatCleanSeatNumber } from './src/utils/seatHelper';

interface IdentityReceiptProps {
  user: User;
  bookings: Booking[];
  seats: Seat[];
  theme: AppTheme;
  appSettings?: AppSettings | null;
}

type CardSkinId = 'CLASSIC' | 'ROYAL_GOLD' | 'MIDNIGHT_EMERALD';

const IdentityReceiptView: React.FC<IdentityReceiptProps> = ({
  user,
  bookings,
  seats,
  theme,
  appSettings = null
}) => {
  const [cardFace, setCardFace] = useState<'FRONT' | 'BACK'>('FRONT');
  const [cardSkin, setCardSkin] = useState<CardSkinId>(() => {
    if (theme === 'ROYAL') return 'ROYAL_GOLD';
    return 'CLASSIC';
  });
  const [photoError, setPhotoError] = useState(false);
  const [isGeneratingJPG, setIsGeneratingJPG] = useState(false);
  const [copiedReceiptId, setCopiedReceiptId] = useState<string | null>(null);
  const [receiptSearch, setReceiptSearch] = useState('');
  const [receiptStatusFilter, setReceiptStatusFilter] = useState<'ALL' | 'APPROVED' | 'PENDING'>('ALL');
  const [exportToast, setExportToast] = useState<{ text: string; type: 'SUCCESS' | 'ERROR' } | null>(null);

  const isStaff = user.role !== Role.USER;
  const libraryName = (appSettings?.app_name || 'SUPER 100 LIBRARY').toUpperCase();
  const helplinePhone = appSettings?.owner_contact_phone || 'Desk Support';

  const showToast = (text: string, type: 'SUCCESS' | 'ERROR' = 'SUCCESS') => {
    setExportToast({ text, type });
    setTimeout(() => setExportToast(null), 3500);
  };

  const copyToClipboard = (text: string, id: string) => {
    navigator.clipboard?.writeText(text);
    setCopiedReceiptId(id);
    setTimeout(() => setCopiedReceiptId(null), 2000);
  };

  const myBookings = useMemo(() => {
    return bookings
      .filter(b => b.userId === user.id && b.status !== 'CANCELLED' && b.status !== 'REJECTED')
      .sort((a, b) => new Date(b.endDate || b.timestamp || b.startDate).getTime() - new Date(a.endDate || a.timestamp || a.startDate).getTime());
  }, [bookings, user.id]);

  const activeBooking = useMemo(() => {
    const todayStr = new Date().toISOString().split('T')[0];
    return (
      myBookings.find(b => b.status === 'APPROVED' && String(b.endDate || '').split('T')[0] >= todayStr) ||
      myBookings.find(b => b.status === 'APPROVED') ||
      myBookings[0]
    );
  }, [myBookings]);

  const assignedSeat = useMemo(() => {
    return seats.find(s => s.currentUserId === user.id || s.seattemporaryuserid === user.id) ||
      (activeBooking?.seatId ? seats.find(s => s.id === activeBooking.seatId || s.seatNumber === activeBooking.seatId) : undefined);
  }, [seats, user.id, activeBooking]);

  const passMetrics = useMemo(() => {
    const startStr = activeBooking?.startDate || user.joinedDate;
    const endStr = activeBooking?.endDate || user.expiryDate;
    const now = new Date();
    const end = endStr ? new Date(endStr) : null;
    const start = startStr ? new Date(startStr) : null;

    let daysRemaining: number | null = null;
    let progressPercent = 100;
    let isExpired = false;

    if (end && !isNaN(end.getTime())) {
      daysRemaining = Math.ceil((end.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
      isExpired = daysRemaining < 0;
      if (start && !isNaN(start.getTime()) && end.getTime() > start.getTime()) {
        const total = end.getTime() - start.getTime();
        const remaining = Math.max(0, end.getTime() - now.getTime());
        progressPercent = Math.min(100, Math.max(0, Math.round((remaining / total) * 100)));
      } else {
        progressPercent = isExpired ? 0 : 100;
      }
    }

    let totalPaid = 0;
    let totalDue = 0;
    myBookings.forEach(b => {
      const amt = Number(b.amount || 0);
      const paid = Number((b as any).paidAmount !== undefined ? (b as any).paidAmount : amt);
      const total = Number((b as any).totalAmount || amt);
      totalPaid += paid;
      if (total > paid) totalDue += (total - paid);
    });

    return {
      startStr,
      endStr,
      daysRemaining,
      progressPercent,
      isExpired,
      totalPaid,
      totalDue
    };
  }, [activeBooking, myBookings, user.joinedDate, user.expiryDate]);

  const filteredBookings = useMemo(() => {
    const q = receiptSearch.trim().toLowerCase();
    return myBookings.filter(b => {
      if (receiptStatusFilter === 'APPROVED' && b.status !== 'APPROVED') return false;
      if (receiptStatusFilter === 'PENDING') {
        const paid = Number((b as any).paidAmount !== undefined ? (b as any).paidAmount : b.amount || 0);
        const total = Number((b as any).totalAmount || b.amount || 0);
        if (b.status === 'APPROVED' && total <= paid) return false;
      }
      if (!q) return true;
      return (
        String(b.receiptNo || '').toLowerCase().includes(q) ||
        String(b.id || '').toLowerCase().includes(q) ||
        String(b.paymentMode || '').toLowerCase().includes(q) ||
        String(b.bookingType || '').toLowerCase().includes(q)
      );
    });
  }, [myBookings, receiptSearch, receiptStatusFilter]);


  const handleDownloadJPG = async () => {
    const element = document.getElementById('identity-card-capture-node');
    if (!element) return;

    setIsGeneratingJPG(true);
    try {
      const safeId = String(user.phone || user.username || 'GUEST').toUpperCase();
      await safeHtml2Jpg(element, {
        filename: `S100_ID_${cardFace}_${user.role}_${safeId}.jpg`,
        scale: 3,
        quality: 0.95,
        backgroundColor: '#090d16'
      });
      showToast(`✓ High-Res ${cardFace} JPG Card downloaded!`);
    } catch (e) {
      console.error('Authority JPG Gen Failed', e);
      showToast('JPG export fail ho gaya. Dobara try karein.', 'ERROR');
    } finally {
      setIsGeneratingJPG(false);
    }
  };

  const handlePrintCard = () => {
    printHtmlElementDirect('identity-card-capture-node', {
      title: `${user.name} - Identity Card`,
      format: 'A4',
      extraCss: `
        @page { size: A4 portrait; margin: 12mm; }
        .print-content-host { padding-top: 10mm; justify-content: center; }
        #identity-card-capture-node { max-width: 100mm !important; break-inside: avoid !important; page-break-inside: avoid !important; }
      `
    });
  };

  const getSkinDesign = () => {
    if (cardSkin === 'ROYAL_GOLD') {
      return {
        bg: 'bg-gradient-to-br from-[#001033] via-[#001a4d] to-[#000a24]',
        border: 'border-[#D4AF37]/70',
        accent: 'text-[#D4AF37]',
        badgeBg: 'bg-[#D4AF37]/20 text-[#FFF0B3] border-[#D4AF37]/50',
        overlay: 'from-[#D4AF37]/20 to-transparent'
      };
    }
    if (cardSkin === 'MIDNIGHT_EMERALD') {
      return {
        bg: 'bg-gradient-to-br from-[#022c22] via-[#064e3b] to-[#021814]',
        border: 'border-emerald-400/60',
        accent: 'text-emerald-300',
        badgeBg: 'bg-emerald-500/20 text-emerald-200 border-emerald-400/40',
        overlay: 'from-emerald-400/20 to-transparent'
      };
    }
    switch (user.role) {
      case Role.MASTER:
        return {
          bg: 'bg-gradient-to-br from-[#08090d] via-[#151822] to-[#06070a]',
          border: 'border-amber-500/60',
          accent: 'text-amber-400',
          badgeBg: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
          overlay: 'from-amber-500/20 to-transparent'
        };
      case Role.OWNER:
        return {
          bg: 'bg-gradient-to-br from-[#120826] via-[#1c0f38] to-[#0b0418]',
          border: 'border-purple-500/60',
          accent: 'text-purple-300',
          badgeBg: 'bg-purple-500/20 text-purple-300 border-purple-500/40',
          overlay: 'from-purple-500/20 to-transparent'
        };
      case Role.ADMIN:
        return {
          bg: 'bg-gradient-to-br from-[#001433] via-[#012252] to-[#000d21]',
          border: 'border-cyan-500/60',
          accent: 'text-cyan-400',
          badgeBg: 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40',
          overlay: 'from-cyan-500/20 to-transparent'
        };
      default:
        return {
          bg: 'bg-gradient-to-br from-slate-950 via-indigo-950 to-slate-900',
          border: 'border-indigo-400/60',
          accent: 'text-cyan-400',
          badgeBg: 'bg-indigo-500/20 text-indigo-200 border-indigo-400/40',
          overlay: 'from-cyan-500/15 to-transparent'
        };
    }
  };

  const getRoleBadge = () => {
    switch (user.role) {
      case Role.MASTER:
        return { icon: <Crown className="w-4 h-4 text-amber-400" />, label: 'Master Authority', permission: 'FULL ROOT ACCESS' };
      case Role.OWNER:
        return { icon: <Diamond className="w-4 h-4 text-purple-300" />, label: 'Director / Owner', permission: 'EXECUTIVE ACCESS' };
      case Role.ADMIN:
        return { icon: <Shield className="w-4 h-4 text-cyan-400" />, label: 'Desk Controller', permission: 'OPS CLEARANCE' };
      default:
        return { icon: <ShieldCheck className="w-4 h-4 text-emerald-400" />, label: 'Verified Member', permission: 'STUDY HALL ACCESS' };
    }
  };

  const design = getSkinDesign();
  const roleMeta = getRoleBadge();
  const cleanSeatLabel = assignedSeat?.seatNumber
    ? formatCleanSeatNumber(assignedSeat.seatNumber, seats)
    : user.assignedSeat || '';
  const directPhotoUrl = user.photoUrl && !photoError ? convertGoogleDriveUrlToDirect(user.photoUrl) : '';
  const memberCode = (user.username || user.phone || user.id.slice(0, 8)).toUpperCase();

  return (
    <div className="space-y-4 sm:space-y-5 animate-in fade-in slide-in-from-bottom-3 duration-300 pb-20 px-2 sm:px-4 max-w-6xl mx-auto">

      {exportToast && (
        <div className={`px-4 py-2.5 rounded-2xl border text-xs font-bold flex items-center justify-between gap-2 shadow-md ${
          exportToast.type === 'ERROR'
            ? 'bg-rose-500/15 border-rose-500/40 text-rose-600 dark:text-rose-300'
            : 'bg-emerald-500/15 border-emerald-500/40 text-emerald-700 dark:text-emerald-300'
        }`}>
          <span>{exportToast.text}</span>
          <button type="button" onClick={() => setExportToast(null)} className="p-1 rounded-lg hover:bg-black/10 cursor-pointer">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Header Banner */}
      <div className="p-4 sm:p-5 rounded-2xl sm:rounded-3xl border bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="text-lg sm:text-2xl font-black tracking-tight text-slate-900 dark:text-white uppercase leading-none">
              {isStaff ? 'Authority Credentials & Vault' : 'Member Identity Card & Vault'}
            </h2>
            <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider border ${
              theme === 'DARK' || theme === 'LUXURY' || theme === 'ROYAL'
                ? design.badgeBg
                : 'bg-indigo-50 text-indigo-700 border-indigo-200'
            }`}>
              {user.role}
            </span>
          </div>
          <p className="text-xs font-semibold text-slate-600 dark:text-slate-400 mt-1">
            {isStaff
              ? 'क्लाउड अधिकृत पहचान पत्र एवं रसीद रिकॉर्ड'
              : 'डिजिटल ID कार्ड (Front/Back), फोटो पास, वैधता स्टेटस और फीस रसीद वॉल्ट'}
          </p>
        </div>

        {/* Action Buttons */}
        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={handleDownloadJPG}
            disabled={isGeneratingJPG}
            className="whitespace-nowrap shrink-0 min-h-[44px] px-4 py-2.5 rounded-xl bg-slate-900 dark:bg-slate-800 hover:bg-slate-800 dark:hover:bg-slate-700 text-white font-black text-xs uppercase tracking-wider shadow-sm transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
          >
            {isGeneratingJPG ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ImageIcon className="w-3.5 h-3.5" />}
            <span>JPG ({cardFace})</span>
          </button>
          <button
            type="button"
            onClick={handlePrintCard}
            className="whitespace-nowrap shrink-0 min-h-[44px] px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-black text-xs uppercase tracking-wider shadow-sm transition-all flex items-center gap-1.5 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Direct Print</span>
          </button>
        </div>
      </div>

      {/* Live Pass Status & Validity Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="p-3.5 rounded-2xl border bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 shadow-xs">
          <div className="flex items-center justify-between text-[10px] font-black uppercase text-slate-500 dark:text-slate-400">
            <span>Assigned Seat</span>
            <Armchair className="w-3.5 h-3.5 text-indigo-500" />
          </div>
          <p className="text-lg font-black text-slate-900 dark:text-white mt-1 tabular-nums">
            {cleanSeatLabel ? `Seat #${cleanSeatLabel}` : 'Roaming Pass'}
          </p>
          <p className="text-[11px] font-bold text-slate-500 truncate">
            {assignedSeat?.cabinId ? `Cabin ${assignedSeat.cabinId}` : (user.cabinId ? `Cabin ${user.cabinId}` : 'General Reading Hall')}
          </p>
        </div>

        <div className="p-3.5 rounded-2xl border bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 shadow-xs">
          <div className="flex items-center justify-between text-[10px] font-black uppercase text-slate-500 dark:text-slate-400">
            <span>Pass Validity</span>
            <Clock className={`w-3.5 h-3.5 ${passMetrics.isExpired ? 'text-rose-500' : 'text-emerald-500'}`} />
          </div>
          <p className={`text-lg font-black mt-1 tabular-nums ${
            passMetrics.daysRemaining === null
              ? 'text-slate-900 dark:text-white'
              : passMetrics.isExpired
                ? 'text-rose-600 dark:text-rose-400'
                : 'text-emerald-600 dark:text-emerald-400'
          }`}>
            {passMetrics.daysRemaining === null
              ? 'Active Access'
              : passMetrics.isExpired
                ? `Expired (${Math.abs(passMetrics.daysRemaining)}d)`
                : `${passMetrics.daysRemaining} Days Left`}
          </p>
          <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 mt-1.5 overflow-hidden">
            <div
              className={`h-full rounded-full ${passMetrics.isExpired ? 'bg-rose-500' : 'bg-emerald-500'}`}
              style={{ width: `${passMetrics.progressPercent}%` }}
            />
          </div>
        </div>

        <div className="p-3.5 rounded-2xl border bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 shadow-xs">
          <div className="flex items-center justify-between text-[10px] font-black uppercase text-slate-500 dark:text-slate-400">
            <span>Shift & Timing</span>
            <Calendar className="w-3.5 h-3.5 text-cyan-500" />
          </div>
          <p className="text-base sm:text-lg font-black text-slate-900 dark:text-white mt-1 truncate">
            {activeBooking?.slotName || user.shift || 'Full Day (24x7)'}
          </p>
          <p className="text-[11px] font-mono font-bold text-slate-500 truncate tabular-nums">
            Till: {passMetrics.endStr ? formatIST(passMetrics.endStr, { dateOnly: true }) : 'Ongoing'}
          </p>
        </div>

        <div className="p-3.5 rounded-2xl border bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 shadow-xs">
          <div className="flex items-center justify-between text-[10px] font-black uppercase text-slate-500 dark:text-slate-400">
            <span>Billing Summary</span>
            {passMetrics.totalDue > 0 ? (
              <AlertTriangle className="w-3.5 h-3.5 text-amber-500" />
            ) : (
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
            )}
          </div>
          <p className="text-lg font-black text-slate-900 dark:text-white mt-1 font-mono tabular-nums">
            ₹{passMetrics.totalPaid.toLocaleString('en-IN')}
          </p>
          <p className={`text-[11px] font-bold tabular-nums ${
            passMetrics.totalDue > 0 ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-600 dark:text-emerald-400'
          }`}>
            {passMetrics.totalDue > 0 ? `Balance Due: ₹${passMetrics.totalDue.toLocaleString('en-IN')}` : `${myBookings.length} Verified Receipts`}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 items-start">

        {/* Left Col: Interactive Digital Identity Card */}
        <div className="lg:col-span-6 space-y-3">
          <div className="p-3.5 sm:p-5 rounded-2xl sm:rounded-3xl border bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
            {/* Controls Header: Face Flip + Card Skin */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                <button
                  type="button"
                  onClick={() => setCardFace('FRONT')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-black uppercase tracking-wider transition-all cursor-pointer whitespace-nowrap ${
                    cardFace === 'FRONT'
                      ? 'bg-indigo-600 text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  Front Pass
                </button>
                <button
                  type="button"
                  onClick={() => setCardFace('BACK')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-black uppercase tracking-wider transition-all cursor-pointer whitespace-nowrap flex items-center gap-1 ${
                    cardFace === 'BACK'
                      ? 'bg-indigo-600 text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <RefreshCw className="w-3 h-3" />
                  <span>Back Info</span>
                </button>
              </div>

              <div className="flex items-center gap-1.5">
                {([
                  { id: 'CLASSIC', label: 'Slate', dot: 'bg-indigo-500' },
                  { id: 'ROYAL_GOLD', label: 'Gold', dot: 'bg-[#D4AF37]' },
                  { id: 'MIDNIGHT_EMERALD', label: 'Emerald', dot: 'bg-emerald-500' }
                ] as const).map(skin => (
                  <button
                    key={skin.id}
                    type="button"
                    onClick={() => setCardSkin(skin.id)}
                    className={`px-2.5 py-1.5 rounded-xl text-[10px] font-black uppercase border flex items-center gap-1 transition-all cursor-pointer ${
                      cardSkin === skin.id
                        ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-950 border-transparent shadow-xs'
                        : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    <span className={`w-2 h-2 rounded-full ${skin.dot}`} />
                    <span>{skin.label}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Printable ID Card Node */}
            <div className="w-full flex justify-center">
              <div
                id="identity-card-capture-node"
                className={`w-full max-w-[440px] aspect-[1.586/1] rounded-2xl sm:rounded-3xl p-4 sm:p-5 relative overflow-hidden shadow-2xl border-2 ${design.border} ${design.bg} text-white flex flex-col justify-between select-none`}
                style={{ minHeight: '220px' }}
              >
                {/* Glow & Texture Overlay */}
                <div className={`absolute top-0 right-0 w-full h-full bg-gradient-to-bl ${design.overlay} blur-2xl pointer-events-none`} />
                <div className="absolute inset-0 opacity-10 bg-[radial-gradient(#ffffff_1px,transparent_1px)] [background-size:10px_10px] pointer-events-none" />

                {cardFace === 'FRONT' ? (
                  <>
                    {/* Header Strip */}
                    <div className="relative z-10 flex items-center justify-between gap-2 pb-2 border-b border-white/10">
                      <div className="flex items-center gap-2 min-w-0">
                        <div className="p-1.5 rounded-lg bg-white/10 border border-white/15 shrink-0">
                          {roleMeta.icon}
                        </div>
                        <div className="min-w-0">
                          <p className={`text-[9px] font-black uppercase tracking-[0.18em] truncate ${design.accent}`}>
                            {libraryName}
                          </p>
                          <p className="text-[7px] font-bold text-white/60 uppercase tracking-widest">
                            {roleMeta.label} · Digital Smart Pass
                          </p>
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <span className="text-[6.5px] font-bold uppercase text-white/50 block">MEMBER ID</span>
                        <span className="text-[10px] font-mono font-black text-white tabular-nums">#{memberCode}</span>
                      </div>
                    </div>

                    {/* Center: Real Photo + Identity Matrix + QR */}
                    <div className="relative z-10 flex items-center gap-3 py-2 flex-1 min-h-0">
                      {/* Passport Photo */}
                      <div
                        onClick={() => {
                          if (user.photoUrl) {
                            openStudentPhotoLightbox({
                              photoUrl: user.photoUrl,
                              studentName: user.name,
                              studentPhone: user.phone,
                              user,
                              seatNumber: cleanSeatLabel,
                              cabinId: assignedSeat?.cabinId || user.cabinId,
                              shiftName: activeBooking?.slotName || user.shift,
                              expiryDate: passMetrics.endStr
                            });
                          }
                        }}
                        className={`w-16 h-20 sm:w-20 sm:h-24 rounded-xl border-2 border-white/30 bg-slate-900 overflow-hidden shrink-0 relative shadow-lg ${
                          user.photoUrl ? 'cursor-pointer hover:scale-105 transition-transform' : ''
                        }`}
                        title={user.photoUrl ? 'Click to zoom photo' : 'Member Avatar'}
                      >
                        {directPhotoUrl ? (
                          <img
                            src={directPhotoUrl}
                            alt={user.name}
                            onError={() => setPhotoError(true)}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="w-full h-full flex flex-col items-center justify-center bg-white/10 text-white font-black text-xl">
                            {String(user.name || 'M').charAt(0).toUpperCase()}
                          </div>
                        )}
                        <div className="absolute bottom-0 inset-x-0 bg-emerald-600/90 text-white text-[6.5px] font-black uppercase text-center py-0.5 tracking-wider">
                          Verified
                        </div>
                      </div>

                      {/* Middle Details */}
                      <div className="flex-1 min-w-0 space-y-1.5">
                        <div>
                          <h4 className="text-sm sm:text-base font-black text-white uppercase tracking-tight truncate">
                            {user.name}
                          </h4>
                          <p className="text-[9.5px] font-mono font-bold text-slate-300 tabular-nums">
                            +91 {user.phone || 'N/A'}
                          </p>
                        </div>

                        <div className="grid grid-cols-2 gap-1.5">
                          <div className="p-1.5 rounded-lg bg-black/35 border border-white/10">
                            <p className="text-[6.5px] font-black uppercase text-white/50">Seat / Node</p>
                            <p className="text-[9.5px] font-black text-emerald-400 font-mono truncate tabular-nums">
                              {cleanSeatLabel ? `#${cleanSeatLabel}` : 'ROAMING'}
                            </p>
                          </div>
                          <div className="p-1.5 rounded-lg bg-black/35 border border-white/10">
                            <p className="text-[6.5px] font-black uppercase text-white/50">Cabin / Shift</p>
                            <p className="text-[9px] font-black text-cyan-300 font-mono truncate">
                              {assignedSeat?.cabinId || user.cabinId || 'General'}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center justify-between text-[8px] font-mono text-white/80 pt-0.5">
                          <span>Shift: <strong className="text-white">{activeBooking?.slotName || user.shift || 'Full Day'}</strong></span>
                          <span>
                            Till: <strong className={passMetrics.isExpired ? 'text-rose-400' : 'text-amber-300'}>
                              {passMetrics.endStr ? formatIST(passMetrics.endStr, { dateOnly: true }) : 'ACTIVE'}
                            </strong>
                          </span>
                        </div>
                      </div>

                      {/* Verification QR */}
                      <div className="bg-white p-1 rounded-xl shadow-lg border border-white/30 shrink-0">
                        <OfflineQrImg
                          value={`S100-MEMBER-${user.id || user.phone}`}
                          size={220}
                          margin={1}
                          className="w-12 h-12 sm:w-14 sm:h-14 object-contain"
                          alt="Auth QR"
                        />
                      </div>
                    </div>

                    {/* Footer Strip */}
                    <div className="relative z-10 flex justify-between items-center pt-1.5 border-t border-white/10 text-[7.5px] font-bold">
                      <span className={`uppercase tracking-wider ${design.accent}`}>
                        {roleMeta.permission}
                      </span>
                      <span className="text-white/60 font-mono uppercase">
                        Helpline: {helplinePhone}
                      </span>
                    </div>
                  </>
                ) : (
                  /* BACK SIDE OF IDENTITY CARD */
                  <>
                    <div className="relative z-10 flex items-center justify-between border-b border-white/15 pb-2">
                      <div>
                        <p className={`text-[9px] font-black uppercase tracking-[0.2em] ${design.accent}`}>
                          {libraryName} · BACK VERIFICATION
                        </p>
                        <p className="text-[7px] font-mono text-white/60">
                          ISSUED TO: {user.name.toUpperCase()} (@{user.username || memberCode})
                        </p>
                      </div>
                      <span className="px-2 py-0.5 rounded bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 text-[7.5px] font-black uppercase">
                        {passMetrics.isExpired ? 'RENEWAL DUE' : 'ACTIVE PASS'}
                      </span>
                    </div>

                    <div className="relative z-10 grid grid-cols-12 gap-3 items-center py-2 flex-1 min-h-0">
                      <div className="col-span-4 flex flex-col items-center gap-1">
                        <div className="bg-white p-1.5 rounded-xl shadow-md">
                          <OfflineQrImg
                            value={`S100-MEMBER-${user.id || user.phone}`}
                            size={220}
                            margin={1}
                            className="w-16 h-16 sm:w-20 sm:h-20 object-contain"
                            alt="Verification QR"
                          />
                        </div>
                        <span className="text-[6.5px] font-mono text-white/70">SCAN FOR AUDIT</span>
                      </div>

                      <div className="col-span-8 space-y-2 text-[8.5px]">
                        <div className="p-2 rounded-xl bg-black/35 border border-white/10 space-y-1">
                          <p className="text-[7px] font-black uppercase text-white/50 tracking-wider">
                            Membership Guidelines & Terms
                          </p>
                          <ul className="space-y-0.5 text-white/85 list-disc pl-3 leading-snug">
                            <li>Keep pass accessible inside reading cabins at all times.</li>
                            <li>Strict silence & headphone discipline required.</li>
                            <li>Renew plan on or before expiry date to keep seat lock.</li>
                          </ul>
                        </div>

                        <div className="grid grid-cols-2 gap-2 font-mono text-[8px]">
                          <div className="p-1.5 rounded-lg bg-black/30 border border-white/10">
                            <span className="text-[6px] text-white/50 uppercase block">Valid Period</span>
                            <span className="font-bold text-white tabular-nums">
                              {passMetrics.startStr ? formatIST(passMetrics.startStr, { dateOnly: true }) : 'Active'} → {passMetrics.endStr ? formatIST(passMetrics.endStr, { dateOnly: true }) : 'Open'}
                            </span>
                          </div>
                          <div className="p-1.5 rounded-lg bg-black/30 border border-white/10">
                            <span className="text-[6px] text-white/50 uppercase block">Desk Contact</span>
                            <span className="font-bold text-cyan-300 tabular-nums">{helplinePhone}</span>
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="relative z-10 flex items-center justify-between pt-1.5 border-t border-white/10 text-[7px] font-mono text-white/60">
                      <span>NON-TRANSFERABLE DIGITAL IDENTITY</span>
                      <span>UID: #{memberCode}</span>
                    </div>
                  </>
                )}
              </div>
            </div>

            {/* Quick Action Grid */}
            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                onClick={handleDownloadJPG}
                disabled={isGeneratingJPG}
                className="min-h-[44px] py-2.5 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-black text-[11px] uppercase tracking-wider shadow-sm transition-all flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-40 whitespace-nowrap"
              >
                {isGeneratingJPG ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
                <span>Save JPG</span>
              </button>
              <button
                type="button"
                onClick={handlePrintCard}
                className="min-h-[44px] py-2.5 px-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-black text-[11px] uppercase tracking-wider transition-all flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shadow-sm"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Direct Print</span>
              </button>
            </div>
          </div>
        </div>

        {/* Right Col: Verified Receipt & Billing Vault */}
        <div className="lg:col-span-6 space-y-3">
          <div className="p-3.5 sm:p-5 rounded-2xl sm:rounded-3xl border bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 shadow-sm space-y-3">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <h3 className="text-xs font-black uppercase tracking-wider text-slate-900 dark:text-white flex items-center gap-1.5">
                <Receipt className="w-4 h-4 text-emerald-500" />
                Verified Receipt & Billing Vault
              </h3>
              <span className="text-[10px] font-black px-2.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20 tabular-nums">
                {filteredBookings.length} / {myBookings.length} Receipts
              </span>
            </div>

            {myBookings.length > 0 && (
              <div className="flex flex-col sm:flex-row gap-2">
                <div className="relative flex-1">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={receiptSearch}
                    onChange={e => setReceiptSearch(e.target.value)}
                    placeholder="Search receipt #, mode, or plan..."
                    className="w-full pl-8 pr-3 py-2 rounded-xl text-xs font-bold bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white outline-none focus:border-indigo-500"
                  />
                </div>
                <div className="flex p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                  {(['ALL', 'APPROVED', 'PENDING'] as const).map(st => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setReceiptStatusFilter(st)}
                      className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase cursor-pointer transition-all whitespace-nowrap ${
                        receiptStatusFilter === st
                          ? 'bg-indigo-600 text-white shadow-xs'
                          : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {st === 'PENDING' ? 'Due/Pend' : st}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="space-y-2.5 max-h-[430px] overflow-y-auto custom-scrollbar pr-1">
              {filteredBookings.length > 0 ? (
                filteredBookings.map((b) => {
                  const totalFee = Number((b as any).totalAmount || b.amount || 0);
                  const paidAmt = Number((b as any).paidAmount !== undefined ? (b as any).paidAmount : b.amount || 0);
                  const dueAmt = Math.max(0, totalFee - paidAmt);

                  return (
                    <div
                      key={b.id}
                      className="p-3 rounded-xl border bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 shadow-xs hover:border-indigo-400/50 transition-all flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-12 h-12 rounded-lg bg-white p-1 shadow-xs border border-slate-200 shrink-0 flex items-center justify-center">
                          <OfflineQrImg
                            value={`S100-RECEIPT-${b.receiptNo || b.id}`}
                            size={250}
                            margin={1}
                            className="w-full h-full object-contain"
                            alt="Receipt QR"
                          />
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <p className="text-xs font-black text-slate-900 dark:text-white uppercase truncate tabular-nums">
                              Receipt #{b.receiptNo || b.id.slice(0, 8)}
                            </p>
                            <span className={`px-1.5 py-0.5 rounded text-[9px] font-black uppercase ${
                              b.status === 'APPROVED' ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400' : 'bg-amber-500/10 text-amber-600'
                            }`}>
                              {b.status}
                            </span>
                            {dueAmt > 0 && (
                              <span className="px-1.5 py-0.5 rounded text-[9px] font-black uppercase bg-rose-500/15 text-rose-600 dark:text-rose-400 tabular-nums">
                                Due ₹{dueAmt}
                              </span>
                            )}
                          </div>
                          <p className="text-[10px] font-bold text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                            {formatIST(b.startDate, { dateOnly: true })} → {formatIST(b.endDate, { dateOnly: true })} · {b.paymentMode || 'CASH'}
                          </p>
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <p className="text-sm font-black text-slate-900 dark:text-white font-mono tabular-nums">
                          ₹{paidAmt.toLocaleString('en-IN')}
                        </p>
                        <button
                          type="button"
                          onClick={() => copyToClipboard(String(b.receiptNo || b.id), b.id)}
                          className="text-[9px] font-bold text-indigo-600 dark:text-cyan-400 hover:underline flex items-center justify-end gap-1 mt-0.5 ml-auto cursor-pointer"
                        >
                          {copiedReceiptId === b.id ? (
                            <>
                              <Check className="w-2.5 h-2.5 text-emerald-500" /> Copied
                            </>
                          ) : (
                            <>
                              <Copy className="w-2.5 h-2.5" /> Copy #
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  );
                })
              ) : (
                <div className="py-12 text-center text-slate-400 space-y-2 border border-dashed rounded-xl border-slate-200 dark:border-slate-800">
                  <FileText className="w-8 h-8 mx-auto opacity-30" />
                  <p className="text-xs font-black uppercase tracking-wider">No Matching Receipts</p>
                  <p className="text-[10px] font-medium text-slate-500">
                    आपकी फीस रसीद यहाँ स्वतः प्रमाणित होकर दिखाई देगी।
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>

      </div>
    </div>
  );
};

export default IdentityReceiptView;

