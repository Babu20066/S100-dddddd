import React, { useEffect, useRef, useState, useCallback, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { FastForward, Check } from 'lucide-react';
import { AppSettings, User, Role } from '../../types';
import { convertGoogleDriveUrlToDirect } from '../utils/studentPhotoHelper';
import scifiIntroPoster from '../assets/images/scifi_intro_backdrop_1797139384846.jpg';

export type SciFiIntroMode = 'STANDARD_3S' | 'TURBO_1S' | 'SKIP_ALWAYS';

export interface SciFiIntroCacheConfig {
  mode: SciFiIntroMode;
  lastPlayedAt: number;
  playCount: number;
  autoSkipAfterMs?: number;
}

const SCIFI_INTRO_CACHE_KEY = 's100_scifi_intro_cache_v2';
const SCIFI_INTRO_VIDEO_SRC = '/scifi-intro-bg.mp4';

export function getSciFiIntroCache(): SciFiIntroCacheConfig {
  try {
    const raw = localStorage.getItem(SCIFI_INTRO_CACHE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        mode:
          parsed.mode === 'STANDARD_3S' || parsed.mode === 'TURBO_1S' || parsed.mode === 'SKIP_ALWAYS'
            ? parsed.mode
            : 'STANDARD_3S',
        lastPlayedAt: typeof parsed.lastPlayedAt === 'number' ? parsed.lastPlayedAt : 0,
        playCount: typeof parsed.playCount === 'number' ? parsed.playCount : 0,
        autoSkipAfterMs: parsed.autoSkipAfterMs,
      };
    }
  } catch {
    // Fallback to default
  }
  return { mode: 'STANDARD_3S', lastPlayedAt: 0, playCount: 0 };
}

