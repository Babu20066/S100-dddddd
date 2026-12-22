import React, { useState, useMemo, useEffect } from 'react';
import { 
  History, User, Calendar, ArrowRight, ShieldCheck, 
  Clock, Filter, Search, MapPin, AlertCircle, CheckCircle,
  ArrowLeftRight, LogOut, UserX, Download, ShieldAlert,
  X, AlertTriangle, Phone, MessageCircle, Copy, Check,
  ChevronRight, Sparkles, UserCheck, RefreshCw, Layers,
  CreditCard, Eye, SlidersHorizontal, UserPlus, FileText,
  Building2, ChevronDown, ChevronUp, CheckSquare, Zap, ExternalLink,
  Shield, UserMinus, ArrowUpRight, Trash2, Plus, Database, Square,
  Table2, Users, List
} from 'lucide-react';
import { User as UserType, SeatHistory, Role, Seat, Booking, AppSettings } from './types';
import { Card, Button, Badge, Modal, formatIST, AppTheme } from './UI';
import { MockDb, parseFlexibleDateMs } from './services/mockDb';
import GoogleSheetSeatAuditModal from './src/components/GoogleSheetSeatAuditModal';
import { convertGoogleDriveUrlToDirect } from './src/utils/studentPhotoHelper';
import { openStudentPhotoLightbox } from './src/components/StudentPhotoLightboxModal';
import { useIncrementalBatchList } from './src/hooks/useIncrementalBatchList';
import { LoadNextBatchBar } from './src/components/LoadNextBatchBar';

const getHistoryItemKey = (h: SeatHistory): string =>
  h.id || `${h.userId}-${h.seatId}-${h.timestamp}`;

interface SeatHistoryDashboardProps {
  currentUser: UserType;
  allUsers: UserType[];
  seats: Seat[];
  theme: AppTheme;
  bookings: Booking[];
  onRefresh: () => Promise<void>;
  appSettings: AppSettings | null;
  pmSeatHistory: any[];
}

export type MemberTypeFilter = 'ALL' | 'PERMANENT_NO_SEAT' | 'PERMANENT' | 'TEMPORARY' | 'CUSTOM';

interface HistoryCardProps {
  item: SeatHistory;
  isAdmin: boolean;
  onSelectMember: (userId: string) => void;
  seats: Seat[];
  allUsers: UserType[];
  bookings: Booking[];
  isSelected: boolean;
  isExpanded?: boolean;
  onDelete?: (item: SeatHistory) => void;
  isBulkSelected?: boolean;
  onToggleBulkSelect?: (id: string, e: React.MouseEvent) => void;
  theme?: AppTheme;
}

