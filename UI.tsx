
import React from 'react';
import { CheckCircle, XCircle, Info, HelpCircle, Armchair, Sparkles, AlertTriangle } from 'lucide-react';

export type AppTheme = 'STANDARD' | 'LIGHT' | 'DARK' | 'LUXURY' | 'ROYAL';
export type DialogType = 'INFO' | 'SUCCESS' | 'ERROR' | 'CONFIRM' | 'WARNING';

export const Button = ({ onClick, children, variant = 'primary', className = '', disabled = false, theme = 'STANDARD', style }: any) => {
  const base = "px-2.5 py-2 sm:px-4 sm:py-2.5 rounded-xl font-bold transition-colors duration-150 flex items-center gap-1.5 sm:gap-2 justify-center disabled:opacity-50 disabled:cursor-not-allowed text-xs sm:text-sm tracking-tight active:scale-[0.98] cursor-pointer";
  const isLuxury = theme === 'LUXURY';
  const isRoyal = theme === 'ROYAL';
  const isDarkTheme = theme === 'DARK' || theme === 'LUXURY' || theme === 'ROYAL';
  
  let variantClass = "";
  if (variant === 'primary') {
      if (isLuxury) variantClass = "bg-amber-600 hover:bg-amber-500 text-white font-bold shadow-sm border border-amber-500/30";
      else if (isRoyal) variantClass = "bg-[#D4AF37] hover:bg-[#e3be46] text-slate-950 font-bold shadow-sm border border-[#D4AF37]/40";
      else if (theme === 'DARK') variantClass = "bg-teal-500 hover:bg-teal-400 text-slate-950 font-bold shadow-sm";
      else if (theme === 'LIGHT') variantClass = "bg-slate-900 hover:bg-slate-800 text-white font-bold shadow-sm";
      else variantClass = "bg-teal-600 hover:bg-teal-700 text-white font-bold shadow-sm";
  } else if (variant === 'secondary') {
      if (isDarkTheme) variantClass = "bg-white/8 text-slate-100 border border-white/12 hover:bg-white/14 hover:text-white";
      else variantClass = "bg-white text-slate-800 border border-slate-200 hover:bg-slate-50 hover:border-slate-300 hover:text-slate-950";
  } else if (variant === 'danger') {
      variantClass = "bg-rose-600 hover:bg-rose-700 text-white font-bold shadow-sm";
  }

  return (
    <button onClick={onClick} className={`${base} ${variantClass} ${className}`} disabled={disabled} style={style}>
      <span className="flex items-center gap-2">{children}</span>
    </button>
  );
};

export const Card = ({ children, className = '', theme = 'STANDARD', onClick, variant = 'default', style }: any) => {
  const isLuxury = theme === 'LUXURY';
  const isRoyal = theme === 'ROYAL';

  let themeClasses = "bg-white border border-slate-200 shadow-xs text-slate-900";
  
  if (isLuxury) {
    themeClasses = "bg-[#171717] border border-amber-900/40 text-neutral-100 shadow-sm";
  } else if (isRoyal) {
    themeClasses = "bg-[#001438] border border-[#D4AF37]/30 text-amber-50 shadow-sm";
  } else if (theme === 'DARK') {
    themeClasses = "bg-zinc-900 border border-zinc-800 text-zinc-100 shadow-sm";
  } else if (theme === 'LIGHT') {
    themeClasses = "bg-white border border-slate-200 shadow-xs text-slate-900";
  }
  
  if (variant === 'glass') {
    themeClasses = "bg-slate-900/90 border border-white/15 shadow-sm text-white";
  } else if (variant === 'outlined') {
    themeClasses = "bg-transparent border border-current/25 hover:border-current/50";
  }

  return (
    <div onClick={onClick} style={style} className={`rounded-xl sm:rounded-2xl p-2.5 sm:p-4 transition-colors duration-150 ${themeClasses} ${className} ${onClick ? 'cursor-pointer active:scale-[0.99]' : ''}`}>
      {children}
    </div>
  );
};

