import React, { useState, useMemo } from 'react';
import { 
  FileDown, Eye, Receipt, Calendar, ShieldCheck, 
  Loader2, User as UserIcon, Smartphone, Lock, 
  Shield, Printer, X, Download, Hash, CreditCard,
  UserCog, History, SmartphoneIcon, Bookmark, QrCode,
  CheckCircle, IndianRupee, Clock, Banknote, ShieldAlert, Book,
  Terminal, Cpu, Globe, Check, Fingerprint, Award, Layers, Zap, Armchair,
  Filter, PlusCircle, Search, MessageCircle, Crown, Sparkles
} from 'lucide-react';
import { User, Booking, AppSettings, Role, ReceiptBook, Seat } from './types';
import { Card, Button, Badge, AppTheme, formatIST } from './UI';
import { MockDb } from './services/mockDb';
import ReceiptModal from './ReceiptModal';
import { safeHtml2Jpg } from './src/utils/pdfExportHelper';
import { printHtmlElementDirect } from './src/utils/directPrintHelper';
import { generateReceiptHinglishWhatsApp, openWhatsAppDirect } from './src/utils/whatsappHelper';
import {
  getBookingPaidAmount,
  getBookingTotalFee,
  getBookingDueAmount,
  getBookingInstallmentBreakdown
} from './src/utils/bookingHelper';

interface ReceiptDownloadProps {
  user: User;
  bookings: Booking[];
  users: User[];
  seats: Seat[];
  receiptBooks: ReceiptBook[];
  theme: AppTheme;
  appSettings: AppSettings | null;
}

type ReceiptStatusFilter = 'ALL' | 'APPROVED' | 'EXPIRED' | 'COMING_SOON' | 'EXTENSION';

