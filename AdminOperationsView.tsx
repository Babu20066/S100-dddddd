
import React, { useState, useMemo, useEffect } from 'react';
import { 
  CreditCard, Shield, History, Search, Filter, 
  Edit2, Lock, Unlock, Power, Save, X, CheckCircle, AlertTriangle,
  FileText, Armchair, ChevronRight, ChevronDown, Activity, Zap,
  LayoutGrid, Wallet, Rows3
} from 'lucide-react';
import { Role, SeatStatus, SeatType, User, Seat, ReceiptBook, Log } from './types';
import { MockDb } from './services/mockDb';
import { AppTheme } from './UI';

const CustomBadge = ({ children, variant }: { children: React.ReactNode, variant: 'success' | 'warning' | 'danger' | 'neutral' }) => {
  const colors = {
    success: "bg-emerald-500/10 text-emerald-500 border-emerald-500/20",
    warning: "bg-amber-500/10 text-amber-500 border-amber-500/20",
    danger: "bg-red-500/10 text-red-500 border-red-500/20",
    neutral: "bg-gray-500/10 text-gray-500 border-gray-500/20"
  };
  return (
    <span className={`px-2 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider border ${colors[variant]}`}>
      {children}
    </span>
  );
};

interface AdminOperationsViewProps {
  users: User[];
  seats: Seat[];
  receiptBooks: ReceiptBook[];
  theme: AppTheme;
  onRefresh: () => Promise<void>;
  showDialog: (type: 'INFO' | 'SUCCESS' | 'ERROR' | 'CONFIRM', title: string, message: string, onConfirm?: () => void) => void;
  currentUser: User;
}

