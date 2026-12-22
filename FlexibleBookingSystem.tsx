import React, { useState, useMemo, useEffect } from 'react';
import { safeHtml2Canvas } from './src/utils/pdfExportHelper';
import OfflineQrImg from './src/components/OfflineQrImg';
import { 
  Calendar, CheckCircle2, Clock, XCircle, Search, 
  Filter, Download, Printer, Share2, Plus, 
  CreditCard, Banknote, History, LayoutGrid, 
  User as UserIcon, Armchair, ChevronRight, 
  TrendingUp, Activity, ShieldCheck, Zap,
  AlertCircle, Check, Trash2, Send, Loader2, QrCode, Eye, X,
  Copy, Sparkles, AlertTriangle, ArrowRight, Phone, Tag,
  Compass, UserCheck, Coffee, Users, Layers, BadgePercent,
  CheckCheck, BookOpen, MapPin, Edit3
} from 'lucide-react';
import { 
  FlexibleBooking, User, Seat, Role, Booking,
  PaymentMode, ReceiptBook, AppSettings, AdminConfig 
} from './types';
import { Card, Button, Badge, AppTheme } from './UI';
import { MockDb } from './services/mockDb';
import { sortSeatsSequence } from './MembershipActivationHub';
import { useBackHandler } from './src/utils/navigationManager';
import { printHtmlElementDirect } from './src/utils/directPrintHelper';

interface FlexibleBookingSystemProps {
  theme: AppTheme;
  currentUser: User;
  users: User[];
  seats: Seat[];
  bookings: Booking[];
  flexibleBookings: FlexibleBooking[];
  receiptBooks: ReceiptBook[];
  appSettings: AppSettings | null;
  onRefresh: () => void;
  adminConfigs?: AdminConfig[];
}

const STUDY_ZONES = [
  { id: 'GENERAL_HALL', name: 'General Reading Hall (सामान्य अध्ययन कक्ष)', icon: '📖', desc: 'Spacious open flex desks with high-speed WiFi' },
  { id: 'SILENT_ZONE', name: 'Silent Flex Zone (शांत अध्ययन क्षेत्र)', icon: '🤫', desc: 'Strict pin-drop silence area with charging points' },
  { id: 'AC_OPEN_BAY', name: 'AC Open Bay (वातानुकूलित ओपन हॉल)', icon: '❄️', desc: 'Air-conditioned shared comfort zone' },
  { id: 'DISCUSSION_BAY', name: 'Discussion & Tech Bay (चर्चा एवं ग्रुप जोन)', icon: '💬', desc: 'Permitted soft discussions and laptop work' }
];

const SHIFT_OPTIONS = [
  { id: 'FULL_DAY', name: 'Full Day Access (पूर्ण दिवस)', time: '24 Hours / Full Day' },
  { id: 'MORNING', name: 'Morning Shift (सुबह की पाली)', time: '06:00 AM - 02:00 PM' },
  { id: 'EVENING', name: 'Evening Shift (शाम की पाली)', time: '02:00 PM - 10:00 PM' },
  { id: 'NIGHT', name: 'Night Shift (रात्रि अध्ययन)', time: '10:00 PM - 06:00 AM' }
];

