import React, { useState, useMemo } from 'react';
import { 
  X, Download, ShieldCheck, QrCode, Loader2, RefreshCw, Clock, PlusCircle, 
  UserPlus, AlertCircle, Layers, MessageCircle, Printer, Sparkles, Crown, 
  Award, Sun, Moon, Check, Eye, Ban, Trash2, Image as ImageIcon
} from 'lucide-react';
import { Booking, User, AppSettings, Seat, Role } from './types';
import { Badge, Button, AppTheme, formatIST } from './UI';
import ReceiptContent from './ReceiptContent';
import { generateReceiptHinglishWhatsApp, openWhatsAppDirect } from './src/utils/whatsappHelper';
import { useBackHandler } from './src/utils/navigationManager';
import { printHtmlElementDirect } from './src/utils/directPrintHelper';
import { safeHtml2Jpg } from './src/utils/pdfExportHelper';

interface ReceiptModalProps {
  isOpen: boolean;
  onClose: () => void;
  booking: Booking;
  user: User;
  users: User[];
  seats: Seat[];
  appSettings: AppSettings | null;
  theme: AppTheme;
  isGenerating?: boolean;
  onDownload?: () => void;
  onDownloadJpg?: () => void;
  onDownloadIdCard?: () => void;
  onDownloadBoth?: () => void;
  onCancelReceipt?: (booking: Booking) => void;
  canCancel?: boolean;
  onDeleteReceipt?: (booking: Booking) => void;
  canDelete?: boolean;
}

