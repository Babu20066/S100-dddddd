import React, { useEffect } from 'react';
import { AppTheme } from '../../UI';
import { SearchSuggestionsSkeleton, getSkeletonContainerBg } from './SkeletonLoader';
import { X, ArrowDownRight, Eye } from 'lucide-react';

interface SearchSuggestionsPopoverProps {
  isOpen: boolean;
  isLoading: boolean;
  theme?: AppTheme;
  title?: string;
  totalCount: number;
  onClose: () => void;
  onViewDetailsBelow?: () => void;
  children: React.ReactNode;
  emptyMessage?: string;
  className?: string;
}

export const SearchSuggestionsPopover: React.FC<SearchSuggestionsPopoverProps> = ({
  isOpen,
  isLoading,
  theme = 'STANDARD',
  title = 'Registry Matches',
  totalCount,
  onClose,
  onViewDetailsBelow,
  children,
  emptyMessage = 'No matching records found in registry.',
  className = '',
}) => {
  // Global Escape key listener to instantly dismiss suggestions
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const isDark = theme === 'DARK' || theme === 'ROYAL' || theme === 'LUXURY';
  const containerBg = isDark
    ? theme === 'ROYAL'
      ? 'bg-[#001033] border-[#D4AF37]/35 text-[#FFF9E6] shadow-[0_12px_40px_rgba(0,0,0,0.85)]'
      : theme === 'LUXURY'
        ? 'bg-[#15151c] border-amber-500/35 text-amber-100 shadow-[0_12px_40px_rgba(0,0,0,0.85)]'
        : 'bg-zinc-950 border-zinc-800 text-white shadow-[0_12px_40px_rgba(0,0,0,0.85)]'
    : 'bg-white border-slate-200 text-slate-800 shadow-2xl';

  return (
    <>
      {/* Invisible backdrop to dismiss suggestions on outside click */}
      <div 
        className="fixed inset-0 z-[150] cursor-default bg-black/15 backdrop-blur-[0.5px]" 
        onClick={onClose}
        aria-hidden="true"
      />

      <div 
        className={`absolute left-0 sm:right-0 top-full mt-1.5 w-[min(94vw,480px)] sm:w-full max-w-[calc(100vw-1rem)] rounded-2xl border z-[160] overflow-hidden ${containerBg} ${className}`}
        id="search-suggestions-popover"
      >
        {/* Header Bar */}
        <div className="flex items-center justify-between px-3 py-2 border-b border-gray-100/10 text-[10px] font-black uppercase tracking-wider select-none">
          <div className="flex items-center gap-1.5 opacity-85 min-w-0">
            <span className="w-2 h-2 rounded-full bg-brand-500 inline-block shrink-0" />
            <span className="truncate">{isLoading ? 'Searching...' : `${title} (${totalCount})`}</span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {onViewDetailsBelow && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onViewDetailsBelow();
                }}
                className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[9.5px] font-bold text-brand-600 dark:text-brand-400 bg-brand-500/10 hover:bg-brand-500/20 active:scale-95 transition-all cursor-pointer"
                title="Hide suggestions and scroll to details below"
              >
                <Eye className="w-3 h-3" />
                <span>View Below</span>
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-gray-400 hover:text-red-500 hover:bg-red-500/10 active:scale-95 transition-all cursor-pointer"
              title="Close suggestions (Esc)"
              aria-label="Close suggestions"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Content Area */}
        <div className="max-h-72 overflow-y-auto custom-scrollbar overscroll-contain">
          {isLoading ? (
            <SearchSuggestionsSkeleton theme={theme} count={3} />
          ) : totalCount > 0 ? (
            children
          ) : (
            <div className="p-4 text-center text-xs opacity-60 py-6">
              {emptyMessage}
            </div>
          )}
        </div>

        {/* Footer info bar */}
        <div className="px-3 py-2 border-t border-gray-100/10 flex items-center justify-between text-[9px] font-medium opacity-70">
          <span className="flex items-center gap-1">
            <ArrowDownRight className="w-3 h-3 shrink-0" />
            Tap a match to filter
          </span>
          {onViewDetailsBelow && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onViewDetailsBelow();
              }}
              className="underline font-bold hover:opacity-100 cursor-pointer py-0.5"
            >
              Hide & see results
            </button>
          )}
        </div>
      </div>
    </>
  );
};