const AdminOperationsView: React.FC<AdminOperationsViewProps> = ({ 
  users, seats, receiptBooks, theme, onRefresh, showDialog, currentUser 
}) => {
  const isLuxury = theme === 'LUXURY';
  const isRoyal = theme === 'ROYAL';
  
  const [activeTab, setActiveTab] = useState<'CABINS' | 'GATEWAYS'>('CABINS');
  const [searchTerm, setSearchTerm] = useState('');
  const [filterStatus, setFilterStatus] = useState<string>('ALL');
  const [logs, setLogs] = useState<Log[]>([]);
  const [loading, setLoading] = useState(false);

  // Edit States
  const [editingSeat, setEditingSeat] = useState<Seat | null>(null);
  const [editPrice, setEditPrice] = useState<number>(0);
  const [editType, setEditType] = useState<SeatType>(SeatType.STANDARD);

  // Lock State
  const [lockingSeat, setLockingSeat] = useState<Seat | null>(null);
  const [selectedAdminId, setSelectedAdminId] = useState<string>('');

  // Per-User Operations Customization Preferences
  const opsPrefsKey = `s100_ops_view_prefs_${currentUser?.id || 'global'}`;
  const [opsViewDensity, setOpsViewDensity] = useState<'COMFORTABLE' | 'COMPACT'>(() => {
    try {
      const saved = localStorage.getItem(`s100_ops_view_prefs_${currentUser?.id || 'global'}`);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed.density === 'COMPACT' || parsed.density === 'COMFORTABLE') return parsed.density;
      }
    } catch {}
    return 'COMFORTABLE';
  });
  const [showLogsPanel, setShowLogsPanel] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(`s100_ops_view_prefs_${currentUser?.id || 'global'}`);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (typeof parsed.showLogs === 'boolean') return parsed.showLogs;
      }
    } catch {}
    return true;
  });

  useEffect(() => {
    try {
      localStorage.setItem(opsPrefsKey, JSON.stringify({ density: opsViewDensity, showLogs: showLogsPanel }));
    } catch {}
  }, [opsPrefsKey, opsViewDensity, showLogsPanel]);

  useEffect(() => {
    setLogs(MockDb.getLogs());
  }, [users, seats, receiptBooks]);

  const admins = useMemo(() => (users || []).filter(u => u && (u.role === Role.ADMIN || u.role === Role.OWNER)), [users]);

  const assignedCabinsMap = useMemo(() => {
    const map: Record<string, string> = {}; // cabinId -> adminName
    admins.forEach(a => {
        (a.assignedCabins || []).forEach(c => {
            map[c] = a.name;
        });
    });
    return map;
  }, [admins]);

  const filteredSeats = useMemo(() => {
    const q = String(searchTerm || '').toLowerCase();
    return (seats || []).filter(s => {
      const matchesSearch = String(s.seatNumber || '').toLowerCase().includes(q) || 
                            String(s?.cabinId || '').toLowerCase().includes(q);
      const matchesStatus = filterStatus === 'ALL' || s.status === filterStatus;
      return matchesSearch && matchesStatus;
    });
  }, [seats, searchTerm, filterStatus]);

  const handleEditSeat = (seat: Seat) => {
    setEditingSeat(seat);
    setEditPrice(seat.price);
    setEditType(seat.type);
  };

  const handleSaveSeat = async () => {
    if (!editingSeat) return;
    setLoading(true);
    try {
      await MockDb.updateSeat(editingSeat.id, { price: editPrice, type: editType });
      await MockDb.createLog('SEAT_UPDATE', `Updated Seat ${editingSeat.seatNumber}: Price ${editPrice}, Type ${editType}`, currentUser.id);
      await onRefresh();
      setEditingSeat(null);
      showDialog('SUCCESS', 'Seat Updated', `Seat ${editingSeat.seatNumber} configuration saved.`);
    } catch (e) {
      showDialog('ERROR', 'Update Failed', 'Could not update seat configuration.');
    } finally {
      setLoading(false);
    }
  };

  const handleToggleMaintenance = async (seat: Seat) => {
    const isMaintenance = seat.status === SeatStatus.MAINTENANCE;
    const newStatus = isMaintenance ? SeatStatus.ACTIVE : SeatStatus.MAINTENANCE;
    
    showDialog(
      'CONFIRM', 
      isMaintenance ? 'Activate Seat?' : 'Deactivate Seat?',
      isMaintenance 
        ? `Re-activate seat ${seat.seatNumber} for booking?`
        : `Deactivate seat ${seat.seatNumber}? This will prevent new bookings.`,
      async () => {
        setLoading(true);
        try {
          await MockDb.updateSeat(seat.id, { status: newStatus });
          await MockDb.createLog('SEAT_STATUS_CHANGE', `Seat ${seat.seatNumber} status changed to ${newStatus}`, currentUser.id);
          await onRefresh();
        } finally {
          setLoading(false);
        }
      }
    );
  };

  const handleLockSeat = (seat: Seat) => {
    setLockingSeat(seat);
    // Find current admin if any
    const currentAdmin = admins.find(a => (a.assignedCabins || []).includes(seat?.cabinId));
    setSelectedAdminId(currentAdmin ? currentAdmin.id : '');
  };

  const handleSaveLock = async () => {
    if (!lockingSeat) return;
    setLoading(true);
    try {
      // 1. Remove from all admins first
      for (const admin of admins) {
        if ((admin.assignedCabins || []).includes(lockingSeat.cabinId)) {
          const newCabins = (admin.assignedCabins || []).filter(c => c !== lockingSeat.cabinId);
          await MockDb.updateUser(admin.id, { assignedCabins: newCabins });
        }
      }

      // 2. Assign to new admin if selected
      if (selectedAdminId) {
        const targetAdmin = users.find(u => u.id === selectedAdminId);
        if (targetAdmin) {
          const newCabins = [...(targetAdmin.assignedCabins || []), lockingSeat.cabinId];
          await MockDb.updateUser(targetAdmin.id, { assignedCabins: newCabins });
          await MockDb.createLog('CABIN_ASSIGN', `Assigned Cabin ${lockingSeat.cabinId} to ${targetAdmin.name}`, currentUser.id);
        }
      } else {
        await MockDb.createLog('CABIN_UNASSIGN', `Unassigned Cabin ${lockingSeat.cabinId}`, currentUser.id);
      }

      await onRefresh();
      setLockingSeat(null);
      showDialog('SUCCESS', 'Assignment Updated', 'Cabin ownership configuration updated.');
    } finally {
      setLoading(false);
    }
  };

  const handleToggleBook = async (book: ReceiptBook) => {
    const newStatus = book.status === 'OPEN' ? 'CLOSED' : 'OPEN';
    showDialog(
      'CONFIRM',
      newStatus === 'OPEN' ? 'Open Gateway?' : 'Close Gateway?',
      `Change status of ${book.name} to ${newStatus}?`,
      async () => {
        setLoading(true);
        try {
          await MockDb.setReceiptBookStatus(book.id, newStatus);
          await MockDb.createLog('GATEWAY_STATUS', `Gateway ${book.name} is now ${newStatus}`, currentUser.id);
          await onRefresh();
        } finally {
          setLoading(false);
        }
      }
    );
  };

  const relevantLogs = useMemo(() => {
    return logs.filter(l => {
      const act = String(l.action || '');
      return (
        act.includes('SEAT') || 
        act.includes('CABIN') || 
        act.includes('GATEWAY') ||
        act.includes('ADMIN_CONFIG')
      );
    }).slice(0, 10);
  }, [logs]);

  const cardClass = `rounded-[24px] border overflow-hidden transition-all ${
    isLuxury ? 'bg-neutral-900/50 border-white/10' : 
    isRoyal ? 'bg-[#001033]/80 border-[#D4AF37]/20' : 
    'bg-white border-gray-100 shadow-xl'
  }`;

  const inputClass = `w-full px-4 py-3 rounded-xl border text-sm font-bold outline-none transition-all ${
    isLuxury ? 'bg-neutral-800 border-neutral-700 text-white focus:border-emerald-500' : 
    isRoyal ? 'bg-[#001A4D]/50 border-[#D4AF37]/30 text-[#F5F5DC] focus:border-[#D4AF37]' : 
    'bg-gray-50 border-gray-200 focus:border-brand-500'
  }`;

  if (!currentUser) return null;

  return (
    <div className="space-y-8 pb-24">
      {/* Header Tabs */}
      <div className="flex gap-4 overflow-x-auto pb-2">
        <button 
          onClick={() => setActiveTab('CABINS')}
          className={`flex items-center gap-2 px-6 py-3 rounded-2xl font-black uppercase text-[10px] tracking-widest transition-all ${
            activeTab === 'CABINS' 
              ? (isLuxury ? 'bg-emerald-600 text-white' : 'bg-brand-600 text-white shadow-lg shadow-brand-500/30')
              : (isLuxury ? 'bg-neutral-800 text-neutral-400' : 'bg-white text-gray-400')
          }`}
        >
          <LayoutGrid className="w-4 h-4" /> Cabin Manager
        </button>
        {(currentUser.role === Role.MASTER || currentUser.role === Role.OWNER) && (
          <button 
            onClick={() => setActiveTab('GATEWAYS')}
            className={`flex items-center gap-2 px-6 py-3 rounded-2xl font-black uppercase text-[10px] tracking-widest transition-all ${
              activeTab === 'GATEWAYS' 
                ? (isLuxury ? 'bg-emerald-600 text-white' : 'bg-brand-600 text-white shadow-lg shadow-brand-500/30')
                : (isLuxury ? 'bg-neutral-800 text-neutral-400' : 'bg-white text-gray-400')
            }`}
          >
            <Wallet className="w-4 h-4" /> Gateway Manager
          </button>
        )}
      </div>

      {/* CABIN MANAGER */}
      {activeTab === 'CABINS' && (
        <div className="space-y-6">
          {/* Filters */}
          <div className="flex flex-col sm:flex-row gap-4">
            <div className="relative flex-1">
              <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 opacity-40" />
              <input 
                type="text" 
                placeholder="Search Seat or Cabin..." 
                className={`${inputClass} pl-10`}
                value={searchTerm}
                onChange={e => setSearchTerm(e.target.value)}
              />
            </div>
            <select 
              className={inputClass} 
              value={filterStatus} 
              onChange={e => setFilterStatus(e.target.value)}
              style={{ width: 'auto' }}
            >
              <option value="ALL">All Status</option>
              <option value={SeatStatus.ACTIVE}>Active</option>
              <option value={SeatStatus.MAINTENANCE}>Deactivated</option>
              <option value={SeatStatus.BOOKED}>Booked</option>
            </select>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setOpsViewDensity(d => d === 'COMFORTABLE' ? 'COMPACT' : 'COMFORTABLE')}
                className={`px-3.5 py-2.5 rounded-xl border text-[10px] font-black uppercase tracking-wider flex items-center gap-1.5 cursor-pointer transition-all ${
                  opsViewDensity === 'COMPACT'
                    ? 'bg-emerald-600 text-white border-emerald-500'
                    : (isLuxury ? 'bg-neutral-800 border-neutral-700 text-neutral-300' : 'bg-white border-gray-200 text-gray-700')
                }`}
                title="Toggle card density (saved per user)"
              >
                <Rows3 className="w-3.5 h-3.5" />
                <span>{opsViewDensity === 'COMPACT' ? 'Compact Grid' : 'Standard Grid'}</span>
              </button>
              <button
                type="button"
                onClick={() => setShowLogsPanel(prev => !prev)}
                className={`px-3.5 py-2.5 rounded-xl border text-[10px] font-black uppercase tracking-wider flex items-center gap-1.5 cursor-pointer transition-all ${
                  showLogsPanel
                    ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30'
                    : (isLuxury ? 'bg-neutral-800 border-neutral-700 text-neutral-400' : 'bg-white border-gray-200 text-gray-500')
                }`}
                title="Toggle configuration history panel (saved per user)"
              >
                <History className="w-3.5 h-3.5" />
                <span>{showLogsPanel ? 'Logs: On' : 'Logs: Off'}</span>
              </button>
            </div>
          </div>

          {/* Seat Grid */}
          <div className={`grid grid-cols-1 sm:grid-cols-2 ${opsViewDensity === 'COMPACT' ? 'lg:grid-cols-4 gap-3' : 'lg:grid-cols-3 gap-4'}`}>
            {filteredSeats.map(seat => {
              const assignedAdmin = assignedCabinsMap[seat?.cabinId];
              const isMaintenance = seat.status === SeatStatus.MAINTENANCE;
              
              return (
                <div key={seat.id} className={`${cardClass} ${opsViewDensity === 'COMPACT' ? 'p-3.5' : 'p-5'} relative group`}>
                  <div className="flex justify-between items-start mb-4">
                    <div className="flex items-center gap-3">
                      <div className={`p-3 rounded-xl ${
                        isMaintenance ? 'bg-red-500/10 text-red-500' : 
                        assignedAdmin ? 'bg-amber-500/10 text-amber-500' : 
                        'bg-emerald-500/10 text-emerald-500'
                      }`}>
                        <Armchair className="w-5 h-5" />
                      </div>
                      <div>
                        <h4 className={`text-lg font-black ${isLuxury ? 'text-white' : 'text-gray-900'}`}>{seat.seatNumber}</h4>
                        <p className="text-[10px] uppercase tracking-wider opacity-50">{seat.type}</p>
                      </div>
                    </div>
                    <CustomBadge variant={isMaintenance ? 'danger' : assignedAdmin ? 'warning' : 'success'}>
                      {isMaintenance ? 'DEACTIVATED' : assignedAdmin ? 'LOCKED' : 'ACTIVE'}
                    </CustomBadge>
                  </div>

                  <div className="space-y-2 mb-6">
                    <div className="flex justify-between text-xs">
                      <span className="opacity-50">Price</span>
                      <span className="font-mono font-bold">₹{seat.price}</span>
                    </div>
                    <div className="flex justify-between text-xs">
                      <span className="opacity-50">Admin Lock</span>
                      <span className="font-bold">{assignedAdmin || 'None'}</span>
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="grid grid-cols-3 gap-2">
                    <button 
                      onClick={() => handleEditSeat(seat)}
                      disabled={seat.status === SeatStatus.BOOKED}
                      className={`p-2 rounded-xl flex items-center justify-center transition-all ${
                        seat.status === SeatStatus.BOOKED
                          ? 'bg-gray-100 opacity-50 cursor-not-allowed'
                          : isLuxury ? 'bg-white/5 hover:bg-white/10' : 'bg-gray-100 hover:bg-gray-200'
                      }`}
                      title={seat.status === SeatStatus.BOOKED ? "Seat is Booked" : "Edit Config"}
                    >
                      <Edit2 className="w-4 h-4" />
                    </button>
                    <button 
                      onClick={() => handleLockSeat(seat)}
                      disabled={seat.status === SeatStatus.BOOKED}
                      className={`p-2 rounded-xl flex items-center justify-center transition-all ${
                        seat.status === SeatStatus.BOOKED
                          ? 'bg-gray-100 opacity-50 cursor-not-allowed'
                          : assignedAdmin 
                            ? 'bg-amber-500/10 text-amber-500 hover:bg-amber-500/20' 
                            : (isLuxury ? 'bg-white/5 hover:bg-white/10' : 'bg-gray-100 hover:bg-gray-200')
                      }`}
                      title={seat.status === SeatStatus.BOOKED ? "Seat is Booked" : assignedAdmin ? "Unlock / Reassign" : "Lock to Admin"}
                    >
                      {assignedAdmin ? <Lock className="w-4 h-4" /> : <Unlock className="w-4 h-4" />}
                    </button>
                    <button 
                      onClick={() => handleToggleMaintenance(seat)}
                      disabled={seat.status === SeatStatus.BOOKED}
                      className={`p-2 rounded-xl flex items-center justify-center transition-all ${
                        seat.status === SeatStatus.BOOKED
                          ? 'bg-gray-100 opacity-50 cursor-not-allowed'
                          : isMaintenance 
                            ? 'bg-red-500 text-white shadow-lg shadow-red-500/30' 
                            : (isLuxury ? 'bg-white/5 hover:bg-white/10' : 'bg-gray-100 hover:bg-gray-200')
                      }`}
                      title={seat.status === SeatStatus.BOOKED ? "Seat is Booked" : isMaintenance ? "Activate" : "Deactivate"}
                    >
                      {isMaintenance ? <Power className="w-4 h-4" /> : <Power className="w-4 h-4 opacity-50" />}
                    </button>
                  </div>
                  
                  {/* Force Release for Masters/Owners */}
                  {seat.status === SeatStatus.BOOKED && (currentUser.role === Role.MASTER || currentUser.role === Role.OWNER) && (
                    <button
                        onClick={() => {
                            showDialog(
                                'CONFIRM',
                                'Force Release Seat?',
                                `WARNING: This will immediately vacate Seat ${seat.seatNumber}. The current occupant will be delinked.`,
                                async () => {
                                    setLoading(true);
                                    try {
                                        await MockDb.releaseSeat(seat.currentUserId || seat.seattemporaryuserid || '', currentUser.id);
                                        await onRefresh();
                                        showDialog('SUCCESS', 'Seat Vacated', `Seat ${seat.seatNumber} is now available.`);
                                    } catch (e) {
                                        showDialog('ERROR', 'Operation Failed', 'Could not release seat.');
                                    } finally {
                                        setLoading(false);
                                    }
                                }
                            );
                        }}
                        className="w-full mt-2 py-2 rounded-xl bg-red-500/10 text-red-500 text-[10px] font-black uppercase tracking-widest hover:bg-red-500 hover:text-white transition-all"
                    >
                        Force Release
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* GATEWAY MANAGER */}
      {activeTab === 'GATEWAYS' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {receiptBooks.map(book => (
            <div key={book.id} className={`${cardClass} p-6 flex items-center justify-between`}>
              <div className="flex items-center gap-4">
                <div className={`p-3 rounded-xl ${
                  book.status === 'OPEN' ? 'bg-emerald-500/10 text-emerald-500' : 'bg-red-500/10 text-red-500'
                }`}>
                  <CreditCard className="w-6 h-6" />
                </div>
                <div>
                  <h4 className={`font-black uppercase tracking-tight ${isLuxury ? 'text-white' : 'text-gray-900'}`}>{book.name}</h4>
                  <p className="text-[10px] opacity-50 font-mono">{book.type || 'NORMAL'}</p>
                </div>
              </div>
              <div className="flex items-center gap-4">
                <CustomBadge variant={book.status === 'OPEN' ? 'success' : 'danger'}>{book.status}</CustomBadge>
                <button 
                  onClick={() => handleToggleBook(book)}
                  disabled={currentUser.role === Role.ADMIN}
                  className={`p-3 rounded-xl transition-all ${
                    currentUser.role === Role.ADMIN ? 'opacity-50 cursor-not-allowed' : ''
                  } ${
                    book.status === 'OPEN' 
                      ? 'bg-red-500/10 text-red-500 hover:bg-red-500/20' 
                      : 'bg-emerald-500/10 text-emerald-500 hover:bg-emerald-500/20'
                  }`}
                >
                  <Power className="w-5 h-5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* HISTORY SECTION */}
      {showLogsPanel && (
      <div className="mt-12">
        <div className="flex items-center gap-3 mb-6 opacity-50">
          <History className="w-4 h-4" />
          <h3 className="text-xs font-black uppercase tracking-widest">Configuration History</h3>
        </div>
        <div className="space-y-2">
          {relevantLogs.map(log => (
            <div key={log.id} className={`flex items-center justify-between p-4 rounded-xl text-xs ${
              isLuxury ? 'bg-white/5' : 'bg-gray-50'
            }`}>
              <div className="flex items-center gap-3">
                <div className={`w-2 h-2 rounded-full ${
                  String(log.action || '').includes('DEACTIVATE') || String(log.action || '').includes('CLOSE') ? 'bg-red-500' :
                  String(log.action || '').includes('ACTIVATE') || String(log.action || '').includes('OPEN') ? 'bg-emerald-500' :
                  'bg-blue-500'
                }`} />
                <span className="font-mono opacity-50">{new Date(log.timestamp).toLocaleTimeString()}</span>
                <span className="font-bold">{log.details}</span>
              </div>
              <span className="opacity-40">{log.userIdname || 'System'}</span>
            </div>
          ))}
          {relevantLogs.length === 0 && (
            <div className="text-center py-8 opacity-30 text-xs uppercase tracking-widest">No recent configuration changes</div>
          )}
        </div>
      </div>
      )}

      {/* EDIT DIALOG */}
      {editingSeat && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className={`${cardClass} w-full max-w-md p-6 bg-neutral-900 border-neutral-800`}>
            <h3 className="text-xl font-black uppercase tracking-tight text-white mb-6">Edit Seat {editingSeat.seatNumber}</h3>
            <div className="space-y-4">
              <div>
                <label className="text-[10px] font-black uppercase tracking-widest text-gray-500 mb-2 block">Price (₹)</label>
                <input 
                  type="number" 
                  className={inputClass} 
                  value={editPrice} 
                  onChange={e => setEditPrice(Number(e.target.value))} 
                />
              </div>
              <div>
                <label className="text-[10px] font-black uppercase tracking-widest text-gray-500 mb-2 block">Seat Type</label>
                <select 
                  className={inputClass} 
                  value={editType} 
                  onChange={e => setEditType(e.target.value as SeatType)}
                >
                  {Object.values(SeatType).map(t => <option key={t} value={t}>{t}</option>)}
                </select>
              </div>
              <div className="flex gap-3 mt-6">
                <button onClick={() => setEditingSeat(null)} className="flex-1 py-3 rounded-xl bg-white/5 text-white font-bold text-xs uppercase">Cancel</button>
                <button onClick={handleSaveSeat} className="flex-1 py-3 rounded-xl bg-emerald-600 text-white font-bold text-xs uppercase shadow-lg shadow-emerald-600/20">Save Changes</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* LOCK DIALOG */}
      {lockingSeat && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className={`${cardClass} w-full max-w-md p-6 bg-neutral-900 border-neutral-800`}>
            <h3 className="text-xl font-black uppercase tracking-tight text-white mb-6">Lock Cabin {lockingSeat.cabinId}</h3>
            <div className="space-y-4">
              <p className="text-xs text-gray-400 mb-4">
                Assigning a cabin to an admin restricts management of this cabin to that specific admin.
              </p>
              <div>
                <label className="text-[10px] font-black uppercase tracking-widest text-gray-500 mb-2 block">Assign To Admin</label>
                <select 
                  className={inputClass} 
                  value={selectedAdminId} 
                  onChange={e => setSelectedAdminId(e.target.value)}
                >
                  <option value="">-- No Lock (Public) --</option>
                  {admins.map(a => <option key={a.id} value={a.id}>{a.name} ({a.role})</option>)}
                </select>
              </div>
              <div className="flex gap-3 mt-6">
                <button onClick={() => setLockingSeat(null)} className="flex-1 py-3 rounded-xl bg-white/5 text-white font-bold text-xs uppercase">Cancel</button>
                <button onClick={handleSaveLock} className="flex-1 py-3 rounded-xl bg-amber-600 text-white font-bold text-xs uppercase shadow-lg shadow-amber-600/20">Update Lock</button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminOperationsView;
