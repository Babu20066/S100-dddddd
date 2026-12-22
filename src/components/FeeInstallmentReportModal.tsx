import React, { useState, useMemo } from 'react';
import { 
  X, FileText, Download, Calendar, UserCheck, CheckCircle2, 
  Coins, Filter, ShieldCheck, AlertCircle, Clock, Building2, RefreshCw,
  ImageIcon, Sparkles, Terminal, Printer
} from 'lucide-react';
import { Booking, User, Seat, Role } from '../../types';
import { AppTheme } from '../../UI';
import { 
  FeeInstallmentPdfFilterOptions, 
  filterBookingsForReport, 
  printFeeInstallmentsReport,
  generateFeeInstallmentsJpg
} from '../utils/installmentPdfReportHelper';

interface FeeInstallmentReportModalProps {
  isOpen: boolean;
  onClose: () => void;
  bookings: Booking[];
  users: User[];
  seats: Seat[];
  theme: AppTheme;
  defaultManagerFilter?: string;
  defaultCabinFilter?: string;
  isMember?: boolean;
  memberName?: string;
}

export const FeeInstallmentReportModal: React.FC<FeeInstallmentReportModalProps> = ({
  isOpen,
  onClose,
  bookings,
  users,
  seats,
  theme,
  defaultManagerFilter = 'ALL',
  defaultCabinFilter = 'ALL',
  isMember = false,
  memberName
}) => {
  const isLuxury = theme === 'LUXURY';
  const isRoyal = theme === 'ROYAL';
  const isDark = theme === 'DARK' || isLuxury || isRoyal;

  // Filter state
  const [dateRange, setDateRange] = useState<'ALL' | 'TODAY' | 'YESTERDAY' | 'WEEK' | 'MONTH' | 'CUSTOM'>('ALL');
  const [customStartDate, setCustomStartDate] = useState('');
  const [customEndDate, setCustomEndDate] = useState('');
  const [managerFilter, setManagerFilter] = useState<string>(defaultManagerFilter);
  const [cabinFilter, setCabinFilter] = useState<string>(defaultCabinFilter);
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'DUE_ONLY' | 'OVERDUE_ONLY' | 'PAID_FULL'>('ALL');
  const [isGenerating, setIsGenerating] = useState(false);
  const [isGeneratingJpg, setIsGeneratingJpg] = useState(false);

  // Available managers
  const managers = useMemo(() => {
    return users.filter(u => 
      u.role === Role.ADMIN || 
      u.role === Role.OWNER || 
      u.role === Role.MASTER
    );
  }, [users]);

  // Unique cabins
  const availableCabins = useMemo(() => {
    const set = new Set<string>();
    seats.forEach(s => {
      if (s.cabinId) set.add(String(s.cabinId).toUpperCase());
    });
    return Array.from(set).sort();
  }, [seats]);

  // Options object
  const reportOptions: FeeInstallmentPdfFilterOptions = useMemo(() => ({
    dateRange,
    customStartDate: customStartDate || undefined,
    customEndDate: customEndDate || undefined,
    managerFilter,
    cabinFilter,
    statusFilter,
    libraryName: 'SUPER 100 LIBRARY'
  }), [dateRange, customStartDate, customEndDate, managerFilter, cabinFilter, statusFilter]);

  // Real-time preview calculation
  const { filtered, summary } = useMemo(() => {
    return filterBookingsForReport(bookings, users, seats, reportOptions);
  }, [bookings, users, seats, reportOptions]);

  if (!isOpen) return null;

  const cardBg = isLuxury
    ? 'bg-neutral-900 border-amber-500/20 text-white'
    : isRoyal
      ? 'bg-[#051129] border-[#D4AF37]/30 text-amber-100'
      : isDark
        ? 'bg-zinc-900 border-zinc-800 text-white'
        : 'bg-white border-slate-200 text-slate-800 shadow-2xl';

  const inputBg = isLuxury
    ? 'bg-neutral-800 border-neutral-700 text-white focus:border-amber-500'
    : isRoyal
      ? 'bg-[#0a1b3d] border-[#1e335e] text-white focus:border-[#D4AF37]'
      : isDark
        ? 'bg-zinc-800 border-zinc-700 text-white focus:border-brand-500'
        : 'bg-slate-50 border-slate-300 text-slate-900 focus:border-brand-500';

  const textColor = isDark ? 'text-white' : 'text-slate-900';
  const subTextColor = isDark ? 'text-slate-400' : 'text-slate-500';

  const handlePrintReport = () => {
    try {
      setIsGenerating(true);
      printFeeInstallmentsReport(bookings, users, seats, reportOptions);
      setTimeout(() => {
        setIsGenerating(false);
        onClose();
      }, 600);
    } catch (err) {
      console.error('Report print failed:', err);
      setIsGenerating(false);
    }
  };

  const handleDownloadJpg = async () => {
    const el = document.getElementById('installment-report-preview-container');
    if (!el) return;
    try {
      setIsGeneratingJpg(true);
      await generateFeeInstallmentsJpg(el);
      setTimeout(() => {
        setIsGeneratingJpg(false);
      }, 500);
    } catch (err) {
      console.error('JPG report export failed:', err);
      setIsGeneratingJpg(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[140] bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
      <div 
        className={`w-full max-w-xl rounded-2xl sm:rounded-3xl border shadow-2xl overflow-hidden ${cardBg} my-auto animate-in fade-in zoom-in-95 duration-200`}
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-white/10 flex items-center justify-between bg-gradient-to-r from-amber-500/10 via-amber-500/5 to-transparent">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500 text-slate-950 flex items-center justify-center font-black shadow-md shadow-amber-500/20 shrink-0">
              <FileText className="w-5 h-5" />
            </div>
            <div>
              <h3 className={`text-base sm:text-lg font-black ${textColor}`}>
                {isMember 
                  ? 'मेरी किश्त व बकाया रिपोर्ट (My Fee & Installment Report)'
                  : 'किश्त व बकाया रिपोर्ट प्रिंट करें (Print Statement)'
                }
              </h3>
              <p className={`text-xs ${subTextColor}`}>
                {isMember
                  ? 'अपनी फीस किश्तों एवं बकाया राशि का आधिकारिक स्टेटमेंट डायरेक्ट प्रिंट या JPG सेव करें'
                  : 'दिनांक सीमा एवं प्रबंधक के अनुसार फ़िल्टर कर आधिकारिक रिपोर्ट सीधे प्रिंट करें'
                }
              </p>
            </div>
          </div>
          <button 
            type="button" 
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-white/10 transition-all cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Body */}
        <div className="p-4 sm:p-5 space-y-4 max-h-[75vh] overflow-y-auto">
          {/* 1. Date Range Filter */}
          <div className="space-y-2">
            <label className={`text-xs font-black uppercase tracking-wider flex items-center gap-1.5 ${textColor}`}>
              <Calendar className="w-3.5 h-3.5 text-amber-500" />
              <span>दिनांक सीमा फ़िल्टर (Date Range Filter)</span>
            </label>
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
              {[
                { id: 'ALL', label: 'सभी (All)' },
                { id: 'TODAY', label: 'आज (Today)' },
                { id: 'YESTERDAY', label: 'कल (Yesterday)' },
                { id: 'WEEK', label: '7 दिन (Week)' },
                { id: 'MONTH', label: '30 दिन (Month)' },
                { id: 'CUSTOM', label: 'कस्टम तारीख' }
              ].map(opt => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setDateRange(opt.id as any)}
                  className={`py-2 px-1.5 rounded-xl text-[10px] sm:text-xs font-black transition-all border text-center cursor-pointer ${
                    dateRange === opt.id
                      ? 'bg-amber-500 border-amber-500 text-slate-950 shadow-md shadow-amber-500/20'
                      : `${inputBg} text-slate-400 hover:text-white`
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {/* Custom Date Pickers */}
            {dateRange === 'CUSTOM' && (
              <div className="grid grid-cols-2 gap-2 pt-1 animate-in fade-in duration-150">
                <div>
                  <span className={`text-[10px] font-bold ${subTextColor} block mb-1`}>आरंभ तारीख (From):</span>
                  <input
                    type="date"
                    value={customStartDate}
                    onChange={e => setCustomStartDate(e.target.value)}
                    className={`w-full p-2 rounded-xl text-xs font-bold border outline-none ${inputBg}`}
                  />
                </div>
                <div>
                  <span className={`text-[10px] font-bold ${subTextColor} block mb-1`}>अंतिम तारीख (To):</span>
                  <input
                    type="date"
                    value={customEndDate}
                    onChange={e => setCustomEndDate(e.target.value)}
                    className={`w-full p-2 rounded-xl text-xs font-bold border outline-none ${inputBg}`}
                  />
                </div>
              </div>
            )}
          </div>

          {/* 2. Manager Filter & Status Filter Row */}
          <div className={`grid grid-cols-1 ${!isMember ? 'sm:grid-cols-2' : ''} gap-3`}>
            {/* Manager Filter */}
            {!isMember && (
              <div className="space-y-1.5">
                <label className={`text-xs font-black uppercase tracking-wider flex items-center gap-1.5 ${textColor}`}>
                  <UserCheck className="w-3.5 h-3.5 text-blue-400" />
                  <span>प्रबंधक / व्यवस्थापक (Manager Filter)</span>
                </label>
                <select
                  value={managerFilter}
                  onChange={e => setManagerFilter(e.target.value)}
                  className={`w-full p-2.5 rounded-xl text-xs font-black border outline-none cursor-pointer ${inputBg}`}
                >
                  <option value="ALL">सभी प्रबंधक (All Managers)</option>
                  {managers.map((mgr, idx) => (
                    <option key={`${mgr.id}-${idx}`} value={mgr.id}>
                      {mgr.name} ({mgr.role})
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* Status Filter */}
            <div className="space-y-1.5">
              <label className={`text-xs font-black uppercase tracking-wider flex items-center gap-1.5 ${textColor}`}>
                <Filter className="w-3.5 h-3.5 text-amber-400" />
                <span>खाता स्थिति (Account Status)</span>
              </label>
              <select
                value={statusFilter}
                onChange={e => setStatusFilter(e.target.value as any)}
                className={`w-full p-2.5 rounded-xl text-xs font-black border outline-none cursor-pointer ${inputBg}`}
              >
                <option value="ALL">सभी खाते (All Records)</option>
                <option value="DUE_ONLY">केवल बकाया वाले (Pending Due Only)</option>
                <option value="OVERDUE_ONLY">केवल समय सीमा पार (Overdue Accounts Only)</option>
                <option value="PAID_FULL">केवल पूर्ण चुकता (Paid in Full Only)</option>
              </select>
            </div>
          </div>

          {/* 3. Cabin Filter */}
          {!isMember && availableCabins.length > 0 && (
            <div className="space-y-1.5">
              <label className={`text-xs font-black uppercase tracking-wider flex items-center gap-1.5 ${textColor}`}>
                <Building2 className="w-3.5 h-3.5 text-purple-400" />
                <span>केबिन फ़िल्टर (Cabin Filter)</span>
              </label>
              <select
                value={cabinFilter}
                onChange={e => setCabinFilter(e.target.value)}
                className={`w-full p-2.5 rounded-xl text-xs font-black border outline-none cursor-pointer ${inputBg}`}
              >
                <option value="ALL">सभी केबिन (All Cabins)</option>
                {availableCabins.map(cab => (
                  <option key={cab} value={cab}>
                    {cab.startsWith('CABIN') ? cab : `Cabin ${cab}`}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* 4. Live Summary Card (Sci-Fi Financial Preview & Dossier Node) */}
          <div 
            id="installment-report-preview-container"
            className={`p-4 rounded-2xl border ${isDark ? 'bg-[#080d1a] border-cyan-500/30 text-white' : 'bg-slate-900 border-cyan-500/40 text-white'} space-y-3 relative overflow-hidden shadow-xl`}
          >
            {/* Tech grid overlay & corner calibration marks */}
            <div className="absolute top-1.5 left-2 text-[8px] font-mono text-cyan-400/60 select-none">
              [+ SYS.DOSSIER.PREVIEW +]
            </div>
            <div className="absolute top-1.5 right-2 text-[8px] font-mono text-amber-400/60 select-none">
              SEC-LVL: FINANCIAL
            </div>

            <div className="flex items-center justify-between pt-2">
              <div className="flex items-center gap-2">
                <Terminal className="w-3.5 h-3.5 text-cyan-400" />
                <span className="text-[11px] font-black uppercase tracking-wider text-cyan-300 font-mono">
                  वित्तीय टेलीमेट्री बहीखाता (Dossier Telemetry)
                </span>
              </div>
              <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-md bg-cyan-500/15 text-cyan-300 border border-cyan-500/30">
                {filtered.length} RECORDS ACTIVE
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center pt-1">
              <div className="p-2.5 rounded-xl bg-white/5 border border-white/10">
                <span className="text-[8.5px] font-mono uppercase text-slate-400 block">कुल कोर्स फीस</span>
                <span className="text-xs sm:text-sm font-black text-white font-mono">
                  ₹{summary.totalCourseFee.toLocaleString('en-IN')}
                </span>
              </div>
              <div className="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30">
                <span className="text-[8.5px] font-mono uppercase text-emerald-400 block">अब तक जमा</span>
                <span className="text-xs sm:text-sm font-black text-emerald-300 font-mono">
                  ₹{summary.totalCollected.toLocaleString('en-IN')}
                </span>
              </div>
              <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30">
                <span className="text-[8.5px] font-mono uppercase text-rose-400 block">कुल शेष बकाया</span>
                <span className="text-xs sm:text-sm font-black text-rose-300 font-mono">
                  ₹{summary.totalRemainingDue.toLocaleString('en-IN')}
                </span>
              </div>
              <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30">
                <span className="text-[8.5px] font-mono uppercase text-amber-400 block">समय सीमा पार</span>
                <span className="text-xs sm:text-sm font-black text-amber-300 font-mono">
                  {summary.overdueCount} खाते
                </span>
              </div>
            </div>

            <div className="flex items-center justify-between text-[8px] font-mono text-slate-400 pt-1 border-t border-white/10">
              <span>AUTH-VERIFIED: SHA256-HASH</span>
              <span>SUPER 100 FINANCIAL INTELLIGENCE</span>
            </div>
          </div>
        </div>

        {/* Modal Footer Actions */}
        <div className="p-4 sm:p-5 border-t border-white/10 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5 bg-black/20">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 rounded-xl border border-white/10 hover:bg-white/5 text-slate-400 text-xs font-bold text-center cursor-pointer transition-all"
          >
            रद्द करें (Cancel)
          </button>

          <div className="flex flex-col sm:flex-row items-center gap-2">
            {/* JPG Report Button */}
            <button
              type="button"
              disabled={isGeneratingJpg || filtered.length === 0}
              onClick={handleDownloadJpg}
              className="w-full sm:w-auto px-4 py-2.5 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-500/50 text-cyan-300 font-black text-xs flex items-center justify-center gap-2 cursor-pointer transition-all active:scale-95 disabled:opacity-50"
              title="Download High-Res Sci-Fi JPG Snapshot"
            >
              {isGeneratingJpg ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin text-cyan-400" />
                  <span>JPG तैयार हो रहा है...</span>
                </>
              ) : (
                <>
                  <ImageIcon className="w-4 h-4 text-cyan-400" />
                  <span>डाउनलोड JPG रिपोर्ट</span>
                </>
              )}
            </button>

            {/* Direct Print Report Button */}
            <button
              type="button"
              disabled={isGenerating || filtered.length === 0}
              onClick={handlePrintReport}
              className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 font-black text-xs flex items-center justify-center gap-2 shadow-lg shadow-amber-500/25 cursor-pointer transition-all active:scale-95"
            >
              {isGenerating ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  <span>प्रिंट खुल रहा है...</span>
                </>
              ) : (
                <>
                  <Printer className="w-4 h-4" />
                  <span>रिपोर्ट प्रिंट करें ({filtered.length})</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
