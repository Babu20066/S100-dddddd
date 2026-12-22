import React, { useState, useEffect } from 'react';
import { 
  ShieldCheck, AlertTriangle, CheckCircle2, RefreshCw, X, FileSpreadsheet, 
  ExternalLink, ArrowRight, ShieldAlert, Check, Clock, UserX, Database,
  Sparkles, Layers, Search, Info, Shield, CheckCheck, Loader2
} from 'lucide-react';
import { MockDb } from '../../services/mockDb';
import { User, GoogleSheetSeatAuditItem, GoogleSheetSeatAuditSummary } from '../../types';

interface GoogleSheetSeatAuditModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentUser: User;
  onRefreshData?: () => Promise<void> | void;
}

export const GoogleSheetSeatAuditModal: React.FC<GoogleSheetSeatAuditModalProps> = ({
  isOpen,
  onClose,
  currentUser,
  onRefreshData
}) => {
  const [isScanning, setIsScanning] = useState(false);
  const [isClearing, setIsClearing] = useState(false);
  const [auditSummary, setAuditSummary] = useState<GoogleSheetSeatAuditSummary | null>(null);
  const [activeTab, setActiveTab] = useState<'ERRORS' | 'EXPIRED' | 'PROTECTED'>('ERRORS');
  const [searchFilter, setSearchFilter] = useState('');
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const connectionInfo = MockDb.getGoogleSheetConnectionInfo();

  useEffect(() => {
    if (isOpen) {
      // Auto-scan on modal open
      handleScan(false);
    }
  }, [isOpen]);

  const handleScan = async (executeClear: boolean = false) => {
    if (executeClear) {
      setIsClearing(true);
    } else {
      setIsScanning(true);
    }
    try {
      const res = await MockDb.runGoogleSheetSeatAudit(
        { id: currentUser.id, name: currentUser.name },
        executeClear
      );
      setAuditSummary(res);
      if (executeClear) {
        setToastMessage(res.message);
        if (onRefreshData) {
          await onRefreshData();
        }
      }
    } catch (err: any) {
      console.error('Audit failed:', err);
      setToastMessage(`त्रुटि: ${err?.message || 'जांच प्रक्रिया में समस्या आई'}`);
    } finally {
      setIsScanning(false);
      setIsClearing(false);
    }
  };

  if (!isOpen) return null;

  const technicalErrors = (auditSummary?.candidates || []).filter(c => c.issueType === 'TECHNICAL_ERROR');
  const expiredMemberships = (auditSummary?.candidates || []).filter(c => c.issueType === 'EXPIRED');
  const protectedSeats = (auditSummary?.candidates || []).filter(c => c.issueType === 'PROTECTED');

  const currentTabItems = activeTab === 'ERRORS' 
    ? technicalErrors 
    : activeTab === 'EXPIRED' 
    ? expiredMemberships 
    : protectedSeats;

  const filteredItems = currentTabItems.filter(item => {
    if (!searchFilter.trim()) return true;
    const q = searchFilter.toLowerCase();
    return (
      String(item.seatNumber || '').toLowerCase().includes(q) ||
      String(item.occupantName || '').toLowerCase().includes(q) ||
      String(item.occupantPhone || '').toLowerCase().includes(q) ||
      String(item.cabinId || '').toLowerCase().includes(q)
    );
  });

  const totalFixable = technicalErrors.length + expiredMemberships.length;

  return (
    <div className="fixed inset-0 z-[100] bg-black/75 backdrop-blur-md flex items-center justify-center p-3 sm:p-4 animate-in fade-in duration-150 select-none">
      <div className="bg-white dark:bg-neutral-900 border border-slate-200 dark:border-neutral-800 rounded-3xl w-full max-w-4xl shadow-2xl flex flex-col max-h-[92vh] overflow-hidden">
        
        {/* HEADER */}
        <div className="p-4 sm:p-5 bg-gradient-to-r from-emerald-950 via-slate-900 to-indigo-950 text-white flex items-center justify-between border-b border-white/10 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-emerald-500/20 border border-emerald-400/30 flex items-center justify-center text-emerald-400 shadow-inner">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base sm:text-lg font-black tracking-tight text-white">
                  ऑनलाइन Google Sheet सीट शुद्धता व टेक्निकल एरर समाधान
                </h3>
                <span className="px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                  Live Sentinel
                </span>
              </div>
              <p className="text-xs text-slate-300 font-bold mt-0.5">
                Google Spreadsheet कनेक्ट होने के बाद एक्सपायर्ड व अमान्य सीटों की जांच और सीट हिस्ट्री में दर्ज
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white/80 hover:text-white transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* CONNECTION & STATUS BANNER */}
        <div className="p-4 bg-slate-50 dark:bg-neutral-950/80 border-b border-slate-200 dark:border-neutral-800 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 flex-wrap">
            <div className={`flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-black border ${
              connectionInfo.isConnected
                ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/30'
                : 'bg-rose-500/10 text-rose-700 dark:text-rose-400 border-rose-500/30 animate-pulse'
            }`}>
              <div className={`w-2 h-2 rounded-full ${connectionInfo.isConnected ? 'bg-emerald-500 animate-pulse' : 'bg-rose-500'}`} />
              <span>{connectionInfo.isConnected ? 'ऑनलाइन Google Sheet कनेक्टेड' : 'Google Sheet डिस्कनेक्टेड'}</span>
            </div>

            <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400 font-mono">
              Sheet ID: {connectionInfo.spreadsheetId ? `${connectionInfo.spreadsheetId.substring(0, 8)}...${connectionInfo.spreadsheetId.slice(-6)}` : 'Default'}
            </div>

            {auditSummary?.lastSyncedIST && (
              <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400 flex items-center gap-1">
                <Clock className="w-3 h-3 text-slate-400" />
                <span>Last Sync: {auditSummary.lastSyncedIST.split('T')[1]?.substring(0, 8) || 'Now'} IST</span>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => handleScan(false)}
              disabled={isScanning || isClearing}
              className="px-3.5 py-1.5 rounded-xl bg-slate-200 dark:bg-neutral-800 hover:bg-slate-300 dark:hover:bg-neutral-700 text-slate-800 dark:text-slate-200 text-xs font-black uppercase tracking-wider flex items-center gap-1.5 transition-all disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isScanning ? 'animate-spin text-emerald-500' : ''}`} />
              <span>{isScanning ? 'कनेक्ट व स्कैन हो रहा है...' : 'री-स्कैन करें (Scan Sheet)'}</span>
            </button>
          </div>
        </div>

        {/* TOAST NOTIFICATION */}
        {toastMessage && (
          <div className="mx-4 mt-3 p-3 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-800 dark:text-emerald-200 text-xs font-bold flex items-center justify-between animate-in fade-in slide-in-from-top-2">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span>{toastMessage}</span>
            </div>
            <button onClick={() => setToastMessage(null)} className="text-slate-400 hover:text-slate-600">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* METRICS CARDS */}
        <div className="p-4 grid grid-cols-1 sm:grid-cols-3 gap-3 shrink-0">
          <div 
            onClick={() => setActiveTab('ERRORS')}
            className={`p-3 rounded-2xl border cursor-pointer transition-all ${
              activeTab === 'ERRORS'
                ? 'bg-red-500/15 border-red-500 ring-2 ring-red-500/30 shadow-sm'
                : 'bg-slate-50 dark:bg-neutral-800/60 border-slate-200 dark:border-neutral-700 hover:border-red-400'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-black uppercase tracking-wider text-red-700 dark:text-red-400">
                ⚠️ तकनीकी त्रुटियां (Technical Errors)
              </span>
              <span className="px-2 py-0.5 rounded-full text-xs font-black bg-red-500/20 text-red-600 dark:text-red-300">
                {technicalErrors.length}
              </span>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 font-bold mt-1">
              सीट पर आईडी दर्ज है पर Google Sheet में कोई APPROVED प्लान नहीं
            </p>
          </div>

          <div 
            onClick={() => setActiveTab('EXPIRED')}
            className={`p-3 rounded-2xl border cursor-pointer transition-all ${
              activeTab === 'EXPIRED'
                ? 'bg-rose-500/15 border-rose-500 ring-2 ring-rose-500/30 shadow-sm'
                : 'bg-slate-50 dark:bg-neutral-800/60 border-slate-200 dark:border-neutral-700 hover:border-rose-400'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-black uppercase tracking-wider text-rose-700 dark:text-rose-400">
                🔴 समाप्त सदस्यता (Expired Seats)
              </span>
              <span className="px-2 py-0.5 rounded-full text-xs font-black bg-rose-500/20 text-rose-600 dark:text-rose-300">
                {expiredMemberships.length}
              </span>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 font-bold mt-1">
              Google Sheet में सदस्यता की अंतिम तारीख समाप्त हो चुकी है
            </p>
          </div>

          <div 
            onClick={() => setActiveTab('PROTECTED')}
            className={`p-3 rounded-2xl border cursor-pointer transition-all ${
              activeTab === 'PROTECTED'
                ? 'bg-emerald-500/15 border-emerald-500 ring-2 ring-emerald-500/30 shadow-sm'
                : 'bg-slate-50 dark:bg-neutral-800/60 border-slate-200 dark:border-neutral-700 hover:border-emerald-400'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-black uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                🟢 सुरक्षित सीटें (Valid & Protected)
              </span>
              <span className="px-2 py-0.5 rounded-full text-xs font-black bg-emerald-500/20 text-emerald-600 dark:text-emerald-300">
                {protectedSeats.length}
              </span>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 font-bold mt-1">
              Google Sheet में सक्रिय व वैध स्वीकृत सदस्यता मौजूद है
            </p>
          </div>
        </div>

        {/* SEARCH & FILTER BAR */}
        <div className="px-4 pb-2 flex items-center justify-between gap-3 shrink-0">
          <div className="relative flex-1 max-w-sm">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchFilter}
              onChange={e => setSearchFilter(e.target.value)}
              placeholder="सीट नंबर, सदस्य का नाम या मोबाइल खोजें..."
              className="w-full pl-9 pr-3 py-1.5 text-xs rounded-xl bg-slate-100 dark:bg-neutral-800 border border-slate-200 dark:border-neutral-700 text-slate-800 dark:text-slate-200 font-bold focus:outline-none focus:ring-1 focus:ring-emerald-500"
            />
          </div>

          <span className="text-xs font-bold text-slate-500 dark:text-slate-400">
            दिखाई दे रहे हैं: <strong className="text-slate-900 dark:text-white font-black">{filteredItems.length}</strong>
          </span>
        </div>

        {/* LIST / TABLE CONTENT */}
        <div className="flex-1 overflow-y-auto px-4 py-2 space-y-2">
          {filteredItems.length === 0 ? (
            <div className="p-12 text-center border-2 border-dashed border-slate-200 dark:border-neutral-800 rounded-2xl">
              <CheckCircle2 className="w-10 h-10 text-emerald-500 mx-auto mb-2 opacity-80" />
              <h4 className="text-sm font-black text-slate-800 dark:text-slate-200">
                {activeTab === 'ERRORS' 
                  ? 'कोई तकनीकी त्रुटि नहीं पाई गई!' 
                  : activeTab === 'EXPIRED'
                  ? 'कोई एक्सपायर्ड सीट नहीं पाई गई!'
                  : 'कोई सीट नहीं मिली'}
              </h4>
              <p className="text-xs text-slate-500 font-bold mt-1">
                Google Sheet में सभी सीटें व सदस्यता रिकॉर्ड्स पूरी तरह शुद्ध व सत्यापित हैं।
              </p>
            </div>
          ) : (
            filteredItems.map((item, idx) => {
              const isError = item.issueType === 'TECHNICAL_ERROR';
              const isExpired = item.issueType === 'EXPIRED';
              return (
                <div
                  key={`audit-${item.seatId}-${idx}`}
                  className={`p-3.5 rounded-2xl border flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 transition-all ${
                    isError
                      ? 'bg-red-50/70 dark:bg-red-950/20 border-red-200 dark:border-red-900/50'
                      : isExpired
                      ? 'bg-rose-50/70 dark:bg-rose-950/20 border-rose-200 dark:border-rose-900/50'
                      : 'bg-emerald-50/50 dark:bg-emerald-950/15 border-emerald-200 dark:border-emerald-900/40'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <div className={`w-11 h-11 rounded-xl flex flex-col items-center justify-center font-black shrink-0 ${
                      isError
                        ? 'bg-red-500 text-white shadow-xs'
                        : isExpired
                        ? 'bg-rose-500 text-white shadow-xs'
                        : 'bg-emerald-600 text-white'
                    }`}>
                      <span className="text-[10px] uppercase tracking-wider opacity-80">Seat</span>
                      <span className="text-sm leading-none">{item.seatNumber}</span>
                    </div>

                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-black text-sm text-slate-900 dark:text-white">
                          {item.occupantName}
                        </span>
                        {item.cabinId && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-slate-200 dark:bg-neutral-700 text-slate-700 dark:text-slate-300">
                            Cabin {item.cabinId}
                          </span>
                        )}
                        <span className={`text-[9px] font-black uppercase px-2 py-0.5 rounded-full ${
                          isError
                            ? 'bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-200'
                            : isExpired
                            ? 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-200'
                            : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200'
                        }`}>
                          {isError ? '⚠️ Technical Error' : isExpired ? '🔴 Expired' : '🟢 Protected'}
                        </span>
                      </div>

                      <div className="flex items-center gap-2 mt-1 text-xs text-slate-600 dark:text-slate-300 font-bold">
                        {item.occupantPhone && <span>📱 {item.occupantPhone}</span>}
                        {item.receiptNo && <span>• रसीद #{item.receiptNo}</span>}
                        {item.endDate && <span>• अंतिम तिथि: {item.endDate.split('T')[0]}</span>}
                      </div>

                      <p className="text-[11px] text-slate-500 dark:text-slate-400 font-medium mt-0.5">
                        {item.details}
                      </p>
                    </div>
                  </div>

                  <div className="text-right shrink-0 w-full sm:w-auto">
                    {isError && (
                      <span className="text-[11px] font-black text-red-600 dark:text-red-400 block">
                        सीट खाली होगी & हिस्ट्री: TECHNICAL_ERROR
                      </span>
                    )}
                    {isExpired && (
                      <span className="text-[11px] font-black text-rose-600 dark:text-rose-400 block">
                        सीट खाली होगी & हिस्ट्री: EXPIRED
                      </span>
                    )}
                    {!isError && !isExpired && (
                      <span className="text-[11px] font-black text-emerald-600 dark:text-emerald-400 block">
                        सुरक्षित रखी जाएगी (No Action)
                      </span>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* BOTTOM ACTION BAR */}
        <div className="p-4 bg-slate-50 dark:bg-neutral-950 border-t border-slate-200 dark:border-neutral-800 flex flex-col sm:flex-row items-center justify-between gap-3 shrink-0">
          <div className="text-xs text-slate-600 dark:text-slate-300 font-bold text-center sm:text-left">
            <span>
              कुल सुधरने योग्य सीटें: <strong className="text-slate-900 dark:text-white font-black">{totalFixable}</strong>
            </span>
            <span className="text-slate-400 mx-1.5">•</span>
            <span className="text-slate-500">
              प्रत्येक सुधारी गई सीट का रिकॉर्ड स्वतः सीट हिस्ट्री (SEAT_HISTORY) और Google Sheet में दर्ज होगा।
            </span>
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto">
            <button
              type="button"
              onClick={onClose}
              disabled={isClearing}
              className="flex-1 sm:flex-none px-4 py-2.5 rounded-xl border border-slate-200 dark:border-neutral-700 hover:bg-slate-100 dark:hover:bg-neutral-800 text-slate-700 dark:text-slate-300 text-xs font-black uppercase tracking-wider transition-all disabled:opacity-50"
            >
              बंद करें (Close)
            </button>

            <button
              type="button"
              onClick={() => handleScan(true)}
              disabled={isClearing || totalFixable === 0 || !connectionInfo.isConnected}
              className="flex-1 sm:flex-none px-5 py-2.5 rounded-xl bg-gradient-to-r from-red-600 via-rose-600 to-indigo-600 hover:from-red-500 hover:to-indigo-500 text-white text-xs font-black uppercase tracking-wider flex items-center justify-center gap-2 shadow-md transition-all disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isClearing ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>सुधारा व दर्ज किया जा रहा है...</span>
                </>
              ) : (
                <>
                  <ShieldCheck className="w-4 h-4" />
                  <span>
                    सीटें खाली करें और सीट हिस्ट्री में दर्ज करें ({totalFixable})
                  </span>
                </>
              )}
            </button>
          </div>
        </div>

      </div>
    </div>
  );
};

export default GoogleSheetSeatAuditModal;
