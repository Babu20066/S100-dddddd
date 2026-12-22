import React from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { AppTheme } from '../../UI';

export type MechaAccent = 'cyan' | 'emerald' | 'indigo' | 'amber' | 'teal' | 'rose';

interface MechaTransformCardProps {
    theme: AppTheme;
    title: string;
    subtitle: string;
    accent?: MechaAccent;
    icon: React.ReactNode;
    isCollapsed: boolean;
    onToggleCollapse: () => void;
    isPinned?: boolean;
    headerActions?: React.ReactNode;
    compactSummary?: string;
    assemblyIndex?: number;
    assemblyKey?: number;
    children: React.ReactNode;
}

const ACCENT_MAP: Record<MechaAccent, {
    iconDark: string;
    iconLight: string;
    summaryText: string;
}> = {
    cyan: {
        iconDark: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/25',
        iconLight: 'bg-cyan-50 text-cyan-700 border-cyan-200',
        summaryText: 'text-cyan-700 dark:text-cyan-300'
    },
    emerald: {
        iconDark: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/25',
        iconLight: 'bg-emerald-50 text-emerald-700 border-emerald-200',
        summaryText: 'text-emerald-700 dark:text-emerald-300'
    },
    indigo: {
        iconDark: 'bg-indigo-500/15 text-indigo-300 border-indigo-500/25',
        iconLight: 'bg-indigo-50 text-indigo-700 border-indigo-200',
        summaryText: 'text-indigo-700 dark:text-indigo-300'
    },
    amber: {
        iconDark: 'bg-amber-500/15 text-amber-300 border-amber-500/25',
        iconLight: 'bg-amber-50 text-amber-700 border-amber-200',
        summaryText: 'text-amber-700 dark:text-amber-300'
    },
    teal: {
        iconDark: 'bg-teal-500/15 text-teal-300 border-teal-500/25',
        iconLight: 'bg-teal-50 text-teal-700 border-teal-200',
        summaryText: 'text-teal-700 dark:text-teal-300'
    },
    rose: {
        iconDark: 'bg-rose-500/15 text-rose-300 border-rose-500/25',
        iconLight: 'bg-rose-50 text-rose-700 border-rose-200',
        summaryText: 'text-rose-700 dark:text-rose-300'
    }
};

export const MechaTransformCard: React.FC<MechaTransformCardProps> = React.memo(({
    theme,
    title,
    subtitle,
    accent = 'cyan',
    icon,
    isCollapsed,
    onToggleCollapse,
    isPinned = false,
    headerActions,
    compactSummary,
    children
}) => {
    const isDark = theme === 'DARK' || theme === 'ROYAL' || theme === 'LUXURY';
    const palette = ACCENT_MAP[accent];

    const shellSurface = isDark
        ? theme === 'ROYAL'
            ? 'bg-[#081533] border-[#D4AF37]/25 text-slate-100'
            : theme === 'LUXURY'
                ? 'bg-[#161310] border-amber-500/25 text-amber-50'
                : 'bg-slate-900 border-slate-800 text-slate-100'
        : 'bg-white border-slate-200 text-slate-900 shadow-xs';

    return (
        <article className="w-full min-w-0">
            <div
                className={`rounded-2xl border overflow-hidden transition-colors duration-150 ${shellSurface} ${
                    isPinned ? 'ring-1 ring-amber-400/50' : ''
                }`}
            >
                <div
                    className={`flex flex-wrap items-center justify-between gap-2 px-3.5 py-3 sm:px-4 sm:py-3.5 ${
                        !isCollapsed
                            ? isDark
                                ? 'border-b border-white/10 bg-white/[0.02]'
                                : 'border-b border-slate-200/80 bg-slate-50/70'
                            : ''
                    }`}
                >
                    <button
                        type="button"
                        onClick={onToggleCollapse}
                        className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 rounded-lg"
                        aria-expanded={!isCollapsed}
                    >
                        <div
                            className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 ${
                                isDark ? palette.iconDark : palette.iconLight
                            }`}
                        >
                            {icon}
                        </div>

                        <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2 min-w-0">
                                <h4 className="font-display text-sm sm:text-base font-bold tracking-tight truncate">
                                    {title}
                                </h4>
                                {isPinned && (
                                    <span className="text-[10px] font-semibold text-amber-600 dark:text-amber-400 shrink-0">
                                        Pinned
                                    </span>
                                )}
                            </div>
                            <div className="flex items-center gap-2 text-xs opacity-70 truncate">
                                <span className="truncate">{subtitle}</span>
                                {isCollapsed && compactSummary && (
                                    <>
                                        <span aria-hidden="true">·</span>
                                        <span className={`font-mono font-semibold tabular-nums truncate ${palette.summaryText}`}>
                                            {compactSummary}
                                        </span>
                                    </>
                                )}
                            </div>
                        </div>
                    </button>

                    <div className="flex items-center gap-1.5 shrink-0">
                        {headerActions}
                        <button
                            type="button"
                            onClick={onToggleCollapse}
                            className={`h-8 px-2.5 rounded-lg border text-xs font-semibold flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                                isDark
                                    ? 'bg-white/5 hover:bg-white/10 border-white/10 text-slate-200'
                                    : 'bg-white hover:bg-slate-100 border-slate-200 text-slate-700'
                            }`}
                            title={isCollapsed ? 'Expand section' : 'Collapse section'}
                        >
                            <span>{isCollapsed ? 'Show' : 'Hide'}</span>
                            {isCollapsed ? (
                                <ChevronDown className="w-3.5 h-3.5" />
                            ) : (
                                <ChevronUp className="w-3.5 h-3.5" />
                            )}
                        </button>
                    </div>
                </div>

                {!isCollapsed && (
                    <div className="p-3.5 sm:p-4">
                        {children}
                    </div>
                )}
            </div>
        </article>
    );
});

export default MechaTransformCard;
