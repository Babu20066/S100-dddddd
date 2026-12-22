import React, { useState } from 'react';
import { 
  X, Check, RotateCcw, Sliders, Sparkles, UserPlus, 
  LayoutGrid, Grid, UserCheck, FileText, Coins, 
  Megaphone, Users, TrendingUp, Clock, IdCard, 
  ShieldCheck, History, Settings, Eye, HelpCircle
} from 'lucide-react';
import { AppTheme } from '../../UI';

export interface CommandDeckAction {
  id: string;
  label: string;
  hindiLabel: string;
  category: 'OPERATIONS' | 'SEATS' | 'FINANCE' | 'SYSTEM';
  icon: any;
  color: string;
  badge?: string;
  tab?: string;
  actionType?: 'ADD_MEMBER' | 'SEND_NOTICE';
}

export const ALL_COMMAND_ACTIONS: CommandDeckAction[] = [
  {
    id: 'add_member',
    label: 'Add Member',
    hindiLabel: 'नया सदस्य जोड़ें',
    category: 'OPERATIONS',
    icon: UserPlus,
    color: 'bg-blue-600 text-white',
    actionType: 'ADD_MEMBER'
  },
  {
    id: 'interactive_seat_grid',
    label: 'Interactive Seat Map',
    hindiLabel: 'इंटरएक्टिव ग्रिड मैप (सीट मानचित्र)',
    category: 'SEATS',
    icon: Grid,
    color: 'bg-cyan-600 text-white',
    badge: 'INTERACTIVE',
    tab: 'AVAILABILITY'
  },
  {
    id: 'seat_allocation',
    label: 'Seat Allocation',
    hindiLabel: 'सीट आवंटन व फेरबदल',
    category: 'SEATS',
    icon: LayoutGrid,
    color: 'bg-indigo-600 text-white',
    tab: 'ALLOCATION'
  },
  {
    id: 'check_attendance',
    label: 'Check Attendance',
    hindiLabel: 'हाजिरी व QR स्कैनर',
    category: 'OPERATIONS',
    icon: UserCheck,
    color: 'bg-emerald-600 text-white',
    tab: 'IDENTITY_VERIFICATION'
  },
  {
    id: 'vacancy_audit',
    label: 'Vacancy Audit',
    hindiLabel: 'दैनिक खाली सीट व एक्सपायरी रिपोर्ट',
    category: 'OPERATIONS',
    icon: FileText,
    color: 'bg-sky-600 text-white',
    tab: 'VACANCY_AUDIT_REPORT'
  },
  {
    id: 'fee_installments',
    label: 'Fee Installments',
    hindiLabel: 'किस्तें व बकाया शुल्क',
    category: 'FINANCE',
    icon: Coins,
    color: 'bg-amber-600 text-white',
    tab: 'FEE_INSTALLMENT_DASHBOARD'
  },
  {
    id: 'send_notice',
    label: 'Send Notice',
    hindiLabel: 'व्हाट्सएप ब्रॉडकास्ट व नोटिस',
    category: 'OPERATIONS',
    icon: Megaphone,
    color: 'bg-purple-600 text-white',
    actionType: 'SEND_NOTICE'
  },
  {
    id: 'member_directory',
    label: 'Member Directory',
    hindiLabel: 'सदस्य सूची व रिकॉर्ड',
    category: 'OPERATIONS',
    icon: Users,
    color: 'bg-teal-600 text-white',
    tab: 'MEMBER_DIRECTORY'
  },
  {
    id: 'revenue_ledger',
    label: 'Revenue & Ledgers',
    hindiLabel: 'आय व वित्तीय रसीदें',
    category: 'FINANCE',
    icon: TrendingUp,
    color: 'bg-emerald-700 text-white',
    tab: 'FINANCE'
  },
  {
    id: 'expiry_view',
    label: 'Expiry Sentinel',
    hindiLabel: 'एक्सपायरी चेतावनी व्यू',
    category: 'OPERATIONS',
    icon: Clock,
    color: 'bg-rose-600 text-white',
    tab: 'EXPIRY'
  },
  {
    id: 'approval_hub',
    label: 'Approvals Hub',
    hindiLabel: 'सदस्यता एक्टिवेशन व अप्रूवल',
    category: 'OPERATIONS',
    icon: ShieldCheck,
    color: 'bg-orange-600 text-white',
    tab: 'MEMBERSHIP_HUB'
  },
  {
    id: 'all_member_cards',
    label: 'ID Card Studio',
    hindiLabel: 'सदस्य पहचान पत्र (ID Cards)',
    category: 'OPERATIONS',
    icon: IdCard,
    color: 'bg-pink-600 text-white',
    tab: 'ALL_MEMBER_CARDS'
  },
  {
    id: 'seat_history',
    label: 'Seat History',
    hindiLabel: 'सीट आवंटन पुराना इतिहास',
    category: 'SEATS',
    icon: History,
    color: 'bg-violet-600 text-white',
    tab: 'SEAT_HISTORY'
  },
  {
    id: 'admin_settings',
    label: 'Admin Settings',
    hindiLabel: 'सिस्टम कॉन्फ़िगरेशन व सेटिंग्स',
    category: 'SYSTEM',
    icon: Settings,
    color: 'bg-slate-700 text-white',
    tab: 'SETTINGS'
  }
];

