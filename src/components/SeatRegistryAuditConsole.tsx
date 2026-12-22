import React, { useState, useMemo, useRef, useEffect } from 'react';
import { 
  Activity, Search, Filter, Phone, UserMinus, UserPlus, Eye, Calendar as CalendarIcon, 
  AlertTriangle, CheckCircle, X, ShieldAlert, Zap, 
  Users, UserCheck, Loader2, ArrowRight, Smartphone, Info,
  MessageCircle, Share2, RefreshCw, Trash2, Shield, Lock, Unlock, Hash, CreditCard, Armchair, Key, User as UserIcon,
  ShieldCheck, UserCog, History, Banknote, BookOpen, AlertCircle, Copy, Check,
  Download, FileSpreadsheet, FileText, ArrowUpDown, ChevronDown, ChevronUp, AlertOctagon,
  Printer, LayoutGrid, ListFilter, SlidersHorizontal, Sparkles, ImageIcon
} from 'lucide-react';
import { Seat, Booking, SeatStatus, Role, User, AppSettings, SeatHistory } from '../../types';
import { AppTheme, Button, Badge, formatIST, RegistryLedgerSkeleton } from '../../UI';
import { MockDb } from '../../services/mockDb';
import { generateExpiryHinglishWhatsApp, generateMemberPassHinglishWhatsApp, openWhatsAppMessage } from '../utils/whatsappHelper';
import { safeHtml2Jpg } from '../utils/pdfExportHelper';
import { printHtmlElementDirect } from '../utils/directPrintHelper';
import { getBookingPaidAmount, getBookingTotalFee, getBookingDueAmount } from '../utils/bookingHelper';

export interface SeatRegistryAuditConsoleProps {
  isOpen: boolean;
  onClose: () => void;
  seats: Seat[];
  bookings: Booking[];
  users: User[];
  theme: AppTheme;
  currentUser: User;
  appSettings?: AppSettings | null;
  onRefresh?: () => Promise<void>;
  onOpenAdmission?: (seat: Seat | null) => void;
  onSelectSeat?: (seat: Seat) => void;
}

