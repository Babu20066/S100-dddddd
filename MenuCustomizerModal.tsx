import React, { useState } from 'react';
import { 
  X, Check, RotateCcw, ArrowUp, ArrowDown, Eye, EyeOff, 
  Sparkles, Sliders, GripVertical, CheckCircle2, ChevronUp, ChevronDown, ListFilter, ArrowUpToLine
} from 'lucide-react';
import { LucideIcon } from 'lucide-react';
import { useBackHandler } from './src/utils/navigationManager';

export interface NavItemConfig {
  id: string;
  label: string;
  group: string;
  icon: LucideIcon;
  visible: boolean;
  order: number;
}

interface MenuCustomizerModalProps {
  isOpen: boolean;
  onClose: () => void;
  items: NavItemConfig[];
  onSave: (customOrderIds: string[], hiddenIds: string[]) => void;
  onReset: () => void;
  theme: string;
}

export const MenuCustomizerModal: React.FC<MenuCustomizerModalProps> = ({
  isOpen,
  onClose,
  items,
  onSave,
  onReset,
  theme
}) => {
  useBackHandler(isOpen, onClose, 35, 'menuCustomizer');

  const [localItems, setLocalItems] = useState<NavItemConfig[]>(() => [...items]);
  const [filterQuery, setFilterQuery] = useState('');
  const [selectedGroup, setSelectedGroup] = useState<string>('ALL');
  const [hasSaved, setHasSaved] = useState(false);

  if (!isOpen) return null;

  const isDark = theme === 'DARK' || theme === 'LUXURY' || theme === 'ROYAL';

  const groups = Array.from(new Set(localItems.map(i => i.group)));

  const handleToggleVisibility = (id: string) => {
    setLocalItems(prev => prev.map(item => {
      if (item.id === id) {
        return { ...item, visible: !item.visible };
      }
      return item;
    }));
  };

  const handleMove = (index: number, direction: 'UP' | 'DOWN') => {
    const targetIndex = direction === 'UP' ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= localItems.length) return;

    const newItems = [...localItems];
    const temp = newItems[index];
    newItems[index] = newItems[targetIndex];
    newItems[targetIndex] = temp;
    setLocalItems(newItems);
  };

  const handleMoveToTop = (index: number) => {
    if (index === 0) return;
    const newItems = [...localItems];
    const [item] = newItems.splice(index, 1);
    newItems.unshift(item);
    setLocalItems(newItems);
  };

  const handleSave = () => {
    const orderIds = localItems.map(i => i.id);
    const hiddenIds = localItems.filter(i => !i.visible).map(i => i.id);
    onSave(orderIds, hiddenIds);
    setHasSaved(true);
    setTimeout(() => {
      setHasSaved(false);
      onClose();
    }, 600);
  };

  const handleResetDefaults = () => {
    onReset();
    onClose();
  };

  const filteredItems = localItems.filter(item => {
    const matchesSearch = item.label.toLowerCase().includes(filterQuery.toLowerCase()) || item.group.toLowerCase().includes(filterQuery.toLowerCase());
    const matchesGroup = selectedGroup === 'ALL' || item.group === selectedGroup;
    return matchesSearch && matchesGroup;
  });

  const modalBg = theme === 'ROYAL' 
    ? 'bg-[#001033] border-[#D4AF37]/30 text-[#F5F5DC]' 
    : theme === 'LUXURY' 
      ? 'bg-neutral-950 border-amber-500/30 text-white' 
      : isDark 
        ? 'bg-[#0c0d12] border-zinc-800 text-white' 
        : 'bg-white border-slate-200 text-slate-900';

  const headerBorder = isDark ? 'border-white/10' : 'border-slate-200';
  const cardBg = isDark ? 'bg-zinc-900/60 border-zinc-800/80 hover:border-cyan-500/30' : 'bg-slate-50 border-slate-200 hover:border-brand-500/30';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-1 sm:p-2.5 bg-black/80 backdrop-blur-md animate-in fade-in duration-200">
      <div 
        className={`w-full max-w-2xl max-h-[94vh] rounded-2xl border shadow-2xl flex flex-col overflow-hidden animate-in zoom-in-95 duration-300 ${modalBg}`}
        onClick={e => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className={`p-2.5 sm:p-3 border-b flex items-center justify-between ${headerBorder}`}>
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-xl bg-cyan-500/15 border border-cyan-500/30 flex items-center justify-center text-cyan-400">
              <Sliders className="w-3.5 h-3.5" />
            </div>
            <div>
              <h3 className="text-xs sm:text-sm font-black uppercase tracking-tight flex items-center gap-1.5">
                <span>Menu Customizer</span>
                <span className="text-[8.5px] px-1.5 py-0.5 rounded-full bg-cyan-500/20 text-cyan-300 border border-cyan-500/30 font-mono">
                  PRO ORDER
                </span>
              </h3>
              <p className="text-[9px] sm:text-[10px] opacity-60 font-medium">
                कस्टमाइज़ करें कि कौन सा मेनू विकल्प पहले/बाद में दिखे और किसे छुपाना है
              </p>
            </div>
          </div>
          <button 
            onClick={onClose}
            className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-slate-400 hover:text-white transition-all cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Filter & Group Controls */}
        <div className={`p-2 sm:px-3 py-1.5 border-b flex flex-wrap items-center justify-between gap-1.5 ${headerBorder} bg-black/10`}>
          <div className="flex-1 min-w-[160px] relative">
            <input 
              type="text"
              value={filterQuery}
              onChange={(e) => setFilterQuery(e.target.value)}
              placeholder="Search navigation options..."
              className={`w-full pl-3 pr-7 py-1.5 text-xs font-bold rounded-lg border outline-none transition-all ${
                isDark 
                  ? 'bg-zinc-900 border-zinc-800 text-white placeholder:text-zinc-500 focus:border-cyan-400' 
                  : 'bg-white border-slate-300 text-slate-900 placeholder:text-slate-400 focus:border-brand-500'
              }`}
            />
            {filterQuery && (
              <button 
                onClick={() => setFilterQuery('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white text-xs cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>

          {/* Group Filter Pills */}
          <div className="flex items-center gap-1 overflow-x-auto max-w-full pb-0.5">
            <button
              onClick={() => setSelectedGroup('ALL')}
              className={`px-2 py-1 rounded-md text-[8.5px] font-black uppercase transition-all cursor-pointer ${
                selectedGroup === 'ALL'
                  ? 'bg-cyan-500 text-black shadow-xs'
                  : 'bg-white/5 text-slate-400 hover:text-white'
              }`}
            >
              All ({localItems.length})
            </button>
            {groups.map(grp => (
              <button
                key={grp}
                onClick={() => setSelectedGroup(grp)}
                className={`px-2 py-1 rounded-md text-[8.5px] font-black uppercase whitespace-nowrap transition-all cursor-pointer ${
                  selectedGroup === grp
                    ? 'bg-cyan-500 text-black shadow-xs'
                    : 'bg-white/5 text-slate-400 hover:text-white'
                }`}
              >
                {grp}
              </button>
            ))}
          </div>
        </div>

        {/* Reordering List */}
        <div className="flex-1 overflow-y-auto p-1.5 sm:p-2.5 space-y-1.5 custom-scrollbar">
          {filteredItems.length === 0 ? (
            <div className="py-8 text-center opacity-40">
              <p className="text-xs font-bold">No menu items match your search</p>
            </div>
          ) : (
            filteredItems.map((item) => {
              const originalIndex = localItems.findIndex(i => i.id === item.id);
              const isFirst = originalIndex === 0;
              const isLast = originalIndex === localItems.length - 1;
              const Icon = item.icon;

              return (
                <div 
                  key={item.id}
                  className={`p-1.5 sm:p-2 rounded-xl border transition-all flex items-center justify-between gap-2 ${cardBg} ${
                    !item.visible ? 'opacity-40 grayscale' : 'opacity-100'
                  }`}
                >
                  {/* Left: Position Rank + Icon + Label */}
                  <div className="flex items-center gap-2 min-w-0 flex-1">
                    <div className="flex items-center justify-center w-6 h-6 rounded-lg bg-cyan-500/10 border border-cyan-500/20 text-cyan-400 text-[10px] font-black font-mono flex-shrink-0">
                      #{originalIndex + 1}
                    </div>

                    <div className="p-1.5 rounded-lg bg-black/20 text-cyan-400 flex-shrink-0">
                      <Icon className="w-3.5 h-3.5" />
                    </div>

                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <p className="text-xs font-black uppercase truncate text-white">
                          {item.label}
                        </p>
                        {!item.visible && (
                          <span className="px-1 py-0.5 rounded text-[7.5px] font-black uppercase bg-red-500/20 text-red-400 border border-red-500/30">
                            Hidden
                          </span>
                        )}
                      </div>
                      <p className="text-[8.5px] text-slate-400 font-bold uppercase tracking-wider truncate">
                        {item.group} • <span className="font-mono">{item.id}</span>
                      </p>
                    </div>
                  </div>

                  {/* Right: Actions (Move Up, Move Down, Top, Visibility) */}
                  <div className="flex items-center gap-1 flex-shrink-0">
                    {/* Move to Top */}
                    <button
                      onClick={() => handleMoveToTop(originalIndex)}
                      disabled={isFirst}
                      title="Move to 1st Position (Top)"
                      className="p-1 sm:p-1.5 rounded-lg bg-white/5 hover:bg-cyan-500/20 hover:text-cyan-300 text-slate-400 disabled:opacity-20 disabled:pointer-events-none transition-all cursor-pointer"
                    >
                      <ArrowUpToLine className="w-3 h-3" />
                    </button>

                    {/* Move Up */}
                    <button
                      onClick={() => handleMove(originalIndex, 'UP')}
                      disabled={isFirst}
                      title="Move Up"
                      className="p-1 sm:p-1.5 rounded-lg bg-white/5 hover:bg-cyan-500/20 hover:text-cyan-300 text-slate-400 disabled:opacity-20 disabled:pointer-events-none transition-all cursor-pointer"
                    >
                      <ChevronUp className="w-3.5 h-3.5" />
                    </button>

                    {/* Move Down */}
                    <button
                      onClick={() => handleMove(originalIndex, 'DOWN')}
                      disabled={isLast}
                      title="Move Down"
                      className="p-1 sm:p-1.5 rounded-lg bg-white/5 hover:bg-cyan-500/20 hover:text-cyan-300 text-slate-400 disabled:opacity-20 disabled:pointer-events-none transition-all cursor-pointer"
                    >
                      <ChevronDown className="w-3.5 h-3.5" />
                    </button>

                    {/* Visibility Toggle */}
                    <button
                      onClick={() => handleToggleVisibility(item.id)}
                      title={item.visible ? "Hide from Menu" : "Show in Menu"}
                      className={`p-1 sm:p-1.5 rounded-lg border font-black transition-all cursor-pointer ${
                        item.visible
                          ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-400 hover:bg-emerald-500/25'
                          : 'bg-red-500/15 border-red-500/30 text-red-400 hover:bg-red-500/25'
                      }`}
                    >
                      {item.visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Modal Footer */}
        <div className={`p-2 sm:p-2.5 border-t flex flex-wrap items-center justify-between gap-2 ${headerBorder} bg-black/20`}>
          <button
            onClick={handleResetDefaults}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-red-500/30 bg-red-500/10 text-red-400 hover:bg-red-500/20 text-[10px] font-black uppercase transition-all cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Reset Defaults</span>
          </button>

          <div className="flex items-center gap-1.5">
            <button
              onClick={onClose}
              className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-slate-300 text-[10px] font-black uppercase transition-all cursor-pointer"
            >
              Cancel
            </button>

            <button
              onClick={handleSave}
              className="flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-gradient-to-r from-cyan-500 to-blue-500 hover:from-cyan-400 hover:to-blue-400 text-black text-[10px] font-black uppercase tracking-wider shadow-md shadow-cyan-500/20 transition-all cursor-pointer"
            >
              {hasSaved ? (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5 text-black animate-bounce" />
                  <span>Saved!</span>
                </>
              ) : (
                <>
                  <Check className="w-3.5 h-3.5 text-black" />
                  <span>Save & Apply</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default MenuCustomizerModal;
