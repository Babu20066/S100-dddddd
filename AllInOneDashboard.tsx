import React, { useState, useRef, useMemo, useEffect } from 'react';
import { 
  Scan, X, Armchair, User as UserIcon, Receipt, ShieldCheck, 
  Loader2, Camera, Clock, Phone, Calendar, Zap, Info, 
  CheckCircle, ShieldAlert, CreditCard, ChevronRight, Smartphone,
  Activity, ExternalLink, MessageCircle, RefreshCw, Hash,
  History, UserMinus, UserPlus, ArrowUpRight, Ban, Crown,
  Shield, Terminal, Cpu, Gem, HardDrive, Filter, Book, UserCheck,
  Lock, Key, Target, BarChart3, Database, Globe, Award, Banknote,
  SmartphoneIcon, UserCog, ArrowRight, Printer, Upload,
  Copy, Check, AlertTriangle, Search, Sparkles, SlidersHorizontal,
  QrCode, IndianRupee, Layers, ChevronDown, Download,
  Volume2, VolumeX, Eye, ArrowLeftRight
} from 'lucide-react';
import { Html5Qrcode } from 'html5-qrcode';
import { findMemberByIdOrPhone, findSeatByIdOrNumber, findReceiptByQuery, getHtml5QrcodeClass, startHtml5Camera } from './src/utils/scannerHelper';
import { User, Seat, Booking, SeatStatus, Role } from './types';
import { Card, Badge, AppTheme, Button, AlertDialog, DialogType } from './UI';
import { useFastSearch, fastMultiMatch } from './src/hooks/useFastSearch';
import { SearchSuggestionsPopover } from './src/components/SearchSuggestionsPopover';
import { MockDb } from './services/mockDb';
import OfflineQrImg from './src/components/OfflineQrImg';
import { printHtmlElementDirect } from './src/utils/directPrintHelper';

interface AllInOneDashboardProps {
  users: User[];
  seats: Seat[];
  bookings: Booking[];
  theme: AppTheme;
  onRefresh: () => Promise<void>;
  currentUser?: User;
}

type ScanType = 'SEAT' | 'MEMBER' | 'RECEIPT' | null;

interface ScannedHistoryItem {
  id: string;
  type: 'SEAT' | 'MEMBER' | 'RECEIPT';
  title: string;
  subtitle: string;
  rawCode: string;
  timestamp: string;
  data: any;
}

// Audio synthesizer for scan confirmation beep
const playScanBeep = () => {
  try {
    const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioContextClass) return;
    const ctx = new AudioContextClass();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    
    osc.type = 'sine';
    osc.frequency.setValueAtTime(880, ctx.currentTime); // A5
    osc.frequency.exponentialRampToValueAtTime(1320, ctx.currentTime + 0.08); // E6
    
    gain.gain.setValueAtTime(0.2, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.12);
    
    osc.connect(gain);
    gain.connect(ctx.destination);
    
    osc.start();
    osc.stop(ctx.currentTime + 0.12);
  } catch (e) {
    // Audio context may be restricted before user interaction
  }
};

// Safe phone helpers to guard against numbers, nulls or undefined values
const formatPhoneStr = (phone: any): string => {
  if (phone === null || phone === undefined) return '';
  return String(phone).trim();
};

const cleanDigitsOnly = (phone: any): string => {
  const str = formatPhoneStr(phone);
  return str.replace(/[^0-9]/g, '');
};