const ReceiptDownload: React.FC<ReceiptDownloadProps> = ({ 
  user, bookings, users, seats, receiptBooks, theme, appSettings 
}) => {
  const [selectedBooking, setSelectedBooking] = useState<Booking | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [statusFilter, setStatusFilter] = useState<ReceiptStatusFilter>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  const isLuxury = theme === 'LUXURY';
  const isRoyal = theme === 'ROYAL';
  const isDark = theme === 'DARK';

  const stats = useMemo(() => {
    const userBookings = bookings.filter(b => b.userId === user.id && b.status === 'APPROVED');
    const userExtensions = MockDb.getExtensionRequests().filter(e => e.userId === user.id && e.status === 'APPROVED');

    const totalPaid = userBookings.reduce((sum, b) => sum + getBookingPaidAmount(b), 0) +
                      userExtensions.reduce((sum, e) => sum + e.amount, 0);

    const activeBooking = bookings.find(b =>
      b.userId === user.id &&
      b.status === 'APPROVED' &&
      new Date(b.endDate) >= new Date()
    );

    const activeSeat = activeBooking ? seats.find(s => s.id === activeBooking.seatId) : null;

    const approvedCount = bookings.filter(b => b.userId === user.id && b.status === 'APPROVED').length;
    const totalCount = bookings.filter(b => b.userId === user.id).length;

    return {
      totalPaid,
      activeBooking,
      activeSeat,
      approvedCount,
      totalCount
    };
  }, [bookings, user.id, seats]);

  const filteredReceipts = useMemo(() => {
    let result = bookings.filter(b => 
      b.userId === user.id && 
      (b.status === 'APPROVED' || b.status === 'EXPIRED' || b.status === 'COMING_SOON' || b.status === 'CANCELLED')
    );

    if (statusFilter !== 'ALL' && statusFilter !== 'EXTENSION') {
      result = result.filter(b => b.status === statusFilter);
    }

    // Enrich b-ext bookings with data from extension requests if missing
    const extensions = MockDb.getExtensionRequests();
    result = result.map(b => {
      if (b.id.startsWith('b-ext-') && !b.upiReference) {
        const ext = extensions.find(e => e.userId === b.userId && e.receiptNo === b.receiptNo && e.status === 'APPROVED');
        if (ext) {
          return {
            ...b,
            paymentName: ext.paymentName,
            transactionTime: ext.transactionTime,
            upiReference: ext.upiReference,
            paymentMode: ext.paymentMode as any
          };
        }
      }
      return b;
    });

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      result = result.filter(b => 
        (b.receiptNo && String(b.receiptNo).toLowerCase().includes(q)) ||
        (b.seatId && String(b.seatId).toLowerCase().includes(q)) ||
        (b.upiReference && b.upiReference.toLowerCase().includes(q)) ||
        (b.paymentName && b.paymentName.toLowerCase().includes(q)) ||
        (b.bookingType && b.bookingType.toLowerCase().includes(q))
      );
    }

    return result.sort((a, b) => new Date(b.timestamp || b.startDate).getTime() - new Date(a.timestamp || a.startDate).getTime());
  }, [bookings, user.id, statusFilter, searchQuery]);

  const extensionReceipts = useMemo(() => {
    let extList = MockDb.getExtensionRequests().filter(r => r.userId === user.id);
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      extList = extList.filter(r => 
        (r.receiptNo && String(r.receiptNo).toLowerCase().includes(q)) ||
        (r.upiReference && r.upiReference.toLowerCase().includes(q)) ||
        (r.paymentName && r.paymentName.toLowerCase().includes(q))
      );
    }
    return extList.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
  }, [user.id, searchQuery]);

  const waitForPrintableElement = async (): Promise<HTMLElement | null> => {
    for (let i = 0; i < 8; i++) {
      const el = document.getElementById('receipt-printable-area');
      if (el) return el;
      await new Promise(r => requestAnimationFrame(() => r(undefined)));
    }
    return null;
  };

  const handleDirectPrint = async (targetBooking?: Booking) => {
    const bToUse = targetBooking || selectedBooking;
    if (targetBooking) {
      setSelectedBooking(targetBooking);
    }

    const element = await waitForPrintableElement();
    if (!element) {
      return;
    }

    printHtmlElementDirect('receipt-printable-area', {
      title: `Receipt_${bToUse?.receiptNo || 'Sync'}`,
      format: 'A4',
      inkSafe: true
    });
  };

  const handleDownloadJpg = async (targetBooking?: Booking) => {
    const bToUse = targetBooking || selectedBooking;
    if (targetBooking) {
      setSelectedBooking(targetBooking);
    }

    setIsGenerating(true);
    const element = await waitForPrintableElement();
    if (!element) {
      setIsGenerating(false);
      return;
    }

    try {
      await safeHtml2Jpg(element, {
        filename: `Receipt_${bToUse?.receiptNo || 'Sync'}.jpg`,
        scale: 2,
        quality: 0.92,
        backgroundColor: '#ffffff'
      });
    } catch (err) {
      console.error("JPG Download Error:", err);
    } finally {
      setIsGenerating(false);
    }
  };

  const handleWhatsAppShare = (b: Booking) => {
    const seatObj = seats.find(s => s.id === b.seatId);
    const approverName = users.find(u => u.id === b.approvedBy)?.name || 'System Administrator';
    const msg = generateReceiptHinglishWhatsApp({
      booking: b,
      user,
      seat: seatObj,
      appSettings,
      approverName
    });
    openWhatsAppDirect(user.phone, msg);
  };

  return (
    <div className="space-y-4 sm:space-y-6 animate-in fade-in duration-300 pb-16 px-2 sm:px-4 max-w-7xl mx-auto">
      
      {/* Header & Title Bar */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
        <div className="flex items-center gap-3">
          <div className={`p-3 rounded-2xl ${
            isRoyal ? 'bg-[#D4AF37]/20 text-[#D4AF37] border border-[#D4AF37]/40' : 
            isLuxury ? 'bg-amber-500/20 text-amber-400 border border-amber-500/40' : 
            'bg-indigo-600 text-white shadow-md'
          }`}>
            <Receipt className="w-6 h-6 sm:w-7 sm:h-7" />
          </div>
          <div>
            <h3 className={`text-xl sm:text-2xl md:text-3xl font-black tracking-tight uppercase leading-none ${
              isRoyal ? 'text-[#D4AF37]' : isLuxury ? 'text-amber-400' : 'text-slate-900 dark:text-white'
            }`}>
              My Receipts (शुल्क रसीदें)
            </h3>
            <p className="text-[10px] sm:text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider mt-1">
              Official Payment Records & Digital Receipts
            </p>
          </div>
        </div>
      </div>

      {/* Top Metric Cards - Mobile First Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {/* Total Payments */}
        <Card theme={theme} className="p-4 rounded-2xl flex items-center justify-between border shadow-sm relative overflow-hidden">
          <div className="space-y-1 z-10 text-left">
            <span className="text-[9px] sm:text-[10px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 block">
              TOTAL PAYMENTS (कुल भुगतान)
            </span>
            <p className="text-xl sm:text-2xl font-black text-emerald-600 dark:text-emerald-400 font-mono">
              ₹{stats.totalPaid}
            </p>
            <p className="text-[8.5px] text-slate-400 font-bold uppercase">
              {stats.approvedCount} Approved Receipts
            </p>
          </div>
          <div className="p-2.5 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 shrink-0 z-10">
            <IndianRupee className="w-5 h-5" />
          </div>
        </Card>

        {/* Space Allocation */}
        <Card theme={theme} className="p-4 rounded-2xl flex items-center justify-between border shadow-sm relative overflow-hidden">
          <div className="space-y-1 z-10 text-left">
            <span className="text-[9px] sm:text-[10px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 block">
              SEAT ALLOTMENT (आवंटित सीट)
            </span>
            {stats.activeSeat ? (
              <p className="text-base sm:text-lg font-black text-indigo-600 dark:text-indigo-400 uppercase tracking-tight truncate max-w-[200px]">
                Cabin {stats.activeSeat.cabinId} • Seat {stats.activeSeat.seatNumber}
              </p>
            ) : (
              <p className="text-sm font-black text-slate-500 uppercase">
                Roaming Access
              </p>
            )}
            <p className="text-[8.5px] text-slate-400 font-bold uppercase">
              Active Member Study Berth
            </p>
          </div>
          <div className="p-2.5 rounded-xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 shrink-0 z-10">
            <Armchair className="w-5 h-5" />
          </div>
        </Card>

        {/* Membership Expiry */}
        <Card theme={theme} className="p-4 rounded-2xl flex items-center justify-between border shadow-sm relative overflow-hidden">
          <div className="space-y-1 z-10 text-left">
            <span className="text-[9px] sm:text-[10px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 block">
              VALIDITY (वैधता समाप्ति)
            </span>
            {stats.activeBooking ? (
              <p className="text-sm sm:text-base font-black text-indigo-600 dark:text-indigo-300 uppercase tracking-tight font-mono">
                {formatIST(stats.activeBooking.endDate, { dateOnly: true })}
              </p>
            ) : (
              <p className="text-sm font-black text-rose-500 uppercase">
                Expired / Inactive
              </p>
            )}
            <p className="text-[8.5px] text-slate-400 font-bold uppercase">
              Official Chronological Range
            </p>
          </div>
          <div className="p-2.5 rounded-xl bg-purple-500/10 text-purple-600 dark:text-purple-400 shrink-0 z-10">
            <Clock className="w-5 h-5" />
          </div>
        </Card>
      </div>

      {/* Search & Filter Bar - Mobile Touch Optimized */}
      <div className="flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-center justify-between">
        {/* Horizontal Scroll Filter Chips */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0 scrollbar-none">
          {(['ALL', 'APPROVED', 'EXPIRED', 'COMING_SOON', 'EXTENSION'] as ReceiptStatusFilter[]).map(f => (
            <button
              key={f}
              onClick={() => setStatusFilter(f)}
              className={`px-3 py-1.5 rounded-xl text-[10px] sm:text-xs font-black uppercase tracking-wider transition-all whitespace-nowrap cursor-pointer border ${
                statusFilter === f 
                  ? 'bg-indigo-600 border-indigo-600 text-white shadow-md' 
                  : 'bg-white dark:bg-slate-800/80 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700'
              }`}
            >
              {f === 'ALL' ? 'All Records (सभी)' : f === 'EXTENSION' ? 'Extensions' : f.replace('_', ' ')}
            </button>
          ))}
        </div>

        {/* Search Input */}
        <div className="relative min-w-0 w-full sm:w-auto sm:min-w-[220px]">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search receipt #, seat, or ref..."
            className="w-full pl-9 pr-3 py-2 text-xs font-semibold rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>
      </div>

      {/* Receipts List - Responsive Grid & Mobile Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
        {statusFilter !== 'EXTENSION' && filteredReceipts.map((b) => {
          const seatObj = seats.find(s => s.id === b.seatId);
          const isCancelled = b.status === 'CANCELLED';
          const isExpired = b.status === 'EXPIRED';

          return (
            <Card 
              key={b.id} 
              theme={theme} 
              className={`p-4 rounded-2xl border transition-all hover:shadow-md flex flex-col justify-between gap-3 ${
                isCancelled ? 'border-rose-500/30 bg-rose-500/5' :
                isExpired ? 'border-red-500/30 bg-red-500/5' : 
                'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900'
              }`}
            >
              {/* Card Top Row */}
              <div className="flex items-start justify-between gap-2.5">
                <div className="flex items-center gap-3">
                  <div className={`w-11 h-11 rounded-xl flex flex-col items-center justify-center font-black shadow-sm shrink-0 ${
                    isCancelled ? 'bg-rose-600 text-white' :
                    isExpired ? 'bg-red-600 text-white' : 
                    b.status === 'COMING_SOON' ? 'bg-indigo-600 text-white' : 
                    'bg-emerald-600 text-white'
                  }`}>
                    <span className="text-[7px] uppercase tracking-wider opacity-80">NO.</span>
                    <span className="text-xs font-black font-mono leading-none">
                      #{String(b.receiptNo || b.id.slice(-4)).slice(-4)}
                    </span>
                  </div>
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <h4 className="text-sm sm:text-base font-black uppercase text-slate-900 dark:text-white">
                        Receipt #{b.receiptNo || b.id.slice(-6).toUpperCase()}
                      </h4>
                      <Badge status={b.status} />
                    </div>
                    <p className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase mt-0.5">
                      {b.bookingType || 'STANDARD'} • {formatIST(b.timestamp || b.startDate, { dateOnly: true })}
                    </p>
                  </div>
                </div>

                {/* Amount */}
                {(() => {
                  const paidAmt = getBookingPaidAmount(b);
                  const breakdown = getBookingInstallmentBreakdown(b);
                  return (
                    <div className="text-right">
                      <span className={`text-lg sm:text-xl font-black font-mono ${
                        isRoyal ? 'text-[#D4AF37]' : isLuxury ? 'text-amber-400' : 'text-emerald-600 dark:text-emerald-400'
                      }`}>
                        ₹{paidAmt}
                      </span>
                      {breakdown.isMulti && (
                        <span className="text-[9.5px] font-mono font-bold text-emerald-600 dark:text-emerald-400 block">
                          ({breakdown.expression})
                        </span>
                      )}
                      <span className="text-[9px] font-bold text-slate-400 uppercase block">
                        {b.paymentMode || 'CASH'}
                      </span>
                    </div>
                  );
                })()}
              </div>

              {/* Card Details Grid */}
              <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-750 grid grid-cols-2 gap-2 text-xs">
                <div>
                  <span className="text-[9px] font-bold text-slate-400 uppercase block">Allotted Berth / सीट</span>
                  {seatObj ? (
                    <span className="font-black text-indigo-600 dark:text-indigo-400 uppercase">
                      Cabin {seatObj.cabinId} • Seat {seatObj.seatNumber}
                    </span>
                  ) : (
                    <span className="font-bold text-slate-500 uppercase">Roaming Seat</span>
                  )}
                </div>
                <div>
                  <span className="text-[9px] font-bold text-slate-400 uppercase block">Shift / Timing</span>
                  <span className="font-bold text-slate-700 dark:text-slate-200 truncate block">
                    {b.slotTime || b.shiftType || 'Full Day (24x7)'}
                  </span>
                </div>
                <div className="col-span-2 flex justify-between items-center pt-1 border-t border-slate-200/60 dark:border-slate-700/60 text-[11px]">
                  <span className="text-slate-500 font-medium">Valid:</span>
                  <span className="font-mono font-bold text-slate-800 dark:text-slate-200">
                    {formatIST(b.startDate, { dateOnly: true })} ➔ {formatIST(b.endDate, { dateOnly: true })}
                  </span>
                </div>
                {(() => {
                  const breakdown = getBookingInstallmentBreakdown(b);
                  const dueAmt = getBookingDueAmount(b);
                  const totalFee = getBookingTotalFee(b);
                  if (!breakdown.hasInstallments && dueAmt <= 0) return null;
                  return (
                    <div className="col-span-2 flex justify-between items-center p-1.5 rounded-lg bg-amber-500/10 border border-amber-500/20 text-[10.5px] gap-2 flex-wrap">
                      <span className="font-bold text-amber-700 dark:text-amber-400">
                        {dueAmt > 0
                          ? `किश्त शेष: ₹${dueAmt}`
                          : breakdown.isMulti
                            ? `किश्त पूर्ण (${breakdown.expression} = ₹${breakdown.totalPaid})`
                            : 'किश्त पूर्ण (Paid in Full)'}
                      </span>
                      <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400">
                        Total: ₹{totalFee}
                      </span>
                    </div>
                  );
                })()}
                {b.upiReference && (
                  <div className="col-span-2 text-[10px] text-slate-500 truncate">
                    <span className="font-bold">UPI Ref:</span> <span className="font-mono">{b.upiReference}</span>
                  </div>
                )}
              </div>

              {/* Action Buttons Row */}
              <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setSelectedBooking(b)}
                  className="flex-1 py-2 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold text-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer"
                >
                  <Eye className="w-3.5 h-3.5" /> View Receipt
                </button>

                <button
                  type="button"
                  onClick={() => handleWhatsAppShare(b)}
                  className="p-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white transition-all cursor-pointer"
                  title="WhatsApp Share"
                >
                  <MessageCircle className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={() => handleDirectPrint(b)}
                  className="p-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white transition-all cursor-pointer"
                  title="Direct Print Receipt"
                >
                  <Printer className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={() => handleDownloadJpg(b)}
                  className="p-2.5 rounded-xl bg-teal-600 hover:bg-teal-500 text-white transition-all cursor-pointer"
                  title="Download 4K JPG"
                >
                  <FileDown className="w-4 h-4" />
                </button>
              </div>
            </Card>
          );
        })}

        {/* Extensions List when filtered */}
        {statusFilter === 'EXTENSION' && extensionReceipts.map((r) => (
          <Card 
            key={r.id} 
            theme={theme} 
            className="p-4 rounded-2xl border border-emerald-500/20 bg-emerald-500/5 transition-all hover:shadow-md flex flex-col justify-between gap-3"
          >
            <div className="flex items-start justify-between gap-2.5">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-xl bg-emerald-600 text-white flex flex-col items-center justify-center font-black shadow-sm shrink-0">
                  <span className="text-[7px] uppercase tracking-wider opacity-80">EXT.</span>
                  <span className="text-xs font-black font-mono leading-none">
                    {r.receiptNo ? `#${String(r.receiptNo).slice(-3)}` : 'REQ'}
                  </span>
                </div>
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h4 className="text-sm sm:text-base font-black uppercase text-slate-900 dark:text-white">
                      Extension #{r.receiptNo || r.id.slice(-6)}
                    </h4>
                    <Badge status={r.status} />
                  </div>
                  <p className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase mt-0.5">
                    +{r.extendedDays} Days Extended • {formatIST(r.timestamp, { dateOnly: true })}
                  </p>
                </div>
              </div>

              <div className="text-right">
                <span className="text-lg sm:text-xl font-black font-mono text-emerald-600 dark:text-emerald-400">
                  ₹{r.amount}
                </span>
                <span className="text-[9px] font-bold text-slate-400 uppercase block">
                  {r.paymentMode}
                </span>
              </div>
            </div>

            <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-750 text-xs space-y-1">
              <div className="flex justify-between items-center">
                <span className="text-slate-400 font-medium">New Validity Date:</span>
                <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">{r.newEndDate}</span>
              </div>
              {r.upiReference && (
                <div className="text-[10px] text-slate-500 truncate">
                  <span className="font-bold">UPI Ref:</span> <span className="font-mono">{r.upiReference}</span>
                </div>
              )}
            </div>

            <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => {
                  const mockBooking: any = {
                    id: r.id.startsWith('b-ext') ? r.id : `b-ext-${r.id}`,
                    userId: r.userId,
                    amount: r.amount,
                    receiptNo: r.receiptNo || 'PENDING',
                    status: r.status,
                    startDate: r.currentEndDate,
                    endDate: r.newEndDate,
                    timestamp: r.timestamp,
                    bookingType: 'RENEWAL',
                    paymentMode: r.paymentMode,
                    paymentName: r.paymentName,
                    transactionTime: r.transactionTime,
                    upiReference: r.upiReference
                  };
                  setSelectedBooking(mockBooking);
                }}
                className="flex-1 py-2 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold text-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer"
              >
                <Eye className="w-3.5 h-3.5" /> View Receipt
              </button>
            </div>
          </Card>
        ))}

        {/* Empty State */}
        {((statusFilter !== 'EXTENSION' && filteredReceipts.length === 0) || (statusFilter === 'EXTENSION' && extensionReceipts.length === 0)) && (
          <div className="col-span-full py-12 text-center rounded-2xl border-2 border-dashed border-slate-300 dark:border-slate-800 flex flex-col items-center justify-center">
            <Receipt className="w-12 h-12 text-slate-400 mb-2 opacity-50" />
            <p className="font-bold text-sm text-slate-600 dark:text-slate-300 uppercase">
              No matching receipts found
            </p>
            <p className="text-xs text-slate-400 mt-0.5">
              All payment receipts will appear here once approved.
            </p>
          </div>
        )}
      </div>

      {/* Dedicated Interactive Receipt Modal */}
      {selectedBooking && (
        <ReceiptModal
          isOpen={!!selectedBooking}
          onClose={() => setSelectedBooking(null)}
          booking={selectedBooking}
          user={user}
          users={users}
          seats={seats}
          appSettings={appSettings}
          theme={theme}
          isGenerating={isGenerating}
          onDownloadJpg={() => handleDownloadJpg(selectedBooking)}
        />
      )}
    </div>
  );
};

export default ReceiptDownload;
