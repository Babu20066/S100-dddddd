import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { 
    Cloud, 
    CloudUpload, 
    CloudCheck, 
    RefreshCw, 
    CheckCircle2, 
    Clock, 
    AlertTriangle, 
    Search, 
    ArrowRightLeft, 
    UserPlus, 
    LogOut, 
    PlusCircle, 
    Receipt, 
    Shield, 
    Bell, 
    FileText, 
    Download, 
    Upload, 
    Trash2, 
    Activity, 
    Database, 
    ExternalLink, 
    Copy, 
    Check, 
    Zap, 
    SlidersHorizontal,
    Layers,
    Calendar,
    User,
    Wifi,
    Sparkles,
    Terminal,
    Volume2,
    VolumeX,
    HardDrive,
    Radio,
    Cpu,
    ArrowUpRight,
    ShieldCheck
} from 'lucide-react';
import { MockDb } from '../../services/mockDb';
import { SyncQueueItem, SyncWorkCategory, Role, User as UserType } from '../../types';
import SciFiUplinkRadar from './SciFiUplinkRadar';
import SciFiLiveTerminal, { TerminalLogEntry } from './SciFiLiveTerminal';

interface BackupSyncHubProps {
    theme?: string;
    currentUser: UserType;
    onRefresh?: () => void;
    onBack?: () => void;
}

interface ConfirmDialogConfig {
    isOpen: boolean;
    type: 'DELETE_SINGLE' | 'CLEAR_QUEUE' | 'CLEAR_HISTORY' | 'CLEAN_DUPLICATES' | 'RESTORE_BACKUP';
    title: string;
    hindiTitle: string;
    message: string;
    hindiMessage: string;
    itemId?: string;
    itemDetails?: {
        id?: string;
        title?: string;
        category?: string;
        target?: string;
    };
    onConfirm: () => void;
}

// Primary Identification Key mapping for Google Sheets records
export const getSheetIdMapping = (sheetName?: string, itemDetails?: any, payload?: any) => {
    const sheet = (sheetName || payload?.sheetName || '').toUpperCase();
    if (sheet.includes('USER')) {
        const idVal = payload?.id || itemDetails?.userId || itemDetails?.id || 'id';
        const phoneVal = payload?.phone || itemDetails?.phone || '';
        return {
            primaryKey: 'id',
            matchColumn: 'A (id) / D (phone)',
            targetSheet: 'USERS',
            identifierValue: idVal,
            secondaryIdentifier: phoneVal ? `Phone: ${phoneVal}` : undefined,
            desc: 'गूगल शीट्स "USERS" में अद्वितीय ID / फ़ोन नंबर के आधार पर पंक्ति का मिलान व अपडेट होता है।'
        };
    } else if (sheet.includes('SEAT') && !sheet.includes('HISTORY') && !sheet.includes('ISSUE')) {
        const seatNum = payload?.seatNumber || itemDetails?.seatNumber || '';
        const idVal = payload?.id || itemDetails?.seatId || 'id';
        return {
            primaryKey: 'id / seatNumber',
            matchColumn: 'A (id) / C (seatNumber)',
            targetSheet: 'SEATS',
            identifierValue: seatNum ? `#${seatNum}` : idVal,
            secondaryIdentifier: idVal ? `ID: ${idVal}` : undefined,
            desc: 'गूगल शीट्स "SEATS" में सीट नंबर व ID के आधार पर सीट की स्थिति (ACTIVE/BOOKED/VACANT) अपडेट होती है।'
        };
    } else if (sheet.includes('BOOKING') || sheet.includes('MEMBERSHIP') || sheet.includes('RECEIPT')) {
        const rNo = payload?.receiptNo || itemDetails?.receiptNo || '';
        const idVal = payload?.id || itemDetails?.bookingId || 'id';
        return {
            primaryKey: 'id / receiptNo',
            matchColumn: 'A (id) / E (receiptNo)',
            targetSheet: 'BOOKINGS',
            identifierValue: rNo || idVal,
            secondaryIdentifier: rNo ? `ID: ${idVal}` : undefined,
            desc: 'गूगल शीट्स "BOOKINGS" में रसीद संख्या (Receipt No) व अद्वितीय ID के आधार पर सदस्यता का मिलान होता है।'
        };
    } else if (sheet.includes('HISTORY')) {
        const idVal = payload?.id || itemDetails?.id || 'id';
        return {
            primaryKey: 'id',
            matchColumn: 'A (id) / B (seatNumber)',
            targetSheet: 'SEAT_HISTORY',
            identifierValue: idVal,
            desc: 'गूगल शीट्स "SEAT_HISTORY" में प्रत्येक सीट आवंटन/खाली/बदलाव की टाइमस्टैम्प्ड ऑडिट प्रविष्टि।'
        };
    } else if (sheet.includes('BROADCAST')) {
        const idVal = payload?.id || itemDetails?.id || 'id';
        return {
            primaryKey: 'id',
            matchColumn: 'A (id)',
            targetSheet: 'BROADCASTS',
            identifierValue: idVal,
            desc: 'गूगल शीट्स "BROADCASTS" में नोटिस व WiFi क्रेडेंशियल प्रसारण ID के आधार पर सिंक होते हैं।'
        };
    }
    return {
        primaryKey: 'id',
        matchColumn: 'A (id)',
        targetSheet: sheet || 'DATA_STORE',
        identifierValue: payload?.id || itemDetails?.id || 'N/A',
        desc: 'गूगल शीट्स में अद्वितीय प्राइमरी Key (id) के आधार पर पंक्ति का सटीक मिलान व शून्य-डेटा लॉस सिंक।'
    };
};

// Web Audio API Synthesizer (Pure JS, zero external files, non-blocking)
const playSciFiSound = (type: 'ping' | 'sync' | 'success' | 'alert' | 'click', enabled = true) => {
    if (!enabled || typeof window === 'undefined') return;
    try {
        const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
        if (!AudioContextClass) return;
        const ctx = new AudioContextClass();
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.connect(gain);
        gain.connect(ctx.destination);

        const now = ctx.currentTime;
        if (type === 'ping') {
            osc.type = 'sine';
            osc.frequency.setValueAtTime(880, now);
            osc.frequency.exponentialRampToValueAtTime(1760, now + 0.08);
            gain.gain.setValueAtTime(0.04, now);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
            osc.start(now);
            osc.stop(now + 0.08);
        } else if (type === 'sync') {
            osc.type = 'triangle';
            osc.frequency.setValueAtTime(440, now);
            osc.frequency.exponentialRampToValueAtTime(880, now + 0.12);
            gain.gain.setValueAtTime(0.05, now);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
            osc.start(now);
            osc.stop(now + 0.12);
        } else if (type === 'success') {
            osc.type = 'sine';
            osc.frequency.setValueAtTime(587.33, now);
            osc.frequency.setValueAtTime(880, now + 0.06);
            gain.gain.setValueAtTime(0.05, now);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
            osc.start(now);
            osc.stop(now + 0.15);
        } else if (type === 'alert') {
            osc.type = 'sawtooth';
            osc.frequency.setValueAtTime(320, now);
            osc.frequency.setValueAtTime(240, now + 0.09);
            gain.gain.setValueAtTime(0.04, now);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
            osc.start(now);
            osc.stop(now + 0.15);
        } else {
            osc.type = 'sine';
            osc.frequency.setValueAtTime(1200, now);
            gain.gain.setValueAtTime(0.02, now);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.04);
            osc.start(now);
            osc.stop(now + 0.04);
        }
    } catch {
        // AudioContext silent fallback if audio is not permitted yet
    }
};

