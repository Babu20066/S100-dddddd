import React, { useState, useEffect } from 'react';
import { MessageSquare, Phone, Copy, Check, X, Send, Sparkles, User, Building2 } from 'lucide-react';
import { AppSettings } from '../../types';
import {
  getStoredWhatsAppTemplates,
  DEFAULT_WHATSAPP_TEMPLATES,
  compileWhatsAppTemplate,
  EVENT_WHATSAPP_TEMPLATES_UPDATED
} from '../utils/whatsappHelper';

export interface AuditMemberRecord {
  id: string;
  seatId: string;
  seatNumber: string;
  cabinId: string;
  cabinName: string;
  memberType: 'PERMANENT' | 'TEMPORARY';
  memberName: string;
  memberPhone: string;
  expiryDateStr: string;
  expiryDateObj: Date;
  diffDays: number;
  diffHours: number;
  daysAgoText: string;
  urgencyStatus: 'EXPIRED' | 'EXPIRING_TODAY' | 'EXPIRING_SOON' | 'ACTIVE';
  statusBadgeText: string;
  action: string;
  userId?: string;
  memberId?: string;
  isFloatingMembership?: boolean;
  amount?: number;
  paymentMode?: string;
  shiftType?: string;
  isCurrentlyOccupying?: boolean;
  passTypeDetail?: string;
  passCategory?: string;
  durationDays?: number;
  shiftDetail?: string;
  hostMemberName?: string;
  isGuestOnPermanent?: boolean;
  checkInTime?: string;
  expiryTimeFormatted?: string;
  paidAmount?: number;
  totalAmount?: number;
  dueAmount?: number;
  startDateStr?: string;
  receiptNo?: string;
  upiReference?: string;
  cashAmount?: number;
  onlineAmount?: number;
  durationMonths?: number;
  fatherName?: string;
  photoUrl?: string;
}

interface VacancyWhatsAppModalProps {
  isOpen: boolean;
  onClose: () => void;
  member: AuditMemberRecord | null;
  appSettings?: AppSettings;
}

