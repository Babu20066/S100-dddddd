import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  X,
  Phone,
  MessageSquare,
  Download,
  ExternalLink,
  Armchair,
  Calendar,
  Clock,
  Cloud,
  CheckCircle2,
  User as UserIcon,
  ZoomIn,
  ZoomOut,
  Maximize2,
  Minimize2,
  FileText,
  Edit3,
  Copy,
  Check,
  AlertTriangle,
} from 'lucide-react';
import { User, Booking, Seat, Role } from '../../types';
import { convertGoogleDriveUrlToDirect, handleStudentPhotoError } from '../utils/studentPhotoHelper';
import { MockDb } from '../../services/mockDb';
import {
  getBookingPaidAmount,
  getBookingTotalFee,
  getBookingDueAmount,
  getBookingInstallmentBreakdown,
} from '../utils/bookingHelper';

export interface StudentPhotoLightboxData {
  photoUrl: string;
  studentName?: string;
  studentPhone?: string;
  seatNumber?: string;
  cabinId?: string;
  shiftName?: string;
  timeSlot?: string;
  status?: string;
  planType?: string;
  membershipType?: string;
  startDate?: string;
  entryDate?: string;
  expiryDate?: string;
  durationMonths?: number;
  durationFormatted?: string;
  dueAmount?: number;
  paidAmount?: number;
  totalAmount?: number;
  receiptNo?: string;
  approvedBy?: string;
  receiptBookName?: string;
  drivePhotoId?: string;
  drivePhotoUrl?: string;
  user?: User | null;
  booking?: Booking | null;
  seat?: Seat | null;
}

export function openStudentPhotoLightbox(data: StudentPhotoLightboxData) {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('OPEN_STUDENT_PHOTO_LIGHTBOX', { detail: data }));
  }
}

interface StudentPhotoLightboxModalProps {
  isOpen: boolean;
  onClose: () => void;
  data: StudentPhotoLightboxData | null;
  theme?: string;
  currentUserRole?: Role;
  onEditMember?: (user: User) => void;
  onOpenReceipt?: (booking: Booking, user: User) => void;
}

