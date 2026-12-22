
import React, { useState, useRef, useMemo } from 'react';
import {
  Scan, Armchair, CheckCircle,
  ShieldCheck, Loader2, Camera, Clock, Phone, X,
  ShieldAlert, RotateCcw, Zap, UserMinus, Info,
  Search, ChevronRight, Activity, UserX, Lock, MessageSquare,
  ZoomIn, Printer, ArrowLeft, LayoutGrid, List
} from 'lucide-react';
import { User, Seat, Booking, Role, SeatHistory } from './types';
import { Card, Badge, AppTheme, AlertDialog, DialogType } from './UI';
import { MockDb } from './services/mockDb';
import { findSeatByIdOrNumber, findMemberByIdOrPhone, getHtml5QrcodeClass, startHtml5Camera } from './src/utils/scannerHelper';
import GoogleSheetSeatAuditModal from './src/components/GoogleSheetSeatAuditModal';
import { openStudentPhotoLightbox } from './src/components/StudentPhotoLightboxModal';
import { convertGoogleDriveUrlToDirect } from './src/utils/studentPhotoHelper';
import { useIncrementalBatchList } from './src/hooks/useIncrementalBatchList';
import { LoadNextBatchBar } from './src/components/LoadNextBatchBar';
import {
  buildFormalPrintDocument,
  printHtmlDocumentDirect,
  escapePrintHtml
} from './src/utils/directPrintHelper';
import {
  formatExpiryOutreachMessage,
  resolveAppPortalLink
} from './src/utils/expiryOutreachHelper';


interface SeatcheckingProps {
  users: User[];
  seats: Seat[];
  bookings: Booking[];
  theme: AppTheme;
  currentUser: User;
  onRefresh: () => Promise<void>;
  seatHistory?: SeatHistory[];
  pmSeatHistory?: any[];
}

