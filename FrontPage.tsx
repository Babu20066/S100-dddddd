import React, { useState, useMemo } from 'react';
import {
  ArrowRight,
  Download,
  Phone,
  MessageCircle,
  MapPin,
  ShieldCheck,
  Wifi,
  Clock,
  CheckCircle2,
  X,
  Smartphone,
  Share2,
  MoreVertical,
  PlusSquare,
  RotateCcw,
  QrCode,
  Cloud,
  Armchair,
} from 'lucide-react';
import { AppSettings } from './types';
import { AppTheme } from './UI';
import {
  getSciFiIntroCache,
  saveSciFiIntroCache,
  SciFiIntroMode,
} from './src/components/SciFiIntroScreen';

interface FrontPageProps {
  onEnter: () => void;
  theme: AppTheme;
  canInstall?: boolean;
  onInstall?: () => void;
  appSettings?: AppSettings | null;
  onReplayIntro?: () => void;
}

export const FrontPage: React.FC<FrontPageProps> = ({
  onEnter,
  theme,
  canInstall = false,
  onInstall,
  appSettings,
  onReplayIntro,
}) => {
  const isLight = theme === 'STANDARD' || theme === 'LIGHT';
  const isRoyal = theme === 'ROYAL';
  const isLuxury = theme === 'LUXURY';

  const [showInstallGuide, setShowInstallGuide] = useState(false);
  const [selectedSeat, setSelectedSeat] = useState<number>(14);
  const [introMode, setIntroMode] = useState<SciFiIntroMode>(
    () => getSciFiIntroCache().mode
  );

  const handleSelectIntroMode = (mode: SciFiIntroMode) => {
    setIntroMode(mode);
    saveSciFiIntroCache({ mode });
  };

  const appName = appSettings?.app_name || 'Super 100 Library';
  const libraryLocation =
    appSettings?.frontpgeds ||
    'Smart Silent Reading Hall & Digital Seat Management';
  const contactPhone = appSettings?.owner_contact_phone || '';
  const cleanPhone = contactPhone.replace(/[^0-9]/g, '');

  const seatPreview = useMemo(
    () =>
      Array.from({ length: 24 }, (_, idx) => {
        const num = idx + 1;
        const status =
          num === 4 || num === 11 || num === 14 || num === 19 || num === 22
            ? 'VACANT'
            : num % 7 === 0
            ? 'RESERVED'
            : 'OCCUPIED';
        return { num, status };
      }),
    []
  );

  const pageBg = isLight
    ? 'bg-slate-50 text-slate-900'
    : isRoyal
    ? 'bg-[#000d24] text-slate-100'
    : isLuxury
    ? 'bg-[#0f0d0b] text-amber-50'
    : 'bg-slate-950 text-slate-100';

  const cardBg = isLight
    ? 'bg-white border-slate-200 text-slate-900 shadow-sm'
    : isRoyal
    ? 'bg-[#081533] border-[#D4AF37]/30 text-slate-100'
    : isLuxury
    ? 'bg-[#171411] border-amber-500/25 text-amber-50'
    : 'bg-slate-900 border-slate-800 text-slate-100';

  const primaryBtn = isRoyal
    ? 'bg-[#D4AF37] hover:bg-[#e5c352] text-slate-950'
    : isLuxury
    ? 'bg-amber-500 hover:bg-amber-400 text-slate-950'
    : 'bg-teal-600 hover:bg-teal-700 text-white';

  const handleInstallClick = () => {
    if (canInstall && onInstall) {
      onInstall();
    } else {
      setShowInstallGuide(true);
    }
  };

  const selectedSeatInfo = seatPreview.find((s) => s.num === selectedSeat) || seatPreview[0];

  return (
    <div className={`min-h-screen w-full flex flex-col ${pageBg}`}>
      {/* Clean Top Bar */}
      <header
        className={`w-full border-b sticky top-0 z-30 ${
          isLight
            ? 'bg-white/95 border-slate-200'
            : isRoyal
            ? 'bg-[#001030]/95 border-[#D4AF37]/20'
            : 'bg-slate-950/95 border-white/10'
        }`}
      >
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src="/app-icon.png"
              alt={appName}
              className="w-10 h-10 rounded-xl object-cover border border-teal-500/30 shrink-0"
            />
            <div className="min-w-0">
              <h1 className="font-display text-sm sm:text-base font-extrabold tracking-tight truncate">
                {appName}
              </h1>
              <p className="text-[11px] opacity-65 truncate">
                Library & Seat Management Portal
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleInstallClick}
              className={`px-3 py-2 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer ${
                isLight
                  ? 'bg-slate-100 hover:bg-slate-200 border-slate-200 text-slate-800'
                  : 'bg-white/5 hover:bg-white/10 border-white/15 text-slate-100'
              }`}
            >
              <Download className="w-3.5 h-3.5 text-teal-500" />
              <span className="hidden sm:inline">Install App</span>
            </button>
            <button
              type="button"
              onClick={onEnter}
              className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold flex items-center gap-1.5 transition-colors cursor-pointer ${primaryBtn}`}
            >
              <span>Sign In</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-8">
        {/* Hero Split */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          <div className="lg:col-span-7 space-y-5">
            <div className="space-y-3">
              <p className="text-xs font-bold uppercase tracking-wider text-teal-600 dark:text-teal-400">
                Digital Library Portal · आसान और तेज़ सिस्टम
              </p>
              <h2 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight leading-tight">
                Manage seats, fees, and memberships in one clear place.
              </h2>
              <p className="text-sm sm:text-base opacity-75 leading-relaxed max-w-xl">
                {libraryLocation}. Check seat availability, download receipts, track renewals, and stay connected with instant updates.
              </p>
            </div>

            {/* Primary CTA Buttons */}
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={onEnter}
                className={`px-6 py-3 rounded-xl font-bold text-sm flex items-center gap-2 transition-colors cursor-pointer shadow-sm ${primaryBtn}`}
              >
                <span>Enter Member / Admin Portal</span>
                <ArrowRight className="w-4 h-4" />
              </button>

              {cleanPhone && (
                <a
                  href={`https://wa.me/91${cleanPhone.slice(-10)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`px-4 py-3 rounded-xl border text-sm font-bold flex items-center gap-2 transition-colors ${
                    isLight
                      ? 'bg-emerald-50 hover:bg-emerald-100 border-emerald-200 text-emerald-800'
                      : 'bg-emerald-500/15 hover:bg-emerald-500/25 border-emerald-500/30 text-emerald-300'
                  }`}
                >
                  <MessageCircle className="w-4 h-4" />
                  <span>WhatsApp Help</span>
                </a>
              )}

              {cleanPhone && (
                <a
                  href={`tel:${cleanPhone}`}
                  className={`px-4 py-3 rounded-xl border text-sm font-bold flex items-center gap-2 transition-colors ${
                    isLight
                      ? 'bg-white hover:bg-slate-100 border-slate-200 text-slate-800'
                      : 'bg-white/5 hover:bg-white/10 border-white/15 text-slate-200'
                  }`}
                >
                  <Phone className="w-4 h-4 text-teal-500" />
                  <span>Call Desk</span>
                </a>
              )}
            </div>

            {/* Compact Feature Highlights */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-2">
              {[
                { icon: Armchair, label: 'Live Seat Map' },
                { icon: QrCode, label: 'Digital ID & QR' },
                { icon: Cloud, label: 'Cloud Synced' },
                { icon: ShieldCheck, label: 'PIN Protected' },
              ].map((item) => (
                <div
                  key={item.label}
                  className={`p-3 rounded-xl border flex items-center gap-2 text-xs font-semibold ${cardBg}`}
                >
                  <item.icon className="w-4 h-4 text-teal-500 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Interactive Clean Seat Preview Card */}
          <div className={`lg:col-span-5 p-5 rounded-2xl border space-y-4 ${cardBg}`}>
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-sm font-bold">Seat Availability Preview</h3>
                <p className="text-xs opacity-65">Tap any seat to inspect status</p>
              </div>
              <span className="text-xs font-mono font-bold text-teal-600 dark:text-teal-400 tabular-nums">
                Seat #{selectedSeatInfo.num} · {selectedSeatInfo.status}
              </span>
            </div>

            <div className="grid grid-cols-6 gap-2">
              {seatPreview.map((seat) => {
                const isSelected = seat.num === selectedSeat;
                const statusColor =
                  seat.status === 'VACANT'
                    ? isLight
                      ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                      : 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                    : seat.status === 'RESERVED'
                    ? isLight
                      ? 'bg-amber-50 border-amber-300 text-amber-800'
                      : 'bg-amber-500/15 border-amber-500/40 text-amber-300'
                    : isLight
                    ? 'bg-slate-100 border-slate-200 text-slate-500'
                    : 'bg-white/5 border-white/10 text-slate-400';

                return (
                  <button
                    key={seat.num}
                    type="button"
                    onClick={() => setSelectedSeat(seat.num)}
                    className={`h-9 rounded-lg border text-xs font-mono font-bold tabular-nums transition-colors cursor-pointer ${statusColor} ${
                      isSelected ? 'ring-2 ring-teal-500' : ''
                    }`}
                  >
                    {seat.num}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center justify-between text-[11px] pt-2 border-t border-current/10 opacity-80">
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500/60" /> Vacant
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-amber-500/60" /> Reserved
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-slate-400/50" /> Occupied
              </span>
            </div>
          </div>
        </section>

        {/* Library Essentials Row */}
        <section className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
          <div className={`p-4 rounded-2xl border flex items-center gap-3 ${cardBg}`}>
            <div className="w-9 h-9 rounded-xl bg-teal-500/15 text-teal-600 dark:text-teal-400 flex items-center justify-center shrink-0">
              <Wifi className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="font-bold text-sm">WiFi & Desk Power</div>
              <p className="text-xs opacity-70 truncate">High-speed internet & socket per desk</p>
            </div>
          </div>

          <div className={`p-4 rounded-2xl border flex items-center gap-3 ${cardBg}`}>
            <div className="w-9 h-9 rounded-xl bg-teal-500/15 text-teal-600 dark:text-teal-400 flex items-center justify-center shrink-0">
              <Clock className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="font-bold text-sm">Shifts & Renewals</div>
              <p className="text-xs opacity-70 truncate">Validity, receipts & installments on phone</p>
            </div>
          </div>

          <div className={`p-4 rounded-2xl border flex items-center gap-3 ${cardBg}`}>
            <div className="w-9 h-9 rounded-xl bg-teal-500/15 text-teal-600 dark:text-teal-400 flex items-center justify-center shrink-0">
              <MapPin className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="font-bold text-sm">Silent Reading Hall</div>
              <p className="text-xs opacity-70 truncate">Digital ID card & instant QR check-in</p>
            </div>
          </div>
        </section>

        {/* Compact Startup Speed Strip */}
        <section className={`px-4 py-3 rounded-2xl border flex flex-wrap items-center justify-between gap-2.5 ${cardBg}`}>
          <span className="text-xs font-bold opacity-80">Startup Speed</span>
          <div className="flex items-center gap-1.5 flex-wrap">
            {(['SKIP_ALWAYS', 'TURBO_1S', 'STANDARD_3S'] as SciFiIntroMode[]).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => handleSelectIntroMode(m)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer ${
                  introMode === m
                    ? 'bg-teal-600 text-white border-teal-600'
                    : isLight
                    ? 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                    : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10'
                }`}
              >
                {m === 'SKIP_ALWAYS' ? 'Instant' : m === 'TURBO_1S' ? '1s' : '3s'}
              </button>
            ))}
            {onReplayIntro && (
              <button
                type="button"
                onClick={onReplayIntro}
                className="p-1.5 rounded-lg border border-current/15 hover:bg-current/5 cursor-pointer"
                title="Replay Intro"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="w-full py-4 text-center text-xs opacity-60 border-t border-current/10">
        {appName}
      </footer>

      {/* Install Guide Modal */}
      {showInstallGuide && (
        <div
          onClick={() => setShowInstallGuide(false)}
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-md flex items-center justify-center p-4 animate-in fade-in duration-150"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`w-full max-w-md rounded-2xl border p-5 space-y-4 shadow-2xl ${cardBg}`}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Smartphone className="w-5 h-5 text-teal-500" />
                <h3 className="font-display text-base font-bold">Install App</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowInstallGuide(false)}
                className="p-1.5 rounded-lg hover:bg-current/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs leading-relaxed">
              <div className="p-3 rounded-xl border border-current/10 space-y-1">
                <p className="font-bold flex items-center gap-1.5">
                  <MoreVertical className="w-3.5 h-3.5 text-teal-500" />
                  Android (Chrome)
                </p>
                <p className="opacity-80">
                  Browser menu (3 dots) → <strong>Install app</strong> / <strong>Add to Home screen</strong>.
                </p>
              </div>
              <div className="p-3 rounded-xl border border-current/10 space-y-1">
                <p className="font-bold flex items-center gap-1.5">
                  <Share2 className="w-3.5 h-3.5 text-teal-500" />
                  iPhone / iPad (Safari)
                </p>
                <p className="opacity-80 flex items-center gap-1 flex-wrap">
                  Tap Share → <PlusSquare className="w-3.5 h-3.5 inline" /> <strong>Add to Home Screen</strong>.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowInstallGuide(false)}
              className={`w-full py-2.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer ${primaryBtn}`}
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>Got It</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default FrontPage;