const FlexibleBookingSystem: React.FC<FlexibleBookingSystemProps> = ({
  theme, currentUser, users, seats, bookings, flexibleBookings, receiptBooks, appSettings, onRefresh, adminConfigs = []
}) => {
  const [activeSubTab, setActiveSubTab] = useState<'BOOK' | 'MY_BOOKINGS' | 'APPROVALS'>('BOOK');
  const [passFilterType, setPassFilterType] = useState<'ALL' | 'FLOATING' | 'DEDICATED'>('ALL');
  
  // Booking Mode: FLOATING (Temporary / No Seat) vs DEDICATED (Fixed Seat)
  const [bookingPassType, setBookingPassType] = useState<'FLOATING' | 'DEDICATED'>('FLOATING');
  const [selectedStudyZone, setSelectedStudyZone] = useState<string>(STUDY_ZONES[0].name);
  const [selectedShift, setSelectedShift] = useState<'FULL_DAY' | 'MORNING' | 'EVENING' | 'NIGHT'>('FULL_DAY');

  const [selectedSeat, setSelectedSeat] = useState<string | null>(null);
  const [selectedDates, setSelectedDates] = useState<string[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedBookingForReceipt, setSelectedBookingForReceipt] = useState<FlexibleBooking | null>(null);
  const [selectedBookingForSeat, setSelectedBookingForSeat] = useState<FlexibleBooking | null>(null);
  const [selectedBookingForDetails, setSelectedBookingForDetails] = useState<FlexibleBooking | null>(null);
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [showApproveConfirm, setShowApproveConfirm] = useState<FlexibleBooking | null>(null);
  const [showRejectConfirm, setShowRejectConfirm] = useState<FlexibleBooking | null>(null);
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [copiedUpi, setCopiedUpi] = useState(false);
  
  // Date Pagination
  const [dateOffset, setDateOffset] = useState(0);
  const DAYS_PER_PAGE = 20;

  // Member Search & Walk-in Guest Input
  const [memberSearchQuery, setMemberSearchQuery] = useState('');
  const [isMemberSelectModalOpen, setIsMemberSelectModalOpen] = useState(false);
  const [isWalkInGuest, setIsWalkInGuest] = useState(false);
  const [walkInName, setWalkInName] = useState('');
  const [walkInPhone, setWalkInPhone] = useState('');
  
  // States
  const [selectedMemberId, setSelectedMemberId] = useState<string>(currentUser.id);
  const [selectedCabin, setSelectedCabin] = useState<string>('ALL');
  const [isInstantConfirmation, setIsInstantConfirmation] = useState<boolean>(true);

  const [paymentDetails, setPaymentDetails] = useState({
    payerName: currentUser.name,
    transactionId: '',
    onlineTime: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true, timeZone: 'Asia/Kolkata' }),
    selectedUpiId: '',
    paymentMode: 'ONLINE' as 'ONLINE' | 'CASH'

  });
  const [isWhatsAppDispatched, setIsWhatsAppDispatched] = useState(false);

  const isStaff = currentUser.role !== Role.USER;

  // Back button unwinding for modals and sub-tabs in FlexibleBookingSystem
  useBackHandler(!!showApproveConfirm, () => setShowApproveConfirm(null), 36, 'flexApprove');
  useBackHandler(!!showRejectConfirm, () => setShowRejectConfirm(null), 36, 'flexReject');
  useBackHandler(showConfirmModal, () => setShowConfirmModal(false), 34, 'flexConfirm');
  useBackHandler(isMemberSelectModalOpen, () => setIsMemberSelectModalOpen(false), 34, 'flexMemberSelect');
  useBackHandler(!!selectedBookingForReceipt, () => setSelectedBookingForReceipt(null), 34, 'flexReceipt');
  useBackHandler(!!selectedBookingForSeat, () => setSelectedBookingForSeat(null), 34, 'flexSeatAssign');
  useBackHandler(!!selectedBookingForDetails, () => setSelectedBookingForDetails(null), 34, 'flexDetails');
  useBackHandler(activeSubTab !== 'BOOK', () => setActiveSubTab('BOOK'), 15, 'flexSubTab');
  const isLocked = appSettings?.gov?.flexlock && (currentUser.role === Role.USER || currentUser.role === Role.ADMIN);
  const canLock = currentUser.role === Role.MASTER || currentUser.role === Role.OWNER;

  const handleToggleLock = async () => {
    if (!appSettings) return;
    const newState = !appSettings.gov.flexlock;
    await MockDb.updateGovLock('flexlock', newState);
    onRefresh();
  };

  // UPI Options Setup
  const upiOptions = useMemo(() => {
    const options: { id: string; name: string; upi: string; phone: string; roleText: string }[] = [];
    
    // 1. Owner UPI
    if (appSettings?.owner_upi_id) {
      options.push({ 
        id: 'global-owner', 
        name: appSettings.app_name ? `${appSettings.app_name} (Main Desk)` : 'Central Library Desk', 
        upi: appSettings.owner_upi_id, 
        phone: appSettings.owner_contact_phone || '',
        roleText: 'Primary Merchant'
      });
    }

    // 2. Admin Config Sheet
    adminConfigs.filter(ac => ac.status === 'ACTIVE' && ac.upiId).forEach(ac => {
      if (ac.upiId !== appSettings?.owner_upi_id && !options.some(o => o.upi === ac.upiId)) {
        options.push({ 
          id: ac.id, 
          name: `${ac.name} (${ac.role})`, 
          upi: ac.upiId, 
          phone: ac.phone,
          roleText: 'Authorized Admin'
        });
      }
    });

    // 3. Fallback
    users.filter(u => (u.role === Role.ADMIN || u.role === Role.OWNER || u.role === Role.MASTER) && u.upiId).forEach(u => {
      if (u.upiId !== appSettings?.owner_upi_id && !options.some(o => o.upi === u.upiId)) {
        options.push({ 
          id: u.id, 
          name: `${u.name} (${u.role})`, 
          upi: u.upiId!, 
          phone: u.phone,
          roleText: 'Manager UPI'
        });
      }
    });

    return options;
  }, [users, appSettings, adminConfigs]);

  useEffect(() => {
    if (upiOptions.length > 0 && !paymentDetails.selectedUpiId) {
      setPaymentDetails(prev => ({ ...prev, selectedUpiId: upiOptions[0].upi }));
    }
  }, [upiOptions, paymentDetails.selectedUpiId]);

  // Transaction ID Validation
  const transactionError = useMemo(() => {
    const tid = paymentDetails.transactionId;
    if (!tid) return null;
    if (!/^\d{12}$/.test(tid)) return "Must be exactly 12 digits";
    
    const duplicate = flexibleBookings.find(b => b.transactionId === tid);
    if (duplicate) {
      if (currentUser.role === Role.USER) {
        return `This 12-digit Transaction / UTR ID is already used. Please enter a unique UTR.`;
      }
      return `Already used by ${duplicate.userName} (${new Date(duplicate.timestamp).toLocaleDateString()})`;
    }
    return null;
  }, [paymentDetails.transactionId, flexibleBookings, currentUser.role]);

  const handleTransactionChange = (tid: string) => {
    setPaymentDetails(prev => ({ ...prev, transactionId: tid.replace(/\D/g, '') }));
  };

  // Available Seats Logic
  const availableSeats = useMemo(() => {
    if (selectedDates.length === 0) return [];
    
    return seats.filter(s => {
      if (s.status === 'MAINTENANCE') return false;
      if (selectedCabin !== 'ALL' && s?.cabinId !== selectedCabin) return false;
      
      // Check if booked permanently
      const isPermanentlyBooked = bookings.some(b => {
        if (b.seatId !== s.id || b.status !== 'APPROVED') return false;
        const start = new Date(b.startDate);
        const end = new Date(b.endDate);
        return selectedDates.some(d => {
          const targetDate = new Date(d);
          return targetDate >= start && targetDate <= end;
        });
      });
      if (isPermanentlyBooked) return false;

      // Check if booked flexibly
      const isFlexBooked = flexibleBookings.some(fb => {
        if (fb.seatId !== s.id || (fb.status !== 'APPROVED' && fb.status !== 'PENDING')) return false;
        return selectedDates.some(d => fb.selectedDates.includes(d));
      });
      if (isFlexBooked) return false;

      return true;
    });
  }, [seats, selectedDates, selectedCabin, flexibleBookings, bookings]);

  const cabins = useMemo(() => {
    return Array.from(new Set(seats.map(s => s?.cabinId).filter(Boolean))).sort();
  }, [seats]);

  const effectiveMember = useMemo(() => {
    if (isWalkInGuest && walkInName.trim()) {
      return {
        id: `walkin-${Date.now()}`,
        name: walkInName.trim(),
        phone: walkInPhone.trim() || 'N/A',
        role: Role.USER
      } as User;
    }
    return users.find(u => u.id === selectedMemberId) || currentUser;
  }, [isWalkInGuest, walkInName, walkInPhone, users, selectedMemberId, currentUser]);

  // Pricing Logic
  const pricePerDay = appSettings?.extensionTempRate || 50;
  const totalAmount = selectedDates.length * pricePerDay;

  // Filtered Bookings
  const filteredBookings = useMemo(() => {
    let result = flexibleBookings;
    if (currentUser.role === Role.USER) {
      result = result.filter(b => b.userId === currentUser.id);
    }
    
    // Pass Type Filter
    if (passFilterType === 'FLOATING') {
      result = result.filter(b => b.passType === 'FLOATING' || !b.seatId || b.seatId === 'PENDING');
    } else if (passFilterType === 'DEDICATED') {
      result = result.filter(b => b.passType === 'DEDICATED' || (b.seatId && b.seatId !== 'PENDING'));
    }

    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      result = result.filter(b => 
        String(b.userName || '').toLowerCase().includes(q) || 
        String(b.userPhone || '').toLowerCase().includes(q) || 
        String(b.seatId || '').toLowerCase().includes(q) ||
        String(b.receiptNo || '').toLowerCase().includes(q) ||
        String(b.studyZone || '').toLowerCase().includes(q)
      );
    }
    return result.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
  }, [flexibleBookings, currentUser, passFilterType, searchQuery]);

  const pendingBookings = useMemo(() => 
    flexibleBookings.filter(b => b.status === 'PENDING'), 
    [flexibleBookings]
  );

  const floatingPassesCount = useMemo(() => 
    flexibleBookings.filter(b => b.passType === 'FLOATING' || !b.seatId || b.seatId === 'PENDING').length,
    [flexibleBookings]
  );

  const dedicatedPassesCount = useMemo(() => 
    flexibleBookings.filter(b => (b.passType === 'DEDICATED' || (b.seatId && b.seatId !== 'PENDING')) && b.seatId !== 'PENDING').length,
    [flexibleBookings]
  );

  const stats = useMemo(() => {
    const approved = flexibleBookings.filter(b => b.status === 'APPROVED');
    const totalCollection = approved.reduce((sum, b) => sum + (b.totalAmount || 0), 0);
    const onlineCollection = approved.filter(b => b.paymentMode === 'ONLINE').reduce((sum, b) => sum + (b.totalAmount || 0), 0);
    const cashCollection = approved.filter(b => b.paymentMode === 'CASH').reduce((sum, b) => sum + (b.totalAmount || 0), 0);
    
    return {
      total: approved.length,
      collection: totalCollection,
      online: onlineCollection,
      cash: cashCollection,
      pending: pendingBookings.length,
      floatingCount: approved.filter(b => b.passType === 'FLOATING' || !b.seatId || b.seatId === 'PENDING').length,
      dedicatedCount: approved.filter(b => b.passType === 'DEDICATED' || (b.seatId && b.seatId !== 'PENDING')).length
    };
  }, [flexibleBookings, pendingBookings]);

  const handleDateToggle = (date: string) => {
    if (selectedDates.includes(date)) {
      setSelectedDates(selectedDates.filter(d => d !== date));
    } else {
      setSelectedDates([...selectedDates, date]);
    }
  };

  const handleCopyUpi = () => {
    if (!paymentDetails.selectedUpiId) return;
    navigator.clipboard.writeText(paymentDetails.selectedUpiId);
    setCopiedUpi(true);
    setTimeout(() => setCopiedUpi(false), 2500);
  };

  const handleRequestBooking = async () => {
    if (selectedDates.length === 0) {
      alert("कृपया बुकिंग के लिए कम से कम एक तारीख चुनें (Please select at least 1 date).");
      return;
    }

    if (bookingPassType === 'DEDICATED' && !selectedSeat) {
      alert("फिक्स्ड सीट पास के लिए कृपया ग्रिड से एक सीट चुनें या 'बिना सीट / Floating Pass' विकल्प चुनें।");
      return;
    }

    if (isWalkInGuest && !walkInName.trim()) {
      alert("कृपया अस्थायी सदस्य का नाम दर्ज करें (Please enter walk-in member name).");
      return;
    }
    
    if (paymentDetails.paymentMode === 'ONLINE') {
      if (transactionError) {
        alert(`Transaction Error: ${transactionError}`);
        return;
      }

      const duplicate = flexibleBookings.find(b => b.transactionId === paymentDetails.transactionId);
      if (duplicate) {
        if (currentUser.role === Role.USER) {
          alert(`Duplicate Transaction ID! Please enter a unique 12-digit UTR.`);
        } else {
          alert(`Duplicate Transaction ID! Already used by ${duplicate.userName}. Please enter a unique 12-digit UTR.`);
        }
        return;
      }
    }

    if (!termsAccepted) {
      alert("Please accept the Terms & Conditions to proceed.");
      return;
    }
    
    setShowConfirmModal(true);
  };

  const executeBooking = async () => {
    setShowConfirmModal(false);
    setIsSubmitting(true);
    try {
      const isFloating = bookingPassType === 'FLOATING' || !selectedSeat;
      const targetSeatId = isFloating ? 'PENDING' : selectedSeat;

      // If walk-in guest, ensure user is created in database so they appear properly in logs/lists
      let finalUserId = effectiveMember.id;
      if (isWalkInGuest && walkInName.trim()) {
        const existingU = users.find(u => u.phone && u.phone === walkInPhone.trim());
        if (existingU) {
          finalUserId = existingU.id;
        } else {
          try {
            const newGuestUser: User = {
              id: `user-${Date.now()}`,
              name: walkInName.trim(),
              username: (walkInPhone.trim() || `guest_${Date.now()}`).slice(-10),
              phone: walkInPhone.trim() || 'N/A',
              pin: '1234',
              password: '123',
              role: Role.USER,
              status: 'ACTIVE',
              joinedDate: new Date().toISOString()
            };
            await MockDb.syncRecord('USERS', newGuestUser, 'id');
            finalUserId = newGuestUser.id;
          } catch {
            finalUserId = `guest-${Date.now()}`;
          }
        }
      }

      const newBooking = await MockDb.createFlexibleBooking({
        userId: finalUserId,
        userName: effectiveMember.name,
        userPhone: effectiveMember.phone || 'N/A',
        seatId: targetSeatId,
        passType: isFloating ? 'FLOATING' : 'DEDICATED',
        studyZone: isFloating ? selectedStudyZone : `Cabin C-${seats.find(s => s.id === selectedSeat)?.cabinId || '1'} (Seat #${seats.find(s => s.id === selectedSeat)?.seatNumber || selectedSeat})`,
        shiftType: selectedShift,
        selectedDates,
        totalDays: selectedDates.length,
        pricePerDay,
        totalAmount,
        paymentMode: paymentDetails.paymentMode,
        transactionId: paymentDetails.paymentMode === 'ONLINE' ? paymentDetails.transactionId : 'CASH_PAYMENT',
        onlineTime: paymentDetails.paymentMode === 'ONLINE' 
          ? paymentDetails.onlineTime 
          : new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true, timeZone: 'Asia/Kolkata' }),
        whatsappDispatched: isWhatsAppDispatched

      });

      if (isInstantConfirmation && (isStaff || currentUser.role !== Role.USER)) {
        await MockDb.approveFlexibleBooking(newBooking.id, currentUser.id, { 
          seatId: targetSeatId,
          receiptNo: `FLX-${Date.now().toString().slice(-6)}`
        });
      }

      setSelectedDates([]);
      setSelectedSeat(null);
      setPaymentDetails(prev => ({ ...prev, transactionId: '', paymentMode: 'ONLINE' }));
      setIsWhatsAppDispatched(false);
      setTermsAccepted(false);
      setIsWalkInGuest(false);
      setWalkInName('');
      setWalkInPhone('');
      onRefresh();
      setActiveSubTab('MY_BOOKINGS');
    } catch (error) {
      console.error(error);
      alert("Failed to submit booking. Please check network connection.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSelectSeatAfterApproval = async (seatId: string) => {
    if (!selectedBookingForSeat) return;
    
    setIsSubmitting(true);
    try {
      const assignedSeat = seats.find(s => s.id === seatId);
      const zoneName = `Cabin C-${assignedSeat?.cabinId || '1'} (Seat #${assignedSeat?.seatNumber || seatId})`;
      await MockDb.updateFlexibleBooking(selectedBookingForSeat.id, { 
        seatId, 
        passType: 'DEDICATED',
        studyZone: zoneName
      });
      onRefresh();
      setSelectedBookingForSeat(null);
      alert(`Seat #${assignedSeat?.seatNumber || seatId} successfully assigned to ${selectedBookingForSeat.userName}!`);
    } catch (error) {
      alert("Failed to assign seat. It might have been taken.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleConvertToFloating = async (booking: FlexibleBooking) => {
    if (window.confirm(`Convert ${booking.userName}'s pass to a Floating Roaming Pass (बिना सीट वाला पास)? Seat allocation will be released.`)) {
      try {
        await MockDb.updateFlexibleBooking(booking.id, {
          seatId: 'PENDING',
          passType: 'FLOATING',
          studyZone: STUDY_ZONES[0].name
        });
        onRefresh();
        setSelectedBookingForDetails(null);
        setSelectedBookingForSeat(null);
      } catch (err) {
        console.error(err);
      }
    }
  };

  const handleWhatsAppDispatch = () => {
    const upi = upiOptions.find(o => o.upi === paymentDetails.selectedUpiId) || upiOptions[0];
    if (!upi) {
      alert("Please select a UPI ID first!");
      return;
    }

    const isFloating = bookingPassType === 'FLOATING' || !selectedSeat;
    const appLink = appSettings?.shareapp || appSettings?.Sharelink || window.location.origin;
    const text = 
`🚀 *${isFloating ? 'TEMPORARY FLOATING PASS' : 'DEDICATED SEAT PASS'} BOOKING*
*${appSettings?.app_name || 'Super 100 Central Library'}*
━━━━━━━━━━━━━━━━━━━━
👤 *MEMBER DETAILS*
• Name: *${effectiveMember.name}*
• Mobile: *${effectiveMember.phone || '-'}*
• Member Type: *${isFloating ? 'अस्थायी सदस्य (बिना सीट / Floating Pass)' : 'सीट आवंटित सदस्य (Dedicated Seat)'}*
• Preferred Zone: *${isFloating ? selectedStudyZone : `Cabin C-${seats.find(s => s.id === selectedSeat)?.cabinId || '1'}`}*
• Shift: *${SHIFT_OPTIONS.find(s => s.id === selectedShift)?.name || selectedShift}*
• Allocated Node: *${isFloating ? '🚀 Floating Roaming Desk (Any Vacant Study Desk)' : `🪑 Seat #${seats.find(s => s.id === selectedSeat)?.seatNumber || selectedSeat}`}*

📅 *BOOKING TIMELINE*
• Selected Dates: *${selectedDates.join(', ')}*
• Duration: *${selectedDates.length} Day(s)*
• Daily Rate: *₹${pricePerDay}*
• Total Fee: *₹${totalAmount}*

💳 *PAYMENT RECORD*
• Paid By: *${paymentDetails.payerName}*
• Mode: *${paymentDetails.paymentMode}*
• UPI Ref / UTR: *${paymentDetails.transactionId || 'N/A'}*
• Time: *${paymentDetails.onlineTime}*
• Payee: *${upi.name} (${upi.upi})*
━━━━━━━━━━━━━━━━━━━━
🔗 *App Portal:* ${appLink}

_Please verify and confirm my temporary access pass._`;

    const cleanPhone = String(upi.phone).replace(/\D/g, '');
    const url = `https://wa.me/${cleanPhone.startsWith('91') ? cleanPhone : '91' + cleanPhone}?text=${encodeURIComponent(text)}`;
    window.open(url, '_blank');
    setIsWhatsAppDispatched(true);
  };

  const handleDownloadReceipt = async () => {
    const element = document.getElementById('flexible-receipt-content');
    if (!element) return;
    
    try {
      const canvas = await safeHtml2Canvas(element, {
        scale: 2.5,
        backgroundColor: '#ffffff',
        logging: false,
        useCORS: true
      });
      const image = canvas.toDataURL('image/png', 1.0);
      const link = document.createElement('a');
      link.download = `Access-Pass-${selectedBookingForReceipt?.receiptNo || 'Flex'}.png`;
      link.href = image;
      link.click();
    } catch (error) {
      console.error('Error generating receipt image:', error);
      alert('Failed to download receipt image. Please try printing instead.');
    }
  };

  const handleApprove = async (booking: FlexibleBooking) => {
    setShowApproveConfirm(booking);
  };

  const executeApprove = async () => {
    if (!showApproveConfirm) return;
    try {
      await MockDb.approveFlexibleBooking(showApproveConfirm.id, currentUser.id, { 
        paymentMode: showApproveConfirm.paymentMode || 'ONLINE', 
        receiptNo: `FLX-${Date.now().toString().slice(-6)}` 
      });
      onRefresh();
      setShowApproveConfirm(null);
      setSelectedBookingForDetails(null);
    } catch (error) {
      console.error(error);
    }
  };

  const handleReject = async (booking: FlexibleBooking) => {
    setShowRejectConfirm(booking);
  };

  const executeReject = async () => {
    if (!showRejectConfirm) return;
    try {
      await MockDb.rejectFlexibleBooking(showRejectConfirm.id, currentUser.id);
      onRefresh();
      setShowRejectConfirm(null);
      setSelectedBookingForDetails(null);
    } catch (error) {
      console.error(error);
    }
  };

  const handleDelete = async (id: string) => {
    if (window.confirm("Are you sure you want to delete this booking record permanently?")) {
      await MockDb.deleteFlexibleBooking(id);
      onRefresh();
    }
  };

  // Calendar Helper
  const getNextNDays = (n: number, offset: number = 0) => {
    const days = [];
    const today = new Date();
    for (let i = 0; i < n; i++) {
      const d = new Date(today);
      d.setDate(today.getDate() + i + offset);
      days.push(d.toISOString().split('T')[0]);
    }
    return days;
  };

  const calendarDays = getNextNDays(DAYS_PER_PAGE, dateOffset);

  const getDateStatus = (date: string) => {
    const memberAlreadyBooked = flexibleBookings.some(b => 
      b.userId === effectiveMember.id && 
      b.status === 'APPROVED' && 
      b.selectedDates.includes(date)
    );
    if (memberAlreadyBooked) return 'ALREADY_BOOKED';

    const totalFlexSeats = seats.filter(s => s.status !== 'MAINTENANCE').length;
    const takenSeatsCount = seats.filter(s => {
      if (s.status === 'MAINTENANCE') return false;
      const isPermanentlyBooked = bookings.some(b => {
        if (b.seatId !== s.id || b.status !== 'APPROVED') return false;
        const start = new Date(b.startDate);
        const end = new Date(b.endDate);
        const targetDate = new Date(date);
        return targetDate >= start && targetDate <= end;
      });
      if (isPermanentlyBooked) return true;
      const isFlexBooked = flexibleBookings.some(fb => 
        fb.seatId === s.id && (fb.status === 'APPROVED' || fb.status === 'PENDING') && fb.selectedDates.includes(date)
      );
      return isFlexBooked;
    }).length;

    if (takenSeatsCount >= totalFlexSeats) return 'FULL';
    return 'AVAILABLE';
  };

  // Generate QR payload for selected UPI
  const dynamicQrValue = useMemo(() => {
    const targetUpi = paymentDetails.selectedUpiId || appSettings?.owner_upi_id || 'super100@upi';
    return `upi://pay?pa=${encodeURIComponent(targetUpi)}&pn=${encodeURIComponent(appSettings?.app_name || 'Super100')}&am=${totalAmount}&cu=INR&tn=FlexBooking-${effectiveMember.name.replace(/\s+/g, '')}`;
  }, [paymentDetails.selectedUpiId, appSettings?.owner_upi_id, appSettings?.app_name, totalAmount, effectiveMember.name]);

  return (
    <div className="space-y-6 animate-in fade-in duration-300 pb-20 max-w-6xl mx-auto px-2 sm:px-4">
      
      {/* Executive Header & Navigation Bar */}
      <div className="bg-gradient-to-r from-[#001033] via-[#002466] to-[#0B192C] rounded-3xl p-5 sm:p-7 text-white shadow-xl flex flex-col md:flex-row justify-between items-start md:items-center gap-4 border border-blue-900/40">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-amber-500 to-orange-600 text-white flex items-center justify-center shadow-lg shrink-0">
            <LayoutGrid className="w-6 h-6" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-xl sm:text-2xl font-black tracking-tight uppercase">Flexible Booking & Temporary Pass Hub</h2>
              <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 text-[10px] font-black uppercase border border-emerald-500/30 flex items-center gap-1">
                <Sparkles className="w-3 h-3 text-amber-300" />
                <span>अस्थाई व बिना सीट वाले सदस्य</span>
              </span>
            </div>
            <p className="text-xs text-blue-200 mt-1 flex flex-wrap items-center gap-2 font-medium">
              <span>Standard Daily Rate: <strong className="text-amber-300 font-mono">₹{pricePerDay}/Day</strong></span>
              <span>•</span>
              <span className="text-emerald-300 font-bold">🚀 Floating Roaming (बिना सीट)</span>
              <span>•</span>
              <span className="text-indigo-300 font-bold">🪑 Dedicated Fixed Seat</span>
            </p>
          </div>
        </div>

        {/* Lock Controls / Sub-Tabs */}
        <div className="flex flex-wrap items-center gap-2 self-stretch md:self-auto">
          {canLock && (
            <div className="flex items-center gap-2 bg-white/10 px-3 py-1.5 rounded-2xl border border-white/15 text-xs font-black">
              <span className={!appSettings?.gov?.flexlock ? 'text-emerald-400' : 'opacity-40'}>Unlocked</span>
              <button 
                type="button"
                onClick={handleToggleLock}
                className={`relative w-11 h-6 rounded-full transition-all duration-200 shadow-inner cursor-pointer ${appSettings?.gov?.flexlock ? 'bg-rose-500' : 'bg-emerald-500'}`}
              >
                <div className={`absolute top-1 left-1 w-4 h-4 bg-white rounded-full shadow-md transition-transform duration-200 ${appSettings?.gov?.flexlock ? 'translate-x-5' : 'translate-x-0'}`} />
              </button>
              <span className={appSettings?.gov?.flexlock ? 'text-rose-400' : 'opacity-40'}>Locked</span>
            </div>
          )}

          <div className="flex bg-white/10 p-1 rounded-2xl border border-white/15">
            <button
              type="button"
              onClick={() => setActiveSubTab('BOOK')}
              className={`px-3.5 py-2 rounded-xl text-xs font-black uppercase transition-all cursor-pointer flex items-center gap-1.5 ${
                activeSubTab === 'BOOK' 
                  ? 'bg-amber-500 text-white shadow-md' 
                  : 'text-blue-100 hover:text-white hover:bg-white/5'
              }`}
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Book Pass</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveSubTab('MY_BOOKINGS')}
              className={`px-3.5 py-2 rounded-xl text-xs font-black uppercase transition-all cursor-pointer flex items-center gap-1.5 ${
                activeSubTab === 'MY_BOOKINGS' 
                  ? 'bg-amber-500 text-white shadow-md' 
                  : 'text-blue-100 hover:text-white hover:bg-white/5'
              }`}
            >
              <History className="w-3.5 h-3.5" />
              <span>{isStaff ? 'Pass Logs' : 'My Passes'}</span>
            </button>
            {isStaff && (
              <button
                type="button"
                onClick={() => setActiveSubTab('APPROVALS')}
                className={`px-3.5 py-2 rounded-xl text-xs font-black uppercase transition-all cursor-pointer flex items-center gap-1.5 relative ${
                  activeSubTab === 'APPROVALS' 
                    ? 'bg-amber-500 text-white shadow-md' 
                    : 'text-blue-100 hover:text-white hover:bg-white/5'
                }`}
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Approvals</span>
                {pendingBookings.length > 0 && (
                  <span className="w-4.5 h-4.5 bg-rose-500 text-white text-[9px] font-black rounded-full flex items-center justify-center animate-pulse">
                    {pendingBookings.length}
                  </span>
                )}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Staff Executive Stats Strip */}
      {isStaff && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-xs flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0 font-black">
              ₹
            </div>
            <div>
              <p className="text-[10px] font-black uppercase text-slate-400 tracking-wider">Total Collection</p>
              <p className="text-base sm:text-lg font-black text-slate-900 font-mono">₹{stats.collection}</p>
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-xs flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
              <Compass className="w-5 h-5" />
            </div>
            <div>
              <p className="text-[10px] font-black uppercase text-slate-400 tracking-wider">Floating (बिना सीट)</p>
              <p className="text-base sm:text-lg font-black text-emerald-600 font-mono">{stats.floatingCount} Active</p>
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-xs flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
              <Armchair className="w-5 h-5" />
            </div>
            <div>
              <p className="text-[10px] font-black uppercase text-slate-400 tracking-wider">Dedicated (सीट वाले)</p>
              <p className="text-base sm:text-lg font-black text-indigo-700 font-mono">{stats.dedicatedCount} Active</p>
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-xs flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <p className="text-[10px] font-black uppercase text-slate-400 tracking-wider">Pending Action</p>
              <p className="text-base sm:text-lg font-black text-purple-700 font-mono">{stats.pending} Request(s)</p>
            </div>
          </div>
        </div>
      )}

      {/* Lock Screen */}
      {isLocked ? (
        <div className="py-16 text-center space-y-5 px-4 bg-white rounded-3xl border border-rose-200 shadow-sm">
          <div className="w-20 h-20 bg-rose-500/10 text-rose-600 rounded-3xl flex items-center justify-center mx-auto shadow-xl border border-rose-200">
            <ShieldCheck className="w-10 h-10" />
          </div>
          <div>
            <h3 className="text-2xl font-black uppercase tracking-tight text-slate-900">Flexible Booking Locked</h3>
            <p className="text-xs font-bold text-slate-500 uppercase tracking-widest mt-2 max-w-md mx-auto">
              Flexible bookings are currently disabled by the administration.
            </p>
          </div>
        </div>
      ) : activeSubTab === 'BOOK' ? (
        /* New Booking Flow */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          
          {/* Left Column: Pass Mode, Date & Allocation */}
          <div className="lg:col-span-7 space-y-6">
            
            {/* 1. PASS CATEGORY SELECTOR (FLOATING vs DEDICATED SEAT) */}
            <div className="bg-white rounded-3xl p-5 border border-slate-200 shadow-xs space-y-3">
              <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                <div className="flex items-center gap-2">
                  <Tag className="w-5 h-5 text-amber-600" />
                  <span className="text-xs font-black uppercase text-slate-800 tracking-wider">
                    Step 1: Choose Pass Category (पास का प्रकार चुनें)
                  </span>
                </div>
                <span className="text-[10px] font-bold text-slate-400 uppercase">Mandatory</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                {/* Mode A: Floating / Temporary (Bina Seat) */}
                <button
                  type="button"
                  onClick={() => {
                    setBookingPassType('FLOATING');
                    setSelectedSeat(null);
                  }}
                  className={`p-4 rounded-2xl border-2 text-left transition-all cursor-pointer relative overflow-hidden ${
                    bookingPassType === 'FLOATING'
                      ? 'border-emerald-500 bg-emerald-50/70 shadow-sm ring-2 ring-emerald-400/20'
                      : 'border-slate-200 hover:border-slate-300 bg-white'
                  }`}
                >
                  <div className="flex items-start justify-between">
                    <div className="w-9 h-9 rounded-xl bg-emerald-500 text-white flex items-center justify-center font-black shadow-xs">
                      <Compass className="w-5 h-5" />
                    </div>
                    {bookingPassType === 'FLOATING' ? (
                      <span className="px-2 py-0.5 rounded-full bg-emerald-600 text-white text-[9px] font-black uppercase flex items-center gap-1">
                        <Check className="w-3 h-3" /> Selected
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 text-[9px] font-bold uppercase">
                        Flexible
                      </span>
                    )}
                  </div>

                  <div className="mt-3">
                    <h4 className="text-xs font-black text-slate-900 uppercase">
                      Floating Roaming Pass (बिना सीट वाला)
                    </h4>
                    <p className="text-[11px] font-semibold text-emerald-800 mt-0.5">
                      अस्थायी सदस्य • किसी भी खाली फ्लेक्स डेस्क पर बैठें
                    </p>
                    <p className="text-[10px] text-slate-500 mt-1 leading-snug">
                      No permanent seat locking. Perfect for multi-day temporary visitors and roving students.
                    </p>
                  </div>
                </button>

                {/* Mode B: Dedicated Hardware Seat Node */}
                <button
                  type="button"
                  onClick={() => setBookingPassType('DEDICATED')}
                  className={`p-4 rounded-2xl border-2 text-left transition-all cursor-pointer relative overflow-hidden ${
                    bookingPassType === 'DEDICATED'
                      ? 'border-indigo-500 bg-indigo-50/70 shadow-sm ring-2 ring-indigo-400/20'
                      : 'border-slate-200 hover:border-slate-300 bg-white'
                  }`}
                >
                  <div className="flex items-start justify-between">
                    <div className="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center font-black shadow-xs">
                      <Armchair className="w-5 h-5" />
                    </div>
                    {bookingPassType === 'DEDICATED' ? (
                      <span className="px-2 py-0.5 rounded-full bg-indigo-600 text-white text-[9px] font-black uppercase flex items-center gap-1">
                        <Check className="w-3 h-3" /> Selected
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 text-[9px] font-bold uppercase">
                        Reserved Node
                      </span>
                    )}
                  </div>

                  <div className="mt-3">
                    <h4 className="text-xs font-black text-slate-900 uppercase">
                      Dedicated Node Pass (फिक्स्ड सीट)
                    </h4>
                    <p className="text-[11px] font-semibold text-indigo-800 mt-0.5">
                      सीट आरक्षित • चुने गए दिनों के लिए फिक्स्ड सीट
                    </p>
                    <p className="text-[10px] text-slate-500 mt-1 leading-snug">
                      Choose specific hardware cabin & seat number from the interactive node grid.
                    </p>
                  </div>
                </button>
              </div>
            </div>

            {/* Member Selection for Admin / Staff OR Walk-in Temporary Member Entry */}
            {isStaff && (
              <div className="bg-white rounded-3xl p-5 border border-slate-200 shadow-xs space-y-3">
                <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                  <div className="flex items-center gap-2">
                    <UserIcon className="w-5 h-5 text-indigo-600" />
                    <span className="text-xs font-black uppercase text-slate-800 tracking-wider">
                      Member Identification (सदस्य विवरण)
                    </span>
                  </div>
                  
                  {/* Toggle Walk-in Guest vs Registered Member */}
                  <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl">
                    <button
                      type="button"
                      onClick={() => setIsWalkInGuest(false)}
                      className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase transition-all cursor-pointer ${
                        !isWalkInGuest ? 'bg-indigo-600 text-white shadow-2xs' : 'text-slate-600'
                      }`}
                    >
                      Registered Member
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsWalkInGuest(true)}
                      className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase transition-all cursor-pointer ${
                        isWalkInGuest ? 'bg-amber-500 text-white shadow-2xs' : 'text-slate-600'
                      }`}
                    >
                      Walk-in / New Guest
                    </button>
                  </div>
                </div>

                {!isWalkInGuest ? (
                  <div className="flex items-center justify-between gap-4 p-3 rounded-2xl bg-slate-50 border border-slate-200">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-2xl bg-indigo-50 text-indigo-700 flex items-center justify-center font-black">
                        <UserCheck className="w-5 h-5" />
                      </div>
                      <div>
                        <span className="text-[10px] font-black uppercase text-slate-400 tracking-wider block">Selected Member</span>
                        <span className="text-sm font-black text-slate-900">{effectiveMember.name}</span>
                        <span className="text-xs text-slate-500 ml-2 font-mono">({effectiveMember.phone})</span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setIsMemberSelectModalOpen(true)}
                      className="px-3.5 py-2 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-black uppercase cursor-pointer transition-colors border border-indigo-200"
                    >
                      Search & Change
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 rounded-2xl bg-amber-50/70 border border-amber-200">
                    <div>
                      <label className="text-[10px] font-black uppercase text-amber-900 block mb-1">
                        Walk-in Guest Name (अस्थायी छात्र का नाम) <span className="text-rose-600">*</span>
                      </label>
                      <input
                        type="text"
                        value={walkInName}
                        onChange={(e) => setWalkInName(e.target.value)}
                        placeholder="e.g. Rahul Sharma"
                        className="w-full px-3.5 py-2 rounded-xl border border-amber-300 bg-white text-xs font-bold text-slate-900 outline-none focus:border-amber-600"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-black uppercase text-amber-900 block mb-1">
                        Contact Mobile No. (मोबाइल नंबर) <span className="text-rose-600">*</span>
                      </label>
                      <input
                        type="tel"
                        value={walkInPhone}
                        onChange={(e) => setWalkInPhone(e.target.value.replace(/\D/g, ''))}
                        placeholder="10-digit Mobile"
                        maxLength={10}
                        className="w-full px-3.5 py-2 rounded-xl border border-amber-300 bg-white text-xs font-bold text-slate-900 font-mono outline-none focus:border-amber-600"
                      />
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* 2. DATE SELECTION MATRIX */}
            <div className="bg-white rounded-3xl p-5 sm:p-6 border border-slate-200 shadow-xs space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2">
                  <Calendar className="w-5 h-5 text-amber-600" />
                  <span className="text-xs font-black uppercase text-slate-800 tracking-wider">
                    Step 2: Select Booking Timeline & Dates (तारीखें चुनें)
                  </span>
                </div>
                
                {/* Pagination Controls */}
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setDateOffset(Math.max(0, dateOffset - DAYS_PER_PAGE))}
                    disabled={dateOffset === 0}
                    className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 disabled:opacity-30 cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4 rotate-180" />
                  </button>
                  <span className="text-[10px] font-mono font-bold text-slate-500">
                    Page {Math.floor(dateOffset / DAYS_PER_PAGE) + 1}
                  </span>
                  <button
                    type="button"
                    onClick={() => setDateOffset(dateOffset + DAYS_PER_PAGE)}
                    className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                  {selectedDates.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setSelectedDates([])}
                      className="px-2 py-1 rounded-lg bg-rose-50 text-rose-600 text-[10px] font-black uppercase cursor-pointer hover:bg-rose-100 ml-1"
                    >
                      Clear
                    </button>
                  )}
                </div>
              </div>

              {/* Quick Preset Chips */}
              <div className="flex flex-wrap gap-1.5">
                {[
                  { label: 'Today (1 Day)', days: 1 },
                  { label: 'Next 3 Days', days: 3 },
                  { label: 'Next 7 Days (1W)', days: 7 },
                  { label: 'Next 14 Days (2W)', days: 14 },
                  { label: 'Next 30 Days (1M)', days: 30 }
                ].map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => {
                      const days = getNextNDays(preset.days, 0);
                      const available = days.filter(d => getDateStatus(d) === 'AVAILABLE');
                      setSelectedDates(available);
                    }}
                    className="px-3 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-800 text-[10px] font-black uppercase cursor-pointer border border-amber-200/60 transition-colors"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>

              {/* Calendar Grid */}
              <div className="grid grid-cols-4 sm:grid-cols-5 gap-2">
                {calendarDays.map((date) => {
                  const d = new Date(date);
                  const isSelected = selectedDates.includes(date);
                  const status = getDateStatus(date);
                  const dayName = d.toLocaleDateString('en-US', { weekday: 'short' });
                  const dayNum = d.getDate();
                  const monthName = d.toLocaleDateString('en-US', { month: 'short' });
                  const isDisabled = status === 'ALREADY_BOOKED' || (bookingPassType === 'DEDICATED' && status === 'FULL');

                  return (
                    <button
                      key={date}
                      type="button"
                      disabled={isDisabled}
                      onClick={() => handleDateToggle(date)}
                      className={`p-2 rounded-2xl border-2 transition-all flex flex-col items-center justify-center cursor-pointer relative ${
                        isSelected 
                          ? 'bg-amber-500 border-amber-600 text-white shadow-sm font-black' 
                          : isDisabled
                          ? 'bg-slate-100 border-slate-200 opacity-40 cursor-not-allowed text-slate-400'
                          : 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-800'
                      }`}
                    >
                      <span className="text-[9px] uppercase font-bold tracking-wider">{dayName}</span>
                      <span className="text-base font-black leading-tight my-0.5">{dayNum}</span>
                      <span className="text-[9px] uppercase font-bold">{monthName}</span>

                      {status === 'ALREADY_BOOKED' && (
                        <span className="absolute -top-1.5 -right-1 px-1 bg-emerald-500 text-white text-[7px] font-black rounded uppercase">
                          Booked
                        </span>
                      )}
                      {status === 'FULL' && (
                        <span className="absolute -top-1.5 -right-1 px-1 bg-rose-500 text-white text-[7px] font-black rounded uppercase">
                          Full
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 3. STEP 3: CONTROLS BASED ON PASS TYPE */}
            {bookingPassType === 'FLOATING' ? (
              /* FLOATING PASS PRO FEATURES (STUDY ZONE & SHIFT PREFERENCES) */
              <div className="bg-white rounded-3xl p-5 sm:p-6 border border-emerald-200 shadow-xs space-y-4 bg-gradient-to-b from-emerald-50/20 to-white">
                <div className="flex items-center justify-between border-b border-emerald-100 pb-3">
                  <div className="flex items-center gap-2">
                    <Compass className="w-5 h-5 text-emerald-600" />
                    <span className="text-xs font-black uppercase text-emerald-950 tracking-wider">
                      Step 3: Floating Pass Amenities & Preferences (अस्थाई सुविधा)
                    </span>
                  </div>
                  <span className="px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-800 text-[10px] font-black uppercase">
                    No Seat Lock Needed
                  </span>
                </div>

                {/* Preferred Study Zone */}
                <div className="space-y-2">
                  <label className="text-[10px] font-black uppercase text-slate-600 tracking-wider block">
                    Preferred Study Zone (पसंदीदा अध्ययन कक्ष/हॉल)
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {STUDY_ZONES.map(z => (
                      <button
                        key={z.id}
                        type="button"
                        onClick={() => setSelectedStudyZone(z.name)}
                        className={`p-3 rounded-2xl border text-left transition-all cursor-pointer flex items-start gap-2.5 ${
                          selectedStudyZone === z.name
                            ? 'border-emerald-500 bg-emerald-50 text-emerald-950 font-bold shadow-2xs ring-1 ring-emerald-400'
                            : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
                        }`}
                      >
                        <span className="text-xl">{z.icon}</span>
                        <div>
                          <p className="text-xs font-black">{z.name.split('(')[0]}</p>
                          <p className="text-[10px] text-slate-500 leading-tight mt-0.5">{z.desc}</p>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Shift Selection */}
                <div className="space-y-2 pt-2">
                  <label className="text-[10px] font-black uppercase text-slate-600 tracking-wider block">
                    Study Shift / Time Slot (समय पाली)
                  </label>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {SHIFT_OPTIONS.map(sh => (
                      <button
                        key={sh.id}
                        type="button"
                        onClick={() => setSelectedShift(sh.id as any)}
                        className={`p-2.5 rounded-xl border text-center transition-all cursor-pointer ${
                          selectedShift === sh.id
                            ? 'border-emerald-600 bg-emerald-600 text-white font-black shadow-xs'
                            : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
                        }`}
                      >
                        <p className="text-[11px] font-black">{sh.name.split('(')[0]}</p>
                        <p className={`text-[9px] mt-0.5 font-mono ${selectedShift === sh.id ? 'text-emerald-100' : 'text-slate-400'}`}>
                          {sh.time}
                        </p>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Floating summary info banner */}
                <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-xl bg-emerald-600 text-white flex items-center justify-center font-black shrink-0">
                      <Sparkles className="w-4 h-4" />
                    </div>
                    <div>
                      <span className="font-black text-emerald-950 block">🚀 Floating Roaming Pass Status</span>
                      <span className="text-[11px] text-emerald-800">
                        {selectedDates.length > 0 ? `${selectedDates.length} Days Authorized • Sit anywhere in ${selectedStudyZone.split('(')[0]}` : 'Choose dates above to activate pass'}
                      </span>
                    </div>
                  </div>
                  {isStaff && (
                    <div className="flex items-center gap-1 text-[10px] font-black uppercase text-amber-800 bg-white px-2.5 py-1 rounded-xl border border-amber-200">
                      <label htmlFor="instant-auto-booking-floating" className="cursor-pointer">Instant Auto-Approve</label>
                      <input
                        type="checkbox"
                        id="instant-auto-booking-floating"
                        checked={isInstantConfirmation}
                        onChange={(e) => setIsInstantConfirmation(e.target.checked)}
                        className="rounded text-amber-600 cursor-pointer"
                      />
                    </div>
                  )}
                </div>
              </div>
            ) : (
              /* DEDICATED SEAT ALLOTMENT GRID */
              <div className="bg-white rounded-3xl p-5 sm:p-6 border border-slate-200 shadow-xs space-y-4">
                <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                  <div className="flex items-center gap-2">
                    <Armchair className="w-5 h-5 text-indigo-600" />
                    <span className="text-xs font-black uppercase text-slate-800 tracking-wider">
                      Step 3: Select Dedicated Hardware Node (सीट चुनें)
                    </span>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setSelectedCabin('ALL')}
                      className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase cursor-pointer ${
                        selectedCabin === 'ALL' ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      All
                    </button>
                    {cabins.map(c => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => setSelectedCabin(c)}
                        className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase cursor-pointer ${
                          selectedCabin === c ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        C-{c}
                      </button>
                    ))}
                  </div>
                </div>

                {selectedDates.length === 0 ? (
                  <div className="py-8 text-center text-xs font-bold text-slate-400 uppercase tracking-widest border border-dashed border-slate-200 rounded-2xl">
                    Select booking dates first to view available seats
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="grid grid-cols-6 sm:grid-cols-8 md:grid-cols-10 gap-2 max-h-[220px] overflow-y-auto p-1">
                      {sortSeatsSequence(seats.filter(s => {
                        if (selectedCabin !== 'ALL' && s?.cabinId !== selectedCabin) return false;
                        return true;
                      })).map(s => {
                        const isAvailable = availableSeats.some(av => av.id === s.id);
                        const isSelected = selectedSeat === s.id;
                        const isDisabled = !isAvailable && !isSelected;

                        return (
                          <button
                            key={s.id}
                            type="button"
                            disabled={isDisabled}
                            onClick={() => setSelectedSeat(isSelected ? null : s.id)}
                            className={`aspect-square p-1 rounded-xl border flex flex-col items-center justify-center transition-all text-xs font-black cursor-pointer ${
                              isSelected
                                ? 'bg-indigo-600 border-indigo-700 text-white shadow-xs'
                                : isDisabled
                                ? 'bg-slate-100 border-slate-200 text-slate-300 opacity-40 cursor-not-allowed line-through'
                                : 'bg-emerald-50/70 border-emerald-200 text-emerald-800 hover:bg-emerald-100'
                            }`}
                            title={`Seat ${s.seatNumber}`}
                          >
                            <span>{s.seatNumber.split('-')[1] || s.seatNumber}</span>
                            <span className="text-[7px] font-mono opacity-60 uppercase">{s?.cabinId}</span>
                          </button>
                        );
                      })}
                    </div>

                    {/* Allocation summary pill */}
                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between text-xs">
                      <div>
                        <span className="font-bold text-slate-500 uppercase text-[10px] block">Selected Node</span>
                        <span className="font-black text-slate-900">
                          {selectedSeat ? `Dedicated Seat #${seats.find(s => s.id === selectedSeat)?.seatNumber} (Cabin ${seats.find(s => s.id === selectedSeat)?.cabinId || 'General'})` : 'Please select a vacant seat from above grid'}
                        </span>
                      </div>
                      {isStaff && (
                        <div className="flex items-center gap-1 text-[10px] font-black uppercase text-amber-700">
                          <label htmlFor="instant-auto-booking-seat" className="cursor-pointer">Auto-Approve</label>
                          <input
                            type="checkbox"
                            id="instant-auto-booking-seat"
                            checked={isInstantConfirmation}
                            onChange={(e) => setIsInstantConfirmation(e.target.checked)}
                            className="rounded text-amber-600 cursor-pointer"
                          />
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}

          </div>

          {/* Right Column: Checkout & Summary */}
          <div className="lg:col-span-5 space-y-6">
            
            <div className="bg-white rounded-3xl p-5 sm:p-6 border border-slate-200 shadow-xs space-y-5">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h4 className="text-xs font-black uppercase text-slate-700 tracking-wider flex items-center gap-1.5">
                  <CreditCard className="w-4 h-4 text-emerald-600" />
                  <span>Pass Bill & Checkout</span>
                </h4>
                <div className="text-right">
                  <span className="text-2xl font-black text-slate-900 font-mono">₹{totalAmount}</span>
                </div>
              </div>

              {/* Summary details */}
              <div className="space-y-2 text-xs">
                <div className="flex justify-between py-1 border-b border-slate-100">
                  <span className="text-slate-500 uppercase font-bold text-[10px]">Member</span>
                  <span className="font-black text-slate-900">{effectiveMember.name}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-slate-100">
                  <span className="text-slate-500 uppercase font-bold text-[10px]">Pass Category</span>
                  <span className={`font-black uppercase text-[11px] ${bookingPassType === 'FLOATING' ? 'text-emerald-700' : 'text-indigo-700'}`}>
                    {bookingPassType === 'FLOATING' ? '🚀 Floating (बिना सीट)' : '🪑 Fixed Seat'}
                  </span>
                </div>
                <div className="flex justify-between py-1 border-b border-slate-100">
                  <span className="text-slate-500 uppercase font-bold text-[10px]">Total Booking Days</span>
                  <span className="font-black text-slate-900">{selectedDates.length} Days</span>
                </div>
                <div className="flex justify-between py-1 border-b border-slate-100">
                  <span className="text-slate-500 uppercase font-bold text-[10px]">Daily Rate</span>
                  <span className="font-black text-slate-900">₹{pricePerDay}/Day</span>
                </div>
                <div className="flex justify-between py-1 border-b border-slate-100">
                  <span className="text-slate-500 uppercase font-bold text-[10px]">Study Zone / Node</span>
                  <span className="font-black text-slate-800 text-[11px] truncate max-w-[190px]">
                    {bookingPassType === 'FLOATING' 
                      ? selectedStudyZone.split('(')[0] 
                      : (selectedSeat ? `Seat #${seats.find(s => s.id === selectedSeat)?.seatNumber}` : 'Pending Selection')}
                  </span>
                </div>
              </div>

              {/* Payment Mode Selector */}
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setPaymentDetails({ ...paymentDetails, paymentMode: 'ONLINE' })}
                  className={`p-3 rounded-2xl border-2 flex items-center justify-center gap-2 transition-all cursor-pointer ${
                    paymentDetails.paymentMode === 'ONLINE'
                      ? 'border-amber-500 bg-amber-50 text-amber-900 font-black shadow-2xs'
                      : 'border-slate-200 hover:border-slate-300 text-slate-600 bg-white'
                  }`}
                >
                  <CreditCard className="w-4 h-4" />
                  <span className="text-xs uppercase font-black">UPI Online (QR)</span>
                </button>

                <button
                  type="button"
                  onClick={() => setPaymentDetails({ ...paymentDetails, paymentMode: 'CASH' })}
                  className={`p-3 rounded-2xl border-2 flex items-center justify-center gap-2 transition-all cursor-pointer ${
                    paymentDetails.paymentMode === 'CASH'
                      ? 'border-amber-500 bg-amber-50 text-amber-900 font-black shadow-2xs'
                      : 'border-slate-200 hover:border-slate-300 text-slate-600 bg-white'
                  }`}
                >
                  <Banknote className="w-4 h-4" />
                  <span className="text-xs uppercase font-black">Cash at Desk</span>
                </button>
              </div>

              {/* Online Form with QR */}
              {paymentDetails.paymentMode === 'ONLINE' ? (
                <div className="space-y-4 animate-in fade-in">
                  
                  {/* Dynamic QR */}
                  <div className="p-4 rounded-2xl bg-gradient-to-br from-slate-900 to-[#0B192C] text-white space-y-3">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-[10px] font-black uppercase tracking-wider text-amber-300">Scan & Pay via any UPI App</p>
                        <p className="text-base font-black text-white">Amount: ₹{totalAmount}</p>
                      </div>
                      <div className="px-2 py-1 rounded bg-amber-500/20 text-amber-400 border border-amber-500/30 text-[10px] font-black uppercase">
                        Instant QR
                      </div>
                    </div>

                    <div className="flex items-center justify-center p-2 bg-white rounded-2xl shadow-inner max-w-[150px] mx-auto">
                      <OfflineQrImg 
                        value={dynamicQrValue} 
                        size={220}
                        margin={1}
                        alt="Payment QR" 
                        className="w-32 h-32 object-contain"
                      />
                    </div>

                    <div className="flex items-center justify-between p-2.5 rounded-xl bg-white/10 border border-white/15 text-xs">
                      <span className="font-mono text-[11px] text-amber-200 truncate">{paymentDetails.selectedUpiId}</span>
                      <button
                        type="button"
                        onClick={handleCopyUpi}
                        className="px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-[10px] font-black uppercase flex items-center gap-1 cursor-pointer shrink-0 transition-colors"
                      >
                        {copiedUpi ? <Check className="w-3 h-3 text-emerald-300" /> : <Copy className="w-3 h-3" />}
                        <span>{copiedUpi ? 'Copied' : 'Copy'}</span>
                      </button>
                    </div>
                  </div>

                  {/* Input fields */}
                  <div className="space-y-3 text-xs">
                    <div>
                      <label className="text-[10px] font-black uppercase text-slate-500 block mb-1">
                        Payer Name on UPI App <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="text"
                        value={paymentDetails.payerName}
                        onChange={(e) => setPaymentDetails({ ...paymentDetails, payerName: e.target.value })}
                        placeholder="e.g. Rahul Sharma"
                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-slate-50 text-slate-900 font-bold focus:bg-white focus:border-amber-500 outline-none"
                      />
                    </div>

                    <div>
                      <label className="text-[10px] font-black uppercase text-slate-500 block mb-1">
                        12-Digit UPI Ref / UTR No. <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="text"
                        maxLength={12}
                        value={paymentDetails.transactionId}
                        onChange={(e) => handleTransactionChange(e.target.value)}
                        placeholder="Enter 12-digit UTR from receipt"
                        className={`w-full px-3.5 py-2.5 rounded-xl border font-mono font-bold outline-none ${
                          transactionError ? 'border-rose-500 bg-rose-50 text-rose-900' : 'border-slate-300 bg-slate-50 text-slate-900 focus:bg-white focus:border-amber-500'
                        }`}
                      />
                      {transactionError && (
                        <p className="text-[10px] text-rose-600 font-bold mt-1">
                          {transactionError}
                        </p>
                      )}
                    </div>
                  </div>

                </div>
              ) : (
                <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-xs text-amber-900 space-y-1">
                  <p className="font-black uppercase text-[11px] flex items-center gap-1">
                    <Banknote className="w-4 h-4 text-amber-700" />
                    <span>Pay Cash Directly at Desk</span>
                  </p>
                  <p className="text-[10.5px] leading-relaxed">
                    Submit your booking and pay <strong>₹{totalAmount}</strong> cash to the desk manager.
                  </p>
                </div>
              )}

              {/* Terms Checkbox */}
              <div className="flex items-center gap-2 p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600">
                <input
                  type="checkbox"
                  id="flex-terms"
                  checked={termsAccepted}
                  onChange={(e) => setTermsAccepted(e.target.checked)}
                  className="rounded text-amber-600 cursor-pointer"
                />
                <label htmlFor="flex-terms" className="text-[10px] font-bold cursor-pointer select-none">
                  I accept the flexible pass guidelines & library code of conduct.
                </label>
              </div>

              {/* Actions */}
              <div className="space-y-2 pt-2 border-t border-slate-100">
                {paymentDetails.paymentMode === 'ONLINE' && (
                  <button
                    type="button"
                    onClick={handleWhatsAppDispatch}
                    disabled={selectedDates.length === 0}
                    className={`w-full py-3 rounded-2xl text-xs font-black uppercase tracking-wider flex items-center justify-center gap-2 transition-all cursor-pointer shadow-xs ${
                      isWhatsAppDispatched
                        ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                        : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                    }`}
                  >
                    <Send className="w-4 h-4" />
                    <span>{isWhatsAppDispatched ? 'Details Sent on WhatsApp ✓' : 'Dispatch via WhatsApp'}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleRequestBooking}
                  disabled={isSubmitting || selectedDates.length === 0 || !termsAccepted || (paymentDetails.paymentMode === 'ONLINE' && !paymentDetails.transactionId)}
                  className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-amber-500 to-orange-600 hover:from-amber-600 hover:to-orange-700 text-white text-xs font-black uppercase tracking-wider flex items-center justify-center gap-2 transition-all shadow-md cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {isSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
                  <span>{paymentDetails.paymentMode === 'CASH' ? `Confirm & Submit (₹${totalAmount})` : `Submit Booking Pass (₹${totalAmount})`}</span>
                </button>
              </div>

            </div>

          </div>

        </div>
      ) : (
        /* Records & Approvals View */
        <div className="bg-white rounded-3xl p-6 border border-slate-200 shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 border-b border-slate-100 pb-4">
            <div>
              <h3 className="text-base font-black text-slate-900 uppercase tracking-wider flex items-center gap-2">
                <History className="w-5 h-5 text-amber-600" />
                <span>{activeSubTab === 'APPROVALS' ? `Pending Approvals (${pendingBookings.length})` : 'Flexible & Temporary Pass Logs'}</span>
              </h3>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Manage floating roaming members without fixed seats and dedicated temporary bookings.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
              {/* Filter Pills for Floating vs Dedicated Pass */}
              <div className="flex bg-slate-100 p-1 rounded-xl">
                <button
                  type="button"
                  onClick={() => setPassFilterType('ALL')}
                  className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase cursor-pointer transition-all ${
                    passFilterType === 'ALL' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  All ({filteredBookings.length})
                </button>
                <button
                  type="button"
                  onClick={() => setPassFilterType('FLOATING')}
                  className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase cursor-pointer transition-all flex items-center gap-1 ${
                    passFilterType === 'FLOATING' ? 'bg-emerald-600 text-white shadow-2xs' : 'text-emerald-800 hover:text-emerald-950'
                  }`}
                >
                  <Compass className="w-3 h-3" />
                  <span>Floating (बिना सीट)</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPassFilterType('DEDICATED')}
                  className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase cursor-pointer transition-all flex items-center gap-1 ${
                    passFilterType === 'DEDICATED' ? 'bg-indigo-600 text-white shadow-2xs' : 'text-indigo-800 hover:text-indigo-950'
                  }`}
                >
                  <Armchair className="w-3 h-3" />
                  <span>Seat Allotted</span>
                </button>
              </div>

              <div className="relative flex-1 sm:w-64">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search student, phone, seat..."
                  className="w-full pl-9 pr-4 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-800 outline-none focus:bg-white focus:border-amber-500"
                />
              </div>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 text-slate-500 uppercase text-[10px] font-black tracking-wider border-b border-slate-200">
                  <th className="py-3 px-4">Member / Student</th>
                  <th className="py-3 px-4">Pass Category & Node</th>
                  <th className="py-3 px-4">Dates Authorized</th>
                  <th className="py-3 px-4">Fee Paid</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(activeSubTab === 'APPROVALS' ? pendingBookings : filteredBookings).map((booking) => {
                  const isFloating = booking.passType === 'FLOATING' || !booking.seatId || booking.seatId === 'PENDING';

                  return (
                    <tr key={booking.id} className="hover:bg-slate-50/60 transition-colors">
                      <td className="py-3 px-4">
                        <div className="font-black text-slate-900 flex items-center gap-1.5">
                          <span>{booking.userName}</span>
                          {isFloating && (
                            <span className="px-1.5 py-0.2 rounded bg-emerald-100 text-emerald-800 text-[8px] font-black uppercase">
                              Floating
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-400 font-mono">{booking.userPhone}</div>
                      </td>

                      <td className="py-3 px-4">
                        {isFloating ? (
                          <div className="space-y-0.5">
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-emerald-50 text-emerald-800 font-black text-[10.5px] border border-emerald-200">
                              <Compass className="w-3 h-3 text-emerald-600" />
                              <span>Floating Desk (बिना सीट)</span>
                            </span>
                            {booking.studyZone && (
                              <p className="text-[10px] text-slate-500 truncate max-w-[160px]">
                                {booking.studyZone.split('(')[0]}
                              </p>
                            )}
                          </div>
                        ) : (
                          <div className="space-y-0.5">
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-indigo-50 text-indigo-800 font-black text-[10.5px] border border-indigo-200">
                              <Armchair className="w-3 h-3 text-indigo-600" />
                              <span>Seat #{booking.seatId}</span>
                            </span>
                            {booking.studyZone && (
                              <p className="text-[10px] text-slate-500 truncate max-w-[160px]">
                                {booking.studyZone}
                              </p>
                            )}
                          </div>
                        )}
                      </td>

                      <td className="py-3 px-4">
                        <div className="flex flex-wrap gap-1 max-w-[220px]">
                          {booking.selectedDates.slice(0, 3).map((d) => (
                            <span key={d} className="px-1.5 py-0.5 bg-slate-100 text-slate-700 text-[10px] rounded font-mono font-bold">
                              {d}
                            </span>
                          ))}
                          {booking.selectedDates.length > 3 && (
                            <span className="text-[10px] text-slate-400 font-bold">+{booking.selectedDates.length - 3} more</span>
                          )}
                        </div>
                      </td>

                      <td className="py-3 px-4">
                        <span className="font-black text-slate-900 font-mono">₹{booking.totalAmount}</span>
                        <span className="text-[10px] text-slate-400 block">{booking.totalDays} Days • {booking.paymentMode}</span>
                      </td>

                      <td className="py-3 px-4">
                        <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase ${
                          booking.status === 'APPROVED' ? 'bg-emerald-100 text-emerald-800' : booking.status === 'REJECTED' ? 'bg-rose-100 text-rose-800' : 'bg-amber-100 text-amber-800'
                        }`}>
                          {booking.status}
                        </span>
                      </td>

                      <td className="py-3 px-4 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => setSelectedBookingForDetails(booking)}
                            className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
                            title="View Details"
                          >
                            <Eye className="w-4 h-4" />
                          </button>

                          {activeSubTab === 'APPROVALS' && (
                            <>
                              <button
                                type="button"
                                onClick={() => handleApprove(booking)}
                                className="p-1.5 rounded-lg bg-emerald-100 hover:bg-emerald-200 text-emerald-800 font-black cursor-pointer"
                                title="Approve Pass"
                              >
                                <Check className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleReject(booking)}
                                className="p-1.5 rounded-lg bg-rose-100 hover:bg-rose-200 text-rose-800 font-black cursor-pointer"
                                title="Reject Pass"
                              >
                                <X className="w-4 h-4" />
                              </button>
                            </>
                          )}

                          {booking.status === 'APPROVED' && (
                            <>
                              {isStaff && (
                                <button
                                  type="button"
                                  onClick={() => setSelectedBookingForSeat(booking)}
                                  className={`p-1.5 rounded-lg cursor-pointer ${
                                    isFloating 
                                      ? 'bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200' 
                                      : 'bg-indigo-50 hover:bg-indigo-100 text-indigo-700'
                                  }`}
                                  title={isFloating ? "Assign / Allot Seat" : "Change Seat"}
                                >
                                  <Armchair className="w-4 h-4" />
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => setSelectedBookingForReceipt(booking)}
                                className="p-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-700 cursor-pointer"
                                title="Print / Download Pass"
                              >
                                <Printer className="w-4 h-4" />
                              </button>
                            </>
                          )}

                          {isStaff && (
                            <button
                              type="button"
                              onClick={() => handleDelete(booking.id)}
                              className="p-1.5 rounded-lg hover:bg-rose-50 text-slate-300 hover:text-rose-600 cursor-pointer"
                              title="Delete"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}

                {(activeSubTab === 'APPROVALS' ? pendingBookings : filteredBookings).length === 0 && (
                  <tr>
                    <td colSpan={6} className="text-center py-12 text-slate-400">
                      <Search className="w-8 h-8 mx-auto mb-2 opacity-30" />
                      <p className="font-bold uppercase text-xs">No booking records found.</p>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Printable / Downloadable Digital Pass Receipt Modal */}
      {selectedBookingForReceipt && (
        <div className="fixed inset-0 z-[600] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="w-full max-w-md bg-white rounded-3xl shadow-2xl overflow-hidden relative border border-slate-200">
            <button
              type="button"
              onClick={() => setSelectedBookingForReceipt(null)}
              className="absolute top-4 right-4 p-1.5 rounded-full hover:bg-slate-100 text-slate-400 hover:text-slate-700 cursor-pointer z-10"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="p-6 overflow-y-auto max-h-[75vh]">
              <div id="flexible-receipt-content" className="p-6 bg-white border border-slate-200 rounded-2xl text-slate-900 space-y-4">
                
                {/* Header */}
                <div className="text-center border-b border-slate-200 pb-4">
                  <div className={`w-10 h-10 rounded-2xl text-white flex items-center justify-center mx-auto mb-2 shadow-sm font-black ${
                    selectedBookingForReceipt.passType === 'FLOATING' || !selectedBookingForReceipt.seatId || selectedBookingForReceipt.seatId === 'PENDING'
                      ? 'bg-emerald-600'
                      : 'bg-indigo-600'
                  }`}>
                    {selectedBookingForReceipt.passType === 'FLOATING' || !selectedBookingForReceipt.seatId || selectedBookingForReceipt.seatId === 'PENDING' ? (
                      <Compass className="w-5 h-5" />
                    ) : (
                      <LayoutGrid className="w-5 h-5" />
                    )}
                  </div>
                  <h3 className="text-base font-black uppercase text-slate-900">{appSettings?.app_name || 'Super 100 Central Library'}</h3>
                  <p className="text-[10px] font-black uppercase text-amber-700 tracking-wider">
                    {selectedBookingForReceipt.passType === 'FLOATING' || !selectedBookingForReceipt.seatId || selectedBookingForReceipt.seatId === 'PENDING'
                      ? 'OFFICIAL FLOATING ROAMING PASS (अस्थाई रोमिंग पास)'
                      : 'OFFICIAL DEDICATED SEAT PASS (सीट आवंटित पास)'}
                  </p>
                  <p className="text-[10px] font-mono text-slate-400 mt-0.5">Pass ID: {selectedBookingForReceipt.receiptNo || selectedBookingForReceipt.id}</p>
                </div>

                {/* Member Info */}
                <div className="bg-slate-50 p-3.5 rounded-xl text-xs space-y-1.5">
                  <div className="flex justify-between">
                    <span className="text-slate-500 font-bold uppercase text-[10px]">Student / Member</span>
                    <span className="font-black text-slate-900">{selectedBookingForReceipt.userName}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500 font-bold uppercase text-[10px]">Contact</span>
                    <span className="font-mono font-bold text-slate-700">{selectedBookingForReceipt.userPhone}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500 font-bold uppercase text-[10px]">Member Type</span>
                    <span className="font-black text-emerald-800">
                      {selectedBookingForReceipt.passType === 'FLOATING' || !selectedBookingForReceipt.seatId || selectedBookingForReceipt.seatId === 'PENDING'
                        ? 'अस्थाई सदस्य (बिना सीट / Floating Pass)'
                        : 'फिक्स्ड सीट सदस्य (Dedicated Node)'}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500 font-bold uppercase text-[10px]">Study Zone / Seat</span>
                    <span className="font-black text-indigo-700">
                      {selectedBookingForReceipt.seatId && selectedBookingForReceipt.seatId !== 'PENDING' 
                        ? `Seat #${selectedBookingForReceipt.seatId}` 
                        : (selectedBookingForReceipt.studyZone || 'Floating Pass (Any Vacant Desk)')}
                    </span>
                  </div>
                  {selectedBookingForReceipt.shiftType && (
                    <div className="flex justify-between">
                      <span className="text-slate-500 font-bold uppercase text-[10px]">Shift Slot</span>
                      <span className="font-bold text-slate-700">
                        {SHIFT_OPTIONS.find(s => s.id === selectedBookingForReceipt.shiftType)?.name.split('(')[0] || selectedBookingForReceipt.shiftType}
                      </span>
                    </div>
                  )}
                </div>

                {/* Dates Box */}
                <div>
                  <span className="text-[10px] font-black uppercase text-slate-400 tracking-wider block mb-1.5">
                    Authorized Dates ({selectedBookingForReceipt.totalDays} Days)
                  </span>
                  <div className="flex flex-wrap gap-1">
                    {selectedBookingForReceipt.selectedDates.map(d => (
                      <span key={d} className="px-2 py-0.5 bg-amber-50 text-amber-800 border border-amber-200 text-[10px] font-mono font-bold rounded">
                        {d}
                      </span>
                    ))}
                  </div>
                </div>

                {/* Payment Verification */}
                <div className="bg-slate-50 p-3.5 rounded-xl text-xs space-y-1.5">
                  <div className="flex justify-between">
                    <span className="text-slate-500 font-bold uppercase text-[10px]">Total Fee</span>
                    <span className="font-black text-slate-900 font-mono">₹{selectedBookingForReceipt.totalAmount}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500 font-bold uppercase text-[10px]">Payment Mode</span>
                    <span className="font-bold text-slate-700">{selectedBookingForReceipt.paymentMode || 'ONLINE'}</span>
                  </div>
                  {selectedBookingForReceipt.transactionId && (
                    <div className="flex justify-between">
                      <span className="text-slate-500 font-bold uppercase text-[10px]">UTR / Ref</span>
                      <span className="font-mono text-slate-700">{selectedBookingForReceipt.transactionId}</span>
                    </div>
                  )}
                  <div className="flex justify-between">
                    <span className="text-slate-500 font-bold uppercase text-[10px]">Pass Status</span>
                    <span className="font-black text-emerald-700 uppercase">{selectedBookingForReceipt.status}</span>
                  </div>
                </div>

                <div className="p-2.5 rounded-xl bg-emerald-50/70 border border-emerald-200 text-[9.5px] text-emerald-900 leading-relaxed">
                  <strong>Floating Pass Rules (अस्थाई नियम):</strong> You can sit at any vacant flexible study desk in the allocated zone. Show this digital pass upon entry.
                </div>

              </div>
            </div>

            {/* Receipt Modal Footer */}
            <div className="p-4 bg-slate-50 border-t border-slate-200 grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() =>
                  printHtmlElementDirect('flexible-receipt-content', {
                    title: `Pass_${selectedBookingForReceipt.receiptNo || selectedBookingForReceipt.id}_${selectedBookingForReceipt.userName}`,
                    format: 'COMPACT_A5',
                    inkSafe: true,
                    letterhead: {
                      libraryName: appSettings?.app_name || 'SUPER 100 SMART LIBRARY',
                      tagline: 'Official Flexible Study Pass',
                      documentTitle: 'Digital Pass Voucher',
                      documentSubtitle: `Pass #${selectedBookingForReceipt.receiptNo || selectedBookingForReceipt.id}`,
                      showSignature: true
                    }
                  })
                }
                className="py-2 px-3 rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-800 text-xs font-black uppercase flex items-center justify-center gap-1 cursor-pointer min-h-[40px]"
              >
                <Printer className="w-3.5 h-3.5" /> Print
              </button>
              <button
                type="button"
                onClick={handleDownloadReceipt}
                className="py-2 px-3 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-black uppercase flex items-center justify-center gap-1 cursor-pointer shadow-xs"
              >
                <Download className="w-3.5 h-3.5" /> Save PNG
              </button>
              <button
                type="button"
                onClick={() => {
                  const isFl = selectedBookingForReceipt.passType === 'FLOATING' || !selectedBookingForReceipt.seatId || selectedBookingForReceipt.seatId === 'PENDING';
                  const text = `*Digital Pass from ${appSettings?.app_name || 'Library'}*\n\nMember: ${selectedBookingForReceipt.userName}\nType: ${isFl ? 'Floating Pass (बिना सीट)' : 'Seat #' + selectedBookingForReceipt.seatId}\nDates: ${selectedBookingForReceipt.selectedDates.join(', ')}\nTotal: ₹${selectedBookingForReceipt.totalAmount}\nPass ID: ${selectedBookingForReceipt.receiptNo || selectedBookingForReceipt.id}`;
                  window.open(`https://wa.me/${'91' + String(selectedBookingForReceipt.userPhone).replace(/\D/g, '').replace(/^91/, '')}?text=${encodeURIComponent(text)}`, '_blank');
                }}
                className="py-2 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black uppercase flex items-center justify-center gap-1 cursor-pointer shadow-xs"
              >
                <Send className="w-3.5 h-3.5" /> WhatsApp
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Seat Assignment / Convert Modal */}
      {selectedBookingForSeat && (
        <div className="fixed inset-0 z-[600] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="w-full max-w-lg bg-white rounded-3xl shadow-2xl p-6 relative border border-slate-200 space-y-4">
            <button
              type="button"
              onClick={() => setSelectedBookingForSeat(null)}
              className="absolute top-4 right-4 p-1.5 rounded-full hover:bg-slate-100 text-slate-400 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <div>
              <h3 className="text-base font-black uppercase text-slate-900">
                Seat Allotment for {selectedBookingForSeat.userName}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Current: {selectedBookingForSeat.seatId && selectedBookingForSeat.seatId !== 'PENDING' ? `Seat #${selectedBookingForSeat.seatId}` : 'Floating Roaming Pass (No Seat)'}
              </p>
              <p className="text-[11px] font-mono text-indigo-600 font-bold">
                Dates: {selectedBookingForSeat.selectedDates.join(', ')}
              </p>
            </div>

            {/* If currently has a seat, option to release it back to floating */}
            {selectedBookingForSeat.seatId && selectedBookingForSeat.seatId !== 'PENDING' && (
              <div className="p-3 rounded-2xl bg-amber-50 border border-amber-200 flex items-center justify-between">
                <div>
                  <p className="text-xs font-black text-amber-900">Switch to Floating Pass (बिना सीट)</p>
                  <p className="text-[10px] text-amber-700">Release hardware seat node so other members can use it.</p>
                </div>
                <button
                  type="button"
                  onClick={() => handleConvertToFloating(selectedBookingForSeat)}
                  className="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-[10px] font-black uppercase cursor-pointer"
                >
                  Make Floating
                </button>
              </div>
            )}

            <div className="border-t border-slate-100 pt-3">
              <span className="text-[10px] font-black uppercase text-slate-400 tracking-wider block mb-2">
                Or Select a Vacant Seat to Allot:
              </span>
              <div className="grid grid-cols-6 sm:grid-cols-8 gap-2 max-h-[220px] overflow-y-auto p-1 mb-2">
                {seats.filter(s => {
                  if (s.status === 'MAINTENANCE') return false;
                  
                  const isPerm = bookings.some(b => {
                    if (b.seatId !== s.id || b.status !== 'APPROVED') return false;
                    const start = new Date(b.startDate);
                    const end = new Date(b.endDate);
                    return selectedBookingForSeat.selectedDates.some(d => {
                      const td = new Date(d);
                      return td >= start && td <= end;
                    });
                  });
                  if (isPerm) return false;

                  const isFlex = flexibleBookings.some(fb => {
                    if (fb.id === selectedBookingForSeat.id) return false;
                    if (fb.seatId !== s.id || (fb.status !== 'APPROVED' && fb.status !== 'PENDING')) return false;
                    return selectedBookingForSeat.selectedDates.some(d => fb.selectedDates.includes(d));
                  });
                  if (isFlex) return false;

                  return true;
                }).map(s => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => handleSelectSeatAfterApproval(s.id)}
                    className="aspect-square rounded-xl border border-indigo-200 bg-indigo-50/50 hover:bg-indigo-600 hover:text-white flex flex-col items-center justify-center text-xs font-black cursor-pointer transition-colors"
                  >
                    <Armchair className="w-3.5 h-3.5 mb-0.5" />
                    <span>{s.seatNumber.split('-')[1] || s.seatNumber}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="text-center text-[10px] text-slate-400 font-bold uppercase">
              Click any vacant seat above to immediately allot it to {selectedBookingForSeat.userName}.
            </div>
          </div>
        </div>
      )}

      {/* Details Modal */}
      {selectedBookingForDetails && (
        <div className="fixed inset-0 z-[600] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="w-full max-w-md bg-white rounded-3xl shadow-2xl p-6 relative border border-slate-200 space-y-4">
            <button
              type="button"
              onClick={() => setSelectedBookingForDetails(null)}
              className="absolute top-4 right-4 p-1.5 rounded-full hover:bg-slate-100 text-slate-400 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <h3 className="text-base font-black uppercase text-slate-900">Pass Details</h3>

            <div className="bg-slate-50 p-4 rounded-2xl text-xs space-y-2">
              <div className="flex justify-between">
                <span className="text-slate-500 uppercase font-bold text-[10px]">Member</span>
                <span className="font-black text-slate-900">{selectedBookingForDetails.userName} ({selectedBookingForDetails.userPhone})</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500 uppercase font-bold text-[10px]">Category</span>
                <span className={`font-black ${selectedBookingForDetails.passType === 'FLOATING' || !selectedBookingForDetails.seatId || selectedBookingForDetails.seatId === 'PENDING' ? 'text-emerald-700' : 'text-indigo-700'}`}>
                  {selectedBookingForDetails.passType === 'FLOATING' || !selectedBookingForDetails.seatId || selectedBookingForDetails.seatId === 'PENDING'
                    ? '🚀 Floating Roaming Pass (बिना सीट)'
                    : `🪑 Seat #${selectedBookingForDetails.seatId}`}
                </span>
              </div>
              {selectedBookingForDetails.studyZone && (
                <div className="flex justify-between">
                  <span className="text-slate-500 uppercase font-bold text-[10px]">Study Zone</span>
                  <span className="font-bold text-slate-800">{selectedBookingForDetails.studyZone}</span>
                </div>
              )}
              <div className="flex justify-between">
                <span className="text-slate-500 uppercase font-bold text-[10px]">Amount</span>
                <span className="font-black text-slate-900 font-mono">₹{selectedBookingForDetails.totalAmount} ({selectedBookingForDetails.totalDays} Days)</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500 uppercase font-bold text-[10px]">Payment Mode</span>
                <span className="font-bold text-slate-700">{selectedBookingForDetails.paymentMode}</span>
              </div>
              {selectedBookingForDetails.transactionId && (
                <div className="flex justify-between">
                  <span className="text-slate-500 uppercase font-bold text-[10px]">UTR No.</span>
                  <span className="font-mono text-slate-800">{selectedBookingForDetails.transactionId}</span>
                </div>
              )}
            </div>

            {selectedBookingForDetails.status === 'PENDING' && (
              <div className="grid grid-cols-2 gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => handleApprove(selectedBookingForDetails)}
                  className="py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black uppercase cursor-pointer"
                >
                  Approve Pass
                </button>
                <button
                  type="button"
                  onClick={() => handleReject(selectedBookingForDetails)}
                  className="py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-black uppercase cursor-pointer"
                >
                  Reject Pass
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Confirmation Modal */}
      {showConfirmModal && (
        <div className="fixed inset-0 z-[700] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="w-full max-w-sm bg-white rounded-3xl shadow-2xl p-6 text-center space-y-4 border border-slate-200">
            <div className="w-14 h-14 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center mx-auto font-black shadow-xs">
              <ShieldCheck className="w-7 h-7" />
            </div>
            <div>
              <h3 className="text-lg font-black uppercase text-slate-900">Confirm Booking?</h3>
              <p className="text-xs text-slate-500 mt-1">
                Pass for <strong>{effectiveMember.name}</strong> ({bookingPassType === 'FLOATING' ? 'Floating Pass / बिना सीट' : `Seat #${selectedSeat}`}). Total payable amount is <strong>₹{totalAmount}</strong> for {selectedDates.length} days.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowConfirmModal(false)}
                className="py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-black uppercase cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={executeBooking}
                className="py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-black uppercase cursor-pointer shadow-xs"
              >
                Yes, Submit
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Approve Confirm Modal */}
      {showApproveConfirm && (
        <div className="fixed inset-0 z-[700] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="w-full max-w-sm bg-white rounded-3xl shadow-2xl p-6 text-center space-y-4 border border-slate-200">
            <div className="w-14 h-14 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto font-black shadow-xs">
              <CheckCircle2 className="w-7 h-7" />
            </div>
            <div>
              <h3 className="text-lg font-black uppercase text-slate-900">Approve Booking</h3>
              <p className="text-xs text-slate-500 mt-1">
                Confirm receipt and activate pass for <strong>{showApproveConfirm.userName}</strong> (₹{showApproveConfirm.totalAmount}).
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowApproveConfirm(null)}
                className="py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-black uppercase cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={executeApprove}
                className="py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black uppercase cursor-pointer shadow-xs"
              >
                Approve
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Reject Confirm Modal */}
      {showRejectConfirm && (
        <div className="fixed inset-0 z-[700] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="w-full max-w-sm bg-white rounded-3xl shadow-2xl p-6 text-center space-y-4 border border-slate-200">
            <div className="w-14 h-14 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center mx-auto font-black shadow-xs">
              <AlertCircle className="w-7 h-7" />
            </div>
            <div>
              <h3 className="text-lg font-black uppercase text-slate-900">Reject Booking</h3>
              <p className="text-xs text-slate-500 mt-1">
                Mark request for <strong>{showRejectConfirm.userName}</strong> as rejected.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowRejectConfirm(null)}
                className="py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-black uppercase cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={executeReject}
                className="py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-black uppercase cursor-pointer shadow-xs"
              >
                Reject
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Member Selection Modal (Staff Only) */}
      {isStaff && isMemberSelectModalOpen && (
        <div className="fixed inset-0 z-[999] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="w-full max-w-lg bg-white rounded-3xl shadow-2xl p-6 border border-slate-200 space-y-4 max-h-[80vh] flex flex-col">
            <div className="flex justify-between items-center border-b border-slate-100 pb-3">
              <h3 className="text-base font-black uppercase text-slate-900">Select Member</h3>
              <button
                type="button"
                onClick={() => setIsMemberSelectModalOpen(false)}
                className="p-1 rounded-full hover:bg-slate-100 text-slate-400 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={memberSearchQuery}
                onChange={(e) => setMemberSearchQuery(e.target.value)}
                placeholder="Search member by name or phone..."
                className="w-full pl-9 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold outline-none focus:bg-white focus:border-amber-500"
                autoFocus
              />
            </div>

            <div className="flex-1 overflow-y-auto space-y-1.5 p-1">
              {users
                .filter(u => {
                  const q = memberSearchQuery.toLowerCase();
                  return String(u.name || '').toLowerCase().includes(q) || String(u.phone || '').includes(q);
                })
                .map(u => (
                  <button
                    key={u.id}
                    type="button"
                    onClick={() => {
                      setSelectedMemberId(u.id);
                      setIsMemberSelectModalOpen(false);
                      setMemberSearchQuery('');
                      setIsWalkInGuest(false);
                    }}
                    className={`w-full p-3 rounded-2xl border text-left flex items-center justify-between transition-colors cursor-pointer ${
                      selectedMemberId === u.id && !isWalkInGuest
                        ? 'bg-amber-50 border-amber-300'
                        : 'bg-white hover:bg-slate-50 border-slate-200'
                    }`}
                  >
                    <div>
                      <span className="font-black text-xs text-slate-900 block">{u.name}</span>
                      <span className="text-[10px] text-slate-400 font-mono">{u.phone}</span>
                    </div>
                    {selectedMemberId === u.id && !isWalkInGuest && <Check className="w-4 h-4 text-amber-600" />}
                  </button>
                ))}
            </div>
          </div>
        </div>
      )}

    </div>
  );
};

export default FlexibleBookingSystem;