export const Badge = ({ status }: { status: string }) => {
  const safeStatus = status || 'UNKNOWN';
  const colors: Record<string, string> = {
    ACTIVE: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30",
    EXPIRING: "bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-500/30",
    OVERDUE: "bg-rose-500/15 text-rose-700 dark:text-rose-400 border-rose-500/30",
    INACTIVE: "bg-slate-500/15 text-slate-700 dark:text-slate-300 border-slate-500/30",
    BOOKED: "bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30",
    PENDING: "bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/30",
    APPROVED: "bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-500/30",
    REJECTED: "bg-slate-500/15 text-slate-700 dark:text-slate-300 border-slate-500/30",
    MASTER: "bg-purple-500/15 text-purple-700 dark:text-purple-300 border-purple-500/30",
    OWNER: "bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/30",
    ADMIN: "bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30",
    USER: "bg-teal-500/15 text-teal-700 dark:text-teal-300 border-teal-500/30",
    TEMPORARY: "bg-violet-500/15 text-violet-700 dark:text-violet-300 border-violet-500/30",
    PERMANENT: "bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 border-cyan-500/30",
    EXTENSION: "bg-lime-500/15 text-lime-800 dark:text-lime-300 border-lime-500/30",
    EXPIRED: "bg-rose-500/15 text-rose-700 dark:text-rose-400 border-rose-500/30",
    URGENT: "bg-orange-500/15 text-orange-800 dark:text-orange-300 border-orange-500/30",
    GRACE: "bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/30"
  };
  
  return (
    <span className={`px-2 py-0.5 rounded-lg text-[9px] sm:text-[10px] uppercase font-black tracking-wider border ${colors[safeStatus] || 'bg-gray-100 text-gray-700 border-gray-300'}`}>
      {safeStatus.replace('_', ' ')}
    </span>
  );
};

export const formatIST = (isoStr: string | number | Date, options: { dateOnly?: boolean, timeOnly?: boolean, hour12?: boolean } = {}) => {
    if (!isoStr) return 'N/A';
    try {
        let dateObj: Date;
        if (isoStr instanceof Date) {
            dateObj = isoStr;
        } else if (typeof isoStr === 'string' && isoStr.includes(' ') && !isoStr.includes('T')) {
            // e.g. "YYYY-MM-DD HH:mm:ss"
            dateObj = new Date(isoStr.replace(' ', 'T') + '+05:30');
            if (isNaN(dateObj.getTime())) {
                dateObj = new Date(isoStr);
            }
        } else if (typeof isoStr === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(isoStr.trim())) {
            // YYYY-MM-DD format (treat as local Indian date)
            const [y, m, d] = isoStr.trim().split('-').map(Number);
            dateObj = new Date(Date.UTC(y, m - 1, d, 6, 30, 0));
        } else {
            dateObj = new Date(isoStr);
        }

        if (isNaN(dateObj.getTime())) {
            return String(isoStr);
        }

        const is12Hour = options.hour12 !== false;

        if (options.dateOnly) {
            return dateObj.toLocaleDateString('en-IN', { 
                day: '2-digit', 
                month: 'short', 
                year: 'numeric',
                timeZone: 'Asia/Kolkata'
            }).toUpperCase();
        }
        if (options.timeOnly) {
            return dateObj.toLocaleTimeString('en-IN', { 
                hour: '2-digit', 
                minute: '2-digit',
                second: '2-digit',
                hour12: is12Hour,
                timeZone: 'Asia/Kolkata'
            }).toUpperCase();
        }
        return dateObj.toLocaleString('en-IN', { 
            day: '2-digit', 
            month: 'short', 
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
            hour12: is12Hour,
            timeZone: 'Asia/Kolkata'
        }).toUpperCase();
    } catch (e) { 
        return String(isoStr); 
    }
};

/**
 * Returns current Indian Standard Time (IST) in various convenient formats
 */
