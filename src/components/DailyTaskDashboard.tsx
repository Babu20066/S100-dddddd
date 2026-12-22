import React, { useState, useMemo, useEffect, useCallback } from 'react';
import { 
  Phone, MessageSquare, Clock, CheckCircle2, AlertCircle, 
  Search, Filter, Calendar, Users, Armchair, Coins, Receipt,
  CheckSquare, Square, Plus, Trash2, ArrowRight, ExternalLink,
  ChevronRight, ChevronDown, ChevronUp, RefreshCw, Sparkles, AlertTriangle, UserCheck,
  TrendingUp, Download, Eye, PhoneCall, MessageCircle, FileText,
  DollarSign, Activity, Sun, Moon, Shield, Check, X, UserPlus,
  Zap, ArrowUpRight, Grid, Layers, User as UserIcon,
  Bell, BellOff, BellRing, CheckCheck, RotateCcw, Radio
} from 'lucide-react';
import { User, Booking, Seat, AppSettings, ReceiptBook, Role, SeatStatus, SeatHistory } from '../../types';
import {
  StaffDailyRoutineTask,
  computeStaffDailyTaskSummary,
  markTaskNotificationsSeen,
  resetSeenTaskNotifications,
  isTaskNotificationsMuted,
  setTaskNotificationsMuted,
  showPwaNativeNotification,
  registerBackgroundTaskSync,
  emitTaskNotificationsUpdated,
  TASK_NOTIFS_UPDATED_EVENT
} from '../services/taskNotificationEngine';
import { NotificationService } from '../../services/notificationService';
import { Card, AppTheme, formatIST, Badge } from '../../UI';
import { MockDb } from '../../services/mockDb';
import { formatCleanSeatNumber } from '../utils/seatHelper';
import { formatRawINR } from '../utils/currencyHelper';
import {
  getBookingPaidAmount,
  getBookingTotalFee,
  getBookingDueAmount,
  getTodayISTStr,
  toISTDateStr,
  isBookingCancelledOrRejected,
  buildMemberRenewalIndex
} from '../utils/bookingHelper';
import { openWhatsAppDirect } from '../utils/whatsappHelper';
import ReceiptModal from '../../ReceiptModal';
import { safeHtml2Jpg } from '../utils/pdfExportHelper';
import { SeatAssignModal } from './SeatAssignModal';
import { convertGoogleDriveUrlToDirect } from '../utils/studentPhotoHelper';
import { openStudentPhotoLightbox } from './StudentPhotoLightboxModal';
import {
  ExpiryOutreachRecord,
  OutreachStatus,
  OutreachTemplateId,
  OUTREACH_UPDATED_EVENT,
  loadAllOutreachLogs,
  recordOutreachMessage,
  recordOutreachCall,
  resetOutreachRecord,
  formatExpiryOutreachMessage
} from '../utils/expiryOutreachHelper';

interface DailyTaskDashboardProps {
  theme: AppTheme;
  users: User[];
  bookings: Booking[];
  seats: Seat[];
  appSettings: AppSettings | null;
  receiptBooks?: ReceiptBook[];
  currentUser: User;
  onRefresh: () => void;
  setActiveTab?: (tab: string) => void;
  onOpenRenewal?: (booking: Booking, user: User) => void;
  seatHistory?: SeatHistory[];
  pmSeatHistory?: any[];
}

type RoutineTask = StaffDailyRoutineTask;

export interface VacantSeatData {
  seat: Seat;
  cleanSeatNumber: string;
  cabin: string;
  cabinId: string;
  isExpiredInLast7Days: boolean;
  daysAgo?: number;
  lastExpiredBooking?: Booking;
  lastExpiredMember?: User;
  lastExpiredDateStr?: string;
  futureBooking?: Booking;
  futureMember?: User;
  hasFutureBooking: boolean;
  latestSeatHistoryLog?: SeatHistory;
  seatHistoryTrail?: SeatHistory[];
}

