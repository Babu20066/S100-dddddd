import React, { useState } from 'react';
import { 
  ArrowLeftRight, ArrowRight, ArrowDown, User as UserIcon, Trash2, 
  Clock, Shield, IndianRupee, HardDrive, Check, Copy, X, 
  AlertTriangle, SlidersHorizontal, Share2, Info, ChevronDown, 
  ChevronUp, ExternalLink, Sparkles, CheckCircle2, FileText, Smartphone
} from 'lucide-react';
import { Log, User, Booking, Seat, LogFieldDiff } from '../../types';
import { formatValueForDisplay, safeParseJson } from '../utils/auditDiffEngine';

export const FIELD_HINDI_MAP: Record<string, string> = {
  name: 'सदस्य का नाम (Full Name)',
  phone: 'मोबाइल नंबर (Mobile Number)',
  pin: 'सुरक्षा पिन (Security PIN)',
  password: 'लॉगिन पासवर्ड (Password)',
  role: 'अधिकार / भूमिका (Role)',
  status: 'खाता स्थिति (Account Status)',
  amount: 'कुल फ़ीस राशि (Fee Amount)',
  totalFeeAmount: 'कुल कोर्स/प्लान शुल्क (Total Plan Fee)',
  paidAmount: 'जमा की गई राशि (Paid Amount)',
  dueAmount: 'बकाया शुल्क (Pending Due)',
  slotTime: 'स्लॉट समय (Slot Time)',
  shiftType: 'शिफ्ट प्रकार (Shift Type)',
  memberstypetp: 'सदस्यता प्रकार (Membership Type)',
  bookingType: 'बुकिंग श्रेणी (Booking Category)',
  startDate: 'शुरुआत तिथि (Start Date)',
  endDate: 'समाप्ति तिथि (End Date)',
  seatId: 'सीट आईडी (Seat ID)',
  seatNumber: 'सीट संख्या (Seat Number)',
  cabinId: 'केबिन / जोन (Cabin)',
  receiptNo: 'रसीद नंबर (Receipt #)',
  receiptstatus: 'रसीद स्थिति (Receipt Status)',
  paymentMode: 'भुगतान माध्यम (Payment Mode)',
  cashAmount: 'नकद भुगतान (Cash ₹)',
  onlineAmount: 'ऑनलाइन भुगतान (UPI ₹)',
  hasInstallments: 'किस्त सुविधा (Installment Plan)',
  installmentStatus: 'किस्त स्थिति (Installment Status)',
  nextDueDate: 'अगली देय तिथि (Next Due Date)',
  discount: 'छूट राशि (Discount ₹)',
  fatherName: 'पिता का नाम (Father Name)',
  address: 'स्थानीय पता (Address)',
  aadhar: 'आधार नंबर (Aadhar)',
  gender: 'लिंग (Gender)',
  bloodGroup: 'ब्लड ग्रुप (Blood Group)',
  emergencyContact: 'आपातकालीन नंबर (Emergency Contact)',
  examTarget: 'तैयारी लक्ष्य (Exam Target)',
  isLocked: 'सीट लॉक स्थिति (Lock Status)',
  assignedTo: 'आवंटित सदस्य (Assigned To)',
  libraryName: 'लाइब्रेरी का नाम (Library Name)',
  monthlyFee: 'मासिक शुल्क (Monthly Fee)',
  qrAttendanceEnabled: 'QR अटेंडेंस (QR Active)'
};

export const getFieldHindiLabel = (field: string, defaultLabel: string): string => {
  if (FIELD_HINDI_MAP[field]) return FIELD_HINDI_MAP[field];
  return defaultLabel;
};

// Format clean timestamp
export const formatMobileDateTime = (isoStr: string) => {
  if (!isoStr) return 'N/A';
  try {
    const d = new Date(isoStr);
    return d.toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true
    });
  } catch {
    return isoStr;
  }
};

// Calculate friendly time ago
export const getTimeAgo = (isoStr: string) => {
  try {
    const ms = Date.now() - new Date(isoStr).getTime();
    const mins = Math.floor(ms / (1000 * 60));
    if (mins < 1) return 'अभी-अभी (Just now)';
    if (mins < 60) return `${mins} मिनट पहले`;
    const hours = Math.floor(mins / 60);
    if (hours < 24) return `${hours} घंटे पहले`;
    const days = Math.floor(hours / 24);
    return `${days} दिन पहले`;
  } catch {
    return '';
  }
};

