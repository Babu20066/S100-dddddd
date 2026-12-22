import React, { useState, useEffect, useMemo } from 'react';
import { 
  ArrowLeftRight, CheckCircle2, Clock, 
  Search, RefreshCw, CheckCheck, Phone, 
  Check, X, ChevronRight
} from 'lucide-react';
import { User as UserType, Seat as SeatType, Booking, SeatShiftRequest } from '../../types';
import { Card, Badge, Button, AlertDialog, DialogType, formatIST, AppTheme } from '../../UI';
import { MockDb } from '../../services/mockDb';
import { useIncrementalBatchList } from '../hooks/useIncrementalBatchList';
import { LoadNextBatchBar } from './LoadNextBatchBar';

interface StudentRequestsApprovalDashboardProps {
  currentUser: UserType;
  theme: AppTheme;
  seats: SeatType[];
  users: UserType[];
  bookings: Booking[];
  onRefresh: () => Promise<void>;
}

export const StudentRequestsApprovalDashboard: React.FC<StudentRequestsApprovalDashboardProps> = ({
  currentUser,
  theme,
  seats,
  users,
  bookings,
  onRefresh
}) => {
  const [isRefreshing, setIsRefreshing] = useState(false);

  // Shift Requests Data
  const [shiftRequests, setShiftRequests] = useState<SeatShiftRequest[]>([]);
  const [shiftFilterStatus, setShiftFilterStatus] = useState<'ALL' | 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED'>('PENDING');
  const [shiftSearchQuery, setShiftSearchQuery] = useState('');
  const [selectedCabinFilter, setSelectedCabinFilter] = useState('ALL');

  // Modals / Dialog states
  const [dialogConfig, setDialogConfig] = useState<{
    isOpen: boolean;
    type: DialogType;
    title: string;
    message: string;
    onConfirm?: () => void;
  }>({
    isOpen: false,
    type: 'INFO',
    title: '',
    message: ''
  });

  // Action review modal
  const [reviewShiftModal, setReviewShiftModal] = useState<{
    isOpen: boolean;
    request: SeatShiftRequest | null;
    action: 'APPROVE' | 'REJECT';
    notes: string;
  }>({
    isOpen: false,
    request: null,
    action: 'APPROVE',
    notes: ''
  });

  const [isProcessingAction, setIsProcessingAction] = useState(false);

  const loadData = () => {
    try {
      const allShifts = MockDb.getSeatShiftRequests() || [];
      setShiftRequests(allShifts);
    } catch (err) {
      console.error("Failed loading requests", err);
    }
  };

  useEffect(() => {
    loadData();
  }, [seats, users]);

  const handleManualRefresh = async () => {
    setIsRefreshing(true);
    try {
      await onRefresh();
      loadData();
    } finally {
      setTimeout(() => setIsRefreshing(false), 400);
    }
  };

  // Extract cabins
  const cabins = useMemo(() => {
    const set = new Set<string>();
    seats.forEach(s => {
      if (s.cabinId) set.add(s.cabinId);
    });
    return Array.from(set).sort();
  }, [seats]);

  // Filtered Shift Requests
  const filteredShifts = useMemo(() => {
    return shiftRequests.filter(req => {
      if (!req) return false;
      if (shiftFilterStatus !== 'ALL' && req.status !== shiftFilterStatus) return false;
      if (selectedCabinFilter !== 'ALL' && req.targetCabinId !== selectedCabinFilter && req.currentCabinId !== selectedCabinFilter) return false;
      
      if (shiftSearchQuery.trim()) {
        const q = shiftSearchQuery.toLowerCase();
        const student = users.find(u => u.id === req.userId);
        const nameMatch = String(req.userName || student?.name || '').toLowerCase().includes(q);
        const phoneMatch = String(req.userPhone || student?.phone || '').toLowerCase().includes(q);
        const seatMatch = String(req.targetSeatNumber || '').toLowerCase().includes(q) || String(req.currentSeatNumber || '').toLowerCase().includes(q);
        return nameMatch || phoneMatch || seatMatch;
      }
      return true;
    }).sort((a, b) => new Date(b.timestamp || 0).getTime() - new Date(a.timestamp || 0).getTime());
  }, [shiftRequests, shiftFilterStatus, selectedCabinFilter, shiftSearchQuery, users]);

  const shiftsBatch = useIncrementalBatchList(filteredShifts, {
    batchSize: 10,
    searchQuery: shiftSearchQuery,
    resetKey: `${shiftFilterStatus}|${selectedCabinFilter}`
  });

  // Live KPI Counters
  const shiftStats = useMemo(() => {
    const pending = shiftRequests.filter(r => r.status === 'PENDING').length;
    const approved = shiftRequests.filter(r => r.status === 'APPROVED').length;
    const rejected = shiftRequests.filter(r => r.status === 'REJECTED').length;
    return { pending, approved, rejected, total: shiftRequests.length };
  }, [shiftRequests]);

  // Execute Shift Approval
  const handleExecuteShiftAction = async () => {
    if (!reviewShiftModal.request) return;
    setIsProcessingAction(true);
    try {
      if (reviewShiftModal.action === 'APPROVE') {
        const res = await MockDb.approveSeatShiftRequest(
          reviewShiftModal.request.id,
          currentUser.id,
          currentUser.name,
          reviewShiftModal.notes
        );
        if (!res.success) {
          throw new Error((res as any).message || 'Approval could not be completed');
        }
        setDialogConfig({
          isOpen: true,
          type: 'SUCCESS',
          title: 'Seat Shift Approved (स्थानांतरण स्वीकृत)',
          message: `छात्र ${reviewShiftModal.request.userName} को सीट #${reviewShiftModal.request.targetSeatNumber} सफलतापूर्वक आवंटित कर दी गई है।`
        });
      } else {
        const res = await MockDb.rejectSeatShiftRequest(
          reviewShiftModal.request.id,
          currentUser.id,
          currentUser.name,
          reviewShiftModal.notes || 'Seat change not permitted by manager'
        );
        setDialogConfig({
          isOpen: true,
          type: 'INFO',
          title: 'Request Rejected (अस्वीकृत)',
          message: `सीट परिवर्तन अनुरोध अस्वीकृत कर दिया गया है। छात्र को सूचना भेज दी गई है।`
        });
      }

      await onRefresh();
      loadData();
      setReviewShiftModal({ isOpen: false, request: null, action: 'APPROVE', notes: '' });
    } catch (err: any) {
      setDialogConfig({
        isOpen: true,
        type: 'ERROR',
        title: 'Action Failed',
        message: err?.message || 'Could not process shift action.'
      });
    } finally {
      setIsProcessingAction(false);
    }
  };

  return (
    <div className="space-y-5 animate-in fade-in duration-300">
      {/* Alert Dialog */}
      <AlertDialog
        config={dialogConfig}
        onClose={() => setDialogConfig(prev => ({ ...prev, isOpen: false }))}
        theme={theme}
      />

      {/* HEADER BAR */}
      <div className="p-4 sm:p-5 rounded-3xl bg-gradient-to-r from-indigo-900/40 via-purple-900/30 to-slate-900/40 border border-indigo-500/20 backdrop-blur-md flex flex-col md:flex-row items-start md:items-center justify-between gap-4 shadow-xl">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="p-2 rounded-xl bg-indigo-500/20 border border-indigo-500/30 text-indigo-400">
              <CheckCheck className="w-5 h-5" />
            </span>
            <div>
              <h2 className="text-lg sm:text-xl font-black uppercase tracking-tight text-slate-900 dark:text-white flex items-center gap-2">
                Seat Shift Approvals
                <span className="px-2 py-0.5 rounded-full text-[9px] font-black uppercase bg-indigo-500 text-white">
                  Live Control
                </span>
              </h2>
              <p className="text-xs text-slate-600 dark:text-gray-400">
                विद्यार्थियों के सीट परिवर्तन अनुरोध की समीक्षा व स्वीकृति
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 w-full md:w-auto">
          <button
            onClick={handleManualRefresh}
            disabled={isRefreshing}
            className="flex-1 md:flex-initial px-3.5 py-2 rounded-xl bg-white dark:bg-white/5 hover:bg-slate-100 dark:hover:bg-white/10 border border-slate-200 dark:border-white/10 text-xs font-bold text-slate-800 dark:text-gray-200 flex items-center justify-center gap-2 transition-all cursor-pointer shadow-xs"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin text-indigo-400' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* KPI STAT CARDS */}
      <div className="grid grid-cols-2 gap-3">
        <Card
          theme={theme}
          onClick={() => setShiftFilterStatus('PENDING')}
          className={`p-3.5 rounded-2xl bg-white dark:bg-neutral-900 border transition-all cursor-pointer hover:shadow-md ${
            shiftFilterStatus === 'PENDING'
              ? 'border-indigo-500 ring-2 ring-indigo-500/20'
              : 'border-slate-200 dark:border-white/10'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-black uppercase text-indigo-600 dark:text-indigo-400">
              Pending Seat Shifts
            </span>
            <div className="p-1.5 rounded-lg bg-indigo-500/10 text-indigo-600 dark:text-indigo-400">
              <ArrowLeftRight className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-black text-slate-900 dark:text-white tabular-nums">
              {shiftStats.pending}
            </span>
            <span className="text-[10px] font-bold text-slate-400">
              of {shiftStats.total} total
            </span>
          </div>
        </Card>

        <Card
          theme={theme}
          onClick={() => setShiftFilterStatus('APPROVED')}
          className={`p-3.5 rounded-2xl bg-white dark:bg-neutral-900 border transition-all cursor-pointer hover:shadow-md ${
            shiftFilterStatus === 'APPROVED'
              ? 'border-emerald-500 ring-2 ring-emerald-500/20'
              : 'border-slate-200 dark:border-white/10'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-black uppercase text-emerald-600 dark:text-emerald-400">
              Approved Shifts
            </span>
            <div className="p-1.5 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
              <CheckCircle2 className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-black text-slate-900 dark:text-white tabular-nums">
              {shiftStats.approved}
            </span>
            <span className="text-[10px] font-bold text-slate-400">
              successful reallocations
            </span>
          </div>
        </Card>
      </div>

      {/* SEAT SHIFT APPROVALS */}
      <div className="space-y-4">
          {/* Filters Bar */}
          <div className="p-3 rounded-2xl bg-white dark:bg-neutral-900 border border-slate-200 dark:border-white/10 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="Search student name, roll number, phone, seat number..."
                value={shiftSearchQuery}
                onChange={(e) => setShiftSearchQuery(e.target.value)}
                className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-50 dark:bg-black/30 border border-slate-200 dark:border-white/10 text-xs font-medium text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div className="flex items-center gap-2 overflow-x-auto">
              <select
                value={selectedCabinFilter}
                onChange={(e) => setSelectedCabinFilter(e.target.value)}
                className="p-2 rounded-xl bg-slate-50 dark:bg-black/30 border border-slate-200 dark:border-white/10 text-xs font-bold text-slate-900 dark:text-white focus:outline-hidden"
              >
                <option value="ALL">All Cabins</option>
                {cabins.map(c => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>

              <div className="flex items-center gap-1 bg-slate-100 dark:bg-black/20 p-1 rounded-xl">
                {(['PENDING', 'APPROVED', 'REJECTED', 'CANCELLED', 'ALL'] as const).map(st => (
                  <button
                    key={st}
                    onClick={() => setShiftFilterStatus(st)}
                    className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase transition-all cursor-pointer ${
                      shiftFilterStatus === st
                        ? 'bg-indigo-600 text-white shadow-xs'
                        : 'text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {st === 'PENDING' ? 'Pending' : st === 'APPROVED' ? 'Approved' : st === 'REJECTED' ? 'Rejected' : st === 'CANCELLED' ? 'Cancelled' : 'All'}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* List of Shift Requests */}
          {filteredShifts.length > 0 ? (
            <div className="space-y-3">
              {shiftsBatch.visibleItems.map(req => {
                const isPending = req.status === 'PENDING';
                const isApproved = req.status === 'APPROVED';
                const isRejected = req.status === 'REJECTED';
                const isCancelled = req.status === 'CANCELLED';

                // Check target seat live availability
                const targetSeatObj = seats.find(s => s.id === req.targetSeatId || s.seatNumber === req.targetSeatNumber);
                const isTargetStillVacant = targetSeatObj ? (!targetSeatObj.currentUserId && !targetSeatObj.seattemporaryuserid) : false;

                const studentObj = users.find(u => u.id === req.userId);

                return (
                  <Card
                    key={req.id}
                    theme={theme}
                    className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-neutral-900 border border-slate-200 dark:border-white/10 shadow-xs space-y-4 hover:border-indigo-500/40 transition-all"
                  >
                    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                      {/* Left: Student & Shift Info */}
                      <div className="flex items-start gap-3.5">
                        <div className={`p-3 rounded-2xl text-white ${
                          isApproved ? 'bg-emerald-500' : isRejected ? 'bg-rose-500' : isCancelled ? 'bg-slate-400' : 'bg-indigo-600 animate-pulse'
                        }`}>
                          <ArrowLeftRight className="w-5 h-5" />
                        </div>
                        <div className="space-y-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <h4 className="text-base font-black text-slate-900 dark:text-white">
                              {req.userName || studentObj?.name || 'Student'}
                            </h4>
                            <span className="text-[11px] font-mono text-slate-400 font-bold">
                              #{studentObj?.username || req.userId}
                            </span>
                            <span className={`px-2 py-0.5 rounded-full text-[9px] font-black uppercase ${
                              isApproved ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20' :
                              isRejected ? 'bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 border border-rose-500/20' :
                              isCancelled ? 'bg-slate-100 dark:bg-white/10 text-slate-500 dark:text-gray-400 border border-slate-300 dark:border-white/10' :
                              'bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400 border border-amber-500/20'
                            }`}>
                              {isApproved ? 'Approved' : isRejected ? 'Rejected' : isCancelled ? 'Cancelled by Student' : 'Pending Manager Review'}
                            </span>
                          </div>

                          <div className="flex items-center gap-4 text-xs text-slate-500 dark:text-gray-400 flex-wrap">
                            {studentObj?.phone && (
                              <span className="flex items-center gap-1">
                                <Phone className="w-3 h-3 text-slate-400" />
                                {studentObj.phone}
                              </span>
                            )}
                            <span className="flex items-center gap-1">
                              <Clock className="w-3 h-3 text-slate-400" />
                              {formatIST(req.timestamp)}
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Right: Seat Transition Visual & Actions */}
                      <div className="flex items-center gap-3 self-end lg:self-center flex-wrap">
                        {/* Seat Transition Block */}
                        <div className="flex items-center gap-2 p-2 rounded-xl bg-slate-50 dark:bg-black/30 border border-slate-100 dark:border-white/5">
                          <div className="text-center px-2">
                            <span className="text-[7.5px] font-black uppercase text-slate-400 block">From</span>
                            <span className="text-xs font-black text-slate-800 dark:text-slate-200">
                              {req.currentSeatNumber ? `Seat ${req.currentSeatNumber}` : 'Unassigned'}
                            </span>
                          </div>
                          <ChevronRight className="w-4 h-4 text-slate-400" />
                          <div className="text-center px-2">
                            <span className="text-[7.5px] font-black uppercase text-indigo-500 block">To</span>
                            <span className="text-xs font-black text-indigo-600 dark:text-indigo-400">
                              Seat {req.targetSeatNumber} ({req.targetCabinId})
                            </span>
                          </div>
                        </div>

                        {/* Availability Tag */}
                        {isPending && (
                          <span className={`px-2 py-1 rounded-lg text-[9px] font-black uppercase ${
                            isTargetStillVacant 
                              ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20'
                              : 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20'
                          }`}>
                            {isTargetStillVacant ? 'Target Vacant' : 'Target Taken'}
                          </span>
                        )}

                        {/* Action Buttons */}
                        {isPending && (
                          <div className="flex items-center gap-1.5">
                            <button
                              onClick={() => setReviewShiftModal({ isOpen: true, request: req, action: 'APPROVE', notes: '' })}
                              className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 active:scale-95 text-white text-xs font-black uppercase tracking-wider flex items-center gap-1 shadow-sm transition-all cursor-pointer"
                            >
                              <Check className="w-3.5 h-3.5" />
                              <span>Approve</span>
                            </button>
                            <button
                              onClick={() => setReviewShiftModal({ isOpen: true, request: req, action: 'REJECT', notes: '' })}
                              className="px-3 py-1.5 rounded-xl bg-rose-600/10 hover:bg-rose-600 hover:text-white text-rose-600 text-xs font-black uppercase tracking-wider flex items-center gap-1 transition-all cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                              <span>Reject</span>
                            </button>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Reason given by student */}
                    {req.reason && (
                      <div className="p-3 rounded-xl bg-slate-50 dark:bg-black/20 border border-slate-100 dark:border-white/5 text-xs text-slate-700 dark:text-gray-300">
                        <span className="font-bold text-slate-500">Student Reason:</span> "{req.reason}"
                      </div>
                    )}

                    {/* Reviewer Note */}
                    {req.reviewedByName && (
                      <div className="p-3 rounded-xl bg-indigo-50/50 dark:bg-indigo-950/20 border border-indigo-100 dark:border-indigo-900/30 text-xs space-y-1">
                        <div className="flex items-center justify-between font-bold text-indigo-900 dark:text-indigo-300">
                          <span>Processed by: {req.reviewedByName}</span>
                          <span className="text-[10px] opacity-75">{req.reviewedAt ? formatIST(req.reviewedAt) : ''}</span>
                        </div>
                        {req.reviewNotes && (
                          <p className="text-slate-600 dark:text-gray-300 italic">
                            Reviewer Note: {req.reviewNotes}
                          </p>
                        )}
                      </div>
                    )}
                  </Card>
                );
              })}
              <LoadNextBatchBar
                shownCount={shiftsBatch.shownCount}
                totalCount={shiftsBatch.totalCount}
                remainingCount={shiftsBatch.remainingCount}
                nextBatchSize={shiftsBatch.nextBatchSize}
                hasMore={shiftsBatch.hasMore}
                isSearchBypassActive={shiftsBatch.isSearchBypassActive}
                canCollapse={shiftsBatch.canCollapse}
                batchSize={shiftsBatch.batchSize}
                itemLabel="requests"
                theme={theme}
                onLoadNext={shiftsBatch.loadNextBatch}
                onCollapse={shiftsBatch.resetToInitial}
              />
            </div>
          ) : (
            <div className="p-12 rounded-3xl bg-white dark:bg-neutral-900 border border-slate-200 dark:border-white/10 text-center space-y-3">
              <CheckCircle2 className="w-12 h-12 text-emerald-500 mx-auto opacity-70" />
              <h4 className="text-base font-black uppercase text-slate-900 dark:text-white">
                No Seat Shift Requests Found
              </h4>
              <p className="text-xs text-slate-500 dark:text-gray-400 max-w-md mx-auto">
                No student shift requests match the selected status filter. New student reallocation requests will appear here in real-time.
              </p>
            </div>
          )}
        </div>

      {/* MODAL 1: REVIEW SEAT SHIFT */}
      {reviewShiftModal.isOpen && reviewShiftModal.request && (
        <div className="fixed inset-0 z-[120] bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-neutral-900 border border-slate-200 dark:border-white/10 shadow-2xl p-5 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-white/5">
              <div className="flex items-center gap-2">
                <div className={`p-2 rounded-xl text-white ${
                  reviewShiftModal.action === 'APPROVE' ? 'bg-emerald-600' : 'bg-rose-600'
                }`}>
                  <ArrowLeftRight className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-base font-black uppercase tracking-tight text-slate-900 dark:text-white">
                    {reviewShiftModal.action === 'APPROVE' ? 'Approve Seat Shift' : 'Reject Seat Shift'}
                  </h3>
                  <p className="text-[10px] font-bold text-slate-400">
                    {reviewShiftModal.request.userName} (#Seat {reviewShiftModal.request.targetSeatNumber})
                  </p>
                </div>
              </div>
              <button
                onClick={() => setReviewShiftModal({ isOpen: false, request: null, action: 'APPROVE', notes: '' })}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-3 rounded-xl bg-slate-50 dark:bg-black/30 border border-slate-100 dark:border-white/5 text-xs space-y-1.5">
              <div className="flex justify-between">
                <span className="text-slate-400">Current Seat:</span>
                <span className="font-bold text-slate-800 dark:text-slate-200">{reviewShiftModal.request.currentSeatNumber || 'None'}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Target Seat:</span>
                <span className="font-bold text-indigo-600 dark:text-indigo-400">Seat {reviewShiftModal.request.targetSeatNumber} ({reviewShiftModal.request.targetCabinId})</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Student Reason:</span>
                <span className="font-medium text-slate-700 dark:text-gray-300 italic">{reviewShiftModal.request.reason || 'None provided'}</span>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-[10px] font-black uppercase text-slate-600 dark:text-gray-300">
                {reviewShiftModal.action === 'APPROVE' ? 'Approval Notes (Optional)' : 'Rejection Reason (Required)'}
              </label>
              <textarea
                value={reviewShiftModal.notes}
                onChange={(e) => setReviewShiftModal(prev => ({ ...prev, notes: e.target.value }))}
                placeholder={reviewShiftModal.action === 'APPROVE' ? 'e.g., Verified shift, student relocated successfully...' : 'e.g., Seat is reserved for next session / cabin full...'}
                rows={3}
                className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-black/30 border border-slate-200 dark:border-white/10 text-xs font-medium text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div className="flex items-center gap-2 pt-2">
              <button
                onClick={() => setReviewShiftModal({ isOpen: false, request: null, action: 'APPROVE', notes: '' })}
                className="flex-1 py-2.5 rounded-xl bg-slate-100 dark:bg-white/5 text-slate-700 dark:text-gray-300 text-xs font-bold uppercase tracking-wider hover:bg-slate-200 transition-all cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={handleExecuteShiftAction}
                disabled={isProcessingAction || (reviewShiftModal.action === 'REJECT' && !reviewShiftModal.notes.trim())}
                className={`flex-1 py-2.5 rounded-xl text-white text-xs font-black uppercase tracking-wider flex items-center justify-center gap-1.5 transition-all shadow-md cursor-pointer disabled:opacity-50 ${
                  reviewShiftModal.action === 'APPROVE' ? 'bg-emerald-600 hover:bg-emerald-500' : 'bg-rose-600 hover:bg-rose-500'
                }`}
              >
                <Check className="w-3.5 h-3.5" />
                <span>{isProcessingAction ? 'Processing...' : reviewShiftModal.action === 'APPROVE' ? 'Confirm Approval' : 'Confirm Rejection'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};
