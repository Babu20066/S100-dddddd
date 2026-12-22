import React, { useState, useMemo, useEffect } from 'react';
import { 
  Lock, ShieldCheck, Key, Smartphone, 
  Fingerprint, Save, Loader2, Info, CheckCircle, 
  Calendar, Shield, UserCog, Terminal,
  FileText, Image as ImageIcon,
  QrCode, Copy, Check, Share2, Sparkles,
  Eye, EyeOff, Building, Zap,
  Clock, Printer, Camera,
  Receipt, Coins, X
} from 'lucide-react';
import {
  safeHtml2Jpg,
  printElementViaPortal
} from './src/utils/pdfExportHelper';
import OfflineQrImg from './src/components/OfflineQrImg';
import { User, Booking, Seat, AppSettings } from './types';
import { AppTheme } from './UI';
import { MockDb } from './services/mockDb';
import { StudentPhotoUploadBox } from './src/components/StudentPhotoUploadBox';
import { convertGoogleDriveUrlToDirect } from './src/utils/studentPhotoHelper';
import { formatCleanSeatNumber } from './src/utils/seatHelper';
import { useBackHandler } from './src/utils/navigationManager';

interface YourDetailsViewProps {
  user: User;
  theme: AppTheme;
  onRefresh: () => Promise<void>;
  bookings?: Booking[];
  seats?: Seat[];
  appSettings?: AppSettings;
}

type ActiveVaultTab = 'CARDS' | 'LEDGER' | 'PROFILE' | 'SECURITY';
type CardFace = 'FRONT' | 'BACK' | 'BOTH';
type CardStylePreset = 'COBALT' | 'GOLD' | 'EMERALD' | 'TITANIUM';