export const BackupSyncHub: React.FC<BackupSyncHubProps> = ({
    theme = 'DARK',
    currentUser,
    onRefresh,
    onBack
}) => {
    // Theme resolution for all 4 app themes
    const isDark = theme === 'DARK' || theme === 'LUXURY' || theme === 'ROYAL' || theme === 'dark';
    const isLuxury = theme === 'LUXURY' || theme === 'luxury';
    const isRoyal = theme === 'ROYAL' || theme === 'royal';
    const isLight = !isDark;

    // Sci-Fi UI state
    const [soundEnabled, setSoundEnabled] = useState<boolean>(() => {
        try {
            return localStorage.getItem('s100_scifi_sound') !== 'disabled';
        } catch {
            return true;
        }
    });

    const [isTerminalOpen, setIsTerminalOpen] = useState<boolean>(false);
    const [terminalLogs, setTerminalLogs] = useState<TerminalLogEntry[]>([]);

    // Core Data State
    const [queue, setQueue] = useState<SyncQueueItem[]>([]);
    const [history, setHistory] = useState<SyncQueueItem[]>([]);
    const [isSyncing, setIsSyncing] = useState<boolean>(false);
    const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
    const [activeTab, setActiveTab] = useState<'QUEUE' | 'HISTORY'>('QUEUE');
    const [searchQuery, setSearchQuery] = useState<string>('');
    const [selectedItem, setSelectedItem] = useState<SyncQueueItem | null>(null);
    const [copiedPayload, setCopiedPayload] = useState<boolean>(false);
    
    // Confirmation Dialog State
    const [confirmDialog, setConfirmDialog] = useState<ConfirmDialogConfig | null>(null);
    
    // Diagnostic / Health states
    const [pingLatency, setPingLatency] = useState<number | null>(null);
    const [isPinging, setIsPinging] = useState<boolean>(false);
    const [pingStatus, setPingStatus] = useState<'ONLINE' | 'OFFLINE' | 'IDLE'>('IDLE');
    const [lastSyncTime, setLastSyncTime] = useState<string>(new Date().toLocaleTimeString());
    const [actionMessage, setActionMessage] = useState<{ type: 'success' | 'error' | 'info', text: string } | null>(null);

    // Database stats
    const [dbStats, setDbStats] = useState({
        users: 0,
        seats: 0,
        bookings: 0,
        logs: 0
    });

    // Helper: Add log to Sci-Fi terminal
    const addTerminalLog = useCallback((type: 'INFO' | 'SUCCESS' | 'WARN' | 'ERROR' | 'UPLINK', message: string) => {
        const entry: TerminalLogEntry = {
            id: `log-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
            timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
            type,
            message
        };
        setTerminalLogs(prev => [...prev.slice(-150), entry]);
    }, []);

    // Toggle sound preference
    const toggleSound = () => {
        const nextVal = !soundEnabled;
        setSoundEnabled(nextVal);
        try {
            localStorage.setItem('s100_scifi_sound', nextVal ? 'enabled' : 'disabled');
        } catch {
            // ignore
        }
        if (nextVal) playSciFiSound('ping', true);
    };

    // Load data & subscribe to real-time sync events
    const loadSyncData = useCallback(() => {
        const q = MockDb.getSyncQueue();
        const h = MockDb.getSyncHistory();
        setQueue(q);
        setHistory(h);
        setIsSyncing(MockDb.isSyncing());

        const users = MockDb.getUsers();
        const seats = MockDb.getSeats();
        const bookings = MockDb.getBookings();
        const logs = MockDb.getLogs();

        setDbStats({
            users: users.length,
            seats: seats.length,
            bookings: bookings.length,
            logs: logs.length
        });
    }, []);

    useEffect(() => {
        loadSyncData();

        addTerminalLog('INFO', 'Quantum Backup & Cloud Sync Ops Hub v5.2 initialized.');
        addTerminalLog('INFO', `Active Theme Profile: ${theme} | Local Storage Vault Ready`);

        const unsubscribe = MockDb.subscribeToSyncStatus((status) => {
            const currentQ = MockDb.getSyncQueue();
            const currentH = MockDb.getSyncHistory();
            setQueue(currentQ);
            setHistory(currentH);
            setIsSyncing(status.isSyncing);
            if (!status.isSyncing) {
                setLastSyncTime(new Date().toLocaleTimeString());
            }
        });

        // Run ping test on mount
        handleTestPing();

        return () => {
            unsubscribe();
        };
    }, [theme]);

    // Flash message helper
    const showMessage = (type: 'success' | 'error' | 'info', text: string) => {
        setActionMessage({ type, text });
        if (type === 'success') playSciFiSound('success', soundEnabled);
        else if (type === 'error') playSciFiSound('alert', soundEnabled);
        setTimeout(() => setActionMessage(null), 4000);
    };

    // Ping Test
    const handleTestPing = async () => {
        setIsPinging(true);
        playSciFiSound('ping', soundEnabled);
        addTerminalLog('UPLINK', 'Transmitting radar ping packet to Google Cloud Script node...');
        try {
            const res = await MockDb.testCloudConnection();
            setPingLatency(res.latencyMs);
            setPingStatus(res.online ? 'ONLINE' : 'OFFLINE');
            if (res.online) {
                addTerminalLog('SUCCESS', `Uplink verified: Google Apps Script node online (${res.latencyMs}ms RTT).`);
            } else {
                addTerminalLog('WARN', `Uplink degraded: Node returned offline or non-responsive.`);
            }
        } catch (e: any) {
            setPingStatus('OFFLINE');
            setPingLatency(null);
            addTerminalLog('ERROR', `Uplink failure: ${e?.message || 'Network carrier unreachable'}`);
        } finally {
            setIsPinging(false);
        }
    };

    // Force sync now
    const handleForceSync = async () => {
        if (isSyncing) return;
        playSciFiSound('sync', soundEnabled);
        addTerminalLog('UPLINK', `Initiating Force Cloud Sync for ${queue.length} pending operations...`);
        showMessage('info', 'क्लाउड सिंक प्रक्रिया शुरू (Transmitting packets to Google Sheets)...');
        
        try {
            const result = await MockDb.forceSyncNow();
            loadSyncData();
            if (result.status === 'success') {
                playSciFiSound('success', soundEnabled);
                addTerminalLog('SUCCESS', 'All queue packets pushed & confirmed written to Google Cloud database.');
                showMessage('success', 'सभी रिकॉर्ड Google Sheets में सफलतापूर्वक सुरक्षित हो गए!');
            } else {
                addTerminalLog('INFO', result.message || 'Sync pulse complete');
                showMessage('info', result.message);
            }
        } catch (err: any) {
            playSciFiSound('alert', soundEnabled);
            addTerminalLog('ERROR', `Sync fault: ${err?.message || 'Transmission interrupted'}`);
            showMessage('error', `Sync failed: ${err?.message || 'Error uploading'}`);
        }
    };

    // Full database JSON backup export
    const handleDownloadFullBackup = () => {
        playSciFiSound('click', soundEnabled);
        try {
            const fullDb = MockDb.getFullDatabaseExport();
            const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(fullDb, null, 2));
            const downloadAnchor = document.createElement('a');
            const fileName = `Super100_Quantum_Vault_Backup_${new Date().toISOString().replace(/[:.]/g, '-')}.json`;
            downloadAnchor.setAttribute("href", dataStr);
            downloadAnchor.setAttribute("download", fileName);
            document.body.appendChild(downloadAnchor);
            downloadAnchor.click();
            downloadAnchor.remove();
            addTerminalLog('SUCCESS', `Full database snapshot downloaded: ${fileName}`);
            showMessage('success', `डेटाबेस बैकअप एक्सपोर्ट संपन्न: ${fileName}`);
        } catch (e: any) {
            playSciFiSound('alert', soundEnabled);
            addTerminalLog('ERROR', `Backup dump fault: ${e?.message}`);
            showMessage('error', `Backup failed: ${e?.message}`);
        }
    };

    // Restore from JSON backup
    const handleRestoreBackupFile = (e: React.ChangeEvent<HTMLInputElement>) => {
        const fileReader = new FileReader();
        if (e.target.files && e.target.files[0]) {
            fileReader.readAsText(e.target.files[0], "UTF-8");
            fileReader.onload = (event) => {
                try {
                    const parsed = JSON.parse(event.target?.result as string);
                    setConfirmDialog({
                        isOpen: true,
                        type: 'RESTORE_BACKUP',
                        title: 'Restore Database Backup',
                        hindiTitle: 'बैकअप रीस्टोर पुष्टि',
                        message: 'Restore all tables from this backup JSON file? Existing local data will be updated.',
                        hindiMessage: 'क्या आप इस बैकअप फ़ाइल से समस्त तालिकाओं को रीस्टोर करना चाहते हैं? मौजूदा डेटा अपडेट हो जाएगा।',
                        onConfirm: () => {
                            MockDb.importDatabaseBackup(parsed);
                            loadSyncData();
                            if (onRefresh) onRefresh();
                            playSciFiSound('success', soundEnabled);
                            addTerminalLog('SUCCESS', 'Database restored successfully from external JSON snapshot.');
                            showMessage('success', 'डेटाबेस बैकअप सफलतापूर्वक रीस्टोर किया गया!');
                        }
                    });
                } catch (err: any) {
                    playSciFiSound('alert', soundEnabled);
                    addTerminalLog('ERROR', `Restore parse fault: ${err?.message}`);
                    showMessage('error', `रीस्टोर विफल: अमान्य JSON फ़ॉर्मेट (${err.message})`);
                }
            };
        }
        e.target.value = '';
    };

    // Export sync ledger to CSV
    const handleExportCSV = () => {
        playSciFiSound('click', soundEnabled);
        try {
            const items = activeTab === 'QUEUE' ? queue : history;
            if (items.length === 0) {
                showMessage('info', 'एक्सपोर्ट के लिए कोई रिकॉर्ड उपलब्ध नहीं है।');
                return;
            }

            const headers = ['ID', 'Work Category', 'Action', 'Target Sheet', 'Title', 'Hindi Title', 'Description', 'Status', 'Timestamp', 'Completed At'];
            const rows = items.map(item => [
                item.id,
                item.workCategory || 'GENERAL',
                item.action,
                item.sheetName || item.payload?.sheetName || '',
                `"${(item.title || '').replace(/"/g, '""')}"`,
                `"${(item.hindiTitle || '').replace(/"/g, '""')}"`,
                `"${(item.description || '').replace(/"/g, '""')}"`,
                item.status || 'PENDING',
                item.timestamp,
                item.completedAt || ''
            ]);

            const csvContent = "data:text/csv;charset=utf-8," + [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
            const encodedUri = encodeURI(csvContent);
            const link = document.createElement("a");
            link.setAttribute("href", encodedUri);
            link.setAttribute("download", `Sync_Ledger_${activeTab}_${Date.now()}.csv`);
            document.body.appendChild(link);
            link.click();
            link.remove();
            addTerminalLog('SUCCESS', `Exported ${items.length} records to CSV format.`);
            showMessage('success', `${items.length} रिकॉर्ड्स CSV में एक्सपोर्ट किए गए!`);
        } catch (e: any) {
            showMessage('error', `CSV export failed: ${e.message}`);
        }
    };

    // Clean duplicates & obsolete items from queue
    const promptCleanDuplicates = () => {
        playSciFiSound('alert', soundEnabled);
        setConfirmDialog({
            isOpen: true,
            type: 'CLEAN_DUPLICATES',
            title: 'Clean Duplicate & Superseded Sync Packets',
            hindiTitle: 'डुप्लीकेट व पुराने रिकॉर्ड्स साफ करें',
            message: 'This will inspect the sync queue, remove duplicate entries for the same seat/member, and retain only the latest state.',
            hindiMessage: 'यह क्रिया कतार में से एक ही सीट या सदस्य के पुराने डुप्लीकेट अपडेट्स को हटाकर केवल नवीनतम और सटीक विवरण रखेगी।',
            onConfirm: () => {
                MockDb.cleanStaleOrDuplicateQueue();
                loadSyncData();
                playSciFiSound('success', soundEnabled);
                addTerminalLog('SUCCESS', 'Queue optimized: Deduplication and obsolete packet purge complete.');
                showMessage('success', `कतार साफ और अनुकूलित की गई। ${queue.length} सक्रिय रिकॉर्ड शेष हैं।`);
            }
        });
    };

    // Clear history or queue with confirmation
    const promptClearHistory = () => {
        playSciFiSound('alert', soundEnabled);
        setConfirmDialog({
            isOpen: true,
            type: 'CLEAR_HISTORY',
            title: 'Clear Sync History',
            hindiTitle: 'सिंक इतिहास खाली करें',
            message: 'Are you sure you want to clear completed sync history? Active queue will remain intact.',
            hindiMessage: 'क्या आप पूर्ण हो चुके सिंक इतिहास को खाली करना चाहते हैं? सक्रिय कतार सुरक्षित रहेगी।',
            onConfirm: () => {
                MockDb.clearSyncHistory();
                loadSyncData();
                playSciFiSound('success', soundEnabled);
                addTerminalLog('INFO', 'Historical ledger entries cleared.');
                showMessage('success', 'सिंक इतिहास खाली कर दिया गया।');
            }
        });
    };

    const promptClearQueue = () => {
        playSciFiSound('alert', soundEnabled);
        setConfirmDialog({
            isOpen: true,
            type: 'CLEAR_QUEUE',
            title: 'Purge Entire Pending Queue Buffer',
            hindiTitle: 'पूरी प्रतीक्षारत कतार खाली करें',
            message: `WARNING: Clearing the pending queue will discard ${queue.length} unsynced items. Do you want to proceed?`,
            hindiMessage: `चेतावनी: पूरी कतार हटाने से ${queue.length} अनसिंक किए गए बदलाव रद्द हो जाएंगे और गूगल शीट्स पर नहीं जाएंगे। क्या आप आगे बढ़ना चाहते हैं?`,
            onConfirm: () => {
                MockDb.clearSyncQueue();
                loadSyncData();
                playSciFiSound('alert', soundEnabled);
                addTerminalLog('WARN', 'Pending transmission queue was manually flushed.');
                showMessage('info', 'प्रतीक्षारत बैकअप कतार खाली कर दी गई।');
            }
        });
    };

    // Individual item operations with confirmation
    const promptDeleteItem = (item: SyncQueueItem, e?: React.MouseEvent) => {
        if (e) e.stopPropagation();
        playSciFiSound('alert', soundEnabled);
        setConfirmDialog({
            isOpen: true,
            type: 'DELETE_SINGLE',
            itemId: item.id,
            itemDetails: {
                id: item.id,
                title: item.hindiTitle || item.title || `Record #${item.id}`,
                category: item.workCategory || 'GENERAL',
                target: item.sheetName || item.payload?.sheetName || 'TABLE'
            },
            title: 'Purge Packet from Queue',
            hindiTitle: 'कतार से सिंक रिकॉर्ड हटाएं',
            message: `Are you sure you want to remove this sync packet (#${item.id})? It will not be uploaded to Google Sheets.`,
            hindiMessage: `क्या आप इस सिंक रिकॉर्ड (${item.hindiTitle || item.title || item.id}) को कतार से हटाना चाहते हैं? यह गूगल शीट्स में दोबारा प्रोसेस नहीं होगा।`,
            onConfirm: () => {
                MockDb.deleteQueueItem(item.id);
                loadSyncData();
                if (selectedItem?.id === item.id) setSelectedItem(null);
                playSciFiSound('click', soundEnabled);
                addTerminalLog('WARN', `Packet #${item.id} purged from queue buffer.`);
                showMessage('success', `रिकॉर्ड #${item.id} कतार से हटा दिया गया।`);
            }
        });
    };

    const handleRetryItem = async (id: string) => {
        playSciFiSound('sync', soundEnabled);
        await MockDb.retrySyncItem(id);
        loadSyncData();
        addTerminalLog('UPLINK', `Packet #${id} marked for immediate retry.`);
        showMessage('info', 'रिकॉर्ड को तुरंत पुनः प्रयास के लिए कतारबद्ध किया गया।');
    };

    // Copy JSON payload
    const handleCopyPayload = (payload: any) => {
        navigator.clipboard.writeText(JSON.stringify(payload, null, 2));
        setCopiedPayload(true);
        playSciFiSound('click', soundEnabled);
        setTimeout(() => setCopiedPayload(false), 2000);
    };

    // Category definitions with icons and colors
    const CATEGORIES: { key: string; label: string; hindi: string; icon: any; color: string; bg: string; code: string }[] = [
        { key: 'ALL', label: 'All Operations', hindi: 'समस्त बैकअप', icon: Layers, color: 'text-indigo-400', bg: 'bg-indigo-500/10', code: 'ALL_OPS' },
        { key: 'SEAT_CHANGE', label: 'Seat Shifts & Swaps', hindi: 'सीट परिवर्तन', icon: ArrowRightLeft, color: 'text-amber-400', bg: 'bg-amber-500/10', code: 'SEAT_SWAP' },
        { key: 'NEW_MEMBER', label: 'New Members & KYC', hindi: 'नई सदस्यता प्रविष्टि', icon: UserPlus, color: 'text-emerald-400', bg: 'bg-emerald-500/10', code: 'MEMBER_AUTH' },
        { key: 'SEAT_VACANT', label: 'Seat Vacancies & Release', hindi: 'सीट खाली / निष्कासन', icon: LogOut, color: 'text-rose-400', bg: 'bg-rose-500/10', code: 'SEAT_VACANT' },
        { key: 'SEAT_GENERATE', label: 'Seat Layout & Generation', hindi: 'सीट निर्माण / लेआउट', icon: PlusCircle, color: 'text-cyan-400', bg: 'bg-cyan-500/10', code: 'SEAT_GEN' },
        { key: 'PAYMENT_RECEIPT', label: 'Fees & Receipts', hindi: 'शुल्क भुगतान व रसीद', icon: Receipt, color: 'text-blue-400', bg: 'bg-blue-500/10', code: 'FIN_RECEIPT' },
        { key: 'GOVERNANCE_SETTINGS', label: 'Governance & Security', hindi: 'सिस्टम सेटिंग्स व सुरक्षा', icon: Shield, color: 'text-purple-400', bg: 'bg-purple-500/10', code: 'SYS_SHIELD' },
        { key: 'BROADCAST_MESSAGE', label: 'Broadcasts & Alerts', hindi: 'घोषणाएं व संदेश', icon: Bell, color: 'text-pink-400', bg: 'bg-pink-500/10', code: 'BROADCAST' },
        { key: 'SYSTEM_LOG', label: 'Audit Security Logs', hindi: 'सिस्टम ऑडिट लॉग्स', icon: FileText, color: 'text-slate-400', bg: 'bg-slate-500/10', code: 'AUDIT_LOG' }
    ];

    // Filter items based on activeTab, category, and search query
    const displayList = useMemo(() => {
        const source = activeTab === 'QUEUE' ? queue : history;
        return source.filter(item => {
            // Category filter
            if (selectedCategory !== 'ALL' && item.workCategory !== selectedCategory) {
                return false;
            }
            // Search query
            if (searchQuery.trim()) {
                const q = searchQuery.toLowerCase();
                const matchTitle = (item.title || '').toLowerCase().includes(q);
                const matchHindi = (item.hindiTitle || '').toLowerCase().includes(q);
                const matchDesc = (item.description || '').toLowerCase().includes(q);
                const matchTarget = (item.targetEntity || '').toLowerCase().includes(q);
                const matchSheet = (item.sheetName || item.payload?.sheetName || '').toLowerCase().includes(q);
                const matchId = (item.id || '').toLowerCase().includes(q);
                const matchActor = (item.actorName || '').toLowerCase().includes(q);
                return matchTitle || matchHindi || matchDesc || matchTarget || matchSheet || matchId || matchActor;
            }
            return true;
        });
    }, [activeTab, queue, history, selectedCategory, searchQuery]);

    // Counts per category for badge indicators
    const categoryCounts = useMemo(() => {
        const counts: Record<string, number> = { ALL: (activeTab === 'QUEUE' ? queue : history).length };
        const source = activeTab === 'QUEUE' ? queue : history;
        source.forEach(item => {
            const cat = item.workCategory || 'GENERAL';
            counts[cat] = (counts[cat] || 0) + 1;
        });
        return counts;
    }, [activeTab, queue, history]);

    // Outer Container Styling based on Active App Theme
    const containerThemeClasses = isRoyal
        ? 'bg-[#000d26] border-[#D4AF37]/40 text-amber-100 shadow-[0_0_50px_rgba(212,175,55,0.12)]'
        : isLuxury
        ? 'bg-[#090a0f] border-amber-800/40 text-neutral-100 shadow-[0_0_50px_rgba(245,158,11,0.1)]'
        : isDark
        ? 'bg-[#040816] border-cyan-500/30 text-slate-100 shadow-[0_0_50px_rgba(6,182,212,0.1)]'
        : 'bg-slate-50 border-slate-300 text-slate-900 shadow-xl';

    const cardBgClass = isRoyal
        ? 'bg-[#001438]/80 border-[#D4AF37]/25 hover:border-[#D4AF37]/50'
        : isLuxury
        ? 'bg-neutral-900/80 border-amber-900/30 hover:border-amber-600/40'
        : isDark
        ? 'bg-[#070e24]/80 border-cyan-500/20 hover:border-cyan-500/50'
        : 'bg-white border-slate-200 hover:border-cyan-400';

    const textAccentClass = isRoyal ? 'text-[#D4AF37]' : isLuxury ? 'text-amber-400' : isDark ? 'text-cyan-400' : 'text-cyan-600';

    return (
        <div id="backup-sync-hub-root" className={`relative min-h-[85vh] p-3 sm:p-6 rounded-2xl sm:rounded-3xl border transition-all duration-300 space-y-6 ${containerThemeClasses}`}>
            
            {/* Top Sci-Fi Command Deck Header */}
            <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4 pb-5 border-b border-white/10">
                <div className="flex items-start sm:items-center gap-3.5">
                    <div className={`p-3 sm:p-3.5 rounded-2xl flex items-center justify-center flex-shrink-0 relative ${
                        isRoyal 
                            ? 'bg-[#D4AF37]/15 text-[#D4AF37] border border-[#D4AF37]/40 shadow-[0_0_20px_rgba(212,175,55,0.3)]'
                            : isLuxury
                            ? 'bg-amber-500/15 text-amber-400 border border-amber-500/40 shadow-[0_0_20px_rgba(245,158,11,0.25)]'
                            : isDark 
                            ? 'bg-cyan-500/15 text-cyan-400 border border-cyan-500/40 shadow-[0_0_25px_rgba(6,182,212,0.3)]' 
                            : 'bg-cyan-100 text-cyan-700 border border-cyan-300 shadow-sm'
                    }`}>
                        <CloudUpload className="w-7 h-7 sm:w-8 sm:h-8 animate-pulse" />
                        <span className="absolute -top-1 -right-1 w-3 h-3 rounded-full bg-emerald-400 animate-ping" />
                    </div>
                    <div>
                        <div className="flex flex-wrap items-center gap-2">
                            <h1 className="text-xl sm:text-2xl font-black tracking-tight font-mono uppercase">
                                Cloud Backup & Sync Operations Hub
                            </h1>
                            <span className="px-2 py-0.5 rounded-md text-[9px] font-mono font-black tracking-widest uppercase bg-cyan-500/10 text-cyan-400 border border-cyan-500/30">
                                ORBITAL V5.2
                            </span>
                            <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-mono font-black uppercase tracking-wider flex items-center gap-1.5 ${
                                isSyncing 
                                    ? 'bg-amber-500/20 text-amber-400 border border-amber-500/40 animate-pulse' 
                                    : queue.length > 0 
                                        ? 'bg-cyan-500/20 text-cyan-400 border border-cyan-500/40' 
                                        : 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/40'
                            }`}>
                                <span className={`w-1.5 h-1.5 rounded-full ${isSyncing ? 'bg-amber-400 animate-ping' : queue.length > 0 ? 'bg-cyan-400' : 'bg-emerald-400'}`} />
                                <span>{isSyncing ? 'TRANSMITTING TO CLOUD' : queue.length > 0 ? `${queue.length} BUFFER PACKETS QUEUED` : '100% CLOUD SYNCHRONIZED'}</span>
                            </span>
                        </div>
                        <p className="text-xs sm:text-sm text-slate-400 mt-1 font-mono">
                            Google Cloud Relational Matrix • रियल-टाइम गूगल शीट्स बैकअप मॉनिटर, सीट परिवर्तन, छात्र प्रवेश व पूर्ण लेजर नियंत्रण
                        </p>
                    </div>
                </div>

                {/* Top Action Deck */}
                <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto">
                    {/* Sound FX Toggle */}
                    <button
                        onClick={toggleSound}
                        className={`p-2.5 rounded-xl border font-mono text-xs font-bold transition-all ${
                            soundEnabled
                                ? 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40'
                                : 'bg-slate-800 text-slate-400 border-slate-700'
                        }`}
                        title={soundEnabled ? 'Cyber Sound FX: Active (Click to mute)' : 'Cyber Sound FX: Muted (Click to activate)'}
                    >
                        {soundEnabled ? <Volume2 className="w-4 h-4 text-cyan-400" /> : <VolumeX className="w-4 h-4 text-slate-400" />}
                    </button>

                    {/* Terminal Stream Toggle */}
                    <button
                        onClick={() => setIsTerminalOpen(!isTerminalOpen)}
                        className={`flex items-center gap-1.5 px-3 py-2.5 rounded-xl border font-mono text-xs font-bold transition-all ${
                            isTerminalOpen 
                                ? 'bg-cyan-500/25 text-cyan-200 border-cyan-400 shadow-[0_0_15px_rgba(6,182,212,0.3)]' 
                                : 'bg-black/30 hover:bg-black/50 text-slate-300 border-white/10'
                        }`}
                    >
                        <Terminal className="w-4 h-4 text-cyan-400" />
                        <span>{isTerminalOpen ? 'HIDE TERMINAL' : 'LIVE TERMINAL'}</span>
                    </button>

                    {/* Download Full JSON Backup */}
                    <button
                        id="btn-download-full-backup"
                        onClick={handleDownloadFullBackup}
                        className="flex items-center gap-1.5 px-3 py-2.5 rounded-xl font-mono font-bold text-xs bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/30 transition-all active:scale-95 shadow-lg"
                        title="Download entire system snapshot (.json)"
                    >
                        <Download className="w-4 h-4 text-emerald-400" />
                        <span>JSON BACKUP</span>
                    </button>

                    {/* Restore Database from JSON */}
                    <label className="flex items-center gap-1.5 px-3 py-2.5 rounded-xl font-mono font-bold text-xs bg-blue-500/15 hover:bg-blue-500/25 text-blue-300 border border-blue-500/30 transition-all cursor-pointer active:scale-95 shadow-lg" title="Restore database from snapshot">
                        <Upload className="w-4 h-4 text-blue-400" />
                        <span>RESTORE</span>
                        <input type="file" accept=".json" onChange={handleRestoreBackupFile} className="hidden" />
                    </label>

                    {/* Clean Duplicates Button */}
                    <button
                        id="btn-clean-duplicates"
                        onClick={promptCleanDuplicates}
                        className="flex items-center gap-1.5 px-3 py-2.5 rounded-xl font-mono font-bold text-xs bg-indigo-500/15 hover:bg-indigo-500/25 text-indigo-300 border border-indigo-500/30 transition-all active:scale-95"
                        title="Clean duplicate or superseded queue records"
                    >
                        <Sparkles className="w-4 h-4 text-indigo-400" />
                        <span className="hidden sm:inline">DEDUPE QUEUE (डुप्लीकेट साफ)</span>
                    </button>

                    {onBack && (
                        <button
                            onClick={onBack}
                            className="px-3 py-2.5 rounded-xl font-mono font-bold text-xs bg-slate-800/80 hover:bg-slate-700 text-slate-300 border border-slate-700 transition-all"
                        >
                            BACK
                        </button>
                    )}
                </div>
            </div>

            {/* Flash Message Banner */}
            {actionMessage && (
                <div className={`p-3 rounded-xl flex items-center justify-between text-xs font-mono font-semibold animate-fadeIn border ${
                    actionMessage.type === 'success' ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40 shadow-[0_0_20px_rgba(16,185,129,0.2)]' :
                    actionMessage.type === 'error' ? 'bg-rose-500/15 text-rose-300 border-rose-500/40 shadow-[0_0_20px_rgba(244,63,94,0.2)]' :
                    'bg-cyan-500/15 text-cyan-300 border-cyan-500/40 shadow-[0_0_20px_rgba(6,182,212,0.2)]'
                }`}>
                    <div className="flex items-center gap-2">
                        {actionMessage.type === 'success' && <CheckCircle2 className="w-4 h-4 text-emerald-400" />}
                        {actionMessage.type === 'error' && <AlertTriangle className="w-4 h-4 text-rose-400" />}
                        {actionMessage.type === 'info' && <Zap className="w-4 h-4 text-cyan-400" />}
                        <span>{actionMessage.text}</span>
                    </div>
                    <button onClick={() => setActionMessage(null)} className="text-slate-400 hover:text-white px-1">✕</button>
                </div>
            )}

            {/* HERO MODULE 1: SCI-FI ORBITAL SATELLITE UPLINK RADAR & TELEMETRY */}
            <SciFiUplinkRadar 
                theme={theme}
                isSyncing={isSyncing}
                isPinging={isPinging}
                pingStatus={pingStatus}
                pingLatency={pingLatency}
                pendingQueueCount={queue.length}
                totalCoreRecords={dbStats.users + dbStats.seats + dbStats.bookings}
                onTestPing={handleTestPing}
                onForceSync={handleForceSync}
                soundEnabled={soundEnabled}
            />

            {/* MODULE 2: LIVE QUANTUM STREAM TERMINAL (COLLAPSIBLE) */}
            <SciFiLiveTerminal 
                theme={theme}
                logs={terminalLogs}
                onClear={() => setTerminalLogs([])}
                isOpen={isTerminalOpen}
                onToggleOpen={() => setIsTerminalOpen(!isTerminalOpen)}
            />

            {/* MODULE 3: TACTICAL PROTOCOL & ZERO-LOSS GUARANTEE STRIP */}
            <div className={`p-4 rounded-2xl border flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 font-mono text-xs ${
                isRoyal 
                    ? 'bg-[#001033]/60 border-[#D4AF37]/30 text-amber-200' 
                    : isLuxury
                    ? 'bg-neutral-950/60 border-amber-800/30 text-amber-200'
                    : isDark 
                    ? 'bg-[#060e24]/60 border-cyan-500/25 text-cyan-200' 
                    : 'bg-cyan-50 border-cyan-200 text-cyan-950'
            }`}>
                <div className="flex items-center gap-3">
                    <div className="p-2 rounded-xl bg-cyan-500/20 text-cyan-400 flex-shrink-0">
                        <ShieldCheck className="w-5 h-5 text-cyan-400" />
                    </div>
                    <div>
                        <span className="font-black text-sm block">
                            ✨ सिंगल-पास सिंक व नो-लॉस मेमोरी बफ़र सक्रिय (Single-Pass Quantum Integrity):
                        </span>
                        <span className="text-[11px] opacity-85">
                            प्रत्येक क्रिया तुरंत स्थानीय कैश में सुरक्षित होती है। Google Sheets में अपलोड होते ही कतार से स्वतः हट जाती है ताकि डिवाइस रैम हमेशा हल्की व तीव्र रहे।
                        </span>
                    </div>
                </div>

                {queue.length > 0 && (
                    <button
                        onClick={promptClearQueue}
                        className="px-3.5 py-2 rounded-xl text-xs font-mono font-bold bg-rose-500/20 hover:bg-rose-500/30 text-rose-300 border border-rose-500/40 flex items-center gap-1.5 transition-all flex-shrink-0 shadow-lg"
                    >
                        <Trash2 className="w-3.5 h-3.5 text-rose-400" />
                        <span>FLUSH QUEUE ({queue.length})</span>
                    </button>
                )}
            </div>

            {/* MODULE 4: WORK BREAKDOWN FILTER MATRIX (CATEGORY CHIPS) */}
            <div className="space-y-3">
                <div className="flex items-center justify-between flex-wrap gap-2">
                    <span className="text-xs font-mono font-black uppercase tracking-wider text-slate-400 flex items-center gap-2">
                        <SlidersHorizontal className="w-4 h-4 text-cyan-400" />
                        <span>कार्य अनुसार बैकअप वर्गीकरण (Tactical Operation Stream Filters)</span>
                    </span>
                    <span className="text-[11px] font-mono text-cyan-400/80">
                        {displayList.length} OPERATIONS MATCHING ACTIVE FILTER
                    </span>
                </div>

                <div className="flex items-center gap-2 overflow-x-auto pb-2 scrollbar-none">
                    {CATEGORIES.map(cat => {
                        const Icon = cat.icon;
                        const count = categoryCounts[cat.key] || 0;
                        const isSelected = selectedCategory === cat.key;
                        return (
                            <button
                                key={cat.key}
                                onClick={() => {
                                    setSelectedCategory(cat.key);
                                    playSciFiSound('click', soundEnabled);
                                }}
                                className={`flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-mono font-bold whitespace-nowrap transition-all flex-shrink-0 border ${
                                    isSelected
                                        ? isRoyal
                                            ? 'bg-[#D4AF37] text-slate-950 font-black border-[#D4AF37] shadow-[0_0_15px_rgba(212,175,55,0.4)] scale-[1.02]'
                                            : isLuxury
                                            ? 'bg-amber-500 text-black font-black border-amber-400 shadow-[0_0_15px_rgba(245,158,11,0.4)] scale-[1.02]'
                                            : 'bg-cyan-500 text-slate-950 font-black border-cyan-400 shadow-[0_0_20px_rgba(6,182,212,0.4)] scale-[1.02]'
                                        : isRoyal
                                            ? 'bg-[#001438]/60 hover:bg-[#001438] text-amber-200 border-[#D4AF37]/25'
                                            : isDark
                                            ? 'bg-black/30 hover:bg-black/50 text-slate-300 border-white/10 hover:border-cyan-500/40'
                                            : 'bg-white hover:bg-slate-100 text-slate-700 border-slate-300'
                                }`}
                            >
                                <Icon className={`w-3.5 h-3.5 ${isSelected ? 'text-black' : cat.color}`} />
                                <span>{cat.hindi}</span>
                                {count > 0 && (
                                    <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono font-black ${
                                        isSelected 
                                            ? 'bg-black text-white' 
                                            : 'bg-white/10 text-cyan-300'
                                    }`}>
                                        {count}
                                    </span>
                                )}
                            </button>
                        );
                    })}
                </div>
            </div>

            {/* MODULE 5: DUAL CHANNEL CONTROLS & SEARCH BAR */}
            <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 pt-3 border-t border-white/10">
                {/* Channel Switcher */}
                <div className="flex items-center gap-1.5 p-1 rounded-xl bg-black/40 border border-white/10 font-mono text-xs self-start">
                    <button
                        onClick={() => {
                            setActiveTab('QUEUE');
                            playSciFiSound('click', soundEnabled);
                        }}
                        className={`px-3 py-1.5 rounded-lg font-bold flex items-center gap-1.5 transition-all ${
                            activeTab === 'QUEUE'
                                ? 'bg-cyan-500 text-slate-950 font-black shadow-lg shadow-cyan-500/20'
                                : 'text-slate-400 hover:text-white'
                        }`}
                    >
                        <Clock className="w-3.5 h-3.5" />
                        <span>प्रतीक्षारत कतार (Queue: {queue.length})</span>
                    </button>
                    <button
                        onClick={() => {
                            setActiveTab('HISTORY');
                            playSciFiSound('click', soundEnabled);
                        }}
                        className={`px-3 py-1.5 rounded-lg font-bold flex items-center gap-1.5 transition-all ${
                            activeTab === 'HISTORY'
                                ? 'bg-emerald-500 text-slate-950 font-black shadow-lg shadow-emerald-500/20'
                                : 'text-slate-400 hover:text-white'
                        }`}
                    >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>सिंक इतिहास (History: {history.length})</span>
                    </button>
                </div>

                {/* Search Bar & Action Buttons */}
                <div className="flex items-center gap-2 w-full md:w-auto">
                    <div className="relative flex-1 md:w-72">
                        <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-cyan-400" />
                        <input
                            id="input-search-sync"
                            type="text"
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            placeholder="सर्च: सदस्य, सीट #, रसीद, आईडी..."
                            className={`w-full pl-8 pr-7 py-2 rounded-xl text-xs font-mono outline-none transition-all border ${
                                isRoyal
                                    ? 'bg-[#001033] border-[#D4AF37]/30 focus:border-[#D4AF37] text-amber-100 placeholder-amber-400/40'
                                    : isDark
                                    ? 'bg-black/40 border-white/10 focus:border-cyan-500 text-slate-100 placeholder-slate-500'
                                    : 'bg-white border-slate-300 focus:border-cyan-500 text-slate-900 placeholder-slate-400'
                            }`}
                        />
                        {searchQuery && (
                            <button onClick={() => setSearchQuery('')} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white text-xs font-mono">
                                ✕
                            </button>
                        )}
                    </div>

                    <button
                        onClick={handleExportCSV}
                        className="p-2 rounded-xl border bg-black/30 hover:bg-black/50 text-slate-300 border-white/10 hover:border-emerald-500/40 transition-all"
                        title="Export current table to CSV format"
                    >
                        <FileText className="w-4 h-4 text-emerald-400" />
                    </button>

                    {activeTab === 'HISTORY' && history.length > 0 && (
                        <button
                            onClick={promptClearHistory}
                            className="p-2 rounded-xl border bg-black/30 hover:bg-rose-500/20 text-rose-400 border-white/10 hover:border-rose-500/40 transition-all"
                            title="Clear sync history"
                        >
                            <Trash2 className="w-4 h-4" />
                        </button>
                    )}
                </div>
            </div>

            {/* MODULE 6: TACTICAL SCI-FI OPERATION CARDS LIST */}
            <div className="space-y-3">
                {displayList.length === 0 ? (
                    <div className={`p-10 sm:p-14 text-center rounded-3xl border border-dashed font-mono ${
                        isDark ? 'border-white/10 bg-black/20' : 'border-slate-300 bg-white'
                    }`}>
                        <div className="w-14 h-14 rounded-2xl bg-cyan-500/10 border border-cyan-500/30 text-cyan-400 flex items-center justify-center mx-auto mb-3 shadow-[0_0_20px_rgba(6,182,212,0.2)]">
                            <CloudCheck className="w-7 h-7 text-cyan-400" />
                        </div>
                        <h3 className="text-base font-black text-slate-200 uppercase tracking-wider">
                            {activeTab === 'QUEUE' ? 'Uplink Queue Buffer is 100% Clear' : 'No Sync History In Buffer'}
                        </h3>
                        <p className="text-xs text-slate-400 max-w-md mx-auto mt-1.5 leading-relaxed">
                            {activeTab === 'QUEUE'
                                ? 'सभी हालिया बदलाव Google Sheets में सफलतापूर्वक अपलोड हो चुके हैं। नो-लॉस नीति के अंतर्गत सफल रिकॉर्ड स्वतः मेमोरी से साफ़ कर दिए जाते हैं।'
                                : 'जब भी कोई नया सीट परिवर्तन या सदस्यता प्रविष्टि होगी, वह यहां लाइव रिकॉर्ड के रूप में प्रदर्शित होगी।'}
                        </p>
                    </div>
                ) : (
                    displayList.map((item, idx) => {
                        const catConfig = CATEGORIES.find(c => c.key === item.workCategory) || CATEGORIES[0];
                        const Icon = catConfig.icon;
                        const isPending = item.status === 'PENDING' || !item.status;
                        const isInProgress = item.status === 'IN_PROGRESS';
                        const isCompleted = item.status === 'COMPLETED';
                        const isFailed = item.status === 'FAILED' || (item.retryCount && item.retryCount > 0);

                        const idMap = getSheetIdMapping(item.sheetName, item.details, item.payload);
                        return (
                            <div
                                key={item.id || idx}
                                onClick={() => {
                                    setSelectedItem(item);
                                    playSciFiSound('click', soundEnabled);
                                }}
                                className={`group relative p-3.5 sm:p-4 rounded-2xl border transition-all duration-200 cursor-pointer select-none ${cardBgClass} ${
                                    selectedItem?.id === item.id ? 'ring-2 ring-cyan-400 shadow-[0_0_25px_rgba(6,182,212,0.25)]' : ''
                                }`}
                            >
                                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                    {/* Left: Icon & Operation Metadata */}
                                    <div className="flex items-start gap-3 flex-1 min-w-0">
                                        <div className={`p-2.5 rounded-xl flex items-center justify-center flex-shrink-0 mt-0.5 ${catConfig.bg} ${catConfig.color} border border-white/10 shadow-md`}>
                                            <Icon className="w-5 h-5" />
                                        </div>

                                        <div className="flex-1 min-w-0 font-mono">
                                            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 text-[10px]">
                                                <span className={`px-2 py-0.5 rounded-md font-black tracking-wider uppercase ${catConfig.bg} ${catConfig.color} border border-white/5`}>
                                                    [{catConfig.code}] {catConfig.hindi}
                                                </span>
                                                <span className="text-amber-400 font-bold bg-amber-500/10 px-1.5 py-0.5 rounded border border-amber-500/20">
                                                    Sheet: #{idMap.targetSheet}
                                                </span>
                                                <span className="text-cyan-300 font-bold bg-cyan-500/10 px-1.5 py-0.5 rounded border border-cyan-500/20">
                                                    Match Key: {idMap.primaryKey} → {idMap.identifierValue}
                                                </span>
                                                {item.retryCount > 0 && (
                                                    <span className="px-1.5 py-0.2 rounded text-[9px] font-black bg-rose-500/20 text-rose-300 border border-rose-500/30">
                                                        RETRY #{item.retryCount}
                                                    </span>
                                                )}
                                            </div>

                                            <h4 className="text-xs sm:text-sm font-bold text-slate-100 mt-1 truncate">
                                                {item.hindiTitle || item.title || `Record #${item.id}`}
                                            </h4>

                                            <p className="text-[11px] text-slate-400 mt-0.5 truncate font-sans">
                                                {item.description || item.title}
                                            </p>
                                        </div>
                                    </div>

                                    {/* Right: Status & Actions */}
                                    <div className="flex items-center justify-between sm:justify-end gap-3 self-end sm:self-center font-mono">
                                        <div className="text-right">
                                            <div className="flex items-center justify-end gap-1.5">
                                                <span className={`w-2 h-2 rounded-full ${
                                                    isInProgress ? 'bg-amber-400 animate-ping' :
                                                    isPending ? 'bg-cyan-400 animate-pulse' :
                                                    isCompleted ? 'bg-emerald-400' :
                                                    'bg-rose-400'
                                                }`} />
                                                <span className={`text-[10px] font-black uppercase tracking-wider ${
                                                    isInProgress ? 'text-amber-400' :
                                                    isPending ? 'text-cyan-400' :
                                                    isCompleted ? 'text-emerald-400' :
                                                    'text-rose-400'
                                                }`}>
                                                    {isInProgress ? 'TRANSMITTING' : isPending ? 'QUEUED' : isCompleted ? 'SYNCHRONIZED' : 'RETRY NEEDED'}
                                                </span>
                                            </div>

                                            <span className="text-[10px] text-slate-500 block mt-0.5">
                                                {new Date(item.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                                            </span>
                                        </div>

                                        <button
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                setSelectedItem(item);
                                                playSciFiSound('click', soundEnabled);
                                            }}
                                            className="px-2.5 py-1.5 rounded-lg text-xs font-bold bg-white/5 hover:bg-white/10 text-cyan-300 border border-white/10 transition-all flex items-center gap-1 flex-shrink-0"
                                            title="Inspect payload & telemetry"
                                        >
                                            <span>INSPECT</span>
                                            <ArrowUpRight className="w-3 h-3 text-cyan-400" />
                                        </button>

                                        {/* Direct Delete from Queue */}
                                        {activeTab === 'QUEUE' && (
                                            <button
                                                onClick={(e) => promptDeleteItem(item, e)}
                                                className="p-1.5 rounded-lg text-xs font-bold bg-rose-500/10 text-rose-400 hover:bg-rose-500/20 border border-rose-500/20 transition-all flex-shrink-0"
                                                title="कतार से हटाएं (Purge from queue)"
                                            >
                                                <Trash2 className="w-3.5 h-3.5" />
                                            </button>
                                        )}
                                    </div>
                                </div>
                            </div>
                        );
                    })
                )}
            </div>

            {/* HOLOGRAPHIC CYBER RECORD INSPECTOR MODAL */}
            {selectedItem && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/85 backdrop-blur-md animate-fadeIn">
                    <div 
                        onClick={(e) => e.stopPropagation()}
                        className={`w-full max-w-2xl max-h-[90vh] flex flex-col rounded-3xl border shadow-2xl overflow-hidden transition-all font-mono ${containerThemeClasses}`}
                    >
                        {/* Modal Header */}
                        <div className="flex items-center justify-between p-4 sm:p-5 border-b border-white/10 bg-black/40">
                            <div className="flex items-center gap-3">
                                <div className="p-2.5 rounded-xl bg-cyan-500/15 text-cyan-400 border border-cyan-500/30">
                                    <Radio className="w-5 h-5 text-cyan-400" />
                                </div>
                                <div>
                                    <div className="flex items-center gap-2">
                                        <h3 className="text-base sm:text-lg font-black tracking-tight uppercase">
                                            {selectedItem.hindiTitle || selectedItem.title || 'Packet Telemetry'}
                                        </h3>
                                        <span className="text-[10px] px-2 py-0.5 rounded bg-cyan-500/10 text-cyan-400 border border-cyan-500/30">
                                            HEX: 0x{selectedItem.id ? selectedItem.id.slice(-6).toUpperCase() : '0000'}
                                        </span>
                                    </div>
                                    <span className="text-xs text-slate-400">
                                        TRANSACTION ID: {selectedItem.id}
                                    </span>
                                </div>
                            </div>
                            <button
                                onClick={() => setSelectedItem(null)}
                                className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-white/10 transition-all text-sm font-bold"
                            >
                                ✕
                            </button>
                        </div>

                        {/* Modal Body */}
                        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4 text-xs">
                            {/* Human Summary */}
                            <div className="p-4 rounded-2xl bg-black/30 border border-white/10">
                                <span className="text-[10px] font-black uppercase tracking-wider text-cyan-400 block mb-1">
                                    कार्य का पूर्ण विवरण (Packet Purpose)
                                </span>
                                <p className="text-sm font-sans font-semibold text-slate-200 leading-relaxed">
                                    {selectedItem.description || selectedItem.title}
                                </p>
                            </div>

                            {/* Google Sheets Primary Key Relational Identification Box */}
                            {(() => {
                                const idMap = getSheetIdMapping(selectedItem.sheetName, selectedItem.details, selectedItem.payload);
                                return (
                                    <div className="p-4 rounded-2xl bg-emerald-950/20 border border-emerald-500/30 space-y-2.5">
                                        <div className="flex items-center justify-between">
                                            <span className="text-[11px] font-black uppercase tracking-wider text-emerald-400 flex items-center gap-1.5">
                                                <Database className="w-3.5 h-3.5" />
                                                <span>Google Sheets Relational ID Identifier (शीट मिलान पहचान)</span>
                                            </span>
                                            <span className="text-[10px] px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 font-bold border border-emerald-500/40">
                                                Target: #{idMap.targetSheet}
                                            </span>
                                        </div>

                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                                            <div className="p-2.5 rounded-xl bg-black/40 border border-white/10">
                                                <span className="text-[10px] text-slate-400 block">Primary Match Key (पहचान स्तंभ):</span>
                                                <span className="font-bold text-amber-300 block">{idMap.matchColumn}</span>
                                            </div>
                                            <div className="p-2.5 rounded-xl bg-black/40 border border-white/10">
                                                <span className="text-[10px] text-slate-400 block">Unique Match Value (अद्वितीय मान):</span>
                                                <span className="font-bold text-cyan-300 block font-mono truncate">{idMap.identifierValue}</span>
                                            </div>
                                        </div>

                                        <p className="text-[11px] text-emerald-200/80 font-sans leading-relaxed">
                                            💡 {idMap.desc}
                                        </p>
                                    </div>
                                );
                            })()}

                            {/* Properties Grid */}
                            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                                <div className="p-3 rounded-xl bg-black/30 border border-white/10 space-y-0.5">
                                    <span className="text-[10px] text-slate-400 block uppercase">Work Category</span>
                                    <span className="text-xs font-black text-cyan-400 block">{selectedItem.workCategory || 'GENERAL'}</span>
                                </div>

                                <div className="p-3 rounded-xl bg-black/30 border border-white/10 space-y-0.5">
                                    <span className="text-[10px] text-slate-400 block uppercase">Target Sheet</span>
                                    <span className="text-xs font-black text-amber-400 block">{selectedItem.sheetName || selectedItem.payload?.sheetName || 'N/A'}</span>
                                </div>

                                <div className="p-3 rounded-xl bg-black/30 border border-white/10 space-y-0.5">
                                    <span className="text-[10px] text-slate-400 block uppercase">Status</span>
                                    <span className={`text-xs font-black block ${selectedItem.status === 'COMPLETED' ? 'text-emerald-400' : 'text-cyan-400'}`}>
                                        {selectedItem.status || 'PENDING'}
                                    </span>
                                </div>

                                <div className="p-3 rounded-xl bg-black/30 border border-white/10 space-y-0.5">
                                    <span className="text-[10px] text-slate-400 block uppercase">Timestamp</span>
                                    <span className="text-[11px] text-slate-300 block">
                                        {new Date(selectedItem.timestamp).toLocaleString()}
                                    </span>
                                </div>

                                <div className="p-3 rounded-xl bg-black/30 border border-white/10 space-y-0.5">
                                    <span className="text-[10px] text-slate-400 block uppercase">Action Type</span>
                                    <span className="text-xs font-black text-purple-400 block">{selectedItem.action}</span>
                                </div>

                                <div className="p-3 rounded-xl bg-black/30 border border-white/10 space-y-0.5">
                                    <span className="text-[10px] text-slate-400 block uppercase">Retries</span>
                                    <span className="text-xs font-black text-slate-300 block">{selectedItem.retryCount || 0}</span>
                                </div>
                            </div>

                            {/* Extracted Fields */}
                            {selectedItem.details && Object.keys(selectedItem.details).length > 0 && (
                                <div className="p-4 rounded-2xl bg-black/30 border border-white/10 space-y-2">
                                    <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 block">
                                        Decoded Packet Entities
                                    </span>
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                        {Object.entries(selectedItem.details).map(([key, val]) => (
                                            <div key={key} className="flex items-center justify-between p-2 rounded-lg bg-black/40 border border-white/5">
                                                <span className="text-slate-400 capitalize">{key.replace(/([A-Z])/g, ' $1')}:</span>
                                                <span className="font-bold text-slate-200 truncate max-w-[200px]">
                                                    {typeof val === 'object' ? JSON.stringify(val) : String(val || 'N/A')}
                                                </span>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )}

                            {/* Raw JSON Payload */}
                            <div className="p-4 rounded-2xl bg-black/30 border border-white/10 space-y-2">
                                <div className="flex items-center justify-between">
                                    <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                                        Raw Network Payload (JSON)
                                    </span>
                                    <button
                                        onClick={() => handleCopyPayload(selectedItem.payload)}
                                        className="flex items-center gap-1 text-[11px] font-bold text-cyan-400 hover:text-cyan-300"
                                    >
                                        {copiedPayload ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                                        <span>{copiedPayload ? 'COPIED!' : 'COPY JSON'}</span>
                                    </button>
                                </div>
                                <pre className="p-3 rounded-xl bg-black text-[11px] text-cyan-300 overflow-x-auto border border-white/10 max-h-48 scrollbar-thin">
                                    {JSON.stringify(selectedItem.payload, null, 2)}
                                </pre>
                            </div>
                        </div>

                        {/* Modal Footer */}
                        <div className="p-4 border-t border-white/10 bg-black/40 flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                                {activeTab === 'QUEUE' && (
                                    <button
                                        onClick={() => handleRetryItem(selectedItem.id)}
                                        className="px-3 py-2 rounded-xl text-xs font-bold bg-cyan-500/20 text-cyan-300 border border-cyan-500/30 hover:bg-cyan-500/30 transition-all flex items-center gap-1.5"
                                    >
                                        <RefreshCw className="w-3.5 h-3.5" />
                                        <span>RETRY PACKET</span>
                                    </button>
                                )}
                                {activeTab === 'QUEUE' && (
                                    <button
                                        onClick={() => promptDeleteItem(selectedItem)}
                                        className="px-3 py-2 rounded-xl text-xs font-bold bg-rose-500/20 text-rose-300 border border-rose-500/30 hover:bg-rose-500/30 transition-all flex items-center gap-1.5"
                                    >
                                        <Trash2 className="w-3.5 h-3.5" />
                                        <span>PURGE PACKET</span>
                                    </button>
                                )}
                            </div>

                            <button
                                onClick={() => setSelectedItem(null)}
                                className="px-4 py-2 rounded-xl text-xs font-bold bg-white/10 hover:bg-white/20 text-white transition-all"
                            >
                                CLOSE (बंद करें)
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* CONFIRMATION MODAL */}
            {confirmDialog && (
                <div
                    onClick={() => setConfirmDialog(null)}
                    className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-4 bg-slate-950/75 backdrop-blur-md animate-fadeIn"
                >
                    <div 
                        onClick={(e) => e.stopPropagation()}
                        className={`w-full max-w-md rounded-3xl border shadow-2xl p-6 transition-all font-mono ${containerThemeClasses}`}
                    >
                        <div className="flex items-center gap-3 mb-4">
                            <div className={`p-3 rounded-2xl ${
                                confirmDialog.type === 'DELETE_SINGLE' || confirmDialog.type === 'CLEAR_QUEUE' 
                                    ? 'bg-rose-500/20 text-rose-400 border border-rose-500/40 shadow-[0_0_20px_rgba(244,63,94,0.3)]' 
                                    : 'bg-indigo-500/20 text-indigo-400 border border-indigo-500/40 shadow-[0_0_20px_rgba(99,102,241,0.3)]'
                            }`}>
                                <AlertTriangle className="w-6 h-6" />
                            </div>
                            <div>
                                <h3 className="text-base font-black uppercase tracking-tight">
                                    {confirmDialog.hindiTitle}
                                </h3>
                                <span className="text-xs text-slate-400">
                                    {confirmDialog.title}
                                </span>
                            </div>
                        </div>

                        {confirmDialog.itemDetails && (
                            <div className="p-3.5 rounded-2xl bg-black/30 border border-white/10 mb-4 text-xs space-y-1.5">
                                <div className="flex justify-between">
                                    <span className="text-slate-400">Record:</span>
                                    <span className="font-bold text-slate-200">{confirmDialog.itemDetails.title}</span>
                                </div>
                                <div className="flex justify-between">
                                    <span className="text-slate-400">Target Table:</span>
                                    <span className="font-bold text-cyan-400">{confirmDialog.itemDetails.target}</span>
                                </div>
                                <div className="flex justify-between">
                                    <span className="text-slate-400">Transaction ID:</span>
                                    <span className="text-slate-500 font-mono">{confirmDialog.itemDetails.id}</span>
                                </div>
                            </div>
                        )}

                        <p className="text-xs sm:text-sm font-sans font-medium opacity-90 leading-relaxed mb-6">
                            {confirmDialog.hindiMessage}
                        </p>

                        <div className="flex items-center gap-3">
                            <button
                                onClick={() => setConfirmDialog(null)}
                                className="flex-1 py-2.5 px-4 rounded-xl text-xs font-bold bg-white/10 hover:bg-white/20 text-slate-200 border border-white/10 transition-all"
                            >
                                रद्द करें (CANCEL)
                            </button>
                            <button
                                onClick={() => {
                                    const action = confirmDialog.onConfirm;
                                    setConfirmDialog(null);
                                    action();
                                }}
                                className={`flex-1 py-2.5 px-4 rounded-xl text-xs font-black shadow-xl transition-all active:scale-95 ${
                                    confirmDialog.type === 'DELETE_SINGLE' || confirmDialog.type === 'CLEAR_QUEUE'
                                        ? 'bg-gradient-to-r from-rose-600 to-red-700 hover:from-rose-500 hover:to-red-600 text-white shadow-rose-600/30'
                                        : 'bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-500 hover:to-blue-500 text-white shadow-indigo-600/30'
                                }`}
                            >
                                {confirmDialog.type === 'DELETE_SINGLE' ? 'हाँ, हटाएं (DELETE)' : confirmDialog.type === 'CLEAR_QUEUE' ? 'कतार खाली करें (PURGE)' : 'स्वीकार करें (CONFIRM)'}
                            </button>
                        </div>
                    </div>
                </div>
            )}

        </div>
    );
};

export default BackupSyncHub;
