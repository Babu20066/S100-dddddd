import React from 'react';
import { 
  AlertTriangle, Trash2, X, Loader2, ArrowRight, 
  User, Calendar, CreditCard, Receipt, ShieldAlert, Sparkles
} from 'lucide-react';
import { AppTheme } from '../../UI';

export interface DeleteInstallmentModalData {
  bookingId: string;
  installmentId: string;
  installmentNumber?: number;
  installmentAmount: number;
  memberName: string;
  memberPhone?: string;
  seatNumber?: string;
  paymentMode?: string;
  paidDate?: string;
  receiptNo?: string;
  notes?: string;
  currentDue: number;
}

interface DeleteInstallmentConfirmModalProps {
  isOpen: boolean;
  data: DeleteInstallmentModalData | null;
  onClose: () => void;
  onConfirm: () => Promise<void> | void;
  isDeleting: boolean;
  theme: AppTheme;
}

export const DeleteInstallmentConfirmModal: React.FC<DeleteInstallmentConfirmModalProps> = ({
  isOpen,
  data,
  onClose,
  onConfirm,
  isDeleting,
  theme
}) => {
  if (!isOpen || !data) return null;

  const isLuxury = theme === 'LUXURY';
  const isRoyal = theme === 'ROYAL';
  const isDark = theme === 'DARK' || isLuxury || isRoyal;

  const cardBg = isLuxury
    ? 'bg-neutral-900 border-amber-500/30 text-white'
    : isRoyal
      ? 'bg-[#051129] border-[#D4AF37]/40 text-amber-100'
      : isDark
        ? 'bg-zinc-900 border-zinc-700 text-white'
        : 'bg-white border-slate-200 text-slate-800';

  const newDueAmount = (data.currentDue || 0) + (data.installmentAmount || 0);

  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-in fade-in duration-200">
      <div 
        className={`w-full max-w-lg rounded-3xl border shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200 ${cardBg}`}
        onClick={e => e.stopPropagation()}
      >
        {/* Header Ribbon */}
        <div className="p-5 bg-rose-500/10 border-b border-rose-500/20 flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-rose-500 text-white flex items-center justify-center shadow-lg shadow-rose-500/30 shrink-0">
              <ShieldAlert className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-base sm:text-lg font-black text-rose-500">
                किश्त हटाने की पुष्टि (Confirm Delete Installment)
              </h3>
              <p className="text-xs text-rose-400/90 font-medium">
                गलती से दर्ज की गई किश्त को रिकॉर्ड से स्थायी रूप से हटाएं
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={isDeleting}
            onClick={onClose}
            className="p-1.5 rounded-xl hover:bg-rose-500/20 text-rose-300 hover:text-white transition-all cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 sm:p-6 space-y-4">
          {/* Member Details Box */}
          <div className={`p-3.5 rounded-2xl border ${isDark ? 'bg-black/30 border-white/10' : 'bg-slate-50 border-slate-200'} space-y-2`}>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <div className="w-7 h-7 rounded-lg bg-amber-500/20 text-amber-500 flex items-center justify-center font-black text-xs shrink-0">
                  <User className="w-4 h-4" />
                </div>
                <div className="truncate">
                  <span className="text-xs font-black block truncate">{data.memberName}</span>
                  {data.memberPhone && (
                    <span className="text-[10px] text-slate-400 font-mono">{data.memberPhone}</span>
                  )}
                </div>
              </div>

              {data.seatNumber && (
                <span className="px-2.5 py-1 rounded-xl text-xs font-black bg-amber-500/15 text-amber-400 border border-amber-500/30 shrink-0">
                  सीट #{data.seatNumber}
                </span>
              )}
            </div>

            {/* Installment Record Summary */}
            <div className="grid grid-cols-2 gap-2 pt-2 border-t border-white/5 text-xs">
              <div className="space-y-0.5">
                <span className="text-[10px] font-bold text-slate-400 block uppercase">हटाई जाने वाली किश्त</span>
                <span className="font-black text-rose-400 text-sm">
                  ₹{data.installmentAmount.toLocaleString()}
                </span>
                {data.installmentNumber && (
                  <span className="text-[10px] text-slate-400 ml-1.5 font-bold">
                    (किश्त #{data.installmentNumber})
                  </span>
                )}
              </div>

              <div className="space-y-0.5 text-right">
                <span className="text-[10px] font-bold text-slate-400 block uppercase">भुगतान माध्यम & तारीख</span>
                <span className="font-bold text-slate-200">
                  {data.paymentMode || 'CASH'}
                </span>
                <span className="text-[10px] text-slate-400 block">
                  {data.paidDate || 'N/A'}
                </span>
              </div>
            </div>

            {data.receiptNo && (
              <div className="text-[10px] text-slate-400 pt-1 flex items-center gap-1 font-mono">
                <Receipt className="w-3 h-3" />
                <span>रसीद क्र: #{data.receiptNo}</span>
              </div>
            )}

            {data.notes && (
              <div className="p-2 rounded-xl bg-black/20 text-[11px] italic text-slate-400 border border-white/5">
                "{data.notes}"
              </div>
            )}
          </div>

          {/* Financial Calculation Impact Box */}
          <div className={`p-3.5 rounded-2xl border ${
            isDark ? 'bg-amber-500/10 border-amber-500/30' : 'bg-amber-50 border-amber-200'
          }`}>
            <span className="text-[10px] font-black uppercase tracking-wider text-amber-400 block mb-2">
              बकाया खाते पर वित्तीय प्रभाव (Financial Impact):
            </span>

            <div className="flex items-center justify-between gap-2 text-xs font-bold">
              <div className="text-center flex-1">
                <span className="text-[10px] text-slate-400 block">वर्तमान बकाया</span>
                <span className="text-slate-300 font-black text-sm">₹{data.currentDue.toLocaleString()}</span>
              </div>

              <div className="text-rose-400 font-black text-xs flex items-center gap-0.5">
                + ₹{data.installmentAmount.toLocaleString()}
                <ArrowRight className="w-3.5 h-3.5 inline ml-1 text-slate-400" />
              </div>

              <div className="text-center flex-1">
                <span className="text-[10px] text-rose-400 block font-black">नया शेष बकाया (New Due)</span>
                <span className="text-rose-400 font-black text-sm">₹{newDueAmount.toLocaleString()}</span>
              </div>
            </div>
          </div>

          {/* Warning Callout */}
          <div className="p-3 rounded-2xl bg-rose-500/10 border border-rose-500/30 flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
            <p className="text-xs text-rose-300 font-medium leading-relaxed">
              <strong>चेतावनी:</strong> यह किश्त स्थायी रूप से हट जाएगी। छात्र का बकाया ₹{data.installmentAmount.toLocaleString()} बढ़ जाएगा और भुगतान लेजर से यह प्रविष्टि हट जाएगी।
            </p>
          </div>
        </div>

        {/* Action Buttons Footer */}
        <div className={`p-4 sm:p-5 border-t flex items-center justify-end gap-3 ${
          isDark ? 'bg-black/30 border-white/10' : 'bg-slate-50 border-slate-200'
        }`}>
          <button
            type="button"
            disabled={isDeleting}
            onClick={onClose}
            className="px-4 py-2.5 rounded-xl border border-white/10 hover:bg-white/5 text-xs font-bold text-slate-300 hover:text-white transition-all cursor-pointer disabled:opacity-50"
          >
            रद्द करें (Cancel)
          </button>

          <button
            type="button"
            disabled={isDeleting}
            onClick={onConfirm}
            className="px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-black text-xs transition-all flex items-center gap-2 shadow-lg shadow-rose-600/30 cursor-pointer disabled:opacity-50"
          >
            {isDeleting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                <span>हटाई जा रही है...</span>
              </>
            ) : (
              <>
                <Trash2 className="w-4 h-4 shrink-0" />
                <span>हाँ, किश्त हटाएं (Confirm Delete)</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
export default DeleteInstallmentConfirmModal;