export const StudentPhotoLightboxModal: React.FC<StudentPhotoLightboxModalProps> = ({
  isOpen,
  onClose,
  data,
  theme = 'DARK',
  currentUserRole,
  onEditMember,
  onOpenReceipt,
}) => {
  const [isZoomed, setIsZoomed] = useState(false);
  const [isFullPhotoView, setIsFullPhotoView] = useState(false);
  const [copiedPhone, setCopiedPhone] = useState(false);

  // Lock background page scroll cleanly while modal is open
  useEffect(() => {
    if (!isOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [isOpen]);

  // Close full photo view first on Escape, then close modal
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (isFullPhotoView) {
          setIsFullPhotoView(false);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isFullPhotoView, onClose]);

  // Reset view states on new member data
  useEffect(() => {
    setIsZoomed(false);
    setIsFullPhotoView(false);
    setCopiedPhone(false);
  }, [data, isOpen]);

  if (!isOpen || !data) return null;

  const rawUrl = data.photoUrl || data.user?.photoUrl || '';
  const directPhotoUrl = convertGoogleDriveUrlToDirect(rawUrl);
  const studentName = data.studentName || data.user?.name || 'Member / Student';
  const studentPhone = data.studentPhone || data.user?.phone || '';

  const resolvedUser: User | null = (() => {
    if (data.user) return data.user;
    try {
      const allUsers = MockDb.getUsers();
      if (data.booking?.userId) {
        const byId = allUsers.find((u) => u.id === data.booking?.userId);
        if (byId) return byId;
      }
      const cleanPhone = String(studentPhone || '').replace(/\D/g, '').slice(-10);
      if (cleanPhone.length >= 10) {
        const byPhone = allUsers.find(
          (u) => String(u.phone || '').replace(/\D/g, '').slice(-10) === cleanPhone
        );
        if (byPhone) return byPhone;
      }
      if (studentName && studentName !== 'Member / Student') {
        const lower = studentName.trim().toLowerCase();
        const byName = allUsers.find((u) => String(u.name || '').trim().toLowerCase() === lower);
        if (byName) return byName;
      }
    } catch {}
    return null;
  })();

  const seatNo = data.seatNumber || data.seat?.seatNumber || (resolvedUser as any)?.assignedSeat || '';
  const cabinId = data.cabinId || data.seat?.cabinId || (resolvedUser as any)?.cabinId || '';
  const timeSlot = data.timeSlot || data.booking?.timeSlot || (resolvedUser as any)?.timeSlot || '';
  const expiry = data.expiryDate || data.booking?.endDate || (resolvedUser as any)?.expiryDate || '';
  const entryDate =
    data.entryDate ||
    data.startDate ||
    data.booking?.timestamp ||
    data.booking?.startDate ||
    resolvedUser?.joinedDate ||
    '';

  const paid = data.booking ? getBookingPaidAmount(data.booking) : data.paidAmount;
  const totalAmt = data.booking ? getBookingTotalFee(data.booking) : (data.totalAmount ?? paid);
  const due = data.booking ? getBookingDueAmount(data.booking) : (data.dueAmount ?? undefined);
  const installmentBreakdown = data.booking ? getBookingInstallmentBreakdown(data.booking) : null;
  const activeRole = currentUserRole || MockDb.getCurrentUser()?.role;
  const isMemberViewer = activeRole === Role.USER;
  const driveId = data.drivePhotoId || resolvedUser?.drivePhotoId || '';
  const driveUrl =
    data.drivePhotoUrl ||
    resolvedUser?.drivePhotoUrl ||
    (driveId ? `https://drive.google.com/file/d/${driveId}/view` : '');

  // Permanent vs Temporary seat category
  const isTemporary = Boolean(
    data.seat?.seattemporaryuserid === data.user?.id ||
      (data.seat?.seattemporaryuserid && data.seat.seattemporaryuserid.length > 0) ||
      data.booking?.bookingType === 'TEMPORARY' ||
      (data.booking as any)?.memberstypetp === 'TEMPORARY' ||
      (data.user as any)?.bookingType === 'TEMPORARY' ||
      (data.user as any)?.memberstypetp === 'TEMPORARY' ||
      (data.user as any)?.memberType === 'TEMPORARY' ||
      (data.planType && String(data.planType).toUpperCase().includes('TEMP')) ||
      (data.membershipType && String(data.membershipType).toUpperCase().includes('TEMP'))
  );
  const seatCategoryDisplay = isTemporary ? 'Temporary Seat (अस्थायी)' : 'Permanent Seat (स्थायी)';

  const membershipType =
    data.membershipType ||
    data.planType ||
    data.booking?.bookingType ||
    (data.user as any)?.bookingType ||
    'Standard Desk';

  const calculateDuration = (): string => {
    if (data.durationFormatted) return data.durationFormatted;
    if (data.durationMonths && data.durationMonths > 0) {
      return `${data.durationMonths} ${data.durationMonths === 1 ? 'Month' : 'Months'}`;
    }
    const start = data.startDate || data.booking?.startDate || entryDate;
    if (start && expiry) {
      const s = new Date(start);
      const e = new Date(expiry);
      const diffMs = e.getTime() - s.getTime();
      const diffDays = Math.max(1, Math.round(diffMs / (1000 * 60 * 60 * 24)));
      if (diffDays >= 28 && diffDays <= 32) return '1 Month (30 Days)';
      if (diffDays >= 58 && diffDays <= 63) return '2 Months (60 Days)';
      if (diffDays >= 88 && diffDays <= 93) return '3 Months (90 Days)';
      if (diffDays >= 175 && diffDays <= 185) return '6 Months (Half Yearly)';
      if (diffDays >= 355 && diffDays <= 370) return '12 Months (1 Year)';
      const approxMonths = Math.round(diffDays / 30);
      if (approxMonths > 0 && diffDays % 30 <= 3) {
        return `${approxMonths} Months (${diffDays} Days)`;
      }
      return `${diffDays} Days`;
    }
    return data.booking?.durationMonths ? `${data.booking.durationMonths} Month(s)` : '1 Month';
  };

  const calculatedDuration = calculateDuration();

  // Always resolve Approver Full Name (never display raw internal ID)
  const resolveApproverName = (): string => {
    const candidates = [
      data.approvedBy,
      (data.booking as any)?.approvedByName,
      data.booking?.approvedBy,
      (data.booking as any)?.recordedByName,
      (data.booking as any)?.recordedBy,
      (data.seat as any)?.approvedByName,
      (data.user as any)?.approvedByName,
    ].filter(Boolean) as string[];

    const allUsers = MockDb.getUsers();

    for (const candidate of candidates) {
      const trimmed = String(candidate).trim();
      if (!trimmed) continue;

      const userMatchById = allUsers.find((u) => u.id === trimmed || u.phone === trimmed);
      if (userMatchById?.name) {
        return `${userMatchById.name} (${userMatchById.role || 'प्रबंधक'})`;
      }

      const userMatchByName = allUsers.find(
        (u) => u.name && u.name.toLowerCase() === trimmed.toLowerCase()
      );
      if (userMatchByName?.name) {
        return `${userMatchByName.name} (${userMatchByName.role || 'प्रबंधक'})`;
      }

      const isIdPattern = /^user-|^admin-|^staff-|^sys-|^[a-f0-9-]{8,}|^\d{8,}$/i.test(trimmed);
      if (!isIdPattern && trimmed.length > 2) {
        return trimmed;
      }
    }

    const adminUser = allUsers.find(
      (u) => u.role === 'ADMIN' || u.role === 'OWNER' || u.role === 'MASTER'
    );
    if (adminUser?.name) {
      return `${adminUser.name} (${adminUser.role || 'प्रबंधक'})`;
    }

    return 'Bhupendra Parte (प्रबंधक)';
  };

  const approvedByName = resolveApproverName();
  const receiptNumber = data.receiptNo || data.booking?.receiptNo || 'N/A';
  const receiptBook = data.receiptBookName || data.booking?.receiptBookName;

  const isExpired = expiry ? new Date(expiry) < new Date() : false;
  const daysRemaining = expiry
    ? Math.ceil((new Date(expiry).getTime() - Date.now()) / (1000 * 60 * 60 * 24))
    : null;

  const lightboxSettings = MockDb.getSettings();
  const lightboxAppLink =
    lightboxSettings?.Sharelink ||
    lightboxSettings?.shareapp ||
    (typeof window !== 'undefined' ? window.location.origin : '');
  const lightboxLibName = lightboxSettings?.app_name || 'Super 100 Smart Library';
  const cleanPhoneDigits = studentPhone.replace(/[^0-9]/g, '');
  const fullWhatsAppPhone =
    cleanPhoneDigits.length === 10 ? `91${cleanPhoneDigits}` : cleanPhoneDigits;
  const whatsappHref = fullWhatsAppPhone
    ? `https://wa.me/${fullWhatsAppPhone}?text=${encodeURIComponent(
        `*${lightboxLibName}*\n` +
          `नमस्ते *${studentName} जी*,\n` +
          `${isExpired ? 'आपकी सदस्यता की अवधि समाप्त (Expired) हो चुकी है।' : 'आपका लाइब्रेरी सदस्यता विवरण:'}\n\n` +
          `📋 *सदस्यता विवरण:*\n` +
          `👤 *नाम:* ${studentName}\n` +
          `📱 *मोबाइल:* +91 ${cleanPhoneDigits.slice(-10)}\n` +
          `🪑 *सीट संख्या:* ${seatNo ? `Seat #${seatNo}${cabinId ? ` (Cabin ${cabinId})` : ''}` : 'N/A'}\n` +
          `📅 *वैधता:* ${expiry ? new Date(expiry).toLocaleDateString('en-IN') : 'सक्रिय'}${isExpired ? ' (Expired)' : ''}\n` +
          `${receiptNumber && receiptNumber !== 'N/A' ? `🧾 *रसीद नं.:* #${receiptNumber}\n` : ''}` +
          `${lightboxAppLink ? `\n🔗 *App / Online Portal Link:*\n${lightboxAppLink}\n` : ''}\n` +
          `धन्यवाद!`
      )}`
    : '';

  const handleDownload = () => {
    if (!directPhotoUrl) return;
    const a = document.createElement('a');
    a.href = directPhotoUrl;
    const cleanName = studentName.replace(/[^a-zA-Z0-9_-]/g, '_');
    a.download = `${cleanPhoneDigits || 'student'}_${cleanName || 'photo'}.jpg`;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const handleCopyPhone = () => {
    if (!studentPhone) return;
    navigator.clipboard?.writeText(studentPhone).catch(() => {});
    setCopiedPhone(true);
    window.setTimeout(() => setCopiedPhone(false), 1800);
  };

  const handleReceiptClick = () => {
    if (!onOpenReceipt) return;
    const effectiveBooking: Booking =
      data.booking ||
      ({
        id: `b-rec-${data.receiptNo || data.user?.id || 'gen'}`,
        userId: data.user?.id || 'usr-temp',
        seatId: data.seat?.id || (data.user as any)?.assignedSeat || '',
        seatNumber: data.seatNumber || data.seat?.seatNumber || (data.user as any)?.assignedSeat || '',
        startDate: data.startDate || data.entryDate || new Date().toISOString(),
        endDate: data.expiryDate || new Date().toISOString(),
        timestamp: data.entryDate || new Date().toISOString(),
        status: (data.status === 'EXPIRED' ? 'EXPIRED' : 'APPROVED') as any,
        bookingType: (
          data.membershipType === 'TEMPORARY' || data.planType === 'TEMPORARY'
            ? 'TEMPORARY'
            : 'NORMAL'
        ) as any,
        amount: Number(data.paidAmount || data.totalAmount || 0),
        receiptNo: data.receiptNo,
        approvedBy: data.approvedBy,
        receiptBookName: data.receiptBookName,
      } as Booking);

    const effectiveUser: User =
      data.user ||
      ({
        id: data.user?.id || 'usr-temp',
        name: studentName,
        phone: studentPhone,
        role: 'USER' as any,
        status: 'ACTIVE' as any,
        username: studentPhone || 'member',
        pin: '1234',
        password: '123',
        photoUrl: data.photoUrl,
        drivePhotoId: data.drivePhotoId,
        drivePhotoUrl: data.drivePhotoUrl,
      } as User);

    onClose();
    onOpenReceipt(effectiveBooking, effectiveUser);
  };

  // 5-Theme Adaptive Palette Tokens (High Contrast, Single-Elevation)
  const isLight = theme === 'LIGHT' || theme === 'STANDARD';
  const isRoyal = theme === 'ROYAL';
  const isLuxury = theme === 'LUXURY';

  const shellSurface = isLight
    ? 'bg-white text-slate-900 border-slate-200'
    : isRoyal
    ? 'bg-[#0f1329] text-white border-indigo-400/25'
    : isLuxury
    ? 'bg-[#12100e] text-[#fffdf5] border-amber-500/25'
    : 'bg-slate-950 text-slate-100 border-slate-800';

  const headerFooterSurface = isLight
    ? 'bg-slate-50/95 border-slate-200'
    : isRoyal
    ? 'bg-[#0b0e20]/95 border-indigo-400/20'
    : isLuxury
    ? 'bg-[#0c0a09]/95 border-amber-500/20'
    : 'bg-slate-900/95 border-slate-800';

  const photoStageSurface = isLight
    ? 'bg-slate-100/80 border-slate-200'
    : isRoyal
    ? 'bg-[#090c1b] border-indigo-400/20'
    : isLuxury
    ? 'bg-[#0b0908] border-amber-500/20'
    : 'bg-slate-900/80 border-slate-800';

  const dividerColor = isLight
    ? 'border-slate-200 divide-slate-200'
    : isRoyal
    ? 'border-indigo-400/15 divide-indigo-400/15'
    : isLuxury
    ? 'border-amber-500/15 divide-amber-500/15'
    : 'border-slate-800 divide-slate-800';

  const mutedText = isLight ? 'text-slate-500' : 'text-slate-400';
  const strongText = isLight ? 'text-slate-900' : 'text-white';
  const subtleBtn = isLight
    ? 'bg-white hover:bg-slate-100 text-slate-800 border-slate-200'
    : 'bg-white/5 hover:bg-white/10 text-slate-200 border-white/15';

  // Count visible quick actions so the grid adapts cleanly (2, 3, or 4 columns)
  const quickActionCount =
    (onOpenReceipt ? 1 : 0) +
    (studentPhone ? 2 : 0) +
    (directPhotoUrl ? 1 : 0);
  const actionGridCols =
    quickActionCount >= 4
      ? 'grid-cols-2 sm:grid-cols-4'
      : quickActionCount === 3
      ? 'grid-cols-3'
      : quickActionCount === 2
      ? 'grid-cols-2'
      : 'grid-cols-1';

  return (
    <AnimatePresence>
      <motion.div
        key="student-photo-lightbox-backdrop"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.18 }}
        className="fixed inset-0 z-[9999] flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-sm p-0 sm:p-4 md:p-6 pt-[env(safe-area-inset-top)]"
        onClick={onClose}
      >
        {/* AUTO-ADJUSTING RESPONSIVE MODAL SHELL (100dvh Safe-Area Aware) */}
        <motion.div
          initial={{ opacity: 0, y: 20, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 16, scale: 0.98 }}
          transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
          onClick={(e) => e.stopPropagation()}
          role="dialog"
          aria-modal="true"
          aria-label={`${studentName} Profile & Photo Details`}
          className={`relative w-full sm:max-w-3xl lg:max-w-5xl h-auto max-h-[94dvh] sm:max-h-[90dvh] rounded-t-3xl sm:rounded-3xl border shadow-2xl flex flex-col overflow-hidden ${shellSurface}`}
        >
          {/* Mobile Drag Handle Indicator */}
          <div className={`sm:hidden pt-2.5 pb-1 flex justify-center shrink-0 ${headerFooterSurface}`}>
            <span className={`w-10 h-1 rounded-full ${isLight ? 'bg-slate-300' : 'bg-white/20'}`} />
          </div>

          {/* 1. PINNED STICKY HEADER (Always Accessible) */}
          <header
            className={`shrink-0 flex items-center justify-between gap-3 px-4 sm:px-6 py-3 sm:py-3.5 border-b ${headerFooterSurface}`}
          >
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className={`font-display text-base sm:text-lg font-bold tracking-tight truncate ${strongText}`}>
                  {studentName}
                </h3>
                {due !== undefined && due > 0 && (
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-rose-600 dark:text-rose-400 font-mono tabular-nums whitespace-nowrap">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                    <span>किश्त बाकी: ₹{due.toLocaleString('en-IN')}</span>
                  </span>
                )}
              </div>

              <div className={`mt-0.5 flex items-center flex-wrap gap-x-2 gap-y-0.5 text-xs ${mutedText}`}>
                <button
                  type="button"
                  onClick={handleCopyPhone}
                  className="inline-flex items-center gap-1 font-mono tabular-nums hover:underline cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 rounded"
                  title="Copy phone number"
                >
                  <span>{studentPhone || 'No Phone'}</span>
                  {studentPhone &&
                    (copiedPhone ? (
                      <Check className="w-3 h-3 text-emerald-500" />
                    ) : (
                      <Copy className="w-3 h-3 opacity-60" />
                    ))}
                </button>
                {seatNo && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums font-medium">Seat #{seatNo}</span>
                  </>
                )}
                {cabinId && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>Cabin {cabinId}</span>
                  </>
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close member details"
              className={`min-h-[44px] min-w-[44px] sm:px-3.5 rounded-xl border flex items-center justify-center gap-1.5 transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 ${
                isLight
                  ? 'bg-white hover:bg-rose-50 text-slate-700 hover:text-rose-600 border-slate-200 hover:border-rose-200'
                  : 'bg-white/5 hover:bg-rose-500/20 text-slate-200 hover:text-rose-300 border-white/15 hover:border-rose-400/30'
              }`}
            >
              <X className="w-5 h-5" />
              <span className="hidden sm:inline text-xs font-semibold whitespace-nowrap">Close</span>
            </button>
          </header>

          {/* 2. AUTO-ADJUSTING BODY (Responsive 2-Column on Desktop, Smooth Scrollable on Mobile) */}
          <div className="flex-1 min-h-0 overflow-y-auto md:overflow-hidden overscroll-contain">
            <div className="grid grid-cols-1 md:grid-cols-12 md:h-full">
              {/* LEFT STAGE: ADAPTIVE HIGH-RES PHOTO FRAME */}
              <div
                className={`md:col-span-5 flex flex-col items-center justify-center p-4 sm:p-5 lg:p-6 border-b md:border-b-0 md:border-r ${photoStageSurface}`}
              >
                {directPhotoUrl ? (
                  <div className="w-full flex flex-col items-center">
                    <div
                      className={`relative w-full max-w-[240px] sm:max-w-[280px] md:max-w-[320px] aspect-[7/9] max-h-[34dvh] sm:max-h-[40dvh] md:max-h-[54dvh] rounded-2xl overflow-hidden border flex items-center justify-center ${
                        isLight
                          ? 'bg-white border-slate-200 shadow-sm'
                          : 'bg-slate-950 border-white/15 shadow-lg'
                      }`}
                    >
                      <img
                        src={directPhotoUrl}
                        alt={studentName}
                        referrerPolicy="no-referrer"
                        onError={(e) => {
                          handleStudentPhotoError(e, rawUrl, driveId);
                        }}
                        onClick={() => setIsZoomed((z) => !z)}
                        className={`w-full h-full object-contain transition-transform duration-300 ease-out select-none ${
                          isZoomed ? 'scale-150 cursor-zoom-out' : 'scale-100 cursor-zoom-in'
                        }`}
                      />
                    </div>

                    {/* Clean Photo Inspection Controls */}
                    <div className="mt-3 flex items-center justify-center gap-2 flex-wrap">
                      <button
                        type="button"
                        onClick={() => setIsZoomed((z) => !z)}
                        className={`min-h-[38px] px-3 py-1.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                          isZoomed
                            ? 'bg-teal-600 text-white border-teal-500'
                            : subtleBtn
                        }`}
                      >
                        {isZoomed ? (
                          <ZoomOut className="w-3.5 h-3.5" />
                        ) : (
                          <ZoomIn className="w-3.5 h-3.5" />
                        )}
                        <span>{isZoomed ? 'Fit (1x)' : 'Zoom (1.5x)'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setIsFullPhotoView(true)}
                        className={`min-h-[38px] px-3 py-1.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${subtleBtn}`}
                      >
                        <Maximize2 className="w-3.5 h-3.5" />
                        <span>Full Photo</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-col items-center justify-center py-8 text-center">
                    <div
                      className={`w-20 h-20 rounded-2xl border flex items-center justify-center mb-3 ${
                        isLight
                          ? 'bg-white border-slate-200 text-slate-400'
                          : 'bg-white/5 border-white/10 text-slate-500'
                      }`}
                    >
                      <UserIcon className="w-10 h-10 stroke-[1.5]" />
                    </div>
                    <p className={`text-sm font-semibold ${strongText}`}>No Photo Uploaded</p>
                    <p className={`text-xs mt-1 ${mutedText}`}>
                      Member photo has not been added yet
                    </p>
                  </div>
                )}
              </div>

              {/* RIGHT DOSSIER: STRUCTURED HAIRLINE SECTIONS (Scrollable on Desktop) */}
              <div className="md:col-span-7 md:overflow-y-auto overscroll-contain p-4 sm:p-5 lg:p-6">
                <div className={`divide-y ${dividerColor}`}>
                  {/* SECTION A: SEAT & MEMBERSHIP STATUS */}
                  <section className="pb-4 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className={`text-xs font-semibold flex items-center gap-1.5 ${mutedText}`}>
                        <Armchair className="w-4 h-4 text-teal-500 shrink-0" />
                        <span>Seat & Status</span>
                      </span>
                      <span
                        className={`text-xs font-semibold ${
                          isExpired
                            ? 'text-rose-600 dark:text-rose-400'
                            : 'text-emerald-600 dark:text-emerald-400'
                        }`}
                      >
                        {isExpired ? '● Expired' : '● Active Member'}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-x-4 gap-y-3">
                      <div className="min-w-0">
                        <p className={`text-xs ${mutedText}`}>सीट प्रकार (Seat Category)</p>
                        <p
                          className={`mt-0.5 text-sm font-semibold truncate ${
                            isTemporary
                              ? 'text-amber-600 dark:text-amber-400'
                              : 'text-emerald-600 dark:text-emerald-400'
                          }`}
                        >
                          {seatCategoryDisplay}
                        </p>
                        {timeSlot && timeSlot !== 'Full Day' && timeSlot !== 'General Shift' && (
                          <p className={`text-xs font-mono mt-0.5 truncate ${mutedText}`}>
                            {timeSlot}
                          </p>
                        )}
                      </div>

                      <div className="min-w-0">
                        <p className={`text-xs ${mutedText}`}>Assigned Desk</p>
                        <p className={`mt-0.5 text-sm font-semibold font-mono tabular-nums truncate ${strongText}`}>
                          {seatNo ? `Desk #${seatNo}${cabinId ? ` · C-${cabinId}` : ''}` : 'Unassigned'}
                        </p>
                        <p className={`text-xs mt-0.5 truncate ${mutedText}`}>
                          Plan: {membershipType}
                        </p>
                      </div>
                    </div>
                  </section>

                  {/* SECTION B: FEES, DURATION & DATES */}
                  <section className="py-4 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className={`text-xs font-semibold ${mutedText}`}>
                        सदस्यता व फीस विवरण (Membership & Fees)
                      </span>
                      <span className={`text-xs font-mono tabular-nums font-medium ${mutedText}`}>
                        Receipt #{receiptNumber}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-x-4 gap-y-3.5">
                      {/* Total Fee & Installments */}
                      <div className="min-w-0">
                        <p className={`text-xs ${mutedText}`}>Total Fee</p>
                        <p className="mt-0.5 text-base font-bold font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
                          ₹{totalAmt !== undefined ? totalAmt.toLocaleString('en-IN') : 'Paid'}
                        </p>
                        {installmentBreakdown?.isMulti && (
                          <p className="text-xs font-mono tabular-nums text-amber-600 dark:text-amber-400 mt-0.5">
                            Paid ₹{installmentBreakdown.totalPaid.toLocaleString('en-IN')} ({installmentBreakdown.expression})
                          </p>
                        )}
                      </div>

                      {/* Duration */}
                      <div className="min-w-0">
                        <p className={`text-xs ${mutedText}`}>अवधि (Duration)</p>
                        <p className={`mt-0.5 text-sm font-semibold font-mono tabular-nums ${strongText}`}>
                          {calculatedDuration}
                        </p>
                        {receiptBook && (
                          <p className={`text-xs font-mono mt-0.5 truncate ${mutedText}`}>
                            Book: {receiptBook}
                          </p>
                        )}
                      </div>

                      {/* Entry Date */}
                      <div className="min-w-0">
                        <p className={`text-xs flex items-center gap-1 ${mutedText}`}>
                          <Clock className="w-3.5 h-3.5 text-sky-500 shrink-0" />
                          <span>प्रवेश तिथि (Entry)</span>
                        </p>
                        <p className={`mt-0.5 text-sm font-semibold font-mono tabular-nums ${strongText}`}>
                          {entryDate
                            ? new Date(entryDate).toLocaleDateString('en-IN', {
                                day: '2-digit',
                                month: 'short',
                                year: 'numeric',
                              })
                            : 'N/A'}
                        </p>
                        {entryDate && (
                          <p className={`text-xs font-mono tabular-nums mt-0.5 ${mutedText}`}>
                            {new Date(entryDate).toLocaleTimeString('en-IN', {
                              hour: '2-digit',
                              minute: '2-digit',
                              hour12: true,
                            })}
                          </p>
                        )}
                      </div>

                      {/* Expiry Date */}
                      <div className="min-w-0">
                        <p className={`text-xs flex items-center gap-1 ${mutedText}`}>
                          <Calendar className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                          <span>समाप्ति तिथि (Expiry)</span>
                        </p>
                        <p
                          className={`mt-0.5 text-sm font-semibold font-mono tabular-nums ${
                            isExpired
                              ? 'text-rose-600 dark:text-rose-400'
                              : 'text-emerald-600 dark:text-emerald-400'
                          }`}
                        >
                          {expiry
                            ? new Date(expiry).toLocaleDateString('en-IN', {
                                day: '2-digit',
                                month: 'short',
                                year: 'numeric',
                              })
                            : 'N/A'}
                        </p>
                        {daysRemaining !== null && (
                          <p
                            className={`text-xs font-medium tabular-nums mt-0.5 ${
                              daysRemaining < 0
                                ? 'text-rose-600 dark:text-rose-400'
                                : daysRemaining <= 3
                                ? 'text-amber-600 dark:text-amber-400'
                                : mutedText
                            }`}
                          >
                            {daysRemaining < 0
                              ? `${Math.abs(daysRemaining)} days overdue`
                              : `${daysRemaining} days left`}
                          </p>
                        )}
                      </div>
                    </div>
                  </section>

                  {/* SECTION C: APPROVER & CLOUD STORAGE */}
                  <section className="pt-4 space-y-3">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                        <div className="min-w-0">
                          <p className={`text-xs ${mutedText}`}>Approved By (रसीद स्वीकृतकर्ता)</p>
                          <p className={`text-sm font-semibold truncate ${strongText}`}>
                            {approvedByName}
                          </p>
                        </div>
                      </div>
                    </div>

                    {!isMemberViewer && (
                      <div className="flex items-center justify-between gap-3 pt-1">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <Cloud className="w-4 h-4 text-teal-500 shrink-0" />
                          <div className="min-w-0">
                            <p className={`text-xs font-medium ${strongText}`}>Google Drive Photo</p>
                            <p className={`text-xs font-mono truncate ${mutedText}`}>
                              {driveId ? `ID: ${driveId.substring(0, 16)}…` : 'Synced direct link'}
                            </p>
                          </div>
                        </div>
                        {driveUrl && (
                          <a
                            href={driveUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className={`min-h-[36px] px-3 py-1.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 transition-colors whitespace-nowrap ${subtleBtn}`}
                          >
                            <ExternalLink className="w-3.5 h-3.5 text-teal-500" />
                            <span>Open Drive</span>
                          </a>
                        )}
                      </div>
                    )}
                  </section>
                </div>
              </div>
            </div>
          </div>

          {/* 3. PINNED THUMB-ZONE ACTION DOCK (Always Reachable Without Scrolling) */}
          <footer
            className={`shrink-0 border-t px-4 sm:px-6 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] space-y-2 ${headerFooterSurface}`}
          >
            {quickActionCount > 0 && (
              <div className={`grid ${actionGridCols} gap-2`}>
                {onOpenReceipt && (
                  <button
                    type="button"
                    onClick={handleReceiptClick}
                    className="min-h-[44px] px-3 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap active:scale-[0.98]"
                    title="रसीद खोलें (View Official Receipt)"
                  >
                    <FileText className="w-4 h-4 shrink-0" />
                    <span>Receipt</span>
                  </button>
                )}

                {studentPhone && (
                  <a
                    href={`tel:${studentPhone}`}
                    className="min-h-[44px] px-3 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap active:scale-[0.98]"
                  >
                    <Phone className="w-4 h-4 shrink-0" />
                    <span>Call</span>
                  </a>
                )}

                {whatsappHref && (
                  <a
                    href={whatsappHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[44px] px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap active:scale-[0.98]"
                  >
                    <MessageSquare className="w-4 h-4 shrink-0" />
                    <span>WhatsApp</span>
                  </a>
                )}

                {directPhotoUrl && (
                  <button
                    type="button"
                    onClick={handleDownload}
                    className={`min-h-[44px] px-3 py-2 rounded-xl border text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap active:scale-[0.98] ${subtleBtn}`}
                  >
                    <Download className="w-4 h-4 shrink-0" />
                    <span>Download</span>
                  </button>
                )}
              </div>
            )}

            {!isMemberViewer && resolvedUser && onEditMember && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onEditMember(resolvedUser);
                }}
                className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-xs sm:text-sm font-semibold transition-colors cursor-pointer flex items-center justify-center gap-2 whitespace-nowrap active:scale-[0.99]"
                title="सीधे Members Registry Edit पेज पर जाएं"
              >
                <Edit3 className="w-4 h-4 shrink-0" />
                <span>Edit Member (सदस्य एडिट करें)</span>
              </button>
            )}
          </footer>
        </motion.div>

        {/* FULL-SCREEN EDGE-TO-EDGE PHOTO INSPECTION OVERLAY */}
        <AnimatePresence>
          {isFullPhotoView && directPhotoUrl && (
            <motion.div
              key="full-photo-inspection"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18 }}
              onClick={(e) => {
                e.stopPropagation();
                setIsFullPhotoView(false);
              }}
              className="fixed inset-0 z-[10000] bg-black/95 flex flex-col items-center justify-center p-4 sm:p-8 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))]"
            >
              <div className="w-full max-w-4xl flex items-center justify-between gap-3 mb-4">
                <span className="text-sm font-semibold text-white truncate">{studentName}</span>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setIsFullPhotoView(false);
                  }}
                  aria-label="Exit full photo view"
                  className="min-h-[44px] px-4 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <Minimize2 className="w-4 h-4" />
                  <span>Exit Full View</span>
                </button>
              </div>
              <img
                src={directPhotoUrl}
                alt={studentName}
                referrerPolicy="no-referrer"
                onClick={(e) => e.stopPropagation()}
                onError={(e) => {
                  handleStudentPhotoError(e, rawUrl, driveId);
                }}
                className="max-w-full max-h-[80dvh] w-auto h-auto rounded-2xl object-contain shadow-2xl border border-white/15"
              />
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>
    </AnimatePresence>
  );
};

export default StudentPhotoLightboxModal;
