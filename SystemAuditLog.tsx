import React, { useState, useMemo, useEffect } from 'react';
import { 
  Search, Clock, Shield, Zap, HardDrive, RefreshCw, 
  ShieldAlert, Terminal, IndianRupee, UserCog, 
  ArrowUpRight, FileText, Ban, ChevronDown, ChevronUp,
  Fingerprint, Database, ShieldCheck, History, 
  Calendar, Key, Cpu, CheckCircle, Trash2, Download, 
  Phone, Mail, Globe, Sparkles, Award, Loader2, 
  FileSpreadsheet, AlertTriangle, User as UserIcon, IdCard, Banknote, Smartphone,
  LayoutGrid, ArrowRight, Activity, Eye, Filter, ArrowLeftRight,
  SlidersHorizontal, Copy, Check, Printer, Layers, FileDown, MessageSquare, X, Receipt
} from 'lucide-react';
import { Log, User, Role, Booking, Seat, LogFieldDiff } from './types';
import { Card, Badge, AppTheme, AlertDialog, DialogType, Button } from './UI';
import { MockDb } from './services/mockDb';
import ReceiptModal from './ReceiptModal';
import { 
  extractAuditDiffFromLog, 
  formatValueForDisplay, 
  getFieldLabel,
  safeParseJson
} from './src/utils/auditDiffEngine';
import { 
  MobileComparisonCard, 
  MobileDiffModal, 
  getFieldHindiLabel, 
  formatMobileDateTime, 
  getTimeAgo 
} from './src/components/MobileAuditDiffView';
import * as XLSX from 'xlsx';
import { useIncrementalBatchList } from './src/hooks/useIncrementalBatchList';
import { LoadNextBatchBar } from './src/components/LoadNextBatchBar';
import { printHtmlElementDirect } from './src/utils/directPrintHelper';

interface SystemAuditLogProps {
  logs: Log[];
  users: User[];
  seats: Seat[];
  bookings: Booking[];
  theme: AppTheme;
  onRefresh: () => Promise<void>;
  appSettings?: any;
}

type ViewMode = 'COMPARE' | 'SPLIT' | 'LEDGER' | 'PRINT';
type ActionFilter = 'ALL' | 'UPDATES' | 'DELETIONS' | 'MEMBERS' | 'SEATS' | 'FINANCIAL' | 'SETTINGS';
type TimeFilter = 'ALL' | 'TODAY' | '24H' | '7D' | '30D';

// High-performance diff cache to prevent UI freeze and redundant JSON parsing on repeated renders
const auditDiffCache = new Map<string, any>();
const getCachedAuditDiff = (log: Log) => {
  const cacheKey = log.id || `${log.timestamp}_${log.action}_${log.targetName || ''}`;
  let cached = auditDiffCache.get(cacheKey);
  if (!cached) {
    cached = extractAuditDiffFromLog(log);
    if (auditDiffCache.size > 2000) {
      const firstKey = auditDiffCache.keys().next().value;
      if (firstKey) auditDiffCache.delete(firstKey);
    }
    auditDiffCache.set(cacheKey, cached);
  }
  return cached;
};