export const getIndianStandardTime = () => {
    const now = new Date();
    const dateFormatted = now.toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        timeZone: 'Asia/Kolkata'
    });
    const timeFormatted = now.toLocaleTimeString('en-IN', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: true,
        timeZone: 'Asia/Kolkata'
    });
    const fullIST = `${dateFormatted}, ${timeFormatted} IST`;
    return {
        now,
        dateFormatted,
        timeFormatted,
        fullIST
    };
};


export const Modal = ({ isOpen, onClose, title, children, theme = 'STANDARD' }: any) => {
  if (!isOpen) return null;
  
  let modalBg = 'bg-white text-slate-800 border border-slate-200';
  if (theme === 'LUXURY') modalBg = 'bg-neutral-900 border border-amber-900/50 text-white';
  else if (theme === 'ROYAL') modalBg = 'bg-[#001A4D] border border-[#D4AF37]/50 text-[#F5F5DC]';
  else if (theme === 'DARK') modalBg = 'bg-zinc-950 border border-zinc-800 text-white';
  else if (theme === 'LIGHT') modalBg = 'bg-white border-2 border-slate-200 text-slate-900';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-4 bg-black/65">
      <div className={`relative w-full max-w-lg max-h-[90vh] flex flex-col rounded-2xl shadow-2xl ${modalBg}`}>
        <div className="flex items-center justify-between px-4 py-3 border-b border-current/10 shrink-0">
          <h3 className="text-sm sm:text-base font-bold tracking-tight">{title}</h3>
          <button type="button" onClick={onClose} className="p-1 rounded-lg hover:bg-current/10 transition-colors cursor-pointer">
            <XCircle className="w-5 h-5 opacity-60 hover:opacity-100" />
          </button>
        </div>
        <div className="p-3 sm:p-4 overflow-y-auto custom-scrollbar">
          {children}
        </div>
      </div>
    </div>
  );
};

export const AlertDialog = ({ config, onClose, theme }: { config: { isOpen: boolean, type: DialogType, title: string, message: string, onConfirm?: () => void }, onClose: () => void, theme: AppTheme }) => {
    React.useEffect(() => {
      if (!config.isOpen) return;
      const onKey = (e: KeyboardEvent) => {
        if (e.key === 'Escape') onClose();
      };
      window.addEventListener('keydown', onKey);
      return () => window.removeEventListener('keydown', onKey);
    }, [config.isOpen, onClose]);

    if (!config.isOpen) return null;
    const { type, title, message, onConfirm } = config;
    const isDark = theme === 'DARK' || theme === 'LUXURY' || theme === 'ROYAL';

    let icon = <Info className="w-7 h-7 sm:w-8 sm:h-8" />;
    let colorClass = isDark ? "text-blue-400 bg-blue-500/15 border border-blue-500/25" : "text-blue-600 bg-blue-50 border border-blue-200";
    if (type === 'SUCCESS') { 
      icon = <CheckCircle className="w-7 h-7 sm:w-8 sm:h-8" />; 
      colorClass = isDark ? "text-emerald-400 bg-emerald-500/15 border border-emerald-500/25" : "text-emerald-600 bg-emerald-50 border border-emerald-200"; 
    }
    else if (type === 'ERROR') { 
      icon = <XCircle className="w-7 h-7 sm:w-8 sm:h-8" />; 
      colorClass = isDark ? "text-rose-400 bg-rose-500/15 border border-rose-500/25" : "text-rose-600 bg-rose-50 border border-rose-200"; 
    }
    else if (type === 'CONFIRM') { 
      icon = <HelpCircle className="w-7 h-7 sm:w-8 sm:h-8" />; 
      colorClass = isDark ? "text-amber-400 bg-amber-500/15 border border-amber-500/25" : "text-amber-600 bg-amber-50 border border-amber-200"; 
    }
    else if (type === 'WARNING') { 
      icon = <AlertTriangle className="w-7 h-7 sm:w-8 sm:h-8" />; 
      colorClass = isDark ? "text-amber-400 bg-amber-500/15 border border-amber-500/25" : "text-amber-600 bg-amber-50 border border-amber-200"; 
    }
    
    let modalBg = 'bg-white border border-slate-200 shadow-2xl';
    if (theme === 'LUXURY') modalBg = 'bg-neutral-900 border border-amber-900/50 shadow-2xl shadow-black/80';
    else if (theme === 'ROYAL') modalBg = 'bg-[#001438] border border-[#D4AF37]/40 shadow-2xl shadow-black/80';
    else if (theme === 'DARK') modalBg = 'bg-zinc-900 border border-zinc-800 shadow-2xl shadow-black/80';
    else if (theme === 'LIGHT') modalBg = 'bg-white border border-slate-300 shadow-2xl';

    return (
        <div
            onClick={onClose}
            role="dialog"
            aria-modal="true"
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-md z-[999] flex items-center justify-center p-3 animate-in fade-in duration-150"
        >
            <div
                onClick={(e) => e.stopPropagation()}
                className={`rounded-2xl w-full max-w-sm p-4 sm:p-5 animate-in zoom-in-95 duration-150 ${modalBg} ${isDark ? 'text-white' : 'text-slate-900'}`}
            >
                <div className={`w-11 h-11 rounded-full flex items-center justify-center mx-auto mb-3 ${colorClass}`}>{icon}</div>
                <h3 className="text-base font-bold text-center mb-1.5 tracking-tight">{title}</h3>
                <p className="text-center mb-5 text-xs sm:text-sm leading-relaxed opacity-80">{message}</p>
                <div className="flex gap-2">
                    {type === 'CONFIRM' && <Button variant="secondary" onClick={onClose} theme={theme} className="flex-1">Cancel</Button>}
                    <Button variant={type === 'CONFIRM' ? 'danger' : 'primary'} onClick={() => { 
                        if (type === 'CONFIRM' && onConfirm) {
                            onConfirm();
                        }
                        onClose(); 
                    }} theme={theme} className="flex-1">
                        {type === 'CONFIRM' ? 'Confirm' : 'OK'}
                    </Button>
                </div>
            </div>
        </div>
    );
};

