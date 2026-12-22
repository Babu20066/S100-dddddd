import React from 'react';
import { AppTheme } from '../../UI';

interface SkeletonProps {
  className?: string;
  theme?: AppTheme;
  rounded?: 'sm' | 'md' | 'lg' | 'xl' | '2xl' | '3xl' | 'full';
  style?: React.CSSProperties;
}

export const getSkeletonShimmerClass = (theme: AppTheme = 'STANDARD') => {
  if (theme === 'ROYAL') return 'skeleton-shimmer-base skeleton-shimmer-royal border border-[#D4AF37]/20';
  if (theme === 'LUXURY') return 'skeleton-shimmer-base skeleton-shimmer-luxury border border-amber-500/20';
  if (theme === 'DARK') return 'skeleton-shimmer-base skeleton-shimmer-dark border border-zinc-800/80';
  return 'skeleton-shimmer-base skeleton-shimmer-light border border-slate-200/80';
};

export const getSkeletonContainerBg = (theme: AppTheme = 'STANDARD') => {
  if (theme === 'ROYAL') return 'bg-[#001033] border-[#D4AF37]/30 text-[#FFF9E6]';
  if (theme === 'LUXURY') return 'bg-[#15151c] border-amber-500/30 text-amber-100';
  if (theme === 'DARK') return 'bg-zinc-950 border-zinc-800 text-white';
  return 'bg-white border-slate-200 text-slate-900';
};

export const getSkeletonSubCardBg = (theme: AppTheme = 'STANDARD') => {
  if (theme === 'ROYAL') return 'bg-[#001845]/90 border-[#D4AF37]/25';
  if (theme === 'LUXURY') return 'bg-[#1e1e28]/90 border-amber-500/25';
  if (theme === 'DARK') return 'bg-zinc-900/90 border-zinc-800';
  return 'bg-slate-50 border-slate-200';
};

export const Skeleton: React.FC<SkeletonProps> = ({
  className = '',
  theme = 'STANDARD',
  rounded = 'xl',
  style
}) => {
  const roundedClass = 
    rounded === 'full' ? 'rounded-full' :
    rounded === '3xl' ? 'rounded-3xl' :
    rounded === '2xl' ? 'rounded-2xl' :
    rounded === 'lg' ? 'rounded-lg' :
    rounded === 'md' ? 'rounded-md' :
    rounded === 'sm' ? 'rounded-sm' :
    'rounded-xl';

  const shimmerClass = getSkeletonShimmerClass(theme);

  return (
    <div 
      className={`${shimmerClass} ${roundedClass} ${className}`} 
      style={style} 
    />
  );
};

/**
 * Dedicated Passport & Avatar Photo Skeleton Loader
 * Renders an ultra-smooth shimmering skeleton specifically for photo boxes
 * while images are being compressed, uploaded, or fetched from Google Drive/cloud.
 */
export const PhotoSkeletonLoader: React.FC<{
  theme?: AppTheme;
  className?: string;
  aspectRatio?: 'passport' | 'square' | 'circle';
  label?: string;
  subLabel?: string;
  showIcon?: boolean;
}> = ({
  theme = 'STANDARD',
  className = '',
  aspectRatio = 'passport',
  label = 'Loading Photo...',
  subLabel,
  showIcon = true
}) => {
  const isRoyal = theme === 'ROYAL';
  const isLuxury = theme === 'LUXURY';
  const isDark = theme === 'DARK' || isRoyal || isLuxury;

  const aspectClass = 
    aspectRatio === 'circle' ? 'rounded-full aspect-square' :
    aspectRatio === 'square' ? 'rounded-2xl aspect-square' :
    'rounded-xl aspect-[7/9] w-full h-full';

  return (
    <div className={`relative overflow-hidden flex flex-col items-center justify-center p-2 select-none ${aspectClass} ${className} ${
      isRoyal 
        ? 'bg-[#001438]/80 border border-[#D4AF37]/30 text-[#FFF9E6]' 
        : isLuxury 
          ? 'bg-[#181824] border border-amber-500/30 text-amber-100' 
          : isDark 
            ? 'bg-slate-900 border border-slate-700/60 text-slate-200' 
            : 'bg-slate-100 border border-slate-200 text-slate-700'
    }`}>
      {/* Background animated shimmer beam */}
      <div className="absolute inset-0 -translate-x-full animate-[shimmer_1.6s_infinite] bg-gradient-to-r from-transparent via-white/10 dark:via-white/5 to-transparent pointer-events-none" />

      {/* Silhouette Graphic with subtle pulse */}
      {showIcon && (
        <div className="relative flex flex-col items-center justify-center space-y-1.5 animate-pulse">
          <div className={`w-8 h-8 sm:w-10 sm:h-10 rounded-full flex items-center justify-center ${
            isRoyal ? 'bg-[#D4AF37]/20 text-[#D4AF37]' :
            isLuxury ? 'bg-amber-500/20 text-amber-400' :
            isDark ? 'bg-slate-800 text-slate-400' :
            'bg-white text-slate-400 shadow-xs'
          }`}>
            <svg className="w-4 h-4 sm:w-5 sm:h-5 opacity-70" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2" />
              <circle cx="12" cy="7" r="4" />
            </svg>
          </div>
          {label && (
            <span className={`text-[8px] font-black uppercase tracking-wider text-center block ${
              isRoyal ? 'text-[#D4AF37]/90' : isLuxury ? 'text-amber-400/90' : isDark ? 'text-slate-400' : 'text-slate-500'
            }`}>
              {label}
            </span>
          )}
          {subLabel && (
            <span className="text-[7px] font-medium opacity-60 text-center block">
              {subLabel}
            </span>
          )}
        </div>
      )}
    </div>
  );
};

/**
 * YouTube-style Expiry Sentinel Loading Body
 */
