import React, { useState } from 'react';
import { 
  X, Phone, MessageSquare, Copy, Check, Calendar, 
  Clock, ShieldAlert, ShieldCheck, Tag, User, Armchair, IndianRupee, 
  ArrowRight, ExternalLink, CheckCircle2, AlertTriangle, Building2, RefreshCw, Zap
} from 'lucide-react';
import { AuditMemberRecord } from './VacancyWhatsAppModal';
import { AppSettings, Seat } from '../../types';
import { convertGoogleDriveUrlToDirect } from '../utils/studentPhotoHelper';
import { openStudentPhotoLightbox } from './StudentPhotoLightboxModal';

interface TemporaryPassDetailModalProps {
  isOpen: boolean;
  onClose: () => void;
  member: AuditMemberRecord | null;
  appSettings?: AppSettings | null;
  onOpenWhatsApp: (member: AuditMemberRecord) => void;
  onOpenAdmission?: (seat?: Seat) => void;
  onRenewMembership?: (member: AuditMemberRecord) => void;
  seat?: Seat;
}

export const TemporaryPassDetailModal: React.FC<TemporaryPassDetailModalProps> = ({
  isOpen,
  onClose,
  member,
  appSettings,
  onOpenWhatsApp,
  onOpenAdmission,
  onRenewMembership,
  seat
}) => {
  const [copied, setCopied] = useState(false);

  if (!isOpen || !member) return null;

  const libraryName = appSettings?.app_name || 'SUPER 100 Central Library';
  const isPerm = member.memberType === 'PERMANENT';
  const defaultTempPrice = appSettings?.temporarypricet || 250;
  const passFee = member.amount !== undefined ? member.amount : (isPerm ? 800 : defaultTempPrice);
  const paidAmt = member.paidAmount !== undefined ? member.paidAmount : passFee;
  const totalAmt = member.totalAmount !== undefined ? member.totalAmount : passFee;
  const dueAmt = member.dueAmount !== undefined ? member.dueAmount : Math.max(0, totalAmt - paidAmt);

  const handleCopyDetails = () => {
    const text = isPerm ? [
      `🏛️ ${libraryName} - Permanent Membership Pass Details (स्थाई सदस्य)`,
      `━━━━━━━━━━━━━━━━━━━━━━━━━━`,
      `👤 Member Name: ${member.memberName}${member.fatherName ? ` (S/D/W of ${member.fatherName})` : ''}`,
      `📞 Phone: ${member.memberPhone}`,
      `🪑 Assigned Seat: #${member.seatNumber} • ${member.cabinName}`,
      `🛡️ Pass Nature: Permanent Registered Member (स्थाई सदस्य)`,
      `🏷️ Pass Plan: ${member.passTypeDetail || 'Monthly Permanent Pass (1 Month)'}`,
      `⏱️ Shift & Timings: ${member.shiftDetail || member.shiftType || 'Full Day Access'}`,
      `💰 Total Plan Fee: ₹${totalAmt}`,
      `💵 Paid Amount: ₹${paidAmt} (${member.paymentMode || 'CASH'})${member.cashAmount && member.onlineAmount ? ` [Cash: ₹${member.cashAmount}, Online: ₹${member.onlineAmount}]` : ''}`,
      `${dueAmt > 0 ? `⚠️ Due Balance: ₹${dueAmt}` : '✅ Fee Balance: Full Paid (₹0 Due)'}`,
      member.receiptNo ? `🧾 Receipt / Bill No: #${member.receiptNo}` : '',
      member.upiReference ? `💳 Transaction Ref: ${member.upiReference}` : '',
      `📅 Start / Admission Date: ${member.checkInTime || member.startDateStr || 'Active Cycle'}`,
      `⏳ Expiry Date: ${member.expiryDateStr} (${member.daysAgoText})`,
      `⚠️ Audit Status: ${member.statusBadgeText || member.urgencyStatus}`
    ].filter(Boolean).join('\n') : [
      `🏛️ ${libraryName} - Temporary Membership Pass Details (अस्थाई सदस्य)`,
      `━━━━━━━━━━━━━━━━━━━━━━━━━━`,
      `👤 Member Name: ${member.memberName}${member.fatherName ? ` (S/D/W of ${member.fatherName})` : ''}`,
      `📞 Phone: ${member.memberPhone}`,
      `🪪 Pass Nature: Floating Temporary Membership (No Fixed Seat / No Cabin)`,
      `🏷️ Pass Type: ${member.passTypeDetail || 'Temporary Pass'}`,
      `⏱️ Shift / Timing: ${member.shiftType || 'Flexible Roaming Access'}`,
      `💰 Total Fee: ₹${totalAmt} | Paid: ₹${paidAmt} (${member.paymentMode || 'CASH'})`,
      `${dueAmt > 0 ? `⚠️ Due Balance: ₹${dueAmt}` : '✅ Fee Balance: Full Paid'}`,
      member.receiptNo ? `🧾 Receipt No: #${member.receiptNo}` : '',
      `📅 Start / Check-in Date: ${member.checkInTime || 'Today'}`,
      `⏳ Expiry Date: ${member.expiryDateStr} (${member.expiryTimeFormatted || '11:00 PM Cutoff'})`,
      `⚠️ Audit Status: ${member.statusBadgeText || member.urgencyStatus} (${member.daysAgoText})`,
      `ℹ️ Seat Allotment: None (अस्थाई मेम्बरशिप - कोई सीट अलॉट नहीं)`
    ].filter(Boolean).join('\n');

    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs animate-in fade-in duration-200">
      <div 
        className="relative w-full max-w-lg bg-white rounded-3xl shadow-2xl border border-blue-900/20 overflow-hidden flex flex-col max-h-[92vh]"
        onClick={e => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className={`p-4 sm:p-5 text-white flex items-center justify-between shadow-md ${
          isPerm 
            ? 'bg-gradient-to-r from-[#001033] via-[#002466] to-[#0d52bd]' 
            : 'bg-gradient-to-r from-[#0B192C] via-[#1E3A8A] to-[#2563EB]'
        }`}>
          <div className="flex items-center gap-2.5">
            <div className={`p-2 rounded-xl text-slate-950 font-black shadow-xs ${
              isPerm ? 'bg-blue-400 text-slate-950' : 'bg-amber-500 text-slate-950'
            }`}>
              {isPerm ? <ShieldCheck className="w-5 h-5" /> : <Zap className="w-5 h-5" />}
            </div>
            <div>
              <h3 className="text-base sm:text-lg font-black tracking-wide flex items-center gap-1.5">
                <span>{isPerm ? 'Permanent Membership Pass' : 'Temporary Membership Details'}</span>
                <span className={`text-[10px] px-2 py-0.5 rounded-full font-black uppercase ${
                  isPerm ? 'bg-blue-300 text-blue-950' : 'bg-amber-400 text-slate-950'
                }`}>
                  {isPerm ? 'स्थाई मेम्बरशिप' : 'अस्थाई मेम्बरशिप'}
                </span>
              </h3>
              <p className="text-xs text-blue-200">
                {isPerm 
                  ? `Assigned Seat #${member.seatNumber} • ${member.cabinName} • ${libraryName}`
                  : `Floating Pass • No Seat / No Cabin Assigned • ${libraryName}`
                }
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl text-slate-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="p-4 sm:p-6 overflow-y-auto space-y-4">
          
          {/* Member & Urgency Banner */}
          <div className={`p-4 rounded-2xl border flex items-center justify-between flex-wrap gap-3 ${
            member.urgencyStatus === 'EXPIRED'
              ? 'bg-rose-50 border-rose-200'
              : member.urgencyStatus === 'EXPIRING_TODAY'
              ? 'bg-amber-50 border-amber-300'
              : isPerm
              ? 'bg-blue-50 border-blue-200'
              : 'bg-emerald-50 border-emerald-200'
          }`}>
            <div className="flex items-center gap-3">
              {member.photoUrl ? (
                <div 
                  onClick={() => openStudentPhotoLightbox({
                    photoUrl: member.photoUrl!,
                    studentName: member.memberName,
                    studentPhone: member.memberPhone,
                    seatNumber: member.seatNumber,
                    cabinId: member.cabinName,
                    status: member.statusBadgeText
                  })}
                  className="w-14 h-14 rounded-2xl overflow-hidden border-2 border-blue-400 shadow-md cursor-pointer hover:scale-105 active:scale-95 transition-transform shrink-0"
                  title="Click to view full photo (फोटो देखें)"
                >
                  <img
                    src={convertGoogleDriveUrlToDirect(member.photoUrl)}
                    alt={member.memberName}
                    className="w-full h-full object-cover"
                    referrerPolicy="no-referrer"
                  />
                </div>
              ) : (
                <div className={`w-12 h-12 rounded-2xl font-black text-xs flex flex-col items-center justify-center shadow-xs text-center leading-tight p-1 shrink-0 ${
                  isPerm ? 'bg-blue-700 text-white' : 'bg-amber-500 text-slate-950'
                }`}>
                  {isPerm ? (
                    <>
                      <span className="text-[9px] opacity-80 uppercase">SEAT</span>
                      <span className="text-sm font-black">#{member.seatNumber}</span>
                    </>
                  ) : (
                    <>
                      <span>NO</span>
                      <span>SEAT</span>
                    </>
                  )}
                </div>
              )}
              <div>
                <h4 className="text-sm font-black text-slate-900 flex items-center gap-1.5">
                  <span>{member.memberName}</span>
                  <span className={`px-2 py-0.5 rounded text-[10px] font-black uppercase border ${
                    isPerm 
                      ? 'bg-blue-100 text-blue-950 border-blue-300' 
                      : 'bg-amber-200/80 text-amber-950 border-amber-400'
                  }`}>
                    {isPerm ? 'Permanent Member' : 'Floating Member'}
                  </span>
                </h4>
                {member.fatherName && (
                  <p className="text-[11px] text-slate-500 font-medium">
                    S/D/W of: <strong className="text-slate-700">{member.fatherName}</strong>
                  </p>
                )}
                <div className="text-xs font-mono font-bold text-slate-600 flex items-center gap-1 mt-0.5">
                  <Phone className="w-3.5 h-3.5 text-blue-600" />
                  <span>{member.memberPhone}</span>
                </div>
              </div>
            </div>

            <div className="text-right">
              <span className={`inline-block px-2.5 py-1 rounded-lg text-xs font-black uppercase tracking-wider ${
                member.urgencyStatus === 'EXPIRED'
                  ? 'bg-rose-600 text-white shadow-xs'
                  : member.urgencyStatus === 'EXPIRING_TODAY'
                  ? 'bg-amber-600 text-white shadow-xs'
                  : isPerm
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'bg-emerald-600 text-white shadow-xs'
              }`}>
                {member.daysAgoText}
              </span>
              <p className="text-[10.5px] text-slate-500 font-medium mt-1">
                {member.urgencyStatus === 'EXPIRED' ? 'Membership Expired' : 'Membership Active'}
              </p>
            </div>
          </div>

          {/* Seat Allotment Banner (Permanent vs Temporary Notice) */}
          {isPerm ? (
            <div className="p-3.5 rounded-2xl bg-blue-50/90 border border-blue-200 flex items-start gap-2.5">
              <Armchair className="w-5 h-5 text-blue-700 shrink-0 mt-0.5" />
              <div>
                <p className="font-black text-blue-950 text-xs uppercase tracking-wide flex items-center gap-1.5">
                  <span>स्थाई सीट अलॉटमेंट (Seat #{member.seatNumber} • {member.cabinName})</span>
                  <span className="px-1.5 py-0.2 rounded bg-blue-200 text-blue-900 text-[9.5px]">Reserved</span>
                </p>
                <p className="text-xs text-blue-900 mt-0.5 leading-relaxed">
                  यह स्थाई पंजीकृत सदस्य की आरक्षित सीट है। सदस्य को निर्धारित शिफ्ट के दौरान अपनी डेडिकेटेड सीट पर अध्ययन करने का पूर्ण अधिकार है।
                </p>
              </div>
            </div>
          ) : (
            <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-300 flex items-start gap-2.5">
              <Tag className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
              <div>
                <p className="font-black text-amber-950 text-xs uppercase tracking-wide">
                  अस्थाई मेम्बरशिप (कोई सीट या केबिन अलॉट नहीं है)
                </p>
                <p className="text-xs text-amber-900 mt-0.5 leading-relaxed">
                  अस्थाई मेम्बरों को कोई फिक्स सीट या केबिन नहीं दिया जाता। यह केवल फ्लोटिंग लाइब्रेरी मेम्बरशिप (Roaming Pass) है जिसमें विद्यार्थी खाली उपलब्ध स्थान पर अध्ययन करते हैं।
                </p>
              </div>
            </div>
          )}

          {/* Detailed Membership Type & Pass Attributes Grid */}
          <div className={`rounded-2xl border p-4 space-y-3 ${
            isPerm ? 'border-blue-200 bg-blue-50/20' : 'border-blue-100 bg-blue-50/30'
          }`}>
            <h5 className="text-xs font-black uppercase tracking-wider text-blue-900 flex items-center gap-1.5 border-b border-blue-100 pb-2">
              <Tag className="w-3.5 h-3.5 text-blue-600" />
              <span>Pass Specifications & Subscription Details</span>
            </h5>

            <div className="grid grid-cols-2 gap-3 text-xs">
              {/* Pass Category / Plan */}
              <div className="p-3 rounded-xl bg-white border border-blue-100 shadow-2xs">
                <span className="text-[10px] font-black uppercase text-slate-500 block">
                  Pass Plan & Type
                </span>
                <span className="font-black text-slate-900 text-sm mt-0.5 block text-blue-900">
                  {member.passTypeDetail || (isPerm ? 'Monthly Permanent Pass (1M)' : 'Daily Pass')}
                </span>
                <span className="text-[10px] text-slate-500 font-medium">
                  {member.durationDays ? `${member.durationDays} Days Plan Validity` : (isPerm ? '30 Days Standard Cycle' : 'Flexible Validity')}
                </span>
              </div>

              {/* Shift & Slot */}
              <div className="p-3 rounded-xl bg-white border border-blue-100 shadow-2xs">
                <span className="text-[10px] font-black uppercase text-slate-500 block">
                  Access Shift / Slot
                </span>
                <span className="font-black text-slate-900 text-sm mt-0.5 block text-slate-800">
                  {member.shiftDetail || member.shiftType || (isPerm ? 'Full Day Access' : 'Flexible Roaming')}
                </span>
                <span className="text-[10px] text-slate-500 font-medium">
                  {isPerm ? `${member.cabinName} Zone` : 'General Library Area'}
                </span>
              </div>

              {/* Fee & Payment Breakdown */}
              <div className="p-3 rounded-xl bg-white border border-blue-100 shadow-2xs">
                <span className="text-[10px] font-black uppercase text-slate-500 block">
                  Fee & Payment Status
                </span>
                <div className="flex items-center gap-1 mt-0.5">
                  <IndianRupee className="w-4 h-4 text-emerald-600" />
                  <span className="font-black text-slate-900 text-sm">
                    ₹{paidAmt}
                  </span>
                  {totalAmt > paidAmt && (
                    <span className="text-[10px] text-slate-400 line-through">
                      / ₹{totalAmt}
                    </span>
                  )}
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 font-mono font-bold">
                    {member.paymentMode || 'CASH'}
                  </span>
                </div>
                {member.cashAmount !== undefined && member.onlineAmount !== undefined && member.cashAmount > 0 && member.onlineAmount > 0 && (
                  <p className="text-[9.5px] font-mono text-slate-500 mt-0.5">
                    💵 ₹{member.cashAmount} Cash + 💳 ₹{member.onlineAmount} Online
                  </p>
                )}
                {member.receiptNo && (
                  <p className="text-[9.5px] font-mono text-blue-700 font-bold mt-0.5">
                    Receipt #{member.receiptNo}
                  </p>
                )}
                {dueAmt > 0 ? (
                  <span className="text-[10px] text-rose-600 font-bold block mt-0.5">
                    ⚠️ Due Balance: ₹{dueAmt}
                  </span>
                ) : (
                  <span className="text-[10px] text-emerald-700 font-bold block mt-0.5">
                    ✓ Full Paid
                  </span>
                )}
              </div>

              {/* Seat & Cabin Allocation Status */}
              <div className="p-3 rounded-xl bg-white border border-blue-100 shadow-2xs">
                <span className="text-[10px] font-black uppercase text-slate-500 block">
                  Seat & Cabin Allocation
                </span>
                {isPerm ? (
                  <div>
                    <span className="font-black text-blue-900 text-sm mt-0.5 block flex items-center gap-1">
                      <Armchair className="w-3.5 h-3.5 text-blue-700" />
                      Seat #{member.seatNumber}
                    </span>
                    <span className="text-[10px] text-slate-600 font-bold">
                      {member.cabinName}
                    </span>
                  </div>
                ) : (
                  <div>
                    <span className="font-black text-amber-900 text-sm mt-0.5 block flex items-center gap-1">
                      <Zap className="w-3.5 h-3.5 text-amber-600" />
                      No Seat / No Cabin
                    </span>
                    <span className="text-[10px] text-slate-500 font-medium">
                      Floating Library Access
                    </span>
                  </div>
                )}
              </div>
            </div>

            {/* Validity Timeline */}
            <div className="p-3.5 rounded-xl bg-white border border-blue-100 text-xs space-y-2 shadow-2xs">
              <span className="text-[10px] font-black uppercase text-slate-500 block">
                Membership Validity Period (मेम्बरशिप वैधता)
              </span>
              <div className="flex items-center justify-between text-xs font-bold text-slate-800">
                <div className="flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-blue-600" />
                  <span>Start: {member.checkInTime || member.startDateStr || 'Active Cycle'}</span>
                </div>
                <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
                <div className="flex items-center gap-1.5 text-rose-700">
                  <Clock className="w-3.5 h-3.5 text-rose-600" />
                  <span>Expiry: {member.expiryDateStr}</span>
                </div>
              </div>
              <div className="text-[10.5px] text-slate-600 font-medium flex items-center justify-between border-t border-slate-100 pt-1.5 mt-1">
                <span>Status: <strong className={member.urgencyStatus === 'EXPIRED' ? 'text-rose-600' : 'text-emerald-700'}>{member.statusBadgeText || member.urgencyStatus}</strong></span>
                <span className="font-mono text-[10px] text-slate-500">{member.daysAgoText}</span>
              </div>
            </div>
          </div>

        </div>

        {/* Action Footer */}
        <div className="p-4 bg-slate-50 border-t border-slate-200 flex items-center justify-between flex-wrap gap-2">
          {/* Copy Button */}
          <button
            type="button"
            onClick={handleCopyDetails}
            className="px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            {copied ? (
              <>
                <Check className="w-4 h-4 text-emerald-600" />
                <span className="text-emerald-700">Copied!</span>
              </>
            ) : (
              <>
                <Copy className="w-4 h-4 text-slate-500" />
                <span>Copy Pass Details</span>
              </>
            )}
          </button>

          <div className="flex items-center gap-2">
            {/* Call */}
            {member.memberPhone && member.memberPhone !== '-' && (
              <a
                href={`tel:${member.memberPhone.replace(/\s+/g, '')}`}
                className="px-3.5 py-2.5 rounded-xl bg-[#0B192C] hover:bg-[#1E3A8A] text-white text-xs font-black uppercase tracking-wider flex items-center gap-1.5 transition-colors shadow-xs"
              >
                <Phone className="w-4 h-4 text-blue-300" />
                <span>Call</span>
              </a>
            )}

            {/* WhatsApp Reminder Modal Trigger */}
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenWhatsApp(member);
              }}
              className="px-3.5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black uppercase tracking-wider flex items-center gap-1.5 transition-colors shadow-xs cursor-pointer"
            >
              <MessageSquare className="w-4 h-4 text-white" />
              <span>WhatsApp</span>
            </button>

            {/* Renew Membership Button */}
            {onRenewMembership && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onRenewMembership(member);
                }}
                className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black uppercase tracking-wider flex items-center gap-1.5 transition-colors shadow-xs cursor-pointer"
                title={`Renew Membership for ${member.memberName}`}
              >
                <RefreshCw className="w-4 h-4 text-white" />
                <span>Renew Pass</span>
              </button>
            )}
          </div>
        </div>

      </div>
    </div>
  );
};
export default TemporaryPassDetailModal;
