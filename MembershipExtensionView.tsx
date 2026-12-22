import React, { useState, useMemo, useEffect } from 'react';
import { 
  Calendar, Clock, IndianRupee, Send, CheckCircle2, 
  AlertCircle, Loader2, MessageSquare, ArrowRight,
  ShieldCheck, Zap, Info, History, CreditCard, Banknote, User as UserIcon,
  AlertTriangle, Lock, Copy, Check, QrCode, Phone, Sparkles, RefreshCw,
  ChevronRight, CalendarDays, Armchair, Tag
} from 'lucide-react';
import { User, Booking, AppSettings, Seat, AdminConfig, ExtensionRequest } from './types';
import { Card, Button, Badge, AppTheme, AlertDialog, DialogType } from './UI';
import { MockDb } from './services/mockDb';
import OfflineQrImg from './src/components/OfflineQrImg';

interface MembershipExtensionViewProps {
  user: User;
  bookings: Booking[];
  appSettings: AppSettings | null;
  theme: AppTheme;
  onUpdate: () => Promise<void>;
  seats: Seat[];
}

const PRESET_DURATIONS = [
  { label: '+1 Day', days: 1, desc: 'Single Day Pass', popular: false },
  { label: '+3 Days', days: 3, desc: 'Sprint / Weekend', popular: false },
  { label: '+7 Days', days: 7, desc: '1 Week Extension', popular: false },
  { label: '+15 Days', days: 15, desc: 'Half-Month', popular: false },
  { label: '+30 Days', days: 30, desc: '1 Month Full Renewal', popular: true },
  { label: '+60 Days', days: 60, desc: '2 Months Extended', popular: false },
  { label: '+90 Days', days: 90, desc: 'Quarterly (3 Months)', popular: false },
];