export const ExpirySentinelSkeleton: React.FC<{ theme?: AppTheme }> = ({ theme = 'STANDARD' }) => {
  const containerBg = getSkeletonContainerBg(theme);
  const subCardBg = getSkeletonSubCardBg(theme);

  return (
    <div className="space-y-4 sm:space-y-6 animate-in fade-in duration-300 w-full">
      {/* Top Header Row Skeleton */}
      <div className={`p-4 sm:p-5 rounded-3xl border shadow-sm ${containerBg} flex flex-wrap items-center justify-between gap-3`}>
        <div className="flex items-center gap-3">
          <Skeleton theme={theme} className="w-10 h-10 sm:w-12 sm:h-12" rounded="2xl" />
          <div className="space-y-1.5">
            <Skeleton theme={theme} className="w-36 sm:w-52 h-5" rounded="md" />
            <Skeleton theme={theme} className="w-24 sm:w-32 h-3.5" rounded="md" />
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Skeleton theme={theme} className="w-24 h-8" rounded="xl" />
          <Skeleton theme={theme} className="w-28 h-8" rounded="xl" />
          <Skeleton theme={theme} className="w-9 h-9" rounded="xl" />
        </div>
      </div>

      {/* KPI Metric Summary Counters (YouTube grid cards) */}
      <div className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className={`p-4 sm:p-5 rounded-2xl border shadow-xs ${subCardBg} space-y-3`}>
            <div className="flex items-center justify-between">
              <Skeleton theme={theme} className="w-20 sm:w-28 h-3.5" rounded="md" />
              <Skeleton theme={theme} className="w-6 h-6" rounded="lg" />
            </div>
            <Skeleton theme={theme} className="w-16 sm:w-24 h-7" rounded="lg" />
            <Skeleton theme={theme} className="w-28 sm:w-36 h-2.5" rounded="sm" />
          </div>
        ))}
      </div>

      {/* Filter Tabs & Search Bar Skeleton */}
      <div className={`p-3.5 sm:p-4 rounded-2xl border ${containerBg} space-y-3`}>
        {/* Stream Toggle Tabs */}
        <div className="flex items-center gap-2">
          <Skeleton theme={theme} className="w-32 sm:w-40 h-9" rounded="xl" />
          <Skeleton theme={theme} className="w-32 sm:w-40 h-9" rounded="xl" />
        </div>

        {/* Search & Select dropdowns */}
        <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-4 gap-2">
          <Skeleton theme={theme} className="h-10 sm:col-span-2" rounded="xl" />
          <Skeleton theme={theme} className="h-10" rounded="xl" />
          <Skeleton theme={theme} className="h-10" rounded="xl" />
        </div>

        {/* Time Chips */}
        <div className="flex flex-wrap items-center gap-1.5 pt-1">
          {[1, 2, 3, 4, 5].map((idx) => (
            <Skeleton key={idx} theme={theme} className="w-16 sm:w-20 h-7" rounded="lg" />
          ))}
        </div>
      </div>

      {/* Expiry Cards / Body List Skeleton (YouTube Card Style) */}
      <div className="space-y-3">
        {[1, 2, 3, 4, 5, 6].map((item) => (
          <div 
            key={item} 
            className={`p-4 sm:p-5 rounded-2xl border shadow-xs ${containerBg} flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 transition-all`}
          >
            {/* Left Member Identity Info */}
            <div className="flex items-center gap-3.5 w-full sm:w-auto">
              <Skeleton theme={theme} className="w-12 h-12 shrink-0" rounded="2xl" />
              <div className="space-y-2 flex-1 sm:flex-initial">
                <div className="flex items-center gap-2">
                  <Skeleton theme={theme} className="w-32 sm:w-48 h-4.5" rounded="md" />
                  <Skeleton theme={theme} className="w-14 h-4" rounded="full" />
                </div>
                <div className="flex items-center gap-2.5">
                  <Skeleton theme={theme} className="w-24 h-3.5" rounded="md" />
                  <Skeleton theme={theme} className="w-20 h-3.5" rounded="md" />
                </div>
              </div>
            </div>

            {/* Middle Expiry & Validity Info */}
            <div className="flex items-center gap-4 w-full sm:w-auto justify-between sm:justify-start">
              <div className="space-y-1 text-left">
                <Skeleton theme={theme} className="w-16 h-3" rounded="sm" />
                <Skeleton theme={theme} className="w-24 h-4" rounded="md" />
              </div>
              <div className="space-y-1 text-left">
                <Skeleton theme={theme} className="w-14 h-3" rounded="sm" />
                <Skeleton theme={theme} className="w-20 h-4" rounded="md" />
              </div>
            </div>

            {/* Right Action Buttons */}
            <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
              <Skeleton theme={theme} className="w-9 h-9" rounded="xl" />
              <Skeleton theme={theme} className="w-9 h-9" rounded="xl" />
              <Skeleton theme={theme} className="w-24 sm:w-28 h-9" rounded="xl" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

/**
 * YouTube-style Seat Registry Ledger Skeleton
 */
export const RegistryLedgerSkeleton: React.FC<{ theme?: AppTheme }> = ({ theme = 'STANDARD' }) => {
  const containerBg = getSkeletonContainerBg(theme);
  const subCardBg = getSkeletonSubCardBg(theme);

  return (
    <div className="space-y-4 sm:space-y-6 animate-in fade-in duration-300 w-full">
      {/* Registry Top Header */}
      <div className={`p-4 sm:p-5 rounded-3xl border shadow-sm ${containerBg} flex flex-wrap items-center justify-between gap-3`}>
        <div className="flex items-center gap-3">
          <Skeleton theme={theme} className="w-10 h-10 sm:w-12 sm:h-12" rounded="2xl" />
          <div className="space-y-1.5">
            <Skeleton theme={theme} className="w-44 sm:w-60 h-5" rounded="md" />
            <Skeleton theme={theme} className="w-28 sm:w-36 h-3.5" rounded="md" />
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Skeleton theme={theme} className="w-28 h-8" rounded="xl" />
          <Skeleton theme={theme} className="w-28 h-8" rounded="xl" />
        </div>
      </div>

      {/* Stream Tabs Bar */}
      <div className={`p-3 rounded-2xl border ${subCardBg} flex items-center gap-2 overflow-x-auto`}>
        {[1, 2, 3, 4, 5, 6].map((i) => (
          <Skeleton key={i} theme={theme} className="w-24 sm:w-32 h-8 shrink-0" rounded="xl" />
        ))}
      </div>

      {/* Search & Cabin Controls */}
      <div className={`p-3.5 rounded-2xl border ${containerBg} grid grid-cols-1 sm:grid-cols-4 gap-2.5`}>
        <Skeleton theme={theme} className="h-10 sm:col-span-2" rounded="xl" />
        <Skeleton theme={theme} className="h-10" rounded="xl" />
        <Skeleton theme={theme} className="h-10" rounded="xl" />
      </div>

      {/* Ledger Table Rows Skeleton */}
      <div className={`rounded-2xl border overflow-hidden shadow-xs ${containerBg}`}>
        {/* Table Header Bar */}
        <div className={`p-3.5 border-b grid grid-cols-12 gap-2 ${subCardBg}`}>
          <Skeleton theme={theme} className="col-span-2 h-4" rounded="md" />
          <Skeleton theme={theme} className="col-span-3 h-4" rounded="md" />
          <Skeleton theme={theme} className="col-span-2 h-4" rounded="md" />
          <Skeleton theme={theme} className="col-span-2 h-4" rounded="md" />
          <Skeleton theme={theme} className="col-span-3 h-4" rounded="md" />
        </div>

        {/* Table Rows */}
        <div className="divide-y divide-gray-100/10">
          {[1, 2, 3, 4, 5, 6, 7, 8].map((row) => (
            <div key={row} className="p-3.5 grid grid-cols-12 gap-2 items-center">
              <div className="col-span-2 flex items-center gap-2">
                <Skeleton theme={theme} className="w-8 h-8" rounded="xl" />
                <Skeleton theme={theme} className="w-12 h-4" rounded="md" />
              </div>
              <div className="col-span-3 space-y-1">
                <Skeleton theme={theme} className="w-28 sm:w-36 h-4" rounded="md" />
                <Skeleton theme={theme} className="w-20 h-3" rounded="sm" />
              </div>
              <div className="col-span-2">
                <Skeleton theme={theme} className="w-20 h-5" rounded="full" />
              </div>
              <div className="col-span-2 space-y-1">
                <Skeleton theme={theme} className="w-20 h-3.5" rounded="md" />
                <Skeleton theme={theme} className="w-14 h-2.5" rounded="sm" />
              </div>
              <div className="col-span-3 flex items-center justify-end gap-1.5">
                <Skeleton theme={theme} className="w-7 h-7" rounded="lg" />
                <Skeleton theme={theme} className="w-7 h-7" rounded="lg" />
                <Skeleton theme={theme} className="w-16 h-7" rounded="lg" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

/**
 * YouTube-style General Dashboard / Overview Skeleton
 */
export const DashboardOverviewSkeleton: React.FC<{ theme?: AppTheme }> = ({ theme = 'STANDARD' }) => {
  const containerBg = getSkeletonContainerBg(theme);
  const subCardBg = getSkeletonSubCardBg(theme);

  return (
    <div className="space-y-4 sm:space-y-6 animate-in fade-in duration-300 w-full">
      {/* Hero Welcome Card Skeleton */}
      <div className={`p-5 sm:p-7 rounded-3xl border shadow-sm ${containerBg} flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4`}>
        <div className="space-y-2">
          <Skeleton theme={theme} className="w-48 sm:w-72 h-6" rounded="lg" />
          <Skeleton theme={theme} className="w-36 sm:w-48 h-4" rounded="md" />
        </div>
        <div className="flex items-center gap-2">
          <Skeleton theme={theme} className="w-28 h-9" rounded="xl" />
          <Skeleton theme={theme} className="w-28 h-9" rounded="xl" />
        </div>
      </div>

      {/* 4 Stat Counter Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className={`p-4 sm:p-5 rounded-2xl border shadow-xs ${subCardBg} space-y-2.5`}>
            <div className="flex items-center justify-between">
              <Skeleton theme={theme} className="w-20 h-3.5" rounded="md" />
              <Skeleton theme={theme} className="w-7 h-7" rounded="lg" />
            </div>
            <Skeleton theme={theme} className="w-16 sm:w-20 h-7" rounded="lg" />
            <Skeleton theme={theme} className="w-24 h-3" rounded="sm" />
          </div>
        ))}
      </div>

      {/* Grid Content Blocks (Cards / Charts) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 sm:gap-6">
        <div className={`lg:col-span-2 p-5 rounded-3xl border shadow-sm ${containerBg} space-y-4`}>
          <div className="flex items-center justify-between">
            <Skeleton theme={theme} className="w-36 h-5" rounded="md" />
            <Skeleton theme={theme} className="w-20 h-7" rounded="lg" />
          </div>
          <Skeleton theme={theme} className="w-full h-56 sm:h-72" rounded="2xl" />
        </div>
        <div className={`p-5 rounded-3xl border shadow-sm ${containerBg} space-y-4`}>
          <Skeleton theme={theme} className="w-32 h-5" rounded="md" />
          <div className="space-y-3">
            {[1, 2, 3, 4, 5].map((j) => (
              <div key={j} className="flex items-center gap-3">
                <Skeleton theme={theme} className="w-9 h-9 shrink-0" rounded="xl" />
                <div className="space-y-1.5 flex-1">
                  <Skeleton theme={theme} className="w-full h-3.5" rounded="md" />
                  <Skeleton theme={theme} className="w-2/3 h-2.5" rounded="sm" />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

/**
 * YouTube-style Member Cards / Directory Grid Skeleton
 */
export const MemberDirectorySkeleton: React.FC<{ theme?: AppTheme }> = ({ theme = 'STANDARD' }) => {
  const containerBg = getSkeletonContainerBg(theme);
  const subCardBg = getSkeletonSubCardBg(theme);

  return (
    <div className="space-y-4 sm:space-y-6 animate-in fade-in duration-300 w-full">
      {/* Header Bar */}
      <div className={`p-4 sm:p-5 rounded-3xl border shadow-sm ${containerBg} flex flex-wrap items-center justify-between gap-3`}>
        <div className="flex items-center gap-3">
          <Skeleton theme={theme} className="w-10 h-10" rounded="xl" />
          <div className="space-y-1.5">
            <Skeleton theme={theme} className="w-40 sm:w-56 h-5" rounded="md" />
            <Skeleton theme={theme} className="w-24 sm:w-32 h-3.5" rounded="md" />
          </div>
        </div>
        <Skeleton theme={theme} className="w-32 h-9" rounded="xl" />
      </div>

      {/* Search & Filters */}
      <div className={`p-3.5 rounded-2xl border ${subCardBg} grid grid-cols-1 sm:grid-cols-3 gap-2.5`}>
        <Skeleton theme={theme} className="h-10 sm:col-span-2" rounded="xl" />
        <Skeleton theme={theme} className="h-10" rounded="xl" />
      </div>

      {/* Member Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
        {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((i) => (
          <div key={i} className={`p-4 rounded-2xl border shadow-xs ${containerBg} space-y-3.5`}>
            <div className="flex items-center gap-3">
              <Skeleton theme={theme} className="w-12 h-12 shrink-0" rounded="2xl" />
              <div className="space-y-1.5 flex-1">
                <Skeleton theme={theme} className="w-28 sm:w-36 h-4" rounded="md" />
                <Skeleton theme={theme} className="w-20 h-3" rounded="sm" />
              </div>
              <Skeleton theme={theme} className="w-12 h-5" rounded="full" />
            </div>
            <div className="grid grid-cols-2 gap-2 pt-1 border-t border-gray-100/10">
              <Skeleton theme={theme} className="h-4" rounded="sm" />
              <Skeleton theme={theme} className="h-4" rounded="sm" />
            </div>
            <div className="flex items-center justify-between gap-2 pt-1">
              <Skeleton theme={theme} className="w-24 h-7" rounded="lg" />
              <Skeleton theme={theme} className="w-16 h-7" rounded="lg" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

/**
 * YouTube-style Seat Grid Skeleton for Seat Availability
 */
export const SeatGridSkeleton: React.FC<{ theme?: AppTheme }> = ({ theme = 'STANDARD' }) => {
  const containerBg = getSkeletonContainerBg(theme);
  const subCardBg = getSkeletonSubCardBg(theme);

  return (
    <div className="space-y-4 sm:space-y-6 animate-in fade-in duration-300 w-full">
      {/* Header Bar */}
      <div className={`p-4 rounded-3xl border ${containerBg} flex flex-wrap justify-between items-center gap-3`}>
        <div className="space-y-1.5">
          <Skeleton theme={theme} className="w-48 h-5" rounded="md" />
          <Skeleton theme={theme} className="w-32 h-3.5" rounded="md" />
        </div>
        <div className="flex items-center gap-2">
          <Skeleton theme={theme} className="w-24 h-8" rounded="xl" />
          <Skeleton theme={theme} className="w-24 h-8" rounded="xl" />
        </div>
      </div>

      {/* Cabin Selector Tabs */}
      <div className={`p-2.5 rounded-2xl border ${subCardBg} flex gap-2 overflow-x-auto`}>
        {[1, 2, 3, 4, 5].map((c) => (
          <Skeleton key={c} theme={theme} className="w-24 h-8 shrink-0" rounded="xl" />
        ))}
      </div>

      {/* Grid of Seats */}
      <div className="grid grid-cols-3 xs:grid-cols-4 sm:grid-cols-6 md:grid-cols-8 lg:grid-cols-10 gap-2 sm:gap-3">
        {Array.from({ length: 40 }).map((_, idx) => (
          <div key={idx} className={`p-2.5 sm:p-3 rounded-2xl border ${containerBg} flex flex-col items-center justify-between gap-2 aspect-square`}>
            <Skeleton theme={theme} className="w-8 h-4" rounded="md" />
            <Skeleton theme={theme} className="w-6 h-6" rounded="full" />
            <Skeleton theme={theme} className="w-10 h-3" rounded="sm" />
          </div>
        ))}
      </div>
    </div>
  );
};

/**
 * YouTube-style Financial Ledger / Receipt Book Skeleton
 */
export const FinancialLedgerSkeleton: React.FC<{ theme?: AppTheme }> = ({ theme = 'STANDARD' }) => {
  const containerBg = getSkeletonContainerBg(theme);
  const subCardBg = getSkeletonSubCardBg(theme);

  return (
    <div className="space-y-4 sm:space-y-6 animate-in fade-in duration-300 w-full">
      {/* Header Banner */}
      <div className={`p-4 sm:p-6 rounded-3xl border shadow-sm ${containerBg} flex flex-wrap items-center justify-between gap-4`}>
        <div className="flex items-center gap-3.5">
          <Skeleton theme={theme} className="w-12 h-12" rounded="2xl" />
          <div className="space-y-2">
            <Skeleton theme={theme} className="w-48 sm:w-64 h-6" rounded="md" />
            <Skeleton theme={theme} className="w-32 sm:w-40 h-3.5" rounded="md" />
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Skeleton theme={theme} className="w-28 h-9" rounded="xl" />
          <Skeleton theme={theme} className="w-32 h-9" rounded="xl" />
        </div>
      </div>

      {/* Financial Summary KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className={`p-4 sm:p-5 rounded-2xl border shadow-xs ${subCardBg} space-y-3`}>
            <div className="flex items-center justify-between">
              <Skeleton theme={theme} className="w-20 sm:w-28 h-3.5" rounded="md" />
              <Skeleton theme={theme} className="w-7 h-7" rounded="lg" />
            </div>
            <Skeleton theme={theme} className="w-24 sm:w-32 h-8" rounded="lg" />
            <Skeleton theme={theme} className="w-32 sm:w-40 h-2.5" rounded="sm" />
          </div>
        ))}
      </div>

      {/* Search and Filter Toolbar */}
      <div className={`p-4 rounded-2xl border ${containerBg} grid grid-cols-1 sm:grid-cols-4 gap-3`}>
        <Skeleton theme={theme} className="h-10 sm:col-span-2" rounded="xl" />
        <Skeleton theme={theme} className="h-10" rounded="xl" />
        <Skeleton theme={theme} className="h-10" rounded="xl" />
      </div>

      {/* Ledger Table Skeleton */}
      <div className={`rounded-3xl border overflow-hidden shadow-sm ${containerBg}`}>
        <div className={`p-4 border-b grid grid-cols-12 gap-3 ${subCardBg}`}>
          <Skeleton theme={theme} className="col-span-2 h-4" rounded="md" />
          <Skeleton theme={theme} className="col-span-3 h-4" rounded="md" />
          <Skeleton theme={theme} className="col-span-2 h-4" rounded="md" />
          <Skeleton theme={theme} className="col-span-2 h-4" rounded="md" />
          <Skeleton theme={theme} className="col-span-3 h-4" rounded="md" />
        </div>
        <div className="divide-y divide-gray-100/10">
          {[1, 2, 3, 4, 5, 6, 7, 8].map((row) => (
            <div key={row} className="p-4 grid grid-cols-12 gap-3 items-center">
              <div className="col-span-2 flex items-center gap-2.5">
                <Skeleton theme={theme} className="w-9 h-9" rounded="xl" />
                <Skeleton theme={theme} className="w-16 h-4" rounded="md" />
              </div>
              <div className="col-span-3 space-y-1.5">
                <Skeleton theme={theme} className="w-32 sm:w-44 h-4.5" rounded="md" />
                <Skeleton theme={theme} className="w-24 h-3" rounded="sm" />
              </div>
              <div className="col-span-2">
                <Skeleton theme={theme} className="w-24 h-6" rounded="full" />
              </div>
              <div className="col-span-2 space-y-1">
                <Skeleton theme={theme} className="w-20 h-4" rounded="md" />
                <Skeleton theme={theme} className="w-16 h-3" rounded="sm" />
              </div>
              <div className="col-span-3 flex items-center justify-end gap-2">
                <Skeleton theme={theme} className="w-8 h-8" rounded="lg" />
                <Skeleton theme={theme} className="w-8 h-8" rounded="lg" />
                <Skeleton theme={theme} className="w-20 h-8" rounded="lg" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

/**
 * Universal Search Suggestions Skeleton Loader
 * Displayed while suggestions are being fetched / computed or debounced across dashboards.
 */
export const SearchSuggestionsSkeleton: React.FC<{ theme?: AppTheme; count?: number }> = ({ 
  theme = 'STANDARD', 
  count = 3 
}) => {
  const containerBg = getSkeletonContainerBg(theme);
  const subCardBg = getSkeletonSubCardBg(theme);

  return (
    <div className={`p-2.5 sm:p-3 space-y-2 font-mono ${containerBg}`}>
      <div className="flex items-center justify-between px-1 border-b border-gray-100/10 pb-2">
        <div className="flex items-center gap-1.5">
          <div className="w-2 h-2 rounded-full bg-brand-500 animate-pulse" />
          <span className="text-[9px] font-black uppercase tracking-wider text-brand-500">Searching Registry...</span>
        </div>
        <Skeleton theme={theme} className="h-2 w-16" rounded="sm" />
      </div>
      <div className="space-y-1.5">
        {Array.from({ length: count }).map((_, idx) => (
          <div 
            key={idx} 
            className={`flex items-center gap-2.5 p-2 rounded-xl border ${subCardBg} animate-pulse`}
          >
            <Skeleton theme={theme} className="w-7 h-7 shrink-0" rounded="lg" />
            <div className="flex-1 min-w-0 space-y-1.5">
              <Skeleton theme={theme} className="h-3 w-3/5" rounded="sm" />
              <Skeleton theme={theme} className="h-2 w-2/5" rounded="sm" />
            </div>
            <Skeleton theme={theme} className="h-4 w-12 shrink-0" rounded="full" />
          </div>
        ))}
      </div>
    </div>
  );
};

/**
 * WhatsApp Dispatch Hub Skeleton Loader
 */
export const WhatsAppDispatchSkeleton: React.FC<{ theme?: AppTheme }> = ({ theme = 'STANDARD' }) => {
  const containerBg = getSkeletonContainerBg(theme);
  const subCardBg = getSkeletonSubCardBg(theme);

  return (
    <div className="space-y-4 sm:space-y-6 animate-in fade-in duration-300 w-full">
      {/* WhatsApp Dispatch Top Header */}
      <div className={`p-4 sm:p-6 rounded-3xl border shadow-sm ${containerBg} flex flex-wrap items-center justify-between gap-4`}>
        <div className="flex items-center gap-3.5">
          <Skeleton theme={theme} className="w-12 h-12" rounded="2xl" />
          <div className="space-y-2">
            <Skeleton theme={theme} className="w-56 sm:w-80 h-6" rounded="md" />
            <Skeleton theme={theme} className="w-36 sm:w-48 h-3.5" rounded="md" />
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Skeleton theme={theme} className="w-28 h-9" rounded="xl" />
          <Skeleton theme={theme} className="w-32 h-9" rounded="xl" />
        </div>
      </div>

      {/* 4 Dispatch KPI Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className={`p-4 sm:p-5 rounded-2xl border shadow-xs ${subCardBg} space-y-3`}>
            <div className="flex items-center justify-between">
              <Skeleton theme={theme} className="w-24 sm:w-32 h-3.5" rounded="md" />
              <Skeleton theme={theme} className="w-7 h-7" rounded="lg" />
            </div>
            <Skeleton theme={theme} className="w-16 sm:w-24 h-7" rounded="lg" />
            <Skeleton theme={theme} className="w-28 sm:w-36 h-2.5" rounded="sm" />
          </div>
        ))}
      </div>

      {/* Tabs Row */}
      <div className={`p-3 rounded-2xl border ${subCardBg} flex items-center gap-2 overflow-x-auto`}>
        {[1, 2, 3].map((t) => (
          <Skeleton key={t} theme={theme} className="w-36 sm:w-48 h-9 shrink-0" rounded="xl" />
        ))}
      </div>

      {/* Main Two-Column Layout (Composer + Live Preview) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6">
        {/* Left Composer Pane (7 cols) */}
        <div className={`lg:col-span-7 p-4 sm:p-6 rounded-3xl border shadow-sm ${containerBg} space-y-4`}>
          <div className="flex items-center justify-between">
            <Skeleton theme={theme} className="w-40 h-5" rounded="md" />
            <Skeleton theme={theme} className="w-24 h-7" rounded="lg" />
          </div>

          {/* Dynamic Tag Pills */}
          <div className="space-y-2">
            <Skeleton theme={theme} className="w-32 h-3.5" rounded="sm" />
            <div className="flex flex-wrap gap-1.5">
              {[1, 2, 3, 4, 5, 6, 7, 8].map((tag) => (
                <Skeleton key={tag} theme={theme} className="w-20 sm:w-24 h-6" rounded="lg" />
              ))}
            </div>
          </div>

          {/* Textarea skeleton */}
          <Skeleton theme={theme} className="w-full h-40" rounded="2xl" />

          {/* Suggestions template list */}
          <div className="space-y-2 pt-2">
            <Skeleton theme={theme} className="w-36 h-4" rounded="md" />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {[1, 2, 3, 4].map((tmpl) => (
                <Skeleton key={tmpl} theme={theme} className="h-12" rounded="xl" />
              ))}
            </div>
          </div>
        </div>

        {/* Right Live Phone Preview (5 cols) */}
        <div className={`lg:col-span-5 p-4 sm:p-6 rounded-3xl border shadow-sm ${containerBg} space-y-4 flex flex-col items-center`}>
          <Skeleton theme={theme} className="w-44 h-5" rounded="md" />
          {/* Smartphone mockup outline */}
          <div className={`w-full max-w-[320px] rounded-[32px] border-4 border-slate-700/30 p-3 space-y-3 ${subCardBg}`}>
            {/* Phone header */}
            <div className="flex items-center gap-2.5 pb-2 border-b border-gray-100/10">
              <Skeleton theme={theme} className="w-9 h-9" rounded="full" />
              <div className="space-y-1 flex-1">
                <Skeleton theme={theme} className="w-24 h-3.5" rounded="sm" />
                <Skeleton theme={theme} className="w-16 h-2.5" rounded="sm" />
              </div>
            </div>
            {/* Chat Bubble Incoming */}
            <div className="w-4/5 ml-auto p-3 rounded-2xl bg-emerald-500/15 border border-emerald-500/20 space-y-2">
              <Skeleton theme={theme} className="w-full h-3" rounded="sm" />
              <Skeleton theme={theme} className="w-4/5 h-3" rounded="sm" />
              <Skeleton theme={theme} className="w-1/2 h-2.5" rounded="sm" />
            </div>
            {/* Action buttons */}
            <div className="pt-8 space-y-2">
              <Skeleton theme={theme} className="w-full h-10" rounded="xl" />
              <Skeleton theme={theme} className="w-full h-10" rounded="xl" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

/**
 * Membership Desk / Registration Hub Skeleton Loader
 */
export const MembershipHubSkeleton: React.FC<{ theme?: AppTheme }> = ({ theme = 'STANDARD' }) => {
  const containerBg = getSkeletonContainerBg(theme);
  const subCardBg = getSkeletonSubCardBg(theme);

  return (
    <div className="space-y-4 sm:space-y-6 animate-in fade-in duration-300 w-full">
      {/* Header Banner */}
      <div className={`p-4 sm:p-6 rounded-3xl border shadow-sm ${containerBg} flex flex-wrap items-center justify-between gap-4`}>
        <div className="flex items-center gap-3.5">
          <Skeleton theme={theme} className="w-12 h-12" rounded="2xl" />
          <div className="space-y-2">
            <Skeleton theme={theme} className="w-52 sm:w-72 h-6" rounded="md" />
            <Skeleton theme={theme} className="w-36 sm:w-48 h-3.5" rounded="md" />
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Skeleton theme={theme} className="w-32 h-9" rounded="xl" />
          <Skeleton theme={theme} className="w-28 h-9" rounded="xl" />
        </div>
      </div>

      {/* 3 Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
        {[1, 2, 3].map((i) => (
          <div key={i} className={`p-4 sm:p-5 rounded-2xl border shadow-xs ${subCardBg} space-y-2.5`}>
            <Skeleton theme={theme} className="w-24 h-3.5" rounded="md" />
            <Skeleton theme={theme} className="w-16 h-7" rounded="lg" />
            <Skeleton theme={theme} className="w-32 h-2.5" rounded="sm" />
          </div>
        ))}
      </div>

      {/* Search and Tabs */}
      <div className={`p-4 rounded-2xl border ${containerBg} space-y-3`}>
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
          <Skeleton theme={theme} className="h-10 sm:col-span-3" rounded="xl" />
          <Skeleton theme={theme} className="h-10" rounded="xl" />
        </div>
        <div className="flex items-center gap-2 overflow-x-auto pt-1">
          {[1, 2, 3, 4].map((t) => (
            <Skeleton key={t} theme={theme} className="w-28 sm:w-36 h-8 shrink-0" rounded="xl" />
          ))}
        </div>
      </div>

      {/* Form Fields Grid */}
      <div className={`p-5 sm:p-6 rounded-3xl border shadow-sm ${containerBg} space-y-4`}>
        <Skeleton theme={theme} className="w-44 h-5" rounded="md" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((f) => (
            <div key={f} className="space-y-1.5">
              <Skeleton theme={theme} className="w-24 h-3.5" rounded="sm" />
              <Skeleton theme={theme} className="w-full h-10" rounded="xl" />
            </div>
          ))}
        </div>
        <div className="flex justify-end gap-3 pt-3">
          <Skeleton theme={theme} className="w-28 h-10" rounded="xl" />
          <Skeleton theme={theme} className="w-36 h-10" rounded="xl" />
        </div>
      </div>
    </div>
  );
};

/**
 * Governance & Control Matrix Skeleton Loader
 */
export const GovernanceMatrixSkeleton: React.FC<{ theme?: AppTheme }> = ({ theme = 'STANDARD' }) => {
  const containerBg = getSkeletonContainerBg(theme);
  const subCardBg = getSkeletonSubCardBg(theme);

  return (
    <div className="space-y-4 sm:space-y-6 animate-in fade-in duration-300 w-full">
      {/* Header Banner */}
      <div className={`p-4 sm:p-6 rounded-3xl border shadow-sm ${containerBg} flex flex-wrap items-center justify-between gap-4`}>
        <div className="flex items-center gap-3.5">
          <Skeleton theme={theme} className="w-12 h-12" rounded="2xl" />
          <div className="space-y-2">
            <Skeleton theme={theme} className="w-56 sm:w-80 h-6" rounded="md" />
            <Skeleton theme={theme} className="w-36 sm:w-48 h-3.5" rounded="md" />
          </div>
        </div>
        <Skeleton theme={theme} className="w-32 h-9" rounded="xl" />
      </div>

      {/* 3 Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
        {[1, 2, 3].map((i) => (
          <div key={i} className={`p-4 sm:p-5 rounded-2xl border shadow-xs ${subCardBg} space-y-2.5`}>
            <Skeleton theme={theme} className="w-24 h-3.5" rounded="md" />
            <Skeleton theme={theme} className="w-16 h-7" rounded="lg" />
            <Skeleton theme={theme} className="w-32 h-2.5" rounded="sm" />
          </div>
        ))}
      </div>

      {/* Matrix Controls Table */}
      <div className={`rounded-3xl border overflow-hidden shadow-sm ${containerBg}`}>
        <div className={`p-4 border-b grid grid-cols-12 gap-3 ${subCardBg}`}>
          <Skeleton theme={theme} className="col-span-6 h-4" rounded="md" />
          <Skeleton theme={theme} className="col-span-2 h-4" rounded="md" />
          <Skeleton theme={theme} className="col-span-2 h-4" rounded="md" />
          <Skeleton theme={theme} className="col-span-2 h-4" rounded="md" />
        </div>
        <div className="divide-y divide-gray-100/10">
          {[1, 2, 3, 4, 5, 6].map((row) => (
            <div key={row} className="p-4 grid grid-cols-12 gap-3 items-center">
              <div className="col-span-6 space-y-1">
                <Skeleton theme={theme} className="w-48 h-4" rounded="md" />
                <Skeleton theme={theme} className="w-64 h-3" rounded="sm" />
              </div>
              <div className="col-span-2">
                <Skeleton theme={theme} className="w-12 h-6" rounded="full" />
              </div>
              <div className="col-span-2">
                <Skeleton theme={theme} className="w-12 h-6" rounded="full" />
              </div>
              <div className="col-span-2">
                <Skeleton theme={theme} className="w-12 h-6" rounded="full" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

/**
 * Settings & System Config Skeleton Loader
 */
export const SettingsAndConfigSkeleton: React.FC<{ theme?: AppTheme }> = ({ theme = 'STANDARD' }) => {
  const containerBg = getSkeletonContainerBg(theme);
  const subCardBg = getSkeletonSubCardBg(theme);

  return (
    <div className="space-y-4 sm:space-y-6 animate-in fade-in duration-300 w-full">
      {/* Header Banner */}
      <div className={`p-4 sm:p-6 rounded-3xl border shadow-sm ${containerBg} flex flex-wrap items-center justify-between gap-4`}>
        <div className="flex items-center gap-3.5">
          <Skeleton theme={theme} className="w-12 h-12" rounded="2xl" />
          <div className="space-y-2">
            <Skeleton theme={theme} className="w-48 sm:w-64 h-6" rounded="md" />
            <Skeleton theme={theme} className="w-32 sm:w-44 h-3.5" rounded="md" />
          </div>
        </div>
        <Skeleton theme={theme} className="w-28 h-9" rounded="xl" />
      </div>

      {/* Tabs */}
      <div className={`p-3 rounded-2xl border ${subCardBg} flex items-center gap-2 overflow-x-auto`}>
        {[1, 2, 3, 4, 5].map((t) => (
          <Skeleton key={t} theme={theme} className="w-28 sm:w-36 h-8 shrink-0" rounded="xl" />
        ))}
      </div>

      {/* Settings Form Blocks */}
      <div className="space-y-4">
        {[1, 2, 3].map((card) => (
          <div key={card} className={`p-5 sm:p-6 rounded-3xl border shadow-sm ${containerBg} space-y-4`}>
            <div className="flex items-center justify-between">
              <div className="space-y-1">
                <Skeleton theme={theme} className="w-36 h-5" rounded="md" />
                <Skeleton theme={theme} className="w-56 h-3" rounded="sm" />
              </div>
              <Skeleton theme={theme} className="w-12 h-6" rounded="full" />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
              <Skeleton theme={theme} className="h-10" rounded="xl" />
              <Skeleton theme={theme} className="h-10" rounded="xl" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

/**
 * Messenger Chat Skeleton Loader
 */
export const MessengerSkeleton: React.FC<{ theme?: AppTheme }> = ({ theme = 'STANDARD' }) => {
  const containerBg = getSkeletonContainerBg(theme);
  const subCardBg = getSkeletonSubCardBg(theme);

  return (
    <div className="space-y-4 sm:space-y-6 animate-in fade-in duration-300 w-full">
      {/* Header Banner */}
      <div className={`p-4 rounded-3xl border shadow-sm ${containerBg} flex items-center justify-between gap-4`}>
        <div className="flex items-center gap-3">
          <Skeleton theme={theme} className="w-10 h-10" rounded="2xl" />
          <div className="space-y-1.5">
            <Skeleton theme={theme} className="w-44 h-5" rounded="md" />
            <Skeleton theme={theme} className="w-28 h-3.5" rounded="md" />
          </div>
        </div>
        <Skeleton theme={theme} className="w-24 h-8" rounded="xl" />
      </div>

      {/* Chat Panels */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 h-[600px]">
        {/* Left conversations list (4 cols) */}
        <div className={`lg:col-span-4 p-4 rounded-3xl border shadow-sm ${containerBg} space-y-3 flex flex-col`}>
          <Skeleton theme={theme} className="w-full h-10" rounded="xl" />
          <div className="space-y-2 flex-1 overflow-hidden">
            {[1, 2, 3, 4, 5].map((i) => (
              <div key={i} className={`p-3 rounded-2xl border ${subCardBg} flex items-center gap-3`}>
                <Skeleton theme={theme} className="w-10 h-10 shrink-0" rounded="full" />
                <div className="space-y-1.5 flex-1">
                  <Skeleton theme={theme} className="w-28 h-4" rounded="md" />
                  <Skeleton theme={theme} className="w-40 h-3" rounded="sm" />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Right chat message area (8 cols) */}
        <div className={`lg:col-span-8 p-4 rounded-3xl border shadow-sm ${containerBg} flex flex-col justify-between`}>
          {/* Chat active bar */}
          <div className={`p-3 rounded-2xl border ${subCardBg} flex items-center gap-3`}>
            <Skeleton theme={theme} className="w-9 h-9" rounded="full" />
            <div className="space-y-1">
              <Skeleton theme={theme} className="w-32 h-4" rounded="md" />
              <Skeleton theme={theme} className="w-20 h-2.5" rounded="sm" />
            </div>
          </div>

          {/* Messages stream */}
          <div className="space-y-3 py-6 px-2">
            <div className="w-2/3 p-3 rounded-2xl bg-gray-500/10 space-y-1.5">
              <Skeleton theme={theme} className="w-full h-3.5" rounded="sm" />
              <Skeleton theme={theme} className="w-3/4 h-3" rounded="sm" />
            </div>
            <div className="w-2/3 ml-auto p-3 rounded-2xl bg-brand-500/15 border border-brand-500/20 space-y-1.5">
              <Skeleton theme={theme} className="w-full h-3.5" rounded="sm" />
              <Skeleton theme={theme} className="w-1/2 h-3" rounded="sm" />
            </div>
            <div className="w-1/2 p-3 rounded-2xl bg-gray-500/10 space-y-1.5">
              <Skeleton theme={theme} className="w-full h-3.5" rounded="sm" />
            </div>
          </div>

          {/* Input Bar */}
          <div className="flex items-center gap-2 pt-3 border-t border-gray-100/10">
            <Skeleton theme={theme} className="flex-1 h-11" rounded="2xl" />
            <Skeleton theme={theme} className="w-11 h-11" rounded="2xl" />
          </div>
        </div>
      </div>
    </div>
  );
};

/**
 * Approval Requests & Maintenance Skeleton Loader
 */
export const ApprovalRequestsSkeleton: React.FC<{ theme?: AppTheme }> = ({ theme = 'STANDARD' }) => {
  const containerBg = getSkeletonContainerBg(theme);
  const subCardBg = getSkeletonSubCardBg(theme);

  return (
    <div className="space-y-4 sm:space-y-6 animate-in fade-in duration-300 w-full">
      {/* Header Banner */}
      <div className={`p-4 sm:p-6 rounded-3xl border shadow-sm ${containerBg} flex flex-wrap items-center justify-between gap-4`}>
        <div className="flex items-center gap-3.5">
          <Skeleton theme={theme} className="w-12 h-12" rounded="2xl" />
          <div className="space-y-2">
            <Skeleton theme={theme} className="w-56 sm:w-72 h-6" rounded="md" />
            <Skeleton theme={theme} className="w-36 sm:w-48 h-3.5" rounded="md" />
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Skeleton theme={theme} className="w-28 h-9" rounded="xl" />
          <Skeleton theme={theme} className="w-28 h-9" rounded="xl" />
        </div>
      </div>

      {/* 3 Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
        {[1, 2, 3].map((i) => (
          <div key={i} className={`p-4 sm:p-5 rounded-2xl border shadow-xs ${subCardBg} space-y-2.5`}>
            <Skeleton theme={theme} className="w-24 h-3.5" rounded="md" />
            <Skeleton theme={theme} className="w-16 h-7" rounded="lg" />
            <Skeleton theme={theme} className="w-32 h-2.5" rounded="sm" />
          </div>
        ))}
      </div>

      {/* Filter Tabs */}
      <div className={`p-3 rounded-2xl border ${subCardBg} flex items-center gap-2 overflow-x-auto`}>
        {[1, 2, 3, 4].map((t) => (
          <Skeleton key={t} theme={theme} className="w-28 sm:w-36 h-8 shrink-0" rounded="xl" />
        ))}
      </div>

      {/* Request Cards List */}
      <div className="space-y-3">
        {[1, 2, 3, 4, 5].map((card) => (
          <div key={card} className={`p-4 sm:p-5 rounded-2xl border shadow-xs ${containerBg} flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4`}>
            <div className="flex items-center gap-3.5 w-full sm:w-auto">
              <Skeleton theme={theme} className="w-11 h-11 shrink-0" rounded="2xl" />
              <div className="space-y-1.5 flex-1">
                <div className="flex items-center gap-2">
                  <Skeleton theme={theme} className="w-32 sm:w-44 h-4.5" rounded="md" />
                  <Skeleton theme={theme} className="w-16 h-4" rounded="full" />
                </div>
                <Skeleton theme={theme} className="w-48 sm:w-64 h-3" rounded="sm" />
              </div>
            </div>
            <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
              <Skeleton theme={theme} className="w-24 h-8" rounded="xl" />
              <Skeleton theme={theme} className="w-24 h-8" rounded="xl" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

/**
 * Universal Dashboard Skeleton Loader
 * Automatically detects the dashboard tab ID and renders the matching tailored skeleton.
 * Ensures instant 0ms visual responsiveness when opening ANY dashboard from the menu.
 */
export const UniversalDashboardSkeleton: React.FC<{ 
  tab?: string; 
  theme?: AppTheme;
}> = ({ tab = 'DASHBOARD', theme = 'STANDARD' }) => {
  switch (tab) {
    case 'DASHBOARD':
      return <DashboardOverviewSkeleton theme={theme} />;
    case 'WHATSAPP_DISPATCH':
      return <WhatsAppDispatchSkeleton theme={theme} />;
    case 'MEMBERSHIP_HUB':
    case 'MEMBERSHIP_EDIT':
      return <MembershipHubSkeleton theme={theme} />;
    case 'MEMBERS':
    case 'IDENTITY_VERIFICATION':
    case 'ALL_MEMBER_CARDS':
    case 'OMNI_SCAN':
      return <MemberDirectorySkeleton theme={theme} />;
    case 'EXPIRY':
      return <ExpirySentinelSkeleton theme={theme} />;
    case 'FINANCE':
    case 'RECEIPTS':
    case 'RECEIPT_DOWNLOAD':
      return <FinancialLedgerSkeleton theme={theme} />;
    case 'ALLOCATION':
    case 'AVAILABILITY':
    case 'STUDENT_SEAT_PORTAL':
    case 'LAYOUT':
    case 'SEATS_ID':
      return <SeatGridSkeleton theme={theme} />;
    case 'STUDENT_REQUESTS':
    case 'APPROVALS':
      return <ApprovalRequestsSkeleton theme={theme} />;
    case 'SEAT_HISTORY':
    case 'SYSTEM_AUDIT':
    case 'SEAT_AUDIT':
      return <RegistryLedgerSkeleton theme={theme} />;
    case 'GOVERNANCE_MATRIX':
    case 'GOVERNANCE':
    case 'CONTROL_APP':
    case 'ADMIN_OPERATIONS':
      return <GovernanceMatrixSkeleton theme={theme} />;
    case 'MESSENGER':
      return <MessengerSkeleton theme={theme} />;
    case 'SETTINGS':
    case 'MY_PROFILE':
    case 'CUSTOMIZATION_HUB':
    case 'BACKUP_SYNC_HUB':
    case 'FLEXIBLE_BOOKING':
    case 'MEMBERSHIP_EXTENSION':
    case 'PERSONAL_ID':
    default:
      return <SettingsAndConfigSkeleton theme={theme} />;
  }
};