export const DEFAULT_COMMAND_DECK_IDS = [
  'add_member',
  'interactive_seat_grid',
  'seat_allocation',
  'check_attendance',
  'vacancy_audit',
  'fee_installments',
  'send_notice'
];

interface CommandDeckCustomizerModalProps {
  isOpen: boolean;
  onClose: () => void;
  selectedActionIds: string[];
  onSave: (ids: string[]) => void;
  theme: AppTheme;
}

export const CommandDeckCustomizerModal: React.FC<CommandDeckCustomizerModalProps> = ({
  isOpen,
  onClose,
  selectedActionIds,
  onSave,
  theme
}) => {
  const [currentSelection, setCurrentSelection] = useState<string[]>(() => {
    return selectedActionIds && selectedActionIds.length > 0 ? selectedActionIds : DEFAULT_COMMAND_DECK_IDS;
  });

  if (!isOpen) return null;

  const isDark = theme !== 'STANDARD';

  const handleToggle = (id: string) => {
    setCurrentSelection(prev => {
      if (prev.includes(id)) {
        if (prev.length <= 1) return prev; // Keep at least one
        return prev.filter(x => x !== id);
      } else {
        return [...prev, id];
      }
    });
  };

  const handleApplyPreset = (presetName: 'DEFAULT' | 'ALL' | 'SEATS_FOCUSED' | 'FINANCE_FOCUSED') => {
    if (presetName === 'DEFAULT') {
      setCurrentSelection(DEFAULT_COMMAND_DECK_IDS);
    } else if (presetName === 'ALL') {
      setCurrentSelection(ALL_COMMAND_ACTIONS.map(a => a.id));
    } else if (presetName === 'SEATS_FOCUSED') {
      setCurrentSelection(['interactive_seat_grid', 'seat_allocation', 'seat_history', 'vacancy_audit', 'add_member']);
    } else if (presetName === 'FINANCE_FOCUSED') {
      setCurrentSelection(['fee_installments', 'revenue_ledger', 'expiry_view', 'approval_hub', 'add_member']);
    }
  };

  const handleSaveAndClose = () => {
    onSave(currentSelection);
    onClose();
  };

  return (
    <div className="fixed inset-0 bg-black/75 backdrop-blur-xs z-[999] flex items-center justify-center p-3 sm:p-4 animate-in fade-in zoom-in-95 duration-150">
      <div className={`w-full max-w-2xl rounded-3xl border shadow-2xl overflow-hidden flex flex-col max-h-[90vh] ${
        isDark ? 'bg-slate-900 border-slate-800 text-white' : 'bg-white border-slate-200 text-slate-900'
      }`}>
        
        {/* Modal Header */}
        <div className="p-4 sm:p-5 bg-gradient-to-r from-brand-900 via-indigo-900 to-slate-900 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-brand-500/20 border border-brand-400/40 text-brand-300 flex items-center justify-center">
              <Sliders className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-black uppercase tracking-tight">
                  Customize Command Centre & Quick Actions
                </h3>
                <span className="text-[9px] font-black uppercase bg-brand-500 text-slate-950 px-2 py-0.5 rounded-full">
                  Admin Setup
                </span>
              </div>
              <p className="text-xs text-slate-300 mt-0.5">
                एडमिन कमांड डेक में अपनी पसंद के डैशबोर्ड व शॉर्टकट्स लगाएं
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Quick Presets Bar */}
        <div className={`p-3 border-b flex flex-wrap items-center justify-between gap-2 shrink-0 ${
          isDark ? 'bg-slate-950/60 border-slate-800' : 'bg-slate-50 border-slate-200'
        }`}>
          <span className="text-[10px] font-black uppercase text-slate-500 flex items-center gap-1">
            <Sparkles className="w-3 h-3 text-amber-500" />
            रेडीमेड प्रीसेट्स (Quick Presets):
          </span>
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => handleApplyPreset('DEFAULT')}
              className="px-2.5 py-1 rounded-lg bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 text-[10px] font-bold uppercase transition-colors"
            >
              डिफ़ॉल्ट (Default 7)
            </button>
            <button
              type="button"
              onClick={() => handleApplyPreset('SEATS_FOCUSED')}
              className="px-2.5 py-1 rounded-lg bg-cyan-100 dark:bg-cyan-950/60 text-cyan-800 dark:text-cyan-300 hover:bg-cyan-200 text-[10px] font-bold uppercase transition-colors"
            >
              सीट फोकस (Seat Matrix)
            </button>
            <button
              type="button"
              onClick={() => handleApplyPreset('FINANCE_FOCUSED')}
              className="px-2.5 py-1 rounded-lg bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 hover:bg-amber-200 text-[10px] font-bold uppercase transition-colors"
            >
              फाइनेंस (Finance)
            </button>
            <button
              type="button"
              onClick={() => handleApplyPreset('ALL')}
              className="px-2.5 py-1 rounded-lg bg-indigo-100 dark:bg-indigo-950/60 text-indigo-800 dark:text-indigo-300 hover:bg-indigo-200 text-[10px] font-bold uppercase transition-colors"
            >
              सभी चुनें (All {ALL_COMMAND_ACTIONS.length})
            </button>
          </div>
        </div>

        {/* Selection Grid */}
        <div className="p-4 sm:p-5 overflow-y-auto custom-scrollbar space-y-2 flex-1">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {ALL_COMMAND_ACTIONS.map(action => {
              const isSelected = currentSelection.includes(action.id);
              const IconComp = action.icon;
              return (
                <div
                  key={action.id}
                  onClick={() => handleToggle(action.id)}
                  className={`p-3 rounded-2xl border transition-all cursor-pointer flex items-center justify-between gap-3 ${
                    isSelected
                      ? (isDark 
                          ? 'bg-brand-950/30 border-brand-500/60 text-white ring-1 ring-brand-500/40' 
                          : 'bg-brand-50/60 border-brand-400 text-slate-900 ring-1 ring-brand-400/40 shadow-xs')
                      : (isDark 
                          ? 'bg-slate-950/40 border-slate-800 text-slate-400 hover:border-slate-700' 
                          : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300')
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${action.color} shadow-xs`}>
                      <IconComp className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className={`text-xs font-black uppercase truncate ${isSelected ? 'text-slate-900 dark:text-white' : ''}`}>
                          {action.label}
                        </span>
                        {action.badge && (
                          <span className="text-[8px] font-black px-1.5 py-0.2 rounded bg-cyan-500 text-slate-950 uppercase">
                            {action.badge}
                          </span>
                        )}
                      </div>
                      <p className="text-[10px] font-medium text-slate-500 dark:text-slate-400 truncate">
                        {action.hindiLabel}
                      </p>
                    </div>
                  </div>

                  <div className={`w-5 h-5 rounded-lg border flex items-center justify-center shrink-0 transition-colors ${
                    isSelected 
                      ? 'bg-brand-600 border-brand-600 text-white' 
                      : 'border-slate-300 dark:border-slate-700'
                  }`}>
                    {isSelected && <Check className="w-3.5 h-3.5" />}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Modal Footer */}
        <div className={`p-4 border-t flex items-center justify-between gap-3 shrink-0 ${
          isDark ? 'bg-slate-950/80 border-slate-800' : 'bg-slate-100 border-slate-200'
        }`}>
          <div className="text-xs font-bold text-slate-500">
            चयनित: <strong className="text-slate-900 dark:text-white">{currentSelection.length}</strong> Dashboards
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setCurrentSelection(DEFAULT_COMMAND_DECK_IDS)}
              className="px-3.5 py-2 rounded-xl bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 text-slate-700 dark:text-slate-300 font-bold text-xs transition-colors flex items-center gap-1"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>रीसेट</span>
            </button>
            <button
              type="button"
              onClick={handleSaveAndClose}
              className="px-5 py-2 rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-black text-xs uppercase tracking-wider transition-colors shadow-sm flex items-center gap-1.5 cursor-pointer active:scale-95"
            >
              <Check className="w-4 h-4" />
              <span>कस्टमाइज़ेशन सुरक्षित करें (Save)</span>
            </button>
          </div>
        </div>

      </div>
    </div>
  );
};
