import React, { useMemo } from 'react';
import { 
  ShieldCheck, AlertCircle, RefreshCw, Clock, PlusCircle, UserPlus,
  Terminal, Cpu, HardDrive, QrCode, Lock, Shield, Layers, Calendar, User as UserIcon,
  Crown, Sparkles, Award, Phone, Mail, MapPin, CheckCircle2, Armchair,
  IndianRupee, Hash, Check, XCircle, FileSpreadsheet, BadgePercent, Wifi
} from 'lucide-react';
import { Booking, User, AppSettings, Seat } from './types';
import { formatIST, AppTheme } from './UI';
import { formatCleanSeatNumber, resolveMemberSeatWithHistory } from './src/utils/seatHelper';
import { MockDb } from './services/mockDb';
import {
  getBookingPaidAmount,
  getBookingTotalFee,
  getBookingDueAmount,
  getBookingInstallmentBreakdown,
  getBookingCashCollected,
  getBookingOnlineCollected
} from './src/utils/bookingHelper';
import { formatRawINR } from './src/utils/currencyHelper';
import { openStudentPhotoLightbox } from './src/components/StudentPhotoLightboxModal';
import { convertGoogleDriveUrlToDirect } from './src/utils/studentPhotoHelper';
import OfflineQrImg from './src/components/OfflineQrImg';

/**
 * High-Definition Scalable Vector Barcode (Code-128 Pattern)
 */
const BarcodeSvg: React.FC<{ value: string; className?: string }> = ({ value, className = '' }) => {
  const bars = useMemo(() => {
    const str = String(value || 'REC1001').toUpperCase();
    const pattern: number[] = [2, 1, 1, 2];
    for (let i = 0; i < str.length; i++) {
      const code = (str.charCodeAt(i) % 4) + 1;
      pattern.push(code, 1, ((code + 1) % 3) + 1, 1);
    }
    pattern.push(2, 1, 1, 2);
    return pattern;
  }, [value]);

  return (
    <div className={`flex flex-col items-end ${className}`}>
      <svg className="h-6 w-32 max-w-full opacity-85" viewBox="0 0 110 24" preserveAspectRatio="none">
        {bars.map((w, idx) => {
          const x = bars.slice(0, idx).reduce((a, b) => a + b * 1.8, 1);
          return idx % 2 === 0 ? (
            <rect key={idx} x={x} y="1" width={w * 1.4} height="22" fill="currentColor" />
          ) : null;
        })}
      </svg>
      <span className="font-mono text-[7px] tracking-widest uppercase opacity-70 font-black block mt-0.5">
        *{value}*
      </span>
    </div>
  );
};

interface ReceiptContentProps {
  booking: Booking;
  user: User;
  users?: User[];
  seats?: Seat[];
  appSettings: AppSettings | null;
  receiptStyle?: any;
  isExpired?: boolean;
  approver?: string;
  theme?: AppTheme;
}