export const VacancyWhatsAppModal: React.FC<VacancyWhatsAppModalProps> = ({
  isOpen,
  onClose,
  member,
  appSettings
}) => {
  const [templateKey, setTemplateKey] = useState<'TEMP_HI' | 'TEMP_EN' | 'PERM_HI' | 'PERM_EN' | 'CUSTOM'>('TEMP_HI');
  const [messageText, setMessageText] = useState<string>('');
  const [copied, setCopied] = useState<boolean>(false);

  const libraryName = appSettings?.app_name || 'Super 100 Central Library';
  const ownerContact = appSettings?.owner_contact_phone || 'Management Desk';

  // Update default template when member changes or templates are saved
  useEffect(() => {
    if (!member) return;

    const isTemp = member.memberType === 'TEMPORARY';
    const stored = getStoredWhatsAppTemplates();
    const hasCustomVacancy = Boolean(
      stored.vacancyAuditReport &&
      stored.vacancyAuditReport.trim() !== DEFAULT_WHATSAPP_TEMPLATES.vacancyAuditReport.trim()
    );
    const initialKey = hasCustomVacancy ? 'CUSTOM' : (isTemp ? 'TEMP_HI' : 'PERM_HI');
    setTemplateKey(initialKey);
    setMessageText(generateMessage(initialKey, member));

    const handleUpdate = () => {
      if (member) {
        setMessageText(generateMessage(hasCustomVacancy ? 'CUSTOM' : (isTemp ? 'TEMP_HI' : 'PERM_HI'), member));
      }
    };
    window.addEventListener(EVENT_WHATSAPP_TEMPLATES_UPDATED, handleUpdate);
    return () => window.removeEventListener(EVENT_WHATSAPP_TEMPLATES_UPDATED, handleUpdate);
  }, [member]);

  const generateMessage = (key: 'TEMP_HI' | 'TEMP_EN' | 'PERM_HI' | 'PERM_EN' | 'CUSTOM', m: AuditMemberRecord): string => {
    const name = m.memberName || 'विद्यार्थी';
    const seat = m.seatNumber;
    const cabin = m.cabinName;
    const expiryDate = m.expiryDateStr;
    const statusText = m.daysAgoText;

    const isTemp = m.memberType === 'TEMPORARY';
    const planName = m.passTypeDetail || (isTemp ? 'Temporary Pass' : 'Monthly Permanent Pass');
    const shiftInfo = m.shiftDetail || m.shiftType || (isTemp ? 'Flexible Roaming' : 'Full Day Access');

    if (key === 'CUSTOM') {
      const stored = getStoredWhatsAppTemplates();
      return compileWhatsAppTemplate(stored.vacancyAuditReport || DEFAULT_WHATSAPP_TEMPLATES.vacancyAuditReport, {
        libraryName,
        name,
        seatNumber: seat,
        cabin: isTemp ? 'Floating Pass' : cabin,
        plan: `${planName} - ${shiftInfo}`,
        expiryDate,
        daysLeft: statusText,
        helpline: ownerContact
      });
    }

    if (key === 'TEMP_HI') {
      return `नमस्ते ${name} जी! 🙏\n\n*${libraryName}* में आपकी *अस्थाई सदस्यता (${planName} - ${shiftInfo})* ${expiryDate} (${statusText}) को समाप्त हो रही है / समाप्त हो चुकी है (फ्लोटिंग पास - कोई निश्चित सीट/केबिन अलॉट नहीं)।\n\nयदि आप अपनी मेम्बरशिप आगे जारी रखना चाहते हैं या रिन्यू कराना चाहते हैं, तो कृपया तुरंत रिप्लाई करें।\n\nधन्यवाद,\n*${libraryName}*\n📞 ${ownerContact}`;
    }

    if (key === 'TEMP_EN') {
      return `Hello ${name}! 🙏\n\nYour *Temporary Membership Pass (${planName} - ${shiftInfo})* (Floating Pass / No Fixed Seat) at *${libraryName}* has expired / is expiring on ${expiryDate} (${statusText}).\n\nIf you wish to renew your temporary membership, please reply promptly.\n\nThank you,\n*${libraryName} Management*\n📞 ${ownerContact}`;
    }

    if (key === 'PERM_HI') {
      return `नमस्ते ${name} जी! 🙏\n\n*${libraryName}* में आपकी सीट #${seat} (${cabin}) की स्थाई सदस्यता [${planName} • ${shiftInfo}] *${expiryDate} (${statusText})* को समाप्त हो चुकी है / समाप्त हो रही है।\n\nकृपया अपनी पसंदीदा सीट सुरक्षित रखने के लिए समय पर रिन्यूअल करा लें।\n\nधन्यवाद,\n*${libraryName}*\n📞 ${ownerContact}`;
    }

    if (key === 'PERM_EN') {
      return `Dear ${name}! 🙏\n\nYour library membership for Seat #${seat} (${cabin}) [${planName} • ${shiftInfo}] at *${libraryName}* has expired / is expiring on ${expiryDate} (${statusText}).\n\nKindly complete your monthly renewal at your earliest convenience to preserve your assigned seat.\n\nWarm regards,\n*${libraryName} Management*\n📞 ${ownerContact}`;
    }

    return messageText;
  };

  const handleSelectTemplate = (key: 'TEMP_HI' | 'TEMP_EN' | 'PERM_HI' | 'PERM_EN' | 'CUSTOM') => {
    setTemplateKey(key);
    if (member && key !== 'CUSTOM') {
      setMessageText(generateMessage(key, member));
    }
  };

  const handleCopy = () => {
    navigator.clipboard.writeText(messageText);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  const handleSendWhatsApp = () => {
    if (!member || !member.memberPhone) return;
    const cleanDigits = member.memberPhone.replace(/\D/g, '');
    const encoded = encodeURIComponent(messageText);
    window.open(`https://wa.me/${cleanDigits}?text=${encoded}`, '_blank');
  };

  if (!isOpen || !member) return null;

  const isTemp = member.memberType === 'TEMPORARY';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-xs p-4 animate-in fade-in duration-150">
      <div className="bg-white rounded-2xl max-w-lg w-full border border-slate-200 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        
        {/* Header */}
        <div className="p-4 bg-[#0B192C] text-white flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-blue-600 flex items-center justify-center text-white shrink-0">
              <MessageSquare className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-black tracking-wide text-white">
                WhatsApp Renewal & Expiry Notice
              </h3>
              <p className="text-[11px] text-blue-200">
                Direct WhatsApp Dispatch & Follow-up
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Member Recipient Strip */}
        <div className="p-3.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-2">
            {isTemp ? (
              <span className="px-2 py-1 rounded-lg bg-amber-500 text-slate-950 font-black text-xs uppercase tracking-tight">
                No Seat (Floating)
              </span>
            ) : (
              <span className="px-2 py-1 rounded-lg bg-[#0B192C] text-white font-mono font-black text-xs">
                Seat #{member.seatNumber}
              </span>
            )}
            <div>
              <div className="text-xs font-black text-slate-900 flex items-center gap-1.5">
                <span>{member.memberName}</span>
                <span className={`px-2 py-0.2 rounded text-[10px] font-black uppercase ${
                  isTemp
                    ? 'bg-amber-100 text-amber-900 border border-amber-300'
                    : 'bg-blue-100 text-blue-900 border border-blue-300'
                }`}>
                  {isTemp ? '🏷️ Temporary Pass' : '🛡️ Permanent'}
                </span>
              </div>
              <div className="text-[11px] text-slate-600 font-mono font-bold">
                {isTemp ? 'No Fixed Cabin (General Pass)' : member.cabinName} • {member.memberPhone}
              </div>
            </div>
          </div>

          <span className="px-2 py-0.5 rounded text-[10.5px] font-black uppercase tracking-wider bg-rose-100 text-rose-800 border border-rose-200">
            {member.daysAgoText}
          </span>
        </div>

        {/* Template Selection Chips */}
        <div className="p-3.5 space-y-2 border-b border-slate-100">
          <label className="text-[11px] font-black uppercase text-slate-600 tracking-wider flex items-center gap-1">
            <Sparkles className="w-3 h-3 text-blue-600" />
            Select Message Template:
          </label>
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => handleSelectTemplate('TEMP_HI')}
              className={`p-2 rounded-xl text-left text-xs font-bold transition-all border ${
                templateKey === 'TEMP_HI'
                  ? 'bg-amber-50 border-amber-500 text-amber-950 font-black shadow-xs'
                  : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              🏷️ Temporary Pass (Hindi)
            </button>
            <button
              type="button"
              onClick={() => handleSelectTemplate('TEMP_EN')}
              className={`p-2 rounded-xl text-left text-xs font-bold transition-all border ${
                templateKey === 'TEMP_EN'
                  ? 'bg-amber-50 border-amber-500 text-amber-950 font-black shadow-xs'
                  : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              🏷️ Temporary Pass (English)
            </button>
            <button
              type="button"
              onClick={() => handleSelectTemplate('PERM_HI')}
              className={`p-2 rounded-xl text-left text-xs font-bold transition-all border ${
                templateKey === 'PERM_HI'
                  ? 'bg-blue-50 border-blue-500 text-blue-950 font-black shadow-xs'
                  : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              🛡️ Permanent Renewal (Hindi)
            </button>
            <button
              type="button"
              onClick={() => handleSelectTemplate('PERM_EN')}
              className={`p-2 rounded-xl text-left text-xs font-bold transition-all border ${
                templateKey === 'PERM_EN'
                  ? 'bg-blue-50 border-blue-500 text-blue-950 font-black shadow-xs'
                  : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              🛡️ Permanent Renewal (English)
            </button>
          </div>
        </div>

        {/* Message Editor */}
        <div className="p-3.5 flex-1 flex flex-col min-h-0 space-y-1.5">
          <div className="flex items-center justify-between text-[11px] font-bold text-slate-600">
            <span>Message Preview (Editable):</span>
            <button
              type="button"
              onClick={handleCopy}
              className="text-blue-700 hover:text-blue-900 flex items-center gap-1 transition-colors"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? 'Copied!' : 'Copy Text'}</span>
            </button>
          </div>
          <textarea
            value={messageText}
            onChange={(e) => {
              setMessageText(e.target.value);
              setTemplateKey('CUSTOM');
            }}
            rows={7}
            className="w-full p-3 rounded-xl border border-slate-200 bg-slate-50/50 text-xs text-slate-900 focus:outline-none focus:border-blue-600 font-sans resize-none leading-relaxed"
            placeholder="Type your message here..."
          />
        </div>

        {/* Action Footer */}
        <div className="p-3.5 bg-slate-100 border-t border-slate-200 flex items-center justify-between gap-2">
          {member.memberPhone && member.memberPhone !== '-' ? (
            <a
              href={`tel:${member.memberPhone.replace(/\s+/g, '')}`}
              className="px-3 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-bold flex items-center gap-1.5 transition-colors"
            >
              <Phone className="w-3.5 h-3.5 text-blue-600" />
              <span>Call</span>
            </a>
          ) : (
            <div />
          )}

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 rounded-xl bg-white border border-slate-300 text-slate-700 text-xs font-bold hover:bg-slate-50 transition-colors"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSendWhatsApp}
              disabled={!member.memberPhone || member.memberPhone === '-'}
              className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black uppercase tracking-wider flex items-center gap-1.5 shadow-sm transition-all active:scale-95 disabled:opacity-50"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Send WhatsApp</span>
            </button>
          </div>
        </div>

      </div>
    </div>
  );
};