const Seatchecking: React.FC<SeatcheckingProps> = ({ 
  users, seats, bookings, theme, currentUser, onRefresh, seatHistory = [], pmSeatHistory = [] 
}) => {
  const [selectedSeat, setSelectedSeat] = useState<Seat | null>(null);
  const [showGoogleSheetAuditModal, setShowGoogleSheetAuditModal] = useState(false);
  const [isScannerOpen, setIsScannerOpen] = useState(false);
  const [isCameraLoading, setIsCameraLoading] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  
  const [dialogConfig, setDialogConfig] = useState<{ 
      isOpen: boolean, type: DialogType, title: string, message: string, onConfirm?: () => void 
  }>({ isOpen: false, type: 'INFO', title: '', message: '' });

  const scannerRef = useRef<any>(null);
  const scannerContainerId = "seat-audit-scanner";
  const isLuxury = theme === 'LUXURY';
  const isRoyal = theme === 'ROYAL';
  const isDark = theme === 'DARK' || theme === 'LUXURY' || theme === 'ROYAL';

  const [auditFilter, setAuditFilter] = useState<'ALL' | 'ACTIVE' | 'VACANT' | 'EXPIRED_7D' | 'GUESTS'>('ALL');
  const [auditSearch, setAuditSearch] = useState('');
  const [cabinFilter, setCabinFilter] = useState('ALL');
  const [viewSection, setViewSection] = useState<'BOTH' | 'GRID' | 'ROSTER'>('BOTH');

  // Today ISO Date
  const todayStr = new Date().toISOString().split('T')[0];

  // Set of user IDs who currently have a VALID ACTIVE booking covering today
  const usersWithActiveBooking = useMemo(() => {
    const set = new Set<string>();
    bookings.forEach(b => {
      if (b.status === 'CANCELLED' || b.status === 'REJECTED') return;
      const rStatus = String(b.recieptstatus || b.receiptstatus || '').toLowerCase();
      if (rStatus === 'cancel' || rStatus === 'cancelled') return;
      const sStr = b.startDate ? b.startDate.split('T')[0] : '';
      const eStr = b.endDate ? b.endDate.split('T')[0] : '';
      if (sStr <= todayStr && eStr >= todayStr) {
        set.add(b.userId);
      }
    });
    return set;
  }, [bookings, todayStr]);

  // ID Resolution Logic
  const permanentOwner = useMemo(() => {
    if (!selectedSeat?.currentUserId) return null;
    return users.find(u => u.id === selectedSeat.currentUserId) || null;
  }, [selectedSeat, users]);

  const guestOccupant = useMemo(() => {
    if (!selectedSeat?.seattemporaryuserid) return null;
    return users.find(u => u.id === selectedSeat.seattemporaryuserid) || null;
  }, [selectedSeat, users]);

  // Pre-indexed O(1) maps for zero-freeze Seat Audit Records
  const seatAuditRecords = useMemo(() => {
    const userMap = new Map<string, User>();
    (users || []).forEach(u => {
      if (u && u.id) userMap.set(u.id, u);
    });

    const seatBookingsMap = new Map<string, Booking[]>();
    (bookings || []).forEach(b => {
      if (!b || b.status === 'CANCELLED' || b.status === 'REJECTED') return;
      const rStatus = String(b.recieptstatus || b.receiptstatus || '').toLowerCase();
      if (rStatus === 'cancel' || rStatus === 'cancelled') return;
      if (b.seatId) {
        const arr = seatBookingsMap.get(b.seatId) || [];
        arr.push(b);
        seatBookingsMap.set(b.seatId, arr);
      }
    });

    const allHist = [...(seatHistory || []), ...(MockDb.getSeatHistory() || [])];
    const seatHistMap = new Map<string, SeatHistory[]>();
    allHist.forEach(h => {
      if (!h) return;
      if (h.seatId) {
        const arr = seatHistMap.get(h.seatId) || [];
        arr.push(h);
        seatHistMap.set(h.seatId, arr);
      }
      if (h.seatNumber && h.seatNumber !== h.seatId) {
        const arr = seatHistMap.get(h.seatNumber) || [];
        arr.push(h);
        seatHistMap.set(h.seatNumber, arr);
      }
    });

    const todayObj = new Date(todayStr);

    return (seats || []).map(s => {
      const isGuest = Boolean(s.seattemporaryuserid);
      const isOwner = Boolean(s.currentUserId);
      const ownerUser = isOwner && s.currentUserId ? (userMap.get(s.currentUserId) || null) : null;
      const guestUser = isGuest && s.seattemporaryuserid ? (userMap.get(s.seattemporaryuserid) || null) : null;

      const isOccupied = isGuest || (isOwner && usersWithActiveBooking.has(s.currentUserId!));
      const isVacant = !isOccupied;

      let isExpiredInLast7Days = false;
      let daysAgoExpired = 0;
      let lastExpiredMember: User | undefined = undefined;
      let lastExpiredBooking: Booking | undefined = undefined;
      let lastExpiredDateStr = '';

      const seatHistoryLogs = [...(seatHistMap.get(s.id) || []), ...(seatHistMap.get(s.seatNumber) || [])]
        .sort((a, b) => new Date(b.timestamp || 0).getTime() - new Date(a.timestamp || 0).getTime());
      const latestHistoryLog = seatHistoryLogs[0];

      if (isVacant) {
        const seatBookings = [...(seatBookingsMap.get(s.id) || []), ...(seatBookingsMap.get(s.seatNumber) || [])];
        let latestExpired: Booking | undefined = undefined;
        let latestExpTime = -1;

        seatBookings.forEach(b => {
          const eStr = b.endDate ? b.endDate.split('T')[0] : '';
          if (eStr && eStr < todayStr) {
            const t = new Date(b.endDate!).getTime();
            if (t > latestExpTime) {
              latestExpTime = t;
              latestExpired = b;
            }
          }
        });

        if (latestExpired && (latestExpired as Booking).endDate) {
          const expBk = latestExpired as Booking;
          lastExpiredDateStr = expBk.endDate.split('T')[0];
          const endDateObj = new Date(lastExpiredDateStr);
          const diffDays = Math.round((endDateObj.getTime() - todayObj.getTime()) / (1000 * 60 * 60 * 24));
          
          const memberHasRenewed = usersWithActiveBooking.has(expBk.userId);
          if (!memberHasRenewed && diffDays <= 0 && diffDays >= -7) {
            isExpiredInLast7Days = true;
            daysAgoExpired = Math.abs(diffDays);
            lastExpiredMember = userMap.get(expBk.userId);
            lastExpiredBooking = expBk;
          }
        }

        if (!isExpiredInLast7Days && latestHistoryLog) {
          const logDateStr = (latestHistoryLog.endDate || latestHistoryLog.timestamp || '').split('T')[0];
          if (logDateStr) {
            const diffDays = Math.round((new Date(logDateStr).getTime() - todayObj.getTime()) / (1000 * 60 * 60 * 24));
            const memberHasRenewed = usersWithActiveBooking.has(latestHistoryLog.userId);
            if (!memberHasRenewed && diffDays <= 0 && diffDays >= -7) {
              isExpiredInLast7Days = true;
              daysAgoExpired = Math.abs(diffDays);
              lastExpiredMember = userMap.get(latestHistoryLog.userId) || {
                id: latestHistoryLog.userId,
                name: latestHistoryLog.userName || 'Member',
                phone: latestHistoryLog.actionBy || '',
                username: latestHistoryLog.userId,
                pin: '1234',
                password: '123',
                role: Role.USER,
                status: 'INACTIVE'
              };
              lastExpiredDateStr = logDateStr;
            }
          }
        }
      }

      return {
        seat: s,
        isOccupied,
        isVacant,
        isGuest,
        isOwner,
        ownerUser,
        guestUser,
        isExpiredInLast7Days,
        daysAgoExpired,
        lastExpiredMember,
        lastExpiredBooking,
        lastExpiredDateStr,
        seatHistoryLogs,
        latestHistoryLog
      };
    });
  }, [seats, users, bookings, todayStr, usersWithActiveBooking, seatHistory]);

  // Filtered Audit Records
  const filteredAuditRecords = useMemo(() => {
    return seatAuditRecords.filter(item => {
      // Cabin filter
      if (cabinFilter !== 'ALL' && item.seat.cabinId !== cabinFilter) return false;

      // Status filter
      if (auditFilter === 'ACTIVE' && !item.isOccupied) return false;
      if (auditFilter === 'VACANT' && !item.isVacant) return false;
      if (auditFilter === 'EXPIRED_7D' && (!item.isVacant || !item.isExpiredInLast7Days)) return false;
      if (auditFilter === 'GUESTS' && !item.isGuest) return false;

      // Search query
      if (auditSearch.trim()) {
        const q = auditSearch.toLowerCase();
        const sNo = String(item.seat.seatNumber ?? '').toLowerCase();
        const oName = String(item.ownerUser?.name ?? '').toLowerCase();
        const oPhone = String(item.ownerUser?.phone ?? '');
        const gName = String(item.guestUser?.name ?? '').toLowerCase();
        const gPhone = String(item.guestUser?.phone ?? '');
        const expName = String(item.lastExpiredMember?.name ?? '').toLowerCase();
        const expPhone = String(item.lastExpiredMember?.phone ?? '');

        return sNo.includes(q) || oName.includes(q) || oPhone.includes(q) || 
               gName.includes(q) || gPhone.includes(q) || expName.includes(q) || expPhone.includes(q);
      }

      return true;
    }).sort((a, b) => {
      if (auditFilter === 'EXPIRED_7D' || auditFilter === 'VACANT') {
        if (a.isExpiredInLast7Days && !b.isExpiredInLast7Days) return -1;
        if (!a.isExpiredInLast7Days && b.isExpiredInLast7Days) return 1;
      }
      return String(a.seat.seatNumber ?? '').localeCompare(String(b.seat.seatNumber ?? ''), undefined, { numeric: true });
    });
  }, [seatAuditRecords, cabinFilter, auditFilter, auditSearch]);

  // Unique Cabins
  const availableCabins = useMemo(() => {
    return Array.from(new Set(seats.map(s => s.cabinId || 'CABIN-A'))).sort();
  }, [seats]);

  // Summary Stats
  const stats = useMemo(() => {
      const total = seats.length;
      const occupied = seatAuditRecords.filter(s => s.isOccupied).length;
      const guests = seatAuditRecords.filter(s => s.isGuest).length;
      const vacant = seatAuditRecords.filter(s => s.isVacant).length;
      const expired7D = seatAuditRecords.filter(s => s.isExpiredInLast7Days).length;
      return { total, active: occupied, guests, vacant, expired7D };
  }, [seats, seatAuditRecords]);

  const stopScanner = async () => {
    if (scannerRef.current) {
      try {
        if (scannerRef.current.isScanning) await scannerRef.current.stop();
        await scannerRef.current.clear();
      } catch (e) {} finally { scannerRef.current = null; }
    }
    setIsScannerOpen(false);
    setIsCameraLoading(false);
  };

  const handleSeatFound = async (scannedText: string) => {
    // 1. Try finding seat directly by Seat ID or Number
    const seat = findSeatByIdOrNumber(scannedText, seats, users);
    if (seat) {
        await stopScanner();
        setSelectedSeat(seat);
        return;
    }

    // 2. Try finding member by ID or Phone
    const member = findMemberByIdOrPhone(scannedText, users, bookings);
    if (member) {
        const memberSeat = seats.find(s => s.currentUserId === member.id || s.seattemporaryuserid === member.id);
        if (memberSeat) {
            await stopScanner();
            setSelectedSeat(memberSeat);
            return;
        } else {
            await stopScanner();
            setDialogConfig({
                isOpen: true,
                type: 'INFO',
                title: 'Member Found - No Seat Assigned',
                message: `Member "${member.name}" (Mobile: ${member.phone || 'N/A'}, ID: ${member.id}) mil gaye hain, par inko koi seat allocated nahi hai.`
            });
            return;
        }
    }

    await stopScanner();
    setDialogConfig({
        isOpen: true,
        type: 'ERROR',
        title: 'Not Found in Registry',
        message: `Scanned code / details ("${scannedText}") se koi Seat, Member ID ya Phone number match nahi hua.`
    });
  };

  const startScanner = async () => {
    setIsScannerOpen(true);
    setIsCameraLoading(true);
    setTimeout(async () => {
      try {
        const Html5QrcodeClass = getHtml5QrcodeClass();
        if (scannerRef.current) {
          try {
            if (scannerRef.current.isScanning) await scannerRef.current.stop();
            await scannerRef.current.clear();
          } catch {}
        }
        const html5QrCode = new Html5QrcodeClass(scannerContainerId);
        scannerRef.current = html5QrCode;

        await startHtml5Camera(html5QrCode, async (decodedText: string) => {
          await handleSeatFound(decodedText);
        });
        setIsCameraLoading(false);
      } catch (err: any) {
        console.error("Seatchecking scanner startup error:", err);
        setIsCameraLoading(false);
      }
    }, 300);
  };

  const handleEvictGuest = () => {
    if (!selectedSeat || !selectedSeat.seattemporaryuserid) return;
    setDialogConfig({
        isOpen: true, type: 'CONFIRM', title: 'Remove Guest Occupant?',
        message: `Remove guest occupant "${selectedSeat.tempUserName}" from Seat #${selectedSeat.seatNumber}? The permanent owner will remain assigned.`,
        onConfirm: async () => {
            setIsProcessing(true);
            try {
                await MockDb.evictTempOccupant(selectedSeat.id);
                await onRefresh();
                setSelectedSeat(seats.find(s => s.id === selectedSeat.id) || null);
            } finally { setIsProcessing(false); }
        }
    });
  };

  const handleForceVacateNode = () => {
    if (!selectedSeat || (!permanentOwner && !guestOccupant)) return;
    setDialogConfig({
        isOpen: true, type: 'CONFIRM', title: 'Vacate Seat Completely?',
        message: `This will clear all active assignments (Owner & Guest) for Seat #${selectedSeat.seatNumber}. Proceed?`,
        onConfirm: async () => {
            setIsProcessing(true);
            try {
                if (permanentOwner) {
                  await MockDb.releaseSeat(permanentOwner.id, currentUser?.id || 'ADMIN', selectedSeat.id, false, true);
                } else if (selectedSeat.seattemporaryuserid) {
                  await MockDb.releaseSeat(selectedSeat.seattemporaryuserid, currentUser?.id || 'ADMIN', selectedSeat.id, false, true);
                }
                
                await onRefresh();
                setSelectedSeat(MockDb.getSeats().find(s => s.id === selectedSeat.id) || null);
                setDialogConfig({ isOpen: true, type: 'SUCCESS', title: 'Seat Vacated', message: `Seat #${selectedSeat.seatNumber} has been vacated and is ready for allocation.` });
            } finally { setIsProcessing(false); }
        }
    });
  };

  const rosterBatch = useIncrementalBatchList(filteredAuditRecords, {
    batchSize: 10,
    searchQuery: auditSearch,
    resetKey: `${auditFilter}|${cabinFilter}`
  });

  const buildExpiredWhatsAppUrl = (
    member: User,
    seatObj: Seat,
    endDateStr: string,
    booking?: Booking
  ) => {
    const cleanPhone = String(member.phone || '').replace(/\D/g, '').slice(-10);
    const cfg = MockDb.getSettings();
    const msg = formatExpiryOutreachMessage({
      templateId: 'EXPIRY_POLITE',
      memberName: member.name || 'Member',
      seatLabel: `Seat #${seatObj.seatNumber}${seatObj.cabinId ? ` (Cabin ${seatObj.cabinId})` : ''}`,
      endDateStr: endDateStr || 'Recent',
      isExpiredToday: endDateStr === todayStr,
      appName: cfg?.app_name || 'Super 100 Smart Library',
      upiId: cfg?.owner_upi_id || 'super100@upi',
      planAmount: Number(booking?.amount || seatObj.price || 0),
      appLink: resolveAppPortalLink(cfg),
      phone: cleanPhone,
      receiptNo: booking?.receiptNo
    });
    return `https://wa.me/91${cleanPhone}?text=${encodeURIComponent(msg)}`;
  };

  const handlePrintAuditReport = () => {
    const cfg = MockDb.getSettings();
    const libName = cfg?.app_name || 'SUPER 100 SMART LIBRARY';
    const nowStr = new Date().toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });

    const filterLabelMap: Record<typeof auditFilter, string> = {
      ALL: 'All Seats',
      ACTIVE: 'Active Occupied Seats',
      VACANT: 'Vacant Seats',
      EXPIRED_7D: 'Recently Expired (Last 7 Days)',
      GUESTS: 'Active Guest Overrides'
    };

    const rowsHtml = filteredAuditRecords.length
      ? filteredAuditRecords
          .map((item, idx) => {
            const isYellow = item.isVacant && item.isExpiredInLast7Days;
            const statusTag = item.isOccupied
              ? item.isGuest
                ? '<span class="tag tag-warn">Guest Active</span>'
                : '<span class="tag tag-ok">Active</span>'
              : isYellow
                ? `<span class="tag tag-bad">Expired ${item.daysAgoExpired}d</span>`
                : '<span class="tag tag-neutral">Vacant</span>';

            const memberName = item.isOccupied
              ? item.guestUser?.name || item.ownerUser?.name || 'Assigned Member'
              : isYellow && item.lastExpiredMember
                ? `${item.lastExpiredMember.name} (Expired)`
                : 'Available';

            const memberPhone = item.isOccupied
              ? item.guestUser?.phone || item.ownerUser?.phone || '—'
              : isYellow && item.lastExpiredMember
                ? item.lastExpiredMember.phone || '—'
                : '—';

            const noteText = item.isGuest && item.ownerUser
              ? `Owner: ${item.ownerUser.name}`
              : isYellow
                ? `Expired on ${item.lastExpiredDateStr || 'Recent'}`
                : item.isOccupied
                  ? 'Verified Occupancy'
                  : 'Ready for Allocation';

            return `
              <tr>
                <td class="c num">${idx + 1}</td>
                <td class="num"><strong>#${escapePrintHtml(item.seat.seatNumber)}</strong></td>
                <td>${escapePrintHtml(item.seat.cabinId ? `Cabin ${item.seat.cabinId}` : 'General')}</td>
                <td class="c">${statusTag}</td>
                <td><strong>${escapePrintHtml(memberName)}</strong></td>
                <td class="num">${escapePrintHtml(memberPhone)}</td>
                <td>${escapePrintHtml(noteText)}</td>
              </tr>
            `;
          })
          .join('')
      : `<tr><td colspan="7" class="c sub" style="padding:14px;">No seats match the current filter.</td></tr>`;

    const bodyHtml = `
      <div class="s100-kpi-grid">
        <div class="s100-kpi">
          <div class="s100-kpi-label">Total Seats</div>
          <div class="s100-kpi-value">${stats.total}</div>
        </div>
        <div class="s100-kpi s100-kpi-ok">
          <div class="s100-kpi-label">Active Occupied</div>
          <div class="s100-kpi-value">${stats.active}</div>
        </div>
        <div class="s100-kpi s100-kpi-warn">
          <div class="s100-kpi-label">Expired (7 Days)</div>
          <div class="s100-kpi-value">${stats.expired7D}</div>
        </div>
        <div class="s100-kpi">
          <div class="s100-kpi-label">Vacant Ready</div>
          <div class="s100-kpi-value">${stats.vacant}</div>
        </div>
        <div class="s100-kpi s100-kpi-bad">
          <div class="s100-kpi-label">Guest Overrides</div>
          <div class="s100-kpi-value">${stats.guests}</div>
        </div>
      </div>

      <table class="s100-table">
        <thead>
          <tr>
            <th class="c" style="width:5%;">#</th>
            <th style="width:9%;">Seat</th>
            <th style="width:12%;">Cabin</th>
            <th class="c" style="width:14%;">Status</th>
            <th style="width:24%;">Occupant / Previous Member</th>
            <th style="width:15%;">Mobile</th>
            <th style="width:21%;">Verification Notes</th>
          </tr>
        </thead>
        <tbody>
          ${rowsHtml}
        </tbody>
      </table>
    `;

    const fullHtml = buildFormalPrintDocument({
      title: `Seat_Check_Audit_Report_${todayStr}`,
      format: 'A4_LANDSCAPE',
      letterhead: {
        libraryName: libName,
        tagline: 'Seat Check & Physical Occupancy Verification Report',
        address: (cfg as any)?.address || '',
        phone: cfg?.owner_contact_phone || '',
        documentTitle: 'SEAT CHECK AUDIT REPORT',
        documentSubtitle: `Filter: ${filterLabelMap[auditFilter]} · Cabin: ${cabinFilter === 'ALL' ? 'All Cabins' : cabinFilter}`,
        metaRight: [`Generated: ${nowStr}`, `Seats Listed: ${filteredAuditRecords.length}`],
        footerLeft: `${libName} · Physical Verification Roster`,
        footerRight: `Audited by ${currentUser?.name || 'Admin'}`,
        showSignature: true
      },
      bodyHtml
    });

    printHtmlDocumentDirect(fullHtml, 'A4_LANDSCAPE');
  };

  const handlePrintSelectedSeatSlip = () => {
    if (!selectedSeat) return;
    const cfg = MockDb.getSettings();
    const libName = cfg?.app_name || 'SUPER 100 SMART LIBRARY';
    const nowStr = new Date().toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
    const matchedRecord = seatAuditRecords.find(
      r => r.seat.id === selectedSeat.id || r.seat.seatNumber === selectedSeat.seatNumber
    );

    const statusLabel = guestOccupant
      ? 'GUEST OVERRIDE ACTIVE'
      : permanentOwner
        ? 'PERMANENT OWNER ACTIVE'
        : matchedRecord?.isExpiredInLast7Days
          ? `EXPIRED (${matchedRecord.daysAgoExpired} DAYS AGO)`
          : 'VACANT & AVAILABLE';

    const bodyHtml = `
      <div class="s100-kpi-grid">
        <div class="s100-kpi">
          <div class="s100-kpi-label">Seat Number</div>
          <div class="s100-kpi-value">#${escapePrintHtml(selectedSeat.seatNumber)}</div>
        </div>
        <div class="s100-kpi">
          <div class="s100-kpi-label">Cabin</div>
          <div class="s100-kpi-value">${escapePrintHtml(selectedSeat.cabinId || 'General')}</div>
        </div>
        <div class="s100-kpi">
          <div class="s100-kpi-label">Base Rate</div>
          <div class="s100-kpi-value">₹${escapePrintHtml(selectedSeat.price || 0)}</div>
        </div>
      </div>

      <table class="s100-table">
        <thead>
          <tr>
            <th colspan="2">Desk Verification Summary</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td style="width:36%;font-weight:700;background:#f8fafc;">Occupancy Status</td>
            <td><strong>${escapePrintHtml(statusLabel)}</strong></td>
          </tr>
          <tr>
            <td style="font-weight:700;background:#f8fafc;">Seat Category</td>
            <td>${escapePrintHtml(selectedSeat.type || 'Standard')}</td>
          </tr>
          ${guestOccupant ? `
          <tr>
            <td style="font-weight:700;background:#fffbeb;">Active Guest</td>
            <td><strong>${escapePrintHtml(guestOccupant.name)}</strong> · ${escapePrintHtml(guestOccupant.phone || 'N/A')}</td>
          </tr>
          <tr>
            <td style="font-weight:700;background:#fffbeb;">Guest Expiry</td>
            <td class="num">${selectedSeat.tempExpiry ? escapePrintHtml(new Date(selectedSeat.tempExpiry).toLocaleString('en-IN')) : 'N/A'}</td>
          </tr>` : ''}
          ${permanentOwner ? `
          <tr>
            <td style="font-weight:700;background:#f0fdf4;">Permanent Owner</td>
            <td><strong>${escapePrintHtml(permanentOwner.name)}</strong> · ${escapePrintHtml(permanentOwner.phone || 'N/A')}</td>
          </tr>
          <tr>
            <td style="font-weight:700;background:#f0fdf4;">Member ID</td>
            <td class="num">${escapePrintHtml(permanentOwner.id)}</td>
          </tr>` : ''}
          ${!permanentOwner && !guestOccupant && matchedRecord?.isExpiredInLast7Days && matchedRecord.lastExpiredMember ? `
          <tr>
            <td style="font-weight:700;background:#fff1f2;">Last Expired Member</td>
            <td><strong>${escapePrintHtml(matchedRecord.lastExpiredMember.name)}</strong> · ${escapePrintHtml(matchedRecord.lastExpiredMember.phone || 'N/A')}</td>
          </tr>
          <tr>
            <td style="font-weight:700;background:#fff1f2;">Expired Date</td>
            <td class="num">${escapePrintHtml(matchedRecord.lastExpiredDateStr || 'Recent')}</td>
          </tr>` : ''}
        </tbody>
      </table>
    `;

    const fullHtml = buildFormalPrintDocument({
      title: `Seat_${selectedSeat.seatNumber}_Verification_Slip`,
      format: 'COMPACT_A5',
      letterhead: {
        libraryName: libName,
        tagline: 'Seat Check Verification Slip',
        address: (cfg as any)?.address || '',
        phone: cfg?.owner_contact_phone || '',
        documentTitle: `SEAT #${selectedSeat.seatNumber} CHECK SLIP`,
        documentSubtitle: `Cabin ${selectedSeat.cabinId || 'General'}`,
        metaRight: [`Checked: ${nowStr}`, `By: ${currentUser?.name || 'Admin'}`],
        footerLeft: `${libName} · Desk Inspection Copy`,
        footerRight: 'Verified Record',
        showSignature: true
      },
      bodyHtml
    });

    printHtmlDocumentDirect(fullHtml, 'COMPACT_A5');
  };

  // 5-theme surface tokens
  const cardSurface = isRoyal
    ? 'bg-[#001845]/90 border-[#D4AF37]/25 text-[#FFF8E7]'
    : isLuxury
      ? 'bg-neutral-950/90 border-amber-500/20 text-amber-50'
      : isDark
        ? 'bg-slate-900 border-slate-800 text-slate-100'
        : 'bg-white border-slate-200 text-slate-900';

  const subPanelSurface = isRoyal
    ? 'bg-[#002159]/70 border-[#D4AF37]/20'
    : isLuxury
      ? 'bg-neutral-900/80 border-amber-500/15'
      : isDark
        ? 'bg-slate-950/60 border-slate-800'
        : 'bg-slate-50 border-slate-200';

  const mutedText = isRoyal
    ? 'text-[#E5D7B3]/75'
    : isLuxury
      ? 'text-neutral-400'
      : isDark
        ? 'text-slate-400'
        : 'text-slate-500';

  const inputSurface = isRoyal
    ? 'bg-[#001233] border-[#D4AF37]/25 text-[#FFF8E7] placeholder:text-[#E5D7B3]/50 focus:border-[#D4AF37]'
    : isLuxury
      ? 'bg-black border-amber-500/25 text-amber-50 placeholder:text-neutral-500 focus:border-amber-400'
      : isDark
        ? 'bg-slate-950 border-slate-700 text-white placeholder:text-slate-500 focus:border-teal-500'
        : 'bg-slate-50 border-slate-200 text-slate-900 placeholder:text-slate-400 focus:border-teal-500';

  const secondaryBtn = isRoyal
    ? 'bg-[#002868] hover:bg-[#003380] text-[#FFF8E7] border-[#D4AF37]/25'
    : isLuxury
      ? 'bg-neutral-900 hover:bg-neutral-800 text-amber-100 border-amber-500/25'
      : isDark
        ? 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700'
        : 'bg-white hover:bg-slate-100 text-slate-700 border-slate-300';

  return (
    <div className="space-y-5 sm:space-y-6 animate-in fade-in duration-300 pb-24">
      <AlertDialog config={dialogConfig} onClose={() => setDialogConfig({...dialogConfig, isOpen: false})} theme={theme} />

      {/* HEADER & ACTION BAR */}
      <div className="space-y-4">
        <div className={`p-4 sm:p-5 rounded-2xl border flex flex-col lg:flex-row lg:items-center justify-between gap-4 ${cardSurface}`}>
          <div className="flex items-center gap-3.5 min-w-0">
            <div className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${
              isRoyal || isLuxury
                ? 'bg-amber-500/15 text-amber-400 border border-amber-500/25'
                : 'bg-teal-500/15 text-teal-600 dark:text-teal-400 border border-teal-500/25'
            }`}>
              <Armchair className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-xl sm:text-2xl font-black tracking-tight truncate">Seat Check &amp; Occupancy</h3>
              <p className={`text-xs font-medium mt-0.5 truncate ${mutedText}`}>
                Live desk verification, QR inspection &amp; 7-day expiry audit
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handlePrintAuditReport}
              className={`min-h-[42px] px-3.5 py-2 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap shrink-0 ${secondaryBtn}`}
            >
              <Printer className="w-4 h-4" />
              <span>Print Report</span>
            </button>

            <button
              type="button"
              onClick={() => setShowGoogleSheetAuditModal(true)}
              className="min-h-[42px] px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap shrink-0"
            >
              <ShieldCheck className="w-4 h-4" />
              <span>Sheet Audit</span>
            </button>

            <button
              type="button"
              onClick={startScanner}
              className={`min-h-[42px] px-4 py-2 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                isRoyal || isLuxury
                  ? 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                  : 'bg-teal-600 hover:bg-teal-500 text-white'
              }`}
            >
              <Scan className="w-4 h-4" />
              <span>Scan QR</span>
            </button>

            {selectedSeat && (
              <button
                type="button"
                onClick={() => setSelectedSeat(null)}
                className={`min-h-[42px] px-3 py-2 rounded-xl border text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap shrink-0 ${secondaryBtn}`}
                title="Back to All Seats"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>All Seats</span>
              </button>
            )}
          </div>
        </div>

        {/* INTERACTIVE KPI FILTER STRIP */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 sm:gap-3">
          {([
            { id: 'ALL', label: 'Total Seats', value: stats.total, accent: 'text-teal-600 dark:text-teal-400', ring: 'border-teal-500' },
            { id: 'ACTIVE', label: 'Active Occupied', value: stats.active, accent: 'text-emerald-600 dark:text-emerald-400', ring: 'border-emerald-500' },
            { id: 'EXPIRED_7D', label: 'Expired (7D)', value: stats.expired7D, accent: 'text-amber-600 dark:text-amber-400', ring: 'border-amber-500' },
            { id: 'VACANT', label: 'Vacant Ready', value: stats.vacant, accent: isDark ? 'text-slate-200' : 'text-slate-700', ring: 'border-slate-500' },
            { id: 'GUESTS', label: 'Guest Sessions', value: stats.guests, accent: 'text-orange-600 dark:text-orange-400', ring: 'border-orange-500' }
          ] as const).map(stat => {
            const isActiveFilter = !selectedSeat && auditFilter === stat.id;
            return (
              <button
                key={stat.id}
                type="button"
                onClick={() => {
                  setSelectedSeat(null);
                  setAuditFilter(stat.id);
                }}
                className={`p-3.5 rounded-2xl border text-left transition-colors cursor-pointer ${cardSurface} ${
                  isActiveFilter ? `ring-2 ring-offset-0 ${stat.ring}` : ''
                }`}
              >
                <p className={`text-[10px] font-bold uppercase tracking-wider truncate ${mutedText}`}>{stat.label}</p>
                <p className={`text-2xl font-black tabular-nums mt-1 ${stat.accent}`}>{stat.value}</p>
              </button>
            );
          })}
        </div>
      </div>

      {!selectedSeat ? (
        <div className="space-y-5">
          {/* SEARCH, CABIN & VIEW CONTROLS */}
          <div className={`p-3.5 sm:p-4 rounded-2xl border space-y-3 ${cardSurface}`}>
            <div className="flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-center">
              <div className="relative flex-1 min-w-0">
                <Search className={`absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 ${mutedText}`} />
                <input
                  type="text"
                  value={auditSearch}
                  onChange={e => setAuditSearch(e.target.value)}
                  placeholder="Search seat #, member name, mobile, or cabin..."
                  className={`w-full min-h-[44px] pl-10 pr-9 py-2 rounded-xl text-xs sm:text-sm font-medium border outline-none transition-colors ${inputSurface}`}
                />
                {auditSearch && (
                  <button
                    type="button"
                    onClick={() => setAuditSearch('')}
                    aria-label="Clear search"
                    className={`absolute right-3 top-1/2 -translate-y-1/2 p-1 cursor-pointer ${mutedText}`}
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <select
                  value={cabinFilter}
                  onChange={e => setCabinFilter(e.target.value)}
                  className={`flex-1 sm:flex-initial min-h-[44px] px-3 py-2 rounded-xl text-xs font-bold border outline-none cursor-pointer ${inputSurface}`}
                >
                  <option value="ALL">All Cabins (सभी केबिन)</option>
                  {availableCabins.map(cab => (
                    <option key={cab} value={cab}>{cab.replace(/^CABIN-/i, 'Cabin ')}</option>
                  ))}
                </select>

                <div className={`inline-flex rounded-xl border p-1 shrink-0 ${subPanelSurface}`}>
                  <button
                    type="button"
                    onClick={() => setViewSection(viewSection === 'GRID' ? 'BOTH' : 'GRID')}
                    className={`min-h-[34px] px-2.5 py-1 rounded-lg text-xs font-bold flex items-center gap-1 cursor-pointer transition-colors ${
                      viewSection === 'GRID'
                        ? 'bg-teal-600 text-white'
                        : `${mutedText} hover:opacity-100`
                    }`}
                    title="Seat Map Only"
                  >
                    <LayoutGrid className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Map</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewSection(viewSection === 'ROSTER' ? 'BOTH' : 'ROSTER')}
                    className={`min-h-[34px] px-2.5 py-1 rounded-lg text-xs font-bold flex items-center gap-1 cursor-pointer transition-colors ${
                      viewSection === 'ROSTER'
                        ? 'bg-teal-600 text-white'
                        : `${mutedText} hover:opacity-100`
                    }`}
                    title="Roster List Only"
                  >
                    <List className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Roster</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Filter Bar */}
            <div className="flex items-center gap-1.5 flex-wrap pt-2.5 border-t border-black/5 dark:border-white/10">
              {([
                { id: 'ALL', label: `All (${seatAuditRecords.length})` },
                { id: 'ACTIVE', label: `Active (${stats.active})` },
                { id: 'VACANT', label: `Vacant (${stats.vacant})` },
                { id: 'EXPIRED_7D', label: `Expired 7D (${stats.expired7D})` },
                { id: 'GUESTS', label: `Guests (${stats.guests})` }
              ] as const).map(f => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setAuditFilter(f.id)}
                  className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer tabular-nums border ${
                    auditFilter === f.id
                      ? (f.id === 'EXPIRED_7D'
                          ? 'bg-amber-500 border-amber-400 text-slate-950'
                          : isRoyal || isLuxury
                            ? 'bg-amber-500 border-amber-400 text-slate-950'
                            : 'bg-slate-900 dark:bg-white border-slate-900 dark:border-white text-white dark:text-slate-950')
                      : secondaryBtn
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {/* SEAT MAP GRID */}
          {viewSection !== 'ROSTER' && (
            <div className={`p-4 sm:p-5 rounded-2xl border space-y-3.5 ${cardSurface}`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h4 className="text-sm font-black tracking-tight flex items-center gap-2">
                    <Armchair className="w-4 h-4 text-teal-500" />
                    <span>Interactive Seat Map</span>
                  </h4>
                  <p className={`text-xs mt-0.5 ${mutedText}`}>
                    Tap any seat to inspect occupant details, print a check slip, or clear links.
                  </p>
                </div>
                <span className={`text-xs font-mono font-bold tabular-nums ${mutedText}`}>
                  {filteredAuditRecords.length} seats shown
                </span>
              </div>

              {filteredAuditRecords.length === 0 ? (
                <div className={`p-8 rounded-xl border border-dashed text-center text-xs font-medium ${subPanelSurface} ${mutedText}`}>
                  No seats match your current search or filter.
                </div>
              ) : (
                <div className="grid grid-cols-3 xs:grid-cols-4 sm:grid-cols-6 md:grid-cols-8 lg:grid-cols-10 gap-2">
                  {filteredAuditRecords.map(item => {
                    const isYellow = item.isVacant && item.isExpiredInLast7Days;
                    const isOccupied = item.isOccupied;
                    const isGuest = item.isGuest;

                    return (
                      <button
                        key={`node-${item.seat.id}`}
                        type="button"
                        onClick={() => setSelectedSeat(item.seat)}
                        className={`p-2.5 rounded-xl border transition-colors flex flex-col items-center justify-center cursor-pointer min-h-[64px] tabular-nums ${
                          isYellow
                            ? 'bg-amber-500/15 hover:bg-amber-500/25 border-amber-500/60 text-amber-800 dark:text-amber-200'
                            : isOccupied
                              ? (isGuest
                                  ? 'bg-orange-500/15 hover:bg-orange-500/25 border-orange-500/50 text-orange-800 dark:text-orange-200'
                                  : 'bg-emerald-500/10 hover:bg-emerald-500/20 border-emerald-500/35 text-emerald-800 dark:text-emerald-200')
                              : `${subPanelSurface} hover:border-teal-500/50`
                        }`}
                      >
                        <span className={`text-[9px] font-bold uppercase ${
                          isYellow
                            ? 'text-amber-700 dark:text-amber-300'
                            : isGuest
                              ? 'text-orange-700 dark:text-orange-300'
                              : isOccupied
                                ? 'text-emerald-700 dark:text-emerald-300'
                                : mutedText
                        }`}>
                          {isYellow ? 'Expired' : isGuest ? 'Guest' : isOccupied ? 'Active' : 'Vacant'}
                        </span>
                        <span className="text-base font-black font-mono mt-0.5 leading-none">
                          {item.seat.seatNumber}
                        </span>
                        <span className={`text-[9px] font-medium mt-0.5 truncate max-w-full ${mutedText}`}>
                          {item.seat.cabinId ? `C-${item.seat.cabinId}` : 'Gen'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* OCCUPANCY & EXPIRY ROSTER (PAGINATED 10 BY 10) */}
          {viewSection !== 'GRID' && (
            <div className={`rounded-2xl border overflow-hidden ${cardSurface}`}>
              <div className={`p-4 border-b flex flex-wrap items-center justify-between gap-2 ${subPanelSurface}`}>
                <div className="flex items-center gap-2">
                  <Activity className="w-4 h-4 text-teal-500" />
                  <h4 className="text-sm font-black tracking-tight">
                    Occupancy &amp; Expiry Roster · विस्तृत ऑडिट सूची
                  </h4>
                </div>
                <span className={`text-xs font-mono tabular-nums ${mutedText}`}>
                  {rosterBatch.shownCount} / {rosterBatch.totalCount} seats
                </span>
              </div>

              {rosterBatch.visibleItems.length === 0 ? (
                <div className={`p-8 text-center text-xs font-medium ${mutedText}`}>
                  No matching seats found.
                </div>
              ) : (
                <>
                  {/* MOBILE CARD ROSTER */}
                  <div className="md:hidden divide-y divide-black/5 dark:divide-white/10">
                    {rosterBatch.visibleItems.map(item => {
                      const isYellow = item.isVacant && item.isExpiredInLast7Days;
                      const isOccupied = item.isOccupied;
                      const statusText = isOccupied
                        ? (item.isGuest ? 'Guest Active' : 'Active Verified')
                        : isYellow
                          ? `Expired ${item.daysAgoExpired}d ago`
                          : 'Vacant Ready';
                      const statusCls = isOccupied
                        ? (item.isGuest ? 'text-orange-600 dark:text-orange-400' : 'text-emerald-600 dark:text-emerald-400')
                        : isYellow
                          ? 'text-amber-600 dark:text-amber-400'
                          : mutedText;

                      const contactMember = isOccupied
                        ? (item.guestUser || item.ownerUser)
                        : isYellow
                          ? item.lastExpiredMember
                          : undefined;

                      return (
                        <div key={`mob-row-${item.seat.id}`} className="p-3.5 space-y-2.5">
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                              <div className="flex items-center gap-2 text-sm font-black font-mono tabular-nums">
                                <span>Seat #{item.seat.seatNumber}</span>
                                <span className={`text-xs font-sans font-medium ${mutedText}`}>
                                  · {item.seat.cabinId ? `Cabin ${item.seat.cabinId}` : 'General'}
                                </span>
                              </div>
                              <p className={`text-xs font-bold mt-0.5 ${statusCls}`}>{statusText}</p>
                            </div>
                            <button
                              type="button"
                              onClick={() => setSelectedSeat(item.seat)}
                              className="min-h-[40px] px-3 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-xs font-bold flex items-center gap-1 cursor-pointer shrink-0"
                            >
                              <span>Inspect</span>
                              <ChevronRight className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          {contactMember ? (
                            <div className="flex items-center justify-between gap-2 pt-1">
                              <div className="min-w-0">
                                <p className="text-sm font-bold truncate">
                                  {isYellow ? `Prev: ${contactMember.name}` : contactMember.name}
                                </p>
                                <p className={`text-xs font-mono tabular-nums ${mutedText}`}>
                                  {contactMember.phone || 'No Phone'}
                                  {isYellow && item.lastExpiredDateStr ? ` · Exp ${item.lastExpiredDateStr}` : ''}
                                </p>
                              </div>
                              {contactMember.phone && (
                                <div className="flex items-center gap-1.5 shrink-0">
                                  <a
                                    href={`tel:${contactMember.phone}`}
                                    className="min-h-[40px] min-w-[40px] rounded-xl bg-blue-600 hover:bg-blue-500 text-white flex items-center justify-center"
                                    title="Call Member"
                                  >
                                    <Phone className="w-4 h-4" />
                                  </a>
                                  {isYellow && item.lastExpiredMember && (
                                    <a
                                      href={buildExpiredWhatsAppUrl(item.lastExpiredMember, item.seat, item.lastExpiredDateStr, item.lastExpiredBooking)}
                                      target="_blank"
                                      rel="noreferrer"
                                      className="min-h-[40px] min-w-[40px] rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white flex items-center justify-center"
                                      title="WhatsApp Expiry Reminder + App Link"
                                    >
                                      <MessageSquare className="w-4 h-4" />
                                    </a>
                                  )}
                                </div>
                              )}
                            </div>
                          ) : (
                            <p className={`text-xs ${mutedText}`}>Available for allocation</p>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {/* DESKTOP TABLE ROSTER */}
                  <div className="hidden md:block overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className={`border-b border-black/5 dark:border-white/10 text-[11px] font-bold uppercase tracking-wider ${subPanelSurface} ${mutedText}`}>
                          <th className="py-3 px-4">Seat</th>
                          <th className="py-3 px-4">Cabin</th>
                          <th className="py-3 px-4">Occupancy Status</th>
                          <th className="py-3 px-4">Member / Expiry Details</th>
                          <th className="py-3 px-4 text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-black/5 dark:divide-white/10">
                        {rosterBatch.visibleItems.map(item => {
                          const isYellow = item.isVacant && item.isExpiredInLast7Days;
                          const isOccupied = item.isOccupied;

                          return (
                            <tr
                              key={`audit-row-${item.seat.id}`}
                              className={`hover:bg-black/[0.02] dark:hover:bg-white/[0.03] transition-colors ${
                                isYellow ? 'bg-amber-500/5' : ''
                              }`}
                            >
                              <td className="py-3 px-4 font-black font-mono text-sm tabular-nums">
                                <div className="flex items-center gap-2">
                                  <Armchair className={`w-4 h-4 ${isYellow ? 'text-amber-500' : isOccupied ? 'text-emerald-500' : mutedText}`} />
                                  <span>#{item.seat.seatNumber}</span>
                                </div>
                              </td>

                              <td className={`py-3 px-4 font-mono text-xs ${mutedText}`}>
                                {item.seat.cabinId ? `Cabin ${item.seat.cabinId}` : 'General'}
                              </td>

                              <td className="py-3 px-4 font-bold text-xs">
                                {isOccupied ? (
                                  item.isGuest ? (
                                    <span className="text-orange-600 dark:text-orange-400">Guest Active</span>
                                  ) : (
                                    <span className="text-emerald-600 dark:text-emerald-400">Active Verified</span>
                                  )
                                ) : isYellow ? (
                                  <span className="text-amber-600 dark:text-amber-400 font-mono tabular-nums">
                                    Expired {item.daysAgoExpired}d ago
                                  </span>
                                ) : (
                                  <span className={mutedText}>Vacant Ready</span>
                                )}
                              </td>

                              <td className="py-3 px-4">
                                {isOccupied ? (
                                  <div>
                                    <p className="font-bold text-sm">
                                      {item.guestUser?.name || item.ownerUser?.name || 'Assigned Member'}
                                    </p>
                                    <p className={`text-xs font-mono tabular-nums ${mutedText}`}>
                                      {item.guestUser?.phone || item.ownerUser?.phone || 'No Phone'}
                                    </p>
                                  </div>
                                ) : isYellow && item.lastExpiredMember ? (
                                  <div className="flex items-center justify-between gap-3">
                                    <div>
                                      <p className="font-bold text-amber-700 dark:text-amber-300">
                                        Prev: {item.lastExpiredMember.name}
                                      </p>
                                      <p className={`text-xs font-mono tabular-nums ${mutedText}`}>
                                        Exp: {item.lastExpiredDateStr} · {item.lastExpiredMember.phone || 'No Phone'}
                                      </p>
                                    </div>
                                    {item.lastExpiredMember.phone && (
                                      <div className="inline-flex items-center gap-1.5 shrink-0">
                                        <a
                                          href={`tel:${item.lastExpiredMember.phone}`}
                                          className="min-h-[34px] px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold inline-flex items-center gap-1"
                                          title="Call Expired Member"
                                        >
                                          <Phone className="w-3.5 h-3.5" />
                                        </a>
                                        <a
                                          href={buildExpiredWhatsAppUrl(item.lastExpiredMember, item.seat, item.lastExpiredDateStr, item.lastExpiredBooking)}
                                          target="_blank"
                                          rel="noreferrer"
                                          className="min-h-[34px] px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold inline-flex items-center gap-1"
                                          title="WhatsApp Expiry Reminder + App Link"
                                        >
                                          <MessageSquare className="w-3.5 h-3.5" />
                                        </a>
                                      </div>
                                    )}
                                  </div>
                                ) : (
                                  <span className={`text-xs ${mutedText}`}>Ready for fresh allocation</span>
                                )}
                              </td>

                              <td className="py-3 px-4 text-right">
                                <button
                                  type="button"
                                  onClick={() => setSelectedSeat(item.seat)}
                                  className="min-h-[36px] px-3 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-500 text-white font-bold text-xs transition-colors cursor-pointer inline-flex items-center gap-1 whitespace-nowrap"
                                >
                                  <span>Inspect</span>
                                  <ChevronRight className="w-3.5 h-3.5" />
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  {/* 10-ITEM PROGRESSIVE BATCH LOADER */}
                  <div className="px-4 pb-4">
                    <LoadNextBatchBar
                      shownCount={rosterBatch.shownCount}
                      totalCount={rosterBatch.totalCount}
                      remainingCount={rosterBatch.remainingCount}
                      nextBatchSize={rosterBatch.nextBatchSize}
                      hasMore={rosterBatch.hasMore}
                      isSearchBypassActive={rosterBatch.isSearchBypassActive}
                      canCollapse={rosterBatch.canCollapse}
                      batchSize={rosterBatch.batchSize}
                      itemLabel="seats"
                      theme={theme}
                      isDark={isDark}
                      onLoadNext={rosterBatch.loadNextBatch}
                      onCollapse={rosterBatch.resetToInitial}
                    />
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-4 max-w-6xl mx-auto">
          {/* Inspector Action Strip */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setSelectedSeat(null)}
              className={`min-h-[40px] px-3.5 py-2 rounded-xl border text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors ${secondaryBtn}`}
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back to Seat Check</span>
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handlePrintSelectedSeatSlip}
                className={`min-h-[40px] px-3.5 py-2 rounded-xl border text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors ${secondaryBtn}`}
              >
                <Printer className="w-4 h-4" />
                <span>Print Check Slip</span>
              </button>
              <button
                type="button"
                onClick={startScanner}
                className="min-h-[40px] px-3.5 py-2 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <Scan className="w-4 h-4" />
                <span>Scan Next</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* LEFT: Seat Summary Column */}
            <div className="lg:col-span-4 space-y-4">
              <div className={`rounded-2xl border p-5 sm:p-6 space-y-5 ${cardSurface} ${
                selectedSeat.seattemporaryuserid ? 'border-amber-500/60' : ''
              }`}>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className={`text-[11px] font-bold uppercase tracking-wider ${
                      selectedSeat.seattemporaryuserid ? 'text-amber-600 dark:text-amber-400' : mutedText
                    }`}>
                      {selectedSeat.seattemporaryuserid ? 'Guest Session Active' : 'Selected Desk'}
                    </p>
                    <h2 className={`text-4xl sm:text-5xl font-black tracking-tight font-mono tabular-nums mt-1 ${
                      selectedSeat.seattemporaryuserid ? 'text-amber-600 dark:text-amber-400' : ''
                    }`}>
                      #{selectedSeat.seatNumber}
                    </h2>
                  </div>
                  <Badge status={selectedSeat.seattemporaryuserid ? 'OVERWRITTEN' : selectedSeat.status} />
                </div>

                <div className={`p-4 rounded-xl border space-y-2.5 text-xs ${subPanelSurface}`}>
                  <div className="flex justify-between items-center">
                    <span className={mutedText}>Cabin / Section</span>
                    <span className="font-mono font-bold">Cabin {selectedSeat.cabinId || 'General'}</span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className={mutedText}>Base Rate</span>
                    <span className="font-mono font-black text-teal-600 dark:text-teal-400 tabular-nums">₹{selectedSeat.price}</span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className={mutedText}>Category</span>
                    <span className="font-bold uppercase">{selectedSeat.type || 'Regular'}</span>
                  </div>
                </div>
              </div>

              {/* Status Callout */}
              <div className={`p-5 rounded-2xl border text-center space-y-2 ${
                selectedSeat.status === 'ACTIVE' && !permanentOwner && !guestOccupant
                  ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                  : selectedSeat.seattemporaryuserid
                    ? 'bg-amber-500/10 border-amber-500/35 text-amber-700 dark:text-amber-300'
                    : 'bg-indigo-500/10 border-indigo-500/30 text-indigo-700 dark:text-indigo-300'
              }`}>
                {selectedSeat.status === 'ACTIVE' && !permanentOwner && !guestOccupant ? (
                  <CheckCircle className="w-8 h-8 mx-auto" />
                ) : (
                  <ShieldAlert className="w-8 h-8 mx-auto" />
                )}
                <h4 className="text-base font-black tracking-tight">
                  {selectedSeat.seattemporaryuserid
                    ? 'Guest Override Active'
                    : permanentOwner
                      ? 'Permanent Member Linked'
                      : 'Seat Vacant & Ready'}
                </h4>
                <p className="text-xs opacity-80">
                  {selectedSeat.seattemporaryuserid
                    ? 'Temporary guest is currently seated on this desk.'
                    : permanentOwner
                      ? 'Verify member identity against the photo card.'
                      : 'Open for immediate allocation or admission.'}
                </p>
              </div>
            </div>

            {/* RIGHT: Occupant / Expiry Verification Column */}
            <div className="lg:col-span-8 space-y-4">
              {(permanentOwner || guestOccupant) ? (
                <div className="space-y-4">
                  {/* 1. ACTIVE GUEST */}
                  {guestOccupant && (
                    <Card theme={theme} className={`rounded-2xl p-5 sm:p-6 border border-amber-500/50 space-y-5 ${cardSurface}`}>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <Badge status="TEMPORARY" />
                          <span className="text-xs font-bold text-amber-600 dark:text-amber-400">
                            Active Guest Session
                          </span>
                        </div>
                        <span className="text-xs font-mono font-bold text-amber-700 dark:text-amber-300">
                          Priority Override
                        </span>
                      </div>

                      <div className="flex flex-col sm:flex-row gap-5 items-center sm:items-start">
                        <button
                          type="button"
                          onClick={() => {
                            openStudentPhotoLightbox({
                              photoUrl: guestOccupant.photoUrl || '',
                              studentName: guestOccupant.name,
                              studentPhone: guestOccupant.phone,
                              seatNumber: selectedSeat.seatNumber,
                              cabinId: selectedSeat.cabinId,
                              status: 'Live Guest Session',
                              user: guestOccupant,
                              seat: selectedSeat
                            });
                          }}
                          className="relative group cursor-pointer shrink-0"
                          title="Click to view full photo"
                        >
                          <div className="w-24 h-30 rounded-xl overflow-hidden bg-amber-500/15 border-2 border-amber-500/60">
                            {guestOccupant.photoUrl ? (
                              <img
                                src={convertGoogleDriveUrlToDirect(guestOccupant.photoUrl)}
                                alt={guestOccupant.name}
                                className="w-full h-full object-cover select-none"
                                referrerPolicy="no-referrer"
                              />
                            ) : (
                              <div className="w-full h-full flex items-center justify-center font-black text-3xl text-amber-500">
                                {String(guestOccupant.name || 'G').charAt(0).toUpperCase()}
                              </div>
                            )}
                          </div>
                          {guestOccupant.photoUrl && (
                            <span className="absolute -bottom-1 -right-1 p-1 bg-amber-600 text-white rounded-lg shadow">
                              <ZoomIn className="w-3 h-3" />
                            </span>
                          )}
                        </button>

                        <div className="flex-1 space-y-4 w-full text-center sm:text-left">
                          <div>
                            <h3 className="text-2xl font-black tracking-tight">{guestOccupant.name}</h3>
                            <p className={`text-xs font-mono mt-0.5 ${mutedText}`}>ID: {guestOccupant.username || guestOccupant.id}</p>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-left">
                            <div className={`p-3 rounded-xl border ${subPanelSurface}`}>
                              <p className={`text-[10px] font-bold uppercase ${mutedText}`}>Session Expiry</p>
                              <p className="text-sm font-bold text-amber-600 dark:text-amber-400 flex items-center gap-1.5 mt-0.5 tabular-nums">
                                <Clock className="w-4 h-4" />
                                {selectedSeat.tempExpiry ? new Date(selectedSeat.tempExpiry).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'N/A'}
                              </p>
                            </div>
                            <div className={`p-3 rounded-xl border ${subPanelSurface}`}>
                              <p className={`text-[10px] font-bold uppercase ${mutedText}`}>Mobile Number</p>
                              <p className="text-sm font-bold font-mono tabular-nums mt-0.5">{guestOccupant.phone || 'N/A'}</p>
                            </div>
                          </div>

                          <div className="flex flex-wrap gap-2">
                            <button
                              type="button"
                              onClick={handleEvictGuest}
                              disabled={isProcessing}
                              className="flex-1 min-h-[44px] px-4 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-bold text-xs flex items-center justify-center gap-2 cursor-pointer transition-colors disabled:opacity-60"
                            >
                              {isProcessing ? <Loader2 className="w-4 h-4 animate-spin" /> : <UserMinus className="w-4 h-4" />}
                              <span>Remove Guest Session</span>
                            </button>
                            {guestOccupant.phone && (
                              <a
                                href={`tel:${guestOccupant.phone}`}
                                className="min-h-[44px] px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold flex items-center justify-center gap-1.5"
                              >
                                <Phone className="w-4 h-4" />
                                <span>Call</span>
                              </a>
                            )}
                          </div>
                        </div>
                      </div>
                    </Card>
                  )}

                  {/* 2. PERMANENT OWNER */}
                  {permanentOwner && (
                    <Card theme={theme} className={`rounded-2xl p-5 sm:p-6 border ${cardSurface} ${guestOccupant ? 'opacity-75' : ''}`}>
                      <div className="flex flex-col sm:flex-row gap-5 items-center sm:items-start">
                        <button
                          type="button"
                          onClick={() => {
                            openStudentPhotoLightbox({
                              photoUrl: permanentOwner.photoUrl || '',
                              studentName: permanentOwner.name,
                              studentPhone: permanentOwner.phone,
                              seatNumber: selectedSeat.seatNumber,
                              cabinId: selectedSeat.cabinId,
                              status: 'Permanent Owner',
                              user: permanentOwner,
                              seat: selectedSeat
                            });
                          }}
                          className="relative group cursor-pointer shrink-0"
                          title="Click to view full photo"
                        >
                          <div className="w-24 h-30 rounded-xl overflow-hidden bg-teal-600/15 border-2 border-teal-500/50">
                            {permanentOwner.photoUrl ? (
                              <img
                                src={convertGoogleDriveUrlToDirect(permanentOwner.photoUrl)}
                                alt={permanentOwner.name}
                                className="w-full h-full object-cover select-none"
                                referrerPolicy="no-referrer"
                              />
                            ) : (
                              <div className="w-full h-full flex items-center justify-center font-black text-3xl text-teal-600 dark:text-teal-400">
                                {String(permanentOwner.name || 'P').charAt(0).toUpperCase()}
                              </div>
                            )}
                          </div>
                          {permanentOwner.photoUrl && (
                            <span className="absolute -bottom-1 -right-1 p-1 bg-teal-600 text-white rounded-lg shadow">
                              <ZoomIn className="w-3 h-3" />
                            </span>
                          )}
                        </button>

                        <div className="flex-1 space-y-3 w-full text-center sm:text-left">
                          <div className="flex flex-wrap items-center justify-center sm:justify-between gap-2">
                            <Badge status="PERMANENT_OWNER" />
                            {guestOccupant && (
                              <span className={`text-xs font-bold flex items-center gap-1 ${mutedText}`}>
                                <Lock className="w-3.5 h-3.5" />
                                Temporarily Overridden
                              </span>
                            )}
                          </div>
                          <div>
                            <h4 className="text-xl sm:text-2xl font-black tracking-tight">{permanentOwner.name}</h4>
                            <p className={`text-xs font-mono tabular-nums mt-0.5 ${mutedText}`}>
                              {permanentOwner.phone || 'No Phone'} · ID: {permanentOwner.id}
                            </p>
                          </div>

                          {!guestOccupant && (
                            <div className="flex flex-wrap gap-2 pt-2">
                              {permanentOwner.phone && (
                                <a
                                  href={`tel:${permanentOwner.phone}`}
                                  className="flex-1 sm:flex-initial min-h-[44px] px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs flex items-center justify-center gap-2 transition-colors"
                                >
                                  <Phone className="w-4 h-4" />
                                  <span>Call Member</span>
                                </a>
                              )}
                              <button
                                type="button"
                                onClick={handleForceVacateNode}
                                disabled={isProcessing}
                                className="flex-1 sm:flex-initial min-h-[44px] px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs flex items-center justify-center gap-2 cursor-pointer transition-colors disabled:opacity-60"
                              >
                                {isProcessing ? <Loader2 className="w-4 h-4 animate-spin" /> : <UserX className="w-4 h-4" />}
                                <span>Vacate Seat</span>
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    </Card>
                  )}

                  {guestOccupant && (
                    <div className="flex justify-end pt-1">
                      <button
                        type="button"
                        onClick={handleForceVacateNode}
                        className="min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-bold text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 flex items-center gap-1.5 cursor-pointer transition-colors"
                      >
                        <ShieldAlert className="w-4 h-4" />
                        <span>Clear Both Owner &amp; Guest Links</span>
                      </button>
                    </div>
                  )}
                </div>
              ) : (() => {
                const expiredRecord = seatAuditRecords.find(
                  r => r.seat.id === selectedSeat.id || r.seat.seatNumber === selectedSeat.seatNumber
                );
                if (expiredRecord?.isExpiredInLast7Days && expiredRecord.lastExpiredMember) {
                  const expMember = expiredRecord.lastExpiredMember;
                  const expBooking = expiredRecord.lastExpiredBooking;
                  return (
                    <Card theme={theme} className={`rounded-2xl p-5 sm:p-6 border border-amber-500/50 space-y-5 ${cardSurface}`}>
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold">
                        <span className="text-amber-600 dark:text-amber-400">
                          Expired {expiredRecord.daysAgoExpired} Days Ago · समाप्त सीट
                        </span>
                        <span className={`font-mono tabular-nums ${mutedText}`}>
                          Exp Date: {expiredRecord.lastExpiredDateStr || 'Recent'}
                        </span>
                      </div>

                      <div className="flex flex-col sm:flex-row gap-5 items-center sm:items-start">
                        <button
                          type="button"
                          onClick={() => {
                            openStudentPhotoLightbox({
                              photoUrl: expMember.photoUrl || '',
                              studentName: expMember.name,
                              studentPhone: expMember.phone,
                              seatNumber: selectedSeat.seatNumber,
                              cabinId: selectedSeat.cabinId,
                              status: 'Expired Member',
                              expiryDate: expiredRecord.lastExpiredDateStr,
                              user: expMember,
                              booking: expBooking || null,
                              seat: selectedSeat
                            });
                          }}
                          className="relative group cursor-pointer shrink-0"
                        >
                          <div className="w-22 h-28 rounded-xl overflow-hidden bg-amber-500/15 border-2 border-amber-500/50 flex items-center justify-center">
                            {expMember.photoUrl ? (
                              <img
                                src={convertGoogleDriveUrlToDirect(expMember.photoUrl)}
                                alt={expMember.name}
                                className="w-full h-full object-cover"
                                referrerPolicy="no-referrer"
                              />
                            ) : (
                              <span className="font-black text-3xl text-amber-600 dark:text-amber-400">
                                {String(expMember.name || 'M').charAt(0).toUpperCase()}
                              </span>
                            )}
                          </div>
                        </button>

                        <div className="flex-1 space-y-3.5 w-full text-center sm:text-left">
                          <div>
                            <span className={`text-[11px] font-bold uppercase tracking-wider block ${mutedText}`}>
                              Previous Member · पूर्व सदस्य
                            </span>
                            <h3 className="text-2xl font-black tracking-tight mt-0.5">{expMember.name}</h3>
                            <p className={`text-xs font-mono font-bold tabular-nums mt-0.5 ${mutedText}`}>
                              {expMember.phone || 'No Phone Recorded'}
                            </p>
                          </div>

                          {expBooking && (
                            <div className={`p-3.5 rounded-xl border text-xs font-mono space-y-1.5 tabular-nums ${subPanelSurface}`}>
                              <div className="flex justify-between">
                                <span className={mutedText}>Last Receipt</span>
                                <span className="font-bold">#{expBooking.receiptNo || 'DOC'}</span>
                              </div>
                              <div className="flex justify-between">
                                <span className={mutedText}>Paid Amount</span>
                                <span className="font-bold text-emerald-600 dark:text-emerald-400">₹{Number(expBooking.amount || 0).toLocaleString('en-IN')}</span>
                              </div>
                            </div>
                          )}

                          {expMember.phone && (
                            <div className="flex flex-wrap gap-2 pt-1">
                              <a
                                href={`tel:${expMember.phone}`}
                                className="flex-1 min-w-[130px] min-h-[44px] py-2.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs flex items-center justify-center gap-1.5 transition-colors"
                              >
                                <Phone className="w-4 h-4" />
                                <span>Call Member</span>
                              </a>
                              <a
                                href={buildExpiredWhatsAppUrl(expMember, selectedSeat, expiredRecord.lastExpiredDateStr, expBooking)}
                                target="_blank"
                                rel="noreferrer"
                                className="flex-1 min-w-[150px] min-h-[44px] py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center justify-center gap-1.5 transition-colors"
                              >
                                <MessageSquare className="w-4 h-4" />
                                <span>WhatsApp + App Link</span>
                              </a>
                            </div>
                          )}
                        </div>
                      </div>
                    </Card>
                  );
                }

                return (
                  <Card theme={theme} className={`rounded-2xl p-8 sm:p-12 border border-dashed border-emerald-500/40 flex flex-col items-center justify-center text-center h-full ${cardSurface}`}>
                    <div className="w-16 h-16 rounded-2xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mb-4">
                      <CheckCircle className="w-8 h-8" />
                    </div>
                    <h4 className="text-xl sm:text-2xl font-black tracking-tight text-emerald-700 dark:text-emerald-400">
                      Seat Vacant &amp; Ready (खाली सीट)
                    </h4>
                    <p className={`text-xs font-medium mt-1.5 max-w-md ${mutedText}`}>
                      Seat #{selectedSeat.seatNumber} has no active occupant or recent expiry lock and is ready for fresh admission.
                    </p>
                  </Card>
                );
              })()}
            </div>
          </div>
        </div>
      )}

      {/* QR SCANNER MODAL */}
      {isScannerOpen && (
        <div className="fixed inset-0 bg-slate-950/90 backdrop-blur-md z-[150] flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="w-full max-w-md space-y-5">
            <div className="flex justify-between items-center text-white">
              <div className="flex items-center gap-3">
                <Camera className="w-6 h-6 text-teal-400" />
                <div>
                  <h2 className="font-black text-lg tracking-tight">Scan Seat or Member QR</h2>
                  <p className="text-xs text-slate-400">Instant desk &amp; ID verification</p>
                </div>
              </div>
              <button
                type="button"
                onClick={stopScanner}
                aria-label="Close scanner"
                className="min-h-[42px] min-w-[42px] p-2 bg-white/10 rounded-xl hover:bg-white/20 flex items-center justify-center cursor-pointer transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="relative aspect-square w-full rounded-3xl overflow-hidden border-2 border-white/15 bg-black flex items-center justify-center shadow-2xl">
              <div id={scannerContainerId} className="w-full h-full"></div>
              {isCameraLoading && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 text-white bg-black/75 backdrop-blur-xs">
                  <Loader2 className="w-10 h-10 animate-spin text-teal-400" />
                  <p className="text-xs font-semibold text-slate-300">Starting camera...</p>
                </div>
              )}
              <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
                <div className="w-56 h-56 border-2 border-teal-400/70 rounded-2xl"></div>
              </div>
            </div>
            <div className="p-4 rounded-2xl bg-white/5 border border-white/10 flex items-start gap-3 text-slate-300">
              <Info className="w-5 h-5 text-teal-400 mt-0.5 shrink-0" />
              <p className="text-xs leading-relaxed">
                Point the camera at any Desk QR sticker or Member ID QR code to inspect live seat allocation.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* GOOGLE SHEET SEAT AUDIT MODAL */}
      <GoogleSheetSeatAuditModal
        isOpen={showGoogleSheetAuditModal}
        onClose={() => setShowGoogleSheetAuditModal(false)}
        currentUser={currentUser}
        onRefreshData={onRefresh}
      />
    </div>
  );
};

export default Seatchecking;
