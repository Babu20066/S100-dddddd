import React, { useMemo, useState } from 'react';
import { ShieldCheck, User as UserIcon, Phone, Calendar, Hash, MapPin, QrCode, Sparkles, Crown, Award, CheckCircle2, Clock } from 'lucide-react';
import { User, AppSettings, Seat } from './types';
import { AppTheme, formatIST } from './UI';
import { formatCleanSeatNumber } from './src/utils/seatHelper';
import { openStudentPhotoLightbox } from './src/components/StudentPhotoLightboxModal';
import { convertGoogleDriveUrlToDirect } from './src/utils/studentPhotoHelper';
import OfflineQrImg from './src/components/OfflineQrImg';

interface MemberIDCardProps {
  user: User;
  appSettings: AppSettings | null;
  theme: AppTheme;
  seat?: Seat | null;
  validUntil?: string;
  validFrom?: string;
  shiftInfo?: string;
  face?: 'FRONT' | 'BACK';
  cardSkin?: 'CLASSIC' | 'ROYAL_GOLD' | 'MIDNIGHT_EMERALD';
}

const MemberIDCard: React.FC<MemberIDCardProps> = ({
  user,
  appSettings,
  theme,
  seat,
  validUntil,
  validFrom,
  shiftInfo,
  face = 'FRONT',
  cardSkin
}) => {
  const [photoError, setPhotoError] = useState(false);
  const isLuxury = theme === 'LUXURY';
  const isRoyal = theme === 'ROYAL';

  const memberId = user.username ? user.username.toUpperCase() : String(user.phone || user.id.substring(0, 8)).toUpperCase();
  const libraryName = (appSettings?.app_name || 'SUPER 100 LIBRARY').toUpperCase();

  const formattedValidUntil = useMemo(() => {
    if (!validUntil) return 'ACTIVE';
    return formatIST(validUntil, { dateOnly: true });
  }, [validUntil]);

  const formattedValidFrom = useMemo(() => {
    if (!validFrom) return null;
    return formatIST(validFrom, { dateOnly: true });
  }, [validFrom]);

  // Card theme styles
  const cardStyle = useMemo(() => {
    if (cardSkin === 'ROYAL_GOLD' || (!cardSkin && isRoyal)) {
      return {
        headerBg: 'bg-gradient-to-r from-[#001033] via-[#001a4d] to-[#001033]',
        headerBorder: 'border-b border-[#D4AF37]/40',
        headerText: 'text-[#F5F5DC]',
        accentText: 'text-[#D4AF37]',
        badgeBg: 'bg-[#D4AF37]/20 border border-[#D4AF37]/40 text-[#D4AF37]',
        seatBg: 'bg-gradient-to-br from-[#001033] to-[#002366] text-[#D4AF37] border border-[#D4AF37]/40',
        hologram: 'from-[#D4AF37]/30 via-amber-400/20 to-transparent'
      };
    }
    if (cardSkin === 'MIDNIGHT_EMERALD') {
      return {
        headerBg: 'bg-gradient-to-r from-emerald-950 via-teal-900 to-emerald-950',
        headerBorder: 'border-b border-emerald-400/40',
        headerText: 'text-emerald-50',
        accentText: 'text-emerald-300',
        badgeBg: 'bg-emerald-500/15 border border-emerald-400/40 text-emerald-300',
        seatBg: 'bg-gradient-to-br from-emerald-950 to-teal-900 text-emerald-200 border border-emerald-500/40',
        hologram: 'from-emerald-400/30 via-teal-400/20 to-transparent'
      };
    }
    if (!cardSkin && isLuxury) {
      return {
        headerBg: 'bg-gradient-to-r from-neutral-950 via-neutral-900 to-neutral-950',
        headerBorder: 'border-b border-amber-500/30',
        headerText: 'text-amber-100',
        accentText: 'text-amber-400',
        badgeBg: 'bg-amber-500/10 border border-amber-500/30 text-amber-400',
        seatBg: 'bg-neutral-900 text-amber-400 border border-amber-500/30',
        hologram: 'from-amber-500/30 via-yellow-400/20 to-transparent'
      };
    }
    return {
      headerBg: 'bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900',
      headerBorder: 'border-b border-indigo-400/30',
      headerText: 'text-white',
      accentText: 'text-cyan-400',
      badgeBg: 'bg-indigo-500/10 border border-indigo-500/30 text-indigo-600 dark:text-indigo-400',
      seatBg: 'bg-gradient-to-br from-indigo-900 to-slate-900 text-cyan-300 border border-indigo-400/30',
      hologram: 'from-cyan-500/30 via-indigo-500/20 to-emerald-500/20'
    };
  }, [cardSkin, isRoyal, isLuxury]);

  const directPhotoUrl = user.photoUrl && !photoError ? convertGoogleDriveUrlToDirect(user.photoUrl) : '';

  if (face === 'BACK') {
    return (
      <div
        id={`member-id-card-back-${user.id}`}
        className="w-[85.6mm] h-[53.98mm] bg-white rounded-[14px] overflow-hidden shadow-2xl relative font-sans text-slate-900 border border-slate-300 select-none flex flex-col justify-between"
        style={{ boxSizing: 'border-box' }}
      >
        {/* Top Strip */}
        <div className={`h-[9.5mm] ${cardStyle.headerBg} ${cardStyle.headerBorder} px-3 flex items-center justify-between shrink-0`}>
          <span className="text-[7px] font-black uppercase tracking-[0.2em] text-white">
            {libraryName} · VERIFICATION BACK
          </span>
          <span className="text-[7px] font-mono font-bold text-white/80">
            #{memberId}
          </span>
        </div>

        {/* Magnetic Strip */}
        <div className="h-[4mm] bg-slate-900 w-full shrink-0" />

        {/* Back Body */}
        <div className="px-3 py-1.5 flex gap-2.5 flex-1 min-h-0 items-center bg-white">
          <div className="w-[21mm] h-[21mm] p-0.5 bg-white border border-slate-300 rounded-md shadow-xs flex items-center justify-center shrink-0">
            <OfflineQrImg
              value={`S100-MEMBER-${user.id || user.phone}`}
              size={200}
              margin={1}
              alt="Verify QR"
              className="w-full h-full object-contain"
            />
          </div>

          <div className="flex-1 space-y-1 text-[6px] leading-tight text-slate-700">
            <p className="font-black uppercase text-[6.5px] text-slate-900">
              Membership Terms & Study Rules
            </p>
            <ul className="space-y-0.5 list-disc pl-2.5 font-semibold">
              <li>Carry this digital or printed ID Pass inside reading hall.</li>
              <li>Use only your assigned seat; keep mobile phones silent.</li>
              <li>Renew membership before expiry to retain seat lock.</li>
            </ul>
            <div className="pt-1 border-t border-slate-200 grid grid-cols-2 gap-1 font-mono">
              <div>
                <span className="text-[4.8px] font-black uppercase text-slate-400 block">ISSUED FROM</span>
                <span className="font-bold text-slate-800">{formattedValidFrom || 'ACTIVE'}</span>
              </div>
              <div className="text-right">
                <span className="text-[4.8px] font-black uppercase text-slate-400 block">EMERGENCY DESK</span>
                <span className="font-bold text-slate-900">+91 {appSettings?.owner_contact_phone || 'Desk'}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="h-[4.5mm] bg-slate-100 border-t border-slate-200 px-3 flex items-center justify-between text-[5px] font-bold text-slate-600 shrink-0">
          <span>AUTHORIZED BY {libraryName}</span>
          <span className="font-mono text-emerald-700 font-black">VERIFIED PASS</span>
        </div>
      </div>
    );
  }

  return (
    <div 
      id={`member-id-card-node-${user.id}`}
      className="w-[85.6mm] h-[53.98mm] bg-white rounded-[14px] overflow-hidden shadow-2xl relative font-sans text-slate-900 border border-slate-300 select-none flex flex-col justify-between"
      style={{
        boxSizing: 'border-box'
      }}
    >
      {/* Background Guilloche Watermark */}
      <div className="absolute inset-0 opacity-[0.035] pointer-events-none bg-[radial-gradient(#000_1px,transparent_1px)] [background-size:8px_8px]"></div>

      {/* Top Header Strip */}
      <div className={`h-[15mm] ${cardStyle.headerBg} ${cardStyle.headerBorder} px-3 py-1 flex items-center justify-between relative overflow-hidden shrink-0`}>
        {/* Glow radiance */}
        <div className="absolute -top-6 -right-6 w-20 h-20 bg-white/10 rounded-full blur-xl pointer-events-none"></div>

        <div className="flex items-center gap-2 z-10 min-w-0">
          <div className="w-7 h-7 bg-white/10 backdrop-blur-md rounded-lg border border-white/20 flex items-center justify-center shrink-0">
            {isRoyal || cardSkin === 'ROYAL_GOLD' ? (
              <Crown className="w-4 h-4 text-[#D4AF37]" />
            ) : isLuxury ? (
              <Sparkles className="w-4 h-4 text-amber-400" />
            ) : (
              <ShieldCheck className="w-4 h-4 text-cyan-400" />
            )}
          </div>
          <div className="min-w-0">
            <h1 className="text-[10px] font-black uppercase tracking-tight text-white truncate leading-tight">
              {libraryName}
            </h1>
            <p className="text-[5.5px] font-extrabold uppercase tracking-[0.25em] text-white/70">
              Smart Access ID Pass • {user.role === 'USER' ? 'Member' : user.role}
            </p>
          </div>
        </div>

        <div className="text-right z-10 shrink-0">
          <span className="text-[5px] font-black uppercase tracking-widest text-white/60 block">MEMBER ID</span>
          <span className="text-[9px] font-mono font-black text-white tracking-tight">#{memberId}</span>
        </div>
      </div>

      {/* Main Body Area */}
      <div className="px-3 py-1.5 flex gap-2.5 items-stretch flex-1 min-h-0 relative z-10 bg-white">
        {/* Left Column: Photo & QR */}
        <div className="flex flex-col items-center justify-between w-[22mm] shrink-0">
          <div 
            onClick={() => {
              if (user.photoUrl) {
                openStudentPhotoLightbox({
                  photoUrl: user.photoUrl,
                  studentName: user.name,
                  studentPhone: user.phone,
                  user: user,
                  seatNumber: seat?.seatNumber || user.assignedSeat,
                  cabinId: seat?.cabinId || user.cabinId,
                  shiftName: shiftInfo || user.shift,
                  timeSlot: user.timeSlot,
                  expiryDate: validUntil || user.expiryDate
                });
              }
            }}
            title={user.photoUrl ? 'Click to view large photo' : ''}
            className={`w-full aspect-square max-w-[21mm] bg-slate-100 rounded-lg border border-slate-300 flex items-center justify-center relative overflow-hidden shadow-inner group ${
              user.photoUrl ? 'cursor-pointer hover:scale-105 transition-transform' : ''
            }`}
          >
            {directPhotoUrl ? (
              <img 
                src={directPhotoUrl} 
                alt={user.name} 
                onError={() => setPhotoError(true)}
                className="w-full h-full object-cover select-none"
                referrerPolicy="no-referrer"
              />
            ) : (
              <div className="w-full h-full bg-slate-200 flex items-center justify-center font-black text-slate-600 text-sm">
                {String(user.name || 'M').charAt(0).toUpperCase()}
              </div>
            )}
            <div className="absolute bottom-0 inset-x-0 bg-black/75 backdrop-blur-xs py-0.2 text-center">
              <span className="text-[4.5px] font-black text-emerald-400 uppercase tracking-widest flex items-center justify-center gap-0.5">
                <CheckCircle2 className="w-1.5 h-1.5" /> VERIFIED
              </span>
            </div>
          </div>

          <div className="w-[18mm] h-[18mm] p-0.5 bg-white border border-slate-200 rounded-md shadow-xs flex items-center justify-center mt-0.5">
            <OfflineQrImg 
              value={`S100-MEMBER-${user.id || user.phone}`}
              size={200}
              margin={1}
              alt="QR Token"
              className="w-full h-full object-contain"
            />
          </div>
        </div>

        {/* Right Column: Member Details Matrix */}
        <div className="flex-1 flex flex-col justify-between min-w-0 py-0.5">
          {/* Member Name */}
          <div className="border-b border-slate-200 pb-1">
            <div className="flex items-center justify-between">
              <span className="text-[5.5px] font-black uppercase tracking-widest text-slate-500">MEMBER NAME</span>
              <span className="text-[5.5px] font-bold text-slate-500 font-mono">+91 {user.phone || 'N/A'}</span>
            </div>
            <h2 className="text-[11px] font-black uppercase tracking-tight text-slate-900 truncate leading-tight mt-0.2">
              {user.name}
            </h2>
          </div>

          {/* Seat & Cabin Allocation Badge */}
          <div className="grid grid-cols-2 gap-1.5 my-1">
            <div className={`px-2 py-1 rounded-md ${cardStyle.seatBg} flex flex-col justify-center shadow-xs`}>
              <span className="text-[4.5px] font-extrabold uppercase tracking-widest text-white/70">ASSIGNED SEAT</span>
              <span className="text-[11px] font-black tracking-tight leading-none text-white mt-0.5 tabular-nums">
                {seat?.seatNumber ? `SEAT ${formatCleanSeatNumber(seat.seatNumber)}` : 'ROAMING'}
              </span>
            </div>

            <div className="px-2 py-1 rounded-md bg-slate-100 border border-slate-200 flex flex-col justify-center">
              <span className="text-[4.5px] font-black uppercase tracking-widest text-slate-500">CABIN / ZONE</span>
              <span className="text-[8.5px] font-black tracking-tight text-slate-800 uppercase truncate mt-0.5">
                {seat?.cabinId ? `Cabin ${seat.cabinId}` : 'Main Section'}
              </span>
            </div>
          </div>

          {/* Shift & Validity Info */}
          <div className="grid grid-cols-2 gap-1 text-[6.5px] pt-0.5 border-t border-slate-100">
            <div>
              <span className="text-[5px] font-black uppercase text-slate-500 block leading-tight">SHIFT / TIMING</span>
              <span className="font-bold text-slate-800 truncate block">
                {shiftInfo || user.shift || 'Full Day (24x7)'}
              </span>
            </div>
            <div className="text-right">
              <span className="text-[5px] font-black uppercase text-slate-500 block leading-tight">VALID TILL</span>
              <span className="font-black text-rose-600 font-mono tracking-tight block tabular-nums">
                {formattedValidUntil}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Micro Footer Bar */}
      <div className="h-[4.5mm] bg-slate-100 border-t border-slate-200 px-3 flex items-center justify-between text-[5px] font-bold text-slate-600 shrink-0">
        <div className="flex items-center gap-1">
          <MapPin className="w-1.5 h-1.5 text-slate-400" />
          <span className="uppercase tracking-wider">Helpline: +91 {appSettings?.owner_contact_phone || 'Desk'}</span>
        </div>
        <div className="flex items-center gap-1 font-mono">
          <span className="tracking-widest uppercase">ID-PASS-SECURE</span>
          <div className="w-1.5 h-1.5 rounded-full bg-emerald-500"></div>
        </div>
      </div>

      {/* Security Hologram Ribbon */}
      <div className={`absolute bottom-1.5 right-1.5 w-5 h-5 rounded-full bg-gradient-to-br ${cardStyle.hologram} blur-[1px] pointer-events-none opacity-80`}></div>
    </div>
  );
};

export default MemberIDCard;