export const SeatRegistryAuditConsole: React.FC<SeatRegistryAuditConsoleProps> = ({
  isOpen,
  onClose,
  seats,
  bookings,
  users,
  theme,
  currentUser,
  appSettings,
  onRefresh,
  onOpenAdmission,
  onSelectSeat
}) => {
  // Filter States
  const [reportCabin, setReportCabin] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [activeTab, setActiveTab] = useState<'ALL' | 'VACANT' | 'ASSIGNED' | 'RECENT_VACATED' | 'NEVER_OCCUPIED'>('ALL');
  const [displayMode, setDisplayMode] = useState<'TABLE' | 'CARDS'>('TABLE');
  const [pdfLayout, setPdfLayout] = useState<'MOBILE_PORTRAIT' | 'LANDSCAPE_GRID'>('MOBILE_PORTRAIT');
  const [sortField, setSortField] = useState<'seatNumber' | 'name' | 'date' | 'amount'>('seatNumber');
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('asc');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [isFiltersExpanded, setIsFiltersExpanded] = useState<boolean>(false);
  const [isExporting, setIsExporting] = useState<boolean>(false);
  const [exportProgress, setExportProgress] = useState<number | null>(null);
  const [exportStatusText, setExportStatusText] = useState<string>('');
  const [isLoading, setIsLoading] = useState<boolean>(false);

  // Included Stream Checkboxes (for multi-stream filtering)
  const [includeVacant, setIncludeVacant] = useState<boolean>(true);
  const [includeNeverOccupied, setIncludeNeverOccupied] = useState<boolean>(true);
  const [includeRecentVacated, setIncludeRecentVacated] = useState<boolean>(true);
  const [includeAssigned, setIncludeAssigned] = useState<boolean>(true);

  // High-Contrast Theme Color Mappings (Crisp Dark text on Light, Crisp White on Dark)
  const isLuxury = theme === 'LUXURY';
  const isRoyal = theme === 'ROYAL';
  const isDark = theme === 'DARK';
  const isLight = theme === 'LIGHT' || theme === 'STANDARD';

  const colors = useMemo(() => ({
    modalBg: isRoyal ? 'bg-[#001033] text-[#FFF9E6]' :
             isLuxury ? 'bg-[#15151c] text-amber-50' :
             isDark ? 'bg-slate-900 text-white' :
             'bg-white text-slate-900',
    modalBorder: isRoyal ? 'border-[#D4AF37]/40' :
                 isLuxury ? 'border-amber-500/40' :
                 isDark ? 'border-slate-800' :
                 'border-slate-300',
    headerBg: isRoyal ? 'bg-[#001845] border-b border-[#D4AF37]/30' :
              isLuxury ? 'bg-[#1c1c27] border-b border-amber-500/30' :
              isDark ? 'bg-slate-950/80 border-b border-slate-800' :
              'bg-slate-100 border-b border-slate-200',
    heading: isRoyal ? 'text-[#D4AF37]' :
             isLuxury ? 'text-amber-400' :
             isDark ? 'text-white' :
             'text-slate-950',
    subheading: isRoyal ? 'text-[#FFF9E6]' :
                isLuxury ? 'text-amber-100' :
                isDark ? 'text-slate-100' :
                'text-slate-900',
    bodyText: isRoyal ? 'text-[#E5D7B3]' :
              isLuxury ? 'text-amber-100/90' :
              isDark ? 'text-slate-200' :
              'text-slate-800',
    mutedText: isRoyal ? 'text-[#D4AF37]/75' :
               isLuxury ? 'text-amber-300/75' :
               isDark ? 'text-slate-400' :
               'text-slate-600',
    cardBg: isRoyal ? 'bg-[#001845]/90 border-[#D4AF37]/30 text-[#FFF9E6]' :
            isLuxury ? 'bg-[#1e1e28]/90 border-amber-500/30 text-amber-50' :
            isDark ? 'bg-slate-950/70 border-slate-800 text-white' :
            'bg-slate-50 border-slate-200 text-slate-900',
    subCardBg: isRoyal ? 'bg-[#00123a] border-[#D4AF37]/20 text-[#FFF9E6]' :
               isLuxury ? 'bg-[#15151f] border-amber-500/20 text-amber-100' :
               isDark ? 'bg-slate-900/90 border-slate-800 text-slate-100' :
               'bg-white border-slate-200 text-slate-900',
    inputBg: isRoyal ? 'bg-[#001438] border-2 border-[#D4AF37]/40 text-[#FFF9E6] placeholder:text-[#D4AF37]/50 focus:border-[#D4AF37]' :
             isLuxury ? 'bg-[#15151c] border-2 border-amber-500/40 text-amber-50 placeholder:text-amber-400/50 focus:border-amber-400' :
             isDark ? 'bg-slate-950 border-2 border-slate-700 text-white placeholder:text-slate-500 focus:border-cyan-400' :
             'bg-white border-2 border-slate-300 text-slate-950 placeholder:text-slate-400 focus:border-indigo-600',
    tableHeaderBg: isRoyal ? 'bg-[#001c52] text-[#D4AF37] border-b border-[#D4AF37]/30' :
                   isLuxury ? 'bg-[#242432] text-amber-400 border-b border-amber-500/30' :
                   isDark ? 'bg-slate-950 text-slate-200 border-b border-slate-800' :
                   'bg-slate-200 text-slate-900 border-b border-slate-300',
    tableRowHover: isRoyal ? 'hover:bg-[#00246a]/50' :
                   isLuxury ? 'hover:bg-amber-500/10' :
                   isDark ? 'hover:bg-slate-800/60' :
                   'hover:bg-slate-100',
    tableBorder: isRoyal ? 'border-[#D4AF37]/20' :
                 isLuxury ? 'border-amber-500/20' :
                 isDark ? 'border-slate-800' :
                 'border-slate-200'
  }), [isRoyal, isLuxury, isDark, isLight]);

  // Cabins extracted from seats
  const cabins = useMemo(() => {
    const list = Array.from(new Set(seats.map(s => s.cabinId).filter(Boolean))).sort();
    return list;
  }, [seats]);

  // Filtered Seats by Cabin
  const cabinFilteredSeats = useMemo(() => {
    if (reportCabin === 'ALL') return seats;
    return seats.filter(s => s.cabinId === reportCabin);
  }, [seats, reportCabin]);

  // Compute Comprehensive Audit Streams with High-Performance Hash Lookups
  const rawAuditData = useMemo(() => {
    const sortedSeats = [...cabinFilteredSeats].sort((a, b) => {
      const numA = parseInt(a.seatNumber.replace(/\D/g, '')) || 0;
      const numB = parseInt(b.seatNumber.replace(/\D/g, '')) || 0;
      return numA - numB;
    });

    // 1. Build fast O(1) hash maps
    const userMap = new Map<string, User>();
    users.forEach(u => {
      if (u?.id) userMap.set(u.id, u);
    });

    const allHistory = MockDb.getSeatHistory() || [];
    const historyBySeat = new Map<string, SeatHistory[]>();
    allHistory.forEach(h => {
      if (h.seatId) {
        const existing = historyBySeat.get(h.seatId);
        if (existing) existing.push(h);
        else historyBySeat.set(h.seatId, [h]);
      }
    });

    // Sort histories once
    historyBySeat.forEach(list => {
      list.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
    });

    // Index bookings by seatId and seatNumber
    const activeBookingsBySeat = new Map<string, Booking[]>();
    const allBookingsBySeatUser = new Map<string, Booking[]>();
    bookings.forEach(b => {
      const sId = b.seatId;
      if (sId) {
        if (b.status === 'APPROVED' || b.status === 'COMING_SOON') {
          const list = activeBookingsBySeat.get(sId);
          if (list) list.push(b);
          else activeBookingsBySeat.set(sId, [b]);
        }
        const userSeatKey = `${b.userId}_${sId}`;
        const uList = allBookingsBySeatUser.get(userSeatKey);
        if (uList) uList.push(b);
        else allBookingsBySeatUser.set(userSeatKey, [b]);
      }
    });

    const vacantList: Array<{
      seat: Seat;
      lastUser?: User;
      lastBooking?: Booking;
      lastLog?: SeatHistory;
    }> = [];

    const neverOccupiedList: Seat[] = [];

    const recentlyVacatedList: Array<{
      seat: Seat;
      lastUser?: User;
      lastBooking?: Booking;
      lastLog?: SeatHistory;
    }> = [];

    const assignedList: Array<{
      seat: Seat;
      currentUser?: User;
      activeBooking?: Booking;
      occupantType: 'PERMANENT' | 'TEMPORARY';
    }> = [];

    const now = new Date(MockDb.getISTDate());
    const tenDaysAgo = new Date(now.getTime() - 10 * 24 * 60 * 60 * 1000);

    sortedSeats.forEach(s => {
      // Find pre-indexed history logs for this seat
      const logsById = historyBySeat.get(s.id) || [];
      const logsByNum = historyBySeat.get(s.seatNumber) || [];
      const logs = logsById.length > 0 ? logsById : logsByNum;

      const isOccupied = s.status === SeatStatus.BOOKED || 
                         s.status === SeatStatus.TEMPORARY_BOOKED || 
                         !!s.currentUserId || 
                         !!s.seattemporaryuserid;

      if (isOccupied) {
        const occupantId = s.seattemporaryuserid || s.currentUserId;
        const occUser = occupantId ? userMap.get(occupantId) : null;
        
        const activeList = activeBookingsBySeat.get(s.id) || activeBookingsBySeat.get(s.seatNumber) || [];
        const activeB = activeList.find(b => b.userId === occupantId);

        if (occUser) {
          assignedList.push({
            seat: s,
            currentUser: occUser,
            activeBooking: activeB,
            occupantType: s.seattemporaryuserid ? 'TEMPORARY' : 'PERMANENT'
          });
        }
      } else {
        // Vacant seat processing
        const assignLog = logs.find(h => h.action === 'ASSIGNED');
        let lastUser: User | undefined;
        let lastBooking: Booking | undefined;

        if (assignLog) {
          lastUser = userMap.get(assignLog.userId);
          if (!lastUser) {
            lastUser = {
              id: assignLog.userId,
              name: assignLog.userName,
              phone: 'N/A',
              role: Role.USER,
              status: 'INACTIVE',
              joinedDate: assignLog.timestamp?.split('T')[0] || ''
            } as any;
          }

          const userSeatBookings = [
            ...(allBookingsBySeatUser.get(`${lastUser?.id}_${s.id}`) || []),
            ...(allBookingsBySeatUser.get(`${lastUser?.id}_${s.seatNumber}`) || [])
          ];
          if (userSeatBookings.length > 0) {
            lastBooking = userSeatBookings.sort((a, b) => new Date(b.endDate).getTime() - new Date(a.endDate).getTime())[0];
          }
        }

        const lastVacateLog = logs.find(h => h.action === 'VACATED' || h.action === 'EXPIRED');
        const isRecentVacate = lastVacateLog && (new Date(lastVacateLog.timestamp) >= tenDaysAgo);

        if (isRecentVacate && lastVacateLog) {
          const vacateUser = userMap.get(lastVacateLog.userId) || ({
            id: lastVacateLog.userId,
            name: lastVacateLog.userName,
            phone: 'N/A',
            role: Role.USER,
            status: 'INACTIVE'
          } as User);

          const vacateBookings = [
            ...(allBookingsBySeatUser.get(`${vacateUser.id}_${s.id}`) || []),
            ...(allBookingsBySeatUser.get(`${vacateUser.id}_${s.seatNumber}`) || [])
          ];
          const vacateBooking = vacateBookings.length > 0 
            ? vacateBookings.sort((a, b) => new Date(b.endDate).getTime() - new Date(a.endDate).getTime())[0]
            : undefined;

          recentlyVacatedList.push({
            seat: s,
            lastUser: vacateUser,
            lastBooking: vacateBooking,
            lastLog: lastVacateLog
          });
        }

        if (assignLog) {
          vacantList.push({
            seat: s,
            lastUser,
            lastBooking,
            lastLog: assignLog
          });
        } else {
          neverOccupiedList.push(s);
        }
      }
    });

    return {
      vacantList,
      neverOccupiedList,
      recentlyVacatedList,
      assignedList
    };
  }, [cabinFilteredSeats, bookings, users]);

  // Apply Query Filters across all lists
  const filteredData = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    if (!q) return rawAuditData;

    return {
      vacantList: rawAuditData.vacantList.filter(item => 
        item.seat.seatNumber.toLowerCase().includes(q) ||
        (item.seat.cabinId || '').toLowerCase().includes(q) ||
        (item.lastUser?.name || '').toLowerCase().includes(q) ||
        String(item.lastUser?.phone || '').includes(q) ||
        String(item.lastBooking?.receiptNo || '').toLowerCase().includes(q)
      ),
      neverOccupiedList: rawAuditData.neverOccupiedList.filter(s => 
        s.seatNumber.toLowerCase().includes(q) ||
        (s.cabinId || '').toLowerCase().includes(q)
      ),
      recentlyVacatedList: rawAuditData.recentlyVacatedList.filter(item => 
        item.seat.seatNumber.toLowerCase().includes(q) ||
        (item.seat.cabinId || '').toLowerCase().includes(q) ||
        (item.lastUser?.name || '').toLowerCase().includes(q) ||
        String(item.lastUser?.phone || '').includes(q) ||
        String(item.lastBooking?.receiptNo || '').toLowerCase().includes(q)
      ),
      assignedList: rawAuditData.assignedList.filter(item => 
        item.seat.seatNumber.toLowerCase().includes(q) ||
        (item.seat.cabinId || '').toLowerCase().includes(q) ||
        (item.currentUser?.name || '').toLowerCase().includes(q) ||
        String(item.currentUser?.phone || '').includes(q) ||
        String(item.activeBooking?.receiptNo || '').toLowerCase().includes(q)
      )
    };
  }, [rawAuditData, searchQuery]);

  // KPI Metrics Calculation
  const stats = useMemo(() => {
    const totalCapacity = cabinFilteredSeats.length;
    const occupiedCount = rawAuditData.assignedList.length;
    const vacantCount = rawAuditData.vacantList.length + rawAuditData.neverOccupiedList.length;
    const recentlyVacatedCount = rawAuditData.recentlyVacatedList.length;
    const occupancyRate = totalCapacity > 0 ? Math.round((occupiedCount / totalCapacity) * 100) : 0;
    
    // Revenue from currently assigned seats
    const currentRevenue = rawAuditData.assignedList.reduce((acc, curr) => acc + getBookingPaidAmount(curr.activeBooking), 0);

    return {
      totalCapacity,
      occupiedCount,
      vacantCount,
      recentlyVacatedCount,
      occupancyRate,
      currentRevenue
    };
  }, [cabinFilteredSeats, rawAuditData]);

  // Handle Copy action
  const handleCopy = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  // One-Tap WhatsApp Dispatch Handler
  const handleWhatsAppDispatch = (u: User, b?: Booking, seat?: Seat) => {
    if (!u || !u.phone) return;
    const now = new Date(MockDb.getISTDate());
    const isExpired = b?.endDate ? new Date(b.endDate) < now : false;
    
    const seatLabel = seat ? `Cabin ${seat.cabinId} - Seat #${seat.seatNumber}` : (b?.seatId ? `Seat #${b.seatId}` : 'General / Roaming');

    let msg = '';
    if (b && isExpired) {
      msg = generateExpiryHinglishWhatsApp({
        memberName: u.name || 'Member',
        username: u.username || u.phone || 'MEMBER',
        pin: u.pin,
        phone: u.phone,
        appName: appSettings?.app_name || 'Super 100 Library',
        expiryDate: b.endDate,
        seatLabel,
        planName: b.slotName || (b.bookingType === 'TEMPORARY' ? 'Temporary Slot' : 'Standard Plan'),
        amount: b.amount,
        shareLink: appSettings?.Sharelink
      });
    } else {
      msg = generateMemberPassHinglishWhatsApp({
        memberName: u.name || 'Member',
        username: u.username || u.phone || 'MEMBER',
        pin: u.pin,
        phone: u.phone,
        appName: appSettings?.app_name || 'Super 100 Library',
        seatLabel,
        planName: b?.slotName || (b?.bookingType === 'TEMPORARY' ? 'Temporary Slot' : 'Monthly Member'),
        validTill: b?.endDate || new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000).toISOString(),
        shareLink: appSettings?.Sharelink
      });
    }

    openWhatsAppMessage(u.phone, msg);
  };

  // Direct Native Print Dossier (Portrait or Wide Landscape Ledger)
  const handlePrintAuditDossier = () => {
    const format = pdfLayout === 'LANDSCAPE_GRID' ? 'A4_LANDSCAPE' : 'A4';
    printHtmlElementDirect('interactive-seat-audit-report-node', {
      title: `${pdfLayout === 'MOBILE_PORTRAIT' ? 'Seat_Portrait_Dossier' : 'Seat_Audit_Ledger'}_Cabin_${reportCabin}`,
      format,
      landscape: pdfLayout === 'LANDSCAPE_GRID',
      inkSafe: true,
      letterhead: {
        libraryName: appSettings?.app_name || 'SUPER 100 SMART LIBRARY',
        tagline: 'Seat Registry & Occupancy Audit',
        documentTitle: `Seat Registry Audit — ${reportCabin === 'ALL' ? 'All Cabins' : `Cabin ${reportCabin}`}`,
        metaRight: [`Generated: ${formatIST(new Date())} IST`],
        showSignature: true
      }
    });
  };

  // High-Resolution Sci-Fi JPG Snapshot of the Interactive Seat Audit
  const handleExportJPG = async () => {
    const el = document.getElementById('interactive-seat-audit-report-node');
    if (!el) return;
    try {
      setIsExporting(true);
      setExportStatusText('Rendering high-contrast sci-fi JPG snapshot...');
      setExportProgress(45);
      await safeHtml2Jpg(el, {
        filename: `Seat_Registry_Audit_Cabin_${reportCabin}_${new Date().toISOString().split('T')[0]}.jpg`,
        scale: 2.5,
        quality: 0.98,
        backgroundColor: '#0b0f19'
      });
      setExportProgress(100);
      setExportStatusText('JPG snapshot ready!');
    } catch (err) {
      console.error('Audit JPG Export error:', err);
      setExportStatusText('Failed to generate JPG report snapshot.');
    } finally {
      setTimeout(() => {
        setIsExporting(false);
        setExportProgress(null);
        setExportStatusText('');
      }, 400);
    }
  };

  // CSV Excel Spreadsheet Export
  const handleExportCSV = () => {
    const headers = [
      'Record Category Stream',
      'Seat Number',
      'Sector / Cabin',
      'Occupant / Member Name',
      'Phone Number',
      'Security PIN',
      'Allocation Type',
      'Plan Amount (INR)',
      'Payment Gateway',
      'Receipt Reference',
      'Registration Start Date',
      'Validity Expiry Date',
      'Seat Status Flag',
      'Dossier Notes / Details'
    ];

    const rows: string[][] = [];

    // 1. Assigned
    filteredData.assignedList.forEach(item => {
      rows.push([
        '1. ACTIVE OCCUPIED',
        item.seat.seatNumber,
        `Cabin ${item.seat.cabinId || '1'}`,
        item.currentUser?.name || 'N/A',
        item.currentUser?.phone || 'N/A',
        item.currentUser?.pin || 'N/A',
        item.occupantType,
        String(item.activeBooking?.amount || '0'),
        item.activeBooking?.paymentMode || 'CASH',
        item.activeBooking?.receiptNo || 'N/A',
        item.activeBooking?.startDate ? formatIST(item.activeBooking.startDate, { dateOnly: true }) : 'N/A',
        item.activeBooking?.endDate ? formatIST(item.activeBooking.endDate, { dateOnly: true }) : 'N/A',
        'ACTIVE OCCUPIED',
        'Currently active enrolled member occupying seat'
      ]);
    });

    // 2. Vacant
    filteredData.vacantList.forEach(item => {
      rows.push([
        '2. VACANT WITH PAST LOG',
        item.seat.seatNumber,
        `Cabin ${item.seat.cabinId || '1'}`,
        item.lastUser?.name || 'N/A',
        item.lastUser?.phone || 'N/A',
        item.lastUser?.pin || 'N/A',
        item.lastBooking?.bookingType || 'PERMANENT',
        String(item.lastBooking?.amount || '0'),
        item.lastBooking?.paymentMode || 'CASH',
        item.lastBooking?.receiptNo || 'N/A',
        item.lastBooking?.startDate ? formatIST(item.lastBooking.startDate, { dateOnly: true }) : 'N/A',
        item.lastBooking?.endDate ? formatIST(item.lastBooking.endDate, { dateOnly: true }) : 'N/A',
        'AVAILABLE VACANT',
        'Seat is vacant; prior history preserved'
      ]);
    });

    // 3. Recently Vacated
    filteredData.recentlyVacatedList.forEach(item => {
      rows.push([
        '3. RECENTLY VACATED <= 10D',
        item.seat.seatNumber,
        `Cabin ${item.seat.cabinId || '1'}`,
        item.lastUser?.name || 'N/A',
        item.lastUser?.phone || 'N/A',
        item.lastUser?.pin || 'N/A',
        'VACATED',
        String(item.lastBooking?.amount || '0'),
        item.lastBooking?.paymentMode || 'CASH',
        item.lastBooking?.receiptNo || 'N/A',
        item.lastBooking?.startDate ? formatIST(item.lastBooking.startDate, { dateOnly: true }) : 'N/A',
        item.lastBooking?.endDate ? formatIST(item.lastBooking.endDate, { dateOnly: true }) : 'N/A',
        'RECENTLY VACATED',
        `Vacated timestamp: ${item.lastLog?.timestamp || 'Recent'}`
      ]);
    });

    // 4. Never occupied
    filteredData.neverOccupiedList.forEach(s => {
      rows.push([
        '4. FRESH UNASSIGNED',
        s.seatNumber,
        `Cabin ${s.cabinId || '1'}`,
        'Never Occupied',
        'N/A',
        'N/A',
        'FRESH VACANT',
        String(s.price || '0'),
        'N/A',
        'N/A',
        'N/A',
        'N/A',
        'FRESH VACANT',
        'Brand new seat node with no historical logs'
      ]);
    });

    const csvContent = "\uFEFF" + headers.join(",") + "\n" + rows.map(e => e.map(val => `"${String(val || '').replace(/"/g, '""')}"`).join(",")).join("\n");
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute("download", `Seat_Registry_Audit_${reportCabin}_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Browser Print trigger routed cleanly through isolated direct print
  const handlePrint = () => {
    handlePrintAuditDossier();
  };

  if (!isOpen) return null;

  if (isLoading) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/85 backdrop-blur-md animate-in fade-in duration-200 overflow-y-auto">
        <div className={`w-full max-w-7xl p-4 sm:p-6 rounded-3xl border ${colors.modalBg} ${colors.modalBorder} shadow-2xl`}>
          <RegistryLedgerSkeleton theme={theme} />
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/85 backdrop-blur-md animate-in fade-in duration-200 overflow-y-auto">
      <div 
        className={`w-full max-w-7xl rounded-3xl border-t-8 border-t-amber-500 shadow-2xl overflow-hidden flex flex-col transition-all my-auto max-h-[96vh] sm:max-h-[92vh] ${colors.modalBg} ${colors.modalBorder} border`}
      >
        {/* MODAL HEADER */}
        <div className={`p-3.5 sm:p-4.5 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 shrink-0 ${colors.headerBg}`}>
          <div className="flex items-center gap-3">
            <div className={`p-2.5 sm:p-3 rounded-2xl border shadow-inner shrink-0 ${
              isRoyal ? 'bg-[#D4AF37]/20 text-[#D4AF37] border-[#D4AF37]/40' :
              isLuxury ? 'bg-amber-500/20 text-amber-400 border-amber-500/40' :
              isDark ? 'bg-cyan-500/20 text-cyan-400 border-cyan-500/30' :
              'bg-indigo-600 text-white border-indigo-700'
            }`}>
              <Activity className="w-5 h-5 sm:w-6 sm:h-6 animate-pulse" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className={`text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full ${
                  isRoyal ? 'bg-[#D4AF37]/20 text-[#D4AF37]' :
                  isLuxury ? 'bg-amber-500/20 text-amber-400' :
                  isDark ? 'bg-cyan-500/20 text-cyan-300' :
                  'bg-indigo-100 text-indigo-800'
                }`}>
                  Tactical Seat Radar & Compliance
                </span>
                <span className="text-[10px] font-mono font-bold opacity-60">
                  {stats.totalCapacity} Total Monitored Nodes
                </span>
              </div>
              <h3 className={`text-base sm:text-xl font-black uppercase tracking-tight mt-0.5 ${colors.heading}`}>
                Seat Registry Audit & Report Console (सीट ऑडिट कंसोल)
              </h3>
            </div>
          </div>

          {/* TOP RIGHT ACTION BAR */}
          <div className="flex items-center gap-1.5 sm:gap-2 w-full sm:w-auto justify-end flex-wrap">
            {/* Direct Admission Trigger */}
            {onOpenAdmission && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenAdmission(null);
                }}
                className={`px-3 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all flex items-center gap-1.5 cursor-pointer shadow-sm ${
                  isRoyal
                    ? 'bg-gradient-to-r from-[#D4AF37] to-[#B38F26] text-[#001438] hover:brightness-110 border border-[#D4AF37]/40'
                    : isLuxury
                    ? 'bg-gradient-to-r from-amber-500 to-amber-600 text-black hover:brightness-110 border border-amber-400/40'
                    : 'bg-emerald-600 hover:bg-emerald-500 text-white'
                }`}
                title="Direct Admission / नया एडमिशन"
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span className="hidden md:inline">Direct Admission</span>
              </button>
            )}

            {/* Print Orientation Selector Pill */}
            <div className={`flex items-center p-0.5 rounded-xl border shadow-inner ${
              isDark || isRoyal || isLuxury
                ? 'bg-slate-800/80 border-slate-700'
                : 'bg-slate-100 border-slate-300'
            }`}>
              <button
                type="button"
                onClick={() => setPdfLayout('MOBILE_PORTRAIT')}
                className={`px-2.5 py-1.5 rounded-lg text-[11px] font-black uppercase transition-all flex items-center gap-1 cursor-pointer ${
                  pdfLayout === 'MOBILE_PORTRAIT'
                    ? 'bg-amber-500 text-black shadow-sm'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
                title="Portrait Print Layout"
              >
                <span>📱 Portrait</span>
              </button>
              <button
                type="button"
                onClick={() => setPdfLayout('LANDSCAPE_GRID')}
                className={`px-2.5 py-1.5 rounded-lg text-[11px] font-black uppercase transition-all flex items-center gap-1 cursor-pointer ${
                  pdfLayout === 'LANDSCAPE_GRID'
                    ? 'bg-amber-500 text-black shadow-sm'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
                title="Wide Landscape Ledger Print Layout"
              >
                <span>🖥️ Ledger</span>
              </button>
            </div>

            {/* Excel CSV Export */}
            <button
              type="button"
              onClick={handleExportCSV}
              className={`px-3 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all flex items-center gap-1.5 cursor-pointer border shadow-sm ${
                isDark || isRoyal || isLuxury
                  ? 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700'
                  : 'bg-white border-slate-300 text-slate-800 hover:bg-slate-100'
              }`}
              title="Export CSV (Excel Compatible)"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              <span>CSV</span>
            </button>

            {/* High-Res JPG Snapshot Export */}
            <button
              type="button"
              onClick={handleExportJPG}
              disabled={isExporting}
              className="px-3 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all flex items-center gap-1.5 cursor-pointer bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-300 border border-cyan-500/50 shadow-sm font-bold disabled:opacity-50"
              title="Capture High-Resolution Sci-Fi JPG Snapshot of Interactive Audit"
            >
              <ImageIcon className="w-3.5 h-3.5 text-cyan-400" />
              <span>JPG</span>
            </button>

            {/* Direct Print */}
            <button
              type="button"
              onClick={handlePrintAuditDossier}
              className="px-3.5 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all flex items-center gap-1.5 cursor-pointer bg-amber-500 hover:bg-amber-400 text-black shadow-md font-bold"
              title={`Direct Print Dossier (${pdfLayout === 'MOBILE_PORTRAIT' ? 'Portrait' : 'Landscape Ledger'})`}
            >
              <Printer className="w-3.5 h-3.5" />
              <span>{pdfLayout === 'MOBILE_PORTRAIT' ? '📱 Direct Print' : '🖥️ Print Ledger'}</span>
            </button>

            {/* Close Modal Button */}
            <button
              type="button"
              onClick={onClose}
              className={`p-2 rounded-xl transition-all font-black cursor-pointer border ${
                isDark ? 'bg-slate-800 border-slate-700 text-slate-300 hover:text-white hover:bg-slate-700' :
                'bg-slate-100 border-slate-300 text-slate-700 hover:text-black hover:bg-slate-200'
              }`}
              title="Close Console"
            >
              <X className="w-4 h-4 font-black" />
            </button>
          </div>
        </div>

        {/* EXPORT PROGRESS BAR (WHEN GENERATING) */}
        {isExporting && (
          <div className="w-full bg-amber-500/20 p-2 border-b border-amber-500/40 flex items-center justify-between text-xs font-bold px-4 animate-in slide-in-from-top duration-200">
            <div className="flex items-center gap-2 text-amber-600 dark:text-amber-400 font-mono">
              <Loader2 className="w-4 h-4 animate-spin shrink-0" />
              <span>{exportStatusText || 'Preparing audit snapshot...'}</span>
            </div>
            <span className="font-mono font-black text-amber-600 dark:text-amber-400">{exportProgress || 0}%</span>
          </div>
        )}

        {/* MODAL MAIN CONTENT BODY (Scrollable) */}
        <div className="flex-1 overflow-y-auto p-2 sm:p-3 space-y-2.5 sm:space-y-3.5 pad-20-9-compact">
          
          {/* STATS HUD - 4 KEY AUDIT CARDS (Clickable for Instant Filtering!) */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
            {/* Total Monitored Nodes */}
            <button 
              type="button"
              onClick={() => setActiveTab('ALL')}
              className={`p-3 rounded-2xl border text-left transition-all cursor-pointer shadow-sm ${
                activeTab === 'ALL' ? 'ring-2 ring-indigo-500 scale-[1.02]' : ''
              } ${colors.subCardBg}`}
            >
              <div className="flex items-center justify-between">
                <span className={`text-[10px] font-black uppercase tracking-wider ${colors.mutedText}`}>Total Capacity</span>
                <Armchair className="w-4 h-4 text-indigo-500" />
              </div>
              <p className={`text-lg sm:text-xl font-black font-mono mt-1 ${colors.heading}`}>{stats.totalCapacity}</p>
              <p className={`text-[9px] font-bold mt-0.5 ${colors.mutedText}`}>Occ Rate: <b className="text-emerald-600 dark:text-emerald-400 font-black">{stats.occupancyRate}%</b></p>
            </button>

            {/* Vacant Nodes */}
            <button 
              type="button"
              onClick={() => setActiveTab('VACANT')}
              className={`p-3 rounded-2xl border text-left transition-all cursor-pointer shadow-sm ${
                activeTab === 'VACANT' ? 'ring-2 ring-blue-500 scale-[1.02]' : ''
              } ${stats.vacantCount > 0 ? 'bg-blue-500/5 border-blue-500/30' : colors.subCardBg}`}
            >
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-black uppercase tracking-wider text-blue-600 dark:text-blue-400">Vacant (Khali)</span>
                <CheckCircle className="w-4 h-4 text-blue-500" />
              </div>
              <p className="text-lg sm:text-xl font-black font-mono mt-1 text-blue-600 dark:text-blue-400">{stats.vacantCount}</p>
              <p className={`text-[9px] font-bold mt-0.5 ${colors.mutedText}`}>{stats.totalCapacity - stats.occupiedCount} available nodes</p>
            </button>

            {/* Currently Occupied / Active */}
            <button 
              type="button"
              onClick={() => setActiveTab('ASSIGNED')}
              className={`p-3 rounded-2xl border text-left transition-all cursor-pointer shadow-sm ${
                activeTab === 'ASSIGNED' ? 'ring-2 ring-emerald-500 scale-[1.02]' : ''
              } ${stats.occupiedCount > 0 ? 'bg-emerald-500/5 border-emerald-500/30' : colors.subCardBg}`}
            >
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-black uppercase tracking-wider text-emerald-600 dark:text-emerald-400">Occupied (आवंटित)</span>
                <UserCheck className="w-4 h-4 text-emerald-500" />
              </div>
              <p className="text-lg sm:text-xl font-black font-mono mt-1 text-emerald-600 dark:text-emerald-400">{stats.occupiedCount}</p>
              <p className={`text-[9px] font-bold mt-0.5 ${colors.mutedText}`}>Revenue: <b className="text-emerald-600 dark:text-emerald-400 font-mono">₹{stats.currentRevenue.toLocaleString('en-IN')}</b></p>
            </button>

            {/* Recently Vacated (<= 10d) */}
            <button 
              type="button"
              onClick={() => setActiveTab('RECENT_VACATED')}
              className={`p-3 rounded-2xl border text-left transition-all cursor-pointer shadow-sm ${
                activeTab === 'RECENT_VACATED' ? 'ring-2 ring-orange-500 scale-[1.02]' : ''
              } ${stats.recentlyVacatedCount > 0 ? 'bg-orange-500/5 border-orange-500/30' : colors.subCardBg}`}
            >
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-black uppercase tracking-wider text-orange-600 dark:text-orange-400">Vacated &le; 10d</span>
                <History className="w-4 h-4 text-orange-500" />
              </div>
              <p className="text-lg sm:text-xl font-black font-mono mt-1 text-orange-600 dark:text-orange-400">{stats.recentlyVacatedCount}</p>
              <p className={`text-[9px] font-bold mt-0.5 ${colors.mutedText}`}>Recent churn nodes</p>
            </button>
          </div>

          {/* FILTER CONTROLS & STREAM TOGGLE ROW */}
          <div className={`p-3 sm:p-3.5 rounded-2xl border space-y-3 ${colors.cardBg}`}>
            <div className="flex flex-col md:flex-row gap-2.5 items-stretch md:items-center justify-between">
              
              {/* SEARCH INPUT */}
              <div className="relative flex-1 min-w-0">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                <input 
                  type="text" 
                  placeholder="Search by Seat Number, Member Name, Mobile, or Receipt #..." 
                  className={`w-full pl-9 pr-8 py-2 rounded-xl text-xs sm:text-sm font-bold outline-none transition-all ${colors.inputBg}`} 
                  value={searchQuery} 
                  onChange={e => setSearchQuery(e.target.value)} 
                />
                {searchQuery && (
                  <button 
                    type="button" 
                    onClick={() => setSearchQuery('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 dark:hover:text-white"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {/* SECTOR / CABIN SELECTOR & VIEW MODE TOGGLE */}
              <div className="flex items-center gap-2 flex-wrap">
                {/* Sector / Cabin Filter */}
                <div className="relative flex-1 sm:w-44">
                  <select 
                    value={reportCabin}
                    onChange={(e) => setReportCabin(e.target.value)}
                    className={`w-full px-3 py-2 rounded-xl text-xs font-bold outline-none transition-all appearance-none cursor-pointer ${colors.inputBg}`}
                  >
                    <option value="ALL" className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white">All Sectors (पूर्ण संभाग)</option>
                    {cabins.map(cabinId => (
                      <option key={cabinId} value={cabinId} className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white">
                        Sector SEC-{cabinId} (केबिन-{cabinId})
                      </option>
                    ))}
                  </select>
                  <Filter className="absolute right-2.5 top-1/2 -translate-y-1/2 w-3 h-3 text-slate-400 pointer-events-none" />
                </div>

                {/* Display Mode: Table vs Mobile Cards */}
                <div className="flex p-0.5 rounded-xl border bg-slate-100 dark:bg-slate-800 border-slate-300 dark:border-slate-700">
                  <button
                    type="button"
                    onClick={() => setDisplayMode('TABLE')}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-black uppercase tracking-wider transition-all flex items-center gap-1 ${
                      displayMode === 'TABLE'
                        ? 'bg-indigo-600 text-white shadow-sm'
                        : `${colors.mutedText} hover:text-black dark:hover:text-white`
                    }`}
                    title="Table Grid Mode"
                  >
                    <LayoutGrid className="w-3 h-3" />
                    <span className="hidden sm:inline">Table</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setDisplayMode('CARDS')}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-black uppercase tracking-wider transition-all flex items-center gap-1 ${
                      displayMode === 'CARDS'
                        ? 'bg-indigo-600 text-white shadow-sm'
                        : `${colors.mutedText} hover:text-black dark:hover:text-white`
                    }`}
                    title="Card Deck Mode (Mobile Friendly)"
                  >
                    <ListFilter className="w-3 h-3" />
                    <span className="hidden sm:inline">Cards</span>
                  </button>
                </div>

                {/* Collapsible Options Drawer */}
                <button
                  type="button"
                  onClick={() => setIsFiltersExpanded(!isFiltersExpanded)}
                  className={`p-2 rounded-xl border text-xs font-bold flex items-center gap-1 cursor-pointer transition-all ${
                    isFiltersExpanded ? 'bg-amber-500 text-black border-amber-400' : `${colors.subCardBg} border-slate-300 dark:border-slate-700`
                  }`}
                  title="Toggle Advanced Stream Filters"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  <span className="text-[10px] hidden sm:inline">Streams</span>
                </button>
              </div>
            </div>

            {/* TABBED QUICK PRESETS BAR */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar pt-1">
              {[
                { id: 'ALL', label: 'All Streams (सभी)', count: stats.totalCapacity },
                { id: 'VACANT', label: '🟢 Vacant Seats (खाली)', count: stats.vacantCount },
                { id: 'ASSIGNED', label: '🔒 Occupied (आवंटित)', count: stats.occupiedCount },
                { id: 'RECENT_VACATED', label: '🌀 Vacated ≤10d (हाल ही में खाली)', count: stats.recentlyVacatedCount },
                { id: 'NEVER_OCCUPIED', label: '🆕 Fresh Unoccupied (नए)', count: rawAuditData.neverOccupiedList.length }
              ].map(tab => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id as any)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-black uppercase tracking-wider whitespace-nowrap transition-all flex items-center gap-1.5 cursor-pointer shrink-0 ${
                    activeTab === tab.id
                      ? (isRoyal ? 'bg-[#D4AF37] text-[#001033] shadow-sm' :
                         isLuxury ? 'bg-amber-500 text-black shadow-sm' :
                         'bg-indigo-600 text-white shadow-sm')
                      : `${colors.subCardBg} border ${colors.tableBorder} ${colors.bodyText} hover:bg-slate-200 dark:hover:bg-slate-800`
                  }`}
                >
                  <span>{tab.label}</span>
                  <span className={`px-1.5 py-0.2 rounded-full text-[9px] font-mono font-bold ${
                    activeTab === tab.id ? 'bg-black/20 text-current' : 'bg-slate-300 dark:bg-slate-700 text-current'
                  }`}>
                    {tab.count}
                  </span>
                </button>
              ))}
            </div>

            {/* EXPANDABLE MULTI-STREAM CHECKBOXES */}
            {isFiltersExpanded && (
              <div className={`p-3 rounded-xl border grid grid-cols-2 lg:grid-cols-4 gap-2 text-xs font-bold animate-in slide-in-from-top duration-200 ${colors.subCardBg}`}>
                <label className="flex items-center gap-2 cursor-pointer select-none">
                  <input 
                    type="checkbox" 
                    checked={includeVacant} 
                    onChange={e => setIncludeVacant(e.target.checked)} 
                    className="accent-indigo-600 w-4 h-4 rounded"
                  />
                  <span className={colors.bodyText}>Vacant with Past History</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer select-none">
                  <input 
                    type="checkbox" 
                    checked={includeNeverOccupied} 
                    onChange={e => setIncludeNeverOccupied(e.target.checked)} 
                    className="accent-indigo-600 w-4 h-4 rounded"
                  />
                  <span className={colors.bodyText}>Brand New Unoccupied</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer select-none">
                  <input 
                    type="checkbox" 
                    checked={includeRecentVacated} 
                    onChange={e => setIncludeRecentVacated(e.target.checked)} 
                    className="accent-indigo-600 w-4 h-4 rounded"
                  />
                  <span className={colors.bodyText}>Recently Vacated &le;10d</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer select-none">
                  <input 
                    type="checkbox" 
                    checked={includeAssigned} 
                    onChange={e => setIncludeAssigned(e.target.checked)} 
                    className="accent-indigo-600 w-4 h-4 rounded"
                  />
                  <span className={colors.bodyText}>Currently Occupied Nodes</span>
                </label>
              </div>
            )}
          </div>

          {/* MAIN AUDIT PREVIEW SECTION */}
          <div id="interactive-seat-audit-report-node" className="space-y-4 relative p-1 rounded-2xl">
            
            {/* 1. OCCUPIED / ASSIGNED SEATS STREAM */}
            {(activeTab === 'ALL' || activeTab === 'ASSIGNED') && includeAssigned && (
              <div className={`rounded-2xl border overflow-hidden shadow-sm ${colors.cardBg} ${colors.tableBorder}`}>
                <div className={`p-3 sm:p-3.5 border-b flex justify-between items-center ${colors.tableHeaderBg}`}>
                  <div className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse"></span>
                    <h4 className="text-xs sm:text-sm font-black uppercase tracking-wider">
                      🔒 Active Occupied Nodes (सक्रिय रूप से आवंटित सीटें)
                    </h4>
                  </div>
                  <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-800 dark:text-emerald-300 font-mono font-bold text-xs">
                    {filteredData.assignedList.length} Members
                  </span>
                </div>

                {filteredData.assignedList.length === 0 ? (
                  <div className="p-6 text-center text-xs opacity-60 font-bold uppercase tracking-wider">
                    No active occupied seats match the filter criteria.
                  </div>
                ) : displayMode === 'TABLE' ? (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead>
                        <tr className={`border-b ${colors.tableHeaderBg} font-black text-[11px] uppercase`}>
                          <th className="p-2.5">Seat ID</th>
                          <th className="p-2.5">Active Occupant</th>
                          <th className="p-2.5">Contact Phone</th>
                          <th className="p-2.5">Membership Plan</th>
                          <th className="p-2.5">Duration / Expiry</th>
                          <th className="p-2.5">Receipt Ref</th>
                          <th className="p-2.5 text-right">Quick Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                        {filteredData.assignedList.map(item => (
                          <tr key={item.seat.id} className={`transition-colors ${colors.tableRowHover}`}>
                            <td className="p-2.5 font-black text-indigo-600 dark:text-cyan-400 font-mono">
                              Seat #{item.seat.seatNumber}
                              <span className="block text-[10px] font-bold opacity-60">Cabin {item.seat.cabinId || '1'}</span>
                            </td>
                            <td className="p-2.5">
                              <div className="flex items-center gap-2">
                                <div className="w-7 h-7 rounded-full bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 flex items-center justify-center font-black text-xs shrink-0">
                                  {item.currentUser?.name?.slice(0, 1).toUpperCase() || 'M'}
                                </div>
                                <div>
                                  <span className={`font-black block leading-tight ${colors.subheading}`}>{item.currentUser?.name}</span>
                                  <span className="text-[10px] font-mono text-emerald-600 dark:text-emerald-400 font-bold uppercase">
                                    {item.occupantType} Member
                                  </span>
                                </div>
                              </div>
                            </td>
                            <td className="p-2.5">
                              <div className="flex items-center gap-1.5">
                                <span className="font-mono font-black text-slate-800 dark:text-slate-200">{item.currentUser?.phone || 'N/A'}</span>
                                {item.currentUser?.phone && (
                                  <button
                                    type="button"
                                    onClick={() => handleCopy(item.currentUser?.phone || '', `phone-${item.seat.id}`)}
                                    className="p-1 rounded hover:bg-black/10 dark:hover:bg-white/10 text-slate-400"
                                    title="Copy Phone"
                                  >
                                    {copiedId === `phone-${item.seat.id}` ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
                                  </button>
                                )}
                              </div>
                            </td>
                            <td className="p-2.5 font-bold">
                              {item.activeBooking ? (() => {
                                const paidAmt = getBookingPaidAmount(item.activeBooking);
                                const totalFee = getBookingTotalFee(item.activeBooking);
                                const dueAmt = getBookingDueAmount(item.activeBooking);
                                return (
                                  <div>
                                    <span className="font-black text-slate-900 dark:text-white">₹{paidAmt.toLocaleString()}</span>
                                    {totalFee > paidAmt && (
                                      <span className="text-[10px] text-amber-500 font-bold block">
                                        Total: ₹{totalFee} • Due: ₹{dueAmt}
                                      </span>
                                    )}
                                    <span className="text-[10px] opacity-70 block">({item.activeBooking.paymentMode || 'CASH'})</span>
                                  </div>
                                );
                              })() : (
                                <span className="opacity-60">Active Seat</span>
                              )}
                            </td>
                            <td className="p-2.5 font-mono text-[11px]">
                              {item.activeBooking ? (
                                <div>
                                  <span className="font-bold text-slate-800 dark:text-slate-200">
                                    {formatIST(item.activeBooking.startDate, { dateOnly: true })}
                                  </span>
                                  <span className="text-[10px] block opacity-70">
                                    to {formatIST(item.activeBooking.endDate, { dateOnly: true })}
                                  </span>
                                </div>
                              ) : 'N/A'}
                            </td>
                            <td className="p-2.5 font-mono text-xs">
                              {item.activeBooking?.receiptNo ? (
                                <span className="px-2 py-0.5 rounded bg-slate-200 dark:bg-slate-800 text-slate-900 dark:text-slate-200 font-black">
                                  #{item.activeBooking.receiptNo}
                                </span>
                              ) : 'N/A'}
                            </td>
                            <td className="p-2.5 text-right">
                              <div className="flex items-center justify-end gap-1.5">
                                {item.currentUser?.phone && (
                                  <button
                                    type="button"
                                    onClick={() => handleWhatsAppDispatch(item.currentUser!, item.activeBooking, item.seat)}
                                    className="p-1.5 rounded-lg bg-emerald-600/15 text-emerald-600 hover:bg-emerald-600/30 transition-all"
                                    title="Send WhatsApp Pass"
                                  >
                                    <MessageCircle className="w-3.5 h-3.5" />
                                  </button>
                                )}
                                {item.currentUser?.phone && (
                                  <a
                                    href={`tel:${item.currentUser.phone}`}
                                    className="p-1.5 rounded-lg bg-blue-600/15 text-blue-600 hover:bg-blue-600/30 transition-all"
                                    title="Call Member"
                                  >
                                    <Phone className="w-3.5 h-3.5" />
                                  </a>
                                )}
                                {onSelectSeat && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      onClose();
                                      onSelectSeat(item.seat);
                                    }}
                                    className="px-2.5 py-1 rounded-lg bg-indigo-600 text-white font-bold text-[10px] uppercase hover:bg-indigo-500 transition-all"
                                  >
                                    View
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  /* Mobile Card Grid Mode */
                  <div className="p-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                    {filteredData.assignedList.map(item => (
                      <div key={item.seat.id} className={`p-3 rounded-xl border space-y-2 ${colors.subCardBg}`}>
                        <div className="flex justify-between items-start">
                          <div>
                            <span className="text-xs font-black text-indigo-600 dark:text-cyan-400 font-mono">Seat #{item.seat.seatNumber}</span>
                            <span className="text-[10px] font-bold opacity-60 ml-1.5">Cabin {item.seat.cabinId || '1'}</span>
                            <h5 className={`font-black text-sm mt-0.5 ${colors.subheading}`}>{item.currentUser?.name}</h5>
                          </div>
                          <span className="px-2 py-0.5 rounded text-[9px] font-black uppercase bg-emerald-500/20 text-emerald-700 dark:text-emerald-300">
                            {item.occupantType}
                          </span>
                        </div>
                        <div className="text-[11px] space-y-0.5 pt-1 border-t border-slate-200 dark:border-slate-800">
                          <p className="flex justify-between">
                            <span className={colors.mutedText}>Phone:</span>
                            <b className="font-mono">{item.currentUser?.phone || 'N/A'}</b>
                          </p>
                          <p className="flex justify-between">
                            <span className={colors.mutedText}>Plan Fee:</span>
                            <b>
                              {item.activeBooking ? (() => {
                                const paidAmt = getBookingPaidAmount(item.activeBooking);
                                const totalFee = getBookingTotalFee(item.activeBooking);
                                return totalFee > paidAmt 
                                  ? `₹${paidAmt.toLocaleString()}/₹${totalFee.toLocaleString()} (${item.activeBooking?.paymentMode || 'CASH'})`
                                  : `₹${paidAmt.toLocaleString()} (${item.activeBooking?.paymentMode || 'CASH'})`;
                              })() : '₹0'}
                            </b>
                          </p>
                          <p className="flex justify-between">
                            <span className={colors.mutedText}>Valid Till:</span>
                            <b className="font-mono text-emerald-600 dark:text-emerald-400">
                              {item.activeBooking?.endDate ? formatIST(item.activeBooking.endDate, { dateOnly: true }) : 'Active'}
                            </b>
                          </p>
                        </div>
                        <div className="pt-2 flex items-center justify-between gap-1.5 border-t border-slate-200 dark:border-slate-800">
                          <div className="flex items-center gap-1">
                            {item.currentUser?.phone && (
                              <button
                                type="button"
                                onClick={() => handleWhatsAppDispatch(item.currentUser!, item.activeBooking, item.seat)}
                                className="px-2.5 py-1 rounded bg-emerald-600 text-white text-[10px] font-black uppercase flex items-center gap-1"
                              >
                                <MessageCircle className="w-3 h-3" /> WhatsApp
                              </button>
                            )}
                            {item.currentUser?.phone && (
                              <a
                                href={`tel:${item.currentUser.phone}`}
                                className="px-2.5 py-1 rounded bg-blue-600 text-white text-[10px] font-black uppercase flex items-center gap-1"
                              >
                                <Phone className="w-3 h-3" /> Call
                              </a>
                            )}
                          </div>
                          {onSelectSeat && (
                            <button
                              type="button"
                              onClick={() => {
                                onClose();
                                onSelectSeat(item.seat);
                              }}
                              className="px-2.5 py-1 rounded border border-indigo-500/30 text-indigo-600 dark:text-cyan-400 font-black text-[10px] uppercase"
                            >
                              Details
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* 2. VACANT SEATS WITH PAST HISTORY */}
            {(activeTab === 'ALL' || activeTab === 'VACANT') && includeVacant && (
              <div className={`rounded-2xl border overflow-hidden shadow-sm ${colors.cardBg} ${colors.tableBorder}`}>
                <div className={`p-3 sm:p-3.5 border-b flex justify-between items-center ${colors.tableHeaderBg}`}>
                  <div className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-blue-500"></span>
                    <h4 className="text-xs sm:text-sm font-black uppercase tracking-wider">
                      🟢 Vacant Seats with Past Member History (खाली सीटें - पूर्व सदस्य विवरण)
                    </h4>
                  </div>
                  <span className="px-2 py-0.5 rounded-full bg-blue-500/20 text-blue-800 dark:text-blue-300 font-mono font-bold text-xs">
                    {filteredData.vacantList.length} Vacant Nodes
                  </span>
                </div>

                {filteredData.vacantList.length === 0 ? (
                  <div className="p-6 text-center text-xs opacity-60 font-bold uppercase tracking-wider">
                    No vacant seats with prior history found in this sector.
                  </div>
                ) : displayMode === 'TABLE' ? (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead>
                        <tr className={`border-b ${colors.tableHeaderBg} font-black text-[11px] uppercase`}>
                          <th className="p-2.5">Seat Node</th>
                          <th className="p-2.5">Preceding Member</th>
                          <th className="p-2.5">Contact Info</th>
                          <th className="p-2.5">Preceding Plan Fee</th>
                          <th className="p-2.5">Previous Duration</th>
                          <th className="p-2.5 text-right">Quick Allocation</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                        {filteredData.vacantList.map(item => (
                          <tr key={item.seat.id} className={`transition-colors ${colors.tableRowHover}`}>
                            <td className="p-2.5 font-black text-blue-600 dark:text-blue-400 font-mono">
                              Seat #{item.seat.seatNumber}
                              <span className="block text-[10px] font-bold opacity-60">Cabin {item.seat.cabinId || '1'}</span>
                            </td>
                            <td className="p-2.5 font-bold">
                              <span className={`block font-black ${colors.subheading}`}>{item.lastUser?.name || 'Past Member'}</span>
                              <span className="text-[10px] opacity-60">Previous Occupant</span>
                            </td>
                            <td className="p-2.5">
                              <div className="flex items-center gap-1.5">
                                <span className="font-mono font-black text-slate-800 dark:text-slate-200">{item.lastUser?.phone || 'N/A'}</span>
                                {item.lastUser?.phone && (
                                  <button
                                    type="button"
                                    onClick={() => handleCopy(item.lastUser?.phone || '', `vacant-phone-${item.seat.id}`)}
                                    className="p-1 rounded hover:bg-black/10 dark:hover:bg-white/10 text-slate-400"
                                  >
                                    {copiedId === `vacant-phone-${item.seat.id}` ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
                                  </button>
                                )}
                              </div>
                            </td>
                            <td className="p-2.5 font-bold">
                              {item.lastBooking ? `₹${item.lastBooking.amount} (${item.lastBooking.bookingType || 'PERMANENT'})` : 'No Prior Plan'}
                            </td>
                            <td className="p-2.5 font-mono text-[11px]">
                              {item.lastBooking ? (
                                <span>{formatIST(item.lastBooking.startDate, { dateOnly: true })} to {formatIST(item.lastBooking.endDate, { dateOnly: true })}</span>
                              ) : 'N/A'}
                            </td>
                            <td className="p-2.5 text-right">
                              {onOpenAdmission && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    onClose();
                                    onOpenAdmission(item.seat);
                                  }}
                                  className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-black text-[10px] uppercase shadow-sm"
                                >
                                  Assign Seat
                                </button>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className="p-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                    {filteredData.vacantList.map(item => (
                      <div key={item.seat.id} className={`p-3 rounded-xl border space-y-2 ${colors.subCardBg}`}>
                        <div className="flex justify-between items-start">
                          <div>
                            <span className="text-xs font-black text-blue-600 dark:text-blue-400 font-mono">Seat #{item.seat.seatNumber}</span>
                            <span className="text-[10px] font-bold opacity-60 ml-1.5">Cabin {item.seat.cabinId || '1'}</span>
                            <h5 className={`font-black text-sm mt-0.5 ${colors.subheading}`}>Last: {item.lastUser?.name || 'Past Member'}</h5>
                          </div>
                          <span className="px-2 py-0.5 rounded text-[9px] font-black uppercase bg-blue-500/20 text-blue-700 dark:text-blue-300">
                            Vacant
                          </span>
                        </div>
                        <div className="text-[11px] space-y-0.5 pt-1 border-t border-slate-200 dark:border-slate-800">
                          <p className="flex justify-between">
                            <span className={colors.mutedText}>Last Contact:</span>
                            <b className="font-mono">{item.lastUser?.phone || 'N/A'}</b>
                          </p>
                          <p className="flex justify-between">
                            <span className={colors.mutedText}>Last Fee:</span>
                            <b>₹{item.lastBooking?.amount || '0'}</b>
                          </p>
                        </div>
                        <div className="pt-2 flex items-center justify-end gap-1.5 border-t border-slate-200 dark:border-slate-800">
                          {onOpenAdmission && (
                            <button
                              type="button"
                              onClick={() => {
                                onClose();
                                onOpenAdmission(item.seat);
                              }}
                              className="px-3 py-1 rounded bg-emerald-600 text-white font-black text-[10px] uppercase"
                            >
                              Assign Member
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* 3. RECENTLY VACATED (<= 10 DAYS) */}
            {(activeTab === 'ALL' || activeTab === 'RECENT_VACATED') && includeRecentVacated && (
              <div className={`rounded-2xl border overflow-hidden shadow-sm ${colors.cardBg} ${colors.tableBorder}`}>
                <div className={`p-3 sm:p-3.5 border-b flex justify-between items-center ${colors.tableHeaderBg}`}>
                  <div className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-orange-500"></span>
                    <h4 className="text-xs sm:text-sm font-black uppercase tracking-wider">
                      🌀 Recently Vacated &le; 10 Days (10 दिन में खाली की गई सीटें)
                    </h4>
                  </div>
                  <span className="px-2 py-0.5 rounded-full bg-orange-500/20 text-orange-800 dark:text-orange-300 font-mono font-bold text-xs">
                    {filteredData.recentlyVacatedList.length} Vacated
                  </span>
                </div>

                {filteredData.recentlyVacatedList.length === 0 ? (
                  <div className="p-6 text-center text-xs opacity-60 font-bold uppercase tracking-wider">
                    No seats vacated within the last 10 days.
                  </div>
                ) : displayMode === 'TABLE' ? (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead>
                        <tr className={`border-b ${colors.tableHeaderBg} font-black text-[11px] uppercase`}>
                          <th className="p-2.5">Seat Node</th>
                          <th className="p-2.5">Vacated Member</th>
                          <th className="p-2.5">Contact Info</th>
                          <th className="p-2.5">Last Plan Paid</th>
                          <th className="p-2.5">Vacated Timestamp</th>
                          <th className="p-2.5 text-right">Re-Engage</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                        {filteredData.recentlyVacatedList.map(item => (
                          <tr key={item.seat.id} className={`transition-colors ${colors.tableRowHover}`}>
                            <td className="p-2.5 font-black text-orange-600 dark:text-orange-400 font-mono">
                              Seat #{item.seat.seatNumber}
                              <span className="block text-[10px] font-bold opacity-60">Cabin {item.seat.cabinId || '1'}</span>
                            </td>
                            <td className="p-2.5 font-black">
                              {item.lastUser?.name || 'Vacated Member'}
                            </td>
                            <td className="p-2.5 font-mono font-bold text-slate-800 dark:text-slate-200">
                              {item.lastUser?.phone || 'N/A'}
                            </td>
                            <td className="p-2.5 font-bold">
                              ₹{item.lastBooking?.amount || '0'}
                            </td>
                            <td className="p-2.5 font-mono text-[11px]">
                              {item.lastLog?.timestamp ? formatIST(item.lastLog.timestamp, { dateOnly: true }) : 'Recent'}
                            </td>
                            <td className="p-2.5 text-right">
                              <div className="flex items-center justify-end gap-1.5">
                                {item.lastUser?.phone && (
                                  <button
                                    type="button"
                                    onClick={() => handleWhatsAppDispatch(item.lastUser!, item.lastBooking, item.seat)}
                                    className="p-1.5 rounded-lg bg-emerald-600/15 text-emerald-600 hover:bg-emerald-600/30"
                                    title="Send Re-Engagement WhatsApp"
                                  >
                                    <MessageCircle className="w-3.5 h-3.5" />
                                  </button>
                                )}
                                {onOpenAdmission && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      onClose();
                                      onOpenAdmission(item.seat);
                                    }}
                                    className="px-2.5 py-1 rounded bg-indigo-600 text-white font-bold text-[10px] uppercase"
                                  >
                                    Re-Assign
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className="p-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                    {filteredData.recentlyVacatedList.map(item => (
                      <div key={item.seat.id} className={`p-3 rounded-xl border space-y-2 ${colors.subCardBg}`}>
                        <div className="flex justify-between items-start">
                          <div>
                            <span className="text-xs font-black text-orange-600 dark:text-orange-400 font-mono">Seat #{item.seat.seatNumber}</span>
                            <span className="text-[10px] font-bold opacity-60 ml-1.5">Cabin {item.seat.cabinId || '1'}</span>
                            <h5 className={`font-black text-sm mt-0.5 ${colors.subheading}`}>{item.lastUser?.name}</h5>
                          </div>
                          <span className="px-2 py-0.5 rounded text-[9px] font-black uppercase bg-orange-500/20 text-orange-700 dark:text-orange-300">
                            Vacated &le;10d
                          </span>
                        </div>
                        <div className="text-[11px] space-y-0.5 pt-1 border-t border-slate-200 dark:border-slate-800">
                          <p className="flex justify-between">
                            <span className={colors.mutedText}>Mobile:</span>
                            <b className="font-mono">{item.lastUser?.phone || 'N/A'}</b>
                          </p>
                          <p className="flex justify-between">
                            <span className={colors.mutedText}>Date Vacated:</span>
                            <b className="font-mono">{item.lastLog?.timestamp ? formatIST(item.lastLog.timestamp, { dateOnly: true }) : 'Recent'}</b>
                          </p>
                        </div>
                        <div className="pt-2 flex items-center justify-between gap-1.5 border-t border-slate-200 dark:border-slate-800">
                          {item.lastUser?.phone && (
                            <button
                              type="button"
                              onClick={() => handleWhatsAppDispatch(item.lastUser!, item.lastBooking, item.seat)}
                              className="px-2.5 py-1 rounded bg-emerald-600 text-white text-[10px] font-black uppercase flex items-center gap-1"
                            >
                              <MessageCircle className="w-3 h-3" /> Re-Engage
                            </button>
                          )}
                          {onOpenAdmission && (
                            <button
                              type="button"
                              onClick={() => {
                                onClose();
                                onOpenAdmission(item.seat);
                              }}
                              className="px-2.5 py-1 rounded bg-indigo-600 text-white text-[10px] font-black uppercase"
                            >
                              Assign
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* 4. BRAND NEW UNOCCUPIED SEATS */}
            {(activeTab === 'ALL' || activeTab === 'NEVER_OCCUPIED') && includeNeverOccupied && filteredData.neverOccupiedList.length > 0 && (
              <div className={`rounded-2xl border overflow-hidden shadow-sm ${colors.cardBg} ${colors.tableBorder}`}>
                <div className={`p-3 sm:p-3.5 border-b flex justify-between items-center ${colors.tableHeaderBg}`}>
                  <div className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-cyan-500"></span>
                    <h4 className="text-xs sm:text-sm font-black uppercase tracking-wider">
                      🆕 Fresh Unassigned Nodes (नए खाली नोड्स - कभी कोई सदस्य नहीं)
                    </h4>
                  </div>
                  <span className="px-2 py-0.5 rounded-full bg-cyan-500/20 text-cyan-800 dark:text-cyan-300 font-mono font-bold text-xs">
                    {filteredData.neverOccupiedList.length} Fresh Nodes
                  </span>
                </div>

                <div className="p-3">
                  <div className="flex flex-wrap gap-2">
                    {filteredData.neverOccupiedList.map(s => (
                      <div 
                        key={s.id} 
                        className={`p-2 rounded-xl border flex items-center justify-between gap-3 ${colors.subCardBg}`}
                      >
                        <div>
                          <span className="text-xs font-black font-mono text-cyan-600 dark:text-cyan-400">Seat #{s.seatNumber}</span>
                          <span className="text-[10px] font-bold opacity-60 ml-1">Cab {s.cabinId || '1'}</span>
                        </div>
                        {onOpenAdmission && (
                          <button
                            type="button"
                            onClick={() => {
                              onClose();
                              onOpenAdmission(s);
                            }}
                            className="px-2 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white font-black text-[9px] uppercase"
                          >
                            Assign
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

          </div>
        </div>

        {/* MODAL FOOTER */}
        <div className={`p-3 sm:p-4 border-t flex flex-row justify-between items-center gap-2 shrink-0 ${colors.headerBg}`}>
          <button
            type="button"
            onClick={onClose}
            className={`px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider cursor-pointer border ${
              isDark ? 'bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700' :
              'bg-slate-200 border-slate-300 text-slate-800 hover:bg-slate-300'
            }`}
          >
            Dismiss Console
          </button>

          <div className="flex items-center gap-2 flex-wrap justify-end">
            {/* Layout selector in footer */}
            <div className={`hidden md:flex items-center p-0.5 rounded-xl border shadow-inner ${
              isDark || isRoyal || isLuxury ? 'bg-slate-800 border-slate-700' : 'bg-slate-100 border-slate-300'
            }`}>
              <button
                type="button"
                onClick={() => setPdfLayout('MOBILE_PORTRAIT')}
                className={`px-2.5 py-1.5 rounded-lg text-[11px] font-black uppercase transition-all flex items-center gap-1 cursor-pointer ${
                  pdfLayout === 'MOBILE_PORTRAIT' ? 'bg-amber-500 text-black shadow-sm' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <span>📱 Mobile View</span>
              </button>
              <button
                type="button"
                onClick={() => setPdfLayout('LANDSCAPE_GRID')}
                className={`px-2.5 py-1.5 rounded-lg text-[11px] font-black uppercase transition-all flex items-center gap-1 cursor-pointer ${
                  pdfLayout === 'LANDSCAPE_GRID' ? 'bg-amber-500 text-black shadow-sm' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <span>🖥️ Wide Ledger</span>
              </button>
            </div>

            <button
              type="button"
              onClick={handleExportCSV}
              className={`px-3 sm:px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider flex items-center gap-1.5 border shadow-sm ${
                isDark ? 'bg-slate-800 border-slate-700 text-slate-200' : 'bg-white border-slate-300 text-slate-800'
              }`}
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              <span>Export CSV</span>
            </button>

            {/* High-Res Sci-Fi JPG Snapshot */}
            <button
              type="button"
              onClick={handleExportJPG}
              disabled={isExporting}
              className="px-3.5 sm:px-4 py-2.5 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-300 border border-cyan-500/50 font-black uppercase text-xs tracking-wider shadow-md flex items-center gap-2 cursor-pointer font-bold disabled:opacity-50"
              title="Capture High-Resolution Sci-Fi JPG Snapshot"
            >
              <ImageIcon className="w-4 h-4 text-cyan-400" />
              <span>🖼️ JPG Snapshot</span>
            </button>

            <button
              type="button"
              onClick={handlePrintAuditDossier}
              className="px-4 sm:px-6 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-black font-black uppercase text-xs tracking-wider shadow-lg flex items-center gap-2 cursor-pointer font-bold"
            >
              <Printer className="w-4 h-4" />
              <span>{pdfLayout === 'MOBILE_PORTRAIT' ? '📱 Direct Print Portrait' : '🖥️ Direct Print Ledger'}</span>
            </button>
          </div>
        </div>

      </div>
    </div>
  );
};