export const AllInOneDashboard: React.FC<AllInOneDashboardProps> = ({ 
  users, 
  seats, 
  bookings, 
  theme, 
  onRefresh,
  currentUser 
}) => {
  // Navigation Sub-Tabs
  const [activeSubTab, setActiveSubTab] = useState<'SCANNER' | 'GENERATOR' | 'SEARCH' | 'HISTORY'>('SCANNER');
  
  // Scanner state
  const [isScannerOpen, setIsScannerOpen] = useState(false);
  const [isCameraLoading, setIsCameraLoading] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [cameras, setCameras] = useState<Array<{ id: string; label: string }>>([]);
  const [selectedCameraId, setSelectedCameraId] = useState<string>('');
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [manualCodeInput, setManualCodeInput] = useState('');
  const [isFileScanning, setIsFileScanning] = useState(false);
  
  // Scan result state
  const [scannedResult, setScannedResult] = useState<{ type: ScanType; data: any; rawCode?: string } | null>(null);
  const [copiedText, setCopiedText] = useState<string | null>(null);
  const [quickActionMsg, setQuickActionMsg] = useState<string | null>(null);

  // Scan History
  const [scanHistory, setScanHistory] = useState<ScannedHistoryItem[]>(() => {
    try {
      const saved = localStorage.getItem('s100_omni_scan_history');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  // Deep Search tab state with useFastSearch
  const {
    inputValue: deepSearchQuery,
    debouncedQuery: debouncedDeepSearch,
    isSearching: isDeepSearching,
    setInputValue: setDeepSearchQuery,
    clearSearch: clearDeepSearch,
    setDirectValue: setDirectDeepSearch
  } = useFastSearch('');
  const [showDeepSuggestions, setShowDeepSuggestions] = useState(false);
  const deepSearchResultsRef = useRef<HTMLDivElement>(null);
  const [searchCategoryFilter, setSearchCategoryFilter] = useState<'ALL' | 'SEATS' | 'MEMBERS' | 'RECEIPTS'>('ALL');

  // QR Studio & Generator state
  const [genCategory, setGenCategory] = useState<'SEATS' | 'MEMBERS' | 'RECEIPTS' | 'UPI'>('SEATS');
  const [genCabinFilter, setGenCabinFilter] = useState('ALL');
  const [genRangeStart, setGenRangeStart] = useState<number>(0);
  const [genRangeEnd, setGenRangeEnd] = useState<number>(0);
  const [genSeatStyle, setGenSeatStyle] = useState<'GRID_20' | 'MINI_30' | 'BADGE_LARGE'>('GRID_20');
  const [genMemberSearch, setGenMemberSearch] = useState('');
  const [genSelectedMember, setGenSelectedMember] = useState<User | null>(null);
  const [genReceiptSearch, setGenReceiptSearch] = useState('');
  const [genSelectedReceipt, setGenSelectedReceipt] = useState<Booking | null>(null);
  
  // UPI payment QR generator state
  const [upiAmount, setUpiAmount] = useState<string>('500');
  const [upiVpa, setUpiVpa] = useState<string>('super100library@upi');
  const [upiName, setUpiName] = useState<string>('Super 100 Library');
  const [upiNote, setUpiNote] = useState<string>('Seat Booking Fee');

  const scannerRef = useRef<Html5Qrcode | null>(null);
  const scannerContainerId = "universal-omni-scanner-view";
  const isLuxury = theme === 'LUXURY';
  const isRoyal = theme === 'ROYAL';
  const isDark = theme === 'DARK' || isLuxury || isRoyal;

  // Save history to localStorage
  const addToHistory = (item: Omit<ScannedHistoryItem, 'id' | 'timestamp'>) => {
    const newItem: ScannedHistoryItem = {
      ...item,
      id: `SCAN_${Date.now()}_${Math.random().toString(36).substr(2, 4)}`,
      timestamp: new Date().toISOString()
    };
    setScanHistory(prev => {
      const updated = [newItem, ...prev.filter(h => h.rawCode !== item.rawCode).slice(0, 49)];
      try {
        localStorage.setItem('s100_omni_scan_history', JSON.stringify(updated));
      } catch {}
      return updated;
    });
  };

  const [dialogConfig, setDialogConfig] = useState<{
    isOpen: boolean;
    type: DialogType;
    title: string;
    message: string;
    onConfirm?: () => void;
  }>({ isOpen: false, type: 'INFO', title: '', message: '' });

  const clearHistory = () => {
    setDialogConfig({
      isOpen: true,
      type: 'CONFIRM',
      title: 'Clear Scan History?',
      message: 'All scanned records from this session will be removed.',
      onConfirm: () => {
        setScanHistory([]);
        try {
          localStorage.removeItem('s100_omni_scan_history');
        } catch {}
      }
    });
  };

  // Copy helper
  const handleCopy = (text: string, label: string) => {
    navigator.clipboard?.writeText(text);
    setCopiedText(label);
    setTimeout(() => setCopiedText(null), 2000);
  };

  // Clean stop scanner
  const stopScanner = async () => {
    if (scannerRef.current) {
      try {
        if (scannerRef.current.isScanning) {
          await scannerRef.current.stop();
        }
        await scannerRef.current.clear();
      } catch (e) {
        console.warn("Scanner cleanup warning:", e);
      } finally {
        scannerRef.current = null;
      }
    }
    setIsScannerOpen(false);
    setIsCameraLoading(false);
    setCameraError(null);
  };

  // Clean up on unmount
  useEffect(() => {
    return () => {
      if (scannerRef.current) {
        try {
          if (scannerRef.current.isScanning) scannerRef.current.stop();
          scannerRef.current.clear();
        } catch {}
      }
    };
  }, []);

  // Omni protocol decoding logic
  const processProtocol = (text: string) => {
    const trimmed = text.trim();

    // 1. Direct Seat protocol: S100-SEAT-{seatId} or Seat search
    const seat = findSeatByIdOrNumber(trimmed, seats, users);
    if (seat) return { type: 'SEAT' as ScanType, data: seat, rawCode: trimmed };

    // 2. Direct Member protocol: S100-MEMBER-{userId} or Phone or ID or Name
    const user = findMemberByIdOrPhone(trimmed, users, bookings);
    if (user) return { type: 'MEMBER' as ScanType, data: user, rawCode: trimmed };

    // 3. Direct Receipt protocol: S100-RECEIPT-{receiptNo} or Receipt query
    const booking = findReceiptByQuery(trimmed, bookings, users);
    if (booking) return { type: 'RECEIPT' as ScanType, data: booking, rawCode: trimmed };

    return null;
  };

  const handleSuccessfulScan = async (text: string) => {
    if (soundEnabled) playScanBeep();
    
    const result = processProtocol(text);
    if (result) {
      await stopScanner();
      setScannedResult(result);

      // Add to session history
      let title = '';
      let subtitle = '';
      if (result.type === 'SEAT') {
        const s = result.data as Seat;
        title = `Seat ${s.seatNumber}`;
        subtitle = `Cabin ${s?.cabinId || 'N/A'} • ${s.status}`;
      } else if (result.type === 'MEMBER') {
        const u = result.data as User;
        title = u.name;
        subtitle = `Ph: ${formatPhoneStr(u.phone) || 'N/A'} • ${u.role}`;
      } else if (result.type === 'RECEIPT') {
        const b = result.data as Booking;
        title = `Receipt #${b.receiptNo}`;
        subtitle = `₹${b.amount} • Book: ${b.receiptBookName || 'General'}`;
      }

      addToHistory({
        type: result.type as any,
        title,
        subtitle,
        rawCode: text,
        data: result.data
      });
    } else {
      await stopScanner();
      setDialogConfig({
        isOpen: true,
        type: 'WARNING',
        title: 'Code Not Recognized',
        message: `"${text}" was not found in Seat, Member, or Receipt records.`
      });
    }
  };

  const startScanner = async (cameraId?: string) => {
    setScannedResult(null);
    setCameraError(null);
    setIsScannerOpen(true);
    setIsCameraLoading(true);

    setTimeout(async () => {
      try {
        const Html5QrcodeClass = getHtml5QrcodeClass();
        // Discover available cameras
        try {
          const devices = await Html5QrcodeClass.getCameras();
          if (devices && devices.length) {
            setCameras(devices.map((d: any) => ({ id: d.id, label: d.label || `Camera ${d.id.slice(0, 5)}` })));
            if (!selectedCameraId && devices.length > 0) {
              setSelectedCameraId(devices[0].id);
            }
          }
        } catch (e) {
          console.warn("Could not list video devices:", e);
        }

        // Clear any stale instance
        if (scannerRef.current) {
          try {
            if (scannerRef.current.isScanning) await scannerRef.current.stop();
            await scannerRef.current.clear();
          } catch {}
        }

        const html5QrCode = new Html5QrcodeClass(scannerContainerId);
        scannerRef.current = html5QrCode;

        await startHtml5Camera(
          html5QrCode,
          (decodedText: string) => handleSuccessfulScan(decodedText),
          cameraId || selectedCameraId
        );

        setIsCameraLoading(false);
      } catch (err: any) {
        console.error("Omni Scanner start error:", err);
        setIsCameraLoading(false);
        setCameraError(err?.message || "Failed to start camera. Please ensure camera permissions are granted.");
      }
    }, 300);
  };

  // Switch active camera during scanning
  const handleCameraChange = async (newCamId: string) => {
    setSelectedCameraId(newCamId);
    if (isScannerOpen) {
      await stopScanner();
      setTimeout(() => startScanner(newCamId), 300);
    }
  };

  // Image file QR scanner
  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsFileScanning(true);
    try {
      const Html5QrcodeClass = getHtml5QrcodeClass();
      const html5QrCode = new Html5QrcodeClass("universal-omni-temp-file-scanner");
      const decodedText = await html5QrCode.scanFile(file, true);
      html5QrCode.clear();
      setIsFileScanning(false);
      handleSuccessfulScan(decodedText);
    } catch (err: any) {
      setIsFileScanning(false);
      setDialogConfig({
        isOpen: true,
        type: 'ERROR',
        title: 'QR Not Detected',
        message: 'Could not read a QR code from this image. Please try a clearer, well-lit photo.'
      });
    }
    // reset input
    e.target.value = '';
  };

  // Manual code submit
  const handleManualCodeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualCodeInput.trim()) return;
    handleSuccessfulScan(manualCodeInput.trim());
    setManualCodeInput('');
  };

  // Authority Name Helper
  const getAuthName = (id?: string) => {
    if (!id) return 'SYSTEM ROOT';
    return users.find(u => u.id === id)?.name || 'Authorized Admin';
  };

  // Cabins list for Seat Generator
  const cabins = useMemo(() => {
    return Array.from(new Set(seats.map(s => s?.cabinId))).filter(Boolean).sort();
  }, [seats]);

  // Filtered Seats for Generator
  const filteredSeatsForGen = useMemo(() => {
    let result = seats;
    if (genCabinFilter !== 'ALL') {
      result = result.filter(s => s?.cabinId === genCabinFilter);
    }
    result = [...result].sort((a, b) => a.seatNumber.localeCompare(b.seatNumber, undefined, { numeric: true }));

    if (genRangeStart > 0 || genRangeEnd > 0) {
      result = result.filter(s => {
        const parts = s.seatNumber.split('-');
        const numPart = parseInt(parts[parts.length - 1], 10);
        const meetsStart = genRangeStart > 0 ? numPart >= genRangeStart : true;
        const meetsEnd = genRangeEnd > 0 ? numPart <= genRangeEnd : true;
        return meetsStart && meetsEnd;
      });
    }
    return result;
  }, [seats, genCabinFilter, genRangeStart, genRangeEnd]);

  // Paginated Seats (20 per page for A4 Grid)
  const itemsPerPage = genSeatStyle === 'MINI_30' ? 30 : genSeatStyle === 'BADGE_LARGE' ? 8 : 20;
  const paginatedSeats = useMemo(() => {
    const pages = [];
    for (let i = 0; i < filteredSeatsForGen.length; i += itemsPerPage) {
      pages.push(filteredSeatsForGen.slice(i, i + itemsPerPage));
    }
    return pages;
  }, [filteredSeatsForGen, itemsPerPage]);

  const handleDirectPrintQrSheet = () => {
    printHtmlElementDirect('printable-omni-qr-matrix', {
      title: `Super100_QR_Asset_${genCategory}_${new Date().toISOString().split('T')[0]}`,
      format: 'A4',
      extraCss: `
        @page { size: A4 portrait; margin: 4mm; }
        .qr-page:last-child { page-break-after: auto !important; break-after: auto !important; }
        .qr-label, [class*="rounded"] { break-inside: avoid !important; page-break-inside: avoid !important; }
      `
    });
  };

  // Deep Search Results - Instant 0ms response with multi-token fuzzy matching
  const activeDeepQuery = (deepSearchQuery || debouncedDeepSearch).trim();
  const deepSearchResults = useMemo(() => {
    if (!activeDeepQuery) return { seats: [], members: [], receipts: [] };

    const matchedSeats = seats.filter(s => 
      fastMultiMatch([s.seatNumber, s.cabinId, s.id, s.status], activeDeepQuery)
    ).slice(0, 15);

    const matchedMembers = users.filter(u => 
      fastMultiMatch([u.name, u.phone, u.pin, u.id, u.username, u.fatherName, u.email], activeDeepQuery)
    ).slice(0, 15);

    const matchedReceipts = bookings.filter(b => 
      fastMultiMatch([b.receiptNo, b.id, b.receiptBookName, b.amount, b.seatNumber], activeDeepQuery)
    ).slice(0, 15);

    return {
      seats: matchedSeats,
      members: matchedMembers,
      receipts: matchedReceipts
    };
  }, [activeDeepQuery, seats, users, bookings]);

  // Omni Deep Search Suggestions for Popover
  const deepSuggestions = useMemo(() => {
    if (!activeDeepQuery) return [];
    const items: Array<{ id: string; name: string; sub: string; type: string; onSelect: () => void }> = [];
    
    deepSearchResults.seats.slice(0, 3).forEach(s => {
      const occ = users.find(u => u.id === (s.seattemporaryuserid || s.currentUserId));
      items.push({
        id: `seat-${s.id}`,
        name: `Seat ${s.seatNumber}`,
        sub: `Cabin ${s?.cabinId || '1'} • ${occ ? occ.name : 'Vacant'}`,
        type: 'SEAT',
        onSelect: () => {
          setScannedResult({ type: 'SEAT', data: s, rawCode: `S100-SEAT-${s.id}` });
          setActiveSubTab('SCANNER');
        }
      });
    });

    deepSearchResults.members.slice(0, 3).forEach(u => {
      items.push({
        id: `user-${u.id}`,
        name: u.name,
        sub: `Ph: ${formatPhoneStr(u.phone) || 'N/A'} • ${u.role}`,
        type: 'MEMBER',
        onSelect: () => {
          setScannedResult({ type: 'MEMBER', data: u, rawCode: `S100-MEMBER-${u.id}` });
          setActiveSubTab('SCANNER');
        }
      });
    });

    deepSearchResults.receipts.slice(0, 3).forEach(b => {
      items.push({
        id: `receipt-${b.id}`,
        name: `Receipt #${b.receiptNo}`,
        sub: `₹${b.amount} • Book: ${b.receiptBookName || 'Standard'}`,
        type: 'RECEIPT',
        onSelect: () => {
          setScannedResult({ type: 'RECEIPT', data: b, rawCode: `S100-RECEIPT-${b.receiptNo || b.id}` });
          setActiveSubTab('SCANNER');
        }
      });
    });

    return items;
  }, [debouncedDeepSearch, deepSearchResults, users]);

  // Financial Breakdown Component
  const FinancialBadge = ({ b }: { b: Booking }) => (
    <div className="flex flex-wrap items-center gap-1.5">
      <div className="px-2 py-1 bg-emerald-500/10 border border-emerald-500/20 rounded-md flex items-center gap-1">
        <Banknote className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
        <span className="text-[9px] font-black text-emerald-700 dark:text-emerald-300">CASH: ₹{b.cashAmount || 0}</span>
      </div>
      <div className="px-2 py-1 bg-blue-500/10 border border-blue-500/20 rounded-md flex items-center gap-1">
        <SmartphoneIcon className="w-3 h-3 text-blue-600 dark:text-blue-400" />
        <span className="text-[9px] font-black text-blue-700 dark:text-blue-300">ONLINE: ₹{b.onlineAmount || 0}</span>
      </div>
    </div>
  );

  /* =========================================================================================
     RENDER SCAN RESULT: MEMBER DOSSIER
     ========================================================================================= */
  const renderMemberScan = (u: User) => {
    const userHistory = bookings.filter(b => b.userId === u.id && (b.status === 'APPROVED' || b.status === 'EXPIRED'))
      .sort((a, b) => new Date(b.endDate).getTime() - new Date(a.endDate).getTime());
    const latest = userHistory[0];
    const currentSeat = seats.find(s => s.currentUserId === u.id || s.seattemporaryuserid === u.id);
    const authorizedBy = u.parentIdname || getAuthName(u.parentId);

    const isExpired = latest ? new Date(latest.endDate).getTime() < new Date().getTime() : false;
    const daysLeft = latest ? Math.ceil((new Date(latest.endDate).getTime() - new Date().getTime()) / (1000 * 60 * 60 * 24)) : 0;

    return (
      <div className="space-y-3 animate-in slide-in-from-bottom-3 duration-300">
        <Card theme={theme} className="p-3 sm:p-4 border-t-4 border-t-brand-600 rounded-xl shadow-xs space-y-3">
          
          {/* Header Bar */}
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-xl bg-brand-600 text-white flex items-center justify-center font-black text-xl shadow-xs">
                {u.name.charAt(0).toUpperCase()}
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-base sm:text-lg font-black text-slate-950 dark:text-white uppercase tracking-tight">{u.name}</h3>
                  <Badge status={u.role} />
                  <Badge status={u.status} />
                </div>
                <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400 mt-0.5">
                  Phone: <span className="font-mono text-slate-800 dark:text-slate-200">{formatPhoneStr(u.phone) || 'N/A'}</span> • PIN: <span className="font-mono text-brand-600 font-black tracking-widest">{u.pin || '----'}</span>
                </p>
              </div>
            </div>

            {/* Quick Action Tools */}
            <div className="flex items-center gap-1.5 flex-wrap">
              {formatPhoneStr(u.phone) && (
                <>
                  <a
                    href={`tel:${formatPhoneStr(u.phone)}`}
                    className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[10px] font-black uppercase flex items-center gap-1 shadow-xs"
                  >
                    <Phone className="w-3 h-3" /> Call
                  </a>
                  <a
                    href={`https://wa.me/91${cleanDigitsOnly(u.phone)}?text=Hello%20${encodeURIComponent(u.name)},%20Super%20100%20Library%20Management%20update.`}
                    target="_blank"
                    rel="noreferrer"
                    className="px-2.5 py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-emerald-700 dark:text-emerald-400 text-[10px] font-black uppercase flex items-center gap-1"
                  >
                    <MessageCircle className="w-3 h-3" /> WhatsApp
                  </a>
                </>
              )}
              <button
                type="button"
                onClick={() => handleCopy(`S100-MEMBER-${u.id}`, 'MEMBER_QR')}
                className="px-2 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 text-[10px] font-bold uppercase flex items-center gap-1 cursor-pointer"
              >
                {copiedText === 'MEMBER_QR' ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
                {copiedText === 'MEMBER_QR' ? 'Copied' : 'Copy QR'}
              </button>
            </div>
          </div>

          {/* Core Info Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            
            {/* Active Plan Card */}
            <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2">
              <div className="flex justify-between items-center">
                <span className="text-[10px] font-black uppercase tracking-wider text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                  <Calendar className="w-3 h-3" /> Active Plan Dossier
                </span>
                {latest && (
                  <span className={`px-2 py-0.5 rounded text-[9px] font-black uppercase ${
                    isExpired ? 'bg-red-500/15 text-red-600 border border-red-500/30' :
                    daysLeft <= 3 ? 'bg-amber-500/15 text-amber-600 border border-amber-500/30 animate-pulse' :
                    'bg-emerald-500/15 text-emerald-600 border border-emerald-500/30'
                  }`}>
                    {isExpired ? 'EXPIRED' : `${daysLeft} Days Left`}
                  </span>
                )}
              </div>

              {latest ? (
                <div className="space-y-2">
                  <div className="flex justify-between items-baseline">
                    <div>
                      <p className="text-xs font-black text-slate-900 dark:text-white">
                        {new Date(latest.startDate).toLocaleDateString()} — {new Date(latest.endDate).toLocaleDateString()}
                      </p>
                      <p className="text-[9.5px] font-bold text-slate-500 dark:text-slate-400">
                        Receipt #{latest.receiptNo} ({latest.receiptBookName || 'Standard'})
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-base font-black text-emerald-600 dark:text-emerald-400">₹{latest.amount}</p>
                      <p className="text-[8px] font-bold text-slate-400 uppercase">Paid Total</p>
                    </div>
                  </div>
                  <FinancialBadge b={latest} />
                  <div className="pt-1.5 border-t border-slate-200 dark:border-slate-800 flex justify-between items-center text-[9.5px]">
                    <span className="text-slate-500">Approved By:</span>
                    <span className="font-bold text-slate-800 dark:text-slate-200">{getAuthName(latest.approvedBy)}</span>
                  </div>
                </div>
              ) : (
                <p className="py-4 text-center text-xs font-bold text-slate-400">No active subscription found.</p>
              )}
            </div>

            {/* Hardware Node / Seat Link */}
            <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col justify-between space-y-2">
              <div>
                <span className="text-[10px] font-black uppercase tracking-wider text-indigo-600 dark:text-indigo-400 flex items-center gap-1">
                  <Armchair className="w-3 h-3" /> Allocated Seat Node
                </span>
                <div className="flex items-center justify-between mt-2">
                  <div>
                    <p className="text-2xl sm:text-3xl font-black text-indigo-600 dark:text-indigo-400 tracking-tight">
                      {currentSeat ? `Seat ${currentSeat.seatNumber}` : 'ROAMING'}
                    </p>
                    <p className="text-[10px] font-bold text-slate-500">
                      {currentSeat?.cabinId ? `Cabin: ${currentSeat.cabinId}` : 'No Cabin Assigned'}
                    </p>
                  </div>
                  <div className="flex flex-col gap-1 items-end">
                    <Badge status={currentSeat ? (currentSeat.seattemporaryuserid ? 'TEMPORARY' : 'PERMANENT') : 'FLOATING'} />
                    {currentSeat?.type && <Badge status={currentSeat.type} />}
                  </div>
                </div>
              </div>
              <div className="pt-1.5 border-t border-slate-200 dark:border-slate-800 flex justify-between items-center text-[9.5px]">
                <span className="text-slate-500">Authorized Parent:</span>
                <span className="font-bold text-slate-800 dark:text-slate-200">{authorizedBy}</span>
              </div>
            </div>
          </div>

          {/* Past Bookings Archives */}
          <div className="space-y-1.5 pt-1">
            <h5 className="text-[10px] font-black uppercase tracking-wider text-slate-500 flex items-center gap-1">
              <History className="w-3 h-3" /> Past Subscription Archives ({userHistory.length})
            </h5>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-36 overflow-y-auto no-scrollbar">
              {userHistory.map(h => (
                <div key={h.id} className="p-2 rounded-lg bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 flex justify-between items-center text-xs">
                  <div>
                    <p className="font-black text-slate-900 dark:text-slate-200">#{h.receiptNo} • {h.bookingType || 'Standard'}</p>
                    <p className="text-[9px] font-bold text-slate-500">
                      {new Date(h.startDate).toLocaleDateString()} to {new Date(h.endDate).toLocaleDateString()}
                    </p>
                  </div>
                  <span className="font-black text-emerald-600 dark:text-emerald-400">₹{h.amount}</span>
                </div>
              ))}
              {userHistory.length === 0 && (
                <div className="col-span-2 py-3 text-center text-xs text-slate-400 border border-dashed rounded-lg">
                  No previous records found.
                </div>
              )}
            </div>
          </div>
        </Card>
      </div>
    );
  };

  /* =========================================================================================
     RENDER SCAN RESULT: SEAT FORENSICS
     ========================================================================================= */
  const renderSeatScan = (s: Seat) => {
    const occupantId = s.seattemporaryuserid || s.currentUserId;
    const occupant = users.find(u => u.id === occupantId);

    const seatActiveBooking = bookings.find(b => 
      b.userId === occupantId && 
      b.seatId === s.id && 
      b.status === 'APPROVED' && 
      new Date(b.endDate) > new Date()
    );

    const assignorName = getAuthName(seatActiveBooking?.approvedBy);

    return (
      <div className="space-y-3 animate-in slide-in-from-right-3 duration-300">
        <Card theme={theme} className="p-3 sm:p-4 border-t-4 border-t-indigo-600 rounded-xl shadow-xs space-y-3">
          
          {/* Header Bar */}
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-xl bg-indigo-600 text-white flex items-center justify-center font-black text-lg shadow-xs">
                {s.seatNumber}
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-base sm:text-lg font-black text-slate-950 dark:text-white uppercase tracking-tight">
                    Seat {s.seatNumber}
                  </h3>
                  <Badge status={s.status} />
                  {s.cabinId && <Badge status={`CABIN_${s.cabinId}`} />}
                  {s.type && <Badge status={s.type} />}
                </div>
                <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400 mt-0.5">
                  Node ID: <span className="font-mono">{s.id}</span>
                </p>
              </div>
            </div>

            {/* Quick Actions */}
            <div className="flex items-center gap-1.5 flex-wrap">
              <button
                type="button"
                onClick={() => handleCopy(`S100-SEAT-${s.id}`, 'SEAT_QR')}
                className="px-2 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 text-[10px] font-bold uppercase flex items-center gap-1 cursor-pointer"
              >
                {copiedText === 'SEAT_QR' ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
                {copiedText === 'SEAT_QR' ? 'Copied' : 'Copy QR'}
              </button>
            </div>
          </div>

          {/* Occupant Details or Vacant State */}
          {occupant ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              
              {/* Occupant Card */}
              <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2">
                <span className="text-[10px] font-black uppercase tracking-wider text-slate-500 flex items-center gap-1">
                  <UserIcon className="w-3 h-3" /> Current Occupant
                </span>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="w-10 h-10 rounded-lg bg-brand-600 text-white flex items-center justify-center font-black text-base shadow-xs">
                      {occupant.name.charAt(0).toUpperCase()}
                    </div>
                    <div>
                      <h4 className="text-xs sm:text-sm font-black text-slate-950 dark:text-white uppercase">{occupant.name}</h4>
                      <p className="text-[10px] font-bold text-slate-500 font-mono">Ph: {formatPhoneStr(occupant.phone) || 'N/A'}</p>
                    </div>
                  </div>
                  <Badge status={s.seattemporaryuserid ? 'TEMPORARY' : 'PERMANENT'} />
                </div>

                <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex items-center gap-2">
                  {formatPhoneStr(occupant.phone) && (
                    <>
                      <a
                        href={`tel:${formatPhoneStr(occupant.phone)}`}
                        className="flex-1 py-1 px-2 rounded-md bg-emerald-600 hover:bg-emerald-500 text-white text-[10px] font-black uppercase flex items-center justify-center gap-1"
                      >
                        <Phone className="w-2.5 h-2.5" /> Call Occupant
                      </a>
                      <a
                        href={`https://wa.me/91${cleanDigitsOnly(occupant.phone)}`}
                        target="_blank"
                        rel="noreferrer"
                        className="flex-1 py-1 px-2 rounded-md bg-emerald-500/15 border border-emerald-500/30 text-emerald-700 dark:text-emerald-400 text-[10px] font-black uppercase flex items-center justify-center gap-1"
                      >
                        <MessageCircle className="w-2.5 h-2.5" /> WhatsApp
                      </a>
                    </>
                  )}
                </div>
              </div>

              {/* Booking Horizon */}
              <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2 text-xs">
                <span className="text-[10px] font-black uppercase tracking-wider text-slate-500 flex items-center gap-1">
                  <ShieldCheck className="w-3 h-3 text-emerald-500" /> Plan Validity
                </span>
                <div className="space-y-1.5">
                  <div className="flex justify-between items-center">
                    <span className="text-slate-500 text-[10px]">Active Until:</span>
                    <span className="font-black text-indigo-600 dark:text-indigo-400">
                      {seatActiveBooking ? new Date(seatActiveBooking.endDate).toLocaleDateString() : 'N/A'}
                    </span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-slate-500 text-[10px]">Start Date:</span>
                    <span className="font-bold text-slate-800 dark:text-slate-200">
                      {seatActiveBooking ? new Date(seatActiveBooking.startDate).toLocaleDateString() : 'N/A'}
                    </span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-slate-500 text-[10px]">Assigned Authority:</span>
                    <span className="font-bold text-slate-800 dark:text-slate-200">{assignorName}</span>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="py-6 text-center border-2 border-dashed border-slate-200 dark:border-slate-800 rounded-xl space-y-1">
              <Armchair className="w-8 h-8 mx-auto text-slate-300 dark:text-slate-600" />
              <h4 className="text-xs font-black uppercase tracking-wider text-slate-500">Seat is Currently Vacant</h4>
              <p className="text-[10px] text-slate-400">No active member allocated to Seat {s.seatNumber}.</p>
            </div>
          )}
        </Card>
      </div>
    );
  };

  /* =========================================================================================
     RENDER SCAN RESULT: RECEIPT DOSSIER
     ========================================================================================= */
  const renderReceiptScan = (b: Booking) => {
    const user = users.find(u => u.id === b.userId);
    const approvedBy = getAuthName(b.approvedBy);

    return (
      <div className="space-y-3 animate-in zoom-in-95 duration-300">
        <Card theme={theme} className="p-3 sm:p-4 border-t-4 border-t-emerald-600 rounded-xl shadow-xs space-y-3">
          
          {/* Header */}
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
            <div>
              <span className="text-[9.5px] font-black uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                Authenticated Receipt Token
              </span>
              <div className="flex items-baseline gap-2 mt-0.5">
                <h3 className="text-2xl sm:text-3xl font-black text-emerald-600 dark:text-emerald-400">₹{b.amount}</h3>
                <span className="text-xs font-bold text-slate-600 dark:text-slate-400">Serial #{b.receiptNo}</span>
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              <Badge status={b.status} />
              <button
                type="button"
                onClick={() => handleCopy(`S100-RECEIPT-${b.receiptNo || b.id}`, 'RECEIPT_QR')}
                className="px-2 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 text-[10px] font-bold uppercase flex items-center gap-1 cursor-pointer"
              >
                {copiedText === 'RECEIPT_QR' ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
                {copiedText === 'RECEIPT_QR' ? 'Copied' : 'Copy Token'}
              </button>
            </div>
          </div>

          {/* Breakdown Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            
            {/* Member Identity */}
            <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2">
              <span className="text-[10px] font-black uppercase tracking-wider text-slate-500 flex items-center gap-1">
                <UserIcon className="w-3 h-3" /> Member Linked
              </span>
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-lg bg-brand-600 text-white flex items-center justify-center font-black text-sm">
                  {user?.name ? user.name.charAt(0).toUpperCase() : '?'}
                </div>
                <div>
                  <p className="text-xs sm:text-sm font-black text-slate-950 dark:text-white uppercase">{user?.name || 'Unknown'}</p>
                  <p className="text-[10px] font-bold text-slate-500 font-mono">Ph: {formatPhoneStr(user?.phone) || 'N/A'}</p>
                </div>
              </div>
            </div>

            {/* Collection Breakdown */}
            <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2 text-xs">
              <span className="text-[10px] font-black uppercase tracking-wider text-slate-500 flex items-center gap-1">
                <Receipt className="w-3 h-3" /> Payment & Plan Timeline
              </span>
              <FinancialBadge b={b} />
              <div className="space-y-1 text-[10px] text-slate-600 dark:text-slate-400 pt-1 border-t border-slate-200 dark:border-slate-800">
                <p>Plan: <span className="font-bold text-slate-800 dark:text-slate-200">{new Date(b.startDate).toLocaleDateString()} — {new Date(b.endDate).toLocaleDateString()}</span></p>
                <p>Book: <span className="font-bold text-slate-800 dark:text-slate-200">{b.receiptBookName || 'Standard'}</span></p>
                <p>Approved By: <span className="font-bold text-indigo-600 dark:text-indigo-400">{approvedBy}</span></p>
              </div>
            </div>
          </div>
        </Card>
      </div>
    );
  };

  return (
    <div className="space-y-3 pb-12 max-w-7xl mx-auto">
      
      {/* Hidden file input for QR image uploading */}
      <input 
        id="omni-qr-file-upload-input"
        type="file" 
        accept="image/*" 
        onChange={handleFileUpload} 
        className="hidden" 
      />
      <div id="universal-omni-temp-file-scanner" className="hidden"></div>

      {/* TOP UNIFIED COMMAND BAR & SUB-TABS */}
      <Card theme={theme} className="p-2 sm:p-3 rounded-xl border shadow-xs space-y-2.5">
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-2.5 pb-2 border-b border-slate-200 dark:border-slate-800">
          <div>
            <div className="flex items-center gap-1.5">
              <span className="px-2 py-0.5 rounded bg-brand-600 text-white font-black text-[9px] uppercase tracking-wider">
                Omni Hub v3.0
              </span>
              <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 flex items-center gap-1">
                <ShieldCheck className="w-3 h-3 text-emerald-500" />
                Optical Grid & Asset Studio
              </span>
            </div>
            <h2 className="text-sm sm:text-base font-black text-slate-950 dark:text-white uppercase tracking-tight flex items-center gap-1.5 mt-0.5">
              <Cpu className="w-4 h-4 text-brand-600" />
              Omni Scan & QR Intelligence (ऑम्नी स्कैनर व QR हब)
            </h2>
          </div>

          {/* Quick Scanner Launch & Sound Toggle */}
          <div className="flex items-center gap-1.5 w-full md:w-auto justify-end">
            <button
              type="button"
              onClick={() => setSoundEnabled(!soundEnabled)}
              title={soundEnabled ? "Mute Beep" : "Enable Beep"}
              className="p-2 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 text-xs font-bold flex items-center gap-1 cursor-pointer"
            >
              {soundEnabled ? <Volume2 className="w-3.5 h-3.5 text-emerald-500" /> : <VolumeX className="w-3.5 h-3.5 text-slate-400" />}
            </button>

            <label
              htmlFor="omni-qr-file-upload-input"
              className="px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 text-xs font-black uppercase flex items-center gap-1 cursor-pointer"
            >
              {isFileScanning ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
              <span className="hidden sm:inline">Upload Image</span>
            </label>

            <Button
              theme={theme}
              onClick={() => startScanner()}
              className="text-xs py-1.5 px-3.5 rounded-lg font-black uppercase bg-brand-600 hover:bg-brand-500 text-white shadow-xs flex items-center gap-1.5 cursor-pointer"
            >
              <Scan className="w-3.5 h-3.5" />
              <span>Launch Camera</span>
            </Button>
          </div>
        </div>

        {/* 4 Core Sub-Tabs */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-1">
          <button
            type="button"
            onClick={() => setActiveSubTab('SCANNER')}
            className={`py-1.5 px-2.5 rounded-lg text-xs font-black uppercase tracking-tight flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
              activeSubTab === 'SCANNER'
                ? 'bg-brand-600 text-white shadow-xs'
                : 'bg-slate-100 dark:bg-slate-800/70 text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-800'
            }`}
          >
            <Camera className="w-3.5 h-3.5" />
            <span>1. Live Scanner</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveSubTab('GENERATOR')}
            className={`py-1.5 px-2.5 rounded-lg text-xs font-black uppercase tracking-tight flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
              activeSubTab === 'GENERATOR'
                ? 'bg-brand-600 text-white shadow-xs'
                : 'bg-slate-100 dark:bg-slate-800/70 text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-800'
            }`}
          >
            <QrCode className="w-3.5 h-3.5" />
            <span>2. QR Studio & Print</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveSubTab('SEARCH')}
            className={`py-1.5 px-2.5 rounded-lg text-xs font-black uppercase tracking-tight flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
              activeSubTab === 'SEARCH'
                ? 'bg-brand-600 text-white shadow-xs'
                : 'bg-slate-100 dark:bg-slate-800/70 text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-800'
            }`}
          >
            <Search className="w-3.5 h-3.5" />
            <span>3. Fast Lookup</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveSubTab('HISTORY')}
            className={`py-1.5 px-2.5 rounded-lg text-xs font-black uppercase tracking-tight flex items-center justify-center gap-1.5 transition-all cursor-pointer relative ${
              activeSubTab === 'HISTORY'
                ? 'bg-brand-600 text-white shadow-xs'
                : 'bg-slate-100 dark:bg-slate-800/70 text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-800'
            }`}
          >
            <History className="w-3.5 h-3.5" />
            <span>4. Scan History</span>
            {scanHistory.length > 0 && (
              <span className={`px-1.5 py-0.2 rounded-full text-[9px] font-bold ${activeSubTab === 'HISTORY' ? 'bg-white text-brand-600' : 'bg-brand-600 text-white'}`}>
                {scanHistory.length}
              </span>
            )}
          </button>
        </div>
      </Card>

      {/* =========================================================================================
          TAB 1: LIVE SCANNER & MANUAL TESTER
          ========================================================================================= */}
      {activeSubTab === 'SCANNER' && (
        <div className="space-y-3">
          
          {/* Active Scan Result Display (if available) */}
          {scannedResult && (
            <div className="space-y-2">
              <div className="flex items-center justify-between px-1">
                <span className="text-xs font-black uppercase text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                  <CheckCircle className="w-3.5 h-3.5" /> Active Scan Dossier ({scannedResult.type})
                </span>
                <button
                  type="button"
                  onClick={() => setScannedResult(null)}
                  className="text-xs font-bold text-slate-500 hover:text-slate-900 dark:hover:text-white uppercase flex items-center gap-0.5 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" /> Clear Result
                </button>
              </div>

              {scannedResult.type === 'MEMBER' && renderMemberScan(scannedResult.data)}
              {scannedResult.type === 'SEAT' && renderSeatScan(scannedResult.data)}
              {scannedResult.type === 'RECEIPT' && renderReceiptScan(scannedResult.data)}

              <div className="flex items-center justify-center gap-2 pt-1">
                <Button
                  theme={theme}
                  onClick={() => startScanner()}
                  className="text-xs py-1.5 px-4 rounded-lg font-black uppercase bg-brand-600 text-white shadow-xs flex items-center gap-1.5 cursor-pointer"
                >
                  <Scan className="w-3.5 h-3.5" /> Scan Another QR
                </Button>
              </div>
            </div>
          )}

          {/* Quick Manual Code / Token Lookup Box */}
          <Card theme={theme} className="p-3 sm:p-4 rounded-xl border shadow-xs space-y-2.5">
            <div className="flex items-center justify-between">
              <div>
                <h4 className="text-xs sm:text-sm font-black text-slate-950 dark:text-white uppercase flex items-center gap-1.5">
                  <Terminal className="w-3.5 h-3.5 text-brand-600" />
                  Manual Code & Protocol Lookup (डायरेक्ट कोड सर्च)
                </h4>
                <p className="text-[10px] font-bold text-slate-500">
                  Type or paste any QR Code string (e.g. S100-SEAT-xxx, S100-MEMBER-xxx, S100-RECEIPT-xxx) or Seat # / Phone #.
                </p>
              </div>
            </div>

            <form onSubmit={handleManualCodeSubmit} className="flex gap-1.5">
              <input
                type="text"
                placeholder="e.g. S100-SEAT-1, 101, S100-MEMBER-123, 9876543210..."
                value={manualCodeInput}
                onChange={e => setManualCodeInput(e.target.value)}
                className="flex-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold text-slate-900 dark:text-white outline-none focus:border-brand-500"
              />
              <button
                type="submit"
                className="px-3.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 dark:bg-slate-100 dark:hover:bg-white text-white dark:text-slate-900 text-xs font-black uppercase cursor-pointer"
              >
                Lookup
              </button>
            </form>

            {/* Quick Preset Test Pills */}
            <div className="flex flex-wrap items-center gap-1.5 pt-1 text-[10px]">
              <span className="font-bold text-slate-400">Quick Test:</span>
              {seats.slice(0, 3).map(s => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => handleSuccessfulScan(`S100-SEAT-${s.id}`)}
                  className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 hover:bg-brand-600 hover:text-white font-bold text-slate-600 dark:text-slate-300 transition-colors cursor-pointer"
                >
                  Seat {s.seatNumber}
                </button>
              ))}
              {users.slice(0, 2).map(u => (
                <button
                  key={u.id}
                  type="button"
                  onClick={() => handleSuccessfulScan(`S100-MEMBER-${u.id}`)}
                  className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 hover:bg-brand-600 hover:text-white font-bold text-slate-600 dark:text-slate-300 transition-colors cursor-pointer"
                >
                  {u.name}
                </button>
              ))}
            </div>
          </Card>
        </div>
      )}

      {/* =========================================================================================
          TAB 2: QR ASSET STUDIO & PRINT ENGINE
          ========================================================================================= */}
      {activeSubTab === 'GENERATOR' && (
        <div className="space-y-3">
          
          {/* Generator Category Selector */}
          <Card theme={theme} className="p-3 sm:p-4 rounded-xl border shadow-xs space-y-3">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2.5 pb-2.5 border-b border-slate-200 dark:border-slate-800">
              <div>
                <h3 className="text-xs sm:text-sm font-black text-slate-950 dark:text-white uppercase flex items-center gap-1.5">
                  <QrCode className="w-4 h-4 text-brand-600" />
                  QR Asset Studio & Label Generator (प्रिंट व QR लेबल)
                </h3>
                <p className="text-[10px] font-bold text-slate-500">
                  Generate print-ready Seat QR labels, Member ID badges, or Counter UPI collection QRs.
                </p>
              </div>

              {/* Action Buttons */}
              <div className="flex items-center gap-1.5">
                <Button
                  theme={theme}
                  onClick={handleDirectPrintQrSheet}
                  className="text-xs min-h-[44px] py-2 px-4 rounded-xl font-black uppercase bg-brand-600 hover:bg-brand-500 text-white shadow-xs flex items-center gap-1.5 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" /> Direct Print
                </Button>
              </div>
            </div>

            {/* Sub-Category Pills */}
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setGenCategory('SEATS')}
                className={`py-1 px-3 rounded-lg text-xs font-black uppercase transition-all cursor-pointer ${
                  genCategory === 'SEATS'
                    ? 'bg-brand-600 text-white shadow-xs'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200'
                }`}
              >
                Seat Labels ({seats.length})
              </button>

              <button
                type="button"
                onClick={() => setGenCategory('MEMBERS')}
                className={`py-1 px-3 rounded-lg text-xs font-black uppercase transition-all cursor-pointer ${
                  genCategory === 'MEMBERS'
                    ? 'bg-brand-600 text-white shadow-xs'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200'
                }`}
              >
                Member ID Badges
              </button>

              <button
                type="button"
                onClick={() => setGenCategory('UPI')}
                className={`py-1 px-3 rounded-lg text-xs font-black uppercase transition-all cursor-pointer ${
                  genCategory === 'UPI'
                    ? 'bg-brand-600 text-white shadow-xs'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200'
                }`}
              >
                Dynamic UPI Fee QR
              </button>
            </div>

            {/* SEATS FILTER CONTROLS */}
            {genCategory === 'SEATS' && (
              <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-wrap items-center gap-2 text-xs">
                <div className="flex items-center gap-1">
                  <Filter className="w-3 h-3 text-slate-400" />
                  <span className="font-bold text-slate-500">Cabin:</span>
                  <select
                    value={genCabinFilter}
                    onChange={e => setGenCabinFilter(e.target.value)}
                    className="px-2 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-bold"
                  >
                    <option value="ALL">All Cabins</option>
                    {cabins.map(c => <option key={c} value={c}>Cabin {c}</option>)}
                  </select>
                </div>

                <div className="flex items-center gap-1">
                  <span className="font-bold text-slate-500">Range:</span>
                  <input
                    type="number"
                    placeholder="From #"
                    value={genRangeStart || ''}
                    onChange={e => setGenRangeStart(parseInt(e.target.value, 10) || 0)}
                    className="w-16 px-2 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-bold"
                  />
                  <span className="text-slate-400">to</span>
                  <input
                    type="number"
                    placeholder="To #"
                    value={genRangeEnd || ''}
                    onChange={e => setGenRangeEnd(parseInt(e.target.value, 10) || 0)}
                    className="w-16 px-2 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-bold"
                  />
                </div>

                <div className="flex items-center gap-1 ml-auto">
                  <span className="font-bold text-slate-500">Layout:</span>
                  <select
                    value={genSeatStyle}
                    onChange={e => setGenSeatStyle(e.target.value as any)}
                    className="px-2 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-bold"
                  >
                    <option value="GRID_20">A4 Standard (20 / Page)</option>
                    <option value="MINI_30">A4 Mini Stickers (30 / Page)</option>
                    <option value="BADGE_LARGE">Desk Stands (8 / Page)</option>
                  </select>
                </div>
              </div>
            )}

            {/* MEMBERS SELECTOR CONTROLS */}
            {genCategory === 'MEMBERS' && (
              <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2 text-xs">
                <input
                  type="text"
                  placeholder="Search member by name, phone, or PIN..."
                  value={genMemberSearch}
                  onChange={e => setGenMemberSearch(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-bold"
                />
                <div className="flex flex-wrap gap-1 max-h-24 overflow-y-auto">
                  {users.filter(u => !genMemberSearch || u.name.toLowerCase().includes(genMemberSearch.toLowerCase()) || formatPhoneStr(u.phone).includes(genMemberSearch)).slice(0, 8).map(u => (
                    <button
                      key={u.id}
                      type="button"
                      onClick={() => setGenSelectedMember(u)}
                      className={`px-2 py-1 rounded-md text-[10px] font-bold border transition-colors ${
                        genSelectedMember?.id === u.id
                          ? 'bg-brand-600 text-white border-brand-600'
                          : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      {u.name} ({formatPhoneStr(u.phone).slice(-4) || '----'})
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* UPI PAYMENT QR CONTROLS */}
            {genCategory === 'UPI' && (
              <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                <div>
                  <label className="text-[10px] font-bold text-slate-500">Amount (₹):</label>
                  <input
                    type="number"
                    value={upiAmount}
                    onChange={e => setUpiAmount(e.target.value)}
                    className="w-full px-2 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-bold mt-0.5"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold text-slate-500">Receiver UPI ID:</label>
                  <input
                    type="text"
                    value={upiVpa}
                    onChange={e => setUpiVpa(e.target.value)}
                    className="w-full px-2 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-bold mt-0.5"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold text-slate-500">Payment Note:</label>
                  <input
                    type="text"
                    value={upiNote}
                    onChange={e => setUpiNote(e.target.value)}
                    className="w-full px-2 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-bold mt-0.5"
                  />
                </div>
              </div>
            )}
          </Card>

          {/* PRINTABLE CANVAS / PREVIEW CONTAINER */}
          <div className="overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-200 dark:bg-slate-950 p-3 sm:p-6 flex justify-center">
            <div id="printable-omni-qr-matrix" className="bg-white text-black shadow-lg printable-document">
              <style>{`
                .printable-document { 
                  width: 210mm; 
                  background: white; 
                  margin: 0 auto;
                  box-sizing: border-box;
                }
                .omni-qr-page-grid20 { 
                  display: grid; 
                  grid-template-columns: repeat(4, 1fr); 
                  grid-template-rows: repeat(5, 54mm); 
                  gap: 2mm; 
                  height: 297mm; 
                  width: 210mm;
                  padding: 8mm;
                  box-sizing: border-box;
                  page-break-after: always; 
                  overflow: hidden;
                }
                .omni-qr-page-mini30 { 
                  display: grid; 
                  grid-template-columns: repeat(5, 1fr); 
                  grid-template-rows: repeat(6, 44mm); 
                  gap: 2mm; 
                  height: 297mm; 
                  width: 210mm;
                  padding: 6mm;
                  box-sizing: border-box;
                  page-break-after: always; 
                  overflow: hidden;
                }
                .omni-qr-page-badge8 { 
                  display: grid; 
                  grid-template-columns: repeat(2, 1fr); 
                  grid-template-rows: repeat(4, 68mm); 
                  gap: 4mm; 
                  height: 297mm; 
                  width: 210mm;
                  padding: 8mm;
                  box-sizing: border-box;
                  page-break-after: always; 
                  overflow: hidden;
                }
                .omni-qr-label { 
                  border: 0.2mm dashed #bbb; 
                  display: flex; 
                  flex-direction: column; 
                  align-items: center; 
                  justify-content: center; 
                  padding: 2mm; 
                  background: white; 
                  box-sizing: border-box;
                  page-break-inside: avoid;
                  break-inside: avoid;
                  border-radius: 4px;
                }
                .omni-qr-label h4 { 
                  font-family: sans-serif; 
                  font-weight: 900; 
                  font-size: 13pt; 
                  margin: 0 0 1mm 0; 
                  color: #000; 
                  line-height: 1;
                }
                .omni-qr-label .qr-img { 
                  width: 28mm; 
                  height: 28mm; 
                }
                .omni-qr-label .footer-text { 
                  margin: 1mm 0 0 0; 
                  font-size: 6pt; 
                  font-weight: 800; 
                  text-transform: uppercase; 
                  color: #444; 
                  line-height: 1;
                }
                @media print {
                  body * { visibility: hidden; }
                  #printable-omni-qr-matrix, #printable-omni-qr-matrix * { visibility: visible; }
                  #printable-omni-qr-matrix { position: absolute; left: 0; top: 0; width: 210mm; }
                  .omni-qr-page-grid20, .omni-qr-page-mini30, .omni-qr-page-badge8 { page-break-after: always; }
                }
              `}</style>

              {/* RENDER SEATS LABELS */}
              {genCategory === 'SEATS' && paginatedSeats.map((pageSeats, pageIdx) => (
                <div 
                  key={pageIdx} 
                  className={
                    genSeatStyle === 'MINI_30' ? 'omni-qr-page-mini30' :
                    genSeatStyle === 'BADGE_LARGE' ? 'omni-qr-page-badge8' :
                    'omni-qr-page-grid20'
                  }
                >
                  {pageSeats.map((seat) => (
                    <div key={seat.id} className="omni-qr-label">
                      <h4>{seat.seatNumber}</h4>
                      <OfflineQrImg 
                        value={`S100-SEAT-${seat.id}`}
                        size={160}
                        margin={1}
                        alt={`QR ${seat.seatNumber}`}
                        className="qr-img"
                      />
                      <p className="footer-text">Super 100 • Cabin {seat?.cabinId || '1'}</p>
                    </div>
                  ))}
                </div>
              ))}

              {/* RENDER MEMBER BADGES */}
              {genCategory === 'MEMBERS' && (
                <div className="p-8 space-y-4">
                  {genSelectedMember ? (
                    <div className="max-w-xs mx-auto p-4 border-2 border-black rounded-xl text-center space-y-3 bg-white">
                      <div className="border-b pb-2">
                        <p className="text-[8px] font-black uppercase text-slate-500">Super 100 Library Membership</p>
                        <h4 className="text-lg font-black uppercase text-black">{genSelectedMember.name}</h4>
                        <p className="text-[10px] font-bold text-slate-600 font-mono">Ph: {formatPhoneStr(genSelectedMember.phone) || 'N/A'}</p>
                      </div>
                      <OfflineQrImg 
                        value={`S100-MEMBER-${genSelectedMember.id}`}
                        size={200}
                        margin={1}
                        alt="Member QR"
                        className="w-36 h-36 mx-auto object-contain"
                      />
                      <div className="border-t pt-2 text-[9px] font-bold text-slate-500 flex justify-between">
                        <span>Role: {genSelectedMember.role}</span>
                        <span>PIN: {genSelectedMember.pin || '----'}</span>
                      </div>
                    </div>
                  ) : (
                    <div className="py-12 text-center text-slate-400 text-xs">
                      Please select a member above to preview and print ID badge.
                    </div>
                  )}
                </div>
              )}

              {/* RENDER UPI FEE QR */}
              {genCategory === 'UPI' && (
                <div className="p-8">
                  <div className="max-w-sm mx-auto p-5 border-4 border-emerald-600 rounded-2xl text-center space-y-3 bg-white">
                    <div>
                      <span className="px-2 py-0.5 rounded bg-emerald-600 text-white text-[9px] font-black uppercase">
                        Instant Fee Counter
                      </span>
                      <h4 className="text-xl font-black uppercase text-black mt-1">{upiName}</h4>
                      <p className="text-2xl font-black text-emerald-600">₹{upiAmount}</p>
                      <p className="text-[10px] font-bold text-slate-500">{upiNote}</p>
                    </div>

                    <OfflineQrImg 
                      value={`upi://pay?pa=${upiVpa}&pn=${encodeURIComponent(upiName)}&am=${upiAmount}&cu=INR&tn=${encodeURIComponent(upiNote)}`}
                      size={220}
                      margin={1}
                      alt="UPI Payment QR"
                      className="w-44 h-44 mx-auto object-contain"
                    />

                    <div className="text-[10px] font-bold text-slate-600 border-t pt-2">
                      <p>Scan with any UPI App (GPay, PhonePe, Paytm)</p>
                      <p className="font-mono text-[9px] text-slate-400 mt-0.5">{upiVpa}</p>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* =========================================================================================
          TAB 3: FAST DEEP SEARCH & FORENSICS LOOKUP
          ========================================================================================= */}
      {activeSubTab === 'SEARCH' && (
        <div className="space-y-3">
          <Card theme={theme} className="p-3 sm:p-4 rounded-xl border shadow-xs space-y-3">
            <div>
              <h3 className="text-xs sm:text-sm font-black text-slate-950 dark:text-white uppercase flex items-center gap-1.5">
                <Search className="w-4 h-4 text-brand-600" />
                Instant Omni Deep Search (त्वरित खोज)
              </h3>
              <p className="text-[10px] font-bold text-slate-500">
                Search across all Seats, Members, and Receipts simultaneously. Click any result to view its full dossier.
              </p>
            </div>

            {/* Search Input */}
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search seat number, cabin, member name, phone, PIN, or receipt number..."
                value={deepSearchQuery}
                onChange={e => {
                  setDeepSearchQuery(e.target.value);
                  setShowDeepSuggestions(true);
                }}
                onFocus={() => setShowDeepSuggestions(true)}
                className="w-full pl-9 pr-8 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold text-slate-900 dark:text-white outline-none focus:border-brand-500"
              />
              {deepSearchQuery && (
                <button
                  type="button"
                  onClick={() => {
                    clearDeepSearch();
                    setShowDeepSuggestions(false);
                  }}
                  className="p-1 text-slate-400 hover:text-slate-600 absolute right-2.5 top-1/2 -translate-y-1/2 cursor-pointer z-10"
                  title="Clear search"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}

              <SearchSuggestionsPopover
                isOpen={showDeepSuggestions && Boolean(deepSearchQuery.trim())}
                isLoading={isDeepSearching}
                theme={theme}
                title="Omni Deep Matches"
                totalCount={deepSuggestions.length}
                onClose={() => setShowDeepSuggestions(false)}
                onViewDetailsBelow={() => {
                  setShowDeepSuggestions(false);
                  deepSearchResultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                }}
              >
                {deepSuggestions.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setShowDeepSuggestions(false);
                      item.onSelect();
                    }}
                    className={`w-full text-left px-3.5 py-2.5 text-[11px] font-bold transition-colors flex justify-between items-center cursor-pointer border-b last:border-b-0 ${
                      isDark ? 'hover:bg-slate-800 text-white border-slate-800' : 'hover:bg-slate-50 text-slate-900 border-slate-100'
                    }`}
                  >
                    <div>
                      <div className="font-black uppercase">{item.name}</div>
                      <div className="text-[9px] text-slate-500">{item.sub}</div>
                    </div>
                    <span className={`text-[8px] font-black px-2 py-0.5 rounded uppercase ${
                      item.type === 'SEAT' ? 'bg-indigo-500/20 text-indigo-400' :
                      item.type === 'MEMBER' ? 'bg-brand-500/20 text-brand-400' :
                      'bg-emerald-500/20 text-emerald-400'
                    }`}>
                      {item.type}
                    </span>
                  </button>
                ))}
              </SearchSuggestionsPopover>
            </div>

            {/* Category Filter Pills */}
            <div className="flex items-center gap-1.5 text-xs">
              <button
                type="button"
                onClick={() => setSearchCategoryFilter('ALL')}
                className={`px-2.5 py-1 rounded-md text-[10px] font-black uppercase cursor-pointer ${
                  searchCategoryFilter === 'ALL' ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                }`}
              >
                All Results
              </button>
              <button
                type="button"
                onClick={() => setSearchCategoryFilter('SEATS')}
                className={`px-2.5 py-1 rounded-md text-[10px] font-black uppercase cursor-pointer ${
                  searchCategoryFilter === 'SEATS' ? 'bg-indigo-600 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                }`}
              >
                Seats ({deepSearchResults.seats.length})
              </button>
              <button
                type="button"
                onClick={() => setSearchCategoryFilter('MEMBERS')}
                className={`px-2.5 py-1 rounded-md text-[10px] font-black uppercase cursor-pointer ${
                  searchCategoryFilter === 'MEMBERS' ? 'bg-brand-600 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                }`}
              >
                Members ({deepSearchResults.members.length})
              </button>
              <button
                type="button"
                onClick={() => setSearchCategoryFilter('RECEIPTS')}
                className={`px-2.5 py-1 rounded-md text-[10px] font-black uppercase cursor-pointer ${
                  searchCategoryFilter === 'RECEIPTS' ? 'bg-emerald-600 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                }`}
              >
                Receipts ({deepSearchResults.receipts.length})
              </button>
            </div>
          </Card>

          <div ref={deepSearchResultsRef} className="scroll-mt-4" />
          {/* Search Result Columns */}
          {deepSearchQuery ? (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              
              {/* SEATS RESULTS */}
              {(searchCategoryFilter === 'ALL' || searchCategoryFilter === 'SEATS') && (
                <div className="space-y-1.5">
                  <h4 className="text-xs font-black uppercase text-indigo-600 dark:text-indigo-400 flex items-center gap-1">
                    <Armchair className="w-3.5 h-3.5" /> Matching Seats ({deepSearchResults.seats.length})
                  </h4>
                  <div className="space-y-1 max-h-96 overflow-y-auto">
                    {deepSearchResults.seats.map(s => {
                      const occ = users.find(u => u.id === (s.seattemporaryuserid || s.currentUserId));
                      return (
                        <div
                          key={s.id}
                          onClick={() => {
                            setScannedResult({ type: 'SEAT', data: s, rawCode: `S100-SEAT-${s.id}` });
                            setActiveSubTab('SCANNER');
                          }}
                          className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-indigo-500 flex justify-between items-center cursor-pointer transition-colors shadow-2xs"
                        >
                          <div>
                            <p className="text-xs font-black text-slate-950 dark:text-white">Seat {s.seatNumber}</p>
                            <p className="text-[10px] font-bold text-slate-500">Cabin {s?.cabinId || '1'} • {occ ? occ.name : 'Vacant'}</p>
                          </div>
                          <Badge status={s.status} />
                        </div>
                      );
                    })}
                    {deepSearchResults.seats.length === 0 && (
                      <p className="text-xs text-slate-400 py-3 text-center">No seats found.</p>
                    )}
                  </div>
                </div>
              )}

              {/* MEMBERS RESULTS */}
              {(searchCategoryFilter === 'ALL' || searchCategoryFilter === 'MEMBERS') && (
                <div className="space-y-1.5">
                  <h4 className="text-xs font-black uppercase text-brand-600 dark:text-brand-400 flex items-center gap-1">
                    <UserIcon className="w-3.5 h-3.5" /> Matching Members ({deepSearchResults.members.length})
                  </h4>
                  <div className="space-y-1 max-h-96 overflow-y-auto">
                    {deepSearchResults.members.map(u => (
                      <div
                        key={u.id}
                        onClick={() => {
                          setScannedResult({ type: 'MEMBER', data: u, rawCode: `S100-MEMBER-${u.id}` });
                          setActiveSubTab('SCANNER');
                        }}
                        className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-brand-500 flex justify-between items-center cursor-pointer transition-colors shadow-2xs"
                      >
                        <div>
                          <p className="text-xs font-black text-slate-950 dark:text-white">{u.name}</p>
                          <p className="text-[10px] font-bold text-slate-500 font-mono">Ph: {formatPhoneStr(u.phone) || 'N/A'}</p>
                        </div>
                        <Badge status={u.status} />
                      </div>
                    ))}
                    {deepSearchResults.members.length === 0 && (
                      <p className="text-xs text-slate-400 py-3 text-center">No members found.</p>
                    )}
                  </div>
                </div>
              )}

              {/* RECEIPTS RESULTS */}
              {(searchCategoryFilter === 'ALL' || searchCategoryFilter === 'RECEIPTS') && (
                <div className="space-y-1.5">
                  <h4 className="text-xs font-black uppercase text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                    <Receipt className="w-3.5 h-3.5" /> Matching Receipts ({deepSearchResults.receipts.length})
                  </h4>
                  <div className="space-y-1 max-h-96 overflow-y-auto">
                    {deepSearchResults.receipts.map(b => (
                      <div
                        key={b.id}
                        onClick={() => {
                          setScannedResult({ type: 'RECEIPT', data: b, rawCode: `S100-RECEIPT-${b.receiptNo || b.id}` });
                          setActiveSubTab('SCANNER');
                        }}
                        className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-emerald-500 flex justify-between items-center cursor-pointer transition-colors shadow-2xs"
                      >
                        <div>
                          <p className="text-xs font-black text-slate-950 dark:text-white">Receipt #{b.receiptNo}</p>
                          <p className="text-[10px] font-bold text-slate-500">Book: {b.receiptBookName || 'Standard'}</p>
                        </div>
                        <span className="text-xs font-black text-emerald-600 dark:text-emerald-400">₹{b.amount}</span>
                      </div>
                    ))}
                    {deepSearchResults.receipts.length === 0 && (
                      <p className="text-xs text-slate-400 py-3 text-center">No receipts found.</p>
                    )}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="py-12 text-center text-slate-400 text-xs border border-dashed rounded-xl space-y-1">
              <Search className="w-6 h-6 mx-auto text-slate-300 dark:text-slate-600" />
              <p className="font-bold">Type in the search box above to instantly find any Seat, Member, or Receipt.</p>
            </div>
          )}
        </div>
      )}

      {/* =========================================================================================
          TAB 4: SCAN HISTORY & AUDIT TRAIL
          ========================================================================================= */}
      {activeSubTab === 'HISTORY' && (
        <div className="space-y-3">
          <Card theme={theme} className="p-3 sm:p-4 rounded-xl border shadow-xs space-y-3">
            <div className="flex justify-between items-center pb-2 border-b border-slate-200 dark:border-slate-800">
              <div>
                <h3 className="text-xs sm:text-sm font-black text-slate-950 dark:text-white uppercase flex items-center gap-1.5">
                  <History className="w-4 h-4 text-brand-600" />
                  Scan History & Audit Trail (स्कैन इतिहास)
                </h3>
                <p className="text-[10px] font-bold text-slate-500">
                  Recently scanned QR codes and looked-up tokens in this session.
                </p>
              </div>
              {scanHistory.length > 0 && (
                <button
                  type="button"
                  onClick={clearHistory}
                  className="px-2.5 py-1 rounded-lg bg-red-500/10 hover:bg-red-500/20 text-red-600 dark:text-red-400 text-xs font-bold uppercase flex items-center gap-1 cursor-pointer"
                >
                  Clear History
                </button>
              )}
            </div>

            <div className="space-y-1.5 max-h-[500px] overflow-y-auto">
              {scanHistory.map((item) => (
                <div
                  key={item.id}
                  onClick={() => {
                    setScannedResult({ type: item.type, data: item.data, rawCode: item.rawCode });
                    setActiveSubTab('SCANNER');
                  }}
                  className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 hover:border-brand-500 flex items-center justify-between cursor-pointer transition-colors"
                >
                  <div className="flex items-center gap-2.5">
                    <div className={`w-8 h-8 rounded-lg flex items-center justify-center font-black text-xs ${
                      item.type === 'SEAT' ? 'bg-indigo-500/15 text-indigo-600' :
                      item.type === 'MEMBER' ? 'bg-brand-500/15 text-brand-600' :
                      'bg-emerald-500/15 text-emerald-600'
                    }`}>
                      {item.type === 'SEAT' ? <Armchair className="w-4 h-4" /> :
                       item.type === 'MEMBER' ? <UserIcon className="w-4 h-4" /> :
                       <Receipt className="w-4 h-4" />}
                    </div>
                    <div>
                      <p className="text-xs font-black text-slate-950 dark:text-white">{item.title}</p>
                      <p className="text-[10px] font-bold text-slate-500">{item.subtitle}</p>
                    </div>
                  </div>

                  <div className="text-right">
                    <span className="text-[9px] font-bold text-slate-400 font-mono">
                      {new Date(item.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </span>
                    <p className="text-[9px] font-black uppercase text-brand-600 dark:text-brand-400">View Dossier →</p>
                  </div>
                </div>
              ))}

              {scanHistory.length === 0 && (
                <div className="py-12 text-center text-slate-400 text-xs border border-dashed rounded-xl">
                  No scanned items in current session history.
                </div>
              )}
            </div>
          </Card>
        </div>
      )}

      {/* =========================================================================================
          FULL-SCREEN OPTICAL CAMERA SCANNER MODAL
          ========================================================================================= */}
      {isScannerOpen && (
        <div className="fixed inset-0 bg-black/90 backdrop-blur-md z-[200] flex items-center justify-center p-3 sm:p-6 animate-in fade-in duration-200">
          <div className="w-full max-w-md space-y-3">
            
            {/* Modal Header */}
            <div className="flex justify-between items-center text-white pb-1">
              <div className="flex items-center gap-2">
                <Camera className="w-5 h-5 text-brand-500" />
                <h3 className="font-black text-base uppercase tracking-tight">Omni Optical Scanner</h3>
              </div>
              <button
                type="button"
                onClick={stopScanner}
                className="p-1.5 bg-white/10 hover:bg-white/20 rounded-full text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Camera Switcher Dropdown (if multiple cameras detected) */}
            {cameras.length > 1 && (
              <div className="flex items-center gap-2 bg-white/10 p-2 rounded-lg text-white text-xs">
                <ArrowLeftRight className="w-3.5 h-3.5 text-brand-400" />
                <select
                  value={selectedCameraId}
                  onChange={e => handleCameraChange(e.target.value)}
                  className="bg-black/50 text-white rounded px-2 py-1 text-xs outline-none flex-1 border border-white/20"
                >
                  {cameras.map(c => (
                    <option key={c.id} value={c.id} className="bg-slate-900 text-white">
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* Camera Viewfinder Box */}
            <div className="relative aspect-square w-full rounded-2xl overflow-hidden border-2 border-white/20 bg-black flex items-center justify-center shadow-xl">
              <div id={scannerContainerId} className="w-full h-full min-h-[280px]"></div>
              
              {isCameraLoading && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 text-white bg-black/80 backdrop-blur-xs">
                  <Loader2 className="w-8 h-8 animate-spin text-brand-500" />
                  <p className="text-xs font-black uppercase tracking-wider opacity-70">Starting Camera Feed...</p>
                </div>
              )}

              {cameraError && (
                <div className="absolute inset-0 flex flex-col items-center justify-center p-4 text-center text-red-400 bg-black/90">
                  <AlertTriangle className="w-8 h-8 text-red-500 mb-2" />
                  <p className="text-xs font-bold">{cameraError}</p>
                  <button
                    type="button"
                    onClick={() => startScanner()}
                    className="mt-3 px-3 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs font-bold uppercase"
                  >
                    Retry
                  </button>
                </div>
              )}
            </div>

            {/* Viewfinder Instructions */}
            <div className="p-2.5 rounded-xl bg-white/10 border border-white/15 flex items-center gap-2 text-white/70 text-[10.5px]">
              <Info className="w-4 h-4 text-brand-400 flex-shrink-0" />
              <p>Position any Seat QR label, Member Card QR, or Receipt Token in front of the lens.</p>
            </div>
          </div>
        </div>
      )}
      <AlertDialog
        config={dialogConfig}
        onClose={() => setDialogConfig(prev => ({ ...prev, isOpen: false }))}
        theme={theme}
      />
    </div>
  );
};

export default AllInOneDashboard;