const ReceiptContent: React.FC<ReceiptContentProps> = ({ 
  booking, user, users = [], seats = [], appSettings, receiptStyle, isExpired: propIsExpired, approver: propApprover, theme = 'STANDARD' 
}) => {
  const isCancelled = booking?.status === 'CANCELLED';
  const isExtension = Boolean(booking?.id && typeof booking.id === 'string' && booking.id.startsWith('b-ext-'));
  
  const isExpired = useMemo(() => {
    if (propIsExpired !== undefined) return propIsExpired;
    if (booking?.status === 'EXPIRED') return true;
    const now = new Date();
    const end = booking?.endDate ? new Date(booking.endDate) : now;
    return !isNaN(end.getTime()) ? now > end : false;
  }, [propIsExpired, booking?.status, booking?.endDate]);

  const type = isCancelled ? 'CANCELLED' : (isExpired ? 'EXPIRED' : (isExtension ? 'EXTENSION' : (booking.bookingType || 'NEW')));

  const isRoyal = theme === 'ROYAL';
  const isLuxury = theme === 'LUXURY';
  const isDark = theme === 'DARK';
  const isStandard = theme === 'STANDARD' || (!isRoyal && !isLuxury && !isDark);

  const approver = useMemo(() => {
    if (propApprover) return propApprover;
    if (!booking.approvedBy) return 'Management Authority';
    return users.find(u => u.id === booking.approvedBy)?.name || 'Authorized Administrator';
  }, [propApprover, booking.approvedBy, users]);

  // Unified visual theme styling matrix with high contrast and crystal clear typography
  const styles = useMemo(() => {
    if (isRoyal) {
      return {
        themeKey: 'ROYAL',
        containerBg: 'bg-[#001438]',
        containerBorder: 'border-2 sm:border-[3px] border-[#D4AF37]',
        cornerColor: 'border-[#D4AF37]',
        headerText: 'text-[#FFF9E6]',
        accentText: 'text-[#D4AF37]',
        mutedText: 'text-[#E5D7B3]',
        cardBg: 'bg-[#000d26]',
        cardBorder: 'border border-[#D4AF37]/35',
        subCardBg: 'bg-[#001a47]',
        tableHeaderBg: 'bg-[#001c4d]',
        tableRowEvenBg: 'bg-[#001130]/60',
        tableText: 'text-[#F5F0DC]',
        badgeText: 'text-[#001438]',
        badgeBg: 'bg-[#D4AF37] font-black',
        statusBg: isCancelled ? 'bg-rose-600 text-white' : isExpired ? 'bg-amber-600 text-white' : 'bg-[#D4AF37] text-[#001438]',
        sealBorder: 'border-[#D4AF37]',
        sealText: 'text-[#D4AF37]',
        labelPrefix: 'ROYAL STUDY REGISTRY',
        subtext: 'Official Regal Study Space Allocation',
        watermarkText: 'REGAL ACCESS'
      };
    } else if (isLuxury) {
      return {
        themeKey: 'LUXURY',
        containerBg: 'bg-[#0d0d11]',
        containerBorder: 'border-2 sm:border-[3px] border-amber-500/50',
        cornerColor: 'border-amber-400',
        headerText: 'text-amber-50',
        accentText: 'text-amber-400',
        mutedText: 'text-neutral-300',
        cardBg: 'bg-[#15151c]',
        cardBorder: 'border border-amber-500/30',
        subCardBg: 'bg-[#1b1b24]',
        tableHeaderBg: 'bg-[#20202c]',
        tableRowEvenBg: 'bg-[#121218]/80',
        tableText: 'text-neutral-100',
        badgeText: 'text-neutral-950',
        badgeBg: 'bg-amber-400 font-black',
        statusBg: isCancelled ? 'bg-rose-600 text-white' : isExpired ? 'bg-amber-600 text-white' : 'bg-amber-500 text-neutral-950',
        sealBorder: 'border-amber-400',
        sealText: 'text-amber-400',
        labelPrefix: 'LUXURY PLATINUM DOCKET',
        subtext: 'Bespoke Premium Workspace Allocation',
        watermarkText: 'PLATINUM'
      };
    } else if (isDark) {
      return {
        themeKey: 'DARK',
        containerBg: 'bg-[#0b0f19]',
        containerBorder: 'border-2 sm:border-[3px] border-slate-700',
        cornerColor: 'border-cyan-400',
        headerText: 'text-white',
        accentText: 'text-cyan-400',
        mutedText: 'text-slate-300',
        cardBg: 'bg-[#111827]',
        cardBorder: 'border border-slate-700',
        subCardBg: 'bg-[#1f2937]',
        tableHeaderBg: 'bg-[#1e293b]',
        tableRowEvenBg: 'bg-[#0f172a]/60',
        tableText: 'text-slate-100',
        badgeText: 'text-slate-950',
        badgeBg: 'bg-cyan-400 font-black',
        statusBg: isCancelled ? 'bg-rose-600 text-white' : isExpired ? 'bg-red-600 text-white' : 'bg-emerald-500 text-slate-950',
        sealBorder: 'border-cyan-400',
        sealText: 'text-cyan-400',
        labelPrefix: 'SECURE INTELLIGENCE REGISTRY',
        subtext: 'Standard High-Performance Study Berth',
        watermarkText: 'VERIFIED'
      };
    } else {
      // STANDARD - Crisp Clean High Contrast Light Mode with Executive Shine
      return {
        themeKey: 'STANDARD',
        containerBg: 'bg-white',
        containerBorder: 'border-2 sm:border-[3px] border-indigo-600/80',
        cornerColor: 'border-indigo-600',
        headerText: 'text-slate-900',
        accentText: 'text-indigo-700',
        mutedText: 'text-slate-600',
        cardBg: 'bg-slate-50',
        cardBorder: 'border border-slate-200',
        subCardBg: 'bg-white',
        tableHeaderBg: 'bg-indigo-50/80',
        tableRowEvenBg: 'bg-slate-50/70',
        tableText: 'text-slate-800',
        badgeText: 'text-white',
        badgeBg: 'bg-indigo-700 font-black',
        statusBg: isCancelled ? 'bg-rose-600 text-white' : isExpired ? 'bg-rose-600 text-white' : 'bg-emerald-600 text-white',
        sealBorder: 'border-indigo-600',
        sealText: 'text-indigo-700',
        labelPrefix: 'OFFICIAL LIBRARY RECEIPT',
        subtext: 'Official Library Study Seat Allotment',
        watermarkText: 'OFFICIAL'
      };
    }
  }, [isRoyal, isLuxury, isDark, isCancelled, isExpired]);

  // Advanced Seat Resolution: Accurately detect Current seat, Temporary seat pass, or Last Used (Old/Historical) seat
  const resolvedSeatInfo = useMemo(() => {
    const seatHistoryList = MockDb.getSeatHistory();
    const pmSeatHistoryList = MockDb.getPmSeatHistory();
    return resolveMemberSeatWithHistory(user?.id || booking?.userId, {
      booking,
      user,
      seatsList: seats,
      seatHistoryList,
      pmSeatHistoryList
    });
  }, [user, booking, seats]);

  const allocatedSeat = useMemo(() => {
    const sId = booking.seatId;
    const sNum = (booking as any)?.seatNumber;
    return seats?.find(s => (sId && s.id === sId) || (sNum && s.seatNumber === sNum) || (resolvedSeatInfo.seatNumber && s.seatNumber === resolvedSeatInfo.seatNumber)) || null;
  }, [seats, booking.seatId, (booking as any)?.seatNumber, resolvedSeatInfo.seatNumber]);

  const isTemporaryMember = useMemo(() => {
    return booking.memberstypetp === 'TEMPORARY' ||
      booking.bookingType === 'TEMPORARY' ||
      (user as any)?.memberstypetp === 'TEMPORARY' ||
      Boolean((user as any)?.isTemporary) ||
      Boolean(allocatedSeat?.seattemporaryuserid && (allocatedSeat.seattemporaryuserid === user?.id || allocatedSeat.seattemporaryuserid === booking?.userId));
  }, [booking.memberstypetp, booking.bookingType, user, allocatedSeat]);

  // Calculate subscription duration in months
  const months = useMemo(() => {
    if (booking.durationMonths && booking.durationMonths > 0) {
      return booking.durationMonths;
    }
    const start = new Date(booking.startDate);
    const end = new Date(booking.endDate);
    const diffTime = Math.abs(end.getTime() - start.getTime());
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    if (diffDays <= 5) return 0; // Extension or brief duration
    const roughMonths = Math.round(diffDays / 30);
    return roughMonths > 0 ? roughMonths : 1;
  }, [booking.durationMonths, booking.startDate, booking.endDate]);

  // Determine normal unit base price
  const baseRate = useMemo(() => {
    if (allocatedSeat && allocatedSeat.price && allocatedSeat.price > 0) {
      return allocatedSeat.price;
    }
    const isTemp = booking.memberstypetp === 'TEMPORARY' || booking.bookingType === 'TEMPORARY';
    if (isTemp) {
      return appSettings?.temporarypricet || 400;
    } else {
      return appSettings?.permanentpricep || 400;
    }
  }, [allocatedSeat, booking.memberstypetp, booking.bookingType, appSettings]);

  // Auto calculate pricing breakdowns using full agreed fee & cumulative paid
  const pricingDetails = useMemo(() => {
    let m = months;
    if (m === 0) m = 1; // Fallback to 1 if short-term/extension

    const totalFee = getBookingTotalFee(booking);
    const paidAmount = getBookingPaidAmount(booking);

    let rate = baseRate;
    let standardTotal = rate * m;

    if (standardTotal < totalFee) {
      rate = Math.round(totalFee / m);
      standardTotal = totalFee;
    }

    const discount = Math.max(0, standardTotal - totalFee);

    return {
      months: m,
      rate,
      standardTotal,
      totalFee,
      paidAmount,
      discount
    };
  }, [months, baseRate, booking]);

  // Status Badge Label in bilingual Hindi/English
  const statusBadgeInfo = useMemo(() => {
    if (isCancelled) {
      return { text: 'CANCELLED / निरस्त', bg: 'bg-rose-600 text-white', icon: XCircle };
    }
    if (isExpired) {
      return { text: 'EXPIRED / समाप्त', bg: 'bg-rose-600 text-white', icon: AlertCircle };
    }
    if (isExtension) {
      return { text: 'EXTENSION / अवधि विस्तार', bg: 'bg-emerald-600 text-white', icon: PlusCircle };
    }
    if (booking.bookingType === 'RENEWAL') {
      return { text: 'RENEWAL / नवीनीकरण', bg: 'bg-indigo-600 text-white', icon: RefreshCw };
    }
    if (booking.bookingType === 'TEMPORARY') {
      return { text: 'TEMPORARY / अस्थायी पास', bg: 'bg-amber-600 text-white', icon: Clock };
    }
    return { text: 'PAID & ACTIVE / सक्रिय', bg: 'bg-emerald-600 text-white', icon: CheckCircle2 };
  }, [isCancelled, isExpired, isExtension, booking.bookingType]);

  const StatusIcon = statusBadgeInfo.icon;

  return (
    <div 
      id="receipt-printable-area" 
      className={`receipt-chamakdar-shell w-full max-w-[210mm] mx-auto ${styles.containerBg} p-4 sm:p-6 md:p-7 space-y-4 font-sans relative overflow-hidden select-none ${styles.containerBorder} rounded-2xl shadow-2xl transition-all`}
    >
      {/* Executive Chamakdar Foil Top & Bottom Ribbons */}
      <div className="receipt-chamakdar-ribbon absolute top-0 inset-x-0 h-2 pointer-events-none z-10" />
      <div className="receipt-chamakdar-ribbon absolute bottom-0 inset-x-0 h-1.5 pointer-events-none z-10 opacity-90" />

      {/* Chamakdar Sprinkler Star & Foil Glitter Accent Layer (Subtle edge & watermark placement for crisp readability) */}
      <svg
        aria-hidden="true"
        className="receipt-sprinkler-overlay absolute inset-0 w-full h-full pointer-events-none z-0 opacity-75"
        viewBox="0 0 800 1050"
        preserveAspectRatio="none"
      >
        <defs>
          <radialGradient id="sprinklerGold" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#fef08a" stopOpacity="0.95" />
            <stop offset="55%" stopColor="#f59e0b" stopOpacity="0.55" />
            <stop offset="100%" stopColor="#f59e0b" stopOpacity="0" />
          </radialGradient>
          <radialGradient id="sprinklerCyan" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#e0f2fe" stopOpacity="0.9" />
            <stop offset="55%" stopColor="#22d3ee" stopOpacity="0.45" />
            <stop offset="100%" stopColor="#06b6d4" stopOpacity="0" />
          </radialGradient>
        </defs>
        {/* Top corner and border sprinkler 4-point sparkles */}
        <path d="M46 28 L49 38 L59 41 L49 44 L46 54 L43 44 L33 41 L43 38 Z" fill="#f59e0b" opacity="0.65" />
        <path d="M752 34 L754.5 43 L763 45.5 L754.5 48 L752 57 L749.5 48 L741 45.5 L749.5 43 Z" fill="#22d3ee" opacity="0.65" />
        <path d="M688 94 L690 100 L696 102 L690 104 L688 110 L686 104 L680 102 L686 100 Z" fill="#fbbf24" opacity="0.6" />
        <path d="M114 88 L115.5 93 L120.5 94.5 L115.5 96 L114 101 L112.5 96 L107.5 94.5 L112.5 93 Z" fill="#10b981" opacity="0.55" />
        <path d="M38 520 L40.5 529 L49 531.5 L40.5 534 L38 543 L35.5 534 L27 531.5 L35.5 529 Z" fill="#f59e0b" opacity="0.45" />
        <path d="M764 560 L766.5 568 L774.5 570.5 L766.5 573 L764 581 L761.5 573 L753.5 570.5 L761.5 568 Z" fill="#38bdf8" opacity="0.45" />
        <path d="M58 986 L60.5 995 L69 997.5 L60.5 1000 L58 1009 L55.5 1000 L47 997.5 L55.5 995 Z" fill="#fbbf24" opacity="0.6" />
        <path d="M744 988 L746.5 996 L754.5 998.5 L746.5 1001 L744 1009 L741.5 1001 L733.5 998.5 L741.5 996 Z" fill="#10b981" opacity="0.6" />
        {/* Sprinkler confetti micro dots */}
        <circle cx="84" cy="34" r="3" fill="url(#sprinklerGold)" />
        <circle cx="145" cy="24" r="2.2" fill="#22d3ee" opacity="0.55" />
        <circle cx="240" cy="20" r="2" fill="#f59e0b" opacity="0.5" />
        <circle cx="385" cy="18" r="2.4" fill="#fbbf24" opacity="0.55" />
        <circle cx="520" cy="22" r="2" fill="#10b981" opacity="0.5" />
        <circle cx="640" cy="26" r="2.5" fill="#38bdf8" opacity="0.55" />
        <circle cx="718" cy="58" r="3.2" fill="url(#sprinklerCyan)" />
        <circle cx="26" cy="220" r="2.2" fill="#f59e0b" opacity="0.45" />
        <circle cx="776" cy="270" r="2.2" fill="#10b981" opacity="0.45" />
        <circle cx="22" cy="790" r="2.2" fill="#38bdf8" opacity="0.45" />
        <circle cx="778" cy="830" r="2.4" fill="#fbbf24" opacity="0.5" />
        <circle cx="180" cy="1028" r="2.5" fill="#f59e0b" opacity="0.55" />
        <circle cx="400" cy="1030" r="2.2" fill="#22d3ee" opacity="0.5" />
        <circle cx="615" cy="1026" r="2.6" fill="#fbbf24" opacity="0.55" />
        {/* Diagonal guilloche foil accent curves */}
        <path d="M0 78 Q 140 12 310 0" stroke="#f59e0b" strokeOpacity="0.16" strokeWidth="1.2" fill="none" />
        <path d="M490 1050 Q 660 1036 800 968" stroke="#06b6d4" strokeOpacity="0.16" strokeWidth="1.2" fill="none" />
      </svg>

      {/* Corner Ornaments */}
      <div className={`absolute top-0 left-0 w-6 h-6 sm:w-8 sm:h-8 border-t-4 border-l-4 ${styles.cornerColor} pointer-events-none z-10`}></div>
      <div className={`absolute top-0 right-0 w-6 h-6 sm:w-8 sm:h-8 border-t-4 border-r-4 ${styles.cornerColor} pointer-events-none z-10`}></div>
      <div className={`absolute bottom-0 left-0 w-6 h-6 sm:w-8 sm:h-8 border-b-4 border-l-4 ${styles.cornerColor} pointer-events-none z-10`}></div>
      <div className={`absolute bottom-0 right-0 w-6 h-6 sm:w-8 sm:h-8 border-b-4 border-r-4 ${styles.cornerColor} pointer-events-none z-10`}></div>

      {/* TOP HEADER SECTION */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 pb-3.5 border-b-2 border-slate-300/80 dark:border-slate-700/80">
        <div className="flex items-center gap-3.5">
          <div className={`w-12 h-12 sm:w-14 sm:h-14 rounded-2xl ${styles.cardBg} ${styles.cardBorder} flex items-center justify-center shadow-sm shrink-0 overflow-hidden`}>
            {isRoyal ? (
              <Crown className="w-7 h-7 text-[#D4AF37]" />
            ) : isLuxury ? (
              <Award className="w-7 h-7 text-amber-400" />
            ) : isDark ? (
              <Cpu className="w-7 h-7 text-cyan-400" />
            ) : (
              <ShieldCheck className="w-7 h-7 text-indigo-600" />
            )}
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className={`text-[9px] sm:text-[10px] font-black uppercase tracking-widest px-2.5 py-0.5 rounded-md ${styles.badgeBg} ${styles.badgeText}`}>
                {styles.labelPrefix}
              </span>
              <span className={`text-[10px] font-bold ${styles.mutedText}`}>
                पुस्तकालय शुल्क रसीद
              </span>
            </div>
            <h1 className={`text-xl sm:text-2xl md:text-[26px] font-black uppercase tracking-tight leading-tight mt-1 ${styles.headerText}`}>
              {appSettings?.app_name || 'SUPER 100'} <span className={styles.accentText}>SMART LIBRARY</span>
            </h1>
            <p className={`text-[10px] sm:text-[11px] font-semibold mt-0.5 flex items-center gap-3 ${styles.mutedText} flex-wrap`}>
              <span className="flex items-center gap-1 tabular-nums">
                <Phone className="w-3 h-3 text-indigo-500" /> +91 {appSettings?.owner_contact_phone || '9876543210'}
              </span>
              <span className="flex items-center gap-1">
                <Mail className="w-3 h-3 text-indigo-500" /> {appSettings?.developer_email || 'support@super100.com'}
              </span>
            </p>
          </div>
        </div>

        {/* Receipt Number & Date Block with Scalable Barcode */}
        <div className={`sm:text-right w-full sm:w-auto flex sm:flex-col justify-between items-end sm:items-end p-2.5 sm:p-3 rounded-xl ${styles.cardBg} ${styles.cardBorder} gap-1.5`}>
          <div className="text-left sm:text-right">
            <span className={`text-[8.5px] font-black uppercase tracking-widest block ${styles.mutedText}`}>
              RECEIPT NO / रसीद संख्या
            </span>
            <span className={`text-lg sm:text-xl font-black ${styles.accentText} tracking-tight font-mono tabular-nums`}>
              {String(booking.id || '').startsWith('b-ext-') ? 'EXT-' : '#'}{booking.receiptNo || String(booking.id || '').slice(-6).toUpperCase()}
            </span>
          </div>

          {/* Code-128 Dynamic Barcode */}
          <BarcodeSvg 
            value={booking.receiptNo || String(booking.id || '').slice(-8).toUpperCase()} 
            className={styles.accentText}
          />

          <div className="text-right mt-0.5">
            <span className={`text-[8px] font-black uppercase tracking-wider block ${styles.mutedText}`}>
              ISSUED ON (IST)
            </span>
            <span className={`text-[11px] sm:text-xs font-bold font-mono tabular-nums ${styles.headerText} block`}>
              {formatIST(booking.timestamp || booking.startDate, { dateOnly: true })}
              {(booking.timestamp || booking.onlineTime || booking.transactionTime) && (
                <span className={`ml-1.5 text-[9.5px] ${styles.accentText}`}>
                  {booking.onlineTime || formatIST(booking.timestamp || booking.startDate, { timeOnly: true })} IST
                </span>
              )}
            </span>
          </div>
        </div>
      </div>

      {/* STATUS & AT-A-GLANCE STRIP */}
      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-stretch">
        <div className={`sm:col-span-7 px-3.5 py-2 rounded-xl flex items-center justify-between shadow-xs ${statusBadgeInfo.bg}`}>
          <div className="flex items-center gap-2">
            <StatusIcon className="w-4 h-4 shrink-0" />
            <span className="text-xs font-black uppercase tracking-wider">
              STATUS: {statusBadgeInfo.text}
            </span>
          </div>
          <span className="text-[10px] font-mono font-bold tracking-wider opacity-90 truncate ml-2">
            {booking.receiptBookName || 'MAIN REGISTRY'}
          </span>
        </div>

        <div className={`sm:col-span-5 px-3 py-2 rounded-xl border ${styles.cardBorder} ${styles.subCardBg} flex items-center justify-between gap-2 text-xs`}>
          <div className="min-w-0">
            <span className={`text-[8px] font-black uppercase tracking-widest block ${styles.mutedText}`}>
              TOTAL PAID / कुल भुगतान
            </span>
            <span className="text-sm font-black font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
              ₹{formatRawINR(getBookingPaidAmount(booking))}
              {getBookingDueAmount(booking) > 0 && (
                <span className="ml-1.5 text-[10px] text-amber-600 dark:text-amber-400">
                  (Due: ₹{formatRawINR(getBookingDueAmount(booking))})
                </span>
              )}
            </span>
          </div>
          <span className={`text-[9px] font-black uppercase px-2 py-0.5 rounded-md border ${styles.cardBorder} ${styles.accentText} shrink-0`}>
            {booking.paymentMode || 'CASH'}
          </span>
        </div>
      </div>

      {/* OFFICIAL 5G WI-FI ACCESS STRIP */}
      {appSettings?.wifiConfig?.ssid && (
        <div className={`p-2.5 sm:p-3 rounded-xl border ${styles.cardBorder} ${styles.subCardBg} flex items-center justify-between gap-3 text-xs`}>
          <div className="flex items-center gap-2.5">
            <div className="p-1.5 rounded-lg bg-teal-500/15 text-teal-600 dark:text-teal-400 shrink-0">
              <Wifi className="w-4 h-4" />
            </div>
            <div>
              <span className={`text-[8.5px] font-black uppercase tracking-wider block ${styles.accentText}`}>
                OFFICIAL STUDY 5G WI-FI ACCESS (वाईफाई विवरण)
              </span>
              <p className={`text-xs font-mono font-bold ${styles.headerText}`}>
                SSID: <span className="text-teal-600 dark:text-teal-400 font-black">{appSettings.wifiConfig.ssid}</span>
                {' '}• PASS: <span className="font-mono font-black select-all">{appSettings.wifiConfig.password}</span>
              </p>
            </div>
          </div>
          <span className={`text-[9px] font-mono ${styles.mutedText} hidden sm:inline`}>
            {appSettings.wifiConfig.speedBandwidth || 'High-Speed Fiber'}
          </span>
        </div>
      )}

      {/* MEMBER & ALLOCATION TWO-COLUMN DOSSIER */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        {/* Left: Member Details with Student Passport Photo */}
        <div className={`p-3.5 sm:p-4 rounded-xl ${styles.cardBg} ${styles.cardBorder} space-y-2`}>
          <div className="flex items-center justify-between border-b pb-1.5 border-slate-200 dark:border-slate-800">
            <span className={`text-[9.5px] font-black uppercase tracking-wider flex items-center gap-1.5 ${styles.accentText}`}>
              <UserIcon className="w-3.5 h-3.5" /> MEMBER DETAILS / सदस्य का विवरण
            </span>
            <span className="text-[9px] font-mono font-bold px-1.5 py-0.2 rounded bg-indigo-500/10 text-indigo-500">
              ID: @{user.username || String(user.id || '').slice(-6)}
            </span>
          </div>

          <div className="flex gap-3 sm:gap-4 items-start pt-1">
            {/* Student Passport Photo Box (35mm x 45mm ratio) */}
            <div 
              onClick={() => {
                if (user.photoUrl) {
                  openStudentPhotoLightbox({
                    photoUrl: user.photoUrl,
                    studentName: user.name,
                    studentPhone: user.phone,
                    user: user,
                    seatNumber: booking.seatNumber || (user as any).assignedSeat,
                    cabinId: (booking as any).cabinId || (user as any).cabinId,
                    shiftName: booking.shift || (user as any).shift,
                    timeSlot: booking.timeSlot || (user as any).timeSlot,
                    expiryDate: booking.endDate || (user as any).expiryDate,
                    paidAmount: getBookingPaidAmount(booking),
                    totalAmount: getBookingTotalFee(booking),
                    dueAmount: getBookingDueAmount(booking),
                    receiptNo: booking.receiptNo,
                    booking: booking
                  });
                }
              }}
              title={user.photoUrl ? 'Click to view large photo' : ''}
              className={`relative shrink-0 w-16 h-20 sm:w-20 sm:h-24 rounded-lg overflow-hidden border-2 border-slate-300 dark:border-slate-700 shadow-sm bg-slate-100 dark:bg-slate-800 flex flex-col items-center justify-center ${
                user.photoUrl ? 'cursor-pointer hover:scale-105 transition-all' : ''
              }`}
            >
              {user.photoUrl ? (
                <img 
                  src={convertGoogleDriveUrlToDirect(user.photoUrl)} 
                  alt={user.name} 
                  className="w-full h-full object-cover select-none"
                  referrerPolicy="no-referrer"
                />
              ) : (
                <div className="text-center p-1 text-slate-400 dark:text-slate-500">
                  <UserIcon className="w-6 h-6 sm:w-8 sm:h-8 mx-auto" />
                  <span className="text-[7px] font-black uppercase tracking-wider block mt-0.5">PHOTO</span>
                </div>
              )}
              <div className="absolute bottom-0 inset-x-0 bg-black/70 backdrop-blur-xs py-0.5 text-center">
                <span className="text-[6px] sm:text-[7px] font-black text-white uppercase tracking-widest block leading-none">
                  {user.photoUrl ? 'VERIFIED' : 'PASSPORT'}
                </span>
              </div>
            </div>

            {/* Member Parameters */}
            <div className="flex-1 min-w-0 space-y-1.5 text-xs sm:text-[13px]">
              <div className="flex justify-between items-baseline">
                <span className={`font-medium ${styles.mutedText}`}>Student / नाम:</span>
                <span className={`font-black text-xs sm:text-sm uppercase ${styles.headerText} truncate max-w-[140px] text-right`}>
                  {user.name}
                </span>
              </div>
              <div className="flex justify-between items-center">
                <span className={`font-medium ${styles.mutedText}`}>Mobile / मोबाइल:</span>
                <span className={`font-bold font-mono text-[11px] sm:text-xs ${styles.headerText}`}>
                  +91 {user.phone || 'N/A'}
                </span>
              </div>
              {user.fatherName && (
                <div className="flex justify-between items-center">
                  <span className={`font-medium ${styles.mutedText}`}>Father / पिता:</span>
                  <span className={`font-bold text-[11px] sm:text-xs ${styles.headerText} truncate max-w-[130px] text-right`}>
                    {user.fatherName}
                  </span>
                </div>
              )}
              <div className="flex justify-between items-center">
                <span className={`font-medium ${styles.mutedText}`}>Type / श्रेणी:</span>
                <span className={`font-black uppercase px-2 py-0.5 rounded text-[9.5px] ${
                  booking.bookingType === 'TEMPORARY' ? 'bg-amber-500/20 text-amber-500' : 'bg-emerald-500/20 text-emerald-600'
                }`}>
                  {booking.memberstypetp || booking.bookingType || 'PERMANENT'}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Right: Seat & Validity Allotment */}
        <div className={`p-3.5 sm:p-4 rounded-xl ${styles.cardBg} ${styles.cardBorder} space-y-2`}>
          <div className="flex items-center justify-between border-b pb-1.5 border-slate-200 dark:border-slate-800">
            <span className={`text-[9.5px] font-black uppercase tracking-wider flex items-center gap-1.5 ${styles.accentText}`}>
              <Armchair className="w-3.5 h-3.5" /> SEAT & TIMING / सीट व समय
            </span>
            <span className="text-[9px] font-bold px-1.5 py-0.2 rounded bg-emerald-500/10 text-emerald-600">
              ALLOTTED
            </span>
          </div>

          <div className="space-y-1.5 text-xs sm:text-[13px]">
            <div className="flex justify-between items-center">
              <span className={`font-medium ${styles.mutedText}`}>
                {isExpired || resolvedSeatInfo.isHistorical 
                  ? 'Last Used Seat (पूर्व सीट):' 
                  : isTemporaryMember 
                    ? 'Temporary Seat (अस्थायी सीट):' 
                    : 'Allocated Seat / सीट:'}
              </span>
              {(() => {
                const cleanNum = formatCleanSeatNumber(
                  allocatedSeat?.seatNumber || resolvedSeatInfo.seatNumber || booking.seatNumber || booking.seatId,
                  seats
                );
                const cabinNum = String(allocatedSeat?.cabinId || resolvedSeatInfo.cabinId || (booking as any)?.cabinId || '').replace(/^CABIN-/i, '');
                const hasValidSeat = Boolean(cleanNum && cleanNum !== '0' && cleanNum !== 'NO_SEAT');

                if (hasValidSeat) {
                  return (
                    <div className="flex items-center gap-1.5 flex-wrap justify-end">
                      <span className={`font-black text-xs sm:text-sm px-2.5 py-0.5 rounded flex items-center gap-1 shadow-sm ${
                        isTemporaryMember 
                          ? 'bg-amber-500 text-slate-950 font-black' 
                          : isExpired || resolvedSeatInfo.isHistorical
                            ? 'bg-slate-800 text-amber-300 border border-amber-400/40'
                            : isRoyal 
                              ? 'bg-[#D4AF37]/20 text-[#D4AF37] border border-[#D4AF37]/40' 
                              : isLuxury 
                                ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40' 
                                : 'bg-indigo-600 text-white'
                      }`}>
                        <Armchair className="w-3.5 h-3.5" />
                        <span>{cabinNum ? `Cabin ${cabinNum} • ` : ''}Seat #{cleanNum.replace(/^#/, '')}</span>
                      </span>
                      {isTemporaryMember && (
                        <span className="bg-amber-400 text-slate-950 px-1.5 py-0.2 rounded text-[7.5px] font-black uppercase tracking-tight">
                          Temporary Pass
                        </span>
                      )}
                      {(isExpired || resolvedSeatInfo.isHistorical) && (
                        <span className="bg-rose-500 text-white px-1.5 py-0.2 rounded text-[7.5px] font-black uppercase tracking-tight">
                          Last Used
                        </span>
                      )}
                    </div>
                  );
                }

                return (
                  <span className="font-bold text-slate-500 uppercase text-[11px] bg-slate-200 dark:bg-slate-800 px-2 py-0.5 rounded">
                    {resolvedSeatInfo.display || 'Roaming Seat'}
                  </span>
                );
              })()}
            </div>
            <div className="flex justify-between items-center">
              <span className={`font-medium ${styles.mutedText}`}>Shift / Slot / समय:</span>
              <span className={`font-bold ${styles.headerText}`}>
                {booking.slotTime || booking.shiftType || 'Full Day (24x7)'}
              </span>
            </div>
            <div className="flex justify-between items-center pt-0.5">
              <span className={`font-medium ${styles.mutedText}`}>Valid From / प्रारंभ:</span>
              <span className="font-mono font-black text-emerald-600 dark:text-emerald-400">
                {formatIST(booking.startDate, { dateOnly: true })}
              </span>
            </div>
            <div className="flex justify-between items-center">
              <span className={`font-medium ${styles.mutedText}`}>Valid Upto / समाप्ति:</span>
              <span className={`font-mono font-black ${isExpired ? 'text-rose-600' : isRoyal ? 'text-[#D4AF37]' : isLuxury ? 'text-amber-400' : 'text-indigo-600'}`}>
                {formatIST(booking.endDate, { dateOnly: true })}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* ITEMIZED FINANCIAL STATEMENT TABLE */}
      <div className={`rounded-xl overflow-hidden ${styles.cardBorder} ${styles.cardBg}`}>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className={`${styles.tableHeaderBg} border-b ${styles.cardBorder} text-[9px] sm:text-[11px] font-black uppercase tracking-wider ${styles.accentText}`}>
                <th className="py-2 sm:py-2.5 px-2.5 sm:px-4">PARTICULARS / सेवा विवरण</th>
                <th className="py-2 sm:py-2.5 px-1.5 sm:px-3 text-right">RATE</th>
                <th className="py-2 sm:py-2.5 px-1.5 sm:px-3 text-right">QTY</th>
                <th className="py-2 sm:py-2.5 px-2.5 sm:px-4 text-right">AMOUNT / राशि</th>
              </tr>
            </thead>
            <tbody className={`divide-y ${styles.cardBorder} text-xs sm:text-sm font-medium`}>
              <tr className={styles.tableRowEvenBg}>
                <td className="py-2.5 sm:py-3 px-2.5 sm:px-4">
                  <div className={`font-bold ${styles.headerText} text-[11.5px] sm:text-sm`}>
                    {booking.id.startsWith('b-ext-') 
                      ? 'Library Extension Study Berth Usage' 
                      : `Study Berth Membership - Cabin ${allocatedSeat?.cabinId || 'N/A'} • Seat ${formatCleanSeatNumber(allocatedSeat?.seatNumber || booking.seatId, seats) || 'N/A'}`}
                  </div>
                  <div className={`text-[9.5px] sm:text-[11px] font-normal ${styles.mutedText} mt-0.5`}>
                    Shift: {booking.slotTime || booking.shiftType || 'Full Day (24x7)'} • {booking.memberstypetp || booking.bookingType || 'Standard'}
                  </div>
                </td>
                <td className={`py-2.5 sm:py-3 px-1.5 sm:px-3 text-right font-mono ${styles.tableText} text-[11px] sm:text-xs`}>
                  ₹{pricingDetails.rate}<span className="text-[8px] opacity-60">/m</span>
                </td>
                <td className={`py-2.5 sm:py-3 px-1.5 sm:px-3 text-right font-mono ${styles.tableText} text-[11px] sm:text-xs`}>
                  {pricingDetails.months}M
                </td>
                <td className={`py-2.5 sm:py-3 px-2.5 sm:px-4 text-right font-mono font-bold ${styles.headerText} text-[12px] sm:text-sm`}>
                  ₹{pricingDetails.standardTotal}
                </td>
              </tr>

              {/* Offer / Discount Row if applicable */}
              {pricingDetails.discount > 0 && (
                <tr className="bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-bold">
                  <td className="py-2 sm:py-2.5 px-2.5 sm:px-4 text-[11px] sm:text-xs">
                    <span>Special Package Offer / विशेष छूट</span>
                    <span className="block text-[9px] font-normal opacity-80">Promotional Benefit Applied</span>
                  </td>
                  <td className="py-2 sm:py-2.5 px-1.5 sm:px-3 text-right font-mono text-[11px] sm:text-xs">-</td>
                  <td className="py-2 sm:py-2.5 px-1.5 sm:px-3 text-right text-[9px] uppercase font-mono">PROMO</td>
                  <td className="py-2 sm:py-2.5 px-2.5 sm:px-4 text-right font-mono text-[11px] sm:text-xs">
                    -₹{pricingDetails.discount}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* PAYMENT TRANSACTION AUDIT BAR */}
        {(() => {
          const cashTotal = getBookingCashCollected(booking);
          const onlineTotal = getBookingOnlineCollected(booking);
          const showSplitCols = booking.paymentMode === 'SPLIT' || (cashTotal > 0 && onlineTotal > 0);
          return (
            <div className={`p-3 sm:p-4 border-t ${styles.cardBorder} grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs`}>
              <div>
                <span className={`text-[9px] font-black uppercase tracking-wider block ${styles.mutedText}`}>
                  PAYMENT MODE / माध्यम
                </span>
                <span className={`font-black text-sm uppercase ${styles.accentText}`}>
                  {showSplitCols ? 'SPLIT (CASH + ONLINE)' : (booking.paymentMode || 'CASH')}
                </span>
              </div>

              {showSplitCols ? (
                <>
                  <div>
                    <span className={`text-[9px] font-black uppercase tracking-wider block ${styles.mutedText}`}>
                      CASH / नगद
                    </span>
                    <span className={`font-mono font-bold ${styles.headerText}`}>
                      ₹{formatRawINR(cashTotal)}
                    </span>
                  </div>
                  <div>
                    <span className={`text-[9px] font-black uppercase tracking-wider block ${styles.mutedText}`}>
                      ONLINE / ऑनलाइन
                    </span>
                    <span className={`font-mono font-bold ${styles.headerText}`}>
                      ₹{formatRawINR(onlineTotal)}
                    </span>
                  </div>
                </>
              ) : (
                <div className="col-span-1 sm:col-span-2">
                  <span className={`text-[9px] font-black uppercase tracking-wider block ${styles.mutedText}`}>
                    RECEIVED FROM / भुगतान कर्ता
                  </span>
                  <span className={`font-bold ${styles.headerText} truncate block`}>
                    {booking.paymentName || user.name}
                  </span>
                </div>
              )}

              <div className="text-left sm:text-right">
                <span className={`text-[9px] font-black uppercase tracking-wider block ${styles.mutedText}`}>
                  UPI / TXN REF / संदर्भ
                </span>
                <span className={`font-mono text-xs ${styles.headerText} truncate block`} title={booking.upiReference || 'N/A'}>
                  {(booking.paymentMode === 'ONLINE' || showSplitCols) ? (booking.upiReference || 'ONLINE VERIFIED') : 'CASH DESK'}
                </span>
              </div>
            </div>
          );
        })()}

        {/* TOTAL PAID HIGHLIGHT BAR */}
        {(() => {
          const paidAmt = getBookingPaidAmount(booking);
          const totalFee = getBookingTotalFee(booking);
          const dueAmt = getBookingDueAmount(booking);
          const breakdown = getBookingInstallmentBreakdown(booking);
          return (
            <div className={`p-3.5 sm:p-5 border-t-2 ${styles.cardBorder} flex justify-between items-center gap-3 ${styles.subCardBg}`}>
              <div>
                <span className={`text-xs sm:text-sm font-black uppercase tracking-wider block ${styles.accentText}`}>
                  {(breakdown.hasInstallments || dueAmt > 0)
                    ? 'TOTAL AMOUNT PAID TILL DATE (अब तक कुल जमा राशि)'
                    : 'TOTAL AMOUNT PAID (कुल भुगतान की गई राशि)'}
                </span>
                <span className={`text-[10px] sm:text-[11px] font-semibold ${styles.mutedText}`}>
                  Inclusive of all amenities, lighting, Wi-Fi & study space access.
                </span>
                {dueAmt > 0 && (
                  <span className="inline-block mt-1 px-2 py-0.5 rounded-md text-[10px] font-black bg-rose-500/15 text-rose-500 border border-rose-500/30">
                    ⚠️ शेष बकाया (Remaining Balance Due): ₹{formatRawINR(dueAmt)}
                  </span>
                )}
              </div>
              <div className="text-right shrink-0">
                <div className="flex items-baseline justify-end gap-1">
                  <span className={`text-sm font-mono font-bold ${styles.accentText}`}>INR</span>
                  <span className={`text-2xl sm:text-3xl md:text-4xl font-black ${styles.headerText} tracking-tight font-mono`}>
                    ₹{formatRawINR(paidAmt)}
                  </span>
                </div>
                {breakdown.isMulti && (
                  <span className="inline-block mt-0.5 px-2 py-0.5 rounded-md text-[10px] sm:text-[11px] font-mono font-black bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/25">
                    किश्त जोड़: {breakdown.expression} = ₹{formatRawINR(paidAmt)}
                  </span>
                )}
                {(breakdown.hasInstallments || totalFee > paidAmt) && (
                  <span className={`text-[10px] font-bold ${styles.mutedText} block mt-0.5`}>
                    कुल तय फीस (Total Plan Fee): ₹{formatRawINR(totalFee)}
                  </span>
                )}
              </div>
            </div>
          );
        })()}
      </div>

      {/* FEE INSTALLMENTS & DUES BREAKDOWN (किश्त विवरण जब तक पूरी नहीं होती) */}
      {(() => {
        const paidAmt = getBookingPaidAmount(booking);
        const totalFee = getBookingTotalFee(booking);
        const dueAmt = getBookingDueAmount(booking);
        const hasInstallmentData = booking.hasInstallments || dueAmt > 0 || (booking.installments && booking.installments.length > 0) || totalFee > paidAmt;

        if (!hasInstallmentData) return null;

        return (
          <div className={`rounded-xl overflow-hidden ${styles.cardBorder} ${
            dueAmt > 0 ? 'bg-amber-500/5 border-amber-500/40' : `${styles.cardBg}`
          } p-3.5 sm:p-4 space-y-3`}>
            <div className="flex items-center justify-between border-b pb-2 border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <span className={`p-1.5 rounded-lg ${
                  dueAmt > 0 ? 'bg-amber-500/15 text-amber-500' : 'bg-emerald-500/15 text-emerald-500'
                }`}>
                  <FileSpreadsheet className="w-4 h-4" />
                </span>
                <div>
                  <h5 className={`text-xs sm:text-sm font-black uppercase tracking-tight ${styles.headerText}`}>
                    FEE INSTALLMENT & BALANCE DOSSIER (किश्त एवं बकाया विवरण)
                  </h5>
                  <p className="text-[9.5px] font-semibold text-slate-500 dark:text-slate-400">
                    {dueAmt > 0
                      ? '⚠️ Partial payment receipt - Pending installment dues remaining'
                      : '✓ All fee installments have been cleared in full'}
                  </p>
                </div>
              </div>
              <span className={`text-[9px] sm:text-[10px] font-black uppercase px-2.5 py-0.5 rounded-full font-mono ${
                dueAmt > 0
                  ? 'bg-amber-500 text-slate-950 shadow-sm animate-pulse'
                  : 'bg-emerald-600 text-white'
              }`}>
                {dueAmt > 0 ? `किश्त शेष: ₹${formatRawINR(dueAmt)}` : 'FULL PAID (किश्त पूर्ण)'}
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3">
              <div className={`p-2 sm:p-2.5 rounded-lg ${styles.subCardBg} border ${styles.cardBorder}`}>
                <span className={`text-[8.5px] sm:text-[9.5px] font-black uppercase tracking-wider block ${styles.mutedText}`}>
                  TOTAL AGREED FEE (कुल तय शुल्क)
                </span>
                <span className={`text-sm sm:text-base font-black font-mono ${styles.headerText}`}>
                  ₹{formatRawINR(totalFee)}
                </span>
              </div>
              <div className={`p-2 sm:p-2.5 rounded-lg ${styles.subCardBg} border ${styles.cardBorder}`}>
                <span className={`text-[8.5px] sm:text-[9.5px] font-black uppercase tracking-wider block ${styles.mutedText}`}>
                  PAID TILL DATE (अब तक जमा)
                </span>
                <span className="text-sm sm:text-base font-black font-mono text-emerald-600 dark:text-emerald-400 block">
                  ₹{formatRawINR(paidAmt)}
                </span>
                {getBookingInstallmentBreakdown(booking).isMulti && (
                  <span className="text-[9.5px] font-mono font-bold text-emerald-600/80 dark:text-emerald-400/80 block">
                    ({getBookingInstallmentBreakdown(booking).expression})
                  </span>
                )}
              </div>
              <div className={`p-2 sm:p-2.5 rounded-lg border ${
                dueAmt > 0 ? 'bg-amber-500/15 border-amber-500/40 text-amber-600 dark:text-amber-400' : `${styles.subCardBg} ${styles.cardBorder}`
              }`}>
                <span className="text-[8.5px] sm:text-[9.5px] font-black uppercase tracking-wider block opacity-75">
                  BALANCE DUE (शेष बकाया)
                </span>
                <span className="text-sm sm:text-base font-black font-mono">
                  ₹{formatRawINR(dueAmt)}
                </span>
              </div>
              <div className={`p-2 sm:p-2.5 rounded-lg ${styles.subCardBg} border ${styles.cardBorder}`}>
                <span className={`text-[8.5px] sm:text-[9.5px] font-black uppercase tracking-wider block ${styles.mutedText}`}>
                  NEXT DUE DATE (किश्त अंतिम तिथि)
                </span>
                <span className={`text-xs sm:text-sm font-black font-mono ${
                  dueAmt > 0 && booking.nextDueDate && booking.nextDueDate < new Date().toISOString().split('T')[0]
                    ? 'text-rose-600 animate-pulse'
                    : styles.headerText
                }`}>
                  {dueAmt > 0 
                    ? (booking.nextDueDate ? formatIST(booking.nextDueDate, { dateOnly: true }) : 'Not Specified')
                    : 'N/A (Cleared)'}
                </span>
              </div>
            </div>

          {/* Payment promise or notes */}
          {booking.installmentNotes && (
            <div className="p-2 rounded-lg bg-amber-500/10 border border-amber-500/20 text-[10px] sm:text-[11px] text-amber-700 dark:text-amber-300">
              <span className="font-bold">Installment Terms / Note: </span>
              <span>{booking.installmentNotes}</span>
            </div>
          )}

          {/* Installment History Schedule (if multiple payments made) */}
          {booking.installments && booking.installments.length > 0 && (
            <div className="pt-2 border-t border-slate-200/60 dark:border-slate-800/60">
              <span className={`text-[9px] font-black uppercase tracking-wider block mb-1.5 ${styles.mutedText}`}>
                Installment Payment Logs / किश्त जमा विवरण इतिहास:
              </span>
              <div className="space-y-1">
                {booking.installments.map((inst, i) => {
                  const amt = Number(inst.paidAmount !== undefined ? inst.paidAmount : inst.amount || 0);
                  return (
                    <div key={inst.id || i} className={`p-1.5 sm:p-2 rounded-lg ${styles.subCardBg} border ${styles.cardBorder} flex justify-between items-center text-[10px] sm:text-[11px]`}>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono font-bold text-amber-500 bg-amber-500/10 px-1.5 py-0.2 rounded">
                          #{inst.installmentNumber || (i + 1)}
                        </span>
                        <span className={`font-semibold ${styles.headerText}`}>
                          {formatIST(inst.paidDate || inst.date || inst.dueDate, { dateOnly: true })}
                        </span>
                        <span className="text-[9px] uppercase font-bold opacity-75">
                          ({inst.paymentMode || 'CASH'})
                        </span>
                        {inst.recordedByName && (
                          <span className="text-[8.5px] opacity-70">
                            • By: {inst.recordedByName}
                          </span>
                        )}
                        {inst.notes && <span className="opacity-70 italic truncate max-w-[140px]">• {inst.notes}</span>}
                      </div>
                      <span className="font-mono font-black text-emerald-600 dark:text-emerald-400 shrink-0">
                        +₹{amt.toLocaleString()}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      );
    })()}

      {/* CANCELLATION DETAILS SECTION IF CANCELLED */}
      {isCancelled && (
        <div className="p-4 rounded-xl bg-rose-500/10 border-2 border-rose-500/40 text-rose-700 dark:text-rose-300 space-y-2">
          <div className="flex items-center justify-between border-b border-rose-500/30 pb-2">
            <div className="flex items-center gap-2">
              <span className="text-xs font-black uppercase tracking-wider flex items-center gap-1.5">
                <AlertCircle className="w-4 h-4" /> MEMBERSHIP TERMINATED / निरस्तीकरण विवरण
              </span>
              <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-rose-600 text-white font-mono shadow-sm">
                recieptstatus: cancel
              </span>
            </div>
            <span className="text-[10px] font-bold font-mono">
              {booking.cancelledAt ? formatIST(booking.cancelledAt) : 'N/A'}
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
            <div>
              <span className="font-bold opacity-75">Reason / कारण: </span>
              <span className="font-black">{booking.cancellationReason || 'Left Library / पुस्तकालय छोड़ दिया'}</span>
            </div>
            <div>
              <span className="font-bold opacity-75">Refund / वापसी राशि: </span>
              <span className="font-black font-mono">
                {booking.refundAmount && booking.refundAmount > 0 
                  ? `₹${booking.refundAmount} (${booking.refundPaymentMode || 'CASH'})` 
                  : '₹0 (No Refund)'}
              </span>
            </div>
            <div className="sm:text-right">
              <span className="font-bold opacity-75">Cancelled By: </span>
              <span className="font-black">{booking.cancelledByName || 'Admin Authority'}</span>
            </div>
          </div>
        </div>
      )}

      {/* FOOTER VERIFICATION DOCK — SLEEK ARCHITECTURAL DUAL SMART-PASS QR */}
      <div className={`pt-4 border-t-2 border-dashed ${isStandard ? 'border-slate-300' : 'border-slate-700'} grid grid-cols-1 sm:grid-cols-12 gap-3.5 items-center`}>
        {/* Dual Precision Smart-Pass QR Cards + Verification Seal */}
        <div className="sm:col-span-8 flex flex-col sm:flex-row items-center sm:items-stretch gap-3">
          <div className="grid grid-cols-2 gap-2.5 w-full sm:w-auto sm:flex sm:flex-row shrink-0">
            {/* SMART-PASS QR 1: OFFICIAL RECEIPT VERIFICATION */}
            <div className={`relative p-2 sm:p-2.5 rounded-2xl border transition-all w-full sm:w-[134px] overflow-hidden ${
              isRoyal
                ? 'bg-[#07183c] border-[#D4AF37]/60 text-[#FFF9E6]'
                : isLuxury
                  ? 'bg-[#17171f] border-amber-400/50 text-amber-50'
                  : isDark
                    ? 'bg-slate-900 border-emerald-500/40 text-white'
                    : 'bg-slate-900 border-slate-800 text-white'
            }`}>
              {/* Precision Finder Corner Ticks */}
              <div className={`absolute top-1.5 left-1.5 w-2.5 h-2.5 border-t-2 border-l-2 rounded-tl-sm ${isRoyal || isLuxury ? 'border-[#D4AF37]' : 'border-emerald-400'}`} />
              <div className={`absolute top-1.5 right-1.5 w-2.5 h-2.5 border-t-2 border-r-2 rounded-tr-sm ${isRoyal || isLuxury ? 'border-[#D4AF37]' : 'border-emerald-400'}`} />
              <div className={`absolute bottom-1.5 left-1.5 w-2.5 h-2.5 border-b-2 border-l-2 rounded-bl-sm ${isRoyal || isLuxury ? 'border-[#D4AF37]' : 'border-emerald-400'}`} />
              <div className={`absolute bottom-1.5 right-1.5 w-2.5 h-2.5 border-b-2 border-r-2 rounded-br-sm ${isRoyal || isLuxury ? 'border-[#D4AF37]' : 'border-emerald-400'}`} />

              {/* Pass Header Strip */}
              <div className="flex items-center justify-between pb-1 mb-1.5 border-b border-white/10 px-0.5">
                <span className={`text-[7px] font-black uppercase tracking-widest ${isRoyal || isLuxury ? 'text-[#D4AF37]' : 'text-emerald-400'}`}>
                  RECEIPT SEAL
                </span>
                <ShieldCheck className={`w-3 h-3 ${isRoyal || isLuxury ? 'text-[#D4AF37]' : 'text-emerald-400'}`} />
              </div>

              {/* High-Contrast Scannable QR Plate (Offline Verified) */}
              <div className="relative p-1.5 bg-white rounded-xl flex items-center justify-center mx-auto shadow-inner">
                <OfflineQrImg
                  value={`S100-RECEIPT-${booking.receiptNo || booking.id}`}
                  size={240}
                  darkColor="#0f172a"
                  lightColor="#ffffff"
                  alt="Receipt Verification QR"
                  className="w-16 h-16 sm:w-[70px] sm:h-[70px] object-contain"
                />
                {/* Center Micro Verification Emblem */}
                <span className="absolute inset-0 m-auto w-4 h-4 rounded-md bg-white/95 border border-slate-300 flex items-center justify-center shadow-xs pointer-events-none">
                  <Check className="w-2.5 h-2.5 text-emerald-600 stroke-[3]" />
                </span>
              </div>

              {/* Bottom Serial Capsule */}
              <div className="mt-1.5 text-center space-y-0.5">
                <div className={`px-1.5 py-0.5 rounded-md font-mono text-[7.5px] font-black tracking-wider truncate tabular-nums ${
                  isRoyal || isLuxury ? 'bg-[#D4AF37]/20 text-[#FDE68A]' : 'bg-emerald-500/20 text-emerald-300'
                }`}>
                  #{booking.receiptNo || String(booking.id || '').slice(-6).toUpperCase()}
                </div>
                <span className="text-[6px] font-mono text-slate-400 uppercase tracking-widest block">
                  रसीद सत्यापन
                </span>
              </div>
            </div>

            {/* SMART-PASS QR 2: DIGITAL MEMBER IDENTITY PASS */}
            <div className={`relative p-2 sm:p-2.5 rounded-2xl border transition-all w-full sm:w-[134px] overflow-hidden ${
              isRoyal
                ? 'bg-[#07183c] border-[#D4AF37]/45 text-[#FFF9E6]'
                : isLuxury
                  ? 'bg-[#17171f] border-amber-500/35 text-amber-50'
                  : isDark
                    ? 'bg-slate-900 border-indigo-400/40 text-white'
                    : 'bg-indigo-950 border-indigo-800 text-white'
            }`}>
              {/* Precision Finder Corner Ticks */}
              <div className="absolute top-1.5 left-1.5 w-2.5 h-2.5 border-t-2 border-l-2 rounded-tl-sm border-indigo-400" />
              <div className="absolute top-1.5 right-1.5 w-2.5 h-2.5 border-t-2 border-r-2 rounded-tr-sm border-indigo-400" />
              <div className="absolute bottom-1.5 left-1.5 w-2.5 h-2.5 border-b-2 border-l-2 rounded-bl-sm border-indigo-400" />
              <div className="absolute bottom-1.5 right-1.5 w-2.5 h-2.5 border-b-2 border-r-2 rounded-br-sm border-indigo-400" />

              {/* Pass Header Strip */}
              <div className="flex items-center justify-between pb-1 mb-1.5 border-b border-white/10 px-0.5">
                <span className="text-[7px] font-black uppercase tracking-widest text-indigo-300">
                  MEMBER PASS
                </span>
                <QrCode className="w-3 h-3 text-indigo-300" />
              </div>

              {/* High-Contrast Scannable QR Plate (Offline Verified) */}
              <div className="relative p-1.5 bg-white rounded-xl flex items-center justify-center mx-auto shadow-inner">
                <OfflineQrImg
                  value={`S100-MEMBER-${user.id || user.phone}`}
                  size={240}
                  darkColor="#1e1b4b"
                  lightColor="#ffffff"
                  alt="Member ID & Mobile QR"
                  className="w-16 h-16 sm:w-[70px] sm:h-[70px] object-contain"
                />
                {/* Center Micro Key Emblem */}
                <span className="absolute inset-0 m-auto w-4 h-4 rounded-md bg-white/95 border border-indigo-200 flex items-center justify-center shadow-xs pointer-events-none">
                  <UserIcon className="w-2.5 h-2.5 text-indigo-600 stroke-[2.5]" />
                </span>
              </div>

              {/* Bottom Member Tag Capsule */}
              <div className="mt-1.5 text-center space-y-0.5">
                <div className="px-1.5 py-0.5 rounded-md bg-indigo-500/25 text-indigo-200 font-mono text-[7.5px] font-black tracking-wider truncate tabular-nums">
                  {user.phone ? String(user.phone).slice(-10) : user.username || String(user.id || '').slice(-6).toUpperCase()}
                </div>
                <span className="text-[6px] font-mono text-slate-400 uppercase tracking-widest block">
                  छात्र पहचान की
                </span>
              </div>
            </div>
          </div>

          {/* Verification Guarantee & Rules */}
          <div className={`text-[9.5px] sm:text-[10.5px] ${styles.mutedText} flex flex-col justify-center space-y-1.5 leading-snug sm:pl-1 flex-1 w-full text-center sm:text-left`}>
            <div className="inline-flex items-center justify-center sm:justify-start gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-black text-[8.5px] border border-emerald-500/25 self-center sm:self-start">
              <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
              <span>VERIFIED DIGITAL PASS • OFFICIAL SEAL</span>
            </div>
            <p className={`font-bold text-[9px] sm:text-[10px] ${styles.headerText}`}>
              • Optical Verification: दोनों QR कोड स्कैन कर रसीद और छात्र प्रोफ़ाइल तुरंत सत्यापित करें।
            </p>
            <p className="text-[8.5px] sm:text-[9px] leading-relaxed">
              • नियम व शर्ते: शुल्क वापसी योग्य नहीं है। अध्ययन कक्ष में पूर्ण शांति व अनुशासन बनाए रखें।
            </p>
          </div>
        </div>

        {/* Authorized Signatory Seal Block */}
        <div className="sm:col-span-4 text-center sm:text-right flex flex-col items-center sm:items-end justify-center space-y-1.5 pt-2 sm:pt-0 border-t sm:border-t-0 border-slate-200 dark:border-slate-800">
          <div className={`w-40 sm:w-44 p-2 rounded-xl border ${styles.cardBorder} ${styles.subCardBg} text-center`}>
            <div className="border-b border-dashed border-slate-400/70 dark:border-slate-600 pb-1 mb-1">
              <span className={`text-xs sm:text-sm font-black uppercase tracking-wider ${styles.accentText}`}>
                {approver}
              </span>
            </div>
            <span className={`text-[8px] font-black uppercase tracking-widest block ${styles.mutedText}`}>
              AUTHORIZED SIGNATORY / हस्ताक्षर
            </span>
            <span className="text-[7.5px] font-bold text-emerald-600 dark:text-emerald-400 inline-flex items-center gap-1 mt-0.5">
              <CheckCircle2 className="w-2.5 h-2.5" /> Digitally Verified & Sealed
            </span>
          </div>
        </div>
      </div>

      {/* Micro Disclaimer on mobile */}
      <div className={`text-[9px] text-center pt-2 border-t border-slate-200 dark:border-slate-800 ${styles.mutedText} sm:hidden`}>
        Valid for library access. Please maintain silence & discipline. Keep receipt safe.
      </div>
    </div>
  );
};

export default ReceiptContent;