const YourDetailsView: React.FC<YourDetailsViewProps> = ({ 
  user, 
  theme, 
  onRefresh, 
  bookings = [], 
  seats = [],
  appSettings 
}) => {
  const [activeTab, setActiveTab] = useState<ActiveVaultTab>('CARDS');
  const [cardFace, setCardFace] = useState<CardFace>('FRONT');
  const [cardStyle, setCardStyle] = useState<CardStylePreset>('COBALT');
  const [newPin, setNewPin] = useState(String(user.pin || ''));
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);
  const [downloadingType, setDownloadingType] = useState<string | null>(null);
  const [showPin, setShowPin] = useState(false);
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [showQrModal, setShowQrModal] = useState(false);
  const [showPhotoModal, setShowPhotoModal] = useState(false);
  const [showVaultReportModal, setShowVaultReportModal] = useState(false);
  const [vaultNotice, setVaultNotice] = useState<{ type: 'SUCCESS' | 'ERROR'; text: string } | null>(null);
  const [localPhotoUrl, setLocalPhotoUrl] = useState<string>(user.photoUrl || '');

  // Hierarchical Back Handlers for My Vault Profile
  useBackHandler(showQrModal, () => setShowQrModal(false), 40, 'vault-qr-modal');
  useBackHandler(showPhotoModal, () => setShowPhotoModal(false), 40, 'vault-photo-modal');
  useBackHandler(showVaultReportModal, () => setShowVaultReportModal(false), 38, 'vault-report-modal');
  useBackHandler(activeTab !== 'CARDS', () => setActiveTab('CARDS'), 15, 'vault-subtab');

  const showVaultFeedback = (type: 'SUCCESS' | 'ERROR', text: string) => {
    setVaultNotice({ type, text });
    setTimeout(() => setVaultNotice(null), 4000);
  };

  useEffect(() => {
    setLocalPhotoUrl(user.photoUrl || '');
  }, [user.photoUrl]);

  const activeDisplayPhoto = useMemo(() => {
    return localPhotoUrl ? convertGoogleDriveUrlToDirect(localPhotoUrl) : '';
  }, [localPhotoUrl]);

  // Active seat for this user
  const assignedSeat = useMemo(() => {
    return seats.find(s => s.currentUserId === user.id || s.seattemporaryuserid === user.id);
  }, [seats, user.id]);

  // All user bookings sorted newest first
  const myBookings = useMemo(() => {
    return [...(bookings || [])]
      .filter(b => b.userId === user.id)
      .sort((a, b) => new Date(b.timestamp || b.startDate).getTime() - new Date(a.timestamp || a.startDate).getTime());
  }, [bookings, user.id]);

  // Vault Financial & Plan Summary
  const vaultLedgerStats = useMemo(() => {
    let totalPaid = 0;
    let totalDue = 0;
    let totalCash = 0;
    let totalOnline = 0;
    let activeCount = 0;
    let cancelledCount = 0;

    myBookings.forEach(b => {
      if (b.status === 'CANCELLED') {
        cancelledCount++;
        return;
      }
      if (b.status === 'APPROVED') activeCount++;
      const paid = b.paidAmount !== undefined ? Number(b.paidAmount) : Number(b.amount || 0);
      const due = Number(b.dueAmount || 0);
      totalPaid += paid;
      totalDue += due;
      const mode = b.paymentMode || 'CASH';
      if (mode === 'CASH') totalCash += paid;
      else if (mode === 'ONLINE') totalOnline += paid;
      else if (mode === 'SPLIT') {
        totalCash += Number(b.cashAmount || 0);
        totalOnline += Number(b.onlineAmount || 0);
      }
    });

    return {
      totalReceipts: myBookings.length,
      activeCount,
      cancelledCount,
      totalPaid,
      totalDue,
      totalCash,
      totalOnline
    };
  }, [myBookings]);

  // Active booking / plan for this user
  const activeBooking = useMemo(() => {
    return myBookings
      .filter(b => b.status === 'APPROVED')
      .sort((a, b) => new Date(b.endDate).getTime() - new Date(a.endDate).getTime())[0];
  }, [myBookings]);

  // Validity Calculation
  const validityStatus = useMemo(() => {
    if (!activeBooking) {
      return { label: 'NO ACTIVE PASS', daysLeft: 0, color: 'text-amber-500', bg: 'bg-amber-500/10', border: 'border-amber-500/20' };
    }
    const end = new Date(activeBooking.endDate).getTime();
    const now = Date.now();
    const diffDays = Math.ceil((end - now) / (1000 * 60 * 60 * 24));
    
    if (diffDays <= 0) {
      return { label: 'EXPIRED', daysLeft: 0, color: 'text-red-500', bg: 'bg-red-500/10', border: 'border-red-500/20' };
    } else if (diffDays <= 5) {
      return { label: `EXPIRING SOON (${diffDays} DAYS)`, daysLeft: diffDays, color: 'text-amber-500', bg: 'bg-amber-500/10', border: 'border-amber-500/20' };
    } else {
      return { label: `ACTIVE (${diffDays} DAYS LEFT)`, daysLeft: diffDays, color: 'text-emerald-600 dark:text-emerald-400', bg: 'bg-emerald-500/10', border: 'border-emerald-500/20' };
    }
  }, [activeBooking]);

  const formattedExpiryDate = useMemo(() => {
    if (!activeBooking?.endDate) return 'LIFETIME / ON-DEMAND';
    try {
      return new Date(activeBooking.endDate).toLocaleDateString('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric'
      }).toUpperCase();
    } catch {
      return 'ON-DEMAND';
    }
  }, [activeBooking]);

  const formattedJoinDate = useMemo(() => {
    if (!user.joinedDate) return 'ACTIVE MEMBER';
    try {
      return new Date(user.joinedDate).toLocaleDateString('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric'
      }).toUpperCase();
    } catch {
      return 'ACTIVE MEMBER';
    }
  }, [user.joinedDate]);

  const libraryContact = appSettings?.owner_contact_phone || '9876543210';
  const libraryName = appSettings?.app_name || 'SUPER 100 💯';

  const copyToClipboard = (text: string, fieldName: string) => {
    navigator.clipboard?.writeText(text);
    setCopiedField(fieldName);
    setTimeout(() => setCopiedField(null), 2000);
  };

  const copyFullBio = () => {
    const text = `📋 *SUPER 100 LIBRARY ID PASS*\n` +
      `━━━━━━━━━━━━━━━━━━━━\n` +
      `👤 Name: ${user.name}\n` +
      `🆔 UID: @${user.username}\n` +
      `📱 Phone: ${user.phone}\n` +
      `💺 Seat: ${assignedSeat ? `Seat #${assignedSeat.seatNumber}` : 'General Reserve'}\n` +
      `🛡️ Role: ${user.role}\n` +
      `📅 Valid Upto: ${formattedExpiryDate}\n` +
      `🏢 Verification: ${user.parentIdname || 'Central Office'}\n` +
      `━━━━━━━━━━━━━━━━━━━━\n` +
      `🔗 Verification QR: https://super100.digital/auth/${user.id}`;
    
    copyToClipboard(text, 'full_bio');
  };

  // Card theme styles mapping
  const currentCardTheme = useMemo(() => {
    switch (cardStyle) {
      case 'GOLD':
        return {
          id: 'GOLD',
          name: 'Imperial Gold',
          frontBg: 'bg-gradient-to-br from-slate-950 via-[#181408] to-slate-900',
          frontBorder: 'border-[#D4AF37]/50',
          accentText: 'text-[#E5C158]',
          badgeBg: 'bg-[#D4AF37]/20 text-[#F3E5AB] border-[#D4AF37]/40',
          headerBg: 'bg-gradient-to-r from-amber-950/80 via-[#261E0A] to-slate-950 text-[#F3E5AB]',
          headerBorder: 'border-b border-[#D4AF37]/40',
          chipColor: 'from-[#FFE082] via-[#FFD54F] to-[#FFA000]',
          chipBorder: 'border-[#FFB300]',
          qrBorder: 'border-[#D4AF37]/60',
          backBg: 'bg-gradient-to-br from-slate-950 via-[#15120a] to-slate-900',
          backBorder: 'border-[#D4AF37]/40',
          stripeBg: 'bg-gradient-to-r from-amber-900/60 via-amber-700/50 to-amber-950',
        };
      case 'EMERALD':
        return {
          id: 'EMERALD',
          name: 'Emerald Scholar',
          frontBg: 'bg-gradient-to-br from-slate-950 via-[#051c14] to-slate-900',
          frontBorder: 'border-emerald-500/50',
          accentText: 'text-emerald-400',
          badgeBg: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
          headerBg: 'bg-gradient-to-r from-emerald-950 via-[#06241a] to-slate-950 text-white',
          headerBorder: 'border-b border-emerald-500/40',
          chipColor: 'from-emerald-300 via-emerald-400 to-emerald-600',
          chipBorder: 'border-emerald-400',
          qrBorder: 'border-emerald-500/60',
          backBg: 'bg-gradient-to-br from-slate-950 via-[#041710] to-slate-900',
          backBorder: 'border-emerald-500/40',
          stripeBg: 'bg-gradient-to-r from-emerald-950 via-emerald-800/60 to-emerald-950',
        };
      case 'TITANIUM':
        return {
          id: 'TITANIUM',
          name: 'Cyber Titanium',
          frontBg: 'bg-gradient-to-br from-neutral-950 via-slate-900 to-neutral-900',
          frontBorder: 'border-slate-500/50',
          accentText: 'text-cyan-400',
          badgeBg: 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40',
          headerBg: 'bg-gradient-to-r from-slate-900 via-neutral-900 to-slate-950 text-white',
          headerBorder: 'border-b border-cyan-500/30',
          chipColor: 'from-slate-300 via-slate-400 to-slate-600',
          chipBorder: 'border-slate-400',
          qrBorder: 'border-cyan-500/60',
          backBg: 'bg-gradient-to-br from-neutral-950 via-slate-900 to-neutral-950',
          backBorder: 'border-slate-600/40',
          stripeBg: 'bg-gradient-to-r from-neutral-900 via-slate-800 to-neutral-950',
        };
      case 'COBALT':
      default:
        return {
          id: 'COBALT',
          name: 'Executive Cobalt',
          frontBg: 'bg-gradient-to-br from-slate-950 via-[#0a1931] to-slate-900',
          frontBorder: 'border-cyan-500/50',
          accentText: 'text-cyan-400',
          badgeBg: 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40',
          headerBg: 'bg-gradient-to-r from-slate-950 via-[#081b3a] to-slate-900 text-white',
          headerBorder: 'border-b border-cyan-500/40',
          chipColor: 'from-amber-200 via-amber-300 to-amber-500',
          chipBorder: 'border-amber-400',
          qrBorder: 'border-cyan-500/60',
          backBg: 'bg-gradient-to-br from-slate-950 via-[#061224] to-slate-900',
          backBorder: 'border-cyan-500/40',
          stripeBg: 'bg-gradient-to-r from-slate-950 via-[#0a254a] to-slate-950',
        };
    }
  }, [cardStyle]);

  const getCardSolidBg = () => {
    if (cardStyle === 'GOLD') return '#15120a';
    if (cardStyle === 'EMERALD') return '#041710';
    if (cardStyle === 'TITANIUM') return '#0a0a0a';
    return '#070e1d'; // COBALT
  };

  /**
   * Normalizes ID Card clone to fixed CR80 pixel ratio (540x340px) & strips blur effects
   * so mobile viewports produce razor-sharp high-res JPG exports without text wrapping.
   */
  const normalizeCardCloneForExport = (_clonedDoc: Document, clonedEl: HTMLElement) => {
    const solidBg = getCardSolidBg();
    clonedEl.style.width = '540px';
    clonedEl.style.minWidth = '540px';
    clonedEl.style.maxWidth = '540px';
    clonedEl.style.height = '340px';
    clonedEl.style.minHeight = '340px';
    clonedEl.style.backgroundColor = solidBg;
    clonedEl.style.borderRadius = '20px';
    clonedEl.style.padding = '0px';
    clonedEl.style.overflow = 'hidden';

    // Neutralize global mobile clamp padding on child rounded containers & strip blur artifacts
    clonedEl.querySelectorAll<HTMLElement>('*').forEach(node => {
      if (node.classList.contains('blur-2xl') || node.classList.contains('backdrop-blur-2xs')) {
        node.style.display = 'none';
      }
      if (node.classList.contains('backdrop-blur-md')) {
        node.style.backdropFilter = 'none';
      }
      if (node.className && typeof node.className === 'string' && node.className.includes('rounded-')) {
        node.style.removeProperty('padding-left');
        node.style.removeProperty('padding-right');
      }
    });
  };

  const handleDownloadJPG = async (targetSide: 'FRONT' | 'BACK' | 'BOTH') => {
    const originalFace = cardFace;
    let needsRestore = false;
    setIsDownloading(true);
    setDownloadingType(`${targetSide}-JPG`);
    try {
      if (targetSide === 'BACK' && cardFace === 'FRONT') {
        needsRestore = true;
        setCardFace('BACK');
        await new Promise(r => setTimeout(r, 150));
      } else if (targetSide === 'FRONT' && cardFace === 'BACK') {
        needsRestore = true;
        setCardFace('FRONT');
        await new Promise(r => setTimeout(r, 150));
      } else if (targetSide === 'BOTH' && cardFace !== 'BOTH') {
        needsRestore = true;
        setCardFace('BOTH');
        await new Promise(r => setTimeout(r, 180));
      }

      const safeName = String(user.username || user.phone || 'USER').toUpperCase();
      const solidBg = getCardSolidBg();

      if (targetSide === 'BOTH') {
        const frontEl = document.getElementById('card-front-export-node');
        const backEl = document.getElementById('card-back-export-node');
        if (frontEl) {
          await safeHtml2Jpg(frontEl, {
            filename: `S100_FRONT_ID_${safeName}.jpg`,
            scale: 3,
            quality: 0.96,
            backgroundColor: solidBg,
            onclone: normalizeCardCloneForExport
          });
        }
        if (backEl) {
          await safeHtml2Jpg(backEl, {
            filename: `S100_BACK_ID_${safeName}.jpg`,
            scale: 3,
            quality: 0.96,
            backgroundColor: solidBg,
            onclone: normalizeCardCloneForExport
          });
        }
      } else {
        const targetId = targetSide === 'BACK' ? 'card-back-export-node' : 'card-front-export-node';
        const el = document.getElementById(targetId);
        if (el) {
          await safeHtml2Jpg(el, {
            filename: `S100_${targetSide}_ID_${safeName}.jpg`,
            scale: 3,
            quality: 0.96,
            backgroundColor: solidBg,
            onclone: normalizeCardCloneForExport
          });
        }
      }
      showVaultFeedback('SUCCESS', 'Card HD JPG downloaded.');
    } catch (err) {
      console.error('JPG Export error:', err);
      showVaultFeedback('ERROR', 'Card JPG export failed.');
    } finally {
      if (needsRestore) {
        setCardFace(originalFace);
      }
      setIsDownloading(false);
      setDownloadingType(null);
    }
  };

  const normalizeVaultReportClone = (_clonedDoc: Document, clonedEl: HTMLElement) => {
    clonedEl.style.width = '794px';
    clonedEl.style.minWidth = '794px';
    clonedEl.style.maxWidth = '794px';
    clonedEl.style.backgroundColor = '#ffffff';
    clonedEl.style.color = '#0f172a';
    clonedEl.style.position = 'static';
  };

  const handleDownloadVaultReportJPG = async () => {
    const el = document.getElementById('my-vault-full-report-export');
    if (!el) return;
    setIsDownloading(true);
    setDownloadingType('VAULT-JPG');
    try {
      const safeName = String(user.username || user.phone || 'MEMBER').toUpperCase();
      await safeHtml2Jpg(el, {
        filename: `S100_MY_VAULT_REPORT_${safeName}.jpg`,
        scale: 2.5,
        quality: 0.95,
        backgroundColor: '#ffffff',
        onclone: normalizeVaultReportClone
      });
      showVaultFeedback('SUCCESS', 'Full My Vault Profile Report JPG downloaded.');
    } catch (err: any) {
      console.error('Vault Report JPG error:', err);
      showVaultFeedback('ERROR', err?.message || 'Vault Report JPG export failed.');
    } finally {
      setIsDownloading(false);
      setDownloadingType(null);
    }
  };

  const handlePrintVaultReport = () => {
    const safeName = String(user.username || user.phone || 'MEMBER').toUpperCase();
    const ok = printElementViaPortal('my-vault-full-report-export', {
      title: `S100_MY_VAULT_REPORT_${safeName}`
    });
    if (!ok) {
      showVaultFeedback('ERROR', 'Unable to open print preview.');
    }
  };

  const handlePrintCardSheet = async () => {
    const originalFace = cardFace;
    let needsRestore = false;
    try {
      if (cardFace !== 'BOTH') {
        needsRestore = true;
        setCardFace('BOTH');
        await new Promise(r => setTimeout(r, 150));
      }
      const frontEl = document.getElementById('card-front-export-node');
      const backEl = document.getElementById('card-back-export-node');
      if (!frontEl || !backEl) return;

      const wrapper = document.createElement('div');
      wrapper.id = 'vault-print-sheet-area';
      wrapper.style.padding = '24px';
      wrapper.style.background = '#ffffff';
      wrapper.style.color = '#0f172a';
      wrapper.style.fontFamily = 'system-ui, -apple-system, sans-serif';

      const header = document.createElement('div');
      header.style.borderBottom = '2px solid #0f172a';
      header.style.paddingBottom = '10px';
      header.style.marginBottom = '18px';
      header.innerHTML = `<div style="font-size:16px;font-weight:900;text-transform:uppercase;">${libraryName} — OFFICIAL SMART ID CARD SHEET</div><div style="font-size:11px;font-weight:700;color:#475569;margin-top:2px;">Candidate: ${String(user.name || 'MEMBER').toUpperCase()} • UID: @${String(user.username || 'user')} • ${new Date().toLocaleDateString('en-IN')}</div>`;
      wrapper.appendChild(header);

      const grid = document.createElement('div');
      grid.style.display = 'grid';
      grid.style.gridTemplateColumns = '1fr 1fr';
      grid.style.gap = '16px';
      grid.style.alignItems = 'start';

      const fClone = frontEl.cloneNode(true) as HTMLElement;
      const bClone = backEl.cloneNode(true) as HTMLElement;
      fClone.style.width = '100%';
      fClone.style.minHeight = '210px';
      bClone.style.width = '100%';
      bClone.style.minHeight = '210px';
      grid.appendChild(fClone);
      grid.appendChild(bClone);
      wrapper.appendChild(grid);

      const footer = document.createElement('div');
      footer.style.marginTop = '20px';
      footer.style.paddingTop = '10px';
      footer.style.borderTop = '1px dashed #cbd5e1';
      footer.style.fontSize = '10px';
      footer.style.color = '#475569';
      footer.textContent = 'Print on 100% scale (Actual Size) on 300 GSM cardstock or photo paper, cut neatly along boundaries, and laminate inside CR80 pouch.';
      wrapper.appendChild(footer);

      const safeName = String(user.username || user.phone || 'USER').toUpperCase();
      printElementViaPortal(wrapper, { title: `S100_ID_CARD_${safeName}` });
    } finally {
      if (needsRestore) {
        setTimeout(() => setCardFace(originalFace), 400);
      }
    }
  };

  const handleUpdatePin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPin.length < 4) {
      showVaultFeedback('ERROR', 'Security Error: PIN must be at least 4 digits.');
      return;
    }
    setIsSubmitting(true);
    try {
      await MockDb.updateUser(user.id, { pin: newPin });
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem('SUPER100_AUTH_PIN', newPin);
      }
      await onRefresh();
      setIsSuccess(true);
      showVaultFeedback('SUCCESS', 'Security PIN updated & synced.');
      setTimeout(() => setIsSuccess(false), 3000);
    } catch (err) {
      showVaultFeedback('ERROR', 'Registry Sync Failed.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const renderVaultDossierBody = () => (
    <div className="bg-white text-slate-900 p-6 sm:p-8 space-y-6 font-sans">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b-2 border-slate-900">
        <div>
          <p className="text-[10px] font-black uppercase tracking-[0.25em] text-indigo-700">
            {libraryName} • OFFICIAL MY VAULT PROFILE REPORT
          </p>
          <h3 className="text-xl sm:text-2xl font-black uppercase tracking-tight text-slate-950 mt-0.5">
            Member Vault Dossier & Financial Ledger
          </h3>
          <p className="text-xs font-bold text-slate-600">
            Verified Identity Profile • Seat Assignment • Fee Receipts & Security Status
          </p>
        </div>
        <div className="text-left sm:text-right text-xs font-mono tabular-nums">
          <p className="font-black text-slate-900">Generated (IST)</p>
          <p className="text-slate-600">{new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}</p>
        </div>
      </div>

      {/* Member Banner with Photo + QR */}
      <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="w-20 h-24 rounded-xl overflow-hidden bg-slate-900 text-white flex items-center justify-center font-black text-2xl border-2 border-slate-300 shrink-0">
            {activeDisplayPhoto ? (
              <img
                src={activeDisplayPhoto}
                alt={user.name}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            ) : (
              (user.name || 'U').charAt(0).toUpperCase()
            )}
          </div>
          <div className="space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <h4 className="text-lg font-black uppercase text-slate-950">{user.name}</h4>
              <span className="px-2 py-0.5 rounded bg-indigo-600 text-white text-[9px] font-black uppercase">
                {user.role}
              </span>
              <span className={`px-2 py-0.5 rounded text-[9px] font-black uppercase ${
                validityStatus.daysLeft > 0 ? 'bg-emerald-600 text-white' : 'bg-rose-600 text-white'
              }`}>
                {validityStatus.label}
              </span>
            </div>
            <p className="text-xs font-mono font-bold text-slate-700">
              UID: @{user.username} • Mobile: {user.phone || 'N/A'}
            </p>
            <p className="text-xs font-bold text-slate-600">
              Seat: {assignedSeat ? `#${formatCleanSeatNumber(assignedSeat.seatNumber, seats)} (${assignedSeat.cabinId || 'Main Hall'})` : 'General Portal Access'} • Controller: {user.parentIdname || 'Central Office'}
            </p>
          </div>
        </div>

        <div className="bg-white p-1.5 rounded-xl border border-slate-300 shrink-0">
          <OfflineQrImg
            value={`S100-AUTH-${user.id}-${String(user.username || '')}`}
            size={160}
            darkColor="#000000"
            lightColor="#ffffff"
            alt="Vault Auth QR"
            className="w-16 h-16 object-contain"
          />
        </div>
      </div>

      {/* Vault Metrics Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 tabular-nums">
        <div className="p-3 rounded-xl bg-indigo-50 border border-indigo-200">
          <p className="text-[9px] font-black uppercase text-indigo-700">Total Paid Fee</p>
          <p className="text-lg font-black text-indigo-950">₹{vaultLedgerStats.totalPaid.toLocaleString()}</p>
          <p className="text-[9.5px] font-bold text-indigo-700">Cash ₹{vaultLedgerStats.totalCash.toLocaleString()} • Online ₹{vaultLedgerStats.totalOnline.toLocaleString()}</p>
        </div>
        <div className={`p-3 rounded-xl border ${vaultLedgerStats.totalDue > 0 ? 'bg-rose-50 border-rose-200' : 'bg-emerald-50 border-emerald-200'}`}>
          <p className={`text-[9px] font-black uppercase ${vaultLedgerStats.totalDue > 0 ? 'text-rose-700' : 'text-emerald-700'}`}>Pending Due</p>
          <p className={`text-lg font-black ${vaultLedgerStats.totalDue > 0 ? 'text-rose-900' : 'text-emerald-900'}`}>
            ₹{vaultLedgerStats.totalDue.toLocaleString()}
          </p>
          <p className="text-[9.5px] font-bold text-slate-600">{vaultLedgerStats.totalDue > 0 ? 'Installment Pending' : 'All Dues Cleared'}</p>
        </div>
        <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
          <p className="text-[9px] font-black uppercase text-slate-600">Membership Dates</p>
          <p className="text-xs font-black text-slate-950 font-mono mt-1">Joined: {formattedJoinDate}</p>
          <p className="text-xs font-black text-indigo-700 font-mono">Valid: {formattedExpiryDate}</p>
        </div>
        <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
          <p className="text-[9px] font-black uppercase text-slate-600">Vault Receipts</p>
          <p className="text-lg font-black text-slate-950">{vaultLedgerStats.totalReceipts} Records</p>
          <p className="text-[9.5px] font-bold text-slate-600">Active: {vaultLedgerStats.activeCount} • Shift: {activeBooking?.slotName || '24/7'}</p>
        </div>
      </div>

      {/* Receipt & Booking Ledger Table */}
      <div className="space-y-2">
        <h4 className="text-xs font-black uppercase tracking-wider text-slate-800">
          Complete Membership & Payment History ({myBookings.length})
        </h4>
        <div className="overflow-hidden rounded-xl border border-slate-200">
          <table className="w-full text-left border-collapse text-xs tabular-nums">
            <thead>
              <tr className="bg-slate-900 text-white text-[9.5px] font-black uppercase">
                <th className="py-2 px-3">Receipt #</th>
                <th className="py-2 px-3">Type / Seat</th>
                <th className="py-2 px-3">Validity Period</th>
                <th className="py-2 px-3">Payment</th>
                <th className="py-2 px-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {myBookings.length > 0 ? (
                myBookings.map(b => {
                  const paidAmt = b.paidAmount !== undefined ? Number(b.paidAmount) : Number(b.amount || 0);
                  const totalAmt = Number(b.totalFeeAmount || b.amount || 0);
                  const dueAmt = Number(b.dueAmount || 0);
                  return (
                    <tr key={b.id} className="bg-white">
                      <td className="py-2 px-3 font-mono font-black text-slate-900">#{b.receiptNo || b.id.slice(0, 8)}</td>
                      <td className="py-2 px-3">
                        <p className="font-bold text-slate-900">{b.bookingType || 'PLAN'}</p>
                        <p className="text-[10px] text-slate-500">
                          Seat {b.seatId ? `#${formatCleanSeatNumber(b.seatId, seats)}` : 'General'}
                        </p>
                      </td>
                      <td className="py-2 px-3 font-mono text-[10.5px] text-slate-700">
                        {new Date(b.startDate).toLocaleDateString('en-IN')} → {new Date(b.endDate).toLocaleDateString('en-IN')}
                      </td>
                      <td className="py-2 px-3">
                        <p className="font-black text-slate-900">₹{paidAmt.toLocaleString()} / ₹{totalAmt.toLocaleString()}</p>
                        <p className="text-[10px] text-slate-500">
                          {b.paymentMode || 'CASH'} {dueAmt > 0 ? `• Due ₹${dueAmt.toLocaleString()}` : ''}
                        </p>
                      </td>
                      <td className="py-2 px-3">
                        <span className={`px-2 py-0.5 rounded-full text-[9px] font-black uppercase ${
                          b.status === 'APPROVED'
                            ? 'bg-emerald-100 text-emerald-800'
                            : b.status === 'CANCELLED'
                            ? 'bg-rose-100 text-rose-800'
                            : 'bg-amber-100 text-amber-800'
                        }`}>
                          {b.status}
                        </span>
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={5} className="py-6 text-center text-slate-400 font-bold">
                    No receipts recorded yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Footer */}
      <div className="pt-3 border-t border-slate-200 flex items-center justify-between text-[10px] font-bold text-slate-500">
        <span>Helpline: {libraryContact} • Node: {user.parentIdname || 'Central Office'}</span>
        <span className="font-mono">SUPER100.DIGITAL • VERIFIED VAULT REPORT</span>
      </div>
    </div>
  );

  return (
    <div className="w-full min-w-0 max-w-5xl mx-auto overflow-x-hidden space-y-4 sm:space-y-5 pb-20 px-2 sm:px-4">

      {/* Feedback Toast Banner */}
      {vaultNotice && (
        <div className={`p-3 rounded-2xl border flex items-center justify-between gap-2 text-xs font-black ${
          vaultNotice.type === 'SUCCESS'
            ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-600 dark:text-emerald-300'
            : 'bg-rose-500/15 border-rose-500/40 text-rose-600 dark:text-rose-300'
        }`}>
          <span>{vaultNotice.text}</span>
          <button type="button" onClick={() => setVaultNotice(null)} className="p-1 cursor-pointer">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Header Banner */}
      <div className="p-4 sm:p-6 rounded-2xl sm:rounded-3xl border bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-center gap-3 sm:gap-4 min-w-0">
          <div
            onClick={() => setShowPhotoModal(true)}
            className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl flex items-center justify-center shrink-0 shadow-md bg-gradient-to-br from-indigo-600 via-blue-700 to-indigo-800 text-white overflow-hidden cursor-pointer border-2 border-indigo-400/30"
            title="View / Update Photo"
          >
            {activeDisplayPhoto ? (
              <img
                src={activeDisplayPhoto}
                alt={user.name}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            ) : (
              <ShieldCheck className="w-6 h-6 sm:w-7 sm:h-7" />
            )}
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-lg sm:text-2xl font-black tracking-tight text-slate-900 dark:text-white uppercase leading-none truncate">
                My Vault Profile
              </h2>
              <span className="px-2.5 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20">
                {user.role}
              </span>
            </div>
            <p className="text-[10px] sm:text-xs font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider mt-1">
              डिजिटल पहचान पत्र, फीस लेजर व व्यक्तिगत वॉल्ट • Complete Vault Report
            </p>
          </div>
        </div>

        {/* Vault Report, Print & Quick Controls */}
        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => setShowVaultReportModal(true)}
            className="px-3 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-black text-[10.5px] uppercase tracking-wider transition-all flex items-center gap-1.5 cursor-pointer shadow-sm"
          >
            <FileText className="w-3.5 h-3.5" />
            <span>Vault Report</span>
          </button>

          <button
            type="button"
            onClick={handlePrintVaultReport}
            className="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-[10.5px] uppercase tracking-wider transition-all flex items-center gap-1.5 cursor-pointer shadow-sm"
            title="Print Full My Vault Report"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Direct Print</span>
          </button>

          <button
            type="button"
            onClick={handleDownloadVaultReportJPG}
            disabled={isDownloading}
            className="px-3 py-2 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 text-amber-600 dark:text-amber-300 border border-amber-500/30 font-black text-[10.5px] uppercase tracking-wider transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
          >
            {downloadingType === 'VAULT-JPG' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ImageIcon className="w-3.5 h-3.5" />}
            <span>JPG</span>
          </button>

          <button
            type="button"
            onClick={() => setShowPhotoModal(true)}
            className="px-3 py-2 rounded-xl bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-600 dark:text-cyan-400 border border-cyan-500/30 font-black text-[10.5px] uppercase tracking-wider transition-all flex items-center gap-1.5 cursor-pointer"
          >
            <Camera className="w-3.5 h-3.5" />
            <span>Photo</span>
          </button>

          <button
            type="button"
            onClick={copyFullBio}
            className="px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-black text-[10.5px] uppercase tracking-wider transition-all flex items-center gap-1.5 cursor-pointer"
          >
            {copiedField === 'full_bio' ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copiedField === 'full_bio' ? 'Copied' : 'Bio'}</span>
          </button>
        </div>
      </div>

      {/* Executive Vault Summary KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3 tabular-nums">
        <div className="p-3.5 rounded-2xl border bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800">
          <p className="text-[9.5px] font-black uppercase tracking-wider text-slate-500">Seat & Zone</p>
          <p className="text-base sm:text-lg font-black text-emerald-600 dark:text-emerald-400 mt-0.5">
            {assignedSeat ? `Seat #${formatCleanSeatNumber(assignedSeat.seatNumber, seats)}` : 'General Access'}
          </p>
          <p className="text-[10px] font-bold text-slate-500 truncate">
            {assignedSeat?.cabinId || 'Main Study Hall'} • {activeBooking?.slotName || '24/7'}
          </p>
        </div>

        <div className="p-3.5 rounded-2xl border bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800">
          <p className="text-[9.5px] font-black uppercase tracking-wider text-slate-500">Plan Validity</p>
          <p className={`text-sm sm:text-base font-black mt-0.5 ${validityStatus.color}`}>
            {validityStatus.label}
          </p>
          <p className="text-[10px] font-mono font-bold text-slate-500">
            Valid Till: {formattedExpiryDate}
          </p>
        </div>

        <div className="p-3.5 rounded-2xl border bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800">
          <p className="text-[9.5px] font-black uppercase tracking-wider text-slate-500">Vault Fee Ledger</p>
          <p className="text-base sm:text-lg font-black text-slate-900 dark:text-white mt-0.5">
            ₹{vaultLedgerStats.totalPaid.toLocaleString()} Paid
          </p>
          <p className={`text-[10px] font-bold ${vaultLedgerStats.totalDue > 0 ? 'text-rose-500' : 'text-emerald-500'}`}>
            {vaultLedgerStats.totalDue > 0 ? `₹${vaultLedgerStats.totalDue.toLocaleString()} Due` : `${vaultLedgerStats.totalReceipts} Receipts Cleared`}
          </p>
        </div>

        <div className="p-3.5 rounded-2xl border bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800">
          <p className="text-[9.5px] font-black uppercase tracking-wider text-slate-500">Vault Security</p>
          <p className="text-base sm:text-lg font-black text-indigo-600 dark:text-indigo-400 mt-0.5 font-mono">
            @{user.username}
          </p>
          <p className="text-[10px] font-bold text-slate-500">
            PIN Protected • {activeDisplayPhoto ? 'Photo Verified' : 'No Photo'}
          </p>
        </div>
      </div>

      {/* Segmented Top Nav */}
      <div className="flex p-1 rounded-xl bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-bold gap-1 overflow-x-auto">
        {[
          { id: 'CARDS', label: 'Smart ID Card' },
          { id: 'LEDGER', label: `Receipts & Ledger (${vaultLedgerStats.totalReceipts})` },
          { id: 'PROFILE', label: 'Profile & Node' },
          { id: 'SECURITY', label: 'PIN & Access' },
        ].map(tab => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id as ActiveVaultTab)}
            className={`flex-1 min-w-[110px] py-2.5 px-2.5 rounded-lg text-center transition-all cursor-pointer flex items-center justify-center ${
              activeTab === tab.id
                ? 'bg-white dark:bg-slate-900 text-slate-950 dark:text-white shadow-sm font-black border border-slate-200/80 dark:border-slate-750'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            <span className="text-[10px] sm:text-xs font-black uppercase tracking-tight whitespace-nowrap">
              {tab.label}
            </span>
          </button>
        ))}
      </div>

      {/* ========================================================================= */}
      {/* TAB 1: SMART ID CARD VIEW WITH FLIP, THEMES & PRINTABLE EXPORTS */}
      {/* ========================================================================= */}
      {activeTab === 'CARDS' && (
        <div className="space-y-6 animate-in fade-in duration-200">
          
          {/* Card Control Bar (View Switcher + Theme Selector) */}
          <div className="p-3.5 sm:p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
            
            {/* View Mode (Front / Back / Both) */}
            <div className="flex items-center gap-1.5 p-1 bg-slate-100 dark:bg-slate-950 rounded-xl border border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setCardFace('FRONT')}
                className={`flex-1 sm:flex-initial px-3 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-wider transition-all ${
                  cardFace === 'FRONT' 
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs' 
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Front View (आगे)
              </button>
              <button
                type="button"
                onClick={() => setCardFace('BACK')}
                className={`flex-1 sm:flex-initial px-3 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-wider transition-all ${
                  cardFace === 'BACK' 
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs' 
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Back View (पीछे)
              </button>
              <button
                type="button"
                onClick={() => setCardFace('BOTH')}
                className={`flex-1 sm:flex-initial px-3 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-wider transition-all ${
                  cardFace === 'BOTH' 
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs' 
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Both / Print View
              </button>
            </div>

            {/* Theme Selector Presets */}
            <div className="flex items-center gap-2 overflow-x-auto pb-1 md:pb-0">
              <span className="text-[9px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 shrink-0">
                Card Skin:
              </span>
              {[
                { id: 'COBALT', label: 'Cobalt', color: 'bg-indigo-600' },
                { id: 'GOLD', label: 'Gold', color: 'bg-[#D4AF37]' },
                { id: 'EMERALD', label: 'Emerald', color: 'bg-emerald-600' },
                { id: 'TITANIUM', label: 'Titanium', color: 'bg-slate-700' },
              ].map(preset => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => setCardStyle(preset.id as CardStylePreset)}
                  className={`px-2.5 py-1 rounded-lg text-[9px] font-black uppercase tracking-wider border flex items-center gap-1.5 transition-all cursor-pointer shrink-0 ${
                    cardStyle === preset.id
                      ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-950 border-transparent shadow-xs'
                      : 'bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800'
                  }`}
                >
                  <span className={`w-2 h-2 rounded-full ${preset.color}`}></span>
                  {preset.label}
                </button>
              ))}

              <button
                type="button"
                onClick={() => setShowPhotoModal(true)}
                className="px-2.5 py-1 rounded-lg text-[9px] font-black uppercase tracking-wider bg-gradient-to-r from-cyan-600 to-indigo-600 hover:from-cyan-500 hover:to-indigo-500 text-white flex items-center gap-1.5 transition-all cursor-pointer shrink-0 shadow-xs active:scale-95"
                title="Upload or Change Passport Photo (फोटो बदलें)"
              >
                <Camera className="w-3 h-3" />
                <span>Photo (फोटो बदलें)</span>
              </button>
            </div>
          </div>

          {/* ========================================================= */}
          {/* RENDER CARD DISPLAY AREA */}
          {/* ========================================================= */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            
            {/* Card Mockup Area (Column 1-7) */}
            <div className="lg:col-span-7 space-y-4">
              
              <div className="p-3.5 sm:p-5 rounded-2xl sm:rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
                <div className="flex items-center justify-between px-1">
                  <div className="flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-amber-500" />
                    <h3 className="text-xs font-black uppercase tracking-wider text-slate-900 dark:text-white">
                      CR80 Standard Smart Identity Card
                    </h3>
                  </div>
                  <span className="text-[8.5px] font-mono font-bold text-slate-500 dark:text-slate-400">
                    85.6 × 53.98 mm
                  </span>
                </div>

                {/* 🪪 FRONT CARD COMPONENT */}
                {(cardFace === 'FRONT' || cardFace === 'BOTH') && (
                  <div className="space-y-2">
                    {cardFace === 'BOTH' && (
                      <p className="text-[9px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 px-1">
                        👉 Front Side (अग्र भाग):
                      </p>
                    )}
                    <div 
                      id="card-front-export-node"
                      className={`w-full aspect-[1.586/1] rounded-2xl sm:rounded-3xl overflow-hidden shadow-2xl border-2 ${currentCardTheme.frontBorder} ${currentCardTheme.frontBg} text-white relative select-none flex flex-col justify-between`}
                      style={{ minHeight: '220px' }}
                    >
                      {/* Subtle Holographic Grid Overlay */}
                      <div className="absolute inset-0 opacity-[0.07] bg-[radial-gradient(#ffffff_1px,transparent_1px)] [background-size:10px_10px] pointer-events-none" />
                      <div className="absolute -top-10 -right-10 w-44 h-44 bg-cyan-500/10 rounded-full blur-2xl pointer-events-none" />

                      {/* Header Band */}
                      <div className={`relative z-10 px-3.5 py-2 sm:px-4 sm:py-2.5 flex items-center justify-between ${currentCardTheme.headerBg} ${currentCardTheme.headerBorder}`}>
                        <div className="flex items-center gap-2 sm:gap-2.5">
                          <div className="w-6 h-6 sm:w-7 sm:h-7 rounded-lg bg-white/10 border border-white/20 flex items-center justify-center font-black text-xs text-white shadow-xs">
                            💯
                          </div>
                          <div>
                            <h4 className="text-[11px] sm:text-xs font-black uppercase tracking-wider leading-none text-white">
                              {libraryName}
                            </h4>
                            <p className={`text-[6.5px] sm:text-[7px] font-bold ${currentCardTheme.accentText} uppercase tracking-widest leading-tight mt-0.5`}>
                              Digital Identity & Smart Study Hub
                            </p>
                          </div>
                        </div>

                        <div className="text-right">
                          <span className={`px-2 py-0.5 rounded-full text-[7px] sm:text-[8px] font-black uppercase tracking-wider border ${currentCardTheme.badgeBg}`}>
                            {user.role}
                          </span>
                        </div>
                      </div>

                      {/* Card Center Body */}
                      <div className="relative z-10 p-3 sm:p-4 flex-1 flex gap-3 sm:gap-4 items-center justify-between">
                        
                        {/* Left: Photo Avatar & Verified Tick */}
                        <div className="flex flex-col items-center gap-1.5 shrink-0">
                          <div className="relative group/avatar cursor-pointer">
                            <div 
                              onClick={() => setShowPhotoModal(true)}
                              className="w-16 h-16 sm:w-20 sm:h-20 rounded-xl sm:rounded-2xl bg-slate-900 border-2 border-white/30 shadow-md flex items-center justify-center overflow-hidden hover:border-cyan-400 transition-all relative"
                              title="Click to view or change passport photo (फोटो बदलने के लिए क्लिक करें)"
                            >
                              {activeDisplayPhoto ? (
                                <img 
                                  src={activeDisplayPhoto} 
                                  alt={user.name || 'Member'} 
                                  className="w-full h-full object-cover select-none"
                                  referrerPolicy="no-referrer"
                                  onError={(e) => {
                                    (e.currentTarget as HTMLElement).style.display = 'none';
                                  }}
                                />
                              ) : (
                                <div className="w-full h-full bg-gradient-to-br from-slate-800 to-slate-950 text-white font-black text-xl sm:text-2xl flex items-center justify-center uppercase">
                                  {(user.name || 'U').charAt(0)}
                                </div>
                              )}

                              {/* Hover overlay */}
                              <div className="absolute inset-0 bg-black/60 opacity-0 group-hover/avatar:opacity-100 transition-opacity flex flex-col items-center justify-center text-white text-[7.5px] font-black uppercase tracking-wider backdrop-blur-2xs gap-0.5">
                                <Camera className="w-4 h-4 text-cyan-300" />
                                <span>Change</span>
                              </div>
                            </div>

                            {/* Camera Edit Trigger Button */}
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setShowPhotoModal(true);
                              }}
                              className="absolute -bottom-1 -right-1 p-1 bg-cyan-500 hover:bg-cyan-400 text-slate-950 rounded-full border-2 border-slate-900 flex items-center justify-center shadow-md cursor-pointer hover:scale-110 active:scale-95 transition-all"
                              title="Update Photo (फोटो बदलें)"
                            >
                              <Camera className="w-3 h-3 stroke-[2.5]" />
                            </button>
                          </div>

                          {/* EMV Smart Chip Graphic */}
                          <div className={`w-8 h-6 rounded-md bg-gradient-to-br ${currentCardTheme.chipColor} border ${currentCardTheme.chipBorder} shadow-xs flex flex-col justify-center px-1 space-y-0.5`}>
                            <div className="w-full h-[1px] bg-black/30"></div>
                            <div className="w-2/3 h-[1px] bg-black/30"></div>
                            <div className="w-full h-[1px] bg-black/30"></div>
                          </div>
                        </div>

                        {/* Center: Detailed Member Parameters */}
                        <div className="flex-1 min-w-0 space-y-1 sm:space-y-1.5 text-left">
                          <div>
                            <p className="text-[6.5px] sm:text-[7px] font-black uppercase tracking-widest text-slate-400">
                              Candidate Name (छात्र का नाम)
                            </p>
                            <h4 className="text-sm sm:text-base font-black uppercase tracking-tight text-white truncate leading-tight">
                              {user.name}
                            </h4>
                          </div>

                          <div className="grid grid-cols-2 gap-x-2 gap-y-1 pt-0.5">
                            <div>
                              <p className="text-[6px] sm:text-[6.5px] font-black uppercase text-slate-400">Member ID / UID</p>
                              <p className={`text-[9px] sm:text-[10px] font-mono font-black ${currentCardTheme.accentText} truncate`}>
                                @{user.username}
                              </p>
                            </div>
                            <div>
                              <p className="text-[6px] sm:text-[6.5px] font-black uppercase text-slate-400">Contact No.</p>
                              <p className="text-[8.5px] sm:text-[9.5px] font-mono font-bold text-slate-200 truncate">
                                {user.phone || 'N/A'}
                              </p>
                            </div>
                            <div>
                              <p className="text-[6px] sm:text-[6.5px] font-black uppercase text-slate-400">Seat Node</p>
                              <p className="text-[8.5px] sm:text-[9.5px] font-black text-emerald-400 truncate">
                                {assignedSeat ? `SEAT #${assignedSeat.seatNumber}` : 'PORTAL GENERAL'}
                              </p>
                            </div>
                            <div>
                              <p className="text-[6px] sm:text-[6.5px] font-black uppercase text-slate-400">Shift / Slot</p>
                              <p className="text-[8.5px] sm:text-[9.5px] font-bold text-slate-300 truncate">
                                {activeBooking?.slotName || activeBooking?.shiftType || '24/7 ACCESS'}
                              </p>
                            </div>
                          </div>

                          <div className="pt-0.5 flex items-center justify-between text-[6.5px] sm:text-[7px] font-bold text-slate-400 uppercase">
                            <span>Admitted: {formattedJoinDate}</span>
                            <span className={currentCardTheme.accentText}>Valid: {formattedExpiryDate}</span>
                          </div>
                        </div>

                        {/* Right: Security QR Code */}
                        <div className="flex flex-col items-center shrink-0">
                          <button
                            type="button"
                            onClick={() => setShowQrModal(true)}
                            className={`p-1 bg-white rounded-xl shadow-lg border-2 ${currentCardTheme.qrBorder} hover:scale-105 transition-transform cursor-pointer`}
                            title="Click to expand QR Code"
                          >
                            <OfflineQrImg
                              value={`S100-AUTH-${user.id}-${String(user.username || '')}`}
                              size={160}
                              darkColor="#000000"
                              lightColor="#ffffff"
                              alt="Member QR"
                              className="w-12 h-12 sm:w-15 sm:h-15 object-contain"
                            />
                          </button>
                          <span className="text-[6px] font-black uppercase tracking-wider text-slate-400 mt-1">
                            TAP TO SCAN
                          </span>
                        </div>

                      </div>

                      {/* Footer Band */}
                      <div className="relative z-10 px-3.5 py-1 sm:px-4 bg-black/60 backdrop-blur-md border-t border-white/10 flex items-center justify-between text-[6.5px] sm:text-[7px] font-bold text-slate-400 uppercase">
                        <div className="flex items-center gap-1.5 text-cyan-400">
                          <Shield className="w-2.5 h-2.5" />
                          <span className="tracking-widest">ISO 9001:2015 CERTIFIED</span>
                        </div>
                        <span className="font-mono text-slate-300 font-bold">SUPER100.DIGITAL</span>
                      </div>
                    </div>
                  </div>
                )}

                {/* 🪪 BACK CARD COMPONENT */}
                {(cardFace === 'BACK' || cardFace === 'BOTH') && (
                  <div className="space-y-2">
                    {cardFace === 'BOTH' && (
                      <p className="text-[9px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 px-1 pt-2">
                        👉 Back Side (पृष्ठ भाग - नियम व शर्तें):
                      </p>
                    )}
                    <div 
                      id="card-back-export-node"
                      className={`w-full aspect-[1.586/1] rounded-2xl sm:rounded-3xl overflow-hidden shadow-2xl border-2 ${currentCardTheme.backBorder} ${currentCardTheme.backBg} text-white relative select-none flex flex-col justify-between`}
                      style={{ minHeight: '220px' }}
                    >
                      {/* Top Magnetic Security Stripe */}
                      <div className="relative z-10 mt-2 sm:mt-3">
                        <div className={`w-full h-8 sm:h-9 ${currentCardTheme.stripeBg} border-y border-white/10 flex items-center justify-between px-3`}>
                          <span className="text-[6px] font-mono text-white/50 tracking-[0.3em]">
                            ENCRYPTED IDENTITY TRACK
                          </span>
                          <span className="text-[6.5px] font-mono text-cyan-300 font-black">
                            UID-{user.id.slice(0, 12).toUpperCase()}
                          </span>
                        </div>
                      </div>

                      {/* Middle: Rules of Conduct & Helpdesk */}
                      <div className="relative z-10 px-3 sm:px-4 py-1.5 space-y-1.5 text-left flex-1">
                        <div className="space-y-1 text-[7px] sm:text-[7.5px] text-slate-300 leading-relaxed font-medium">
                          <p className="font-black uppercase tracking-wider text-amber-400">
                            📜 Library Rules & Membership Terms (नियम व शर्तें):
                          </p>
                          <ul className="list-disc list-inside space-y-0.5 text-slate-300">
                            <li>यह कार्ड अहस्तांतरणीय (Non-Transferable) है और हमेशा साथ रखना अनिवार्य है।</li>
                            <li>लाइब्रेरी परिसर में शांति बनाए रखें एवं निर्धारित सीट पर ही अध्ययन करें।</li>
                            <li>कार्ड खो जाने पर तुरंत रिसेप्शन पर सूचित करें। नया कार्ड शुल्क देय होगा।</li>
                          </ul>
                        </div>

                        {/* Emergency Contact & Return Address */}
                        <div className="grid grid-cols-2 gap-2 pt-1 border-t border-white/10 text-[6.5px] sm:text-[7px]">
                          <div>
                            <p className="font-black text-slate-400 uppercase">Emergency Helpdesk</p>
                            <p className="font-mono font-bold text-white truncate">{libraryContact}</p>
                          </div>
                          <div>
                            <p className="font-black text-slate-400 uppercase">Authorized Node</p>
                            <p className="font-bold text-cyan-300 uppercase truncate">{user.parentIdname || 'Central Office'}</p>
                          </div>
                        </div>
                      </div>

                      {/* Bottom Bar: Barcode Graphic + Authorized Signatory */}
                      <div className="relative z-10 px-3.5 py-1.5 bg-black/60 border-t border-white/10 flex items-center justify-between">
                        {/* Barcode Mockup */}
                        <div className="space-y-0.5">
                          <div className="flex items-center gap-[1.5px] h-4">
                            {[2,1,3,1,2,1,1,3,2,1,3,1,2,1,1,2,3,1,2].map((w, i) => (
                              <div key={i} className={`h-full bg-white`} style={{ width: `${w}px` }} />
                            ))}
                          </div>
                          <p className="text-[6px] font-mono text-slate-400 leading-none">
                            *{String(user.username || 'MEMBER').toUpperCase()}*
                          </p>
                        </div>

                        {/* Signature Seal */}
                        <div className="text-right space-y-0.5">
                          <p className="text-[7.5px] font-serif italic text-amber-300 font-bold leading-none">
                            Super 100 Auth
                          </p>
                          <p className="text-[6px] font-black uppercase tracking-wider text-slate-400 leading-none">
                            Authorized Signatory
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>
                )}

              </div>
            </div>

            {/* Quick Actions & Export Panel (Column 8-12) */}
            <div className="lg:col-span-5 space-y-4">
              
              {/* Export Toolkit */}
              <div className="p-4 sm:p-5 rounded-2xl sm:rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-3.5">
                <div className="flex items-center gap-2">
                  <Printer className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                  <h4 className="text-xs font-black uppercase tracking-wider text-slate-900 dark:text-white">
                    Official Card Export Toolkit
                  </h4>
                </div>
                <p className="text-[9px] sm:text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                  प्रिंट व मोबाइल हेतु उच्च गुणवत्ता एक्सपोर्ट (Print & Mobile Downloads)
                </p>

                <div className="space-y-2 pt-1">
                  
                  {/* Action 1: Direct Print Front + Back ID Card Sheet */}
                  <button
                    type="button"
                    onClick={handlePrintCardSheet}
                    className="w-full py-3 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs uppercase tracking-wider shadow-md transition-all flex items-center justify-between cursor-pointer"
                  >
                    <div className="flex items-center gap-2.5">
                      <Printer className="w-4 h-4" />
                      <div className="text-left">
                        <p className="leading-tight">Direct Print ID Card</p>
                        <p className="text-[8.5px] font-normal text-emerald-100 uppercase">Front + Back A4 Sheet</p>
                      </div>
                    </div>
                    <span className="text-[9px] bg-white/20 px-2 py-0.5 rounded font-mono">PRINT</span>
                  </button>

                  {/* Action 3: High-Res JPG Downloads (Front, Back, Both) */}
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => handleDownloadJPG('FRONT')}
                      disabled={isDownloading}
                      className="w-full py-2.5 px-3 rounded-xl bg-slate-100 dark:bg-slate-950 hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-900 dark:text-white font-black text-[10.5px] uppercase tracking-wider border border-slate-200 dark:border-slate-800 transition-all flex items-center justify-between cursor-pointer disabled:opacity-50"
                      title="Download Front Card as High-Res JPG"
                    >
                      <div className="flex items-center gap-1.5">
                        {downloadingType === 'FRONT-JPG' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ImageIcon className="w-3.5 h-3.5 text-amber-500" />}
                        <span>Front JPG</span>
                      </div>
                      <span className="text-[8px] bg-slate-200 dark:bg-slate-800 px-1.5 py-0.5 rounded font-mono">HD</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleDownloadJPG('BACK')}
                      disabled={isDownloading}
                      className="w-full py-2.5 px-3 rounded-xl bg-slate-100 dark:bg-slate-950 hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-900 dark:text-white font-black text-[10.5px] uppercase tracking-wider border border-slate-200 dark:border-slate-800 transition-all flex items-center justify-between cursor-pointer disabled:opacity-50"
                      title="Download Back Card as High-Res JPG"
                    >
                      <div className="flex items-center gap-1.5">
                        {downloadingType === 'BACK-JPG' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ImageIcon className="w-3.5 h-3.5 text-amber-500" />}
                        <span>Back JPG</span>
                      </div>
                      <span className="text-[8px] bg-slate-200 dark:bg-slate-800 px-1.5 py-0.5 rounded font-mono">HD</span>
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleDownloadJPG('BOTH')}
                    disabled={isDownloading}
                    className="w-full py-2 px-3 rounded-xl bg-amber-500/10 hover:bg-amber-500/20 text-amber-500 border border-amber-500/30 font-black text-[10.5px] uppercase tracking-wider transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                    title="Download Both Front and Back Cards as JPG"
                  >
                    {downloadingType === 'BOTH-JPG' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ImageIcon className="w-3.5 h-3.5" />}
                    <span>Download Both Sides (2x JPGs)</span>
                  </button>

                </div>
              </div>

              {/* Quick Actions & Helpcard */}
              <div className="p-4 sm:p-5 rounded-2xl sm:rounded-3xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-3">
                <h4 className="text-xs font-black uppercase tracking-wider text-slate-900 dark:text-white flex items-center gap-1.5">
                  <Zap className="w-3.5 h-3.5 text-amber-500" />
                  Quick Utility Shortcuts
                </h4>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setShowQrModal(true)}
                    className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-indigo-500 text-left transition-all cursor-pointer space-y-0.5"
                  >
                    <QrCode className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                    <p className="text-[10px] font-black uppercase text-slate-900 dark:text-white">Full QR Code</p>
                    <p className="text-[8px] font-bold text-slate-500">Scan at entrance</p>
                  </button>

                  <button
                    type="button"
                    onClick={copyFullBio}
                    className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-indigo-500 text-left transition-all cursor-pointer space-y-0.5"
                  >
                    <Share2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                    <p className="text-[10px] font-black uppercase text-slate-900 dark:text-white">Share Bio</p>
                    <p className="text-[8px] font-bold text-slate-500">WhatsApp text</p>
                  </button>
                </div>
              </div>

            </div>

          </div>

        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 2: RECEIPTS, INSTALLMENTS & FEE LEDGER VAULT                          */}
      {/* ========================================================================= */}
      {activeTab === 'LEDGER' && (
        <div className="space-y-4">
          <div className="p-4 sm:p-6 rounded-2xl sm:rounded-3xl border bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b pb-3 border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                  <Receipt className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base sm:text-lg font-black uppercase text-slate-900 dark:text-white">
                    My Fee Receipts & Installment Vault
                  </h3>
                  <p className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase">
                    सभी रसीदें, भुगतान मोड और किश्त विवरण • Direct Print or Export HD JPG
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={handlePrintVaultReport}
                  className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-[10px] font-black uppercase flex items-center gap-1.5 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" /> Direct Print
                </button>
                <button
                  type="button"
                  onClick={handleDownloadVaultReportJPG}
                  disabled={isDownloading}
                  className="px-3 py-1.5 rounded-xl bg-slate-900 dark:bg-slate-800 text-white text-[10px] font-black uppercase flex items-center gap-1.5 cursor-pointer"
                >
                  <ImageIcon className="w-3.5 h-3.5 text-amber-400" /> Report JPG
                </button>
              </div>
            </div>

            <div className="space-y-3">
              {myBookings.length > 0 ? (
                myBookings.map(b => {
                  const paidAmt = b.paidAmount !== undefined ? Number(b.paidAmount) : Number(b.amount || 0);
                  const totalAmt = Number(b.totalFeeAmount || b.amount || 0);
                  const dueAmt = Number(b.dueAmount || 0);
                  const instList: any[] = (b as any).installments || [];
                  return (
                    <div
                      key={b.id}
                      className="p-4 rounded-2xl border bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 space-y-2.5 tabular-nums"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5 flex-wrap">
                          <span className="text-sm font-black font-mono text-slate-900 dark:text-white">
                            Receipt #{b.receiptNo || b.id.slice(0, 8)}
                          </span>
                          <span className={`px-2 py-0.5 rounded-full text-[9px] font-black uppercase ${
                            b.status === 'APPROVED'
                              ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                              : b.status === 'CANCELLED'
                              ? 'bg-rose-500/15 text-rose-500'
                              : 'bg-amber-500/15 text-amber-500'
                          }`}>
                            {b.status}
                          </span>
                          <span className="px-2 py-0.5 rounded bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 text-[9px] font-black uppercase">
                            {b.bookingType}
                          </span>
                        </div>
                        <div className="text-left sm:text-right">
                          <p className="text-sm font-black text-slate-900 dark:text-white">
                            ₹{paidAmt.toLocaleString()} <span className="text-xs font-bold text-slate-400">/ ₹{totalAmt.toLocaleString()}</span>
                          </p>
                          {dueAmt > 0 && (
                            <p className="text-[10px] font-black text-rose-500">Pending Due: ₹{dueAmt.toLocaleString()}</p>
                          )}
                        </div>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] text-slate-600 dark:text-slate-400">
                        <div>
                          <span className="text-[9px] font-black uppercase block opacity-60">Seat</span>
                          <span className="font-bold text-slate-900 dark:text-slate-200">
                            {b.seatId ? `Seat #${formatCleanSeatNumber(b.seatId, seats)}` : 'General'}
                          </span>
                        </div>
                        <div>
                          <span className="text-[9px] font-black uppercase block opacity-60">Validity</span>
                          <span className="font-mono font-bold text-slate-900 dark:text-slate-200">
                            {new Date(b.startDate).toLocaleDateString('en-IN')} - {new Date(b.endDate).toLocaleDateString('en-IN')}
                          </span>
                        </div>
                        <div>
                          <span className="text-[9px] font-black uppercase block opacity-60">Payment Mode</span>
                          <span className="font-bold text-slate-900 dark:text-slate-200">
                            {b.paymentMode || 'CASH'}
                            {b.paymentMode === 'SPLIT' ? ` (C:₹${b.cashAmount || 0} / O:₹${b.onlineAmount || 0})` : ''}
                          </span>
                        </div>
                        <div>
                          <span className="text-[9px] font-black uppercase block opacity-60">Slot / Shift</span>
                          <span className="font-bold text-slate-900 dark:text-slate-200">
                            {b.slotName || b.shiftType || 'Standard'}
                          </span>
                        </div>
                      </div>

                      {instList.length > 0 && (
                        <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex flex-wrap gap-1.5">
                          <span className="text-[9.5px] font-black uppercase text-amber-500 flex items-center gap-1">
                            <Coins className="w-3 h-3" /> Installments:
                          </span>
                          {instList.map((inst: any, iIdx: number) => (
                            <span
                              key={inst.id || iIdx}
                              className="px-2 py-0.5 rounded bg-emerald-500/10 border border-emerald-500/20 text-[10px] font-mono font-bold text-emerald-600 dark:text-emerald-300"
                            >
                              +₹{Number(inst.amount || 0).toLocaleString()} ({inst.mode || 'CASH'})
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })
              ) : (
                <div className="py-12 text-center text-slate-400 space-y-2 border border-dashed rounded-2xl border-slate-200 dark:border-slate-800">
                  <Receipt className="w-8 h-8 mx-auto opacity-30" />
                  <p className="text-xs font-black uppercase">No Fee Receipts Found Yet</p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 3: VERIFIED REGISTRY PROFILE PARAMETERS                               */}
      {/* ========================================================================= */}
      {activeTab === 'PROFILE' && (
        <div className="space-y-4 animate-in fade-in duration-200">
          <div className="p-4 sm:p-6 rounded-2xl sm:rounded-3xl border bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 shadow-sm space-y-5">
            <div className="flex items-center justify-between border-b pb-3 border-slate-150 dark:border-slate-800">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400">
                  <UserCog className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base sm:text-lg font-black uppercase text-slate-900 dark:text-white">
                    Official Registry Profile Parameters
                  </h3>
                  <p className="text-[9px] sm:text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                    संस्थान में पंजीकृत आधिकारिक विवरण • Central Verified Registry Data
                  </p>
                </div>
              </div>
              <span className="px-2.5 py-1 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 text-[9px] font-black uppercase tracking-wider">
                SYNCED & ACTIVE
              </span>
            </div>

            {/* Passport Photo Upload & Drive Sync Box */}
            {(() => {
              const isLockedForMember = Boolean(user.photoUrl && (user.photoEditLocked !== false || Boolean(appSettings?.gov?.memberPhotoEditLock)));
              return (
                <StudentPhotoUploadBox
                  currentPhotoUrl={localPhotoUrl || user.photoUrl}
                  studentName={user.name}
                  studentPhone={user.phone}
                  userId={user.id}
                  drivePhotoId={user.drivePhotoId}
                  drivePhotoUrl={user.drivePhotoUrl}
                  hideDriveOptions={true}
                  isLocked={isLockedForMember}
                  lockNotice="फोटो अनुमति मैट्रिक्स द्वारा लॉक है (सुरक्षा कारणों से केवल व्यवस्थापक ही बदल सकते हैं)।"
                  onPhotoChanged={async (url, driveId, dUrl) => {
                    setLocalPhotoUrl(url);
                    await MockDb.updateUser(user.id, {
                      photoUrl: url,
                      drivePhotoId: driveId,
                      drivePhotoUrl: dUrl,
                      photoUpdatedAt: MockDb.getISTDate(),
                      photoEditLocked: true // Automatically lock image once member uploads it
                    });
                    await onRefresh();
                  }}
                  theme={theme}
                />
              );
            })()}


            {/* Profile Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
              
              {/* Name */}
              <div className="p-3.5 rounded-xl border bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 space-y-1">
                <p className="text-[8.5px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center justify-between">
                  <span>पूर्ण नाम (Full Name)</span>
                  <Lock className="w-3 h-3 text-slate-400" />
                </p>
                <p className="text-sm font-black text-slate-900 dark:text-white uppercase truncate">
                  {user.name}
                </p>
                <p className="text-[8px] font-bold text-slate-400">Official Registered Name</p>
              </div>

              {/* Registered Mobile */}
              <div className="p-3.5 rounded-xl border bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 space-y-1">
                <p className="text-[8.5px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center justify-between">
                  <span>पंजीकृत मोबाइल (Phone)</span>
                  <Smartphone className="w-3 h-3 text-slate-400" />
                </p>
                <div className="flex items-center justify-between">
                  <p className="text-sm font-mono font-black text-slate-900 dark:text-white">
                    {user.phone || 'N/A'}
                  </p>
                  <button
                    type="button"
                    onClick={() => copyToClipboard(user.phone || '', 'phone')}
                    className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-400"
                  >
                    {copiedField === 'phone' ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
                  </button>
                </div>
                <p className="text-[8px] font-bold text-slate-400">Primary SMS & WhatsApp Node</p>
              </div>

              {/* Username / Hash */}
              <div className="p-3.5 rounded-xl border bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 space-y-1">
                <p className="text-[8.5px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center justify-between">
                  <span>सिस्टम यूजरनेम (Username)</span>
                  <Terminal className="w-3 h-3 text-slate-400" />
                </p>
                <p className="text-sm font-mono font-black text-indigo-600 dark:text-indigo-400 truncate">
                  @{user.username}
                </p>
                <p className="text-[8px] font-bold text-slate-400">Permanent Unique Identifier</p>
              </div>

              {/* Authority Role */}
              <div className="p-3.5 rounded-xl border bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 space-y-1">
                <p className="text-[8.5px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center justify-between">
                  <span>प्राधिकरण भूमिका (Role)</span>
                  <Shield className="w-3 h-3 text-slate-400" />
                </p>
                <p className="text-sm font-black text-cyan-700 dark:text-cyan-400 uppercase">
                  {user.role}
                </p>
                <p className="text-[8px] font-bold text-slate-400">Tier Clearance Level</p>
              </div>

              {/* Seat Node */}
              <div className="p-3.5 rounded-xl border bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 space-y-1">
                <p className="text-[8.5px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center justify-between">
                  <span>आबंटित सीट (Assigned Seat)</span>
                  <Building className="w-3 h-3 text-slate-400" />
                </p>
                <p className="text-sm font-black text-emerald-600 dark:text-emerald-400 uppercase">
                  {assignedSeat ? `SEAT #${assignedSeat.seatNumber}` : 'GENERAL ACCESS'}
                </p>
                <p className="text-[8px] font-bold text-slate-400">Current Reserved Study Space</p>
              </div>

              {/* Shift Timing */}
              <div className="p-3.5 rounded-xl border bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 space-y-1">
                <p className="text-[8.5px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center justify-between">
                  <span>शिफ्ट समय (Slot Shift)</span>
                  <Clock className="w-3 h-3 text-slate-400" />
                </p>
                <p className="text-sm font-black text-slate-900 dark:text-white uppercase truncate">
                  {activeBooking?.slotName || activeBooking?.shiftType || 'FULL TIME (24/7)'}
                </p>
                <p className="text-[8px] font-bold text-slate-400">Authorized Daily Hours</p>
              </div>

              {/* Join Date */}
              <div className="p-3.5 rounded-xl border bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 space-y-1">
                <p className="text-[8.5px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center justify-between">
                  <span>प्रवेश तिथि (Admission Date)</span>
                  <Calendar className="w-3 h-3 text-slate-400" />
                </p>
                <p className="text-sm font-mono font-black text-slate-900 dark:text-white">
                  {formattedJoinDate}
                </p>
                <p className="text-[8px] font-bold text-slate-400">First Registry Entry</p>
              </div>

              {/* Expiry Date */}
              <div className="p-3.5 rounded-xl border bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 space-y-1">
                <p className="text-[8.5px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center justify-between">
                  <span>वैधता समाप्ति (Valid Till)</span>
                  <Clock className="w-3 h-3 text-slate-400" />
                </p>
                <p className="text-sm font-mono font-black text-amber-600 dark:text-amber-400">
                  {formattedExpiryDate}
                </p>
                <p className="text-[8px] font-bold text-slate-400">Active Membership Expiry</p>
              </div>

              {/* Verification Node */}
              <div className="p-3.5 rounded-xl border bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 space-y-1">
                <p className="text-[8.5px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center justify-between">
                  <span>प्रशासनिक नोड (Authority Node)</span>
                  <Building className="w-3 h-3 text-slate-400" />
                </p>
                <p className="text-sm font-black text-slate-900 dark:text-white uppercase truncate">
                  {user.parentIdname || 'CENTRAL ROOT'}
                </p>
                <p className="text-[8px] font-bold text-slate-400">Designated Controller</p>
              </div>

            </div>

            <div className="p-3.5 rounded-xl bg-indigo-500/10 border border-indigo-500/20 flex items-start gap-2.5">
              <Info className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0 mt-0.5" />
              <p className="text-[9px] sm:text-xs font-bold text-indigo-950 dark:text-indigo-200 leading-relaxed">
                सुरक्षा प्रोटोकॉल के तहत नाम, मोबाइल नंबर व अन्य प्राथमिक विवरण केवल संस्था व्यवस्थापक (Library Admin) द्वारा ही संशोधित किए जा सकते हैं। किसी भी बदलाव हेतु रिसेप्शन से संपर्क करें।
              </p>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 3: SECURITY & ACCESS PIN PROTOCOL */}
      {/* ========================================================================= */}
      {activeTab === 'SECURITY' && (
        <div className="space-y-4 animate-in fade-in duration-200">
          <div className="max-w-2xl mx-auto p-4 sm:p-6 rounded-2xl sm:rounded-3xl border bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 shadow-sm space-y-5">
            
            <div className="flex items-center justify-between border-b pb-3 border-slate-150 dark:border-slate-800">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400">
                  <Fingerprint className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base sm:text-lg font-black uppercase text-slate-900 dark:text-white">
                    Access Code & PIN Protocol
                  </h3>
                  <p className="text-[9px] sm:text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                    पोर्टल लॉगिन एवं सुरक्षा पिन प्रबंधन • Self-Managed Security Key
                  </p>
                </div>
              </div>
              {isSuccess && (
                <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 text-[9px] font-black uppercase animate-in zoom-in">
                  <CheckCircle className="w-3.5 h-3.5" />
                  PIN UPDATED
                </div>
              )}
            </div>

            <form onSubmit={handleUpdatePin} className="space-y-4">
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-2">
                <label className="text-[10px] font-black uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center justify-between">
                  <span>नया 4-6 अंकों का एक्सेस पिन दर्ज करें (Set Access PIN)</span>
                  <span className="font-mono text-slate-400">{newPin.length}/6 Digits</span>
                </label>
                
                <div className="relative">
                  <Key className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                  <input 
                    type={showPin ? "text" : "password"} 
                    maxLength={6}
                    placeholder="••••"
                    className="w-full pl-10 pr-12 py-3 rounded-xl border bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white text-lg font-mono font-black tracking-[0.4em] outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500/20 transition-all"
                    value={newPin} 
                    onChange={e => setNewPin(e.target.value.replace(/\D/g, ''))} 
                  />
                  <button 
                    type="button"
                    onClick={() => setShowPin(!showPin)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 transition-colors"
                  >
                    {showPin ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>

                <p className="text-[8.5px] font-bold text-slate-500 dark:text-slate-400 leading-tight">
                  यह पिन आपके व्यक्तिगत खाते को सुरक्षित रखने के लिए उपयोग किया जाता है। कृपया इसे किसी के साथ साझा न करें।
                </p>
              </div>

              <button 
                type="submit" 
                disabled={isSubmitting || newPin === user.pin || newPin.length < 4}
                className="w-full py-3.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-black text-xs uppercase tracking-wider shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-40"
              >
                {isSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                सुरक्षा पिन अपडेट करें (Save & Sync PIN)
              </button>
            </form>

            <div className="p-3.5 rounded-xl border border-dashed border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/40 text-[9px] font-bold text-slate-600 dark:text-slate-400 space-y-1">
              <p className="font-black uppercase text-slate-800 dark:text-slate-200">सुरक्षा सुझाव (Security Tips):</p>
              <ul className="list-disc list-inside space-y-0.5">
                <li>आसान पिन (जैसे 1234 या 0000) का उपयोग न करें।</li>
                <li>पिन भूल जाने पर लाइब्रेरी रिसेप्शन से तुरंत संपर्क करें।</li>
              </ul>
            </div>

          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL: FULL-SCREEN SCAN QR CODE */}
      {/* ========================================================================= */}
      {showQrModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 animate-in fade-in duration-200">
          <div className="w-full max-w-sm rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-2xl text-center space-y-4">
            
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-black uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                Entrance Verification Token
              </span>
              <button 
                type="button"
                onClick={() => setShowQrModal(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 text-sm font-bold"
              >
                ✕
              </button>
            </div>

            <div>
              <h3 className="text-base font-black uppercase text-slate-900 dark:text-white">
                {user.name}
              </h3>
              <p className="text-[9px] font-mono text-slate-500 uppercase">
                UID: @{user.username} • {user.role}
              </p>
            </div>

            {/* Big QR Code */}
            <div className="p-3 bg-white rounded-2xl border-2 border-slate-200 shadow-inner inline-block mx-auto">
              <OfflineQrImg
                value={`S100-AUTH-${user.id}-${user.username}`}
                size={260}
                darkColor="#000000"
                lightColor="#ffffff"
                alt="Big Member QR"
                className="w-48 h-48 object-contain"
              />
            </div>

            <p className="text-[8.5px] font-bold text-slate-500 uppercase tracking-wider">
              लाइब्रेरी प्रवेश एवं उपस्थिति हेतु स्कैनर पर दिखाएं।
            </p>

            <button 
              type="button"
              onClick={() => setShowQrModal(false)}
              className="w-full py-2.5 rounded-xl bg-slate-900 dark:bg-slate-800 hover:bg-slate-800 dark:hover:bg-slate-700 text-white font-black text-xs uppercase tracking-wider transition-all"
            >
              Close (बंद करें)
            </button>
          </div>
        </div>
      )}

      {/* 📸 MODAL: Photo Upload & Camera Capture for My Vault Profile */}
      {showPhotoModal && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-3 sm:p-4 overflow-y-auto animate-in fade-in duration-200">
          <div className="bg-white dark:bg-slate-900 rounded-2xl sm:rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl max-w-lg w-full p-4 sm:p-6 space-y-4 my-auto relative">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-cyan-500/10 text-cyan-600 dark:text-cyan-400">
                  <Camera className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base sm:text-lg font-black uppercase text-slate-900 dark:text-white">
                    Update Vault Profile Photo
                  </h3>
                  <p className="text-[9px] sm:text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                    पासपोर्ट फोटो अपडेट करें • Camera or Gallery
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowPhotoModal(false)}
                className="p-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-500 dark:text-slate-400 cursor-pointer font-bold"
              >
                ✕
              </button>
            </div>

            {/* Quick Upload Action Box */}
            {(() => {
              const isLockedForMember = Boolean(user.photoUrl && (user.photoEditLocked !== false || Boolean(appSettings?.gov?.memberPhotoEditLock)));
              return (
                <StudentPhotoUploadBox
                  currentPhotoUrl={localPhotoUrl || user.photoUrl}
                  studentName={user.name}
                  studentPhone={user.phone}
                  userId={user.id}
                  drivePhotoId={user.drivePhotoId}
                  drivePhotoUrl={user.drivePhotoUrl}
                  hideDriveOptions={true}
                  isLocked={isLockedForMember}
                  lockNotice="फोटो अनुमति मैट्रिक्स द्वारा लॉक है।"
                  onPhotoChanged={async (url, driveId, dUrl) => {
                    setLocalPhotoUrl(url);
                    await MockDb.updateUser(user.id, {
                      photoUrl: url,
                      drivePhotoId: driveId,
                      drivePhotoUrl: dUrl,
                      photoUpdatedAt: MockDb.getISTDate(),
                      photoEditLocked: true
                    });
                    await onRefresh();
                  }}
                  theme={theme}
                />
              );
            })()}


            <div className="pt-2 flex justify-end gap-2 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setShowPhotoModal(false)}
                className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold text-xs uppercase cursor-pointer"
              >
                Close (बंद करें)
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: FULL MY VAULT PROFILE REPORT PREVIEW + PRINT/JPG EXPORT */}
      {showVaultReportModal && (
        <div className="fixed inset-0 z-[120] bg-black/85 backdrop-blur-md flex items-center justify-center p-2 sm:p-5 overflow-y-auto">
          <div className="w-full max-w-4xl rounded-3xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 bg-slate-50 dark:bg-slate-900">
              <div>
                <h3 className="text-base font-black uppercase text-slate-900 dark:text-white flex items-center gap-2">
                  <FileText className="w-4 h-4 text-indigo-500" />
                  My Vault Profile Complete Report
                </h3>
                <p className="text-[10px] font-bold text-slate-500">
                  Identity, Seat, Validity & Financial Ledger Export
                </p>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={handlePrintVaultReport}
                  className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black uppercase flex items-center gap-1.5 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Direct Print</span>
                </button>
                <button
                  type="button"
                  onClick={handleDownloadVaultReportJPG}
                  disabled={isDownloading}
                  className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-black uppercase flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
                >
                  {downloadingType === 'VAULT-JPG' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ImageIcon className="w-3.5 h-3.5 text-amber-400" />}
                  <span>Download JPG</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowVaultReportModal(false)}
                  className="p-2 rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-3 sm:p-5 bg-slate-100 dark:bg-slate-900/50">
              <div className="rounded-2xl overflow-hidden border border-slate-200 shadow-sm">
                {renderVaultDossierBody()}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Off-screen Fixed A4 Capture Surface for Instant Print & JPG Download */}
      <div
        aria-hidden="true"
        style={{ position: 'fixed', left: '-9999px', top: 0, width: '794px', zIndex: -1, pointerEvents: 'none' }}
      >
        <div id="my-vault-full-report-export" data-theme="light">
          {renderVaultDossierBody()}
        </div>
      </div>

    </div>
  );
};

export default YourDetailsView;