export const APP_ICON_URL = '/app-icon.png';
export const DASHBOARD_BANNER_URL = '';

export const BrandLogo = ({ theme, className = "w-12 h-12 sm:w-16 sm:h-16", logoUrl, style, innerStyle }: { theme: AppTheme, className?: string, logoUrl?: string, style?: React.CSSProperties, innerStyle?: React.CSSProperties }) => {
  const isLuxury = theme === 'LUXURY';
  const isRoyal = theme === 'ROYAL';
  const [imgStage, setImgStage] = React.useState<'PRIMARY' | 'LOCAL' | 'FALLBACK'>('PRIMARY');

  const resolvedSrc = imgStage === 'PRIMARY' ? (logoUrl || APP_ICON_URL) : '/app-icon.png';

  let bgClasses = "bg-teal-600 text-white";
  let iconColor = "text-white";
  if (isLuxury) {
    bgClasses = "bg-neutral-900 border border-amber-500/30";
    iconColor = "text-amber-400";
  } else if (isRoyal) {
    bgClasses = "bg-[#001033] border border-[#D4AF37]/30";
    iconColor = "text-[#D4AF37]";
  }

  return (
    <div style={style} className={`relative flex items-center justify-center rounded-2xl overflow-hidden ${bgClasses} ${className}`}>
      {imgStage !== 'FALLBACK' ? (
        <img
          src={resolvedSrc}
          alt="Super 100"
          className="w-full h-full object-cover select-none"
          style={innerStyle}
          onError={() => {
            setImgStage((prev) => (prev === 'PRIMARY' ? 'LOCAL' : 'FALLBACK'));
          }}
        />
      ) : (
        <div className="flex items-center justify-center w-full h-full p-[22%]" style={innerStyle}>
          <Armchair className={`w-full h-full stroke-[2] ${iconColor}`} />
        </div>
      )}
    </div>
  );
};

export * from './src/components/SkeletonLoader';
export { FinancialLedgerSkeleton } from './src/components/SkeletonLoader';


