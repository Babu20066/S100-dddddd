import React, { useState, useEffect, useMemo } from 'react';
import { 
  X, MessageCircle, Send, Copy, Check, Sparkles, RefreshCw, 
  Phone, User as UserIcon, Coins, Calendar, FileText, ShieldCheck
} from 'lucide-react';
import { Booking, User, Seat, FeeInstallmentItem } from '../../types';
import { AppTheme, formatIST } from '../../UI';
import { formatCleanSeatNumber } from '../utils/seatHelper';
import { getBookingInstallmentBreakdown } from '../utils/bookingHelper';
import {
  getStoredWhatsAppTemplates,
  DEFAULT_WHATSAPP_TEMPLATES,
  compileWhatsAppTemplate,
  EVENT_WHATSAPP_TEMPLATES_UPDATED
} from '../utils/whatsappHelper';
import { MockDb } from '../../services/mockDb';

interface InstallmentWhatsAppDispatchModalProps {
  isOpen: boolean;
  onClose: () => void;
  booking: Booking;
  user?: User;
  seat?: Seat;
  theme: AppTheme;
  customInstallment?: FeeInstallmentItem;
  mode?: 'AUTO' | 'COMPLETED' | 'DUE_REMINDER' | 'SINGLE_INSTALLMENT';
}