export const DailyTaskDashboard: React.FC<DailyTaskDashboardProps> = ({
  theme,
  users,
  bookings,
  seats,
  appSettings,
  receiptBooks = [],
  currentUser,
  onRefresh,
  setActiveTab,
  onOpenRenewal,
  seatHistory = [],
  pmSeatHistory = []
}) => {
  const isRoyal = theme === 'ROYAL';
  const isLuxury = theme === 'LUXURY';
  const isDark = theme === 'DARK' || isRoyal || isLuxury;

  const [activeSubTab, setActiveSubTab] = useState<'EXPIRED' | 'VACANT_SEATS' | 'DUES' | 'TASKS' | 'RECEIPTS'>('EXPIRED');
  const [expiryFilter, setExpiryFilter] = useState<'LAST_7_DAYS' | 'TODAY' | 'UPCOMING' | 'ALL'>('LAST_7_DAYS');
  const [searchQuery, setSearchQuery] = useState('');
  const [isAlertsBarExpanded, setIsAlertsBarExpanded] = useState(false);
  
  // Vacant seats view filters
  const [vacantCabinFilter, setVacantCabinFilter] = useState<string>('ALL');
  const [vacantTypeFilter, setVacantTypeFilter] = useState<'ALL' | 'YELLOW_EXPIRED' | 'FRESH_AVAILABLE'>('ALL');
  const [vacantSearchQuery, setVacantSearchQuery] = useState('');
  
  // Selected booking for instant receipt modal preview
  const [selectedReceiptBooking, setSelectedReceiptBooking] = useState<Booking | null>(null);

  // Selected Expired Seat for Quick Action Dossier Modal
  const [selectedExpiredSeat, setSelectedExpiredSeat] = useState<VacantSeatData | null>(null);

  // Selected Vacant Seat for Direct Assignment Modal
  const [selectedVacantSeatForAssign, setSelectedVacantSeatForAssign] = useState<Seat | null>(null);

  // Seat History Sheet Dossier Modal State
  const [selectedHistoryDossier, setSelectedHistoryDossier] = useState<{
    member?: User;
    seat?: Seat;
    cleanSeatNumber?: string;
    logs: SeatHistory[];
    title: string;
  } | null>(null);

  // Consolidated Seat History Logs (From Props and MockDb)
  const allSeatHistory = useMemo<SeatHistory[]>(() => {
    const fromProps = seatHistory || [];
    const fromDb = MockDb.getSeatHistory() || [];
    const combined = [...fromProps, ...fromDb];
    const seen = new Set<string>();
    const result: SeatHistory[] = [];
    
    combined.forEach(item => {
      if (!item) return;
      const key = item.id || `${item.seatId}_${item.userId}_${item.timestamp}`;
      if (!seen.has(key)) {
        seen.add(key);
        result.push(item);
      }
    });

    return result.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
  }, [seatHistory]);

  // Persistent Shared Outreach Logs (synced with Expiryviewtp via localStorage + CustomEvent)
  const [outreachMap, setOutreachMap] = useState<Record<string, ExpiryOutreachRecord>>(() => loadAllOutreachLogs());
  const [outreachFilter, setOutreachFilter] = useState<'ALL' | 'NONE_CONTACTED' | 'PENDING_MSG' | 'MESSAGED' | 'CALLED' | 'BOTH_DONE'>('ALL');
  const [selectedAdminFilter, setSelectedAdminFilter] = useState<string>('ALL');
  const [selectedTemplateId, setSelectedTemplateId] = useState<OutreachTemplateId>('EXPIRY_POLITE');
  const [showMessagedLogView, setShowMessagedLogView] = useState(false);
  const [composerModalData, setComposerModalData] = useState<{
    item: any;
    templateId: OutreachTemplateId;
    text: string;
    phone: string;
    memberName: string;
    seatLabel: string;
    bookingId?: string;
    userId?: string;
  } | null>(null);
  const [toastBanner, setToastBanner] = useState<{ type: 'SUCCESS' | 'INFO' | 'ERROR'; text: string } | null>(null);

  const showToast = useCallback((text: string, type: 'SUCCESS' | 'INFO' | 'ERROR' = 'INFO') => {
    setToastBanner({ type, text });
    setTimeout(() => setToastBanner(null), 3500);
  }, []);

  useEffect(() => {
    const syncOutreach = () => setOutreachMap(loadAllOutreachLogs());
    window.addEventListener(OUTREACH_UPDATED_EVENT, syncOutreach);
    return () => window.removeEventListener(OUTREACH_UPDATED_EVENT, syncOutreach);
  }, []);

  const callLogs = outreachMap;

  const updateCallLog = (bookingId: string, status: string, note: string = '', meta?: { userId?: string; memberName?: string; phone?: string; seatLabel?: string }) => {
    const updated = recordOutreachCall({
      bookingId,
      status: status as OutreachStatus,
      note,
      userId: meta?.userId,
      memberName: meta?.memberName,
      phone: meta?.phone,
      seatLabel: meta?.seatLabel,
      updatedBy: currentUser?.name
    });
    setOutreachMap(updated);
  };

  // Routine Checklist Tasks State
  const todayKey = new Date().toISOString().split('T')[0];
  const [dailyTasks, setDailyTasks] = useState<RoutineTask[]>(() => {
    try {
      const stored = localStorage.getItem(`s100_tasks_${todayKey}`);
      if (stored) return JSON.parse(stored);
    } catch {}

    return [
      { id: 't1', title: 'Morning Opening: AC Temperature 24°C & Lighting Check', category: 'OPENING', targetTime: '06:00 AM', completed: false },
      { id: 't2', title: '5G Optical Fiber WiFi Health & Router Speed Verification', category: 'NETWORK', targetTime: '07:00 AM', completed: false },
      { id: 't3', title: 'Desk Sanitization & Drinking RO Water Filter Refill', category: 'HYGIENE', targetTime: '08:00 AM', completed: false },
      { id: 't4', title: 'Telephone Follow-ups for Today Expired & Expiring Members', category: 'EXPIRY', targetTime: '10:30 AM', completed: false },
      { id: 't5', title: 'Fee Installments Collection & WhatsApp Reminder Notices', category: 'FINANCE', targetTime: '01:00 PM', completed: false },
      { id: 't6', title: 'Midday Quiet Study Discipline & Seat Occupancy Audit', category: 'HYGIENE', targetTime: '04:00 PM', completed: false },
      { id: 't7', title: 'Evening Cash & UPI Tally with Receipt Books Ledger', category: 'FINANCE', targetTime: '08:30 PM', completed: false },
      { id: 't8', title: 'Night Shift Handover & Electrical Power Saving Shutoff', category: 'CLOSING', targetTime: '11:00 PM', completed: false },
    ];
  });

  const [newTaskInput, setNewTaskInput] = useState('');
  const [newTaskAssigneeId, setNewTaskAssigneeId] = useState<string>('ALL');
  const [newTaskPriority, setNewTaskPriority] = useState<'HIGH' | 'MEDIUM' | 'LOW'>('HIGH');
  const [newTaskTargetTime, setNewTaskTargetTime] = useState<string>('');

  // Mobile PWA Notification Center & Anti-Repeat Seen State
  const [notifRev, setNotifRev] = useState(0);
  const [showNotifQueue, setShowNotifQueue] = useState(false);
  const [notifPermission, setNotifPermission] = useState<string>(() =>
    typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'unsupported'
  );
  const [isNotifMuted, setIsNotifMuted] = useState<boolean>(() => isTaskNotificationsMuted(currentUser.id));

  useEffect(() => {
    const onUpdate = () => {
      setNotifRev((v) => v + 1);
      setIsNotifMuted(isTaskNotificationsMuted(currentUser.id));
    };
    window.addEventListener(TASK_NOTIFS_UPDATED_EVENT, onUpdate);
    return () => window.removeEventListener(TASK_NOTIFS_UPDATED_EVENT, onUpdate);
  }, [currentUser.id]);

  const staffList = useMemo(() => {
    return (users || []).filter((u) => u.role === Role.ADMIN || u.role === Role.OWNER || u.role === Role.MASTER);
  }, [users]);

  const receiptBookMap = useMemo(() => {
    const map = new Map<string, ReceiptBook>();
    (MockDb.getReceiptBooks() || []).forEach(rb => {
      if (rb?.id) map.set(rb.id, rb);
    });
    return map;
  }, [bookings]);

  // Resolve which Admin entered/approved a booking receipt (so each admin can call/WhatsApp their own receipt members)
  const resolveBookingAdmin = useCallback((b: Booking): { key: string; name: string; isCurrentUser: boolean } => {
    const rawCandidates = [
      b.approvedBy,
      (b as any).bookedBy,
      (b as any).createdBy,
      (b as any).creatorId,
      (b as any).adminId,
      (b as any).adminName,
      (b as any).staffName,
      (b as any).recordedBy,
      b.receiptBookId ? ((receiptBookMap.get(b.receiptBookId) as any)?.assignedAdminId || (receiptBookMap.get(b.receiptBookId) as any)?.assignedTo || (receiptBookMap.get(b.receiptBookId) as any)?.createdBy) : ''
    ]
      .map(v => String(v || '').trim())
      .filter(Boolean);

    const curId = String(currentUser.id || '').trim().toLowerCase();
    const curName = String(currentUser.name || '').trim().toLowerCase();
    const curUsername = String((currentUser as any).username || '').trim().toLowerCase();

    for (const raw of rawCandidates) {
      const lower = raw.toLowerCase();
      const matchedStaff = staffList.find(s =>
        String(s.id || '').trim().toLowerCase() === lower ||
        String(s.name || '').trim().toLowerCase() === lower ||
        String((s as any).username || '').trim().toLowerCase() === lower ||
        String(s.phone || '').trim().toLowerCase() === lower
      );
      if (matchedStaff) {
        const isMe = String(matchedStaff.id || '').trim().toLowerCase() === curId;
        return { key: matchedStaff.id, name: matchedStaff.name, isCurrentUser: isMe };
      }
      if (lower === curId || (curName && lower === curName) || (curUsername && lower === curUsername)) {
        return { key: currentUser.id, name: currentUser.name, isCurrentUser: true };
      }
    }

    if (rawCandidates.length > 0) {
      const label = rawCandidates[0];
      return { key: `raw:${label.toLowerCase()}`, name: label, isCurrentUser: false };
    }
    return { key: 'UNASSIGNED', name: 'System / Unassigned', isCurrentUser: false };
  }, [staffList, currentUser, receiptBookMap]);

  const taskNotifSummary = useMemo(() => {
    return computeStaffDailyTaskSummary(currentUser, users, bookings, seats, dailyTasks);
  }, [currentUser, users, bookings, seats, dailyTasks, notifRev]);

  const handleEnableMobileAlerts = async () => {
    const granted = await NotificationService.requestPermission();
    const perm = typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'default';
    setNotifPermission(perm);
    if (granted) {
      await registerBackgroundTaskSync();
      showToast('✓ Mobile & PWA Task Alerts enabled! Online hote hi naye tasks ki notification aayegi.', 'SUCCESS');
    } else {
      showToast('Browser settings me Notification permission allow karein (Site Settings → Notifications → Allow).', 'ERROR');
    }
  };

  const handleMarkSingleAlertSeen = (id: string) => {
    markTaskNotificationsSeen(currentUser.id, [id]);
    setNotifRev((v) => v + 1);
    showToast('✓ Notification seen mark ho gaya — ab repeat nahi hoga.', 'SUCCESS');
  };

  const handleMarkAllAlertsSeen = () => {
    const ids = taskNotifSummary.unseenItems.map((i) => i.id);
    if (ids.length === 0) return;
    markTaskNotificationsSeen(currentUser.id, ids);
    setNotifRev((v) => v + 1);
    showToast(`✓ ${ids.length} notification(s) seen mark kar diye gaye — repeat nahi honge.`, 'SUCCESS');
  };

  const handleResetSeenAlerts = () => {
    resetSeenTaskNotifications(currentUser.id);
    setNotifRev((v) => v + 1);
    showToast('Seen history reset ho gayi — aaj ke sabhi alerts dobara dikh rahe hain.', 'INFO');
  };

  const handleToggleMuteNotifs = () => {
    const next = !isNotifMuted;
    setTaskNotificationsMuted(currentUser.id, next);
    setIsNotifMuted(next);
    showToast(next ? 'Task push alerts muted kar diye gaye.' : 'Task push alerts active kar diye gaye.', 'INFO');
  };

  const handleSendTestAlert = async () => {
    if (notifPermission !== 'granted') {
      await handleEnableMobileAlerts();
    }
    const appName = appSettings?.app_name || 'Super 100';
    const previewItem = taskNotifSummary.unseenItems[0] || taskNotifSummary.allItems[0];
    const ok = await showPwaNativeNotification(
      previewItem ? `${appName} · ${previewItem.title}` : `${appName} · Daily Task Desk Ready`,
      previewItem
        ? previewItem.body
        : `Hello ${currentUser.name}, aapke mobile PWA notifications active hain. Aaj ke sabhi admin tasks ki detail yahi aayegi.`,
      { tag: `s100-test-${Date.now()}`, requireInteraction: false }
    );
    if (ok) {
      showToast('✓ Test notification bheja gaya! Mobile notification tray check karein.', 'SUCCESS');
    } else {
      showToast('Notification permission granted nahi hai ya browser block kar raha hai.', 'ERROR');
    }
  };

  const toggleTask = (taskId: string) => {
    const updated = dailyTasks.map(t => {
      if (t.id === taskId) {
        const next = !t.completed;
        return {
          ...t,
          completed: next,
          completedAt: next ? new Date().toISOString() : undefined,
          completedBy: next ? currentUser.name : undefined
        };
      }
      return t;
    });
    setDailyTasks(updated);
    try {
      localStorage.setItem(`s100_tasks_${todayKey}`, JSON.stringify(updated));
    } catch {}
    emitTaskNotificationsUpdated();
  };

  const handleAddNewTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTaskInput.trim()) return;
    const assignedStaff = staffList.find((s) => s.id === newTaskAssigneeId);
    const task: RoutineTask = {
      id: `task-${Date.now()}`,
      title: newTaskInput.trim(),
      category: 'CUSTOM',
      targetTime: newTaskTargetTime.trim() || 'Today',
      completed: false,
      assignedToUserId: newTaskAssigneeId || 'ALL',
      assignedToName: assignedStaff ? assignedStaff.name : 'All Staff',
      assignedBy: currentUser.name,
      priority: newTaskPriority,
      createdAt: new Date().toISOString(),
    };
    const updated = [task, ...dailyTasks];
    setDailyTasks(updated);
    setNewTaskInput('');
    setNewTaskTargetTime('');
    try {
      localStorage.setItem(`s100_tasks_${todayKey}`, JSON.stringify(updated));
    } catch {}
    emitTaskNotificationsUpdated();
    showToast(
      `✓ Task assigned to ${assignedStaff ? assignedStaff.name : 'All Staff'} — real-time badge & alert updated!`,
      'SUCCESS'
    );
  };

  const handleDeleteTask = (taskId: string) => {
    const updated = dailyTasks.filter(t => t.id !== taskId);
    setDailyTasks(updated);
    try {
      localStorage.setItem(`s100_tasks_${todayKey}`, JSON.stringify(updated));
    } catch {}
    emitTaskNotificationsUpdated();
  };

  // --- HIGH-SPEED PRE-INDEXED CACHE FOR INSTANT ZERO-LAG QUERIES ---
  const todayStr = useMemo(() => getTodayISTStr(), []);
  const renewalIndex = useMemo(
    () => buildMemberRenewalIndex(users, bookings, seats, todayStr),
    [users, bookings, seats, todayStr]
  );

  // Pre-indexed Maps & Lookups
  const {
    userMap,
    seatMap,
    seatByNumMap,
    usersWithActiveBooking,
    activeBookingOnSeatMap,
    seatBookingsMap,
    userBookingsMap,
    seatHistoryMap,
    userHistoryMap
  } = useMemo(() => {
    const userMap = new Map<string, User>();
    (users || []).forEach(u => {
      if (u && u.id) userMap.set(u.id, u);
    });

    const seatMap = new Map<string, Seat>();
    const seatByNumMap = new Map<string, Seat>();
    (seats || []).forEach(s => {
      if (!s) return;
      if (s.id) seatMap.set(s.id, s);
      if (s.seatNumber) seatByNumMap.set(String(s.seatNumber).trim().toUpperCase(), s);
    });

    const usersWithActiveBooking = new Set<string>();
    const activeBookingOnSeatMap = new Map<string, Booking>();
    const seatBookingsMap = new Map<string, Booking[]>();
    const userBookingsMap = new Map<string, Booking[]>();

    (bookings || []).forEach(b => {
      if (!b || isBookingCancelledOrRejected(b)) return;

      const sStr = toISTDateStr(b.startDate);
      const eStr = toISTDateStr(b.endDate);

      if (b.userId) {
        let uArr = userBookingsMap.get(b.userId);
        if (!uArr) {
          uArr = [];
          userBookingsMap.set(b.userId, uArr);
        }
        uArr.push(b);
      }

      if (b.seatId) {
        let sArr = seatBookingsMap.get(b.seatId);
        if (!sArr) {
          sArr = [];
          seatBookingsMap.set(b.seatId, sArr);
        }
        sArr.push(b);
      }

      const isApprovedOrUpcoming = b.status === 'APPROVED' || b.status === 'COMING_SOON';
      if (isApprovedOrUpcoming && ((eStr && eStr >= todayStr) || (sStr && sStr > todayStr))) {
        usersWithActiveBooking.add(b.userId);
        if (b.seatId && sStr <= todayStr && eStr >= todayStr) {
          activeBookingOnSeatMap.set(b.seatId, b);
          const sObj = seatMap.get(b.seatId) || seatByNumMap.get(String(b.seatId).trim().toUpperCase());
          if (sObj?.seatNumber) activeBookingOnSeatMap.set(String(sObj.seatNumber).trim().toUpperCase(), b);
          if (sObj?.id) activeBookingOnSeatMap.set(sObj.id, b);
        }
      }
    });

    const seatHistoryMap = new Map<string, SeatHistory[]>();
    const userHistoryMap = new Map<string, SeatHistory[]>();
    (allSeatHistory || []).forEach(h => {
      if (!h) return;
      if (h.seatId) {
        let arr = seatHistoryMap.get(h.seatId);
        if (!arr) { arr = []; seatHistoryMap.set(h.seatId, arr); }
        arr.push(h);
      }
      if (h.seatNumber) {
        let arr = seatHistoryMap.get(h.seatNumber);
        if (!arr) { arr = []; seatHistoryMap.set(h.seatNumber, arr); }
        arr.push(h);
      }
      if (h.userId) {
        let arr = userHistoryMap.get(h.userId);
        if (!arr) { arr = []; userHistoryMap.set(h.userId, arr); }
        arr.push(h);
      }
    });

    return {
      userMap,
      seatMap,
      seatByNumMap,
      usersWithActiveBooking,
      activeBookingOnSeatMap,
      seatBookingsMap,
      userBookingsMap,
      seatHistoryMap,
      userHistoryMap
    };
  }, [users, seats, bookings, allSeatHistory, todayStr]);

  // Receipt generation progress state & download engines
  const [isGeneratingReceipt, setIsGeneratingReceipt] = useState(false);


  const handleDownloadReceiptJpg = async (booking: Booking) => {
    const element = document.getElementById('receipt-printable-area');
    if (!element) return;
    setIsGeneratingReceipt(true);
    try {
      await safeHtml2Jpg(element, {
        filename: `Receipt_${booking.receiptNo || booking.id.slice(-6).toUpperCase()}.jpg`,
        scale: 3,
        quality: 0.98,
        backgroundColor: '#ffffff'
      });
    } catch (err: any) {
      console.error("Receipt JPG Export Error:", err);
    } finally {
      setIsGeneratingReceipt(false);
    }
  };

  // 1. Raw Expired & Expiring Members (Deduplicated per Canonical Member + Strictly Excludes Renewed Members!)
  const rawExpiredCandidates = useMemo(() => {
    const todayObj = new Date(todayStr);

    // Group valid bookings by canonical member key (userId + 10-digit phone) so each member is evaluated ONCE on their latest membership
    const memberLatestMap = new Map<string, Booking>();

    for (const b of bookings) {
      if (!b || isBookingCancelledOrRejected(b) || !b.endDate) continue;
      const member = userMap.get(b.userId);
      const canonKey =
        renewalIndex.getMemberCanonicalKey(b.userId, member?.phone || (b as any).userPhone) ||
        b.userId ||
        b.id;

      const existing = memberLatestMap.get(canonKey);
      if (!existing) {
        memberLatestMap.set(canonKey, b);
      } else {
        const curEnd = toISTDateStr(b.endDate);
        const prevEnd = toISTDateStr(existing.endDate);
        const curStart = toISTDateStr(b.startDate);
        const prevStart = toISTDateStr(existing.startDate);
        const curActiveBeyond = b.status !== 'EXPIRED' && (curEnd > todayStr || curStart > todayStr || b.status === 'COMING_SOON');
        const prevActiveBeyond = existing.status !== 'EXPIRED' && (prevEnd > todayStr || prevStart > todayStr || existing.status === 'COMING_SOON');

        if (
          (curActiveBeyond && !prevActiveBeyond) ||
          (curActiveBeyond === prevActiveBeyond && curEnd > prevEnd) ||
          (curActiveBeyond === prevActiveBeyond && curEnd === prevEnd && curStart > prevStart)
        ) {
          memberLatestMap.set(canonKey, b);
        }
      }
    }

    return Array.from(memberLatestMap.values())
      .filter(b => {
        const member = userMap.get(b.userId);
        const endStr = toISTDateStr(b.endDate);
        const startStr = toISTDateStr(b.startDate);
        if (!endStr) return false;

        // Skip future/advance bookings completely
        if (b.status === 'COMING_SOON' || b.bookingType === 'FUTURE' || (startStr && startStr > todayStr)) {
          return false;
        }

        // Strictly exclude any member who already renewed (same seat, shifted seat, future booking, or phone-matched duplicate account)
        if (endStr <= todayStr) {
          const alreadyRenewed = renewalIndex.isMemberRenewedOrActive({
            userId: b.userId,
            phone: member?.phone || (b as any).userPhone,
            expiredEndDate: endStr,
            includeTodayAsActive: endStr < todayStr
          });
          if (alreadyRenewed) return false;
        }

        return true;
      })
      .map(b => {
        const member = userMap.get(b.userId);
        
        // 1. Trace Seat: First from booking.seatId
        let resolvedSeat = b.seatId ? (seatMap.get(b.seatId) || seatByNumMap.get(String(b.seatId).trim().toUpperCase())) : undefined;
        let resolvedSource: 'ACTIVE_BOOKING' | 'OTHER_BOOKING' | 'SEAT_HISTORY_SHEET' = 'ACTIVE_BOOKING';
        
        // 2. If not found in current booking, trace historical seat from other bookings of this user
        if (!resolvedSeat && member) {
          const userBks = userBookingsMap.get(member.id) || [];
          const sortedUserBks = [...userBks].filter(bk => bk.seatId && bk.id !== b.id)
            .sort((x, y) => new Date(y.endDate || y.timestamp || 0).getTime() - new Date(x.endDate || x.timestamp || 0).getTime());
          
          if (sortedUserBks.length > 0 && sortedUserBks[0].seatId) {
            const histSeatId = sortedUserBks[0].seatId;
            resolvedSeat = seatMap.get(histSeatId) || seatByNumMap.get(String(histSeatId).trim().toUpperCase());
            if (resolvedSeat) resolvedSource = 'OTHER_BOOKING';
          }
        }

        // 3. Trace from Seat History Sheet (MockDb / Sheet logs)
        const userHistoryLogs = userHistoryMap.get(b.userId) || [];
        const latestHistoryLog = userHistoryLogs[0];

        if (!resolvedSeat && latestHistoryLog) {
          const hKey = latestHistoryLog.seatId || latestHistoryLog.seatNumber;
          if (hKey) {
            resolvedSeat = seatMap.get(hKey) || seatByNumMap.get(String(hKey).trim().toUpperCase());
            if (resolvedSeat) resolvedSource = 'SEAT_HISTORY_SHEET';
          }
        }

        // 4. Check seat live status
        let isSeatCurrentlyVacant = false;
        let isSeatOccupiedByOther = false;
        let currentSeatOccupant: User | undefined = undefined;

        if (resolvedSeat) {
          const activeOccupantOnSeat = activeBookingOnSeatMap.get(resolvedSeat.id) || 
            (resolvedSeat.seatNumber ? activeBookingOnSeatMap.get(String(resolvedSeat.seatNumber).trim().toUpperCase()) : undefined);

          if (activeOccupantOnSeat) {
            if (activeOccupantOnSeat.userId !== b.userId) {
              isSeatOccupiedByOther = true;
              currentSeatOccupant = userMap.get(activeOccupantOnSeat.userId);
            }
          } else if (!resolvedSeat.seattemporaryuserid && (!resolvedSeat.currentUserId || !usersWithActiveBooking.has(resolvedSeat.currentUserId))) {
            isSeatCurrentlyVacant = true;
          }
        }

        const endStr = toISTDateStr(b.endDate);
        const isExpiredToday = endStr === todayStr;
        const isOverdue = endStr < todayStr;
        
        // Days difference
        const endDateObj = new Date(endStr);
        const diffDays = Math.round((endDateObj.getTime() - todayObj.getTime()) / (1000 * 60 * 60 * 24));
        const isUpcoming = diffDays > 0 && diffDays <= 3;

        return {
          booking: b,
          member,
          seat: resolvedSeat,
          resolvedSource,
          latestSeatHistoryLog: latestHistoryLog,
          seatHistoryTrail: userHistoryLogs,
          cleanSeatNumber: resolvedSeat ? (formatCleanSeatNumber(resolvedSeat.seatNumber, seats) || resolvedSeat.seatNumber) : (latestHistoryLog?.seatNumber || latestHistoryLog?.seatId || 'Not Assigned'),
          cabinName: resolvedSeat?.cabinId ? resolvedSeat.cabinId.replace(/^CABIN-/i, 'Cabin ') : '',
          isSeatCurrentlyVacant,
          isSeatOccupiedByOther,
          currentSeatOccupant,
          endStr,
          isExpiredToday,
          isOverdue,
          isUpcoming,
          diffDays,
          callLog: callLogs[b.id],
          entryAdmin: resolveBookingAdmin(b)
        };
      })
      .filter(item => item.diffDays >= -30 && item.diffDays <= 7);
  }, [bookings, userMap, seatMap, seatByNumMap, usersWithActiveBooking, activeBookingOnSeatMap, userBookingsMap, userHistoryMap, seats, todayStr, callLogs, renewalIndex, resolveBookingAdmin]);

  // Base Expiry List filtered by Timeframe, Entry Admin & Search (before Outreach split so counters stay accurate)
  const timeframeExpiredMembers = useMemo(() => {
    let list = rawExpiredCandidates;

    if (expiryFilter === 'LAST_7_DAYS') {
      list = list.filter(item => item.diffDays <= 0 && item.diffDays >= -7);
    } else if (expiryFilter === 'TODAY') {
      list = list.filter(item => item.isExpiredToday);
    } else if (expiryFilter === 'UPCOMING') {
      list = list.filter(item => item.isUpcoming);
    }

    if (selectedAdminFilter === 'MINE') {
      list = list.filter(item => item.entryAdmin.isCurrentUser);
    } else if (selectedAdminFilter !== 'ALL') {
      list = list.filter(item => item.entryAdmin.key === selectedAdminFilter);
    }

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      list = list.filter(item => {
        const mName = String(item.member?.name || '').toLowerCase();
        const mPhone = String(item.member?.phone || '').toLowerCase();
        const sNum = String(item.cleanSeatNumber || '').toLowerCase();
        const rNum = String(item.booking?.receiptNo || '').toLowerCase();
        const aName = String(item.entryAdmin?.name || '').toLowerCase();
        return mName.includes(q) || mPhone.includes(q) || sNum.includes(q) || rNum.includes(q) || aName.includes(q);
      });
    }

    return [...list].sort((a, b) => {
      if (a.isExpiredToday && !b.isExpiredToday) return -1;
      if (!a.isExpiredToday && b.isExpiredToday) return 1;
      return a.diffDays - b.diffDays;
    });
  }, [rawExpiredCandidates, expiryFilter, selectedAdminFilter, searchQuery]);

  // Outreach Stats on current timeframe list
  const outreachStats = useMemo(() => {
    let pendingMsg = 0;
    let messaged = 0;
    let called = 0;
    let noneContacted = 0;
    let bothDone = 0;
    timeframeExpiredMembers.forEach(item => {
      const log = outreachMap[item.booking.id];
      const msgCount = Number(log?.msgCount || 0);
      const callCount = Number(log?.callCount || 0);
      const hasMsg = msgCount > 0 || log?.status === 'WHATSAPP_SENT';
      const hasCall = callCount > 0 || Boolean(log?.status && log.status.startsWith('CALLED'));
      if (hasMsg) messaged++;
      else pendingMsg++;
      if (hasCall) called++;
      if (!hasMsg && !hasCall) noneContacted++;
      if (hasMsg && hasCall) bothDone++;
    });
    return {
      total: timeframeExpiredMembers.length,
      pendingMsg,
      messaged,
      called,
      noneContacted,
      bothDone
    };
  }, [timeframeExpiredMembers, outreachMap]);

  // Instant Filtered Expired Members (includes Messaged, Called, Not Contacted & Both Done)
  const expiredMembersList = useMemo(() => {
    if (outreachFilter === 'NONE_CONTACTED') {
      return timeframeExpiredMembers.filter(item => {
        const log = outreachMap[item.booking.id];
        const hasMsg = Number(log?.msgCount || 0) > 0 || log?.status === 'WHATSAPP_SENT';
        const hasCall = Number(log?.callCount || 0) > 0 || Boolean(log?.status && log.status.startsWith('CALLED'));
        return !hasMsg && !hasCall;
      });
    }
    if (outreachFilter === 'PENDING_MSG') {
      return timeframeExpiredMembers.filter(item => {
        const log = outreachMap[item.booking.id];
        return !(Number(log?.msgCount || 0) > 0 || log?.status === 'WHATSAPP_SENT');
      });
    }
    if (outreachFilter === 'MESSAGED') {
      return timeframeExpiredMembers.filter(item => {
        const log = outreachMap[item.booking.id];
        return Number(log?.msgCount || 0) > 0 || log?.status === 'WHATSAPP_SENT';
      });
    }
    if (outreachFilter === 'CALLED') {
      return timeframeExpiredMembers.filter(item => {
        const log = outreachMap[item.booking.id];
        return Number(log?.callCount || 0) > 0 || Boolean(log?.status && log.status.startsWith('CALLED'));
      });
    }
    if (outreachFilter === 'BOTH_DONE') {
      return timeframeExpiredMembers.filter(item => {
        const log = outreachMap[item.booking.id];
        const hasMsg = Number(log?.msgCount || 0) > 0 || log?.status === 'WHATSAPP_SENT';
        const hasCall = Number(log?.callCount || 0) > 0 || Boolean(log?.status && log.status.startsWith('CALLED'));
        return hasMsg && hasCall;
      });
    }
    return timeframeExpiredMembers;
  }, [timeframeExpiredMembers, outreachFilter, outreachMap]);

  // 2. Raw Pending Installment Dues (Pre-Computed O(1) Matrix)
  const rawPendingDuesList = useMemo(() => {
    return bookings
      .filter(b => {
        if (!b || b.status === 'CANCELLED' || b.status === 'REJECTED') return false;
        const due = getBookingDueAmount(b);
        return due > 0;
      })
      .map(b => {
        const member = userMap.get(b.userId);
        const seat = b.seatId ? (seatMap.get(b.seatId) || seatByNumMap.get(String(b.seatId).trim().toUpperCase())) : undefined;
        const due = getBookingDueAmount(b);
        const total = getBookingTotalFee(b);
        const paid = getBookingPaidAmount(b);
        const isOverdueDue = Boolean(b.nextDueDate && b.nextDueDate <= todayStr);

        return {
          booking: b,
          member,
          seat,
          due,
          total,
          paid,
          isOverdueDue,
          entryAdmin: resolveBookingAdmin(b)
        };
      })
      .sort((a, b) => b.due - a.due);
  }, [bookings, userMap, seatMap, seatByNumMap, todayStr, resolveBookingAdmin]);

  // Admin-Wise Receipt Entry Breakdown for Expired Members & Dues (so each admin calls/messages their own receipt members)
  const adminFilterBreakdown = useMemo(() => {
    const map = new Map<string, { key: string; name: string; isCurrentUser: boolean; expiredCount: number; dueCount: number }>();

    const timeScopedExpired = rawExpiredCandidates.filter(item => {
      if (expiryFilter === 'LAST_7_DAYS') return item.diffDays <= 0 && item.diffDays >= -7;
      if (expiryFilter === 'TODAY') return item.isExpiredToday;
      if (expiryFilter === 'UPCOMING') return item.isUpcoming;
      return true;
    });

    timeScopedExpired.forEach(item => {
      const adm = item.entryAdmin;
      const prev = map.get(adm.key) || { key: adm.key, name: adm.name, isCurrentUser: adm.isCurrentUser, expiredCount: 0, dueCount: 0 };
      prev.expiredCount += 1;
      map.set(adm.key, prev);
    });

    rawPendingDuesList.forEach(item => {
      const adm = item.entryAdmin;
      const prev = map.get(adm.key) || { key: adm.key, name: adm.name, isCurrentUser: adm.isCurrentUser, expiredCount: 0, dueCount: 0 };
      prev.dueCount += 1;
      map.set(adm.key, prev);
    });

    const list = Array.from(map.values()).sort((a, b) => {
      if (a.isCurrentUser && !b.isCurrentUser) return -1;
      if (!a.isCurrentUser && b.isCurrentUser) return 1;
      return (b.expiredCount + b.dueCount) - (a.expiredCount + a.dueCount);
    });

    const myExpiredCount = timeScopedExpired.filter(i => i.entryAdmin.isCurrentUser).length;
    const myDueCount = rawPendingDuesList.filter(i => i.entryAdmin.isCurrentUser).length;

    return {
      admins: list,
      totalExpired: timeScopedExpired.length,
      totalDues: rawPendingDuesList.length,
      myExpiredCount,
      myDueCount
    };
  }, [rawExpiredCandidates, rawPendingDuesList, expiryFilter]);

  // Instant Filtered Installment Dues (Filtered by Entry Admin + Search)
  const pendingDuesList = useMemo(() => {
    let list = rawPendingDuesList;

    if (selectedAdminFilter === 'MINE') {
      list = list.filter(item => item.entryAdmin.isCurrentUser);
    } else if (selectedAdminFilter !== 'ALL') {
      list = list.filter(item => item.entryAdmin.key === selectedAdminFilter);
    }

    if (!searchQuery.trim()) return list;
    const q = searchQuery.toLowerCase().trim();
    return list.filter(item => {
      const mName = item.member?.name?.toLowerCase() || '';
      const mPhone = item.member?.phone?.toLowerCase() || '';
      const sNum = item.seat?.seatNumber?.toLowerCase() || '';
      const rNum = item.booking?.receiptNo?.toLowerCase() || '';
      const aName = item.entryAdmin?.name?.toLowerCase() || '';
      return mName.includes(q) || mPhone.includes(q) || sNum.includes(q) || rNum.includes(q) || aName.includes(q);
    });
  }, [rawPendingDuesList, selectedAdminFilter, searchQuery]);

  const handleCopyFilteredFollowUpList = useCallback(async () => {
    const targetList = activeSubTab === 'DUES' ? pendingDuesList : expiredMembersList;
    if (!targetList.length) {
      showToast('Copy करने के लिए कोई सदस्य नहीं है।', 'INFO');
      return;
    }
    const adminLabel =
      selectedAdminFilter === 'ALL'
        ? 'All Admins'
        : selectedAdminFilter === 'MINE'
          ? `${currentUser.name} (My Entries)`
          : (adminFilterBreakdown.admins.find(a => a.key === selectedAdminFilter)?.name || selectedAdminFilter);

    const lines = targetList.map((item: any, idx: number) => {
      const name = item.member?.name || 'Member';
      const phone = item.member?.phone || 'N/A';
      const rc = item.booking?.receiptNo || '-';
      if (activeSubTab === 'DUES') {
        return `${idx + 1}. ${name} (${phone}) | Due: ₹${item.due} | Receipt #${rc} | Admin: ${item.entryAdmin?.name || '-'}`;
      }
      return `${idx + 1}. ${name} (${phone}) | Seat #${item.cleanSeatNumber} | Exp: ${item.endStr} | Receipt #${rc} | Admin: ${item.entryAdmin?.name || '-'}`;
    });

    const header = `📋 ${appSettings?.app_name || 'Super 100'} Daily Follow-up (${adminLabel}) — ${todayStr}\nTotal: ${targetList.length}\n\n`;
    try {
      await navigator.clipboard.writeText(header + lines.join('\n'));
      showToast(`✓ ${targetList.length} सदस्यों की Follow-up लिस्ट कॉपी हो गई!`, 'SUCCESS');
    } catch {
      showToast('Clipboard access blocked in this browser.', 'ERROR');
    }
  }, [activeSubTab, pendingDuesList, expiredMembersList, selectedAdminFilter, currentUser.name, adminFilterBreakdown.admins, appSettings?.app_name, todayStr, showToast]);

  // Universal Safe Receipt Opener with Defensive Guarantee
  const handleOpenReceipt = useCallback((b?: Booking | null, userOverride?: User | null) => {
    if (!b) return;
    const safeB: any = {
      ...b,
      id: String(b.id || 'rec-temp'),
      receiptNo: b.receiptNo || (b.id ? String(b.id).slice(-6).toUpperCase() : 'REC101'),
      userId: b.userId || userOverride?.id || 'usr-temp',
      userName: (b as any)?.userName || userOverride?.name || 'Member',
      phone: (b as any)?.phone || userOverride?.phone || '',
      amount: Number(b.amount || 0),
      status: b.status || 'APPROVED',
      startDate: b.startDate || new Date().toISOString(),
      endDate: b.endDate || new Date().toISOString()
    };
    setSelectedReceiptBooking(safeB as Booking);
  }, []);

  // 3. TRULY VACANT SEATS COMPUTATION (EXCLUSIVE EMPTY SEATS + YELLOW LAST 7 DAYS EXPIRY)
  const vacantSeatsData = useMemo<VacantSeatData[]>(() => {
    const result: VacantSeatData[] = [];
    const todayObj = new Date(todayStr);

    seats.forEach(seat => {
      // Check 1: Is the seat occupied by a currently active booking?
      const activeBookingOnSeat = activeBookingOnSeatMap.get(seat.id) || 
        (seat.seatNumber ? activeBookingOnSeatMap.get(String(seat.seatNumber).trim().toUpperCase()) : undefined);

      if (activeBookingOnSeat) {
        return;
      }

      // Check 2: Is the seat temporarily occupied or occupied by active user?
      if (seat.seattemporaryuserid) {
        return;
      }
      if (seat.currentUserId && usersWithActiveBooking.has(seat.currentUserId)) {
        return;
      }

      // If we reach here, the seat is TRULY VACANT!
      const cleanNum = formatCleanSeatNumber(seat.seatNumber, seats) || seat.seatNumber;
      const rawCabin = seat.cabinId || 'CABIN-A';
      const cabinName = rawCabin.replace(/^CABIN-/i, 'Cabin ');

      // Find historical non-cancelled bookings for this seat
      const seatBookings = (seatBookingsMap.get(seat.id) || []).concat(
        seat.seatNumber ? (seatBookingsMap.get(seat.seatNumber) || []) : []
      );

      // Upcoming future booking check on this seat
      const futureBk = seatBookings.find(b => {
        const sStr = b.startDate ? b.startDate.split('T')[0] : '';
        return sStr > todayStr && (b.status === 'APPROVED' || b.status === 'COMING_SOON');
      });
      const futureMbr = futureBk ? userMap.get(futureBk.userId) : undefined;

      // Expired bookings on this seat (endDate < todayStr)
      const expiredBks = seatBookings
        .filter(b => {
          const eStr = b.endDate ? b.endDate.split('T')[0] : '';
          return Boolean(eStr && eStr < todayStr);
        })
        .sort((a, b) => new Date(b.endDate!).getTime() - new Date(a.endDate!).getTime());

      const latestExpired = expiredBks[0];
      let isExpiredInLast7Days = false;
      let daysAgo = 0;
      let expiredMember: User | undefined = undefined;
      let expiredDateStr = '';

      if (latestExpired && latestExpired.endDate) {
        expiredDateStr = toISTDateStr(latestExpired.endDate);
        const endDateObj = new Date(expiredDateStr);
        const diffDays = Math.round((endDateObj.getTime() - todayObj.getTime()) / (1000 * 60 * 60 * 24));
        const prevMbr = userMap.get(latestExpired.userId);

        const memberHasRenewed = renewalIndex.isMemberRenewedOrActive({
          userId: latestExpired.userId,
          phone: prevMbr?.phone || (latestExpired as any).userPhone,
          expiredEndDate: expiredDateStr,
          includeTodayAsActive: true
        });

        if (!memberHasRenewed && diffDays <= 0 && diffDays >= -7) {
          isExpiredInLast7Days = true;
          daysAgo = Math.abs(diffDays);
          expiredMember = prevMbr;
        }
      }

      // Check Seat History Sheet logs for this seat
      const historyForSeat = (seatHistoryMap.get(seat.id) || []).concat(
        seat.seatNumber ? (seatHistoryMap.get(seat.seatNumber) || []) : []
      );
      const latestSeatHistoryLog = historyForSeat[0];

      if (!isExpiredInLast7Days && latestSeatHistoryLog) {
        const logDateStr = toISTDateStr(latestSeatHistoryLog.endDate || latestSeatHistoryLog.timestamp);
        if (logDateStr) {
          const diffDays = Math.round((new Date(logDateStr).getTime() - todayObj.getTime()) / (1000 * 60 * 60 * 24));
          const histMbr = userMap.get(latestSeatHistoryLog.userId);
          const memberHasRenewed = renewalIndex.isMemberRenewedOrActive({
            userId: latestSeatHistoryLog.userId,
            phone: histMbr?.phone,
            expiredEndDate: logDateStr,
            includeTodayAsActive: true
          });
          if (!memberHasRenewed && diffDays <= 0 && diffDays >= -7) {
            isExpiredInLast7Days = true;
            daysAgo = Math.abs(diffDays);
            expiredMember = histMbr || {
              id: latestSeatHistoryLog.userId,
              name: latestSeatHistoryLog.userName || 'Member',
              phone: latestSeatHistoryLog.actionBy || '',
              username: latestSeatHistoryLog.userId,
              pin: '1234',
              password: '123',
              role: Role.USER,
              status: 'INACTIVE'
            };
            expiredDateStr = logDateStr;
          }
        }
      }

      result.push({
        seat,
        cleanSeatNumber: cleanNum,
        cabin: cabinName,
        cabinId: rawCabin,
        isExpiredInLast7Days,
        daysAgo,
        lastExpiredBooking: latestExpired,
        lastExpiredMember: expiredMember,
        lastExpiredDateStr: expiredDateStr,
        futureBooking: futureBk,
        futureMember: futureMbr,
        hasFutureBooking: Boolean(futureBk),
        latestSeatHistoryLog,
        seatHistoryTrail: historyForSeat
      });
    });

    // Sort: Yellow (recently expired) first, then numeric seat order
    return result.sort((a, b) => {
      if (a.isExpiredInLast7Days && !b.isExpiredInLast7Days) return -1;
      if (!a.isExpiredInLast7Days && b.isExpiredInLast7Days) return 1;
      return a.cleanSeatNumber.localeCompare(b.cleanSeatNumber, undefined, { numeric: true });
    });
  }, [seats, activeBookingOnSeatMap, usersWithActiveBooking, seatBookingsMap, userMap, seatHistoryMap, todayStr, renewalIndex]);

  // Filtered vacant seats based on cabin & type & search
  const filteredVacantSeats = useMemo(() => {
    return vacantSeatsData.filter(item => {
      // Cabin filter
      if (vacantCabinFilter !== 'ALL' && item.cabinId !== vacantCabinFilter && item.cabin !== vacantCabinFilter) {
        return false;
      }
      // Type filter
      if (vacantTypeFilter === 'YELLOW_EXPIRED' && !item.isExpiredInLast7Days) {
        return false;
      }
      if (vacantTypeFilter === 'FRESH_AVAILABLE' && item.isExpiredInLast7Days) {
        return false;
      }
      // Search
      if (vacantSearchQuery.trim()) {
        const q = vacantSearchQuery.toLowerCase();
        const sNum = item.cleanSeatNumber.toLowerCase();
        const mName = item.lastExpiredMember?.name?.toLowerCase() || '';
        const mPhone = item.lastExpiredMember?.phone?.toLowerCase() || '';
        return sNum.includes(q) || mName.includes(q) || mPhone.includes(q);
      }
      return true;
    });
  }, [vacantSeatsData, vacantCabinFilter, vacantTypeFilter, vacantSearchQuery]);

  // Unique cabins list for filter chips
  const availableCabins = useMemo(() => {
    const list = Array.from(new Set(seats.map(s => s.cabinId || 'CABIN-A'))).sort();
    return list;
  }, [seats]);

  // 4. Quick Receipt Lookup List
  const receiptsLookupList = useMemo(() => {
    return bookings
      .filter(b => {
        if (!b.receiptNo) return false;
        if (!searchQuery.trim()) return true;
        const q = searchQuery.toLowerCase();
        const m = users.find(u => u.id === b.userId);
        const rNo = (b.receiptNo || '').toLowerCase();
        const mName = (m?.name || '').toLowerCase();
        const mPhone = (m?.phone || '').toLowerCase();
        const sNo = (b.seatId || '').toLowerCase();
        return rNo.includes(q) || mName.includes(q) || mPhone.includes(q) || sNo.includes(q);
      })
      .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
      .slice(0, 30);
  }, [bookings, users, searchQuery]);

  // Metrics for Top Bar (Instant O(1) Precomputed Data)
  const stats = useMemo(() => {
    let expiredTodayCount = 0;
    let last7DaysExpiredCount = 0;

    for (const item of rawExpiredCandidates) {
      if (item.isExpiredToday) expiredTodayCount++;
      if (item.diffDays <= 0 && item.diffDays >= -7) last7DaysExpiredCount++;
    }

    const totalVacantCount = vacantSeatsData.length;
    const yellowExpiredVacantCount = vacantSeatsData.filter(v => v.isExpiredInLast7Days).length;
    const freshVacantCount = totalVacantCount - yellowExpiredVacantCount;
    const dueCount = rawPendingDuesList.length;
    const tasksDone = dailyTasks.filter(t => t.completed).length;
    const totalTasks = dailyTasks.length;
    const taskPercent = totalTasks > 0 ? Math.round((tasksDone / totalTasks) * 100) : 0;

    return {
      expiredTodayCount,
      last7DaysExpiredCount,
      totalVacantCount,
      yellowExpiredVacantCount,
      freshVacantCount,
      dueCount,
      tasksDone,
      totalTasks,
      taskPercent
    };
  }, [rawExpiredCandidates, rawPendingDuesList, dailyTasks, vacantSeatsData]);

  // Build message text for an item with selected template
  const buildExpiryMessageForItem = useCallback((item: any, tplId: OutreachTemplateId = selectedTemplateId) => {
    const member = item.member || item.lastExpiredMember;
    const seat = item.seat;
    const booking = item.booking || item.lastExpiredBooking;
    const endStr = item.endStr || item.lastExpiredDateStr || todayStr;
    const isExpiredToday = Boolean(item.isExpiredToday || endStr === todayStr);
    const appName = appSettings?.app_name || 'Super 100 Library';
    const cleanSeat = seat ? (formatCleanSeatNumber(seat.seatNumber, seats) || seat.seatNumber) : (item.cleanSeatNumber || 'Reserved Desk');
    const upiId = appSettings?.owner_upi_id || 'super100@upi';
    const due = booking ? getBookingDueAmount(booking) : 0;

    const isTempPlan = booking?.memberstypetp === 'TEMPORARY' || (booking?.bookingType === 'TEMPORARY' && booking?.memberstypetp !== 'PERMANENT');
    const portalLink = appSettings?.Sharelink || appSettings?.shareapp || (typeof window !== 'undefined' ? window.location.origin : '');

    return {
      member,
      booking,
      cleanSeat,
      text: formatExpiryOutreachMessage({
        templateId: tplId,
        memberName: member?.name || 'Member',
        seatLabel: seat?.cabinId ? `Seat #${cleanSeat} (Cabin ${seat.cabinId})` : cleanSeat,
        endDateStr: endStr,
        isExpiredToday,
        appName,
        upiId,
        dueAmount: due,
        planAmount: Number(booking?.amount || 0),
        appLink: portalLink,
        phone: member?.phone,
        membershipType: isTempPlan ? 'Temporary (अस्थायी)' : 'Permanent (स्थायी)',
        receiptNo: booking?.receiptNo
      })
    };
  }, [selectedTemplateId, todayStr, appSettings, seats]);

  const openMessageComposerModal = (item: any, tplId?: OutreachTemplateId) => {
    const chosenTpl = tplId || selectedTemplateId;
    const { member, booking, cleanSeat, text } = buildExpiryMessageForItem(item, chosenTpl);
    if (!member?.phone) {
      showToast('Member phone number record me nahi hai.', 'ERROR');
      return;
    }
    setComposerModalData({
      item,
      templateId: chosenTpl,
      text,
      phone: member.phone,
      memberName: member.name || 'Member',
      seatLabel: cleanSeat,
      bookingId: booking?.id,
      userId: member.id
    });
  };

  // WhatsApp reminder message generator (opens preview/edit if already messaged to prevent accidental double-send!)
  const sendExpiryWhatsApp = (item: any, forceDirect: boolean = false, customText?: string, templateUsed?: OutreachTemplateId) => {
    const { member, booking, cleanSeat, text } = buildExpiryMessageForItem(item, templateUsed || selectedTemplateId);
    if (!member?.phone) {
      showToast('Member phone number record me nahi hai.', 'ERROR');
      return;
    }

    const existingLog = booking?.id ? outreachMap[booking.id] : undefined;
    const alreadySentCount = Number(existingLog?.msgCount || 0);

    // Anti-duplicate guard: if already messaged and user didn't confirm via composer, open Composer with warning
    if (!forceDirect && alreadySentCount > 0) {
      openMessageComposerModal(item, templateUsed || selectedTemplateId);
      showToast(`${member.name} ko pehle hi ${alreadySentCount}x msg bheja ja chuka hai! Preview me check karke bhejein.`, 'INFO');
      return;
    }

    openWhatsAppDirect(member.phone, customText || text);
    if (booking?.id) {
      const updated = recordOutreachMessage({
        bookingId: booking.id,
        userId: member.id,
        memberName: member.name,
        phone: member.phone,
        seatLabel: cleanSeat,
        templateId: templateUsed || selectedTemplateId,
        note: `WhatsApp sent (${templateUsed || selectedTemplateId})`,
        updatedBy: currentUser?.name
      });
      setOutreachMap(updated);
    }
    showToast(`✓ ${member.name} ko WhatsApp message dispatch ho gaya!`, 'SUCCESS');
  };

  const sendDueWhatsApp = (item: any) => {
    const { member, seat, due, booking } = item;
    if (!member?.phone) {
      showToast('Member phone number record me nahi hai.', 'ERROR');
      return;
    }

    const appName = appSettings?.app_name || 'Super 100 Library';
    const cleanSeat = seat ? formatCleanSeatNumber(seat.seatNumber, seats) : 'Assigned Desk';
    const upiId = appSettings?.owner_upi_id || 'super100@upi';

    const text = `नमस्ते ${member.name} जी,\n\n${appName} अकाउंट्स डेस्क:\nआपकी सीट [${cleanSeat}] का किश्त शेष बकाया राशि: ₹${formatRawINR(due)} देय है।\n\nकृपया सुविधा अनुसार UPI द्वारा भुगतान कर रसीद प्राप्त करें:\nUPI ID: ${upiId}\n\nधन्यवाद!`;

    openWhatsAppDirect(member.phone, text);
    if (booking?.id) {
      const updated = recordOutreachMessage({
        bookingId: booking.id,
        userId: member.id,
        memberName: member.name,
        phone: member.phone,
        seatLabel: cleanSeat,
        templateId: 'DUES_REMINDER',
        note: `Due reminder sent (₹${formatRawINR(due)})`,
        updatedBy: currentUser?.name
      });
      setOutreachMap(updated);
    }
    showToast(`✓ ${member.name} ko Due Reminder bhej diya gaya.`, 'SUCCESS');
  };

  // Launch direct renewal
  const handleTriggerRenewal = (booking?: Booking, member?: User) => {
    if (booking && member && onOpenRenewal) {
      onOpenRenewal(booking, member);
      return;
    }
    if (setActiveTab) {
      setActiveTab('MEMBERSHIP_EXTENSION');
    }
  };

  return (
    <div className="max-w-7xl mx-auto space-y-3 pb-16 px-1.5 sm:px-3 font-sans">
      {toastBanner && (
        <div className={`px-3 py-2 rounded-xl border text-xs font-bold flex items-center justify-between gap-2 shadow-md ${
          toastBanner.type === 'ERROR'
            ? 'bg-rose-500/15 border-rose-500/40 text-rose-600 dark:text-rose-300'
            : toastBanner.type === 'SUCCESS'
              ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-700 dark:text-emerald-300'
              : 'bg-amber-500/15 border-amber-500/40 text-amber-800 dark:text-amber-200'
        }`}>
          <span>{toastBanner.text}</span>
          <button type="button" onClick={() => setToastBanner(null)} className="p-1 rounded-lg hover:bg-black/10 cursor-pointer">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
      {/* 1. COMPACT MINIMIZED EXECUTIVE HEADER */}
      <div className={`p-2.5 sm:p-3.5 rounded-xl border ${
        isRoyal 
          ? 'bg-[#001233] border-[#D4AF37]/30 text-[#FFF9E6]' 
          : isLuxury
          ? 'bg-neutral-950 border-amber-500/25 text-amber-50'
          : isDark
          ? 'bg-slate-900 border-slate-800 text-white'
          : 'bg-white border-slate-200 text-slate-900 shadow-xs'
      }`}>
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-teal-600 text-white flex items-center justify-center shrink-0">
              <CheckSquare className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-black tracking-tight leading-tight truncate">
                Daily Tasks &amp; Expiry Desk
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={onRefresh}
              className={`px-2 py-1 sm:px-2.5 sm:py-1.5 rounded-lg border text-[10px] sm:text-[11px] font-bold transition-colors flex items-center gap-1 cursor-pointer whitespace-nowrap ${
                isDark || isRoyal || isLuxury
                  ? 'border-white/15 hover:bg-white/10 text-white'
                  : 'border-slate-300 hover:bg-slate-100 text-slate-800'
              }`}
              title="Refresh Real-time Database"
            >
              <RefreshCw className="w-3 h-3" />
              <span>Refresh</span>
            </button>
            
            {setActiveTab && (
              <button
                type="button"
                onClick={() => setActiveTab('VACANCY_AUDIT_REPORT')}
                className="px-2 py-1 sm:px-2.5 sm:py-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-[10px] sm:text-[11px] font-bold transition-colors flex items-center gap-1 cursor-pointer whitespace-nowrap"
              >
                <span>Vacancy</span>
                <ChevronRight className="w-3 h-3" />
              </button>
            )}
          </div>
        </div>

        {/* COMPACT COLLAPSIBLE MOBILE PWA TASK NOTIFICATION BAR */}
        <div className={`mt-2 px-2.5 py-1.5 sm:px-3 sm:py-2 rounded-xl border space-y-1.5 chamakila-card ${
          isDark || isRoyal || isLuxury ? 'bg-black/30 border-white/15' : 'bg-slate-50 border-slate-200'
        }`}>
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setIsAlertsBarExpanded((v) => !v)}
              className="flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer"
            >
              <div className={`relative p-1.5 rounded-md border shrink-0 ${
                taskNotifSummary.unseenCount > 0
                  ? 'bg-rose-500/15 border-rose-500/30 text-rose-500'
                  : 'bg-emerald-500/15 border-emerald-500/30 text-emerald-500'
              }`}>
                <BellRing className="w-3.5 h-3.5" />
                {taskNotifSummary.unseenCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[14px] h-[14px] px-0.5 rounded-full bg-rose-600 text-white text-[8px] font-black flex items-center justify-center tabular-nums">
                    {taskNotifSummary.unseenCount}
                  </span>
                )}
              </div>
              <div className="min-w-0 flex items-center gap-1.5 flex-wrap">
                <span className="text-[11px] sm:text-xs font-bold tracking-tight truncate">
                  Alerts &amp; Shortcuts
                </span>
                <span className={`text-[9.5px] font-semibold whitespace-nowrap ${
                  notifPermission === 'granted' && !isNotifMuted
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-amber-600 dark:text-amber-400'
                }`}>
                  · {isNotifMuted ? 'Muted' : notifPermission === 'granted' ? 'Push On' : 'Off'}
                </span>
                <span className="text-[9.5px] opacity-65 tabular-nums whitespace-nowrap">
                  ({taskNotifSummary.unseenCount} New)
                </span>
              </div>
            </button>

            <div className="flex items-center gap-1 shrink-0">
              {taskNotifSummary.unseenCount > 0 && (
                <button
                  type="button"
                  onClick={handleMarkAllAlertsSeen}
                  className="px-1.5 py-1 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white text-[9.5px] font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap"
                  title="Mark all notifications seen"
                >
                  <CheckCheck className="w-3 h-3" />
                  <span className="hidden xs:inline">Seen</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setShowNotifQueue((v) => !v)}
                className={`px-1.5 py-1 rounded-md border text-[9.5px] font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap ${
                  isDark || isRoyal || isLuxury ? 'border-white/15 hover:bg-white/10' : 'border-slate-300 bg-white hover:bg-slate-100'
                }`}
              >
                <Radio className="w-2.5 h-2.5 text-teal-500" />
                <span>{showNotifQueue ? 'Hide' : `Alerts (${taskNotifSummary.unseenCount})`}</span>
              </button>

              <button
                type="button"
                onClick={handleToggleMuteNotifs}
                className={`p-1 rounded-md border cursor-pointer ${
                  isDark || isRoyal || isLuxury ? 'border-white/15 hover:bg-white/10' : 'border-slate-300 bg-white hover:bg-slate-100'
                }`}
                title={isNotifMuted ? 'Unmute Task Alerts' : 'Mute Task Alerts'}
              >
                {isNotifMuted ? <BellOff className="w-3 h-3 text-amber-500" /> : <Bell className="w-3 h-3 text-emerald-500" />}
              </button>

              <button
                type="button"
                onClick={() => setIsAlertsBarExpanded((v) => !v)}
                className={`p-1 rounded-md border cursor-pointer transition-colors ${
                  isDark || isRoyal || isLuxury ? 'border-white/15 hover:bg-white/10' : 'border-slate-300 bg-white hover:bg-slate-100'
                }`}
                title={isAlertsBarExpanded ? 'Minimize Controls' : 'Expand Shortcuts & Alert Controls'}
              >
                {isAlertsBarExpanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
              </button>
            </div>
          </div>

          {isAlertsBarExpanded && (
            <div className="pt-1.5 border-t border-current/10 space-y-1.5">
              <div className="flex items-center gap-1 overflow-x-auto scrollbar-none">
                {notifPermission !== 'granted' && (
                  <button
                    type="button"
                    onClick={handleEnableMobileAlerts}
                    className="px-2 py-1 rounded-md bg-teal-600 hover:bg-teal-700 text-white text-[10px] font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Bell className="w-3 h-3" />
                    <span>Enable Push</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleSendTestAlert}
                  className={`px-2 py-1 rounded-md border text-[10px] font-bold cursor-pointer whitespace-nowrap shrink-0 ${
                    isDark || isRoyal || isLuxury ? 'border-white/15 hover:bg-white/10' : 'border-slate-300 bg-white hover:bg-slate-100'
                  }`}
                >
                  Test Alert
                </button>

                {taskNotifSummary.seenCount > 0 && (
                  <button
                    type="button"
                    onClick={handleResetSeenAlerts}
                    className={`px-2 py-1 rounded-md border text-[10px] font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0 ${
                      isDark || isRoyal || isLuxury ? 'border-white/15 hover:bg-white/10' : 'border-slate-300 bg-white hover:bg-slate-100'
                    }`}
                    title="Reset seen notifications history"
                  >
                    <RotateCcw className="w-3 h-3 opacity-75" />
                    <span>Reset ({taskNotifSummary.seenCount})</span>
                  </button>
                )}
              </div>

              {setActiveTab && (
                <div className="flex items-center gap-1 overflow-x-auto scrollbar-none">
                  <button
                    type="button"
                    onClick={() => setActiveTab('MEMBERSHIP_HUB')}
                    className="px-2 py-1 rounded-md bg-cyan-600/90 hover:bg-cyan-500 text-white text-[10px] font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Zap className="w-3 h-3" />
                    <span>Renew</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('IDENTITY_VERIFICATION')}
                    className="px-2 py-1 rounded-md bg-violet-600/90 hover:bg-violet-500 text-white text-[10px] font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <UserCheck className="w-3 h-3" />
                    <span>Checking</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('FEE_INSTALLMENTS')}
                    className="px-2 py-1 rounded-md bg-amber-500 hover:bg-amber-400 text-slate-950 text-[10px] font-black flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Coins className="w-3 h-3" />
                    <span>Installments</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('WHATSAPP_DISPATCH')}
                    className="px-2 py-1 rounded-md bg-emerald-600/90 hover:bg-emerald-500 text-white text-[10px] font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <MessageCircle className="w-3 h-3" />
                    <span>WhatsApp</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('ALLOCATION')}
                    className={`px-2 py-1 rounded-md border text-[10px] font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0 ${
                      isDark || isRoyal || isLuxury ? 'border-white/15 hover:bg-white/10' : 'border-slate-300 bg-white hover:bg-slate-100'
                    }`}
                  >
                    <Grid className="w-3 h-3 text-teal-500" />
                    <span>Seat Grid</span>
                  </button>
                </div>
              )}
            </div>
          )}

          {showNotifQueue && (
            <div className="pt-1.5 border-t border-current/10 space-y-1 max-h-48 overflow-y-auto custom-scrollbar">
              {taskNotifSummary.unseenItems.length === 0 ? (
                <div className="py-2 text-center text-[11px] opacity-70">
                  Sabhi aaj ke task alerts dekh liye gaye hain.
                </div>
              ) : (
                taskNotifSummary.unseenItems.map((alert) => (
                  <div
                    key={alert.id}
                    className="p-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 text-slate-900 dark:text-slate-100"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase ${
                          alert.priority === 'HIGH'
                            ? 'bg-rose-500/15 text-rose-600 dark:text-rose-300'
                            : 'bg-teal-500/15 text-teal-700 dark:text-teal-300'
                        }`}>
                          {alert.kind}
                        </span>
                        <p className="text-[11px] font-bold truncate">{alert.title}</p>
                      </div>
                      <p className="text-[10px] opacity-75 mt-0.5 line-clamp-2">{alert.body}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleMarkSingleAlertSeen(alert.id)}
                      className="px-2 py-1 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-bold shrink-0 cursor-pointer transition-colors"
                    >
                      Seen
                    </button>
                  </div>
                ))
              )}
            </div>
          )}
        </div>

        {/* COMPACT SINGLE-LINE TOP STATS METRIC CARDS ROW */}
        <div className="flex flex-nowrap items-stretch gap-1.5 mt-2 overflow-x-auto scrollbar-none sm:grid sm:grid-cols-5 sm:gap-2">
          {/* Card 1: Expired Today */}
          <button
            type="button"
            onClick={() => { setActiveSubTab('EXPIRED'); setExpiryFilter('TODAY'); }}
            className={`text-left px-2 py-1.5 sm:px-2.5 sm:py-2 rounded-lg border transition-colors cursor-pointer min-w-[92px] sm:min-w-0 flex-1 shrink-0 ${
              activeSubTab === 'EXPIRED' && expiryFilter === 'TODAY'
                ? 'border-rose-500 bg-rose-500/10'
                : isDark || isRoyal || isLuxury
                  ? 'border-white/10 bg-white/5 hover:border-rose-500/40'
                  : 'border-slate-200 bg-slate-50/70 hover:border-rose-400'
            }`}
          >
            <div className="flex items-center justify-between gap-1 text-[9.5px] sm:text-[10.5px] font-bold opacity-80">
              <span className="truncate">Today (आज)</span>
              <PhoneCall className="w-3 h-3 text-rose-500 shrink-0" />
            </div>
            <div className="text-base sm:text-xl font-black tabular-nums leading-tight mt-0.5 text-rose-600 dark:text-rose-400">
              {stats.expiredTodayCount}
            </div>
            <p className="text-[9px] opacity-60 truncate leading-tight">Expired today</p>
          </button>

          {/* Card 2: Last 7 Days Expired */}
          <button
            type="button"
            onClick={() => { setActiveSubTab('EXPIRED'); setExpiryFilter('LAST_7_DAYS'); }}
            className={`text-left px-2 py-1.5 sm:px-2.5 sm:py-2 rounded-lg border transition-colors cursor-pointer min-w-[92px] sm:min-w-0 flex-1 shrink-0 ${
              activeSubTab === 'EXPIRED' && expiryFilter === 'LAST_7_DAYS'
                ? 'border-amber-500 bg-amber-500/10'
                : isDark || isRoyal || isLuxury
                  ? 'border-white/10 bg-white/5 hover:border-amber-500/40'
                  : 'border-slate-200 bg-slate-50/70 hover:border-amber-400'
            }`}
          >
            <div className="flex items-center justify-between gap-1 text-[9.5px] sm:text-[10.5px] font-bold opacity-80">
              <span className="truncate">7 Days (7 दिन)</span>
              <AlertTriangle className="w-3 h-3 text-amber-500 shrink-0" />
            </div>
            <div className="text-base sm:text-xl font-black tabular-nums leading-tight mt-0.5 text-amber-600 dark:text-amber-400">
              {stats.last7DaysExpiredCount}
            </div>
            <p className="text-[9px] opacity-60 truncate leading-tight">Unrenewed</p>
          </button>

          {/* Card 3: Live Vacant Seats */}
          <button
            type="button"
            onClick={() => setActiveSubTab('VACANT_SEATS')}
            className={`text-left px-2 py-1.5 sm:px-2.5 sm:py-2 rounded-lg border transition-colors cursor-pointer min-w-[96px] sm:min-w-0 flex-1 shrink-0 ${
              activeSubTab === 'VACANT_SEATS'
                ? 'border-amber-500 bg-amber-500/15'
                : isDark || isRoyal || isLuxury
                  ? 'border-white/10 bg-white/5 hover:border-amber-500/40'
                  : 'border-slate-200 bg-slate-50/70 hover:border-amber-400'
            }`}
          >
            <div className="flex items-center justify-between gap-1 text-[9.5px] sm:text-[10.5px] font-bold opacity-80">
              <span className="truncate">Vacant (खाली)</span>
              <Armchair className="w-3 h-3 text-amber-500 shrink-0" />
            </div>
            <div className="text-base sm:text-xl font-black tabular-nums leading-tight mt-0.5 text-amber-600 dark:text-amber-400 flex items-baseline gap-1">
              <span>{stats.totalVacantCount}</span>
              {stats.yellowExpiredVacantCount > 0 && (
                <span className="text-[9px] font-bold text-rose-600 dark:text-rose-400 truncate">
                  {stats.yellowExpiredVacantCount} Exp
                </span>
              )}
            </div>
            <p className="text-[9px] opacity-60 truncate leading-tight">Vacant radar</p>
          </button>

          {/* Card 4: Fee Installments Due */}
          <button
            type="button"
            onClick={() => setActiveSubTab('DUES')}
            className={`text-left px-2 py-1.5 sm:px-2.5 sm:py-2 rounded-lg border transition-colors cursor-pointer min-w-[88px] sm:min-w-0 flex-1 shrink-0 ${
              activeSubTab === 'DUES'
                ? 'border-teal-500 bg-teal-500/10'
                : isDark || isRoyal || isLuxury
                  ? 'border-white/10 bg-white/5 hover:border-teal-500/40'
                  : 'border-slate-200 bg-slate-50/70 hover:border-teal-400'
            }`}
          >
            <div className="flex items-center justify-between gap-1 text-[9.5px] sm:text-[10.5px] font-bold opacity-80">
              <span className="truncate">Dues (बकाया)</span>
              <Coins className="w-3 h-3 text-teal-500 shrink-0" />
            </div>
            <div className="text-base sm:text-xl font-black tabular-nums leading-tight mt-0.5 text-teal-600 dark:text-teal-400">
              {stats.dueCount}
            </div>
            <p className="text-[9px] opacity-60 truncate leading-tight">Pending dues</p>
          </button>

          {/* Card 5: Daily Tasks Checklist */}
          <button
            type="button"
            onClick={() => setActiveSubTab('TASKS')}
            className={`text-left px-2 py-1.5 sm:px-2.5 sm:py-2 rounded-lg border transition-colors cursor-pointer min-w-[98px] sm:min-w-0 flex-1 shrink-0 ${
              activeSubTab === 'TASKS'
                ? 'border-emerald-500 bg-emerald-500/10'
                : isDark || isRoyal || isLuxury
                  ? 'border-white/10 bg-white/5 hover:border-emerald-500/40'
                  : 'border-slate-200 bg-slate-50/70 hover:border-emerald-400'
            }`}
          >
            <div className="flex items-center justify-between gap-1 text-[9.5px] sm:text-[10.5px] font-bold opacity-80">
              <span className="truncate">Checklist</span>
              <CheckCircle2 className="w-3 h-3 text-emerald-500 shrink-0" />
            </div>
            <div className="text-base sm:text-xl font-black tabular-nums leading-tight mt-0.5 text-emerald-600 dark:text-emerald-400">
              {stats.tasksDone}/{stats.totalTasks} <span className="text-[9.5px] font-semibold opacity-70">{stats.taskPercent}%</span>
            </div>
            <div className="w-full bg-black/10 dark:bg-white/10 h-1 rounded-full mt-1 overflow-hidden">
              <div 
                className="bg-emerald-500 h-full rounded-full transition-all duration-300"
                style={{ width: `${stats.taskPercent}%` }}
              />
            </div>
          </button>
        </div>
      </div>

      {/* 2. SUB-NAVIGATION TABS & GLOBAL SEARCH */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
        {/* Sub Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none">
          <button
            type="button"
            onClick={() => setActiveSubTab('EXPIRED')}
            className={`px-4 py-2.5 rounded-2xl text-xs font-black uppercase tracking-wider flex items-center gap-2 shrink-0 transition-all cursor-pointer ${
              activeSubTab === 'EXPIRED'
                ? 'bg-rose-600 text-white shadow-md'
                : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <PhoneCall className="w-4 h-4" />
            <span>Expired Members ({expiredMembersList.length})</span>
          </button>

          {/* New Vacant Seats Radar Tab */}
          <button
            type="button"
            onClick={() => setActiveSubTab('VACANT_SEATS')}
            className={`px-4 py-2.5 rounded-2xl text-xs font-black uppercase tracking-wider flex items-center gap-2 shrink-0 transition-all cursor-pointer ${
              activeSubTab === 'VACANT_SEATS'
                ? 'bg-amber-500 text-slate-950 font-black shadow-md ring-2 ring-amber-400'
                : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <Armchair className="w-4 h-4" />
            <span>Vacant Seats ({stats.totalVacantCount})</span>
            {stats.yellowExpiredVacantCount > 0 && (
              <span className="px-1.5 py-0.2 rounded-full text-[9px] bg-amber-400 text-slate-950 font-black">
                🟡 {stats.yellowExpiredVacantCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveSubTab('DUES')}
            className={`px-4 py-2.5 rounded-2xl text-xs font-black uppercase tracking-wider flex items-center gap-2 shrink-0 transition-all cursor-pointer ${
              activeSubTab === 'DUES'
                ? 'bg-teal-600 text-white shadow-md'
                : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <Coins className="w-4 h-4" />
            <span>Installment Dues ({pendingDuesList.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveSubTab('TASKS')}
            className={`px-4 py-2.5 rounded-2xl text-xs font-black uppercase tracking-wider flex items-center gap-2 shrink-0 transition-all cursor-pointer ${
              activeSubTab === 'TASKS'
                ? 'bg-emerald-600 text-white shadow-md'
                : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <CheckSquare className="w-4 h-4" />
            <span>Daily Tasks ({stats.tasksDone}/{stats.totalTasks})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveSubTab('RECEIPTS')}
            className={`px-4 py-2.5 rounded-2xl text-xs font-black uppercase tracking-wider flex items-center gap-2 shrink-0 transition-all cursor-pointer ${
              activeSubTab === 'RECEIPTS'
                ? 'bg-indigo-600 text-white shadow-md'
                : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <Receipt className="w-4 h-4" />
            <span>Receipts Lookup</span>
          </button>
        </div>

        {/* Global Search Input */}
        {activeSubTab !== 'VACANT_SEATS' && (
          <div className="relative min-w-0 w-full sm:w-auto sm:min-w-[220px]">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder="Search member, phone, seat, receipt..."
              className="w-full pl-9 pr-4 py-2 rounded-xl text-xs font-bold bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 outline-none focus:border-teal-500"
            />
          </div>
        )}
      </div>

      {/* 2B. ADMIN-WISE RECEIPT ENTRY FILTER BAR (EXPIRED & INSTALLMENT DUES FOLLOW-UPS) */}
      {(activeSubTab === 'EXPIRED' || activeSubTab === 'DUES') && (
        <div className={`p-3 rounded-2xl border space-y-2 ${isDark || isRoyal || isLuxury ? 'bg-indigo-950/35 border-indigo-500/30' : 'bg-indigo-50/70 border-indigo-200'}`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <UserCheck className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
              <span className="text-[11px] font-black uppercase tracking-wider text-indigo-900 dark:text-indigo-200">
                Admin Receipt Filter (रसीद एंट्री एडमिन के अनुसार कॉल / WhatsApp)
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              {selectedAdminFilter !== 'ALL' && (
                <button
                  type="button"
                  onClick={() => setSelectedAdminFilter('ALL')}
                  className="px-2.5 py-1 rounded-lg text-[10px] font-black uppercase bg-rose-500/15 text-rose-600 dark:text-rose-300 border border-rose-500/30 hover:bg-rose-500/25 cursor-pointer"
                >
                  Reset Filter
                </button>
              )}
              <button
                type="button"
                onClick={handleCopyFilteredFollowUpList}
                className="px-2.5 py-1 rounded-lg text-[10px] font-black uppercase bg-white dark:bg-slate-900 border border-indigo-300 dark:border-indigo-500/40 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-600 hover:text-white transition-all cursor-pointer flex items-center gap-1"
                title="Copy filtered members list for Call/WhatsApp tracking"
              >
                <FileText className="w-3 h-3" />
                <span>Copy List</span>
              </button>
            </div>
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 scrollbar-none">
            <button
              type="button"
              onClick={() => setSelectedAdminFilter('ALL')}
              className={`min-h-[34px] px-3 py-1 rounded-xl text-xs font-black transition-all cursor-pointer whitespace-nowrap shrink-0 tabular-nums ${
                selectedAdminFilter === 'ALL'
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:border-indigo-400'
              }`}
            >
              All Admins ({activeSubTab === 'DUES' ? adminFilterBreakdown.totalDues : adminFilterBreakdown.totalExpired})
            </button>

            <button
              type="button"
              onClick={() => setSelectedAdminFilter('MINE')}
              className={`min-h-[34px] px-3 py-1 rounded-xl text-xs font-black transition-all cursor-pointer whitespace-nowrap shrink-0 tabular-nums flex items-center gap-1 ${
                selectedAdminFilter === 'MINE'
                  ? 'bg-emerald-600 text-white shadow-sm ring-2 ring-emerald-400/40'
                  : 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 hover:bg-emerald-500/20'
              }`}
            >
              <span>⭐ My Receipts ({currentUser.name.split(' ')[0]})</span>
              <span className="px-1.5 py-0.2 rounded-md bg-black/15 dark:bg-white/15 text-[10px]">
                {activeSubTab === 'DUES' ? adminFilterBreakdown.myDueCount : adminFilterBreakdown.myExpiredCount}
              </span>
            </button>

            {adminFilterBreakdown.admins.map(adm => {
              const count = activeSubTab === 'DUES' ? adm.dueCount : adm.expiredCount;
              if (count === 0) return null;
              const isSelected = selectedAdminFilter === adm.key;
              return (
                <button
                  key={adm.key}
                  type="button"
                  onClick={() => setSelectedAdminFilter(adm.key)}
                  className={`min-h-[34px] px-3 py-1 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap shrink-0 tabular-nums flex items-center gap-1.5 ${
                    isSelected
                      ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-950 font-black shadow-sm'
                      : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:border-indigo-400'
                  }`}
                >
                  <UserIcon className="w-3 h-3 opacity-70" />
                  <span>{adm.name}</span>
                  <span className={`px-1.5 py-0.2 rounded-md text-[10px] font-black ${isSelected ? 'bg-indigo-500 text-white' : 'bg-slate-100 dark:bg-slate-800 text-indigo-600 dark:text-indigo-300'}`}>
                    {count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* 3. TAB 1: EXPIRED MEMBERS ROSTER (WITH OUTREACH DEDUP TRACKING, PROPER TEMPLATES, CALL & WHATSAPP) */}
      {activeSubTab === 'EXPIRED' && (
        <div className="space-y-4 animate-in fade-in duration-300">
          {/* Sub filter chips + Outreach Controls */}
          <div className={`p-3.5 rounded-2xl border space-y-3 ${isDark ? 'bg-slate-900/70 border-slate-800' : 'bg-white border-slate-200'}`}>
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-[11px] font-black uppercase text-slate-400 mr-1">Timeframe:</span>
                {([
                  { id: 'LAST_7_DAYS', label: 'Last 7 Days (7 दिन)' },
                  { id: 'TODAY', label: 'Expired Today (आज)' },
                  { id: 'UPCOMING', label: 'Expiring Soon (आगामी)' },
                  { id: 'ALL', label: 'All Recent (सभी)' }
                ] as const).map(f => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setExpiryFilter(f.id as any)}
                    className={`px-3 py-1 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                      expiryFilter === f.id
                        ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-950 font-black shadow-xs'
                        : 'text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-800'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              {/* Message Template Quick Selector */}
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-[10px] font-black uppercase text-slate-400">WhatsApp Template:</span>
                <select
                  value={selectedTemplateId}
                  onChange={e => setSelectedTemplateId(e.target.value as OutreachTemplateId)}
                  className="px-2.5 py-1.5 rounded-xl text-xs font-bold bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 outline-none"
                >
                  <option value="EXPIRY_POLITE">💬 विनम्र रिमाइंडर (Polite + UPI)</option>
                  <option value="EXPIRY_URGENT_HOLD">⚠️ सीट होल्ड अंतिम सूचना (Urgent Hold)</option>
                  <option value="RENEWAL_OFFER">✨ रिन्यूअल ऑफर + शुल्क (Renewal Info)</option>
                  <option value="DUES_REMINDER">💰 बकाया + रिन्यूअल सूचना (Due Notice)</option>
                </select>
              </div>
            </div>

            {/* Color Legend + Outreach Filter Chips */}
            <div className="flex flex-col gap-2.5 pt-2.5 border-t border-slate-200 dark:border-slate-800">
              {/* 4-Color Glossy Card Status Legend */}
              <div className="flex flex-wrap items-center gap-2 text-[10.5px] font-bold">
                <span className="uppercase text-[9.5px] font-black tracking-wider opacity-60">Card Color Status:</span>
                <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-lg bg-rose-500/15 border border-rose-500/35 text-rose-600 dark:text-rose-300">
                  <span className="w-2 h-2 rounded-full bg-rose-500" />
                  Call &amp; WA Pending
                </span>
                <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-lg bg-emerald-500/15 border border-emerald-500/35 text-emerald-700 dark:text-emerald-300">
                  <span className="w-2 h-2 rounded-full bg-emerald-500" />
                  Called Only
                </span>
                <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-lg bg-cyan-500/15 border border-cyan-500/35 text-cyan-700 dark:text-cyan-300">
                  <span className="w-2 h-2 rounded-full bg-cyan-500" />
                  WhatsApp Sent
                </span>
                <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-lg bg-amber-500/20 border border-amber-400/50 text-amber-700 dark:text-amber-300">
                  <span className="w-2 h-2 rounded-full bg-amber-400" />
                  Call + WA Both Done
                </span>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <button
                    type="button"
                    onClick={() => { setOutreachFilter('ALL'); setShowMessagedLogView(false); }}
                    className={`min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-black transition-all cursor-pointer tabular-nums whitespace-nowrap shrink-0 ${
                      outreachFilter === 'ALL' && !showMessagedLogView
                        ? 'bg-indigo-600 text-white shadow-xs'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                    }`}
                  >
                    All ({outreachStats.total})
                  </button>
                  <button
                    type="button"
                    onClick={() => { setOutreachFilter('NONE_CONTACTED'); setShowMessagedLogView(false); }}
                    className={`min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-black transition-all cursor-pointer tabular-nums whitespace-nowrap shrink-0 ${
                      outreachFilter === 'NONE_CONTACTED' && !showMessagedLogView
                        ? 'bg-rose-600 text-white shadow-xs'
                        : 'bg-rose-500/10 text-rose-700 dark:text-rose-300 border border-rose-500/30 hover:bg-rose-500/20'
                    }`}
                  >
                    🔴 Not Contacted ({outreachStats.noneContacted})
                  </button>
                  <button
                    type="button"
                    onClick={() => { setOutreachFilter('PENDING_MSG'); setShowMessagedLogView(false); }}
                    className={`min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-black transition-all cursor-pointer tabular-nums whitespace-nowrap shrink-0 ${
                      outreachFilter === 'PENDING_MSG' && !showMessagedLogView
                        ? 'bg-orange-600 text-white shadow-xs'
                        : 'bg-orange-500/10 text-orange-700 dark:text-orange-300 border border-orange-500/25 hover:bg-orange-500/20'
                    }`}
                  >
                    ⏳ WA Pending ({outreachStats.pendingMsg})
                  </button>
                  <button
                    type="button"
                    onClick={() => { setOutreachFilter('CALLED'); setShowMessagedLogView(false); }}
                    className={`min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-black transition-all cursor-pointer tabular-nums whitespace-nowrap shrink-0 ${
                      outreachFilter === 'CALLED' && !showMessagedLogView
                        ? 'bg-emerald-600 text-white shadow-xs'
                        : 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 hover:bg-emerald-500/20'
                    }`}
                  >
                    📞 Called ({outreachStats.called})
                  </button>
                  <button
                    type="button"
                    onClick={() => { setOutreachFilter('MESSAGED'); setShowMessagedLogView(false); }}
                    className={`min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-black transition-all cursor-pointer tabular-nums whitespace-nowrap shrink-0 ${
                      outreachFilter === 'MESSAGED' && !showMessagedLogView
                        ? 'bg-cyan-600 text-white shadow-xs'
                        : 'bg-cyan-500/10 text-cyan-700 dark:text-cyan-300 border border-cyan-500/30 hover:bg-cyan-500/20'
                    }`}
                  >
                    💬 WA Sent ({outreachStats.messaged})
                  </button>
                  <button
                    type="button"
                    onClick={() => { setOutreachFilter('BOTH_DONE'); setShowMessagedLogView(false); }}
                    className={`min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-black transition-all cursor-pointer tabular-nums whitespace-nowrap shrink-0 ${
                      outreachFilter === 'BOTH_DONE' && !showMessagedLogView
                        ? 'bg-amber-500 text-slate-950 shadow-xs'
                        : 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/35 hover:bg-amber-500/25'
                    }`}
                  >
                    🌟 Both Done ({outreachStats.bothDone})
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setShowMessagedLogView(!showMessagedLogView)}
                  className={`min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-black border transition-all cursor-pointer whitespace-nowrap shrink-0 flex items-center gap-1.5 ${
                    showMessagedLogView
                      ? 'bg-emerald-600 text-white border-emerald-500'
                      : 'bg-slate-100 dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-emerald-500/50'
                  }`}
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>{showMessagedLogView ? 'Back to Cards' : `Sent Messages Log (${outreachStats.messaged})`}</span>
                </button>
              </div>
            </div>
          </div>

          {showMessagedLogView ? (
            /* SEPARATE ALREADY MESSAGED ROSTER TABLE SO STAFF NEVER RE-SEND BY MISTAKE */
            <div className="rounded-2xl border border-emerald-500/30 bg-white dark:bg-slate-900 overflow-hidden shadow-sm">
              <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 bg-emerald-500/10">
                <div>
                  <h4 className="text-sm font-black text-emerald-800 dark:text-emerald-300 uppercase">
                    Already Messaged Expired Members ({outreachStats.messaged})
                  </h4>
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    इन सदस्यों को पहले ही WhatsApp रिमाइंडर भेजा जा चुका है — बार-बार मैसेज भेजने से बचें।
                  </p>
                </div>
              </div>
              {timeframeExpiredMembers.filter(item => Number(outreachMap[item.booking.id]?.msgCount || 0) > 0 || outreachMap[item.booking.id]?.status === 'WHATSAPP_SENT').length === 0 ? (
                <div className="p-10 text-center text-xs font-bold text-slate-500">
                  इस टाइमफ्रेम में अभी तक किसी भी एक्सपायर्ड सदस्य को WhatsApp नहीं भेजा गया है।
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 text-[10px] font-black uppercase text-slate-500">
                        <th className="py-2.5 px-4">Member & Phone</th>
                        <th className="py-2.5 px-4">Seat & Expiry</th>
                        <th className="py-2.5 px-4">Messages Sent</th>
                        <th className="py-2.5 px-4">Last Sent Time</th>
                        <th className="py-2.5 px-4">Follow-Up Status</th>
                        <th className="py-2.5 px-4 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {timeframeExpiredMembers
                        .filter(item => Number(outreachMap[item.booking.id]?.msgCount || 0) > 0 || outreachMap[item.booking.id]?.status === 'WHATSAPP_SENT')
                        .map(item => {
                          const log = outreachMap[item.booking.id];
                          return (
                            <tr key={item.booking.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                              <td className="py-3 px-4 font-bold">
                                <div className="text-slate-900 dark:text-white">{item.member?.name || 'Member'}</div>
                                <div className="font-mono text-[11px] text-slate-500 tabular-nums">{item.member?.phone || 'N/A'}</div>
                              </td>
                              <td className="py-3 px-4 font-mono tabular-nums">
                                <span className="font-black text-amber-600 dark:text-amber-400">Seat #{item.cleanSeatNumber}</span>
                                <span className="block text-[10px] text-slate-500">Exp: {item.endStr}</span>
                              </td>
                              <td className="py-3 px-4 font-mono tabular-nums">
                                <span className="px-2 py-0.5 rounded-lg bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-black">
                                  ✓ {log?.msgCount || 1}x Sent
                                </span>
                              </td>
                              <td className="py-3 px-4 font-mono text-[11px] text-slate-500 tabular-nums">
                                {log?.lastMsgAt ? formatIST(log.lastMsgAt) : formatIST(log?.timestamp)}
                              </td>
                              <td className="py-3 px-4">
                                <span className="text-[11px] font-bold text-slate-700 dark:text-slate-300">{log?.status || 'WHATSAPP_SENT'}</span>
                              </td>
                              <td className="py-3 px-4 text-right space-x-1.5 whitespace-nowrap">
                                <button
                                  type="button"
                                  onClick={() => openMessageComposerModal(item)}
                                  className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-emerald-600 hover:text-white font-bold text-[10px] cursor-pointer transition-colors"
                                >
                                  Edit & Resend
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setOutreachMap(resetOutreachRecord(item.booking.id))}
                                  className="px-2 py-1 rounded-lg text-rose-500 hover:bg-rose-500/10 font-bold text-[10px] cursor-pointer"
                                  title="Clear Sent Log"
                                >
                                  Clear
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          ) : expiredMembersList.length === 0 ? (
            <div className="p-12 text-center rounded-3xl border border-dashed border-slate-300 dark:border-slate-800">
              <CheckCircle2 className="w-12 h-12 text-emerald-500 mx-auto mb-2 opacity-60" />
              <h4 className="text-base font-black uppercase text-slate-700 dark:text-slate-300">
                {outreachFilter === 'PENDING_MSG'
                  ? 'All Expired Members Already Messaged!'
                  : 'All Members Active & Clear!'}
              </h4>
              <p className="text-xs text-slate-500 mt-1">
                {outreachFilter === 'PENDING_MSG'
                  ? 'सभी एक्सपायर्ड सदस्यों को रिमाइंडर भेजा जा चुका है।'
                  : `There are no expired memberships matching the selected ${expiryFilter} filter.`}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {expiredMembersList.map(item => {
                const { member, seat, booking, endStr, isExpiredToday, isOverdue, isUpcoming, diffDays, callLog } = item;
                const msgSentCount = Number(callLog?.msgCount || 0);
                const callMadeCount = Number(callLog?.callCount || 0);
                const isAlreadyMessaged = msgSentCount > 0 || callLog?.status === 'WHATSAPP_SENT';
                const hasBeenCalled = callMadeCount > 0 || Boolean(callLog?.status && callLog.status.startsWith('CALLED'));

                // 4 Distinct Shiny Chamakila Card Color Themes based on Outreach State:
                // 1) Both Called + WhatsApp -> Golden Amber Verified
                // 2) Called Only -> Emerald Green
                // 3) WhatsApp Sent Only -> Cyan / Sky Blue
                // 4) Neither (Not Contacted) -> Rose / Coral Red
                const outreachState =
                  hasBeenCalled && isAlreadyMessaged
                    ? 'BOTH_DONE'
                    : hasBeenCalled
                      ? 'CALLED_ONLY'
                      : isAlreadyMessaged
                        ? 'WA_ONLY'
                        : 'NONE';

                const outreachCardSurface =
                  outreachState === 'BOTH_DONE'
                    ? isDark
                      ? 'bg-gradient-to-br from-amber-500/20 via-yellow-500/10 to-orange-600/20 border-2 border-amber-400/75 shadow-lg shadow-amber-500/15'
                      : 'bg-gradient-to-br from-amber-50 via-yellow-50/90 to-orange-50 border-2 border-amber-400 shadow-md shadow-amber-500/15'
                    : outreachState === 'CALLED_ONLY'
                      ? isDark
                        ? 'bg-gradient-to-br from-emerald-500/20 via-teal-500/10 to-emerald-700/15 border-2 border-emerald-400/70 shadow-lg shadow-emerald-500/15'
                        : 'bg-gradient-to-br from-emerald-50 via-teal-50/80 to-green-50 border-2 border-emerald-400 shadow-md shadow-emerald-500/10'
                      : outreachState === 'WA_ONLY'
                        ? isDark
                          ? 'bg-gradient-to-br from-cyan-500/20 via-sky-500/10 to-blue-600/20 border-2 border-cyan-400/70 shadow-lg shadow-cyan-500/15'
                          : 'bg-gradient-to-br from-cyan-50 via-sky-50/85 to-blue-50 border-2 border-cyan-400 shadow-md shadow-cyan-500/10'
                        : isDark
                          ? 'bg-gradient-to-br from-rose-500/20 via-pink-500/10 to-orange-500/15 border-2 border-rose-500/60 shadow-lg shadow-rose-500/15'
                          : 'bg-gradient-to-br from-rose-50 via-pink-50/85 to-orange-50/70 border-2 border-rose-300 shadow-md shadow-rose-500/10';

                const outreachStatusChip =
                  outreachState === 'BOTH_DONE'
                    ? { label: '🌟 Call + WA Done', cls: 'bg-amber-400 text-slate-950' }
                    : outreachState === 'CALLED_ONLY'
                      ? { label: '📞 Called Only', cls: 'bg-emerald-600 text-white' }
                      : outreachState === 'WA_ONLY'
                        ? { label: '💬 WA Sent Only', cls: 'bg-cyan-600 text-white' }
                        : { label: '🔴 Not Contacted', cls: 'bg-rose-600 text-white' };

                return (
                  <Card
                    key={booking.id}
                    theme={theme}
                    className={`chamakila-card chamakila-card-active p-4 sm:p-5 rounded-2xl sm:rounded-3xl relative overflow-hidden flex flex-col justify-between group transition-all ${outreachCardSurface}`}
                  >
                    <div>
                      {/* Top Badges */}
                      <div className="flex items-center justify-between gap-1.5 flex-wrap mb-3">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className={`px-2.5 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider font-mono ${
                            isExpiredToday
                              ? 'bg-rose-600 text-white shadow-sm animate-pulse'
                              : isOverdue
                              ? 'bg-amber-500 text-slate-950 font-black'
                              : 'bg-teal-500/20 text-teal-700 dark:text-teal-300'
                          }`}>
                            {isExpiredToday 
                              ? 'आज समाप्त (Today)' 
                              : isOverdue 
                              ? `${Math.abs(diffDays)}d Expired` 
                              : `In ${diffDays} Days`}
                          </span>
                          <span className={`px-2 py-0.5 rounded-full text-[9px] font-black tracking-wide shadow-2xs ${outreachStatusChip.cls}`}>
                            {outreachStatusChip.label}
                          </span>
                        </div>

                        <span className="text-[10px] font-bold opacity-70 font-mono">
                          {endStr}
                        </span>
                      </div>

                      {/* Member Info Stack with Student Photo */}
                      <div className="flex items-start gap-3">
                        {member?.photoUrl ? (
                          <div 
                            onClick={() => openStudentPhotoLightbox({
                              photoUrl: member.photoUrl!,
                              studentName: member.name,
                              studentPhone: member.phone,
                              seatNumber: item.cleanSeatNumber,
                              cabinId: item.cabinName,
                              user: member,
                              booking: booking,
                              seat: seat
                            })}
                            className="relative group/avatar cursor-pointer shrink-0"
                            title="Click to view student photo (फोटो देखने के लिए क्लिक करें)"
                          >
                            <img
                              src={convertGoogleDriveUrlToDirect(member.photoUrl)}
                              alt={member.name}
                              referrerPolicy="no-referrer"
                              className={`w-12 h-12 rounded-2xl object-cover shadow-md border-2 transition-transform duration-200 group-hover/avatar:scale-105 active:scale-95 ${
                                isExpiredToday ? 'border-rose-500 ring-2 ring-rose-500/20' : 'border-amber-500 ring-2 ring-amber-500/20'
                              }`}
                            />
                            <div className="absolute -bottom-1 -right-1 p-0.5 rounded-full bg-slate-900 text-white text-[8px] opacity-0 group-hover/avatar:opacity-100 transition-opacity">
                              <Eye className="w-2.5 h-2.5" />
                            </div>
                          </div>
                        ) : (
                          <div className={`w-12 h-12 rounded-2xl flex items-center justify-center font-black text-white text-base shadow-md shrink-0 ${
                            isExpiredToday ? 'bg-gradient-to-br from-rose-500 to-red-600' : 'bg-gradient-to-br from-amber-500 to-orange-600'
                          }`}>
                            {member?.name?.charAt(0)?.toUpperCase() || '?'}
                          </div>
                        )}
                        <div className="min-w-0 flex-1">
                          <h4 className="text-base font-black truncate text-slate-900 dark:text-white">
                            {member?.name || 'Unknown Member'}
                          </h4>
                          <p className="text-xs font-mono font-bold text-slate-700 dark:text-slate-300 mt-0.5">
                            📞 {member?.phone || 'No Phone'}
                          </p>
                          <p className="text-[11px] text-slate-500 mt-0.5 font-semibold flex items-center gap-1.5 flex-wrap">
                            <span>रसीद:</span>
                            <button
                              type="button"
                              onClick={() => handleOpenReceipt(booking, member)}
                              className="px-2 py-0.5 rounded-lg bg-indigo-500/15 hover:bg-indigo-600 text-indigo-700 hover:text-white dark:text-indigo-300 dark:hover:text-white border border-indigo-500/30 font-mono font-bold text-[10px] transition-all cursor-pointer inline-flex items-center gap-1 active:scale-95 shadow-2xs"
                              title="Click to View Official Advance Receipt"
                            >
                              <Eye className="w-3 h-3" />
                              <span>#{booking.receiptNo || booking.id.slice(-6).toUpperCase()}</span>
                            </button>
                            <span>· Plan: ₹{formatRawINR(booking.amount || 0)}</span>
                            <span
                              className={`px-2 py-0.5 rounded-lg text-[9.5px] font-black inline-flex items-center gap-1 border ${
                                item.entryAdmin.isCurrentUser
                                  ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-700 dark:text-emerald-300'
                                  : 'bg-slate-200/70 dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                              }`}
                              title="Receipt Entry Admin"
                            >
                              <UserCheck className="w-2.5 h-2.5" />
                              <span>{item.entryAdmin.name}</span>
                            </span>
                          </p>
                        </div>
                      </div>

                      {/* HISTORICAL / PURANI SEAT INFORMATION WITH LIVE RADAR STATUS */}
                      <div className="mt-3 p-2.5 rounded-2xl bg-amber-500/10 dark:bg-amber-500/15 border border-amber-500/30 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <div className="p-1.5 rounded-xl bg-amber-500/20 text-amber-600 dark:text-amber-400 shrink-0">
                            <Armchair className="w-4 h-4" />
                          </div>
                          <div className="min-w-0">
                            <span className="text-[9px] font-black uppercase text-slate-500 dark:text-slate-400 block tracking-wider leading-none">
                              अंतिम प्रयुक्त सीट (Last Used Seat)
                            </span>
                            <div className="flex items-center gap-1.5 mt-0.5">
                              <span className="text-xs font-black text-amber-900 dark:text-amber-200">
                                Seat #{item.cleanSeatNumber}
                              </span>
                              {item.cabinName && (
                                <span className="text-[9px] font-bold text-slate-500 font-mono">
                                  ({item.cabinName})
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        {/* Current Seat State & Grid Jump */}
                        <div className="shrink-0 flex items-center gap-1.5">
                          {item.isSeatCurrentlyVacant ? (
                            <span className="px-2 py-0.5 rounded-md text-[8.5px] font-black uppercase bg-amber-400 text-slate-950 font-mono shadow-xs animate-pulse">
                              🟡 अभी खाली है
                            </span>
                          ) : item.isSeatOccupiedByOther ? (
                            <span className="px-1.5 py-0.5 rounded-md text-[8px] font-black uppercase bg-blue-500/20 text-blue-700 dark:text-blue-300 border border-blue-500/30 truncate max-w-[85px]" title={item.currentSeatOccupant?.name ? `Occupied by ${item.currentSeatOccupant.name}` : 'Occupied'}>
                              🔵 अन्य आवंटित
                            </span>
                          ) : (
                            <span className="px-1.5 py-0.5 rounded-md text-[8px] font-bold text-slate-400 border border-slate-300 dark:border-slate-700">
                              Reserved
                            </span>
                          )}

                          <button
                            type="button"
                            onClick={() => {
                              if (item.isSeatCurrentlyVacant) {
                                setActiveSubTab('VACANT_SEATS');
                                setVacantSearchQuery(item.cleanSeatNumber);
                              } else if (setActiveTab) {
                                setActiveTab('ALLOCATION');
                              }
                            }}
                            className="px-2 py-1 rounded-lg bg-amber-500/25 hover:bg-amber-500 text-amber-800 hover:text-slate-950 dark:text-amber-200 dark:hover:text-slate-950 font-black text-[9px] uppercase tracking-wider transition-all cursor-pointer flex items-center gap-0.5"
                            title="Locate seat in Grid Map"
                          >
                            <span>📍 मैप</span>
                          </button>
                        </div>
                      </div>

                      {/* SEAT HISTORY SHEET RECORD DETAILS */}
                      {item.latestSeatHistoryLog && (
                        <div className="mt-2 p-2 rounded-xl bg-slate-100 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/80 flex items-center justify-between gap-2">
                          <div className="min-w-0 flex items-center gap-1.5">
                            <span className="text-[9px] font-black uppercase text-indigo-600 dark:text-indigo-400 font-mono">
                              📜 Sheet Log:
                            </span>
                            <span className="text-[9.5px] font-bold text-slate-700 dark:text-slate-300 truncate">
                              {item.latestSeatHistoryLog.action} · {item.latestSeatHistoryLog.timestamp ? formatIST(item.latestSeatHistoryLog.timestamp) : ''}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedHistoryDossier({
                                member: item.member,
                                seat: item.seat,
                                cleanSeatNumber: item.cleanSeatNumber,
                                logs: item.seatHistoryTrail && item.seatHistoryTrail.length > 0 ? item.seatHistoryTrail : [item.latestSeatHistoryLog!],
                                title: `Seat History Dossier: ${item.member?.name || 'Member'}`
                              });
                            }}
                            className="px-2 py-0.5 rounded-lg bg-indigo-500/15 hover:bg-indigo-500 text-indigo-700 hover:text-white dark:text-indigo-300 dark:hover:text-white text-[8.5px] font-black uppercase tracking-wider shrink-0 transition-all cursor-pointer"
                          >
                            View Trail ({item.seatHistoryTrail?.length || 1})
                          </button>
                        </div>
                      )}

                      {/* Outreach Deduction Tracker Strip */}
                      <div className={`mt-3 px-2.5 py-2 rounded-xl border flex items-center justify-between gap-2 text-[10px] ${
                        isAlreadyMessaged
                          ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                          : 'bg-slate-100 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                      }`}>
                        <div className="min-w-0">
                          {isAlreadyMessaged ? (
                            <span className="font-black block truncate tabular-nums">
                              ✓ Messaged {msgSentCount || 1}x · {callLog?.lastMsgAt ? formatIST(callLog.lastMsgAt) : 'Sent'}
                            </span>
                          ) : (
                            <span className="font-bold block truncate">
                              ⏳ WhatsApp Message Pending
                            </span>
                          )}
                          {callMadeCount > 0 && (
                            <span className="text-[9px] font-mono opacity-80 block tabular-nums">
                              📞 Called {callMadeCount}x {callLog?.lastCallAt ? `(${formatIST(callLog.lastCallAt)})` : ''}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => openMessageComposerModal(item)}
                            className="px-2 py-0.5 rounded-lg bg-white/80 dark:bg-slate-900 border border-black/10 dark:border-white/10 text-[9px] font-black hover:border-emerald-500 cursor-pointer"
                            title="Preview / Customize Message"
                          >
                            Edit Msg
                          </button>
                          {(isAlreadyMessaged || callMadeCount > 0) && (
                            <button
                              type="button"
                              onClick={() => setOutreachMap(resetOutreachRecord(booking.id))}
                              className="p-1 rounded-lg hover:bg-rose-500/15 text-rose-500 cursor-pointer"
                              title="Reset Outreach Status"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Follow-up Status Tracker */}
                      <div className="mt-2.5 flex items-center justify-between gap-2 text-xs pt-2 border-t border-black/5 dark:border-white/5">
                        <span className="text-[10px] font-bold text-slate-400 uppercase">Follow-up:</span>
                        <select
                          value={callLog?.status || 'PENDING'}
                          onChange={e => updateCallLog(booking.id, e.target.value, '', {
                            userId: member?.id,
                            memberName: member?.name,
                            phone: member?.phone,
                            seatLabel: item.cleanSeatNumber
                          })}
                          className="px-2 py-1 rounded-lg text-[10.5px] font-bold bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 outline-none"
                        >
                          <option value="PENDING">⚪ Not Contacted</option>
                          <option value="WHATSAPP_SENT">💬 WhatsApp Sent</option>
                          <option value="CALLED">📞 Called</option>
                          <option value="CALLED_PROMISED">📞 Called - Paying Evening</option>
                          <option value="CALLED_RENEWING">⏳ Coming for Renewal</option>
                          <option value="NOT_ANSWERING">📵 Switched Off / No Answer</option>
                          <option value="VACATING">🚪 Vacating Seat</option>
                          <option value="RENEWED">✅ Renewed</option>
                        </select>
                      </div>
                    </div>

                    {/* Action Buttons Row: Call, WhatsApp, Receipt, Renew */}
                    <div className="mt-3.5 pt-3 border-t border-slate-200 dark:border-slate-800 grid grid-cols-2 xs:grid-cols-4 gap-1.5">
                      {member?.phone ? (
                        <a
                          href={`tel:${member.phone}`}
                          onClick={() => updateCallLog(booking.id, 'CALLED', 'Direct phone call initiated', {
                            userId: member.id,
                            memberName: member.name,
                            phone: member.phone,
                            seatLabel: item.cleanSeatNumber
                          })}
                          className="min-h-[40px] py-2 px-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-[10px] uppercase tracking-wider flex items-center justify-center gap-1 shadow-xs active:scale-95 transition-all text-center"
                          title="Direct Phone Call"
                        >
                          <PhoneCall className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate">{callMadeCount > 0 ? `Call (${callMadeCount})` : 'Call'}</span>
                        </a>
                      ) : (
                        <button disabled className="min-h-[40px] py-2 px-2 rounded-xl bg-slate-200 text-slate-400 text-[10px] font-bold opacity-50 text-center">
                          No Phone
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => sendExpiryWhatsApp(item)}
                        className={`min-h-[40px] py-2 px-2 rounded-xl font-black text-[10px] uppercase tracking-wider flex items-center justify-center gap-1 active:scale-95 transition-all cursor-pointer text-center border ${
                          isAlreadyMessaged
                            ? 'bg-cyan-600 hover:bg-cyan-500 border-cyan-400 text-white'
                            : 'bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-700 dark:text-cyan-300 border-cyan-500/40'
                        }`}
                        title={isAlreadyMessaged ? 'Already Messaged — Click to preview/resend' : 'Send WhatsApp Reminder'}
                      >
                        <MessageCircle className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">{isAlreadyMessaged ? `WA (${msgSentCount || 1})` : 'WhatsApp'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleOpenReceipt(booking, member)}
                        className="min-h-[40px] py-2 px-2 rounded-xl bg-indigo-600/15 hover:bg-indigo-600 text-indigo-700 hover:text-white dark:text-indigo-300 dark:hover:text-white border border-indigo-500/35 font-black text-[10px] uppercase tracking-wider flex items-center justify-center gap-1 active:scale-95 transition-all cursor-pointer text-center"
                        title="View Advance Digital Receipt"
                      >
                        <Eye className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">Receipt</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleTriggerRenewal(booking, member)}
                        className="min-h-[40px] py-2 px-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-[10px] uppercase tracking-wider flex items-center justify-center gap-1 shadow-xs active:scale-95 transition-all cursor-pointer text-center"
                        title="Renew Seat Now"
                      >
                        <Zap className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">Renew</span>
                      </button>
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* 4. TAB 2: VACANT SEATS LIVE RADAR (केवल खाली सीटें - YELLOW HIGHLIGHT FOR LAST 7 DAYS EXPIRY) */}
      {activeSubTab === 'VACANT_SEATS' && (
        <div className="space-y-4 animate-in fade-in duration-300">
          {/* Header Info & Filters */}
          <div className="p-4 sm:p-5 rounded-2xl bg-amber-500/10 border border-amber-500/30 space-y-3">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <Armchair className="w-5 h-5 text-amber-500 animate-pulse" />
                  <h3 className="text-base font-black uppercase text-slate-900 dark:text-white">
                    Vacant Seats Live Radar (केवल खाली सीटें)
                  </h3>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                  🟡 <span className="font-bold text-amber-600 dark:text-amber-400">Yellow Highlight:</span> पिछले 7 दिन में समाप्त हुई खाली सीटें (क्लिक करके सीधे छात्र की डिटेल्स देखें, कॉल करें या रिन्यू करें)।
                  {' '}🟢 <span className="font-bold text-emerald-600 dark:text-emerald-400">Green:</span> फ्रेश खाली सीटें (क्लिक करके 1-टैप में नया एडमिशन या सीट आवंटन करें)।
                </p>
              </div>

              {/* Counts Badge Pill & Matrix Link */}
              <div className="flex items-center gap-2 shrink-0 flex-wrap">
                <span className="px-3 py-1 rounded-xl bg-amber-500 text-slate-950 text-xs font-black font-mono shadow-sm">
                  🟡 {stats.yellowExpiredVacantCount} हाल ही में समाप्त
                </span>
                <span className="px-3 py-1 rounded-xl bg-emerald-600 text-white text-xs font-black font-mono shadow-sm">
                  🟢 {stats.freshVacantCount} फ्रेश उपलब्ध
                </span>
                {setActiveTab && (
                  <button
                    type="button"
                    onClick={() => setActiveTab('ALLOCATION')}
                    className="px-3 py-1 rounded-xl bg-slate-900 text-white dark:bg-white dark:text-slate-950 hover:bg-indigo-600 dark:hover:bg-indigo-400 dark:hover:text-white text-xs font-black uppercase tracking-wider transition-all cursor-pointer flex items-center gap-1 shadow-sm"
                  >
                    <Grid className="w-3.5 h-3.5" />
                    <span>पूर्ण सीट ग्रिड मैप</span>
                  </button>
                )}
              </div>
            </div>

            {/* Filter Chips & Search Bar */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-2 border-t border-amber-500/20">
              {/* Type Filter */}
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-[10px] font-black uppercase text-slate-400 mr-1">Filter:</span>
                <button
                  type="button"
                  onClick={() => setVacantTypeFilter('ALL')}
                  className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                    vacantTypeFilter === 'ALL'
                      ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-950 font-black shadow-xs'
                      : 'bg-black/5 dark:bg-white/5 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  All Vacant ({vacantSeatsData.length})
                </button>

                <button
                  type="button"
                  onClick={() => setVacantTypeFilter('YELLOW_EXPIRED')}
                  className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1 ${
                    vacantTypeFilter === 'YELLOW_EXPIRED'
                      ? 'bg-amber-500 text-slate-950 font-black shadow-xs'
                      : 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30'
                  }`}
                >
                  <span>🟡 Last 7 Days Expired ({stats.yellowExpiredVacantCount})</span>
                </button>

                <button
                  type="button"
                  onClick={() => setVacantTypeFilter('FRESH_AVAILABLE')}
                  className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1 ${
                    vacantTypeFilter === 'FRESH_AVAILABLE'
                      ? 'bg-emerald-600 text-white font-black shadow-xs'
                      : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30'
                  }`}
                >
                  <span>🟢 Fresh Available ({stats.freshVacantCount})</span>
                </button>
              </div>

              {/* Cabin Filters & Search */}
              <div className="flex items-center gap-2">
                <select
                  value={vacantCabinFilter}
                  onChange={e => setVacantCabinFilter(e.target.value)}
                  className="px-2.5 py-1.5 rounded-xl text-xs font-bold bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 outline-none"
                >
                  <option value="ALL">All Cabins (सभी केबिन)</option>
                  {availableCabins.map(cab => (
                    <option key={cab} value={cab}>{cab.replace(/^CABIN-/i, 'Cabin ')}</option>
                  ))}
                </select>

                <div className="relative min-w-[140px]">
                  <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400" />
                  <input
                    type="text"
                    value={vacantSearchQuery}
                    onChange={e => setVacantSearchQuery(e.target.value)}
                    placeholder="Search seat #..."
                    className="w-full pl-8 pr-2.5 py-1.5 rounded-xl text-xs font-bold bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 outline-none"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Vacant Seats Grid View */}
          {filteredVacantSeats.length === 0 ? (
            <div className="p-12 text-center rounded-3xl border border-dashed border-slate-300 dark:border-slate-800">
              <Armchair className="w-12 h-12 text-slate-400 mx-auto mb-2 opacity-50" />
              <h4 className="text-base font-black uppercase text-slate-700 dark:text-slate-300">
                No Vacant Seats Match Filters
              </h4>
              <p className="text-xs text-slate-500 mt-1">
                Either all seats are occupied or none match the selected filters.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
              {filteredVacantSeats.map(item => {
                const isYellow = item.isExpiredInLast7Days;

                return (
                  <div
                    key={item.seat.id}
                    onClick={() => {
                      if (isYellow) {
                        setSelectedExpiredSeat(item);
                      } else {
                        setSelectedVacantSeatForAssign(item.seat);
                      }
                    }}
                    className={`p-3.5 rounded-2xl border transition-all cursor-pointer flex flex-col justify-between relative overflow-hidden group select-none ${
                      isYellow
                        ? 'bg-amber-500/15 hover:bg-amber-500/25 border-2 border-amber-500 text-amber-950 dark:text-amber-100 shadow-md ring-2 ring-amber-400/40 hover:scale-102'
                        : 'bg-emerald-500/5 hover:bg-emerald-500/15 border border-emerald-500/30 text-slate-900 dark:text-slate-100 hover:scale-102'
                    }`}
                  >
                    {/* Top status tag */}
                    <div className="flex items-center justify-between gap-1 mb-2">
                      <span className={`px-1.5 py-0.5 rounded text-[8px] font-black uppercase font-mono ${
                        isYellow 
                          ? 'bg-amber-500 text-slate-950 animate-pulse' 
                          : 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                      }`}>
                        {isYellow ? `🟡 Expired ${item.daysAgo}d ago` : '🟢 Available'}
                      </span>
                      <span className="text-[9px] font-bold opacity-50 uppercase">{item.cabin}</span>
                    </div>

                    {/* Seat Number Display */}
                    <div className="py-2 text-center">
                      <div className="flex items-center justify-center gap-1">
                        <Armchair className={`w-4 h-4 ${isYellow ? 'text-amber-500' : 'text-emerald-500'}`} />
                        <span className="text-xl sm:text-2xl font-black font-mono tracking-tight">
                          {item.cleanSeatNumber}
                        </span>
                      </div>

                      {/* Expired Member Preview if Yellow */}
                      {isYellow && item.lastExpiredMember && (
                        <div className="mt-2 flex flex-col items-center">
                          {item.lastExpiredMember.photoUrl ? (
                            <img
                              src={convertGoogleDriveUrlToDirect(item.lastExpiredMember.photoUrl)}
                              alt={item.lastExpiredMember.name}
                              referrerPolicy="no-referrer"
                              className="w-11 h-11 rounded-xl object-cover border-2 border-amber-400 shadow-sm mb-1 hover:scale-110 transition-transform cursor-pointer"
                              onClick={(e) => {
                                e.stopPropagation();
                                openStudentPhotoLightbox({
                                  photoUrl: item.lastExpiredMember!.photoUrl!,
                                  studentName: item.lastExpiredMember!.name,
                                  studentPhone: item.lastExpiredMember!.phone,
                                  seatNumber: item.cleanSeatNumber,
                                  cabinId: item.cabin,
                                  user: item.lastExpiredMember,
                                  booking: item.lastExpiredBooking,
                                  seat: item.seat
                                });
                              }}
                              title="Click to view student photo"
                            />
                          ) : (
                            <div className="w-8 h-8 rounded-lg bg-amber-500/20 text-amber-700 dark:text-amber-300 font-black text-xs flex items-center justify-center mb-1">
                              {item.lastExpiredMember.name?.charAt(0)?.toUpperCase() || '?'}
                            </div>
                          )}
                          <p className="text-[10.5px] font-black truncate text-amber-900 dark:text-amber-200 max-w-[110px]">
                            {item.lastExpiredMember.name}
                          </p>
                          <p className="text-[9.5px] font-mono opacity-75 truncate max-w-[110px]">
                            {item.lastExpiredMember.phone}
                          </p>
                        </div>
                      )}

                      {/* Future Booking Indicator if reserved */}
                      {item.hasFutureBooking && (
                        <span className="mt-1 inline-block px-1.5 py-0.5 rounded text-[7.5px] font-black uppercase bg-indigo-500/20 text-indigo-700 dark:text-indigo-300 border border-indigo-500/30">
                          📅 Reserved {item.futureBooking?.startDate?.split('T')[0]}
                        </span>
                      )}
                    </div>

                    {/* Bottom Action Prompt */}
                    <div className="pt-2 border-t border-black/5 dark:border-white/5 text-center">
                      <span className={`text-[9px] font-black uppercase tracking-wider flex items-center justify-center gap-1 ${
                        isYellow ? 'text-amber-700 dark:text-amber-300' : 'text-emerald-600 dark:text-emerald-400'
                      }`}>
                        {isYellow ? 'View Member Dossier ►' : 'Assign Seat +'}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* ADVANCE VACANCY & EXPIRED SEATS AUDIT TRAIL TABLE */}
          <div className="mt-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden space-y-3">
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-slate-50 dark:bg-slate-950/40">
              <div className="flex items-center gap-2">
                <FileText className="w-4 h-4 text-amber-500" />
                <h4 className="text-xs sm:text-sm font-black uppercase text-slate-900 dark:text-white">
                  Vacancy & Expiry Audit Trail (विस्तृत एक्सपायरी व वेकेंसी ऑडिट लिस्ट)
                </h4>
              </div>
              <span className="text-[10.5px] font-bold text-slate-500">
                कुल खाली सीटें: {filteredVacantSeats.length} (हालिया समाप्त: {stats.yellowExpiredVacantCount})
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-100/70 dark:bg-slate-800/40 text-[10px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    <th className="py-2.5 px-4">सीट नं. (Seat)</th>
                    <th className="py-2.5 px-4">केबिन (Cabin)</th>
                    <th className="py-2.5 px-4">स्थिति (Status)</th>
                    <th className="py-2.5 px-4">पूर्व छात्र (Last Occupant)</th>
                    <th className="py-2.5 px-4">समाप्ति तिथि (Expiry Date)</th>
                    <th className="py-2.5 px-4 text-right">त्वरित कार्यवाही (Actions)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 font-medium">
                  {filteredVacantSeats.map(vSeat => {
                    const isYellow = vSeat.isExpiredInLast7Days;
                    const prevMember = vSeat.lastExpiredMember;

                    return (
                      <tr 
                        key={`vacant-audit-row-${vSeat.seat.id}`}
                        className={`hover:bg-black/5 dark:hover:bg-white/5 transition-colors ${
                          isYellow ? 'bg-amber-500/5' : ''
                        }`}
                      >
                        <td className="py-3 px-4 font-black">
                          <div className="flex items-center gap-1.5 font-mono text-sm">
                            <Armchair className={`w-4 h-4 ${isYellow ? 'text-amber-500' : 'text-emerald-500'}`} />
                            <span className={isYellow ? 'text-amber-600 dark:text-amber-400 font-black' : 'text-slate-900 dark:text-white'}>
                              {vSeat.cleanSeatNumber}
                            </span>
                          </div>
                        </td>

                        <td className="py-3 px-4 text-slate-500 font-mono text-xs">
                          {vSeat.cabin}
                        </td>

                        <td className="py-3 px-4">
                          {isYellow ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-black uppercase bg-amber-500 text-slate-950 font-mono shadow-xs">
                              🟡 {vSeat.daysAgo} दिन पहले समाप्त
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-black uppercase bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
                              🟢 फ्रेश उपलब्ध (Ready)
                            </span>
                          )}
                        </td>

                        <td className="py-3 px-4">
                          {prevMember ? (
                            <div className="flex items-center gap-2.5">
                              {prevMember.photoUrl ? (
                                <img
                                  src={convertGoogleDriveUrlToDirect(prevMember.photoUrl)}
                                  alt={prevMember.name}
                                  referrerPolicy="no-referrer"
                                  className="w-9 h-9 rounded-xl object-cover border border-amber-400/60 shadow-xs cursor-pointer hover:scale-105 transition-transform shrink-0"
                                  onClick={() => openStudentPhotoLightbox({
                                    photoUrl: prevMember.photoUrl!,
                                    studentName: prevMember.name,
                                    studentPhone: prevMember.phone,
                                    seatNumber: vSeat.cleanSeatNumber,
                                    cabinId: vSeat.cabin,
                                    user: prevMember,
                                    booking: vSeat.lastExpiredBooking,
                                    seat: vSeat.seat
                                  })}
                                  title="View student photo (फोटो देखें)"
                                />
                              ) : (
                                <div className="w-9 h-9 rounded-xl bg-amber-500/20 text-amber-700 dark:text-amber-300 font-black text-xs flex items-center justify-center shrink-0">
                                  {prevMember.name?.charAt(0)?.toUpperCase() || '?'}
                                </div>
                              )}
                              <div className="min-w-0">
                                <div className="font-black text-slate-900 dark:text-white truncate">
                                  {prevMember.name}
                                </div>
                                <div className="text-[10px] text-slate-500 font-mono">
                                  {prevMember.phone || 'No Phone'}
                                </div>
                              </div>
                            </div>
                          ) : (
                            <span className="text-slate-400 text-xs italic">
                              कोई पूर्व रिकॉर्ड नहीं (Fresh)
                            </span>
                          )}
                        </td>

                        <td className="py-3 px-4 font-mono text-xs">
                          {vSeat.lastExpiredDateStr ? (
                            <span className="text-amber-600 dark:text-amber-400 font-bold">
                              {vSeat.lastExpiredDateStr}
                            </span>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>

                        <td className="py-3 px-4 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            {isYellow && prevMember?.phone && (
                              <a
                                href={`tel:${prevMember.phone}`}
                                className="p-1.5 px-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-black text-[10px] uppercase tracking-wider flex items-center gap-1 shadow-xs transition-all"
                                title="Call Member"
                              >
                                <PhoneCall className="w-3 h-3" />
                                <span>Call</span>
                              </a>
                            )}

                            {isYellow ? (
                              <button
                                type="button"
                                onClick={() => setSelectedExpiredSeat(vSeat)}
                                className="p-1.5 px-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-[10px] uppercase tracking-wider flex items-center gap-1 shadow-xs transition-all cursor-pointer"
                              >
                                <Eye className="w-3 h-3" />
                                <span>Dossier</span>
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setSelectedVacantSeatForAssign(vSeat.seat)}
                                className="p-1.5 px-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-black text-[10px] uppercase tracking-wider flex items-center gap-1 shadow-xs transition-all cursor-pointer"
                              >
                                <UserPlus className="w-3 h-3" />
                                <span>Assign</span>
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* 5. TAB 3: PENDING FEE INSTALLMENTS */}
      {activeSubTab === 'DUES' && (
        <div className="space-y-4 animate-in fade-in duration-300">
          {pendingDuesList.length === 0 ? (
            <div className="p-12 text-center rounded-3xl border border-dashed border-slate-300 dark:border-slate-800">
              <CheckCircle2 className="w-12 h-12 text-emerald-500 mx-auto mb-2 opacity-60" />
              <h4 className="text-base font-black uppercase text-slate-700 dark:text-slate-300">
                All Fees Paid in Full!
              </h4>
              <p className="text-xs text-slate-500 mt-1">
                There are no pending fee installments or overdue balances.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {pendingDuesList.map(item => {
                const { member, seat, booking, due, total, paid, isOverdueDue } = item;
                return (
                  <Card
                    key={booking.id}
                    theme={theme}
                    className="p-4 sm:p-5 rounded-2xl sm:rounded-3xl border shadow-md relative overflow-hidden flex flex-col justify-between"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-3">
                        <span className="px-2.5 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider font-mono bg-amber-500 text-slate-950 shadow-sm animate-pulse">
                          किश्त बकाया: ₹{formatRawINR(due)}
                        </span>
                        <span className="text-[11px] font-mono font-bold text-slate-500">
                          Due Date: {booking.nextDueDate || 'Immediate'}
                        </span>
                      </div>

                      <div className="flex items-start gap-3">
                        {member?.photoUrl ? (
                          <div 
                            onClick={() => openStudentPhotoLightbox({
                              photoUrl: member.photoUrl!,
                              studentName: member.name,
                              studentPhone: member.phone,
                              seatNumber: seat ? formatCleanSeatNumber(seat.seatNumber, seats) : undefined,
                              user: member,
                              booking: booking,
                              seat: seat,
                              dueAmount: due,
                              paidAmount: paid,
                              totalAmount: total
                            })}
                            className="relative group/avatar cursor-pointer shrink-0"
                            title="Click to view student photo"
                          >
                            <img
                              src={convertGoogleDriveUrlToDirect(member.photoUrl)}
                              alt={member.name}
                              referrerPolicy="no-referrer"
                              className="w-12 h-12 rounded-2xl object-cover shadow-md border-2 border-amber-500 ring-2 ring-amber-500/20 transition-transform duration-200 group-hover/avatar:scale-105 active:scale-95"
                            />
                            <div className="absolute -bottom-1 -right-1 p-0.5 rounded-full bg-slate-900 text-white text-[8px] opacity-0 group-hover/avatar:opacity-100 transition-opacity">
                              <Eye className="w-2.5 h-2.5" />
                            </div>
                          </div>
                        ) : (
                          <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-amber-500 to-orange-600 flex items-center justify-center font-black text-white text-base shadow-md shrink-0">
                            {member?.name?.charAt(0)?.toUpperCase() || '?'}
                          </div>
                        )}
                        <div className="min-w-0 flex-1">
                          <h4 className="text-base font-black truncate text-slate-900 dark:text-white">
                            {member?.name || 'Unknown Member'}
                          </h4>
                          <p className="text-xs font-mono font-bold text-slate-700 dark:text-slate-300 mt-0.5">
                            📞 {member?.phone || 'No Phone'}
                          </p>
                          <p className="text-[11px] text-slate-500 mt-0.5 flex items-center gap-1.5 flex-wrap">
                            <span>
                              Seat: <span className="font-bold text-teal-600 dark:text-teal-400">{seat ? formatCleanSeatNumber(seat.seatNumber, seats) : 'Desk'}</span>
                              {' '}· Plan Fee: ₹{formatRawINR(total)} · Paid: ₹{formatRawINR(paid)}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-lg text-[9.5px] font-black inline-flex items-center gap-1 border ${
                                item.entryAdmin.isCurrentUser
                                  ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-700 dark:text-emerald-300'
                                  : 'bg-slate-200/70 dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                              }`}
                            >
                              <UserCheck className="w-2.5 h-2.5" />
                              <span>{item.entryAdmin.name}</span>
                            </span>
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="mt-4 pt-3 border-t border-slate-200 dark:border-slate-800 grid grid-cols-3 gap-2">
                      {member?.phone ? (
                        <a
                          href={`tel:${member.phone}`}
                          className="py-2 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs uppercase tracking-wider flex items-center justify-center gap-1.5 shadow-sm active:scale-95 transition-all text-center"
                        >
                          <Phone className="w-3.5 h-3.5" />
                          <span>Call</span>
                        </a>
                      ) : null}

                      <button
                        type="button"
                        onClick={() => sendDueWhatsApp(item)}
                        className="py-2 px-3 rounded-xl bg-teal-500/15 hover:bg-teal-500/25 text-teal-700 dark:text-teal-300 border border-teal-500/30 font-black text-xs uppercase tracking-wider flex items-center justify-center gap-1.5 active:scale-95 transition-all cursor-pointer text-center"
                      >
                        <MessageSquare className="w-3.5 h-3.5" />
                        <span>Remind</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleOpenReceipt(booking, member)}
                        className="py-2 px-3 rounded-xl bg-indigo-600/10 hover:bg-indigo-600 text-indigo-700 hover:text-white dark:text-indigo-400 dark:hover:text-white border border-indigo-500/20 font-black text-xs uppercase tracking-wider flex items-center justify-center gap-1.5 active:scale-95 transition-all cursor-pointer text-center"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>Receipt</span>
                      </button>
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* 6. TAB 4: DYNAMIC DAILY WORK QUEUE + ROUTINE CHECKLIST */}
      {activeSubTab === 'TASKS' && (
        <div className="space-y-5 animate-in fade-in duration-300">
          {/* Dynamic Auto-Generated Daily Work Queue */}
          <div className={`p-4 sm:p-5 rounded-3xl border space-y-3 ${isDark ? 'bg-slate-900/80 border-slate-800' : 'bg-white border-slate-200 shadow-xs'}`}>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="text-sm sm:text-base font-black uppercase tracking-tight text-slate-900 dark:text-white">
                  Today's Live Operational Tasks (दैनिक कार्य सूची)
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  लाइब्रेरी के लाइव डेटा के अनुसार आज के ज़रूरी कॉल, एक्सपायरी मैसेज और खाली सीट कार्य
                </p>
              </div>
              <span className="text-xs font-mono font-black text-teal-600 dark:text-teal-400 tabular-nums">
                {outreachStats.messaged}/{outreachStats.total} Expired Messaged Today
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {/* Task Card 1: Pending Expired Member Messages & Calls */}
              <div className={`p-3.5 rounded-2xl border flex flex-col justify-between gap-3 ${
                outreachStats.pendingMsg > 0
                  ? 'bg-rose-500/10 border-rose-500/30'
                  : 'bg-emerald-500/10 border-emerald-500/30'
              }`}>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="text-[10px] font-black uppercase text-rose-600 dark:text-rose-400">
                      Priority 1 · Expiry Outreach
                    </span>
                    <h4 className="text-sm font-black text-slate-900 dark:text-white mt-0.5">
                      Expired Members ko Message / Call Karein
                    </h4>
                    <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 tabular-nums">
                      Pending: <strong>{outreachStats.pendingMsg}</strong> · Already Messaged: <strong>{outreachStats.messaged}</strong> · Called: <strong>{outreachStats.called}</strong>
                    </p>
                  </div>
                  <PhoneCall className={`w-5 h-5 shrink-0 ${outreachStats.pendingMsg > 0 ? 'text-rose-500' : 'text-emerald-500'}`} />
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  {(() => {
                    const nextPending = timeframeExpiredMembers.find(it => {
                      const l = outreachMap[it.booking.id];
                      return !(Number(l?.msgCount || 0) > 0 || l?.status === 'WHATSAPP_SENT');
                    });
                    return nextPending ? (
                      <button
                        type="button"
                        onClick={() => openMessageComposerModal(nextPending)}
                        className="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-black cursor-pointer transition-all flex items-center gap-1.5"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        <span>Msg Next: {nextPending.member?.name?.split(' ')[0] || 'Member'}</span>
                      </button>
                    ) : (
                      <span className="text-xs font-black text-emerald-600 dark:text-emerald-400">
                        ✓ Sabhi ko message bheja ja chuka hai
                      </span>
                    );
                  })()}
                  <button
                    type="button"
                    onClick={() => { setActiveSubTab('EXPIRED'); setOutreachFilter('PENDING_MSG'); setShowMessagedLogView(false); }}
                    className="px-3 py-1.5 rounded-xl bg-white/80 dark:bg-slate-800 border border-black/10 dark:border-white/10 text-xs font-bold cursor-pointer hover:border-teal-500"
                  >
                    Open Queue →
                  </button>
                </div>
              </div>

              {/* Task Card 2: Pending Fee Installments Collection */}
              <div className="p-3.5 rounded-2xl border bg-amber-500/10 border-amber-500/30 flex flex-col justify-between gap-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="text-[10px] font-black uppercase text-amber-700 dark:text-amber-400">
                      Priority 2 · Fee Collection
                    </span>
                    <h4 className="text-sm font-black text-slate-900 dark:text-white mt-0.5">
                      Fee Installments Reminder & Collection
                    </h4>
                    <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 tabular-nums">
                      {pendingDuesList.length} members pending · Total Due: ₹{formatRawINR(pendingDuesList.reduce((acc, d) => acc + d.due, 0))}
                    </p>
                  </div>
                  <Coins className="w-5 h-5 text-amber-500 shrink-0" />
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  {pendingDuesList[0] && (
                    <button
                      type="button"
                      onClick={() => sendDueWhatsApp(pendingDuesList[0])}
                      className="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-black cursor-pointer transition-all flex items-center gap-1.5"
                    >
                      <MessageSquare className="w-3.5 h-3.5" />
                      <span>Remind Top Due ({pendingDuesList[0].member?.name?.split(' ')[0]})</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setActiveSubTab('DUES')}
                    className="px-3 py-1.5 rounded-xl bg-white/80 dark:bg-slate-800 border border-black/10 dark:border-white/10 text-xs font-bold cursor-pointer hover:border-teal-500"
                  >
                    View Dues ({pendingDuesList.length}) →
                  </button>
                </div>
              </div>

              {/* Task Card 3: Vacant Expired Seats Follow-up */}
              <div className="p-3.5 rounded-2xl border bg-teal-500/10 border-teal-500/30 flex flex-col justify-between gap-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="text-[10px] font-black uppercase text-teal-700 dark:text-teal-400">
                      Priority 3 · Seat Recovery
                    </span>
                    <h4 className="text-sm font-black text-slate-900 dark:text-white mt-0.5">
                      Recently Vacated Seats Re-Activation
                    </h4>
                    <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 tabular-nums">
                      {stats.yellowExpiredVacantCount} Yellow Expired Seats · {stats.freshVacantCount} Fresh Vacant Seats
                    </p>
                  </div>
                  <Armchair className="w-5 h-5 text-teal-500 shrink-0" />
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => { setActiveSubTab('VACANT_SEATS'); setVacantTypeFilter('YELLOW_EXPIRED'); }}
                    className="px-3 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-black cursor-pointer transition-all"
                  >
                    Check Yellow Seats ({stats.yellowExpiredVacantCount}) →
                  </button>
                </div>
              </div>

              {/* Task Card 4: Expiring Soon Pre-Renewal Notice */}
              <div className="p-3.5 rounded-2xl border bg-indigo-500/10 border-indigo-500/30 flex flex-col justify-between gap-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="text-[10px] font-black uppercase text-indigo-600 dark:text-indigo-400">
                      Priority 4 · Upcoming Expiries
                    </span>
                    <h4 className="text-sm font-black text-slate-900 dark:text-white mt-0.5">
                      Next 3 Days Expiring Advance Notice
                    </h4>
                    <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 tabular-nums">
                      {rawExpiredCandidates.filter(c => c.isUpcoming).length} members expiring within next 3 days
                    </p>
                  </div>
                  <Calendar className="w-5 h-5 text-indigo-500 shrink-0" />
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => { setActiveSubTab('EXPIRED'); setExpiryFilter('UPCOMING'); setOutreachFilter('ALL'); setShowMessagedLogView(false); }}
                    className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black cursor-pointer transition-all"
                  >
                    Open Upcoming ({rawExpiredCandidates.filter(c => c.isUpcoming).length}) →
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Add custom & staff-assigned task bar */}
          <form onSubmit={handleAddNewTask} className="p-3 rounded-2xl bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 space-y-2.5 shadow-sm">
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={newTaskInput}
                onChange={e => setNewTaskInput(e.target.value)}
                placeholder="Assign today's task (e.g. Inspect AC filter, call Cabin D renewals)..."
                className="flex-1 px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-xs font-bold outline-none focus:border-teal-500"
              />
              <button
                type="submit"
                className="px-5 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-500 text-white font-black text-xs uppercase tracking-wider transition-all shadow-md flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
              >
                <Plus className="w-4 h-4" />
                <span>Assign Task</span>
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <select
                value={newTaskAssigneeId}
                onChange={(e) => setNewTaskAssigneeId(e.target.value)}
                className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-[11px] font-bold outline-none focus:border-teal-500 cursor-pointer"
              >
                <option value="ALL">Assign To: All Staff (सभी एडमिन)</option>
                {staffList.map((s) => (
                  <option key={s.id} value={s.id}>
                    Assign To: {s.name} ({s.role})
                  </option>
                ))}
              </select>
              <select
                value={newTaskPriority}
                onChange={(e) => setNewTaskPriority(e.target.value as 'HIGH' | 'MEDIUM' | 'LOW')}
                className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-[11px] font-bold outline-none focus:border-teal-500 cursor-pointer"
              >
                <option value="HIGH">Priority: HIGH (Instant Alert)</option>
                <option value="MEDIUM">Priority: MEDIUM</option>
                <option value="LOW">Priority: LOW</option>
              </select>
              <input
                type="text"
                value={newTaskTargetTime}
                onChange={(e) => setNewTaskTargetTime(e.target.value)}
                placeholder="Target time (e.g. 02:30 PM)"
                className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-[11px] font-bold outline-none focus:border-teal-500"
              />
            </div>
          </form>

          {/* Tasks list */}
          <div className="space-y-2.5">
            {dailyTasks.map(task => (
              <div
                key={task.id}
                onClick={() => toggleTask(task.id)}
                className={`p-3.5 sm:p-4 rounded-2xl border transition-all flex items-center justify-between gap-3 cursor-pointer select-none ${
                  task.completed
                    ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-800 dark:text-emerald-300'
                    : 'bg-white dark:bg-slate-900/60 border-slate-200 dark:border-slate-800 hover:border-teal-500/40 text-slate-800 dark:text-slate-200'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className={`w-6 h-6 rounded-lg flex items-center justify-center border shrink-0 transition-all ${
                    task.completed 
                      ? 'bg-emerald-600 border-emerald-600 text-white' 
                      : 'border-slate-300 dark:border-slate-700 hover:border-teal-500'
                  }`}>
                    {task.completed && <Check className="w-4 h-4 stroke-[3]" />}
                  </div>

                  <div className="min-w-0">
                    <p className={`text-xs sm:text-sm font-bold ${task.completed ? 'line-through opacity-70' : ''}`}>
                      {task.title}
                    </p>
                    <div className="flex items-center flex-wrap gap-2 mt-0.5">
                      {task.targetTime && (
                        <span className="text-[10px] font-mono text-slate-400 font-semibold">
                          Target: {task.targetTime}
                          {task.completedAt && ` · Done at ${formatIST(task.completedAt, { dateOnly: false })}`}
                        </span>
                      )}
                      {task.assignedToName && (
                        <span className="px-1.5 py-0.5 rounded bg-cyan-500/15 text-cyan-600 dark:text-cyan-300 font-mono text-[9px] font-bold">
                          → {task.assignedToName}
                        </span>
                      )}
                      {task.priority === 'HIGH' && !task.completed && (
                        <span className="px-1.5 py-0.5 rounded bg-rose-500/15 text-rose-600 dark:text-rose-300 font-mono text-[9px] font-black uppercase">
                          HIGH
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <span className={`px-2 py-0.5 rounded-md text-[8.5px] font-black uppercase font-mono ${
                    task.completed ? 'bg-emerald-500/20 text-emerald-600' : 'bg-slate-100 dark:bg-slate-800 text-slate-500'
                  }`}>
                    {task.category}
                  </span>
                  {task.category === 'CUSTOM' && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDeleteTask(task.id);
                      }}
                      className="p-1 hover:text-rose-500 text-slate-400 transition-colors cursor-pointer"
                      title="Delete task"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 7. TAB 5: QUICK RECEIPT LOOKUP */}
      {activeSubTab === 'RECEIPTS' && (
        <div className="space-y-4 animate-in fade-in duration-300">
          <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 shadow-md">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 text-[10px] font-black uppercase text-slate-400">
                  <th className="py-3 px-4">Receipt #</th>
                  <th className="py-3 px-4">Member Name</th>
                  <th className="py-3 px-4">Seat #</th>
                  <th className="py-3 px-4">Paid Amount</th>
                  <th className="py-3 px-4">Date Range</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {receiptsLookupList.map(b => {
                  const member = users.find(u => u.id === b.userId);
                  const seat = seats.find(s => s.id === b.seatId || s.seatNumber === b.seatId);
                  const paid = getBookingPaidAmount(b);

                  return (
                    <tr key={b.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/30 transition-colors">
                      <td className="py-3 px-4 font-mono font-black text-indigo-600 dark:text-indigo-400">
                        #{b.receiptNo || 'N/A'}
                      </td>
                      <td className="py-3 px-4 font-bold text-slate-900 dark:text-white">
                        <div className="flex items-center gap-2">
                          {member?.photoUrl ? (
                            <img
                              src={convertGoogleDriveUrlToDirect(member.photoUrl)}
                              alt={member.name}
                              referrerPolicy="no-referrer"
                              className="w-8 h-8 rounded-lg object-cover border border-indigo-400/50 shadow-2xs shrink-0 cursor-pointer hover:scale-110 transition-transform"
                              onClick={() => openStudentPhotoLightbox({
                                photoUrl: member.photoUrl!,
                                studentName: member.name,
                                studentPhone: member.phone,
                                seatNumber: seat ? formatCleanSeatNumber(seat.seatNumber, seats) : undefined,
                                user: member,
                                booking: b,
                                seat: seat
                              })}
                              title="Click to zoom photo"
                            />
                          ) : (
                            <div className="w-8 h-8 rounded-lg bg-indigo-500/20 text-indigo-700 dark:text-indigo-300 font-black text-xs flex items-center justify-center shrink-0">
                              {member?.name?.charAt(0)?.toUpperCase() || '?'}
                            </div>
                          )}
                          <div>
                            <span className="block truncate">{member?.name || 'Member'}</span>
                            <span className="block text-[10px] font-mono text-slate-400">{member?.phone}</span>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-4 font-mono font-bold text-teal-600 dark:text-teal-400">
                        {seat ? formatCleanSeatNumber(seat.seatNumber, seats) : 'Flexi'}
                      </td>
                      <td className="py-3 px-4 font-mono font-bold">
                        ₹{formatRawINR(paid)}
                      </td>
                      <td className="py-3 px-4 text-slate-500 font-mono text-[11px]">
                        {b.startDate?.split('T')[0]} to {b.endDate?.split('T')[0]}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => handleOpenReceipt(b, member)}
                          className="px-3 py-1.5 rounded-xl bg-indigo-600 text-white font-black text-[11px] uppercase tracking-wider hover:bg-indigo-700 transition-all cursor-pointer inline-flex items-center gap-1 shadow-xs"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>View Advance Receipt</span>
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 8. MODAL: EXPIRED MEMBER DOSSIER MODAL (WHEN YELLOW SEAT IS CLICKED) */}
      {selectedExpiredSeat && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-md animate-in fade-in duration-200">
          <div className={`w-full max-w-lg rounded-[32px] sm:rounded-[36px] p-5 sm:p-6 border-2 shadow-2xl relative overflow-hidden flex flex-col max-h-[92vh] ${
            isDark ? 'bg-slate-900 border-amber-500/40 text-white' : 'bg-white border-amber-400 text-slate-900'
          }`}>
            {/* Header */}
            <div className="flex items-start justify-between pb-3 border-b border-amber-500/20">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-2xl bg-amber-500/20 text-amber-500 border border-amber-500/40 flex items-center justify-center font-black">
                  <Armchair className="w-6 h-6" />
                </div>
                <div>
                  <div className="flex items-center gap-1.5">
                    <span className="px-2 py-0.5 rounded text-[8.5px] font-black uppercase bg-amber-500 text-slate-950 font-mono">
                      🟡 हाल ही में समाप्त ({selectedExpiredSeat.daysAgo}d Expired)
                    </span>
                    <span className="text-[9px] font-bold text-slate-400 uppercase">
                      {selectedExpiredSeat.cabin}
                    </span>
                  </div>
                  <h3 className="text-xl font-black uppercase mt-0.5">
                    Seat #{selectedExpiredSeat.cleanSeatNumber} Expired Dossier
                  </h3>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedExpiredSeat(null)}
                className="p-1.5 rounded-xl hover:bg-black/5 dark:hover:bg-white/10 text-slate-400 hover:text-white transition-all cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Scrollable Body */}
            <div className="overflow-y-auto py-4 space-y-3.5 text-xs">
              {/* Member Card with Large Passport Photo */}
              {selectedExpiredSeat.lastExpiredMember ? (
                <div className="p-4 rounded-2xl bg-black/5 dark:bg-white/5 border border-black/10 dark:border-white/10 space-y-3">
                  <div className="flex items-center gap-3.5">
                    {selectedExpiredSeat.lastExpiredMember.photoUrl ? (
                      <div 
                        onClick={() => openStudentPhotoLightbox({
                          photoUrl: selectedExpiredSeat.lastExpiredMember!.photoUrl!,
                          studentName: selectedExpiredSeat.lastExpiredMember!.name,
                          studentPhone: selectedExpiredSeat.lastExpiredMember!.phone,
                          seatNumber: selectedExpiredSeat.cleanSeatNumber,
                          cabinId: selectedExpiredSeat.cabin,
                          user: selectedExpiredSeat.lastExpiredMember,
                          booking: selectedExpiredSeat.lastExpiredBooking,
                          seat: selectedExpiredSeat.seat
                        })}
                        className="relative group/avatar cursor-pointer shrink-0"
                        title="Click to view full photo"
                      >
                        <img
                          src={convertGoogleDriveUrlToDirect(selectedExpiredSeat.lastExpiredMember.photoUrl)}
                          alt={selectedExpiredSeat.lastExpiredMember.name}
                          referrerPolicy="no-referrer"
                          className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl object-cover shadow-lg border-2 border-amber-500 transition-transform duration-200 group-hover/avatar:scale-105"
                        />
                        <div className="absolute -bottom-1 -right-1 p-1 bg-amber-500 text-slate-950 rounded-lg shadow font-black text-[9px]">
                          <Eye className="w-3 h-3" />
                        </div>
                      </div>
                    ) : (
                      <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-gradient-to-br from-amber-500 to-orange-600 text-white flex items-center justify-center font-black text-2xl shadow-md shrink-0">
                        {selectedExpiredSeat.lastExpiredMember.name.charAt(0).toUpperCase()}
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <h4 className="text-base sm:text-lg font-black truncate text-slate-900 dark:text-white">
                        {selectedExpiredSeat.lastExpiredMember.name}
                      </h4>
                      <p className="text-xs font-mono font-bold text-slate-700 dark:text-slate-300 mt-0.5">
                        📞 {selectedExpiredSeat.lastExpiredMember.phone || 'No Phone'}
                      </p>
                      <p className="text-[10px] text-slate-400 font-mono mt-0.5">
                        User ID: #{selectedExpiredSeat.lastExpiredMember.id}
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2 pt-2 border-t border-black/5 dark:border-white/5 text-[11px] font-mono">
                    <div className="p-2 rounded-xl bg-amber-500/10 border border-amber-500/20">
                      <span className="text-[9px] uppercase font-bold text-slate-400 block">Expiry Date</span>
                      <span className="font-bold text-amber-600 dark:text-amber-400">
                        {selectedExpiredSeat.lastExpiredDateStr} ({selectedExpiredSeat.daysAgo} days ago)
                      </span>
                    </div>

                    <div className="p-2 rounded-xl bg-indigo-500/10 border border-indigo-500/20">
                      <span className="text-[9px] uppercase font-bold text-slate-400 block">Receipt No</span>
                      <span className="font-bold text-indigo-600 dark:text-indigo-400">
                        #{selectedExpiredSeat.lastExpiredBooking?.receiptNo || 'N/A'}
                      </span>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="p-4 rounded-2xl bg-black/5 dark:bg-white/5 text-center text-slate-400">
                  No expired member profile linked to this seat.
                </div>
              )}

              {/* Action Buttons Grid */}
              <div className="space-y-2">
                <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 block">
                  Quick Actions (त्वरित कार्यवाही):
                </span>

                <div className="grid grid-cols-2 gap-2">
                  {selectedExpiredSeat.lastExpiredMember?.phone ? (
                    <a
                      href={`tel:${selectedExpiredSeat.lastExpiredMember.phone}`}
                      onClick={() => {
                        if (selectedExpiredSeat.lastExpiredBooking?.id) {
                          updateCallLog(selectedExpiredSeat.lastExpiredBooking.id, 'CALLED', 'Called via Vacant Radar');
                        }
                      }}
                      className="py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs uppercase tracking-wider flex items-center justify-center gap-1.5 shadow-sm active:scale-95 transition-all text-center cursor-pointer"
                    >
                      <PhoneCall className="w-3.5 h-3.5" />
                      <span>Call Member</span>
                    </a>
                  ) : null}

                  <button
                    type="button"
                    onClick={() => sendExpiryWhatsApp({
                      member: selectedExpiredSeat.lastExpiredMember,
                      seat: selectedExpiredSeat.seat,
                      booking: selectedExpiredSeat.lastExpiredBooking,
                      endStr: selectedExpiredSeat.lastExpiredDateStr,
                      isExpiredToday: selectedExpiredSeat.lastExpiredDateStr === todayStr
                    })}
                    className="py-2.5 px-3 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-700 dark:text-emerald-300 border border-emerald-500/40 font-black text-xs uppercase tracking-wider flex items-center justify-center gap-1.5 active:scale-95 transition-all cursor-pointer text-center"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    <span>WhatsApp Notice</span>
                  </button>

                  {selectedExpiredSeat.lastExpiredBooking && (
                    <button
                      type="button"
                      onClick={() => {
                        handleOpenReceipt(selectedExpiredSeat.lastExpiredBooking, selectedExpiredSeat.lastExpiredMember);
                      }}
                      className="py-2.5 px-3 rounded-xl bg-indigo-600/15 hover:bg-indigo-600 text-indigo-700 hover:text-white dark:text-indigo-400 dark:hover:text-white border border-indigo-500/30 font-black text-xs uppercase tracking-wider flex items-center justify-center gap-1.5 active:scale-95 transition-all cursor-pointer text-center"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>View Receipt</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      handleTriggerRenewal(selectedExpiredSeat.lastExpiredBooking, selectedExpiredSeat.lastExpiredMember);
                      setSelectedExpiredSeat(null);
                    }}
                    className="py-2.5 px-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs uppercase tracking-wider flex items-center justify-center gap-1.5 shadow-md active:scale-95 transition-all cursor-pointer text-center"
                  >
                    <Zap className="w-3.5 h-3.5" />
                    <span>Renew This Member</span>
                  </button>
                </div>

                {/* Option to re-assign seat to another candidate */}
                <div className="pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedVacantSeatForAssign(selectedExpiredSeat.seat);
                      setSelectedExpiredSeat(null);
                    }}
                    className="w-full py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 hover:bg-black/5 dark:hover:bg-white/5 text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer"
                  >
                    <UserPlus className="w-3.5 h-3.5 text-teal-500" />
                    <span>Assign Seat #{selectedExpiredSeat.cleanSeatNumber} to Another Member</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 9. MODAL: SEAT ASSIGNMENT MODAL (WHEN VACANT SEAT IS CLICKED) */}
      {selectedVacantSeatForAssign && (
        <SeatAssignModal
          isOpen={!!selectedVacantSeatForAssign}
          onClose={() => setSelectedVacantSeatForAssign(null)}
          seat={selectedVacantSeatForAssign}
          allUsers={users}
          allBookings={bookings}
          currentManager={currentUser}
          theme={theme}
          onSuccess={() => {
            onRefresh();
            setSelectedVacantSeatForAssign(null);
          }}
          onAssignSuccess={async () => {
            onRefresh();
            setSelectedVacantSeatForAssign(null);
          }}
        />
      )}

      {/* 11. MODAL: SEAT HISTORY SHEET DOSSIER TIMELINE */}
      {selectedHistoryDossier && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="w-full max-w-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200 flex flex-col max-h-[90vh]">
            {/* Modal Header */}
            <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50 dark:bg-slate-800/40">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-2xl bg-indigo-500/20 text-indigo-600 dark:text-indigo-400">
                  <FileText className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-black text-slate-900 dark:text-white">
                    📜 Seat History Sheet Records
                  </h3>
                  <p className="text-xs text-slate-500">
                    {selectedHistoryDossier.member?.name || 'Member'} · Seat #{selectedHistoryDossier.cleanSeatNumber || 'N/A'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedHistoryDossier(null)}
                className="p-2 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/5 transition-all cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body: Timeline */}
            <div className="p-5 overflow-y-auto space-y-3.5 flex-1">
              {/* Member Quick Summary */}
              <div className="p-3.5 rounded-2xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-between gap-3">
                <div>
                  <span className="text-[9px] uppercase font-bold text-slate-400 block">Member Details</span>
                  <span className="text-sm font-black text-slate-900 dark:text-white">
                    {selectedHistoryDossier.member?.name || 'Member'}
                  </span>
                  <span className="text-xs font-mono text-slate-600 dark:text-slate-300 block">
                    📞 {selectedHistoryDossier.member?.phone || 'No phone recorded'}
                  </span>
                </div>
                <div className="text-right">
                  <span className="text-[9px] uppercase font-bold text-slate-400 block">Seat Reference</span>
                  <span className="text-sm font-black text-amber-600 dark:text-amber-400">
                    Seat #{selectedHistoryDossier.cleanSeatNumber || 'N/A'}
                  </span>
                </div>
              </div>

              {/* Chronological Sheet Logs */}
              <div className="space-y-2.5">
                <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 block">
                  Sheet Event Timeline ({selectedHistoryDossier.logs.length} Entries):
                </span>

                {selectedHistoryDossier.logs.length === 0 ? (
                  <div className="p-6 text-center text-xs text-slate-400 rounded-2xl bg-black/5 dark:bg-white/5">
                    No historical logs found in Seat History sheet for this profile.
                  </div>
                ) : (
                  selectedHistoryDossier.logs.map((log, idx) => {
                    const isAssign = String(log.action).includes('ASSIGN');
                    const isVacate = String(log.action).includes('VACAT');
                    const isExpire = String(log.action).includes('EXPIR');
                    const isSwap = String(log.action).includes('SWAP') || String(log.action).includes('CHANGE');

                    return (
                      <div
                        key={log.id || `${log.timestamp}_${idx}`}
                        className="p-3.5 rounded-2xl bg-white dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700/80 shadow-xs space-y-1.5 relative overflow-hidden"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className={`px-2.5 py-0.5 rounded-md text-[9px] font-black uppercase font-mono tracking-wider ${
                            isAssign
                              ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30'
                              : isExpire || isVacate
                              ? 'bg-amber-500/20 text-amber-800 dark:text-amber-300 border border-amber-500/30'
                              : isSwap
                              ? 'bg-blue-500/20 text-blue-700 dark:text-blue-300 border border-blue-500/30'
                              : 'bg-purple-500/20 text-purple-700 dark:text-purple-300 border border-purple-500/30'
                          }`}>
                            {log.action}
                          </span>

                          <span className="text-[10.5px] font-mono font-bold text-slate-500">
                            {log.timestamp ? formatIST(log.timestamp) : 'N/A'}
                          </span>
                        </div>

                        <div className="grid grid-cols-2 gap-2 text-xs pt-1">
                          <div>
                            <span className="text-[9px] font-bold text-slate-400 block uppercase">Seat Number</span>
                            <span className="font-black text-slate-800 dark:text-slate-200">
                              Seat #{log.seatNumber || log.seatId || selectedHistoryDossier.cleanSeatNumber || 'N/A'}
                            </span>
                          </div>

                          <div>
                            <span className="text-[9px] font-bold text-slate-400 block uppercase">Action Taken By</span>
                            <span className="font-bold text-slate-700 dark:text-slate-300">
                              👤 {log.actionByName || log.actionBy || 'Admin / System'}
                            </span>
                          </div>
                        </div>

                        {log.notes && (
                          <div className="pt-1 text-[11px] text-slate-600 dark:text-slate-300 font-medium italic bg-slate-50 dark:bg-slate-900/40 p-2 rounded-xl border border-slate-100 dark:border-slate-800">
                            📝 Note: {log.notes}
                          </div>
                        )}

                        {log.previousSeatId && (
                          <div className="text-[10px] text-blue-600 dark:text-blue-400 font-bold">
                            🔄 Previous Seat: Seat #{log.previousSeatId}
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
              {/* Member All Receipts History */}
              {selectedHistoryDossier.member && (
                <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-black uppercase text-indigo-600 dark:text-indigo-400">
                      📜 Member Official Receipts ({
                        bookings.filter(b => b.userId === selectedHistoryDossier.member?.id || (b as any).userName?.toLowerCase() === selectedHistoryDossier.member?.name?.toLowerCase()).length
                      }):
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {bookings
                      .filter(b => b.userId === selectedHistoryDossier.member?.id || (b as any).userName?.toLowerCase() === selectedHistoryDossier.member?.name?.toLowerCase())
                      .sort((a, b) => new Date(b.timestamp || b.startDate || 0).getTime() - new Date(a.timestamp || a.startDate || 0).getTime())
                      .map(bk => (
                        <div
                          key={bk.id}
                          className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <span className="text-xs font-mono font-black text-indigo-600 dark:text-indigo-400 block truncate">
                              #{bk.receiptNo || bk.id.slice(-6).toUpperCase()}
                            </span>
                            <span className="text-[10px] font-bold text-slate-500 block">
                              ₹{formatRawINR(bk.amount || 0)} • {bk.startDate ? String(bk.startDate).split('T')[0] : ''}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleOpenReceipt(bk, selectedHistoryDossier.member)}
                            className="px-2.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-[10px] font-black uppercase tracking-wider flex items-center gap-1 shrink-0 transition-all cursor-pointer shadow-xs"
                          >
                            <Eye className="w-3 h-3" />
                            <span>View</span>
                          </button>
                        </div>
                      ))}
                  </div>
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="p-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 bg-slate-50 dark:bg-slate-800/40">
              {setActiveTab && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedHistoryDossier(null);
                    setActiveTab('ALLOCATION');
                  }}
                  className="py-2.5 px-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs uppercase tracking-wider flex items-center gap-1.5 shadow-sm transition-all cursor-pointer"
                >
                  <Grid className="w-4 h-4" />
                  <span>Highlight on Seat Map</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setSelectedHistoryDossier(null)}
                className="py-2.5 px-5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-black/5 dark:hover:bg-white/5 transition-all cursor-pointer ml-auto"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 12. MODAL: WHATSAPP MESSAGE PREVIEW & ANTI-DUPLICATE COMPOSER */}
      {composerModalData && (() => {
        const existingLog = composerModalData.bookingId ? outreachMap[composerModalData.bookingId] : undefined;
        const alreadySentCount = Number(existingLog?.msgCount || 0);

        return (
          <div className="fixed inset-0 z-[120] flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-md animate-in fade-in duration-200">
            <div className={`w-full max-w-lg rounded-3xl border-2 shadow-2xl overflow-hidden flex flex-col max-h-[92vh] ${
              isDark ? 'bg-slate-900 border-emerald-500/40 text-white' : 'bg-white border-emerald-300 text-slate-900'
            }`}>
              {/* Header */}
              <div className="p-4 sm:p-5 border-b border-black/10 dark:border-white/10 flex items-center justify-between bg-emerald-500/10">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
                    <MessageCircle className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-sm sm:text-base font-black uppercase tracking-tight truncate">
                      WhatsApp Message Composer
                    </h3>
                    <p className="text-[11px] font-bold opacity-75 truncate">
                      {composerModalData.memberName} · Seat #{composerModalData.seatLabel} · {composerModalData.phone}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setComposerModalData(null)}
                  className="p-2 rounded-xl hover:bg-black/10 dark:hover:bg-white/10 text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Body */}
              <div className="p-4 sm:p-5 overflow-y-auto space-y-3.5">
                {alreadySentCount > 0 && (
                  <div className="p-3 rounded-2xl bg-amber-500/15 border border-amber-500/40 text-amber-800 dark:text-amber-200 text-xs font-bold flex items-start gap-2.5">
                    <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                    <div>
                      <p className="font-black uppercase text-[10px]">
                        Already Messaged ({alreadySentCount}x Sent) — Duplicate Check
                      </p>
                      <p className="text-[11px] mt-0.5 opacity-90">
                        Last sent: {existingLog?.lastMsgAt ? formatIST(existingLog.lastMsgAt) : 'Earlier'}
                        {existingLog?.lastTemplateId ? ` (${existingLog.lastTemplateId})` : ''}. Double-check before sending again.
                      </p>
                    </div>
                  </div>
                )}

                {/* Template Switcher */}
                <div className="space-y-1.5">
                  <span className="text-[10px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 block">
                    Choose Quick Template (संदेश टेम्पलेट चुनें):
                  </span>
                  <div className="grid grid-cols-2 gap-1.5">
                    {([
                      { id: 'EXPIRY_POLITE', label: '🙏 Polite Renewal' },
                      { id: 'EXPIRY_URGENT_HOLD', label: '⚠️ Seat Hold Alert' },
                      { id: 'RENEWAL_OFFER', label: '🎁 Renewal + UPI' },
                      { id: 'DUES_REMINDER', label: '💳 Fee / Dues Reminder' }
                    ] as { id: OutreachTemplateId; label: string }[]).map(tpl => (
                      <button
                        key={tpl.id}
                        type="button"
                        onClick={() => {
                          const rebuilt = buildExpiryMessageForItem(composerModalData.item, tpl.id);
                          setComposerModalData(prev => prev ? {
                            ...prev,
                            templateId: tpl.id,
                            text: rebuilt.text
                          } : null);
                        }}
                        className={`px-3 py-2 rounded-xl text-xs font-black border text-left transition-all cursor-pointer whitespace-nowrap truncate ${
                          composerModalData.templateId === tpl.id
                            ? 'bg-emerald-600 text-white border-emerald-500 shadow-xs'
                            : 'bg-black/5 dark:bg-white/5 border-black/10 dark:border-white/10 hover:border-emerald-500/50'
                        }`}
                      >
                        {tpl.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Editable Message Textarea */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Editable Preview (WhatsApp Message):
                    </span>
                    <span className="text-[10px] font-mono opacity-60 tabular-nums">
                      {composerModalData.text.length} chars
                    </span>
                  </div>
                  <textarea
                    rows={8}
                    value={composerModalData.text}
                    onChange={e => setComposerModalData(prev => prev ? { ...prev, text: e.target.value } : null)}
                    className={`w-full p-3 rounded-2xl border text-xs leading-relaxed font-medium outline-none resize-y ${
                      isDark ? 'bg-slate-950 border-slate-700 text-white focus:border-emerald-500' : 'bg-slate-50 border-slate-300 text-slate-900 focus:border-emerald-600'
                    }`}
                  />
                </div>
              </div>

              {/* Footer */}
              <div className="p-4 border-t border-black/10 dark:border-white/10 flex flex-wrap items-center justify-between gap-2 bg-black/5 dark:bg-white/5">
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(composerModalData.text);
                    showToast('✓ Message text clipboard me copy ho gaya!', 'SUCCESS');
                  }}
                  className="px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-black uppercase tracking-wider hover:bg-black/5 dark:hover:bg-white/10 flex items-center gap-1.5 cursor-pointer"
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>Copy Text</span>
                </button>

                <div className="flex items-center gap-2 ml-auto">
                  <button
                    type="button"
                    onClick={() => setComposerModalData(null)}
                    className="px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-bold cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      sendExpiryWhatsApp(
                        composerModalData.item,
                        true,
                        composerModalData.text,
                        composerModalData.templateId
                      );
                      setComposerModalData(null);
                    }}
                    className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black uppercase tracking-wider shadow-md flex items-center gap-1.5 cursor-pointer"
                  >
                    <MessageCircle className="w-4 h-4" />
                    <span>{alreadySentCount > 0 ? 'Resend & Log ✓' : 'Send & Mark Sent ✓'}</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* 4. INSTANT ADVANCE RECEIPT MODAL */}
      {selectedReceiptBooking && (
        <ReceiptModal
          isOpen={true}
          onClose={() => setSelectedReceiptBooking(null)}
          booking={selectedReceiptBooking}
          user={users.find(u => u.id === selectedReceiptBooking.userId) || {
            id: selectedReceiptBooking.userId,
            name: (selectedReceiptBooking as any).userName || 'Member',
            phone: (selectedReceiptBooking as any).phone || '',
            role: Role.USER,
            status: 'ACTIVE',
            username: selectedReceiptBooking.userId,
            pin: '1234',
            password: '123'
          }}
          users={users}
          seats={seats}
          appSettings={appSettings}
          theme={theme}
          isGenerating={isGeneratingReceipt}
          onDownloadJpg={() => handleDownloadReceiptJpg(selectedReceiptBooking)}
        />
      )}
    </div>
  );
};

export default DailyTaskDashboard;
