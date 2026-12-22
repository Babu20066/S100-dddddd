import React, { useState } from 'react';
import { 
  X, CheckCircle2, Clock, CreditCard, Receipt, User as UserIcon, 
  Building2, MessageCircle, Calendar, ShieldCheck, Tag, Info,
  Coins, ArrowRight, Share2, FileText, ChevronRight, Sparkles,
  Download, Loader2, Cpu, Zap, Eye, Printer
} from 'lucide-react';
import { Booking, User, Seat, FeeInstallmentItem, PaymentMode } from '../../types';
import { AppTheme, formatIST } from '../../UI';
import { formatCleanSeatNumber } from '../utils/seatHelper';
import { safeHtml2Jpg } from '../utils/pdfExportHelper';
import { buildFormalPrintDocument, printHtmlDocumentDirect, escapePrintHtml } from '../utils/directPrintHelper';
import { MockDb } from '../../services/mockDb';
import { InstallmentWhatsAppDispatchModal } from './InstallmentWhatsAppDispatchModal';
import { convertGoogleDriveUrlToDirect } from '../utils/studentPhotoHelper';
import { openStudentPhotoLightbox } from './StudentPhotoLightboxModal';
import {
  getBookingTotalFee,
  getBookingPaidAmount,
  getBookingDueAmount,
  getBookingInstallmentBreakdown
} from '../utils/bookingHelper';

interface InstallmentDetailModalProps {
  isOpen: boolean;
  onClose: () => void;
  installment: FeeInstallmentItem;
  booking: Booking;
  user?: User;
  seat?: Seat;
  theme: AppTheme;
  installmentIndex?: number;
  totalInstallmentsCount?: number;
}