export const InstallmentWhatsAppDispatchModal: React.FC<InstallmentWhatsAppDispatchModalProps> = ({
  isOpen,
  onClose,
  booking,
  user,
  seat,
  theme,
  customInstallment,
  mode = 'AUTO'
}) => {
  const isLuxury = theme === 'LUXURY';
  const isRoyal = theme === 'ROYAL';
  const isDark = theme === 'DARK' || isLuxury || isRoyal;

  const totalFee = Number(booking.totalFeeAmount || booking.amount || 0);
  const paidAmount = Number(booking.paidAmount || 0);
  const dueAmount = Number(booking.dueAmount || 0);
  const isCompleted = dueAmount <= 0;

  // Phone state
  const rawPhone = user?.phone ? String(user.phone).replace(/\D/g, '') : '';
  const initialPhone = rawPhone.length === 10 ? rawPhone : (rawPhone.startsWith('91') && rawPhone.length === 12 ? rawPhone.slice(2) : rawPhone);
  const [recipientPhone, setRecipientPhone] = useState(initialPhone);
  const [isCopied, setIsCopied] = useState(false);

  // Helper to generate the default rich message (honoring customized user templates if edited)
  const generateDefaultMessage = (): string => {
    const seatLabel = seat ? formatCleanSeatNumber(seat.seatNumber) : (booking.seatId || 'N/A');
    const cabinLabel = seat?.cabinId ? `Cabin ${seat.cabinId}` : 'General Hall';
    const memberName = user?.name || 'साथी (Student)';
    const cleanReceiptNo = booking.receiptNo || booking.id;
    const settings = MockDb.getSettings();
    const libraryName = (settings?.app_name || 'SUPER 100 LIBRARY').toUpperCase();
    const helpline = settings?.owner_contact_phone || '9876543210';
    const portalLink = settings?.Sharelink || window.location.origin;

    // Dates
    const startStr = booking.startDate ? formatIST(booking.startDate, { dateOnly: true }) : 'N/A';
    const endStr = booking.endDate ? formatIST(booking.endDate, { dateOnly: true }) : 'N/A';
    const dueStr = booking.nextDueDate ? formatIST(booking.nextDueDate, { dateOnly: true }) : 'निर्धारित नहीं (N/A)';
    const breakdown = getBookingInstallmentBreakdown(booking);

    // Check if user customized installment templates in CustomizationMasterHub
    const stored = getStoredWhatsAppTemplates();
    if (mode === 'SINGLE_INSTALLMENT' && customInstallment) {
      const instAmt = Number(customInstallment.paidAmount || customInstallment.amount || 0);
      if (stored.feeInstallmentReceipt && stored.feeInstallmentReceipt.trim() !== DEFAULT_WHATSAPP_TEMPLATES.feeInstallmentReceipt.trim()) {
        return compileWhatsAppTemplate(stored.feeInstallmentReceipt, {
          libraryName,
          name: memberName,
          amount: instAmt.toLocaleString(),
          receiptNo: `#${customInstallment.receiptNo || cleanReceiptNo}`,
          seatNumber: seatLabel,
          cabin: cabinLabel,
          paymentMode: customInstallment.paymentMode || 'CASH',
          totalFee: totalFee.toLocaleString(),
          paidTillDate: paidAmount.toLocaleString(),
          installmentBreakdown: breakdown.expression || paidAmount.toLocaleString(),
          dueAmount: dueAmount.toLocaleString(),
          nextDueDate: dueStr,
          helpline,
          portalLink
        });
      }
    } else if (dueAmount > 0 && stored.installmentReminder && stored.installmentReminder.trim() !== DEFAULT_WHATSAPP_TEMPLATES.installmentReminder.trim()) {
      return compileWhatsAppTemplate(stored.installmentReminder, {
        libraryName,
        name: memberName,
        seatNumber: seatLabel,
        cabin: cabinLabel,
        totalFee: totalFee.toLocaleString(),
        paidTillDate: paidAmount.toLocaleString(),
        installmentBreakdown: breakdown.expression || paidAmount.toLocaleString(),
        dueAmount: dueAmount.toLocaleString(),
        nextDueDate: dueStr,
        helpline,
        portalLink
      });
    }

    // If single installment is specified
    if (mode === 'SINGLE_INSTALLMENT' && customInstallment) {
      const instAmt = Number(customInstallment.paidAmount || customInstallment.amount || 0);
      const instDate = formatIST(customInstallment.paidDate || customInstallment.date || customInstallment.dueDate || '');
      const instReceipt = customInstallment.receiptNo || cleanReceiptNo;
      
      let msg = `🏛️ *SUPER 100 LIBRARY*\n`;
      msg += `🧾 *किश्त भुगतान रसीद (Fee Installment Receipt)*\n`;
      msg += `━━━━━━━━━━━━━━━━━━━━━\n`;
      msg += `👤 *विद्यार्थी/सदस्य:* ${memberName}\n`;
      msg += `💺 *सीट संख्या:* #${seatLabel}\n`;
      msg += `📋 *रसीद सं.:* #${instReceipt}\n`;
      msg += `━━━━━━━━━━━━━━━━━━━━━\n`;
      msg += `💰 *जमा किश्त राशि:* *₹${instAmt.toLocaleString()}*\n`;
      msg += `🔢 *किश्त क्रम:* किश्त #${customInstallment.installmentNumber || 1}\n`;
      msg += `📅 *भुगतान दिनांक व समय:* ${instDate}\n`;
      msg += `💳 *भुगतान माध्यम:* ${customInstallment.paymentMode || 'CASH'}\n`;
      if (customInstallment.transactionRef) {
        msg += `🔖 *ट्रांजेक्शन ID/UTR:* ${customInstallment.transactionRef}\n`;
      }
      if (customInstallment.recordedByName) {
        msg += `🛡️ *सत्यापित व प्राप्तकर्ता:* ${customInstallment.recordedByName}\n`;
      }
      if (customInstallment.notes) {
        msg += `📝 *विवरण/नोट:* ${customInstallment.notes}\n`;
      }
      msg += `━━━━━━━━━━━━━━━━━━━━━\n`;
      msg += `📊 *खाता स्थिति (Account Ledger):*\n`;
      msg += `• कुल कोर्स फीस: ₹${totalFee.toLocaleString()}\n`;
      msg += `• अब तक कुल जमा: ₹${paidAmount.toLocaleString()}\n`;
      if (dueAmount > 0) {
        msg += `• शेष बकाया राशि: *₹${dueAmount.toLocaleString()}*\n`;
        msg += `• अगली किश्त देय तारीख: *${dueStr}*\n`;
        msg += `\n⚠️ *निवेदन:* कृपया अगली किश्त नियत समय पर जमा करें।\n`;
      } else {
        msg += `• शेष बकाया: *₹0 (पूर्ण चुकता / ALL DUES CLEARED)* 🎉\n`;
        msg += `\n✅ आपकी सदस्यता का सम्पूर्ण शुल्क पूर्णतः प्राप्त हो चुका है।\n`;
      }
      msg += `\nधन्यवाद!\n- *Super 100 Library Management*`;
      return msg;
    }

    // Full Account Dispatch (Complete or Dues)
    const effectiveMode = mode === 'AUTO' ? (isCompleted ? 'COMPLETED' : 'DUE_REMINDER') : mode;

    let msg = `🏛️ *SUPER 100 LIBRARY*\n`;
    if (effectiveMode === 'COMPLETED') {
      msg += `📜 *किश्त शुल्क पूर्ण चुकता विवरण (Fee Cleared Statement)*\n`;
    } else {
      msg += `📢 *किश्त भुगतान विवरण एवं तकाजा (Installment Ledger)*\n`;
    }
    msg += `━━━━━━━━━━━━━━━━━━━━━\n`;
    msg += `👤 *विद्यार्थी/सदस्य:* ${memberName}\n`;
    msg += `📱 *मोबाइल:* +91 ${recipientPhone || user?.phone || 'N/A'}\n`;
    msg += `💺 *सीट संख्या:* #${seatLabel}\n`;
    msg += `📅 *सदस्यता अवधि:* ${startStr} से ${endStr}\n`;
    msg += `📋 *मास्टर रसीद सं.:* #${cleanReceiptNo}\n`;
    msg += `━━━━━━━━━━━━━━━━━━━━━\n`;
    msg += `💳 *कुल कोर्स फीस:* *₹${totalFee.toLocaleString()}*\n`;
    msg += `💰 *कुल जमा राशि:* *₹${paidAmount.toLocaleString()}*\n`;

    if (effectiveMode === 'COMPLETED' || dueAmount <= 0) {
      msg += `🎉 *शेष बकाया राशि:* *₹0 (पूर्ण चुकता / NO DUES)* ✅\n`;
    } else {
      msg += `⚠️ *शेष बकाया राशि:* *₹${dueAmount.toLocaleString()}*\n`;
      msg += `⏰ *अगली देय तारीख (Due Date):* *${dueStr}*\n`;
    }

    // Individual Installments Breakdown
    if (Array.isArray(booking.installments) && booking.installments.length > 0) {
      msg += `━━━━━━━━━━━━━━━━━━━━━\n`;
      msg += `📑 *प्रत्येक किश्त का विवरण (Installments Details):*\n\n`;

      booking.installments.forEach((inst, idx) => {
        const instNum = inst.installmentNumber || (idx + 1);
        const instAmt = Number(inst.paidAmount || inst.amount || 0);
        const instDate = inst.paidDate || inst.date || inst.dueDate;
        const formattedDate = instDate ? formatIST(instDate) : 'N/A';
        const modeText = inst.paymentMode || 'CASH';
        const receiptText = inst.receiptNo ? `#${inst.receiptNo}` : `#${cleanReceiptNo}`;

        msg += `*किश्त #${instNum}:* ₹${instAmt.toLocaleString()}\n`;
        msg += `  📅 जमा तारीख: ${formattedDate}\n`;
        msg += `  💳 माध्यम: ${modeText}${inst.transactionRef ? ` (UTR/Ref: ${inst.transactionRef})` : ''}\n`;
        msg += `  🧾 रसीद सं.: ${receiptText}\n`;
        if (inst.recordedByName) {
          msg += `  🛡️ सत्यापन: ${inst.recordedByName}\n`;
        }
        if (inst.notes) {
          msg += `  📝 टिप्पणी: ${inst.notes}\n`;
        }
        msg += `\n`;
      });
    }

    msg += `━━━━━━━━━━━━━━━━━━━━━\n`;
    if (effectiveMode === 'COMPLETED' || dueAmount <= 0) {
      msg += `✨ *बधाई!* आपकी सदस्यता की सभी किश्तें सफलतापूर्वक जमा हो चुकी हैं।\nपुस्तकालय परिवार आपका हार्दिक धन्यवाद करता है।\n`;
    } else {
      msg += `🔔 *कृपया ध्यान दें:* शेष किश्त राशि देय तारीख *${dueStr}* से पूर्व जमा कर सहयोग प्रदान करें।\n`;
    }

    msg += `\nधन्यवाद!\n- *Super 100 Library Management*\n📞 हेल्पडेस्क: +91 98765 43210`;
    return msg;
  };

  const [messageText, setMessageText] = useState(generateDefaultMessage);

  // Re-generate if booking/user changes or user updates saved templates
  useEffect(() => {
    setMessageText(generateDefaultMessage());
    const handleUpdated = () => setMessageText(generateDefaultMessage());
    window.addEventListener(EVENT_WHATSAPP_TEMPLATES_UPDATED, handleUpdated);
    return () => window.removeEventListener(EVENT_WHATSAPP_TEMPLATES_UPDATED, handleUpdated);
  }, [booking.id, customInstallment?.id, mode]);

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

  // Handle WhatsApp Dispatch
  const handleSendWhatsApp = () => {
    const cleanDigits = recipientPhone.replace(/\D/g, '');
    if (!cleanDigits) {
      alert('कृपया मान्य मोबाइल नंबर दर्ज करें (Please enter a valid phone number).');
      return;
    }
    const fullPhone = cleanDigits.length === 10 ? `91${cleanDigits}` : cleanDigits;
    const url = `https://wa.me/${fullPhone}?text=${encodeURIComponent(messageText)}`;
    window.open(url, '_blank');
    onClose();
  };

  // Copy to clipboard
  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(messageText);
      setIsCopied(true);
      setTimeout(() => setIsCopied(false), 2000);
    } catch {
      alert('क्लिपबोर्ड पर कॉपी नहीं किया जा सका।');
    }
  };

  // Quick Append Helpers
  const appendUpiDetails = () => {
    const upiSnippet = `\n\n💳 *ऑनलाइन भुगतान (UPI / QR):*\nUPI ID: super100library@upi\n(भुगतान के पश्चात स्क्रीनशॉट साझा करें)`;
    setMessageText(prev => prev + upiSnippet);
  };

  const appendRulesNote = () => {
    const rulesSnippet = `\n\n📌 *पुस्तकालय नियम:* अध्ययन कक्ष में पूर्ण शांति बनाए रखें एवं पहचान पत्र सदैव साथ रखें।`;
    setMessageText(prev => prev + rulesSnippet);
  };

  const resetToDefault = () => {
    setMessageText(generateDefaultMessage());
  };

  return (
    <div className="fixed inset-0 z-[150] bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
      <div className={`w-full max-w-2xl rounded-3xl border shadow-2xl overflow-hidden ${cardBg} my-auto flex flex-col max-h-[92vh] animate-in zoom-in-95 duration-200`}>
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-white/10 bg-emerald-500/10 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-2xl bg-emerald-500 text-white font-black shadow-md shadow-emerald-500/20">
              <MessageCircle className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className={`text-base sm:text-lg font-black ${textColor}`}>
                  व्हाट्सएप संदेश संपादक (WhatsApp Dispatch)
                </h3>
                <span className={`px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider ${
                  isCompleted ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30' : 'bg-amber-500/20 text-amber-400 border border-amber-500/30'
                }`}>
                  {isCompleted ? 'पूर्ण चुकता (Paid)' : 'बकाया किश्त (Dues)'}
                </span>
              </div>
              <p className={`text-[11px] ${subTextColor}`}>
                संदेश भेजने से पहले इसे संपादित करें, किश्तों का विवरण व तारीख जांचें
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

        {/* Modal Body */}
        <div className="p-4 sm:p-6 overflow-y-auto space-y-4 flex-1">
          {/* Recipient Input & Member Badge */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className={`block text-[11px] font-black uppercase tracking-wider mb-1.5 ${subTextColor}`}>
                प्राप्तकर्ता सदस्य (Member Name)
              </label>
              <div className={`p-2.5 rounded-xl border flex items-center gap-2 ${inputBg}`}>
                <UserIcon className="w-4 h-4 text-amber-500 shrink-0" />
                <span className={`text-xs font-bold truncate ${textColor}`}>
                  {user?.name || 'N/A'} {seat ? `(सीट #${formatCleanSeatNumber(seat.seatNumber)})` : ''}
                </span>
              </div>
            </div>

            <div>
              <label className={`block text-[11px] font-black uppercase tracking-wider mb-1.5 ${subTextColor}`}>
                व्हाट्सएप मोबाइल नंबर (WhatsApp Number)
              </label>
              <div className="relative">
                <div className="absolute left-3 top-1/2 -translate-y-1/2 flex items-center gap-1 text-slate-400 text-xs font-black">
                  <span>+91</span>
                </div>
                <input
                  type="tel"
                  value={recipientPhone}
                  onChange={e => setRecipientPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                  placeholder="10-digit mobile"
                  className={`w-full pl-12 pr-3 py-2.5 rounded-xl border text-xs font-mono font-bold outline-none transition-all ${inputBg}`}
                />
              </div>
            </div>
          </div>

          {/* Quick Edit Tools Bar */}
          <div className="flex items-center justify-between gap-2 flex-wrap pt-1 border-t border-white/5">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className={`text-[10px] font-black uppercase tracking-wider ${subTextColor}`}>
                त्वरित जोड़ें:
              </span>
              <button
                type="button"
                onClick={appendUpiDetails}
                className="px-2 py-1 rounded-lg text-[10px] font-bold border border-emerald-500/30 bg-emerald-500/10 text-emerald-400 hover:bg-emerald-500 hover:text-white transition-all cursor-pointer"
              >
                + UPI विवरण
              </button>
              <button
                type="button"
                onClick={appendRulesNote}
                className="px-2 py-1 rounded-lg text-[10px] font-bold border border-blue-500/30 bg-blue-500/10 text-blue-400 hover:bg-blue-500 hover:text-white transition-all cursor-pointer"
              >
                + नियम नोट
              </button>
            </div>

            <button
              type="button"
              onClick={resetToDefault}
              className="text-[10px] font-bold text-amber-400 hover:underline flex items-center gap-1 cursor-pointer ml-auto"
              title="Reset to generated default message"
            >
              <RefreshCw className="w-3 h-3" />
              <span>डिफ़ॉल्ट पुनः लोड करें</span>
            </button>
          </div>

          {/* Editable Text Area */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className={`text-[11px] font-black uppercase tracking-wider ${subTextColor}`}>
                व्हाट्सएप संदेश विषय-वस्तु (Editable WhatsApp Message)
              </label>
              <span className="text-[10px] font-mono text-slate-400">
                {messageText.length} वर्ण (chars)
              </span>
            </div>
            <textarea
              rows={12}
              value={messageText}
              onChange={e => setMessageText(e.target.value)}
              className={`w-full p-3.5 rounded-2xl border text-xs sm:text-[13px] leading-relaxed font-sans outline-none transition-all resize-y ${inputBg}`}
              placeholder="Enter WhatsApp message..."
            />
          </div>
        </div>

        {/* Footer Actions */}
        <div className="p-4 sm:p-5 border-t border-white/10 bg-black/20 flex flex-col sm:flex-row items-center justify-between gap-3 shrink-0">
          <button
            type="button"
            onClick={handleCopy}
            className="w-full sm:w-auto px-4 py-2.5 rounded-xl border border-white/15 hover:bg-white/10 text-xs font-bold flex items-center justify-center gap-2 transition-all cursor-pointer"
          >
            {isCopied ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4 text-slate-400" />}
            <span>{isCopied ? 'कॉपी हो गया (Copied)!' : 'संदेश कॉपी करें'}</span>
          </button>

          <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 sm:flex-none px-4 py-2.5 rounded-xl border border-white/10 text-slate-400 hover:text-white hover:bg-white/5 text-xs font-bold transition-all cursor-pointer"
            >
              रद्द करें (Cancel)
            </button>
            <button
              type="button"
              onClick={handleSendWhatsApp}
              className="flex-1 sm:flex-none px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black uppercase tracking-wider flex items-center justify-center gap-2 shadow-lg shadow-emerald-600/30 transition-all cursor-pointer active:scale-95"
            >
              <Send className="w-4 h-4" />
              <span>व्हाट्सएप पर भेजें (Dispatch)</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