interface MobileComparisonCardProps {
  log: any;
  onOpenDetails: (log: any) => void;
  onCopySummary: (text: string, id: string) => void;
  copiedId: string | null;
  onDeleteLog?: (log: any) => void;
}

export const MobileComparisonCard: React.FC<MobileComparisonCardProps> = ({
  log,
  onOpenDetails,
  onCopySummary,
  copiedId,
  onDeleteLog
}) => {
  const [isExpanded, setIsExpanded] = useState(false);
  const hasDiff = log.parsedDiff?.hasDiff;
  const changedFields: LogFieldDiff[] = log.parsedDiff?.changedFields || [];
  const isDeleted = log.parsedDiff?.isDeleted;

  // Max fields to show before "+X more"
  const visibleFields = isExpanded ? changedFields : changedFields.slice(0, 2);

  // Quick summary string for sharing
  const summaryText = `[ऑडिट रिकॉर्ड] ${log.action}
लक्ष्य: ${log.targetName || 'N/A'}
किसने बदला: ${log.userIdname || log.userId}
समय: ${formatMobileDateTime(log.timestamp)}
बदलाव:
${changedFields.map(cf => `• ${cf.fieldLabel}: [पहले: ${formatValueForDisplay(cf.field, cf.oldValue)}] ➔ [अब: ${formatValueForDisplay(cf.field, cf.newValue)}]`).join('\n')}`;

  return (
    <div 
      id={`mobile-audit-card-${log.id}`}
      className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs hover:shadow-md transition-all overflow-hidden flex flex-col justify-between"
    >
      {/* 1. TOP STRIP: Category, Time & Operator */}
      <div className="p-3.5 bg-slate-50/80 dark:bg-slate-800/40 border-b border-slate-100 dark:border-slate-800/80 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className={`p-1.5 rounded-xl ${log.meta.iconColor} shrink-0`}>
            <log.meta.icon className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className={`text-[9px] font-black uppercase px-2 py-0.5 rounded-md border ${log.meta.badgeColor}`}>
                {log.meta.category}
              </span>
              {hasDiff && changedFields.length > 0 && (
                <span className="text-[9px] font-black px-1.5 py-0.5 rounded bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300 font-mono">
                  {changedFields.length} बदलाव
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="text-right shrink-0">
          <span className="text-[10px] font-mono font-bold text-slate-500 dark:text-slate-400 block">
            {formatMobileDateTime(log.timestamp)}
          </span>
          <span className="text-[9px] font-bold text-blue-600 dark:text-blue-400">
            {getTimeAgo(log.timestamp)}
          </span>
        </div>
      </div>

      {/* 2. OPERATOR & TARGET STRIP */}
      <div className="px-3.5 pt-3 pb-2">
        <h3 className="text-xs sm:text-sm font-black text-slate-900 dark:text-white uppercase tracking-tight line-clamp-1">
          {log.action}
        </h3>
        
        <div className="mt-1.5 grid grid-cols-2 gap-2 bg-slate-100/60 dark:bg-slate-800/50 p-2.5 rounded-xl text-[11px]">
          <div>
            <span className="text-[9px] uppercase font-black tracking-wider text-slate-400 block">
              👤 किसने बदला (Operator)
            </span>
            <span className="font-extrabold text-slate-800 dark:text-slate-200 truncate block">
              {log.userIdname || log.userId || 'SYSTEM'}
            </span>
          </div>

          <div>
            <span className="text-[9px] uppercase font-black tracking-wider text-slate-400 block">
              🎯 लक्ष्य (Target Member)
            </span>
            <span className="font-extrabold text-blue-600 dark:text-blue-400 truncate block">
              {log.targetName || log.entityId || 'N/A'}
            </span>
          </div>
        </div>
      </div>

      {/* 3. 🌟 CORE COMPARISON SECTION: BEFORE (पहले) ➔ AFTER (अब) */}
      <div className="px-3.5 py-2 space-y-2.5">
        {hasDiff && changedFields.length > 0 ? (
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1">
                <ArrowLeftRight className="w-3 h-3 text-blue-500" />
                क्या बदलाव हुआ (Field Diff Matrix)
              </span>
              <span className="text-[9px] font-bold text-slate-400">
                पहले ➔ नया
              </span>
            </div>

            {visibleFields.map((cf, idx) => (
              <div 
                key={idx}
                className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80 space-y-1.5"
              >
                {/* Field Label */}
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-black text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-blue-600 dark:bg-blue-400 shrink-0"></span>
                    {getFieldHindiLabel(cf.field, cf.fieldLabel)}
                  </span>
                  <span className="text-[9px] font-mono text-slate-400 truncate max-w-[110px]">
                    {cf.field}
                  </span>
                </div>

                {/* 2-Column Responsive Before ➔ After Box */}
                <div className="grid grid-cols-2 gap-1.5 relative">
                  {/* BEFORE (पहले था) */}
                  <div className="p-2 rounded-lg bg-rose-50/90 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 flex flex-col justify-between">
                    <div className="flex items-center justify-between gap-1 mb-0.5">
                      <span className="text-[9px] font-black uppercase text-rose-700 dark:text-rose-400">
                        🔴 पहले था
                      </span>
                      <span className="text-[8px] font-mono text-rose-500 line-through">Old</span>
                    </div>
                    <div className="font-mono text-[11px] font-bold text-rose-900 dark:text-rose-200 break-all line-through decoration-rose-400/80 leading-tight">
                      {formatValueForDisplay(cf.field, cf.oldValue)}
                    </div>
                  </div>

                  {/* Arrow in middle */}
                  <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-5 h-5 rounded-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center shadow-2xs z-10 pointer-events-none text-slate-600 dark:text-slate-300">
                    <ArrowRight className="w-3 h-3 text-blue-600" />
                  </div>

                  {/* AFTER (अब लिखा है) */}
                  <div className="p-2 rounded-lg bg-emerald-50/90 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900/60 flex flex-col justify-between">
                    <div className="flex items-center justify-between gap-1 mb-0.5">
                      <span className="text-[9px] font-black uppercase text-emerald-700 dark:text-emerald-400">
                        🟢 अब लिखा है
                      </span>
                      <span className="text-[8px] font-mono text-emerald-600 bg-emerald-100 dark:bg-emerald-900/60 px-1 rounded">New</span>
                    </div>
                    <div className="font-mono text-[11px] font-black text-emerald-900 dark:text-emerald-200 break-all leading-tight">
                      {formatValueForDisplay(cf.field, cf.newValue)}
                    </div>
                  </div>
                </div>
              </div>
            ))}

            {/* Expand / Collapse Toggle if > 2 fields */}
            {changedFields.length > 2 && (
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  setIsExpanded(!isExpanded);
                }}
                className="w-full py-1 text-[10px] font-black text-blue-600 dark:text-blue-400 hover:underline flex items-center justify-center gap-1"
              >
                {isExpanded ? (
                  <>कम दिखाएं <ChevronUp className="w-3 h-3" /></>
                ) : (
                  <>+{changedFields.length - 2} और बदलाव देखें <ChevronDown className="w-3 h-3" /></>
                )}
              </button>
            )}
          </div>
        ) : isDeleted ? (
          <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 space-y-1">
            <div className="flex items-center gap-1.5 text-rose-700 dark:text-rose-400 text-[11px] font-black">
              <Trash2 className="w-3.5 h-3.5" />
              <span>रिकॉर्ड स्थायी रूप से हटाया गया (Record Purged)</span>
            </div>
            <p className="text-[10px] text-rose-600 dark:text-rose-300">
              यह डेटाबेस से सुरक्षित रूप से डिलीट कर दिया गया है। पुराना बैकअप संरक्षित है।
            </p>
          </div>
        ) : (
          <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700/60 text-[11px] text-slate-500 font-medium">
            {log.Discriptionoflogsinfulldetails || log.details || 'सिस्टम द्वारा लॉग दर्ज किया गया।'}
          </div>
        )}
      </div>

      {/* 4. BOTTOM ACTION BUTTONS */}
      <div className="p-3 bg-slate-50/60 dark:bg-slate-800/30 border-t border-slate-100 dark:border-slate-800 flex items-center gap-2">
        <button
          onClick={() => onOpenDetails(log)}
          className="flex-1 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-black text-xs shadow-xs transition-all flex items-center justify-center gap-1.5 active:scale-98"
        >
          <Smartphone className="w-3.5 h-3.5" />
          <span>पूर्ण विवरण व तुलना</span>
        </button>

        <button
          onClick={() => onCopySummary(summaryText, log.id)}
          className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 transition-all shrink-0"
          title="बदलाव सारांश कॉपी करें"
        >
          {copiedId === log.id ? (
            <Check className="w-4 h-4 text-emerald-600" />
          ) : (
            <Copy className="w-4 h-4" />
          )}
        </button>

        {onDeleteLog && (
          <button
            onClick={(e) => {
              e.stopPropagation();
              onDeleteLog(log);
            }}
            className="p-2 rounded-xl border border-rose-200 dark:border-rose-900/50 bg-rose-50/50 dark:bg-rose-950/20 hover:bg-rose-100 dark:hover:bg-rose-900/40 text-rose-600 dark:text-rose-400 transition-all shrink-0 active:scale-95"
            title="इस लॉग को डिलीट करें (Delete Log)"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        )}
      </div>
    </div>
  );
};