const SystemAuditLog: React.FC<SystemAuditLogProps> = ({ logs, users, seats, bookings, theme, onRefresh, appSettings }) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [actionFilter, setActionFilter] = useState<ActionFilter>('ALL');
  const [timeFilter, setTimeFilter] = useState<TimeFilter>('ALL');
  const [onlyChangedFields, setOnlyChangedFields] = useState(false);
  const [activeLogId, setActiveLogId] = useState<string | null>(null);
  const [mobileModalLog, setMobileModalLog] = useState<any | null>(null);
  const [viewMode, setViewMode] = useState<ViewMode>(() => {
    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      return 'COMPARE';
    }
    return 'SPLIT';
  });
  const [isExportingExcel, setIsExportingExcel] = useState(false);
  const [copiedField, setCopiedField] = useState<string | null>(null);

  // Deletion States & Feedback
  const [showDeleteAllConfirm, setShowDeleteAllConfirm] = useState(false);
  const [logToDelete, setLogToDelete] = useState<Log | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [actionFeedback, setActionFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Auto-dismiss action feedback toast
  useEffect(() => {
    if (!actionFeedback) return;
    const timer = setTimeout(() => setActionFeedback(null), 3500);
    return () => clearTimeout(timer);
  }, [actionFeedback]);

  // Handle single log deletion
  const handleDeleteSingleLog = async (logId: string) => {
    if (!logId) return;
    setIsDeleting(true);
    try {
      auditDiffCache.delete(logId);
      const ok = await MockDb.deleteLog(logId);
      if (ok) {
        setActionFeedback({ type: 'success', message: 'ऑडिट लॉग सफलतापूर्वक डिलीट कर दिया गया।' });
        if (activeLogId === logId) {
          setActiveLogId(null);
        }
        await onRefresh();
      } else {
        setActionFeedback({ type: 'error', message: 'लॉग डिलीट करने में त्रुटि आई।' });
      }
    } catch (err: any) {
      setActionFeedback({ type: 'error', message: err?.message || 'लॉग डिलीट करने में विफल।' });
    } finally {
      setIsDeleting(false);
      setLogToDelete(null);
    }
  };

  // Handle all logs deletion
  const handleDeleteAllLogs = async () => {
    setIsDeleting(true);
    try {
      auditDiffCache.clear();
      const ok = await MockDb.deleteAllLogs();
      if (ok) {
        setActionFeedback({ type: 'success', message: 'सभी ऑडिट लॉग्स सफलतापूर्वक डिलीट कर दिए गए।' });
        setActiveLogId(null);
        await onRefresh();
      } else {
        setActionFeedback({ type: 'error', message: 'लॉग्स डिलीट करने में त्रुटि आई।' });
      }
    } catch (err: any) {
      setActionFeedback({ type: 'error', message: err?.message || 'सभी लॉग्स डिलीट करने में विफल।' });
    } finally {
      setIsDeleting(false);
      setShowDeleteAllConfirm(false);
    }
  };

  // On-demand Member Dossier & All Receipts State
  const [selectedMemberForDossier, setSelectedMemberForDossier] = useState<User | null>(null);
  const [memberReceiptsList, setMemberReceiptsList] = useState<Booking[]>([]);
  const [activeReceiptForModal, setActiveReceiptForModal] = useState<Booking | null>(null);

  const isLuxury = theme === 'LUXURY';
  const isRoyal = theme === 'ROYAL';
  const isDark = theme !== 'STANDARD';

  // Fast Seat & User Lookups
  const userByIdOrNameMap = useMemo(() => {
    const map = new Map<string, User>();
    (users || []).forEach(u => {
      if (u.id) map.set(u.id, u);
      if (u.name) map.set(u.name.toLowerCase(), u);
      if (u.phone) map.set(String(u.phone), u);
    });
    return map;
  }, [users]);

  const memberSeatMap = useMemo(() => {
    const map = new Map<string, { seatNumber: string; cabinId?: string; seatObj?: Seat }>();
    (seats || []).forEach(s => {
      if (s.currentUserId) {
        map.set(s.currentUserId, { seatNumber: s.seatNumber, cabinId: s.cabinId, seatObj: s });
      }
      if (s.seattemporaryuserid) {
        map.set(s.seattemporaryuserid, { seatNumber: s.seatNumber, cabinId: s.cabinId, seatObj: s });
      }
    });
    // Check active bookings as well
    (bookings || []).forEach(b => {
      if (b.status === 'APPROVED' && b.seatId && b.userId && !map.has(b.userId)) {
        const s = seats.find(st => st.id === b.seatId || st.seatNumber === b.seatId);
        map.set(b.userId, { 
          seatNumber: s?.seatNumber || (b as any).seatNumber || b.seatId, 
          cabinId: s?.cabinId, 
          seatObj: s 
        });
      }
    });
    return map;
  }, [seats, bookings]);

  const handleOpenMemberDossier = (userIdOrName: string) => {
    if (!userIdOrName) return;
    const clean = String(userIdOrName).trim();
    const targetUser = userByIdOrNameMap.get(clean) || userByIdOrNameMap.get(clean.toLowerCase()) || users.find(u => u.name?.toLowerCase().includes(clean.toLowerCase())) || null;
    
    if (targetUser) {
      setSelectedMemberForDossier(targetUser);
      // Fetch all receipts specifically for this member on demand
      const allDbBookings = MockDb.getBookings() || bookings;
      const userBookings = allDbBookings.filter(b => b.userId === targetUser.id || (b as any).userName?.toLowerCase() === targetUser.name.toLowerCase());
      setMemberReceiptsList(userBookings);
    }
  };


  // Set default active log if none selected
  useEffect(() => {
    if (!activeLogId && logs.length > 0) {
      setActiveLogId(logs[0].id);
    }
  }, [logs, activeLogId]);

  // Helper to format dates cleanly
  const formatDateTime = (isoStr: string) => {
    if (!isoStr) return 'N/A';
    try {
      const date = new Date(isoStr);
      return date.toLocaleString('en-IN', { 
        day: '2-digit', 
        month: 'short', 
        year: 'numeric',
        hour: '2-digit', 
        minute: '2-digit',
        second: '2-digit',
        hour12: true 
      });
    } catch { 
      return isoStr; 
    }
  };

  // Helper to determine meta & semantic styling for any log
  const getLogMeta = (log: Log) => {
    const a = (log.action || '').toUpperCase();
    const mod = (log.module || '').toUpperCase();

    if (a.includes('DELETE') || a.includes('PURGE')) {
      return {
        title: "Record Deleted / Purged (रिकॉर्ड हटाया गया)",
        category: "DELETION",
        module: mod || "DATA_PURGE",
        badgeColor: "bg-rose-50 text-rose-700 border-rose-300 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800",
        iconColor: "text-rose-600 bg-rose-100 dark:bg-rose-900/40",
        icon: Trash2,
        actionType: 'DELETE'
      };
    }
    if (a.includes('UPDATE') || a.includes('EDIT') || a.includes('MODIFY')) {
      return {
        title: "Field Modification / Update (फ़ील्ड अद्यतन)",
        category: "UPDATE",
        module: mod || "FIELD_UPDATE",
        badgeColor: "bg-amber-50 text-amber-800 border-amber-300 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800",
        iconColor: "text-amber-600 bg-amber-100 dark:bg-amber-900/40",
        icon: ArrowLeftRight,
        actionType: 'UPDATE'
      };
    }
    if (a.includes('ADMISSION') || a.includes('REGISTER') || a.includes('USER') || mod === 'MEMBERS') {
      return {
        title: "Identity & Admission (सदस्यता पंजीयन)",
        category: "MEMBERS",
        module: mod || "MEMBERS",
        badgeColor: "bg-emerald-50 text-emerald-800 border-emerald-300 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800",
        iconColor: "text-emerald-600 bg-emerald-100 dark:bg-emerald-900/40",
        icon: UserIcon,
        actionType: 'CREATE'
      };
    }
    if (a.includes('SEAT') || a.includes('CABIN') || a.includes('SHIFT') || mod === 'SEATS') {
      return {
        title: "Seat & Hardware Matrix (सीट आवंटन/स्थानांतरण)",
        category: "SEATS",
        module: mod || "SEATS",
        badgeColor: "bg-indigo-50 text-indigo-800 border-indigo-300 dark:bg-indigo-950/40 dark:text-indigo-300 dark:border-indigo-800",
        iconColor: "text-indigo-600 bg-indigo-100 dark:bg-indigo-900/40",
        icon: HardDrive,
        actionType: 'SEAT'
      };
    }
    if (a.includes('PAYMENT') || a.includes('FEE') || a.includes('INSTALLMENT') || a.includes('RECEIPT') || mod === 'FINANCE') {
      return {
        title: "Financial Ledger (शुल्क/रसीद व्यवहार)",
        category: "FINANCIAL",
        module: mod || "FINANCE",
        badgeColor: "bg-blue-50 text-blue-800 border-blue-300 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-800",
        iconColor: "text-blue-600 bg-blue-100 dark:bg-blue-900/40",
        icon: IndianRupee,
        actionType: 'FINANCE'
      };
    }
    if (a.includes('SETTING') || a.includes('CONFIG') || a.includes('LOCK') || mod === 'SETTINGS') {
      return {
        title: "System Config & Policy (सिस्टम सेटिंग्स)",
        category: "SETTINGS",
        module: mod || "SETTINGS",
        badgeColor: "bg-purple-50 text-purple-800 border-purple-300 dark:bg-purple-950/40 dark:text-purple-300 dark:border-purple-800",
        iconColor: "text-purple-600 bg-purple-100 dark:bg-purple-900/40",
        icon: SlidersHorizontal,
        actionType: 'SETTINGS'
      };
    }
    return {
      title: "Administrative Protocol (प्रशासनिक कार्य)",
      category: "SYSTEM",
      module: mod || "SYSTEM",
      badgeColor: "bg-slate-100 text-slate-800 border-slate-300 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-700",
      iconColor: "text-slate-600 bg-slate-100 dark:bg-slate-800",
      icon: Terminal,
      actionType: 'SYSTEM'
    };
  };

  // Precompute and filter logs with cached parsing to prevent freeze
  const processedLogs = useMemo(() => {
    return (logs || []).map(l => {
      const diff = getCachedAuditDiff(l);
      const meta = getLogMeta(l);
      return {
        ...l,
        parsedDiff: diff,
        meta
      };
    });
  }, [logs]);

  // Executive KPI summary stats
  const auditMetrics = useMemo(() => {
    let totalEdits = 0;
    let totalDeletions = 0;
    let totalFinancial = 0;
    const actorsSet = new Set<string>();

    processedLogs.forEach(l => {
      if (l.userIdname) actorsSet.add(l.userIdname);
      if (l.meta.actionType === 'UPDATE' || l.parsedDiff.hasDiff && !l.parsedDiff.isDeleted) totalEdits++;
      if (l.meta.actionType === 'DELETE' || l.parsedDiff.isDeleted) totalDeletions++;
      if (l.meta.actionType === 'FINANCE') totalFinancial++;
    });

    return {
      totalLogs: processedLogs.length,
      totalEdits,
      totalDeletions,
      totalFinancial,
      uniqueActors: actorsSet.size
    };
  }, [processedLogs]);

  // Filtered logs
  const filteredLogs = useMemo(() => {
    const s = searchTerm.toLowerCase().trim();
    const now = Date.now();

    return processedLogs.filter(l => {
      // 1. Time Filter
      if (timeFilter !== 'ALL') {
        const logTime = new Date(l.timestamp).getTime();
        if (isNaN(logTime)) return false;
        const diffHours = (now - logTime) / (1000 * 60 * 60);

        if (timeFilter === 'TODAY') {
          const todayStr = new Date().toISOString().split('T')[0];
          if (!l.timestamp.startsWith(todayStr)) return false;
        } else if (timeFilter === '24H' && diffHours > 24) {
          return false;
        } else if (timeFilter === '7D' && diffHours > 24 * 7) {
          return false;
        } else if (timeFilter === '30D' && diffHours > 24 * 30) {
          return false;
        }
      }

      // 2. Action / Module Filter
      if (actionFilter === 'UPDATES') {
        if (l.meta.actionType !== 'UPDATE' && (!l.parsedDiff.hasDiff || l.parsedDiff.isDeleted)) return false;
      } else if (actionFilter === 'DELETIONS') {
        if (l.meta.actionType !== 'DELETE' && !l.parsedDiff.isDeleted) return false;
      } else if (actionFilter === 'MEMBERS') {
        if (l.meta.category !== 'MEMBERS' && l.module !== 'MEMBERS') return false;
      } else if (actionFilter === 'SEATS') {
        if (l.meta.category !== 'SEATS' && l.module !== 'SEATS') return false;
      } else if (actionFilter === 'FINANCIAL') {
        if (l.meta.category !== 'FINANCIAL' && l.module !== 'FINANCE') return false;
      } else if (actionFilter === 'SETTINGS') {
        if (l.meta.category !== 'SETTINGS' && l.module !== 'SETTINGS') return false;
      }

      // 3. Only Changed Fields Toggle
      if (onlyChangedFields && (!l.parsedDiff.hasDiff || l.parsedDiff.changedFields.length === 0)) {
        return false;
      }

      // 4. Search Filter (searches across Action, Actor, Description, Hindi Text, Changed Field Names, Old/New Values)
      if (s) {
        const actionMatch = String(l.action || '').toLowerCase().includes(s);
        const detailsMatch = String(l.details || '').toLowerCase().includes(s);
        const descMatch = String(l.Discriptionoflogsinfulldetails || '').toLowerCase().includes(s);
        const actorMatch = String(l.userIdname || '').toLowerCase().includes(s) || String(l.userId || '').toLowerCase().includes(s);
        const targetMatch = String(l.targetName || '').toLowerCase().includes(s);
        
        // Search inside changed fields (field label, old val, new val)
        const diffMatch = l.parsedDiff.changedFields.some(cf => 
          cf.field.toLowerCase().includes(s) ||
          cf.fieldLabel.toLowerCase().includes(s) ||
          String(cf.oldValue || '').toLowerCase().includes(s) ||
          String(cf.newValue || '').toLowerCase().includes(s)
        );

        if (!actionMatch && !detailsMatch && !descMatch && !actorMatch && !targetMatch && !diffMatch) {
          return false;
        }
      }

      return true;
    }).sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
  }, [processedLogs, searchTerm, actionFilter, timeFilter, onlyChangedFields]);

  const logsBatch = useIncrementalBatchList(filteredLogs, {
    batchSize: 10,
    searchQuery: searchTerm,
    resetKey: `${actionFilter}|${timeFilter}|${onlyChangedFields}|${viewMode}`
  });
  const displayLimit = logsBatch.shownCount;

  // Active Selected Log for Detail View
  const activeLog = useMemo(() => {
    if (!activeLogId) return filteredLogs[0] || null;
    return processedLogs.find(l => l.id === activeLogId) || filteredLogs[0] || null;
  }, [activeLogId, processedLogs, filteredLogs]);

  // Copy helper
  const handleCopyText = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedField(id);
    setTimeout(() => setCopiedField(null), 2000);
  };

  // Comprehensive Excel Export with explicit Old Value and New Value columns
  const handleExportExcel = () => {
    setIsExportingExcel(true);
    try {
      const data = filteredLogs.map((l, index) => {
        const diffText = l.parsedDiff.changedFields
          .map(cf => `${cf.fieldLabel}: [पहले: ${formatValueForDisplay(cf.field, cf.oldValue)}] ➔ [नया: ${formatValueForDisplay(cf.field, cf.newValue)}]`)
          .join('\r\n');

        return {
          "S.No": index + 1,
          "Log ID": l.id,
          "Timestamp (IST)": formatDateTime(l.timestamp),
          "Module": l.meta.category,
          "Action": l.action,
          "Operator / Changed By": l.userIdname || l.userId || 'SYSTEM',
          "Target Member / Entity": l.targetName || l.entityId || 'N/A',
          "Total Changed Fields": l.parsedDiff.changedFields.length,
          "Field Changes (Pehle ➔ Baad me)": diffText || 'No field modifications',
          "Previous State (Old Details)": l.olddetails || l.deletedBooking || 'None',
          "Updated State (New Details)": l.newupdatedetails || (l.parsedDiff.isDeleted ? 'DELETED' : 'None'),
          "Narrative Description": l.Discriptionoflogsinfulldetails || l.details || ''
        };
      });

      const ws = XLSX.utils.json_to_sheet(data);
      // Auto width
      ws['!cols'] = [
        { wch: 6 },
        { wch: 18 },
        { wch: 22 },
        { wch: 14 },
        { wch: 28 },
        { wch: 20 },
        { wch: 22 },
        { wch: 12 },
        { wch: 50 },
        { wch: 30 },
        { wch: 30 },
        { wch: 40 }
      ];

      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, "Forensic_Audit_Trail");
      XLSX.writeFile(wb, `Audit_Logs_Field_Diff_${new Date().toISOString().split('T')[0]}.xlsx`);
    } finally {
      setIsExportingExcel(false);
    }
  };

  // Linked entities resolution
  const linkedEntities = useMemo(() => {
    if (!activeLog) return [];
    const entities: { type: 'USER' | 'SEAT' | 'BOOKING'; title: string; subtitle: string; id: string }[] = [];

    // Actor
    if (activeLog.userId) {
      const actor = users.find(u => u.id === activeLog.userId);
      entities.push({
        type: 'USER',
        title: actor ? actor.name : (activeLog.userIdname || 'Operator'),
        subtitle: `Actor (${actor?.role || 'Admin'})`,
        id: activeLog.userId
      });
    }

    // Target User
    const parsedOld = safeParseJson(activeLog.olddetails || activeLog.deletedBooking);
    const parsedNew = safeParseJson(activeLog.newupdatedetails);
    const targetUserId = activeLog.entityId || parsedNew?.userId || parsedOld?.userId || parsedNew?.id;

    if (targetUserId && targetUserId !== activeLog.userId) {
      const targetUser = users.find(u => u.id === targetUserId);
      entities.push({
        type: 'USER',
        title: targetUser ? targetUser.name : (activeLog.targetName || `User #${targetUserId}`),
        subtitle: `Target Member (${targetUser?.phone || targetUserId})`,
        id: targetUserId
      });
    }

    // Seat
    const seatId = parsedNew?.seatId || parsedOld?.seatId || (activeLog.action.includes('SEAT') ? activeLog.entityId : null);
    if (seatId) {
      const seat = seats.find(s => s.id === seatId || s.seatNumber === seatId);
      entities.push({
        type: 'SEAT',
        title: seat ? `Seat #${seat.seatNumber}` : `Seat #${seatId}`,
        subtitle: seat ? `Cabin: ${seat.cabinId || 'General'}` : 'Physical Seat',
        id: seatId
      });
    }

    // Booking
    const bookingId = parsedNew?.bookingId || parsedOld?.bookingId || (activeLog.action.includes('BOOKING') ? activeLog.entityId : null);
    if (bookingId) {
      const booking = bookings.find(b => b.id === bookingId);
      entities.push({
        type: 'BOOKING',
        title: `Booking #${bookingId.slice(-6)}`,
        subtitle: booking ? `Plan: ${booking.memberstypetp || 'Permanent'} • ₹${booking.amount || 0}` : 'Membership Record',
        id: bookingId
      });
    }

    return entities;
  }, [activeLog, users, seats, bookings]);

  return (
    <div className="space-y-6 animate-in fade-in duration-300 pb-28 max-w-[1680px] mx-auto px-2 sm:px-4">
      
      {/* 1. TOP EXECUTIVE HEADER */}
      <div className="flex flex-col xl:flex-row justify-between items-start xl:items-center gap-4 bg-white dark:bg-slate-900/80 p-5 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm">
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-700 text-white flex items-center justify-center shadow-lg shadow-blue-500/20 shrink-0">
            <ShieldCheck className="w-8 h-8" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white tracking-tight uppercase">
                System Audit Logs
              </h1>
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300 border border-blue-200 dark:border-blue-800 uppercase tracking-widest">
                Granular Field Diff
              </span>
            </div>
            <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 mt-1 flex items-center gap-2">
              <span className="inline-block w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
              Only modified, updated, and purged fields are captured with precise Before ➔ After state.
            </p>
          </div>
        </div>

        {/* Action Controls */}
        <div className="flex flex-wrap items-center gap-2 w-full xl:w-auto">
          {/* View Mode Toggle */}
          <div className="flex items-center bg-slate-100 dark:bg-slate-800 p-1 rounded-xl border border-slate-200 dark:border-slate-700">
            <button
              onClick={() => setViewMode('COMPARE')}
              className={`px-3 py-1.5 rounded-lg text-xs font-black transition-all flex items-center gap-1.5 ${
                viewMode === 'COMPARE' 
                  ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-xs' 
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
              }`}
              title="Mobile Comparison Cards (मोबाइल तुलना कार्ड)"
            >
              <Smartphone className="w-3.5 h-3.5" />
              <span>तुलना (Compare)</span>
            </button>
            <button
              onClick={() => setViewMode('SPLIT')}
              className={`px-3 py-1.5 rounded-lg text-xs font-black transition-all flex items-center gap-1.5 ${
                viewMode === 'SPLIT' 
                  ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-xs' 
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
              }`}
              title="Split View (Master List & Inspector)"
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span>Inspector</span>
            </button>
            <button
              onClick={() => setViewMode('LEDGER')}
              className={`px-3 py-1.5 rounded-lg text-xs font-black transition-all flex items-center gap-1.5 ${
                viewMode === 'LEDGER' 
                  ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-xs' 
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
              }`}
              title="Full Tabular Ledger"
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Ledger</span>
            </button>
            <button
              onClick={() => setViewMode('PRINT')}
              className={`px-3 py-1.5 rounded-lg text-xs font-black transition-all flex items-center gap-1.5 ${
                viewMode === 'PRINT' 
                  ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-xs' 
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
              }`}
              title="Official Audit Print"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print</span>
            </button>
          </div>

          <button
            onClick={handleExportExcel}
            disabled={isExportingExcel}
            className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black shadow-sm transition-all disabled:opacity-50"
          >
            {isExportingExcel ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileSpreadsheet className="w-3.5 h-3.5" />}
            Export .XLSX
          </button>

          <button
            onClick={() => setShowDeleteAllConfirm(true)}
            disabled={isDeleting || (logs && logs.length === 0)}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-black shadow-sm transition-all disabled:opacity-40 active:scale-95"
            title="सभी ऑडिट लॉग्स को हमेशा के लिए हटाएं (Delete All Logs)"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>सभी लॉग डिलीट करें</span>
          </button>

          <button
            onClick={onRefresh}
            className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 border border-slate-200 dark:border-slate-700 transition-all active:rotate-180"
            title="Refresh Audit Logs"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* 2. EXECUTIVE METRIC KPI CARDS */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 sm:gap-4">
        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-black uppercase tracking-wider text-slate-500">Total Audits</span>
            <Terminal className="w-4 h-4 text-blue-500" />
          </div>
          <div className="text-2xl font-black text-slate-900 dark:text-white mt-1">
            {auditMetrics.totalLogs.toLocaleString()}
          </div>
          <p className="text-[10px] font-bold text-slate-400 mt-0.5">Historical registry</p>
        </div>

        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-amber-200 dark:border-amber-900/50 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-black uppercase tracking-wider text-amber-700 dark:text-amber-400">Field Updates</span>
            <ArrowLeftRight className="w-4 h-4 text-amber-500" />
          </div>
          <div className="text-2xl font-black text-amber-700 dark:text-amber-300 mt-1">
            {auditMetrics.totalEdits.toLocaleString()}
          </div>
          <p className="text-[10px] font-bold text-amber-600/80 mt-0.5">Pahale ➔ Baad diffs</p>
        </div>

        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-900/50 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-black uppercase tracking-wider text-rose-700 dark:text-rose-400">Purged / Deleted</span>
            <Trash2 className="w-4 h-4 text-rose-500" />
          </div>
          <div className="text-2xl font-black text-rose-700 dark:text-rose-300 mt-1">
            {auditMetrics.totalDeletions.toLocaleString()}
          </div>
          <p className="text-[10px] font-bold text-rose-600/80 mt-0.5">Removed records</p>
        </div>

        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-900/50 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-black uppercase tracking-wider text-emerald-700 dark:text-emerald-400">Financial Events</span>
            <IndianRupee className="w-4 h-4 text-emerald-500" />
          </div>
          <div className="text-2xl font-black text-emerald-700 dark:text-emerald-300 mt-1">
            {auditMetrics.totalFinancial.toLocaleString()}
          </div>
          <p className="text-[10px] font-bold text-emerald-600/80 mt-0.5">Fee & Payment syncs</p>
        </div>

        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-indigo-200 dark:border-indigo-900/50 shadow-2xs col-span-2 sm:col-span-1">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-black uppercase tracking-wider text-indigo-700 dark:text-indigo-400">Active Operators</span>
            <UserCog className="w-4 h-4 text-indigo-500" />
          </div>
          <div className="text-2xl font-black text-indigo-700 dark:text-indigo-300 mt-1">
            {auditMetrics.uniqueActors}
          </div>
          <p className="text-[10px] font-bold text-indigo-600/80 mt-0.5">Admins & Managers</p>
        </div>
      </div>

      {/* 3. MULTI-TIER SEARCH & FILTER CONTROLS */}
      <div className="p-5 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
        
        {/* Search Bar + Time Filter + Toggle */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-center">
          <div className="lg:col-span-6 relative">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input
              type="text"
              placeholder="Search by Action, Member, Admin, Changed Field (e.g. phone, amount, pin), or Values..."
              value={searchTerm}
              onChange={e => setSearchTerm(e.target.value)}
              className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-slate-900 dark:text-slate-100 text-xs font-bold outline-none focus:ring-2 focus:ring-blue-500 transition-all placeholder:text-slate-400"
            />
            {searchTerm && (
              <button 
                onClick={() => setSearchTerm('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-black text-slate-400 hover:text-slate-600 px-1"
              >
                ✕
              </button>
            )}
          </div>

          <div className="lg:col-span-3 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {(['ALL', 'TODAY', '24H', '7D', '30D'] as TimeFilter[]).map(tf => (
              <button
                key={tf}
                onClick={() => setTimeFilter(tf)}
                className={`px-3 py-2 rounded-xl text-[11px] font-black uppercase tracking-wider transition-all shrink-0 ${
                  timeFilter === tf
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200'
                }`}
              >
                {tf === 'ALL' ? 'All Time' : tf === 'TODAY' ? 'Today' : tf === '24H' ? '24h' : tf === '7D' ? '7 Days' : '30 Days'}
              </button>
            ))}
          </div>

          <div className="lg:col-span-3 flex items-center justify-end">
            <label className="flex items-center gap-2 cursor-pointer bg-slate-50 dark:bg-slate-800/80 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-300 select-none">
              <input
                type="checkbox"
                checked={onlyChangedFields}
                onChange={e => setOnlyChangedFields(e.target.checked)}
                className="rounded border-slate-300 text-blue-600 focus:ring-blue-500 w-4 h-4 cursor-pointer"
              />
              <span>Only Changed Fields (सिर्फ बदलाव)</span>
            </label>
          </div>
        </div>

        {/* Sector / Action Category Tabs */}
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pt-1 border-t border-slate-100 dark:border-slate-800/60">
          {[
            { id: 'ALL', label: 'All Audits', icon: Terminal, count: auditMetrics.totalLogs },
            { id: 'UPDATES', label: 'Edits & Updates (बदलाव)', icon: ArrowLeftRight, count: auditMetrics.totalEdits },
            { id: 'DELETIONS', label: 'Purged / Deleted (हटाए गए)', icon: Trash2, count: auditMetrics.totalDeletions },
            { id: 'MEMBERS', label: 'Members & Admission', icon: UserIcon },
            { id: 'SEATS', label: 'Seats & Cabins', icon: HardDrive },
            { id: 'FINANCIAL', label: 'Finance & Receipts', icon: IndianRupee, count: auditMetrics.totalFinancial },
            { id: 'SETTINGS', label: 'System & Security', icon: SlidersHorizontal }
          ].map(tab => (
            <button
              key={tab.id}
              onClick={() => setActionFilter(tab.id as ActionFilter)}
              className={`px-3.5 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all shrink-0 flex items-center gap-2 border ${
                actionFilter === tab.id
                  ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900 border-transparent shadow-xs'
                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:border-slate-300'
              }`}
            >
              <tab.icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
              {typeof tab.count === 'number' && (
                <span className={`text-[10px] px-1.5 py-0.2 rounded-md font-mono ${
                  actionFilter === tab.id 
                    ? 'bg-white/20 text-white dark:bg-black/10 dark:text-slate-900' 
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-500'
                }`}>
                  {tab.count}
                </span>
              )}
            </button>
          ))}
        </div>

        {/* Filter count feedback */}
        <div className="text-[11px] font-bold text-slate-500 flex items-center justify-between pt-1">
          <span>Showing <strong>{filteredLogs.length}</strong> matching audit entries</span>
          {searchTerm && (
            <button onClick={() => setSearchTerm('')} className="text-blue-600 hover:underline">
              Clear search filter
            </button>
          )}
        </div>
      </div>

      {/* 4. MAIN VIEWPORT */}
      {/* 4A. MOBILE COMPARISON CARDS VIEW */}
      {viewMode === 'COMPARE' && (
        <div className="space-y-4 animate-in fade-in duration-200">
          {filteredLogs.length > 0 ? (
            <>
              {/* Responsive comparison card grid: 1 col on mobile, 2 cols on tablet/desktop */}
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5 sm:gap-4">
                {filteredLogs.slice(0, displayLimit).map((log) => (
                  <MobileComparisonCard
                    key={log.id}
                    log={log}
                    onOpenDetails={(l) => setMobileModalLog(l)}
                    onCopySummary={handleCopyText}
                    copiedId={copiedField}
                    onDeleteLog={(l) => setLogToDelete(l)}
                  />
                ))}
              </div>

              <LoadNextBatchBar
                shownCount={logsBatch.shownCount}
                totalCount={logsBatch.totalCount}
                remainingCount={logsBatch.remainingCount}
                nextBatchSize={logsBatch.nextBatchSize}
                hasMore={logsBatch.hasMore}
                isSearchBypassActive={logsBatch.isSearchBypassActive}
                canCollapse={logsBatch.canCollapse}
                batchSize={logsBatch.batchSize}
                itemLabel="audit logs"
                theme={theme}
                onLoadNext={logsBatch.loadNextBatch}
                onCollapse={logsBatch.resetToInitial}
              />
            </>
          ) : (
            <div className="py-16 text-center rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <Search className="w-12 h-12 text-slate-300 mx-auto mb-3" />
              <h4 className="text-sm font-black text-slate-800 dark:text-slate-200 uppercase">कोई ऑडिट रिकॉर्ड नहीं मिला</h4>
              <p className="text-xs text-slate-400 mt-1">फ़िल्टर हटाएँ या सर्च बदलकर देखें।</p>
            </div>
          )}
        </div>
      )}

      {/* 4B. SPLIT INSPECTOR VIEW */}
      {viewMode === 'SPLIT' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 min-h-[750px] items-start">
          
          {/* LEFT LIST PANE */}
          <div className="lg:col-span-5 space-y-2.5 max-h-[850px] overflow-y-auto custom-scrollbar pr-1">
            {filteredLogs.length > 0 ? (
              <>
                {filteredLogs.slice(0, displayLimit).map((log) => {
                  const isActive = activeLog?.id === log.id;
                  const hasFieldDiff = log.parsedDiff.hasDiff;
                  const changedCount = log.parsedDiff.changedFields.length;

                  return (
                    <div
                      key={log.id}
                      onClick={() => {
                        setActiveLogId(log.id);
                        if (typeof window !== 'undefined' && window.innerWidth < 1024) {
                          setMobileModalLog(log);
                        }
                      }}
                      className={`p-3.5 sm:p-4 rounded-2xl border transition-all cursor-pointer select-none relative ${
                        isActive
                          ? 'bg-blue-50/90 dark:bg-blue-950/40 border-blue-500 shadow-md ring-1 ring-blue-500'
                          : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 hover:shadow-2xs'
                      }`}
                    >
                      {/* Top Action & Time Strip */}
                      <div className="flex items-center justify-between gap-2 mb-1.5">
                        <div className="flex items-center gap-2">
                          <div className={`p-1.5 rounded-lg ${log.meta.iconColor}`}>
                            <log.meta.icon className="w-3.5 h-3.5" />
                          </div>
                          <span className={`text-[10px] font-black uppercase px-2 py-0.5 rounded-md border ${log.meta.badgeColor}`}>
                            {log.meta.category}
                          </span>
                        </div>
                        <div className="flex items-center gap-1">
                          <span className="text-[10px] font-bold text-slate-400 font-mono">
                            {formatDateTime(log.timestamp)}
                          </span>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setLogToDelete(log);
                            }}
                            className="p-1 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
                            title="लॉग डिलीट करें"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      </div>

                      {/* Log Action Title & Actor */}
                      <h4 className="text-xs sm:text-sm font-black text-slate-900 dark:text-white uppercase tracking-tight line-clamp-1">
                        {log.action}
                      </h4>
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold text-slate-600 dark:text-slate-400 mt-1">
                        <span>By: <strong>{log.userIdname || log.userId || 'SYSTEM'}</strong></span>
                        {log.targetName && (
                          <>
                            <span>•</span>
                            <span className="text-blue-600 dark:text-blue-400 font-extrabold truncate max-w-[140px]">
                              {log.targetName}
                            </span>
                          </>
                        )}
                        {/* MEMBER SEAT NUMBER BADGE */}
                        {(() => {
                          const targetKey = log.targetName || log.userId || '';
                          const seatInfo = memberSeatMap.get(targetKey) || (userByIdOrNameMap.get(targetKey) ? memberSeatMap.get(userByIdOrNameMap.get(targetKey)!.id) : undefined);
                          if (!seatInfo?.seatNumber) return null;
                          return (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleOpenMemberDossier(targetKey);
                              }}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border border-indigo-500/30 text-[9.5px] font-black hover:bg-indigo-500/25 transition-all"
                              title="Click to view member profile & all receipts"
                            >
                              <span>💺 Seat {seatInfo.seatNumber}</span>
                              {seatInfo.cabinId && <span className="opacity-70">({seatInfo.cabinId})</span>}
                            </button>
                          );
                        })()}
                        {log.targetName && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleOpenMemberDossier(log.targetName || '');
                            }}
                            className="text-[9px] font-black uppercase text-blue-600 dark:text-blue-400 hover:underline inline-flex items-center gap-0.5 ml-auto"
                          >
                            <span>रसीदें व विवरण &rarr;</span>
                          </button>
                        )}
                      </div>

                      {/* Changed Fields Highlight Badge / Comparison snippet */}
                      {hasFieldDiff && changedCount > 0 ? (
                        <div className="mt-2.5 pt-2 border-t border-slate-100 dark:border-slate-800 space-y-1.5">
                          <div className="flex items-center justify-between">
                            <span className="text-[10px] font-black uppercase text-amber-800 dark:text-amber-300 flex items-center gap-1">
                              <ArrowLeftRight className="w-3 h-3 text-amber-500" />
                              {changedCount} बदलाव (पहले ➔ अब)
                            </span>
                            <span className="text-[9px] font-bold text-blue-600 dark:text-blue-400 lg:hidden">
                              टैप करें
                            </span>
                          </div>

                          {log.parsedDiff.changedFields.slice(0, 2).map((cf, cIdx) => (
                            <div key={cIdx} className="bg-slate-50 dark:bg-slate-800/80 p-2 rounded-xl border border-slate-200/60 dark:border-slate-700/60 text-[10px] space-y-1">
                              <div className="font-bold text-slate-800 dark:text-slate-200 truncate">
                                {getFieldHindiLabel(cf.field, cf.fieldLabel)}
                              </div>
                              <div className="grid grid-cols-2 gap-1 font-mono">
                                <span className="text-rose-700 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/60 px-1.5 py-0.5 rounded line-through truncate">
                                  🔴 {formatValueForDisplay(cf.field, cf.oldValue)}
                                </span>
                                <span className="text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/60 px-1.5 py-0.5 rounded font-bold truncate">
                                  🟢 {formatValueForDisplay(cf.field, cf.newValue)}
                                </span>
                              </div>
                            </div>
                          ))}

                          {changedCount > 2 && (
                            <span className="text-[9px] font-bold text-slate-400 block text-right">
                              +{changedCount - 2} और फ़ील्ड्स बदले गए
                            </span>
                          )}
                        </div>
                      ) : (
                        <p className="text-[11px] font-normal text-slate-500 dark:text-slate-400 line-clamp-2 mt-1.5">
                          {log.Discriptionoflogsinfulldetails || log.details}
                        </p>
                      )}
                    </div>
                  );
                })}

                <LoadNextBatchBar
                  shownCount={logsBatch.shownCount}
                  totalCount={logsBatch.totalCount}
                  remainingCount={logsBatch.remainingCount}
                  nextBatchSize={logsBatch.nextBatchSize}
                  hasMore={logsBatch.hasMore}
                  isSearchBypassActive={logsBatch.isSearchBypassActive}
                  canCollapse={logsBatch.canCollapse}
                  batchSize={logsBatch.batchSize}
                  itemLabel="audit logs"
                  theme={theme}
                  onLoadNext={logsBatch.loadNextBatch}
                  onCollapse={logsBatch.resetToInitial}
                />
              </>
            ) : (
              <div className="py-20 text-center rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                <Search className="w-12 h-12 text-slate-300 mx-auto mb-3" />
                <h4 className="text-sm font-black text-slate-800 dark:text-slate-200 uppercase">No matching audit logs found</h4>
                <p className="text-xs text-slate-400 mt-1">Try relaxing search terms or changing action categories.</p>
              </div>
            )}
          </div>

          {/* RIGHT DETAIL FORENSIC INSPECTOR */}
          <div className="lg:col-span-7 sticky top-4">
            {activeLog ? (
              <div className="p-6 rounded-3xl bg-white dark:bg-slate-900 border-2 border-blue-500/20 shadow-xl space-y-6 max-h-[850px] overflow-y-auto custom-scrollbar">
                
                {/* Header Strip */}
                <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
                  <div className="flex items-start gap-3.5">
                    <div className={`p-3 rounded-2xl ${activeLog.meta.iconColor} shrink-0`}>
                      <activeLog.meta.icon className="w-6 h-6" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2 flex-wrap mb-1">
                        <span className={`text-[10px] font-black uppercase px-2.5 py-0.5 rounded-md border ${activeLog.meta.badgeColor}`}>
                          {activeLog.meta.category}
                        </span>
                        <span className="text-[10px] font-mono font-bold text-slate-400">
                          ID: {activeLog.id}
                        </span>
                      </div>
                      <h2 className="text-lg font-black text-slate-900 dark:text-white uppercase tracking-tight">
                        {activeLog.action}
                      </h2>
                      <p className="text-xs font-semibold text-slate-500 mt-0.5">
                        Executed by: <strong className="text-slate-800 dark:text-slate-200">{activeLog.userIdname || activeLog.userId}</strong>
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-col items-end gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setLogToDelete(activeLog)}
                      disabled={isDeleting}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 dark:hover:bg-rose-900/40 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-900/60 text-xs font-black transition-all active:scale-95 cursor-pointer shadow-xs"
                      title="इस ऑडिट लॉग को हटाएं (Delete Log)"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>लॉग हटाएं</span>
                    </button>
                    <div className="text-right">
                      <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 block mb-0.5">Exact Timestamp</span>
                      <span className="text-xs font-mono font-bold text-slate-800 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 px-2.5 py-1 rounded-lg">
                        {formatDateTime(activeLog.timestamp)}
                      </span>
                    </div>
                  </div>
                </div>

                {/* 🌟 CORE FEATURE: BEFORE VS AFTER FIELD DIFF VIEWER (Pahale kya likha ➔ Ab kya likha) */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-black uppercase tracking-wider text-slate-900 dark:text-white flex items-center gap-2">
                      <ArrowLeftRight className="w-4 h-4 text-blue-600" />
                      Granular Field Transitions (पहले क्या लिखा था ➔ अब क्या लिखा है)
                    </h3>
                    {activeLog.parsedDiff.changedFields.length > 0 && (
                      <span className="text-[10px] font-black px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                        {activeLog.parsedDiff.changedFields.length} Modified Field(s)
                      </span>
                    )}
                  </div>

                  {activeLog.parsedDiff.changedFields.length > 0 ? (
                    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-2xs">
                      <div className="grid grid-cols-12 bg-slate-100 dark:bg-slate-800/80 px-4 py-2 text-[10px] font-black uppercase tracking-wider text-slate-600 dark:text-slate-400 border-b border-slate-200 dark:border-slate-700">
                        <div className="col-span-4">Field Name (फ़ील्ड का नाम)</div>
                        <div className="col-span-4 text-rose-700 dark:text-rose-400">Previous Value (पहले क्या था)</div>
                        <div className="col-span-4 text-emerald-700 dark:text-emerald-400">Updated Value (अपडेट के बाद)</div>
                      </div>

                      <div className="divide-y divide-slate-100 dark:divide-slate-800 bg-white dark:bg-slate-900">
                        {activeLog.parsedDiff.changedFields.map((cf, idx) => (
                          <div key={idx} className="grid grid-cols-12 px-4 py-3 items-center gap-2 text-xs hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors">
                            {/* Field Name */}
                            <div className="col-span-4">
                              <div className="font-black text-slate-900 dark:text-white">
                                {getFieldHindiLabel(cf.field, cf.fieldLabel)}
                              </div>
                              <div className="font-mono text-[10px] text-slate-400">
                                {cf.field}
                              </div>
                            </div>

                            {/* Previous Value */}
                            <div className="col-span-4">
                              <div className="inline-block px-2.5 py-1 rounded-lg bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900/60 text-rose-800 dark:text-rose-300 font-mono text-[11px] font-bold break-all">
                                {formatValueForDisplay(cf.field, cf.oldValue)}
                              </div>
                            </div>

                            {/* Updated Value */}
                            <div className="col-span-4">
                              <div className="inline-block px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-900/60 text-emerald-800 dark:text-emerald-300 font-mono text-[11px] font-bold break-all">
                                {formatValueForDisplay(cf.field, cf.newValue)}
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-center">
                      <p className="text-xs font-bold text-slate-500">
                        No individual field-level mutations recorded for this system action.
                      </p>
                    </div>
                  )}
                </div>

                {/* Narrative & Explanations */}
                <div className="space-y-2">
                  <h4 className="text-xs font-black uppercase tracking-wider text-slate-900 dark:text-white flex items-center gap-1.5">
                    <FileText className="w-3.5 h-3.5 text-blue-600" />
                    Narrative & Technical Description
                  </h4>
                  <div className="p-4 rounded-2xl bg-blue-50/50 dark:bg-slate-800/50 border border-blue-200/60 dark:border-slate-700 space-y-2">
                    {activeLog.Discriptionoflogsinfulldetails && (
                      <p className="text-xs font-bold text-slate-800 dark:text-slate-200 leading-relaxed">
                        {activeLog.Discriptionoflogsinfulldetails}
                      </p>
                    )}
                    <div className="text-[11px] font-mono text-slate-600 dark:text-slate-400 pt-2 border-t border-blue-200/40 dark:border-slate-700 break-all">
                      {activeLog.details}
                    </div>
                  </div>
                </div>

                {/* Linked Entities */}
                {linkedEntities.length > 0 && (
                  <div className="space-y-2">
                    <h4 className="text-xs font-black uppercase tracking-wider text-slate-900 dark:text-white flex items-center gap-1.5">
                      <LayoutGrid className="w-3.5 h-3.5 text-indigo-600" />
                      Associated Entities
                    </h4>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {linkedEntities.map((ent, idx) => (
                        <div key={idx} className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 flex items-center gap-3">
                          <div className={`p-2 rounded-lg text-white font-black text-xs ${
                            ent.type === 'USER' ? 'bg-blue-600' : ent.type === 'SEAT' ? 'bg-indigo-600' : 'bg-emerald-600'
                          }`}>
                            {ent.type === 'USER' ? <UserIcon className="w-4 h-4" /> : ent.type === 'SEAT' ? <HardDrive className="w-4 h-4" /> : <FileText className="w-4 h-4" />}
                          </div>
                          <div className="min-w-0 flex-1">
                            <h5 className="text-xs font-black text-slate-900 dark:text-white truncate">{ent.title}</h5>
                            <p className="text-[10px] text-slate-500 font-bold truncate">{ent.subtitle}</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Raw State Payloads */}
                {(activeLog.olddetails || activeLog.newupdatedetails || activeLog.deletedBooking) && (
                  <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                    <div className="flex items-center justify-between">
                      <h4 className="text-xs font-black uppercase tracking-wider text-slate-900 dark:text-white flex items-center gap-1.5">
                        <Terminal className="w-3.5 h-3.5 text-purple-600" />
                        Saved Sheet Payload (Only Modified Fields Saved)
                      </h4>
                      <button
                        onClick={() => handleCopyText(
                          JSON.stringify({
                            old: safeParseJson(activeLog.olddetails || activeLog.deletedBooking),
                            new: safeParseJson(activeLog.newupdatedetails)
                          }, null, 2),
                          'payload'
                        )}
                        className="text-[10px] font-bold text-blue-600 hover:underline flex items-center gap-1"
                      >
                        {copiedField === 'payload' ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                        Copy JSON Diff
                      </button>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <div className="p-3.5 rounded-xl bg-slate-900 text-slate-200 border border-slate-800">
                        <div className="text-[10px] font-black uppercase text-rose-400 mb-1.5 flex items-center justify-between">
                          <span>{activeLog.deletedBooking ? 'Purged Record' : 'Previous Saved State'}</span>
                        </div>
                        <pre className="text-[10px] font-mono whitespace-pre-wrap overflow-x-auto max-h-48 custom-scrollbar opacity-90 text-rose-300">
                          {activeLog.olddetails || activeLog.deletedBooking ? JSON.stringify(safeParseJson(activeLog.olddetails || activeLog.deletedBooking), null, 2) : 'No previous data'}
                        </pre>
                      </div>

                      <div className="p-3.5 rounded-xl bg-slate-900 text-slate-200 border border-slate-800">
                        <div className="text-[10px] font-black uppercase text-emerald-400 mb-1.5 flex items-center justify-between">
                          <span>{activeLog.deletedBooking ? 'Status: DELETED' : 'New Updated State'}</span>
                        </div>
                        <pre className="text-[10px] font-mono whitespace-pre-wrap overflow-x-auto max-h-48 custom-scrollbar opacity-90 text-emerald-300">
                          {activeLog.newupdatedetails ? JSON.stringify(safeParseJson(activeLog.newupdatedetails), null, 2) : (activeLog.deletedBooking ? 'REMOVED_FROM_REGISTRY' : 'No new data')}
                        </pre>
                      </div>
                    </div>
                  </div>
                )}

              </div>
            ) : (
              <div className="p-16 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center">
                <Eye className="w-12 h-12 text-slate-300 mx-auto mb-3" />
                <h4 className="text-base font-black text-slate-800 dark:text-slate-200 uppercase">Select an Audit Entry</h4>
                <p className="text-xs text-slate-400 mt-1">Click any entry on the left to view exact before-and-after field diffs.</p>
              </div>
            )}
          </div>

        </div>
      )}

      {/* 5. TABULAR LEDGER VIEW MODE */}
      {viewMode === 'LEDGER' && (
        <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-100 dark:bg-slate-800/80 text-[10px] font-black uppercase tracking-wider text-slate-600 dark:text-slate-300 border-b border-slate-200 dark:border-slate-700">
                  <th className="py-3 px-4">Timestamp</th>
                  <th className="py-3 px-4">Action & Module</th>
                  <th className="py-3 px-4">Operator (Changed By)</th>
                  <th className="py-3 px-4">Target / Entity</th>
                  <th className="py-3 px-4">Field Modifications (Pahale ➔ Baad Me)</th>
                  <th className="py-3 px-4">Description</th>
                  <th className="py-3 px-4 text-center">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                {filteredLogs.slice(0, displayLimit).map((log) => {
                  const hasDiff = log.parsedDiff.hasDiff;
                  const changedFields = log.parsedDiff.changedFields;

                  return (
                    <tr key={log.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors">
                      <td className="py-3 px-4 whitespace-nowrap font-mono text-[11px] font-bold text-slate-500">
                        {formatDateTime(log.timestamp)}
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2">
                          <span className={`px-2 py-0.5 rounded text-[9px] font-black uppercase border ${log.meta.badgeColor}`}>
                            {log.meta.category}
                          </span>
                          <span className="font-black text-slate-900 dark:text-white uppercase truncate max-w-[200px]" title={log.action}>
                            {log.action}
                          </span>
                        </div>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span className="font-extrabold text-slate-800 dark:text-slate-200">
                          {log.userIdname || log.userId}
                        </span>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="flex flex-col gap-1 items-start">
                          <span className="font-bold text-blue-600 dark:text-blue-400">
                            {log.targetName || log.entityId || '-'}
                          </span>
                          {(() => {
                            const targetKey = log.targetName || log.userId || '';
                            const seatInfo = memberSeatMap.get(targetKey) || (userByIdOrNameMap.get(targetKey) ? memberSeatMap.get(userByIdOrNameMap.get(targetKey)!.id) : undefined);
                            if (!seatInfo?.seatNumber) return null;
                            return (
                              <button
                                type="button"
                                onClick={() => handleOpenMemberDossier(targetKey)}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border border-indigo-500/30 text-[9px] font-black hover:bg-indigo-500/25 transition-all cursor-pointer"
                                title="Click to view member profile & all receipts"
                              >
                                <span>💺 Seat {seatInfo.seatNumber}</span>
                                {seatInfo.cabinId && <span className="opacity-70">({seatInfo.cabinId})</span>}
                              </button>
                            );
                          })()}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        {hasDiff && changedFields.length > 0 ? (
                          <div className="space-y-1 max-w-[380px]">
                            {changedFields.slice(0, 3).map((cf, cIdx) => (
                              <div key={cIdx} className="flex items-center gap-1.5 text-[11px] flex-wrap">
                                <span className="font-bold text-slate-700 dark:text-slate-300">{cf.fieldLabel}:</span>
                                <span className="px-1.5 py-0.2 rounded bg-rose-50 text-rose-700 dark:bg-rose-950 dark:text-rose-300 font-mono text-[10px]">
                                  {formatValueForDisplay(cf.field, cf.oldValue)}
                                </span>
                                <ArrowRight className="w-2.5 h-2.5 text-slate-400" />
                                <span className="px-1.5 py-0.2 rounded bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300 font-mono text-[10px]">
                                  {formatValueForDisplay(cf.field, cf.newValue)}
                                </span>
                              </div>
                            ))}
                            {changedFields.length > 3 && (
                              <span className="text-[10px] font-bold text-slate-400">
                                +{changedFields.length - 3} more field(s)
                              </span>
                            )}
                          </div>
                        ) : (
                          <span className="text-[11px] text-slate-400 italic">No field diff</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-slate-600 dark:text-slate-400 text-[11px] max-w-[280px] truncate" title={log.Discriptionoflogsinfulldetails || log.details}>
                        {log.Discriptionoflogsinfulldetails || log.details}
                      </td>
                      <td className="py-3 px-4 text-center whitespace-nowrap">
                        <div className="flex items-center justify-center gap-1.5">
                          <button
                            onClick={() => {
                              setActiveLogId(log.id);
                              setViewMode('SPLIT');
                            }}
                            className="px-2.5 py-1 rounded-lg bg-blue-50 text-blue-700 dark:bg-blue-950 dark:text-blue-300 font-black text-[10px] hover:bg-blue-100 transition-colors uppercase"
                          >
                            Inspect
                          </button>
                          <button
                            type="button"
                            onClick={() => setLogToDelete(log)}
                            className="p-1 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
                            title="लॉग डिलीट करें"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <LoadNextBatchBar
            shownCount={logsBatch.shownCount}
            totalCount={logsBatch.totalCount}
            remainingCount={logsBatch.remainingCount}
            nextBatchSize={logsBatch.nextBatchSize}
            hasMore={logsBatch.hasMore}
            isSearchBypassActive={logsBatch.isSearchBypassActive}
            canCollapse={logsBatch.canCollapse}
            batchSize={logsBatch.batchSize}
            itemLabel="audit logs"
            theme={theme}
            onLoadNext={logsBatch.loadNextBatch}
            onCollapse={logsBatch.resetToInitial}
            className="mx-4 mb-4"
          />
        </div>
      )}

      {/* 6. PRINT / OFFICIAL AUDIT REPORT VIEW */}
      {viewMode === 'PRINT' && (
        <div id="system-audit-printable-sheet" className="p-8 rounded-3xl bg-white text-slate-900 border border-slate-300 shadow-md space-y-6">
          <div className="flex justify-between items-center pb-4 border-b-2 border-slate-900">
            <div>
              <h2 className="text-2xl font-black uppercase tracking-tight">Official System Audit Trail</h2>
              <p className="text-xs text-slate-600 mt-0.5">Granular Field Modifications &amp; Security Log</p>
            </div>
            <div className="text-right">
              <button
                type="button"
                onClick={() =>
                  printHtmlElementDirect('system-audit-printable-sheet', {
                    title: 'Official_System_Audit_Trail',
                    format: 'A4_LANDSCAPE',
                    inkSafe: true,
                    letterhead: {
                      libraryName: MockDb.getSettings()?.app_name || 'SUPER 100 SMART LIBRARY',
                      tagline: 'System Activity & Security Audit Register',
                      documentTitle: 'Official System Audit Trail',
                      documentSubtitle: `Showing ${Math.min(filteredLogs.length, 100)} of ${filteredLogs.length} matching records`,
                      metaRight: [`Generated: ${new Date().toLocaleString('en-IN')}`],
                      showSignature: true
                    }
                  })
                }
                className="no-print px-4 py-2 rounded-xl bg-slate-900 text-white font-black text-xs hover:bg-slate-800 uppercase cursor-pointer"
              >
                Direct Print A4
              </button>
              <p className="text-[10px] text-slate-500 mt-1">Generated on: {new Date().toLocaleString('en-IN')}</p>
            </div>
          </div>

          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b-2 border-slate-900 text-[10px] font-black uppercase">
                <th className="py-2 px-2">Timestamp</th>
                <th className="py-2 px-2">Action</th>
                <th className="py-2 px-2">Operator</th>
                <th className="py-2 px-2">Field Changes (Previous ➔ Updated)</th>
                <th className="py-2 px-2">Narrative</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filteredLogs.slice(0, 100).map((l, i) => (
                <tr key={l.id} className="py-2">
                  <td className="py-2 px-2 font-mono text-[10px] whitespace-nowrap">{formatDateTime(l.timestamp)}</td>
                  <td className="py-2 px-2 font-bold uppercase">{l.action}</td>
                  <td className="py-2 px-2 font-semibold">{l.userIdname || l.userId}</td>
                  <td className="py-2 px-2">
                    {l.parsedDiff.changedFields.map((cf, idx) => (
                      <div key={idx} className="text-[10px] leading-tight">
                        <strong>{cf.fieldLabel}:</strong> <span className="text-rose-700 line-through">{formatValueForDisplay(cf.field, cf.oldValue)}</span> ➔ <span className="text-emerald-700 font-bold">{formatValueForDisplay(cf.field, cf.newValue)}</span>
                      </div>
                    ))}
                  </td>
                  <td className="py-2 px-2 text-[10px] text-slate-600">{l.Discriptionoflogsinfulldetails || l.details}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* 7. DEDICATED FULL-SCREEN MOBILE COMPARISON BOTTOM SHEET / MODAL */}
      <MobileDiffModal
        isOpen={!!mobileModalLog}
        log={mobileModalLog}
        onClose={() => setMobileModalLog(null)}
        users={users}
        seats={seats}
        bookings={bookings}
        onCopyText={handleCopyText}
        copiedField={copiedField}
        onDeleteLog={(l) => setLogToDelete(l)}
      />

      {/* 8. ON-DEMAND MEMBER AUDIT DOSSIER & ALL RECEIPTS MODAL */}
      {selectedMemberForDossier && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-sm z-[999] flex items-center justify-center p-3 sm:p-4 animate-in fade-in zoom-in-95 duration-200">
          <div className="w-full max-w-2xl rounded-3xl bg-white dark:bg-slate-900 border-2 border-indigo-500/40 shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
            
            {/* Header */}
            <div className="p-4 sm:p-5 bg-gradient-to-r from-indigo-900 via-slate-900 to-indigo-950 text-white flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-indigo-600 text-white font-black flex items-center justify-center text-base shadow-md">
                  {selectedMemberForDossier.name.charAt(0).toUpperCase()}
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm sm:text-base font-black uppercase tracking-tight">
                      {selectedMemberForDossier.name}
                    </h3>
                    <span className="text-[9px] font-black uppercase px-2 py-0.5 rounded-full bg-white/20 text-white">
                      {selectedMemberForDossier.role}
                    </span>
                  </div>
                  <p className="text-[10px] font-mono text-indigo-200 mt-0.5">
                    ID: {selectedMemberForDossier.id} • Username: @{selectedMemberForDossier.username}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setSelectedMemberForDossier(null)}
                className="p-1.5 rounded-full bg-white/10 hover:bg-white/20 text-white transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-4 sm:p-5 overflow-y-auto space-y-4 custom-scrollbar flex-1 text-slate-800 dark:text-slate-200">
              
              {/* Quick Contact & Seat Info Bar */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {/* Contact Box */}
                <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 flex items-center justify-between">
                  <div>
                    <span className="text-[9.5px] font-black uppercase text-slate-400 block">Mobile Phone</span>
                    <span className="font-mono font-black text-xs text-slate-900 dark:text-white">
                      {selectedMemberForDossier.phone || 'No Phone Number'}
                    </span>
                  </div>
                  {selectedMemberForDossier.phone && (
                    <div className="flex items-center gap-1.5">
                      <a
                        href={`tel:${selectedMemberForDossier.phone}`}
                        className="px-2.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-[10px] uppercase flex items-center gap-1 shadow-xs"
                      >
                        <Phone className="w-3 h-3" /> Call
                      </a>
                      <a
                        href={`https://wa.me/91${String(selectedMemberForDossier.phone).replace(/\D/g, '')}`}
                        target="_blank"
                        rel="noreferrer"
                        className="px-2.5 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-white font-black text-[10px] uppercase flex items-center gap-1 shadow-xs"
                      >
                        <MessageSquare className="w-3 h-3" /> WhatsApp
                      </a>
                    </div>
                  )}
                </div>

                {/* Assigned Seat Box */}
                <div className="p-3.5 rounded-2xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-900/50 flex items-center justify-between">
                  <div>
                    <span className="text-[9.5px] font-black uppercase text-indigo-700 dark:text-indigo-400 block">Active Seat Allotment</span>
                    <span className="font-black text-sm text-indigo-900 dark:text-indigo-200">
                      {(() => {
                        const sInfo = memberSeatMap.get(selectedMemberForDossier.id) || memberSeatMap.get(selectedMemberForDossier.name.toLowerCase());
                        if (sInfo) {
                          return `💺 Seat ${sInfo.seatNumber} (${sInfo.cabinId ? `Cabin ${sInfo.cabinId}` : 'Main'})`;
                        }
                        return '🚫 No Active Seat Allocated';
                      })()}
                    </span>
                  </div>
                  <span className={`text-[9px] font-black uppercase px-2 py-0.5 rounded-full ${
                    selectedMemberForDossier.status === 'ACTIVE' ? 'bg-emerald-500/20 text-emerald-600' : 'bg-rose-500/20 text-rose-600'
                  }`}>
                    {selectedMemberForDossier.status}
                  </span>
                </div>
              </div>

              {/* ALL MEMBER RECEIPTS SECTION */}
              <div className="space-y-2.5 pt-2">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs sm:text-sm font-black uppercase tracking-wider text-slate-900 dark:text-white flex items-center gap-2">
                    <Receipt className="w-4 h-4 text-emerald-500" />
                    <span>Member Receipt Book & Payments (सदस्य की सभी रसीदें - {memberReceiptsList.length})</span>
                  </h4>
                  <span className="text-[10px] font-mono font-bold text-emerald-600 dark:text-emerald-400">
                    Total ₹{memberReceiptsList.reduce((acc, b) => acc + (Number(b.amount) || 0), 0).toLocaleString()}
                  </span>
                </div>

                {memberReceiptsList.length === 0 ? (
                  <div className="p-6 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-dashed border-slate-200 dark:border-slate-700 text-center">
                    <Receipt className="w-8 h-8 text-slate-300 mx-auto mb-2 opacity-50" />
                    <p className="text-xs font-bold text-slate-500">No booking receipts recorded for this member yet.</p>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {memberReceiptsList.map((bk, bIdx) => (
                      <div
                        key={bk.id || `rec-${bIdx}`}
                        className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:border-emerald-500/40 transition-all shadow-2xs"
                      >
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-black text-xs text-indigo-700 dark:text-cyan-300">
                              Receipt #{bk.receiptNo || `RC-${bk.id.slice(-5)}`}
                            </span>
                            <span className={`text-[8.5px] font-black uppercase px-2 py-0.5 rounded ${
                              bk.status === 'APPROVED' ? 'bg-emerald-500/20 text-emerald-600' : 'bg-rose-500/20 text-rose-600'
                            }`}>
                              {bk.status}
                            </span>
                            <span className="text-[8.5px] font-bold px-1.5 py-0.2 rounded bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300 uppercase">
                              {bk.paymentMode || 'CASH'}
                            </span>
                          </div>
                          <p className="text-[10px] text-slate-500 font-mono">
                            Plan: {bk.startDate ? bk.startDate.split('T')[0] : 'N/A'} ➔ {bk.endDate ? bk.endDate.split('T')[0] : 'N/A'} • Shift: {bk.shiftType || 'Full Day'}
                          </p>
                        </div>

                        <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                          <div className="text-left sm:text-right">
                            <span className="text-[9px] font-bold uppercase text-slate-400 block">Amount Paid</span>
                            <span className="text-base font-black text-emerald-600 dark:text-emerald-400">
                              ₹{Number(bk.amount || 0).toLocaleString()}
                            </span>
                          </div>

                          <button
                            type="button"
                            onClick={() => setActiveReceiptForModal(bk)}
                            className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-[10px] uppercase tracking-wider flex items-center gap-1 shadow-sm transition-all cursor-pointer"
                          >
                            <Eye className="w-3 h-3" /> View Receipt
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

            </div>

            {/* Footer */}
            <div className="p-3.5 bg-slate-100 dark:bg-slate-800/80 border-t border-slate-200 dark:border-slate-700 text-right">
              <button
                type="button"
                onClick={() => setSelectedMemberForDossier(null)}
                className="px-5 py-2 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-black text-xs uppercase tracking-wider"
              >
                Close Dossier
              </button>
            </div>

          </div>
        </div>
      )}

      {/* 9. RECEIPT MODAL FOR VIEWING/PRINTING INDIVIDUAL RECEIPTS */}
      {activeReceiptForModal && selectedMemberForDossier && (
        <ReceiptModal
          isOpen={true}
          onClose={() => setActiveReceiptForModal(null)}
          booking={activeReceiptForModal}
          user={selectedMemberForDossier}
          users={users}
          seats={seats}
          appSettings={appSettings || null}
          theme={theme}
          isGenerating={false}
          onDownloadJpg={() => {}}
        />
      )}

      {/* 10. SINGLE LOG DELETE CONFIRMATION MODAL */}
      {logToDelete && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-xs z-[999] flex items-center justify-center p-4 animate-in fade-in zoom-in-95 duration-150">
          <div className="w-full max-w-md bg-white dark:bg-slate-900 rounded-3xl p-6 border-2 border-rose-500/30 shadow-2xl space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-rose-100 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
                <Trash2 className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-base font-black text-slate-900 dark:text-white uppercase tracking-tight">
                  ऑडिट लॉग डिलीट करें?
                </h3>
                <p className="text-xs text-slate-500">
                  Delete Forensic Audit Record
                </p>
              </div>
            </div>

            <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-xs space-y-1.5 font-mono">
              <div className="flex justify-between">
                <span className="text-slate-400 font-sans">Action:</span>
                <span className="font-bold text-slate-800 dark:text-slate-200 uppercase">{logToDelete.action}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400 font-sans">Target:</span>
                <span className="font-bold text-blue-600 dark:text-blue-400">{logToDelete.targetName || logToDelete.entityId || 'N/A'}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400 font-sans">Operator:</span>
                <span className="font-semibold text-slate-700 dark:text-slate-300">{logToDelete.userIdname || logToDelete.userId || 'SYSTEM'}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400 font-sans">Timestamp:</span>
                <span className="text-slate-500 text-[11px]">{formatDateTime(logToDelete.timestamp)}</span>
              </div>
            </div>

            <p className="text-xs text-rose-600 dark:text-rose-400 font-bold">
              ⚠️ क्या आप वाकई इस रिकॉर्ड को डेटाबेस और ऑडिट ट्रेल से हटाना चाहते हैं?
            </p>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setLogToDelete(null)}
                disabled={isDeleting}
                className="px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-black text-xs transition-colors"
              >
                रद्द करें (Cancel)
              </button>
              <button
                type="button"
                onClick={() => handleDeleteSingleLog(logToDelete.id)}
                disabled={isDeleting}
                className="px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-black text-xs transition-colors flex items-center gap-2 shadow-sm disabled:opacity-50 cursor-pointer"
              >
                {isDeleting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
                <span>हाँ, डिलीट करें</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 11. DELETE ALL LOGS CONFIRMATION MODAL */}
      {showDeleteAllConfirm && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-xs z-[999] flex items-center justify-center p-4 animate-in fade-in zoom-in-95 duration-150">
          <div className="w-full max-w-md bg-white dark:bg-slate-900 rounded-3xl p-6 border-2 border-rose-500/40 shadow-2xl space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-rose-100 dark:bg-rose-950 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-7 h-7" />
              </div>
              <div>
                <h3 className="text-base font-black text-slate-900 dark:text-white uppercase tracking-tight">
                  सभी ऑडिट लॉग्स डिलीट करें?
                </h3>
                <p className="text-xs text-rose-500 font-bold">
                  Delete All Audit Logs ({logs.length} Records)
                </p>
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 text-xs text-rose-800 dark:text-rose-300 space-y-2">
              <p className="font-black text-sm">
                चेतावनी: यह क्रिया पूर्ववत नहीं की जा सकती!
              </p>
              <p className="text-xs leading-relaxed">
                सभी {logs.length} ऑडिट रिकॉर्ड्स, संशोधन इतिहास (Before/After Diffs), और प्रशासनिक लॉग्स को पूरी तरह खाली कर दिया जाएगा।
              </p>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setShowDeleteAllConfirm(false)}
                disabled={isDeleting}
                className="px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-black text-xs transition-colors"
              >
                रद्द करें (Cancel)
              </button>
              <button
                type="button"
                onClick={handleDeleteAllLogs}
                disabled={isDeleting}
                className="px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-black text-xs transition-colors flex items-center gap-2 shadow-sm disabled:opacity-50 cursor-pointer"
              >
                {isDeleting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
                <span>हाँ, सभी लॉग्स खाली करें</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 12. ACTION FEEDBACK TOAST */}
      {actionFeedback && (
        <div className="fixed bottom-6 right-6 z-[1000] animate-in slide-in-from-bottom-4 fade-in duration-200">
          <div className={`flex items-center gap-2.5 px-4 py-3 rounded-2xl shadow-xl text-xs font-black border ${
            actionFeedback.type === 'success'
              ? 'bg-emerald-600 text-white border-emerald-500 shadow-emerald-500/20'
              : 'bg-rose-600 text-white border-rose-500 shadow-rose-500/20'
          }`}>
            {actionFeedback.type === 'success' ? (
              <CheckCircle className="w-4 h-4 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 shrink-0" />
            )}
            <span>{actionFeedback.message}</span>
          </div>
        </div>
      )}

    </div>
  );
};

export default SystemAuditLog;