const ReceiptModal: React.FC<ReceiptModalProps> = ({ 
  isOpen, onClose, booking, user, users, seats, appSettings, theme: initialTheme, isGenerating = false, 
  onDownloadJpg, onDownloadIdCard, onCancelReceipt, canCancel,
  onDeleteReceipt, canDelete
}) => {
  useBackHandler(isOpen, onClose, 35, 'receiptModal');

  const [modalTheme, setModalTheme] = useState<AppTheme>(initialTheme || 'STANDARD');
  const [printFormat, setPrintFormat] = useState<'A4' | 'COMPACT_A5' | 'THERMAL'>('A4');
  const [inkSafePrint, setInkSafePrint] = useState<boolean>(true);
  const [copySuccess, setCopySuccess] = useState(false);

  const safeBooking = useMemo(() => {
    return {
      ...booking,
      id: String(booking?.id || 'rec-temp'),
      receiptNo: booking?.receiptNo || (booking?.id ? String(booking.id).slice(-6).toUpperCase() : 'REC101'),
      status: booking?.status || 'APPROVED',
      startDate: booking?.startDate || new Date().toISOString(),
      endDate: booking?.endDate || new Date().toISOString(),
      amount: Number(booking?.amount || 0),
      seatId: booking?.seatId || '',
      seatNumber: (booking as any)?.seatNumber || ''
    };
  }, [booking]);

  const safeUser = useMemo(() => {
    return {
      id: user?.id || safeBooking.userId || 'usr-1',
      name: user?.name || (booking as any)?.userName || 'Library Member',
      phone: user?.phone || (booking as any)?.phone || '',
      role: user?.role || Role.USER,
      status: user?.status || 'ACTIVE',
      username: user?.username || 'member',
      pin: user?.pin || '1234',
      password: user?.password || '123',
      photoUrl: user?.photoUrl || users?.find(u => u.id === (user?.id || safeBooking.userId))?.photoUrl || (booking as any)?.photoUrl || '',
      drivePhotoId: user?.drivePhotoId || users?.find(u => u.id === (user?.id || safeBooking.userId))?.drivePhotoId || '',
      drivePhotoUrl: user?.drivePhotoUrl || users?.find(u => u.id === (user?.id || safeBooking.userId))?.drivePhotoUrl || ''
    };
  }, [user, safeBooking.userId, booking, users]);

  const approver = useMemo(() => {
    if (!safeBooking.approvedBy) return 'System Administrator';
    return users.find(u => u.id === safeBooking.approvedBy)?.name || 'Authorized Admin';
  }, [safeBooking.approvedBy, users]);

  const allocatedSeat = useMemo(() => {
    const sId = safeBooking.seatId;
    const sNum = safeBooking.seatNumber;
    return seats?.find(s => (sId && s.id === sId) || (sNum && s.seatNumber === sNum)) || null;
  }, [seats, safeBooking.seatId, safeBooking.seatNumber]);

  const isExpired = useMemo(() => {
    if (safeBooking.status === 'EXPIRED') return true;
    const now = new Date();
    const end = safeBooking.endDate ? new Date(safeBooking.endDate) : now;
    return !isNaN(end.getTime()) ? now > end : false;
  }, [safeBooking.status, safeBooking.endDate]);

  const handleWhatsAppDispatch = () => {
    const msg = generateReceiptHinglishWhatsApp({
      booking: safeBooking as any,
      user: safeUser,
      seat: allocatedSeat,
      appSettings,
      approverName: approver
    });
    openWhatsAppDirect(safeUser.phone, msg);
  };

  const [localExportingJpg, setLocalExportingJpg] = useState(false);

  const handlePrintNative = () => {
    const title = `Receipt_${safeBooking.receiptNo || safeBooking.id.slice(-6).toUpperCase()}_${safeUser.name}`;
    printHtmlElementDirect('receipt-printable-area', {
      title,
      format: printFormat === 'THERMAL' ? 'THERMAL_80MM' : printFormat === 'COMPACT_A5' ? 'COMPACT_A5' : 'A4',
      thermal: printFormat === 'THERMAL',
      inkSafe: inkSafePrint && modalTheme !== 'STANDARD'
    });
  };

  const handleSaveJpg = async () => {
    if (onDownloadJpg) {
      onDownloadJpg();
      return;
    }
    const el = document.getElementById('receipt-printable-area');
    if (!el) return;
    setLocalExportingJpg(true);
    try {
      await safeHtml2Jpg(el, {
        filename: `Receipt_${safeBooking.receiptNo || safeBooking.id.slice(-6).toUpperCase()}.jpg`,
        scale: 2.5,
        quality: 0.95,
        backgroundColor: '#ffffff'
      });
    } catch (err) {
      console.error('Receipt JPG Export failed:', err);
    } finally {
      setLocalExportingJpg(false);
    }
  };

  const receiptStyle = useMemo(() => {
    if (isExpired) {
      return {
        primary: 'text-red-600',
        bg: 'bg-red-600',
        label: 'EXPIRED RECEIPT',
        icon: <AlertCircle className="w-4 h-4" />
      };
    }

    const isExtension = safeBooking.id ? String(safeBooking.id).startsWith('b-ext-') : false;
    const type = isExtension ? 'EXTENSION' : safeBooking.bookingType;

    switch (type) {
      case 'RENEWAL':
        return {
          primary: 'text-indigo-600',
          bg: 'bg-indigo-600',
          label: 'RENEWAL MEMBERSHIP',
          icon: <RefreshCw className="w-4 h-4" />
        };
      case 'TEMPORARY':
        return {
          primary: 'text-amber-600',
          bg: 'bg-amber-600',
          label: 'TEMPORARY PASS',
          icon: <Clock className="w-4 h-4" />
        };
      case 'EXTENSION':
        return {
          primary: 'text-emerald-600',
          bg: 'bg-emerald-600',
          label: 'MEMBERSHIP EXTENSION',
          icon: <PlusCircle className="w-4 h-4" />
        };
      default:
        return {
          primary: 'text-indigo-600',
          bg: 'bg-indigo-600',
          label: safeBooking.bookingType === 'NEW' ? 'NEW ADMISSION' : (safeBooking.bookingType || 'OFFICIAL RECEIPT'),
          icon: <UserPlus className="w-4 h-4" />
        };
    }
  }, [safeBooking.bookingType, safeBooking.id, isExpired]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[1000] bg-black/85 backdrop-blur-md flex flex-col items-center justify-start p-2 sm:p-4 md:p-6 animate-in fade-in duration-200 overflow-y-auto">
      <div className="w-full max-w-4xl py-2 sm:py-6 flex flex-col items-center">
        
        {/* Modal Top Control Bar */}
        <div className="no-print w-full flex flex-col sm:flex-row justify-between items-stretch sm:items-center gap-3 mb-3 sm:mb-5 text-white px-1 sm:px-2">
          <div className="flex items-center justify-between sm:justify-start gap-3">
            <div className="flex items-center gap-2.5">
              <div className={`p-2 sm:p-2.5 ${receiptStyle.bg} rounded-xl shadow-lg text-white shrink-0`}>
                <ShieldCheck className="w-5 h-5 sm:w-6 sm:h-6" />
              </div>
              <div>
                <h2 className="font-black text-base sm:text-xl uppercase tracking-tight text-white flex items-center gap-2">
                  Receipt #{safeBooking.receiptNo || safeBooking.id.slice(-6).toUpperCase()}
                </h2>
                <p className="text-[10px] sm:text-xs font-bold text-slate-300">
                  {safeUser.name} • {formatIST(safeBooking.startDate, { dateOnly: true })}
                </p>
              </div>
            </div>

            <button 
              onClick={onClose} 
              className="sm:hidden p-2 bg-white/10 hover:bg-rose-600 rounded-full transition-all text-white cursor-pointer"
              title="Close Preview"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Format & Theme Quick Switcher in Modal */}
          <div className="flex flex-wrap items-center justify-between sm:justify-end gap-2 bg-slate-900/90 p-1.5 rounded-2xl border border-slate-700/60 shadow-inner">
            {/* Format toggle: A4 Formal vs Compact A5 vs 80mm Slip */}
            <div className="flex items-center gap-1 border-r border-slate-700 pr-2 mr-1">
              <button
                type="button"
                onClick={() => setPrintFormat('A4')}
                className={`px-2.5 py-1.5 rounded-xl text-[10px] font-black transition-all cursor-pointer whitespace-nowrap ${
                  printFormat === 'A4'
                    ? 'bg-teal-500 text-slate-950 shadow-xs'
                    : 'text-slate-300 hover:text-white'
                }`}
                title="Full A4 Formal Letterhead Receipt"
              >
                A4 Formal
              </button>
              <button
                type="button"
                onClick={() => setPrintFormat('COMPACT_A5')}
                className={`px-2.5 py-1.5 rounded-xl text-[10px] font-black transition-all cursor-pointer whitespace-nowrap ${
                  printFormat === 'COMPACT_A5'
                    ? 'bg-teal-500 text-slate-950 shadow-xs'
                    : 'text-slate-300 hover:text-white'
                }`}
                title="Compact Half-A4 / A5 Receipt"
              >
                Compact A5
              </button>
              <button
                type="button"
                onClick={() => setPrintFormat('THERMAL')}
                className={`px-2.5 py-1.5 rounded-xl text-[10px] font-black transition-all cursor-pointer whitespace-nowrap ${
                  printFormat === 'THERMAL'
                    ? 'bg-teal-500 text-slate-950 shadow-xs'
                    : 'text-slate-300 hover:text-white'
                }`}
                title="80mm POS Counter Slip"
              >
                80mm Slip
              </button>
            </div>

            {/* Ink-Safe Crisp White Paper Toggle */}
            <button
              type="button"
              onClick={() => setInkSafePrint((v) => !v)}
              className={`px-2.5 py-1.5 rounded-xl text-[10px] font-black transition-all cursor-pointer whitespace-nowrap border ${
                inkSafePrint
                  ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                  : 'bg-slate-800 text-slate-400 border-slate-700 hover:text-white'
              }`}
              title="Print crisp white ink-saving paper regardless of dark preview theme"
            >
              {inkSafePrint ? 'White Paper: ON' : 'White Paper: OFF'}
            </button>

            <span className="text-[9px] font-black uppercase tracking-wider text-slate-400 pl-2 hidden md:inline">
              Theme:
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setModalTheme('STANDARD')}
                className={`px-2.5 py-1 rounded-xl text-[10px] font-black transition-all flex items-center gap-1 cursor-pointer ${
                  modalTheme === 'STANDARD' 
                    ? 'bg-white text-slate-900 shadow-md font-black' 
                    : 'text-slate-300 hover:text-white'
                }`}
                title="Light Standard Theme"
              >
                <Sun className="w-3 h-3" /> Light
              </button>
              <button
                type="button"
                onClick={() => setModalTheme('DARK')}
                className={`px-2.5 py-1 rounded-xl text-[10px] font-black transition-all flex items-center gap-1 cursor-pointer ${
                  modalTheme === 'DARK' 
                    ? 'bg-slate-800 text-cyan-400 border border-slate-600 shadow-md font-black' 
                    : 'text-slate-300 hover:text-white'
                }`}
                title="Dark Cyber Theme"
              >
                <Moon className="w-3 h-3" /> Dark
              </button>
              <button
                type="button"
                onClick={() => setModalTheme('LUXURY')}
                className={`px-2.5 py-1 rounded-xl text-[10px] font-black transition-all flex items-center gap-1 cursor-pointer ${
                  modalTheme === 'LUXURY' 
                    ? 'bg-amber-500 text-black shadow-md font-black' 
                    : 'text-amber-400/80 hover:text-amber-300'
                }`}
                title="Luxury Gold Theme"
              >
                <Award className="w-3 h-3" /> Luxury
              </button>
              <button
                type="button"
                onClick={() => setModalTheme('ROYAL')}
                className={`px-2.5 py-1 rounded-xl text-[10px] font-black transition-all flex items-center gap-1 cursor-pointer ${
                  modalTheme === 'ROYAL' 
                    ? 'bg-[#D4AF37] text-[#001438] shadow-md font-black' 
                    : 'text-[#D4AF37]/80 hover:text-[#D4AF37]'
                }`}
                title="Royal Imperial Theme"
              >
                <Crown className="w-3 h-3" /> Royal
              </button>
            </div>

            <button 
              onClick={onClose} 
              className="hidden sm:flex p-2 bg-white/10 hover:bg-rose-600 rounded-full transition-all text-white ml-2 cursor-pointer"
              title="Close Preview"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Receipt Container Wrapper */}
        <div className={`w-full flex justify-center overflow-x-auto p-0 sm:p-2 transition-all duration-300 ${printFormat === 'THERMAL' ? 'max-w-[110mm]' : printFormat === 'COMPACT_A5' ? 'max-w-[155mm]' : ''}`}>
          <ReceiptContent 
            booking={safeBooking as any}
            user={safeUser as any}
            users={users}
            seats={seats}
            appSettings={appSettings}
            receiptStyle={receiptStyle}
            isExpired={isExpired}
            approver={approver}
            theme={modalTheme}
          />
        </div>

        {/* Streamlined Professional Action Bar (Direct Print + 4K JPG + WhatsApp, Zero PDF) */}
        <div className="no-print mt-4 sm:mt-5 flex flex-col gap-2.5 w-full max-w-[210mm] px-1 sm:px-2">
          {/* Primary Direct Print, 4K JPG & WhatsApp Row */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <button
              type="button"
              onClick={handlePrintNative}
              className="py-3.5 px-4 rounded-2xl bg-gradient-to-r from-cyan-500 to-teal-500 hover:from-cyan-400 hover:to-teal-400 text-slate-950 font-black text-xs sm:text-sm uppercase tracking-wider flex items-center justify-center gap-2 transition-all shadow-lg shadow-teal-900/30 cursor-pointer active:scale-[0.99] min-h-[44px]"
              title="Print crisp official receipt directly (A4, Compact A5, or 80mm Slip)"
            >
              <Printer className="w-4 h-4 sm:w-5 sm:h-5 shrink-0" />
              <span>Print ({printFormat === 'THERMAL' ? '80mm Slip' : printFormat === 'COMPACT_A5' ? 'Compact A5' : 'A4 Formal'})</span>
            </button>

            <button 
              type="button"
              onClick={handleSaveJpg}
              disabled={isGenerating || localExportingJpg}
              className="py-3.5 px-4 rounded-2xl bg-indigo-600 hover:bg-indigo-500 text-white font-black text-xs sm:text-sm uppercase tracking-wider shadow-lg shadow-indigo-900/40 flex items-center justify-center gap-2 transition-all cursor-pointer active:scale-[0.99] disabled:opacity-50 border border-indigo-400/40 min-h-[44px]"
            >
              {(isGenerating || localExportingJpg) ? <Loader2 className="w-4 h-4 sm:w-5 sm:h-5 animate-spin" /> : <ImageIcon className="w-4 h-4 sm:w-5 sm:h-5 shrink-0" />}
              <span>{(isGenerating || localExportingJpg) ? 'Saving JPG...' : 'Save 4K JPG'}</span>
            </button>

            <button
              type="button"
              onClick={handleWhatsAppDispatch}
              className="py-3.5 px-4 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs sm:text-sm uppercase tracking-wider shadow-lg shadow-emerald-900/40 flex items-center justify-center gap-2 transition-all cursor-pointer active:scale-[0.99] border border-emerald-400/40 min-h-[44px]"
            >
              <MessageCircle className="w-4 h-4 sm:w-5 sm:h-5 text-white shrink-0" />
              <span>WhatsApp Share</span>
            </button>
          </div>

          {onDownloadIdCard && (
            <button 
              type="button"
              onClick={onDownloadIdCard}
              disabled={isGenerating}
              className="w-full py-3 rounded-2xl bg-purple-600/90 hover:bg-purple-500 text-white font-black text-xs uppercase tracking-wider shadow-md flex items-center justify-center gap-2 transition-all cursor-pointer active:scale-[0.99] disabled:opacity-50 border border-purple-400/40"
            >
              {isGenerating ? <Loader2 className="w-4 h-4 animate-spin" /> : <QrCode className="w-4 h-4" />}
              <span>{isGenerating ? 'Generating Card...' : 'Download Member ID Card'}</span>
            </button>
          )}

          {/* Cancellation Notice or Cancel/Delete Administrative Controls */}
          {safeBooking.status === 'CANCELLED' ? (
            <div className="p-3.5 rounded-2xl bg-rose-500/15 border-2 border-rose-500/40 text-rose-300 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 shadow-lg">
              <div className="flex items-center gap-2.5">
                <AlertCircle className="w-5 h-5 text-rose-400 shrink-0" />
                <div className="text-xs">
                  <p className="font-black text-white">यह रसीद CANCELLED (निरस्त) है</p>
                  <p className="text-[11px] opacity-80">स्प्रेडशीट के BOOKINGS शीट में 'recieptstatus' कॉलम = 'cancel'</p>
                </div>
              </div>
              <span className="px-2.5 py-1 rounded-full bg-rose-600 text-white text-[10px] font-black uppercase font-mono tracking-wider shadow-sm">
                recieptstatus: cancel
              </span>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {canCancel && onCancelReceipt && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onCancelReceipt(booking);
                  }}
                  className="w-full py-2.5 px-3 rounded-xl bg-rose-600/20 hover:bg-rose-600/30 text-rose-300 border border-rose-500/40 text-[11px] font-black uppercase tracking-wider flex items-center justify-center gap-1.5 transition-all cursor-pointer hover:border-rose-500 active:scale-[0.99]"
                >
                  <Ban className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                  <span>रसीद निरस्त करें (Cancel Receipt)</span>
                </button>
              )}

              {canDelete && onDeleteReceipt && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onDeleteReceipt(booking);
                  }}
                  className="w-full py-2.5 px-3 rounded-xl bg-red-600/20 hover:bg-red-600/30 text-red-300 border border-red-500/40 text-[11px] font-black uppercase tracking-wider flex items-center justify-center gap-1.5 transition-all cursor-pointer hover:border-red-500 active:scale-[0.99]"
                >
                  <Trash2 className="w-3.5 h-3.5 text-red-400 shrink-0" />
                  <span>रसीद डिलीट करें (Delete Record)</span>
                </button>
              )}
            </div>
          )}

          <button 
            type="button"
            onClick={onClose}
            className="w-full py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white font-bold text-xs uppercase tracking-wider transition-all cursor-pointer flex items-center justify-center gap-2 border border-white/20"
          >
            Close Preview (बंद करें)
          </button>
        </div>
      </div>
    </div>
  );
};

export default ReceiptModal;