interface MobileDiffModalProps {
  isOpen: boolean;
  log: any | null;
  onClose: () => void;
  users: User[];
  seats: Seat[];
  bookings: Booking[];
  onCopyText: (text: string, id: string) => void;
  copiedField: string | null;
  onDeleteLog?: (log: any) => void;
}

export const MobileDiffModal: React.FC<MobileDiffModalProps> = ({
  isOpen,
  log,
  onClose,
  users,
  seats,
  bookings,
  onCopyText,
  copiedField,
  onDeleteLog
}) => {
  const [showJsonDiff, setShowJsonDiff] = useState(false);

  if (!isOpen || !log) return null;

  const hasDiff = log.parsedDiff?.hasDiff;
  const changedFields: LogFieldDiff[] = log.parsedDiff?.changedFields || [];
  const isDeleted = log.parsedDiff?.isDeleted;

  // Share summary handler
  const handleShare = async () => {
    const summary = `[ऑडिट रिपोर्ट] ${log.action}
लक्ष्य: ${log.targetName || 'N/A'}
किसने बदला: ${log.userIdname || log.userId}
समय: ${formatMobileDateTime(log.timestamp)}
बदलाव:
${changedFields.map(cf => `• ${cf.fieldLabel}: [पहले: ${formatValueForDisplay(cf.field, cf.oldValue)}] ➔ [अब: ${formatValueForDisplay(cf.field, cf.newValue)}]`).join('\n')}`;

    if (navigator.share) {
      try {
        await navigator.share({
          title: `Audit: ${log.action}`,
          text: summary
        });
      } catch {
        onCopyText(summary, 'modal-summary');
      }
    } else {
      onCopyText(summary, 'modal-summary');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200">
      <div 
        id="mobile-audit-diff-modal"
        className="bg-white dark:bg-slate-900 w-full sm:max-w-2xl max-h-[92vh] rounded-t-3xl sm:rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col overflow-hidden animate-in slide-in-from-bottom duration-300"
      >
        {/* Top Handle on Mobile */}
        <div className="sm:hidden w-12 h-1.5 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto my-2 shrink-0"></div>

        {/* Modal Header */}
        <div className="p-4 sm:p-5 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between gap-3 shrink-0 bg-slate-50/80 dark:bg-slate-800/60">
          <div className="flex items-start gap-3 min-w-0">
            <div className={`p-2.5 rounded-2xl ${log.meta.iconColor} shrink-0`}>
              <log.meta.icon className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap mb-1">
                <span className={`text-[10px] font-black uppercase px-2 py-0.5 rounded-md border ${log.meta.badgeColor}`}>
                  {log.meta.category}
                </span>
                <span className="text-[10px] font-mono font-bold text-slate-400">
                  ID: {log.id}
                </span>
              </div>
              <h2 className="text-base sm:text-lg font-black text-slate-900 dark:text-white uppercase tracking-tight truncate">
                {log.action}
              </h2>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-2 rounded-xl bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 text-slate-600 dark:text-slate-300 transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="p-4 sm:p-6 overflow-y-auto space-y-5 custom-scrollbar">
          
          {/* Metadata Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 bg-slate-100/70 dark:bg-slate-800/40 p-3 rounded-2xl border border-slate-200/60 dark:border-slate-800">
            <div>
              <span className="text-[9px] uppercase font-black tracking-wider text-slate-400 block">
                👤 किसने बदला (By)
              </span>
              <span className="text-xs font-black text-slate-800 dark:text-slate-100 truncate block">
                {log.userIdname || log.userId || 'SYSTEM'}
              </span>
            </div>

            <div>
              <span className="text-[9px] uppercase font-black tracking-wider text-slate-400 block">
                🎯 लक्ष्य (Target Entity)
              </span>
              <span className="text-xs font-black text-blue-600 dark:text-blue-400 truncate block">
                {log.targetName || log.entityId || 'N/A'}
              </span>
            </div>

            <div className="col-span-2 sm:col-span-1">
              <span className="text-[9px] uppercase font-black tracking-wider text-slate-400 block">
                ⏰ समय (Timestamp)
              </span>
              <span className="text-xs font-mono font-bold text-slate-700 dark:text-slate-300">
                {formatMobileDateTime(log.timestamp)}
              </span>
            </div>
          </div>

          {/* 🌟 BEFORE VS AFTER COMPARISON CARDS */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-black uppercase tracking-wider text-slate-900 dark:text-white flex items-center gap-1.5">
                <ArrowLeftRight className="w-4 h-4 text-blue-600" />
                फ़ील्ड दर फ़ील्ड तुलना (पहले क्या था ➔ अब क्या है)
              </h3>
              {changedFields.length > 0 && (
                <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 font-mono">
                  {changedFields.length} कुल बदलाव
                </span>
              )}
            </div>

            {hasDiff && changedFields.length > 0 ? (
              <div className="space-y-3">
                {changedFields.map((cf, idx) => (
                  <div 
                    key={idx}
                    className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 space-y-2.5 shadow-2xs"
                  >
                    {/* Field Header */}
                    <div className="flex items-center justify-between gap-2 border-b border-slate-200/60 dark:border-slate-700/60 pb-2">
                      <div className="flex items-center gap-2">
                        <span className="w-2.5 h-2.5 rounded-full bg-blue-600 dark:bg-blue-400"></span>
                        <span className="text-xs font-black text-slate-900 dark:text-white">
                          {getFieldHindiLabel(cf.field, cf.fieldLabel)}
                        </span>
                      </div>
                      <span className="text-[10px] font-mono text-slate-400 bg-white dark:bg-slate-900 px-2 py-0.5 rounded border border-slate-200 dark:border-slate-800">
                        {cf.field}
                      </span>
                    </div>

                    {/* Comparative View: Side-by-side on tablet/desktop, stacked on mobile */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 relative">
                      {/* BEFORE BOX */}
                      <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 space-y-1">
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] font-black uppercase text-rose-700 dark:text-rose-400 flex items-center gap-1">
                            🔴 पहले क्या था (Old / Previous)
                          </span>
                          <span className="text-[9px] font-mono text-rose-500 line-through">अमान्य</span>
                        </div>
                        <div className="font-mono text-xs font-bold text-rose-900 dark:text-rose-200 break-all line-through decoration-rose-500/80">
                          {formatValueForDisplay(cf.field, cf.oldValue)}
                        </div>
                      </div>

                      {/* Transition Arrow */}
                      <div className="hidden sm:flex absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-6 h-6 rounded-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 items-center justify-center shadow-xs z-10 text-slate-500">
                        <ArrowRight className="w-3.5 h-3.5 text-blue-600" />
                      </div>

                      {/* AFTER BOX */}
                      <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900/60 space-y-1">
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] font-black uppercase text-emerald-700 dark:text-emerald-400 flex items-center gap-1">
                            🟢 अब क्या लिखा है (New / Updated)
                          </span>
                          <span className="text-[9px] font-mono text-emerald-700 bg-emerald-100 dark:bg-emerald-900/60 px-1.5 py-0.2 rounded font-bold">सक्रिय</span>
                        </div>
                        <div className="font-mono text-xs font-black text-emerald-900 dark:text-emerald-200 break-all">
                          {formatValueForDisplay(cf.field, cf.newValue)}
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : isDeleted ? (
              <div className="p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 space-y-2">
                <div className="flex items-center gap-2 text-rose-700 dark:text-rose-300 font-black text-xs">
                  <Trash2 className="w-4 h-4" />
                  <span>यह पूरा रिकॉर्ड डेटाबेस से हटा दिया गया है</span>
                </div>
                <p className="text-xs text-rose-600 dark:text-rose-400">
                  हटाए गए रिकॉर्ड का विवरण नीचे तकनीकी पेलोड में सुरक्षित है ताकि ऑडिट में कोई नुकसान न हो।
                </p>
              </div>
            ) : (
              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-center">
                <p className="text-xs font-bold text-slate-500">
                  इस एक्शन में कोई व्यक्तिगत फ़ील्ड बदलाव दर्ज नहीं हुआ (जैसे सामान्य लॉगिन या स्कैन)।
                </p>
              </div>
            )}
          </div>

          {/* Narrative / Description */}
          <div className="space-y-2">
            <h4 className="text-xs font-black uppercase tracking-wider text-slate-900 dark:text-white flex items-center gap-1.5">
              <FileText className="w-3.5 h-3.5 text-blue-600" />
              सिस्टम विवरण (Detailed Narrative)
            </h4>
            <div className="p-3.5 rounded-2xl bg-blue-50/50 dark:bg-slate-800/40 border border-blue-200/60 dark:border-slate-700 space-y-2 text-xs">
              {log.Discriptionoflogsinfulldetails && (
                <p className="font-bold text-slate-800 dark:text-slate-200 leading-relaxed">
                  {log.Discriptionoflogsinfulldetails}
                </p>
              )}
              <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400 pt-2 border-t border-blue-200/40 dark:border-slate-700 break-all">
                {log.details}
              </div>
            </div>
          </div>

          {/* Raw Sheet Payload Diff (Collapsible) */}
          {(log.olddetails || log.newupdatedetails || log.deletedBooking) && (
            <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-800">
              <button
                onClick={() => setShowJsonDiff(!showJsonDiff)}
                className="w-full flex items-center justify-between text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-300 py-1"
              >
                <span className="flex items-center gap-1.5">
                  <SlidersHorizontal className="w-3.5 h-3.5 text-purple-600" />
                  तकनीकी डेटा पेलोड (Raw Sheet Diff)
                </span>
                {showJsonDiff ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
              </button>

              {showJsonDiff && (
                <div className="grid grid-cols-1 gap-2 pt-2">
                  <div className="p-3 rounded-xl bg-slate-950 text-slate-200 font-mono text-[10px] max-h-48 overflow-y-auto custom-scrollbar">
                    <div className="text-rose-400 font-black mb-1">PREVIOUS STATE (OLD):</div>
                    <pre className="whitespace-pre-wrap">
                      {log.olddetails || log.deletedBooking ? JSON.stringify(safeParseJson(log.olddetails || log.deletedBooking), null, 2) : 'No previous state'}
                    </pre>
                  </div>

                  <div className="p-3 rounded-xl bg-slate-950 text-slate-200 font-mono text-[10px] max-h-48 overflow-y-auto custom-scrollbar">
                    <div className="text-emerald-400 font-black mb-1">UPDATED STATE (NEW):</div>
                    <pre className="whitespace-pre-wrap">
                      {log.newupdatedetails ? JSON.stringify(safeParseJson(log.newupdatedetails), null, 2) : (log.deletedBooking ? 'RECORD_PURGED' : 'No new state')}
                    </pre>
                  </div>
                </div>
              )}
            </div>
          )}

        </div>

        {/* Modal Bottom Actions */}
        <div className="p-3.5 sm:p-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/80 flex items-center gap-2.5 shrink-0">
          {onDeleteLog && (
            <button
              onClick={() => {
                onDeleteLog(log);
                onClose();
              }}
              className="py-2.5 px-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-900/60 font-black text-xs transition-colors flex items-center gap-1.5 active:scale-95 shrink-0"
              title="इस ऑडिट लॉग को हटाएं"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>डिलीट</span>
            </button>
          )}

          <button
            onClick={handleShare}
            className="flex-1 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-black text-xs shadow-xs transition-all flex items-center justify-center gap-1.5"
          >
            {copiedField === 'modal-summary' ? (
              <>
                <Check className="w-3.5 h-3.5" />
                <span>कॉपी हो गया!</span>
              </>
            ) : (
              <>
                <Share2 className="w-3.5 h-3.5" />
                <span>शेयर / कॉपी करें</span>
              </>
            )}
          </button>

          <button
            onClick={onClose}
            className="py-2.5 px-5 rounded-xl bg-slate-200 dark:bg-slate-700 hover:bg-slate-300 text-slate-800 dark:text-slate-200 font-black text-xs transition-colors"
          >
            बंद करें
          </button>
        </div>

      </div>
    </div>
  );
};