export const InstallmentDetailModal: React.FC<InstallmentDetailModalProps> = ({
  isOpen,
  onClose,
  installment,
  booking,
  user,
  seat,
  theme,
  installmentIndex = 0,
  totalInstallmentsCount
}) => {
  const [showWhatsAppModal, setShowWhatsAppModal] = useState(false);
  const [isExporting, setIsExporting] = useState(false);

  if (!isOpen) return null;

  const isLuxury = theme === 'LUXURY';
  const isRoyal = theme === 'ROYAL';
  const isDark = theme === 'DARK' || isLuxury || isRoyal;

  const cardBg = isLuxury
    ? 'bg-neutral-900 border-amber-500/20 text-white'
    : isRoyal
      ? 'bg-[#051129] border-[#D4AF37]/30 text-amber-100'
      : isDark
        ? 'bg-zinc-900 border-zinc-800 text-white'
        : 'bg-white border-slate-200 text-slate-800 shadow-2xl';

  const sectionBg = isLuxury
    ? 'bg-neutral-800/80 border-neutral-700/60'
    : isRoyal
      ? 'bg-[#0a1b3d]/80 border-[#1e335e]'
      : isDark
        ? 'bg-zinc-800/60 border-zinc-700/50'
        : 'bg-slate-50 border-slate-200/80';

  const textColor = isDark ? 'text-white' : 'text-slate-900';
  const subTextColor = isDark ? 'text-slate-400' : 'text-slate-500';

  const instAmount = Number(installment.paidAmount || installment.amount || 0);
  const totalFee = getBookingTotalFee(booking);
  const totalPaid = getBookingPaidAmount(booking);
  const dueRemaining = getBookingDueAmount(booking);
  const installmentBreakdown = getBookingInstallmentBreakdown(booking);

  const seatLabel = seat ? formatCleanSeatNumber(seat.seatNumber) : (booking.seatId || 'N/A');
  const cabinLabel = seat?.cabinId ? `केबिन ${seat.cabinId}` : 'मेन हॉल';
  const dateStr = installment.paidDate || installment.date || installment.dueDate;
  const formattedPaidDate = dateStr ? formatIST(dateStr) : 'उपलब्ध नहीं';
  const receiptNo = installment.receiptNo || booking.receiptNo || booking.id;

  const handlePrintSlip = (format: 'A4' | 'COMPACT_A5' = 'COMPACT_A5') => {
    const cfg = MockDb.getSettings();
    const libName = cfg?.app_name || 'SUPER 100 SMART LIBRARY';
    const kistNum = installment.installmentNumber || (installmentIndex + 1);
    const bodyHtml = `
      <div class="s100-kpi-grid" style="margin-bottom:14px;">
        <div class="s100-kpi s100-kpi-ok">
          <div class="s100-kpi-label">Installment Paid (किश्त #${kistNum})</div>
          <div class="s100-kpi-value">₹${instAmount.toLocaleString('en-IN')}</div>
        </div>
        <div class="s100-kpi">
          <div class="s100-kpi-label">Total Course Fee (कुल फीस)</div>
          <div class="s100-kpi-value">₹${totalFee.toLocaleString('en-IN')}</div>
        </div>
        <div class="s100-kpi">
          <div class="s100-kpi-label">Cumulative Paid (अब तक जमा)</div>
          <div class="s100-kpi-value">₹${totalPaid.toLocaleString('en-IN')}</div>
        </div>
        <div class="s100-kpi ${dueRemaining > 0 ? 's100-kpi-bad' : 's100-kpi-ok'}">
          <div class="s100-kpi-label">Remaining Due (शेष बकाया)</div>
          <div class="s100-kpi-value">₹${dueRemaining.toLocaleString('en-IN')}</div>
        </div>
      </div>

      <table class="s100-table">
        <thead>
          <tr>
            <th colspan="2">Member &amp; Installment Voucher Details (किश्त रसीद विवरण)</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td style="width:38%;font-weight:700;">Member Name / सदस्य नाम</td>
            <td><strong>${escapePrintHtml(user?.name || 'Member')}</strong> ${user?.phone ? `· <span class="num">${escapePrintHtml(user.phone)}</span>` : ''}</td>
          </tr>
          <tr>
            <td style="font-weight:700;">Receipt &amp; Installment No.</td>
            <td class="num"><strong>#${escapePrintHtml(receiptNo)}</strong> · Installment #${kistNum}${totalInstallmentsCount ? ` of ${totalInstallmentsCount}` : ''}</td>
          </tr>
          <tr>
            <td style="font-weight:700;">Seat &amp; Cabin Allotment</td>
            <td>Seat <strong>#${escapePrintHtml(seatLabel)}</strong> · ${escapePrintHtml(cabinLabel)}</td>
          </tr>
          <tr>
            <td style="font-weight:700;">Payment Date &amp; Time</td>
            <td class="num">${escapePrintHtml(formattedPaidDate)}</td>
          </tr>
          <tr>
            <td style="font-weight:700;">Payment Mode</td>
            <td>
              <strong>${escapePrintHtml(installment.paymentMode || booking.paymentMode || 'CASH')}</strong>
              ${installment.cashAmount ? ` · Cash: ₹${Number(installment.cashAmount).toLocaleString('en-IN')}` : ''}
              ${installment.onlineAmount ? ` · Online: ₹${Number(installment.onlineAmount).toLocaleString('en-IN')}` : ''}
              ${(installment.transactionRef || booking.upiReference) ? ` · Ref: ${escapePrintHtml(installment.transactionRef || booking.upiReference || '')}` : ''}
            </td>
          </tr>
          ${installmentBreakdown.isMulti ? `
          <tr>
            <td style="font-weight:700;">Installment Breakdown</td>
            <td class="num">${escapePrintHtml(installmentBreakdown.expression)} = ₹${totalPaid.toLocaleString('en-IN')}</td>
          </tr>` : ''}
          ${booking.nextDueDate && dueRemaining > 0 ? `
          <tr>
            <td style="font-weight:700;">Next Due Date</td>
            <td class="num bad">${escapePrintHtml(formatIST(booking.nextDueDate, { dateOnly: true }))}</td>
          </tr>` : ''}
          ${installment.notes ? `
          <tr>
            <td style="font-weight:700;">Remarks / Notes</td>
            <td>${escapePrintHtml(installment.notes)}</td>
          </tr>` : ''}
        </tbody>
      </table>
    `;

    const html = buildFormalPrintDocument({
      title: `Installment_${kistNum}_${user?.name || 'Slip'}`,
      format,
      letterhead: {
        libraryName: libName,
        tagline: 'Official Fee Installment Payment Voucher',
        address: (cfg as any)?.address || (cfg as any)?.libraryAddress || '',
        phone: cfg?.owner_contact_phone || (cfg as any)?.contactPhone || (cfg as any)?.adminPhone || '',
        documentTitle: `Installment Voucher #${kistNum}`,
        documentSubtitle: `Receipt #${receiptNo}`,
        metaRight: [
          `Printed: ${formatIST(new Date())} IST`,
          dueRemaining > 0 ? `Balance Due: ₹${dueRemaining.toLocaleString('en-IN')}` : 'Status: Paid in Full'
        ],
        footerLeft: `${libName} · Verified Fee Installment Receipt`,
        footerRight: 'Computer Generated Slip',
        showSignature: true
      },
      bodyHtml
    });

    printHtmlDocumentDirect(html, format);
  };

  const handleDownloadJpg = async () => {
    const el = document.getElementById('installment-voucher-printable');
    if (!el) return;
    setIsExporting(true);
    try {
      await safeHtml2Jpg(el, {
        filename: `Installment_${installment.installmentNumber || (installmentIndex + 1)}_${user?.name?.replace(/\s+/g, '_') || 'Receipt'}.jpg`,
        scale: 2,
        quality: 0.92,
        backgroundColor: isDark ? '#0b0f19' : '#ffffff'
      });
    } catch (err) {
      console.error('Installment JPG export error:', err);
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <>
      <div className="fixed inset-0 z-[140] bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4 overflow-y-auto">
        <div 
          className={`w-full sm:max-w-lg rounded-t-[32px] sm:rounded-3xl border shadow-2xl overflow-hidden ${cardBg} max-h-[92vh] flex flex-col animate-in slide-in-from-bottom duration-300 sm:duration-200`}
        >
          {/* Mobile Drag Notch Handle */}
          <div className="w-12 h-1.5 rounded-full bg-slate-400/40 mx-auto mt-3 mb-1 sm:hidden shrink-0" />

          {/* Modal Header */}
          <div className="p-4 sm:p-5 border-b border-white/10 bg-amber-500/10 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-2xl bg-amber-500 text-slate-950 font-black shadow-md shadow-amber-500/20">
                <Receipt className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className={`text-base sm:text-lg font-black ${textColor}`}>
                    किश्त विवरण (Installment Details)
                  </h3>
                  {/* Highlighted Kist Number in Header */}
                  <span className="px-2.5 py-0.5 rounded-lg bg-gradient-to-r from-amber-500 to-yellow-400 text-slate-950 font-black text-xs shadow-md shadow-amber-500/30 flex items-center gap-1 border border-amber-300">
                    <Coins className="w-3.5 h-3.5" />
                    <span>किश्त #{installment.installmentNumber || (installmentIndex + 1)}</span>
                  </span>
                  <span className="px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 flex items-center gap-1">
                    <CheckCircle2 className="w-3 h-3" />
                    <span>सत्यापित जमा</span>
                  </span>
                </div>
                <p className={`text-[11px] ${subTextColor}`}>
                  रसीद #{receiptNo} • {user?.name || 'सदस्य'}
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

          {/* Modal Content - Printable Slip */}
          <div id="installment-voucher-printable" className="p-4 sm:p-6 overflow-y-auto space-y-4 flex-1 relative">
            {/* Big Amount Hero Card with Highlighted Kist Number Banner */}
            <div className={`p-5 sm:p-6 rounded-2xl border text-center relative overflow-hidden ${sectionBg} border-amber-500/40 shadow-xl`}>
              <div className="absolute -right-6 -bottom-6 w-28 h-28 bg-amber-500/15 rounded-full blur-xl pointer-events-none" />
              <div className="absolute -left-6 -top-6 w-28 h-28 bg-emerald-500/10 rounded-full blur-xl pointer-events-none" />
              
              {/* Sci-Fi Watermark & Corner Calibrations */}
              <div className="absolute top-2 left-3 text-[8px] font-mono text-cyan-400/50 uppercase tracking-widest pointer-events-none">
                +INST-VERIFIED-LEDGER
              </div>
              <div className="absolute top-2 right-3 text-[8px] font-mono text-amber-400/50 uppercase tracking-widest pointer-events-none">
                PORT: {seatLabel}
              </div>

              {/* Ultra-Prominent Highlighted Kist Number Pill */}
              <div className="inline-flex items-center gap-2 px-4 py-2 rounded-2xl bg-gradient-to-r from-amber-500 via-amber-400 to-yellow-400 text-slate-950 font-black text-sm shadow-xl shadow-amber-500/30 border border-amber-200 mb-3 tracking-wide">
                <Sparkles className="w-4 h-4 text-slate-950 fill-slate-950 animate-bounce" />
                <span>★ किश्त संख्या: #{installment.installmentNumber || (installmentIndex + 1)} ★</span>
                {totalInstallmentsCount ? (
                  <span className="text-[11px] font-bold bg-black/20 text-slate-900 px-2 py-0.5 rounded-md">
                    कुल {totalInstallmentsCount} में से
                  </span>
                ) : null}
              </div>

              <h2 className="text-3xl sm:text-5xl font-black text-emerald-400 font-mono tracking-tight mt-1">
                ₹{instAmount.toLocaleString()}
              </h2>

              <p className={`text-xs mt-1.5 font-bold ${subTextColor}`}>
                सफलतापूर्वक प्राप्त एवं सत्यापित (Paid & Verified)
              </p>

              {/* Split Mode Indicator if Cash + Online split */}
              {(installment.cashAmount !== undefined || installment.onlineAmount !== undefined) && (
                <div className="flex items-center justify-center gap-4 mt-3 pt-3 border-t border-white/5 text-xs">
                  {installment.cashAmount !== undefined && (
                    <span className="text-slate-300">
                      💵 नकद: <strong className="text-white font-mono">₹{installment.cashAmount.toLocaleString()}</strong>
                    </span>
                  )}
                  {installment.onlineAmount !== undefined && (
                    <span className="text-slate-300">
                      💳 ऑनलाइन: <strong className="text-white font-mono">₹{installment.onlineAmount.toLocaleString()}</strong>
                    </span>
                  )}
                </div>
              )}
            </div>

            {/* Core Transaction Attributes Grid */}
            <div className={`p-4 rounded-2xl border space-y-3 ${sectionBg}`}>
              <div className="flex items-center justify-between">
                <h4 className={`text-[10px] font-black uppercase tracking-wider ${subTextColor}`}>
                  भुगतान एवं सत्यापन विवरण (Payment & Verification Details)
                </h4>
                <span className="px-2 py-0.5 rounded-md bg-amber-500/20 text-amber-400 border border-amber-500/30 text-[10px] font-black">
                  किश्त #{installment.installmentNumber || (installmentIndex + 1)}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <span className={`text-[10px] uppercase font-bold ${subTextColor}`}>जमा दिनांक व समय</span>
                  <p className={`font-black text-xs sm:text-[13px] mt-0.5 ${textColor}`}>
                    {formattedPaidDate}
                  </p>
                </div>

                <div>
                  <span className={`text-[10px] uppercase font-bold ${subTextColor}`}>भुगतान माध्यम (Mode)</span>
                  <p className="font-black text-xs sm:text-[13px] mt-0.5 text-amber-400 uppercase">
                    {installment.paymentMode || 'CASH'}
                  </p>
                </div>

                <div>
                  <span className={`text-[10px] uppercase font-bold ${subTextColor}`}>रसीद संख्या (Receipt #)</span>
                  <p className={`font-black font-mono text-xs sm:text-[13px] mt-0.5 ${textColor}`}>
                    #{receiptNo}
                  </p>
                </div>

                <div>
                  <span className={`text-[10px] uppercase font-bold ${subTextColor}`}>सत्यापित कर्ता (Manager)</span>
                  <div className="flex items-center gap-1 mt-0.5">
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    <p className={`font-black text-xs sm:text-[13px] truncate ${textColor}`}>
                      {installment.recordedByName || 'Admin Management'}
                    </p>
                  </div>
                </div>

                {installment.transactionRef && (
                  <div className="col-span-2">
                    <span className={`text-[10px] uppercase font-bold ${subTextColor}`}>ट्रांजेक्शन ID / UTR Reference</span>
                    <p className={`font-mono text-xs font-bold mt-0.5 text-blue-400 break-all`}>
                      {installment.transactionRef}
                    </p>
                  </div>
                )}
              </div>

              {installment.notes && (
                <div className="pt-2 border-t border-white/5">
                  <span className={`text-[10px] uppercase font-bold ${subTextColor}`}>टिप्पणी / विवरण (Note)</span>
                  <p className={`text-xs mt-0.5 italic ${textColor}`}>
                    "{installment.notes}"
                  </p>
                </div>
              )}
            </div>

            {/* Member & Seat Info with Student Photo */}
            {(() => {
              const rawPhoto = user?.photoUrl || '';
              const directPhoto = rawPhoto ? convertGoogleDriveUrlToDirect(rawPhoto) : '';
              return (
                <div className={`p-4 rounded-2xl border space-y-3 ${sectionBg}`}>
                  <div className="flex items-center justify-between">
                    <h4 className={`text-[10px] font-black uppercase tracking-wider ${subTextColor}`}>
                      विद्यार्थी व सीट विवरण (Student & Seat)
                    </h4>
                    {directPhoto && (
                      <span className="text-[9px] font-bold text-amber-400 flex items-center gap-1">
                        <Sparkles className="w-3 h-3" />
                        फोटो सत्यापित
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-3.5">
                    {/* Student Photo Thumbnail with Click-to-Lightbox */}
                    <button
                      type="button"
                      onClick={() => {
                        openStudentPhotoLightbox({
                          photoUrl: rawPhoto,
                          studentName: user?.name,
                          studentPhone: user?.phone,
                          seatNumber: seat?.seatNumber || booking.seatId,
                          cabinId: seat?.cabinId,
                          status: dueRemaining <= 0 ? 'PAID' : 'DUE',
                          planType: booking.bookingType || 'Installment Plan',
                          membershipType: booking.bookingType || 'Standard Plan',
                          startDate: booking.startDate,
                          entryDate: booking.timestamp || booking.startDate || user?.joinedDate,
                          expiryDate: booking.endDate,
                          durationMonths: booking.durationMonths,
                          paidAmount: totalPaid,
                          totalAmount: totalFee,
                          dueAmount: dueRemaining,
                          receiptNo: receiptNo,
                          approvedBy: installment.recordedByName || booking.approvedBy,
                          receiptBookName: booking.receiptBookName,
                          drivePhotoId: user?.drivePhotoId,
                          drivePhotoUrl: user?.drivePhotoUrl,
                          user: user || null,
                          booking: booking,
                          seat: seat || null
                        });
                      }}
                      className="relative group shrink-0 rounded-2xl overflow-hidden cursor-pointer focus:outline-none"
                      title="फोटो बड़ा देखने के लिए क्लिक करें"
                    >
                      {directPhoto ? (
                        <div className="w-14 h-18 sm:w-16 sm:h-20 rounded-2xl overflow-hidden border-2 border-amber-500/50 group-hover:border-amber-400 group-hover:scale-105 transition-all shadow-md bg-slate-950 flex items-center justify-center">
                          <img 
                            src={directPhoto} 
                            alt={user?.name || 'Student Photo'} 
                            referrerPolicy="no-referrer" 
                            className="w-full h-full object-cover select-none" 
                            loading="lazy" 
                          />
                          <div className="absolute inset-0 bg-black/30 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                            <Eye className="w-4 h-4 text-white drop-shadow" />
                          </div>
                        </div>
                      ) : (
                        <div className="w-14 h-18 sm:w-16 sm:h-20 rounded-2xl flex flex-col items-center justify-center bg-amber-600/20 border border-amber-500/30 text-amber-400 shadow-sm">
                          <UserIcon className="w-6 h-6 opacity-80" />
                          <span className="text-[8px] font-bold mt-1">{(user?.name || 'M').charAt(0).toUpperCase()}</span>
                        </div>
                      )}
                    </button>

                    <div className="grid grid-cols-2 gap-2.5 flex-1 min-w-0 text-xs">
                      <div>
                        <span className={`text-[10px] uppercase font-bold ${subTextColor}`}>विद्यार्थी नाम</span>
                        <p className={`font-black text-xs sm:text-[13px] mt-0.5 truncate ${textColor}`}>
                          {user?.name || 'साथी (Student)'}
                        </p>
                      </div>

                      <div>
                        <span className={`text-[10px] uppercase font-bold ${subTextColor}`}>मोबाइल नंबर</span>
                        <p className={`font-bold text-xs sm:text-[13px] mt-0.5 text-slate-300 font-mono truncate`}>
                          {user?.phone ? `+91 ${user.phone}` : 'उपलब्ध नहीं'}
                        </p>
                      </div>

                      <div>
                        <span className={`text-[10px] uppercase font-bold ${subTextColor}`}>सीट व केबिन</span>
                        <p className={`font-black text-xs sm:text-[13px] mt-0.5 text-amber-400 truncate`}>
                          सीट #{seatLabel} • {cabinLabel}
                        </p>
                      </div>

                      <div>
                        <span className={`text-[10px] uppercase font-bold ${subTextColor}`}>सदस्यता अवधि</span>
                        <p className={`font-bold text-[10.5px] mt-0.5 ${subTextColor} truncate`}>
                          {booking.startDate ? formatIST(booking.startDate, { dateOnly: true }) : ''} - {booking.endDate ? formatIST(booking.endDate, { dateOnly: true }) : ''}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })()}

            {/* Ledger Progress after this payment */}
            <div className={`p-4 rounded-2xl border space-y-2.5 ${sectionBg}`}>
              <div className="flex items-center justify-between text-xs">
                <span className={`text-[10px] font-black uppercase tracking-wider ${subTextColor}`}>
                  खाता बही स्थिति (Account Summary)
                </span>
                <span className={`text-[10px] font-black uppercase ${dueRemaining > 0 ? 'text-rose-400' : 'text-emerald-400'}`}>
                  {dueRemaining > 0 ? `वर्तमान शेष: ₹${dueRemaining.toLocaleString()}` : 'पूर्ण चुकता (No Dues)'}
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2 text-center text-xs pt-1">
                <div className="p-2 rounded-xl bg-black/20">
                  <span className={`text-[8.5px] uppercase font-bold ${subTextColor}`}>कुल फीस</span>
                  <p className={`font-black text-xs mt-0.5 ${textColor}`}>₹{totalFee.toLocaleString()}</p>
                </div>
                <div className="p-2 rounded-xl bg-black/20">
                  <span className="text-[8.5px] uppercase font-bold text-emerald-400">अब तक जमा</span>
                  <p className="font-black text-xs mt-0.5 text-emerald-400">₹{totalPaid.toLocaleString()}</p>
                  {installmentBreakdown.isMulti && (
                    <p className="text-[8.5px] font-mono font-bold text-emerald-300/80">
                      ({installmentBreakdown.expression})
                    </p>
                  )}
                </div>
                <div className="p-2 rounded-xl bg-black/20">
                  <span className={`text-[8.5px] uppercase font-bold ${dueRemaining > 0 ? 'text-rose-400' : 'text-slate-400'}`}>
                    शेष बकाया
                  </span>
                  <p className={`font-black text-xs mt-0.5 ${dueRemaining > 0 ? 'text-rose-400' : 'text-slate-400'}`}>
                    ₹{dueRemaining.toLocaleString()}
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Footer Actions */}
          <div className="p-3 sm:p-4 border-t border-white/10 bg-black/20 flex flex-wrap items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2 flex-1 min-w-0 w-full sm:w-auto sm:min-w-[240px]">
              <button
                type="button"
                onClick={() => setShowWhatsAppModal(true)}
                className="flex-1 px-3 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black uppercase tracking-wider flex items-center justify-center gap-1.5 shadow-lg shadow-emerald-600/30 transition-all cursor-pointer active:scale-95"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                <span>व्हाट्सएप</span>
              </button>

              <button
                type="button"
                onClick={() => handlePrintSlip('COMPACT_A5')}
                className="px-3 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-black uppercase tracking-wider flex items-center justify-center gap-1.5 shadow-md shadow-amber-500/25 transition-all cursor-pointer active:scale-95 min-h-[42px]"
                title="Compact White-Paper Installment Voucher Print"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Compact Slip</span>
              </button>

              <button
                type="button"
                onClick={() => handlePrintSlip('A4')}
                className="px-3 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white border border-slate-600 text-xs font-black uppercase tracking-wider flex items-center justify-center gap-1.5 shadow-md transition-all cursor-pointer active:scale-95 min-h-[42px]"
                title="Full A4 Letterhead Installment Voucher Print"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>A4 Print</span>
              </button>

              <button
                type="button"
                onClick={handleDownloadJpg}
                disabled={isExporting}
                className="px-3 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-xs font-black uppercase tracking-wider flex items-center justify-center gap-1.5 shadow-md shadow-cyan-500/25 transition-all cursor-pointer active:scale-95 disabled:opacity-50"
                title="डाउनलोड करें हाई-रेज़ोल्यूशन JPG इमेज"
              >
                {isExporting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
                <span>JPG स्लिप</span>
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl border border-white/10 text-slate-300 hover:text-white hover:bg-white/5 text-xs font-bold transition-all cursor-pointer text-center"
            >
              बंद करें (Close)
            </button>
          </div>
        </div>
      </div>

      {/* Embedded WhatsApp Dispatch Modal for this specific installment */}
      {showWhatsAppModal && (
        <InstallmentWhatsAppDispatchModal
          isOpen={showWhatsAppModal}
          onClose={() => setShowWhatsAppModal(false)}
          booking={booking}
          user={user}
          seat={seat}
          theme={theme}
          customInstallment={installment}
          mode="SINGLE_INSTALLMENT"
        />
      )}
    </>
  );
};