const HistoryCard: React.FC<HistoryCardProps> = ({ 
  item, 
  isAdmin, 
  onSelectMember, 
  seats, 
  allUsers, 
  bookings,
  isSelected,
  isExpanded = false,
  onDelete,
  isBulkSelected,
  onToggleBulkSelect,
  theme = 'DARK'
}) => {
  const isRoyal = theme === 'ROYAL';
  const isLuxury = theme === 'LUXURY';
  const isDark = theme === 'DARK' || isRoyal || isLuxury;

  const getSeatDisplay = (id: string) => {
    if (!id || id === '0') return 'No Seat Assigned';
    const s = seats.find(seat => seat.id === id || seat.seatNumber === id);
    return s ? `Cabin ${s?.cabinId} - Seat ${s.seatNumber}` : `Seat ${id}`;
  };

  const getActionIcon = (action: string) => {
    switch (action) {
      case 'ASSIGNED': return <CheckCircle className="w-4 h-4 text-emerald-400" />;
      case 'MANUAL_ASSIGNED': return <CheckCircle className="w-4 h-4 text-teal-400" />;
      case 'VACATED': return <LogOut className="w-4 h-4 text-amber-400" />;
      case 'MANUAL_VACATED': return <LogOut className="w-4 h-4 text-orange-400" />;
      case 'EXPIRED': return <UserX className="w-4 h-4 text-rose-400" />;
      case 'TECHNICAL_ERROR': return <AlertTriangle className="w-4 h-4 text-red-500 animate-pulse" />;
      case 'SWAPPED': return <ArrowLeftRight className="w-4 h-4 text-sky-400" />;
      case 'CHANGED': return <ArrowRight className="w-4 h-4 text-indigo-400" />;
      case 'RETAINED_FOR_FUTURE': return <ShieldCheck className="w-4 h-4 text-purple-400" />;
      default: return <History className="w-4 h-4 text-slate-400" />;
    }
  };

  const getActionLabel = (action: string) => {
    switch (action) {
      case 'ASSIGNED': return '🟢 स्वतः आवंटित (System Auto-Assigned)';
      case 'MANUAL_ASSIGNED': return '👤 मैन्युअल आवंटित (Manual Assign)';
      case 'VACATED': return '🟡 रिक्त (Vacated)';
      case 'MANUAL_VACATED': return '✋ मैन्युअल खाली (Manual Vacated)';
      case 'EXPIRED': return '🔴 सिस्टम स्वतः समाप्त (Auto-Expired)';
      case 'TECHNICAL_ERROR': return '⚠️ तकनीकी त्रुटि सुधारी (Technical Error Cleared)';
      case 'SWAPPED': return '🔄 अदला-बदली (Swapped)';
      case 'CHANGED': return '⚡ सीट बदली (Shifted)';
      case 'RETAINED_FOR_FUTURE': return '🛡️ सुरक्षित (Retained)';
      default: return action;
    }
  };

  const getActionBadgeClass = (action: string) => {
    switch (action) {
      case 'ASSIGNED':
        return isDark 
          ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40 font-black' 
          : 'bg-emerald-100 text-emerald-900 border-emerald-300 font-black';
      case 'MANUAL_ASSIGNED':
        return isDark 
          ? 'bg-teal-500/20 text-teal-300 border-teal-500/40 font-black' 
          : 'bg-teal-100 text-teal-900 border-teal-300 font-black';
      case 'VACATED':
        return isDark 
          ? 'bg-amber-500/20 text-amber-300 border-amber-500/40 font-black' 
          : 'bg-amber-100 text-amber-900 border-amber-300 font-black';
      case 'MANUAL_VACATED':
        return isDark 
          ? 'bg-orange-500/20 text-orange-300 border-orange-500/40 font-black shadow-xs' 
          : 'bg-orange-100 text-orange-900 border-orange-300 font-black shadow-xs';
      case 'EXPIRED':
        return isDark 
          ? 'bg-rose-500/20 text-rose-300 border-rose-500/40 font-black' 
          : 'bg-rose-100 text-rose-900 border-rose-300 font-black';
      case 'TECHNICAL_ERROR':
        return isDark 
          ? 'bg-red-500/25 text-red-200 border-red-500/60 font-black ring-1 ring-red-500/30' 
          : 'bg-red-100 text-red-950 border-red-400 font-black ring-1 ring-red-500/20';
      case 'SWAPPED':
        return isDark 
          ? 'bg-sky-500/20 text-sky-300 border-sky-500/40 font-black' 
          : 'bg-sky-100 text-sky-900 border-sky-300 font-black';
      case 'CHANGED':
        return isDark 
          ? 'bg-indigo-500/20 text-indigo-300 border-indigo-500/40 font-black' 
          : 'bg-indigo-100 text-indigo-900 border-indigo-300 font-black';
      case 'RETAINED_FOR_FUTURE':
        return isDark 
          ? 'bg-purple-500/20 text-purple-300 border-purple-500/40 font-black' 
          : 'bg-purple-100 text-purple-900 border-purple-300 font-black';
      default:
        return isDark 
          ? 'bg-slate-800 text-slate-200 border-slate-700 font-bold' 
          : 'bg-slate-100 text-slate-800 border-slate-300 font-bold';
    }
  };

  // Inspect if this user is a permanent member with no seat currently assigned
  const memberUser = allUsers.find(u => u.id === item.userId);
  const activeBooking = bookings.find(b => 
    b.userId === item.userId && 
    (b.status === 'APPROVED' || b.status === 'COMING_SOON') && 
    b.recieptstatus !== 'cancel' && 
    b.receiptstatus !== 'cancel'
  );
  
  const isPermanent = activeBooking?.memberstypetp === 'PERMANENT' || 
    (!activeBooking?.memberstypetp && activeBooking?.bookingType !== 'TEMPORARY' && item.userType === 'PERMANENT');
  
  const hasAssignedSeat = seats.some(s => 
    s.currentUserId === item.userId || 
    s.seattemporaryuserid === item.userId ||
    (activeBooking?.seatId && activeBooking.seatId.trim() !== '' && s.id === activeBooking.seatId)
  );

  const isPermanentPendingSeat = isPermanent && !hasAssignedSeat && !!activeBooking;

  // Derive seat cabin
  const currentSeatObj = seats.find(s => s.id === item.seatId || s.seatNumber === item.seatId);
  const cabinName = currentSeatObj?.cabinId ? `Cabin ${currentSeatObj.cabinId}` : null;

  // Dynamic Theme Resolution
  const cardBgClass = isExpanded
    ? isRoyal
      ? 'bg-[#001438] border-2 border-[#D4AF37] shadow-[0_0_25px_rgba(212,175,55,0.25)] text-[#F5F5DC]'
      : isLuxury
      ? 'bg-neutral-900 border-2 border-amber-500 shadow-[0_0_25px_rgba(245,158,11,0.25)] text-amber-50'
      : isDark
      ? 'bg-[#0f172a] border-2 border-indigo-500 shadow-[0_0_25px_rgba(99,102,241,0.25)] text-white'
      : 'bg-indigo-50/90 border-2 border-indigo-500 shadow-md text-slate-900'
    : isSelected
    ? isRoyal
      ? 'bg-[#001030] border border-[#D4AF37]/60 shadow-md text-[#F5F5DC]'
      : isLuxury
      ? 'bg-neutral-900 border border-amber-500/60 shadow-md text-amber-50'
      : isDark
      ? 'bg-[#0f172a] border border-indigo-500/60 shadow-md text-white'
      : 'bg-indigo-50/70 border border-indigo-400 shadow-sm text-slate-900'
    : isRoyal
    ? 'bg-[#001438]/95 hover:bg-[#001b4a] border border-[#D4AF37]/35 hover:border-[#D4AF37]/70 text-[#F5F5DC] shadow-md shadow-black/40'
    : isLuxury
    ? 'bg-[#121215] hover:bg-[#18181c] border border-amber-900/40 hover:border-amber-500/50 text-amber-50 shadow-md shadow-black/40'
    : isDark
    ? 'bg-[#0f172a] hover:bg-[#1e293b] border border-slate-700/80 hover:border-cyan-500/50 text-white shadow-md shadow-black/40'
    : 'bg-white hover:bg-slate-50 border border-slate-200/90 text-slate-900 shadow-xs';

  const nameColorClass = isRoyal
    ? 'text-amber-100 group-hover:text-amber-300'
    : isLuxury
    ? 'text-amber-100 group-hover:text-amber-300'
    : isDark
    ? 'text-white group-hover:text-cyan-300'
    : 'text-slate-900 group-hover:text-indigo-600';

  const iconBgClass = isRoyal
    ? 'bg-black/40 border border-[#D4AF37]/20 text-amber-400'
    : isLuxury
    ? 'bg-black/40 border border-amber-900/30 text-amber-400'
    : isDark
    ? 'bg-slate-800/80 border border-slate-700 text-cyan-400'
    : 'bg-slate-100 border border-slate-200 text-indigo-600';

  const seatBadgeClass = isRoyal
    ? 'bg-black/50 text-amber-300 border border-[#D4AF37]/30'
    : isLuxury
    ? 'bg-black/50 text-amber-300 border border-amber-500/30'
    : isDark
    ? 'bg-slate-800 text-cyan-300 border border-cyan-500/30'
    : 'bg-slate-100 text-indigo-900 border border-slate-200';

  const memberTypeBadgeClass = isDark
    ? 'bg-slate-800/80 text-slate-200 border border-slate-700'
    : 'bg-slate-100 text-slate-700 border border-slate-200';

  const cabinBadgeClass = isRoyal
    ? 'bg-blue-950/60 text-cyan-300 border border-cyan-500/30'
    : isDark
    ? 'bg-indigo-950/60 text-indigo-300 border border-indigo-500/30'
    : 'bg-indigo-50 text-indigo-700 border border-indigo-200';

  const dossierBtnClass = isExpanded
    ? 'bg-indigo-600 text-white shadow-sm font-black'
    : isRoyal
    ? 'bg-[#D4AF37]/20 hover:bg-[#D4AF37]/30 text-amber-200 border border-[#D4AF37]/40 font-bold'
    : isLuxury
    ? 'bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 border border-amber-500/40 font-bold'
    : isDark
    ? 'bg-indigo-500/20 hover:bg-indigo-500/30 text-indigo-300 border border-indigo-500/40 font-bold'
    : 'bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-200 font-bold';

  return (
    <div 
      onClick={() => onSelectMember(item.userId)}
      className={`group relative p-3 sm:p-4 rounded-2xl border transition-all cursor-pointer select-none ${cardBgClass}`}
    >
      <div className="flex justify-between items-start gap-2.5">
        <div className="flex items-start gap-2.5 min-w-0 flex-1">
          {/* Multi-select checkbox for Admin */}
          {isAdmin && onToggleBulkSelect && (
            <div 
              onClick={(e) => {
                e.stopPropagation();
                onToggleBulkSelect(getHistoryItemKey(item), e);
              }}
              className="mt-1 shrink-0 p-1 -ml-1 cursor-pointer rounded-md transition-colors"
              title={isBulkSelected ? "Deselect" : "Select this log"}
            >
              <div className={`w-4 h-4 rounded border flex items-center justify-center transition-all ${
                isBulkSelected 
                  ? 'bg-indigo-600 border-indigo-600 text-white shadow-xs' 
                  : isDark
                  ? 'border-slate-600 hover:border-indigo-400 bg-slate-900'
                  : 'border-slate-300 hover:border-indigo-500 bg-white'
              }`}>
                {isBulkSelected && <Check className="w-3 h-3 stroke-[3]" />}
              </div>
            </div>
          )}

          {/* Action icon bubble / Student Photo */}
          {memberUser?.photoUrl ? (
            <div
              onClick={(e) => {
                e.stopPropagation();
                openStudentPhotoLightbox({
                  photoUrl: memberUser.photoUrl!,
                  studentName: item.userName,
                  studentPhone: memberUser.phone,
                  seatNumber: currentSeatObj?.seatNumber || item.seatId,
                  cabinId: currentSeatObj?.cabinId,
                  user: memberUser
                });
              }}
              className="relative shrink-0 mt-0.5 group/photo cursor-pointer"
              title="Click to zoom student photo (फोटो देखने के लिए क्लिक करें)"
            >
              <img
                src={convertGoogleDriveUrlToDirect(memberUser.photoUrl)}
                alt={item.userName}
                referrerPolicy="no-referrer"
                className="w-11 h-11 sm:w-12 sm:h-12 rounded-2xl object-cover border-2 border-indigo-400 dark:border-indigo-500 shadow-sm transition-transform duration-200 group-hover/photo:scale-110 active:scale-95"
              />
              <div className="absolute -bottom-1 -right-1 p-0.5 rounded-full bg-slate-900 text-white text-[8px] opacity-0 group-hover/photo:opacity-100 transition-opacity">
                <Eye className="w-2.5 h-2.5" />
              </div>
            </div>
          ) : (
            <div className={`p-2 rounded-xl shrink-0 mt-0.5 group-hover:scale-105 transition-transform ${iconBgClass}`}>
              {getActionIcon(item.action)}
            </div>
          )}

          <div className="min-w-0 flex-1">
            {/* Action pill + member type pill + alert pill */}
            <div className="flex flex-wrap items-center gap-1.5 mb-1.5">
              <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wider border ${getActionBadgeClass(item.action)}`}>
                {getActionLabel(item.action)}
              </span>
              
              <span className={`text-[9px] font-bold px-2 py-0.5 rounded-md uppercase tracking-wide ${memberTypeBadgeClass}`}>
                {item.userType === 'PERMANENT' ? 'स्थायी (Permanent)' : item.userType === 'TEMPORARY' ? 'अस्थायी (Temporary)' : (item.userType || 'MEMBER')}
              </span>

              {isPermanentPendingSeat && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-500/20 border border-amber-500/40 text-amber-300 text-[8.5px] font-black uppercase tracking-wide animate-pulse">
                  <AlertTriangle className="w-2.5 h-2.5 text-amber-400 shrink-0" />
                  सीट बाकी (Awaiting Seat)
                </span>
              )}

              {cabinName && (
                <span className={`text-[9px] font-black px-2 py-0.5 rounded-md ${cabinBadgeClass}`}>
                  {cabinName}
                </span>
              )}
            </div>

            {/* Member Name and details */}
            <div className="flex items-center gap-2 min-w-0">
              <h4 className={`font-black text-sm sm:text-base leading-snug truncate transition-colors ${nameColorClass}`}>
                {item.userName}
              </h4>

              {memberUser?.phone && (
                <span className={`text-[11px] font-mono font-bold hidden sm:inline-block ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                  ({memberUser.phone})
                </span>
              )}
            </div>

            {/* Seat information */}
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold mt-1.5">
              <div className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md ${seatBadgeClass}`}>
                <MapPin className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
                <span className="font-extrabold">{getSeatDisplay(item.seatId)}</span>
              </div>

              {item.previousSeatId && (
                <div className={`inline-flex items-center gap-1 opacity-80 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                  <ArrowRight className="w-3 h-3 shrink-0" />
                  <span>From: {getSeatDisplay(item.previousSeatId)}</span>
                </div>
              )}
            </div>

            {/* Notes if available */}
            {item.notes && (
              <div className={`mt-2 text-[10.5px] font-medium px-2.5 py-1 rounded-lg border inline-block max-w-full truncate ${
                isDark 
                  ? 'bg-slate-800/80 border-slate-700 text-slate-300' 
                  : 'bg-slate-50 border-slate-200 text-slate-700'
              }`}>
                <span className="font-bold mr-1 opacity-70">नोट:</span>
                <span>{item.notes}</span>
              </div>
            )}
          </div>
        </div>

        {/* Right side: Timestamp & Actor & Manual Delete */}
        <div className="text-right shrink-0 flex flex-col items-end">
          <div className={`text-[10px] font-black uppercase tracking-wider ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
            {formatIST(item.timestamp, { dateOnly: true })}
          </div>
          <div className={`text-xs font-black leading-tight mt-0.5 ${isRoyal ? 'text-amber-200' : isDark ? 'text-slate-100' : 'text-slate-800'}`}>
            {formatIST(item.timestamp, { timeOnly: true })}
          </div>
          <div className="mt-1.5 flex items-center gap-1.5">
            <div className={`inline-flex items-center gap-1 text-[9px] font-bold px-2 py-0.5 rounded-md border ${
              isDark ? 'bg-slate-800 text-slate-300 border-slate-700' : 'bg-slate-100 text-slate-700 border-slate-300'
            }`}>
              <span className="opacity-60">By:</span> {item.actionByName ? item.actionByName.split(' ')[0] : 'System'}
            </div>
            {isAdmin && onDelete && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onDelete(item);
                }}
                className="p-1.5 rounded-md bg-rose-500/20 text-rose-300 hover:bg-rose-500/30 border border-rose-500/40 transition-colors shadow-xs"
                title="डिलीट करें (Delete this history record)"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Date timeline footer with prominent Dossier toggle button */}
      <div className={`mt-3 pt-2.5 border-t flex flex-wrap items-center justify-between gap-2 text-[10.5px] font-semibold ${
        isDark ? 'border-slate-800 text-slate-400' : 'border-slate-100 text-slate-500'
      }`}>
        <div className="flex items-center gap-3">
          {item.startDate && (
            <span>From: <strong className={isDark ? 'text-slate-200 font-black' : 'text-slate-700 font-black'}>{formatIST(item.startDate, { dateOnly: true })}</strong></span>
          )}
          {item.endDate && (
            <span>To: <strong className={isDark ? 'text-slate-200 font-black' : 'text-slate-700 font-black'}>{formatIST(item.endDate, { dateOnly: true })}</strong></span>
          )}
        </div>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onSelectMember(item.userId);
          }}
          className={`px-3 py-1.5 rounded-xl text-[10.5px] font-black uppercase tracking-wider flex items-center gap-1.5 transition-all ${dossierBtnClass}`}
        >
          <UserCheck className="w-3.5 h-3.5" />
          <span>सदस्य विवरण (Member Dossier & Details)</span>
          {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
        </button>
      </div>
    </div>
  );
};

interface MemberDossierInlineProps {
  userId: string;
  onClose: () => void;
  allUsers: UserType[];
  seats: Seat[];
  bookings: Booking[];
  history: SeatHistory[];
  isAdmin: boolean;
  onDeleteHistory?: (item: SeatHistory) => void;
  onAssignSeat?: (member: any) => void;
  onCopyDetails?: (text: string) => void;
  copyFeedback?: boolean;
  theme?: AppTheme;
}

const MemberDossierInline: React.FC<MemberDossierInlineProps> = ({
  userId,
  onClose,
  allUsers,
  seats,
  bookings,
  history,
  isAdmin,
  onDeleteHistory,
  onAssignSeat,
  onCopyDetails,
  copyFeedback,
  theme = 'DARK'
}) => {
  const isRoyal = theme === 'ROYAL';
  const isLuxury = theme === 'LUXURY';
  const isDark = theme === 'DARK' || isRoyal || isLuxury;

  const member = allUsers.find(u => u.id === userId);
  const allMemberBookings = useMemo(() => {
    return bookings.filter(b => b.userId === userId || (b as any).userName?.toLowerCase() === member?.name?.toLowerCase())
      .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
  }, [bookings, userId, member?.name]);

  const memberBooking = allMemberBookings.find(b => 
    (b.status === 'APPROVED' || b.status === 'COMING_SOON') && 
    b.recieptstatus !== 'cancel' && 
    b.receiptstatus !== 'cancel'
  ) || allMemberBookings[0] || null;

  const memberSeat = seats.find(s => s.currentUserId === userId || s.seattemporaryuserid === userId) || null;

  const isPerm = memberBooking?.memberstypetp === 'PERMANENT' || 
    (!memberBooking?.memberstypetp && memberBooking?.bookingType !== 'TEMPORARY');
  const isPermWithoutSeat = isPerm && !memberSeat && !!memberBooking;

  const memberHistory = history
    .filter(h => h.userId === userId)
    .sort((a, b) => parseFlexibleDateMs(b.timestamp) - parseFlexibleDateMs(a.timestamp))
    .slice(0, 10);

  if (!member) {
    return (
      <div className={`p-4 rounded-2xl border text-center text-xs font-bold ${
        isDark ? 'bg-slate-900 border-slate-800 text-slate-400' : 'bg-slate-50 border-slate-200 text-slate-500'
      }`}>
        Member record not found.
      </div>
    );
  }

  const dossierContainerClass = isRoyal
    ? 'bg-[#001438] border-2 border-[#D4AF37] text-[#F5F5DC] shadow-2xl shadow-black/80'
    : isLuxury
    ? 'bg-neutral-950 border-2 border-amber-500 text-amber-50 shadow-2xl shadow-black/80'
    : isDark
    ? 'bg-[#0b1324] border-2 border-indigo-500 text-white shadow-2xl shadow-black/80'
    : 'bg-white border-2 border-indigo-500 text-slate-900 shadow-xl';

  const subCardClass = isRoyal
    ? 'bg-black/40 border border-[#D4AF37]/25 text-amber-100'
    : isLuxury
    ? 'bg-neutral-900/80 border border-amber-900/30 text-amber-100'
    : isDark
    ? 'bg-slate-800/80 border border-slate-700/80 text-slate-200'
    : 'bg-slate-50 border border-slate-200 text-slate-800';

  return (
    <div className={`rounded-3xl overflow-hidden border-2 ${dossierContainerClass}`}>
      {/* Dossier Header */}
      <div className="p-3 sm:p-3.5 bg-slate-900 text-white flex items-center justify-between">
        <div className="flex items-center gap-2">
          <UserCheck className="w-4 h-4 text-indigo-400" />
          <div>
            <h3 className="text-xs sm:text-sm font-black uppercase tracking-wider flex items-center gap-2">
              <span>Member Dossier & Details</span>
              <span className="text-[10px] text-indigo-300 font-normal">({member.name})</span>
            </h3>
            <span className="text-[10px] text-slate-400 font-bold block">
              Comprehensive Member & Seat Audit Record
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="p-1 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-white transition-colors"
          title="Close Dossier"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Body */}
      <div className="p-4 sm:p-5 space-y-4">
        {/* Profile Banner */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            {member.photoUrl ? (
              <div 
                onClick={() => openStudentPhotoLightbox({
                  photoUrl: member.photoUrl!,
                  studentName: member.name,
                  studentPhone: member.phone,
                  seatNumber: memberSeat?.seatNumber,
                  cabinId: memberSeat?.cabinId,
                  user: member,
                  booking: memberBooking,
                  seat: memberSeat
                })}
                className="relative cursor-pointer group/photo shrink-0"
                title="Click to view full photo (फोटो देखें)"
              >
                <img
                  src={convertGoogleDriveUrlToDirect(member.photoUrl)}
                  alt={member.name}
                  referrerPolicy="no-referrer"
                  className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl object-cover shadow-lg border-2 border-indigo-400 transition-transform duration-200 group-hover/photo:scale-105 active:scale-95"
                />
                <div className="absolute -bottom-1 -right-1 p-1 bg-indigo-600 text-white rounded-lg shadow text-[8px]">
                  <Eye className="w-3 h-3" />
                </div>
              </div>
            ) : (
              <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-indigo-600 text-white flex items-center justify-center font-black text-xl shadow-lg shrink-0">
                {member.name.charAt(0).toUpperCase()}
              </div>
            )}
            <div className="min-w-0">
              <h2 className={`text-base sm:text-lg font-black truncate ${isRoyal ? 'text-amber-100' : isDark ? 'text-white' : 'text-slate-900'}`}>
                {member.name}
              </h2>
              <div className="flex items-center gap-2 text-xs opacity-75 font-bold mt-0.5">
                <span>@{member.username}</span>
                <span>•</span>
                <span className={`text-[10px] font-black uppercase px-2 py-0.5 rounded-md ${
                  isDark ? 'bg-slate-800 text-slate-300 border border-slate-700' : 'bg-slate-100 text-slate-700'
                }`}>
                  {member.role}
                </span>
              </div>
            </div>
          </div>

          <Badge status={member.status} />
        </div>

        {/* Permanent Paid Without Seat Warning */}
        {isPermWithoutSeat && (
          <div className="p-3.5 rounded-2xl bg-amber-500/15 border-2 border-amber-500/40 text-amber-200 space-y-2.5 shadow-lg">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
              <div className="flex-1 min-w-0">
                <h4 className="text-xs font-black uppercase tracking-wider text-amber-300">
                  Permanent Paid — No Seat Assigned
                </h4>
                <p className="text-[11px] font-bold text-amber-200/90 leading-tight mt-0.5">
                  इस सदस्य की रसीद <span className="underline font-black">स्थायी (PERMANENT)</span> कटी है लेकिन सिस्टम में अभी तक कोई सीट आवंटित नहीं की गई है!
                </p>
              </div>
              {onAssignSeat && (
                <button
                  type="button"
                  onClick={() => onAssignSeat({ user: member, booking: memberBooking, isPermanent: true })}
                  className="px-3 py-1.5 bg-amber-500 hover:bg-amber-400 text-slate-950 text-[10px] font-black uppercase tracking-wider rounded-xl shadow-lg shrink-0 transition-all active:scale-95"
                >
                  Assign Seat
                </button>
              )}
            </div>

            {memberBooking && (
              <div className="p-2.5 rounded-xl bg-black/40 text-[11px] font-bold space-y-1.5 border border-amber-500/20 text-amber-100">
                <div className="flex justify-between">
                  <span className="opacity-70">Receipt No:</span>
                  <span className="font-mono font-black text-amber-300">{memberBooking.receiptNo || 'Active Plan'}</span>
                </div>
                <div className="flex justify-between">
                  <span className="opacity-70">Amount Paid:</span>
                  <span className="font-black text-emerald-400">₹{memberBooking.amount}</span>
                </div>
                <div className="flex justify-between">
                  <span className="opacity-70">Plan Validity:</span>
                  <span>{formatIST(memberBooking.startDate, { dateOnly: true })} to {formatIST(memberBooking.endDate, { dateOnly: true })}</span>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Contact & Parent Info */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
          <div className={`p-3 rounded-2xl ${subCardClass}`}>
            <span className="text-[9.5px] font-black uppercase text-slate-400 block mb-1">Mobile Phone</span>
            <div className="flex items-center justify-between">
              <span className="font-black font-mono text-xs">
                {member.phone || 'No phone'}
              </span>
              {member.phone && (
                <div className="flex items-center gap-1.5">
                  <a
                    href={`tel:${member.phone}`}
                    onClick={(e) => e.stopPropagation()}
                    className="p-1.5 rounded-lg bg-indigo-500/20 text-indigo-300 hover:bg-indigo-500/30 border border-indigo-500/30 transition-all"
                    title="Call"
                  >
                    <Phone className="w-3.5 h-3.5" />
                  </a>
                  <a
                    href={`https://wa.me/91${String(member.phone).replace(/\D/g, '')}`}
                    target="_blank"
                    rel="noreferrer"
                    onClick={(e) => e.stopPropagation()}
                    className="p-1.5 rounded-lg bg-emerald-500/20 text-emerald-300 hover:bg-emerald-500/30 border border-emerald-500/30 transition-all"
                    title="WhatsApp"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                  </a>
                </div>
              )}
            </div>
          </div>

          <div className={`p-3 rounded-2xl ${subCardClass}`}>
            <span className="text-[9.5px] font-black uppercase text-slate-400 block mb-1">Cabin Manager / Parent</span>
            <span className="font-black truncate block text-xs">
              {member.parentIdname || 'System Root'}
            </span>
          </div>
        </div>

        {/* Current Seat Allocation Box */}
        <div className={`p-3.5 rounded-2xl border ${
          memberSeat 
            ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-200' 
            : 'bg-rose-500/15 border-rose-500/30 text-rose-200'
        }`}>
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-black uppercase tracking-wider opacity-80">
              Current Seat Allocation
            </span>
            <span className="text-[9px] font-black uppercase px-2.5 py-0.5 rounded-full bg-black/40 border border-white/10">
              {memberSeat ? 'Occupying Seat' : 'Unallocated'}
            </span>
          </div>

          {memberSeat ? (
            <div className="mt-2 flex items-center gap-2.5">
              <MapPin className="w-5 h-5 text-emerald-400 shrink-0" />
              <div>
                <div className="text-sm font-black text-emerald-300">
                  Seat {memberSeat.seatNumber} (Cabin {memberSeat.cabinId})
                </div>
                <div className="text-[10.5px] font-bold opacity-80">
                  Type: {memberSeat.type} • Status: {memberSeat.status}
                </div>
              </div>
            </div>
          ) : (
            <div className="mt-2 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <AlertCircle className="w-5 h-5 text-rose-400 shrink-0" />
                <div>
                  <div className="text-xs font-black text-rose-300">
                    No active seat assigned to this member
                  </div>
                  <div className="text-[10px] font-bold opacity-80">
                    Seat matrix ya direct allocation se seat allot karein.
                  </div>
                </div>
              </div>
              {onAssignSeat && memberBooking && (
                <button
                  type="button"
                  onClick={() => onAssignSeat({ user: member, booking: memberBooking, isPermanent: isPerm })}
                  className="px-3 py-1.5 bg-rose-600 hover:bg-rose-500 text-white text-[10px] font-black uppercase tracking-wider rounded-xl shadow-md shrink-0 transition-all active:scale-95"
                >
                  Assign Now
                </button>
              )}
            </div>
          )}
        </div>

        {/* Membership & All Receipts Summary */}
        <div className={`p-3.5 rounded-2xl space-y-3 ${subCardClass}`}>
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-black uppercase text-slate-400 tracking-wider flex items-center gap-1.5">
              <CreditCard className="w-3.5 h-3.5 text-emerald-400" />
              <span>All Member Receipts & Bookings ({allMemberBookings.length})</span>
            </span>
            <span className="text-[10px] font-mono font-black text-emerald-400">
              Total ₹{allMemberBookings.reduce((sum, b) => sum + (Number(b.amount) || 0), 0).toLocaleString()}
            </span>
          </div>

          {allMemberBookings.length === 0 ? (
            <div className="p-3 text-center text-xs text-slate-400">No receipts found.</div>
          ) : (
            <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
              {allMemberBookings.map((b, bIdx) => (
                <div key={b.id || bIdx} className="p-2.5 rounded-xl bg-black/25 dark:bg-black/40 border border-white/10 space-y-1">
                  <div className="flex items-center justify-between text-xs font-bold">
                    <span className="font-mono font-black text-cyan-300">
                      Receipt #{b.receiptNo || `RC-${b.id.slice(-5)}`}
                    </span>
                    <span className="font-black text-emerald-400">
                      ₹{b.amount} ({b.paymentMode || 'CASH'})
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-[10px] opacity-75 font-mono">
                    <span>{formatIST(b.startDate, { dateOnly: true })} ➔ {formatIST(b.endDate, { dateOnly: true })}</span>
                    <span className={`px-1.5 py-0.2 rounded text-[8.5px] uppercase font-black ${
                      b.status === 'APPROVED' ? 'bg-emerald-500/20 text-emerald-300' : 'bg-rose-500/20 text-rose-300'
                    }`}>
                      {b.status}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Member Seat History Audit (Max 10) */}
        <div className="space-y-2 pt-2 border-t border-white/10">
          <div className="flex items-center justify-between">
            <div>
              <h4 className="text-xs font-black uppercase tracking-wider">
                Seat History Timeline
              </h4>
              <span className="text-[9.5px] text-indigo-400 font-bold block">
                🔒 Max 10 Records Enforced
              </span>
            </div>
            <span className={`text-[10px] font-black px-2.5 py-0.5 rounded-full ${
              isDark ? 'bg-slate-800 text-slate-300 border border-slate-700' : 'bg-slate-100 text-slate-700'
            }`}>
              {memberHistory.length} / 10 Entries
            </span>
          </div>

          {memberHistory.length === 0 ? (
            <div className="p-3 text-center text-xs font-bold text-slate-400 border border-dashed border-white/15 rounded-2xl">
              No seat history logs recorded for this member.
            </div>
          ) : (
            <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
              {memberHistory.map((h, hIdx) => {
                const s = seats.find(seat => seat.id === h.seatId || seat.seatNumber === h.seatId);
                const seatDisplay = s ? `Cabin ${s?.cabinId} - Seat ${s.seatNumber}` : `Seat ${h.seatId}`;

                return (
                  <div
                    key={`member-history-${h.id || 'mh'}-${hIdx}`}
                    className={`p-2.5 rounded-xl flex justify-between items-center text-xs ${subCardClass}`}
                  >
                    <div className="min-w-0 flex-1 pr-2">
                      <div className="flex items-center gap-1.5">
                        <span className="font-black text-indigo-400 truncate">
                          {seatDisplay}
                        </span>
                        <span className={`text-[8.5px] font-black uppercase px-2 py-0.5 rounded ${
                          h.action === 'ASSIGNED' || h.action === 'MANUAL_ASSIGNED' ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30' :
                          h.action === 'VACATED' || h.action === 'MANUAL_VACATED' ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30' :
                          h.action === 'EXPIRED' ? 'bg-rose-500/20 text-rose-300 border border-rose-500/30' :
                          h.action === 'TECHNICAL_ERROR' ? 'bg-red-500/20 text-red-200 border border-red-500/40 font-black' :
                          'bg-slate-700 text-slate-200'
                        }`}>
                          {h.action === 'TECHNICAL_ERROR' ? '⚠️ ERROR' : h.action === 'MANUAL_VACATED' ? 'MANUAL VACATED' : h.action === 'MANUAL_ASSIGNED' ? 'MANUAL ASSIGNED' : h.action}
                        </span>
                      </div>
                      <span className="text-[9.5px] font-bold text-slate-400 block mt-0.5">
                        {formatIST(h.timestamp)}
                      </span>
                    </div>
                    <div className="text-right shrink-0 flex items-center gap-2">
                      <div>
                        <span className="text-[8.5px] font-black uppercase text-slate-400 block">By</span>
                        <span className="text-[10px] font-bold">
                          {h.actionByName ? h.actionByName.split(' ')[0] : 'System'}
                        </span>
                      </div>
                      {isAdmin && onDeleteHistory && (
                        <button
                          type="button"
                          onClick={() => onDeleteHistory(h)}
                          className="p-1.5 rounded-lg bg-rose-500/20 text-rose-300 hover:bg-rose-500/30 border border-rose-500/30 transition-colors shadow-xs"
                          title="Delete this history record"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="pt-2 border-t border-white/10 flex gap-2">
          {onCopyDetails && (
            <button
              type="button"
              onClick={() => {
                const summary = `Member: ${member.name}\nPhone: ${member.phone}\nRole: ${member.role}\nSeat: ${memberSeat ? `Seat ${memberSeat.seatNumber} (Cabin ${memberSeat.cabinId})` : 'Unallocated'}\nPlan: ${memberBooking?.memberstypetp || 'Standard'}\nAmount: ₹${memberBooking?.amount || 0}`;
                onCopyDetails(summary);
              }}
              className="flex-1 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-white text-xs font-black uppercase tracking-wider flex items-center justify-center gap-1.5 transition-all"
            >
              {copyFeedback ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copyFeedback ? 'Copied!' : 'Copy Summary'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-black uppercase tracking-wider"
          >
            Close (बंद करें)
          </button>
        </div>
      </div>
    </div>
  );
};

const SeatHistoryDashboard: React.FC<SeatHistoryDashboardProps> = ({ 
  currentUser, 
  allUsers, 
  seats, 
  theme, 
  bookings, 
  onRefresh, 
  appSettings, 
  pmSeatHistory 
}) => {
  const isAdmin = currentUser.role === Role.ADMIN || currentUser.role === Role.OWNER || currentUser.role === Role.MASTER;
  const isRoyal = theme === 'ROYAL';
  const isLuxury = theme === 'LUXURY';
  const isDark = theme === 'DARK' || isRoyal || isLuxury;

  const [activeTab, setActiveTab] = useState<'GLOBAL_HISTORY' | 'MEMBERS_WITHOUT_SEAT' | 'SEAT_VIEW'>(
    isAdmin ? 'GLOBAL_HISTORY' : 'SEAT_VIEW'
  );
  
  // Search & Filter State
  const [searchTerm, setSearchTerm] = useState('');
  const [memberTypeFilter, setMemberTypeFilter] = useState<MemberTypeFilter>('ALL');
  const [actionFilter, setActionFilter] = useState<string>('ALL');
  const [cabinFilter, setCabinFilter] = useState<string>('ALL');
  const [cabinManagerFilter, setCabinManagerFilter] = useState<string>('ALL');
  const [timeRangePreset, setTimeRangePreset] = useState<'ALL' | 'TODAY' | 'WEEK' | 'MONTH' | 'CUSTOM'>('ALL');
  const [dateRange, setDateRange] = useState<{ start: string; end: string }>({ start: '', end: '' });

  // Side Page / Dossier selection state
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [isSidePanelOpen, setIsSidePanelOpen] = useState<boolean>(false);
  const [expandedHistoryId, setExpandedHistoryId] = useState<string | null>(null);
  const [expandedMemberId, setExpandedMemberId] = useState<string | null>(null);
  const [selectedSeatId, setSelectedSeatId] = useState<string | null>(null);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [seatPage, setSeatPage] = useState(1);
  const [copyFeedback, setCopyFeedback] = useState(false);

  // Sentinel and Manual Operations state
  const [historyVersion, setHistoryVersion] = useState(0);
  const [isOptimizing, setIsOptimizing] = useState(false);
  const [optimizeProgress, setOptimizeProgress] = useState<{
    cleaned: number;
    total: number;
    percent: number;
  } | null>(null);
  const [optimizationResult, setOptimizationResult] = useState<{
    isOpen: boolean;
    removedInactive: number;
    removedDuplicates: number;
    removedExcessLimit?: number;
    totalCleaned: number;
    remainingCount: number;
    initialTotalCount: number;
  } | null>(null);

  // Manual Deletion states
  const [deleteConfirmItem, setDeleteConfirmItem] = useState<SeatHistory | null>(null);
  const [deleteConfirmAck, setDeleteConfirmAck] = useState<boolean>(false);
  const [deleteProgressStep, setDeleteProgressStep] = useState<string>('IDLE');
  const [isDeleting, setIsDeleting] = useState<boolean>(false);
  const [deleteSuccessToast, setDeleteSuccessToast] = useState<string | null>(null);
  const [isCheckingIntegrity, setIsCheckingIntegrity] = useState<boolean>(false);
  const [integrityFeedback, setIntegrityFeedback] = useState<string | null>(null);
  const [showGoogleSheetAuditModal, setShowGoogleSheetAuditModal] = useState<boolean>(false);

  const handleRunIntegrityAudit = async () => {
    setIsCheckingIntegrity(true);
    try {
      // Connect to online Google Sheet first and clear expired & technical error seats into Seat History
      const res = await MockDb.runGoogleSheetSeatAudit(
        { id: currentUser.id, name: currentUser.name },
        true
      );
      await onRefresh();
      setHistoryVersion(v => v + 1);
      setIntegrityFeedback(res.message);
      setTimeout(() => setIntegrityFeedback(null), 5000);
    } catch (e: any) {
      console.error(e);
      setIntegrityFeedback(`जांच में त्रुटि: ${e?.message || 'समस्या आई'}`);
    } finally {
      setIsCheckingIntegrity(false);
    }
  };

  // Bulk Selection & Bulk Deletion state
  const [historyViewMode, setHistoryViewMode] = useState<'CARDS' | 'TABLE' | 'MEMBERS'>(() => {
    try {
      const saved = localStorage.getItem('s100_seat_history_view_mode');
      if (saved === 'CARDS' || saved === 'TABLE' || saved === 'MEMBERS') return saved;
    } catch {}
    return 'CARDS';
  });
  useEffect(() => {
    try {
      localStorage.setItem('s100_seat_history_view_mode', historyViewMode);
    } catch {}
  }, [historyViewMode]);

  const [expandedMemberGroupKey, setExpandedMemberGroupKey] = useState<string | null>(null);
  const [selectedHistoryIds, setSelectedHistoryIds] = useState<Set<string>>(new Set());
  const [isBulkDeleting, setIsBulkDeleting] = useState<boolean>(false);
  const [bulkDeleteProgress, setBulkDeleteProgress] = useState<{ deleted: number; total: number; percent: number } | null>(null);
  const [showBulkDeleteModal, setShowBulkDeleteModal] = useState<boolean>(false);
  const [actionErrorToast, setActionErrorToast] = useState<string | null>(null);

  const showErrorNotice = (msg: string) => {
    setActionErrorToast(msg);
    setTimeout(() => setActionErrorToast(null), 5000);
  };

  // Direct Seat Assignment Modal state
  const [assignModalMember, setAssignModalMember] = useState<{
    user: UserType;
    booking: Booking;
    memberType: 'PERMANENT' | 'TEMPORARY';
    amount?: number;
    receiptNo?: string;
    membershipPlan?: string;
    isPermanent?: boolean;
  } | null>(null);
  const [selectedAssignSeatId, setSelectedAssignSeatId] = useState<string>('');
  const [assignCabinFilter, setAssignCabinFilter] = useState<string>('ALL');
  const [isAssigningSeat, setIsAssigningSeat] = useState<boolean>(false);

  // Members without seat tab filtering
  const [noSeatSubFilter, setNoSeatSubFilter] = useState<'ALL' | 'PERMANENT' | 'TEMPORARY'>('ALL');
  const [noSeatSearch, setNoSeatSearch] = useState<string>('');

  // Seat Matrix View state & filters
  const [matrixCabinFilter, setMatrixCabinFilter] = useState<string>('ALL');
  const [matrixStatusFilter, setMatrixStatusFilter] = useState<'ALL' | 'AVAILABLE' | 'BOOKED' | 'TEMPORARY'>('ALL');
  const [matrixSearch, setMatrixSearch] = useState<string>('');
  const [matrixSeatsPerPage, setMatrixSeatsPerPage] = useState<number>(36);
  const [matrixSelectedSeat, setMatrixSelectedSeat] = useState<Seat | null>(null);

  // Manual Delete Single History Record Handler with robust data source execution
  const handleDeleteSingle = async (item: SeatHistory) => {
    if (!item) return;
    const targetId = getHistoryItemKey(item);
    setIsDeleting(true);
    setDeleteProgressStep('INITIATING');
    try {
      setDeleteProgressStep('DATA_SOURCE_PURGE');
      await MockDb.deleteSeatHistory(targetId, currentUser.id, item);

      setSelectedHistoryIds(prev => {
        const next = new Set(prev);
        if (item.id) next.delete(item.id);
        next.delete(targetId);
        return next;
      });
      setHistoryVersion(v => v + 1);

      setDeleteProgressStep('COMPLETED');
      setDeleteSuccessToast(`सीट इतिहास रिकॉर्ड स्प्रेडशीट (SEAT_HISTORY / pmseattb), लोकल कैश और डेटाबेस से स्थायी रूप से हटा दिया गया (${item.userName || item.userId} - ${item.action})`);
      setTimeout(() => setDeleteSuccessToast(null), 5000);
      setDeleteConfirmItem(null);
      setDeleteConfirmAck(false);
      await onRefresh();
    } catch (err) {
      console.error("Delete failed:", err);
      showErrorNotice("डिलीट करने में समस्या आई। कृपया पुनः प्रयास करें।");
    } finally {
      setIsDeleting(false);
      setDeleteProgressStep('IDLE');
    }
  };

  // Toggle single item selection for bulk delete
  const handleToggleBulkSelect = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setSelectedHistoryIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  // Bulk Delete Execution
  const handleBulkDelete = async () => {
    const idsToDelete = Array.from(selectedHistoryIds);
    if (idsToDelete.length === 0) return;
    const matchedItems = history.filter(h =>
      selectedHistoryIds.has(getHistoryItemKey(h)) || (h.id && selectedHistoryIds.has(h.id))
    );
    setIsBulkDeleting(true);
    setBulkDeleteProgress({ deleted: 0, total: matchedItems.length || idsToDelete.length, percent: 0 });
    try {
      const count = await MockDb.deleteBulkSeatHistory(
        idsToDelete,
        currentUser.id,
        matchedItems,
        (deleted, total, percent) => {
          setBulkDeleteProgress({ deleted, total, percent });
        }
      );
      setSelectedHistoryIds(new Set());
      setShowBulkDeleteModal(false);
      setHistoryVersion(v => v + 1);
      setDeleteSuccessToast(`कुल ${count} सीट इतिहास रिकॉर्ड स्प्रेडशीट (SEAT_HISTORY / pmseattb) और सिस्टम से सफलतापूर्वक हटा दिए गए।`);
      setTimeout(() => setDeleteSuccessToast(null), 5000);
      await onRefresh();
    } catch (err) {
      console.error("Bulk delete failed:", err);
      showErrorNotice("थोक डिलीट करने में समस्या आई। कृपया पुनः प्रयास करें।");
    } finally {
      setIsBulkDeleting(false);
      setBulkDeleteProgress(null);
    }
  };

  // Direct Seat Assignment Execution
  const handleDirectAssignSeat = async () => {
    if (!assignModalMember || !selectedAssignSeatId) return;
    setIsAssigningSeat(true);
    try {
      await MockDb.assignSeatDirect({
        userId: assignModalMember.user.id,
        seatId: selectedAssignSeatId,
        managerId: currentUser.id,
        managerName: currentUser.name,
        memberType: assignModalMember.memberType,
        userName: assignModalMember.user.name
      });
      const assignedSeatObj = seats.find(s => s.id === selectedAssignSeatId || s.seatNumber === selectedAssignSeatId);
      const seatName = assignedSeatObj ? `Seat ${assignedSeatObj.seatNumber} (Cabin ${assignedSeatObj.cabinId})` : `Seat ${selectedAssignSeatId}`;
      setDeleteSuccessToast(`सफल आवंटन: ${assignModalMember.user.name} को ${seatName} आवंटित कर दी गई!`);
      setTimeout(() => setDeleteSuccessToast(null), 5000);
      setAssignModalMember(null);
      setSelectedAssignSeatId('');
      setHistoryVersion(v => v + 1);
      await onRefresh();
    } catch (err: any) {
      console.error("Direct seat assign failed:", err);
      showErrorNotice(`सीट आवंटन में समस्या आई: ${err?.message || 'Error'}`);
    } finally {
      setIsAssigningSeat(false);
    }
  };


  // Subscribe to MockDb updates so seat history table updates immediately after row deletion/sync
  useEffect(() => {
    const unsubscribe = MockDb.onServerUpdate(() => {
      setHistoryVersion(v => v + 1);
    });
    return () => {
      if (typeof unsubscribe === 'function') unsubscribe();
    };
  }, []);

  // Raw history with deduplication
  const history = useMemo(() => {
    const raw = MockDb.getSeatHistory();
    const seen = new Set<string>();
    const unique: SeatHistory[] = [];
    for (const h of raw) {
      if (!h) continue;
      const key = h.id || `${h.userId}-${h.seatId}-${h.timestamp}`;
      if (seen.has(key)) continue;
      seen.add(key);
      unique.push(h);
    }
    return unique;
  }, [historyVersion, bookings, pmSeatHistory]);

  // Execute optimization
  const handleOptimizeHistory = async () => {
    if (!isAdmin) return;
    setIsOptimizing(true);
    setOptimizeProgress({ cleaned: 0, total: 0, percent: 0 });
    try {
      const res = await MockDb.optimizeSeatHistory(currentUser.id, (cleaned, total, percent) => {
        setOptimizeProgress({ cleaned, total, percent });
      });
      setHistoryVersion(prev => prev + 1);
      setOptimizationResult({
        isOpen: true,
        removedInactive: res.removedInactive,
        removedDuplicates: res.removedDuplicates,
        removedExcessLimit: res.removedExcessLimit || 0,
        totalCleaned: res.totalCleaned,
        remainingCount: res.remainingCount,
        initialTotalCount: res.initialTotalCount || (res.remainingCount + res.totalCleaned)
      });
      await onRefresh();
    } catch (e) {
      console.error(e);
      showErrorNotice("Optimization failed or was interrupted");
    } finally {
      setIsOptimizing(false);
      setOptimizeProgress(null);
    }
  };

  // Distinct Cabins
  const uniqueCabins = useMemo(() => {
    const cabinIds = seats.map(s => s?.cabinId).filter(Boolean);
    return Array.from(new Set(cabinIds)).sort();
  }, [seats]);

  // Distinct Cabin Managers / Admins
  const availableCabinManagers = useMemo(() => {
    const managers = allUsers.filter(u => 
      u.role === Role.ADMIN || u.role === Role.OWNER || u.role === Role.MASTER || 
      (u.assignedCabins && u.assignedCabins.length > 0)
    );

    // Also collect distinct manager names recorded in history
    const historyManagerNames = Array.from(new Set(history.map(h => h.actionByName).filter(Boolean)));
    
    return {
      managerUsers: managers,
      allManagerNames: Array.from(new Set([
        ...managers.map(m => m.name),
        ...historyManagerNames
      ])).sort()
    };
  }, [allUsers, history]);

  // Identify ALL Members who have active/approved membership but HAVE NO SEAT ASSIGNED
  // This covers BOTH Permanent AND Temporary/Custom members as explicitly requested by user!
  const allMembersWithoutSeat = useMemo(() => {
    const list: {
      user: UserType;
      booking: Booking;
      receiptNo?: string;
      amount?: number;
      startDate?: string;
      endDate?: string;
      memberType: 'PERMANENT' | 'TEMPORARY';
      membershipPlan?: string;
      daysRemaining?: number;
      isPermanent: boolean;
    }[] = [];

    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();

    allUsers.forEach(user => {
      // Exclude Admin/Owner/Staff
      if (user.role === Role.ADMIN || user.role === Role.OWNER || user.role === Role.MASTER) return;

      // Find active or upcoming approved bookings
      const userApprovedBookings = bookings.filter(b => 
        b.userId === user.id && 
        (b.status === 'APPROVED' || b.status === 'COMING_SOON') && 
        b.recieptstatus !== 'cancel' && 
        b.receiptstatus !== 'cancel'
      );

      if (userApprovedBookings.length === 0) return;

      // Sort by end date newest first or active first
      const activeBooking = userApprovedBookings.find(b => {
        if (!b.endDate) return true;
        const end = new Date(b.endDate).getTime();
        return end >= today;
      }) || userApprovedBookings[0];

      if (!activeBooking) return;

      // Determine whether permanent or temporary
      const isPerm = activeBooking.memberstypetp === 'PERMANENT' || 
        (!activeBooking.memberstypetp && activeBooking.bookingType !== 'TEMPORARY');

      // Check if user currently holds an assigned seat in the library
      const hasSeat = seats.some(s => 
        s.currentUserId === user.id || 
        s.seattemporaryuserid === user.id ||
        (activeBooking.seatId && activeBooking.seatId.trim() !== '' && (s.id === activeBooking.seatId || s.seatNumber === activeBooking.seatId))
      );

      if (!hasSeat) {
        let daysRemaining: number | undefined;
        if (activeBooking.endDate) {
          const endMs = new Date(activeBooking.endDate).getTime();
          daysRemaining = Math.max(0, Math.ceil((endMs - today) / (1000 * 60 * 60 * 24)));
        }

        list.push({
          user,
          booking: activeBooking,
          receiptNo: activeBooking.receiptNo,
          amount: activeBooking.amount,
          startDate: activeBooking.startDate,
          endDate: activeBooking.endDate,
          memberType: isPerm ? 'PERMANENT' : 'TEMPORARY',
          membershipPlan: activeBooking.durationMonths ? `${activeBooking.durationMonths} Month Plan` : (isPerm ? 'Permanent Plan' : 'Temporary Plan'),
          daysRemaining,
          isPermanent: isPerm
        });
      }
    });

    return list;
  }, [allUsers, bookings, seats]);

  // Backward-compatible permanent members list
  const permanentMembersWithoutSeat = useMemo(() => {
    return allMembersWithoutSeat.filter(m => m.isPermanent);
  }, [allMembersWithoutSeat]);

  // Temporary members list
  const temporaryMembersWithoutSeat = useMemo(() => {
    return allMembersWithoutSeat.filter(m => !m.isPermanent);
  }, [allMembersWithoutSeat]);

  // Filtered members without seat for the dedicated tab
  const filteredMembersWithoutSeat = useMemo(() => {
    let list = [...allMembersWithoutSeat];
    if (noSeatSubFilter === 'PERMANENT') {
      list = list.filter(m => m.isPermanent);
    } else if (noSeatSubFilter === 'TEMPORARY') {
      list = list.filter(m => !m.isPermanent);
    }

    if (noSeatSearch.trim()) {
      const q = noSeatSearch.toLowerCase().trim();
      list = list.filter(m => 
        (m.user.name && String(m.user.name).toLowerCase().includes(q)) ||
        (m.user.phone && String(m.user.phone).includes(q)) ||
        (m.receiptNo && String(m.receiptNo).toLowerCase().includes(q)) ||
        (m.membershipPlan && String(m.membershipPlan).toLowerCase().includes(q))
      );
    }

    return list;
  }, [allMembersWithoutSeat, noSeatSubFilter, noSeatSearch]);

  // Autocomplete search suggestions
  const suggestedNames = useMemo(() => {
    if (!searchTerm.trim()) return [];
    const term = searchTerm.toLowerCase();
    
    const matchHistoryNames = Array.from(new Set(history.map(h => h.userName)))
      .filter(name => name && String(name).toLowerCase().includes(term));
      
    const matchUserNames = allUsers
      .map(u => u.name)
      .filter(name => name && String(name).toLowerCase().includes(term));
      
    const combinedNames = Array.from(new Set([...matchHistoryNames, ...matchUserNames]));

    const historySeats = Array.from(new Set(history.map(h => h.seatId)))
      .filter(seatId => seatId && String(seatId).toLowerCase().includes(term));
      
    const activeSeats = seats
      .flatMap(s => [s.id, s.seatNumber])
      .filter(id => id && String(id).toLowerCase().includes(term));
      
    const combinedSeats = Array.from(new Set([...historySeats, ...activeSeats]));

    const suggestions: { type: 'name' | 'seat'; value: string; display: string }[] = [];
    
    combinedNames.forEach(name => {
      suggestions.push({ type: 'name', value: name, display: name });
    });
    
    combinedSeats.forEach(seatId => {
      const s = seats.find(seat => seat.id === seatId || seat.seatNumber === seatId);
      const display = s ? `Seat ${s.seatNumber} (Cabin ${s?.cabinId})` : `Seat ${seatId}`;
      suggestions.push({ type: 'seat', value: seatId, display });
    });
    
    return suggestions.slice(0, 8);
  }, [searchTerm, history, allUsers, seats]);

  // General History Stats
  const historyStats = useMemo(() => {
    const total = history.length;
    const manualAssigned = history.filter(h => h.action === 'MANUAL_ASSIGNED').length;
    const autoAssigned = history.filter(h => h.action === 'ASSIGNED').length;
    const assigned = autoAssigned + manualAssigned;
    const manualVacated = history.filter(h => h.action === 'MANUAL_VACATED').length;
    const autoExpired = history.filter(h => h.action === 'EXPIRED').length;
    const vacated = manualVacated + history.filter(h => h.action === 'VACATED').length;
    const technicalErrors = history.filter(h => h.action === 'TECHNICAL_ERROR').length;
    const swapped = history.filter(h => h.action === 'SWAPPED' || h.action === 'CHANGED').length;
    const permanentNoSeatCount = permanentMembersWithoutSeat.length;
    const temporaryNoSeatCount = temporaryMembersWithoutSeat.length;
    const totalMembersWithoutSeat = allMembersWithoutSeat.length;

    return {
      total,
      assigned,
      manualAssigned,
      autoAssigned,
      vacated,
      manualVacated,
      expired: autoExpired,
      technicalErrors,
      swapped,
      permanentNoSeatCount,
      temporaryNoSeatCount,
      totalMembersWithoutSeat
    };
  }, [history, permanentMembersWithoutSeat, temporaryMembersWithoutSeat, allMembersWithoutSeat]);

  // Vacant / Available Seats for Direct Assignment
  const vacantSeats = useMemo(() => {
    return seats.filter(s => {
      const isBooked = s.status === 'BOOKED' || s.status === 'TEMPORARY_BOOKED';
      const hasUser = Boolean(s.currentUserId || s.seattemporaryuserid);
      return !isBooked && !hasUser;
    });
  }, [seats]);

  // Filtered Global History
  const filteredHistory = useMemo(() => {
    let list = [...history];

    // 1. Search filter
    if (searchTerm.trim()) {
      const lower = searchTerm.toLowerCase().trim();
      list = list.filter(h => {
        const u = allUsers.find(user => user.id === h.userId);
        return (
          (h.userName && String(h.userName).toLowerCase().includes(lower)) ||
          (h.seatId && String(h.seatId).toLowerCase().includes(lower)) ||
          (h.seatNumber && String(h.seatNumber).toLowerCase().includes(lower)) ||
          (h.action && String(h.action).toLowerCase().includes(lower)) ||
          (h.actionByName && String(h.actionByName).toLowerCase().includes(lower)) ||
          (h.notes && String(h.notes).toLowerCase().includes(lower)) ||
          (u?.phone && String(u.phone).includes(lower)) ||
          (u?.username && String(u.username).toLowerCase().includes(lower))
        );
      });
    }

    // 2. Member Type Filter
    if (memberTypeFilter === 'PERMANENT_NO_SEAT') {
      const targetUserIds = new Set(permanentMembersWithoutSeat.map(item => item.user.id));
      list = list.filter(h => targetUserIds.has(h.userId));
    } else if (memberTypeFilter === 'PERMANENT') {
      list = list.filter(h => h.userType === 'PERMANENT');
    } else if (memberTypeFilter === 'TEMPORARY') {
      list = list.filter(h => h.userType === 'TEMPORARY');
    } else if (memberTypeFilter === 'CUSTOM') {
      list = list.filter(h => {
        const u = allUsers.find(user => user.id === h.userId);
        const bk = bookings.find(b => b.userId === h.userId && (b.status === 'APPROVED' || b.status === 'COMING_SOON'));
        return bk?.paymentMode === 'SPLIT' || (u?.username && String(u.username).toLowerCase().includes('custom')) || bk?.amount === 0;
      });
    }

    // 3. Action Filter
    if (actionFilter === 'ASSIGNED') {
      list = list.filter(h => h.action === 'ASSIGNED' || h.action === 'MANUAL_ASSIGNED');
    } else if (actionFilter === 'MANUAL_ASSIGNED') {
      list = list.filter(h => h.action === 'MANUAL_ASSIGNED');
    } else if (actionFilter === 'VACATED') {
      list = list.filter(h => h.action === 'VACATED' || h.action === 'MANUAL_VACATED');
    } else if (actionFilter === 'MANUAL_VACATED') {
      list = list.filter(h => h.action === 'MANUAL_VACATED');
    } else if (actionFilter === 'EXPIRED') {
      list = list.filter(h => h.action === 'EXPIRED');
    } else if (actionFilter === 'TECHNICAL_ERROR') {
      list = list.filter(h => h.action === 'TECHNICAL_ERROR');
    } else if (actionFilter === 'SWAPPED') {
      list = list.filter(h => h.action === 'SWAPPED' || h.action === 'CHANGED');
    }

    // 4. Cabin Filter
    if (cabinFilter !== 'ALL') {
      list = list.filter(h => {
        const seat = seats.find(s => s.id === h.seatId || s.seatNumber === h.seatId);
        return seat?.cabinId === cabinFilter;
      });
    }

    // 5. Cabin Manager / Approver Filter
    if (cabinManagerFilter !== 'ALL') {
      list = list.filter(h => {
        const u = allUsers.find(user => user.id === h.userId);
        const matchActionBy = h.actionByName && h.actionByName.toLowerCase().includes(cabinManagerFilter.toLowerCase());
        const matchParent = u?.parentIdname && u.parentIdname.toLowerCase().includes(cabinManagerFilter.toLowerCase());
        return matchActionBy || matchParent;
      });
    }

    // 6. Time Range Filter (using robust IST-aware date parser)
    const now = new Date();
    if (timeRangePreset === 'TODAY') {
      const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
      list = list.filter(h => parseFlexibleDateMs(h.timestamp) >= todayStart);
    } else if (timeRangePreset === 'WEEK') {
      const weekStart = Date.now() - 7 * 24 * 60 * 60 * 1000;
      list = list.filter(h => parseFlexibleDateMs(h.timestamp) >= weekStart);
    } else if (timeRangePreset === 'MONTH') {
      const monthStart = Date.now() - 30 * 24 * 60 * 60 * 1000;
      list = list.filter(h => parseFlexibleDateMs(h.timestamp) >= monthStart);
    } else if (timeRangePreset === 'CUSTOM') {
      if (dateRange.start) {
        const startMs = parseFlexibleDateMs(dateRange.start);
        list = list.filter(h => parseFlexibleDateMs(h.timestamp) >= startMs);
      }
      if (dateRange.end) {
        const endDate = new Date(dateRange.end);
        endDate.setHours(23, 59, 59, 999);
        list = list.filter(h => parseFlexibleDateMs(h.timestamp) <= endDate.getTime());
      }
    }

    // Sort newest first
    return list.sort((a, b) => parseFlexibleDateMs(b?.timestamp) - parseFlexibleDateMs(a?.timestamp));
  }, [
    history, 
    searchTerm, 
    memberTypeFilter, 
    actionFilter, 
    cabinFilter, 
    cabinManagerFilter, 
    timeRangePreset, 
    dateRange, 
    allUsers, 
    bookings, 
    seats, 
    permanentMembersWithoutSeat
  ]);

  // Identify records exceeding the 10-per-member cap across full history
  const excessOver10Keys = useMemo(() => {
    const byMember = new Map<string, SeatHistory[]>();
    for (const h of history) {
      const mKey = String(h.userId || h.userName || '').trim().toLowerCase();
      if (!mKey) continue;
      if (!byMember.has(mKey)) byMember.set(mKey, []);
      byMember.get(mKey)!.push(h);
    }
    const keys: string[] = [];
    byMember.forEach((items) => {
      if (items.length <= 10) return;
      const sorted = [...items].sort((a, b) => parseFlexibleDateMs(b.timestamp) - parseFlexibleDateMs(a.timestamp));
      sorted.slice(10).forEach(excessItem => {
        keys.push(getHistoryItemKey(excessItem));
      });
    });
    return keys;
  }, [history]);

  // Member-wise grouped view (for Optional Member Summary view)
  const memberSummaryGroups = useMemo(() => {
    const byMember = new Map<string, {
      memberKey: string;
      userId: string;
      userName: string;
      userPhone?: string;
      logs: SeatHistory[];
      latestMs: number;
    }>();

    for (const h of filteredHistory) {
      const mKey = String(h.userId || h.userName || 'unknown').trim().toLowerCase();
      const tsMs = parseFlexibleDateMs(h.timestamp);
      const u = allUsers.find(user => user.id === h.userId);
      if (!byMember.has(mKey)) {
        byMember.set(mKey, {
          memberKey: mKey,
          userId: h.userId,
          userName: u?.name || h.userName || 'Unknown Member',
          userPhone: u?.phone ? String(u.phone) : undefined,
          logs: [],
          latestMs: tsMs
        });
      }
      const entry = byMember.get(mKey)!;
      entry.logs.push(h);
      if (tsMs > entry.latestMs) entry.latestMs = tsMs;
    }

    return Array.from(byMember.values()).map(group => ({
      ...group,
      logs: [...group.logs].sort((a, b) => parseFlexibleDateMs(b.timestamp) - parseFlexibleDateMs(a.timestamp))
    })).sort((a, b) => {
      const aOver = a.logs.length > 10 ? 1 : 0;
      const bOver = b.logs.length > 10 ? 1 : 0;
      if (aOver !== bOver) return bOver - aOver;
      return b.latestMs - a.latestMs;
    });
  }, [filteredHistory, allUsers]);

  // Quick quantity selector helper
  const handleSelectQuantity = (qty: number) => {
    if (filteredHistory.length === 0) return;
    const keys = filteredHistory.slice(0, qty).map(getHistoryItemKey);
    setSelectedHistoryIds(new Set(keys));
  };

  // Incremental 10-by-10 batch loading across History, Member Summary, and No-Seat tabs
  const historyBatchResetKey = `${activeTab}|${historyViewMode}|${memberTypeFilter}|${actionFilter}|${cabinFilter}|${cabinManagerFilter}|${timeRangePreset}|${dateRange.start}|${dateRange.end}`;

  const historyBatch = useIncrementalBatchList(filteredHistory, {
    batchSize: 10,
    searchQuery: searchTerm,
    resetKey: historyBatchResetKey
  });

  const memberSummaryBatch = useIncrementalBatchList(memberSummaryGroups, {
    batchSize: 10,
    searchQuery: searchTerm,
    resetKey: historyBatchResetKey
  });

  const noSeatBatch = useIncrementalBatchList(filteredMembersWithoutSeat, {
    batchSize: 10,
    searchQuery: noSeatSearch,
    resetKey: `${activeTab}|${noSeatSubFilter}`
  });

  const displayedHistory = historyBatch.visibleItems;

  // Grouped history by day (normalized by IST date to avoid any timezone duplicate buckets)
  const groupedHistory = useMemo(() => {
    const groups: { [dateKey: string]: { dateKey: string; label: string; dateMs: number; items: SeatHistory[] } } = {};
    const todayDateOnly = formatIST(MockDb.getISTDate(), { dateOnly: true }).toUpperCase();
    
    const tempYest = new Date(MockDb.getISTDate());
    tempYest.setDate(tempYest.getDate() - 1);
    const yesterdayDateOnly = formatIST(tempYest.toISOString(), { dateOnly: true }).toUpperCase();

    displayedHistory.forEach(item => {
      const dateKey = formatIST(item.timestamp, { dateOnly: true }).toUpperCase();
      const itemMs = parseFlexibleDateMs(item.timestamp);
      
      let label = '';
      if (dateKey === todayDateOnly) {
        label = '📅 TODAY (आज)';
      } else if (dateKey === yesterdayDateOnly) {
        label = '📅 YESTERDAY (बीता हुआ कल)';
      } else {
        label = '📅 ' + dateKey;
      }

      if (!groups[dateKey]) {
        groups[dateKey] = {
          dateKey,
          label,
          dateMs: itemMs,
          items: []
        };
      } else if (itemMs > groups[dateKey].dateMs) {
        groups[dateKey].dateMs = itemMs;
      }
      groups[dateKey].items.push(item);
    });

    return Object.keys(groups)
      .sort((a, b) => groups[b].dateMs - groups[a].dateMs)
      .map(key => groups[key]);
  }, [displayedHistory]);

  // Active Member for Side Dossier
  const selectedMember = useMemo(() => {
    if (!selectedUserId) return null;
    return allUsers.find(u => u.id === selectedUserId) || null;
  }, [selectedUserId, allUsers]);

  // Active Member's active booking
  const selectedMemberBooking = useMemo(() => {
    if (!selectedUserId) return null;
    return bookings.find(b => 
      b.userId === selectedUserId && 
      (b.status === 'APPROVED' || b.status === 'COMING_SOON') && 
      b.recieptstatus !== 'cancel' && 
      b.receiptstatus !== 'cancel'
    ) || bookings.filter(b => b.userId === selectedUserId).sort((a, b) => parseFlexibleDateMs(b.timestamp) - parseFlexibleDateMs(a.timestamp))[0] || null;
  }, [selectedUserId, bookings]);

  // Active Member's Current Assigned Seat
  const selectedMemberSeat = useMemo(() => {
    if (!selectedUserId) return null;
    return seats.find(s => s.currentUserId === selectedUserId || s.seattemporaryuserid === selectedUserId) || null;
  }, [selectedUserId, seats]);

  // Active Member's Seat History (Strictly capped at latest 10 details per member!)
  const selectedMemberHistory = useMemo(() => {
    if (!selectedUserId) return [];
    return history
      .filter(h => h.userId === selectedUserId)
      .sort((a, b) => parseFlexibleDateMs(b.timestamp) - parseFlexibleDateMs(a.timestamp))
      .slice(0, 10); // Strictly max 10 records per member!
  }, [selectedUserId, history]);

  // Check if selected member is Permanent with no seat
  const isSelectedMemberPermWithoutSeat = useMemo(() => {
    if (!selectedMember || !selectedMemberBooking) return false;
    const isPerm = selectedMemberBooking.memberstypetp === 'PERMANENT' || 
      (!selectedMemberBooking.memberstypetp && selectedMemberBooking.bookingType !== 'TEMPORARY');
    const isApproved = selectedMemberBooking.status === 'APPROVED' || selectedMemberBooking.status === 'COMING_SOON';
    return isPerm && isApproved && !selectedMemberSeat;
  }, [selectedMember, selectedMemberBooking, selectedMemberSeat]);

  // Handle export to CSV
  const handleExport = () => {
    const dataToExport = filteredHistory;
    const headers = [
      'Action', 'User Name', 'Phone', 'User Type', 'Seat ID', 
      'Previous Seat ID', 'Timestamp (IST)', 'Action By', 'Start Date', 'End Date'
    ];
    
    const rows = dataToExport.map(item => {
      const u = allUsers.find(user => user.id === item.userId);
      return [
        item.action,
        item.userName,
        u?.phone || 'N/A',
        item.userType || 'N/A',
        item.seatId,
        item.previousSeatId || 'N/A',
        formatIST(item.timestamp),
        item.actionByName,
        item.startDate ? formatIST(item.startDate, { dateOnly: true }) : 'N/A',
        item.endDate ? formatIST(item.endDate, { dateOnly: true }) : 'N/A'
      ];
    });
    
    const csvContent = "\uFEFF" + headers.join(",") + "\n" 
      + rows.map(e => e.map(val => {
          const str = String(val).replace(/"/g, '""');
          return `"${str}"`;
      }).join(",")).join("\n");
      
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute("download", `seat_audit_logs_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleCopyDetails = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopyFeedback(true);
    setTimeout(() => setCopyFeedback(false), 2000);
  };

  const clearAllFilters = () => {
    setSearchTerm('');
    setMemberTypeFilter('ALL');
    setActionFilter('ALL');
    setCabinFilter('ALL');
    setCabinManagerFilter('ALL');
    setTimeRangePreset('ALL');
    setDateRange({ start: '', end: '' });
  };

  return (
    <div className="space-y-3 pb-8 px-1 sm:px-2 max-w-7xl mx-auto w-full max-w-full overflow-x-hidden min-w-0">
      {/* EXECUTIVE TOP HEADER BAR */}
      <div className="bg-white dark:bg-neutral-900 text-slate-900 dark:text-white p-3.5 sm:p-5 rounded-2xl border border-slate-200 dark:border-neutral-800 shadow-sm relative overflow-hidden">
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-3 sm:gap-4">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <div className="p-2 rounded-xl bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-200 dark:border-indigo-800 text-indigo-600 dark:text-indigo-400 shrink-0">
                <History className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h1 className="text-base sm:text-lg font-black tracking-tight text-slate-900 dark:text-white flex flex-wrap items-center gap-2">
                  <span>Historic Seat Matrix & Audit Logs</span>
                  <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-indigo-100 dark:bg-indigo-950/80 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
                    सीट इतिहास एवं ऑडिट
                  </span>
                </h1>
                <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 font-bold truncate">
                  स्थायी व अस्थायी सदस्य इतिहास • प्रति सदस्य अधिकतम 10 रिकॉर्ड सुरक्षित
                </p>
              </div>
            </div>
          </div>

          {/* Quick Action Buttons & View Switcher */}
          <div className="flex flex-wrap items-center gap-2 max-w-full">
            <button
              onClick={() => setIsSidePanelOpen(prev => !prev)}
              className={`h-9 px-3 sm:px-3.5 rounded-xl border text-xs font-black uppercase tracking-wider flex items-center gap-1.5 sm:gap-2 transition-all shrink-0 ${
                isSidePanelOpen
                  ? 'bg-indigo-600 border-indigo-500 text-white shadow-sm'
                  : 'bg-slate-100 hover:bg-slate-200 dark:bg-neutral-800 dark:hover:bg-neutral-700 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-neutral-700'
              }`}
              title="Toggle separate side panel dossier"
            >
              <UserCheck className="w-4 h-4" />
              <span className="hidden sm:inline">Side Dossier</span>
              <span className="sm:hidden">Dossier</span>
              {selectedMember && (
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              )}
            </button>

            <button
              onClick={handleExport}
              className="h-9 px-3 rounded-xl border bg-slate-100 hover:bg-slate-200 dark:bg-neutral-800 dark:hover:bg-neutral-700 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-neutral-700 text-xs font-black uppercase tracking-wider flex items-center gap-1.5 transition-all shrink-0"
              title="Export filtered logs to CSV"
            >
              <Download className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
              <span>Export CSV</span>
            </button>

            {/* Run Integrity & Sentinel Audit Button */}
            {isAdmin && (
              <>
                <button
                  onClick={() => setShowGoogleSheetAuditModal(true)}
                  className="h-9 px-3 sm:px-3.5 rounded-xl border text-xs font-black uppercase tracking-wider flex items-center gap-1.5 transition-all shrink-0 bg-gradient-to-r from-emerald-600 via-teal-600 to-emerald-700 hover:from-emerald-500 hover:to-teal-500 text-white border-emerald-500 shadow-sm"
                  title="Google Sheet से कनेक्ट करके टेक्निकल एरर व एक्सपायर्ड सीटें स्कैन करें व हिस्ट्री में दर्ज करें"
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>Google Sheet सीट ऑडिट (Sentinel)</span>
                </button>

                <button
                  onClick={handleRunIntegrityAudit}
                  disabled={isCheckingIntegrity}
                  className={`h-9 px-3 sm:px-3.5 rounded-xl border text-xs font-black uppercase tracking-wider flex items-center gap-1.5 transition-all shrink-0 ${
                    isCheckingIntegrity
                      ? 'bg-slate-100 dark:bg-neutral-800 text-slate-400 border-slate-200 dark:border-neutral-700 cursor-not-allowed animate-pulse'
                      : 'bg-emerald-700/80 hover:bg-emerald-600 text-white border-emerald-600 shadow-sm'
                  }`}
                  title="सीट व सदस्यता शुद्धता जांच: Scan and auto-clear unapproved occupants, approve coming-soon, and fix technical errors"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isCheckingIntegrity ? 'animate-spin' : ''}`} />
                  <span>{isCheckingIntegrity ? 'जांच जारी...' : 'Quick Heal'}</span>
                </button>
              </>
            )}

            {isAdmin && (
              <button
                onClick={handleOptimizeHistory}
                disabled={isOptimizing}
                className={`h-9 px-3 sm:px-3.5 rounded-xl border text-xs font-black uppercase tracking-wider flex items-center gap-1.5 transition-all shrink-0 ${
                  isOptimizing
                    ? 'bg-slate-100 dark:bg-neutral-800 text-slate-400 border-slate-200 dark:border-neutral-700 cursor-not-allowed animate-pulse'
                    : 'bg-indigo-600 hover:bg-indigo-500 text-white border-indigo-600 shadow-sm'
                }`}
                title="De-duplicate and auto-purge oldest history beyond 10 per member from spreadsheet"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>{isOptimizing ? 'सफ़ाई जारी...' : 'Clean 10-Limit'}</span>
              </button>
            )}

            {/* View Switcher with prominent active tabs */}
            <div className="flex bg-slate-100 dark:bg-neutral-800 p-1 rounded-xl border border-slate-200 dark:border-neutral-700 overflow-x-auto max-w-full">
              <button
                onClick={() => setActiveTab('GLOBAL_HISTORY')}
                className={`px-3 py-1.5 rounded-lg text-xs font-black uppercase tracking-wider transition-all flex items-center gap-1.5 shrink-0 ${
                  activeTab === 'GLOBAL_HISTORY' 
                    ? 'bg-indigo-600 text-white shadow-xs' 
                    : 'text-slate-600 dark:text-slate-300 hover:text-indigo-600 dark:hover:text-white'
                }`}
              >
                <History className="w-3.5 h-3.5" />
                <span>Timeline (टाइमलाइन)</span>
              </button>

              <button
                onClick={() => setActiveTab('MEMBERS_WITHOUT_SEAT')}
                className={`px-3 py-1.5 rounded-lg text-xs font-black uppercase tracking-wider transition-all flex items-center gap-1.5 shrink-0 relative ${
                  activeTab === 'MEMBERS_WITHOUT_SEAT' 
                    ? 'bg-amber-500 text-white shadow-xs' 
                    : 'text-amber-700 dark:text-amber-400 hover:text-amber-800 dark:hover:text-amber-300'
                }`}
              >
                <AlertTriangle className="w-3.5 h-3.5" />
                <span>Pending (सीट बाकी)</span>
                {historyStats.totalMembersWithoutSeat > 0 && (
                  <span className={`px-1.5 py-0.2 rounded-full text-[9px] font-black ${
                    activeTab === 'MEMBERS_WITHOUT_SEAT' ? 'bg-white text-amber-800' : 'bg-amber-500 text-white animate-pulse'
                  }`}>
                    {historyStats.totalMembersWithoutSeat}
                  </span>
                )}
              </button>

              <button
                onClick={() => setActiveTab('SEAT_VIEW')}
                className={`px-3 py-1.5 rounded-lg text-xs font-black uppercase tracking-wider transition-all flex items-center gap-1.5 shrink-0 ${
                  activeTab === 'SEAT_VIEW' 
                    ? 'bg-indigo-600 text-white shadow-xs' 
                    : 'text-slate-600 dark:text-slate-300 hover:text-indigo-600 dark:hover:text-white'
                }`}
              >
                <MapPin className="w-3.5 h-3.5" />
                <span>Matrix (सीट मैट्रिक्स)</span>
                <span className={`px-1.5 py-0.2 rounded-full text-[9px] font-black ${
                  activeTab === 'SEAT_VIEW' ? 'bg-indigo-200 text-indigo-900' : 'bg-slate-200 dark:bg-neutral-700 text-slate-700 dark:text-slate-300'
                }`}>
                  {seats.length}
                </span>
              </button>
            </div>
          </div>
        </div>

        {/* METRICS ROW */}
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2 mt-4 pt-3.5 border-t border-slate-100 dark:border-neutral-800 text-xs">
          <div className="bg-slate-50 dark:bg-neutral-800/70 p-2.5 rounded-xl border border-slate-200/80 dark:border-neutral-700/80">
            <span className="text-[10px] font-black uppercase text-slate-500 dark:text-slate-400 tracking-wider block">Total Logs (कुल)</span>
            <span className="text-base font-black text-slate-900 dark:text-white">{historyStats.total}</span>
            <span className="text-[9px] text-slate-400 dark:text-slate-500 block font-bold mt-0.5">Spreadsheet Synced</span>
          </div>

          <div className="bg-emerald-50/70 dark:bg-emerald-950/20 p-2.5 rounded-xl border border-emerald-200/80 dark:border-emerald-800/40">
            <span className="text-[10px] font-black uppercase text-emerald-700 dark:text-emerald-400 tracking-wider block">Assigned (आवंटित)</span>
            <span className="text-base font-black text-emerald-700 dark:text-emerald-400">{historyStats.assigned}</span>
            <span className="text-[9px] text-emerald-600/75 dark:text-emerald-500/75 block font-bold mt-0.5">Manual: {historyStats.manualAssigned} • Auto: {historyStats.autoAssigned}</span>
          </div>

          <div className="bg-orange-50/70 dark:bg-orange-950/20 p-2.5 rounded-xl border border-orange-200/80 dark:border-orange-800/40">
            <span className="text-[10px] font-black uppercase text-orange-700 dark:text-orange-400 tracking-wider block">Manual Vacate (प्रबंधक)</span>
            <span className="text-base font-black text-orange-700 dark:text-orange-400">{historyStats.manualVacated}</span>
            <span className="text-[9px] text-orange-600/75 dark:text-orange-500/75 block font-bold mt-0.5">By Admin / Manager</span>
          </div>

          <div className="bg-rose-50/70 dark:bg-rose-950/20 p-2.5 rounded-xl border border-rose-200/80 dark:border-rose-800/40">
            <span className="text-[10px] font-black uppercase text-rose-700 dark:text-rose-400 tracking-wider block">Auto-Expired (सिस्टम)</span>
            <span className="text-base font-black text-rose-700 dark:text-rose-400">{historyStats.expired}</span>
            <span className="text-[9px] text-rose-600/75 dark:text-rose-500/75 block font-bold mt-0.5">Membership Over</span>
          </div>

          <div className="bg-red-100/70 dark:bg-red-950/40 p-2.5 rounded-xl border border-red-300 dark:border-red-800/60">
            <span className="text-[10px] font-black uppercase text-red-800 dark:text-red-300 tracking-wider block">Error Fix (त्रुटि सुधारी)</span>
            <span className="text-base font-black text-red-900 dark:text-red-200">{historyStats.technicalErrors}</span>
            <span className="text-[9px] text-red-700/80 dark:text-red-400/80 block font-bold mt-0.5">No Approved Plan</span>
          </div>

          {/* ACTIVE MEMBERS WITH NO SEAT (SPECIAL FOCUS) */}
          <div 
            onClick={() => setActiveTab('MEMBERS_WITHOUT_SEAT')}
            className={`p-2.5 rounded-xl border transition-all cursor-pointer ${
              historyStats.totalMembersWithoutSeat > 0 
                ? 'bg-amber-50 dark:bg-amber-950/40 border-2 border-amber-400 dark:border-amber-600 text-amber-900 dark:text-amber-200 shadow-xs ring-1 ring-amber-500/20' 
                : 'bg-slate-50 dark:bg-neutral-800/70 border border-slate-200/80 dark:border-neutral-700 text-slate-500'
            }`}
            title="Click to view all members who paid/have membership without an assigned seat"
          >
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-black uppercase tracking-wider block text-amber-800 dark:text-amber-400">
                Awaiting Seat (सीट बाकी)
              </span>
              {historyStats.totalMembersWithoutSeat > 0 && (
                <span className="w-2 h-2 rounded-full bg-amber-500 animate-ping" />
              )}
            </div>
            <span className="text-base font-black text-amber-800 dark:text-amber-300">
              {historyStats.totalMembersWithoutSeat}
            </span>
            <span className="text-[9px] text-amber-700/90 dark:text-amber-400/90 block font-bold mt-0.5 truncate">
              Perm: {historyStats.permanentNoSeatCount} • Temp: {historyStats.temporaryNoSeatCount}
            </span>
          </div>
        </div>

        {/* Integrity Audit Feedback Banner */}
        {integrityFeedback && (
          <div className="mt-3 p-3 bg-emerald-500/10 border border-emerald-500/30 rounded-xl flex items-center justify-between text-emerald-700 dark:text-emerald-300 text-xs font-bold animate-in fade-in slide-in-from-top-2">
            <div className="flex items-center gap-2">
              <CheckCircle className="w-4 h-4 text-emerald-500 shrink-0" />
              <span>{integrityFeedback}</span>
            </div>
            <button
              onClick={() => setIntegrityFeedback(null)}
              className="p-1 hover:bg-emerald-500/20 rounded-md text-emerald-600 dark:text-emerald-300"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Delete Success Toast Banner */}
        {deleteSuccessToast && (
          <div className="mt-3 p-3 bg-emerald-500/10 border border-emerald-500/30 rounded-xl flex items-center justify-between text-emerald-700 dark:text-emerald-300 text-xs font-bold animate-in fade-in slide-in-from-top-2">
            <div className="flex items-center gap-2">
              <CheckCircle className="w-4 h-4 text-emerald-500 shrink-0" />
              <span>{deleteSuccessToast}</span>
            </div>
            <button
              onClick={() => setDeleteSuccessToast(null)}
              className="p-1 hover:bg-emerald-500/20 rounded-md text-emerald-600 dark:text-emerald-300"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Action Error Toast Banner */}
        {actionErrorToast && (
          <div className="mt-3 p-3 bg-rose-500/10 border border-rose-500/30 rounded-xl flex items-center justify-between text-rose-700 dark:text-rose-300 text-xs font-bold animate-in fade-in slide-in-from-top-2">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-500 shrink-0" />
              <span>{actionErrorToast}</span>
            </div>
            <button
              onClick={() => setActionErrorToast(null)}
              className="p-1 hover:bg-rose-500/20 rounded-md text-rose-600 dark:text-rose-300"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* COMPREHENSIVE FILTER CONSOLE */}
      <div className="bg-white dark:bg-neutral-900 p-3.5 sm:p-4 rounded-2xl border border-slate-200 dark:border-neutral-800 shadow-xs space-y-3">
        {/* ROW 1: Search and Primary Selects */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
          {/* Search bar with Autocomplete */}
          <div className="relative lg:col-span-2">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input 
              type="text" 
              placeholder="Search member, phone, seat, manager..." 
              className="w-full pl-9 pr-8 py-2 rounded-xl border border-slate-200 dark:border-neutral-700 dark:bg-neutral-800 text-xs font-bold outline-none focus:ring-2 focus:ring-indigo-500 dark:text-white transition-all"
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                setShowSuggestions(true);
              }}
              onFocus={() => setShowSuggestions(true)}
              onBlur={() => setTimeout(() => setShowSuggestions(false), 250)}
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => {
                  setSearchTerm('');
                  setShowSuggestions(false);
                }}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-full hover:bg-slate-100 dark:hover:bg-neutral-700"
                title="Clear"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}

            {/* Suggestions dropdown */}
            {showSuggestions && suggestedNames.length > 0 && (
              <div className="absolute left-0 right-0 top-full mt-1.5 bg-white dark:bg-neutral-900 border border-slate-200 dark:border-neutral-800 rounded-xl shadow-xl z-50 max-h-56 overflow-y-auto divide-y divide-slate-100 dark:divide-neutral-800">
                {suggestedNames.map((sug, idx) => (
                  <div
                    key={idx}
                    onMouseDown={(e) => {
                      e.preventDefault();
                      setSearchTerm(sug.value);
                      setShowSuggestions(false);
                    }}
                    className="w-full text-left px-3 py-2 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-neutral-800 flex items-center justify-between cursor-pointer"
                  >
                    <div className="flex items-center gap-2">
                      {sug.type === 'name' ? (
                        <User className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                      ) : (
                        <MapPin className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                      )}
                      <span>{sug.display}</span>
                    </div>
                    <span className="text-[9px] font-black uppercase text-slate-400 bg-slate-100 dark:bg-neutral-800 px-1.5 py-0.5 rounded">
                      {sug.type}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Member Type Filter (Permanent, Temporary, Custom, Permanent-No-Seat) */}
          <div>
            <select
              value={memberTypeFilter}
              onChange={(e) => setMemberTypeFilter(e.target.value as MemberTypeFilter)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-neutral-700 dark:bg-neutral-800 text-xs font-extrabold uppercase outline-none focus:ring-2 focus:ring-indigo-500 dark:text-white"
            >
              <option value="ALL">All Member Types</option>
              <option value="PERMANENT_NO_SEAT">⚠️ Permanent (Seat Pending)</option>
              <option value="PERMANENT">Permanent Members</option>
              <option value="TEMPORARY">Temporary / Guest</option>
              <option value="CUSTOM">Custom Plan Members</option>
            </select>
          </div>

          {/* Cabin Filter */}
          <div>
            <select
              value={cabinFilter}
              onChange={(e) => setCabinFilter(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-neutral-700 dark:bg-neutral-800 text-xs font-extrabold uppercase outline-none focus:ring-2 focus:ring-indigo-500 dark:text-white"
            >
              <option value="ALL">All Cabins</option>
              {uniqueCabins.map(cab => (
                <option key={cab} value={cab}>Cabin {cab}</option>
              ))}
            </select>
          </div>

          {/* Cabin Manager / Approver Filter */}
          <div>
            <select
              value={cabinManagerFilter}
              onChange={(e) => setCabinManagerFilter(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-neutral-700 dark:bg-neutral-800 text-xs font-extrabold uppercase outline-none focus:ring-2 focus:ring-indigo-500 dark:text-white"
            >
              <option value="ALL">All Cabin Managers</option>
              {availableCabinManagers.allManagerNames.map(name => (
                <option key={name} value={name}>{name}</option>
              ))}
            </select>
          </div>
        </div>

        {/* ROW 2: Event Type, Time Range Presets & Quick Tag Buttons */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2.5 border-t border-slate-100 dark:border-neutral-800">
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 mr-1">
              Quick Filter:
            </span>

            {/* Special Highlight: Permanent No Seat */}
            <button
              onClick={() => setMemberTypeFilter(memberTypeFilter === 'PERMANENT_NO_SEAT' ? 'ALL' : 'PERMANENT_NO_SEAT')}
              className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider border transition-all flex items-center gap-1.5 ${
                memberTypeFilter === 'PERMANENT_NO_SEAT'
                  ? 'bg-amber-500 text-white border-amber-600 shadow-sm'
                  : 'bg-amber-50 dark:bg-amber-950/30 text-amber-700 dark:text-amber-400 border-amber-200 dark:border-amber-800/40 hover:bg-amber-100'
              }`}
            >
              <AlertTriangle className="w-3 h-3" />
              <span>Permanent: No Seat ({historyStats.permanentNoSeatCount})</span>
            </button>

            {/* Event Action Buttons */}
            <button
              onClick={() => setActionFilter(actionFilter === 'ASSIGNED' ? 'ALL' : 'ASSIGNED')}
              className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider border transition-all ${
                actionFilter === 'ASSIGNED'
                  ? 'bg-emerald-600 text-white border-emerald-700 shadow-sm'
                  : 'bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800/40 hover:bg-emerald-100'
              }`}
            >
              🟢 Assigned ({historyStats.assigned})
            </button>

            <button
              onClick={() => setActionFilter(actionFilter === 'MANUAL_ASSIGNED' ? 'ALL' : 'MANUAL_ASSIGNED')}
              className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider border transition-all flex items-center gap-1 ${
                actionFilter === 'MANUAL_ASSIGNED'
                  ? 'bg-teal-600 text-white border-teal-700 shadow-sm'
                  : 'bg-teal-50 dark:bg-teal-950/30 text-teal-700 dark:text-teal-400 border-teal-200 dark:border-teal-800/40 hover:bg-teal-100'
              }`}
            >
              <span>👤 Manual Assign ({historyStats.manualAssigned})</span>
            </button>

            <button
              onClick={() => setActionFilter(actionFilter === 'VACATED' ? 'ALL' : 'VACATED')}
              className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider border transition-all ${
                actionFilter === 'VACATED'
                  ? 'bg-amber-600 text-white border-amber-700 shadow-sm'
                  : 'bg-amber-50 dark:bg-amber-950/30 text-amber-700 dark:text-amber-400 border-amber-200 dark:border-amber-800/40 hover:bg-amber-100'
              }`}
            >
              🟡 All Vacated ({historyStats.vacated + historyStats.expired})
            </button>

            <button
              onClick={() => setActionFilter(actionFilter === 'MANUAL_VACATED' ? 'ALL' : 'MANUAL_VACATED')}
              className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider border transition-all flex items-center gap-1 ${
                actionFilter === 'MANUAL_VACATED'
                  ? 'bg-orange-600 text-white border-orange-700 shadow-sm'
                  : 'bg-orange-50 dark:bg-orange-950/30 text-orange-700 dark:text-orange-400 border-orange-200 dark:border-orange-800/40 hover:bg-orange-100'
              }`}
            >
              <span>✋ Manual Vacated ({historyStats.manualVacated})</span>
            </button>

            <button
              onClick={() => setActionFilter(actionFilter === 'EXPIRED' ? 'ALL' : 'EXPIRED')}
              className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider border transition-all ${
                actionFilter === 'EXPIRED'
                  ? 'bg-rose-600 text-white border-rose-700 shadow-sm'
                  : 'bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-400 border-rose-200 dark:border-rose-800/40 hover:bg-rose-100'
              }`}
            >
              🔴 Auto-Expired ({historyStats.expired})
            </button>

            <button
              onClick={() => setActionFilter(actionFilter === 'TECHNICAL_ERROR' ? 'ALL' : 'TECHNICAL_ERROR')}
              className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider border transition-all flex items-center gap-1 ${
                actionFilter === 'TECHNICAL_ERROR'
                  ? 'bg-red-600 text-white border-red-700 shadow-sm'
                  : 'bg-red-50 dark:bg-red-950/30 text-red-700 dark:text-red-400 border-red-200 dark:border-red-800/40 hover:bg-red-100'
              }`}
            >
              <AlertTriangle className="w-3 h-3 text-red-500" />
              <span>⚠️ त्रुटि (Error: {historyStats.technicalErrors})</span>
            </button>

            <button
              onClick={() => setActionFilter(actionFilter === 'SWAPPED' ? 'ALL' : 'SWAPPED')}
              className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider border transition-all ${
                actionFilter === 'SWAPPED'
                  ? 'bg-blue-600 text-white border-blue-700 shadow-sm'
                  : 'bg-blue-50 dark:bg-blue-950/30 text-blue-700 dark:text-blue-400 border-blue-200 dark:border-blue-800/40 hover:bg-blue-100'
              }`}
            >
              ⚡ Swaps ({historyStats.swapped})
            </button>
          </div>

          {/* Time range presets and clear button */}
          <div className="flex flex-wrap items-center gap-1.5">
            <div className="flex bg-slate-100 dark:bg-neutral-800 p-0.5 rounded-lg border border-slate-200/80 dark:border-neutral-700 text-[10px] font-black uppercase">
              {(['ALL', 'TODAY', 'WEEK', 'MONTH'] as const).map(preset => (
                <button
                  key={preset}
                  onClick={() => setTimeRangePreset(preset)}
                  className={`px-2.5 py-1 rounded-md transition-all ${
                    timeRangePreset === preset
                      ? 'bg-white dark:bg-neutral-700 text-indigo-600 dark:text-indigo-400 shadow-xs'
                      : 'text-slate-500 hover:text-slate-800 dark:hover:text-white'
                  }`}
                >
                  {preset}
                </button>
              ))}
            </div>

            <button
              onClick={clearAllFilters}
              className="px-2.5 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider text-slate-500 hover:text-rose-600 bg-slate-100 dark:bg-neutral-800 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-all"
            >
              Reset Filters
            </button>
          </div>
        </div>

        {/* Active Filter Indicators */}
        <div className="flex flex-wrap items-center justify-between text-[11px] font-bold text-slate-500 pt-1">
          <div className="flex items-center gap-1.5">
            <span>Showing <strong className="text-slate-900 dark:text-white font-black">{filteredHistory.length}</strong> records</span>
            {memberTypeFilter !== 'ALL' && (
              <span className="px-2 py-0.5 rounded-md bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 text-[10px] font-black">
                Type: {memberTypeFilter}
              </span>
            )}
            {cabinFilter !== 'ALL' && (
              <span className="px-2 py-0.5 rounded-md bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 text-[10px] font-black">
                Cabin: {cabinFilter}
              </span>
            )}
            {cabinManagerFilter !== 'ALL' && (
              <span className="px-2 py-0.5 rounded-md bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 text-[10px] font-black">
                Manager: {cabinManagerFilter}
              </span>
            )}
          </div>

          <div className="text-[10px] font-bold text-slate-400">
            Click any card to open Member Dossier & Details directly inline
          </div>
        </div>
      </div>

      {/* MAIN CONTENT AREA: RESPONSIVE LAYOUT (TIMELINE WITH INLINE DOSSIERS + OPTIONAL SIDE PAGE) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-start w-full max-w-full min-w-0">
        {/* LEFT / CENTER COLUMN: TIMELINE OR MATRIX */}
        <div className={`${isSidePanelOpen ? 'lg:col-span-7 xl:col-span-8' : 'lg:col-span-12'} space-y-3 transition-all min-w-0 w-full`}>
          {activeTab === 'GLOBAL_HISTORY' && (
            <div className="space-y-4">
              {/* Optional View Mode Switcher + Quantity Bulk Actions Bar */}
              <div className="p-3 bg-white dark:bg-neutral-900 rounded-2xl border border-slate-200 dark:border-neutral-800 shadow-xs space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  {/* View Switcher (Optional Views) */}
                  <div className="flex items-center gap-1 bg-slate-100 dark:bg-neutral-800 p-1 rounded-xl border border-slate-200/80 dark:border-neutral-700">
                    <button
                      type="button"
                      onClick={() => setHistoryViewMode('CARDS')}
                      className={`px-2.5 py-1.5 rounded-lg text-[11px] font-black uppercase tracking-wider flex items-center gap-1.5 transition-all whitespace-nowrap shrink-0 ${
                        historyViewMode === 'CARDS'
                          ? 'bg-indigo-600 text-white shadow-xs'
                          : 'text-slate-600 dark:text-slate-300 hover:text-indigo-600'
                      }`}
                    >
                      <List className="w-3.5 h-3.5" />
                      <span>Timeline Cards</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setHistoryViewMode('TABLE')}
                      className={`px-2.5 py-1.5 rounded-lg text-[11px] font-black uppercase tracking-wider flex items-center gap-1.5 transition-all whitespace-nowrap shrink-0 ${
                        historyViewMode === 'TABLE'
                          ? 'bg-indigo-600 text-white shadow-xs'
                          : 'text-slate-600 dark:text-slate-300 hover:text-indigo-600'
                      }`}
                    >
                      <Table2 className="w-3.5 h-3.5" />
                      <span>Compact Table</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setHistoryViewMode('MEMBERS')}
                      className={`px-2.5 py-1.5 rounded-lg text-[11px] font-black uppercase tracking-wider flex items-center gap-1.5 transition-all whitespace-nowrap shrink-0 ${
                        historyViewMode === 'MEMBERS'
                          ? 'bg-indigo-600 text-white shadow-xs'
                          : 'text-slate-600 dark:text-slate-300 hover:text-indigo-600'
                      }`}
                    >
                      <Users className="w-3.5 h-3.5" />
                      <span>Member Summary ({memberSummaryGroups.length})</span>
                    </button>
                  </div>

                  {isAdmin && excessOver10Keys.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setSelectedHistoryIds(new Set(excessOver10Keys))}
                      className="px-3 py-1.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-amber-700 dark:text-amber-300 text-[11px] font-black uppercase tracking-wider flex items-center gap-1.5 transition-all whitespace-nowrap shrink-0"
                      title="Select all old rows exceeding 10 per member for instant bulk sheet deletion"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>Select Excess &gt;10 ({excessOver10Keys.length})</span>
                    </button>
                  )}
                </div>

                {/* Admin Bulk Quantity Selection Toolbar */}
                {isAdmin && filteredHistory.length > 0 && (
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-neutral-800">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          const visibleKeys = displayedHistory.map(getHistoryItemKey);
                          const allVisibleSelected = visibleKeys.length > 0 && visibleKeys.every(k => selectedHistoryIds.has(k));
                          if (allVisibleSelected) {
                            setSelectedHistoryIds(new Set());
                          } else {
                            setSelectedHistoryIds(new Set(visibleKeys));
                          }
                        }}
                        className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-neutral-800 border border-slate-200 dark:border-neutral-700 text-slate-700 dark:text-slate-200 text-[11px] font-black uppercase hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0"
                      >
                        <div className={`w-3.5 h-3.5 rounded border flex items-center justify-center transition-all ${
                          displayedHistory.length > 0 && displayedHistory.every(h => selectedHistoryIds.has(getHistoryItemKey(h)))
                            ? 'bg-indigo-600 border-indigo-600 text-white'
                            : 'border-slate-400 bg-white dark:bg-neutral-900'
                        }`}>
                          {displayedHistory.length > 0 && displayedHistory.every(h => selectedHistoryIds.has(getHistoryItemKey(h))) && (
                            <Check className="w-2.5 h-2.5 stroke-[3]" />
                          )}
                        </div>
                        <span>Visible ({displayedHistory.length})</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          const allFilteredKeys = filteredHistory.map(getHistoryItemKey);
                          if (selectedHistoryIds.size === allFilteredKeys.length) {
                            setSelectedHistoryIds(new Set());
                          } else {
                            setSelectedHistoryIds(new Set(allFilteredKeys));
                          }
                        }}
                        className="px-2.5 py-1.5 rounded-lg bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-200 dark:border-indigo-800 text-indigo-700 dark:text-indigo-300 text-[11px] font-black uppercase hover:bg-indigo-100 transition-colors whitespace-nowrap shrink-0"
                      >
                        All Filtered ({filteredHistory.length})
                      </button>

                      {/* Quick Bulk Quantity Selectors */}
                      <span className="text-[10px] font-black uppercase text-slate-400 ml-1">Qty:</span>
                      {[25, 50, 100].map(qty => (
                        <button
                          key={qty}
                          type="button"
                          onClick={() => handleSelectQuantity(qty)}
                          className="px-2 py-1 rounded-lg bg-slate-100 dark:bg-neutral-800 hover:bg-indigo-600 hover:text-white text-slate-700 dark:text-slate-200 text-[11px] font-black tabular-nums transition-colors whitespace-nowrap shrink-0"
                          title={`Select top ${Math.min(qty, filteredHistory.length)} filtered records`}
                        >
                          {Math.min(qty, filteredHistory.length)}
                        </button>
                      ))}

                      {selectedHistoryIds.size > 0 && (
                        <span className="px-2.5 py-1 rounded-lg bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 font-black text-[11px] tabular-nums">
                          {selectedHistoryIds.size} Selected
                        </span>
                      )}
                    </div>

                    {selectedHistoryIds.size > 0 && (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setSelectedHistoryIds(new Set())}
                          className="px-2.5 py-1.5 rounded-lg text-slate-500 hover:text-slate-700 dark:text-slate-400 text-xs font-bold transition-colors whitespace-nowrap shrink-0"
                        >
                          Clear
                        </button>
                        <button
                          type="button"
                          onClick={() => setShowBulkDeleteModal(true)}
                          className="px-3.5 py-1.5 bg-rose-600 hover:bg-rose-500 text-white rounded-lg text-xs font-black uppercase tracking-wider flex items-center gap-1.5 shadow-xs transition-colors whitespace-nowrap shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Delete {selectedHistoryIds.size} from Sheets</span>
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {filteredHistory.length === 0 ? (
                <div className="bg-white dark:bg-neutral-900 rounded-2xl border border-slate-200 dark:border-neutral-800 p-12 text-center">
                  <div className="w-14 h-14 rounded-full bg-slate-100 dark:bg-neutral-800 flex items-center justify-center mx-auto mb-3 text-slate-400">
                    <History className="w-7 h-7" />
                  </div>
                  <h3 className="text-sm font-black text-slate-800 dark:text-slate-200 uppercase tracking-wider">
                    No matching seat history found
                  </h3>
                  <p className="text-xs text-slate-500 font-bold mt-1 max-w-sm mx-auto">
                    Try clearing or adjusting your search, cabin, manager, or member type filters.
                  </p>
                  <button
                    onClick={clearAllFilters}
                    className="mt-4 px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-black uppercase tracking-wider hover:bg-indigo-500 transition-all shadow-sm"
                  >
                    Clear All Filters
                  </button>
                </div>
              ) : historyViewMode === 'TABLE' ? (
                /* COMPACT LEDGER TABLE VIEW */
                <div className="bg-white dark:bg-neutral-900 rounded-2xl border border-slate-200 dark:border-neutral-800 shadow-xs overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-slate-50 dark:bg-neutral-800/90 border-b border-slate-200 dark:border-neutral-700 text-[10px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400">
                          {isAdmin && <th className="p-3 w-10 text-center">Sel</th>}
                          <th className="p-3">Member & Phone</th>
                          <th className="p-3">Seat / Cabin</th>
                          <th className="p-3">Action</th>
                          <th className="p-3">Validity</th>
                          <th className="p-3">Logged At (IST)</th>
                          <th className="p-3">By</th>
                          <th className="p-3 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-neutral-800">
                        {displayedHistory.map((item, idx) => {
                          const itemKey = getHistoryItemKey(item);
                          const isChecked = selectedHistoryIds.has(itemKey) || (item.id ? selectedHistoryIds.has(item.id) : false);
                          const u = allUsers.find(user => user.id === item.userId);
                          const s = seats.find(seat => seat.id === item.seatId || seat.seatNumber === item.seatId);
                          return (
                            <tr
                              key={`tbl-hist-${itemKey}-${idx}`}
                              onClick={() => setSelectedUserId(item.userId)}
                              className={`cursor-pointer transition-colors ${
                                isChecked
                                  ? 'bg-indigo-50/70 dark:bg-indigo-950/30'
                                  : 'hover:bg-slate-50 dark:hover:bg-neutral-800/50'
                              }`}
                            >
                              {isAdmin && (
                                <td className="p-3 text-center" onClick={(e) => handleToggleBulkSelect(itemKey, e)}>
                                  <div className={`w-4 h-4 mx-auto rounded border flex items-center justify-center ${
                                    isChecked
                                      ? 'bg-indigo-600 border-indigo-600 text-white'
                                      : 'border-slate-300 dark:border-slate-600 bg-white dark:bg-neutral-900'
                                  }`}>
                                    {isChecked && <Check className="w-3 h-3 stroke-[3]" />}
                                  </div>
                                </td>
                              )}
                              <td className="p-3 min-w-[160px]">
                                <div className="font-black text-slate-900 dark:text-white truncate max-w-[200px]">{item.userName}</div>
                                <div className="text-[10px] font-mono text-slate-500">{u?.phone || item.userType || 'MEMBER'}</div>
                              </td>
                              <td className="p-3 whitespace-nowrap font-bold text-slate-700 dark:text-slate-200 tabular-nums">
                                {s ? `Cab ${s.cabinId} • #${s.seatNumber}` : `Seat ${item.seatId || 'N/A'}`}
                              </td>
                              <td className="p-3 whitespace-nowrap">
                                <span className={`px-2 py-0.5 rounded text-[10px] font-black uppercase ${
                                  item.action.includes('ASSIGN') ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300' :
                                  item.action.includes('VACAT') ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300' :
                                  item.action === 'EXPIRED' ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300' :
                                  item.action === 'TECHNICAL_ERROR' ? 'bg-red-500/20 text-red-700 dark:text-red-300' :
                                  'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300'
                                }`}>
                                  {item.action}
                                </span>
                              </td>
                              <td className="p-3 whitespace-nowrap text-[10.5px] text-slate-500 dark:text-slate-400 tabular-nums">
                                {item.startDate ? formatIST(item.startDate, { dateOnly: true }) : '-'} → {item.endDate ? formatIST(item.endDate, { dateOnly: true }) : '-'}
                              </td>
                              <td className="p-3 whitespace-nowrap text-[10.5px] font-mono text-slate-600 dark:text-slate-300 tabular-nums">
                                {formatIST(item.timestamp)}
                              </td>
                              <td className="p-3 whitespace-nowrap text-[10.5px] font-bold text-slate-500">
                                {item.actionByName ? item.actionByName.split(' ')[0] : 'System'}
                              </td>
                              <td className="p-3 text-right whitespace-nowrap">
                                <div className="inline-flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setSelectedUserId(item.userId);
                                      setIsSidePanelOpen(true);
                                    }}
                                    className="px-2 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 text-[10px] font-black uppercase"
                                  >
                                    Dossier
                                  </button>
                                  {isAdmin && (
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setDeleteConfirmItem(item);
                                      }}
                                      className="p-1.5 rounded-lg bg-rose-500/15 text-rose-600 dark:text-rose-300 hover:bg-rose-500/25"
                                      title="Delete Row"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              ) : historyViewMode === 'MEMBERS' ? (
                /* MEMBER-WISE SUMMARY & 10-LIMIT AUDIT VIEW */
                <div className="space-y-2.5">
                  {memberSummaryBatch.visibleItems.map((group) => {
                    const isOver10 = group.logs.length > 10;
                    const isGroupOpen = expandedMemberGroupKey === group.memberKey;
                    const excessItems = isOver10 ? group.logs.slice(10) : [];
                    return (
                      <div
                        key={`msum-${group.memberKey}`}
                        className={`rounded-2xl border overflow-hidden transition-all ${
                          isOver10
                            ? 'bg-amber-50/40 dark:bg-amber-950/15 border-amber-300 dark:border-amber-700/60'
                            : 'bg-white dark:bg-neutral-900 border-slate-200 dark:border-neutral-800'
                        }`}
                      >
                        <div
                          onClick={() => setExpandedMemberGroupKey(prev => prev === group.memberKey ? null : group.memberKey)}
                          className="p-3.5 flex flex-wrap items-center justify-between gap-2.5 cursor-pointer hover:bg-slate-50/70 dark:hover:bg-neutral-800/40"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <div className={`w-9 h-9 rounded-xl flex items-center justify-center font-black text-sm shrink-0 ${
                              isOver10 ? 'bg-amber-500 text-slate-950' : 'bg-indigo-600 text-white'
                            }`}>
                              {group.userName.charAt(0).toUpperCase()}
                            </div>
                            <div className="min-w-0">
                              <div className="flex items-center gap-2 flex-wrap">
                                <h4 className="font-black text-sm text-slate-900 dark:text-white truncate">{group.userName}</h4>
                                <span className={`px-2 py-0.5 rounded-md text-[10px] font-black tabular-nums ${
                                  isOver10
                                    ? 'bg-rose-600 text-white'
                                    : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                }`}>
                                  {group.logs.length} Logs {isOver10 ? `(+${group.logs.length - 10} Excess)` : '(Within 10)'}
                                </span>
                              </div>
                              <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                                {group.userPhone || 'No phone'} • Latest: {formatIST(group.logs[0]?.timestamp)}
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-2">
                            {isAdmin && isOver10 && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setSelectedHistoryIds(new Set(excessItems.map(getHistoryItemKey)));
                                  setShowBulkDeleteModal(true);
                                }}
                                className="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-[10.5px] font-black uppercase tracking-wider flex items-center gap-1.5 shadow-xs whitespace-nowrap shrink-0"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                <span>Trim {excessItems.length} Excess</span>
                              </button>
                            )}
                            <span className="p-1.5 rounded-lg bg-slate-100 dark:bg-neutral-800 text-slate-500">
                              {isGroupOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                            </span>
                          </div>
                        </div>

                        {isGroupOpen && (
                          <div className="border-t border-slate-200/80 dark:border-neutral-800 p-3 space-y-1.5 bg-slate-50/50 dark:bg-neutral-950/40">
                            {group.logs.map((item, idx) => {
                              const itemKey = getHistoryItemKey(item);
                              const isChecked = selectedHistoryIds.has(itemKey) || (item.id ? selectedHistoryIds.has(item.id) : false);
                              const isOverRank = idx >= 10;
                              return (
                                <div
                                  key={`msum-row-${itemKey}-${idx}`}
                                  className={`p-2.5 rounded-xl border flex items-center justify-between gap-2 text-xs ${
                                    isOverRank
                                      ? 'bg-rose-500/10 border-rose-400/40'
                                      : 'bg-white dark:bg-neutral-900 border-slate-200 dark:border-neutral-800'
                                  }`}
                                >
                                  <div className="flex items-center gap-2.5 min-w-0">
                                    {isAdmin && (
                                      <button
                                        type="button"
                                        onClick={(e) => handleToggleBulkSelect(itemKey, e)}
                                        className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                                          isChecked ? 'bg-indigo-600 border-indigo-600 text-white' : 'border-slate-400 bg-white dark:bg-neutral-900'
                                        }`}
                                      >
                                        {isChecked && <Check className="w-3 h-3 stroke-[3]" />}
                                      </button>
                                    )}
                                    <span className="text-[10px] font-black text-slate-400 tabular-nums w-6">#{idx + 1}</span>
                                    <div className="min-w-0">
                                      <div className="font-black text-slate-800 dark:text-slate-100 flex items-center gap-1.5 flex-wrap">
                                        <span>Seat {item.seatId || 'N/A'}</span>
                                        <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-neutral-800 text-[9px] uppercase">{item.action}</span>
                                        {isOverRank && (
                                          <span className="px-1.5 py-0.5 rounded bg-rose-600 text-white text-[8.5px] uppercase font-black">Excess &gt;10</span>
                                        )}
                                      </div>
                                      <div className="text-[10px] text-slate-500 font-mono">
                                        {formatIST(item.timestamp)} • By: {item.actionByName || 'System'}
                                      </div>
                                    </div>
                                  </div>
                                  {isAdmin && (
                                    <button
                                      type="button"
                                      onClick={() => setDeleteConfirmItem(item)}
                                      className="p-1.5 rounded-lg bg-rose-500/15 text-rose-600 dark:text-rose-300 hover:bg-rose-500/25 shrink-0"
                                      title="Delete Row"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })}
                  <LoadNextBatchBar
                    shownCount={memberSummaryBatch.shownCount}
                    totalCount={memberSummaryBatch.totalCount}
                    remainingCount={memberSummaryBatch.remainingCount}
                    nextBatchSize={memberSummaryBatch.nextBatchSize}
                    hasMore={memberSummaryBatch.hasMore}
                    isSearchBypassActive={memberSummaryBatch.isSearchBypassActive}
                    canCollapse={memberSummaryBatch.canCollapse}
                    batchSize={memberSummaryBatch.batchSize}
                    itemLabel="members"
                    theme={theme}
                    isDark={isDark}
                    onLoadNext={memberSummaryBatch.loadNextBatch}
                    onCollapse={memberSummaryBatch.resetToInitial}
                  />
                </div>
              ) : (
                groupedHistory.map((group, groupIdx) => (
                  <div key={`group-${group.dateKey || group.label}-${groupIdx}`} className="space-y-2">
                    <div className={`sticky top-2 z-20 flex items-center justify-between px-3.5 py-2 backdrop-blur-md rounded-2xl border shadow-xs ${
                      isRoyal 
                        ? 'bg-[#001438]/95 border-[#D4AF37]/35 text-amber-200' 
                        : isLuxury
                        ? 'bg-neutral-900/95 border-amber-900/40 text-amber-200'
                        : isDark
                        ? 'bg-[#0d1527]/95 border-slate-700/80 text-slate-200'
                        : 'bg-slate-100/95 border-slate-200 text-slate-800'
                    }`}>
                      <span className="text-xs font-black uppercase tracking-wider flex items-center gap-2">
                        <Clock className="w-4 h-4 text-indigo-400" />
                        <span>{group.label}</span>
                      </span>
                      <span className={`text-[10px] font-black px-2.5 py-0.5 rounded-lg border ${
                        isDark 
                          ? 'bg-black/50 text-slate-200 border-white/10' 
                          : 'bg-white text-slate-700 border-slate-200'
                      }`}>
                        {group.items.length} Entries
                      </span>
                    </div>

                    <div className="space-y-2.5">
                      {group.items.map((item, itemIdx) => {
                        const itemKey = getHistoryItemKey(item);
                        const isExpanded = expandedHistoryId === itemKey;

                        return (
                          <div key={`history-card-wrap-${itemKey}-${itemIdx}`} className="space-y-2">
                            <HistoryCard
                              item={item}
                              isAdmin={isAdmin}
                              onSelectMember={(userId) => {
                                setExpandedHistoryId(prev => prev === itemKey ? null : itemKey);
                                setSelectedUserId(userId);
                              }}
                              seats={seats}
                              allUsers={allUsers}
                              bookings={bookings}
                              isSelected={selectedUserId === item.userId}
                              isExpanded={isExpanded}
                              onDelete={(it) => setDeleteConfirmItem(it)}
                              isBulkSelected={selectedHistoryIds.has(itemKey) || (item.id ? selectedHistoryIds.has(item.id) : false)}
                              onToggleBulkSelect={handleToggleBulkSelect}
                              theme={theme}
                            />

                            {isExpanded && (
                              <div className="mt-1 mb-3 transition-all animate-in fade-in slide-in-from-top-2 duration-200">
                                <MemberDossierInline
                                  userId={item.userId}
                                  onClose={() => setExpandedHistoryId(null)}
                                  allUsers={allUsers}
                                  seats={seats}
                                  bookings={bookings}
                                  history={history}
                                  isAdmin={isAdmin}
                                  onDeleteHistory={(it) => setDeleteConfirmItem(it)}
                                  onAssignSeat={(m) => {
                                    setAssignModalMember(m);
                                    setSelectedAssignSeatId('');
                                    setAssignCabinFilter('ALL');
                                  }}
                                  onCopyDetails={handleCopyDetails}
                                  copyFeedback={copyFeedback}
                                  theme={theme}
                                />
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))
              )}

              {/* PAGINATION & LOAD MORE CONTROLS (Loads 10 by default) */}
              {historyViewMode !== 'MEMBERS' && (
                <LoadNextBatchBar
                  shownCount={historyBatch.shownCount}
                  totalCount={historyBatch.totalCount}
                  remainingCount={historyBatch.remainingCount}
                  nextBatchSize={historyBatch.nextBatchSize}
                  hasMore={historyBatch.hasMore}
                  isSearchBypassActive={historyBatch.isSearchBypassActive}
                  canCollapse={historyBatch.canCollapse}
                  batchSize={historyBatch.batchSize}
                  itemLabel="history records"
                  theme={theme}
                  isDark={isDark}
                  onLoadNext={historyBatch.loadNextBatch}
                  onCollapse={historyBatch.resetToInitial}
                />
              )}
            </div>
          )}

          {/* DEDICATED TAB: ALL MEMBERS WITH MEMBERSHIP BUT NO SEAT ALLOCATED */}
          {activeTab === 'MEMBERS_WITHOUT_SEAT' && (
            <div className="space-y-3.5">
              {/* Filter & Subheader Card */}
              <div className="bg-white dark:bg-neutral-900 p-4 rounded-2xl border border-slate-200 dark:border-neutral-800 shadow-xs space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-600 dark:text-amber-400 shrink-0">
                      <AlertTriangle className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="text-sm font-black uppercase tracking-wider text-slate-900 dark:text-white flex items-center gap-2">
                        <span>Awaiting Seat Allocation</span>
                        <span className="px-2 py-0.5 rounded-full text-xs font-black bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300">
                          {allMembersWithoutSeat.length} Members
                        </span>
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400 font-bold">
                        सदस्य जिनकी रसीद कटी है / प्लान एक्टिव है परंतु अभी तक लाइब्रेरी में सीट आवंटित नहीं हुई है।
                      </p>
                    </div>
                  </div>

                  {/* Sub-Filters */}
                  <div className="flex items-center gap-1.5 self-start sm:self-auto bg-slate-100 dark:bg-neutral-800 p-1 rounded-xl">
                    <button
                      type="button"
                      onClick={() => setNoSeatSubFilter('ALL')}
                      className={`px-3 py-1 rounded-lg text-xs font-black uppercase transition-all ${
                        noSeatSubFilter === 'ALL'
                          ? 'bg-white dark:bg-neutral-700 text-slate-900 dark:text-white shadow-xs'
                          : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      All ({allMembersWithoutSeat.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setNoSeatSubFilter('PERMANENT')}
                      className={`px-3 py-1 rounded-lg text-xs font-black uppercase transition-all ${
                        noSeatSubFilter === 'PERMANENT'
                          ? 'bg-amber-500 text-white shadow-xs'
                          : 'text-amber-600 dark:text-amber-400 hover:text-amber-700'
                      }`}
                    >
                      Permanent ({permanentMembersWithoutSeat.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setNoSeatSubFilter('TEMPORARY')}
                      className={`px-3 py-1 rounded-lg text-xs font-black uppercase transition-all ${
                        noSeatSubFilter === 'TEMPORARY'
                          ? 'bg-indigo-600 text-white shadow-xs'
                          : 'text-indigo-600 dark:text-indigo-400 hover:text-indigo-700'
                      }`}
                    >
                      Temporary ({temporaryMembersWithoutSeat.length})
                    </button>
                  </div>
                </div>

                {/* Instant Search Bar */}
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    placeholder="Search by student name, phone, receipt number, plan..."
                    value={noSeatSearch}
                    onChange={(e) => setNoSeatSearch(e.target.value)}
                    className="w-full pl-9 pr-8 py-2 bg-slate-50 dark:bg-neutral-800 border border-slate-200 dark:border-neutral-700 rounded-xl text-xs font-bold text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                  {noSeatSearch && (
                    <button
                      type="button"
                      onClick={() => setNoSeatSearch('')}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {/* Members Cards List */}
              {filteredMembersWithoutSeat.length === 0 ? (
                <div className="bg-white dark:bg-neutral-900 rounded-2xl border border-slate-200 dark:border-neutral-800 p-10 text-center">
                  <div className="w-14 h-14 rounded-full bg-emerald-100 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-800 flex items-center justify-center mx-auto mb-3 text-emerald-600 dark:text-emerald-400">
                    <CheckCircle className="w-7 h-7" />
                  </div>
                  <h3 className="text-sm font-black text-slate-800 dark:text-slate-200 uppercase tracking-wider">
                    {noSeatSearch ? "कोई परिणाम नहीं मिला" : "सभी सक्रिय सदस्यों को सीट आवंटित है!"}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 font-bold mt-1 max-w-sm mx-auto">
                    {noSeatSearch 
                      ? "आपके सर्च के अनुसार कोई सदस्य नहीं मिला। कृपया दूसरा नाम या नंबर सर्च करें।"
                      : "वर्तमान में कोई भी स्थायी या अस्थायी सदस्य बिना सीट के लंबित नहीं है।"
                    }
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {noSeatBatch.visibleItems.map((item, idx) => (
                    <div
                      key={`no-seat-member-${item.user.id}-${item.booking?.id || idx}`}
                      className="p-4 bg-white dark:bg-neutral-900 rounded-2xl border-2 border-amber-200/80 dark:border-amber-800/40 hover:border-amber-500 shadow-xs hover:shadow-md transition-all space-y-3"
                    >
                      {/* Member Info Header */}
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0 flex-1">
                          {item.user.photoUrl ? (
                            <div 
                              onClick={(e) => {
                                e.stopPropagation();
                                openStudentPhotoLightbox({
                                  photoUrl: item.user.photoUrl!,
                                  studentName: item.user.name,
                                  studentPhone: item.user.phone,
                                  user: item.user,
                                  booking: item.booking
                                });
                              }}
                              className="relative cursor-pointer group/photo shrink-0"
                              title="Click to view student photo"
                            >
                              <img
                                src={convertGoogleDriveUrlToDirect(item.user.photoUrl)}
                                alt={item.user.name}
                                referrerPolicy="no-referrer"
                                className="w-11 h-11 rounded-2xl object-cover shadow-sm border-2 border-amber-400 transition-transform duration-200 group-hover/photo:scale-105 active:scale-95"
                              />
                              <div className="absolute -bottom-1 -right-1 p-0.5 rounded-full bg-slate-900 text-white text-[8px] opacity-0 group-hover/photo:opacity-100 transition-opacity">
                                <Eye className="w-2.5 h-2.5" />
                              </div>
                            </div>
                          ) : (
                            <div className={`w-11 h-11 rounded-2xl flex items-center justify-center font-black text-base text-white shrink-0 shadow-sm ${
                              item.isPermanent ? 'bg-amber-600' : 'bg-indigo-600'
                            }`}>
                              {item.user.name.charAt(0).toUpperCase()}
                            </div>
                          )}
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <h4 className="font-black text-sm text-slate-900 dark:text-white truncate">
                                {item.user.name}
                              </h4>
                              <span className={`px-2 py-0.5 rounded-md text-[9.5px] font-black uppercase tracking-wider border ${
                                item.isPermanent
                                  ? 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border-amber-300 dark:border-amber-700'
                                  : 'bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border-blue-300 dark:border-blue-700'
                              }`}>
                                {item.isPermanent ? 'स्थायी (Permanent)' : 'अस्थायी (Temporary)'}
                              </span>
                            </div>
                            <div className="flex items-center gap-2 text-xs font-bold text-slate-500 mt-0.5">
                              <span>{item.user.phone}</span>
                              {item.receiptNo && (
                                <>
                                  <span>•</span>
                                  <span className="font-mono text-[11px] text-slate-600 dark:text-slate-400">Rec #{item.receiptNo}</span>
                                </>
                              )}
                            </div>
                          </div>
                        </div>

                        {/* Direct Contact Buttons */}
                        <div className="flex items-center gap-1.5 shrink-0">
                          {item.user.phone && (
                            <>
                              <a
                                href={`https://wa.me/91${String(item.user.phone).replace(/\D/g, '')}`}
                                target="_blank"
                                rel="noreferrer"
                                onClick={(e) => e.stopPropagation()}
                                className="p-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-600 dark:bg-emerald-950/40 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800/50 transition-colors shadow-2xs"
                                title="Chat on WhatsApp"
                              >
                                <MessageCircle className="w-3.5 h-3.5" />
                              </a>
                              <a
                                href={`tel:${String(item.user.phone).replace(/\D/g, '')}`}
                                onClick={(e) => e.stopPropagation()}
                                className="p-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-600 dark:bg-indigo-950/40 dark:text-indigo-400 border border-indigo-200 dark:border-indigo-800/50 transition-colors shadow-2xs"
                                title="Direct Call"
                              >
                                <Phone className="w-3.5 h-3.5" />
                              </a>
                            </>
                          )}
                        </div>
                      </div>

                      {/* Plan and Payment Details Box */}
                      <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-neutral-850 border border-slate-100 dark:border-neutral-800 grid grid-cols-2 gap-2 text-xs font-bold">
                        <div>
                          <span className="text-[10px] uppercase text-slate-400 block font-black">Plan & Validity</span>
                          <span className="text-slate-800 dark:text-slate-200 font-black">{item.membershipPlan || 'Active Plan'}</span>
                          {item.endDate && (
                            <span className="text-[10.5px] text-slate-500 block font-mono">
                              Till: {item.endDate}
                            </span>
                          )}
                        </div>
                        <div className="text-right">
                          <span className="text-[10px] uppercase text-slate-400 block font-black">Amount Paid</span>
                          <span className="text-emerald-600 dark:text-emerald-400 font-black text-sm">
                            ₹{item.amount || 0}
                          </span>
                          {item.daysRemaining !== undefined && (
                            <span className="text-[10.5px] text-amber-600 dark:text-amber-400 block font-black">
                              {item.daysRemaining} दिन शेष
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Action Buttons: Assign Seat Now & View Dossier */}
                      <div className="flex items-center gap-2 pt-1 border-t border-slate-100 dark:border-neutral-800">
                        <button
                          type="button"
                          onClick={() => {
                            setAssignModalMember(item);
                            setSelectedAssignSeatId('');
                            setAssignCabinFilter('ALL');
                          }}
                          className="flex-1 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black uppercase tracking-wider flex items-center justify-center gap-1.5 shadow-sm transition-all"
                        >
                          <MapPin className="w-3.5 h-3.5" />
                          <span>Assign Seat (सीट आवंटित करें)</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setExpandedMemberId(prev => prev === item.user.id ? null : item.user.id);
                            setSelectedUserId(item.user.id);
                          }}
                          className={`px-3 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all flex items-center gap-1 ${
                            expandedMemberId === item.user.id
                              ? 'bg-indigo-600 text-white shadow-xs'
                              : 'bg-slate-100 hover:bg-slate-200 dark:bg-neutral-800 dark:hover:bg-neutral-700 text-slate-700 dark:text-slate-200'
                          }`}
                        >
                          <span>Dossier</span>
                          {expandedMemberId === item.user.id ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                        </button>
                      </div>

                      {expandedMemberId === item.user.id && (
                        <div className="mt-2 pt-2 border-t border-slate-200 dark:border-neutral-700 animate-in fade-in slide-in-from-top-2 duration-200">
                          <MemberDossierInline
                            userId={item.user.id}
                            onClose={() => setExpandedMemberId(null)}
                            allUsers={allUsers}
                            seats={seats}
                            bookings={bookings}
                            history={history}
                            isAdmin={isAdmin}
                            onDeleteHistory={(it) => setDeleteConfirmItem(it)}
                            onAssignSeat={() => {
                              setAssignModalMember(item);
                              setSelectedAssignSeatId('');
                              setAssignCabinFilter('ALL');
                            }}
                            onCopyDetails={handleCopyDetails}
                            copyFeedback={copyFeedback}
                          />
                        </div>
                      )}
                    </div>
                  ))}
                  <div className="col-span-full">
                    <LoadNextBatchBar
                      shownCount={noSeatBatch.shownCount}
                      totalCount={noSeatBatch.totalCount}
                      remainingCount={noSeatBatch.remainingCount}
                      nextBatchSize={noSeatBatch.nextBatchSize}
                      hasMore={noSeatBatch.hasMore}
                      isSearchBypassActive={noSeatBatch.isSearchBypassActive}
                      canCollapse={noSeatBatch.canCollapse}
                      batchSize={noSeatBatch.batchSize}
                      itemLabel="members"
                      theme={theme}
                      isDark={isDark}
                      onLoadNext={noSeatBatch.loadNextBatch}
                      onCollapse={noSeatBatch.resetToInitial}
                    />
                  </div>
                </div>
              )}
            </div>
          )}

          {/* MATRIX TAB: LIVE SEAT MATRIX & AUDIT GRID */}
          {activeTab === 'SEAT_VIEW' && (() => {
            const uniqueCabins = Array.from(new Set(seats.map(s => s.cabinId).filter(Boolean))).sort((a, b) => {
              const numA = parseInt(String(a), 10);
              const numB = parseInt(String(b), 10);
              if (!isNaN(numA) && !isNaN(numB)) return numA - numB;
              return String(a).localeCompare(String(b));
            });

            // Calculate overall matrix statistics
            const totalSeatsCount = seats.length;
            const availableCount = seats.filter(s => 
              s.status === 'ACTIVE' || (!s.currentUserId && !s.seattemporaryuserid && s.status !== 'BOOKED' && s.status !== 'TEMPORARY_BOOKED')
            ).length;
            const bookedCount = seats.filter(s => 
              s.status === 'BOOKED' || (s.currentUserId && s.status !== 'TEMPORARY_BOOKED')
            ).length;
            const tempCount = seats.filter(s => 
              s.status === 'TEMPORARY_BOOKED' || (!s.currentUserId && s.seattemporaryuserid)
            ).length;

            // Apply filters
            const filteredMatrixSeats = seats.filter(seat => {
              // Cabin filter
              if (matrixCabinFilter !== 'ALL' && String(seat.cabinId) !== String(matrixCabinFilter)) {
                return false;
              }

              // Status filter
              const isBooked = seat.status === 'BOOKED' || (seat.currentUserId && seat.status !== 'TEMPORARY_BOOKED');
              const isTemp = seat.status === 'TEMPORARY_BOOKED' || (!seat.currentUserId && seat.seattemporaryuserid);
              const isAvailable = !isBooked && !isTemp;

              if (matrixStatusFilter === 'AVAILABLE' && !isAvailable) return false;
              if (matrixStatusFilter === 'BOOKED' && !isBooked) return false;
              if (matrixStatusFilter === 'TEMPORARY' && !isTemp) return false;

              // Search query
              if (matrixSearch.trim()) {
                const q = matrixSearch.toLowerCase().trim();
                const seatMatch = String(seat.seatNumber).toLowerCase().includes(q) || String(seat.id).toLowerCase().includes(q);
                const cabinMatch = seat.cabinId ? String(seat.cabinId).toLowerCase().includes(q) : false;
                
                const occId = seat.currentUserId || seat.seattemporaryuserid;
                const occUser = occId ? allUsers.find(u => u.id === occId) : null;
                const userMatch = occUser ? (
                  String(occUser.name || '').toLowerCase().includes(q) || 
                  (occUser.phone && String(occUser.phone).includes(q))
                ) : false;

                if (!seatMatch && !cabinMatch && !userMatch) return false;
              }

              return true;
            });

            // Pagination calculations
            const isAllPages = matrixSeatsPerPage === -1;
            const effectivePerPage = isAllPages ? filteredMatrixSeats.length || 1 : matrixSeatsPerPage;
            const totalSeatPages = Math.ceil(filteredMatrixSeats.length / effectivePerPage) || 1;
            const safePage = Math.min(seatPage, totalSeatPages);
            const startIndex = isAllPages ? 0 : (safePage - 1) * effectivePerPage;
            const paginatedSeats = isAllPages ? filteredMatrixSeats : filteredMatrixSeats.slice(startIndex, startIndex + effectivePerPage);

            return (
              <div className="space-y-3.5">
                {/* MATRIX CONTROL HEADER */}
                <div className="bg-white dark:bg-neutral-900 p-4 sm:p-5 rounded-2xl border border-slate-200 dark:border-neutral-800 shadow-xs space-y-3.5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <div className="w-10 h-10 rounded-xl bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-200 dark:border-indigo-800 flex items-center justify-center text-indigo-600 dark:text-indigo-400 shrink-0">
                        <MapPin className="w-5 h-5" />
                      </div>
                      <div>
                        <h3 className="text-sm sm:text-base font-black uppercase tracking-wider text-slate-900 dark:text-white flex items-center gap-2">
                          <span>Live Seat Matrix & Audit Grid</span>
                          <span className="px-2 py-0.5 rounded-full text-xs font-black bg-indigo-100 dark:bg-indigo-950/80 text-indigo-700 dark:text-indigo-300">
                            सीट मैट्रिक्स
                          </span>
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400 font-bold">
                          रियल-टाइम केबिन वार सीट आवंटन स्थिति, वर्तमान सदस्य एवं पूर्व इतिहास
                        </p>
                      </div>
                    </div>

                    {/* Quick Stats Pill Ribbon */}
                    <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
                      <div className="px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/40 text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full bg-emerald-500" />
                        <span>उपलब्ध (Available): <strong>{availableCount}</strong></span>
                      </div>
                      <div className="px-2.5 py-1 rounded-lg bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800/40 text-rose-800 dark:text-rose-300 flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full bg-rose-500" />
                        <span>आवंटित (Booked): <strong>{bookedCount}</strong></span>
                      </div>
                      <div className="px-2.5 py-1 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/40 text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full bg-amber-500" />
                        <span>अस्थायी (Temp): <strong>{tempCount}</strong></span>
                      </div>
                    </div>
                  </div>

                  {/* Filter & Search Bar */}
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 pt-2 border-t border-slate-100 dark:border-neutral-800">
                    {/* Search Input */}
                    <div className="sm:col-span-5 relative">
                      <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        placeholder="सीट नंबर या सदस्य का नाम सर्च करें..."
                        value={matrixSearch}
                        onChange={(e) => {
                          setMatrixSearch(e.target.value);
                          setSeatPage(1);
                        }}
                        className="w-full pl-9 pr-8 py-2 bg-slate-50 dark:bg-neutral-800 border border-slate-200 dark:border-neutral-700 rounded-xl text-xs font-bold text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      />
                      {matrixSearch && (
                        <button
                          type="button"
                          onClick={() => {
                            setMatrixSearch('');
                            setSeatPage(1);
                          }}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>

                    {/* Cabin Filter */}
                    <div className="sm:col-span-3">
                      <select
                        value={matrixCabinFilter}
                        onChange={(e) => {
                          setMatrixCabinFilter(e.target.value);
                          setSeatPage(1);
                        }}
                        className="w-full py-2 px-3 bg-slate-50 dark:bg-neutral-800 border border-slate-200 dark:border-neutral-700 rounded-xl text-xs font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      >
                        <option value="ALL">सभी केबिन (All Cabins)</option>
                        {uniqueCabins.map(cab => (
                          <option key={`matrix-cab-${cab}`} value={cab}>
                            केबिन {cab} (Cabin {cab})
                          </option>
                        ))}
                      </select>
                    </div>

                    {/* Status Filter Tabs */}
                    <div className="sm:col-span-4 flex bg-slate-100 dark:bg-neutral-800 p-1 rounded-xl gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          setMatrixStatusFilter('ALL');
                          setSeatPage(1);
                        }}
                        className={`flex-1 py-1 rounded-lg text-[10px] font-black uppercase transition-all ${
                          matrixStatusFilter === 'ALL'
                            ? 'bg-white dark:bg-neutral-700 text-slate-900 dark:text-white shadow-xs'
                            : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        All
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setMatrixStatusFilter('AVAILABLE');
                          setSeatPage(1);
                        }}
                        className={`flex-1 py-1 rounded-lg text-[10px] font-black uppercase transition-all ${
                          matrixStatusFilter === 'AVAILABLE'
                            ? 'bg-emerald-600 text-white shadow-xs'
                            : 'text-emerald-700 dark:text-emerald-400 hover:text-emerald-800'
                        }`}
                      >
                        खाली
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setMatrixStatusFilter('BOOKED');
                          setSeatPage(1);
                        }}
                        className={`flex-1 py-1 rounded-lg text-[10px] font-black uppercase transition-all ${
                          matrixStatusFilter === 'BOOKED'
                            ? 'bg-rose-600 text-white shadow-xs'
                            : 'text-rose-700 dark:text-rose-400 hover:text-rose-800'
                        }`}
                      >
                        बुक
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setMatrixStatusFilter('TEMPORARY');
                          setSeatPage(1);
                        }}
                        className={`flex-1 py-1 rounded-lg text-[10px] font-black uppercase transition-all ${
                          matrixStatusFilter === 'TEMPORARY'
                            ? 'bg-amber-500 text-white shadow-xs'
                            : 'text-amber-700 dark:text-amber-400 hover:text-amber-800'
                        }`}
                      >
                        अस्थायी
                      </button>
                    </div>
                  </div>
                </div>

                {/* SEAT GRID LISTING */}
                <div className="bg-white dark:bg-neutral-900 p-4 sm:p-5 rounded-2xl border border-slate-200 dark:border-neutral-800 shadow-xs space-y-4">
                  {filteredMatrixSeats.length === 0 ? (
                    <div className="p-10 text-center">
                      <div className="w-12 h-12 rounded-full bg-slate-100 dark:bg-neutral-800 flex items-center justify-center mx-auto mb-3 text-slate-400">
                        <MapPin className="w-6 h-6" />
                      </div>
                      <h4 className="text-sm font-black text-slate-800 dark:text-slate-200 uppercase">
                        कोई सीट नहीं मिली (No Seats Found)
                      </h4>
                      <p className="text-xs text-slate-500 dark:text-slate-400 font-bold mt-1">
                        दिए गए फिल्टर या सर्च के अनुसार कोई सीट उपलब्ध नहीं है।
                      </p>
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8 gap-2.5">
                      {paginatedSeats.map(seat => {
                        const isBooked = seat.status === 'BOOKED' || (seat.currentUserId && seat.status !== 'TEMPORARY_BOOKED');
                        const isTemp = seat.status === 'TEMPORARY_BOOKED' || (!seat.currentUserId && seat.seattemporaryuserid);
                        const occId = seat.currentUserId || seat.seattemporaryuserid;
                        const occUser = occId ? allUsers.find(u => u.id === occId) : null;
                        const occBooking = occId ? bookings.find(b => b.userId === occId && (b.status === 'APPROVED' || b.status === 'COMING_SOON')) : null;

                        const isSelectedSeat = matrixSelectedSeat?.id === seat.id;

                        return (
                          <div
                            key={`seat-card-${seat.id}`}
                            onClick={() => {
                              setMatrixSelectedSeat(seat);
                              if (occId) {
                                setSelectedUserId(occId);
                              }
                            }}
                            className={`p-2.5 rounded-xl border-2 cursor-pointer transition-all duration-150 relative flex flex-col justify-between min-h-[92px] ${
                              isSelectedSeat 
                                ? 'ring-2 ring-indigo-500 scale-[1.03] shadow-md z-10' 
                                : 'hover:scale-[1.02] hover:shadow-xs'
                            } ${
                              isBooked 
                                ? 'bg-rose-50/70 border-rose-300 dark:bg-rose-950/30 dark:border-rose-800/60 text-rose-900 dark:text-rose-100' 
                                : isTemp
                                  ? 'bg-amber-50/70 border-amber-300 dark:bg-amber-950/30 dark:border-amber-800/60 text-amber-900 dark:text-amber-100'
                                  : 'bg-emerald-50/70 border-emerald-300 dark:bg-emerald-950/30 dark:border-emerald-800/60 text-emerald-900 dark:text-emerald-100'
                            }`}
                          >
                            {/* Seat Number & Cabin Header */}
                            <div className="flex items-center justify-between gap-1">
                              <span className="text-xs sm:text-sm font-black tracking-tight">
                                #{seat.seatNumber}
                              </span>
                              <span className="text-[9px] font-black px-1.5 py-0.2 rounded bg-black/10 dark:bg-white/10 uppercase tracking-wider">
                                C-{seat.cabinId || '1'}
                              </span>
                            </div>

                            {/* Status Indicator / Occupant Name */}
                            <div className="my-1">
                              {occUser ? (
                                <div className="space-y-0.5">
                                  <span className="text-[11px] font-black block truncate leading-tight">
                                    {occUser.name}
                                  </span>
                                  {occUser.phone && (
                                    <span className="text-[9px] font-mono opacity-70 block truncate">
                                      {occUser.phone}
                                    </span>
                                  )}
                                </div>
                              ) : (
                                <div className="text-[10px] font-black text-emerald-700 dark:text-emerald-400 uppercase tracking-wider flex items-center gap-1">
                                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                                  <span>खाली (Vacant)</span>
                                </div>
                              )}
                            </div>

                            {/* Bottom Type Badge */}
                            <div className="flex items-center justify-between text-[8.5px] font-extrabold uppercase tracking-wide opacity-80 pt-1 border-t border-black/5 dark:border-white/10">
                              <span>
                                {isBooked ? 'स्थायी' : isTemp ? 'अस्थायी' : 'उपलब्ध'}
                              </span>
                              {occBooking?.endDate && (
                                <span className="font-mono">
                                  {formatIST(occBooking.endDate, { dateOnly: true }).split(' ')[0]}
                                </span>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* MATRIX PAGINATION & DISPLAY CONTROLS */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-slate-100 dark:border-neutral-800 text-xs font-bold text-slate-500 dark:text-slate-400">
                    <div className="flex items-center gap-2">
                      <span>
                        Showing {startIndex + 1}–{Math.min(startIndex + effectivePerPage, filteredMatrixSeats.length)} of {filteredMatrixSeats.length} seats
                      </span>
                      <span className="text-slate-300 dark:text-neutral-700">|</span>
                      <span>Show:</span>
                      <select
                        value={matrixSeatsPerPage}
                        onChange={(e) => {
                          setMatrixSeatsPerPage(Number(e.target.value));
                          setSeatPage(1);
                        }}
                        className="py-1 px-2 rounded-lg bg-slate-100 dark:bg-neutral-800 text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-neutral-700 text-xs font-black"
                      >
                        <option value={24}>24</option>
                        <option value={36}>36</option>
                        <option value={48}>48</option>
                        <option value={72}>72</option>
                        <option value={-1}>All ({filteredMatrixSeats.length})</option>
                      </select>
                    </div>

                    {!isAllPages && totalSeatPages > 1 && (
                      <div className="flex items-center gap-1.5 self-start sm:self-auto">
                        <button
                          onClick={() => setSeatPage(1)}
                          disabled={safePage === 1}
                          className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-neutral-800 hover:bg-slate-200 dark:hover:bg-neutral-700 disabled:opacity-40 font-black text-[10px] uppercase"
                        >
                          First
                        </button>
                        <button
                          onClick={() => setSeatPage(prev => Math.max(1, prev - 1))}
                          disabled={safePage === 1}
                          className="px-3 py-1 rounded-lg bg-slate-100 dark:bg-neutral-800 hover:bg-slate-200 dark:hover:bg-neutral-700 disabled:opacity-40 font-black text-[10px] uppercase"
                        >
                          Prev
                        </button>
                        <span className="px-2 font-black text-slate-800 dark:text-slate-200">
                          {safePage} / {totalSeatPages}
                        </span>
                        <button
                          onClick={() => setSeatPage(prev => Math.min(totalSeatPages, prev + 1))}
                          disabled={safePage === totalSeatPages}
                          className="px-3 py-1 rounded-lg bg-slate-100 dark:bg-neutral-800 hover:bg-slate-200 dark:hover:bg-neutral-700 disabled:opacity-40 font-black text-[10px] uppercase"
                        >
                          Next
                        </button>
                        <button
                          onClick={() => setSeatPage(totalSeatPages)}
                          disabled={safePage === totalSeatPages}
                          className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-neutral-800 hover:bg-slate-200 dark:hover:bg-neutral-700 disabled:opacity-40 font-black text-[10px] uppercase"
                        >
                          Last
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {/* SEAT INSPECTION & AUDIT DETAILS MODAL */}
                {matrixSelectedSeat && (() => {
                  const occId = matrixSelectedSeat.currentUserId || matrixSelectedSeat.seattemporaryuserid;
                  const occUser = occId ? allUsers.find(u => u.id === occId) : null;
                  const occBooking = occId ? bookings.find(b => b.userId === occId && (b.status === 'APPROVED' || b.status === 'COMING_SOON')) : null;
                  
                  // Past history specifically for this seat
                  const seatAuditLogs = history.filter(h => 
                    h.seatId === matrixSelectedSeat.id || 
                    h.seatId === matrixSelectedSeat.seatNumber ||
                    h.previousSeatId === matrixSelectedSeat.id ||
                    h.previousSeatId === matrixSelectedSeat.seatNumber
                  );

                  return (
                    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 animate-in fade-in">
                      <div className="bg-white dark:bg-neutral-900 rounded-2xl border border-slate-200 dark:border-neutral-800 shadow-2xl max-w-lg w-full overflow-hidden max-h-[90vh] flex flex-col">
                        {/* Modal Header */}
                        <div className="p-4 bg-slate-900 text-white flex items-center justify-between">
                          <div className="flex items-center gap-2.5">
                            <div className="p-2 rounded-xl bg-indigo-500/20 text-indigo-400 border border-indigo-500/30">
                              <MapPin className="w-5 h-5" />
                            </div>
                            <div>
                              <h3 className="text-base font-black tracking-tight text-white flex items-center gap-2">
                                <span>Seat #{matrixSelectedSeat.seatNumber}</span>
                                <span className="text-xs font-bold text-slate-400">
                                  (Cabin {matrixSelectedSeat.cabinId || '1'})
                                </span>
                              </h3>
                              <span className="text-[10px] uppercase tracking-wider text-slate-400 font-bold block">
                                सीट विवरण एवं ऑडिट इतिहास
                              </span>
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() => setMatrixSelectedSeat(null)}
                            className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-white transition-colors"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>

                        {/* Modal Content Body */}
                        <div className="p-4 overflow-y-auto space-y-4 text-xs">
                          {/* Current Occupant Section */}
                          {occUser ? (
                            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-neutral-800 border border-slate-200 dark:border-neutral-700 space-y-2.5">
                              <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 block">
                                वर्तमान सदस्य (Current Occupant)
                              </span>
                              <div className="flex items-start justify-between gap-3">
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <div className="w-10 h-10 rounded-xl bg-indigo-600 text-white flex items-center justify-center font-black text-sm shrink-0">
                                    {String(occUser.name || 'M').charAt(0).toUpperCase()}
                                  </div>
                                  <div className="min-w-0">
                                    <h4 className="font-black text-sm text-slate-900 dark:text-white truncate">
                                      {occUser.name}
                                    </h4>
                                    <span className="text-slate-500 font-mono text-xs block">
                                      {occUser.phone || 'No Phone'}
                                    </span>
                                  </div>
                                </div>

                                <div className="flex items-center gap-1 shrink-0">
                                  {occUser.phone && (
                                    <>
                                      <a
                                        href={`https://wa.me/91${String(occUser.phone).replace(/\D/g, '')}`}
                                        target="_blank"
                                        rel="noreferrer"
                                        className="p-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-600 dark:bg-emerald-950/40 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800 transition-colors"
                                        title="WhatsApp"
                                      >
                                        <MessageCircle className="w-3.5 h-3.5" />
                                      </a>
                                      <a
                                        href={`tel:${String(occUser.phone).replace(/\D/g, '')}`}
                                        className="p-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-600 dark:bg-indigo-950/40 dark:text-indigo-400 border border-indigo-200 dark:border-indigo-800 transition-colors"
                                        title="Call"
                                      >
                                        <Phone className="w-3.5 h-3.5" />
                                      </a>
                                    </>
                                  )}
                                </div>
                              </div>

                              {occBooking && (
                                <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-200/70 dark:border-neutral-700/70 text-[11px] font-bold">
                                  <div>
                                    <span className="text-[9.5px] uppercase text-slate-400 block">Plan & Type</span>
                                    <span className="text-slate-800 dark:text-slate-200">
                                      {occBooking.memberstypetp || 'Standard'}
                                    </span>
                                  </div>
                                  <div className="text-right">
                                    <span className="text-[9.5px] uppercase text-slate-400 block">Valid Till</span>
                                    <span className="font-mono text-slate-800 dark:text-slate-200">
                                      {formatIST(occBooking.endDate, { dateOnly: true })}
                                    </span>
                                  </div>
                                </div>
                              )}

                              {/* Trigger inline dossier for this occupant */}
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedUserId(occUser.id);
                                  setIsSidePanelOpen(true);
                                  setMatrixSelectedSeat(null);
                                }}
                                className="w-full py-2 rounded-xl bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/50 dark:hover:bg-indigo-900/60 text-indigo-700 dark:text-indigo-300 font-black uppercase text-xs flex items-center justify-center gap-1.5 transition-colors border border-indigo-200 dark:border-indigo-800/60"
                              >
                                <UserCheck className="w-4 h-4" />
                                <span>सदस्य का पूरा विवरण देखें (View Dossier)</span>
                              </button>
                            </div>
                          ) : (
                            <div className="p-4 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-800/40 text-center space-y-2">
                              <span className="text-xs font-black text-emerald-800 dark:text-emerald-300 uppercase tracking-wider block">
                                यह सीट वर्तमान में खाली है (Seat is Available)
                              </span>
                              <p className="text-[11px] text-emerald-700/80 dark:text-emerald-400/80 font-bold">
                                इस सीट को किसी भी लंबित (Pending) सदस्य को आवंटित किया जा सकता है।
                              </p>
                              {allMembersWithoutSeat.length > 0 && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setMatrixSelectedSeat(null);
                                    setActiveTab('MEMBERS_WITHOUT_SEAT');
                                  }}
                                  className="py-2 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black uppercase text-xs inline-flex items-center gap-1.5 shadow-sm transition-all"
                                >
                                  <MapPin className="w-3.5 h-3.5" />
                                  <span>लंबित सदस्य देखें (View Pending Members)</span>
                                </button>
                              )}
                            </div>
                          )}

                          {/* Seat Audit History List */}
                          <div className="space-y-2">
                            <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 block">
                              सीट ऑडिट इतिहास (Past Audit Logs for Seat #{matrixSelectedSeat.seatNumber})
                            </span>

                            {seatAuditLogs.length === 0 ? (
                              <div className="p-4 text-center text-slate-400 font-bold bg-slate-50 dark:bg-neutral-800/50 rounded-xl border border-slate-100 dark:border-neutral-800">
                                इस सीट के लिए अभी कोई ऑडिट लॉग दर्ज नहीं है।
                              </div>
                            ) : (
                              <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                                {seatAuditLogs.slice(0, 10).map((log, lIdx) => (
                                  <div
                                    key={`seat-log-${log.id || lIdx}`}
                                    className="p-2.5 rounded-xl bg-slate-50 dark:bg-neutral-800 border border-slate-200/70 dark:border-neutral-700/70 flex items-start justify-between gap-2"
                                  >
                                    <div className="min-w-0 flex-1">
                                      <div className="flex items-center gap-1.5 flex-wrap">
                                        <span className="text-[9.5px] font-black px-1.5 py-0.2 rounded bg-indigo-100 dark:bg-indigo-950 text-indigo-800 dark:text-indigo-300 uppercase">
                                          {log.action}
                                        </span>
                                        <h5 className="font-black text-xs text-slate-800 dark:text-slate-200 truncate">
                                          {log.userName}
                                        </h5>
                                      </div>
                                      <span className="text-[10px] font-bold text-slate-500 block mt-0.5">
                                        By: {log.actionByName}
                                      </span>
                                    </div>
                                    <div className="text-right shrink-0">
                                      <span className="text-[9.5px] font-mono text-slate-500 block">
                                        {formatIST(log.timestamp, { dateOnly: true })}
                                      </span>
                                      <span className="text-[9px] font-mono text-slate-400 block">
                                        {formatIST(log.timestamp, { timeOnly: true })}
                                      </span>
                                    </div>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        </div>

                        {/* Modal Footer */}
                        <div className="p-3 bg-slate-50 dark:bg-neutral-850 border-t border-slate-100 dark:border-neutral-800 flex justify-end">
                          <button
                            type="button"
                            onClick={() => setMatrixSelectedSeat(null)}
                            className="px-4 py-2 rounded-xl bg-slate-200 hover:bg-slate-300 dark:bg-neutral-800 dark:hover:bg-neutral-700 text-slate-800 dark:text-slate-200 font-black uppercase text-xs"
                          >
                            बंद करें (Close)
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })()}
              </div>
            );
          })()}
        </div>

        {/* RIGHT COLUMN: INTEGRATED MEMBER DETAILS DOSSIER SIDE PAGE */}
        {isSidePanelOpen && (
          <div className="lg:col-span-5 xl:col-span-4 sticky top-2 space-y-3">
            <div className="bg-white dark:bg-neutral-900 rounded-2xl border border-slate-200 dark:border-neutral-800 shadow-sm overflow-hidden">
              {/* Dossier Header */}
              <div className="p-3.5 sm:p-4 bg-slate-900 text-white flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <UserCheck className="w-4 h-4 text-indigo-400" />
                  <div>
                    <h3 className="text-xs sm:text-sm font-black uppercase tracking-wider">
                      Member Dossier & Details
                    </h3>
                    <span className="text-[10px] text-slate-400 font-bold block">
                      {selectedMember ? 'Comprehensive Member Record' : 'Select a member or view pending'}
                    </span>
                  </div>
                </div>

                <button
                  onClick={() => setIsSidePanelOpen(false)}
                  className="p-1 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-white transition-colors"
                  title="Minimize Side Page"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* DOSSIER BODY */}
              <div className="p-3.5 sm:p-4 space-y-4 max-h-[calc(100vh-140px)] overflow-y-auto">
                {selectedMember ? (
                  <>
                    {/* Member Profile Banner */}
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-12 h-12 rounded-2xl bg-indigo-600 text-white flex items-center justify-center font-black text-lg shadow-md shrink-0">
                          {String(selectedMember.name || 'M').charAt(0).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <h2 className="text-sm sm:text-base font-black text-slate-900 dark:text-white truncate">
                            {selectedMember.name}
                          </h2>
                          <div className="flex items-center gap-1.5 text-xs text-slate-500 font-bold mt-0.5">
                            <span>@{selectedMember.username}</span>
                            <span>•</span>
                            <span className="text-[10px] font-black uppercase px-1.5 py-0.2 rounded bg-slate-100 dark:bg-neutral-800 text-slate-700 dark:text-slate-300">
                              {selectedMember.role}
                            </span>
                          </div>
                        </div>
                      </div>

                      <Badge status={selectedMember.status} />
                    </div>

                    {/* SPECIAL HIGHLIGHT: PERMANENT MEMBERSHIP PAID BUT NO SEAT ASSIGNED */}
                    {isSelectedMemberPermWithoutSeat && (
                      <div className="p-3.5 rounded-xl bg-amber-500/10 border-2 border-amber-500/40 text-amber-900 dark:text-amber-200 space-y-2">
                        <div className="flex items-start gap-2">
                          <AlertTriangle className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
                          <div>
                            <h4 className="text-xs font-black uppercase tracking-wider text-amber-800 dark:text-amber-300">
                              Permanent Paid — No Seat Assigned
                            </h4>
                            <p className="text-[11px] font-bold text-amber-700 dark:text-amber-300/90 leading-tight mt-0.5">
                              इस सदस्य की रसीद <span className="underline font-black">स्थायी (PERMANENT)</span> कटी है लेकिन सिस्टम में अभी तक कोई सीट आवंटित नहीं की गई है!
                            </p>
                          </div>
                        </div>

                        {selectedMemberBooking && (
                          <div className="p-2 rounded-lg bg-white/70 dark:bg-black/30 text-[10.5px] font-bold space-y-1 border border-amber-500/20">
                            <div className="flex justify-between">
                              <span className="opacity-70">Receipt No:</span>
                              <span className="font-mono font-black">{selectedMemberBooking.receiptNo || 'Active Plan'}</span>
                            </div>
                            <div className="flex justify-between">
                              <span className="opacity-70">Amount Paid:</span>
                              <span className="font-black text-emerald-600 dark:text-emerald-400">₹{selectedMemberBooking.amount}</span>
                            </div>
                            <div className="flex justify-between">
                              <span className="opacity-70">Plan Validity:</span>
                              <span>{formatIST(selectedMemberBooking.startDate, { dateOnly: true })} to {formatIST(selectedMemberBooking.endDate, { dateOnly: true })}</span>
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Contact & Parent Information Grid */}
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-neutral-800/60 border border-slate-200/80 dark:border-neutral-700">
                        <span className="text-[9px] font-black uppercase text-slate-400 block mb-0.5">Mobile Phone</span>
                        <div className="flex items-center justify-between">
                          <span className="font-black text-slate-800 dark:text-slate-200 font-mono text-[11px]">
                            {selectedMember.phone}
                          </span>
                          <div className="flex items-center gap-1">
                            <a
                              href={`tel:${selectedMember.phone}`}
                              className="p-1 rounded-md hover:bg-slate-200 dark:hover:bg-neutral-700 text-indigo-600"
                              title="Call"
                            >
                              <Phone className="w-3.5 h-3.5" />
                            </a>
                            <a
                              href={`https://wa.me/91${String(selectedMember.phone).replace(/\D/g, '')}`}
                              target="_blank"
                              rel="noreferrer"
                              className="p-1 rounded-md hover:bg-slate-200 dark:hover:bg-neutral-700 text-emerald-600"
                              title="WhatsApp"
                            >
                              <MessageCircle className="w-3.5 h-3.5" />
                            </a>
                          </div>
                        </div>
                      </div>

                      <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-neutral-800/60 border border-slate-200/80 dark:border-neutral-700">
                        <span className="text-[9px] font-black uppercase text-slate-400 block mb-0.5">Cabin Manager / Parent</span>
                        <span className="font-black text-slate-800 dark:text-slate-200 truncate block text-[11px]">
                          {selectedMember.parentIdname || 'System Root'}
                        </span>
                      </div>
                    </div>

                    {/* CURRENT SEAT STATUS BOX */}
                    <div className={`p-3 rounded-xl border ${
                      selectedMemberSeat 
                        ? 'bg-emerald-50 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-800/40 text-emerald-900 dark:text-emerald-200' 
                        : 'bg-rose-50 dark:bg-rose-950/20 border-rose-200 dark:border-rose-800/40 text-rose-900 dark:text-rose-200'
                    }`}>
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-black uppercase tracking-wider opacity-75">
                          Current Seat Allocation
                        </span>
                        <span className="text-[9px] font-black uppercase px-2 py-0.5 rounded-full bg-white/60 dark:bg-black/30">
                          {selectedMemberSeat ? 'Occupying Seat' : 'Unallocated'}
                        </span>
                      </div>

                      {selectedMemberSeat ? (
                        <div className="mt-1.5 flex items-center gap-2">
                          <MapPin className="w-5 h-5 text-emerald-600 shrink-0" />
                          <div>
                            <div className="text-sm font-black">
                              Seat {selectedMemberSeat.seatNumber} (Cabin {selectedMemberSeat.cabinId})
                            </div>
                            <div className="text-[10px] font-bold opacity-80">
                              Type: {selectedMemberSeat.type} • Status: {selectedMemberSeat.status}
                            </div>
                          </div>
                        </div>
                      ) : (
                        <div className="mt-1.5 flex items-center gap-2">
                          <AlertCircle className="w-5 h-5 text-rose-500 shrink-0" />
                          <div>
                            <div className="text-xs font-black">
                              No active seat assigned to this member
                            </div>
                            <div className="text-[10px] font-bold opacity-80">
                              Go to Seat Matrix or Allocation to assign a seat.
                            </div>
                          </div>
                        </div>
                      )}
                    </div>

                    {/* MEMBERSHIP & BILLING SUMMARY */}
                    {selectedMemberBooking && (
                      <div className="p-3 rounded-xl bg-slate-50 dark:bg-neutral-800/60 border border-slate-200/80 dark:border-neutral-700 space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] font-black uppercase text-slate-400 tracking-wider">
                            Active Plan / Receipt
                          </span>
                          <span className="text-[10px] font-black px-2 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300">
                            {selectedMemberBooking.memberstypetp || selectedMemberBooking.bookingType || 'PERMANENT'}
                          </span>
                        </div>

                        <div className="grid grid-cols-2 gap-2 text-[11px] font-bold">
                          <div>
                            <span className="text-[9px] text-slate-400 block">Receipt No:</span>
                            <span className="font-mono font-black text-slate-800 dark:text-slate-200">
                              {selectedMemberBooking.receiptNo || 'N/A'}
                            </span>
                          </div>
                          <div>
                            <span className="text-[9px] text-slate-400 block">Amount / Mode:</span>
                            <span className="font-black text-emerald-600 dark:text-emerald-400">
                              ₹{selectedMemberBooking.amount} ({selectedMemberBooking.paymentMode || 'CASH'})
                            </span>
                          </div>
                          <div className="col-span-2">
                            <span className="text-[9px] text-slate-400 block">Validity Duration:</span>
                            <span className="text-slate-700 dark:text-slate-300">
                              {formatIST(selectedMemberBooking.startDate, { dateOnly: true })} to {formatIST(selectedMemberBooking.endDate, { dateOnly: true })}
                            </span>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* RECENT SEAT HISTORY AUDIT (STRICT 10 RECORDS LIMIT) */}
                    <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-neutral-800">
                      <div className="flex items-center justify-between">
                        <div>
                          <h4 className="text-xs font-black uppercase tracking-wider text-slate-800 dark:text-slate-200">
                            Seat History Timeline
                          </h4>
                          <span className="text-[9px] text-indigo-600 dark:text-indigo-400 font-bold block">
                            🔒 Max 10 Records Enforced (Oldest auto-purged)
                          </span>
                        </div>
                        <span className="text-[10px] font-black bg-slate-100 dark:bg-neutral-800 text-slate-700 dark:text-slate-300 px-2 py-0.5 rounded-full">
                          {selectedMemberHistory.length} / 10 Entries
                        </span>
                      </div>

                      {selectedMemberHistory.length === 0 ? (
                        <div className="p-4 text-center text-xs font-bold text-slate-400 border border-dashed border-slate-200 dark:border-neutral-700 rounded-xl">
                          No seat history logs recorded for this member.
                        </div>
                      ) : (
                        <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
                          {selectedMemberHistory.map((h, hIdx) => {
                            const s = seats.find(seat => seat.id === h.seatId || seat.seatNumber === h.seatId);
                            const seatDisplay = s ? `Cabin ${s?.cabinId} - Seat ${s.seatNumber}` : `Seat ${h.seatId}`;

                            return (
                              <div
                                key={`member-history-${h.id || 'mh'}-${hIdx}`}
                                className="p-2 rounded-lg bg-slate-50 dark:bg-neutral-800/60 border border-slate-200/60 dark:border-neutral-700 flex justify-between items-center text-xs"
                              >
                                <div className="min-w-0 flex-1 pr-2">
                                  <div className="flex items-center gap-1.5">
                                    <span className="font-black text-indigo-600 dark:text-indigo-400 truncate">
                                      {seatDisplay}
                                    </span>
                                    <span className={`text-[8px] font-black uppercase px-1.5 py-0.2 rounded ${
                                      h.action === 'ASSIGNED' || h.action === 'MANUAL_ASSIGNED' ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300' :
                                      h.action === 'VACATED' || h.action === 'MANUAL_VACATED' ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300' :
                                      h.action === 'EXPIRED' ? 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300' :
                                      h.action === 'TECHNICAL_ERROR' ? 'bg-red-100 text-red-900 border border-red-300 dark:bg-red-950 dark:text-red-300 font-black' :
                                      'bg-slate-200 text-slate-800 dark:bg-neutral-700 dark:text-slate-300'
                                    }`}>
                                      {h.action === 'TECHNICAL_ERROR' ? '⚠️ ERROR' : h.action === 'MANUAL_VACATED' ? 'MANUAL VACATED' : h.action === 'MANUAL_ASSIGNED' ? 'MANUAL ASSIGNED' : h.action}
                                    </span>
                                  </div>
                                  <span className="text-[9.5px] font-bold text-slate-400 block mt-0.5">
                                    {formatIST(h.timestamp)}
                                  </span>
                                </div>
                                <div className="text-right shrink-0 flex items-center gap-2">
                                  <div>
                                    <span className="text-[8.5px] font-black uppercase text-slate-400 block">By</span>
                                    <span className="text-[10px] font-bold text-slate-700 dark:text-slate-300">
                                      {h.actionByName.split(' ')[0]}
                                    </span>
                                  </div>
                                  {isAdmin && (
                                    <button
                                      type="button"
                                      onClick={() => setDeleteConfirmItem(h)}
                                      className="p-1 rounded-md bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-900/60 border border-rose-200/60 dark:border-rose-900/40 transition-colors shadow-2xs"
                                      title="यह रिकॉर्ड हटाएं (Delete this record)"
                                    >
                                      <Trash2 className="w-3 h-3" />
                                    </button>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    {/* Action buttons */}
                    <div className="pt-2 border-t border-slate-100 dark:border-neutral-800 flex gap-2">
                      <button
                        onClick={() => {
                          const summary = `Member: ${selectedMember.name}\nPhone: ${selectedMember.phone}\nRole: ${selectedMember.role}\nSeat: ${selectedMemberSeat ? `Seat ${selectedMemberSeat.seatNumber} (Cabin ${selectedMemberSeat.cabinId})` : 'Unallocated'}\nPlan: ${selectedMemberBooking?.memberstypetp || 'Standard'}\nAmount: ₹${selectedMemberBooking?.amount || 0}`;
                          handleCopyDetails(summary);
                        }}
                        className="flex-1 py-2 rounded-xl bg-slate-100 dark:bg-neutral-800 hover:bg-slate-200 dark:hover:bg-neutral-700 text-slate-700 dark:text-slate-200 text-xs font-black uppercase tracking-wider flex items-center justify-center gap-1.5 transition-all"
                      >
                        {copyFeedback ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                        <span>{copyFeedback ? 'Copied!' : 'Copy Summary'}</span>
                      </button>

                      <button
                        onClick={() => setSelectedUserId(null)}
                        className="px-3 py-2 rounded-xl bg-slate-100 dark:bg-neutral-800 hover:bg-slate-200 dark:hover:bg-neutral-700 text-slate-500 text-xs font-black uppercase tracking-wider"
                      >
                        Close
                      </button>
                    </div>
                  </>
                ) : (
                  /* EMPTY STATE / DEFAULT SIDE VIEW: SHOW PRIORITY QUEUE OF ALL MEMBERS WITHOUT SEATS */
                  <div className="space-y-3">
                    <div className="p-3 bg-amber-50 dark:bg-amber-950/30 rounded-xl border border-amber-200 dark:border-amber-800/40">
                      <div className="flex items-center gap-2 mb-1">
                        <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                        <h4 className="text-xs font-black uppercase tracking-wider text-amber-800 dark:text-amber-300">
                          Priority Action Roster (सीट बाकी)
                        </h4>
                      </div>
                      <p className="text-[11px] font-bold text-amber-700 dark:text-amber-300/90 leading-tight">
                        स्थायी एवं अन्य सदस्य जिनकी सदस्यता एक्टिव है पर सीट आवंटित नहीं है।
                      </p>
                    </div>

                    <div className="space-y-2">
                      <div className="flex items-center justify-between text-xs font-black text-slate-700 dark:text-slate-300">
                        <span>Awaiting Seat Allocation</span>
                        <span className="px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300 text-[10px]">
                          {allMembersWithoutSeat.length} Members
                        </span>
                      </div>

                      {allMembersWithoutSeat.length === 0 ? (
                        <div className="p-6 text-center text-xs font-bold text-slate-400 border border-dashed rounded-xl">
                          <CheckCircle className="w-6 h-6 text-emerald-500 mx-auto mb-1.5" />
                          <span>All members with memberships have allocated seats!</span>
                        </div>
                      ) : (
                        <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                          {allMembersWithoutSeat.map((item, pIdx) => (
                            <div
                              key={`no-seat-${item.user.id}-${item.booking?.id || pIdx}`}
                              className="p-2.5 rounded-xl border border-amber-200 dark:border-amber-800/50 bg-amber-50/50 dark:bg-amber-950/20 hover:bg-amber-100/70 transition-all space-y-2"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0 flex-1">
                                  <div className="flex items-center gap-1.5">
                                    <h5 className="font-black text-xs text-slate-900 dark:text-white truncate">
                                      {item.user.name}
                                    </h5>
                                    <span className={`text-[8.5px] font-black uppercase px-1.5 py-0.2 rounded border ${
                                      item.isPermanent 
                                        ? 'bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300 border-amber-300' 
                                        : 'bg-blue-100 dark:bg-blue-950 text-blue-800 dark:text-blue-300 border-blue-300'
                                    }`}>
                                      {item.isPermanent ? 'Permanent' : 'Temporary'}
                                    </span>
                                  </div>
                                  <div className="text-[10px] text-slate-500 font-bold flex items-center gap-1.5 mt-0.5">
                                    <span>{item.user.phone}</span>
                                    <span>•</span>
                                    <span className="text-emerald-600 font-black">₹{item.amount || 0}</span>
                                  </div>
                                </div>
                              </div>

                              <div className="flex items-center gap-1.5 pt-1 border-t border-amber-200/50 dark:border-amber-800/30">
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setAssignModalMember(item);
                                    setSelectedAssignSeatId('');
                                    setAssignCabinFilter('ALL');
                                  }}
                                  className="flex-1 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[10px] font-black uppercase tracking-wider flex items-center justify-center gap-1 shadow-xs transition-colors"
                                >
                                  <MapPin className="w-3 h-3" />
                                  <span>Assign Seat</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setSelectedUserId(item.user.id)}
                                  className="px-2 py-1 rounded-lg bg-white dark:bg-neutral-800 text-slate-700 dark:text-slate-300 text-[10px] font-black uppercase tracking-wider border border-slate-200 dark:border-neutral-700 hover:bg-slate-100 transition-colors"
                                >
                                  Dossier
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="pt-2 border-t border-slate-100 dark:border-neutral-800 text-center">
                      <p className="text-[10px] font-bold text-slate-400">
                        Select any record in the timeline on the left to inspect that member's complete details.
                      </p>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* MODAL FOR SEAT DETAILS WHEN CLICKED IN MATRIX */}
      {selectedSeatId && (
        <Modal 
          isOpen={!!selectedSeatId} 
          onClose={() => setSelectedSeatId(null)} 
          title={`Seat History: Seat ${seats.find(s => s.id === selectedSeatId)?.seatNumber} (Cabin ${seats.find(s => s.id === selectedSeatId)?.cabinId})`}
        >
          <div className="space-y-3">
            {(() => {
              const seat = seats.find(s => s.id === selectedSeatId);
              if (!seat) return null;
              const occId = seat.currentUserId || seat.seattemporaryuserid;
              const occUser = occId ? allUsers.find(u => u.id === occId) : null;
              const seatHistoryList = history.filter(h => h.seatId === selectedSeatId).slice(0, 10);

              return (
                <>
                  <div className={`p-3.5 rounded-xl border ${
                    seat.status === 'BOOKED' ? 'bg-rose-50 border-rose-200 text-rose-800 dark:bg-rose-950/30' :
                    seat.status === 'TEMPORARY_BOOKED' ? 'bg-amber-50 border-amber-200 text-amber-800 dark:bg-amber-950/30' :
                    'bg-emerald-50 border-emerald-200 text-emerald-800 dark:bg-emerald-950/30'
                  }`}>
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2.5">
                        <MapPin className="w-5 h-5" />
                        <div>
                          <h4 className="text-sm font-black uppercase">
                            Seat {seat.seatNumber} — {seat.status.replace('_', ' ')}
                          </h4>
                          {occUser && (
                            <p className="text-xs font-bold mt-0.5">
                              Occupied by: <span className="font-black underline">{occUser.name}</span> ({occUser.phone})
                            </p>
                          )}
                        </div>
                      </div>

                      {occUser && (
                        <button
                          onClick={() => {
                            setSelectedUserId(occUser.id);
                            setSelectedSeatId(null);
                            setIsSidePanelOpen(true);
                          }}
                          className="px-2.5 py-1 rounded-lg bg-white dark:bg-neutral-800 text-xs font-black uppercase tracking-wider text-indigo-600 shadow-xs hover:bg-indigo-50"
                        >
                          Dossier
                        </button>
                      )}
                    </div>
                  </div>

                  <div>
                    <h4 className="text-xs font-black uppercase tracking-wider text-slate-500 mb-2">
                      Recent Activity For This Seat (Max 10)
                    </h4>
                    {seatHistoryList.length === 0 ? (
                      <p className="text-xs text-slate-400 font-bold text-center py-4 border rounded-xl">
                        No history records found for this seat.
                      </p>
                    ) : (
                      <div className="space-y-1.5 max-h-60 overflow-y-auto">
                        {seatHistoryList.map((h, hIdx) => (
                          <div key={`seat-history-${h.id || 'sh'}-${hIdx}`} className="p-2 rounded-lg bg-slate-50 dark:bg-neutral-800 border flex justify-between items-center text-xs">
                            <div>
                              <span className="font-black text-slate-900 dark:text-white">{h.userName}</span>
                              <span className={`ml-2 text-[9px] font-black uppercase px-1.5 py-0.5 rounded ${
                                h.action === 'ASSIGNED' || h.action === 'MANUAL_ASSIGNED' ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300' :
                                h.action === 'VACATED' || h.action === 'MANUAL_VACATED' ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300' :
                                h.action === 'EXPIRED' ? 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300' :
                                h.action === 'TECHNICAL_ERROR' ? 'bg-red-100 text-red-900 border border-red-300 dark:bg-red-950 dark:text-red-300 font-black' :
                                'bg-slate-200 dark:bg-neutral-700 text-slate-800 dark:text-slate-200'
                              }`}>
                                {h.action === 'TECHNICAL_ERROR' ? '⚠️ ERROR' : h.action === 'MANUAL_VACATED' ? 'MANUAL VACATED' : h.action === 'MANUAL_ASSIGNED' ? 'MANUAL ASSIGNED' : h.action}
                              </span>
                              <div className="text-[10px] text-slate-400 font-bold mt-0.5">{formatIST(h.timestamp)}</div>
                            </div>
                            <div className="text-right flex items-center gap-2">
                              <span className="text-[10px] font-bold text-slate-500">
                                By: {h.actionByName.split(' ')[0]}
                              </span>
                              {isAdmin && (
                                <button
                                  type="button"
                                  onClick={() => setDeleteConfirmItem(h)}
                                  className="p-1 rounded-md bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-900/60 border border-rose-200/60 dark:border-rose-900/40 transition-colors shadow-2xs"
                                  title="यह रिकॉर्ड हटाएं (Delete this record)"
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </>
              );
            })()}
          </div>
        </Modal>
      )}

      {/* MODAL: PURGING IN PROGRESS */}
      {optimizeProgress && (
        <Modal 
          isOpen={true} 
          onClose={() => {}} 
          title="AI Sentinel History Purge (10-Limit Enforcement)"
        >
          <div className="space-y-4 py-2">
            <div className="flex flex-col items-center justify-center text-center p-3 bg-indigo-500/10 rounded-2xl border border-indigo-500/20">
              <Sparkles className="w-8 h-8 text-indigo-600 animate-spin mb-2" />
              <h4 className="font-black text-xs uppercase tracking-wider text-indigo-700 dark:text-indigo-400">
                Purging Excess History from Spreadsheet...
              </h4>
              <p className="text-[10px] text-slate-500 dark:text-slate-400 font-bold mt-0.5 max-w-sm">
                Strict rule active: Keeping max 10 latest seat history entries per member and auto-deleting older rows directly from Google Sheets.
              </p>
            </div>

            <div className="space-y-2">
              <div className="flex justify-between items-center text-xs font-black">
                <span className="text-slate-500 uppercase tracking-widest text-[10px]">Progress:</span>
                <span className="text-indigo-600 font-extrabold">{optimizeProgress.percent}%</span>
              </div>
              <div className="w-full bg-slate-100 dark:bg-neutral-800 rounded-full h-3 p-0.5 border">
                <div 
                  className="bg-indigo-600 h-2 rounded-full transition-all duration-300"
                  style={{ width: `${optimizeProgress.percent}%` }}
                />
              </div>
              <div className="flex justify-between text-[11px] font-extrabold text-slate-500">
                <span>Deleted Rows: {optimizeProgress.cleaned}</span>
                <span>Total Cleaned: {optimizeProgress.total}</span>
              </div>
            </div>
          </div>
        </Modal>
      )}

      {/* MODAL: OPTIMIZATION REPORT */}
      {optimizationResult && optimizationResult.isOpen && (
        <Modal 
          isOpen={optimizationResult.isOpen} 
          onClose={() => setOptimizationResult(null)} 
          title="Registry Audit & Purge Report"
        >
          <div className="space-y-3.5">
            <div className="flex flex-col items-center justify-center text-center p-4 bg-emerald-50 dark:bg-emerald-950/20 rounded-2xl border border-emerald-200 dark:border-emerald-800/40">
              <CheckCircle className="w-8 h-8 text-emerald-600 mb-1.5" />
              <h4 className="font-black text-sm uppercase text-emerald-900 dark:text-emerald-300">
                Compliance Audit Complete
              </h4>
              <p className="text-[11px] text-emerald-700 dark:text-emerald-400 font-bold mt-0.5 max-w-sm">
                Every member now has at most 10 seat history records. Excess historical rows were purged from the spreadsheet.
              </p>
            </div>

            <div className="space-y-2 text-xs font-bold">
              <div className="flex justify-between items-center p-2.5 rounded-xl bg-slate-50 dark:bg-neutral-800 border">
                <span className="opacity-70">10-History Limit Excess Purged:</span>
                <span className="text-indigo-600 font-black">{optimizationResult.removedExcessLimit || 0} rows</span>
              </div>
              <div className="flex justify-between items-center p-2.5 rounded-xl bg-slate-50 dark:bg-neutral-800 border">
                <span className="opacity-70">Inactive Members Purged:</span>
                <span className="text-rose-600 font-black">{optimizationResult.removedInactive} rows</span>
              </div>
              <div className="flex justify-between items-center p-2.5 rounded-xl bg-slate-50 dark:bg-neutral-800 border">
                <span className="opacity-70">Double-Entries / Duplicates:</span>
                <span className="text-amber-600 font-black">{optimizationResult.removedDuplicates} rows</span>
              </div>
              <div className="flex justify-between items-center p-2.5 rounded-xl bg-indigo-600 text-white font-extrabold shadow-sm">
                <span>Total Cleaned Records:</span>
                <span className="text-yellow-300 font-black">{optimizationResult.totalCleaned}</span>
              </div>
              <div className="flex justify-between items-center p-2.5 rounded-xl bg-slate-50 dark:bg-neutral-800 border text-slate-500">
                <span>Active Remaining History Records:</span>
                <span>{optimizationResult.remainingCount} rows</span>
              </div>
            </div>

            <Button 
              className="w-full py-2.5 text-xs font-black uppercase tracking-wider bg-indigo-600 hover:bg-indigo-500 text-white mt-2" 
              onClick={() => setOptimizationResult(null)}
            >
              Understood (स्वीकार करें)
            </Button>
          </div>
        </Modal>
      )}

      {/* MODAL: SINGLE RECORD DELETE CONFIRMATION */}
      {deleteConfirmItem && (
        <Modal
          isOpen={true}
          onClose={() => {
            if (!isDeleting) {
              setDeleteConfirmItem(null);
              setDeleteConfirmAck(false);
            }
          }}
          title="सीट इतिहास स्थायी निष्कासन पुष्टि (Permanent Seat History Deletion)"
        >
          <div className="space-y-4 py-1">
            {/* Danger Notice Banner */}
            <div className="flex items-start gap-3 p-3.5 bg-rose-500/10 rounded-2xl border border-rose-500/20 text-rose-900 dark:text-rose-200">
              <AlertTriangle className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
              <div>
                <div className="flex items-center gap-2">
                  <h4 className="text-xs font-black uppercase tracking-wider text-rose-700 dark:text-rose-300">
                    सावधानी: यह रिकॉर्ड स्थायी रूप से नष्ट किया जाएगा
                  </h4>
                  <span className="px-1.5 py-0.2 rounded bg-rose-600 text-white text-[9px] font-black uppercase tracking-wider">
                    Irreversible
                  </span>
                </div>
                <p className="text-[11px] font-bold text-rose-600 dark:text-rose-300/90 leading-relaxed mt-0.5">
                  यह प्रविष्टि Google Sheets स्प्रेडशीट (SEAT_HISTORY / pmseattb), लोकल मेमोरी एवं परसिस्टेंट कैश से हमेशा के लिए निष्कासित कर दी जाएगी ताकि यह दोबारा कभी री-सिंक न हो सके।
                </p>
              </div>
            </div>

            {/* Record Dossier Details Card */}
            {(() => {
              const memberUser = allUsers.find(u => u.id === deleteConfirmItem.userId);
              const memberPhone = memberUser?.phone ? String(memberUser.phone) : '';
              const matchedSeat = seats.find(seat => seat.id === deleteConfirmItem.seatId || seat.seatNumber === deleteConfirmItem.seatId);

              // Action color & label
              let actionBadgeClass = 'bg-slate-100 dark:bg-neutral-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-neutral-700';
              let actionLabel: string = deleteConfirmItem.action;
              if (deleteConfirmItem.action === 'ASSIGNED') {
                actionBadgeClass = 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/50';
                actionLabel = 'सीट आवंटित (Assigned)';
              } else if (deleteConfirmItem.action === 'VACATED') {
                actionBadgeClass = 'bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800/50';
                actionLabel = 'सीट खाली की (Vacated)';
              } else if (deleteConfirmItem.action === 'CHANGED' || deleteConfirmItem.action === 'SWAPPED') {
                actionBadgeClass = 'bg-indigo-100 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800/50';
                actionLabel = 'सीट बदली (Changed)';
              }

              return (
                <div className="p-3.5 bg-slate-50 dark:bg-neutral-800/90 rounded-2xl border border-slate-200 dark:border-neutral-700 space-y-2.5 text-xs">
                  {/* Member info */}
                  <div className="flex items-center justify-between border-b border-slate-200/80 dark:border-neutral-700/80 pb-2">
                    <div className="flex items-center gap-2">
                      <div className="w-7 h-7 rounded-lg bg-indigo-100 dark:bg-indigo-950/80 text-indigo-700 dark:text-indigo-300 flex items-center justify-center font-black text-xs">
                        {(deleteConfirmItem.userName || deleteConfirmItem.userId || '?').charAt(0).toUpperCase()}
                      </div>
                      <div>
                        <div className="font-black text-slate-900 dark:text-white leading-tight">
                          {deleteConfirmItem.userName || deleteConfirmItem.userId}
                        </div>
                        <div className="text-[10px] font-mono text-slate-400">
                          ID: {deleteConfirmItem.userId}
                          {memberPhone && ` • Ph: ${memberPhone}`}
                        </div>
                      </div>
                    </div>
                    <span className={`px-2 py-0.5 rounded-md text-[10px] font-black uppercase border ${actionBadgeClass}`}>
                      {actionLabel}
                    </span>
                  </div>

                  {/* Seat & Time Grid */}
                  <div className="grid grid-cols-2 gap-2 pt-0.5">
                    <div className="p-2 bg-white dark:bg-neutral-900 rounded-xl border border-slate-200/60 dark:border-neutral-700/60">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                        Cabin & Seat
                      </span>
                      <span className="font-black text-slate-800 dark:text-slate-100 text-xs mt-0.5 block">
                        {matchedSeat ? `Cabin ${matchedSeat.cabinId} - Seat ${matchedSeat.seatNumber}` : `Seat ${deleteConfirmItem.seatId || 'N/A'}`}
                      </span>
                    </div>
                    <div className="p-2 bg-white dark:bg-neutral-900 rounded-xl border border-slate-200/60 dark:border-neutral-700/60">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                        IST Timestamp
                      </span>
                      <span className="font-bold text-slate-700 dark:text-slate-300 font-mono text-[11px] mt-0.5 block">
                        {formatIST(deleteConfirmItem.timestamp)}
                      </span>
                    </div>
                  </div>

                  {/* Auditor & Record ID */}
                  <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 pt-1">
                    <span>
                      Logged By: <strong className="text-slate-700 dark:text-slate-300">{deleteConfirmItem.actionByName || 'System'}</strong>
                    </span>
                    <span className="font-mono text-[10px] text-slate-400">
                      Ref: {deleteConfirmItem.id ? deleteConfirmItem.id.slice(-8) : 'composite'}
                    </span>
                  </div>
                </div>
              );
            })()}

            {/* Underlying Data Source Deletion Pipeline */}
            <div className="p-3 bg-indigo-50/40 dark:bg-indigo-950/20 rounded-xl border border-indigo-100 dark:border-indigo-900/40 space-y-1.5">
              <div className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-indigo-700 dark:text-indigo-300">
                <Database className="w-3.5 h-3.5" />
                <span>अंडरलाइंग डेटा स्रोत निष्कासन अनुक्रम (Deletion Pipeline)</span>
              </div>
              <ul className="text-[10.5px] text-slate-600 dark:text-slate-300 space-y-1 font-medium leading-relaxed">
                <li className="flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-indigo-500 shrink-0"></span>
                  <span><strong>मेमोरी निष्कासन:</strong> सक्रिय मेमोरी और यूआई से तुरंत हटाया जाएगा।</span>
                </li>
                <li className="flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-indigo-500 shrink-0"></span>
                  <span><strong>टोम्बस्टोन सुरक्षा:</strong> स्प्रेडशीट से पुनः लोड होने पर भी रिकॉर्ड वापस नहीं आएगा।</span>
                </li>
                <li className="flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-indigo-500 shrink-0"></span>
                  <span><strong>लोकल कैश निष्कासन:</strong> `SUPER100_DB_CACHE` और स्टोरेज से शुद्धिकरण।</span>
                </li>
                <li className="flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-indigo-500 shrink-0"></span>
                  <span><strong>Google Sheets सिंक:</strong> बैकएंड एपीआई को स्थायी निष्कासन आदेश प्रेषित।</span>
                </li>
              </ul>
            </div>

            {/* Acknowledgment Checkbox */}
            <div
              onClick={() => !isDeleting && setDeleteConfirmAck(prev => !prev)}
              className={`flex items-start gap-2.5 p-3 rounded-xl border cursor-pointer select-none transition-all ${
                deleteConfirmAck
                  ? 'bg-rose-50/90 dark:bg-rose-950/40 border-rose-300 dark:border-rose-700 text-rose-950 dark:text-rose-100'
                  : 'bg-slate-50 dark:bg-neutral-800/60 border-slate-200 dark:border-neutral-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-neutral-800'
              }`}
            >
              <div className="mt-0.5 shrink-0">
                {deleteConfirmAck ? (
                  <CheckSquare className="w-4 h-4 text-rose-600 dark:text-rose-400" />
                ) : (
                  <Square className="w-4 h-4 text-slate-400" />
                )}
              </div>
              <span className="text-xs font-bold leading-snug">
                हाँ, मैं पुष्टि करता हूँ कि इस रिकॉर्ड को स्प्रेडशीट (SEAT_HISTORY / pmseattb) एवं डेटाबेस से हमेशा के लिए हटा दिया जाए।
              </span>
            </div>

            {/* In-progress status banner */}
            {isDeleting && (
              <div className="p-2.5 bg-amber-50 dark:bg-amber-950/40 rounded-xl border border-amber-200 dark:border-amber-800/60 flex items-center gap-2 text-amber-800 dark:text-amber-200 text-xs font-bold animate-pulse">
                <RefreshCw className="w-4 h-4 animate-spin text-amber-600 dark:text-amber-400 shrink-0" />
                <span>डेटा स्रोत निष्कासन अनुक्रम चल रहा है... कृपया प्रतीक्षा करें।</span>
              </div>
            )}

            {/* Actions */}
            <div className="flex gap-2 pt-1">
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => {
                  setDeleteConfirmItem(null);
                  setDeleteConfirmAck(false);
                }}
                className="flex-1 py-2.5 rounded-xl border border-slate-200 dark:border-neutral-700 hover:bg-slate-100 dark:hover:bg-neutral-800 text-slate-700 dark:text-slate-300 text-xs font-black uppercase tracking-wider transition-all disabled:opacity-50"
              >
                रद्द करें (Cancel)
              </button>
              <button
                type="button"
                disabled={isDeleting || !deleteConfirmAck}
                onClick={() => handleDeleteSingle(deleteConfirmItem)}
                className={`flex-1 py-2.5 rounded-xl text-white text-xs font-black uppercase tracking-wider transition-all shadow-sm flex items-center justify-center gap-1.5 ${
                  !deleteConfirmAck || isDeleting
                    ? 'bg-rose-400 dark:bg-rose-800/50 cursor-not-allowed opacity-60'
                    : 'bg-rose-600 hover:bg-rose-500 shadow-rose-600/20 hover:shadow-md'
                }`}
              >
                {isDeleting ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>हटाया जा रहा है...</span>
                  </>
                ) : (
                  <>
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>हाँ, स्थायी रूप से हटाएं</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* MODAL: BULK DELETE CONFIRMATION */}
      {showBulkDeleteModal && (
        <Modal
          isOpen={showBulkDeleteModal}
          onClose={() => !isBulkDeleting && setShowBulkDeleteModal(false)}
          title={`Bulk Delete Seat History (${selectedHistoryIds.size} Records)`}
        >
          <div className="space-y-4 py-1">
            <div className="flex items-start gap-3 p-3.5 bg-rose-500/10 rounded-2xl border border-rose-500/20 text-rose-900 dark:text-rose-200">
              <AlertTriangle className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
              <div>
                <h4 className="text-xs font-black uppercase tracking-wider text-rose-700 dark:text-rose-300">
                  सावधानी: {selectedHistoryIds.size} रिकॉर्ड्स स्प्रेडशीट से हटाए जाएंगे
                </h4>
                <p className="text-[11px] font-bold text-rose-600 dark:text-rose-300/90 leading-relaxed mt-0.5">
                  यह क्रिया चुने गए {selectedHistoryIds.size} सीट हिस्ट्री रिकॉर्ड्स को Google Sheets (SEAT_HISTORY शीट और pmseattb) तथा लोकल सिस्टम से स्थायी रूप से हटा देगी।
                </p>
              </div>
            </div>

            {/* Preview of items to be deleted */}
            <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
              {history
                .filter(h => selectedHistoryIds.has(getHistoryItemKey(h)) || (h.id && selectedHistoryIds.has(h.id)))
                .slice(0, 10)
                .map((item, idx) => (
                  <div key={`bulk-del-${getHistoryItemKey(item)}-${idx}`} className="p-2 bg-slate-50 dark:bg-neutral-800 rounded-lg border text-xs flex justify-between items-center">
                    <div>
                      <span className="font-black text-slate-900 dark:text-white">{item.userName}</span>
                      <span className="ml-1.5 text-[9px] font-black uppercase px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300">
                        {item.action}
                      </span>
                    </div>
                    <span className="text-[10px] text-slate-500 font-mono">
                      {formatIST(item.timestamp, { dateOnly: true })}
                    </span>
                  </div>
                ))}
              {selectedHistoryIds.size > 10 && (
                <p className="text-[10px] text-center text-slate-400 font-bold py-1">
                  ... और {selectedHistoryIds.size - 10} अन्य रिकॉर्ड्स
                </p>
              )}
            </div>

            {/* Live Bulk Delete Progress Bar */}
            {isBulkDeleting && bulkDeleteProgress && (
              <div className="p-3 bg-indigo-50/70 dark:bg-indigo-950/30 rounded-xl border border-indigo-200 dark:border-indigo-800 space-y-1.5">
                <div className="flex justify-between text-xs font-black">
                  <span className="text-indigo-700 dark:text-indigo-300">स्प्रेडशीट से पंक्तियाँ साफ़ हो रही हैं...</span>
                  <span className="text-indigo-600 tabular-nums">{bulkDeleteProgress.deleted}/{bulkDeleteProgress.total} ({bulkDeleteProgress.percent}%)</span>
                </div>
                <div className="w-full h-2.5 bg-slate-200 dark:bg-neutral-800 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-rose-600 transition-all duration-200 rounded-full"
                    style={{ width: `${bulkDeleteProgress.percent}%` }}
                  />
                </div>
              </div>
            )}

            <div className="flex gap-2 pt-2">
              <button
                type="button"
                disabled={isBulkDeleting}
                onClick={() => setShowBulkDeleteModal(false)}
                className="flex-1 py-2.5 rounded-xl border border-slate-200 dark:border-neutral-700 hover:bg-slate-100 dark:hover:bg-neutral-800 text-slate-700 dark:text-slate-300 text-xs font-black uppercase tracking-wider transition-all disabled:opacity-50"
              >
                रद्द करें (Cancel)
              </button>
              <button
                type="button"
                disabled={isBulkDeleting}
                onClick={handleBulkDelete}
                className="flex-1 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-black uppercase tracking-wider transition-all shadow-sm flex items-center justify-center gap-1.5 disabled:opacity-50"
              >
                {isBulkDeleting ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>हटाया जा रहा है...</span>
                  </>
                ) : (
                  <>
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>स्प्रेडशीट से स्थायी हटाएं ({selectedHistoryIds.size})</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* MODAL: DIRECT SEAT ALLOCATION */}
      {assignModalMember && (
        <Modal
          isOpen={!!assignModalMember}
          onClose={() => !isAssigningSeat && setAssignModalMember(null)}
          title={`सीट आवंटित करें: ${assignModalMember.user.name}`}
        >
          <div className="space-y-3.5 py-1">
            {/* Member Details Summary */}
            <div className="p-3 bg-indigo-50 dark:bg-indigo-950/40 rounded-xl border border-indigo-200 dark:border-indigo-800/50 flex items-center justify-between">
              <div>
                <h4 className="font-black text-sm text-indigo-950 dark:text-indigo-200">
                  {assignModalMember.user.name}
                </h4>
                <div className="flex items-center gap-2 text-xs font-bold text-indigo-700 dark:text-indigo-300 mt-0.5">
                  <span>{assignModalMember.user.phone}</span>
                  <span>•</span>
                  <span>{assignModalMember.membershipPlan || 'Active Plan'}</span>
                  <span>•</span>
                  <span className="font-black text-emerald-600">₹{assignModalMember.amount || 0}</span>
                </div>
              </div>
              <span className={`px-2 py-1 rounded-lg text-xs font-black uppercase tracking-wider border ${
                assignModalMember.isPermanent
                  ? 'bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300 border-amber-300'
                  : 'bg-blue-100 dark:bg-blue-950 text-blue-800 dark:text-blue-300 border-blue-300'
              }`}>
                {assignModalMember.isPermanent ? 'Permanent' : 'Temporary'}
              </span>
            </div>

            {/* Cabin Filter */}
            <div className="flex items-center justify-between gap-2">
              <label className="text-xs font-black uppercase text-slate-600 dark:text-slate-300">
                उपलब्ध सीट चुनें (Select Vacant Seat):
              </label>
              <select
                value={assignCabinFilter}
                onChange={(e) => setAssignCabinFilter(e.target.value)}
                className="px-2.5 py-1 text-xs font-black bg-white dark:bg-neutral-800 border border-slate-200 dark:border-neutral-700 rounded-lg text-slate-800 dark:text-slate-200"
              >
                <option value="ALL">All Cabins ({vacantSeats.length} Vacant)</option>
                {Array.from(new Set(seats.map(s => String(s.cabinId)).filter(Boolean))).sort().map(cId => {
                  const countInCabin = vacantSeats.filter(s => String(s.cabinId) === cId).length;
                  return (
                    <option key={`cabin-opt-${cId}`} value={cId}>
                      Cabin {cId} ({countInCabin} Vacant)
                    </option>
                  );
                })}
              </select>
            </div>

            {/* Vacant Seats Grid */}
            {vacantSeats.length === 0 ? (
              <div className="p-6 text-center text-xs font-bold text-slate-400 border border-dashed rounded-xl">
                लाइब्रेरी में कोई भी खाली सीट उपलब्ध नहीं है।
              </div>
            ) : (
              <div className="max-h-56 overflow-y-auto pr-1">
                <div className="grid grid-cols-4 sm:grid-cols-6 gap-2">
                  {vacantSeats
                    .filter(s => assignCabinFilter === 'ALL' || String(s.cabinId) === assignCabinFilter)
                    .map(seat => {
                      const isSelected = selectedAssignSeatId === seat.id;
                      return (
                        <button
                          key={`assign-seat-${seat.id}`}
                          type="button"
                          onClick={() => setSelectedAssignSeatId(seat.id)}
                          className={`p-2 rounded-xl border-2 flex flex-col items-center justify-center transition-all ${
                            isSelected
                              ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-900 dark:text-emerald-200 shadow-md scale-105'
                              : 'border-slate-200 dark:border-neutral-700 hover:border-emerald-400 bg-white dark:bg-neutral-800 text-slate-700 dark:text-slate-200'
                          }`}
                        >
                          <div className="flex items-center gap-1">
                            <span className="text-xs font-black">{seat.seatNumber}</span>
                            {isSelected && <Check className="w-3 h-3 text-emerald-600 stroke-[3]" />}
                          </div>
                          <span className="text-[9px] font-bold text-slate-400">Cab {seat.cabinId}</span>
                        </button>
                      );
                    })}
                </div>
              </div>
            )}

            {/* Selected Seat Confirmation Feedback */}
            {selectedAssignSeatId && (
              <div className="p-2.5 bg-emerald-50 dark:bg-emerald-950/30 rounded-xl border border-emerald-200 dark:border-emerald-800 text-xs font-bold text-emerald-800 dark:text-emerald-300 flex items-center justify-between">
                <span>
                  चुनी गई सीट: <strong className="font-black text-sm">Seat {seats.find(s => s.id === selectedAssignSeatId)?.seatNumber} (Cabin {seats.find(s => s.id === selectedAssignSeatId)?.cabinId})</strong>
                </span>
                <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-emerald-200 dark:bg-emerald-800 text-emerald-900 dark:text-emerald-100">
                  Ready
                </span>
              </div>
            )}

            {/* Bottom Actions */}
            <div className="flex gap-2 pt-2 border-t border-slate-100 dark:border-neutral-800">
              <button
                type="button"
                disabled={isAssigningSeat}
                onClick={() => setAssignModalMember(null)}
                className="flex-1 py-2.5 rounded-xl border border-slate-200 dark:border-neutral-700 hover:bg-slate-100 dark:hover:bg-neutral-800 text-slate-700 dark:text-slate-300 text-xs font-black uppercase tracking-wider transition-all disabled:opacity-50"
              >
                रद्द करें (Cancel)
              </button>
              <button
                type="button"
                disabled={!selectedAssignSeatId || isAssigningSeat}
                onClick={handleDirectAssignSeat}
                className="flex-1 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black uppercase tracking-wider transition-all shadow-sm flex items-center justify-center gap-1.5 disabled:opacity-50"
              >
                {isAssigningSeat ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>सीट आवंटित हो रही है...</span>
                  </>
                ) : (
                  <>
                    <MapPin className="w-3.5 h-3.5" />
                    <span>सीट आवंटन कन्फर्म करें</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* FLOATING ACTION BAR FOR BULK DELETION */}
      {selectedHistoryIds.size > 0 && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 bg-slate-900 text-white px-5 py-3 rounded-2xl shadow-2xl border border-slate-700 flex items-center gap-4 animate-in fade-in slide-in-from-bottom-4">
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse" />
            <span className="text-xs font-black">
              {selectedHistoryIds.size} सीट हिस्ट्री रिकॉर्ड्स चुने गए हैं
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSelectedHistoryIds(new Set())}
              className="px-3 py-1.5 rounded-xl text-slate-300 hover:text-white text-xs font-bold transition-colors"
            >
              Clear
            </button>
            <button
              type="button"
              onClick={() => setShowBulkDeleteModal(true)}
              className="px-4 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-black uppercase tracking-wider flex items-center gap-1.5 shadow-md transition-all"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>स्प्रेडशीट से हटाएं ({selectedHistoryIds.size})</span>
            </button>
          </div>
        </div>
      )}

      {/* GOOGLE SHEET SEAT AUDIT & SENTINEL MODAL */}
      <GoogleSheetSeatAuditModal
        isOpen={showGoogleSheetAuditModal}
        onClose={() => setShowGoogleSheetAuditModal(false)}
        currentUser={currentUser}
        onRefreshData={async () => {
          await onRefresh();
          setHistoryVersion(v => v + 1);
        }}
      />
    </div>
  );
};

export default SeatHistoryDashboard;
