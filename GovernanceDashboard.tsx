import React, { useState, useMemo, useRef, useEffect } from 'react';
import { 
  Shield, Lock, Unlock, Search, Users, Activity, 
  ShieldAlert, RefreshCw, Loader2, Info, UserCheck, UserX,
  Filter, ArrowRight, Smartphone, Eye, EyeOff, ShieldCheck,
  Scan, Camera, X, Zap, Crown, Award, UserCog, CheckCircle,
  Phone, User as UserIcon, Image as ImageIcon, ChevronDown
} from 'lucide-react';
import { User, Role, Booking } from './types';
import { Card, Button, Badge, AppTheme, AlertDialog, DialogType } from './UI';
import { MockDb } from './services/mockDb';
import { findMemberByIdOrPhone, getHtml5QrcodeClass, startHtml5Camera } from './src/utils/scannerHelper';
import { convertGoogleDriveUrlToDirect } from './src/utils/studentPhotoHelper';
import { openStudentPhotoLightbox } from './src/components/StudentPhotoLightboxModal';

interface GovernanceDashboardProps {
  theme: AppTheme;
  users: User[];
  bookings: Booking[];
  onRefresh: () => Promise<void>;
  currentUser: User;
}

const GovernanceDashboard: React.FC<GovernanceDashboardProps> = ({ 
  theme, 
  users, 
  bookings, 
  onRefresh, 
  currentUser 
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [filterMode, setFilterMode] = useState<'ALL' | 'LOCKED' | 'UNLOCKED'>('ALL');
  const [photoFilterMode, setPhotoFilterMode] = useState<'ALL' | 'PHOTO_LOCKED' | 'PHOTO_UNLOCKED'>('ALL');
  const [typeFilter, setTypeFilter] = useState<'ALL' | 'PERMANENT' | 'TEMPORARY'>('ALL');
  const [visibleCount, setVisibleCount] = useState<number>(10);
  const [isProcessing, setIsProcessing] = useState<string | null>(null);
  const [isProcessingPhoto, setIsProcessingPhoto] = useState<string | null>(null);
  const [isBulkActionActive, setIsBulkActionActive] = useState(false);
  const [bulkProgress, setBulkProgress] = useState(0);
  const [isSyncing, setIsSyncing] = useState(false);

  const isLuxury = theme === 'LUXURY';
  const isRoyal = theme === 'ROYAL';
  const isDark = theme === 'DARK';
  const isLight = theme === 'LIGHT' || theme === 'STANDARD';

  // High-Contrast Master Theme Color Mapping (Crystal clear Black text in Light Mode, White in Dark/Royal/Luxury)
  const colors = {
    heading: isRoyal ? 'text-[#D4AF37]' : isLuxury ? 'text-amber-400' : isDark ? 'text-white' : 'text-slate-900',
    subheading: isRoyal ? 'text-[#FFF9E6]' : isLuxury ? 'text-amber-100' : isDark ? 'text-slate-100' : 'text-slate-900',
    label: isRoyal ? 'text-[#E5D7B3]' : isLuxury ? 'text-amber-200/90' : isDark ? 'text-slate-300' : 'text-slate-700',
    description: isRoyal ? 'text-[#D4AF37]/80' : isLuxury ? 'text-amber-300/80' : isDark ? 'text-slate-400' : 'text-slate-600',
    cardBorder: isRoyal ? 'border-[#D4AF37]/30' : isLuxury ? 'border-amber-500/30' : isDark ? 'border-slate-800' : 'border-slate-200',
    cardBg: isRoyal ? 'bg-[#001033]' : isLuxury ? 'bg-[#15151c]' : isDark ? 'bg-slate-900' : 'bg-white',
    badge: isRoyal ? 'bg-[#D4AF37]/20 text-[#D4AF37] border border-[#D4AF37]/40' :
           isLuxury ? 'bg-amber-500/20 text-amber-400 border border-amber-500/40' :
           isDark ? 'bg-cyan-500/20 text-cyan-400 border border-cyan-500/40' :
           'bg-indigo-50 text-indigo-700 border border-indigo-200',
    inputBg: isRoyal 
      ? 'bg-[#001438] border-2 border-[#D4AF37]/40 text-[#FFF9E6] placeholder:text-[#D4AF37]/40 focus:border-[#D4AF37] focus:ring-2 focus:ring-[#D4AF37]/20' 
      : isLuxury 
      ? 'bg-[#15151c] border-2 border-amber-500/40 text-amber-50 placeholder:text-amber-400/40 focus:border-amber-400 focus:ring-2 focus:ring-amber-500/20' 
      : isDark 
      ? 'bg-slate-900 border-2 border-slate-700 text-white placeholder:text-slate-500 focus:border-cyan-400 focus:ring-2 focus:ring-cyan-400/20' 
      : 'bg-white border-2 border-slate-300 text-slate-900 placeholder:text-slate-400 focus:border-indigo-600 focus:ring-2 focus:ring-indigo-100',
    actionBtn: isRoyal
      ? 'bg-[#D4AF37]/15 hover:bg-[#D4AF37]/25 text-[#D4AF37] border border-[#D4AF37]/35'
      : isLuxury
      ? 'bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/35'
      : isDark
      ? 'bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700'
      : 'bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-300'
  };

  const labelClass = `text-[11px] font-black uppercase tracking-wider mb-1.5 block ${colors.label}`;

  const [isScannerOpen, setIsScannerOpen] = useState(false);
  const [isCameraLoading, setIsCameraLoading] = useState(false);
  const scannerRef = useRef<any>(null);
  const scannerContainerId = "governance-id-scanner";

  const [dialogConfig, setDialogConfig] = useState<{ 
      isOpen: boolean, type: DialogType, title: string, message: string, onConfirm?: () => void 
  }>({ isOpen: false, type: 'INFO', title: '', message: '' });

  const handleRefresh = async () => {
    setIsSyncing(true);
    try {
      await onRefresh();
    } finally {
      setIsSyncing(false);
    }
  };

  const filteredMembers = useMemo(() => {
    const s = searchTerm.toLowerCase().trim();

    return users
        .filter(u => u.role === Role.USER && u.status === 'ACTIVE')
        .map(u => {
            const userBookings = bookings.filter(b => b.userId === u.id && b.status === 'APPROVED');
            const latest = [...userBookings].sort((a, b) => new Date(b.endDate).getTime() - new Date(a.endDate).getTime())[0];
            const mType = latest?.memberstypetp || 'PERMANENT';
            return { ...u, mType };
        })
        .filter(u => {
            const matchesSearch = String(u.name || '').toLowerCase().includes(s) || 
                                String(u.phone || '').includes(s) ||
                                String(u.username || '').toLowerCase().includes(s);
            
            const isPhotoLocked = u.photoEditLocked !== false; // Default locked
            const matchesStatus = filterMode === 'ALL' || 
                                (filterMode === 'LOCKED' && u.qrseatlock === true) || 
                                (filterMode === 'UNLOCKED' && !u.qrseatlock);
            
            const matchesPhoto = photoFilterMode === 'ALL' ||
                                (photoFilterMode === 'PHOTO_LOCKED' && isPhotoLocked) ||
                                (photoFilterMode === 'PHOTO_UNLOCKED' && !isPhotoLocked);

            const matchesType = typeFilter === 'ALL' || u.mType === typeFilter;

            return matchesSearch && matchesStatus && matchesPhoto && matchesType;
        })
        .sort((a, b) => a.name.localeCompare(b.name));
  }, [users, searchTerm, filterMode, photoFilterMode, typeFilter, bookings]);

  // Reset pagination limit when search or filters change to keep DOM fast
  useEffect(() => {
    setVisibleCount(10);
  }, [searchTerm, filterMode, photoFilterMode, typeFilter]);

  const displayedMembers = useMemo(() => {
    return filteredMembers.slice(0, visibleCount);
  }, [filteredMembers, visibleCount]);

  const stats = useMemo(() => {
    const members = users.filter(u => u.role === Role.USER && u.status === 'ACTIVE');
    const locked = members.filter(u => u.qrseatlock === true).length;
    const photoLocked = members.filter(u => u.photoEditLocked !== false).length;
    return { 
      total: members.length, 
      locked, 
      unlocked: members.length - locked,
      photoLocked,
      photoUnlocked: members.length - photoLocked
    };
  }, [users]);

  useEffect(() => {
    return () => {
      if (scannerRef.current) {
        scannerRef.current.stop().catch(() => {});
      }
    };
  }, []);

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
          const found = findMemberByIdOrPhone(decodedText, users, bookings);
          if (found) {
            setSearchTerm(found.phone || found.name);
            await stopScanner();
          } else {
            await stopScanner();
            alert(`Member ("${decodedText}") registry me nahi mile.`);
          }
        });
        setIsCameraLoading(false);
      } catch (err) {
        console.error("GovernanceDashboard scanner error:", err);
        await stopScanner();
      }
    }, 300);
  };

  const handleToggleLock = async (user: User) => {
    setIsProcessing(user.id);
    try {
        const nextState = !user.qrseatlock;
        await MockDb.updateUser(user.id, { qrseatlock: nextState });
        await MockDb.createLog(
            nextState ? 'DASHBOARD_LOCKED' : 'DASHBOARD_UNLOCKED',
            `Governance: Individual dashboard lock ${nextState ? 'ENGAGED' : 'RELEASED'} for member ${user.name}.`,
            currentUser.id
        );
        await onRefresh();
    } catch (e) {
        alert("Governance Sync Failure.");
    } finally {
        setIsProcessing(null);
    }
  };

  const handleTogglePhotoLock = async (user: User) => {
    setIsProcessingPhoto(user.id);
    try {
        const currentLock = user.photoEditLocked !== false;
        const nextState = !currentLock;
        await MockDb.updateUser(user.id, { photoEditLocked: nextState });
        await MockDb.createLog(
            nextState ? 'PHOTO_EDIT_LOCKED' : 'PHOTO_EDIT_UNLOCKED',
            `Governance Matrix: Member photo edit permission ${nextState ? 'LOCKED' : 'UNLOCKED'} for ${user.name}.`,
            currentUser.id,
            { hindiDesc: `अनुमति मैट्रिक्स: ${user.name} के लिए फोटो अपडेट व डिलीट की अनुमति ${nextState ? 'लॉक (बंद)' : 'अनलॉक (चालू)'} की गई।` }
        );
        await onRefresh();
    } catch (e) {
        alert("Photo Permission Sync Failure.");
    } finally {
        setIsProcessingPhoto(null);
    }
  };

  const handleBulkCommand = (action: 'LOCK' | 'UNLOCK') => {
      const targetCount = filteredMembers.length;
      if (targetCount === 0) return;

      setDialogConfig({
          isOpen: true,
          type: 'CONFIRM',
          title: `Execute Global ${action}?`,
          message: `This will ${action.toLowerCase()} workspace linkage protocols for all ${targetCount} identities currently filtered. Action is recorded in audit logs.`,
          onConfirm: async () => {
              setIsBulkActionActive(true);
              setBulkProgress(0);
              const lockValue = action === 'LOCK';
              
              try {
                  for (let i = 0; i < filteredMembers.length; i++) {
                      const u = filteredMembers[i];
                      if (u.qrseatlock !== lockValue) {
                          await MockDb.updateUser(u.id, { qrseatlock: lockValue });
                      }
                      setBulkProgress(Math.round(((i + 1) / filteredMembers.length) * 100));
                  }
                  
                  await MockDb.createLog(
                      'BULK_GOVERNANCE',
                      `Authority ${currentUser.name} executed BULK ${action} on ${targetCount} nodes.`,
                      currentUser.id
                  );
                  
                  await onRefresh();
                  setDialogConfig({ isOpen: true, type: 'SUCCESS', title: 'Global Sync Complete', message: `Matrix permissions updated for ${targetCount} identity nodes.` });
              } catch (e) {
                  alert("Bulk sync interrupted.");
              } finally {
                  setIsBulkActionActive(false);
                  setBulkProgress(0);
              }
          }
      });
  };

  const handleBulkPhotoCommand = (action: 'LOCK' | 'UNLOCK') => {
      const targetCount = filteredMembers.length;
      if (targetCount === 0) return;

      setDialogConfig({
          isOpen: true,
          type: 'CONFIRM',
          title: `Execute Bulk Photo ${action}?`,
          message: `This will ${action === 'LOCK' ? 'LOCK' : 'UNLOCK'} photo editing and deleting permissions for all ${targetCount} filtered members. Action is recorded in audit logs.`,
          onConfirm: async () => {
              setIsBulkActionActive(true);
              setBulkProgress(0);
              const lockValue = action === 'LOCK';
              
              try {
                  for (let i = 0; i < filteredMembers.length; i++) {
                      const u = filteredMembers[i];
                      const currentLock = u.photoEditLocked !== false;
                      if (currentLock !== lockValue) {
                          await MockDb.updateUser(u.id, { photoEditLocked: lockValue });
                      }
                      setBulkProgress(Math.round(((i + 1) / filteredMembers.length) * 100));
                  }
                  
                  await MockDb.createLog(
                      'BULK_GOVERNANCE',
                      `Authority ${currentUser.name} executed BULK PHOTO ${action} on ${targetCount} nodes.`,
                      currentUser.id,
                      { hindiDesc: `संचालक ${currentUser.name} द्वारा ${targetCount} सदस्यों के लिए फोटो अपडेट ${action === 'LOCK' ? 'सामूहिक लॉक' : 'सामूहिक अनलॉक'} किया गया।` }
                  );
                  
                  await onRefresh();
                  setDialogConfig({ isOpen: true, type: 'SUCCESS', title: 'Global Sync Complete', message: `Photo edit permissions updated for ${targetCount} identity nodes.` });
              } catch (e) {
                  alert("Bulk photo sync interrupted.");
              } finally {
                  setIsBulkActionActive(false);
                  setBulkProgress(0);
              }
          }
      });
  };

  return (
    <div className="w-full max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-4 sm:py-6 space-y-6 sm:space-y-8 animate-in fade-in duration-300 pb-24">
      <AlertDialog config={dialogConfig} onClose={() => setDialogConfig({...dialogConfig, isOpen: false})} theme={theme} />

      {/* BULK PROGRESS OVERLAY */}
      {isBulkActionActive && (
          <div className="fixed inset-0 z-[1000] bg-black/85 backdrop-blur-md flex items-center justify-center p-4 animate-in fade-in">
              <div className="w-full max-w-md space-y-6 text-center bg-slate-900 p-6 sm:p-8 rounded-3xl border border-slate-700 shadow-2xl">
                  <div className="relative inline-block">
                    <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-3xl bg-indigo-600/20 border-2 border-indigo-500/40 flex items-center justify-center shadow-2xl relative overflow-hidden mx-auto">
                        <Zap className="w-8 h-8 sm:w-10 sm:h-10 text-indigo-400 animate-pulse" />
                    </div>
                  </div>
                  <div className="space-y-3">
                      <h3 className="text-lg sm:text-xl font-black text-white uppercase tracking-tight">Syncing Security Registry</h3>
                      <div className="h-3 w-full bg-slate-800 rounded-full overflow-hidden p-0.5 border border-slate-700">
                          <div className="h-full bg-indigo-500 rounded-full transition-all duration-300" style={{ width: `${bulkProgress}%` }}></div>
                      </div>
                      <p className="text-xs font-black text-indigo-400 uppercase tracking-widest">{bulkProgress}% COMPLETE</p>
                  </div>
              </div>
          </div>
      )}

      {/* PERMISSIONS MATRIX HEADER BAR */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div className="flex items-center gap-3.5">
          <div className={`p-3 sm:p-3.5 rounded-2xl shadow-md ${
            isRoyal ? 'bg-[#D4AF37]/20 text-[#D4AF37] border border-[#D4AF37]/40' :
            isLuxury ? 'bg-amber-500/20 text-amber-400 border border-amber-500/40' :
            isDark ? 'bg-cyan-500/20 text-cyan-400 border border-cyan-500/40' :
            'bg-indigo-600 text-white'
          }`}>
            <ShieldAlert className="w-6 h-6 sm:w-7 sm:h-7" />
          </div>
          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <h3 className={`text-xl sm:text-2xl md:text-3xl font-black uppercase tracking-tight leading-none ${colors.heading}`}>
                Permissions Matrix (अनुमति मैट्रिक्स)
              </h3>
              <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider ${colors.badge}`}>
                Security Grid
              </span>
            </div>
            <p className={`text-xs sm:text-sm font-semibold uppercase tracking-wider mt-1.5 flex items-center gap-1.5 ${colors.description}`}>
              <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              <span>Member Dashboard Access & Self-Scan Clearance Matrix</span>
            </p>
          </div>
        </div>

        {/* Header Actions */}
        <div className="flex items-center gap-2.5 w-full sm:w-auto">
          <button
            type="button"
            onClick={startScanner}
            className={`flex-1 sm:flex-initial px-4 py-2.5 rounded-xl font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 transition-all cursor-pointer border ${colors.actionBtn}`}
          >
            <Scan className="w-4 h-4 text-indigo-500 dark:text-cyan-400" />
            <span>Scan QR</span>
          </button>

          <button
            type="button"
            onClick={handleRefresh}
            disabled={isSyncing}
            className={`flex-1 sm:flex-initial px-4 py-2.5 rounded-xl font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 transition-all cursor-pointer shadow-sm ${
              isRoyal ? 'bg-[#D4AF37] text-[#001033] hover:bg-[#e6bf47]' :
              isLuxury ? 'bg-amber-500 text-black hover:bg-amber-400' :
              isDark ? 'bg-slate-800 text-white hover:bg-slate-700 border border-slate-700' :
              'bg-slate-900 text-white hover:bg-slate-800'
            }`}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
            <span>Sync Matrix</span>
          </button>
        </div>
      </div>

      {/* STATUS HUD */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4">
        <Card theme={theme} className={`flex flex-col justify-between gap-3 border-l-4 border-l-indigo-600 shadow-sm p-4 rounded-2xl border ${colors.cardBorder} ${colors.cardBg}`}>
            <div className="flex justify-between items-center">
                <span className={`text-[10px] sm:text-xs font-black uppercase tracking-wider ${colors.label}`}>
                  Global Verified
                </span>
                <div className="p-2 rounded-xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400">
                  <Users className="w-4 h-4" />
                </div>
            </div>
            <div>
                <h3 className={`text-2xl sm:text-3xl font-black font-mono ${colors.heading}`}>{stats.total}</h3>
                <p className={`text-[10px] font-bold uppercase mt-0.5 ${colors.description}`}>Total Members</p>
            </div>
        </Card>

        <Card theme={theme} className={`flex flex-col justify-between gap-3 border-l-4 border-l-rose-500 shadow-sm p-4 rounded-2xl border ${colors.cardBorder} ${colors.cardBg}`}>
            <div className="flex justify-between items-center">
                <span className={`text-[10px] sm:text-xs font-black uppercase tracking-wider text-rose-600 dark:text-rose-400`}>
                  Dashboard Locked
                </span>
                <div className="p-2 rounded-xl bg-rose-500/10 text-rose-600 dark:text-rose-400">
                  <Lock className="w-4 h-4" />
                </div>
            </div>
            <div>
                <h3 className="text-2xl sm:text-3xl font-black font-mono text-rose-600 dark:text-rose-400">{stats.locked}</h3>
                <p className={`text-[10px] font-bold uppercase mt-0.5 ${colors.description}`}>Access Restricted</p>
            </div>
        </Card>

        <Card theme={theme} className={`flex flex-col justify-between gap-3 border-l-4 border-l-amber-500 shadow-sm p-4 rounded-2xl border ${colors.cardBorder} ${colors.cardBg}`}>
            <div className="flex justify-between items-center">
                <span className={`text-[10px] sm:text-xs font-black uppercase tracking-wider text-amber-600 dark:text-amber-400`}>
                  Photo Locked (Default)
                </span>
                <div className="p-2 rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400">
                  <Lock className="w-4 h-4" />
                </div>
            </div>
            <div>
                <h3 className="text-2xl sm:text-3xl font-black font-mono text-amber-600 dark:text-amber-400">{stats.photoLocked}</h3>
                <p className={`text-[10px] font-bold uppercase mt-0.5 ${colors.description}`}>Photo Edit Protected</p>
            </div>
        </Card>

        <Card theme={theme} className={`flex flex-col justify-between gap-3 border-l-4 border-l-emerald-500 shadow-sm p-4 rounded-2xl border ${colors.cardBorder} ${colors.cardBg}`}>
            <div className="flex justify-between items-center">
                <span className={`text-[10px] sm:text-xs font-black uppercase tracking-wider text-emerald-600 dark:text-emerald-400`}>
                  Photo Unlocked
                </span>
                <div className="p-2 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                  <Camera className="w-4 h-4" />
                </div>
            </div>
            <div>
                <h3 className="text-2xl sm:text-3xl font-black font-mono text-emerald-600 dark:text-emerald-400">{stats.photoUnlocked}</h3>
                <p className={`text-[10px] font-bold uppercase mt-0.5 ${colors.description}`}>Can Update Image</p>
            </div>
        </Card>
      </div>

      {/* COMMAND CONTROL PANEL */}
      <Card theme={theme} className={`p-4 sm:p-6 md:p-8 rounded-2xl sm:rounded-3xl shadow-md border-t-4 border-t-indigo-600 border ${colors.cardBorder} ${colors.cardBg} relative overflow-hidden`}>
          <div className="flex flex-col xl:flex-row justify-between items-stretch xl:items-center gap-6">
              <div className="w-full xl:flex-1 space-y-4">
                  <div className="flex items-center gap-3">
                      <div className="p-3 bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400 rounded-2xl border border-indigo-200/60 dark:border-indigo-800/60">
                        <ShieldAlert className="w-6 h-6" />
                      </div>
                      <div>
                          <h4 className={`text-lg sm:text-xl font-black uppercase tracking-tight ${colors.heading}`}>
                            Security Protocol & Clearance Matrix
                          </h4>
                          <p className={`text-xs font-semibold uppercase mt-0.5 ${colors.description}`}>
                            Manage Member Dashboard Access & Photo Edit/Delete Clearance Locks
                          </p>
                      </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 pt-2">
                      <div>
                          <label className={labelClass}>Search Member / Node</label>
                          <div className="relative">
                              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                              <input 
                                  type="text" 
                                  placeholder="Name, Phone, ID..." 
                                  className={`w-full pl-10 pr-3.5 py-2.5 rounded-xl text-xs font-bold outline-none transition-all ${colors.inputBg}`}
                                  value={searchTerm}
                                  onChange={e => setSearchTerm(e.target.value)}
                              />
                          </div>
                      </div>
                      <div>
                          <label className={labelClass}>Dashboard Clearance</label>
                          <select 
                            className={`w-full px-3.5 py-2.5 rounded-xl text-xs font-bold outline-none transition-all ${colors.inputBg}`} 
                            value={filterMode} 
                            onChange={e => setFilterMode(e.target.value as any)}
                          >
                              <option value="ALL" className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white">All Status ({stats.total})</option>
                              <option value="LOCKED" className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white">Restricted ({stats.locked})</option>
                              <option value="UNLOCKED" className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white">Active Access ({stats.unlocked})</option>
                          </select>
                      </div>
                      <div>
                          <label className={labelClass}>Photo Edit Clearance</label>
                          <select 
                            className={`w-full px-3.5 py-2.5 rounded-xl text-xs font-bold outline-none transition-all ${colors.inputBg}`} 
                            value={photoFilterMode} 
                            onChange={e => setPhotoFilterMode(e.target.value as any)}
                          >
                              <option value="ALL" className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white">All Photos ({stats.total})</option>
                              <option value="PHOTO_LOCKED" className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white">Photo Locked ({stats.photoLocked})</option>
                              <option value="PHOTO_UNLOCKED" className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white">Photo Unlocked ({stats.photoUnlocked})</option>
                          </select>
                      </div>
                      <div>
                          <label className={labelClass}>Membership Type</label>
                          <select 
                            className={`w-full px-3.5 py-2.5 rounded-xl text-xs font-bold outline-none transition-all ${colors.inputBg}`} 
                            value={typeFilter} 
                            onChange={e => setTypeFilter(e.target.value as any)}
                          >
                              <option value="ALL" className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white">All Types</option>
                              <option value="PERMANENT" className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white">Permanent Only</option>
                              <option value="TEMPORARY" className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white">Temporary Only</option>
                          </select>
                      </div>
                  </div>
              </div>

              {/* Bulk Command Box */}
              <div className="w-full xl:w-80 p-4 sm:p-5 rounded-2xl bg-slate-900 text-white flex flex-col gap-3.5 shadow-md border border-slate-800 shrink-0">
                  <div className="flex items-center justify-between">
                      <p className="text-[10px] font-black uppercase tracking-wider text-indigo-400">
                        Bulk Matrix Commands
                      </p>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-white/10 text-white font-mono">
                        {filteredMembers.length} Selected
                      </span>
                  </div>
                  
                  {/* Dashboard Access Locks */}
                  <div className="space-y-1.5">
                    <span className="text-[9.5px] font-black uppercase tracking-wider text-slate-400 flex items-center gap-1">
                      <Activity className="w-3 h-3 text-indigo-400" />
                      <span>Workspace Access</span>
                    </span>
                    <div className="grid grid-cols-2 gap-2">
                        <button 
                          type="button"
                          onClick={() => handleBulkCommand('LOCK')}
                          disabled={filteredMembers.length === 0}
                          className="py-2 px-2.5 rounded-xl bg-rose-600 text-white font-black text-[11px] uppercase tracking-wider flex items-center justify-center gap-1 hover:bg-rose-500 transition-all cursor-pointer disabled:opacity-40"
                          title="Lock dashboard for all filtered members"
                        >
                            <Lock className="w-3 h-3" /> Lock Access
                        </button>
                        <button 
                          type="button"
                          onClick={() => handleBulkCommand('UNLOCK')}
                          disabled={filteredMembers.length === 0}
                          className="py-2 px-2.5 rounded-xl bg-emerald-600 text-white font-black text-[11px] uppercase tracking-wider flex items-center justify-center gap-1 hover:bg-emerald-500 transition-all cursor-pointer disabled:opacity-40"
                          title="Open dashboard for all filtered members"
                        >
                            <Unlock className="w-3 h-3" /> Open Access
                        </button>
                    </div>
                  </div>

                  {/* Photo Edit Locks */}
                  <div className="space-y-1.5 pt-1 border-t border-slate-800">
                    <span className="text-[9.5px] font-black uppercase tracking-wider text-slate-400 flex items-center gap-1">
                      <Camera className="w-3 h-3 text-teal-400" />
                      <span>Member Photo Permission</span>
                    </span>
                    <div className="grid grid-cols-2 gap-2">
                        <button 
                          type="button"
                          onClick={() => handleBulkPhotoCommand('LOCK')}
                          disabled={filteredMembers.length === 0}
                          className="py-2 px-2.5 rounded-xl bg-amber-600 text-white font-black text-[11px] uppercase tracking-wider flex items-center justify-center gap-1 hover:bg-amber-500 transition-all cursor-pointer disabled:opacity-40"
                          title="Lock photo editing for all filtered members"
                        >
                            <Lock className="w-3 h-3" /> Lock Photos
                        </button>
                        <button 
                          type="button"
                          onClick={() => handleBulkPhotoCommand('UNLOCK')}
                          disabled={filteredMembers.length === 0}
                          className="py-2 px-2.5 rounded-xl bg-teal-600 text-white font-black text-[11px] uppercase tracking-wider flex items-center justify-center gap-1 hover:bg-teal-500 transition-all cursor-pointer disabled:opacity-40"
                          title="Allow photo editing for all filtered members"
                        >
                            <Camera className="w-3 h-3" /> Allow Photos
                        </button>
                    </div>
                  </div>
              </div>
          </div>
      </Card>

      {/* MEMBER GRID */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6">
        {displayedMembers.map(u => {
          const isPhotoLocked = u.photoEditLocked !== false; // Default locked
          const isAccessLocked = u.qrseatlock === true;

          return (
            <Card 
              key={u.id} 
              theme={theme} 
              className={`p-4 sm:p-5 border-2 transition-all rounded-2xl flex flex-col justify-between gap-4 shadow-sm hover:shadow-md ${
                isAccessLocked 
                  ? 'border-rose-500/40 bg-rose-500/5' 
                  : isPhotoLocked
                  ? 'border-amber-500/30'
                  : `${colors.cardBorder} ${colors.cardBg}`
              }`}
            >
                <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                        <div 
                          onClick={() => {
                            if (u.photoUrl) {
                              openStudentPhotoLightbox({
                                photoUrl: u.photoUrl,
                                studentName: u.name,
                                studentPhone: u.phone,
                                user: u
                              });
                            }
                          }}
                          className={`w-13 h-13 rounded-2xl overflow-hidden flex items-center justify-center font-black text-xl text-white shadow-md shrink-0 border-2 ${
                            u.photoUrl ? 'cursor-pointer border-brand-500/40 hover:scale-105 active:scale-95 transition-transform' : 'border-black/10 dark:border-white/10'
                          } ${
                            isAccessLocked ? 'bg-rose-600' : 'bg-indigo-600'
                          }`}
                          title={u.photoUrl ? "Click to view photo (फोटो देखें)" : u.name}
                        >
                            {u.photoUrl ? (
                              <img 
                                src={convertGoogleDriveUrlToDirect(u.photoUrl)} 
                                alt={u.name} 
                                referrerPolicy="no-referrer" 
                                className="w-full h-full object-cover" 
                              />
                            ) : (
                              u.name.charAt(0).toUpperCase()
                            )}
                        </div>
                        <div>
                            <div className="flex items-center gap-1.5 flex-wrap">
                                <h4 className={`font-black text-sm sm:text-base uppercase tracking-tight leading-tight ${colors.subheading}`}>
                                  {u.name}
                                </h4>
                                {u.mType === 'TEMPORARY' && <Zap className="w-3.5 h-3.5 text-amber-500" />}
                            </div>
                            <div className="flex items-center gap-2 mt-1 flex-wrap">
                                <p className={`text-[11px] font-bold font-mono ${colors.label}`}>
                                  {u.phone}
                                </p>
                                <span className={`text-[9px] font-black uppercase px-2 py-0.5 rounded ${
                                  u.mType === 'TEMPORARY' 
                                    ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30' 
                                    : 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border border-indigo-500/30'
                                }`}>
                                  {u.mType}
                                </span>
                            </div>
                        </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <div className={`p-1.5 rounded-xl text-white ${isAccessLocked ? 'bg-rose-600' : 'bg-emerald-600'}`} title={isAccessLocked ? 'Dashboard Restricted' : 'Dashboard Open'}>
                        {isAccessLocked ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
                      </div>
                      <div className={`p-1.5 rounded-xl text-white ${isPhotoLocked ? 'bg-amber-600' : 'bg-teal-600'}`} title={isPhotoLocked ? 'Photo Update Locked' : 'Photo Update Allowed'}>
                        {isPhotoLocked ? <Lock className="w-3.5 h-3.5" /> : <Camera className="w-3.5 h-3.5" />}
                      </div>
                    </div>
                </div>

                <div className="space-y-2.5">
                    {/* Protocol 1: Workspace Access Protocol */}
                    <div className={`p-2.5 rounded-xl flex items-center justify-between border transition-all ${
                      isAccessLocked 
                        ? 'bg-rose-500/10 border-rose-500/30' 
                        : isRoyal 
                        ? 'bg-[#001438]/60 border-[#D4AF37]/20'
                        : isLuxury
                        ? 'bg-[#1a1a24]/60 border-amber-500/20'
                        : isDark
                        ? 'bg-slate-800/50 border-slate-700/60'
                        : 'bg-slate-50 border-slate-200'
                    }`}>
                        <div className="flex items-center gap-2">
                            <Activity className={`w-4 h-4 ${isAccessLocked ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400'}`} />
                            <div>
                                <p className={`text-[8.5px] font-black uppercase tracking-wider ${colors.label}`}>
                                  Dashboard Protocol
                                </p>
                                <p className={`text-[11px] font-black uppercase font-mono leading-tight ${
                                  isAccessLocked ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400'
                                }`}>
                                    {isAccessLocked ? 'ACCESS RESTRICTED' : 'ACTIVE ACCESS'}
                                </p>
                            </div>
                        </div>

                        <button 
                            type="button"
                            onClick={() => handleToggleLock(u)}
                            disabled={isProcessing === u.id}
                            className={`w-12 h-6.5 rounded-full relative transition-all shadow-inner cursor-pointer shrink-0 disabled:opacity-40 ${
                              isAccessLocked ? 'bg-rose-600' : 'bg-emerald-600'
                            }`}
                            title={isAccessLocked ? 'Click to Unlock Member Dashboard' : 'Click to Lock Member Dashboard'}
                        >
                            {isProcessing === u.id ? (
                                <div className="absolute inset-0 flex items-center justify-center">
                                  <Loader2 className="w-3 h-3 animate-spin text-white" />
                                </div>
                            ) : (
                                <div className={`absolute top-0.5 w-5.5 h-5.5 bg-white rounded-full transition-all shadow-md flex items-center justify-center ${
                                  isAccessLocked ? 'right-0.5' : 'left-0.5'
                                }`}>
                                  {isAccessLocked ? (
                                    <Lock className="w-2.5 h-2.5 text-rose-600" />
                                  ) : (
                                    <Unlock className="w-2.5 h-2.5 text-emerald-600" />
                                  )}
                                </div>
                            )}
                        </button>
                    </div>

                    {/* Protocol 2: Photo Edit Protocol */}
                    <div className={`p-2.5 rounded-xl flex items-center justify-between border transition-all ${
                      isPhotoLocked 
                        ? 'bg-amber-500/10 border-amber-500/30' 
                        : isRoyal 
                        ? 'bg-[#001438]/60 border-teal-500/30'
                        : isLuxury
                        ? 'bg-[#1a1a24]/60 border-teal-500/30'
                        : isDark
                        ? 'bg-slate-800/50 border-teal-700/60'
                        : 'bg-teal-50/50 border-teal-200'
                    }`}>
                        <div className="flex items-center gap-2">
                            <Camera className={`w-4 h-4 ${isPhotoLocked ? 'text-amber-600 dark:text-amber-400' : 'text-teal-600 dark:text-teal-400'}`} />
                            <div>
                                <p className={`text-[8.5px] font-black uppercase tracking-wider ${colors.label}`}>
                                  Photo Edit Protocol
                                </p>
                                <p className={`text-[11px] font-black uppercase font-mono leading-tight ${
                                  isPhotoLocked ? 'text-amber-600 dark:text-amber-400' : 'text-teal-600 dark:text-teal-400'
                                }`}>
                                    {isPhotoLocked ? 'PHOTO LOCKED (प्रतिबंधित)' : 'PHOTO UNLOCKED (स्वीकृत)'}
                                </p>
                            </div>
                        </div>

                        <button 
                            type="button"
                            onClick={() => handleTogglePhotoLock(u)}
                            disabled={isProcessingPhoto === u.id}
                            className={`w-12 h-6.5 rounded-full relative transition-all shadow-inner cursor-pointer shrink-0 disabled:opacity-40 ${
                              isPhotoLocked ? 'bg-amber-600' : 'bg-teal-600'
                            }`}
                            title={isPhotoLocked ? 'Click to Unlock Member Photo Edit (फोटो अनलॉक करें)' : 'Click to Lock Member Photo Edit (फोटो लॉक करें)'}
                        >
                            {isProcessingPhoto === u.id ? (
                                <div className="absolute inset-0 flex items-center justify-center">
                                  <Loader2 className="w-3 h-3 animate-spin text-white" />
                                </div>
                            ) : (
                                <div className={`absolute top-0.5 w-5.5 h-5.5 bg-white rounded-full transition-all shadow-md flex items-center justify-center ${
                                  isPhotoLocked ? 'right-0.5' : 'left-0.5'
                                }`}>
                                  {isPhotoLocked ? (
                                    <Lock className="w-2.5 h-2.5 text-amber-600" />
                                  ) : (
                                    <Camera className="w-2.5 h-2.5 text-teal-600" />
                                  )}
                                </div>
                            )}
                        </button>
                    </div>

                    <div className="flex items-center gap-2 pt-1">
                        <a 
                          href={`tel:${u.phone}`} 
                          className={`flex-1 py-2 px-3 rounded-xl text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-1.5 transition-all ${colors.actionBtn}`}
                        >
                            <Smartphone className="w-3.5 h-3.5" /> Call
                        </a>
                        <a 
                          href={`https://wa.me/91${u.phone.replace(/\D/g, '').slice(-10)}`}
                          target="_blank"
                          rel="noreferrer"
                          className="py-2 px-3 rounded-xl text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-1.5 transition-all bg-emerald-600 hover:bg-emerald-500 text-white shadow-xs"
                        >
                            <Phone className="w-3.5 h-3.5" /> WhatsApp
                        </a>
                    </div>
                </div>
            </Card>
          );
        })}

        {filteredMembers.length === 0 && (
            <div className={`col-span-full py-16 text-center rounded-2xl border-2 border-dashed ${colors.cardBorder} flex flex-col items-center justify-center gap-2`}>
                <Users className="w-10 h-10 text-slate-400 opacity-50" />
                <h4 className={`text-base font-black uppercase ${colors.subheading}`}>No Members Matching Criteria</h4>
                <p className={`text-xs font-bold uppercase ${colors.description}`}>Adjust search or filters above</p>
            </div>
        )}
      </div>

      {/* LOAD MORE & PAGINATION CONTROLS */}
      {filteredMembers.length > 0 && (
        <div className={`p-4 sm:p-5 rounded-2xl border flex flex-col sm:flex-row items-center justify-between gap-4 shadow-xs ${colors.cardBorder} ${colors.cardBg}`}>
          <div className="flex items-center gap-2.5">
            <div className="w-2.5 h-2.5 rounded-full bg-indigo-500 animate-pulse" />
            <p className={`text-xs font-bold ${colors.label}`}>
              Showing <span className="font-mono font-black text-sm text-indigo-600 dark:text-cyan-400">{displayedMembers.length}</span> of <span className="font-mono font-black text-sm text-slate-900 dark:text-white">{filteredMembers.length}</span> members ({displayedMembers.length} / {filteredMembers.length} सदस्य लोड हैं)
            </p>
          </div>

          <div className="flex items-center gap-2.5 w-full sm:w-auto">
            {visibleCount < filteredMembers.length ? (
              <>
                <button
                  type="button"
                  onClick={() => setVisibleCount(prev => Math.min(prev + 10, filteredMembers.length))}
                  className="flex-1 sm:flex-initial px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 shadow-sm transition-all active:scale-95 cursor-pointer"
                >
                  <ChevronDown className="w-4 h-4" />
                  <span>Load 10 More (+10 लोड करें)</span>
                </button>

                <button
                  type="button"
                  onClick={() => setVisibleCount(filteredMembers.length)}
                  className={`px-4 py-2.5 rounded-xl font-black text-xs uppercase tracking-wider flex items-center justify-center gap-1.5 transition-all cursor-pointer border ${colors.actionBtn}`}
                  title="Load all remaining members at once"
                >
                  <span>Load All ({filteredMembers.length})</span>
                </button>
              </>
            ) : filteredMembers.length > 10 ? (
              <div className="flex items-center gap-3">
                <span className="px-3 py-1.5 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 text-xs font-black uppercase tracking-wider flex items-center gap-1.5">
                  <CheckCircle className="w-3.5 h-3.5" />
                  <span>All Loaded (पूर्ण)</span>
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setVisibleCount(10);
                    window.scrollTo({ top: 300, behavior: 'smooth' });
                  }}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold uppercase transition-all cursor-pointer border ${colors.actionBtn}`}
                  title="Collapse view back to 10 members"
                >
                  <span>Collapse to 10</span>
                </button>
              </div>
            ) : null}
          </div>
        </div>
      )}

      {/* SCAN MODAL */}
      {isScannerOpen && (
        <div className="fixed inset-0 bg-black/95 backdrop-blur-md z-[150] flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="w-full max-w-md space-y-6 bg-slate-900 p-6 rounded-3xl border border-slate-700 text-white">
             <div className="flex justify-between items-center">
                <div className="flex items-center gap-3">
                    <ShieldCheck className="w-6 h-6 text-indigo-400" />
                    <div>
                        <h2 className="font-black text-lg uppercase tracking-tight leading-none">ID Node Scanner</h2>
                        <p className="text-[10px] font-bold uppercase text-slate-400 tracking-wider mt-1">Scanning Member QR Token</p>
                    </div>
                </div>
                <button onClick={stopScanner} className="p-2 bg-white/10 rounded-full hover:bg-white/20 transition-all text-white cursor-pointer">
                  <X className="w-5 h-5" />
                </button>
             </div>
             <div className="relative aspect-square w-full rounded-2xl overflow-hidden border-2 border-slate-700 bg-black">
                <div id={scannerContainerId} className="w-full h-full"></div>
                {isCameraLoading && (
                    <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 text-white bg-black/80">
                        <Loader2 className="w-8 h-8 animate-spin text-indigo-400" />
                        <p className="text-xs font-bold uppercase tracking-wider text-slate-300">Calibrating Camera...</p>
                    </div>
                )}
             </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default GovernanceDashboard;