export function saveSciFiIntroCache(
  partial: Partial<SciFiIntroCacheConfig>
): SciFiIntroCacheConfig {
  const prev = getSciFiIntroCache();
  const next: SciFiIntroCacheConfig = { ...prev, ...partial };
  try {
    localStorage.setItem(SCIFI_INTRO_CACHE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
  return next;
}

interface AutoLoginUserPreview {
  id?: string;
  name?: string;
  role?: Role | string;
  photoUrl?: string;
  phone?: string;
}

interface SciFiIntroScreenProps {
  onComplete: () => void;
  appName?: string;
  isAutoLogin?: boolean;
  autoLoginUser?: AutoLoginUserPreview | null;
  appSettings?: AppSettings | null;
  rememberedUser?: User | null;
  forceMode?: SciFiIntroMode;
}

interface WarpParticle {
  x: number;
  y: number;
  z: number;
  pz: number;
  color: string;
  size: number;
}

interface AmbientMote {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  alpha: number;
  phase: number;
}

const MILESTONES = [
  { id: 'workspace', label: 'Workspace', threshold: 0 },
  { id: 'sync', label: 'Cloud Sync', threshold: 36 },
  { id: 'ready', label: 'Ready', threshold: 78 },
] as const;

export const SciFiIntroScreen: React.FC<SciFiIntroScreenProps> = ({
  onComplete,
  appName: appNameProp,
  autoLoginUser,
  appSettings,
  rememberedUser: rememberedUserProp,
  forceMode,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const completedRef = useRef(false);
  const phaseRef = useRef<0 | 1 | 2 | 3>(0);

  const rememberedUser = rememberedUserProp || autoLoginUser || null;

  const activeMode = useMemo<SciFiIntroMode>(() => {
    if (forceMode) return forceMode;
    return getSciFiIntroCache().mode;
  }, [forceMode]);

  const prefersReducedMotion = useMemo(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }, []);

  const totalDurationMs = activeMode === 'TURBO_1S' ? 1250 : 3400;

  const [progress, setProgress] = useState(0);
  const [phase, setPhase] = useState<0 | 1 | 2 | 3>(0);
  const [isExiting, setIsExiting] = useState(false);
  const [videoReady, setVideoReady] = useState(false);
  const [avatarFailed, setAvatarFailed] = useState(false);

  const appName = (appNameProp || appSettings?.app_name || 'Super 100 Library').trim();
  const titleWords = useMemo(() => appName.split(/\s+/).filter(Boolean), [appName]);
  const logoUrl = '/app-icon.png';

  const triggerExit = useCallback(() => {
    if (completedRef.current) return;
    completedRef.current = true;
    phaseRef.current = 3;
    setPhase(3);
    setProgress(100);
    setIsExiting(true);

    const prev = getSciFiIntroCache();
    saveSciFiIntroCache({
      lastPlayedAt: Date.now(),
      playCount: (prev.playCount || 0) + 1,
    });

    window.setTimeout(() => {
      onComplete();
    }, 380);
  }, [onComplete]);

  // Immediate skip if SKIP_ALWAYS and not manually replayed
  useEffect(() => {
    if (activeMode === 'SKIP_ALWAYS' && !forceMode) {
      if (!completedRef.current) {
        completedRef.current = true;
        onComplete();
      }
    }
  }, [activeMode, forceMode, onComplete]);

  // Ensure background sci-fi video starts cleanly on mobile & desktop
  useEffect(() => {
    if (prefersReducedMotion) return;
    const vid = videoRef.current;
    if (!vid) return;
    vid.muted = true;
    const playPromise = vid.play();
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise.catch(() => {
        // Autoplay policy fallback: crisp animated backdrop + volumetric canvas remain seamless
      });
    }
  }, [prefersReducedMotion]);

  // Keyboard skip (Escape / Enter / Space)
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        triggerExit();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [triggerExit]);

  // Smooth RAF timeline for progress & choreographed phases
  useEffect(() => {
    if (activeMode === 'SKIP_ALWAYS' && !forceMode) return;

    const startTime = performance.now();
    let rafId = 0;
    let lastReportedPct = -1;

    const tick = (now: number) => {
      if (completedRef.current) return;
      const elapsed = now - startTime;
      const ratio = Math.min(1, elapsed / totalDurationMs);
      const eased = 1 - Math.pow(1 - ratio, 2.35);
      const pct = Math.min(100, Math.round(eased * 100));

      if (pct === 100 || pct - lastReportedPct >= 2) {
        lastReportedPct = pct;
        setProgress(pct);
      }

      const nextPhase: 0 | 1 | 2 | 3 =
        ratio < 0.3 ? 0 : ratio < 0.72 ? 1 : ratio < 0.94 ? 2 : 3;

      if (phaseRef.current !== nextPhase) {
        phaseRef.current = nextPhase;
        setPhase(nextPhase);
      }

      if (ratio >= 1) {
        triggerExit();
        return;
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [activeMode, forceMode, totalDurationMs, triggerExit]);

  // Transparent Volumetric Sci-Fi Warp & Orbital Telemetry Overlay Canvas (layered cleanly over video)
  useEffect(() => {
    if (prefersReducedMotion) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    let width = window.innerWidth;
    let height = window.innerHeight;

    const setupSize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    setupSize();
    window.addEventListener('resize', setupSize);

    const palette = ['#38bdf8', '#22d3ee', '#bae6fd', '#fbbf24'];
    const starCount = width < 640 ? 48 : 85;
    const stars: WarpParticle[] = Array.from({ length: starCount }, () => {
      const z = Math.random() * 1100 + 100;
      return {
        x: (Math.random() - 0.5) * width * 2.1,
        y: (Math.random() - 0.5) * height * 2.1,
        z,
        pz: z,
        color: palette[Math.floor(Math.random() * palette.length)],
        size: 0.7 + Math.random() * 1.4,
      };
    });

    const moteCount = width < 640 ? 18 : 32;
    const motes: AmbientMote[] = Array.from({ length: moteCount }, () => ({
      x: Math.random() * width,
      y: Math.random() * height,
      vx: (Math.random() - 0.5) * 0.25,
      vy: -0.15 - Math.random() * 0.3,
      r: 1 + Math.random() * 1.6,
      alpha: 0.22 + Math.random() * 0.45,
      phase: Math.random() * Math.PI * 2,
    }));

    let orbitalAngle = 0;
    let t = 0;
    let rafId = 0;

    const render = () => {
      if (document.hidden) {
        rafId = requestAnimationFrame(render);
        return;
      }

      t += 0.016;
      const currentPhase = phaseRef.current;
      const warpSpeed =
        currentPhase === 3 ? 38 : currentPhase === 2 ? 16 : currentPhase === 1 ? 10 : 6.5;

      ctx.clearRect(0, 0, width, height);

      const cx = width * 0.5;
      const cy = height * 0.46;
      const minDim = Math.min(width, height);

      // 1. Subtle Starlight Warp Streaks
      ctx.save();
      for (let i = 0; i < stars.length; i++) {
        const s = stars[i];
        s.pz = s.z;
        s.z -= warpSpeed;

        if (s.z <= 14) {
          s.x = (Math.random() - 0.5) * width * 2.1;
          s.y = (Math.random() - 0.5) * height * 2.1;
          s.z = 1100;
          s.pz = 1100;
        }

        const k = 300 / s.z;
        const pk = 300 / s.pz;
        const sx = cx + s.x * k;
        const sy = cy + s.y * k;
        const px = cx + s.x * pk;
        const py = cy + s.y * pk;

        if (sx < -40 || sx > width + 40 || sy < -40 || sy > height + 40) continue;

        const depthFactor = 1 - s.z / 1100;
        ctx.strokeStyle = s.color;
        ctx.globalAlpha = Math.min(0.85, depthFactor * 0.9);
        ctx.lineWidth = Math.max(0.6, depthFactor * s.size * 1.35);
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(sx, sy);
        ctx.stroke();
      }
      ctx.restore();

      // 2. Floating Atmospheric Light Dust Motes
      ctx.save();
      for (let i = 0; i < motes.length; i++) {
        const m = motes[i];
        m.x += m.vx;
        m.y += m.vy;
        if (m.y < -10) {
          m.y = height + 10;
          m.x = Math.random() * width;
        }
        if (m.x < -10) m.x = width + 10;
        if (m.x > width + 10) m.x = -10;

        const twinkle = 0.55 + 0.45 * Math.sin(t * 2.2 + m.phase);
        ctx.fillStyle = '#bae6fd';
        ctx.globalAlpha = m.alpha * twinkle;
        ctx.beginPath();
        ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      // 3. Calibrated Background Orbital Arcs & Radar Horizon Sweep
      const baseRadius = Math.min(minDim * 0.36, 265);
      orbitalAngle += currentPhase === 3 ? 0.045 : 0.011;

      ctx.save();
      ctx.translate(cx, cy);

      // Subtle outer telemetry circle
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.14)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(0, 0, baseRadius * 1.18, 0, Math.PI * 2);
      ctx.stroke();

      // Rotating precision bracket arcs
      ctx.save();
      ctx.rotate(orbitalAngle * 0.65);
      ctx.strokeStyle = 'rgba(6, 182, 212, 0.32)';
      ctx.lineWidth = 1.5;
      for (let a = 0; a < 3; a++) {
        const start = (Math.PI * 2 * a) / 3;
        ctx.beginPath();
        ctx.arc(0, 0, baseRadius * 1.04, start, start + 0.52);
        ctx.stroke();
      }
      ctx.restore();

      // Soft radial radar sweep wedge
      const sweepGrad = ctx.createRadialGradient(0, 0, 12, 0, 0, baseRadius * 1.15);
      sweepGrad.addColorStop(0, 'rgba(6, 182, 212, 0.11)');
      sweepGrad.addColorStop(1, 'rgba(6, 182, 212, 0)');
      ctx.fillStyle = sweepGrad;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, baseRadius * 1.15, orbitalAngle, orbitalAngle + 0.48);
      ctx.closePath();
      ctx.fill();

      ctx.restore();

      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', setupSize);
    };
  }, [prefersReducedMotion]);

  if (activeMode === 'SKIP_ALWAYS' && !forceMode) {
    return null;
  }

  const stageCaption =
    phase === 0
      ? 'Initializing workspace'
      : phase === 1
      ? 'Syncing cloud records'
      : phase === 2
      ? rememberedUser?.name
        ? `Preparing portal for ${rememberedUser.name}`
        : 'Preparing your dashboard'
      : 'Entering workspace';

  const formattedRole = rememberedUser?.role
    ? String(rememberedUser.role).charAt(0).toUpperCase() +
      String(rememberedUser.role).slice(1).toLowerCase()
    : '';

  return (
    <AnimatePresence>
      <motion.div
        key="scifi-intro-overlay"
        initial={{ opacity: 1 }}
        animate={{
          opacity: isExiting ? 0 : 1,
          scale: isExiting ? 1.03 : 1,
        }}
        transition={{ duration: 0.38, ease: [0.16, 1, 0.3, 1] }}
        onClick={triggerExit}
        role="button"
        tabIndex={0}
        aria-label="Skip intro and enter workspace"
        className="fixed inset-0 z-[9999] bg-[#04070D] text-white overflow-hidden select-none cursor-pointer flex flex-col justify-between"
      >
        {/* LAYER 1: Instant High-Res Sci-Fi Backdrop + Real Looping Sci-Fi MP4 Video */}
        <div className="absolute inset-0 overflow-hidden pointer-events-none">
          {/* Instant frame-0 cinematic backdrop with gentle Ken Burns drift */}
          <motion.img
            src={scifiIntroPoster}
            alt=""
            aria-hidden="true"
            referrerPolicy="no-referrer"
            initial={prefersReducedMotion ? { scale: 1.02 } : { scale: 1.02 }}
            animate={
              prefersReducedMotion
                ? { scale: 1.02 }
                : { scale: isExiting ? 1.14 : 1.09 }
            }
            transition={{ duration: totalDurationMs / 1000 + 0.6, ease: 'easeOut' }}
            className="absolute inset-0 w-full h-full object-cover object-center opacity-85"
          />

          {/* True Sci-Fi Background Video (local faststart MP4, offline-safe, zero buffering) */}
          {!prefersReducedMotion && (
            <video
              ref={videoRef}
              src={SCIFI_INTRO_VIDEO_SRC}
              poster={scifiIntroPoster}
              autoPlay
              muted
              loop
              playsInline
              preload="auto"
              onCanPlay={() => setVideoReady(true)}
              aria-hidden="true"
              className={`absolute inset-0 w-full h-full object-cover object-center transition-opacity duration-500 ${
                videoReady ? 'opacity-90' : 'opacity-0'
              }`}
            />
          )}
        </div>

        {/* LAYER 2: Transparent Volumetric Starlight & Orbital Telemetry Canvas */}
        <canvas
          ref={canvasRef}
          aria-hidden="true"
          className="absolute inset-0 w-full h-full pointer-events-none mix-blend-screen opacity-85"
        />

        {/* LAYER 3: Measured Cinema Scrim & Anamorphic Light Sweep */}
        <div
          aria-hidden="true"
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              'radial-gradient(ellipse 75% 68% at 50% 47%, rgba(4, 7, 13, 0.42) 0%, rgba(4, 7, 13, 0.72) 64%, rgba(2, 5, 11, 0.94) 100%)',
          }}
        />
        {!prefersReducedMotion && (
          <div
            aria-hidden="true"
            className="absolute inset-0 pointer-events-none overflow-hidden opacity-35"
          >
            <div className="w-full h-28 bg-gradient-to-b from-transparent via-cyan-400/15 to-transparent scifi-scanline-beam" />
          </div>
        )}

        {/* TOP BAR: Clean Single-Row Letterbox Header */}
        <header className="relative z-20 flex items-center justify-between gap-4 px-5 sm:px-8 py-4 border-b border-white/10 bg-[#04070D]/55 backdrop-blur-md">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-300 tracking-wide whitespace-nowrap shrink-0">
            <span className="text-white font-semibold">{appName}</span>
            <span aria-hidden="true" className="text-slate-500">·</span>
            <span className="text-slate-400 hidden sm:inline">Smart Study Portal</span>
          </div>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              triggerExit();
            }}
            className="inline-flex items-center justify-center gap-2 min-h-[40px] px-4 py-2 rounded-lg bg-white/10 hover:bg-white/20 border border-white/20 text-white text-xs font-semibold tracking-wide transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span>Skip</span>
            <FastForward className="w-3.5 h-3.5 text-cyan-300" />
          </button>
        </header>

        {/* CENTER FOCAL STAGE: Precision Orbital Aperture + Kinetic Brand Reveal */}
        <main className="relative z-20 flex-1 flex flex-col items-center justify-center px-5 sm:px-8 text-center max-w-2xl mx-auto w-full">
          {/* Precision Gyroscope Emblem */}
          <motion.div
            initial={prefersReducedMotion ? { opacity: 1 } : { scale: 0.78, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
            className="relative w-32 h-32 sm:w-40 sm:h-40 flex items-center justify-center mb-7"
          >
            {/* Outer Precision Rotating Orbital SVG */}
            <svg
              viewBox="0 0 180 180"
              className="absolute inset-0 w-full h-full scifi-orbital-cw"
              aria-hidden="true"
            >
              <circle
                cx="90"
                cy="90"
                r="85"
                fill="none"
                stroke="rgba(148, 163, 184, 0.24)"
                strokeWidth="1"
                strokeDasharray="12 10 3 10"
              />
              <path
                d="M 90 5 A 85 85 0 0 1 156 36"
                fill="none"
                stroke="#06B6D4"
                strokeWidth="2.4"
                strokeLinecap="round"
              />
              <path
                d="M 90 175 A 85 85 0 0 1 24 144"
                fill="none"
                stroke="#F59E0B"
                strokeWidth="2.2"
                strokeLinecap="round"
              />
            </svg>

            {/* Inner Counter-Rotating Calibrated Ring */}
            <svg
              viewBox="0 0 180 180"
              className="absolute inset-2.5 w-[calc(100%-20px)] h-[calc(100%-20px)] scifi-orbital-ccw"
              aria-hidden="true"
            >
              <circle
                cx="90"
                cy="90"
                r="76"
                fill="none"
                stroke="rgba(56, 189, 248, 0.34)"
                strokeWidth="1.2"
                strokeDasharray="4 9"
              />
              <circle cx="90" cy="14" r="2.8" fill="#38BDF8" />
              <circle cx="90" cy="166" r="2.8" fill="#F59E0B" />
            </svg>

            {/* Emblem Core Housing */}
            <motion.div
              initial={prefersReducedMotion ? { opacity: 1 } : { scale: 0.88, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ duration: 0.6, delay: 0.12, ease: [0.16, 1, 0.3, 1] }}
              className="relative w-20 h-20 sm:w-24 sm:h-24 rounded-2xl bg-[#070B14] border border-cyan-400/40 shadow-[0_12px_36px_rgba(6,182,212,0.22)] flex items-center justify-center overflow-hidden"
            >
              <img
                src={logoUrl}
                alt={appName}
                referrerPolicy="no-referrer"
                onError={(e) => {
                  (e.currentTarget as HTMLImageElement).src = '/app-icon.png';
                }}
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-tr from-cyan-500/15 via-transparent to-white/10 pointer-events-none" />
              {!prefersReducedMotion && (
                <div className="absolute inset-y-0 w-10 bg-gradient-to-r from-transparent via-white/35 to-transparent scifi-shimmer-sweep pointer-events-none" />
              )}
            </motion.div>
          </motion.div>

          {/* Staggered Kinetic Brand Wordmark */}
          <div className="space-y-3 mb-7 max-w-xl">
            <h1 className="font-display text-3xl sm:text-5xl md:text-[54px] font-bold tracking-tight leading-[1.08] text-balance text-white flex flex-wrap items-center justify-center gap-x-3 gap-y-1">
              {titleWords.map((word, idx) => (
                <motion.span
                  key={`${word}-${idx}`}
                  initial={prefersReducedMotion ? { opacity: 1 } : { y: 20, opacity: 0 }}
                  animate={{ y: 0, opacity: 1 }}
                  transition={{
                    duration: 0.55,
                    delay: 0.14 + idx * 0.08,
                    ease: [0.16, 1, 0.3, 1],
                  }}
                  className={
                    idx === titleWords.length - 1
                      ? 'bg-gradient-to-r from-cyan-200 via-sky-200 to-amber-200 bg-clip-text text-transparent'
                      : 'text-white'
                  }
                >
                  {word}
                </motion.span>
              ))}
            </h1>

            {/* Subtle Expanding Horizon Hairline */}
            <motion.div
              initial={prefersReducedMotion ? { scaleX: 1, opacity: 0.6 } : { scaleX: 0, opacity: 0 }}
              animate={{ scaleX: 1, opacity: 0.7 }}
              transition={{ duration: 0.65, delay: 0.28, ease: [0.16, 1, 0.3, 1] }}
              className="mx-auto h-px w-44 sm:w-56 bg-gradient-to-r from-transparent via-cyan-400/80 to-transparent origin-center"
            />

            {/* Animated Stage Caption */}
            <div className="h-6 flex items-center justify-center">
              <AnimatePresence mode="wait">
                <motion.p
                  key={stageCaption}
                  initial={prefersReducedMotion ? { opacity: 1 } : { y: 6, opacity: 0 }}
                  animate={{ y: 0, opacity: 1 }}
                  exit={prefersReducedMotion ? { opacity: 0 } : { y: -6, opacity: 0 }}
                  transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
                  className="text-sm sm:text-[15px] text-slate-200/90 font-medium tracking-wide"
                >
                  {stageCaption}
                </motion.p>
              </AnimatePresence>
            </div>
          </div>

          {/* Remembered User Welcome Strip (Single-Elevation, Zero Pills) */}
          {rememberedUser && (
            <motion.div
              initial={prefersReducedMotion ? { opacity: 1 } : { y: 14, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              transition={{ duration: 0.48, delay: 0.32, ease: [0.16, 1, 0.3, 1] }}
              className="mb-7 w-full max-w-sm rounded-2xl bg-[#070B14]/80 border border-white/15 backdrop-blur-md px-4 py-3 flex items-center gap-3.5 text-left"
            >
              <div className="shrink-0">
                {rememberedUser.photoUrl && !avatarFailed ? (
                  <img
                    src={convertGoogleDriveUrlToDirect(rememberedUser.photoUrl)}
                    alt={rememberedUser.name || 'Member'}
                    referrerPolicy="no-referrer"
                    onError={() => setAvatarFailed(true)}
                    className="w-11 h-11 rounded-xl object-cover border border-cyan-400/40"
                  />
                ) : (
                  <div className="w-11 h-11 rounded-xl bg-cyan-500/20 border border-cyan-400/40 flex items-center justify-center font-display font-bold text-cyan-200 text-lg">
                    {rememberedUser.name?.charAt(0)?.toUpperCase() || 'U'}
                  </div>
                )}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 text-xs text-slate-400">
                  <span>Welcome back</span>
                  {formattedRole && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="text-cyan-300 font-medium">{formattedRole}</span>
                    </>
                  )}
                </div>
                <p className="font-display text-base font-semibold text-white truncate">
                  {rememberedUser.name}
                </p>
              </div>
            </motion.div>
          )}

          {/* Calibrated Progress Rail & Unboxed Milestone Strip */}
          <motion.div
            initial={prefersReducedMotion ? { opacity: 1 } : { y: 12, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ duration: 0.45, delay: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className="w-full max-w-md space-y-3"
          >
            {/* Clean Unboxed Milestones */}
            <div className="flex items-center justify-center gap-3 sm:gap-4 text-xs">
              {MILESTONES.map((step, i) => {
                const isActive = progress >= step.threshold;
                const isDone = i < MILESTONES.length - 1 ? progress >= MILESTONES[i + 1].threshold : progress >= 98;
                return (
                  <React.Fragment key={step.id}>
                    <span
                      className={`inline-flex items-center gap-1.5 transition-colors duration-200 ${
                        isDone
                          ? 'text-cyan-300 font-semibold'
                          : isActive
                          ? 'text-white font-semibold'
                          : 'text-slate-500 font-medium'
                      }`}
                    >
                      {isDone && <Check className="w-3.5 h-3.5 text-cyan-300 shrink-0" />}
                      <span>{step.label}</span>
                    </span>
                    {i < MILESTONES.length - 1 && (
                      <span aria-hidden="true" className="text-slate-600">·</span>
                    )}
                  </React.Fragment>
                );
              })}
            </div>

            {/* Precision Progress Bar + Tabular Percentage */}
            <div className="flex items-center gap-3.5">
              <div className="relative h-1.5 flex-1 rounded-full bg-white/10 overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-cyan-500 via-sky-300 to-amber-300 transition-[width] duration-75 relative"
                  style={{ width: `${progress}%` }}
                >
                  <div className="absolute right-0 top-1/2 -translate-y-1/2 w-2 h-2 rounded-full bg-white shadow-[0_0_10px_#ffffff,0_0_16px_#22d3ee]" />
                </div>
              </div>
              <span className="font-mono text-xs font-semibold text-cyan-200 tabular-nums w-10 text-right shrink-0">
                {progress.toString().padStart(3, '0')}%
              </span>
            </div>
          </motion.div>
        </main>

        {/* BOTTOM LETTERBOX CUE */}
        <footer className="relative z-20 flex items-center justify-center px-5 py-3.5 border-t border-white/10 bg-[#04070D]/55 backdrop-blur-md">
          <p className="text-xs text-slate-300/85 tracking-wide">
            Tap anywhere or press <span className="font-mono font-semibold text-white">Space</span> to enter
          </p>
        </footer>
      </motion.div>
    </AnimatePresence>
  );
};

export default SciFiIntroScreen;