const MembershipExtensionView: React.FC<MembershipExtensionViewProps> = ({ 
  user, bookings, appSettings, theme, onUpdate, seats 
}) => {
  const [days, setDays] = useState<number>(30);
  const [extensionType, setExtensionType] = useState<'TEMPORARY' | 'PERMANENT'>('PERMANENT');
  const [paymentMode, setPaymentMode] = useState<'CASH' | 'ONLINE'>('ONLINE');
  const [paymentName, setPaymentName] = useState<string>(user.name || '');
  const [transactionTime, setTransactionTime] = useState<string>('');
  const [selectedUpiId, setSelectedUpiId] = useState<string>('');
  const [allRequests, setAllRequests] = useState<ExtensionRequest[]>([]);
  const [allBookings, setAllBookings] = useState<Booking[]>([]);
  const [upiReference, setUpiReference] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(false);
  const [whatsappSent, setWhatsappSent] = useState<boolean>(false);
  const [copiedUpi, setCopiedUpi] = useState<boolean>(false);
  const [activeTab, setActiveTab] = useState<'EXTEND' | 'HISTORY'>('EXTEND');

  const [dialogConfig, setDialogConfig] = useState<{ 
    isOpen: boolean; 
    type: DialogType; 
    title: string; 
    message: string; 
    onConfirm?: () => void; 
  }>({
    isOpen: false, type: 'INFO', title: '', message: ''
  });

  const getISTTime = () => {
    try {
      return new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Asia/Kolkata',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false
      }).format(new Date());
    } catch (e) {
      const now = new Date();
      const offset = 5.5 * 60 * 60 * 1000;
      const istDate = new Date(now.getTime() + offset);
      const hours = String(istDate.getUTCHours()).padStart(2, '0');
      const minutes = String(istDate.getUTCMinutes()).padStart(2, '0');
      return `${hours}:${minutes}`;
    }
  };

  useEffect(() => {
    setTransactionTime(getISTTime());
    onUpdate().then(() => {
      setAllRequests(MockDb.getExtensionRequests());
      setAllBookings(MockDb.getBookings());
    });
  }, []);

  const adminConfigs = useMemo(() => MockDb.getAdminConfigs(), []);
  
  // Find active booking for user
  const activeBooking = useMemo(() => {
    return bookings
      .filter(b => b.userId === user.id && (b.status === 'APPROVED' || b.status === 'COMING_SOON'))
      .sort((a, b) => new Date(b.endDate).getTime() - new Date(a.endDate).getTime())[0];
  }, [bookings, user.id]);

  // Find assigned seat info
  const assignedSeat = useMemo(() => {
    if (!activeBooking) return null;
    return seats.find(s => s.id === activeBooking.seatId || s.seatNumber === activeBooking.seatId);
  }, [activeBooking, seats]);

  // UPI Options Setup
  const upiOptions = useMemo(() => {
    const options: { id: string; name: string; upiId: string; phone?: string; roleText: string }[] = [];
    
    // 1. Owner UPI
    if (appSettings?.owner_upi_id) {
      options.push({
        id: 'OWNER',
        name: appSettings.app_name ? `${appSettings.app_name} (Main Desk)` : 'Central Library Desk',
        upiId: appSettings.owner_upi_id,
        phone: appSettings.owner_contact_phone,
        roleText: 'Primary Merchant'
      });
    }

    // 2. Admin UPI (if assigned to cabin)
    if (assignedSeat && assignedSeat.cabinId) {
      const assignedAdmin = adminConfigs.find(ac => 
        ac.status === 'ACTIVE' && ac.assignedCabins && ac.assignedCabins.includes(assignedSeat.cabinId)
      );
      if (assignedAdmin && assignedAdmin.upiId && assignedAdmin.upiId !== appSettings?.owner_upi_id) {
        options.push({
          id: assignedAdmin.userId || assignedAdmin.id,
          name: `Cabin Admin (${assignedAdmin.name})`,
          upiId: assignedAdmin.upiId,
          phone: assignedAdmin.phone,
          roleText: `${assignedSeat.cabinId} In-charge`
        });
      }
    }

    // 3. Fallback to active admin configs
    adminConfigs.filter(ac => ac.status === 'ACTIVE' && ac.upiId).forEach(ac => {
      if (!options.some(o => o.upiId === ac.upiId)) {
        options.push({
          id: ac.id,
          name: `${ac.name} (${ac.role})`,
          upiId: ac.upiId,
          phone: ac.phone,
          roleText: 'Authorized Admin'
        });
      }
    });

    return options;
  }, [assignedSeat, adminConfigs, appSettings]);

  useEffect(() => {
    if (upiOptions.length > 0 && !selectedUpiId) {
      setSelectedUpiId(upiOptions[0].id);
    }
  }, [upiOptions, selectedUpiId]);

  const selectedUpiOption = useMemo(() => {
    return upiOptions.find(o => o.id === selectedUpiId) || upiOptions[0];
  }, [selectedUpiId, upiOptions]);

  const targetUpiId = selectedUpiOption?.upiId || appSettings?.owner_upi_id || 'super100@upi';

  // Duplicate Check
  const duplicateRequest = useMemo(() => {
    if (paymentMode !== 'ONLINE' || !upiReference || upiReference.length < 6) return null;
    const cleanRef = upiReference.trim();
    
    // Check extension requests
    const extMatch = allRequests.find(r => r.upiReference && String(r.upiReference).trim() === cleanRef);
    if (extMatch) return { name: extMatch.userName, type: 'Extension Request' };
    
    // Check initial bookings
    const bookingMatch = allBookings.find(b => b.upiReference && String(b.upiReference).trim() === cleanRef);
    if (bookingMatch) {
      const uList = MockDb.getUsers();
      const uName = uList.find(u => u.id === bookingMatch.userId)?.name || 'Another User';
      return { name: uName, type: 'Initial Booking' };
    }
    
    return null;
  }, [upiReference, paymentMode, allRequests, allBookings]);

  const isDuplicateId = !!duplicateRequest;

  // Pending request check for this user
  const userPendingRequests = useMemo(() => {
    const uid = String(user.id || '');
    return allRequests.filter(r => String(r.userId || '') === uid && String(r.status || '').toUpperCase() === 'PENDING');
  }, [user.id, allRequests]);

  const hasPendingRequest = userPendingRequests.length > 0;

  // Past user extensions
  const userExtensionHistory = useMemo(() => {
    const uid = String(user.id || '');
    const uPhone = String(user.phone || '').trim();
    return allRequests
      .filter(r => {
        const reqUid = String(r.userId || '');
        const reqPhone = String(r.userPhone || '').trim();
        return reqUid === uid || (uPhone && reqPhone && reqPhone.includes(uPhone));
      })
      .sort((a, b) => new Date(b.timestamp || 0).getTime() - new Date(a.timestamp || 0).getTime());
  }, [user.id, user.phone, allRequests]);

  const isInvalidUpi = useMemo(() => {
    if (paymentMode !== 'ONLINE' || !upiReference) return false;
    return upiReference.length > 0 && upiReference.length !== 12;
  }, [upiReference, paymentMode]);

  const formatTimeWithAMPM = (timeStr: string) => {
    if (!timeStr) return '';
    try {
      const [hours, minutes] = timeStr.split(':');
      const h = parseInt(hours);
      const ampm = h >= 12 ? 'PM' : 'AM';
      const displayH = h % 12 || 12;
      return `${displayH}:${minutes} ${ampm}`;
    } catch (e) { return timeStr; }
  };

  // Pricing calculation
  const extensionRate = extensionType === 'PERMANENT' 
    ? (appSettings?.extensionPermRate || 25) 
    : (appSettings?.extensionTempRate || 15);
  
  const amount = days * extensionRate;

  // Calculate new end date
  const dateCalculation = useMemo(() => {
    if (!activeBooking || !activeBooking.endDate) {
      const today = new Date();
      const nextDay = new Date(today);
      nextDay.setDate(nextDay.getDate() + days);
      return {
        currentEndStr: 'No Active Date',
        newEndStr: nextDay.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }),
        newEndDateIso: nextDay.toISOString().split('T')[0],
        daysRemaining: 0,
        isExpired: false
      };
    }

    const currentEnd = new Date(activeBooking.endDate);
    const now = new Date();
    const diffTime = currentEnd.getTime() - now.getTime();
    const daysRemaining = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    const isExpired = daysRemaining < 0;

    // If already expired, start extension from today, otherwise from current end date
    const baseDate = isExpired ? new Date() : new Date(currentEnd);
    const nextEnd = new Date(baseDate);
    nextEnd.setDate(nextEnd.getDate() + days);

    return {
      currentEndStr: currentEnd.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }),
      newEndStr: nextEnd.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }),
      newEndDateIso: nextEnd.toISOString().split('T')[0],
      daysRemaining,
      isExpired
    };
  }, [activeBooking, days]);

  const handleCopyUpi = () => {
    if (!targetUpiId) return;
    navigator.clipboard.writeText(targetUpiId);
    setCopiedUpi(true);
    setTimeout(() => setCopiedUpi(false), 2500);
  };

  // Generate UPI QR payload
  const upiQrValue = useMemo(() => {
    return `upi://pay?pa=${encodeURIComponent(targetUpiId)}&pn=${encodeURIComponent(appSettings?.app_name || 'Super100Library')}&am=${amount}&cu=INR&tn=MembershipExtend-${user.name?.replace(/\s+/g, '')}`;
  }, [targetUpiId, amount, appSettings?.app_name, user.name]);

  const handleWhatsAppDispatch = () => {
    if (!activeBooking || !appSettings) return;

    const libraryTitle = appSettings.app_name || 'Super 100 Central Library';
    const cleanOwnerPhone = (selectedUpiOption?.phone || appSettings.owner_contact_phone || '').replace(/\D/g, '');

    const message = 
`🏛️ *MEMBERSHIP EXTENSION REQUEST*
*${libraryTitle}*
━━━━━━━━━━━━━━━━━━━━━━━━━━
👤 *STUDENT / MEMBER DETAILS*
• Name: *${user.name}*
• Phone: *${user.phone || '-'}*
• Assigned Seat: *#${assignedSeat?.seatNumber || activeBooking.seatId || 'N/A'} (${assignedSeat?.cabinId || 'General'})*
• Extension Nature: *${extensionType === 'PERMANENT' ? 'Permanent Seat Renewal' : 'Temporary Pass'}*

📅 *MEMBERSHIP EXTENSION PERIOD*
• Current End Date: *${dateCalculation.currentEndStr}*
• Extended Days: *+${days} Days*
• New Projected End Date: *${dateCalculation.newEndStr}*

💰 *PAYMENT & TRANSACTION*
• Total Payable: *₹${amount}* (Rate: ₹${extensionRate}/day)
• Payment Mode: *${paymentMode}*
${paymentMode === 'ONLINE' ? `• Paid By: *${paymentName}*\n• UPI Ref / UTR: *${upiReference}*\n• Transaction Time: *${formatTimeWithAMPM(transactionTime)}*\n• Paid To: *${targetUpiId}*` : '• Payment: *Cash at Desk*'}
━━━━━━━━━━━━━━━━━━━━━━━━━━
🙏 _Please verify the payment and approve my extension in the portal._`;

    const encoded = encodeURIComponent(message);
    window.open(`https://wa.me/${cleanOwnerPhone.startsWith('91') ? cleanOwnerPhone : '91' + cleanOwnerPhone}?text=${encoded}`, '_blank');
    setWhatsappSent(true);
  };

  const handleSubmit = async () => {
    if (paymentMode === 'ONLINE') {
      if (!paymentName || !transactionTime || !upiReference || upiReference.length !== 12) {
        setDialogConfig({
          isOpen: true,
          type: 'ERROR',
          title: 'Incomplete Payment Details',
          message: 'Please provide valid payment details. UPI Reference / UTR number must be exactly 12 digits.'
        });
        return;
      }
    }

    if (isDuplicateId) {
      setDialogConfig({
        isOpen: true,
        type: 'ERROR',
        title: 'Duplicate Transaction Detected',
        message: 'This UPI Reference / Transaction ID is already recorded in the system. Please verify and enter your unique transaction reference.'
      });
      return;
    }

    if (!whatsappSent) {
      setDialogConfig({
        isOpen: true,
        type: 'CONFIRM',
        title: 'WhatsApp Dispatch Recommended',
        message: 'Have you dispatched your extension details to the management on WhatsApp for fast verification? Click Proceed to continue.',
        onConfirm: () => executeSubmission()
      });
      return;
    }

    executeSubmission();
  };

  const executeSubmission = async () => {
    if (!activeBooking) return;
    setLoading(true);

    try {
      await MockDb.createExtensionRequest({
        userId: user.id,
        userName: user.name,
        userPhone: user.phone,
        currentEndDate: activeBooking.endDate,
        extendedDays: days,
        newEndDate: dateCalculation.newEndDateIso,
        amount: amount,
        extensionType,
        memberstypetp: extensionType,
        paymentMode,
        paymentName: paymentMode === 'ONLINE' ? paymentName : undefined,
        transactionTime: paymentMode === 'ONLINE' ? `${MockDb.getISTDate().split('T')[0]}T${transactionTime}:00.000Z` : undefined,
        upiReference: paymentMode === 'ONLINE' ? upiReference : undefined
      });
      
      setDialogConfig({
        isOpen: true,
        type: 'SUCCESS',
        title: 'Extension Request Submitted! 🎉',
        message: `Your request to extend membership by ${days} days (Total: ₹${amount}) has been submitted successfully. The admin will verify and activate it shortly.`
      });
      
      await onUpdate();
      setAllRequests(MockDb.getExtensionRequests());
      setWhatsappSent(false);
      setUpiReference('');
      setActiveTab('HISTORY');
    } catch (err) {
      console.error('Extension submit error', err);
      setDialogConfig({
        isOpen: true,
        type: 'ERROR',
        title: 'Submission Failed',
        message: 'Failed to submit extension request. Please try again or contact management desk.'
      });
    } finally {
      setLoading(false);
    }
  };

  // Lock Screen Check
  if (appSettings?.gov?.extensionRequestPageLock) {
    return (
      <div className="py-16 text-center space-y-5 px-4 animate-in fade-in zoom-in-95">
        <div className="w-20 h-20 bg-rose-500/10 text-rose-600 rounded-3xl flex items-center justify-center mx-auto shadow-xl border border-rose-200">
          <Lock className="w-10 h-10" />
        </div>
        <div>
          <h3 className="text-2xl font-black uppercase tracking-tight text-slate-900">Extension Portal Locked</h3>
          <p className="text-xs font-bold text-slate-500 uppercase tracking-widest mt-2 max-w-md mx-auto">
            Online membership extensions are temporarily paused by management. Please visit the library management desk for manual renewal.
          </p>
        </div>
      </div>
    );
  }

  // No Active Booking Check
  if (!activeBooking) {
    return (
      <div className="py-16 text-center space-y-5 px-4 animate-in fade-in">
        <div className="w-20 h-20 bg-blue-500/10 text-blue-600 rounded-3xl flex items-center justify-center mx-auto shadow-xl border border-blue-200">
          <AlertCircle className="w-10 h-10" />
        </div>
        <div>
          <h3 className="text-2xl font-black uppercase tracking-tight text-slate-900">No Active Membership Found</h3>
          <p className="text-xs font-bold text-slate-500 uppercase tracking-widest mt-2 max-w-md mx-auto">
            You must have an active or recently assigned seat to request a validity extension.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-in fade-in duration-300 pb-20 max-w-5xl mx-auto px-2 sm:px-4">
      <AlertDialog 
        config={dialogConfig} 
        onClose={() => setDialogConfig(prev => ({ ...prev, isOpen: false }))} 
        theme={theme} 
      />

      {/* Header Strip & Navigation */}
      <div className="bg-gradient-to-r from-[#001033] via-[#002466] to-[#0B192C] rounded-3xl p-5 sm:p-7 text-white shadow-xl flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-blue-500 to-indigo-600 text-white flex items-center justify-center shadow-lg shrink-0">
            <Zap className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-xl sm:text-2xl font-black tracking-tight uppercase">Extend Membership Pass</h2>
              <span className="px-2 py-0.5 rounded-full bg-blue-400/20 text-blue-300 text-[10px] font-black uppercase border border-blue-400/30">
                PRO Renewal Hub
              </span>
            </div>
            <p className="text-xs text-blue-200 mt-1 flex items-center gap-2 font-medium">
              <span>Student: <strong>{user.name}</strong></span>
              <span>•</span>
              <span>Seat: <strong>#{assignedSeat?.seatNumber || activeBooking.seatId}</strong></span>
              <span>•</span>
              <span>Cabin: <strong>{assignedSeat?.cabinId || 'General'}</strong></span>
            </p>
          </div>
        </div>

        {/* View Switcher */}
        <div className="flex bg-white/10 p-1 rounded-2xl border border-white/15 self-stretch md:self-auto">
          <button
            type="button"
            onClick={() => setActiveTab('EXTEND')}
            className={`flex-1 md:flex-initial px-4 py-2 rounded-xl text-xs font-black uppercase transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
              activeTab === 'EXTEND' 
                ? 'bg-blue-600 text-white shadow-md' 
                : 'text-blue-100 hover:text-white hover:bg-white/5'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>New Extension</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('HISTORY')}
            className={`flex-1 md:flex-initial px-4 py-2 rounded-xl text-xs font-black uppercase transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
              activeTab === 'HISTORY' 
                ? 'bg-blue-600 text-white shadow-md' 
                : 'text-blue-100 hover:text-white hover:bg-white/5'
            }`}
          >
            <History className="w-3.5 h-3.5" />
            <span>History ({userExtensionHistory.length})</span>
          </button>
        </div>
      </div>

      {/* Pending Request Alert */}
      {hasPendingRequest && (
        <div className="p-4 sm:p-5 rounded-2xl bg-amber-500/10 border-2 border-amber-500/30 flex items-center justify-between gap-4 animate-in slide-in-from-top-2">
          <div className="flex items-center gap-3.5">
            <div className="w-10 h-10 rounded-xl bg-amber-500 text-white flex items-center justify-center shrink-0 shadow-md">
              <Clock className="w-5 h-5 animate-pulse" />
            </div>
            <div>
              <h4 className="text-sm font-black text-amber-900 uppercase">Extension Under Verification</h4>
              <p className="text-xs text-amber-800 font-medium mt-0.5">
                You have {userPendingRequests.length} pending request(s) waiting for admin approval.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setActiveTab('HISTORY')}
            className="px-3.5 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-black uppercase shadow-xs transition-colors shrink-0 cursor-pointer"
          >
            View Status
          </button>
        </div>
      )}

      {activeTab === 'HISTORY' ? (
        /* History View */
        <div className="space-y-4">
          <div className="bg-white rounded-3xl p-6 border border-slate-200 shadow-sm">
            <h3 className="text-base font-black text-slate-900 uppercase tracking-wider flex items-center gap-2 mb-4">
              <History className="w-5 h-5 text-blue-600" />
              <span>Past Extension Logs & Status</span>
            </h3>

            {userExtensionHistory.length === 0 ? (
              <div className="text-center py-12 text-slate-400">
                <History className="w-12 h-12 mx-auto mb-2 opacity-30" />
                <p className="text-xs font-bold uppercase">No prior extension requests found.</p>
              </div>
            ) : (
              <div className="space-y-3">
                {userExtensionHistory.map((req, idx) => (
                  <div 
                    key={req.id || idx}
                    className={`p-4 rounded-2xl border flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 transition-all ${
                      req.status === 'APPROVED'
                        ? 'bg-emerald-50/50 border-emerald-200'
                        : req.status === 'REJECTED'
                        ? 'bg-rose-50/50 border-rose-200'
                        : 'bg-amber-50/50 border-amber-200'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <div className={`w-10 h-10 rounded-xl flex items-center justify-center font-black text-xs shrink-0 ${
                        req.status === 'APPROVED' ? 'bg-emerald-600 text-white' : req.status === 'REJECTED' ? 'bg-rose-600 text-white' : 'bg-amber-500 text-white'
                      }`}>
                        +{req.extendedDays}d
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <h5 className="text-xs font-black text-slate-900">
                            Extended by {req.extendedDays} Days (₹{req.amount})
                          </h5>
                          <span className={`text-[10px] px-2 py-0.5 rounded-full font-black uppercase ${
                            req.status === 'APPROVED' ? 'bg-emerald-100 text-emerald-800' : req.status === 'REJECTED' ? 'bg-rose-100 text-rose-800' : 'bg-amber-100 text-amber-800'
                          }`}>
                            {req.status}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          New End Date: <strong>{req.newEndDate ? new Date(req.newEndDate).toLocaleDateString('en-GB') : '-'}</strong> • Mode: <strong>{req.paymentMode || 'CASH'}</strong> {req.upiReference ? `• Ref: ${req.upiReference}` : ''}
                        </p>
                      </div>
                    </div>

                    <div className="text-right text-[11px] text-slate-400 font-mono">
                      {req.timestamp ? new Date(req.timestamp).toLocaleDateString('en-GB') : 'Recently'}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : (
        /* Extension Form View */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          
          {/* Left Column: Plan & Duration Selectors */}
          <div className="lg:col-span-7 space-y-6">
            
            {/* Membership Radar Card */}
            <div className="bg-white rounded-3xl p-5 sm:p-6 border border-slate-200 shadow-sm space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2">
                  <Armchair className="w-5 h-5 text-blue-600" />
                  <span className="text-xs font-black uppercase text-slate-700 tracking-wider">Current Membership Radar</span>
                </div>
                <span className={`px-2.5 py-1 rounded-full text-xs font-black uppercase ${
                  dateCalculation.isExpired 
                    ? 'bg-rose-100 text-rose-700 border border-rose-200' 
                    : dateCalculation.daysRemaining <= 3 
                    ? 'bg-amber-100 text-amber-800 border border-amber-300' 
                    : 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                }`}>
                  {dateCalculation.isExpired ? `Expired (${Math.abs(dateCalculation.daysRemaining)}d ago)` : `Active (${dateCalculation.daysRemaining}d left)`}
                </span>
              </div>

              {/* Timeline Projection Box */}
              <div className="p-4 rounded-2xl bg-gradient-to-r from-blue-50/80 via-indigo-50/50 to-blue-50/80 border border-blue-200 flex items-center justify-between flex-wrap gap-3">
                <div>
                  <span className="text-[10px] font-black uppercase text-slate-500 block">Current Expiry</span>
                  <span className="text-sm font-black text-slate-900">{dateCalculation.currentEndStr}</span>
                </div>
                <div className="flex items-center gap-1.5 text-blue-600">
                  <div className="px-2 py-0.5 rounded-full bg-blue-600 text-white text-[10px] font-black">
                    +{days} Days
                  </div>
                  <ArrowRight className="w-4 h-4 text-blue-600 animate-pulse" />
                </div>
                <div className="text-right">
                  <span className="text-[10px] font-black uppercase text-emerald-700 block">Projected New Expiry</span>
                  <span className="text-sm font-black text-emerald-700">{dateCalculation.newEndStr}</span>
                </div>
              </div>

              {/* Extension Type Selection */}
              <div>
                <label className="text-[10px] font-black uppercase tracking-wider text-slate-500 block mb-2">
                  1. Extension Nature & Category
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setExtensionType('PERMANENT')}
                    className={`p-3.5 rounded-2xl border-2 text-left transition-all cursor-pointer relative ${
                      extensionType === 'PERMANENT'
                        ? 'border-blue-600 bg-blue-50/60 shadow-xs'
                        : 'border-slate-200 hover:border-slate-300 bg-white'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <ShieldCheck className={`w-4 h-4 ${extensionType === 'PERMANENT' ? 'text-blue-600' : 'text-slate-400'}`} />
                        <span className="text-xs font-black text-slate-900 uppercase">Permanent Seat</span>
                      </div>
                      {extensionType === 'PERMANENT' && <CheckCircle2 className="w-4 h-4 text-blue-600" />}
                    </div>
                    <p className="text-[10px] text-slate-500 font-bold mt-1">
                      Retain Dedicated Seat #{assignedSeat?.seatNumber || activeBooking.seatId}
                    </p>
                    <span className="text-[10px] font-black text-blue-700 font-mono mt-0.5 block">
                      ₹{appSettings?.extensionPermRate || 25} / Day
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setExtensionType('TEMPORARY')}
                    className={`p-3.5 rounded-2xl border-2 text-left transition-all cursor-pointer relative ${
                      extensionType === 'TEMPORARY'
                        ? 'border-blue-600 bg-blue-50/60 shadow-xs'
                        : 'border-slate-200 hover:border-slate-300 bg-white'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Clock className={`w-4 h-4 ${extensionType === 'TEMPORARY' ? 'text-blue-600' : 'text-slate-400'}`} />
                        <span className="text-xs font-black text-slate-900 uppercase">Floating Pass</span>
                      </div>
                      {extensionType === 'TEMPORARY' && <CheckCircle2 className="w-4 h-4 text-blue-600" />}
                    </div>
                    <p className="text-[10px] text-slate-500 font-bold mt-1">
                      Flexible Floating Library Access
                    </p>
                    <span className="text-[10px] font-black text-blue-700 font-mono mt-0.5 block">
                      ₹{appSettings?.extensionTempRate || 15} / Day
                    </span>
                  </button>
                </div>
              </div>

              {/* Duration Presets */}
              <div>
                <label className="text-[10px] font-black uppercase tracking-wider text-slate-500 block mb-2">
                  2. Quick Select Duration Presets
                </label>
                <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                  {PRESET_DURATIONS.map((preset) => (
                    <button
                      key={preset.days}
                      type="button"
                      onClick={() => setDays(preset.days)}
                      className={`p-2.5 rounded-xl border text-center transition-all cursor-pointer relative ${
                        days === preset.days
                          ? 'border-blue-600 bg-blue-600 text-white shadow-xs font-black'
                          : 'border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-800'
                      }`}
                    >
                      {preset.popular && (
                        <span className="absolute -top-1.5 -right-1 px-1.5 py-0.2 bg-amber-400 text-slate-950 font-black text-[8px] rounded-full uppercase">
                          Popular
                        </span>
                      )}
                      <span className="text-xs font-black block">{preset.label}</span>
                      <span className={`text-[9px] block ${days === preset.days ? 'text-blue-100' : 'text-slate-500'}`}>
                        {preset.desc}
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Interactive Stepper & Slider */}
              <div className="pt-2 border-t border-slate-100">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[10px] font-black uppercase tracking-wider text-slate-500">
                    Custom Duration Stepper
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setDays(Math.max(1, days - 1))}
                      className="w-7 h-7 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-black flex items-center justify-center cursor-pointer"
                    >
                      -
                    </button>
                    <span className="px-3 py-1 bg-blue-50 border border-blue-200 rounded-lg text-xs font-black text-blue-900 font-mono">
                      {days} Days
                    </span>
                    <button
                      type="button"
                      onClick={() => setDays(Math.min(90, days + 1))}
                      className="w-7 h-7 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-black flex items-center justify-center cursor-pointer"
                    >
                      +
                    </button>
                  </div>
                </div>

                <input
                  type="range"
                  min="1"
                  max="90"
                  value={days}
                  onChange={(e) => setDays(parseInt(e.target.value))}
                  className="w-full h-2 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-blue-600"
                />
                <div className="flex justify-between text-[10px] text-slate-400 font-mono font-bold mt-1">
                  <span>1 Day</span>
                  <span>30 Days (1M)</span>
                  <span>60 Days (2M)</span>
                  <span>90 Days (3M)</span>
                </div>
              </div>

            </div>

          </div>

          {/* Right Column: Checkout & Payment Section */}
          <div className="lg:col-span-5 space-y-6">
            
            {/* Invoice & Payment Card */}
            <div className="bg-white rounded-3xl p-5 sm:p-6 border border-slate-200 shadow-sm space-y-5">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h4 className="text-xs font-black uppercase text-slate-700 tracking-wider flex items-center gap-1.5">
                  <CreditCard className="w-4 h-4 text-emerald-600" />
                  <span>Extension Bill & Checkout</span>
                </h4>
                <div className="text-right">
                  <span className="text-xl font-black text-slate-900 font-mono">₹{amount}</span>
                </div>
              </div>

              {/* Payment Mode Selector */}
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setPaymentMode('ONLINE')}
                  className={`p-3 rounded-2xl border-2 flex items-center justify-center gap-2 transition-all cursor-pointer ${
                    paymentMode === 'ONLINE'
                      ? 'border-blue-600 bg-blue-50 text-blue-900 font-black shadow-2xs'
                      : 'border-slate-200 hover:border-slate-300 text-slate-600 bg-white'
                  }`}
                >
                  <CreditCard className="w-4 h-4" />
                  <span className="text-xs uppercase font-black">UPI Online (QR)</span>
                </button>

                <button
                  type="button"
                  onClick={() => setPaymentMode('CASH')}
                  className={`p-3 rounded-2xl border-2 flex items-center justify-center gap-2 transition-all cursor-pointer ${
                    paymentMode === 'CASH'
                      ? 'border-blue-600 bg-blue-50 text-blue-900 font-black shadow-2xs'
                      : 'border-slate-200 hover:border-slate-300 text-slate-600 bg-white'
                  }`}
                >
                  <Banknote className="w-4 h-4" />
                  <span className="text-xs uppercase font-black">Cash at Desk</span>
                </button>
              </div>

              {/* Online UPI Details Form */}
              {paymentMode === 'ONLINE' ? (
                <div className="space-y-4 animate-in fade-in">
                  
                  {/* Dynamic QR Code Box */}
                  <div className="p-4 rounded-2xl bg-gradient-to-br from-slate-900 to-[#0B192C] text-white space-y-3">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-[10px] font-black uppercase tracking-wider text-blue-300">Scan & Pay via any UPI App</p>
                        <p className="text-base font-black text-white">Amount: ₹{amount}</p>
                      </div>
                      <div className="px-2 py-1 rounded bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 text-[10px] font-black uppercase">
                        Instant QR
                      </div>
                    </div>

                    <div className="flex items-center justify-center p-2 bg-white rounded-2xl shadow-inner max-w-[160px] mx-auto">
                      <OfflineQrImg 
                        value={upiQrValue} 
                        size={240}
                        margin={1}
                        alt="UPI QR Code"
                        className="w-36 h-36 object-contain"
                      />
                    </div>

                    {/* Copy UPI Bar */}
                    <div className="flex items-center justify-between p-2.5 rounded-xl bg-white/10 border border-white/15 text-xs">
                      <span className="font-mono text-[11px] text-blue-200 truncate">{targetUpiId}</span>
                      <button
                        type="button"
                        onClick={handleCopyUpi}
                        className="px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-[10px] font-black uppercase flex items-center gap-1 cursor-pointer shrink-0 transition-colors"
                      >
                        {copiedUpi ? <Check className="w-3 h-3 text-emerald-300" /> : <Copy className="w-3 h-3" />}
                        <span>{copiedUpi ? 'Copied' : 'Copy'}</span>
                      </button>
                    </div>
                  </div>

                  {/* Payment Inputs */}
                  <div className="space-y-3 text-xs">
                    <div>
                      <label className="text-[10px] font-black uppercase text-slate-500 block mb-1">
                        Payer Name on UPI App <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="text"
                        value={paymentName}
                        onChange={(e) => setPaymentName(e.target.value)}
                        placeholder="e.g. Rahul Sharma"
                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-slate-50 text-slate-900 font-bold focus:bg-white focus:border-blue-600 outline-none"
                      />
                    </div>

                    <div>
                      <label className="text-[10px] font-black uppercase text-slate-500 block mb-1">
                        12-Digit UPI Ref / UTR No. <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="text"
                        maxLength={12}
                        value={upiReference}
                        onChange={(e) => setUpiReference(e.target.value.replace(/\D/g, ''))}
                        placeholder="Enter 12-digit UTR from receipt"
                        className={`w-full px-3.5 py-2.5 rounded-xl border font-mono font-bold outline-none ${
                          isDuplicateId || isInvalidUpi 
                            ? 'border-rose-500 bg-rose-50 text-rose-900' 
                            : 'border-slate-300 bg-slate-50 text-slate-900 focus:bg-white focus:border-blue-600'
                        }`}
                      />
                      {isDuplicateId && (
                        <p className="text-[10px] text-rose-600 font-bold mt-1 flex items-center gap-1">
                          <AlertTriangle className="w-3 h-3" /> Duplicate UTR! Used by {duplicateRequest?.name}
                        </p>
                      )}
                      {isInvalidUpi && (
                        <p className="text-[10px] text-rose-600 font-bold mt-1">
                          Must be exactly 12 digits ({upiReference.length}/12)
                        </p>
                      )}
                    </div>

                    <div>
                      <label className="text-[10px] font-black uppercase text-slate-500 block mb-1">
                        Transaction Time <span className="text-rose-500">*</span>
                      </label>
                      <div className="flex gap-2">
                        <input
                          type="time"
                          value={transactionTime}
                          onChange={(e) => setTransactionTime(e.target.value)}
                          className="flex-1 px-3.5 py-2 rounded-xl border border-slate-300 bg-slate-50 text-slate-900 font-bold outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => setTransactionTime(getISTTime())}
                          className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-black uppercase cursor-pointer"
                        >
                          Now
                        </button>
                      </div>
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
                    Submit your request and hand over <strong>₹{amount}</strong> cash to the desk manager. Your validity will be updated once payment is collected.
                  </p>
                </div>
              )}

              {/* Action Buttons */}
              <div className="space-y-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={handleWhatsAppDispatch}
                  className={`w-full py-3 rounded-2xl text-xs font-black uppercase tracking-wider flex items-center justify-center gap-2 transition-all cursor-pointer shadow-xs ${
                    whatsappSent
                      ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                      : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                  }`}
                >
                  <MessageSquare className="w-4 h-4" />
                  <span>{whatsappSent ? 'Details Sent to Owner ✓' : 'Dispatch via WhatsApp (Step 1)'}</span>
                </button>

                <button
                  type="button"
                  onClick={handleSubmit}
                  disabled={loading || isDuplicateId || (paymentMode === 'ONLINE' && upiReference.length !== 12)}
                  className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white text-xs font-black uppercase tracking-wider flex items-center justify-center gap-2 transition-all shadow-md cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                  <span>Submit Extension Request (₹{amount})</span>
                </button>
              </div>

            </div>

          </div>

        </div>
      )}

    </div>
  );
};

export default MembershipExtensionView;
