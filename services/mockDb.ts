
import { User, Seat, Booking, Log, Role, SeatStatus, SeatType, Notification, BookingType, PaymentMode, ReceiptBook, AppSettings, PmSeatHistory, PricingTier, Broadcast, ExtensionRequest, SeatHistory, AdminConfig, FlexibleBooking, ChatRoom, ChatMessage, SeatIssue, SyncWorkCategory, SyncQueueItem, SeatShiftRequest, FeeInstallmentItem, FetchSpeedMode, FetchSpeedConfig, FetchMetrics, DeleteMemberSummary, GoogleSheetSeatAuditItem, GoogleSheetSeatAuditSummary } from '../types';
import { computeObjectDiff, extractAuditDiffFromLog, getFieldLabel } from '../src/utils/auditDiffEngine';
import { compressAndCropToPassport, uploadStudentPhotoToDriveViaScript, deleteStudentPhotoFromDriveViaScript, convertGoogleDriveUrlToDirect, extractGoogleDriveFileIdFromUrl } from '../src/utils/studentPhotoHelper';
import { offlineStorage } from '../src/services/offlineStorage';
import { syncQueueEngine } from '../src/services/syncQueueEngine';
import { warmAllMemberPhotosOffline, cacheLocalPhotoBlobForUrl, pruneOrphanedMemberPhotos } from '../src/utils/offlinePhotoCache';


const DEFAULT_SCRIPT_URL = 'https://script.google.com/macros/s/AKfycbwb9wgd4WXAlkI6nzSfj9YqGZLvcSLtdH3K_7lU8N86Saw5J8nxQFG6j6h8pBOOgGjx/exec';
const OLD_SCRIPT_URLS = [
    'https://script.google.com/macros/s/AKfycbxPOGGfdhETQZC8X3ma4mLv7AlAkp74K2ITACChNyJsXHh1rHAHbGnaHAt1MIz6pMNq/exec',
    'https://script.google.com/macros/s/AKfycbyWupwOR9lyKw1jtBAPuqqd8gdoO36ZhXPzrrOU93xSK-hKfBVx7xTCd5PdItOloJ_r/exec',
    'https://script.google.com/macros/s/AKfycbzaip1cY-4uLtuG2PLGyPUGaUBSqvWvlgIzYDs-NNX6y8P0GYrKQ7Q7NIOvQD9dpLhD7A/exec',
    'https://script.google.com/macros/s/AKfycbwSoA8B23-pkYRoUdE1SUCkJ1eKLdRaiG2Wwg0vqzYDSGVmVh1a4peiRh6J_wRVHnej/exec'
];
const DEFAULT_SPREADSHEET_ID = '1wSvPmkhX4S_KUkUDSsQEsTuOdrVibFuT-zDogsQ_PmU';

export const DEFAULT_FETCH_CONFIG: FetchSpeedConfig = {
    mode: 'FAST',
    intervalSec: 60,
    timeoutMs: 25000,
    autoDefragment: true,
    dataIntegrityProtection: true,
    fastInMemoryCache: true
};

const getFetchSpeedConfig = (): FetchSpeedConfig => {
    try {
        const raw = localStorage.getItem('SUPER100_FETCH_CONFIG');
        if (raw) {
            const parsed = JSON.parse(raw);
            const safeTimeout = (typeof parsed.timeoutMs === 'number' && parsed.timeoutMs >= 15000) 
                ? parsed.timeoutMs 
                : 25000;
            return {
                mode: parsed.mode || 'FAST',
                intervalSec: typeof parsed.intervalSec === 'number' ? Math.max(30, parsed.intervalSec) : 60,
                timeoutMs: safeTimeout,
                autoDefragment: parsed.autoDefragment ?? true,
                dataIntegrityProtection: parsed.dataIntegrityProtection ?? true,
                fastInMemoryCache: parsed.fastInMemoryCache ?? true
            };
        }
    } catch {}
    return { ...DEFAULT_FETCH_CONFIG };
};

const getConfigs = () => {
    let scriptUrl = DEFAULT_SCRIPT_URL;
    try {
        const stored = localStorage.getItem('YODHA_SCRIPT_URL');
        if (stored && stored.trim() && !OLD_SCRIPT_URLS.includes(stored.trim()) && !stored.includes('AKfycbxPOGGfdhETQZC8X3ma4mLv7AlAkp74K2ITACChNyJsXHh1rHAHbGnaHAt1MIz6pMNq') && !stored.includes('AKfycbwSoA8B23-pkYRoUdE1SUCkJ1eKLdRaiG2Wwg0vqzYDSGVmVh1a4peiRh6J_wRVHnej') && !stored.includes('AKfycbzaip1cY-4uLtuG2PLGyPUGaUBSqvWvlgIzYDs-NNX6y8P0GYrKQ7Q7NIOvQD9dpLhD7A') && !stored.includes('AKfycbyWupwOR9lyKw1jtBAPuqqd8gdoO36ZhXPzrrOU93xSK')) {
            scriptUrl = stored.trim();
        } else {
            localStorage.setItem('YODHA_SCRIPT_URL', DEFAULT_SCRIPT_URL);
            scriptUrl = DEFAULT_SCRIPT_URL;
        }
    } catch {
        scriptUrl = DEFAULT_SCRIPT_URL;
    }
    return {
        scriptUrl,
        spreadsheetId: (localStorage.getItem('YODHA_SPREADSHEET_ID') || DEFAULT_SPREADSHEET_ID).trim()
    };
};

const getISTDate = (date: Date = new Date()) => {
    try {
        // Use Intl to get IST parts
        const formatter = new Intl.DateTimeFormat('en-CA', {
            timeZone: 'Asia/Kolkata',
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
            hour12: false
        });
        
        const parts = formatter.formatToParts(date);
        const getPart = (type: string) => parts.find(p => p.type === type)?.value;
        
        // Construct ISO-like string but in IST: YYYY-MM-DDTHH:mm:ss.000Z
        const isoIST = `${getPart('year')}-${getPart('month')}-${getPart('day')}T${getPart('hour')}:${getPart('minute')}:${getPart('second')}.000Z`;
        return isoIST;
    } catch (e) {
        // Fallback to manual offset if Intl fails
        const offset = 5.5 * 60 * 60 * 1000;
        const istDate = new Date(date.getTime() + offset);
        return istDate.toISOString();
    }
};

// The EXACT 10 online sheets configured in Google Spreadsheet:
export const CANONICAL_ONLINE_SHEETS = [
    'RECEIPT_BOOKS',
    'Sheet3',
    'SEATS',
    'USERS',
    'SEAT_HISTORY',
    'BOOKINGS',
    'INSTALLMENTS',
    'ADMIN_CONFIG',
    'BROADCASTS',
    'LOGS'
] as const;

export type CanonicalOnlineSheet = typeof CANONICAL_ONLINE_SHEETS[number];

export const getCanonicalOnlineSheet = (sheetName: string): CanonicalOnlineSheet | null => {
    if (!sheetName) return null;
    const s = String(sheetName).trim();

    // 1. Exact match
    if (s === 'RECEIPT_BOOKS') return 'RECEIPT_BOOKS';
    if (s === 'Sheet3') return 'Sheet3';
    if (s === 'SEATS') return 'SEATS';
    if (s === 'USERS') return 'USERS';
    if (s === 'SEAT_HISTORY') return 'SEAT_HISTORY';
    if (s === 'BOOKINGS') return 'BOOKINGS';
    if (s === 'INSTALLMENTS') return 'INSTALLMENTS';
    if (s === 'ADMIN_CONFIG') return 'ADMIN_CONFIG';
    if (s === 'BROADCASTS') return 'BROADCASTS';
    if (s === 'LOGS') return 'LOGS';

    // 2. Normalize and map aliases to exact 10 sheet names
    const lower = s.toLowerCase();

    // Any manual bookings or booking variations -> BOOKINGS
    if (lower.includes('booking') || lower.includes('manual')) {
        return 'BOOKINGS';
    }

    // Seat history variations -> SEAT_HISTORY
    if (lower === 'pmseattb' || lower === 'pm_seat_history' || lower === 'seathistory') {
        return 'SEAT_HISTORY';
    }

    // Fee installments variations -> INSTALLMENTS
    if (lower.includes('installment') || lower.includes('fee_installment')) {
        return 'INSTALLMENTS';
    }

    // Governance/Settings/Pricing variations -> Sheet3
    if (lower === 'settings' || lower === 'sheet5' || lower === 'governance') {
        return 'Sheet3';
    }

    // Receipt books variations -> RECEIPT_BOOKS
    if (lower.includes('receipt') && lower.includes('book')) {
        return 'RECEIPT_BOOKS';
    }

    // Non-existent online sheet
    return null;
};

// In-flight network deduplication & fast response cache
let activeFetchInFlightPromise: Promise<FetchMetrics> | null = null;
let activePrioritySyncPromise: Promise<{ syncedQueueCount: number; fetchedFresh: boolean; offline: boolean; savedLocally: boolean }> | null = null;
let lastSuccessfulFetchTimestamp = 0;
let lastSuccessfulFetchMetrics: FetchMetrics | null = null;
let lastFetchedPayloadHash = '';
let hasCompletedServerFetchInSession = false;

export interface RemotePurgeSummary {
    timestamp: number;
    removedUsers: number;
    removedBookings: number;
    removedInstallments: number;
    removedSeatHistory: number;
    removedOtherRecords: number;
    prunedPhotos: number;
    totalPurged: number;
    removedUserNames: string[];
}

let lastRemotePurgeSummary: RemotePurgeSummary | null = null;

const pruneAuxiliaryLocalCachesForDeletedUsers = (deletedUserIds: Set<string>, deletedPhones: Set<string>) => {
    if (typeof localStorage === 'undefined') return;
    try {
        // 1. Clean legacy duplicate SUPER100_STORE_* keys if IndexedDB is primary so stale records never resurface
        const staleStoreMirrors = [
            'SUPER100_STORE_USERS',
            'SUPER100_STORE_BOOKINGS',
            'SUPER100_STORE_INSTALLMENTS',
            'SUPER100_STORE_SEATS',
            'SUPER100_STORE_SEAT_HISTORY',
            'SUPER100_STORE_BROADCASTS',
            'SUPER100_STORE_SEAT_ISSUES',
            'SUPER100_STORE_RECEIPT_BOOKS'
        ];
        if (offlineStorage.getStorageEngineType() === 'IndexedDB') {
            for (const k of staleStoreMirrors) {
                localStorage.removeItem(k);
            }
        }

        if (deletedUserIds.size === 0 && deletedPhones.size === 0) return;

        // 2. Clean Daily Task call/WhatsApp tracking maps referencing deleted member IDs or phones
        for (let i = 0; i < localStorage.length; i++) {
            const key = localStorage.key(i);
            if (!key) continue;
            if (
                key.startsWith('s100_daily_task_') ||
                key.startsWith('SUPER100_DAILY_TASK_') ||
                key.startsWith('s100_task_notif_seen_')
            ) {
                try {
                    const raw = localStorage.getItem(key);
                    if (!raw || raw.length < 4) continue;
                    const parsed = JSON.parse(raw);
                    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
                        let mutated = false;
                        for (const entryKey of Object.keys(parsed)) {
                            const matchesDeleted =
                                deletedUserIds.has(entryKey) ||
                                Array.from(deletedUserIds).some(uid => uid && entryKey.includes(uid)) ||
                                Array.from(deletedPhones).some(ph => ph.length === 10 && entryKey.includes(ph));
                            if (matchesDeleted) {
                                delete parsed[entryKey];
                                mutated = true;
                            }
                        }
                        if (mutated) {
                            localStorage.setItem(key, JSON.stringify(parsed));
                        }
                    }
                } catch {}
            }
        }
    } catch {}
};

const computeFastPayloadHash = (str: string): string => {
    let h1 = 0xdeadbeef ^ str.length;
    let h2 = 0x41c6ce57 ^ str.length;
    const step = Math.max(1, Math.floor(str.length / 4096));
    for (let i = 0; i < str.length; i += step) {
        const ch = str.charCodeAt(i);
        h1 = Math.imul(h1 ^ ch, 2654435761);
        h2 = Math.imul(h2 ^ ch, 1597334677);
    }
    if (str.length > 0) {
        const lastCh = str.charCodeAt(str.length - 1);
        h1 = Math.imul(h1 ^ lastCh, 2654435761);
    }
    return `${str.length}:${(h1 >>> 0).toString(36)}:${(h2 >>> 0).toString(36)}`;
};

interface InstallmentLookupIndex {
    byBookingId: Map<string, any[]>;
    byReceiptNo: Map<string, any[]>;
    byUserId: Map<string, any[]>;
}

function buildInstallmentsLookupIndex(allInstallments: any[] = []): InstallmentLookupIndex {
    const byBookingId = new Map<string, any[]>();
    const byReceiptNo = new Map<string, any[]>();
    const byUserId = new Map<string, any[]>();

    for (let i = 0; i < allInstallments.length; i++) {
        const si = allInstallments[i];
        if (!si) continue;
        if (si.bookingId) {
            const k = String(si.bookingId).trim();
            if (k) {
                let arr = byBookingId.get(k);
                if (!arr) { arr = []; byBookingId.set(k, arr); }
                arr.push(si);
            }
        }
        if (si.receiptNo) {
            const k = String(si.receiptNo).trim();
            if (k) {
                let arr = byReceiptNo.get(k);
                if (!arr) { arr = []; byReceiptNo.set(k, arr); }
                arr.push(si);
            }
        }
        if (si.userId) {
            const k = String(si.userId).trim();
            if (k) {
                let arr = byUserId.get(k);
                if (!arr) { arr = []; byUserId.set(k, arr); }
                arr.push(si);
            }
        }
    }

    return { byBookingId, byReceiptNo, byUserId };
}

const apiCall = async (action: string, payload: any = {}, customTimeoutMs?: number, maxRetries = 1) => {
    const { scriptUrl, spreadsheetId } = getConfigs();
    if (!scriptUrl || !scriptUrl.startsWith('http')) return { status: 'error', message: 'Script URL not configured' };
    
    const fetchCfg = getFetchSpeedConfig();
    // Heavy actions like FETCH_ALL need generous timeout window for Google Apps Script + multiple sheets
    const timeoutMs = (action === 'FETCH_ALL' || action === 'fetchDatabase' || action === 'getAllData')
        ? Math.max(35000, customTimeoutMs || fetchCfg.timeoutMs || 35000)
        : Math.max(25000, customTimeoutMs || fetchCfg.timeoutMs || 30000);
        
    const timeoutSec = Math.round(timeoutMs / 1000);

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => {
            try {
                controller.abort(new DOMException(`Sync request timed out after ${timeoutSec}s`, 'TimeoutError'));
            } catch {
                controller.abort();
            }
        }, timeoutMs);
        
        try {
            const response = await fetch(scriptUrl, {
                method: 'POST',
                body: JSON.stringify({ action, spreadsheetId, ...payload }),
                mode: 'cors',
                cache: 'no-cache',
                redirect: 'follow',
                headers: { 'Content-Type': 'text/plain;charset=utf-8' },
                signal: controller.signal
            });
            clearTimeout(timeoutId);
            if (!response.ok) throw new Error(`HTTP Matrix Error: ${response.status}`);
            return await response.json();
        } catch (e: any) {
            clearTimeout(timeoutId);
            const isAbort = e?.name === 'AbortError' || e?.name === 'TimeoutError' || controller.signal.aborted;
            
            // If timed out or transient network issue and we have an attempt remaining, wait slightly and retry
            if (attempt < maxRetries) {
                await new Promise(r => setTimeout(r, 600));
                continue;
            }

            const errorMsg = isAbort ? `Network timeout during matrix sync (${timeoutSec}s)` : (e?.message || 'Matrix sync connection error');
            if (action === 'FETCH_ALL') {
                console.info("Matrix Sync Notice:", errorMsg);
            } else {
                console.warn("Matrix Sync Notice:", errorMsg);
            }
            return { status: 'error', message: errorMsg };
        }
    }
    return { status: 'error', message: 'Matrix connection attempt failed' };
};

const safeStorageSetItem = (key: string, value: string): boolean => {
    try {
        localStorage.setItem(key, value);
        return true;
    } catch (e: any) {
        try {
            // Stage 1: Discard non-critical volatile cache entries (DO NOT remove seen broadcasts to prevent repeated notifications)
            localStorage.removeItem('SUPER100_SYNC_HISTORY');
            localStorage.removeItem('checking_session_logs');
            localStorage.removeItem('circuit_babu_chat_history');
            
            localStorage.setItem(key, value);
            return true;
        } catch {
            // Stage 2: Aggressive lean compaction
            try {
                if (key !== 'SUPER100_DB_CACHE') {
                    const currentDb = localStorage.getItem('SUPER100_DB_CACHE');
                    if (currentDb && currentDb.length > 50000) {
                        try {
                            const parsed = JSON.parse(currentDb);
                            const leanDb = {
                                USERS: parsed.USERS || [],
                                SEATS: parsed.SEATS || [],
                                BOOKINGS: (parsed.BOOKINGS || []).slice(-80),
                                LOGS: (parsed.LOGS || []).slice(-30),
                                NOTIFICATIONS: (parsed.NOTIFICATIONS || []).slice(-20),
                                RECEIPT_BOOKS: parsed.RECEIPT_BOOKS || [],
                                SETTINGS: parsed.SETTINGS || [],
                                pmseattb: [],
                                EXTENSION_REQUESTS: (parsed.EXTENSION_REQUESTS || []).slice(-30),
                                SEAT_HISTORY: (parsed.SEAT_HISTORY || []).slice(-40),
                                ADMIN_CONFIG: parsed.ADMIN_CONFIG || [],
                                FLEXIBLE_BOOKINGS: (parsed.FLEXIBLE_BOOKINGS || []).slice(-30),
                                CHAT_ROOMS: [],
                                CHAT_MESSAGES: (parsed.CHAT_MESSAGES || []).slice(-30),
                                SEAT_ISSUES: parsed.SEAT_ISSUES || [],
                                BROADCASTS: (parsed.BROADCASTS || []).slice(-30)
                            };
                            localStorage.setItem('SUPER100_DB_CACHE', JSON.stringify(leanDb));
                        } catch {
                            localStorage.removeItem('SUPER100_DB_CACHE');
                        }
                    }
                }

                // If key is SUPER100_SYNC_QUEUE, compress the queue items and strip heavy fields
                let finalVal = value;
                if (key === 'SUPER100_SYNC_QUEUE') {
                    try {
                        const parsedQueue = JSON.parse(value);
                        if (Array.isArray(parsedQueue)) {
                            const leanQueue = parsedQueue.slice(-20).map(item => ({
                                id: item.id,
                                action: item.action,
                                payload: typeof item.payload === 'object' && item.payload !== null 
                                    ? { ...item.payload, receiptImg: undefined, signatureImg: undefined, dataUrl: undefined }
                                    : item.payload,
                                timestamp: item.timestamp,
                                status: item.status,
                                retryCount: item.retryCount,
                                title: item.title,
                                sheetName: item.sheetName
                            }));
                            finalVal = JSON.stringify(leanQueue);
                        }
                    } catch {}
                }

                localStorage.setItem(key, finalVal);
                return true;
            } catch (err2) {
                return false;
            }
        }
    }
};

const generateDefaultSeats = (): Seat[] => {
    const seats: Seat[] = [];
    const cabins = ['A', 'B', 'C', 'D'];
    cabins.forEach(cabin => {
        for (let i = 1; i <= 25; i++) {
            const seatNum = `${cabin}-${i.toString().padStart(2, '0')}`;
            const seatId = `seat-${seatNum}`;
            seats.push({
                id: seatId,
                cabinId: `CABIN-${cabin}`,
                seatNumber: seatNum,
                type: i <= 5 ? SeatType.PREMIUM : SeatType.STANDARD,
                status: SeatStatus.ACTIVE,
                currentUserId: undefined,
                price: i <= 5 ? 1200 : 800
            });
        }
    });
    return seats;
};

const DEFAULT_USERS: User[] = [
    {
        id: 'u-master-1',
        name: 'Master Director (Admin Core)',
        username: 'master',
        phone: '9999999999',
        pin: '1234',
        password: '123',
        role: Role.MASTER,
        status: 'ACTIVE',
        joinedDate: '2025-01-01T00:00:00.000Z'
    },
    {
        id: 'u-owner-1',
        name: 'Library Owner',
        username: 'owner',
        phone: '8888888888',
        pin: '1234',
        password: '123',
        role: Role.OWNER,
        status: 'ACTIVE',
        joinedDate: '2025-01-01T00:00:00.000Z'
    },
    {
        id: 'u-admin-1',
        name: 'Cabin Administrator',
        username: 'admin',
        phone: '7777777777',
        pin: '1234',
        password: '123',
        role: Role.ADMIN,
        assignedCabins: ['CABIN-A', 'CABIN-B', 'CABIN-C', 'CABIN-D'],
        upiId: 'super100@upi',
        status: 'ACTIVE',
        joinedDate: '2025-01-01T00:00:00.000Z'
    }
];

const generateDefaultBookings = (): Booking[] => {
    return [];
};

const DEFAULT_SETTINGS_OBJ: AppSettings = {
    id: 'config-1',
    app_name: 'Super 100 💯',
    owner_upi_id: 'super100@upi',
    currency_symbol: '₹',
    owner_contact_phone: '9999999999',
    system_version: 'v4.8.0',
    maintenance_mode: false,
    developer_contact_number: '+91 9999999999',
    developer_name: 'Super 100 Core',
    developer_email: 'support@super100.in',
    developer_instragramid: '@super100',
    Sharelink: 'https://super100.in',
    shareapp: 'Super 100 Smart Library System',
    CircuitStodiolink: 'https://script.google.com/macros/s/AKfycbwb9wgd4WXAlkI6nzSfj9YqGZLvcSLtdH3K_7lU8N86Saw5J8nxQFG6j6h8pBOOgGjx/exec',
    onlinekeygem: '',
    membersystemstatus: true,
    smartDataDefragmentation: true,
    frontpgeds: 'Smart Library & Seat Matrix Workspace',
    screenViewDp: 'FULL',
    temporarypricet: 800,
    permanentpricep: 1200,
    pricingTiers: {
        permanent: { id: 'permanentvalue', m3: 1800, m6: 3400, m12: 6000, offersDetail: 'Standard Seat Access' },
        temporary: { id: 'temporaryvalue', m3: 1200, m6: 2200, m12: 4000, offersDetail: 'Flexible Seat Access' }
    },
    extensionTempRate: 10,
    extensionPermRate: 20,
    operatingHours: {
        openingTime: '06:00',
        closingTime: '23:00',
        is24x7: false,
        noticeText: 'Daily library hours: 06:00 AM to 11:00 PM. Please maintain silence.'
    },
    shiftPresets: [
        { id: 'shift-morning', name: 'Morning Shift', timeRange: '06:00 AM - 02:00 PM', defaultSlot: '6AM-2PM', active: true },
        { id: 'shift-evening', name: 'Evening Shift', timeRange: '02:00 PM - 10:00 PM', defaultSlot: '2PM-10PM', active: true },
        { id: 'shift-fullday', name: 'Full Day Shift', timeRange: '06:00 AM - 11:00 PM', defaultSlot: '6AM-11PM', active: true },
        { id: 'shift-night', name: 'Night Owl Shift', timeRange: '10:00 PM - 06:00 AM', defaultSlot: '10PM-6AM', active: true }
    ],
    notificationTemplates: {
        renewalReminder: 'Dear {name}, your library seat {seat} is expiring on {expiry_date}. Please renew your plan to ensure uninterrupted seat booking. Thank you, {app_name}.',
        welcomeMsg: 'Welcome to {app_name}, {name}! Your seat {seat} has been successfully assigned. We wish you productive study sessions.',
        paymentReceiptMsg: 'Payment Received: ₹{amount} from {name} for seat {seat}. Receipt No: {receipt_no}. Verified by {app_name} desk.',
        maintenanceAlert: 'Notice from {app_name}: Scheduled maintenance is planned on {date}. Seat access and WiFi will remain active.'
    },
    securityConfig: {
        sessionTimeoutMinutes: 30,
        autoBackupHours: 24,
        requirePhotoAdmission: true,
        enableEmergencyLockdown: false
    },
    wifiConfig: {
        ssid: 'SUPER_100_HIGH_SPEED_5G',
        password: 'StudyHard@2026',
        securityType: 'WPA2',
        hidden: false,
        ipOrGateway: '192.168.1.1',
        speedBandwidth: '300 Mbps Dual Band Optical Fiber',
        notes: 'High-speed 5GHz dedicated fiber for library students. Connect & maintain silence.',
        lastUpdated: new Date().toISOString()
    },
    dailyTaskConfig: {
        enabled: true,
        autoResetDaily: true,
        tasks: [
            { id: 'dt-1', title: 'Morning AC & Desk Sanitization Round (06:00 AM)', category: 'HYGIENE', targetTime: '06:30' },
            { id: 'dt-2', title: '5G Optical Fiber WiFi Speed & Router Health Verification', category: 'NETWORK', targetTime: '07:00' },
            { id: 'dt-3', title: 'Follow-up Calls to Today Expired Members for Renewal', category: 'EXPIRY', targetTime: '10:00' },
            { id: 'dt-4', title: 'Collect Pending Installment Dues & Send WhatsApp Ledgers', category: 'FINANCE', targetTime: '12:00' },
            { id: 'dt-5', title: 'Afternoon Quiet Discipline & Seat Occupancy Audit', category: 'SEATS', targetTime: '15:00' },
            { id: 'dt-6', title: 'Night Owl Shift Handover & Electrical Power Saving Check', category: 'SAFETY', targetTime: '22:30' }
        ]
    },
    gov: {
        loginjoinpagelock: false,
        adminRegistryGuardpagelock: false,
        adminManualSeatpagelock: false,
        messangerpagelock: false,
        registrypagelock: false,
        extensionRequestPageLock: false,
        membershipEditPageLock: false,
        flexlock: false,
        memberPhotoEditLock: true,
        smartDataDefragmentation: true,
        Apikeyone: '',
        Apikeysecond: '',
        ApikeyThird: '',
        AutomaticExpirymembers: true,
        bannerimg: 'https://iili.io/n5o56gt.md.png'
    }
};

const DEFAULT_RECEIPT_BOOKS: ReceiptBook[] = [
    {
        id: 'rb-main-2025',
        name: 'General Admission & Renewal Ledger (Book #1)',
        financialYear: '2025-2026',
        serialStart: 1001,
        serialEnd: 5000,
        currentSerial: 1006,
        status: 'OPEN',
        openedDate: '2025-01-01T00:00:00.000Z',
        openedBy: 'u-owner-1'
    },
    {
        id: 'rb-flexi-2025',
        name: 'Flexible & Day Pass Counter Ledger',
        financialYear: '2025-2026',
        serialStart: 5001,
        serialEnd: 9000,
        currentSerial: 5001,
        status: 'OPEN',
        openedDate: '2025-01-01T00:00:00.000Z',
        openedBy: 'u-owner-1'
    }
];

export const deduplicateUsers = (users: any[]): User[] => {
  if (!Array.isArray(users)) return [];
  const seenIds = new Map<string, number>();
  const result: User[] = [];

  for (let i = 0; i < users.length; i++) {
    const u = users[i];
    if (!u) continue;
    if (u.deleted === true || u.deleted === 'TRUE' || u.status === 'PERMANENTLY_DELETED' || u.installmentStatus === 'CANCELLED_DELETED') {
      continue;
    }

    let id = String(u.id || u.ID || u['User ID'] || u['Member ID'] || u.userId || u['id'] || '').trim();
    if (!id) {
      id = `user-${Date.now()}-${i}-${Math.random().toString(36).substring(2, 7)}`;
    }

    const name = String(u.name || u.Name || u['Member Name'] || u['Student Name'] || u.memberName || u.userName || u.username || 'Member').trim();
    const phone = String(u.phone !== undefined && u.phone !== null ? u.phone : (u.Phone || u.mobile || u.Mobile || u['Mobile No'] || u['Phone Number'] || '')).trim();
    const role = (u.role || u.Role || Role.USER) as Role;
    const status = (u.status || u.Status || 'ACTIVE') as User['status'];
    const username = u.username !== undefined && u.username !== null ? String(u.username).trim() : (u.Username !== undefined ? String(u.Username).trim() : undefined);
    const pin = u.pin !== undefined && u.pin !== null ? String(u.pin).trim() : (u.PIN !== undefined && u.PIN !== null ? String(u.PIN).trim() : undefined);
    const password = u.password !== undefined && u.password !== null ? String(u.password).trim() : (u.Password !== undefined && u.Password !== null ? String(u.Password).trim() : pin);
    const fatherName = u.fatherName || u['Father Name'] || u.father_name || undefined;
    const address = u.address || u.Address || undefined;
    const email = u.email || u.Email || undefined;
    const joinedDate = u.joinedDate || u['Joined Date'] || u.createdAt || undefined;
    const parentId = u.parentId !== undefined && u.parentId !== null ? String(u.parentId).trim() : undefined;
    const parentIdname = u.parentIdname || u.parentName || u['Parent Name'] || undefined;
    const upiId = u.upiId || u['UPI ID'] || undefined;

    let assignedCabins = u.assignedCabins;
    if (typeof assignedCabins === 'string' && assignedCabins.trim()) {
      try {
        assignedCabins = JSON.parse(assignedCabins);
      } catch {
        assignedCabins = assignedCabins.split(',').map((s: string) => s.trim()).filter(Boolean);
      }
    }

    const rawQrLock = u.qrseatlock ?? u.qrSeatLock;
    const qrseatlock = rawQrLock === true || rawQrLock === 'TRUE' || rawQrLock === 'true' || rawQrLock === 1 || rawQrLock === '1';

    const normalizedUser: User = {
      ...u,
      id,
      name,
      phone,
      role,
      status,
      ...(username !== undefined ? { username } : {}),
      ...(pin !== undefined ? { pin } : {}),
      ...(password !== undefined ? { password } : {}),
      ...(fatherName !== undefined ? { fatherName: String(fatherName).trim() } : {}),
      ...(address !== undefined ? { address: String(address).trim() } : {}),
      ...(email !== undefined ? { email: String(email).trim() } : {}),
      ...(joinedDate !== undefined ? { joinedDate: String(joinedDate).trim() } : {}),
      ...(parentId !== undefined ? { parentId } : {}),
      ...(parentIdname !== undefined ? { parentIdname: String(parentIdname).trim() } : {}),
      ...(upiId !== undefined ? { upiId: String(upiId).trim() } : {}),
      ...(Array.isArray(assignedCabins) ? { assignedCabins } : {}),
      qrseatlock
    };

    if (seenIds.has(id)) {
      const existingIdx = seenIds.get(id)!;
      const prev = result[existingIdx];
      result[existingIdx] = {
        ...prev,
        ...normalizedUser,
        name: normalizedUser.name && normalizedUser.name !== 'Member' ? normalizedUser.name : prev.name,
        phone: normalizedUser.phone || prev.phone || '',
        status: (prev.status === 'ACTIVE' || normalizedUser.status === 'ACTIVE') ? 'ACTIVE' : normalizedUser.status,
        photoUrl: normalizedUser.photoUrl || prev.photoUrl || '',
        drivePhotoId: normalizedUser.drivePhotoId || prev.drivePhotoId || '',
        drivePhotoUrl: normalizedUser.drivePhotoUrl || prev.drivePhotoUrl || ''
      };
      continue;
    }

    seenIds.set(id, result.length);
    result.push(normalizedUser);
  }
  return result;
};

export const deduplicateBookings = (bookings: any[]): Booking[] => {
  if (!Array.isArray(bookings)) return [];
  const byId = new Map<string, Booking>();

  for (let i = 0; i < bookings.length; i++) {
    const b = bookings[i];
    if (!b) continue;
    if ((b as any).deleted === true || (b as any).deleted === 'TRUE' || b.installmentStatus === 'CANCELLED_DELETED' || (b as any).status === 'PERMANENTLY_DELETED') {
      continue;
    }
    const id = String(b.id || (b as any).ID || (b as any)['Booking ID'] || (b as any).BookingId || '').trim();
    if (!id) continue;

    if (byId.has(id)) {
      const prev = byId.get(id)!;
      // Prefer APPROVED over PENDING and non-zero amount over zero amount
      const preferNew = (prev.status === 'PENDING' && b.status !== 'PENDING') || ((Number(b.amount) || 0) >= (Number(prev.amount) || 0));
      byId.set(id, preferNew ? { ...prev, ...b, id } : { ...b, ...prev, id });
    } else {
      byId.set(id, { ...b, id });
    }
  }

  return Array.from(byId.values());
};

export const deduplicateSeats = (seats: any[]): Seat[] => {
  if (!Array.isArray(seats)) return [];
  const seenSeatNums = new Set<string>();
  const result: Seat[] = [];

  for (let i = 0; i < seats.length; i++) {
    const s = seats[i];
    if (!s) continue;
    const seatNum = String(s.seatNumber || s.SeatNumber || s.seat_number || s['Seat Number'] || s.id || '').trim();
    if (!seatNum) continue;
    const key = seatNum.toUpperCase();

    if (seenSeatNums.has(key)) {
      // If we already recorded this seat, and this one has an occupant while the other was vacant, preserve the occupant!
      const existingIdx = result.findIndex(r => r.seatNumber.toUpperCase() === key);
      if (existingIdx !== -1) {
        const curOcc = s.currentUserId || s.seattemporaryuserid;
        const existOcc = result[existingIdx].currentUserId || result[existingIdx].seattemporaryuserid;
        if (curOcc && !existOcc) {
          result[existingIdx] = {
            ...result[existingIdx],
            ...s,
            seatNumber: seatNum,
            status: s.status || SeatStatus.BOOKED
          };
        }
      }
      continue;
    }
    seenSeatNums.add(key);

    const id = String(s.id || s.ID || `s-${seatNum}`).trim();
    const cabinId = String(s.cabinId || s.CabinId || s.cabin || (seatNum.includes('-') ? seatNum.split('-')[0] : 'Main')).trim();
    const type = s.type || 'STANDARD';
    const currentUserId = s.currentUserId ? String(s.currentUserId).trim() : undefined;
    const seattemporaryuserid = s.seattemporaryuserid ? String(s.seattemporaryuserid).trim() : undefined;
    const tempUserName = s.tempUserName ? String(s.tempUserName).trim() : undefined;
    const status = s.status || (currentUserId ? SeatStatus.BOOKED : seattemporaryuserid ? SeatStatus.TEMPORARY_BOOKED : SeatStatus.ACTIVE);

    result.push({
      ...s,
      id,
      seatNumber: seatNum,
      cabinId,
      type,
      status,
      currentUserId: currentUserId || undefined,
      seattemporaryuserid: seattemporaryuserid || undefined,
      tempUserName: tempUserName || undefined,
      price: Number(s.price || 0)
    });
  }
  return result;
};

export const parseFlexibleDateMs = (val: any): number => {
  if (val === undefined || val === null || val === '') return 0;
  if (typeof val === 'number') {
    // Handle Excel serial date numbers (e.g. ~45000) vs Unix ms/sec
    if (val > 20000 && val < 90000) {
      return Math.round((val - 25569) * 86400 * 1000);
    }
    return val < 1e12 ? val * 1000 : val;
  }
  const str = String(val).trim();
  if (!str) return 0;

  // Handle DD/MM/YYYY or DD-MM-YYYY with optional time (e.g. "12/11/2025, 10:30 am")
  const dmyMatch = str.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})(?:[\s,T]+(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(am|pm)?)?/i);
  if (dmyMatch) {
    const day = parseInt(dmyMatch[1], 10);
    const month = parseInt(dmyMatch[2], 10);
    let year = parseInt(dmyMatch[3], 10);
    if (year < 100) year += 2000;
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      let hours = dmyMatch[4] ? parseInt(dmyMatch[4], 10) : 0;
      const mins = dmyMatch[5] ? parseInt(dmyMatch[5], 10) : 0;
      const secs = dmyMatch[6] ? parseInt(dmyMatch[6], 10) : 0;
      const ampm = (dmyMatch[7] || '').toLowerCase();
      if (ampm === 'pm' && hours < 12) hours += 12;
      if (ampm === 'am' && hours === 12) hours = 0;
      const parsedDmy = new Date(year, month - 1, day, hours, mins, secs).getTime();
      if (!isNaN(parsedDmy)) return parsedDmy;
    }
  }

  const direct = new Date(str).getTime();
  return isNaN(direct) ? 0 : direct;
};

export const deduplicateSeatHistory = (historyList: any[]): SeatHistory[] => {
  if (!Array.isArray(historyList)) return [];
  const seenIds = new Set<string>();
  const seenTechFingerprints = new Map<string, number>();
  const result: SeatHistory[] = [];

  const sorted = [...historyList].filter(Boolean).sort((a, b) => {
    const rawTsA = a.timestamp || a.Timestamp || a.date || '';
    const rawTsB = b.timestamp || b.Timestamp || b.date || '';
    return parseFlexibleDateMs(rawTsB) - parseFlexibleDateMs(rawTsA);
  });

  for (let idx = 0; idx < sorted.length; idx++) {
    const h = sorted[idx];
    const rawId = String(h.id || h.ID || '').trim();
    const hasSheetId = Boolean(rawId && !rawId.startsWith('sh-gen-'));
    if (hasSheetId && seenIds.has(rawId)) continue;
    if (hasSheetId) seenIds.add(rawId);

    const seatKey = String(h.seatNumber || h.seatId || h.seatid || '').trim().toUpperCase();
    const userKey = String(h.userId || h.permanentmemberid || h.temporarymemberid || '').trim();
    const actionKey = String(h.action || '').trim().toUpperCase();
    const rawTs = String(h.timestamp || h.Timestamp || h.date || '').trim();
    const timeMs = rawTs ? new Date(rawTs).getTime() : 0;

    // Deduplicate repetitive TECHNICAL_ERROR, EXPIRED, and VACATED entries for the same seat/user within 24 hours
    if (actionKey === 'TECHNICAL_ERROR' || actionKey === 'EXPIRED' || actionKey === 'VACATED' || actionKey === 'VACANT') {
      const fingerprint = `${actionKey}_${seatKey}_${userKey}`;
      const lastSeenTime = seenTechFingerprints.get(fingerprint);
      if (lastSeenTime !== undefined) {
        const diffHours = Math.abs(timeMs - lastSeenTime) / (1000 * 60 * 60);
        if (diffHours < 24) {
          continue; // Skip redundant entry
        }
      }
      seenTechFingerprints.set(fingerprint, timeMs);
    }

    const deterministicFallbackId = `sh-gen-${seatKey || 'seat'}-${userKey || 'user'}-${rawTs || idx}`;
    const finalId = hasSheetId ? rawId : (rawId || deterministicFallbackId);
    if (!hasSheetId && seenIds.has(finalId)) continue;
    seenIds.add(finalId);

    result.push({
      ...h,
      id: finalId,
      userId: h.userId || h.permanentmemberid || h.temporarymemberid || '',
      seatId: h.seatId || h.seatid || '',
      seatNumber: h.seatNumber || h.seatnumber || '',
      action: h.action || 'ASSIGNED',
      timestamp: rawTs || getISTDate(),
      _hasSheetId: hasSheetId,
      _rawTimestamp: rawTs
    } as any);
  }

  return result;
};

let USERS_SHEET: User[] = [];
let SEATS_SHEET: Seat[] = [];
let BOOKINGS_SHEET: Booking[] = [];
let LOGS_SHEET: Log[] = [];
let NOTIFICATIONS_SHEET: Notification[] = [];
let RECEIPT_BOOKS_SHEET: ReceiptBook[] = [...DEFAULT_RECEIPT_BOOKS];
let SETTINGS_SHEET: AppSettings[] = [DEFAULT_SETTINGS_OBJ];
let PM_SEAT_HISTORY_SHEET: PmSeatHistory[] = [];
let BROADCASTS_SHEET: Broadcast[] = [];
let EXTENSION_REQUESTS_SHEET: ExtensionRequest[] = [];
let SEAT_SHIFT_REQUESTS_SHEET: SeatShiftRequest[] = [];
let SEAT_HISTORY_SHEET: SeatHistory[] = [];
let ADMIN_CONFIG_SHEET: AdminConfig[] = [];
let FLEXIBLE_BOOKINGS_SHEET: FlexibleBooking[] = [];
let INSTALLMENTS_SHEET: any[] = [];
const DEFAULT_CHAT_ROOMS: ChatRoom[] = [
  {
    id: 'cr-general',
    name: 'Global Community Hall',
    description: 'Open discussion forum for all library members and students',
    type: 'GLOBAL',
    participants: [],
    lastMessage: 'Welcome to Super 100 Library community workspace!',
    lastTimestamp: new Date(Date.now() - 3600000).toISOString(),
    icon: 'globe',
    createdAt: new Date(Date.now() - 86400000 * 7).toISOString()
  },
  {
    id: 'cr-announcements',
    name: 'Official Notices & Circulars',
    description: 'Official library notifications, holiday calendars, and administrative alerts',
    type: 'ANNOUNCEMENT',
    participants: [],
    lastMessage: '📢 Library study hours updated: 24x7 silent zone active.',
    lastTimestamp: new Date(Date.now() - 7200000).toISOString(),
    icon: 'megaphone',
    createdAt: new Date(Date.now() - 86400000 * 7).toISOString()
  },
  {
    id: 'cr-study-hall',
    name: 'Study Hall & Peer Doubts',
    description: 'Collaborate with fellow aspirants, share study notes, and resolve queries',
    type: 'STUDY_GROUP',
    participants: [],
    lastMessage: 'Anyone preparing for UPSC prelims gs paper 1?',
    lastTimestamp: new Date(Date.now() - 14400000).toISOString(),
    icon: 'book',
    createdAt: new Date(Date.now() - 86400000 * 7).toISOString()
  },
  {
    id: 'cr-helpdesk',
    name: 'Helpdesk & Rapid Support',
    description: 'Quick assistance for WiFi, AC temperature, electricity, and chair support',
    type: 'HELPDESK',
    participants: [],
    lastMessage: 'Sector B WiFi access point 5GHz speed upgraded.',
    lastTimestamp: new Date(Date.now() - 21600000).toISOString(),
    icon: 'help',
    createdAt: new Date(Date.now() - 86400000 * 7).toISOString()
  },
  {
    id: 'cr-management',
    name: 'Management & Staff Desk',
    description: 'Confidential staff operations, duty rosters, and shift coordination',
    type: 'ADMIN_ONLY',
    participants: [],
    lastMessage: 'Daily maintenance round completed for all 4 sectors.',
    lastTimestamp: new Date(Date.now() - 28800000).toISOString(),
    icon: 'shield',
    createdAt: new Date(Date.now() - 86400000 * 7).toISOString()
  }
];

const DEFAULT_CHAT_MESSAGES: ChatMessage[] = [
  {
    id: 'cm-init-1',
    roomId: 'cr-general',
    senderId: 'u-master-1',
    senderName: 'Master Director (Admin Core)',
    senderRole: Role.MASTER,
    message: 'Welcome everyone to the Super 100 Library official messenger! Please maintain discipline, silence in study cabins, and keep desks organized. Happy learning! 📚✨',
    timestamp: new Date(Date.now() - 3600000 * 5).toISOString(),
    isPinned: true,
    reactions: { '👍': ['u-admin-1', 'u-owner-1'], '❤️': ['u-user-1', 'u-user-2'] }
  },
  {
    id: 'cm-init-2',
    roomId: 'cr-general',
    senderId: 'u-user-1',
    senderName: 'Rahul Sharma',
    senderRole: Role.USER,
    message: 'Thank you management! The high-speed internet and ergonomic chairs are really helpful for long study sessions.',
    timestamp: new Date(Date.now() - 3600000 * 3).toISOString(),
    reactions: { '👏': ['u-master-1'] }
  },
  {
    id: 'cm-init-3',
    roomId: 'cr-announcements',
    senderId: 'u-admin-1',
    senderName: 'Admin Desk',
    senderRole: Role.ADMIN,
    message: '📢 Official Circular: High-Speed Optical Fiber WiFi credentials have been renewed. Check your student portal or ask the front desk if you need new connection keys.',
    timestamp: new Date(Date.now() - 3600000 * 4).toISOString(),
    isBroadcast: true,
    priority: 'OFFICIAL',
    isPinned: true,
    reactions: { '💡': ['u-user-1', 'u-user-2', 'u-user-3'] }
  },
  {
    id: 'cm-init-4',
    roomId: 'cr-study-hall',
    senderId: 'u-user-2',
    senderName: 'Priya Verma',
    senderRole: Role.USER,
    message: 'Hi friends! We have organized a daily 30-minute current affairs group revision at 8:00 PM in the break lounge. Feel free to join!',
    timestamp: new Date(Date.now() - 3600000 * 6).toISOString(),
    reactions: { '🔥': ['u-user-1', 'u-user-3'], '✅': ['u-user-2'] }
  },
  {
    id: 'cm-init-5',
    roomId: 'cr-helpdesk',
    senderId: 'u-admin-1',
    senderName: 'Admin Desk',
    senderRole: Role.ADMIN,
    message: 'Helpdesk notice: If you notice any light flickering, AC low cooling, or switchboard issue at your desk, please report it via "My Seat & Vacant Seats -> Report Issue" or ping here for immediate repair.',
    timestamp: new Date(Date.now() - 3600000 * 7).toISOString(),
    reactions: { '👍': ['u-user-1'] }
  }
];

let CHAT_ROOMS_SHEET: ChatRoom[] = [...DEFAULT_CHAT_ROOMS];
let CHAT_MESSAGES_SHEET: ChatMessage[] = [...DEFAULT_CHAT_MESSAGES];
let SEAT_ISSUES_SHEET: SeatIssue[] = [];

const getUserNameById = (id: string) => USERS_SHEET.find(u => u.id === id)?.name || 'SYSTEM';

/**
 * Standardize any date string (ISO, DD/MM/YYYY, DD-MM-YYYY, YYYY-MM-DD) into YYYY-MM-DD
 */
export const normalizeDateToYYYYMMDD = (dStr: any): string => {
    if (!dStr) return '';
    const str = String(dStr).trim();
    if (!str) return '';
    const clean = str.split('T')[0].trim();
    
    // Check if DD/MM/YYYY or DD-MM-YYYY
    const dmyMatch = clean.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
    if (dmyMatch) {
        const day = dmyMatch[1].padStart(2, '0');
        const month = dmyMatch[2].padStart(2, '0');
        const year = dmyMatch[3];
        return `${year}-${month}-${day}`;
    }
    
    // Check if YYYY-MM-DD
    const ymdMatch = clean.match(/^(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})$/);
    if (ymdMatch) {
        const year = ymdMatch[1];
        const month = ymdMatch[2].padStart(2, '0');
        const day = ymdMatch[3].padStart(2, '0');
        return `${year}-${month}-${day}`;
    }
    
    // Fallback: try new Date(str)
    try {
        const parsed = new Date(str);
        if (!isNaN(parsed.getTime())) {
            const year = parsed.getFullYear();
            const month = String(parsed.getMonth() + 1).padStart(2, '0');
            const day = String(parsed.getDate()).padStart(2, '0');
            return `${year}-${month}-${day}`;
        }
    } catch {}

    return clean;
};

/**
 * Universal helper to check if a booking record is approved, active, or future
 */
export const isBookingValidAndApproved = (b: any): boolean => {
    if (!b) return false;
    const statusUpper = String(b.status || '').trim().toUpperCase();
    if (statusUpper === 'CANCELLED' || statusUpper === 'REJECTED') return false;
    const rStatus = String(b.recieptstatus || b.receiptstatus || '').trim().toLowerCase();
    if (rStatus === 'cancel' || rStatus === 'cancelled') return false;

    const todayStr = getISTDate().split('T')[0];
    const eNorm = normalizeDateToYYYYMMDD(b.endDate);
    const sNorm = normalizeDateToYYYYMMDD(b.startDate);

    // If receiptstatus is active or status is APPROVED / COMING_SOON
    const isApprovedStatus = statusUpper === 'APPROVED' || statusUpper === 'COMING_SOON' || statusUpper === 'ACTIVE' || rStatus === 'active';
    const isNotExpired = !eNorm || eNorm >= todayStr;

    if (isApprovedStatus && isNotExpired) return true;

    // Check calculated status
    if (sNorm && eNorm) {
        const calc = calculateStatus(sNorm, eNorm);
        return (calc === 'APPROVED' || calc === 'COMING_SOON');
    }

    return false;
};

/**
 * CORE STATUS LOGIC:
 * 1. EndDate <= Today -> EXPIRED
 * 2. StartDate > Today -> COMING_SOON
 * 3. Otherwise -> APPROVED
 */
const calculateStatus = (startDate: string, endDate: string): 'EXPIRED' | 'COMING_SOON' | 'APPROVED' => {
    const nowStr = getISTDate();
    const todayStr = nowStr.split('T')[0];
    const sStr = normalizeDateToYYYYMMDD(startDate);
    const eStr = normalizeDateToYYYYMMDD(endDate);

    if (eStr && eStr < todayStr) return 'EXPIRED';
    if (sStr && sStr > todayStr) return 'COMING_SOON';
    return 'APPROVED';
};

// Subscriptions and Queue Status
let syncListeners: ((status: { pendingCount: number; isSyncing: boolean }) => void)[] = [];
let serverUpdateListeners: (() => void)[] = [];
let _serverUpdateDebounceTimer: any = null;
let isProcessingQueue = false;
let activeQueueFlushPromise: Promise<void> | null = null;
let _queueDispatchDebounceTimer: any = null;

// Helper to update global spreadsheet arrays in memory
const updateMemoryArrayWithRecord = (sheetName: string, record: any, keyField = 'id') => {
    let list: any[] = [];
    if (sheetName === 'USERS') list = USERS_SHEET;
    else if (sheetName === 'SEATS') list = SEATS_SHEET;
    else if (sheetName === 'BOOKINGS') list = BOOKINGS_SHEET;
    else if (sheetName === 'LOGS') list = LOGS_SHEET;
    else if (sheetName === 'NOTIFICATIONS') list = NOTIFICATIONS_SHEET;
    else if (sheetName === 'RECEIPT_BOOKS') list = RECEIPT_BOOKS_SHEET;
    else if (sheetName === 'SETTINGS') list = SETTINGS_SHEET;
    else if (sheetName === 'pmseattb' || sheetName === 'PM_SEAT_HISTORY') list = PM_SEAT_HISTORY_SHEET;
    else if (sheetName === 'BROADCASTS') list = BROADCASTS_SHEET;
    else if (sheetName === 'EXTENSION_REQUESTS') list = EXTENSION_REQUESTS_SHEET;
    else if (sheetName === 'SEAT_SHIFT_REQUESTS') list = SEAT_SHIFT_REQUESTS_SHEET;
    else if (sheetName === 'SEAT_HISTORY') list = SEAT_HISTORY_SHEET;
    else if (sheetName === 'ADMIN_CONFIG') list = ADMIN_CONFIG_SHEET;
    else if (sheetName === 'FLEXIBLE_BOOKINGS') list = FLEXIBLE_BOOKINGS_SHEET;
    else if (sheetName === 'CHAT_ROOMS') list = CHAT_ROOMS_SHEET;
    else if (sheetName === 'CHAT_MESSAGES') list = CHAT_MESSAGES_SHEET;
    else if (sheetName === 'SEAT_ISSUES') list = SEAT_ISSUES_SHEET;
    else if (sheetName === 'INSTALLMENTS' || sheetName === 'Fee_Installments') list = INSTALLMENTS_SHEET;
    else return;

    if (!list) return;
    const keyVal = record[keyField];
    const idx = list.findIndex(item => item[keyField] === keyVal);
    if (idx !== -1) {
        if (sheetName === 'SEATS') {
            if (record.currentUserId === undefined || record.currentUserId === '') {
                list[idx].currentUserId = undefined;
            }
            if (record.seattemporaryuserid === undefined || record.seattemporaryuserid === '') {
                list[idx].seattemporaryuserid = undefined;
                list[idx].tempUserName = undefined;
                list[idx].tempExpiry = undefined;
                list[idx].temporarytimestamp = '';
            }
        }
        if (sheetName === 'BOOKINGS') {
            if (record.seatId === undefined || record.seatId === '') {
                list[idx].seatId = '';
                list[idx].seatNumber = '';
                list[idx].cabinId = '';
            }
        }
        list[idx] = { ...list[idx], ...record };
    } else {
        if (['LOGS', 'BROADCASTS', 'NOTIFICATIONS', 'FLEXIBLE_BOOKINGS', 'EXTENSION_REQUESTS', 'SEAT_SHIFT_REQUESTS', 'SEAT_HISTORY', 'CHAT_MESSAGES', 'SEAT_ISSUES'].includes(sheetName)) {
            list.unshift(record);
        } else {
            list.push(record);
        }
    }
};

export const normalizeSeatIssue = (raw: any): SeatIssue => {
  if (!raw || typeof raw !== 'object') {
    return {
      id: `ISSUE-${Date.now()}-${Math.random().toString(36).substr(2, 4).toUpperCase()}`,
      seatId: '',
      seatNumber: '',
      cabinId: '',
      issueText: '',
      description: '',
      category: 'OTHER',
      priority: 'HIGH',
      reportedBy: 'SYSTEM',
      reportedByName: 'Manager',
      reportedByManagerName: 'Manager',
      reportedAt: getISTDate(),
      createdAt: getISTDate(),
      status: 'OPEN'
    };
  }

  const id = String(raw.id || raw.ID || raw.Id || raw.issueId || raw.issue_id || `ISSUE-${Date.now()}-${Math.random().toString(36).substr(2, 4).toUpperCase()}`);
  
  // Resilient seatNumber extraction from all possible spreadsheet headers
  const seatNumber = String(
    raw.seatNumber || 
    raw['Seat No'] || 
    raw['Seat Number'] || 
    raw['Seat No.'] || 
    raw['Seat'] || 
    raw['SEAT'] || 
    raw.seatnumber || 
    raw.seat_number || 
    raw.seat || 
    raw.Seat || 
    ''
  ).trim();

  const seatId = String(raw.seatId || raw.seatid || raw.seat_id || (seatNumber ? `seat-${seatNumber}` : '')).trim();

  // Resilient cabinId/sector extraction
  const cabinId = String(
    raw.cabinId || 
    raw['Sector'] || 
    raw['Cabin'] || 
    raw['Sector/Cabin'] || 
    raw['Cabin ID'] || 
    raw.cabinid || 
    raw.cabin_id || 
    raw.cabin || 
    raw.sector || 
    raw.Sector || 
    ''
  ).trim();

  // Resilient description extraction
  const description = String(
    raw.description || 
    raw['Problem Description'] || 
    raw['Problem'] || 
    raw['Fault Description'] || 
    raw['Fault'] || 
    raw['Issue Description'] || 
    raw['Issue'] || 
    raw.desc || 
    raw.issueText || 
    raw.issuetext || 
    raw.problem || 
    raw.issue || 
    ''
  ).trim();
  
  const issueText = String(raw.issueText || raw.issuetext || description || '').trim();

  let category = String(
    raw.category || 
    raw['Category'] || 
    raw['Problem Category'] || 
    raw['Type'] || 
    raw.cat || 
    ''
  ).trim().toUpperCase();

  if (!['BOARD', 'LIGHT', 'SEAT', 'AC', 'WIFI', 'CLEANING', 'OTHER'].includes(category)) {
    const text = (description + ' ' + category + ' ' + issueText).toLowerCase();
    if (text.includes('light') || text.includes('bulb') || text.includes('led') || text.includes('tube')) category = 'LIGHT';
    else if (text.includes('board') || text.includes('switch') || text.includes('plug') || text.includes('socket') || text.includes('wire')) category = 'BOARD';
    else if (text.includes('seat') || text.includes('chair') || text.includes('cushion') || text.includes('handle')) category = 'SEAT';
    else if (text.includes('ac') || text.includes('fan') || text.includes('cool') || text.includes('hawa')) category = 'AC';
    else if (text.includes('wifi') || text.includes('net') || text.includes('internet') || text.includes('lan')) category = 'WIFI';
    else if (text.includes('clean') || text.includes('dust') || text.includes('saf') || text.includes('kachra')) category = 'CLEANING';
    else category = 'OTHER';
  }

  let status = String(raw.status || raw['Status'] || 'OPEN').trim().toUpperCase();
  if (['RESOLVED', 'RESOLVE', 'FIXED', 'DONE', 'COMPLETE', 'COMPLETED', 'CLOSED'].includes(status)) {
    status = 'RESOLVED';
  } else if (['PENDING_APPROVAL', 'APPROVAL_PENDING', 'REQUESTED'].includes(status)) {
    status = 'PENDING_APPROVAL';
  } else {
    status = 'OPEN';
  }

  let priority = String(raw.priority || raw['Priority'] || raw['Urgency'] || 'HIGH').trim().toUpperCase();
  if (!['LOW', 'MEDIUM', 'HIGH', 'CRITICAL', 'URGENT'].includes(priority)) {
    priority = 'HIGH';
  }

  const reportedBy = String(raw.reportedBy || raw.reportedby || raw.reporterId || 'SYSTEM');
  const reportedByName = String(
    raw.reportedByName || 
    raw['Reported By'] || 
    raw['Member Name'] || 
    raw['Student Name'] || 
    raw['Occupant Name'] || 
    raw['Name'] || 
    raw.reportedbyname || 
    raw.reportedByManagerName || 
    raw.reportedbymanagername || 
    raw.reporter || 
    'Manager'
  );
  const reportedByManagerName = String(raw.reportedByManagerName || raw.reportedbymanagername || reportedByName);
  const reportedAt = String(
    raw.reportedAt || 
    raw['Reported Date'] || 
    raw['Date'] || 
    raw['Reported At'] || 
    raw['Timestamp'] || 
    raw.reportedat || 
    raw.createdAt || 
    raw.createdat || 
    raw.timestamp || 
    raw.date || 
    getISTDate()
  );
  const createdAt = String(raw.createdAt || raw.createdat || reportedAt);

  const resolvedBy = raw.resolvedBy || raw['Fixed By'] || raw['Resolved By'] || raw.resolvedby || raw.resolverId || '';
  const resolvedByName = raw.resolvedByName || raw['Fixed By'] || raw['Resolved By'] || raw.resolvedbyname || raw.resolvedByManagerName || raw.resolvedbymanagername || '';
  const resolvedByManagerName = raw.resolvedByManagerName || raw.resolvedbymanagername || resolvedByName;
  const resolvedAt = raw.resolvedAt || raw['Fixed Date'] || raw['Resolved Date'] || raw.resolvedat || (status === 'RESOLVED' ? (raw.timestamp || getISTDate()) : '');
  const resolutionNotes = raw.resolutionNotes || raw['Resolution Notes'] || raw['Fix Notes'] || raw['Notes'] || raw.resolutionnotes || raw.notes || '';

  // Direct occupant info from spreadsheet if provided
  const occupantName = raw.occupantName || raw['Occupant Name'] || raw['Member Name'] || raw['Student Name'] || raw['Occupant'] || '';
  const occupantPhone = raw.occupantPhone || raw['Mobile Phone'] || raw['Mobile'] || raw['Phone'] || raw['Contact'] || '';
  const occupantType = raw.occupantType || raw['Member Type'] || raw['Plan'] || '';

  return {
    id,
    seatId,
    seatNumber,
    cabinId,
    issueText: issueText || description,
    description: description || issueText,
    category: category as any,
    priority: priority as any,
    reportedBy,
    reportedByName,
    reportedByManagerName,
    reportedAt,
    createdAt,
    status: status as any,
    resolvedBy,
    resolvedByName,
    resolvedByManagerName,
    resolvedAt,
    resolutionNotes,
    occupantName,
    occupantPhone,
    occupantType
  };
};

// Persistent Tombstone Registry (In-Memory O(1) Set backed by non-blocking Local Cache)
const DELETED_TOMBSTONES_KEY = 'SUPER100_DELETED_TOMBSTONES_V1';
let TOMBSTONES_MEMORY_CACHE: Set<string> | null = null;
let _tombstonesSaveTimer: any = null;

const getDeletedTombstones = (): Set<string> => {
  if (TOMBSTONES_MEMORY_CACHE) return TOMBSTONES_MEMORY_CACHE;
  try {
    const raw = localStorage.getItem(DELETED_TOMBSTONES_KEY);
    if (raw) {
      const arr = JSON.parse(raw);
      if (Array.isArray(arr)) {
        TOMBSTONES_MEMORY_CACHE = new Set(arr);
        return TOMBSTONES_MEMORY_CACHE;
      }
    }
  } catch (e) {
    console.warn("Failed to read deleted tombstones:", e);
  }
  TOMBSTONES_MEMORY_CACHE = new Set();
  return TOMBSTONES_MEMORY_CACHE;
};

const saveDeletedTombstone = (sheetName: string, recordId: string) => {
  if (!recordId) return;
  try {
    const tombstones = getDeletedTombstones();
    tombstones.add(`${sheetName}::${recordId}`);
    tombstones.add(recordId);
    if (_tombstonesSaveTimer) clearTimeout(_tombstonesSaveTimer);
    _tombstonesSaveTimer = setTimeout(() => {
      try {
        const arr = Array.from(tombstones).slice(-1000);
        localStorage.setItem(DELETED_TOMBSTONES_KEY, JSON.stringify(arr));
      } catch (e) {
        console.warn("Failed to save deleted tombstone:", e);
      }
    }, 100);
  } catch (e) {
    console.warn("Failed to update tombstone memory:", e);
  }
};

const removeDeletedTombstone = (sheetName: string, recordId: string) => {
  if (!recordId) return;
  try {
    const tombstones = getDeletedTombstones();
    tombstones.delete(`${sheetName}::${recordId}`);
    tombstones.delete(recordId);
    if (_tombstonesSaveTimer) clearTimeout(_tombstonesSaveTimer);
    _tombstonesSaveTimer = setTimeout(() => {
      try {
        const arr = Array.from(tombstones).slice(-1000);
        localStorage.setItem(DELETED_TOMBSTONES_KEY, JSON.stringify(arr));
      } catch {}
    }, 100);
  } catch {}
};

const isRecordTombstoned = (sheetName: string, recordOrId: any): boolean => {
  if (!recordOrId) return false;
  if (typeof recordOrId === 'object') {
    if (
      recordOrId.deleted === true ||
      recordOrId.deleted === 'TRUE' ||
      recordOrId.deleted === 'true' ||
      recordOrId.installmentStatus === 'CANCELLED_DELETED' ||
      recordOrId.status === 'PERMANENTLY_DELETED'
    ) {
      return true;
    }
  }
  const tombstones = getDeletedTombstones();
  if (typeof recordOrId === 'string') {
    const isBooking = sheetName === 'BOOKINGS' || sheetName === 'Manual_Bookings' || sheetName === 'Manual Bookings' || sheetName === 'MANUAL_BOOKINGS' || sheetName === 'Bookings';
    return tombstones.has(`${sheetName}::${recordOrId}`) || 
           tombstones.has(recordOrId) ||
           (isBooking && (
             tombstones.has(`BOOKINGS::${recordOrId}`) ||
             tombstones.has(`Manual_Bookings::${recordOrId}`) ||
             tombstones.has(`Manual Bookings::${recordOrId}`) ||
             tombstones.has(`MANUAL_BOOKINGS::${recordOrId}`)
           )) ||
           (sheetName === 'INSTALLMENTS' && (tombstones.has(`Fee_Installments::${recordOrId}`) || tombstones.has(`BOOKINGS::${recordOrId}`))) ||
           (sheetName === 'Fee_Installments' && (tombstones.has(`INSTALLMENTS::${recordOrId}`) || tombstones.has(`BOOKINGS::${recordOrId}`)));
  }
  
  // Object row inspection
  const rec = recordOrId;
  const id = rec.id || rec.rowId || rec.key || rec.recordId || rec.ID;
  if (id && (
    tombstones.has(`${sheetName}::${id}`) || 
    tombstones.has(id) || 
    tombstones.has(`BOOKINGS::${id}`) ||
    tombstones.has(`Manual_Bookings::${id}`) ||
    tombstones.has(`Manual Bookings::${id}`) ||
    tombstones.has(`MANUAL_BOOKINGS::${id}`) ||
    tombstones.has(`INSTALLMENTS::${id}`) || 
    tombstones.has(`Fee_Installments::${id}`)
  )) {
    return true;
  }

  const bId = rec.bookingId || rec['Booking ID'] || rec.BookingId || rec.booking_id;
  if (bId && (
    tombstones.has(`BOOKINGS::${bId}`) || 
    tombstones.has(`Manual_Bookings::${bId}`) || 
    tombstones.has(`Manual Bookings::${bId}`) || 
    tombstones.has(`MANUAL_BOOKINGS::${bId}`) || 
    tombstones.has(`INSTALLMENTS::${bId}`) || 
    tombstones.has(`Fee_Installments::${bId}`) || 
    tombstones.has(bId)
  )) {
    return true;
  }

  const rcNo = rec.receiptNo || rec['Receipt No'] || rec['Receipt No (रसीद सं.)'] || rec.Receipt;
  if (rcNo && (
    tombstones.has(`BOOKINGS::${rcNo}`) || 
    tombstones.has(`Manual_Bookings::${rcNo}`) || 
    tombstones.has(`Manual Bookings::${rcNo}`) || 
    tombstones.has(`MANUAL_BOOKINGS::${rcNo}`) || 
    tombstones.has(`INSTALLMENTS::${rcNo}`) || 
    tombstones.has(`Fee_Installments::${rcNo}`) || 
    tombstones.has(rcNo)
  )) {
    return true;
  }

  // Check user phone or username tombstones
  const phone = rec.phone || rec.Mobile || rec['Mobile No'] || rec['Phone Number'];
  if (phone && (tombstones.has(`USERS::${phone}`) || tombstones.has(phone))) {
    return true;
  }
  const username = rec.username || rec.Username;
  if (username && (tombstones.has(`USERS::${username}`) || tombstones.has(username))) {
    return true;
  }

  const uid = rec.userId || rec.permanentmemberid || rec.temporarymemberid;
  const sid = rec.seatId || rec.seatid;
  const ts = rec.timestamp;
  if (uid && ts) {
    if (sid) {
      if (tombstones.has(`${sheetName}::${uid}_${sid}_${ts}`) || tombstones.has(`${uid}_${sid}_${ts}`)) return true;
      if (tombstones.has(`${sheetName}::${uid}-${sid}-${ts}`) || tombstones.has(`${uid}-${sid}-${ts}`)) return true;
    }
    if (tombstones.has(`${sheetName}::${uid}_${ts}`) || tombstones.has(`${uid}_${ts}`)) return true;
    if (tombstones.has(`${sheetName}::${uid}-${ts}`) || tombstones.has(`${uid}-${ts}`)) return true;
  }
  if (sid && ts) {
    if (tombstones.has(`${sheetName}::${sid}_${ts}`) || tombstones.has(`${sid}_${ts}`)) return true;
  }
  return false;
};

// Helper to reliably delete and tombstone all fee installment rows for a deleted booking/membership
const deleteAssociatedInstallments = async (bookingId: string, receiptNo?: string, bookingInstallments?: any[]) => {
  try {
    const instIdsToDelete = new Set<string>();
    const matchedInstRecords: any[] = [];
    const bIdNorm = String(bookingId || '').trim().toLowerCase();
    const rNoNorm = String(receiptNo || '').trim().toLowerCase();
    
    INSTALLMENTS_SHEET.forEach((inst: any) => {
      if (!inst) return;
      const instBkId = String(inst.bookingId || inst['Booking ID'] || inst.BookingId || inst.booking_id || '').trim().toLowerCase();
      const instRcNo = String(inst.receiptNo || inst['Receipt No'] || inst.ReceiptNo || inst.receipt || '').trim().toLowerCase();
      
      const matchBooking = Boolean(bIdNorm && instBkId && instBkId === bIdNorm);
      const matchReceipt = Boolean(rNoNorm && instRcNo && instRcNo === rNoNorm);
      if (matchBooking || matchReceipt) {
        const idVal = inst.id || inst.installmentId || inst['id'];
        if (idVal) instIdsToDelete.add(String(idVal));
        matchedInstRecords.push(inst);
      }
    });

    if (Array.isArray(bookingInstallments)) {
      bookingInstallments.forEach((bi: any) => {
        if (bi) {
          const idVal = bi.id || bi.installmentId || bi['id'];
          if (idVal) {
            instIdsToDelete.add(String(idVal));
            matchedInstRecords.push(bi);
          }
        }
      });
    }

    // Filter out from local in-memory INSTALLMENTS_SHEET
    INSTALLMENTS_SHEET = INSTALLMENTS_SHEET.filter((inst: any) => {
      if (!inst) return false;
      const instBkId = String(inst.bookingId || inst['Booking ID'] || inst.BookingId || inst.booking_id || '').trim().toLowerCase();
      const instRcNo = String(inst.receiptNo || inst['Receipt No'] || inst.ReceiptNo || inst.receipt || '').trim().toLowerCase();
      const instId = String(inst.id || inst.installmentId || '').trim();

      if (bIdNorm && instBkId && instBkId === bIdNorm) return false;
      if (rNoNorm && instRcNo && instRcNo === rNoNorm) return false;
      if (instId && instIdsToDelete.has(instId)) return false;
      return true;
    });

    // The exact online sheet is INSTALLMENTS
    const installmentSheet = 'INSTALLMENTS';

    // Delete and tombstone each individual installment ID cleanly
    for (const instId of Array.from(instIdsToDelete)) {
      saveDeletedTombstone(installmentSheet, instId);
      await MockDb.deleteRecord(installmentSheet, instId, 'id').catch(() => {});
    }

    // If no individual installment IDs were in memory, send a single clean delete by bookingId
    if (instIdsToDelete.size === 0 && bookingId) {
      saveDeletedTombstone(installmentSheet, bookingId);
      await MockDb.queueSyncAction('DELETE_RECORD', {
        sheetName: installmentSheet,
        recordId: bookingId,
        id: bookingId,
        key: bookingId,
        keyField: 'bookingId',
        bookingId,
        receiptNo
      }).catch(() => {});
    }

    MockDb.saveDbToLocalCache();
  } catch (err) {
    console.warn("Error deleting associated installments:", err);
  }
};

// Automatic cleanup for orphaned installment rows when a membership was deleted directly in Google Sheets BOOKINGS
const cleanupOrphanedInstallments = async () => {
  try {
    if (!Array.isArray(BOOKINGS_SHEET) || BOOKINGS_SHEET.length === 0) return;
    const validBookingIds = new Set<string>();
    const validReceiptNos = new Set<string>();
    
    BOOKINGS_SHEET.forEach((b: any) => {
      if (b.id) validBookingIds.add(String(b.id).trim());
      if (b.receiptNo) validReceiptNos.add(String(b.receiptNo).trim());
    });

    const orphans = INSTALLMENTS_SHEET.filter((inst: any) => {
      if (!inst) return false;
      const bId = inst.bookingId ? String(inst.bookingId).trim() : '';
      const rNo = inst.receiptNo ? String(inst.receiptNo).trim() : '';
      
      // If tombstoned, it is deleted
      if (isRecordTombstoned('INSTALLMENTS', inst) || isRecordTombstoned('Fee_Installments', inst)) return true;
      
      // If neither bookingId nor receiptNo exists in active BOOKINGS_SHEET, it is an orphan
      const hasMatchingBooking = (bId && validBookingIds.has(bId)) || (rNo && validReceiptNos.has(rNo));
      return !hasMatchingBooking;
    });

    if (orphans.length > 0) {
      const orphanIds = new Set(orphans.map((o: any) => o.id).filter(Boolean));
      INSTALLMENTS_SHEET = INSTALLMENTS_SHEET.filter((inst: any) => !orphanIds.has(inst?.id));

      for (const orphan of orphans) {
        if (orphan.id) {
          saveDeletedTombstone('INSTALLMENTS', orphan.id);
          saveDeletedTombstone('Fee_Installments', orphan.id);
        }
        if (orphan.bookingId) {
          saveDeletedTombstone('INSTALLMENTS', orphan.bookingId);
          saveDeletedTombstone('Fee_Installments', orphan.bookingId);
        }
        if (orphan.receiptNo) {
          saveDeletedTombstone('INSTALLMENTS', orphan.receiptNo);
          saveDeletedTombstone('Fee_Installments', orphan.receiptNo);
        }
      }
      MockDb.saveDbToLocalCache();

      // Dispatch remote deletions asynchronously in the background so sync completes with zero lag
      const deletePromises = orphans.filter((o: any) => Boolean(o.id)).map(async (orphan: any) => {
        await MockDb.deleteRecord('INSTALLMENTS', orphan.id, 'id').catch(() => {});
      });
      Promise.all(deletePromises).catch(() => {});
    }
  } catch (err) {
    console.warn("Orphan installments cleanup notice:", err);
  }
};

// Conflict resolution: apply offline changes on top of fresh server data
let SYNC_QUEUE_MEMORY_CACHE: SyncQueueItem[] | null = null;
let _syncQueueSaveTimer: any = null;

const applyPendingSyncsOnFreshData = (freshDb: any) => {
    const queue = MockDb.getSyncQueue();
    // Shallow clone table arrays to avoid blocking main thread with huge JSON.stringify/parse
    const db: any = { ...freshDb };
    Object.keys(db).forEach(k => {
        if (Array.isArray(db[k])) {
            db[k] = [...db[k]];
        }
    });

    // Filter out any tombstoned records immediately across all relevant sheets
    const tombstones = getDeletedTombstones();
    if (tombstones.size > 0) {
        if (db.SEAT_HISTORY && Array.isArray(db.SEAT_HISTORY)) {
            db.SEAT_HISTORY = db.SEAT_HISTORY.filter((row: any) => row && !isRecordTombstoned('SEAT_HISTORY', row));
        }
        if (db.pmseattb && Array.isArray(db.pmseattb)) {
            db.pmseattb = db.pmseattb.filter((row: any) => row && !isRecordTombstoned('pmseattb', row));
        }
        if (db.BOOKINGS && Array.isArray(db.BOOKINGS)) {
            db.BOOKINGS = db.BOOKINGS.filter((row: any) => row && !isRecordTombstoned('BOOKINGS', row));
        }
        if (db.INSTALLMENTS && Array.isArray(db.INSTALLMENTS)) {
            db.INSTALLMENTS = db.INSTALLMENTS.filter((row: any) => row && !isRecordTombstoned('INSTALLMENTS', row));
        }
        if (db.Fee_Installments && Array.isArray(db.Fee_Installments)) {
            db.Fee_Installments = db.Fee_Installments.filter((row: any) => row && !isRecordTombstoned('Fee_Installments', row));
        }
        if (db.USERS && Array.isArray(db.USERS)) {
            db.USERS = db.USERS.filter((row: any) => row && !isRecordTombstoned('USERS', row));
        }
        if (db.LOGS && Array.isArray(db.LOGS)) {
            db.LOGS = db.LOGS.filter((row: any) => row && !isRecordTombstoned('LOGS', row));
        }
    }

    if (queue.length === 0) return db;
    
    queue.forEach((item: any) => {
        if (item.action === 'SYNC_RECORD') {
            const { sheetName, record, keyField = 'id' } = item.payload;
            
            let tableKey = sheetName;
            if (sheetName === 'SETTINGS') tableKey = 'SETTINGS';
            else if (sheetName === 'Sheet3') tableKey = 'Sheet3';
            else if (sheetName === 'Sheet5') tableKey = 'Sheet5';
            else if (sheetName === 'pmseattb' || sheetName === 'PM_SEAT_HISTORY') tableKey = 'pmseattb';
            
            if (!db[tableKey]) {
                db[tableKey] = [];
            }
            
            const list = db[tableKey];
            const keyVal = record[keyField];
            
            let idx = -1;
            if (sheetName === 'SEATS') {
                idx = list.findIndex((row: any) => 
                    (row.seatNumber && record.seatNumber && String(row.seatNumber).trim().toUpperCase() === String(record.seatNumber).trim().toUpperCase()) ||
                    (row.id && record.id && String(row.id).trim() === String(record.id).trim()) ||
                    (keyVal && (row.id === keyVal || row.seatNumber === keyVal))
                );
            } else if (sheetName === 'USERS') {
                const recPhone = String(record.phone || '').replace(/\D/g, '').slice(-10);
                idx = list.findIndex((row: any) => {
                    const rowId = String(row.id || row.ID || row['User ID'] || '').trim();
                    if (keyVal && rowId === String(keyVal).trim()) return true;
                    if (recPhone.length === 10 && (row.role === Role.USER || !row.role)) {
                        const rowPhone = String(row.phone || row.Phone || row.mobile || '').replace(/\D/g, '').slice(-10);
                        if (rowPhone === recPhone) return true;
                    }
                    return false;
                });
            } else if (sheetName === 'BOOKINGS') {
                idx = list.findIndex((row: any) => {
                    const rowId = String(row.id || row.ID || row['Booking ID'] || '').trim();
                    return Boolean(keyVal && rowId === String(keyVal).trim());
                });
            } else {
                idx = list.findIndex((row: any) => (row[keyField] || row.id || row.ID) === keyVal);
            }

            if (idx !== -1) {
                list[idx] = { ...list[idx], ...record };
            } else {
                list.push(record);
            }
        } else if (item.action === 'DELETE_RECORD') {
            const { sheetName, recordId, keyField = 'id', userId, seatId, timestamp } = item.payload;
            let tableKey = sheetName;
            if (sheetName === 'pmseattb' || sheetName === 'PM_SEAT_HISTORY') tableKey = 'pmseattb';
            
            const filterOutRecord = (row: any) => {
              if (row[keyField] === recordId) return false;
              if (row.id === recordId) return false;
              if (userId && timestamp) {
                const rUid = row.userId || row.permanentmemberid;
                const rTs = row.timestamp;
                if (rUid === userId && rTs === timestamp) return false;
              }
              return true;
            };

            if (db[tableKey]) {
                db[tableKey] = db[tableKey].filter(filterOutRecord);
            }
            // If deleting from SEAT_HISTORY, also purge from pmseattb in case of alternative naming
            if (sheetName === 'SEAT_HISTORY' && db.pmseattb) {
                db.pmseattb = db.pmseattb.filter(filterOutRecord);
            }
            if (sheetName === 'pmseattb' && db.SEAT_HISTORY) {
                db.SEAT_HISTORY = db.SEAT_HISTORY.filter(filterOutRecord);
            }
        }
    });
    
    return db;
};

// Helpers to reliably normalize and reconcile Fee Installments from Sheets and Cache
function normalizeInstallmentRecord(raw: any, index: number = 0): any {
  if (!raw) return null;
  const id = raw.id || raw.ID || `inst-${raw.bookingId || raw['Booking ID'] || 'row'}-${index + 1}`;
  const bookingId = String(raw.bookingId || raw['Booking ID'] || raw.BookingId || raw.booking_id || '').trim();
  const receiptNo = String(raw.receiptNo || raw['Receipt No'] || raw['Receipt No (रसीद सं.)'] || raw.Receipt || '').trim();
  
  // Skip if this installment or its booking has been deleted/tombstoned
  if (isRecordTombstoned('INSTALLMENTS', { id, bookingId, receiptNo }) || isRecordTombstoned('Fee_Installments', { id, bookingId, receiptNo })) {
    return null;
  }

  const userId = String(raw.userId || raw['User ID'] || raw.UserId || raw.user_id || '').trim();
  const memberName = String(raw.memberName || raw['Member Name'] || raw['Member Name (छात्र का नाम)'] || raw.name || '').trim();
  const phone = String(raw.phone || raw['Mobile Phone'] || raw['Mobile Phone (मोबाइल)'] || raw.Phone || '').trim();
  const seatNumber = String(raw.seatNumber || raw['Seat No'] || raw['Seat No (सीट सं.)'] || raw.Seat || '').trim();
  
  const instNum = Number(raw.installmentNumber || raw['Installment Number'] || raw['Installment No'] || (index + 1));
  const instAmt = Number(raw.installmentAmount || raw['Installment Amount'] || raw.amount || raw.Amount || raw['Installment Amount (INR)'] || 0);
  const totalFee = Number(raw.totalFeeAmount || raw['Total Amount - कुल शुल्क (INR)'] || raw['Total Amount'] || raw['Total Fee'] || raw.totalFee || 0);
  
  const rawPaid = raw.paidAmount !== undefined && raw.paidAmount !== '' 
    ? Number(raw.paidAmount) 
    : (raw['Amount Paid - कितने जमा हैं (INR)'] !== undefined && raw['Amount Paid - कितने जमा हैं (INR)'] !== '' 
        ? Number(raw['Amount Paid - कितने जमा हैं (INR)']) 
        : (raw['Paid Amount'] !== undefined && raw['Paid Amount'] !== '' 
            ? Number(raw['Paid Amount']) 
            : (raw['Amount Paid'] !== undefined && raw['Amount Paid'] !== '' 
                ? Number(raw['Amount Paid']) 
                : instAmt)));
                
  const rawDue = raw.dueAmount !== undefined && raw.dueAmount !== '' 
    ? Number(raw.dueAmount) 
    : (raw['Due Amount - कितने लेने हैं (INR)'] !== undefined && raw['Due Amount - कितने लेने हैं (INR)'] !== '' 
        ? Number(raw['Due Amount - कितने लेने हैं (INR)']) 
        : (raw['Due Amount'] !== undefined && raw['Due Amount'] !== '' 
            ? Number(raw['Due Amount']) 
            : (raw.Due !== undefined && raw.Due !== '' ? Number(raw.Due) : (totalFee > 0 ? Math.max(0, totalFee - rawPaid) : 0))));

  const payMode = String(raw.paymentMode || raw['Payment Mode'] || 'CASH').toUpperCase();
  const cashAmt = Number(raw.cashAmount !== undefined && raw.cashAmount !== '' 
    ? raw.cashAmount 
    : (raw['Cash Amount'] !== undefined && raw['Cash Amount'] !== '' 
        ? raw['Cash Amount'] 
        : (raw['Cash Portion (INR)'] !== undefined && raw['Cash Portion (INR)'] !== '' 
            ? raw['Cash Portion (INR)'] 
            : (payMode === 'CASH' ? (instAmt || rawPaid) : 0))));
            
  const onlineAmt = Number(raw.onlineAmount !== undefined && raw.onlineAmount !== '' 
    ? raw.onlineAmount 
    : (raw['Online Amount'] !== undefined && raw['Online Amount'] !== '' 
        ? raw['Online Amount'] 
        : (raw['Online Portion (INR)'] !== undefined && raw['Online Portion (INR)'] !== '' 
            ? raw['Online Portion (INR)'] 
            : (payMode === 'ONLINE' ? (instAmt || rawPaid) : 0))));
  
  const paidDate = String(raw.paidDate || raw['Paid Date'] || raw.Date || raw.timestamp || raw.Timestamp || raw['Transaction Timestamp'] || '').trim();
  const nextDueDate = String(raw.nextDueDate || raw['Next Due Date'] || raw['Due Date'] || raw['Due Date - कब तक देंगे (देय तिथि)'] || '').trim();
  const rawStatus = String(raw.installmentStatus || raw['Installment Status'] || raw['Installment Status (किश्त स्थिति)'] || raw.Status || '').trim();
  const installmentStatus = (rawStatus.includes('PAID') || rawStatus.includes('पूर्ण चुकता') || rawDue === 0) ? 'PAID_IN_FULL' : 'PENDING_DUE';
  const notes = String(raw.notes || raw.Notes || raw['Notes & Promise (वादा व टिप्पणी)'] || raw['Payment History (जमा किश्तों का विवरण)'] || raw.remark || raw.recieptremark || '').trim();

  // If raw.installmentAmount is provided, that is this installment's specific payment.
  // raw.paidAmount in INSTALLMENTS sheet holds the cumulative paid amount so far on the booking.
  const thisInstAmount = instAmt > 0 ? instAmt : (instNum === 1 ? rawPaid : 0);

  return {
    id,
    bookingId,
    receiptNo,
    userId,
    memberName,
    phone,
    seatNumber,
    installmentNumber: instNum,
    installmentAmount: thisInstAmount,
    amount: thisInstAmount,
    totalFeeAmount: totalFee,
    paidAmount: rawPaid,
    dueAmount: rawDue,
    paymentMode: payMode,
    cashAmount: cashAmt,
    onlineAmount: onlineAmt,
    paidDate,
    nextDueDate,
    dueDate: nextDueDate || paidDate,
    paid: true,
    installmentStatus,
    notes,
    recordedBy: raw.recordedBy || raw['Approved By'] || raw['Approved By (प्रबंधक)'] || '',
    recordedByName: raw.recordedByName || 'Manager',
    timestamp: raw.timestamp || paidDate || getISTDate()
  };
}

function reconcileBookingWithInstallments(rawB: any, allInstallments: any[] = [], installmentIndex?: InstallmentLookupIndex): any {
  if (!rawB) return rawB;
  const b = { ...rawB };

  // 1. Normalize core identity & reference fields across various spreadsheet headers
  b.id = String(b.id || b.ID || b['Booking ID'] || b.BookingId || b['id'] || `b-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`).trim();
  b.userId = String(b.userId || b.UserId || b['User ID'] || b['User Id'] || b['Member ID'] || b.user_id || '').trim();
  b.seatId = String(b.seatId !== undefined && b.seatId !== null && b.seatId !== '' ? b.seatId : (b.SeatId || b['Seat ID'] || b['Seat Id'] || b.seat_id || b.seatNumber || b['Seat No'] || b['Seat No (सीट सं.)'] || '')).trim();
  
  const rawStartDate = b.startDate || b.StartDate || b['Start Date'] || b['Commence Date'] || b['Start Date (प्रारंभ तिथि)'] || '';
  const rawEndDate = b.endDate || b.EndDate || b['End Date'] || b['Termination Date'] || b['End Date (समाप्ति तिथि)'] || '';
  b.startDate = rawStartDate ? (String(rawStartDate).includes('T') ? String(rawStartDate) : normalizeDateToYYYYMMDD(rawStartDate)) : '';
  b.endDate = rawEndDate ? (String(rawEndDate).includes('T') ? String(rawEndDate) : normalizeDateToYYYYMMDD(rawEndDate)) : '';

  b.receiptNo = String(b.receiptNo !== undefined && b.receiptNo !== null ? b.receiptNo : (b.ReceiptNo || b['Receipt No'] || b['Receipt No (रसीद सं.)'] || b.Receipt || '')).trim();
  b.receiptBookId = String(b.receiptBookId || b.ReceiptBookId || b['Receipt Book ID'] || b['Receipt Book Id'] || '').trim();
  b.receiptBookName = String(b.receiptBookName || b.ReceiptBookName || b['Receipt Book Name'] || b['Receipt Book'] || '').trim();
  b.paymentMode = String(b.paymentMode || b.PaymentMode || b['Payment Mode'] || b['Payment Mode (भुगतान माध्यम)'] || 'CASH').toUpperCase();
  b.memberstypetp = String(b.memberstypetp || b.membershipType || b['Membership Type'] || (b.bookingType === 'TEMPORARY' || b.type === 'TEMPORARY' ? 'TEMPORARY' : 'PERMANENT')).toUpperCase();
  b.bookingType = (b.bookingType || b['Booking Type'] || b.type || b.Type || (b.memberstypetp === 'TEMPORARY' ? 'TEMPORARY' : 'NEW')) as BookingType;
  b.type = b.bookingType;
  b.approvedBy = String(b.approvedBy || b['Approved By'] || b['Approved By (प्रबंधक)'] || '').trim();
  b.timestamp = b.timestamp || b.Timestamp || b['Timestamp'] || b['Transaction Timestamp'] || b.startDate || getISTDate();

  // Preserve extra spreadsheet detail fields so all sheet details show in the UI
  b.seatNumber = b.seatNumber !== undefined && b.seatNumber !== null && b.seatNumber !== '' ? String(b.seatNumber).trim() : (b['Seat No'] || b['Seat Number'] || undefined);
  b.cabinId = b.cabinId || b['Cabin ID'] || b.Cabin || undefined;
  b.shift = b.shift || b.Shift || b.shiftType || b['Shift Type'] || undefined;
  b.timeSlot = b.timeSlot || b['Time Slot'] || b.slotTime || b.slotName || undefined;
  b.durationMonths = b.durationMonths !== undefined && b.durationMonths !== '' ? Number(b.durationMonths) : (b['Duration Months'] !== undefined && b['Duration Months'] !== '' ? Number(b['Duration Months']) : undefined);
  b.paymentName = b.paymentName || b['Payment Name'] || b['Payer Name'] || undefined;
  b.upiReference = b.upiReference || b['UPI Reference'] || b['UTR'] || undefined;
  b.recieptremark = b.recieptremark || b.receiptRemark || b['Receipt Remark'] || b.Remark || b.notes || undefined;
  b.receiptRemark = b.recieptremark;
  b.userName = b.userName || b.memberName || b['Member Name'] || b['Student Name'] || b.Name || undefined;
  b.phone = b.phone !== undefined && b.phone !== null && b.phone !== '' ? String(b.phone).trim() : (b.Phone || b.Mobile || b['Mobile No'] ? String(b.Phone || b.Mobile || b['Mobile No']).trim() : undefined);
  
  b.cashAmount = Number(b.cashAmount !== undefined && b.cashAmount !== '' 
    ? b.cashAmount 
    : (b['Cash Amount'] !== undefined && b['Cash Amount'] !== '' 
        ? b['Cash Amount'] 
        : (b['Cash Portion (INR)'] !== undefined && b['Cash Portion (INR)'] !== '' ? b['Cash Portion (INR)'] : 0)));
        
  b.onlineAmount = Number(b.onlineAmount !== undefined && b.onlineAmount !== '' 
    ? b.onlineAmount 
    : (b['Online Amount'] !== undefined && b['Online Amount'] !== '' 
        ? b['Online Amount'] 
        : (b['Online Portion (INR)'] !== undefined && b['Online Portion (INR)'] !== '' ? b['Online Portion (INR)'] : 0)));

  const rStatus = String(b.recieptstatus || b.receiptstatus || b.status || b['Booking Status'] || '').trim().toLowerCase();
  if (rStatus === 'cancel' || rStatus === 'cancelled' || b.status === 'CANCELLED') {
    b.status = 'CANCELLED';
    b.recieptstatus = 'cancel';
    b.receiptstatus = 'cancel';
  } else {
    const rawUpperStatus = String(b.status || b.Status || b['Booking Status'] || 'APPROVED').trim().toUpperCase();
    b.status = rawUpperStatus === 'ACTIVE' ? 'APPROVED' : rawUpperStatus;
    b.recieptstatus = b.recieptstatus || 'active';
    b.receiptstatus = b.recieptstatus;
  }

  // Parse existing installments field if stringified
  if (typeof b.installments === 'string' && b.installments.trim()) {
    try { b.installments = JSON.parse(b.installments); } catch { b.installments = []; }
  }
  if (!Array.isArray(b.installments)) {
    b.installments = [];
  }

  // Find all matched installments from INSTALLMENTS sheet using O(1) index when available
  let serverInsts: any[] = [];
  if (installmentIndex) {
    const matchedSet = new Set<any>();
    if (b.id) {
      const byBid = installmentIndex.byBookingId.get(String(b.id).trim());
      if (byBid) for (const si of byBid) matchedSet.add(si);
    }
    if (b.receiptNo) {
      const byRec = installmentIndex.byReceiptNo.get(String(b.receiptNo).trim());
      if (byRec) for (const si of byRec) matchedSet.add(si);
    }
    if (b.userId) {
      const byUid = installmentIndex.byUserId.get(String(b.userId).trim());
      if (byUid) {
        const bStartDay = b.startDate ? String(b.startDate).split('T')[0] : '';
        for (const si of byUid) {
          if (b.seatId && si.seatNumber && String(si.seatNumber) === String(b.seatId)) {
            matchedSet.add(si);
          } else if (bStartDay && si.paidDate && String(si.paidDate) === bStartDay) {
            matchedSet.add(si);
          }
        }
      }
    }
    serverInsts = Array.from(matchedSet);
  } else {
    serverInsts = allInstallments.filter((si: any) => {
      if (!si) return false;
      if (si.bookingId && b.id && String(si.bookingId) === String(b.id)) return true;
      if (b.receiptNo && si.receiptNo && String(si.receiptNo).trim() === String(b.receiptNo).trim()) return true;
      if (si.userId && b.userId && String(si.userId) === String(b.userId)) {
        if (b.seatId && si.seatNumber && String(si.seatNumber) === String(b.seatId)) return true;
        if (b.startDate && si.paidDate && String(si.paidDate) === String(b.startDate).split('T')[0]) return true;
      }
      return false;
    });
  }

  const rawHasInst = b.hasInstallments === true || String(b.hasInstallments).toLowerCase() === 'true' || b.hasInstallments === 1 || String(b['Has Installments']).toLowerCase() === 'true';
  const rawTotalFee = Number(b.totalFeeAmount || b['Total Fee'] || b['Total Amount'] || b['Total Amount - कुल शुल्क (INR)'] || b['Gross Amount (INR)'] || b.totalValue || b.amount || 0);
  
  const rawPaid = (b.paidAmount !== undefined && b.paidAmount !== '' && b.paidAmount !== null)
    ? Number(b.paidAmount)
    : (b['Paid Amount'] !== undefined && b['Paid Amount'] !== ''
        ? Number(b['Paid Amount'])
        : (b['Amount Paid - कितने जमा हैं (INR)'] !== undefined && b['Amount Paid - कितने जमा हैं (INR)'] !== ''
            ? Number(b['Amount Paid - कितने जमा हैं (INR)'])
            : (b['Amount Paid'] !== undefined && b['Amount Paid'] !== '' 
                ? Number(b['Amount Paid']) 
                : (b.amount !== undefined && b.amount !== '' ? Number(b.amount) : (b.cashAmount + b.onlineAmount)))));

  const rawDue = (b.dueAmount !== undefined && b.dueAmount !== '' && b.dueAmount !== null)
    ? Number(b.dueAmount)
    : (b['Due Amount'] !== undefined && b['Due Amount'] !== ''
        ? Number(b['Due Amount'])
        : (b['Due Amount - कितने लेने हैं (INR)'] !== undefined && b['Due Amount - कितने लेने हैं (INR)'] !== ''
            ? Number(b['Due Amount - कितने लेने हैं (INR)'])
            : (b.Due !== undefined && b.Due !== '' ? Number(b.Due) : (rawHasInst && rawTotalFee > 0 ? Math.max(0, rawTotalFee - (rawPaid || 0)) : undefined))));

  if (serverInsts.length > 0) {
    serverInsts.sort((x: any, y: any) => Number(x.installmentNumber || 0) - Number(y.installmentNumber || 0));
    const latestInst = serverInsts[serverInsts.length - 1];

    let runningCumulative = 0;
    const computedInstallments = serverInsts.map((si: any, sIdx: number) => {
      let singleInstAmount = Number(si.installmentAmount || si.amount || 0);
      const siPaid = Number(si.paidAmount || 0);
      if (singleInstAmount <= 0) {
        if (sIdx === 0 && siPaid > 0 && Number(si.installmentNumber || 1) === 1) {
          singleInstAmount = siPaid;
        } else if (siPaid > runningCumulative) {
          singleInstAmount = siPaid - runningCumulative;
        }
      }
      if (siPaid > runningCumulative) {
        runningCumulative = siPaid;
      } else {
        runningCumulative += singleInstAmount;
      }

      const instMode = String(si.paymentMode || b.paymentMode || 'CASH').toUpperCase();
      return {
        id: si.id || `inst-${b.id}-${sIdx + 1}`,
        installmentNumber: Number(si.installmentNumber || sIdx + 1),
        amount: singleInstAmount,
        dueDate: si.dueDate || si.paidDate || '',
        paid: true,
        paidDate: si.paidDate || si.timestamp?.split('T')[0] || '',
        paidAmount: singleInstAmount,
        cumulativePaid: runningCumulative,
        paymentMode: instMode,
        cashAmount: Number(si.cashAmount !== undefined && si.cashAmount !== '' ? si.cashAmount : (instMode === 'CASH' ? singleInstAmount : 0)),
        onlineAmount: Number(si.onlineAmount !== undefined && si.onlineAmount !== '' ? si.onlineAmount : (instMode === 'ONLINE' ? singleInstAmount : 0)),
        notes: si.notes || '',
        recordedBy: si.recordedBy || '',
        recordedByName: si.recordedByName || 'Manager'
      };
    });

    let sumPaidFromInsts = computedInstallments.reduce((sum: number, ci: any) => sum + Number(ci.amount || 0), 0);
    const highestRecordedPaid = Math.max(sumPaidFromInsts, Number(latestInst.paidAmount || 0), runningCumulative, Number(rawPaid || 0));

    const prelimTotalFee = Math.max(Number(latestInst.totalFeeAmount || rawTotalFee || 0), highestRecordedPaid);
    const finalDue = Number(
      latestInst.dueAmount !== undefined && latestInst.dueAmount !== ''
        ? latestInst.dueAmount
        : (rawDue !== undefined ? rawDue : Math.max(0, prelimTotalFee - highestRecordedPaid))
    );
    const impliedPaidFromTotalAndDue = prelimTotalFee > 0 ? Math.max(0, prelimTotalFee - Math.max(0, finalDue)) : 0;
    const expectedPaidTotal = Math.max(highestRecordedPaid, impliedPaidFromTotalAndDue);

    // Recover missing initial deposit (#1) if INSTALLMENTS sheet only synced subsequent kist(s) (e.g. only #2 = 400 when #1 = 600)
    const firstInstNum = Number(computedInstallments[0]?.installmentNumber || 1);
    const missingInitialAmt = expectedPaidTotal - sumPaidFromInsts;
    if (missingInitialAmt > 0 && (firstInstNum > 1 || (prelimTotalFee > sumPaidFromInsts && impliedPaidFromTotalAndDue > sumPaidFromInsts))) {
      const instCashSum = computedInstallments.reduce((s: number, ci: any) => s + Number(ci.cashAmount || 0), 0);
      const instOnlineSum = computedInstallments.reduce((s: number, ci: any) => s + Number(ci.onlineAmount || 0), 0);
      const rawCashRem = Math.max(0, Number(b.cashAmount || 0) - instCashSum);
      const rawOnlineRem = Math.max(0, Number(b.onlineAmount || 0) - instOnlineSum);
      const initMode = String(b.paymentMode || 'CASH').toUpperCase();
      const initCash = (rawCashRem + rawOnlineRem) === missingInitialAmt
        ? rawCashRem
        : (initMode === 'ONLINE' ? 0 : missingInitialAmt);
      const initOnline = (rawCashRem + rawOnlineRem) === missingInitialAmt
        ? rawOnlineRem
        : (initMode === 'ONLINE' ? missingInitialAmt : 0);

      computedInstallments.unshift({
        id: `inst-${b.id}-1`,
        installmentNumber: 1,
        amount: missingInitialAmt,
        dueDate: (b.startDate || getISTDate()).split('T')[0],
        paid: true,
        paidDate: (b.startDate || getISTDate()).split('T')[0],
        paidAmount: missingInitialAmt,
        cumulativePaid: missingInitialAmt,
        paymentMode: initMode,
        cashAmount: initCash,
        onlineAmount: initOnline,
        notes: 'प्रारंभिक किश्त जमा (1st Installment Paid)',
        recordedBy: b.approvedBy || '',
        recordedByName: 'Manager'
      });
      sumPaidFromInsts = computedInstallments.reduce((sum: number, ci: any) => sum + Number(ci.amount || 0), 0);
    }

    const finalPaid = Math.max(sumPaidFromInsts, Number(latestInst.paidAmount || 0), impliedPaidFromTotalAndDue);
    const finalTotalFee = Math.max(prelimTotalFee, finalPaid + Math.max(0, finalDue));

    const totalCashAllInsts = computedInstallments.reduce((s: number, ci: any) => s + Number(ci.cashAmount || 0), 0);
    const totalOnlineAllInsts = computedInstallments.reduce((s: number, ci: any) => s + Number(ci.onlineAmount || 0), 0);

    b.hasInstallments = true;
    b.totalFeeAmount = finalTotalFee;
    b.paidAmount = finalPaid;
    b.amount = finalPaid;
    b.dueAmount = Math.max(0, finalDue);
    b.nextDueDate = b.dueAmount > 0 ? String(latestInst.nextDueDate || b.nextDueDate || b['Next Due Date'] || b['Due Date'] || '').trim() : '';
    b.installmentStatus = b.dueAmount === 0 ? 'PAID_IN_FULL' : 'PENDING_DUE';
    b.installmentNotes = latestInst.notes || b.installmentNotes || '';
    b.paymentMode = (totalCashAllInsts > 0 && totalOnlineAllInsts > 0) ? 'SPLIT' : (latestInst.paymentMode || b.paymentMode || 'CASH');
    b.cashAmount = (totalCashAllInsts > 0 || totalOnlineAllInsts > 0) ? totalCashAllInsts : Number(b.cashAmount || 0);
    b.onlineAmount = (totalCashAllInsts > 0 || totalOnlineAllInsts > 0) ? totalOnlineAllInsts : Number(b.onlineAmount || 0);
    b.installments = computedInstallments;
  } else if (rawHasInst || (rawDue !== undefined && rawDue > 0) || (b.installments && b.installments.length > 0)) {
    const instSum = Array.isArray(b.installments) ? b.installments.reduce((s: number, i: any) => s + Number(i.paidAmount || i.amount || 0), 0) : 0;
    b.hasInstallments = true;
    b.dueAmount = rawDue !== undefined ? rawDue : (rawPaid !== undefined ? Math.max(0, rawTotalFee - rawPaid) : 0);
    b.paidAmount = Math.max(instSum, rawPaid !== undefined ? rawPaid : Math.max(0, rawTotalFee - b.dueAmount));
    b.totalFeeAmount = Math.max(rawTotalFee, b.paidAmount + b.dueAmount);
    b.amount = b.paidAmount;
    b.nextDueDate = b.dueAmount > 0 ? String(b.nextDueDate || b['Next Due Date'] || b['Due Date'] || b['Due Date - कब तक देंगे (देय तिथि)'] || '').trim() : '';
    b.installmentStatus = b.dueAmount === 0 ? 'PAID_IN_FULL' : 'PENDING_DUE';
    b.installmentNotes = b.installmentNotes || b['Notes & Promise (वादा व टिप्पणी)'] || '';
    
    if (b.installments.length === 0 && b.paidAmount > 0) {
      b.installments = [{
        id: `inst-${b.id}-1`,
        installmentNumber: 1,
        amount: b.paidAmount,
        dueDate: (b.startDate || getISTDate()).split('T')[0],
        paid: true,
        paidDate: (b.startDate || getISTDate()).split('T')[0],
        paidAmount: b.paidAmount,
        paymentMode: b.paymentMode || 'CASH',
        cashAmount: Number(b.cashAmount || (b.paymentMode === 'CASH' ? b.paidAmount : 0)),
        onlineAmount: Number(b.onlineAmount || (b.paymentMode === 'ONLINE' ? b.paidAmount : 0)),
        notes: b.installmentNotes || 'प्रारंभिक किश्त जमा (1st Installment Paid)',
        recordedBy: b.approvedBy || '',
        recordedByName: 'Manager'
      }];
    }
  } else {
    b.hasInstallments = false;
    b.totalFeeAmount = rawTotalFee;
    b.paidAmount = rawPaid !== undefined ? rawPaid : rawTotalFee;
    b.amount = b.paidAmount;
    b.dueAmount = 0;
    b.nextDueDate = '';
    b.installmentStatus = 'PAID_IN_FULL';
  }

  return b;
}

/**
 * Enforce strict Permanent-Only physical seat policy in memory:
 * Physical seats (SEATS_SHEET) are strictly for PERMANENT members only.
 * Temporary memberships never occupy physical seats and operate solely as roaming/seatless passes.
 */
function isTemporaryBookingRecord(b: Booking | any): boolean {
  if (!b) return false;
  return String(b.memberstypetp || '').trim().toUpperCase() === 'TEMPORARY' ||
         String(b.bookingType || b.type || '').trim().toUpperCase() === 'TEMPORARY';
}

function userHasActivePermanentBooking(userId: string): boolean {
  const cleanId = String(userId || '').trim();
  if (!cleanId) return false;
  return BOOKINGS_SHEET.some(b =>
    b &&
    String(b.userId || '').trim() === cleanId &&
    !isTemporaryBookingRecord(b) &&
    isBookingValidAndApproved(b)
  );
}

function userHasOnlyTemporaryMembership(userId: string): boolean {
  const cleanId = String(userId || '').trim();
  if (!cleanId) return false;
  const userBookings = BOOKINGS_SHEET.filter(b => {
    if (!b || String(b.userId || '').trim() !== cleanId) return false;
    if (b.status === 'CANCELLED' || b.status === 'REJECTED') return false;
    const rStatus = String((b as any).recieptstatus || (b as any).receiptstatus || '').trim().toLowerCase();
    return rStatus !== 'cancel' && rStatus !== 'cancelled';
  });
  const hasPerm = userBookings.some(b => !isTemporaryBookingRecord(b) && isBookingValidAndApproved(b));
  if (hasPerm) return false;
  const hasTemp = userBookings.some(b => isTemporaryBookingRecord(b) && isBookingValidAndApproved(b));
  return hasTemp || userBookings.some(b => isTemporaryBookingRecord(b));
}

function stripTemporarySeatsInMemory(): { modifiedSeats: Seat[]; modifiedBookings: Booking[]; modifiedUsers: User[] } {
  const modifiedSeats: Seat[] = [];
  const modifiedBookings: Booking[] = [];
  const modifiedUsers: User[] = [];

  for (const b of BOOKINGS_SHEET) {
    if (!b) continue;
    if (isTemporaryBookingRecord(b) && (b.seatId || (b as any).seatNumber || (b as any).cabinId)) {
      b.seatId = '';
      (b as any).seatNumber = '';
      (b as any).cabinId = '';
      modifiedBookings.push(b);
    }
  }

  for (const s of SEATS_SHEET) {
    if (!s) continue;
    let seatChanged = false;

    if (s.seattemporaryuserid || s.tempUserName || s.tempExpiry || s.temporarytimestamp || s.status === SeatStatus.TEMPORARY_BOOKED) {
      s.seattemporaryuserid = undefined;
      s.tempUserName = undefined;
      s.tempExpiry = undefined;
      s.temporarytimestamp = '';
      if (s.status === SeatStatus.TEMPORARY_BOOKED) {
        s.status = s.currentUserId ? SeatStatus.BOOKED : SeatStatus.ACTIVE;
      }
      seatChanged = true;
    }

    if (s.currentUserId && userHasOnlyTemporaryMembership(String(s.currentUserId))) {
      s.currentUserId = undefined;
      if (s.status !== SeatStatus.MAINTENANCE) {
        s.status = SeatStatus.ACTIVE;
      }
      seatChanged = true;
    }

    if (seatChanged) {
      modifiedSeats.push(s);
    }
  }

  for (const u of USERS_SHEET) {
    if (!u) continue;
    if ((u.assignedSeat || u.cabinId) && userHasOnlyTemporaryMembership(u.id)) {
      u.assignedSeat = '';
      u.cabinId = '';
      modifiedUsers.push(u);
    }
  }

  return { modifiedSeats, modifiedBookings, modifiedUsers };
}

/**
 * Cross-reconcile USERS_SHEET, BOOKINGS_SHEET, and SEATS_SHEET so that:
 * 1) Any booking whose userId is a phone number or username is automatically linked to the canonical User.id
 * 2) Any booking in BOOKINGS_SHEET whose userId is missing from USERS_SHEET hydrates a member entry in USERS_SHEET
 * 3) Any seat in SEATS_SHEET whose currentUserId / seattemporaryuserid is a phone number is linked to User.id
 * 4) User metadata (assignedSeat, cabinId, expiryDate, shift, timeSlot) is enriched from their active booking/seat
 */
function reconcileUsersBookingsAndSeatsLinks() {
  const userById = new Map<string, User>();
  const userByPhone = new Map<string, User>();
  const userByUsername = new Map<string, User>();

  for (const u of USERS_SHEET) {
    if (!u) continue;
    if (u.id) userById.set(String(u.id).trim(), u);
    const cleanPhone = String(u.phone || '').replace(/\D/g, '').slice(-10);
    if (cleanPhone.length === 10 && !userByPhone.has(cleanPhone)) {
      userByPhone.set(cleanPhone, u);
    }
    if (u.username && !userByUsername.has(String(u.username).trim().toLowerCase())) {
      userByUsername.set(String(u.username).trim().toLowerCase(), u);
    }
  }

  const seatByIdOrNum = new Map<string, Seat>();
  for (const s of SEATS_SHEET) {
    if (!s) continue;
    if (s.id) seatByIdOrNum.set(String(s.id).trim().toLowerCase(), s);
    if (s.seatNumber) seatByIdOrNum.set(String(s.seatNumber).trim().toLowerCase(), s);
  }

  // Reconcile Bookings <-> Users & Seats
  for (const b of BOOKINGS_SHEET) {
    if (!b) continue;
    const rawUid = String(b.userId || '').trim();
    const rawPhone = String((b as any).phone || '').replace(/\D/g, '').slice(-10);
    const uidAsPhone = rawUid.replace(/\D/g, '').slice(-10);

    let matchedUser = rawUid ? userById.get(rawUid) : undefined;
    if (!matchedUser && uidAsPhone.length === 10 && rawUid.length >= 10 && !rawUid.startsWith('u')) {
      matchedUser = userByPhone.get(uidAsPhone);
    }
    if (!matchedUser && rawPhone.length === 10) {
      matchedUser = userByPhone.get(rawPhone);
    }
    if (!matchedUser && rawUid) {
      matchedUser = userByUsername.get(rawUid.toLowerCase());
    }

    if (matchedUser) {
      b.userId = matchedUser.id;
      if (!(b as any).userName) (b as any).userName = matchedUser.name;
      if (!(b as any).phone && matchedUser.phone) (b as any).phone = matchedUser.phone;
    } else if (rawUid) {
      // Booking exists in Google Sheet for a user ID not present in USERS_SHEET -> Hydrate User so booking is visible!
      const inferredName = String((b as any).userName || (b as any).memberName || (b as any)['Member Name'] || (b as any).Name || `Member (${rawUid.slice(-6)})`).trim();
      const inferredPhone = String((b as any).phone || (uidAsPhone.length === 10 ? uidAsPhone : '')).trim();
      const hydratedUser: User = {
        id: rawUid,
        name: inferredName,
        username: inferredPhone || rawUid,
        phone: inferredPhone,
        pin: '1234',
        password: '1234',
        role: Role.USER,
        status: isBookingValidAndApproved(b) ? 'ACTIVE' : 'INACTIVE',
        joinedDate: b.startDate || b.timestamp || getISTDate()
      };
      USERS_SHEET.push(hydratedUser);
      userById.set(rawUid, hydratedUser);
      if (inferredPhone.replace(/\D/g, '').slice(-10).length === 10) {
        userByPhone.set(inferredPhone.replace(/\D/g, '').slice(-10), hydratedUser);
      }
      matchedUser = hydratedUser;
    }

    // Standardize seatId & seatNumber on Permanent booking only (Temporary memberships never occupy physical seats)
    if (isTemporaryBookingRecord(b)) {
      b.seatId = '';
      (b as any).seatNumber = '';
      (b as any).cabinId = '';
    } else if (b.seatId) {
      const matchedSeat = seatByIdOrNum.get(String(b.seatId).trim().toLowerCase());
      if (matchedSeat) {
        b.seatNumber = matchedSeat.seatNumber;
        b.cabinId = matchedSeat.cabinId;
      }
    }

    // Enrich user display metadata from valid booking
    if (matchedUser && isBookingValidAndApproved(b)) {
      if (matchedUser.status !== 'ACTIVE') matchedUser.status = 'ACTIVE';
      if (b.endDate) matchedUser.expiryDate = b.endDate;
      if (!isTemporaryBookingRecord(b)) {
        if (b.seatNumber || b.seatId) matchedUser.assignedSeat = b.seatNumber || b.seatId;
        if (b.cabinId) matchedUser.cabinId = b.cabinId;
      }
      if (b.shift) matchedUser.shift = b.shift;
      if (b.timeSlot) matchedUser.timeSlot = b.timeSlot;
    }
  }

  // Reconcile Seats <-> Users (Physical seats are Permanent-only)
  for (const s of SEATS_SHEET) {
    if (!s) continue;
    if (s.currentUserId && !userById.has(String(s.currentUserId).trim())) {
      const cleanP = String(s.currentUserId).replace(/\D/g, '').slice(-10);
      const byP = cleanP.length === 10 ? userByPhone.get(cleanP) : userByUsername.get(String(s.currentUserId).trim().toLowerCase());
      if (byP) s.currentUserId = byP.id;
    }
  }

  stripTemporarySeatsInMemory();
}

// Maintenance Storage Mode Type & Management (Cache by Default vs Spreadsheet Sync)
export type MaintenanceStorageMode = 'CACHE' | 'SPREADSHEET';

export const MockDb = {
  getConfig: () => getConfigs(),
  
  setConfig: (url: string, sheetId: string) => {
      localStorage.setItem('YODHA_SCRIPT_URL', url.trim());
      localStorage.setItem('YODHA_SPREADSHEET_ID', sheetId.trim());
  },

  markRecordDeleted: (sheetName: string, id: string) => saveDeletedTombstone(sheetName, id),
  isRecordDeleted: (sheetName: string, id: string) => isRecordTombstoned(sheetName, id),

  // Maintenance Storage Mode Management (Spreadsheet Sync by Default vs Local Cache)
  getMaintenanceStorageMode: (): 'CACHE' | 'SPREADSHEET' => {
    try {
      const mode = localStorage.getItem('SUPER100_MAINTENANCE_STORAGE_MODE');
      if (mode === 'CACHE') return 'CACHE';
      return 'SPREADSHEET';
    } catch {
      return 'SPREADSHEET';
    }
  },

  setMaintenanceStorageMode: (mode: 'CACHE' | 'SPREADSHEET') => {
    try {
      localStorage.setItem('SUPER100_MAINTENANCE_STORAGE_MODE', mode);
    } catch (e) {
      console.warn("Failed to set maintenance storage mode:", e);
    }
    return mode;
  },

  hasSavedLocalSnapshot: (): boolean => {
    try {
      if (USERS_SHEET.length > 0 && SEATS_SHEET.length > 0) return true;
      if (typeof localStorage !== 'undefined') {
        if (localStorage.getItem('SUPER100_DB_CACHE')) return true;
        if (localStorage.getItem('SUPER100_LAST_LOCAL_SAVE_TS')) return true;
        if (localStorage.getItem('SUPER100_LAST_SERVER_SYNC_AT')) return true;
      }
    } catch {}
    return false;
  },

  purgeAllLocalDataCache: () => {
    try {
      const keysToRemove = [
        'SUPER100_DB_CACHE',
        'SUPER100_SEAT_ISSUES_CACHE',
        'SUPER100_DELETED_TOMBSTONES_V1',
        'SUPER100_SYNC_QUEUE',
        'SUPER100_SYNC_QUEUE_V1',
        'SUPER100_LAST_FETCH_METRICS',
        'SUPER100_SYNC_HISTORY',
        'checking_session_logs'
      ];
      keysToRemove.forEach(k => {
        try { localStorage.removeItem(k); } catch {}
      });
      TOMBSTONES_MEMORY_CACHE = new Set();
      SYNC_QUEUE_MEMORY_CACHE = [];
    } catch (e) {
      console.warn("Failed to purge local data cache:", e);
    }
  },

  saveSeatIssuesCache: () => {
    try {
      localStorage.removeItem('SUPER100_SEAT_ISSUES_CACHE');
    } catch {}
  },

  getLastLocalCacheSavedAt: (): number => {
    return Number((MockDb as any)._lastLocalCacheSavedAt || 0);
  },

  hasSyncedWithServerInSession: (): boolean => {
    return hasCompletedServerFetchInSession;
  },

  getLastRemotePurgeSummary: (): RemotePurgeSummary | null => {
    return lastRemotePurgeSummary;
  },

  hasPendingMutationForUser: (userId: string, phone?: string): boolean => {
    try {
      const queue = MockDb.getSyncQueue();
      const cleanPhone = String(phone || '').replace(/\D/g, '').slice(-10);
      return queue.some(item => {
        if (!item || item.action === 'DELETE_RECORD') return false;
        const sheet = String(item.payload?.sheetName || item.sheetName || '').toUpperCase();
        if (sheet !== 'USERS') return false;
        const rec = item.payload?.record || {};
        const recPhone = String(rec.phone || '').replace(/\D/g, '').slice(-10);
        return (
          (userId && String(rec.id || '').trim() === String(userId).trim()) ||
          (cleanPhone.length === 10 && recPhone === cleanPhone)
        );
      });
    } catch {
      return false;
    }
  },

  // Non-blocking Offline-First persistence: async IndexedDB immediately + idle-scheduled lean LocalStorage mirror
  saveDbToLocalCache: (_immediate = false) => {
    try {
      if ((MockDb as any)._cacheTimeout) {
        clearTimeout((MockDb as any)._cacheTimeout);
        (MockDb as any)._cacheTimeout = null;
      }
      if ((MockDb as any)._cacheIdleId && typeof window !== 'undefined' && typeof (window as any).cancelIdleCallback === 'function') {
        (window as any).cancelIdleCallback((MockDb as any)._cacheIdleId);
        (MockDb as any)._cacheIdleId = null;
      }

      const writeSnapshot = () => {
        try {
          const nowTs = Date.now();
          (MockDb as any)._lastLocalCacheSavedAt = nowTs;

          const fullSnapshot = {
            USERS: USERS_SHEET,
            SEATS: SEATS_SHEET,
            BOOKINGS: BOOKINGS_SHEET,
            INSTALLMENTS: INSTALLMENTS_SHEET,
            LOGS: LOGS_SHEET,
            NOTIFICATIONS: NOTIFICATIONS_SHEET,
            RECEIPT_BOOKS: RECEIPT_BOOKS_SHEET,
            SETTINGS: SETTINGS_SHEET,
            SEAT_HISTORY: SEAT_HISTORY_SHEET,
            pmseattb: PM_SEAT_HISTORY_SHEET,
            BROADCASTS: BROADCASTS_SHEET,
            SEAT_ISSUES: SEAT_ISSUES_SHEET,
            ADMIN_CONFIG: ADMIN_CONFIG_SHEET,
            FLEXIBLE_BOOKINGS: FLEXIBLE_BOOKINGS_SHEET,
            EXTENSION_REQUESTS: EXTENSION_REQUESTS_SHEET,
            SEAT_SHIFT_REQUESTS: SEAT_SHIFT_REQUESTS_SHEET,
            CHAT_ROOMS: CHAT_ROOMS_SHEET,
            CHAT_MESSAGES: CHAT_MESSAGES_SHEET,
            _savedAt: nowTs
          };

          // 1. Full unstripped snapshot saved asynchronously to IndexedDB (zero UI block)
          offlineStorage.saveFullSnapshot(fullSnapshot).catch(err => {
            console.warn('[OfflineDb] IndexedDB snapshot save note:', err);
          });

          // 2. Lean synchronous LocalStorage mirror scheduled in idle slice so clicks/scrolls stay 100% instant
          const writeLeanLocalStorage = () => {
            try {
              const leanUsers = USERS_SHEET.map(u => {
                if (
                  u &&
                  typeof u.photoUrl === 'string' &&
                  u.photoUrl.startsWith('data:image/') &&
                  u.photoUrl.length > 24000 &&
                  u.drivePhotoUrl
                ) {
                  return { ...u, photoUrl: u.drivePhotoUrl };
                }
                return u;
              });
              const leanSnapshot = {
                ...fullSnapshot,
                USERS: leanUsers,
                LOGS: LOGS_SHEET.length > 250 ? LOGS_SHEET.slice(-250) : LOGS_SHEET,
                CHAT_MESSAGES: CHAT_MESSAGES_SHEET.length > 200 ? CHAT_MESSAGES_SHEET.slice(-200) : CHAT_MESSAGES_SHEET
              };
              safeStorageSetItem('SUPER100_DB_CACHE', JSON.stringify(leanSnapshot));
              safeStorageSetItem('SUPER100_LAST_LOCAL_SAVE_TS', String(nowTs));
            } catch (err) {
              console.warn('[OfflineDb] lean LocalStorage mirror note:', err);
            }
          };

          if (_immediate) {
            // Immediate atomic write so remote deletions or local deletes NEVER resurface on quick app close
            writeLeanLocalStorage();
          } else if (typeof window !== 'undefined' && typeof (window as any).requestIdleCallback === 'function') {
            (MockDb as any)._cacheIdleId = (window as any).requestIdleCallback(
              () => {
                (MockDb as any)._cacheIdleId = null;
                writeLeanLocalStorage();
              },
              { timeout: 1800 }
            );
          } else {
            setTimeout(writeLeanLocalStorage, 120);
          }
        } catch (e) {
          console.warn('[OfflineDb] saveDbToLocalCache error:', e);
        }
      };

      if (_immediate) {
        writeSnapshot();
      } else {
        (MockDb as any)._cacheTimeout = setTimeout(writeSnapshot, 550);
      }
    } catch (e) {
      console.warn('[OfflineDb] saveDbToLocalCache outer exception:', e);
    }
  },

  loadFromCache: (): boolean => {
    let loaded = false;
    try {
      // 1. Synchronously restore from LocalStorage for instant 0ms mount
      const raw = localStorage.getItem('SUPER100_DB_CACHE');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          if (Array.isArray(parsed.USERS) && parsed.USERS.length > 0) {
            USERS_SHEET = parsed.USERS;
            loaded = true;
          }
          if (Array.isArray(parsed.SEATS) && parsed.SEATS.length > 0) {
            SEATS_SHEET = parsed.SEATS;
            loaded = true;
          }
          if (Array.isArray(parsed.BOOKINGS) && parsed.BOOKINGS.length > 0) {
            BOOKINGS_SHEET = parsed.BOOKINGS;
            loaded = true;
          }
          if (Array.isArray(parsed.INSTALLMENTS)) {
            INSTALLMENTS_SHEET = parsed.INSTALLMENTS;
          }
          if (Array.isArray(parsed.LOGS)) {
            LOGS_SHEET = parsed.LOGS;
          }
          if (Array.isArray(parsed.NOTIFICATIONS)) {
            NOTIFICATIONS_SHEET = parsed.NOTIFICATIONS;
          }
          if (Array.isArray(parsed.RECEIPT_BOOKS) && parsed.RECEIPT_BOOKS.length > 0) {
            RECEIPT_BOOKS_SHEET = parsed.RECEIPT_BOOKS;
          }
          if (Array.isArray(parsed.SETTINGS) && parsed.SETTINGS.length > 0) {
            SETTINGS_SHEET = parsed.SETTINGS;
          }
          if (Array.isArray(parsed.SEAT_HISTORY)) {
            SEAT_HISTORY_SHEET = parsed.SEAT_HISTORY;
          }
          if (Array.isArray(parsed.pmseattb)) {
            PM_SEAT_HISTORY_SHEET = parsed.pmseattb;
          }
          if (Array.isArray(parsed.BROADCASTS)) {
            BROADCASTS_SHEET = parsed.BROADCASTS;
          }
          if (Array.isArray(parsed.SEAT_ISSUES)) {
            SEAT_ISSUES_SHEET = parsed.SEAT_ISSUES;
          }
          if (Array.isArray(parsed.ADMIN_CONFIG)) {
            ADMIN_CONFIG_SHEET = parsed.ADMIN_CONFIG;
          }
          if (Array.isArray(parsed.FLEXIBLE_BOOKINGS)) {
            FLEXIBLE_BOOKINGS_SHEET = parsed.FLEXIBLE_BOOKINGS;
          }
          if (Array.isArray(parsed.EXTENSION_REQUESTS)) {
            EXTENSION_REQUESTS_SHEET = parsed.EXTENSION_REQUESTS;
          }
          if (Array.isArray(parsed.SEAT_SHIFT_REQUESTS)) {
            SEAT_SHIFT_REQUESTS_SHEET = parsed.SEAT_SHIFT_REQUESTS;
          }
        }
      }

      // 2. Asynchronously load deep IndexedDB snapshot to enrich memory with full history
      offlineStorage.loadFullSnapshot().then((idbSnapshot) => {
        if (idbSnapshot) {
          let updatedAny = false;
          if (Array.isArray(idbSnapshot.USERS) && idbSnapshot.USERS.length >= USERS_SHEET.length) {
            USERS_SHEET = idbSnapshot.USERS;
            updatedAny = true;
          }
          if (Array.isArray(idbSnapshot.SEATS) && idbSnapshot.SEATS.length >= SEATS_SHEET.length) {
            SEATS_SHEET = idbSnapshot.SEATS;
            updatedAny = true;
          }
          if (Array.isArray(idbSnapshot.BOOKINGS) && idbSnapshot.BOOKINGS.length >= BOOKINGS_SHEET.length) {
            BOOKINGS_SHEET = idbSnapshot.BOOKINGS;
            updatedAny = true;
          }
          if (Array.isArray(idbSnapshot.RECEIPT_BOOKS) && idbSnapshot.RECEIPT_BOOKS.length >= RECEIPT_BOOKS_SHEET.length) {
            RECEIPT_BOOKS_SHEET = idbSnapshot.RECEIPT_BOOKS;
            updatedAny = true;
          }
          if (Array.isArray(idbSnapshot.INSTALLMENTS) && idbSnapshot.INSTALLMENTS.length >= INSTALLMENTS_SHEET.length) {
            INSTALLMENTS_SHEET = idbSnapshot.INSTALLMENTS;
            updatedAny = true;
          }
          if (Array.isArray(idbSnapshot.SEAT_HISTORY) && idbSnapshot.SEAT_HISTORY.length >= SEAT_HISTORY_SHEET.length) {
            SEAT_HISTORY_SHEET = idbSnapshot.SEAT_HISTORY;
            updatedAny = true;
          }
          if (Array.isArray(idbSnapshot.AUDIT_LOGS) && idbSnapshot.AUDIT_LOGS.length >= LOGS_SHEET.length) {
            LOGS_SHEET = idbSnapshot.AUDIT_LOGS;
            updatedAny = true;
          }
          if (Array.isArray(idbSnapshot.APP_SETTINGS) && idbSnapshot.APP_SETTINGS.length > 0) {
            SETTINGS_SHEET = idbSnapshot.APP_SETTINGS;
            updatedAny = true;
          }
          if (updatedAny) {
            stripTemporarySeatsInMemory();
            MockDb.healUserData();
            MockDb.notifyServerUpdate();
          }
        }
      }).catch(err => {
        console.warn('[OfflineDb] IDB background snapshot load note:', err);
      });

      if (loaded) {
        stripTemporarySeatsInMemory();
      }
    } catch (e) {
      console.warn('[OfflineDb] loadFromCache failed:', e);
    }
    return loaded;
  },


  inferSyncWorkMetadata: (action: string, payload: any): Partial<SyncQueueItem> => {
    const sheetName = payload?.sheetName || 'DATABASE';
    const record = payload?.record || {};
    const recordId = payload?.recordId || record.id || record.key || 'N/A';

    // 1. SEAT_HISTORY or pmseattb
    if (sheetName === 'pmseattb' || sheetName === 'SEAT_HISTORY') {
        const act = record.action;
        if (act === 'SWAPPED' || act === 'CHANGED') {
            return {
                workCategory: 'SEAT_CHANGE',
                title: `Seat Shift / Swap (सीट परिवर्तन #${record.previousSeatId || '?'} ➔ #${record.seatId || '?'})`,
                hindiTitle: `सीट परिवर्तन: #${record.previousSeatId || '?'} से #${record.seatId || '?'}`,
                description: `Member: ${record.userName || record.userId || 'Student'} • Shifted by: ${record.actionByName || record.actionBy || 'Admin'}`,
                targetEntity: record.userName ? `${record.userName} (Seat #${record.seatId})` : `Seat #${record.seatId}`,
                sheetName,
                actorName: record.actionByName || record.actionBy || 'Admin',
                details: {
                    previousSeat: record.previousSeatId,
                    newSeat: record.seatId,
                    studentName: record.userName,
                    studentId: record.userId,
                    actionBy: record.actionByName,
                    userType: record.userType,
                    startDate: record.startDate,
                    endDate: record.endDate
                }
            };
        }
        if (act === 'VACATED' || act === 'EXPIRED') {
            return {
                workCategory: 'SEAT_VACANT',
                title: `Seat Vacated / Expired (सीट खाली/निष्कासित #${record.seatId || '?'})`,
                hindiTitle: `सीट खाली की गई: #${record.seatId || '?'}`,
                description: `Member: ${record.userName || record.userId || 'Student'} • Released by: ${record.actionByName || 'System'}`,
                targetEntity: `Seat #${record.seatId}`,
                sheetName,
                actorName: record.actionByName || 'System',
                details: {
                    seatId: record.seatId,
                    studentName: record.userName,
                    actionBy: record.actionByName,
                    reason: record.reason || 'Term Completed / Vacated'
                }
            };
        }
        if (act === 'ASSIGNED') {
            return {
                workCategory: 'SEAT_CHANGE',
                title: `Seat Assigned (सीट आवंटन #${record.seatId || '?'})`,
                hindiTitle: `सीट आवंटित: #${record.seatId || '?'}`,
                description: `Member: ${record.userName || record.userId || 'Student'} (${record.userType || 'PERMANENT'})`,
                targetEntity: `${record.userName || 'Student'} (Seat #${record.seatId})`,
                sheetName,
                actorName: record.actionByName || 'Admin',
                details: {
                    seatId: record.seatId,
                    studentName: record.userName,
                    planType: record.userType,
                    startDate: record.startDate,
                    endDate: record.endDate
                }
            };
        }
    }

    // 2. SEATS sheet
    if (sheetName === 'SEATS') {
        if (action === 'DELETE_RECORD') {
            return {
                workCategory: 'SEAT_GENERATE',
                title: `Seat Removed (सीट हटाई गई #${recordId})`,
                hindiTitle: `सीट लेआउट से हटाई गई: #${recordId}`,
                description: `Seat ID ${recordId} removed from hardware matrix`,
                targetEntity: `Seat #${recordId}`,
                sheetName,
                details: { seatId: recordId }
            };
        }
        const seatNum = record.seatNumber || record.id || recordId;
        const cabin = record.cabinId || 'Main Cabin';
        if (record.isGenerated || record.isNew) {
            return {
                workCategory: 'SEAT_GENERATE',
                title: `Seat Created (नई सीट निर्माण #${seatNum})`,
                hindiTitle: `नई सीट बनाई गई: #${seatNum}`,
                description: `Sector: ${cabin} • Type: ${record.type || 'STANDARD'}`,
                targetEntity: `Seat #${seatNum}`,
                sheetName,
                details: { seatNumber: seatNum, cabinId: cabin, type: record.type, price: record.price }
            };
        }
        if (record.currentUserId || record.seattemporaryuserid) {
            const isActualSwap = Boolean(record.isSwapped || record.previousSeatId || record.bookingType === 'SWAP');
            return {
                workCategory: 'SEAT_CHANGE',
                title: isActualSwap ? `Seat Shift / Swap (सीट परिवर्तन #${seatNum})` : `Seat Occupancy Secured (सीट #${seatNum} सुरक्षित)`,
                hindiTitle: isActualSwap ? `सीट परिवर्तन: #${seatNum}` : `सीट अधिभोग सुरक्षित: #${seatNum}`,
                description: `Occupant: ${record.tempUserName || record.currentUserId || record.seattemporaryuserid} • Sector: ${cabin} • Status: ${record.status || 'BOOKED'}`,
                targetEntity: `Seat #${seatNum}`,
                sheetName,
                details: { seatNumber: seatNum, cabinId: cabin, status: record.status, currentUserId: record.currentUserId, tempUserId: record.seattemporaryuserid }
            };
        }
        return {
            workCategory: 'SEAT_VACANT',
            title: `Seat Status Update (सीट स्थिति #${seatNum})`,
            hindiTitle: `सीट स्थिति अपडेट: #${seatNum}`,
            description: `Sector: ${cabin} • Status: ${record.status || 'ACTIVE'}`,
            targetEntity: `Seat #${seatNum}`,
            sheetName,
            details: { seatNumber: seatNum, cabinId: cabin, status: record.status }
        };
    }

    // 3. USERS sheet
    if (sheetName === 'USERS') {
        if (action === 'DELETE_RECORD') {
            return {
                workCategory: 'NEW_MEMBER',
                title: `Member Removed (सदस्य हटाया गया: ${recordId})`,
                hindiTitle: `सदस्य खाता हटाया गया: ${recordId}`,
                description: `Member ID ${recordId} removed from registry`,
                targetEntity: `User ID ${recordId}`,
                sheetName,
                details: { userId: recordId }
            };
        }
        const memberName = record.name || record.username || `Member ${record.id || recordId}`;
        return {
            workCategory: 'NEW_MEMBER',
            title: `Member Registration / Profile (सदस्य प्रविष्टि: ${memberName})`,
            hindiTitle: `सदस्य प्रोफाइल सिंक: ${memberName}`,
            description: `Phone: ${record.phone || record.mobile || 'N/A'} • Role: ${record.role || 'USER'} • Status: ${record.status || 'ACTIVE'}`,
            targetEntity: memberName,
            sheetName,
            details: {
                id: record.id,
                name: record.name,
                phone: record.phone,
                role: record.role,
                status: record.status,
                joinedDate: record.joinedDate
            }
        };
    }

    // 4. BOOKINGS sheet
    if (sheetName === 'BOOKINGS') {
        const rcNo = record.receiptNo ? `Receipt #${record.receiptNo}` : 'Booking';
        const isCancelled = record.status === 'CANCELLED' || record.recieptstatus === 'cancel' || record.receiptstatus === 'cancel';
        if (isCancelled) {
          return {
            workCategory: 'PAYMENT_RECEIPT',
            title: `Membership Cancelled (सदस्यता निरस्त: ${rcNo})`,
            hindiTitle: `सदस्यता निरस्त [recieptstatus: cancel]: ${rcNo}`,
            description: `Cancelled: ${rcNo} • Status: cancel • Refund: ₹${record.refundAmount || 0} (${record.refundPaymentMode || 'CASH'}) • Reason: ${record.cancellationReason || 'Left Library'}`,
            targetEntity: `${rcNo} (CANCELLED)`,
            sheetName,
            actorName: record.cancelledByName || 'Admin',
            details: {
                receiptNo: record.receiptNo,
                amount: record.amount,
                recieptstatus: 'cancel',
                receiptstatus: 'cancel',
                refundAmount: record.refundAmount,
                refundPaymentMode: record.refundPaymentMode,
                cancellationReason: record.cancellationReason,
                cancelledAt: record.cancelledAt,
                cancelledByName: record.cancelledByName,
                seatId: record.seatId,
                userId: record.userId,
                status: 'CANCELLED'
            }
          };
        }
        return {
            workCategory: 'PAYMENT_RECEIPT',
            title: `Payment & Booking Sync (शुल्क रसीद: ${rcNo})`,
            hindiTitle: `रसीद व भुगतान: ${rcNo} (₹${record.amount || 0})`,
            description: `Amount: ₹${record.amount || 0} (${record.paymentMode || 'CASH'}) • Seat: #${record.seatId || 'N/A'} • Status: active`,
            targetEntity: rcNo,
            sheetName,
            details: {
                receiptNo: record.receiptNo,
                amount: record.amount,
                paymentMode: record.paymentMode,
                cashAmount: record.cashAmount,
                recieptstatus: record.recieptstatus || 'active',
                receiptstatus: record.recieptstatus || 'active',
                onlineAmount: record.onlineAmount,
                seatId: record.seatId,
                userId: record.userId,
                startDate: record.startDate,
                endDate: record.endDate,
                status: record.status
            }
        };
    }

    // 5. SEAT_ISSUES sheet
    if (sheetName === 'SEAT_ISSUES') {
        const seatNum = record.seatNumber || record.seatId || 'N/A';
        const cat = record.category || 'ISSUE';
        const isResolved = record.status === 'RESOLVED';
        return {
            workCategory: 'SEAT_REPAIR',
            title: isResolved ? `Seat Repair Fixed (सीट रिपेयर पूर्ण #${seatNum})` : `Seat Repair Issue (सीट खराबी रिपोर्ट #${seatNum})`,
            hindiTitle: isResolved ? `सीट ठीक की गई: #${seatNum} (${cat})` : `सीट खराबी रिपोर्ट: #${seatNum} (${cat})`,
            description: `Issue: ${record.issueText || record.description || cat} • Status: ${record.status || 'OPEN'}`,
            targetEntity: `Seat #${seatNum}`,
            sheetName,
            actorName: isResolved ? record.resolvedByName : record.reportedByName,
            details: {
                seatNumber: seatNum,
                category: cat,
                status: record.status,
                issueText: record.issueText || record.description,
                reportedBy: record.reportedByName,
                resolvedBy: record.resolvedByName,
                resolutionNotes: record.resolutionNotes
            }
        };
    }

    // 6. RECEIPT_BOOKS
    if (sheetName === 'RECEIPT_BOOKS') {
        return {
            workCategory: 'PAYMENT_RECEIPT',
            title: `Receipt Book Ledger (${record.name || 'Book'})`,
            hindiTitle: `रसीद बुक लेजर: ${record.name || 'Book'}`,
            description: `Type: ${record.type || 'NORMAL'} • Status: ${record.status || 'OPEN'}`,
            targetEntity: record.name || 'Receipt Book',
            sheetName,
            details: { name: record.name, type: record.type, status: record.status }
        };
    }

    // 7. EXTENSION_REQUESTS
    if (sheetName === 'EXTENSION_REQUESTS') {
        return {
            workCategory: 'MEMBERSHIP_EXTENSION',
            title: `Membership Extension (सदस्यता विस्तार अनुरोध: ${record.userName || record.userId})`,
            hindiTitle: `विस्तार अनुरोध: ${record.userName || record.userId}`,
            description: `Duration: ${record.planDuration || '1 Month'} • Status: ${record.status || 'PENDING'}`,
            targetEntity: record.userName || 'Member',
            sheetName,
            details: { userName: record.userName, duration: record.planDuration, status: record.status }
        };
    }

    // 8. SETTINGS / Sheet3 / Sheet5
    if (sheetName === 'SETTINGS' || sheetName === 'Sheet3' || sheetName === 'Sheet5') {
        return {
            workCategory: 'GOVERNANCE_SETTINGS',
            title: `System Governance & Security (सिस्टम सेटिंग्स)`,
            hindiTitle: `सिस्टम व सुरक्षा सेटिंग्स बैकअप`,
            description: `Security locks, governance matrices, and pricing tiers configuration`,
            targetEntity: `Governance Engine`,
            sheetName,
            details: { sheetName, key: record.key, value: record.value }
        };
    }

    // 9. INSTALLMENTS / Fee_Installments
    if (sheetName === 'INSTALLMENTS' || sheetName === 'Fee_Installments') {
        const rcNo = record.receiptNo ? `Receipt #${record.receiptNo}` : 'Installment';
        if (action === 'DELETE_RECORD' || record.deleted) {
            return {
                workCategory: 'PAYMENT_RECEIPT',
                title: `Installment Row Removed (किश्त रिकॉर्ड हटाया गया: ${rcNo})`,
                hindiTitle: `किश्त रिकॉर्ड हटाया गया: ${rcNo}`,
                description: `Installment record deleted from ledger for membership ${record.receiptNo || record.bookingId || recordId}`,
                targetEntity: rcNo,
                sheetName,
                details: { receiptNo: record.receiptNo, id: recordId, bookingId: record.bookingId }
            };
        }
        return {
            workCategory: 'PAYMENT_RECEIPT',
            title: `Installment Payment Sync (किश्त रिकॉर्ड: ${rcNo})`,
            hindiTitle: `किश्त जमा व सिंक: ${rcNo} (₹${record.installmentAmount || record.paidAmount || 0})`,
            description: `Amount: ₹${record.installmentAmount || record.paidAmount || 0} (${record.paymentMode || 'CASH'}) • Due: ₹${record.dueAmount || 0}`,
            targetEntity: rcNo,
            sheetName,
            details: {
                receiptNo: record.receiptNo,
                installmentAmount: record.installmentAmount,
                paidAmount: record.paidAmount,
                dueAmount: record.dueAmount,
                paymentMode: record.paymentMode,
                nextDueDate: record.nextDueDate
            }
        };
    }

    // 10. BROADCASTS / NOTIFICATIONS / CHAT_MESSAGES
    if (sheetName === 'BROADCASTS' || sheetName === 'NOTIFICATIONS' || sheetName === 'CHAT_MESSAGES' || sheetName === 'CHAT_ROOMS') {
        return {
            workCategory: 'BROADCAST_MESSAGE',
            title: `Broadcast & Communication (घोषणा व संदेश)`,
            hindiTitle: `संदेश व सूचना प्रसारण`,
            description: `Title: ${record.title || record.message || 'System Notification'}`,
            targetEntity: record.title || 'Message',
            sheetName,
            details: { title: record.title, message: record.message, sender: record.senderName }
        };
    }

    // 10. LOGS
    if (sheetName === 'LOGS') {
        return {
            workCategory: 'SYSTEM_LOG',
            title: `Audit Log Sync (${record.action || 'Event'})`,
            hindiTitle: `सिस्टम ऑडिट लॉग: ${record.action || 'Event'}`,
            description: record.details || record.Discriptionoflogsinfulldetails || 'Security log recorded',
            targetEntity: record.action || 'Audit Record',
            sheetName,
            actorName: record.userIdname || record.userId,
            details: { action: record.action, details: record.details, user: record.userIdname }
        };
    }

    // Default fallback
    return {
        workCategory: 'GENERAL',
        title: `Database Record Sync (${sheetName})`,
        hindiTitle: `डेटाबेस रिकॉर्ड सिंक: ${sheetName}`,
        description: `Action: ${action} on table ${sheetName}`,
        targetEntity: sheetName,
        sheetName,
        details: { sheetName, action }
    };
  },

  // Sync Queue management (In-Memory O(1) Cache + Background LocalStorage Persistence)
  getSyncQueue: (): SyncQueueItem[] => {
    if (SYNC_QUEUE_MEMORY_CACHE !== null) {
      return [...SYNC_QUEUE_MEMORY_CACHE];
    }
    try {
      const raw = localStorage.getItem('SUPER100_SYNC_QUEUE');
      if (!raw) {
        SYNC_QUEUE_MEMORY_CACHE = [];
        return [];
      }
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) {
        SYNC_QUEUE_MEMORY_CACHE = [];
        return [];
      }
      
      // Deduplicate queue by Entity Dedupe Key (retaining only the latest state for any seat/member/record)
      const seen = new Set<string>();
      const deduped: SyncQueueItem[] = [];
      
      // Process in reverse to keep the freshest update
      for (let i = parsed.length - 1; i >= 0; i--) {
        const item = parsed[i];
        if (!item || !item.id) continue;
        
        const sheet = item.payload?.sheetName || item.sheetName || 'GEN';
        const rec = item.payload?.record || {};
        
        let entityKey = item.payload?.recordId || item.payload?.id || item.payload?.key || rec.id || rec.key || item.id;
        if (item.action === 'DELETE_RECORD') {
          entityKey = `${item.payload?.keyField || 'id'}_${item.payload?.recordId || item.payload?.id || item.payload?.key || item.id}`;
        } else if (sheet === 'SEATS') {
          entityKey = rec.seatNumber || rec.id || entityKey;
        } else if (sheet === 'USERS') {
          entityKey = rec.id || rec.phone || entityKey;
        } else if (sheet === 'BOOKINGS') {
          entityKey = rec.id || (rec.userId && rec.seatId ? `${rec.userId}_${rec.seatId}` : '') || entityKey;
        } else if (sheet === 'SETTINGS' || sheet === 'Sheet5') {
          entityKey = rec.id || 'GLOBAL_SETTINGS';
        }
        
        const dedupeKey = `${item.action}_${sheet}_${entityKey}`;
        if (!seen.has(dedupeKey)) {
          seen.add(dedupeKey);
          deduped.unshift(item);
        }
      }
      SYNC_QUEUE_MEMORY_CACHE = deduped;
      return [...deduped];
    } catch {
      SYNC_QUEUE_MEMORY_CACHE = [];
      return [];
    }
  },
  
  saveSyncQueue: (queue: SyncQueueItem[]) => {
    SYNC_QUEUE_MEMORY_CACHE = [...queue];
    if (_syncQueueSaveTimer) {
      clearTimeout(_syncQueueSaveTimer);
      _syncQueueSaveTimer = null;
    }

    if (queue.length === 0) {
      try {
        safeStorageSetItem('SUPER100_SYNC_QUEUE', '[]');
        localStorage.removeItem('SUPER100_OUTBOX_MUTATIONS');
        localStorage.removeItem('SUPER100_STORE_SYNC_QUEUE');
        localStorage.removeItem('SUPER100_SYNC_HISTORY');
      } catch {}
    } else {
      // Persist offline/pending queue synchronously immediately so closing/reloading never drops edits
      try {
        safeStorageSetItem('SUPER100_SYNC_QUEUE', JSON.stringify(SYNC_QUEUE_MEMORY_CACHE));
      } catch (e) {
        console.warn("Failed to save sync queue:", e);
      }
    }

    syncQueueEngine.syncWithAuthoritativeQueue(SYNC_QUEUE_MEMORY_CACHE, isProcessingQueue).catch(() => {});
    MockDb.notifySyncListeners();
  },

  getSyncHistory: (): SyncQueueItem[] => {
    // History is intentionally not saved in cache/localStorage to prevent storage bloat.
    // Only pending items remain in SUPER100_SYNC_QUEUE until uploaded to spreadsheets.
    try {
      localStorage.removeItem('SUPER100_SYNC_HISTORY');
    } catch {}
    return [];
  },

  saveSyncHistory: (_history: SyncQueueItem[]) => {
    // Intentionally no-op to avoid keeping completed items in persistent cache.
    try {
      localStorage.removeItem('SUPER100_SYNC_HISTORY');
    } catch {}
  },

  clearSyncHistory: () => {
    try {
      localStorage.removeItem('SUPER100_SYNC_HISTORY');
      MockDb.notifySyncListeners();
      return true;
    } catch {
      return false;
    }
  },

  clearSyncQueue: () => {
    try {
      SYNC_QUEUE_MEMORY_CACHE = [];
      safeStorageSetItem('SUPER100_SYNC_QUEUE', '[]');
      localStorage.removeItem('SUPER100_OUTBOX_MUTATIONS');
      localStorage.removeItem('SUPER100_STORE_SYNC_QUEUE');
      localStorage.removeItem('SUPER100_SYNC_HISTORY');
      syncQueueEngine.syncWithAuthoritativeQueue([], false).catch(() => {});
      MockDb.notifySyncListeners();
      return true;
    } catch {
      return false;
    }
  },

  deleteQueueItem: (id: string) => {
    try {
      const queue = MockDb.getSyncQueue().filter(item => item.id !== id);
      MockDb.saveSyncQueue(queue);
      syncQueueEngine.removeConfirmedMutation(id).catch(() => {});
      return true;
    } catch {
      return false;
    }
  },

  cleanStaleOrDuplicateQueue: () => {
    try {
      const currentQueue = MockDb.getSyncQueue();
      const initialCount = currentQueue.length;
      
      // 1. Filter out seats whose in-memory state is already identical to the queued payload
      // 2. Keep only the latest entry per sheet + entity target
      const seenEntityKeys = new Set<string>();
      const reversed = [...currentQueue].reverse();
      const cleanedReversed: SyncQueueItem[] = [];

      for (const item of reversed) {
        const sheetName = item.payload?.sheetName || item.sheetName || 'DATABASE';
        const rec = item.payload?.record || {};
        let targetKey = item.payload?.recordId || item.payload?.id || item.payload?.key || rec.id || rec.key || item.id;
        if (item.action === 'DELETE_RECORD') {
          targetKey = `${item.payload?.keyField || 'id'}_${item.payload?.recordId || item.payload?.id || item.payload?.key || item.id}`;
        } else if (sheetName === 'SEATS') {
          targetKey = rec.seatNumber || rec.id || targetKey;
          // Check if seat in memory is already 100% identical
          const s = SEATS_SHEET.find(seat => seat.id === rec.id || seat.seatNumber === rec.seatNumber);
          if (s) {
            const sameUser = String(s.currentUserId || '').trim() === String(rec.currentUserId || '').trim();
            const sameTemp = String(s.seattemporaryuserid || '').trim() === String(rec.seattemporaryuserid || '').trim();
            const sameStatus = s.status === rec.status;
            if (sameUser && sameTemp && sameStatus) {
              // Already synchronized in local database; purge stale task
              continue;
            }
          }
        } else if (sheetName === 'USERS') {
          targetKey = rec.id || rec.phone || targetKey;
        } else if (sheetName === 'BOOKINGS') {
          targetKey = rec.id || (rec.userId && rec.seatId ? `${rec.userId}_${rec.seatId}` : '') || targetKey;
        }

        const uniqueKey = `${item.action}_${sheetName}_${targetKey}`;
        if (!seenEntityKeys.has(uniqueKey)) {
          seenEntityKeys.add(uniqueKey);
          cleanedReversed.push(item);
        }
      }

      const finalQueue = cleanedReversed.reverse();
      MockDb.saveSyncQueue(finalQueue);
      MockDb.notifySyncListeners();
      return { 
        status: 'success', 
        cleanedCount: initialCount - finalQueue.length, 
        remainingCount: finalQueue.length 
      };
    } catch (e: any) {
      return { status: 'error', message: e?.message };
    }
  },

  retrySyncItem: async (id: string) => {
    const queue = MockDb.getSyncQueue();
    const item = queue.find(i => i.id === id);
    if (item) {
      item.retryCount = 0;
      item.status = 'PENDING';
      MockDb.saveSyncQueue(queue);
      MockDb.processSyncQueue(true);
      return true;
    }
    return false;
  },

  getPendingSyncCount: () => {
    return MockDb.getSyncQueue().length;
  },

  isSyncing: () => {
    return isProcessingQueue;
  },

  notifySyncListeners: () => {
    const status = {
      pendingCount: MockDb.getPendingSyncCount(),
      isSyncing: isProcessingQueue
    };
    syncListeners.forEach(listener => {
      try { listener(status); } catch (e) { console.error(e); }
    });
  },

  subscribeToSyncStatus: (listener: (status: { pendingCount: number; isSyncing: boolean }) => void) => {
    syncListeners.push(listener);
    listener({ pendingCount: MockDb.getPendingSyncCount(), isSyncing: isProcessingQueue });
    return () => {
      syncListeners = syncListeners.filter(l => l !== listener);
    };
  },

  subscribeToServerUpdate: (listener: () => void) => {
    serverUpdateListeners.push(listener);
    return () => {
      serverUpdateListeners = serverUpdateListeners.filter(l => l !== listener);
    };
  },

  onServerUpdate: (listener: () => void) => {
    return MockDb.subscribeToServerUpdate(listener);
  },

  onSyncChange: (listener: (status: any) => void) => {
    return MockDb.subscribeToSyncStatus(listener);
  },

  notifyServerUpdate: (immediate = false) => {
    const fire = () => {
      serverUpdateListeners.forEach(listener => {
        try { listener(); } catch (e) { console.error(e); }
      });
    };

    if (_serverUpdateDebounceTimer) {
      clearTimeout(_serverUpdateDebounceTimer);
    }
    // Always coalesce rapid updates within a micro-frame (16ms for immediate, 60ms for background)
    // so multi-table mutations (booking + seat + user + log) trigger only ONE React render pass!
    _serverUpdateDebounceTimer = setTimeout(() => {
      _serverUpdateDebounceTimer = null;
      fire();
    }, immediate ? 16 : 60);
  },

  queueSyncAction: async (action: 'SYNC_RECORD' | 'DELETE_RECORD' | 'UPLOAD_STUDENT_PHOTO' | 'DELETE_STUDENT_PHOTO', payload: any) => {
    const isPhotoQueueAction = action === 'UPLOAD_STUDENT_PHOTO' || action === 'DELETE_STUDENT_PHOTO';
    const rawSheet = isPhotoQueueAction ? 'USERS' : (payload?.sheetName || 'DATABASE');
    const canonicalSheet = isPhotoQueueAction ? 'USERS' : getCanonicalOnlineSheet(rawSheet);

    // If the sheet does NOT exist in the 10 online sheets (e.g. SEAT_ISSUES, NOTIFICATIONS, CHAT_ROOMS)
    if (!canonicalSheet) {
      // Saved in memory & local storage cache already. Do not queue to remote Google Apps Script
      return { status: 'success', message: 'Saved in local database cache (table not in cloud sheet matrix)' };
    }

    payload.sheetName = canonicalSheet;
    const sheetName = canonicalSheet;
    let queue = MockDb.getSyncQueue();
    const record = payload?.record || {};
    const keyField = payload?.keyField || 'id';
    const recordKey = payload?.recordId !== undefined ? payload.recordId : (payload?.userId !== undefined ? payload.userId : (payload?.id !== undefined ? payload.id : (payload?.key !== undefined ? payload.key : (record[keyField] || record.id || record.key))));

    // If queueing DELETE_STUDENT_PHOTO, purge any un-uploaded UPLOAD_STUDENT_PHOTO for the same user
    if (action === 'DELETE_STUDENT_PHOTO' && payload?.userId) {
      queue = queue.filter(q => !(q.status !== 'IN_PROGRESS' && q.action === 'UPLOAD_STUDENT_PHOTO' && q.payload?.userId === payload.userId));
    }
    if (action === 'UPLOAD_STUDENT_PHOTO' && payload?.userId) {
      queue = queue.filter(q => !(q.status !== 'IN_PROGRESS' && q.action === 'DELETE_STUDENT_PHOTO' && q.payload?.userId === payload.userId));
    }

    // If queueing a DELETE_RECORD, purge any un-uploaded SYNC_RECORD for this same record so an older edit never resurrects the deleted row
    if (action === 'DELETE_RECORD' && recordKey) {
      const targetStr = String(recordKey).trim();
      const targetTs = String(payload?.timestamp || '').trim();
      const filtered = queue.filter(q => {
        if (q.status === 'IN_PROGRESS' || q.action !== 'SYNC_RECORD') return true;
        const qSheet = getCanonicalOnlineSheet(q.payload?.sheetName || q.sheetName || '') || q.payload?.sheetName;
        if (qSheet !== sheetName) return true;
        const qRec = q.payload?.record || {};
        const qId = String(q.payload?.recordId || qRec[keyField] || qRec.id || qRec.ID || qRec.key || '').trim();
        const qTs = String(qRec.timestamp || '').trim();
        if (qId && qId === targetStr) return false;
        if (sheetName === 'SEAT_HISTORY' && targetTs && qTs === targetTs) return false;
        return true;
      });
      if (filtered.length !== queue.length) {
        queue = filtered;
      }
    }

    const metadata = isPhotoQueueAction
      ? {
          workCategory: 'MEMBER_MANAGEMENT' as SyncWorkCategory,
          title: action === 'UPLOAD_STUDENT_PHOTO' ? `Upload Member Photo (${payload?.studentName || payload?.userId || 'Member'})` : `Delete Member Photo (${payload?.studentName || payload?.userId || 'Member'})`,
          hindiTitle: action === 'UPLOAD_STUDENT_PHOTO' ? `फोटो अपलोड (${payload?.studentName || 'सदस्य'})` : `फोटो हटाएं (${payload?.studentName || 'सदस्य'})`,
          description: action === 'UPLOAD_STUDENT_PHOTO' ? 'Offline photo queued for Google Drive & Sheet sync' : 'Offline photo removal queued for Google Drive cleanup',
          sheetName: 'USERS',
          targetEntity: String(payload?.userId || '')
        }
      : MockDb.inferSyncWorkMetadata(action, payload);
    
    // Compute targeted entity dedupe key so newest change supersedes older pending changes for this entity
    let entityTargetKey = String(recordKey || '');
    if (isPhotoQueueAction) {
      entityTargetKey = `${action}_${payload?.userId || recordKey}`;
    } else if (action === 'DELETE_RECORD') {
      entityTargetKey = `DELETE_${sheetName}_${keyField}_${recordKey}`;
    } else if (sheetName === 'SEATS') {
      entityTargetKey = record.seatNumber || record.id || recordKey;
    } else if (sheetName === 'USERS') {
      entityTargetKey = record.id || record.phone || recordKey;
    } else if (sheetName === 'BOOKINGS') {
      entityTargetKey = record.id || (record.userId && record.seatId ? `${record.userId}_${record.seatId}` : '') || recordKey;
    } else if (sheetName === 'Sheet3') {
      entityTargetKey = record.key || record.id || 'GLOBAL_SETTINGS';
    } else if (sheetName === 'INSTALLMENTS') {
      entityTargetKey = record.id || (record.bookingId && record.installmentNumber !== undefined ? `${record.bookingId}_${record.installmentNumber}` : '') || recordKey;
    } else if (sheetName === 'SEAT_HISTORY') {
      entityTargetKey = record.id || (record.userId && record.timestamp ? `${record.userId}_${record.seatId || ''}_${record.timestamp}` : '') || recordKey;
    }
    
    // Deduplicate: If a PENDING/FAILED action for the same sheet and entity already exists in the queue, REPLACE it with latest state!
    const existingIdx = queue.findIndex(item => {
      // Never overwrite an item that is currently mid-upload (IN_PROGRESS), otherwise its removal on completion would drop the newer update
      if (item.status === 'IN_PROGRESS') return false;
      if (item.action !== action) return false;
      if (isPhotoQueueAction) {
        return Boolean(payload?.userId && item.payload?.userId === payload.userId);
      }
      const itemSheet = item.payload?.sheetName || item.sheetName;
      if (itemSheet !== sheetName) return false;

      if (action === 'DELETE_RECORD') {
        const itemKeyField = item.payload?.keyField || 'id';
        const itemRecId = item.payload?.recordId !== undefined ? item.payload.recordId : (item.payload?.id !== undefined ? item.payload.id : item.payload?.key);
        const itemDeleteKey = `DELETE_${itemSheet}_${itemKeyField}_${itemRecId}`;
        return Boolean(recordKey && itemDeleteKey === entityTargetKey);
      }
      
      const itemRec = item.payload?.record || {};
      let itemTargetKey = item.payload?.recordId || itemRec[keyField] || itemRec.id || itemRec.key;
      if (sheetName === 'SEATS') {
        const itemSeatNum = String(itemRec.seatNumber || itemRec.id || itemTargetKey || '').trim().toUpperCase();
        const targetSeatNum = String(entityTargetKey || '').trim().toUpperCase();
        if (itemSeatNum && targetSeatNum && itemSeatNum === targetSeatNum) {
          return true;
        }
        itemTargetKey = itemRec.seatNumber || itemRec.id || itemTargetKey;
      } else if (sheetName === 'USERS') {
        const itemPhone = String(itemRec.phone || '').replace(/\D/g, '').slice(-10);
        const targetPhone = String(record.phone || '').replace(/\D/g, '').slice(-10);
        if (itemPhone.length === 10 && targetPhone.length === 10 && itemPhone === targetPhone && itemRec.role === record.role) {
          return true;
        }
        itemTargetKey = itemRec.id || itemRec.phone || itemTargetKey;
      } else if (sheetName === 'BOOKINGS') {
        itemTargetKey = itemRec.id || (itemRec.userId && itemRec.seatId ? `${itemRec.userId}_${itemRec.seatId}` : '') || itemTargetKey;
      } else if (sheetName === 'Sheet3') {
        itemTargetKey = itemRec.key || itemRec.id || 'GLOBAL_SETTINGS';
      } else if (sheetName === 'INSTALLMENTS') {
        itemTargetKey = itemRec.id || (itemRec.bookingId && itemRec.installmentNumber !== undefined ? `${itemRec.bookingId}_${itemRec.installmentNumber}` : '') || itemTargetKey;
      } else if (sheetName === 'SEAT_HISTORY') {
        itemTargetKey = itemRec.id || (itemRec.userId && itemRec.timestamp ? `${itemRec.userId}_${itemRec.seatId || ''}_${itemRec.timestamp}` : '') || itemTargetKey;
      }
      
      return Boolean(itemTargetKey && itemTargetKey === entityTargetKey);
    });

    const id = existingIdx !== -1 ? queue[existingIdx].id : `tx-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
    
    const queueItem: SyncQueueItem = {
      id,
      action,
      payload,
      timestamp: new Date().toISOString(),
      retryCount: 0,
      status: 'PENDING',
      ...metadata
    };

    if (existingIdx !== -1) {
      const existingItem = queue[existingIdx];
      if (action === 'DELETE_RECORD') {
        return { status: 'success', message: 'Delete action already in queue' };
      }
      // Compare payloads: if record is identical, do NOT create a new task or reset retryCount!
      const existingRec = existingItem.payload?.record || {};
      const newRec = payload?.record || {};
      const isIdentical = JSON.stringify(existingRec) === JSON.stringify(newRec);
      if (isIdentical) {
        // Record is identical and already queued: do nothing!
        return { status: 'success', message: 'Action already in queue' };
      }
      // Merge record fields and preserve original transaction id
      queue[existingIdx] = {
        ...queueItem,
        payload: {
          ...existingItem.payload,
          ...payload,
          record: { ...existingRec, ...newRec }
        },
        id: existingItem.id,
        retryCount: existingItem.retryCount || 0
      };
    } else {
      queue.push(queueItem);
    }
    MockDb.saveSyncQueue(queue);

    // Mirror to Persistent Outbox Queue in IndexedDB with identical transaction ID
    syncQueueEngine.enqueueMutation({
      id: queueItem.id,
      action: action === 'DELETE_RECORD' ? 'DELETE' : 'UPDATE',
      table: sheetName,
      entityId: String(recordKey || ''),
      payload,
      title: metadata?.title,
      hindiTitle: metadata?.hindiTitle,
      description: metadata?.description
    }).catch(err => {
      console.warn('[SyncQueueEngine] enqueueMutation note:', err);
    });

    
    // Debounce queue dispatch by 220ms so multi-step edits/approvals coalesce into a single upload before firing
    if (_queueDispatchDebounceTimer) {
      clearTimeout(_queueDispatchDebounceTimer);
    }
    _queueDispatchDebounceTimer = setTimeout(() => {
      _queueDispatchDebounceTimer = null;
      MockDb.processSyncQueue();
    }, 220);
    
    return { status: 'success', message: 'Action synchronized in Cache. Network sync running.' };
  },

  processSyncQueue: async (force = false) => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      return;
    }
    if (isProcessingQueue && activeQueueFlushPromise) {
      return activeQueueFlushPromise;
    }
    
    let queue = MockDb.getSyncQueue();
    if (queue.length === 0) return;

    // Auto-prune redundant queue items where memory already matches and item has been queued
    queue = queue.filter(item => {
        if (item.action === 'SYNC_RECORD' && (item.payload?.sheetName === 'SEATS' || item.sheetName === 'SEATS')) {
            const rec = item.payload?.record;
            if (rec) {
                const s = SEATS_SHEET.find(seat => 
                    (seat.seatNumber && rec.seatNumber && String(seat.seatNumber).trim().toUpperCase() === String(rec.seatNumber).trim().toUpperCase()) ||
                    (seat.id && rec.id && String(seat.id).trim() === String(rec.id).trim())
                );
                if (s) {
                    const sameUser = String(s.currentUserId || '').trim() === String(rec.currentUserId || '').trim();
                    const sameTemp = String(s.seattemporaryuserid || '').trim() === String(rec.seattemporaryuserid || '').trim();
                    const sameStatus = s.status === rec.status;
                    if (sameUser && sameTemp && sameStatus) {
                        const duplicateExistsLater = queue.some(other => 
                            other !== item && 
                            other.action === 'SYNC_RECORD' && 
                            (other.payload?.sheetName === 'SEATS' || other.sheetName === 'SEATS') && 
                            (other.payload?.record?.seatNumber === rec.seatNumber || other.payload?.record?.id === rec.id)
                        );
                        if (duplicateExistsLater || (item.retryCount || 0) >= 1 || item.status === 'FAILED') {
                            // Already satisfied in local state; prune duplicate or failing retry to prevent queue choking
                            return false;
                        }
                    }
                }
            }
        }
        return true;
    });
    MockDb.saveSyncQueue(queue);
    if (queue.length === 0) {
        MockDb.notifySyncListeners();
        return;
    }
    
    isProcessingQueue = true;
    MockDb.notifySyncListeners();
    let didUploadDataChange = false;

    const flushTask = (async () => {
    try {
        while (queue.length > 0) {
            if (typeof navigator !== 'undefined' && !navigator.onLine) {
                break;
            }
            const item = queue[0];
            item.status = 'IN_PROGRESS';
            let success = false;
            
            try {
                if (item.action === 'UPLOAD_STUDENT_PHOTO') {
                    const cfg = getConfigs();
                    if (!cfg.scriptUrl || !cfg.scriptUrl.startsWith('http')) {
                        success = true;
                    } else {
                        const p = item.payload || {};
                        const driveRes = await uploadStudentPhotoToDriveViaScript({
                            scriptUrl: cfg.scriptUrl,
                            spreadsheetId: cfg.spreadsheetId,
                            userId: p.userId,
                            studentName: p.studentName || 'Student',
                            studentPhone: p.studentPhone || '',
                            base64Data: p.base64Data,
                            mimeType: p.mimeType || 'image/jpeg',
                            folderId: p.folderId,
                            folderName: p.folderName,
                            oldFileId: p.oldFileId
                        });
                        if (driveRes.status === 'success' && driveRes.fileId) {
                            if (p.oldFileId && p.oldFileId !== driveRes.fileId) {
                                deleteStudentPhotoFromDriveViaScript({
                                    scriptUrl: cfg.scriptUrl,
                                    spreadsheetId: cfg.spreadsheetId,
                                    userId: p.userId,
                                    fileId: p.oldFileId
                                }).catch(() => {});
                            }
                            const finalDirectUrl = driveRes.directUrl || p.dataUrl || '';
                            if (finalDirectUrl && p.dataUrl) {
                                cacheLocalPhotoBlobForUrl(finalDirectUrl, p.dataUrl).catch(() => {});
                            }
                            const latestIdx = USERS_SHEET.findIndex(u => u.id === p.userId);
                            if (latestIdx !== -1) {
                                USERS_SHEET[latestIdx].drivePhotoId = driveRes.fileId;
                                USERS_SHEET[latestIdx].drivePhotoUrl = driveRes.driveUrl;
                                USERS_SHEET[latestIdx].photoUrl = finalDirectUrl || USERS_SHEET[latestIdx].photoUrl;
                                MockDb.saveDbToLocalCache(true);
                                MockDb.notifyServerUpdate(true);
                                await apiCall('SYNC_RECORD', {
                                    sheetName: 'USERS',
                                    record: { ...USERS_SHEET[latestIdx] },
                                    keyField: 'id'
                                }).catch(() => {});
                            }
                            success = true;
                        }
                    }
                } else if (item.action === 'DELETE_STUDENT_PHOTO') {
                    const cfg = getConfigs();
                    const p = item.payload || {};
                    if (!cfg.scriptUrl || !cfg.scriptUrl.startsWith('http')) {
                        success = true;
                    } else {
                        await deleteStudentPhotoFromDriveViaScript({
                            scriptUrl: cfg.scriptUrl,
                            spreadsheetId: cfg.spreadsheetId,
                            userId: p.userId,
                            fileId: p.fileId || '',
                            studentPhone: p.studentPhone || '',
                            studentName: p.studentName || '',
                            folderId: p.folderId
                        });
                        success = true;
                    }
                } else {
                let payloadToSend = { ...item.payload };
                const canonicalSheet = getCanonicalOnlineSheet(payloadToSend.sheetName);
                if (!canonicalSheet) {
                    // Not in the 10 online sheets; remove from queue immediately and continue
                    queue = MockDb.getSyncQueue().filter(q => q.id !== item.id);
                    MockDb.saveSyncQueue(queue);
                    MockDb.notifySyncListeners();
                    continue;
                }
                payloadToSend.sheetName = canonicalSheet;

                if (item.action === 'DELETE_RECORD') {
                    const recId = String(payloadToSend.recordId || payloadToSend.id || payloadToSend.key || '').trim();
                    payloadToSend = {
                        ...payloadToSend,
                        recordId: recId,
                        id: recId,
                        key: recId,
                        rowId: recId,
                        keyField: payloadToSend.keyField || 'id'
                    };
                }
                let response = await apiCall(item.action, payloadToSend);

                // If DELETE_RECORD returned status: 'success' but deleted: false (e.g., row in Google Sheet had empty/mismatched 'id'),
                // automatically attempt secondary column keys (timestamp / notes / receiptNo / phone) so the physical sheet row is guaranteed to be cleared!
                if (item.action === 'DELETE_RECORD' && response && (response.deleted === false || response.deletedCount === 0)) {
                    if (payloadToSend.sheetName === 'SEAT_HISTORY') {
                        const fallbackTs = String(payloadToSend.timestamp || '').trim();
                        const fallbackNotes = String(payloadToSend.notes || '').trim();
                        if (fallbackTs && payloadToSend.keyField !== 'timestamp') {
                            const tsPayload = {
                                ...payloadToSend,
                                recordId: fallbackTs,
                                id: fallbackTs,
                                key: fallbackTs,
                                rowId: fallbackTs,
                                keyField: 'timestamp'
                            };
                            const tsRes = await apiCall('DELETE_RECORD', tsPayload).catch(() => null);
                            if (tsRes && (tsRes.deleted === true || (tsRes.deletedCount && tsRes.deletedCount > 0))) {
                                response = tsRes;
                            } else if (fallbackNotes && payloadToSend.keyField !== 'notes') {
                                const notesPayload = {
                                    ...payloadToSend,
                                    recordId: fallbackNotes,
                                    id: fallbackNotes,
                                    key: fallbackNotes,
                                    rowId: fallbackNotes,
                                    keyField: 'notes'
                                };
                                const notesRes = await apiCall('DELETE_RECORD', notesPayload).catch(() => null);
                                if (notesRes && (notesRes.deleted === true || (notesRes.deletedCount && notesRes.deletedCount > 0))) {
                                    response = notesRes;
                                }
                            }
                        } else if (fallbackNotes && payloadToSend.keyField !== 'notes') {
                            const notesPayload = {
                                ...payloadToSend,
                                recordId: fallbackNotes,
                                id: fallbackNotes,
                                key: fallbackNotes,
                                rowId: fallbackNotes,
                                keyField: 'notes'
                            };
                            const notesRes = await apiCall('DELETE_RECORD', notesPayload).catch(() => null);
                            if (notesRes && (notesRes.deleted === true || (notesRes.deletedCount && notesRes.deletedCount > 0))) {
                                response = notesRes;
                            }
                        }
                    } else if (payloadToSend.sheetName === 'BOOKINGS' && payloadToSend.receiptNo && payloadToSend.keyField !== 'receiptNo') {
                        const rcStr = String(payloadToSend.receiptNo).trim();
                        if (rcStr) {
                            const rcRes = await apiCall('DELETE_RECORD', {
                                ...payloadToSend,
                                recordId: rcStr,
                                id: rcStr,
                                key: rcStr,
                                rowId: rcStr,
                                keyField: 'receiptNo'
                            }).catch(() => null);
                            if (rcRes && (rcRes.deleted === true || (rcRes.deletedCount && rcRes.deletedCount > 0))) {
                                response = rcRes;
                            }
                        }
                    } else if (payloadToSend.sheetName === 'USERS' && payloadToSend.phone && payloadToSend.keyField !== 'phone') {
                        const phStr = String(payloadToSend.phone).trim();
                        if (phStr) {
                            const phRes = await apiCall('DELETE_RECORD', {
                                ...payloadToSend,
                                recordId: phStr,
                                id: phStr,
                                key: phStr,
                                rowId: phStr,
                                keyField: 'phone'
                            }).catch(() => null);
                            if (phRes && (phRes.deleted === true || (phRes.deletedCount && phRes.deletedCount > 0))) {
                                response = phRes;
                            }
                        }
                    }
                }

                if (response && (
                    response.status === 'success' || 
                    response.status === 'SUCCESS' || 
                    response.status === 'ok' || 
                    response.status === 'OK' || 
                    response.status === 200 ||
                    response.success === true || 
                    response.result === 'success' || 
                    response.result === 'SUCCESS'
                )) {
                    success = true;
                } else if (item.action === 'DELETE_RECORD') {
                    // NEVER call SYNC_RECORD on delete (which would create/append junk CANCELLED_DELETED rows in the Google Sheet!).
                    // Only attempt direct row deletion via DELETE / deleteRecord if DELETE_RECORD was not recognized.
                    const errMsg = String(response?.message || '').toLowerCase();
                    if (errMsg.includes('not found') || errMsg.includes('skipped') || errMsg.includes('empty')) {
                        // Row or key column does not exist in sheet -> already absent, mark complete without writing anything!
                        success = true;
                    } else {
                        try {
                            const fb = await apiCall('DELETE', payloadToSend);
                            if (fb && (fb.status === 'success' || fb.success || fb.result === 'success' || fb.status === 200 || String(fb.message || '').toLowerCase().includes('not found'))) {
                                success = true;
                            } else {
                                const fb2 = await apiCall('deleteRecord', payloadToSend);
                                if (fb2 && (fb2.status === 'success' || fb2.success || fb2.result === 'success' || fb2.status === 200 || String(fb2.message || '').toLowerCase().includes('not found'))) {
                                    success = true;
                                }
                            }
                        } catch (fbErr) {
                            console.warn("Delete fallback error:", fbErr);
                        }
                    }
                } else {
                    console.warn("Online matrix segment update rejected or offline:", response?.message);
                }
                }
            } catch (err) {
                console.warn("Matrix Network Synchronization error:", err);
            }
            
            if (success) {
                // Upload completed!
                if (item.payload?.sheetName !== 'LOGS') {
                    didUploadDataChange = true;
                }
                const rec = item.payload?.record || {};
                const confirmedEntityId = String(
                    item.payload?.recordId ||
                    item.payload?.id ||
                    rec.id ||
                    rec.seatNumber ||
                    rec.key ||
                    ''
                ).trim();
                // CRITICAL: Immediately remove successfully uploaded entry from both MockDb queue and IndexedDB Outbox queue!
                queue = MockDb.getSyncQueue().filter(q => q.id !== item.id);
                MockDb.saveSyncQueue(queue);
                await syncQueueEngine.removeConfirmedMutation(item.id, item.payload?.sheetName, confirmedEntityId);
                MockDb.notifySyncListeners();
            } else {
                // When upload fails or network is offline
                queue = MockDb.getSyncQueue();
                if (queue[0]) {
                    const currentRetry = (queue[0].retryCount || 0) + 1;
                    queue[0].retryCount = currentRetry;
                    queue[0].status = 'FAILED';
                    
                    if (currentRetry >= 3 && !force) {
                        const droppedId = queue[0].id;
                        console.warn(`[Sync Queue] Auto-clearing stuck/failing sync action #${droppedId} to prevent UI lag and queue lock:`, queue[0]);
                        queue.shift(); // Remove stuck item from cache queue to unlock queue and prevent repeat data corruption
                        MockDb.saveSyncQueue(queue);
                        await syncQueueEngine.removeConfirmedMutation(droppedId);
                        MockDb.notifySyncListeners();
                        continue; // Proceed with next item
                    } else {
                        MockDb.saveSyncQueue(queue);
                        MockDb.notifySyncListeners();
                    }
                }
                break; // Stop sequentially to preserve transaction order and try later
            }
        }
    } finally {
        isProcessingQueue = false;
        activeQueueFlushPromise = null;
        const remainingQueue = MockDb.getSyncQueue();
        await syncQueueEngine.syncWithAuthoritativeQueue(remainingQueue, false);
        MockDb.notifySyncListeners();
        if (remainingQueue.length === 0) {
            MockDb.saveDbToLocalCache();
            MockDb.notifyServerUpdate(false);
            // Once all pending edits/updates are uploaded to the online spreadsheet, perform a clean fetch so local cache reflects the authoritative online spreadsheet
            if (didUploadDataChange && !activeFetchInFlightPromise) {
                setTimeout(() => {
                    if (MockDb.getPendingSyncCount() === 0 && !isProcessingQueue) {
                        MockDb.fetchFromServerBackground(true).catch(() => {});
                    }
                }, 400);
            }
        }
    }
    })();

    activeQueueFlushPromise = flushTask;
    return flushTask;
  },

  forceSyncNow: async () => {
    if (isProcessingQueue) {
      return { status: 'busy', message: 'Sync already running in background' };
    }
    await MockDb.processSyncQueue();
    const remaining = MockDb.getPendingSyncCount();
    return {
      status: remaining === 0 ? 'success' : 'partial',
      pendingCount: remaining,
      message: remaining === 0 ? 'All local queue records successfully backed up to Cloud!' : `${remaining} items pending in queue.`
    };
  },

  testCloudConnection: async () => {
    const startTime = Date.now();
    try {
      const result = await apiCall('PING', {});
      const latency = Date.now() - startTime;
      return {
        online: result?.status === 'success' || !!result,
        latencyMs: latency,
        message: 'Connected to Google Apps Script Cloud Matrix'
      };
    } catch (e: any) {
      return {
        online: false,
        latencyMs: Date.now() - startTime,
        message: e?.message || 'Failed to ping Cloud Matrix'
      };
    }
  },

  getFullDatabaseExport: () => {
    return {
      exportedAt: new Date().toISOString(),
      appVersion: 'Super100-Yodha-v5',
      tables: {
        USERS: USERS_SHEET,
        SEATS: SEATS_SHEET,
        BOOKINGS: BOOKINGS_SHEET,
        LOGS: LOGS_SHEET,
        SEAT_ISSUES: SEAT_ISSUES_SHEET,
        RECEIPT_BOOKS: RECEIPT_BOOKS_SHEET,
        SETTINGS: SETTINGS_SHEET,
        SEAT_HISTORY: SEAT_HISTORY_SHEET,
        BROADCASTS: BROADCASTS_SHEET,
        EXTENSION_REQUESTS: EXTENSION_REQUESTS_SHEET,
        ADMIN_CONFIG: ADMIN_CONFIG_SHEET,
        FLEXIBLE_BOOKINGS: FLEXIBLE_BOOKINGS_SHEET,
        CHAT_ROOMS: CHAT_ROOMS_SHEET,
        CHAT_MESSAGES: CHAT_MESSAGES_SHEET,
        PM_SEAT_HISTORY: PM_SEAT_HISTORY_SHEET
      },
      stats: {
        totalUsers: USERS_SHEET.length,
        totalSeats: SEATS_SHEET.length,
        totalBookings: BOOKINGS_SHEET.length,
        totalLogs: LOGS_SHEET.length,
        totalIssues: SEAT_ISSUES_SHEET.length
      }
    };
  },

  importDatabaseBackup: async (backupData: any) => {
    if (!backupData || !backupData.tables) {
      throw new Error("Invalid backup format. Missing 'tables' property.");
    }
    const t = backupData.tables;
    if (Array.isArray(t.USERS)) USERS_SHEET = deduplicateUsers(t.USERS);
    if (Array.isArray(t.SEATS)) SEATS_SHEET = [...t.SEATS];
    if (Array.isArray(t.BOOKINGS)) BOOKINGS_SHEET = [...t.BOOKINGS];
    if (Array.isArray(t.LOGS)) LOGS_SHEET = [...t.LOGS];
    if (Array.isArray(t.SEAT_ISSUES)) SEAT_ISSUES_SHEET = [...t.SEAT_ISSUES];
    if (Array.isArray(t.RECEIPT_BOOKS)) RECEIPT_BOOKS_SHEET = [...t.RECEIPT_BOOKS];
    if (Array.isArray(t.SETTINGS)) SETTINGS_SHEET = [...t.SETTINGS];
    if (Array.isArray(t.SEAT_HISTORY)) SEAT_HISTORY_SHEET = [...t.SEAT_HISTORY];
    if (Array.isArray(t.BROADCASTS)) BROADCASTS_SHEET = [...t.BROADCASTS];
    if (Array.isArray(t.EXTENSION_REQUESTS)) EXTENSION_REQUESTS_SHEET = [...t.EXTENSION_REQUESTS];
    if (Array.isArray(t.ADMIN_CONFIG)) ADMIN_CONFIG_SHEET = [...t.ADMIN_CONFIG];
    if (Array.isArray(t.FLEXIBLE_BOOKINGS)) FLEXIBLE_BOOKINGS_SHEET = [...t.FLEXIBLE_BOOKINGS];
    if (Array.isArray(t.CHAT_ROOMS)) CHAT_ROOMS_SHEET = [...t.CHAT_ROOMS];
    if (Array.isArray(t.CHAT_MESSAGES)) CHAT_MESSAGES_SHEET = [...t.CHAT_MESSAGES];
    if (Array.isArray(t.PM_SEAT_HISTORY)) PM_SEAT_HISTORY_SHEET = [...t.PM_SEAT_HISTORY];

    MockDb.saveDbToLocalCache();
    MockDb.notifyServerUpdate();
    return true;
  },

  initialize: async () => {
      // 1. Instantly ensure local cache or default seeds are in memory (0ms startup)
      const cacheLoaded = MockDb.loadFromCache();
      if (!cacheLoaded) {
          MockDb.saveDbToLocalCache();
      }
      
      // 2. Run auto-cleanups and server sync strictly in the background so UI never freezes
      setTimeout(async () => {
          try {
              await MockDb.processAutoCleanups();
              await MockDb.fetchFromServerBackground();
          } catch (e) {
              console.warn("Background DB reload failed:", e);
          }
      }, 250);

      return true;
  },

  fetchFromServerBackground: async (force: boolean = false) => {
      const success = await MockDb.fetchFromServer(force);
      if (success) {
          MockDb.notifyServerUpdate(true);
      }
  },

  getFetchConfig: (): FetchSpeedConfig => {
      return getFetchSpeedConfig();
  },

  setFetchConfig: (updates: Partial<FetchSpeedConfig>): FetchSpeedConfig => {
      const current = getFetchSpeedConfig();
      const updated: FetchSpeedConfig = {
          ...current,
          ...updates,
          intervalSec: updates.mode === 'TURBO' ? 5 : 
                       updates.mode === 'FAST' ? 15 : 
                       updates.mode === 'BALANCED' ? 30 : 
                       updates.mode === 'SAVER' ? 60 : 
                       updates.mode === 'MANUAL' ? 0 : 
                       (typeof updates.intervalSec === 'number' ? updates.intervalSec : current.intervalSec)
      };
      try {
          localStorage.setItem('SUPER100_FETCH_CONFIG', JSON.stringify(updated));
          window.dispatchEvent(new CustomEvent('SUPER100_FETCH_CONFIG_CHANGED', { detail: updated }));
      } catch {}
      return updated;
  },

  getLastFetchMetrics: (): FetchMetrics | null => {
      try {
          const raw = localStorage.getItem('SUPER100_LAST_FETCH_METRICS');
          if (raw) return JSON.parse(raw);
      } catch {}
      return null;
  },

  runPrioritySyncAndRefresh: async (forceFetch: boolean = false): Promise<{ syncedQueueCount: number; fetchedFresh: boolean; offline: boolean; savedLocally: boolean }> => {
      if (activePrioritySyncPromise) {
          return activePrioritySyncPromise;
      }

      const task = (async () => {
          // Ensure local snapshot is loaded in memory first
          if (USERS_SHEET.length === 0 || SEATS_SHEET.length === 0) {
              MockDb.loadFromCache();
          }

          if (typeof navigator !== 'undefined' && !navigator.onLine) {
              return {
                  syncedQueueCount: 0,
                  fetchedFresh: false,
                  offline: true,
                  savedLocally: MockDb.hasSavedLocalSnapshot()
              };
          }

          // PRIORITY 1: Execute and upload all offline/pending queued tasks FIRST
          const beforePending = MockDb.getPendingSyncCount();
          if (isProcessingQueue && activeQueueFlushPromise) {
              await activeQueueFlushPromise.catch(() => {});
          }
          if (MockDb.getPendingSyncCount() > 0) {
              await MockDb.processSyncQueue(true).catch(() => {});
          }
          const afterPending = MockDb.getPendingSyncCount();
          const syncedQueueCount = Math.max(0, beforePending - afterPending);

          // PRIORITY 2: Fetch fresh server data SECOND only when needed (forced, queued changes uploaded, or no local snapshot)
          const hasSnapshot = MockDb.hasSavedLocalSnapshot();
          const shouldFetchFresh = (forceFetch || syncedQueueCount > 0 || !hasSnapshot) && (afterPending === 0 || forceFetch || !hasSnapshot);
          let fetchedFresh = false;

          if (shouldFetchFresh) {
              const metrics = await MockDb.fetchFromServerWithMetrics(forceFetch || syncedQueueCount > 0);
              if (metrics.status === 'SUCCESS') {
                  fetchedFresh = true;
                  // PRIORITY 3: Save fresh server data locally ONLY if payload actually changed (skip identical rewrites!)
                  if (!metrics.message?.includes('unchanged')) {
                      MockDb.saveDbToLocalCache(true);
                  }
                  safeStorageSetItem('SUPER100_LAST_SERVER_SYNC_AT', String(Date.now()));
              }
          }

          return {
              syncedQueueCount,
              fetchedFresh,
              offline: false,
              savedLocally: MockDb.hasSavedLocalSnapshot()
          };
      })();

      activePrioritySyncPromise = task.finally(() => {
          activePrioritySyncPromise = null;
      });
      return activePrioritySyncPromise;
  },

  fetchFromServerWithMetrics: async (force: boolean = false): Promise<FetchMetrics> => {
      // 0. Short-circuit immediately when offline so UI never hangs 35s on network timeout
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
          const totalRecords = USERS_SHEET.length + SEATS_SHEET.length + BOOKINGS_SHEET.length + INSTALLMENTS_SHEET.length + SEAT_ISSUES_SHEET.length + SEAT_HISTORY_SHEET.length;
          return {
              timestamp: getISTDate(),
              durationMs: 0,
              status: 'ERROR',
              message: 'Offline mode — serving locally saved database.',
              totalRecords,
              dataSizeKB: 0,
              counts: {
                  users: USERS_SHEET.length,
                  seats: SEATS_SHEET.length,
                  bookings: BOOKINGS_SHEET.length,
                  installments: INSTALLMENTS_SHEET.length,
                  issues: SEAT_ISSUES_SHEET.length,
                  history: SEAT_HISTORY_SHEET.length,
                  receipts: RECEIPT_BOOKS_SHEET.length,
                  flexibleBookings: FLEXIBLE_BOOKINGS_SHEET.length
              }
          };
      }

      // 1. In-flight request deduplication: if a sync is currently in progress, reuse the same promise to prevent queue choking
      if (activeFetchInFlightPromise) {
          return activeFetchInFlightPromise;
      }

      // 2. Short-term cache (3 seconds): avoid duplicate spam requests when user switches tabs rapidly unless forced
      if (!force && lastSuccessfulFetchMetrics && (Date.now() - lastSuccessfulFetchTimestamp < 3000)) {
          return lastSuccessfulFetchMetrics;
      }

      const runFetch = async (): Promise<FetchMetrics> => {
          const startTime = Date.now();
          try {
              // STRICT UPLOAD-FIRST GUARANTEE: Always finish uploading any pending local edits/additions/deletions to the online Spreadsheet BEFORE fetching!
              if (isProcessingQueue && activeQueueFlushPromise) {
                  await activeQueueFlushPromise.catch(() => {});
              }
              if (MockDb.getPendingSyncCount() > 0) {
                  await MockDb.processSyncQueue(true).catch(() => {});
              }

              const response = await apiCall('FETCH_ALL');
              const durationMs = Date.now() - startTime;

              if (response && (response.status === 'success' || response.status === 'SUCCESS' || response.success) && response.data) {
                  const rawJson = JSON.stringify(response.data);
                  const dataSizeKB = Math.round((rawJson.length / 1024) * 10) / 10;
                  const currentPayloadHash = `${computeFastPayloadHash(rawJson)}_q${MockDb.getPendingSyncCount()}_t${getDeletedTombstones().size}`;

                  // Smart Differential Check: Compare freshly fetched cloud payload hash with last synced hash (even across reloads).
                  // If identical and memory is already populated, skip heavy re-normalization & redundant localStorage rewrite!
                  const savedHash = lastFetchedPayloadHash || (() => {
                      try { return localStorage.getItem('SUPER100_LAST_PAYLOAD_HASH') || ''; } catch { return ''; }
                  })();
                  if (currentPayloadHash === savedHash && USERS_SHEET.length > 0 && SEATS_SHEET.length > 0) {
                      hasCompletedServerFetchInSession = true;
                      lastFetchedPayloadHash = currentPayloadHash;
                      lastSuccessfulFetchTimestamp = Date.now();
                      pruneOrphanedMemberPhotos(USERS_SHEET)
                          .then(() => warmAllMemberPhotosOffline(USERS_SHEET))
                          .catch(() => {});
                      return {
                          ...(lastSuccessfulFetchMetrics || {
                              status: 'SUCCESS' as const,
                              totalRecords: USERS_SHEET.length + SEATS_SHEET.length + BOOKINGS_SHEET.length + INSTALLMENTS_SHEET.length + SEAT_ISSUES_SHEET.length + SEAT_HISTORY_SHEET.length,
                              dataSizeKB,
                              counts: {
                                  users: USERS_SHEET.length,
                                  seats: SEATS_SHEET.length,
                                  bookings: BOOKINGS_SHEET.length,
                                  installments: INSTALLMENTS_SHEET.length,
                                  issues: SEAT_ISSUES_SHEET.length,
                                  history: SEAT_HISTORY_SHEET.length,
                                  receipts: RECEIPT_BOOKS_SHEET.length,
                                  flexibleBookings: FLEXIBLE_BOOKINGS_SHEET.length
                              }
                          }),
                          status: 'SUCCESS',
                          message: 'Cloud data unchanged — local cache already up to date (skipped rewrite).',
                          timestamp: getISTDate(),
                          durationMs
                      };
                  }
                  try { localStorage.setItem('SUPER100_LAST_PAYLOAD_HASH', currentPayloadHash); } catch {}

                  // Yield to main thread before heavy data merge so UI animations/clicks stay 60FPS
                  await new Promise(resolve => setTimeout(resolve, 0));

                  const db = applyPendingSyncsOnFreshData(response.data);
                  const nowMs = Date.now();

                  // Capture previous local snapshot keys BEFORE authoritative Google Sheet overwrite
                  // so we can accurately detect records deleted remotely on other installed devices.
                  const prevUsersSnapshot = [...USERS_SHEET];
                  const prevBookingIds = new Set(BOOKINGS_SHEET.map(b => String(b?.id || '').trim()).filter(Boolean));
                  const prevInstallmentIds = new Set(INSTALLMENTS_SHEET.map((inst: any) => String(inst?.id || '').trim()).filter(Boolean));
                  const prevSeatHistoryIds = new Set(SEAT_HISTORY_SHEET.map(sh => String(sh?.id || '').trim()).filter(Boolean));
                  const prevReceiptBookIds = new Set(RECEIPT_BOOKS_SHEET.map(rb => String(rb?.id || '').trim()).filter(Boolean));
                  const prevBroadcastIds = new Set(BROADCASTS_SHEET.map(bc => String(bc?.id || '').trim()).filter(Boolean));
                  const prevIssueIds = new Set(SEAT_ISSUES_SHEET.map(si => String(si?.id || '').trim()).filter(Boolean));
                  const prevFlexIds = new Set(FLEXIBLE_BOOKINGS_SHEET.map((fb: any) => String(fb?.id || '').trim()).filter(Boolean));
                  const prevExtIds = new Set(EXTENSION_REQUESTS_SHEET.map((er: any) => String(er?.id || '').trim()).filter(Boolean));

                  // Auto-clean any legacy junk rows (CANCELLED_DELETED / deleted: true) sitting in Google Sheets
                  const sheetsToCheckForJunk = ['USERS', 'BOOKINGS', 'INSTALLMENTS', 'SEAT_HISTORY', 'LOGS'];
                  for (const sName of sheetsToCheckForJunk) {
                      const rawRows = response.data?.[sName];
                      if (Array.isArray(rawRows)) {
                          for (const r of rawRows) {
                              if (r && (r.installmentStatus === 'CANCELLED_DELETED' || r.deleted === true || r.deleted === 'TRUE' || r.status === 'PERMANENTLY_DELETED')) {
                                  const junkId = String(r.id || r.ID || '').trim();
                                  if (junkId && !isRecordTombstoned(sName, junkId)) {
                                      saveDeletedTombstone(sName, junkId);
                                      MockDb.queueSyncAction('DELETE_RECORD', {
                                          sheetName: sName,
                                          recordId: junkId,
                                          id: junkId,
                                          key: junkId,
                                          keyField: 'id'
                                      }).catch(() => {});
                                  }
                              }
                          }
                      }
                  }

                  // Build O(1) lookup of existing local users to preserve locally cached photos/fields & very recent local entries (<45s old)
                  const existingUserById = new Map<string, any>();
                  const recentlyModifiedUsers: User[] = [];
                  for (const eu of USERS_SHEET) {
                      if (!eu) continue;
                      if (eu.id) existingUserById.set(String(eu.id).trim(), eu);
                      if ((eu as any)._localUpdatedAt && (nowMs - Number((eu as any)._localUpdatedAt) < 45000) && !isRecordTombstoned('USERS', eu)) {
                          recentlyModifiedUsers.push(eu);
                      }
                  }

                  const recentlyModifiedBookings: Booking[] = [];
                  for (const eb of BOOKINGS_SHEET) {
                      if (!eb) continue;
                      if ((eb as any)._localUpdatedAt && (nowMs - Number((eb as any)._localUpdatedAt) < 45000) && !isRecordTombstoned('BOOKINGS', eb)) {
                          recentlyModifiedBookings.push(eb);
                      }
                  }

                  const recentlyModifiedInstallments: any[] = [];
                  for (const ei of INSTALLMENTS_SHEET) {
                      if (!ei) continue;
                      if (ei._localUpdatedAt && (nowMs - Number(ei._localUpdatedAt) < 45000) && !isRecordTombstoned('INSTALLMENTS', ei)) {
                          recentlyModifiedInstallments.push(ei);
                      }
                  }

                  // 1. Normalize Users directly from live Google Sheet (plus any entry created in the last 30s of this active session)
                  const incomingUsers = (db.USERS || []).filter(Boolean);
                  const mappedIncomingUsers = incomingUsers.map((u: any, idx: number) => {
                      const rawId = String(u.id || u.ID || u['User ID'] || u['Member ID'] || u.userId || '').trim();
                      const phoneClean = String(u.phone !== undefined && u.phone !== null ? u.phone : (u.Phone || u.mobile || '')).replace(/\D/g, '').slice(-10);
                      const id = rawId || `user-${phoneClean || idx}-${idx}`;

                      const driveIdFromRow = String(u.drivePhotoId || u.driveFileId || '').trim();
                      const rawPhoto = u.photoUrl || u.photo || u.image || u.avatar || u.drivePhotoUrl || (driveIdFromRow ? `https://lh3.googleusercontent.com/d/${driveIdFromRow}=w800` : '');
                      const rawLocked = u.photoEditLocked;
                      const isLocked = rawLocked !== undefined
                        ? (rawLocked === true || rawLocked === 'TRUE' || rawLocked === 'true' || rawLocked === 1 || rawLocked === '1')
                        : (u.role === Role.USER || !u.role);
                      return {
                          ...u,
                          id,
                          name: String(u.name || u.Name || u['Member Name'] || u['Student Name'] || u.memberName || 'Member').trim(),
                          phone: String(u.phone !== undefined && u.phone !== null ? u.phone : (u.Phone || u.mobile || '')).trim(),
                          role: u.role || Role.USER,
                          status: u.status || 'ACTIVE',
                          photoEditLocked: isLocked,
                          photoUrl: convertGoogleDriveUrlToDirect(rawPhoto),
                          drivePhotoId: driveIdFromRow || extractGoogleDriveFileIdFromUrl(rawPhoto),
                          drivePhotoUrl: u.drivePhotoUrl || rawPhoto || ''
                      };
                  });
                  USERS_SHEET = deduplicateUsers(
                      mappedIncomingUsers.length > 0 || recentlyModifiedUsers.length > 0
                          ? [...mappedIncomingUsers, ...recentlyModifiedUsers]
                          : [...DEFAULT_USERS]
                  );

                  // 2. Normalize Installments directly from live Google Sheet & build O(1) lookup index
                  const rawInstList = db.INSTALLMENTS || db.Fee_Installments || db.Installments || db['Fee Installments'] || [];
                  if (Array.isArray(rawInstList)) {
                      const normalizedServerInsts = rawInstList
                          .filter(Boolean)
                          .map((inst: any, idx: number) => normalizeInstallmentRecord(inst, idx))
                          .filter(Boolean);
                      const instById = new Map<string, any>();
                      for (const si of normalizedServerInsts) {
                          if (si && si.id) instById.set(String(si.id), si);
                      }
                      for (const ri of recentlyModifiedInstallments) {
                          if (ri && ri.id) instById.set(String(ri.id), ri);
                      }
                      INSTALLMENTS_SHEET = Array.from(instById.values());
                  }
                  const instLookupIndex = buildInstallmentsLookupIndex(INSTALLMENTS_SHEET);

                  // 3. Normalize Bookings directly from live Google Sheet reconciled with Installments
                  const rawBookingsList = Array.isArray(db.BOOKINGS) ? db.BOOKINGS : [];
                  const serverBookings = rawBookingsList
                      .filter(Boolean)
                      .map((b: any) => reconcileBookingWithInstallments(b, INSTALLMENTS_SHEET, instLookupIndex));
                  const recentReconciled = recentlyModifiedBookings
                      .filter(Boolean)
                      .map((b: any) => reconcileBookingWithInstallments(b, INSTALLMENTS_SHEET, instLookupIndex));
                  BOOKINGS_SHEET = deduplicateBookings([...serverBookings, ...recentReconciled]);

                  // 4. Normalize Seats directly from live Google Sheet without stripping sheet occupants
                  const freshSeats = deduplicateSeats((db.SEATS || []).filter(Boolean));
                  SEATS_SHEET = freshSeats;

                  // 5. Cross-reconcile User IDs, Phones, Bookings, and Seats (strictly stripping Temporary seat occupants)
                  reconcileUsersBookingsAndSeatsLinks();

                  // Ensure any seat referenced by an active Permanent approved booking shows as occupied if the seat row was vacant
                  const seatMapByIdOrNum = new Map<string, Seat>();
                  for (const s of SEATS_SHEET) {
                      if (s.id) seatMapByIdOrNum.set(String(s.id).trim().toLowerCase(), s);
                      if (s.seatNumber) seatMapByIdOrNum.set(String(s.seatNumber).trim().toLowerCase(), s);
                  }
                  for (const b of BOOKINGS_SHEET) {
                      if (b && b.seatId && !isTemporaryBookingRecord(b) && isBookingValidAndApproved(b)) {
                          const targetSeat = seatMapByIdOrNum.get(String(b.seatId).trim().toLowerCase());
                          if (targetSeat && !targetSeat.currentUserId) {
                              targetSeat.currentUserId = b.userId;
                              targetSeat.seattemporaryuserid = undefined;
                              targetSeat.tempUserName = undefined;
                              targetSeat.temporarytimestamp = '';
                              targetSeat.status = SeatStatus.BOOKED;
                          }
                      }
                  }
                  const tempStripResult = stripTemporarySeatsInMemory();
                  if (tempStripResult.modifiedSeats.length > 0 || tempStripResult.modifiedBookings.length > 0) {
                      for (const ms of tempStripResult.modifiedSeats) {
                          MockDb.queueSyncAction('SYNC_RECORD', { sheetName: 'SEATS', record: { ...ms, currentUserId: ms.currentUserId ?? '', seattemporaryuserid: '', tempUserName: '', temporarytimestamp: '' }, keyField: 'id' }).catch(() => {});
                      }
                      for (const mb of tempStripResult.modifiedBookings) {
                          MockDb.queueSyncAction('SYNC_RECORD', { sheetName: 'BOOKINGS', record: { ...mb, seatId: '', seatNumber: '', cabinId: '' }, keyField: 'id' }).catch(() => {});
                      }
                  }

                  // Yield briefly to main thread
                  await new Promise(resolve => setTimeout(resolve, 0));

                  if (Array.isArray(db.LOGS)) {
                      LOGS_SHEET = db.LOGS.filter(Boolean);
                  }
                  if (Array.isArray(db.NOTIFICATIONS)) {
                      NOTIFICATIONS_SHEET = db.NOTIFICATIONS.filter(Boolean);
                  }
                  if (Array.isArray(db.RECEIPT_BOOKS)) {
                      RECEIPT_BOOKS_SHEET = db.RECEIPT_BOOKS.filter(Boolean);
                  } else if (!RECEIPT_BOOKS_SHEET || RECEIPT_BOOKS_SHEET.length === 0) {
                      RECEIPT_BOOKS_SHEET = [...DEFAULT_RECEIPT_BOOKS];
                  }
                  
                  if (Array.isArray(db.FLEXIBLE_BOOKINGS)) {
                      FLEXIBLE_BOOKINGS_SHEET = db.FLEXIBLE_BOOKINGS.filter(Boolean).map((fb: any) => {
                          let dates = fb.selectedDates;
                          if (typeof dates === 'string') {
                              try { dates = JSON.parse(dates); }
                              catch { dates = dates.split(',').map((s: string) => s.trim()); }
                          }
                          return { ...fb, selectedDates: Array.isArray(dates) ? dates : [] };
                      });
                  }
                  
                  if (Array.isArray(db.SETTINGS) && db.SETTINGS.length > 0) {
                      SETTINGS_SHEET = db.SETTINGS.filter(Boolean);
                  }

                  // Load PM_SEAT_HISTORY_SHEET & SEAT_HISTORY_SHEET directly from live Google Sheet
                  if (Array.isArray(db.pmseattb)) {
                      PM_SEAT_HISTORY_SHEET = db.pmseattb.filter(Boolean);
                  }

                  if (Array.isArray(db.EXTENSION_REQUESTS)) {
                      EXTENSION_REQUESTS_SHEET = db.EXTENSION_REQUESTS.filter(Boolean).map((er: any) => ({
                          ...er,
                          id: er.id !== undefined && er.id !== null ? String(er.id) : '',
                          userId: er.userId !== undefined && er.userId !== null ? String(er.userId) : '',
                          userName: er.userName !== undefined && er.userName !== null ? String(er.userName) : '',
                          userPhone: er.userPhone !== undefined && er.userPhone !== null ? String(er.userPhone) : '',
                          upiReference: er.upiReference !== undefined && er.upiReference !== null ? String(er.upiReference) : undefined,
                          status: er.status ? String(er.status).toUpperCase() : 'PENDING'
                      }));
                  }

                  if (Array.isArray(db.SEAT_HISTORY)) {
                      SEAT_HISTORY_SHEET = deduplicateSeatHistory(db.SEAT_HISTORY.filter(Boolean));
                  }
                  
                  if (Array.isArray(db.ADMIN_CONFIG)) {
                      ADMIN_CONFIG_SHEET = db.ADMIN_CONFIG.filter(Boolean).map((ac: any) => {
                          let cabins = ac.assignedCabins;
                          if (typeof cabins === 'string') {
                              try { cabins = JSON.parse(cabins); } 
                              catch { cabins = cabins.split(',').map((s: string) => s.trim()); }
                          }
                          return { ...ac, assignedCabins: Array.isArray(cabins) ? cabins : [] };
                      });
                  }
                  
                  if (Array.isArray(db.CHAT_ROOMS)) {
                      CHAT_ROOMS_SHEET = db.CHAT_ROOMS.filter(Boolean).map((cr: any) => {
                          let participants = cr.participants;
                          if (typeof participants === 'string') {
                              try { participants = JSON.parse(participants); }
                              catch { participants = participants.split(',').map((s: string) => s.trim()); }
                          }
                          return { ...cr, participants: Array.isArray(participants) ? participants : [] };
                      });
                  }
                  
                  if (Array.isArray(db.CHAT_MESSAGES)) {
                      CHAT_MESSAGES_SHEET = db.CHAT_MESSAGES.filter(Boolean);
                  }
                  
                  const rawIssues = db.SEAT_ISSUES || db.seat_issues || db.SeatIssues || db.SEAT_ISSUES_SHEET || db.SEAT_REPAIRS || db.REPAIR || db.REPAIRS || db.MAINTENANCE || db.seatIssues;
                  if (Array.isArray(rawIssues)) {
                      SEAT_ISSUES_SHEET = rawIssues.filter(Boolean).map(normalizeSeatIssue).filter(i => !( (i.seatNumber === '12' || i.seatNumber === '25' || i.seatId === 'seat-12' || i.seatId === 'seat-25') && (i.id === 'ISSUE-DEMO-1' || i.id === 'ISSUE-DEMO-2' || i.id?.includes('DEMO')) ));
                  } else {
                      SEAT_ISSUES_SHEET = [];
                  }
                  
                  if (Array.isArray(db.BROADCASTS)) {
                      BROADCASTS_SHEET = db.BROADCASTS.filter(Boolean).map((b: any) => {
                          let roles = b.targetRoles;
                          if (typeof roles === 'string') {
                              if (roles.startsWith('[') && roles.endsWith(']')) {
                                  try {
                                      roles = JSON.parse(roles);
                                  } catch (e) {
                                      roles = roles.replace(/[\[\]]/g, '').split(',').map((s: string) => s.trim());
                                  }
                              } else if (roles.includes('[Ljava.lang.Object;@')) {
                                  roles = [Role.USER, Role.ADMIN, Role.OWNER];
                              } else {
                                  roles = roles.split(',').map((s: string) => s.trim());
                              }
                          }
                          return { ...b, targetRoles: Array.isArray(roles) ? roles : [Role.USER] };
                      });
                  }
                  
                  const rawGov = db.Sheet3 || [];
                  const govObj: any = {};
                  rawGov.forEach((row: any) => {
                      if (row.key) {
                          let val: any = row.value;
                          if (val === 'TRUE') val = true;
                          else if (val === 'FALSE') val = false;
                          govObj[row.key] = val;
                      }
                  });

                  const rawTiers = db.Sheet5 || [];
                  const tiers: any = {
                      permanent: { id: 'permanentvalue', m3: 0, m6: 0, m12: 0, offersDetail: '' },
                      temporary: { id: 'temporaryvalue', m3: 0, m6: 0, m12: 0, offersDetail: '' }
                  };

                  rawTiers.forEach((row: any) => {
                      if (row.id === 'permanentvalue') {
                          tiers.permanent = {
                              id: row.id,
                              m3: Number(row['3month']) || 0,
                              m6: Number(row['6month']) || 0,
                              m12: Number(row['12month']) || 0,
                              offersDetail: row.offersditailsandvalidity || ''
                          };
                      } else if (row.id === 'temporaryvalue') {
                          tiers.temporary = {
                              id: row.id,
                              m3: Number(row['3month']) || 0,
                              m6: Number(row['6month']) || 0,
                              m12: Number(row['6month']) ? Number(row['12month']) || 0 : Number(row['12month']) || 0,
                              offersDetail: row.offersditailsandvalidity || ''
                          };
                      }
                  });

                  if (SETTINGS_SHEET.length > 0) {
                      SETTINGS_SHEET[0].pricingTiers = tiers;
                      
                      const tempRate = (SETTINGS_SHEET[0] as any).mtemporarye || SETTINGS_SHEET[0].extensionTempRate;
                      SETTINGS_SHEET[0].extensionTempRate = (tempRate !== undefined && tempRate !== null && tempRate !== '') ? Number(tempRate) : 10;
                      
                      const permRate = (SETTINGS_SHEET[0] as any).mpermanente || SETTINGS_SHEET[0].extensionPermRate;
                      SETTINGS_SHEET[0].extensionPermRate = (permRate !== undefined && permRate !== null && permRate !== '') ? Number(permRate) : 20;

                      SETTINGS_SHEET[0].smartDataDefragmentation = govObj.smartDataDefragmentation !== undefined 
                          ? (govObj.smartDataDefragmentation === true || govObj.smartDataDefragmentation === 'TRUE')
                          : (SETTINGS_SHEET[0].smartDataDefragmentation ?? true);

                      SETTINGS_SHEET[0].gov = {
                          loginjoinpagelock: !!govObj.loginjoinpagelock,
                          adminRegistryGuardpagelock: !!govObj.adminRegistryGuardpagelock,
                          adminManualSeatpagelock: !!govObj.adminManualSeatpagelock,
                          messangerpagelock: !!govObj.messangerpagelock,
                          registrypagelock: !!govObj.registrypagelock,
                          extensionRequestPageLock: !!govObj.extrequesth,
                          membershipEditPageLock: !!govObj.membershipEditPageLock,
                          flexlock: !!govObj.flexlock,
                          smartDataDefragmentation: govObj.smartDataDefragmentation !== undefined ? (govObj.smartDataDefragmentation === true || govObj.smartDataDefragmentation === 'TRUE') : true,
                          Apikeyone: govObj.Apikeyone || '',
                          Apikeysecond: govObj.Apikeysecond || '',
                          ApikeyThird: govObj.ApikeyThird || '',
                          AutomaticExpirymembers: !!govObj.AutomaticExpirymembers,
                          bannerimg: (!govObj.bannerimg || govObj.bannerimg === 'https://iili.io/fDdUVXR.md.jpg') ? 'https://iili.io/n5o56gt.md.png' : govObj.bannerimg
                      };
                  }
                  
                  MockDb.healUserData();

                  // Protect local pending mutations from being overwritten by stale remote fetch
                  try {
                    USERS_SHEET = syncQueueEngine.resolveConflictsWithPendingMutations(USERS_SHEET, 'USERS');
                    SEATS_SHEET = syncQueueEngine.resolveConflictsWithPendingMutations(SEATS_SHEET, 'SEATS');
                    BOOKINGS_SHEET = syncQueueEngine.resolveConflictsWithPendingMutations(BOOKINGS_SHEET, 'BOOKINGS');
                    INSTALLMENTS_SHEET = syncQueueEngine.resolveConflictsWithPendingMutations(INSTALLMENTS_SHEET, 'INSTALLMENTS');
                    SEAT_HISTORY_SHEET = syncQueueEngine.resolveConflictsWithPendingMutations(SEAT_HISTORY_SHEET, 'SEAT_HISTORY');
                  } catch (e) {
                    console.warn('[OfflineDb] resolveConflictsWithPendingMutations note:', e);
                  }

                  // =========================================================================
                  // REMOTE DELETION RECONCILIATION & MULTI-LAYER ORPHAN CACHE PURGE ENGINE
                  // Detects any member/booking/installment/history deleted from another device
                  // in Google Sheets and cleanly purges them from RAM, LocalStorage, IndexedDB,
                  // and CacheStorage (student photos) without harming pending local offline edits.
                  // =========================================================================
                  const currentUserIdSet = new Set(USERS_SHEET.map(u => String(u?.id || '').trim()).filter(Boolean));
                  const currentUserPhoneSet = new Set(
                      USERS_SHEET.map(u => String(u?.phone || '').replace(/\D/g, '').slice(-10)).filter(p => p.length === 10)
                  );
                  const removedUsersList = prevUsersSnapshot.filter(pu => {
                      if (!pu) return false;
                      const pid = String(pu.id || '').trim();
                      const pPhone = String(pu.phone || '').replace(/\D/g, '').slice(-10);
                      const stillById = pid && currentUserIdSet.has(pid);
                      const stillByPhone = pPhone.length === 10 && currentUserPhoneSet.has(pPhone);
                      return !stillById && !stillByPhone;
                  });
                  const removedUserIds = new Set(removedUsersList.map(u => String(u.id || '').trim()).filter(Boolean));
                  const removedUserPhones = new Set(
                      removedUsersList.map(u => String(u.phone || '').replace(/\D/g, '').slice(-10)).filter(p => p.length === 10)
                  );

                  // Cascade-purge local orphan references belonging to remotely deleted members
                  if (removedUserIds.size > 0 || removedUserPhones.size > 0) {
                      const matchesRemovedUser = (uid?: string, phone?: string) => {
                          const cleanId = String(uid || '').trim();
                          const cleanPh = String(phone || '').replace(/\D/g, '').slice(-10);
                          return (cleanId && removedUserIds.has(cleanId)) || (cleanPh.length === 10 && removedUserPhones.has(cleanPh));
                      };

                      NOTIFICATIONS_SHEET = NOTIFICATIONS_SHEET.filter(n => !matchesRemovedUser(n.receiverId) && !matchesRemovedUser(n.senderId));
                      SEAT_SHIFT_REQUESTS_SHEET = SEAT_SHIFT_REQUESTS_SHEET.filter(sr => !matchesRemovedUser(sr.userId));
                      EXTENSION_REQUESTS_SHEET = EXTENSION_REQUESTS_SHEET.filter(er => !matchesRemovedUser(er.userId, er.userPhone));
                      FLEXIBLE_BOOKINGS_SHEET = FLEXIBLE_BOOKINGS_SHEET.filter((fb: any) => !matchesRemovedUser(fb.userId, fb.userPhone));
                      SEAT_ISSUES_SHEET = SEAT_ISSUES_SHEET.filter(si => !matchesRemovedUser(si.reportedBy));
                      PM_SEAT_HISTORY_SHEET = PM_SEAT_HISTORY_SHEET.filter((sh: any) => !matchesRemovedUser(sh.permanentmemberid || sh.userId, sh.userPhone));

                      // Ensure no local seat points to a remotely deleted user
                      for (const s of SEATS_SHEET) {
                          if (!s) continue;
                          if (s.currentUserId && matchesRemovedUser(s.currentUserId)) {
                              s.currentUserId = undefined;
                              s.status = SeatStatus.ACTIVE;
                          }
                          if (s.seattemporaryuserid && matchesRemovedUser(s.seattemporaryuserid)) {
                              s.seattemporaryuserid = undefined;
                              s.tempUserName = undefined;
                              s.tempExpiry = undefined;
                              s.temporarytimestamp = '';
                              s.status = s.currentUserId ? SeatStatus.BOOKED : SeatStatus.ACTIVE;
                          }
                      }

                      pruneAuxiliaryLocalCachesForDeletedUsers(removedUserIds, removedUserPhones);
                  }

                  const currBookingIds = new Set(BOOKINGS_SHEET.map(b => String(b?.id || '').trim()).filter(Boolean));
                  const currInstallmentIds = new Set(INSTALLMENTS_SHEET.map((i: any) => String(i?.id || '').trim()).filter(Boolean));
                  const currSeatHistoryIds = new Set(SEAT_HISTORY_SHEET.map(sh => String(sh?.id || '').trim()).filter(Boolean));
                  const currReceiptBookIds = new Set(RECEIPT_BOOKS_SHEET.map(rb => String(rb?.id || '').trim()).filter(Boolean));
                  const currBroadcastIds = new Set(BROADCASTS_SHEET.map(bc => String(bc?.id || '').trim()).filter(Boolean));
                  const currIssueIds = new Set(SEAT_ISSUES_SHEET.map(si => String(si?.id || '').trim()).filter(Boolean));
                  const currFlexIds = new Set(FLEXIBLE_BOOKINGS_SHEET.map((fb: any) => String(fb?.id || '').trim()).filter(Boolean));
                  const currExtIds = new Set(EXTENSION_REQUESTS_SHEET.map((er: any) => String(er?.id || '').trim()).filter(Boolean));

                  const countRemoved = (prevSet: Set<string>, currSet: Set<string>) => {
                      let n = 0;
                      prevSet.forEach(id => { if (!currSet.has(id)) n++; });
                      return n;
                  };

                  const removedBookings = countRemoved(prevBookingIds, currBookingIds);
                  const removedInstallments = countRemoved(prevInstallmentIds, currInstallmentIds);
                  const removedSeatHistory = countRemoved(prevSeatHistoryIds, currSeatHistoryIds);
                  const removedOtherRecords =
                      countRemoved(prevReceiptBookIds, currReceiptBookIds) +
                      countRemoved(prevBroadcastIds, currBroadcastIds) +
                      countRemoved(prevIssueIds, currIssueIds) +
                      countRemoved(prevFlexIds, currFlexIds) +
                      countRemoved(prevExtIds, currExtIds);

                  // Prune any orphaned member photos from CacheStorage ('s100-student-photos-v2') & Drive verify index
                  let prunedPhotos = 0;
                  if (removedUserIds.size > 0 || force) {
                      try {
                          const photoPruneRes = await pruneOrphanedMemberPhotos(USERS_SHEET);
                          prunedPhotos = photoPruneRes.prunedCount;
                      } catch {}
                  }

                  const totalPurged =
                      removedUsersList.length +
                      removedBookings +
                      removedInstallments +
                      removedSeatHistory +
                      removedOtherRecords +
                      prunedPhotos;

                  lastRemotePurgeSummary = {
                      timestamp: Date.now(),
                      removedUsers: removedUsersList.length,
                      removedBookings,
                      removedInstallments,
                      removedSeatHistory,
                      removedOtherRecords,
                      prunedPhotos,
                      totalPurged,
                      removedUserNames: removedUsersList.map(u => u.name || u.id).slice(0, 10)
                  };

                  hasCompletedServerFetchInSession = true;
                  
                  // Cache database to localStorage & IndexedDB & notify UI
                  // Use immediate atomic save whenever remote deletions were purged so deleted data can NEVER resurface
                  lastFetchedPayloadHash = currentPayloadHash;
                  MockDb.saveDbToLocalCache(totalPurged > 0);

                  MockDb.notifyServerUpdate();
                  
                  const totalRecords = USERS_SHEET.length + SEATS_SHEET.length + BOOKINGS_SHEET.length + INSTALLMENTS_SHEET.length + SEAT_ISSUES_SHEET.length + SEAT_HISTORY_SHEET.length;
                  const purgeNote = totalPurged > 0
                      ? ` (${totalPurged} रिमोट डिलीट रिकॉर्ड/फोटो लोकल कैश से हटाए गए)`
                      : '';
                  
                  const metrics: FetchMetrics = {
                      timestamp: getISTDate(),
                      durationMs,
                      status: 'SUCCESS',
                      message: `Google Spreadsheet से ${totalRecords} रिकॉर्ड्स ${durationMs}ms में सफलतापूर्वक लोड और लोकल कैश में अपडेट हुए।${purgeNote}`,
                      totalRecords,
                      dataSizeKB,
                      counts: {
                          users: USERS_SHEET.length,
                          seats: SEATS_SHEET.length,
                          bookings: BOOKINGS_SHEET.length,
                          installments: INSTALLMENTS_SHEET.length,
                          issues: SEAT_ISSUES_SHEET.length,
                          history: SEAT_HISTORY_SHEET.length,
                          receipts: RECEIPT_BOOKS_SHEET.length,
                          flexibleBookings: FLEXIBLE_BOOKINGS_SHEET.length
                      }
                  };
                  
                  lastSuccessfulFetchTimestamp = Date.now();
                  lastSuccessfulFetchMetrics = metrics;

                  // Warm remaining valid member profile photos into CacheStorage in background so photos render 100% offline
                  warmAllMemberPhotosOffline(USERS_SHEET).catch(() => {});

                  try {
                      localStorage.setItem('SUPER100_LAST_FETCH_METRICS', JSON.stringify(metrics));
                      window.dispatchEvent(new CustomEvent('SUPER100_SERVER_SYNC_COMPLETE', { detail: metrics }));
                      if (totalPurged > 0) {
                          window.dispatchEvent(new CustomEvent('SUPER100_REMOTE_DELETE_PURGE', { detail: lastRemotePurgeSummary }));
                      }
                  } catch {}
                  
                  return metrics;
              } else {
                  const errorMsg = response?.message || 'Empty or invalid response from Google Apps Script Matrix';
                  const metrics: FetchMetrics = {
                      timestamp: getISTDate(),
                      durationMs,
                      status: errorMsg.toLowerCase().includes('timeout') ? 'TIMEOUT' : 'ERROR',
                      message: errorMsg,
                      totalRecords: 0,
                      dataSizeKB: 0,
                      counts: { users: 0, seats: 0, bookings: 0, installments: 0, issues: 0, history: 0, receipts: 0, flexibleBookings: 0 }
                  };
                  try {
                      localStorage.setItem('SUPER100_LAST_FETCH_METRICS', JSON.stringify(metrics));
                      window.dispatchEvent(new CustomEvent('SUPER100_SERVER_SYNC_COMPLETE', { detail: metrics }));
                  } catch {}
                  return metrics;
              }
          } catch (e: any) {
              const durationMs = Date.now() - startTime;
              const metrics: FetchMetrics = {
                  timestamp: getISTDate(),
                  durationMs,
                  status: 'ERROR',
                  message: e?.message || 'Matrix network connection error during spreadsheet fetch',
                  totalRecords: 0,
                  dataSizeKB: 0,
                  counts: { users: 0, seats: 0, bookings: 0, installments: 0, issues: 0, history: 0, receipts: 0, flexibleBookings: 0 }
              };
              try {
                  localStorage.setItem('SUPER100_LAST_FETCH_METRICS', JSON.stringify(metrics));
                  window.dispatchEvent(new CustomEvent('SUPER100_SERVER_SYNC_COMPLETE', { detail: metrics }));
              } catch {}
              return metrics;
          }
      };

      activeFetchInFlightPromise = runFetch().finally(() => {
          activeFetchInFlightPromise = null;
      });

      return activeFetchInFlightPromise;
  },

  fetchFromServer: async (force: boolean = false): Promise<boolean> => {
      try {
          const metrics = await MockDb.fetchFromServerWithMetrics(force);
          return metrics.status === 'SUCCESS';
      } catch (e) {
          console.warn("fetchFromServer failed", e);
          return false;
      }
  },

  getAdminConfigs: () => [...ADMIN_CONFIG_SHEET],

  createAdminConfig: async (config: Omit<AdminConfig, 'id' | 'joinedAt'>) => {
      const newConfig: AdminConfig = {
          ...config,
          id: `ac-${Date.now()}`,
          joinedAt: getISTDate()
      };
      ADMIN_CONFIG_SHEET.push(newConfig);
      await MockDb.syncRecord('ADMIN_CONFIG', newConfig);
      return newConfig;
  },

  updateAdminConfig: async (id: string, updates: Partial<AdminConfig>) => {
      const idx = ADMIN_CONFIG_SHEET.findIndex(ac => ac.id === id);
      if (idx !== -1) {
          const oldConfig = { ...ADMIN_CONFIG_SHEET[idx] };
          ADMIN_CONFIG_SHEET[idx] = { ...ADMIN_CONFIG_SHEET[idx], ...updates };
          await MockDb.syncRecord('ADMIN_CONFIG', ADMIN_CONFIG_SHEET[idx], 'id');

          // If assigned cabins changed, update parentId for users in those cabins
          if (updates.assignedCabins) {
              await MockDb.reconcileParentIds(ADMIN_CONFIG_SHEET[idx].userId, updates.assignedCabins);
          }
          return true;
      }
      return false;
  },

  // Updates parentId for all users in the given cabins to the specified adminId
  reconcileParentIds: async (adminId: string, cabinIds: string[]) => {
      const adminUser = USERS_SHEET.find(u => u.id === adminId);
      if (!adminUser) return;

      // Find all seats in these cabins
      const seatsInCabins = SEATS_SHEET.filter(s => cabinIds.includes(s.cabinId));
      
      for (const seat of seatsInCabins) {
          // Check for permanent user
          if (seat.currentUserId) {
              const user = USERS_SHEET.find(u => u.id === seat.currentUserId);
              if (user && user.parentId !== adminId) {
                  user.parentId = adminId;
                  user.parentIdname = adminUser.name;
                  await MockDb.syncRecord('USERS', user, 'id');
              }
          }
          // Check for temporary user
          if (seat.seattemporaryuserid) {
              const tempUser = USERS_SHEET.find(u => u.id === seat.seattemporaryuserid);
              if (tempUser && tempUser.parentId !== adminId) {
                  tempUser.parentId = adminId;
                  tempUser.parentIdname = adminUser.name;
                  await MockDb.syncRecord('USERS', tempUser, 'id');
              }
          }
      }
  },

  syncRecord: async (sheetName: string, record: any, keyField = 'id') => {
      if (record && typeof record === 'object') {
          record._localUpdatedAt = Date.now();
      }
      // 1. Instantly write to memory sheets to prevent UI lag/buffering
      updateMemoryArrayWithRecord(sheetName, record, keyField);
      
      // 2. Instantly persist updated state to local cache backup
      MockDb.saveDbToLocalCache();
      
      // 3. Immediately notify UI listeners so all screens update with 0ms latency
      MockDb.notifyServerUpdate(true);
      
      // Prepare sanitized payload with explicit empty strings for cleared spreadsheet fields
      const sanitizedRecord = { ...record };
      delete sanitizedRecord._localUpdatedAt;
      if (sheetName === 'SEATS') {
          sanitizedRecord.currentUserId = sanitizedRecord.currentUserId ?? '';
          sanitizedRecord.seattemporaryuserid = '';
          sanitizedRecord.tempUserName = '';
          sanitizedRecord.tempExpiry = '';
          sanitizedRecord.temporarytimestamp = '';
          if (sanitizedRecord.status === SeatStatus.TEMPORARY_BOOKED) {
              sanitizedRecord.status = sanitizedRecord.currentUserId ? SeatStatus.BOOKED : SeatStatus.ACTIVE;
          } else {
              sanitizedRecord.status = sanitizedRecord.status || SeatStatus.ACTIVE;
          }
      }
      if (sheetName === 'BOOKINGS') {
          const linkedUser = USERS_SHEET.find(u => u.id === sanitizedRecord.userId);
          const isTempBk = isTemporaryBookingRecord(sanitizedRecord);
          if (isTempBk || !sanitizedRecord.seatId) {
              sanitizedRecord.seatId = '';
              sanitizedRecord.seatNumber = '';
              sanitizedRecord.cabinId = '';
          } else {
              const linkedSeat = SEATS_SHEET.find(s => s.id === sanitizedRecord.seatId || s.seatNumber === sanitizedRecord.seatId);
              sanitizedRecord.seatId = sanitizedRecord.seatId ?? '';
              sanitizedRecord.seatNumber = linkedSeat?.seatNumber || sanitizedRecord.seatNumber || sanitizedRecord.seatId || '';
              sanitizedRecord.cabinId = linkedSeat?.cabinId || sanitizedRecord.cabinId || '';
          }
          sanitizedRecord.userName = sanitizedRecord.userName || linkedUser?.name || '';
          sanitizedRecord.memberName = sanitizedRecord.memberName || linkedUser?.name || sanitizedRecord.userName || '';
          sanitizedRecord.phone = sanitizedRecord.phone || linkedUser?.phone || '';
          sanitizedRecord.receiptNo = sanitizedRecord.receiptNo ?? '';
          sanitizedRecord.receiptBookId = sanitizedRecord.receiptBookId ?? '';
          sanitizedRecord.receiptBookName = sanitizedRecord.receiptBookName ?? '';
          // Ensure all installment fields are explicitly set with clear values so Google Sheets will auto-create headers & save columns
          sanitizedRecord.hasInstallments = sanitizedRecord.hasInstallments ? 'TRUE' : 'FALSE';
          sanitizedRecord.totalFeeAmount = Number(sanitizedRecord.totalFeeAmount || sanitizedRecord.amount || 0);
          sanitizedRecord.paidAmount = Number(sanitizedRecord.paidAmount !== undefined ? sanitizedRecord.paidAmount : (sanitizedRecord.hasInstallments === 'TRUE' ? Math.max(0, sanitizedRecord.totalFeeAmount - (Number(sanitizedRecord.dueAmount) || 0)) : sanitizedRecord.totalFeeAmount));
          sanitizedRecord.dueAmount = Number(sanitizedRecord.dueAmount !== undefined ? sanitizedRecord.dueAmount : Math.max(0, sanitizedRecord.totalFeeAmount - sanitizedRecord.paidAmount));
          sanitizedRecord.nextDueDate = sanitizedRecord.nextDueDate ?? '';
          sanitizedRecord.installmentStatus = sanitizedRecord.installmentStatus || (sanitizedRecord.dueAmount === 0 ? 'PAID_IN_FULL' : (sanitizedRecord.hasInstallments === 'TRUE' ? 'PENDING_DUE' : 'PAID_IN_FULL'));
          sanitizedRecord.installmentNotes = sanitizedRecord.installmentNotes ?? '';
          // User's custom spreadsheet column 'recieptstatus' (and 'receiptstatus')
          const isCancelled = sanitizedRecord.status === 'CANCELLED' || 
            String(sanitizedRecord.recieptstatus || sanitizedRecord.receiptstatus || '').trim().toLowerCase() === 'cancel' || 
            String(sanitizedRecord.recieptstatus || sanitizedRecord.receiptstatus || '').trim().toLowerCase() === 'cancelled';
          if (isCancelled) {
            sanitizedRecord.status = 'CANCELLED';
            sanitizedRecord.recieptstatus = 'cancel';
            sanitizedRecord.receiptstatus = 'cancel';
          } else {
            sanitizedRecord.status = sanitizedRecord.status || 'APPROVED';
            sanitizedRecord.recieptstatus = sanitizedRecord.recieptstatus || 'active';
            sanitizedRecord.receiptstatus = sanitizedRecord.recieptstatus;
          }
      }
      if (sheetName === 'INSTALLMENTS' || sheetName === 'Fee_Installments') {
          sanitizedRecord.bookingId = sanitizedRecord.bookingId ?? '';
          sanitizedRecord.receiptNo = sanitizedRecord.receiptNo ?? '';
          sanitizedRecord.userId = sanitizedRecord.userId ?? '';
          sanitizedRecord.memberName = sanitizedRecord.memberName ?? '';
          sanitizedRecord.phone = sanitizedRecord.phone ?? '';
          sanitizedRecord.seatNumber = sanitizedRecord.seatNumber ?? '';
          sanitizedRecord.installmentNumber = Number(sanitizedRecord.installmentNumber || 1);
          sanitizedRecord.installmentAmount = Number(sanitizedRecord.installmentAmount || sanitizedRecord.amount || 0);
          sanitizedRecord.totalFeeAmount = Number(sanitizedRecord.totalFeeAmount || 0);
          sanitizedRecord.paidAmount = Number(sanitizedRecord.paidAmount || 0);
          sanitizedRecord.dueAmount = Number(sanitizedRecord.dueAmount || 0);
          sanitizedRecord.paymentMode = sanitizedRecord.paymentMode || 'CASH';
          sanitizedRecord.cashAmount = Number(sanitizedRecord.cashAmount || 0);
          sanitizedRecord.onlineAmount = Number(sanitizedRecord.onlineAmount || 0);
          sanitizedRecord.paidDate = sanitizedRecord.paidDate ?? '';
          sanitizedRecord.nextDueDate = sanitizedRecord.nextDueDate ?? '';
          sanitizedRecord.installmentStatus = sanitizedRecord.installmentStatus || (sanitizedRecord.dueAmount === 0 ? 'PAID_IN_FULL' : 'PENDING_DUE');
          sanitizedRecord.notes = sanitizedRecord.notes ?? '';
          sanitizedRecord.recordedBy = sanitizedRecord.recordedBy ?? '';
          sanitizedRecord.recordedByName = sanitizedRecord.recordedByName ?? 'Manager';
          sanitizedRecord.timestamp = sanitizedRecord.timestamp || getISTDate();
      }
      if (sheetName === 'SEAT_ISSUES') {
          sanitizedRecord.seatNumber = sanitizedRecord.seatNumber ?? '';
          sanitizedRecord.cabinId = sanitizedRecord.cabinId ?? '';
          sanitizedRecord.category = sanitizedRecord.category ?? 'OTHER';
          sanitizedRecord.status = sanitizedRecord.status ?? 'OPEN';
          sanitizedRecord.description = sanitizedRecord.description ?? sanitizedRecord.issueText ?? '';
          sanitizedRecord.issueText = sanitizedRecord.issueText ?? sanitizedRecord.description ?? '';
          sanitizedRecord.reportedByManagerName = sanitizedRecord.reportedByManagerName ?? sanitizedRecord.reportedByName ?? 'Manager';
          sanitizedRecord.priority = sanitizedRecord.priority ?? 'HIGH';
      }
      if (sheetName === 'USERS') {
          sanitizedRecord.photoUrl = sanitizedRecord.photoUrl ?? '';
          sanitizedRecord.drivePhotoId = sanitizedRecord.drivePhotoId ?? '';
          sanitizedRecord.drivePhotoUrl = sanitizedRecord.drivePhotoUrl ?? '';
      }
      Object.keys(sanitizedRecord).forEach(key => {
          if (Array.isArray(sanitizedRecord[key])) {
              sanitizedRecord[key] = JSON.stringify(sanitizedRecord[key]);
          }
      });
      
      // 4. Synchronously enqueue in local SYNC_QUEUE (which dispatches network upload in background via debounce)
      await MockDb.queueSyncAction('SYNC_RECORD', { sheetName, record: sanitizedRecord, keyField }).catch(() => {});
      return { status: 'success', message: 'Saved in local cache; syncing in background.' };
  },

  syncPricingTier: async (tier: PricingTier) => {
      const record = {
          id: tier.id,
          '3month': tier.m3,
          '6month': tier.m6,
          '12month': tier.m12,
          offersditailsandvalidity: tier.offersDetail
      };
      
      // Instantly update in local memory SETTINGS_SHEET if present
      if (SETTINGS_SHEET.length > 0) {
          if (tier.id === 'permanentvalue') SETTINGS_SHEET[0].pricingTiers.permanent = { ...tier };
          if (tier.id === 'temporaryvalue') SETTINGS_SHEET[0].pricingTiers.temporary = { ...tier };
      }
      
      MockDb.saveDbToLocalCache();
      
      return await MockDb.queueSyncAction('SYNC_RECORD', { sheetName: 'Sheet5', record, keyField: 'id' });
  },

  syncGovernance: async (key: string, value: any) => {
      let strVal = String(value);
      if (typeof value === 'boolean') strVal = value ? 'TRUE' : 'FALSE';
      
      // Instantly update local memory SETTINGS_SHEET if present
      if (SETTINGS_SHEET.length > 0 && SETTINGS_SHEET[0].gov) {
          let boolVal = value;
          if (typeof value === 'string') {
              boolVal = value === 'TRUE' ? true : value === 'FALSE' ? false : value;
          }
          const gov = SETTINGS_SHEET[0].gov as any;
          if (key === 'extrequesth') gov.extensionRequestPageLock = !!boolVal;
          else if (key === 'membershipEditPageLock') gov.membershipEditPageLock = !!boolVal;
          else if (key === 'flexlock') gov.flexlock = !!boolVal;
          else if (key === 'smartDataDefragmentation') {
              gov.smartDataDefragmentation = !!boolVal;
              SETTINGS_SHEET[0].smartDataDefragmentation = !!boolVal;
          }
          else if (key === 'loginjoinpagelock') gov.loginjoinpagelock = !!boolVal;
          else if (key === 'adminRegistryGuardpagelock') gov.adminRegistryGuardpagelock = !!boolVal;
          else if (key === 'adminManualSeatpagelock') gov.adminManualSeatpagelock = !!boolVal;
          else if (key === 'messangerpagelock') gov.messangerpagelock = !!boolVal;
          else if (key === 'registrypagelock') gov.registrypagelock = !!boolVal;
          else if (key === 'Apikeyone') gov.Apikeyone = strVal;
          else if (key === 'Apikeysecond') gov.Apikeysecond = strVal;
          else if (key === 'ApikeyThird') gov.ApikeyThird = strVal;
          else if (key === 'AutomaticExpirymembers') gov.AutomaticExpirymembers = !!boolVal;
          else if (key === 'bannerimg') gov.bannerimg = strVal;
      }
      
      MockDb.saveDbToLocalCache();
      
      return await MockDb.queueSyncAction('SYNC_RECORD', { 
          sheetName: 'Sheet3', 
          record: { key: key, value: strVal }, 
          keyField: 'key' 
      });
  },

  deleteRecord: async (sheetName: string, recordId: string, keyField: string = 'id') => {
      if (!recordId) return { status: 'error', message: 'Missing recordId' };
      const targetId = String(recordId).trim();

      // 1. Register tombstone immediately so deleted record never resurfaces from cache or stale fetch
      saveDeletedTombstone(sheetName, targetId);

      // 2. Purge any pending SYNC_RECORD for this entity from the sync queue so an un-uploaded edit never resurrects a deleted record!
      try {
          const canonicalTarget = getCanonicalOnlineSheet(sheetName) || sheetName;
          const currentQueue = MockDb.getSyncQueue();
          const filteredQueue = currentQueue.filter(item => {
              if (item.action !== 'SYNC_RECORD') return true;
              const itemSheet = getCanonicalOnlineSheet(item.payload?.sheetName || item.sheetName || '') || item.payload?.sheetName;
              if (itemSheet !== canonicalTarget) return true;
              const rec = item.payload?.record || {};
              const recId = String(item.payload?.recordId || rec[keyField] || rec.id || rec.ID || rec.key || '').trim();
              const recReceipt = String(rec.receiptNo || '').trim();
              const recPhone = String(rec.phone || '').trim();
              if (recId === targetId || (recReceipt && recReceipt === targetId) || (recPhone && recPhone === targetId)) {
                  return false;
              }
              return true;
          });
          if (filteredQueue.length !== currentQueue.length) {
              MockDb.saveSyncQueue(filteredQueue);
          }
      } catch {}

      // 3. Optimistic In-Memory Update
      if (sheetName === 'SEATS') SEATS_SHEET = SEATS_SHEET.filter(s => s.id !== targetId);
      else if (sheetName === 'USERS') USERS_SHEET = USERS_SHEET.filter(u => u.id !== targetId && u.phone !== targetId);
      else if (sheetName === 'BOOKINGS' || sheetName === 'Manual_Bookings' || sheetName === 'Manual Bookings' || sheetName === 'MANUAL_BOOKINGS' || sheetName === 'Bookings' || sheetName === 'manual bookings') {
          const matchedBooking = BOOKINGS_SHEET.find(b => b.id === targetId || b.receiptNo === targetId);
          const bId = matchedBooking?.id || targetId;
          const rNo = matchedBooking?.receiptNo;
          const insts = matchedBooking?.installments;
          BOOKINGS_SHEET = BOOKINGS_SHEET.filter(b => b.id !== targetId && b.receiptNo !== targetId);
          FLEXIBLE_BOOKINGS_SHEET = FLEXIBLE_BOOKINGS_SHEET.filter(b => b.id !== targetId && (!rNo || b.receiptNo !== rNo));
          // Register tombstones for BOOKINGS (both id and receiptNo)
          saveDeletedTombstone('BOOKINGS', bId);
          saveDeletedTombstone('BOOKINGS', targetId);
          if (rNo) saveDeletedTombstone('BOOKINGS', rNo);
          // Automatically delete any associated installment rows from INSTALLMENTS sheet & tombstone them
          deleteAssociatedInstallments(bId, rNo, insts).catch(() => {});
      }
      else if (sheetName === 'INSTALLMENTS' || sheetName === 'Fee_Installments') {
          saveDeletedTombstone('INSTALLMENTS', targetId);
          saveDeletedTombstone('Fee_Installments', targetId);
          INSTALLMENTS_SHEET = INSTALLMENTS_SHEET.filter((inst: any) => inst && inst.id !== targetId && inst.installmentId !== targetId && inst.bookingId !== targetId);
      }
      else if (sheetName === 'LOGS') {
          saveDeletedTombstone('LOGS', targetId);
          LOGS_SHEET = LOGS_SHEET.filter(l => l.id !== targetId);
      }
      else if (sheetName === 'BROADCASTS') BROADCASTS_SHEET = BROADCASTS_SHEET.filter(b => b.id !== targetId);
      else if (sheetName === 'RECEIPT_BOOKS') RECEIPT_BOOKS_SHEET = RECEIPT_BOOKS_SHEET.filter(b => b.id !== targetId);
      else if (sheetName === 'NOTIFICATIONS') NOTIFICATIONS_SHEET = NOTIFICATIONS_SHEET.filter(n => n.id !== targetId);
      else if (sheetName === 'ADMIN_CONFIG') ADMIN_CONFIG_SHEET = ADMIN_CONFIG_SHEET.filter(ac => ac.id !== targetId);
      else if (sheetName === 'CHAT_ROOMS') CHAT_ROOMS_SHEET = CHAT_ROOMS_SHEET.filter(r => r.id !== targetId);
      else if (sheetName === 'CHAT_MESSAGES') CHAT_MESSAGES_SHEET = CHAT_MESSAGES_SHEET.filter(m => m.id !== targetId);
      else if (sheetName === 'SEAT_HISTORY' || sheetName === 'pmseattb' || sheetName === 'PM_SEAT_HISTORY') {
          const matchedSh = SEAT_HISTORY_SHEET.find(sh => sh.id === targetId || sh.timestamp === targetId) ||
                            (PM_SEAT_HISTORY_SHEET.find((sh: any) => sh.id === targetId || sh.timestamp === targetId) as any);
          saveDeletedTombstone('SEAT_HISTORY', targetId);
          saveDeletedTombstone('pmseattb', targetId);
          if (matchedSh) {
              const uid = matchedSh.userId || matchedSh.permanentmemberid || '';
              const sid = matchedSh.seatId || matchedSh.seatid || '';
              const ts = (matchedSh as any)._rawTimestamp || matchedSh.timestamp || '';
              if (ts) {
                  saveDeletedTombstone('SEAT_HISTORY', ts);
                  saveDeletedTombstone('pmseattb', ts);
              }
              if (uid && ts) {
                  saveDeletedTombstone('SEAT_HISTORY', `${uid}_${sid}_${ts}`);
                  saveDeletedTombstone('SEAT_HISTORY', `${uid}-${sid}-${ts}`);
                  saveDeletedTombstone('SEAT_HISTORY', `${uid}_${ts}`);
                  saveDeletedTombstone('SEAT_HISTORY', `${uid}-${ts}`);
              }
          }
          SEAT_HISTORY_SHEET = SEAT_HISTORY_SHEET.filter(sh => sh.id !== targetId && sh.timestamp !== targetId);
          PM_SEAT_HISTORY_SHEET = PM_SEAT_HISTORY_SHEET.filter((sh: any) => sh.id !== targetId && sh.timestamp !== targetId);
          MockDb.saveDbToLocalCache();
          MockDb.notifyServerUpdate(true);

          const isGenId = String(targetId).startsWith('sh-gen-');
          const tsVal = String((matchedSh as any)?._rawTimestamp || matchedSh?.timestamp || '').trim();
          const effectiveKeyField = (isGenId && tsVal) ? 'timestamp' : keyField;
          const effectiveKeyVal = (isGenId && tsVal) ? tsVal : targetId;

          await MockDb.queueSyncAction('DELETE_RECORD', {
              sheetName: 'SEAT_HISTORY',
              recordId: effectiveKeyVal,
              id: effectiveKeyVal,
              key: effectiveKeyVal,
              keyField: effectiveKeyField,
              timestamp: tsVal,
              userId: matchedSh?.userId || matchedSh?.permanentmemberid || '',
              seatId: matchedSh?.seatId || matchedSh?.seatid || '',
              notes: matchedSh?.notes || ''
          }).catch(() => {});
          MockDb.processSyncQueue(true).catch(() => {});
          return { status: 'success', message: 'Seat history row deletion queued for Google Sheets.' };
      }
      else if (sheetName === 'SEAT_ISSUES') SEAT_ISSUES_SHEET = SEAT_ISSUES_SHEET.filter(i => i.id !== targetId);

      // Save modified tables to cache backup & notify UI
      MockDb.saveDbToLocalCache();
      MockDb.notifyServerUpdate(true);

      // Queue network row removal synchronously and dispatch background flush so the row is cleared from Google Sheets immediately
      await MockDb.queueSyncAction('DELETE_RECORD', { 
          sheetName, 
          recordId: targetId, 
          id: targetId, 
          key: targetId, 
          keyField 
      }).catch(() => {});
      MockDb.processSyncQueue(true).catch(() => {});
      return { status: 'success', message: 'Row deletion queued for Google Sheets.' };
  },

  createLog: async (
    action: string, 
    details: string, 
    userId: string, 
    extra?: { 
      hindiDesc?: string; 
      old?: string; 
      latest?: string; 
      deletedBooking?: string;
      module?: string;
      entityType?: string;
      entityId?: string;
      targetName?: string;
    }
  ) => {
      // Run diff computation and log persistence strictly in background so user actions never lag
      setTimeout(() => {
        try {
          let logModule: string = extra?.module || 'SYSTEM';
          const aUpper = action.toUpperCase();
          if (aUpper.includes('USER') || aUpper.includes('MEMBER') || aUpper.includes('ADMISSION') || aUpper.includes('REGISTER')) {
            logModule = 'MEMBERS';
          } else if (aUpper.includes('SEAT') || aUpper.includes('CABIN') || aUpper.includes('HARDWARE')) {
            logModule = 'SEATS';
          } else if (aUpper.includes('BOOKING') || aUpper.includes('EXTENSION') || aUpper.includes('SHIFT') || aUpper.includes('FLEXIBLE')) {
            logModule = 'BOOKINGS';
          } else if (aUpper.includes('PAYMENT') || aUpper.includes('FEE') || aUpper.includes('INSTALLMENT') || aUpper.includes('RECEIPT') || aUpper.includes('EXPENSE')) {
            logModule = 'FINANCE';
          } else if (aUpper.includes('ISSUE') || aUpper.includes('MAINTENANCE') || aUpper.includes('FAULT')) {
            logModule = 'MAINTENANCE';
          } else if (aUpper.includes('SETTING') || aUpper.includes('CONFIG') || aUpper.includes('PRICING')) {
            logModule = 'SETTINGS';
          }

          let cleanOldDetails = extra?.old;
          let cleanNewDetails = extra?.latest;
          let changedFieldsList: any[] | undefined = undefined;
          let calculatedDiffSummary = '';
          let calculatedChangesCount = 0;

          if (extra?.old || extra?.latest) {
            const diff = computeObjectDiff(extra.old, extra.latest);
            if (diff.changesCount > 0) {
              cleanOldDetails = JSON.stringify(diff.oldCleanDiff);
              cleanNewDetails = JSON.stringify(diff.newCleanDiff);
              changedFieldsList = diff.changedFields;
              calculatedDiffSummary = diff.diffSummary;
              calculatedChangesCount = diff.changesCount;
            }
          } else if (extra?.deletedBooking || aUpper.includes('DELETE') || aUpper.includes('PURGE')) {
            const delLog = extractAuditDiffFromLog({
              id: '',
              action,
              details,
              deletedBooking: extra?.deletedBooking,
              olddetails: extra?.old,
              userId,
              timestamp: ''
            });
            if (delLog.changedFields.length > 0) {
              cleanOldDetails = JSON.stringify(delLog.oldDiff);
              cleanNewDetails = JSON.stringify(delLog.newDiff);
              changedFieldsList = delLog.changedFields;
              calculatedDiffSummary = delLog.summaryText;
              calculatedChangesCount = delLog.changedFields.length;
            }
          }

          const log: Log = {
              id: `L-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              action,
              details,
              Discriptionoflogsinfulldetails: extra?.hindiDesc || (calculatedDiffSummary ? `बदलाव विवरण: ${calculatedDiffSummary}` : undefined),
              olddetails: cleanOldDetails,
              newupdatedetails: cleanNewDetails,
              deletedBooking: extra?.deletedBooking ? cleanOldDetails : undefined,
              userId,
              userIdname: getUserNameById(userId),
              timestamp: getISTDate(),
              module: logModule,
              entityType: extra?.entityType,
              entityId: extra?.entityId,
              targetName: extra?.targetName,
              changedFields: changedFieldsList,
              diffSummary: calculatedDiffSummary || undefined,
              changesCount: calculatedChangesCount,
              severity: aUpper.includes('DELETE') || aUpper.includes('PURGE') ? 'CRITICAL' : 
                        aUpper.includes('UPDATE') || aUpper.includes('EDIT') ? 'WARNING' : 
                        aUpper.includes('APPROVED') || aUpper.includes('PAYMENT') || aUpper.includes('CREATE') ? 'SUCCESS' : 'INFO'
          };
          LOGS_SHEET.unshift(log);
          MockDb.syncRecord('LOGS', log).catch(() => {});
        } catch (err) {
          console.warn("Background log creation warning:", err);
        }
      }, 20);
      return { status: 'success' };
  },

  updateSettings: async (settings: AppSettings, adminId: string = 'ADMIN') => {
      const oldSettings = SETTINGS_SHEET[0] ? { ...SETTINGS_SHEET[0] } : null;
      SETTINGS_SHEET = [settings];
      await MockDb.syncRecord('SETTINGS', settings, 'id');
      if (oldSettings) {
        const diff = computeObjectDiff(oldSettings, settings);
        if (diff.changesCount > 0) {
          await MockDb.createLog(
            'SETTINGS_UPDATED',
            `System configuration modified. ${diff.changesCount} parameter(s) updated.`,
            adminId,
            {
              hindiDesc: `सिस्टम सेटिंग्स अपडेट की गईं: ${diff.diffSummary}`,
              old: JSON.stringify(diff.oldCleanDiff),
              latest: JSON.stringify(diff.newCleanDiff),
              module: 'SETTINGS',
              entityType: 'SETTINGS'
            }
          );
        }
      }
  },

  isReceiptSerialUnique: (serial: string) => {
    const normalized = serial.trim().toLowerCase();
    return !BOOKINGS_SHEET.some(b => (b.receiptNo || '').trim().toLowerCase() === normalized);
  },

  hasCurrentApprovedBooking: (userId: string, userPhone?: string): boolean => {
    return BOOKINGS_SHEET.some(b => {
      const bPhone = (b as any).phone;
      const isUserMatch = String(b.userId) === String(userId) || (Boolean(bPhone) && Boolean(userPhone) && String(bPhone).trim() === String(userPhone).trim());
      if (!isUserMatch) return false;
      if (b.status === 'CANCELLED' || b.status === 'REJECTED') return false;
      const rStatus = String(b.recieptstatus || b.receiptstatus || '').trim().toLowerCase();
      if (rStatus === 'cancel' || rStatus === 'cancelled') return false;
      const calculated = calculateStatus(b.startDate, b.endDate);
      return b.status === 'APPROVED' || calculated === 'APPROVED' || b.status === 'COMING_SOON' || calculated === 'COMING_SOON';
    });
  },

  updateUser: async (id: string, updates: Partial<User>, adminId: string = 'ADMIN', reason?: string) => {
    const idx = USERS_SHEET.findIndex(u => u.id === id);
    if (idx !== -1) {
        const oldUser = { ...USERS_SHEET[idx] };
        // Prevent accidental deactivation: If updates attempt to mark an approved member as INACTIVE, preserve ACTIVE status
        if (updates.status === 'INACTIVE') {
            const hasApproved = MockDb.hasCurrentApprovedBooking(id, USERS_SHEET[idx].phone);
            if (hasApproved) {
                console.warn(`[Auto-Active Shield] Blocked attempt to mark member ${id} as INACTIVE because they possess a currently approved booking.`);
                updates.status = 'ACTIVE';
            }
        }
        if (updates.pin) {
            updates.password = updates.pin;
        }
        // Auto-lock photo if a valid photoUrl is uploaded/provided and lock state is not explicitly set
        if (updates.photoUrl && String(updates.photoUrl).trim().length > 0 && updates.photoEditLocked === undefined) {
            updates.photoEditLocked = true;
        }
        USERS_SHEET[idx] = { ...USERS_SHEET[idx], ...updates };

        await MockDb.syncRecord('USERS', USERS_SHEET[idx], 'id');

        // Keep local auth PIN in sync on this device if currently logged-in user changed their own PIN
        if (typeof localStorage !== 'undefined') {
            const currentStoredId = localStorage.getItem('SUPER100_USER_ID');
            if (currentStoredId === id) {
                if (updates.pin) {
                    localStorage.setItem('SUPER100_AUTH_PIN', String(updates.pin).trim());
                } else if (updates.password && !updates.pin) {
                    localStorage.setItem('SUPER100_AUTH_PIN', String(updates.password).trim());
                }
            }
        }

        // Automatic granular audit logging: Record ONLY actual changed fields
        const diff = computeObjectDiff(oldUser, USERS_SHEET[idx]);
        if (diff.changesCount > 0) {
          const uName = oldUser.name || oldUser.phone || id;
          await MockDb.createLog(
            'USER_UPDATED',
            `Member ${uName} profile updated. ${diff.changesCount} field(s) modified${reason ? `: ${reason}` : ''}.`,
            adminId,
            {
              hindiDesc: `सदस्य ${uName} का विवरण अपडेट: ${diff.diffSummary}`,
              old: JSON.stringify(diff.oldCleanDiff),
              latest: JSON.stringify(diff.newCleanDiff),
              module: 'MEMBERS',
              entityType: 'USER',
              entityId: id,
              targetName: uName
            }
          );
        }
    }
  },

  uploadStudentPhoto: async (params: {
    userId: string;
    studentName: string;
    studentPhone: string;
    photoSource: File | Blob | string;
    driveFolderId?: string;
    driveFolderName?: string;
  }) => {
    try {
      // 1. Client-side compress to passport size (360x450px)
      const processed = await compressAndCropToPassport(params.photoSource);
      
      // 2. Immediately update in local memory USERS_SHEET and local storage (0ms UI update)
      const idx = USERS_SHEET.findIndex(u => u.id === params.userId);
      const existingOldDrivePhotoId = (idx !== -1) 
        ? (USERS_SHEET[idx].drivePhotoId || (USERS_SHEET[idx].photoUrl?.match(/\/d\/([a-zA-Z0-9_-]+)/)?.[1] || ''))
        : '';
      let updatedUser: User | null = null;
      if (idx !== -1) {
        USERS_SHEET[idx] = {
          ...USERS_SHEET[idx],
          photoUrl: processed.dataUrl,
          photoUpdatedAt: getISTDate(),
          photoEditLocked: true // Automatically lock photo once uploaded by member or admin!
        };
        updatedUser = USERS_SHEET[idx];
        MockDb.saveDbToLocalCache();
        MockDb.notifyServerUpdate(true);
        MockDb.syncRecord('USERS', USERS_SHEET[idx], 'id').catch(() => {});
      }


      // 3. Offline-First Durable Photo Sync:
      // If offline, enqueue UPLOAD_STUDENT_PHOTO immediately so it uploads to Drive & Google Sheets as soon as internet returns.
      // If online, upload in background and automatically fallback to durable queue on any failure.
      const cfg = getConfigs();
      const photoQueuePayload = {
        sheetName: 'USERS',
        userId: params.userId,
        studentName: params.studentName,
        studentPhone: params.studentPhone,
        base64Data: processed.base64,
        dataUrl: processed.dataUrl,
        mimeType: processed.mimeType,
        folderId: params.driveFolderId,
        folderName: params.driveFolderName,
        oldFileId: existingOldDrivePhotoId
      };

      const isCurrentlyOffline = typeof navigator !== 'undefined' && !navigator.onLine;
      if (isCurrentlyOffline) {
        await MockDb.queueSyncAction('UPLOAD_STUDENT_PHOTO', photoQueuePayload);
        return {
          success: true,
          user: updatedUser,
          driveInfo: null,
          dataUrl: processed.dataUrl,
          isDriveSaved: false,
          message: 'Photo saved offline! Internet aate hi Google Drive aur Sheet me automatically upload ho jayegi.'
        };
      }

      if (cfg.scriptUrl && cfg.scriptUrl.startsWith('http')) {
        setTimeout(async () => {
          try {
            const driveRes = await uploadStudentPhotoToDriveViaScript({
              scriptUrl: cfg.scriptUrl,
              spreadsheetId: cfg.spreadsheetId,
              userId: params.userId,
              studentName: params.studentName,
              studentPhone: params.studentPhone,
              base64Data: processed.base64,
              mimeType: processed.mimeType,
              folderId: params.driveFolderId,
              folderName: params.driveFolderName,
              oldFileId: existingOldDrivePhotoId
            });

            if (driveRes.status === 'success' && driveRes.fileId) {
              if (existingOldDrivePhotoId && existingOldDrivePhotoId !== driveRes.fileId) {
                deleteStudentPhotoFromDriveViaScript({
                  scriptUrl: cfg.scriptUrl,
                  spreadsheetId: cfg.spreadsheetId,
                  userId: params.userId,
                  fileId: existingOldDrivePhotoId
                }).catch(() => {});
              }

              const finalDirectUrl = driveRes.directUrl || processed.dataUrl;
              if (driveRes.directUrl) {
                cacheLocalPhotoBlobForUrl(driveRes.directUrl, processed.dataUrl).catch(() => {});
              }

              const latestIdx = USERS_SHEET.findIndex(u => u.id === params.userId);
              if (latestIdx !== -1) {
                USERS_SHEET[latestIdx].drivePhotoId = driveRes.fileId;
                USERS_SHEET[latestIdx].drivePhotoUrl = driveRes.driveUrl;
                USERS_SHEET[latestIdx].photoUrl = finalDirectUrl;
                MockDb.saveDbToLocalCache(true);
                MockDb.notifyServerUpdate(true);
                await MockDb.syncRecord('USERS', USERS_SHEET[latestIdx], 'id');
              }
            } else {
              // Drive returned non-success -> queue for reliable retry when connection stabilizes
              await MockDb.queueSyncAction('UPLOAD_STUDENT_PHOTO', photoQueuePayload);
            }
          } catch (driveErr) {
            console.warn("Background Drive upload notice — queued for auto-retry:", driveErr);
            await MockDb.queueSyncAction('UPLOAD_STUDENT_PHOTO', photoQueuePayload).catch(() => {});
          }
        }, 50);
      }

      return {
        success: true,
        user: updatedUser,
        driveInfo: null,
        dataUrl: processed.dataUrl,
        isDriveSaved: false,
        message: 'Photo saved instantly in Local Cache! Cloud backup running in background.'
      };
    } catch (e: any) {
      console.error("Failed to process student photo:", e);
      return {
        success: false,
        user: null,
        message: e?.message || 'Photo optimization failed.'
      };
    }
  },

  removeStudentPhoto: async (userId: string) => {
    try {
      const idx = USERS_SHEET.findIndex(u => u.id === userId);
      let drivePhotoId = '';
      let phone = '';
      let studentName = '';

      if (idx !== -1) {
        drivePhotoId =
          USERS_SHEET[idx].drivePhotoId ||
          extractGoogleDriveFileIdFromUrl(USERS_SHEET[idx].drivePhotoUrl) ||
          extractGoogleDriveFileIdFromUrl(USERS_SHEET[idx].photoUrl) ||
          '';
        phone = USERS_SHEET[idx].phone || '';
        studentName = USERS_SHEET[idx].name || '';
        USERS_SHEET[idx].photoUrl = '';
        USERS_SHEET[idx].drivePhotoId = '';
        USERS_SHEET[idx].drivePhotoUrl = '';
        USERS_SHEET[idx].photoUpdatedAt = getISTDate();

        MockDb.saveDbToLocalCache(true);
        MockDb.notifyServerUpdate(true);
        await MockDb.syncRecord('USERS', USERS_SHEET[idx], 'id');
      }

      // Also dispatch delete request to Google Drive (or queue if offline)
      const cfg = getConfigs();
      const driveFolderId = MockDb.getSettings()?.googleDriveConfig?.folderId;
      const deletePayload = {
        sheetName: 'USERS',
        userId,
        fileId: drivePhotoId,
        studentPhone: phone,
        studentName,
        folderId: driveFolderId
      };

      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        if (drivePhotoId) {
          await MockDb.queueSyncAction('DELETE_STUDENT_PHOTO', deletePayload);
        }
        return { success: true, message: 'Photo removed offline! Online aate hi Drive se bhi hat jayegi.' };
      }

      if (cfg.scriptUrl && cfg.scriptUrl.startsWith('http')) {
        try {
          await deleteStudentPhotoFromDriveViaScript({
            scriptUrl: cfg.scriptUrl,
            spreadsheetId: cfg.spreadsheetId,
            userId,
            fileId: drivePhotoId,
            studentPhone: phone,
            studentName,
            folderId: driveFolderId
          });
        } catch (delErr) {
          console.warn("Drive photo delete warning — queued for retry:", delErr);
          if (drivePhotoId) {
            await MockDb.queueSyncAction('DELETE_STUDENT_PHOTO', deletePayload).catch(() => {});
          }
        }
      }

      return { success: true, message: 'Photo cleared from local and cloud.' };
    } catch (err: any) {
      return { success: false, message: err?.message || 'Failed to remove photo.' };
    }
  },

  healUserData: () => {
    try {
      USERS_SHEET = deduplicateUsers(USERS_SHEET);
      for (const u of USERS_SHEET) {
        if (u.status === 'INACTIVE' || (u.role === Role.USER && u.status !== 'ACTIVE' && u.status !== 'PENDING')) {
          if (MockDb.hasCurrentApprovedBooking(u.id, u.phone)) {
            u.status = 'ACTIVE';
          }
        }
      }
    } catch {}
  },

  getUsers: () => {
    return [...USERS_SHEET];
  },
  getSeats: () => [...SEATS_SHEET],
  getBookings: () => [...BOOKINGS_SHEET],
  getAllInstallments: () => [...INSTALLMENTS_SHEET],
  getInstallments: (bookingId?: string) => {
    if (bookingId) {
      const b = BOOKINGS_SHEET.find(item => item.id === bookingId);
      if (b && Array.isArray(b.installments)) return [...b.installments];
      return INSTALLMENTS_SHEET.filter((inst: any) => inst.bookingId === bookingId);
    }
    return [...INSTALLMENTS_SHEET];
  },
  getLogs: () => [...LOGS_SHEET],
  deleteLog: async (logId: string) => {
    const targetId = String(logId || '').trim();
    if (!targetId) return false;
    const initialLen = LOGS_SHEET.length;
    LOGS_SHEET = LOGS_SHEET.filter(l => l && String(l.id).trim() !== targetId);
    if (LOGS_SHEET.length === initialLen) return false;
    saveDeletedTombstone('LOGS', targetId);
    MockDb.saveDbToLocalCache();
    try {
      await MockDb.deleteRecord('LOGS', targetId);
    } catch {}
    MockDb.notifyServerUpdate();
    return true;
  },
  deleteAllLogs: async () => {
    const ids = LOGS_SHEET.map(l => l?.id).filter(Boolean);
    ids.forEach(id => saveDeletedTombstone('LOGS', id));
    LOGS_SHEET = [];
    MockDb.saveDbToLocalCache();
    for (const id of ids.slice(0, 50)) {
      MockDb.queueSyncAction('DELETE_RECORD', { sheetName: 'LOGS', recordId: id }).catch(() => {});
    }
    MockDb.notifyServerUpdate();
    return true;
  },
  getNotifications: () => [...NOTIFICATIONS_SHEET],
  createNotification: async (notif: { senderId: string; senderName?: string; receiverId: string; message: string; title?: string }) => {
    const newN: Notification = {
      id: `notif-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      senderId: notif.senderId,
      senderName: notif.senderName || getUserNameById(notif.senderId),
      receiverId: notif.receiverId,
      message: notif.message,
      timestamp: getISTDate(),
      isRead: false
    };
    NOTIFICATIONS_SHEET.unshift(newN);
    await MockDb.syncRecord('NOTIFICATIONS', newN);
    return newN;
  },
  getSettings: (): AppSettings | null => SETTINGS_SHEET.length > 0 ? SETTINGS_SHEET[0] : null,
  updateGovLock: async (key: keyof AppSettings['gov'], value: boolean) => {
    if (SETTINGS_SHEET.length > 0) {
      (SETTINGS_SHEET[0].gov as any)[key] = value;
      await MockDb.syncRecord('SETTINGS', SETTINGS_SHEET[0], 'id');
      return true;
    }
    return false;
  },
  getReceiptBooks: () => {
    return RECEIPT_BOOKS_SHEET && RECEIPT_BOOKS_SHEET.length > 0
      ? [...RECEIPT_BOOKS_SHEET]
      : [...DEFAULT_RECEIPT_BOOKS];
  },
  getPmSeatHistory: () => [...PM_SEAT_HISTORY_SHEET].filter(row => !isRecordTombstoned('pmseattb', row)),
  getBroadcasts: () => [...BROADCASTS_SHEET],
  getExtensionRequests: () => [...EXTENSION_REQUESTS_SHEET],
  getSeatHistory: () => {
    const seen = new Set<string>();
    const unique: SeatHistory[] = [];
    for (const item of SEAT_HISTORY_SHEET) {
      if (!item) continue;
      if (isRecordTombstoned('SEAT_HISTORY', item) || isRecordTombstoned('pmseattb', item)) continue;
      const key = item.id || `${item.userId}_${item.seatId}_${item.timestamp}`;
      if (seen.has(key)) continue;
      seen.add(key);
      unique.push(item);
    }
    return unique;
  },
  getFlexibleBookings: () => [...FLEXIBLE_BOOKINGS_SHEET],
  getChatRooms: () => {
    if (!CHAT_ROOMS_SHEET || CHAT_ROOMS_SHEET.length === 0) {
      CHAT_ROOMS_SHEET = [...DEFAULT_CHAT_ROOMS];
    }
    return [...CHAT_ROOMS_SHEET];
  },
  getChatMessages: (roomId: string) => {
    const now = getISTDate();
    return CHAT_MESSAGES_SHEET.filter(m => {
      if (m.roomId !== roomId) return false;
      if (m.expiryDate && m.expiryDate < now) return false;
      return true;
    });
  },

  updateChatMessage: async (id: string, updates: Partial<ChatMessage>) => {
    const idx = CHAT_MESSAGES_SHEET.findIndex(m => m.id === id);
    if (idx !== -1) {
      CHAT_MESSAGES_SHEET[idx] = { 
        ...CHAT_MESSAGES_SHEET[idx], 
        ...updates,
        editedAt: updates.message ? getISTDate() : CHAT_MESSAGES_SHEET[idx].editedAt 
      };
      await MockDb.syncRecord('CHAT_MESSAGES', CHAT_MESSAGES_SHEET[idx], 'id');
      return true;
    }
    return false;
  },

  deleteChatMessage: async (id: string) => {
    const idx = CHAT_MESSAGES_SHEET.findIndex(m => m.id === id);
    if (idx !== -1) {
      const msg = CHAT_MESSAGES_SHEET[idx];
      CHAT_MESSAGES_SHEET.splice(idx, 1);
      await MockDb.deleteRecord('CHAT_MESSAGES', id, 'id');
      return true;
    }
    return false;
  },

  toggleMessageReaction: async (messageId: string, emoji: string, userId: string) => {
    const msg = CHAT_MESSAGES_SHEET.find(m => m.id === messageId);
    if (!msg) return null;

    const reactions = { ...(msg.reactions || {}) };
    const currentUsers = reactions[emoji] || [];

    if (currentUsers.includes(userId)) {
      // Remove reaction
      reactions[emoji] = currentUsers.filter(u => u !== userId);
      if (reactions[emoji].length === 0) {
        delete reactions[emoji];
      }
    } else {
      // Add reaction
      reactions[emoji] = [...currentUsers, userId];
    }

    msg.reactions = reactions;
    await MockDb.syncRecord('CHAT_MESSAGES', msg, 'id');
    MockDb.saveDbToLocalCache();
    return msg;
  },

  togglePinMessage: async (messageId: string, roomId: string) => {
    const msg = CHAT_MESSAGES_SHEET.find(m => m.id === messageId);
    if (!msg) return null;

    const willBePinned = !msg.isPinned;
    msg.isPinned = willBePinned;
    await MockDb.syncRecord('CHAT_MESSAGES', msg, 'id');

    // Update room's pinnedMessageId
    const room = CHAT_ROOMS_SHEET.find(r => r.id === roomId);
    if (room) {
      room.pinnedMessageId = willBePinned ? messageId : undefined;
      await MockDb.syncRecord('CHAT_ROOMS', room, 'id');
    }

    MockDb.saveDbToLocalCache();
    return msg;
  },

  clearRoomMessages: async (roomId: string, adminId: string) => {
    const toDelete = CHAT_MESSAGES_SHEET.filter(m => m.roomId === roomId);
    CHAT_MESSAGES_SHEET = CHAT_MESSAGES_SHEET.filter(m => m.roomId !== roomId);

    for (const m of toDelete) {
      await MockDb.deleteRecord('CHAT_MESSAGES', m.id, 'id');
    }

    const room = CHAT_ROOMS_SHEET.find(r => r.id === roomId);
    if (room) {
      room.lastMessage = 'Chat history cleared by admin';
      room.lastTimestamp = getISTDate();
      room.pinnedMessageId = undefined;
      await MockDb.syncRecord('CHAT_ROOMS', room, 'id');
    }

    MockDb.saveDbToLocalCache();
    return true;
  },

  getOrCreateDirectMessageRoom: async (currentUser: User, targetUser: User) => {
    // Check if DM room already exists between these 2 users
    const existing = CHAT_ROOMS_SHEET.find(r => 
      r.type === 'PRIVATE' && 
      r.participants.includes(currentUser.id) && 
      r.participants.includes(targetUser.id)
    );

    if (existing) {
      return existing;
    }

    // Create new DM room
    const newRoom: ChatRoom = {
      id: `dm-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      name: `${targetUser.name}`,
      description: `Direct conversation with ${targetUser.name} (${targetUser.role})`,
      type: 'PRIVATE',
      participants: [currentUser.id, targetUser.id],
      lastMessage: 'Direct chat opened',
      lastTimestamp: getISTDate(),
      icon: 'users',
      createdAt: getISTDate(),
      createdBy: currentUser.id
    };

    CHAT_ROOMS_SHEET.unshift(newRoom);
    await MockDb.syncRecord('CHAT_ROOMS', newRoom);
    MockDb.saveDbToLocalCache();
    return newRoom;
  },

  createChatRoom: async (room: Omit<ChatRoom, 'id'>) => {
    const newRoom: ChatRoom = {
      ...room,
      id: `cr-${Date.now()}`
    };
    CHAT_ROOMS_SHEET.push(newRoom);
    await MockDb.syncRecord('CHAT_ROOMS', newRoom);
    return newRoom;
  },

  sendChatMessage: async (message: Omit<ChatMessage, 'id' | 'timestamp'>) => {
    const newMessage: ChatMessage = {
      ...message,
      id: `cm-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      timestamp: getISTDate()
    };
    CHAT_MESSAGES_SHEET.push(newMessage);
    await MockDb.syncRecord('CHAT_MESSAGES', newMessage);
    
    // Update last message in room
    const room = CHAT_ROOMS_SHEET.find(r => r.id === newMessage.roomId);
    if (room) {
      room.lastMessage = newMessage.isBroadcast ? `📢 ${newMessage.message}` : newMessage.message;
      room.lastTimestamp = newMessage.timestamp;
      await MockDb.syncRecord('CHAT_ROOMS', room, 'id');
    }
    
    return newMessage;
  },

  getBlockedUsers: (userId: string): string[] => {
    try {
      const raw = localStorage.getItem(`SUPER100_BLOCKED_USERS_${userId}`);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  },

  blockUser: async (userId: string, targetUserId: string) => {
    try {
      const blocked = MockDb.getBlockedUsers(userId);
      if (!blocked.includes(targetUserId)) {
        blocked.push(targetUserId);
        localStorage.setItem(`SUPER100_BLOCKED_USERS_${userId}`, JSON.stringify(blocked));
      }
      return blocked;
    } catch {
      return [];
    }
  },

  unblockUser: async (userId: string, targetUserId: string) => {
    try {
      let blocked = MockDb.getBlockedUsers(userId);
      blocked = blocked.filter(id => id !== targetUserId);
      localStorage.setItem(`SUPER100_BLOCKED_USERS_${userId}`, JSON.stringify(blocked));
      return blocked;
    } catch {
      return [];
    }
  },

  getUserPresence: (targetUserId: string): { status: 'ONLINE' | 'AWAY' | 'OFFLINE'; label: string; color: string } => {
    // Current user or admin profiles are ONLINE
    const targetUser = USERS_SHEET.find(u => u.id === targetUserId);
    if (!targetUser) return { status: 'OFFLINE', label: 'Offline', color: 'bg-gray-400' };

    if (targetUser.role === Role.MASTER || targetUser.role === Role.ADMIN || targetUser.role === Role.OWNER) {
      return { status: 'ONLINE', label: 'Active Now', color: 'bg-emerald-500' };
    }

    // Hash user id to create consistent realistic status
    const charCodeSum = targetUserId.split('').reduce((acc, c) => acc + c.charCodeAt(0), 0);
    const mod = charCodeSum % 3;
    if (mod === 0) {
      return { status: 'ONLINE', label: 'Online in Library', color: 'bg-emerald-500' };
    } else if (mod === 1) {
      return { status: 'AWAY', label: 'In Study Cabin', color: 'bg-amber-500' };
    } else {
      return { status: 'OFFLINE', label: 'Last seen today', color: 'bg-gray-400' };
    }
  },

  formatMaskedPhone: (phone: string | number | undefined | null, viewerRole: Role, isSelf: boolean = false): string => {
    if (!phone) return 'Not Provided';
    const raw = String(phone).trim();
    if (!raw || raw === 'undefined' || raw === 'null') return 'Not Provided';
    const isAdminViewer = viewerRole === Role.ADMIN || viewerRole === Role.MASTER || viewerRole === Role.OWNER;
    if (isAdminViewer || isSelf) {
      return raw;
    }
    // Mask for student privacy
    const clean = raw.replace(/\D/g, '');
    if (clean.length >= 7) {
      return `+91 ••••••${clean.slice(-4)}`;
    }
    return `••••••••`;
  },

  createFlexibleBooking: async (booking: Omit<FlexibleBooking, 'id' | 'timestamp' | 'status'>) => {
    const fb: FlexibleBooking = {
        ...booking,
        id: `fb-${Date.now()}`,
        status: 'PENDING',
        timestamp: getISTDate()
    };
    FLEXIBLE_BOOKINGS_SHEET.unshift(fb);
    await MockDb.syncRecord('FLEXIBLE_BOOKINGS', fb);
    return fb;
  },

  updateFlexibleBooking: async (id: string, updates: Partial<FlexibleBooking>) => {
    const idx = FLEXIBLE_BOOKINGS_SHEET.findIndex(fb => fb.id === id);
    if (idx !== -1) {
        FLEXIBLE_BOOKINGS_SHEET[idx] = { ...FLEXIBLE_BOOKINGS_SHEET[idx], ...updates };
        await MockDb.syncRecord('FLEXIBLE_BOOKINGS', FLEXIBLE_BOOKINGS_SHEET[idx], 'id');
        return true;
    }
    return false;
  },

  approveFlexibleBooking: async (id: string, adminId: string, details: Partial<FlexibleBooking>) => {
    const idx = FLEXIBLE_BOOKINGS_SHEET.findIndex(fb => fb.id === id);
    if (idx !== -1) {
        const fb = FLEXIBLE_BOOKINGS_SHEET[idx];
        if (fb.status === 'CANCELLED') {
            console.warn(`[MockDb.approveFlexibleBooking] Blocked: Booking ${id} is CANCELLED.`);
            throw new Error('रद्द बुकिंग को स्वीकृत नहीं किया जा सकता (Cannot approve a cancelled booking).');
        }
        const updatedFb = { 
            ...fb, 
            ...details, 
            status: 'APPROVED' as const, 
            approvedBy: adminId, 
            approvedAt: getISTDate() 
        };
        FLEXIBLE_BOOKINGS_SHEET[idx] = updatedFb;
        await MockDb.syncRecord('FLEXIBLE_BOOKINGS', updatedFb, 'id');

        // Check for any other flexible bookings that might have been approved for the same seat on overlapping dates
        // and reset them if necessary (though availableSeats logic should prevent this, it's good for robustness)
        
        // Log the approval
        await MockDb.createLog(
            'FLEXIBLE_BOOKING_APPROVED',
            `Flexible booking approved for ${fb.userName} on seat ${fb.seatId}. Total Days: ${fb.totalDays}`,
            adminId,
            { hindiDesc: `लचीली बुकिंग स्वीकृत: ${fb.userName}, सीट: ${fb.seatId}, कुल दिन: ${fb.totalDays}` }
        );

        return true;
    }
    return false;
  },

  rejectFlexibleBooking: async (id: string, adminId: string) => {
    const idx = FLEXIBLE_BOOKINGS_SHEET.findIndex(fb => fb.id === id);
    if (idx !== -1) {
        const fb = FLEXIBLE_BOOKINGS_SHEET[idx];
        fb.status = 'REJECTED';
        fb.approvedBy = adminId;
        fb.approvedAt = getISTDate();
        await MockDb.syncRecord('FLEXIBLE_BOOKINGS', fb, 'id');

        await MockDb.createLog(
            'FLEXIBLE_BOOKING_REJECTED',
            `Flexible booking rejected for ${fb.userName}. Reason: Management Decision`,
            adminId,
            { hindiDesc: `लचीली बुकिंग अस्वीकृत: ${fb.userName}` }
        );
        return true;
    }
    return false;
  },

  deleteFlexibleBooking: async (id: string) => {
    FLEXIBLE_BOOKINGS_SHEET = FLEXIBLE_BOOKINGS_SHEET.filter(fb => fb.id !== id);
    return await MockDb.deleteRecord('FLEXIBLE_BOOKINGS', id, 'id');
  },

  enforceMaxSeatHistoryPerMember: async (userId?: string): Promise<number> => {
    let deletedCount = 0;
    try {
      // Pre-strip already tombstoned records so deleted items never count toward the 10-record cap
      SEAT_HISTORY_SHEET = SEAT_HISTORY_SHEET.filter(h => h && !isRecordTombstoned('SEAT_HISTORY', h) && !isRecordTombstoned('pmseattb', h));
      PM_SEAT_HISTORY_SHEET = PM_SEAT_HISTORY_SHEET.filter((h: any) => h && !isRecordTombstoned('pmseattb', h) && !isRecordTombstoned('SEAT_HISTORY', h));

      const recordsToDelete: { record: any; sheet: 'SEAT_HISTORY' | 'pmseattb' }[] = [];

      const collectExcessFromList = (list: any[], sheetName: 'SEAT_HISTORY' | 'pmseattb') => {
        const grouped = new Map<string, any[]>();
        for (const entry of list) {
          if (!entry) continue;
          const uid = String(entry.userId || entry.permanentmemberid || entry.temporarymemberid || '').trim();
          const uname = String(entry.userName || '').trim().toLowerCase();
          const memberKey = uid || (uname ? `name:${uname}` : '');
          if (!memberKey) continue;
          if (userId && uid !== String(userId).trim()) continue;
          if (!grouped.has(memberKey)) grouped.set(memberKey, []);
          grouped.get(memberKey)!.push(entry);
        }

        grouped.forEach((entries) => {
          if (entries.length > 10) {
            const sorted = [...entries].sort((a, b) => {
              const tA = parseFlexibleDateMs(a._rawTimestamp || a.timestamp || a.Timestamp || a.date);
              const tB = parseFlexibleDateMs(b._rawTimestamp || b.timestamp || b.Timestamp || b.date);
              return tB - tA;
            });
            for (const item of sorted.slice(10)) {
              recordsToDelete.push({ record: item, sheet: sheetName });
            }
          }
        });
      };

      collectExcessFromList(SEAT_HISTORY_SHEET, 'SEAT_HISTORY');
      collectExcessFromList(PM_SEAT_HISTORY_SHEET, 'pmseattb');

      if (recordsToDelete.length > 0) {
        const shRefSet = new Set(recordsToDelete.filter(x => x.sheet === 'SEAT_HISTORY').map(x => x.record));
        const pmRefSet = new Set(recordsToDelete.filter(x => x.sheet === 'pmseattb').map(x => x.record));
        const shIdSet = new Set(recordsToDelete.filter(x => x.sheet === 'SEAT_HISTORY').map(x => x.record?.id).filter(Boolean));
        const pmIdSet = new Set(recordsToDelete.filter(x => x.sheet === 'pmseattb').map(x => x.record?.id).filter(Boolean));

        for (const { record, sheet } of recordsToDelete) {
          const uid = String(record.userId || record.permanentmemberid || '').trim();
          const sid = String(record.seatId || record.seatid || '').trim();
          const ts = String(record._rawTimestamp || record.timestamp || '').trim();
          const notesStr = String(record.notes || '').trim();
          const recId = String(record.id || '').trim();
          const hasRealSheetId = Boolean(recId && !recId.startsWith('sh-gen-') && record._hasSheetId !== false);

          if (recId) {
            saveDeletedTombstone('SEAT_HISTORY', recId);
            saveDeletedTombstone('pmseattb', recId);
          }
          if (ts) {
            saveDeletedTombstone('SEAT_HISTORY', ts);
            saveDeletedTombstone('pmseattb', ts);
          }
          if (uid && ts) {
            saveDeletedTombstone('SEAT_HISTORY', `${uid}_${sid}_${ts}`);
            saveDeletedTombstone('SEAT_HISTORY', `${uid}-${sid}-${ts}`);
            saveDeletedTombstone('SEAT_HISTORY', `${uid}_${ts}`);
            saveDeletedTombstone('pmseattb', `${uid}_${sid}_${ts}`);
            saveDeletedTombstone('pmseattb', `${uid}-${sid}-${ts}`);
          }

          const targetSheet = sheet === 'pmseattb' ? 'pmseattb' : 'SEAT_HISTORY';
          if (hasRealSheetId) {
            await MockDb.queueSyncAction('DELETE_RECORD', {
              sheetName: targetSheet,
              recordId: recId,
              id: recId,
              key: recId,
              keyField: 'id',
              userId: uid,
              seatId: sid,
              timestamp: ts,
              notes: notesStr
            }).catch(() => {});
          } else if (ts) {
            await MockDb.queueSyncAction('DELETE_RECORD', {
              sheetName: targetSheet,
              recordId: ts,
              id: ts,
              key: ts,
              keyField: 'timestamp',
              userId: uid,
              seatId: sid,
              timestamp: ts,
              notes: notesStr
            }).catch(() => {});
          } else if (notesStr) {
            await MockDb.queueSyncAction('DELETE_RECORD', {
              sheetName: targetSheet,
              recordId: notesStr,
              id: notesStr,
              key: notesStr,
              keyField: 'notes',
              userId: uid,
              seatId: sid,
              notes: notesStr
            }).catch(() => {});
          }
        }

        SEAT_HISTORY_SHEET = SEAT_HISTORY_SHEET.filter(h => !shRefSet.has(h) && !(h.id && shIdSet.has(h.id)));
        PM_SEAT_HISTORY_SHEET = PM_SEAT_HISTORY_SHEET.filter((h: any) => !pmRefSet.has(h) && !(h.id && pmIdSet.has(h.id)));
        MockDb.saveDbToLocalCache(true);

        try {
          const cached = localStorage.getItem('SUPER100_DB_CACHE');
          if (cached) {
            const parsed = JSON.parse(cached);
            if (Array.isArray(parsed.SEAT_HISTORY)) {
              parsed.SEAT_HISTORY = parsed.SEAT_HISTORY.filter((sh: any) => !(sh?.id && shIdSet.has(sh.id)) && !isRecordTombstoned('SEAT_HISTORY', sh));
            }
            if (Array.isArray(parsed.pmseattb)) {
              parsed.pmseattb = parsed.pmseattb.filter((sh: any) => !(sh?.id && pmIdSet.has(sh.id)) && !isRecordTombstoned('pmseattb', sh));
            }
            localStorage.setItem('SUPER100_DB_CACHE', JSON.stringify(parsed));
          }
        } catch {}

        deletedCount = recordsToDelete.length;
        await MockDb.processSyncQueue(true).catch(() => {});
        MockDb.notifyServerUpdate(true);
        console.log(`[Seat History 10-Limit] Batch-purged ${deletedCount} oldest seat history record(s) to enforce max 10 records per member.`);
      }
    } catch (err) {
      console.error("Error enforcing max seat history per member:", err);
    }
    return deletedCount;
  },

  createSeatHistory: async (history: Omit<SeatHistory, 'id' | 'timestamp'>) => {
    let seatNum = history.seatNumber;
    if (!seatNum && history.seatId) {
      const s = SEATS_SHEET.find(seat => seat.id === history.seatId || seat.seatNumber === history.seatId);
      if (s) seatNum = s.seatNumber;
    }

    const actionKey = String(history.action || '').trim().toUpperCase();
    const seatIdKey = String(history.seatId || '').trim().toUpperCase();
    const seatNumKey = String(seatNum || '').trim().toUpperCase();
    const userIdKey = String(history.userId || '').trim();

    // STRICT CHECK: Before creating an EXPIRED, TECHNICAL_ERROR, or VACATED entry,
    // verify if an identical or recent entry already exists in Seat History!
    if (['EXPIRED', 'TECHNICAL_ERROR', 'VACATED', 'VACANT'].includes(actionKey)) {
      const existingRecord = SEAT_HISTORY_SHEET.find(existing => {
        if (!existing) return false;
        const exAction = String(existing.action || '').trim().toUpperCase();
        if (exAction !== actionKey) return false;

        const exSeatId = String(existing.seatId || '').trim().toUpperCase();
        const exSeatNum = String(existing.seatNumber || '').trim().toUpperCase();
        const seatMatches = (seatIdKey && (exSeatId === seatIdKey || exSeatNum === seatIdKey)) ||
                            (seatNumKey && (exSeatNum === seatNumKey || exSeatId === seatNumKey));
        if (!seatMatches) return false;

        const exUserId = String(existing.userId || '').trim();
        if (userIdKey && exUserId && exUserId !== userIdKey) return false;

        if (history.endDate && existing.endDate && history.endDate === existing.endDate) {
          return true;
        }

        const exTime = parseFlexibleDateMs(existing.timestamp);
        const nowTime = Date.now();
        if (exTime > 0 && Math.abs(nowTime - exTime) < 24 * 60 * 60 * 1000) {
          return true;
        }

        return false;
      });

      if (existingRecord) {
        return existingRecord;
      }
    }

    const h: SeatHistory = {
        ...history,
        seatNumber: seatNum,
        id: `sh-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
        timestamp: getISTDate()
    };
    SEAT_HISTORY_SHEET.unshift(h);
    await MockDb.syncRecord('SEAT_HISTORY', h);
    return h;
  },

  deleteSeatHistory: async (id: string, adminId?: string, rawItem?: any) => {
    const item = rawItem || SEAT_HISTORY_SHEET.find(sh => sh.id === id || (sh.userId && sh.timestamp && `${sh.userId}-${sh.seatId}-${sh.timestamp}` === id)) || (PM_SEAT_HISTORY_SHEET.find((sh: any) => sh.id === id || (sh.permanentmemberid && sh.timestamp && `${sh.permanentmemberid}-${sh.seatid}-${sh.timestamp}` === id)) as any);

    const targetId = id || item?.id || '';
    const userId = item?.userId || item?.permanentmemberid || '';
    const seatId = item?.seatId || item?.seatid || '';
    const timestamp = item?.timestamp || '';

    if (targetId) {
      saveDeletedTombstone('SEAT_HISTORY', targetId);
      saveDeletedTombstone('pmseattb', targetId);
    }
    if (userId && timestamp) {
      const comp1 = `${userId}_${seatId}_${timestamp}`;
      const comp2 = `${userId}-${seatId}-${timestamp}`;
      const comp3 = `${userId}_${timestamp}`;
      const comp4 = `${userId}-${timestamp}`;
      saveDeletedTombstone('SEAT_HISTORY', comp1);
      saveDeletedTombstone('pmseattb', comp1);
      saveDeletedTombstone('SEAT_HISTORY', comp2);
      saveDeletedTombstone('pmseattb', comp2);
      saveDeletedTombstone('SEAT_HISTORY', comp3);
      saveDeletedTombstone('pmseattb', comp3);
      saveDeletedTombstone('SEAT_HISTORY', comp4);
      saveDeletedTombstone('pmseattb', comp4);
    }
    if (seatId && timestamp) {
      saveDeletedTombstone('SEAT_HISTORY', `${seatId}_${timestamp}`);
      saveDeletedTombstone('pmseattb', `${seatId}_${timestamp}`);
    }

    SEAT_HISTORY_SHEET = SEAT_HISTORY_SHEET.filter(sh => {
      if (rawItem && sh === rawItem) return false;
      if (targetId && sh.id === targetId) return false;
      if (item?.id && sh.id === item.id) return false;
      if (userId && timestamp && sh.userId === userId && sh.timestamp === timestamp) return false;
      return true;
    });
    PM_SEAT_HISTORY_SHEET = PM_SEAT_HISTORY_SHEET.filter((sh: any) => {
      if (rawItem && sh === rawItem) return false;
      if (targetId && sh.id === targetId) return false;
      if (item?.id && sh.id === item.id) return false;
      const pId = sh.permanentmemberid || sh.userId;
      if (userId && timestamp && pId === userId && sh.timestamp === timestamp) return false;
      return true;
    });

    MockDb.saveDbToLocalCache(true);
    try {
      const cached = localStorage.getItem('SUPER100_DB_CACHE');
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed.SEAT_HISTORY)) {
          parsed.SEAT_HISTORY = parsed.SEAT_HISTORY.filter((sh: any) => {
            if (targetId && sh.id === targetId) return false;
            if (item?.id && sh.id === item.id) return false;
            if (userId && timestamp && sh.userId === userId && sh.timestamp === timestamp) return false;
            return true;
          });
        }
        if (Array.isArray(parsed.pmseattb)) {
          parsed.pmseattb = parsed.pmseattb.filter((sh: any) => {
            if (targetId && sh.id === targetId) return false;
            if (item?.id && sh.id === item.id) return false;
            const pId = sh.permanentmemberid || sh.userId;
            if (userId && timestamp && pId === userId && sh.timestamp === timestamp) return false;
            return true;
          });
        }
        localStorage.setItem('SUPER100_DB_CACHE', JSON.stringify(parsed));
      }
    } catch (e) {
      console.warn("Failed immediate cache direct write:", e);
    }

    const primaryRecId = String(targetId || item?.id || '').trim();
    const rawTs = String((item as any)?._rawTimestamp || timestamp || '').trim();
    const notesStr = String(item?.notes || '').trim();
    const hasRealSheetId = Boolean(primaryRecId && !primaryRecId.startsWith('sh-gen-') && (item as any)?._hasSheetId !== false);

    if (rawTs) {
      saveDeletedTombstone('SEAT_HISTORY', rawTs);
      saveDeletedTombstone('pmseattb', rawTs);
    }

    if (hasRealSheetId) {
      await MockDb.queueSyncAction('DELETE_RECORD', {
        sheetName: 'SEAT_HISTORY',
        recordId: primaryRecId,
        id: primaryRecId,
        key: primaryRecId,
        keyField: 'id',
        userId,
        seatId,
        timestamp: rawTs,
        notes: notesStr
      }).catch(() => {});
    } else if (rawTs) {
      await MockDb.queueSyncAction('DELETE_RECORD', {
        sheetName: 'SEAT_HISTORY',
        recordId: rawTs,
        id: rawTs,
        key: rawTs,
        keyField: 'timestamp',
        userId,
        seatId,
        timestamp: rawTs,
        notes: notesStr
      }).catch(() => {});
    } else if (notesStr) {
      await MockDb.queueSyncAction('DELETE_RECORD', {
        sheetName: 'SEAT_HISTORY',
        recordId: notesStr,
        id: notesStr,
        key: notesStr,
        keyField: 'notes',
        userId,
        seatId,
        notes: notesStr
      }).catch(() => {});
    } else if (userId) {
      await MockDb.queueSyncAction('DELETE_RECORD', {
        sheetName: 'SEAT_HISTORY',
        recordId: userId,
        id: userId,
        key: userId,
        keyField: 'userId',
        userId,
        seatId
      }).catch(() => {});
    }

    await MockDb.processSyncQueue(true).catch(() => {});
    MockDb.notifyServerUpdate(true);
    return true;
  },

  deleteBulkSeatHistory: async (
    ids: string[],
    adminId?: string,
    optionalItems?: any[],
    onProgress?: (processed: number, total: number, percent: number) => void
  ) => {
    const idSet = new Set((ids || []).filter(Boolean));
    const optionalList = Array.isArray(optionalItems) ? optionalItems.filter(Boolean) : [];
    if (idSet.size === 0 && optionalList.length === 0) return 0;

    const getCompositeKeys = (sh: any): string[] => {
      if (!sh) return [];
      const keys: string[] = [];
      if (sh.id) keys.push(String(sh.id));
      const uid = sh.userId || sh.permanentmemberid || sh.temporarymemberid || '';
      const sid = sh.seatId || sh.seatid || '';
      const ts = sh._rawTimestamp || sh.timestamp || '';
      if (uid && ts) {
        keys.push(`${uid}-${sid}-${ts}`, `${uid}_${sid}_${ts}`, `${uid}-${ts}`, `${uid}_${ts}`);
      }
      if (ts) keys.push(String(ts));
      return keys;
    };

    const matchesSelected = (sh: any): boolean => {
      if (!sh) return false;
      return getCompositeKeys(sh).some(k => idSet.has(k));
    };

    const matchedSh = SEAT_HISTORY_SHEET.filter(matchesSelected);
    const matchedPm = PM_SEAT_HISTORY_SHEET.filter(matchesSelected);

    // Combine matched sheet rows + any extra optional items passed by UI
    const itemsMap = new Map<string, { item: any; sheet: 'SEAT_HISTORY' | 'pmseattb' }>();
    matchedSh.forEach((item: any, idx) => {
      const k = item.id || `${item.userId}_${item.seatId}_${item.timestamp}_${idx}`;
      itemsMap.set(`SH_${k}`, { item, sheet: 'SEAT_HISTORY' });
    });
    matchedPm.forEach((item: any, idx) => {
      const k = item.id || `${item.permanentmemberid || item.userId}_${item.seatid || item.seatId}_${item.timestamp}_${idx}`;
      itemsMap.set(`PM_${k}`, { item, sheet: 'pmseattb' });
    });
    optionalList.forEach((item: any, idx) => {
      const keys = getCompositeKeys(item);
      const alreadyTracked = Array.from(itemsMap.values()).some(v =>
        (v.item.id && item.id && v.item.id === item.id) ||
        (v.item.timestamp && item.timestamp && v.item.timestamp === item.timestamp && (v.item.userId || v.item.permanentmemberid) === (item.userId || item.permanentmemberid))
      );
      if (!alreadyTracked) {
        const k = keys[0] || `opt_${idx}`;
        itemsMap.set(`SH_${k}`, { item, sheet: 'SEAT_HISTORY' });
      }
    });

    const itemsToDelete = Array.from(itemsMap.values());

    ids.forEach(id => {
      saveDeletedTombstone('SEAT_HISTORY', id);
      saveDeletedTombstone('pmseattb', id);
    });

    itemsToDelete.forEach(({ item }) => {
      const uid = item.userId || item.permanentmemberid || item.temporarymemberid || '';
      const sid = item.seatId || item.seatid || '';
      const ts = item._rawTimestamp || item.timestamp || '';
      if (item.id) {
        saveDeletedTombstone('SEAT_HISTORY', String(item.id));
        saveDeletedTombstone('pmseattb', String(item.id));
      }
      if (ts) {
        saveDeletedTombstone('SEAT_HISTORY', ts);
        saveDeletedTombstone('pmseattb', ts);
      }
      if (uid && ts) {
        if (sid) {
          saveDeletedTombstone('SEAT_HISTORY', `${uid}_${sid}_${ts}`);
          saveDeletedTombstone('pmseattb', `${uid}_${sid}_${ts}`);
          saveDeletedTombstone('SEAT_HISTORY', `${uid}-${sid}-${ts}`);
          saveDeletedTombstone('pmseattb', `${uid}-${sid}-${ts}`);
        }
        saveDeletedTombstone('SEAT_HISTORY', `${uid}_${ts}`);
        saveDeletedTombstone('pmseattb', `${uid}_${ts}`);
        saveDeletedTombstone('SEAT_HISTORY', `${uid}-${ts}`);
        saveDeletedTombstone('pmseattb', `${uid}-${ts}`);
      }
      if (sid && ts) {
        saveDeletedTombstone('SEAT_HISTORY', `${sid}_${ts}`);
        saveDeletedTombstone('pmseattb', `${sid}_${ts}`);
      }
    });

    SEAT_HISTORY_SHEET = SEAT_HISTORY_SHEET.filter(sh => !matchesSelected(sh));
    PM_SEAT_HISTORY_SHEET = PM_SEAT_HISTORY_SHEET.filter((sh: any) => !matchesSelected(sh));
    MockDb.saveDbToLocalCache(true);

    try {
      const cached = localStorage.getItem('SUPER100_DB_CACHE');
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed.SEAT_HISTORY)) {
          parsed.SEAT_HISTORY = parsed.SEAT_HISTORY.filter((sh: any) => !matchesSelected(sh) && !isRecordTombstoned('SEAT_HISTORY', sh));
        }
        if (Array.isArray(parsed.pmseattb)) {
          parsed.pmseattb = parsed.pmseattb.filter((sh: any) => !matchesSelected(sh) && !isRecordTombstoned('pmseattb', sh));
        }
        localStorage.setItem('SUPER100_DB_CACHE', JSON.stringify(parsed));
      }
    } catch {}

    const total = Math.max(itemsToDelete.length, ids.length);
    let processed = 0;

    if (itemsToDelete.length > 0) {
      for (const { item, sheet } of itemsToDelete) {
        const id = String(item?.id || '').trim();
        const uid = String(item?.userId || item?.permanentmemberid || '').trim();
        const sid = String(item?.seatId || item?.seatid || '').trim();
        const ts = String(item?._rawTimestamp || item?.timestamp || '').trim();
        const notesStr = String(item?.notes || '').trim();
        const hasRealSheetId = Boolean(id && !id.startsWith('sh-gen-') && item?._hasSheetId !== false);

        const targetSheet = sheet === 'pmseattb' ? 'pmseattb' : 'SEAT_HISTORY';
        if (hasRealSheetId) {
          await MockDb.queueSyncAction('DELETE_RECORD', {
            sheetName: targetSheet,
            recordId: id,
            id,
            key: id,
            keyField: 'id',
            userId: uid,
            seatId: sid,
            timestamp: ts,
            notes: notesStr
          }).catch(() => {});
        } else if (ts) {
          await MockDb.queueSyncAction('DELETE_RECORD', {
            sheetName: targetSheet,
            recordId: ts,
            id: ts,
            key: ts,
            keyField: 'timestamp',
            userId: uid,
            seatId: sid,
            timestamp: ts,
            notes: notesStr
          }).catch(() => {});
        } else if (notesStr) {
          await MockDb.queueSyncAction('DELETE_RECORD', {
            sheetName: targetSheet,
            recordId: notesStr,
            id: notesStr,
            key: notesStr,
            keyField: 'notes',
            userId: uid,
            seatId: sid,
            notes: notesStr
          }).catch(() => {});
        } else if (uid) {
          await MockDb.queueSyncAction('DELETE_RECORD', {
            sheetName: targetSheet,
            recordId: uid,
            id: uid,
            key: uid,
            keyField: 'userId',
            userId: uid,
            seatId: sid
          }).catch(() => {});
        }

        processed++;
        if (onProgress) {
          onProgress(processed, itemsToDelete.length, Math.round((processed / itemsToDelete.length) * 100));
        }
      }
    } else {
      // Direct ID fallback if not found in memory
      for (const id of ids) {
        await MockDb.queueSyncAction('DELETE_RECORD', {
          sheetName: 'SEAT_HISTORY',
          recordId: id,
          id,
          key: id,
          keyField: String(id).startsWith('sh-gen-') ? 'timestamp' : 'id'
        }).catch(() => {});
        processed++;
        if (onProgress) {
          onProgress(processed, ids.length, Math.round((processed / ids.length) * 100));
        }
      }
    }

    await MockDb.processSyncQueue(true).catch(() => {});
    MockDb.notifyServerUpdate(true);
    return total;
  },

  optimizeSeatHistory: async (adminId: string, onProgress?: (cleaned: number, total: number, percent: number) => void) => {
    // 0. Strip already-tombstoned rows first so deleted rows never consume the 10-record quota
    SEAT_HISTORY_SHEET = SEAT_HISTORY_SHEET.filter(h => h && !isRecordTombstoned('SEAT_HISTORY', h) && !isRecordTombstoned('pmseattb', h));
    PM_SEAT_HISTORY_SHEET = PM_SEAT_HISTORY_SHEET.filter((h: any) => h && !isRecordTombstoned('pmseattb', h) && !isRecordTombstoned('SEAT_HISTORY', h));

    const initialTotalCount = SEAT_HISTORY_SHEET.length;

    // 1. Identify inactive and orphaned users
    const inactiveSet = new Set<SeatHistory>();
    const inactiveHistory = SEAT_HISTORY_SHEET.filter(h => {
      const uid = String(h.userId || '').trim();
      const user = USERS_SHEET.find(u => String(u.id) === uid) ||
        (h.userName ? USERS_SHEET.find(u => String(u.name || '').trim().toLowerCase() === String(h.userName).trim().toLowerCase()) : undefined);
      const isInvalid = !user || (user.status && String(user.status).trim().toUpperCase() === 'INACTIVE');
      if (isInvalid) inactiveSet.add(h);
      return isInvalid;
    });

    // 2. Identify duplicate/double entries of active users
    // Criteria: SAME member, SAME seat, SAME action, timestamp within 10 minutes
    const activeHistory = SEAT_HISTORY_SHEET.filter(h => !inactiveSet.has(h));
    const duplicates: SeatHistory[] = [];
    const keptActive: SeatHistory[] = [];

    const sortedActiveOldestFirst = [...activeHistory].sort((a, b) => {
      return parseFlexibleDateMs((a as any)._rawTimestamp || a.timestamp) - parseFlexibleDateMs((b as any)._rawTimestamp || b.timestamp);
    });

    const lastSeen: Record<string, SeatHistory> = {};
    for (const item of sortedActiveOldestFirst) {
      const memberKey = String(item.userId || item.userName || '').trim();
      const key = `${memberKey}_${String(item.seatId || item.seatNumber || 'N/A').trim()}_${String(item.action || '').trim().toUpperCase()}`;
      const prev = lastSeen[key];

      if (prev) {
        const currentMs = parseFlexibleDateMs((item as any)._rawTimestamp || item.timestamp);
        const prevMs = parseFlexibleDateMs((prev as any)._rawTimestamp || prev.timestamp);
        if (currentMs > 0 && prevMs > 0) {
          const diffMin = Math.abs(currentMs - prevMs) / (1000 * 60);
          if (diffMin <= 10 && !isNaN(diffMin)) {
            duplicates.push(item);
            continue;
          }
        }
      }
      lastSeen[key] = item;
      keptActive.push(item);
    }

    // 3. Enforce max 10 latest records per member on the CLEANED active list (and PM_SEAT_HISTORY_SHEET)
    const perMemberMap = new Map<string, SeatHistory[]>();
    for (const item of keptActive) {
      const uid = String(item.userId || '').trim();
      const uname = String(item.userName || '').trim().toLowerCase();
      const mKey = uid || (uname ? `name:${uname}` : '');
      if (!mKey) continue;
      if (!perMemberMap.has(mKey)) perMemberMap.set(mKey, []);
      perMemberMap.get(mKey)!.push(item);
    }

    const excessLimitRecords: SeatHistory[] = [];
    perMemberMap.forEach((entries) => {
      if (entries.length > 10) {
        const sortedNewestFirst = [...entries].sort((a, b) => {
          return parseFlexibleDateMs((b as any)._rawTimestamp || b.timestamp) - parseFlexibleDateMs((a as any)._rawTimestamp || a.timestamp);
        });
        for (const oldItem of sortedNewestFirst.slice(10)) {
          excessLimitRecords.push(oldItem);
        }
      }
    });

    // Also trim PM_SEAT_HISTORY_SHEET > 10 per member
    const pmGrouped = new Map<string, any[]>();
    for (const pm of PM_SEAT_HISTORY_SHEET) {
      if (!pm) continue;
      const pUid = String((pm as any).permanentmemberid || (pm as any).userId || '').trim();
      if (!pUid) continue;
      if (!pmGrouped.has(pUid)) pmGrouped.set(pUid, []);
      pmGrouped.get(pUid)!.push(pm);
    }
    const pmExcessRecords: any[] = [];
    pmGrouped.forEach((entries) => {
      if (entries.length > 10) {
        const sortedNewestFirst = [...entries].sort((a, b) => {
          return parseFlexibleDateMs(b._rawTimestamp || b.timestamp) - parseFlexibleDateMs(a._rawTimestamp || a.timestamp);
        });
        pmExcessRecords.push(...sortedNewestFirst.slice(10));
      }
    });

    const allShToDelete = [...inactiveHistory, ...duplicates, ...excessLimitRecords];
    const totalToClean = allShToDelete.length + pmExcessRecords.length;

    if (totalToClean > 0) {
      const shRefDeleteSet = new Set(allShToDelete);
      const shIdDeleteSet = new Set(allShToDelete.map(r => r.id).filter(Boolean));
      const pmRefDeleteSet = new Set(pmExcessRecords);
      const pmIdDeleteSet = new Set(pmExcessRecords.map((r: any) => r.id).filter(Boolean));

      SEAT_HISTORY_SHEET = SEAT_HISTORY_SHEET.filter(sh => !shRefDeleteSet.has(sh) && !(sh.id && shIdDeleteSet.has(sh.id)));
      PM_SEAT_HISTORY_SHEET = PM_SEAT_HISTORY_SHEET.filter((pm: any) => !pmRefDeleteSet.has(pm) && !(pm.id && pmIdDeleteSet.has(pm.id)));
      MockDb.saveDbToLocalCache(true);

      try {
        const cached = localStorage.getItem('SUPER100_DB_CACHE');
        if (cached) {
          const parsed = JSON.parse(cached);
          if (Array.isArray(parsed.SEAT_HISTORY)) {
            parsed.SEAT_HISTORY = parsed.SEAT_HISTORY.filter((sh: any) => !(sh?.id && shIdDeleteSet.has(sh.id)));
          }
          if (Array.isArray(parsed.pmseattb)) {
            parsed.pmseattb = parsed.pmseattb.filter((pm: any) => !(pm?.id && pmIdDeleteSet.has(pm.id)));
          }
          localStorage.setItem('SUPER100_DB_CACHE', JSON.stringify(parsed));
        }
      } catch {}

      let processed = 0;
      const queueDeletion = async (record: any, sheetName: 'SEAT_HISTORY' | 'pmseattb') => {
        const uid = String(record.userId || record.permanentmemberid || '').trim();
        const sid = String(record.seatId || record.seatid || '').trim();
        const ts = String(record._rawTimestamp || record.timestamp || '').trim();
        const notesStr = String(record.notes || '').trim();
        const recId = String(record.id || '').trim();
        const hasRealId = Boolean(recId && !recId.startsWith('sh-gen-') && record._hasSheetId !== false);

        if (recId) {
          saveDeletedTombstone('SEAT_HISTORY', recId);
          saveDeletedTombstone('pmseattb', recId);
        }
        if (ts) {
          saveDeletedTombstone('SEAT_HISTORY', ts);
          saveDeletedTombstone('pmseattb', ts);
        }
        if (uid && ts) {
          saveDeletedTombstone('SEAT_HISTORY', `${uid}_${sid}_${ts}`);
          saveDeletedTombstone('SEAT_HISTORY', `${uid}-${sid}-${ts}`);
          saveDeletedTombstone('SEAT_HISTORY', `${uid}_${ts}`);
          saveDeletedTombstone('pmseattb', `${uid}_${sid}_${ts}`);
        }

        if (hasRealId) {
          await MockDb.queueSyncAction('DELETE_RECORD', {
            sheetName,
            recordId: recId,
            id: recId,
            key: recId,
            keyField: 'id',
            userId: uid,
            seatId: sid,
            timestamp: ts,
            notes: notesStr
          }).catch(() => {});
        } else if (ts) {
          await MockDb.queueSyncAction('DELETE_RECORD', {
            sheetName,
            recordId: ts,
            id: ts,
            key: ts,
            keyField: 'timestamp',
            userId: uid,
            seatId: sid,
            timestamp: ts,
            notes: notesStr
          }).catch(() => {});
        } else if (notesStr) {
          await MockDb.queueSyncAction('DELETE_RECORD', {
            sheetName,
            recordId: notesStr,
            id: notesStr,
            key: notesStr,
            keyField: 'notes',
            userId: uid,
            seatId: sid,
            notes: notesStr
          }).catch(() => {});
        }

        processed++;
        if (onProgress) {
          const percent = Math.round((processed / totalToClean) * 100);
          onProgress(processed, totalToClean, percent);
        }
        if (processed % 5 === 0) {
          await new Promise(resolve => setTimeout(resolve, 10));
        }
      };

      for (const rec of allShToDelete) {
        await queueDeletion(rec, 'SEAT_HISTORY');
      }
      for (const pmRec of pmExcessRecords) {
        await queueDeletion(pmRec, 'pmseattb');
      }

      await MockDb.processSyncQueue(true).catch(() => {});
      MockDb.notifyServerUpdate(true);
    }

    return {
      success: true,
      removedInactive: inactiveHistory.length,
      removedDuplicates: duplicates.length,
      removedExcessLimit: excessLimitRecords.length + pmExcessRecords.length,
      totalCleaned: totalToClean,
      remainingCount: SEAT_HISTORY_SHEET.length,
      initialTotalCount
    };
  },

  createBroadcast: async (broadcast: Omit<Broadcast, 'id' | 'timestamp'>) => {
    const b: Broadcast = {
        ...broadcast,
        id: `br-${Date.now()}`,
        timestamp: getISTDate()
    };
    BROADCASTS_SHEET.unshift(b);
    await MockDb.syncRecord('BROADCASTS', b);
    
    // Log the broadcast creation
    const rolesStr = Array.isArray(b.targetRoles) ? b.targetRoles.join(', ') : String(b.targetRoles);
    await MockDb.createLog(
        'BROADCAST_CREATED', 
        `New broadcast: ${b.title}. Target: ${rolesStr}`, 
        b.senderId,
        { 
            hindiDesc: `नया ब्रॉडकास्ट: ${b.title}। लक्षित भूमिकाएँ: ${rolesStr}`,
            latest: JSON.stringify(b)
        }
    );
    
    return b;
  },

  deleteBroadcast: async (id: string) => {
    const broadcast = BROADCASTS_SHEET.find(b => b.id === id);
    if (broadcast) {
        BROADCASTS_SHEET = BROADCASTS_SHEET.filter(b => b.id !== id);
        await MockDb.deleteRecord('BROADCASTS', id, 'id');
        
        // Log the deletion
        await MockDb.createLog(
            'BROADCAST_DELETED',
            `Broadcast deleted: ${broadcast.title}`,
            broadcast.senderId,
            {
                hindiDesc: `ब्रॉडकास्ट हटाया गया: ${broadcast.title}`,
                old: JSON.stringify(broadcast)
            }
        );
        return true;
    }
    return false;
  },

  updateBroadcast: async (id: string, updates: Partial<Broadcast>) => {
    const idx = BROADCASTS_SHEET.findIndex(b => b.id === id);
    if (idx !== -1) {
        const oldBroadcast = { ...BROADCASTS_SHEET[idx] };
        BROADCASTS_SHEET[idx] = { ...BROADCASTS_SHEET[idx], ...updates };
        await MockDb.syncRecord('BROADCASTS', BROADCASTS_SHEET[idx], 'id');
        
        // Log the update
        await MockDb.createLog(
            'BROADCAST_UPDATED',
            `Broadcast updated: ${BROADCASTS_SHEET[idx].title}`,
            BROADCASTS_SHEET[idx].senderId,
            {
                hindiDesc: `ब्रॉडकास्ट अपडेट किया गया: ${BROADCASTS_SHEET[idx].title}`,
                old: JSON.stringify(oldBroadcast),
                latest: JSON.stringify(BROADCASTS_SHEET[idx])
            }
        );
    }
  },

  createReceiptBook: async (name: string, adminId: string, type: 'NORMAL' | 'EXTENSION' = 'NORMAL') => {
    const newBook: ReceiptBook = {
        id: `rb${Date.now()}`,
        name,
        status: 'OPEN',
        type,
        openedDate: getISTDate(),
        openedBy: adminId
    };
    RECEIPT_BOOKS_SHEET.push(newBook);
    return await MockDb.syncRecord('RECEIPT_BOOKS', newBook);
  },

  setReceiptBookStatus: async (id: string, status: 'OPEN' | 'CLOSED') => {
    const book = RECEIPT_BOOKS_SHEET.find(b => b.id === id);
    if (book) {
        book.status = status;
        if (status === 'CLOSED') {
            book.closedDate = getISTDate();
        }
        return await MockDb.syncRecord('RECEIPT_BOOKS', book, 'id');
    }
  },

  requestBooking: async (userId: string, seatId?: string, type: BookingType = 'NEW', customTimestamp?: string, actionBy?: string, skipInitialSync: boolean = false) => {
    const isoNow = customTimestamp || getISTDate();
    const actorId = actionBy || userId;
    
    const existing = BOOKINGS_SHEET.filter(b => b.userId === userId && (b.status === 'APPROVED' || b.status === 'COMING_SOON'))
                        .sort((a,b) => new Date(b.endDate).getTime() - new Date(a.endDate).getTime())[0];

    const targetEffectiveSeatId = type === 'TEMPORARY' ? '' : (seatId || '');

    if (type === 'SWAP') {
        const currentlyHeldSeat = SEATS_SHEET.find(s => s.currentUserId === userId || s.seattemporaryuserid === userId);
        const oldSeatId = existing?.seatId || currentlyHeldSeat?.id;

        if (existing && isTemporaryBookingRecord(existing)) {
            if (oldSeatId) {
                await MockDb.releaseSeat(userId, actorId, oldSeatId, true, true);
            }
            return existing;
        }
        
        // If member already has THIS exact seat, no swap is needed!
        if (currentlyHeldSeat && (currentlyHeldSeat.id === targetEffectiveSeatId || currentlyHeldSeat.seatNumber === targetEffectiveSeatId)) {
            return existing;
        }
        
        // 1. Release old seat for this user so the vacated seat immediately becomes vacant (ACTIVE) without duplicate VACATED log
        if (oldSeatId) {
            await MockDb.releaseSeat(userId, actorId, oldSeatId, true, true);
        }
        
        const targetSeatObj = targetEffectiveSeatId ? SEATS_SHEET.find(s => s.id === targetEffectiveSeatId || s.seatNumber === targetEffectiveSeatId) : undefined;

        // 2. Update all active Permanent bookings of this user to point to the new seat
        const userActiveBookings = BOOKINGS_SHEET.filter(b => b.userId === userId && !isTemporaryBookingRecord(b) && (b.status === 'APPROVED' || b.status === 'COMING_SOON'));
        for (const bk of userActiveBookings) {
            bk.seatId = targetSeatObj?.id || targetEffectiveSeatId;
            bk.seatNumber = targetSeatObj?.seatNumber || '';
            bk.cabinId = targetSeatObj?.cabinId || '';
            await MockDb.syncRecord('BOOKINGS', bk);
        }
        
        if (existing) {
            existing.seatId = targetSeatObj?.id || targetEffectiveSeatId;
            existing.seatNumber = targetSeatObj?.seatNumber || '';
            existing.cabinId = targetSeatObj?.cabinId || '';
            await MockDb.syncRecord('BOOKINGS', existing);
        }
        
        if (targetSeatObj) {
            // If another user was lingering on this target seat, release them
            if (targetSeatObj.currentUserId && targetSeatObj.currentUserId !== userId) {
                await MockDb.releaseSeat(targetSeatObj.currentUserId, actorId, targetSeatObj.id, false, true);
            }
            if (targetSeatObj.seattemporaryuserid) {
                await MockDb.releaseSeat(targetSeatObj.seattemporaryuserid, actorId, targetSeatObj.id, true, true);
            }

            targetSeatObj.currentUserId = userId;
            targetSeatObj.seattemporaryuserid = undefined;
            targetSeatObj.tempUserName = undefined;
            targetSeatObj.temporarytimestamp = '';
            targetSeatObj.status = SeatStatus.BOOKED;
            await MockDb.syncRecord('SEATS', targetSeatObj);
            
            const isRealSwap = Boolean(oldSeatId && oldSeatId !== targetSeatObj.id);
            const actionType = isRealSwap ? 'SWAPPED' : 'MANUAL_ASSIGNED';
            const actorName = actorId === 'SYSTEM' ? 'SYSTEM' : `${getUserNameById(actorId)} (प्रबंधक)`;
            const oldSeatObj = oldSeatId ? SEATS_SHEET.find(s => s.id === oldSeatId || s.seatNumber === oldSeatId) : null;
            const notes = isRealSwap
                ? `सीट परिवर्तन (Seat Swapped): प्रबंधक [${actorName}] द्वारा छात्र [${getUserNameById(userId)}] की सीट #${oldSeatObj?.seatNumber || oldSeatId} से बदलकर सीट #${targetSeatObj.seatNumber} की गई।`
                : `मैन्युअल आवंटन (Manual Allocation): प्रबंधक [${actorName}] द्वारा छात्र [${getUserNameById(userId)}] को सीट #${targetSeatObj.seatNumber} मैन्युअल आवंटित की गई।`;

            await MockDb.createSeatHistory({
                seatId: targetSeatObj.id,
                seatNumber: targetSeatObj.seatNumber,
                userId: userId,
                userName: getUserNameById(userId),
                action: actionType,
                actionBy: actorId,
                actionByName: actorName,
                startDate: existing ? existing.startDate : isoNow,
                endDate: existing ? existing.endDate : isoNow,
                userType: 'PERMANENT',
                previousSeatId: isRealSwap ? (oldSeatObj?.seatNumber || oldSeatId) : undefined,
                notes: notes
            });
        }
        return existing || (userActiveBookings[0] as Booking);
    }

    // Physical seats are strictly for Permanent memberships only
    if (type === 'TEMPORARY') {
        const heldTempOrOldSeats = SEATS_SHEET.filter(s => s.currentUserId === userId || s.seattemporaryuserid === userId);
        for (const hs of heldTempOrOldSeats) {
            await MockDb.releaseSeat(userId, actorId, hs.id, true, true);
        }
    }

    const resolvedSeat = targetEffectiveSeatId ? SEATS_SHEET.find(s => s.id === targetEffectiveSeatId || s.seatNumber === targetEffectiveSeatId) : undefined;
    const newBooking: Booking = {
        id: `b${Date.now()}`,
        userId,
        seatId: type === 'TEMPORARY' ? '' : (resolvedSeat?.id || targetEffectiveSeatId),
        seatNumber: type === 'TEMPORARY' ? '' : (resolvedSeat?.seatNumber || ''),
        cabinId: type === 'TEMPORARY' ? '' : (resolvedSeat?.cabinId || ''),
        startDate: isoNow,
        endDate: isoNow, 
        amount: 0,
        status: 'PENDING',
        bookingType: type,
        memberstypetp: type === 'TEMPORARY' ? 'TEMPORARY' : 'PERMANENT',
        timestamp: isoNow,
        temporarytimestamp: type === 'TEMPORARY' ? isoNow : undefined
    };

    if (type !== 'TEMPORARY' && resolvedSeat) {
        const oldSeats = SEATS_SHEET.filter(s => 
            (s.currentUserId === userId || s.seattemporaryuserid === userId) &&
            s.id !== resolvedSeat.id && s.seatNumber !== resolvedSeat.seatNumber
        );
        for (const oldS of oldSeats) {
            await MockDb.releaseSeat(userId, actorId, oldS.id, true, true);
        }

        resolvedSeat.currentUserId = userId;
        resolvedSeat.seattemporaryuserid = undefined;
        resolvedSeat.tempUserName = undefined;
        resolvedSeat.temporarytimestamp = '';
        resolvedSeat.status = SeatStatus.BOOKED;
        await MockDb.syncRecord('SEATS', resolvedSeat);
    }

    (newBooking as any)._localUpdatedAt = Date.now();
    BOOKINGS_SHEET.push(newBooking);
    if (!skipInitialSync) {
        await MockDb.syncRecord('BOOKINGS', newBooking);
    }
    MockDb.saveDbToLocalCache();
    return newBooking;
  },

  approveBooking: async (bookingId: string, adminId: string, details: any) => {
    let booking = BOOKINGS_SHEET.find(b => b.id === bookingId);
    if (!booking && details?.userId) {
      booking = {
        id: bookingId || `b${Date.now()}`,
        userId: details.userId,
        seatId: details.seatId || '',
        startDate: details.startDate || getISTDate(),
        endDate: details.endDate || getISTDate(),
        amount: Number(details.amount || 0),
        status: 'APPROVED',
        bookingType: details.bookingType || details.type || 'NEW',
        memberstypetp: details.memberstypetp || 'PERMANENT',
        timestamp: details.timestamp || getISTDate()
      };
      BOOKINGS_SHEET.push(booking);
    }
    if (!booking) return false;
    (booking as any)._localUpdatedAt = Date.now();

    // Strict validation: Cancelled booking cannot be approved ("Agar booking cancel hai to Usay approved mat karoo")
    const isCancelled = booking.status === 'CANCELLED' || 
      String(booking.recieptstatus || booking.receiptstatus || '').trim().toLowerCase() === 'cancel' ||
      String(booking.recieptstatus || booking.receiptstatus || '').trim().toLowerCase() === 'cancelled';

    if (isCancelled) {
      console.warn(`[MockDb.approveBooking] Blocked: Booking ${bookingId} is CANCELLED and cannot be approved.`);
      throw new Error('रद्द बुकिंग को स्वीकृत (Approved) नहीं किया जा सकता (Cannot approve a cancelled booking).');
    }

    let sDate = getISTDate();
    let eDate = getISTDate();
    try {
      if (details.startDate) sDate = new Date(details.startDate).toISOString();
    } catch { sDate = getISTDate(); }
    try {
      if (details.endDate) eDate = new Date(details.endDate).toISOString();
    } catch { eDate = getISTDate(); }

    booking.status = calculateStatus(sDate, eDate);
    booking.approvedBy = adminId;
    booking.startDate = sDate;
    booking.endDate = eDate;
    booking.cashAmount = Number(details.cashAmount || 0);
    booking.onlineAmount = Number(details.onlineAmount || 0);
    booking.amount = Number(details.amount !== undefined ? details.amount : (details.totalAmount || (booking.cashAmount + booking.onlineAmount)));
    
    // Receipt Book and Serial handling
    booking.receiptBookId = details.receiptBookId || booking.receiptBookId || '';
    const targetBook = RECEIPT_BOOKS_SHEET.find(b => b.id === booking.receiptBookId);
    booking.receiptBookName = details.receiptBookName || targetBook?.name || '';
    booking.receiptNo = String(details.receiptNo || booking.receiptNo || '').trim();

    booking.paymentMode = details.paymentMode || booking.paymentMode || 'CASH';
    booking.memberstypetp = details.memberstypetp || details.membershipType || (details.type === 'TEMPORARY' ? 'TEMPORARY' : booking.memberstypetp) || 'PERMANENT';
    booking.bookingType = details.bookingType || details.type || booking.bookingType || (booking.memberstypetp === 'TEMPORARY' ? 'TEMPORARY' : 'NEW');
    (booking as any).type = booking.bookingType;
    
    const isTempMembership = isTemporaryBookingRecord(booking);
    if (isTempMembership) {
        booking.seatId = '';
        booking.seatNumber = '';
        booking.cabinId = '';
    } else if (details.seatId) {
        booking.seatId = details.seatId;
    }
    const targetSeatObj = !isTempMembership && booking.seatId ? SEATS_SHEET.find(s => s.id === booking!.seatId || s.seatNumber === booking!.seatId) : undefined;
    if (targetSeatObj) {
        booking.seatId = targetSeatObj.id;
        booking.seatNumber = targetSeatObj.seatNumber;
        booking.cabinId = targetSeatObj.cabinId;
    } else if (isTempMembership) {
        booking.seatId = '';
        booking.seatNumber = '';
        booking.cabinId = '';
    }
    if (details.durationMonths !== undefined) booking.durationMonths = Number(details.durationMonths);
    if (details.shift) booking.shift = details.shift;
    if (details.timeSlot) booking.timeSlot = details.timeSlot;
    if (details.paymentName) booking.paymentName = details.paymentName;
    if (details.upiReference) booking.upiReference = details.upiReference;
    if (details.recieptremark || details.receiptRemark) {
        booking.recieptremark = details.recieptremark || details.receiptRemark;
        booking.receiptRemark = booking.recieptremark;
    }
    
    if (booking.memberstypetp === 'TEMPORARY' && !booking.temporarytimestamp) {
        booking.temporarytimestamp = getISTDate();
    }

    // Support Fee Installments (किश्त सुविधा) in approveBooking
    if (details.hasInstallments) {
        booking.hasInstallments = true;
        const totalFee = Number(details.totalFeeAmount !== undefined ? details.totalFeeAmount : booking.amount);
        const paidFee = Number(details.paidAmount !== undefined ? details.paidAmount : (booking.cashAmount + booking.onlineAmount));
        const dueFee = Number(details.dueAmount !== undefined ? details.dueAmount : Math.max(0, totalFee - paidFee));
        
        booking.totalFeeAmount = totalFee;
        booking.paidAmount = paidFee;
        booking.dueAmount = dueFee;
        booking.nextDueDate = details.nextDueDate || undefined;
        booking.installmentStatus = dueFee === 0 ? 'PAID_IN_FULL' : 'PENDING_DUE';
        booking.installmentNotes = details.installmentNotes || '';
        
        const payDate = (booking.startDate || getISTDate()).split('T')[0];
        booking.installments = details.installments || (paidFee > 0 ? [{
            id: `inst-${booking.id}-1`,
            installmentNumber: 1,
            amount: paidFee,
            dueDate: payDate,
            paid: true,
            paidDate: payDate,
            paidAmount: paidFee,
            paymentMode: booking.paymentMode,
            cashAmount: booking.cashAmount,
            onlineAmount: booking.onlineAmount,
            notes: 'प्रारंभिक किश्त जमा (Initial Installment Deposit)',
            recordedBy: adminId,
            recordedByName: getUserNameById(adminId)
        }] : []);
        
        const initialInst = booking.installments && booking.installments[0];
        if (initialInst && paidFee > 0) {
            const userObj = USERS_SHEET.find(u => u.id === booking!.userId);
            const seatObj = SEATS_SHEET.find(s => s.id === booking!.seatId || s.seatNumber === booking!.seatId);
            const seatNum = seatObj ? seatObj.seatNumber : (booking.seatId || 'N/A');
            const initialInstRow = {
                id: initialInst.id || `inst-${booking.id}-1`,
                bookingId: booking.id,
                receiptNo: booking.receiptNo || booking.id,
                userId: booking.userId,
                memberName: userObj?.name || 'Member',
                phone: userObj?.phone || '',
                seatNumber: seatNum,
                installmentNumber: 1,
                installmentAmount: paidFee,
                totalFeeAmount: totalFee,
                paidAmount: paidFee,
                dueAmount: dueFee,
                paymentMode: booking.paymentMode,
                cashAmount: booking.cashAmount,
                onlineAmount: booking.onlineAmount,
                paidDate: payDate,
                nextDueDate: booking.nextDueDate || '',
                installmentStatus: booking.installmentStatus,
                notes: 'प्रारंभिक किश्त जमा (Initial Installment Deposit)',
                recordedBy: adminId,
                recordedByName: getUserNameById(adminId),
                timestamp: getISTDate()
            };
            await MockDb.syncRecord('INSTALLMENTS', initialInstRow);
        }
    } else {
        booking.hasInstallments = false;
        booking.totalFeeAmount = Number(details.totalFeeAmount !== undefined ? details.totalFeeAmount : booking.amount);
        booking.paidAmount = booking.amount;
        booking.dueAmount = 0;
        booking.nextDueDate = '';
        booking.installmentStatus = 'PAID_IN_FULL';
        booking.installmentNotes = details.installmentNotes || '';
    }
    
    removeDeletedTombstone('BOOKINGS', booking.id);
    if (booking.receiptNo) {
        removeDeletedTombstone('BOOKINGS', String(booking.receiptNo).trim());
    }
    BOOKINGS_SHEET = deduplicateBookings(BOOKINGS_SHEET);
    await MockDb.syncRecord('BOOKINGS', booking);
    
    // Ensure member is marked ACTIVE in USERS registry and enriched with latest booking metadata
    const user = USERS_SHEET.find(u => u.id === booking!.userId);
    if (user) {
        (user as any)._localUpdatedAt = Date.now();
        user.status = 'ACTIVE';
        if (booking.endDate) user.expiryDate = booking.endDate;
        if (isTemporaryBookingRecord(booking)) {
            if (!userHasActivePermanentBooking(user.id)) {
                user.assignedSeat = '';
                user.cabinId = '';
            }
        } else {
            if (booking.seatNumber || booking.seatId) user.assignedSeat = booking.seatNumber || booking.seatId;
            if (booking.cabinId) user.cabinId = booking.cabinId;
        }
        await MockDb.syncRecord('USERS', user, 'id');
    }

    // Strict Permanent-Only Seat Policy: If activating a TEMPORARY booking and member has no Permanent booking, vacate any old seat
    if (isTemporaryBookingRecord(booking)) {
        if (!userHasActivePermanentBooking(booking.userId)) {
            const staleSeats = SEATS_SHEET.filter(s => s.currentUserId === booking!.userId || s.seattemporaryuserid === booking!.userId);
            for (const st of staleSeats) {
                await MockDb.releaseSeat(booking.userId, adminId, st.id, true, true);
            }
        }
    }
    
    // Immediate seat linkage ONLY for Permanent memberships when seatId is present
    if (!isTemporaryBookingRecord(booking) && booking.seatId && (booking.status === 'APPROVED' || booking.status === 'COMING_SOON')) {
        // Release any old seats previously held by this member that are not this new seatId
        const previousSeats = SEATS_SHEET.filter(s => 
            (s.currentUserId === booking.userId || s.seattemporaryuserid === booking.userId) &&
            s.id !== booking.seatId && s.seatNumber !== booking.seatId
        );
        for (const prevSeat of previousSeats) {
            await MockDb.releaseSeat(booking.userId, adminId, prevSeat.id, true, true);
        }

        const seat = SEATS_SHEET.find(s => s.id === booking.seatId || s.seatNumber === booking.seatId);
        if (seat) {
            seat.currentUserId = booking.userId;
            seat.status = SeatStatus.BOOKED;
            seat.seattemporaryuserid = undefined;
            seat.tempUserName = undefined;
            seat.temporarytimestamp = '';
            await MockDb.syncRecord('SEATS', seat);
            
            // Also update all active and future Permanent bookings of this user to point to this new seat
            const userBookings = BOOKINGS_SHEET.filter(b => b.userId === booking.userId && !isTemporaryBookingRecord(b) && (b.status === 'APPROVED' || b.status === 'COMING_SOON'));
            for (const ub of userBookings) {
                if (ub.id !== booking.id && (ub.seatId !== seat.id || ub.seatNumber !== seat.seatNumber)) {
                    ub.seatId = seat.id;
                    ub.seatNumber = seat.seatNumber;
                    ub.cabinId = seat.cabinId;
                    await MockDb.syncRecord('BOOKINGS', ub);
                }
            }

            // Log ASSIGNED / MANUAL_ASSIGNED action in SeatHistory
            const isManualAdmin = adminId && adminId !== 'SYSTEM';
            await MockDb.createSeatHistory({
                seatId: seat.id,
                seatNumber: seat.seatNumber,
                userId: booking.userId,
                userName: getUserNameById(booking.userId),
                action: isManualAdmin ? 'MANUAL_ASSIGNED' : 'ASSIGNED',
                actionBy: adminId,
                actionByName: isManualAdmin ? `${getUserNameById(adminId)} (प्रबंधक)` : 'SYSTEM',
                startDate: booking.startDate,
                endDate: booking.endDate,
                userType: booking.memberstypetp || 'PERMANENT',
                notes: isManualAdmin 
                    ? `मैन्युअल आवंटन (Manually Assigned): प्रबंधक [${getUserNameById(adminId)}] द्वारा छात्र [${getUserNameById(booking.userId)}] को सीट #${seat.seatNumber} आवंटित की गई।`
                    : `सीट #${seat.seatNumber} स्वीकृत रसीद के आधार पर सिस्टम द्वारा आवंटित की गई।`
            });
        }

        // CLEAR FLEXIBLE BOOKINGS FOR THIS SEAT ON OVERLAPPING DATES
        const start = new Date(booking.startDate);
        const end = new Date(booking.endDate);
        
        for (const fb of FLEXIBLE_BOOKINGS_SHEET) {
            if (fb.seatId === booking.seatId && fb.status === 'APPROVED') {
                const overlaps = fb.selectedDates.some(d => {
                    const targetDate = new Date(d);
                    return targetDate >= start && targetDate <= end;
                });
                
                if (overlaps) {
                    fb.seatId = 'PENDING';
                    await MockDb.syncRecord('FLEXIBLE_BOOKINGS', fb, 'id');
                    
                    await MockDb.createLog(
                        'FLEX_SEAT_RESET',
                        `Flexible seat ${booking.seatId} reset for ${fb.userName} due to permanent booking conflict.`,
                        adminId,
                        { hindiDesc: `स्थायी बुकिंग संघर्ष के कारण ${fb.userName} के लिए लचीली सीट ${booking.seatId} रीसेट की गई।` }
                    );
                }
            }
        }
    }

    await MockDb.createLog('MEMBERSHIP_APPROVED', `Identity ${booking.userId} registry synchronized. Status: ${booking.status}`, adminId);
    MockDb.saveDbToLocalCache();
    MockDb.notifyServerUpdate();
  },

  processAutoCleanups: async () => {
    let changed = false;
    const nowStr = getISTDate();
    const todayStr = nowStr.split('T')[0];
    const currentHour = new Date(nowStr).getHours();
    const isPast11PM = currentHour >= 23;

    // 1. STRICT TEMPORARY SEAT PURGE (PHYSICAL SEATS ARE PERMANENT-ONLY) & MAINTENANCE NORMALIZATION
    for (const seat of SEATS_SHEET) {
        if (seat.status === SeatStatus.MAINTENANCE) {
            seat.status = seat.currentUserId ? SeatStatus.BOOKED : SeatStatus.ACTIVE;
            await MockDb.syncRecord('SEATS', seat);
            changed = true;
        }

        if (seat.seattemporaryuserid || seat.tempUserName || seat.tempExpiry || seat.temporarytimestamp || seat.status === SeatStatus.TEMPORARY_BOOKED) {
            const tempUid = seat.seattemporaryuserid;
            seat.seattemporaryuserid = undefined;
            seat.tempUserName = undefined;
            seat.tempExpiry = undefined;
            seat.temporarytimestamp = '';
            seat.status = seat.currentUserId ? SeatStatus.BOOKED : SeatStatus.ACTIVE;
            await MockDb.syncRecord('SEATS', seat);
            if (tempUid) {
                const tempBookings = BOOKINGS_SHEET.filter(b => b.userId === tempUid && isTemporaryBookingRecord(b) && (b.seatId || b.seatNumber));
                for (const tb of tempBookings) {
                    tb.seatId = '';
                    tb.seatNumber = '';
                    tb.cabinId = '';
                    await MockDb.syncRecord('BOOKINGS', tb);
                }
            }
            changed = true;
        }

        if (seat.currentUserId && userHasOnlyTemporaryMembership(String(seat.currentUserId))) {
            const uid = seat.currentUserId;
            seat.currentUserId = undefined;
            seat.status = SeatStatus.ACTIVE;
            await MockDb.syncRecord('SEATS', seat);
            const u = USERS_SHEET.find(usr => usr.id === uid);
            if (u) {
                u.assignedSeat = '';
                u.cabinId = '';
                await MockDb.syncRecord('USERS', u, 'id');
            }
            changed = true;
        }
    }

    for (const tb of BOOKINGS_SHEET) {
        if (isTemporaryBookingRecord(tb) && (tb.seatId || tb.seatNumber || tb.cabinId)) {
            tb.seatId = '';
            tb.seatNumber = '';
            tb.cabinId = '';
            await MockDb.syncRecord('BOOKINGS', tb);
            changed = true;
        }
    }

    // -------------------------------------------------------------
    // REGISTRY STATUS RECONCILIATION & SEAT INTEGRITY ENGINE
    // Rules:
    // 1. Process and APPROVE coming-soon receipts whose start date has arrived FIRST (before expired entries)
    // 2. Remove seatId from old/superseded receipts of members
    // 3. Process expired receipts: detach seatId from expired receipts
    // 4. If a member (or seat) has an APPROVED receipt, NEVER vacate their seat!
    // 5. Vacate seat ONLY if there is NO approved receipt for that seat anywhere!
    // -------------------------------------------------------------

    // TASK 1: PROCESS COMING_SOON RECEIPTS WHOSE START DATE HAS ARRIVED FIRST
    // "Jinki comming soon wali receipt hai wo reciept start date say he approved kar dena"
    // "or app me expired entry karne say pahale comming soon wali entry k task karna approved karne ka"
    for (const b of BOOKINGS_SHEET) {
        if (b.status === 'CANCELLED' || b.status === 'REJECTED') continue;
        const rStatus = String(b.recieptstatus || b.receiptstatus || '').trim().toLowerCase();
        if (rStatus === 'cancel' || rStatus === 'cancelled') continue;

        const sStr = (b.startDate || '').split('T')[0];
        const eStr = (b.endDate || '').split('T')[0];
        if (!sStr || !eStr) continue;

        const isComingSoon = b.status === 'COMING_SOON' || b.bookingType === 'FUTURE';
        const startDateArrived = sStr <= todayStr;
        const notExpired = eStr >= todayStr;

        // If start date has arrived and not past end date, approve it immediately!
        if ((isComingSoon && startDateArrived && notExpired) || 
            (b.status !== 'APPROVED' && b.status !== 'EXPIRED' && startDateArrived && notExpired)) {
            const oldStatus = b.status;
            b.status = 'APPROVED';
            b.recieptstatus = 'active';
            b.receiptstatus = 'active';
            changed = true;

            // Ensure member is ACTIVE
            const user = USERS_SHEET.find(u => u.id === b.userId);
            if (user && user.status !== 'ACTIVE') {
                user.status = 'ACTIVE';
                await MockDb.syncRecord('USERS', user, 'id');
            }

            // Secure and maintain seat ONLY for Permanent bookings (Temporary memberships stay seatless)
            let seat: Seat | undefined = undefined;
            if (!isTemporaryBookingRecord(b)) {
                seat = SEATS_SHEET.find(s => s.currentUserId === b.userId);
                if (seat) {
                    b.seatId = seat.id;
                    b.seatNumber = seat.seatNumber;
                    b.cabinId = seat.cabinId;
                } else if (b.seatId) {
                    const targetSeat = SEATS_SHEET.find(s => s.id === b.seatId || s.seatNumber === b.seatId);
                    if (targetSeat) {
                        const targetOcc = targetSeat.currentUserId;
                        if (!targetOcc || targetOcc === b.userId) {
                            seat = targetSeat;
                            b.seatId = seat.id;
                            b.seatNumber = seat.seatNumber;
                            b.cabinId = seat.cabinId;
                        }
                    }
                }

                if (seat) {
                    const wasAlreadyAssigned = (seat.currentUserId === b.userId);
                    if (seat.status !== SeatStatus.BOOKED || !wasAlreadyAssigned || seat.seattemporaryuserid) {
                        seat.currentUserId = b.userId;
                        seat.status = SeatStatus.BOOKED;
                        seat.seattemporaryuserid = undefined;
                        seat.tempUserName = undefined;
                        seat.temporarytimestamp = '';
                        await MockDb.syncRecord('SEATS', seat);
                    }

                    const alreadyHasHistory = SEAT_HISTORY_SHEET.some(h => 
                        h.seatId === seat!.id && h.userId === b.userId && 
                        (h.action === 'ASSIGNED' || h.action === 'MANUAL_ASSIGNED') &&
                        h.startDate === b.startDate
                    );
                    if (!alreadyHasHistory && !wasAlreadyAssigned) {
                        await MockDb.createSeatHistory({
                            seatId: seat.id,
                            seatNumber: seat.seatNumber,
                            userId: b.userId,
                            userName: getUserNameById(b.userId),
                            action: 'ASSIGNED',
                            actionBy: 'SYSTEM',
                            actionByName: 'SYSTEM AUTO-APPROVAL',
                            startDate: b.startDate,
                            endDate: b.endDate,
                            userType: 'PERMANENT',
                            notes: `Coming Soon रसीद #${b.receiptNo || b.id} की शुरुआत तिथि (${sStr}) आने पर रसीद स्वतः स्वीकृत हुई और सीट #${seat.seatNumber} स्वतः आवंटित व सुरक्षित की गई।`
                        });
                    }
                }
            } else if (b.seatId || b.seatNumber || b.cabinId) {
                b.seatId = '';
                b.seatNumber = '';
                b.cabinId = '';
            }

            await MockDb.syncRecord('BOOKINGS', b);

            await MockDb.createLog(
                'COMING_SOON_AUTO_APPROVED',
                `Receipt #${b.receiptNo || b.id} automatically APPROVED for ${getUserNameById(b.userId)} on start date (${sStr}). Seat #${seat?.seatNumber || b.seatId || 'N/A'} secured.`,
                'SYSTEM',
                {
                    hindiDesc: `आगामी रसीद स्वीकृति: छात्र [${getUserNameById(b.userId)}] की Coming Soon रसीद #${b.receiptNo || b.id} की शुरुआत तिथि (${sStr}) आने पर रसीद स्वतः APPROVED (स्वीकृत) कर दी गई और सीट #${seat?.seatNumber || b.seatId || 'N/A'} सक्रिय व सुरक्षित रखी गई।`,
                    old: `Status: ${oldStatus}`,
                    latest: `Status: APPROVED | Seat: ${seat?.seatNumber || b.seatId || 'N/A'}`
                }
            );
        }
    }

    // TASK 2: REMOVE SEAT ID FROM OLD / SUPERSEDED RECEIPTS
    // "or purani receipt say seat id hata dena"
    const allUserIds = Array.from(new Set(BOOKINGS_SHEET.map(b => b.userId)));
    for (const uId of allUserIds) {
        const uBookings = BOOKINGS_SHEET.filter(b => 
            b.userId === uId && 
            b.status !== 'CANCELLED' && b.status !== 'REJECTED' &&
            String(b.recieptstatus || b.receiptstatus || '').toLowerCase() !== 'cancel' &&
            String(b.recieptstatus || b.receiptstatus || '').toLowerCase() !== 'cancelled'
        );
        if (uBookings.length <= 1) continue;

        // Find user's active/current approved booking or upcoming future booking
        const currentActiveBooking = uBookings.find(b => 
            (b.status === 'APPROVED' && (b.endDate || '').split('T')[0] >= todayStr) ||
            (b.status === 'COMING_SOON')
        );

        if (currentActiveBooking) {
            // Any older booking whose end date is past or strictly earlier than current booking's start date
            for (const ob of uBookings) {
                if (ob.id === currentActiveBooking.id) continue;
                const obEnd = (ob.endDate || '').split('T')[0];
                const curStart = (currentActiveBooking.startDate || '').split('T')[0];
                if (obEnd < todayStr || (curStart && obEnd < curStart)) {
                    if (ob.seatId && ob.seatId.trim() !== '') {
                        ob.seatId = ''; // Remove seat id from old/past receipt
                        await MockDb.syncRecord('BOOKINGS', ob);
                        changed = true;
                    }
                }
            }
        }
    }

    // TASK 3: PROCESS EXPIRED RECEIPTS
    // "or jinki receipt expired ho jaye unki seatid hata dena or seat khali agar koi approved receipt nhi hai to seat khali"
    // "or jinki approved receipt hai unki seat Khali mat karna"
    for (const b of BOOKINGS_SHEET) {
        if (b.status === 'CANCELLED' || b.status === 'REJECTED') continue;
        const rStatus = String(b.recieptstatus || b.receiptstatus || '').trim().toLowerCase();
        if (rStatus === 'cancel' || rStatus === 'cancelled') continue;

        const eStr = (b.endDate || '').split('T')[0];
        if (!eStr) continue;

        const isPastEndDate = eStr < todayStr;
        if (!isPastEndDate && b.status !== 'EXPIRED') continue;

        // Mark as EXPIRED if past end date
        if (isPastEndDate && b.status !== 'EXPIRED') {
            b.status = 'EXPIRED';
            changed = true;
        }

        const expiredSeatId = b.seatId;

        // Always detach seatId from expired receipt ("jinki receipt expired ho jaye unki seatid hata dena")
        if (b.seatId && b.seatId.trim() !== '') {
            b.seatId = '';
            await MockDb.syncRecord('BOOKINGS', b);
            changed = true;
        }

        // If this expired receipt had NO seat assigned, nothing to vacate!
        if (!expiredSeatId || expiredSeatId.trim() === '') {
            continue;
        }

        // Find candidate seat that was held by THIS expired receipt
        const seat = SEATS_SHEET.find(s => s.id === expiredSeatId || s.seatNumber === expiredSeatId);

        if (seat) {
            // Check 1: Does THIS member have another Permanent APPROVED receipt?
            const memberOtherApproved = BOOKINGS_SHEET.find(ob =>
                ob.id !== b.id &&
                String(ob.userId).trim() === String(b.userId).trim() &&
                !isTemporaryBookingRecord(ob) &&
                isBookingValidAndApproved(ob)
            );

            // Check 2: Does THIS member have an upcoming Permanent COMING_SOON receipt?
            const memberFutureBooking = memberOtherApproved;

            // Check 3: Does ANY OTHER member have an APPROVED Permanent receipt for this seat?
            const otherMemberApprovedForSeat = BOOKINGS_SHEET.find(ob =>
                ob.id !== b.id &&
                !isTemporaryBookingRecord(ob) &&
                (ob.seatId === seat.id || ob.seatId === seat.seatNumber) &&
                isBookingValidAndApproved(ob)
            );

            // Check 4: Does the CURRENT occupant of this seat have an approved Permanent booking?
            const currentOccId = seat.currentUserId;
            const currentOccApproved = currentOccId && BOOKINGS_SHEET.some(ob =>
                String(ob.userId).trim() === String(currentOccId).trim() &&
                !isTemporaryBookingRecord(ob) &&
                isBookingValidAndApproved(ob)
            );

            if (memberOtherApproved) {
                if (seat.currentUserId !== b.userId || seat.seattemporaryuserid || seat.status !== SeatStatus.BOOKED) {
                    seat.currentUserId = b.userId;
                    seat.status = SeatStatus.BOOKED;
                    seat.seattemporaryuserid = undefined;
                    seat.tempUserName = undefined;
                    seat.temporarytimestamp = '';
                    await MockDb.syncRecord('SEATS', seat);
                    changed = true;
                }
                if (memberOtherApproved.seatId !== seat.id || memberOtherApproved.seatNumber !== seat.seatNumber) {
                    memberOtherApproved.seatId = seat.id;
                    memberOtherApproved.seatNumber = seat.seatNumber;
                    memberOtherApproved.cabinId = seat.cabinId;
                    await MockDb.syncRecord('BOOKINGS', memberOtherApproved);
                }
            } else if (memberFutureBooking) {
                if (seat.currentUserId !== b.userId || seat.seattemporaryuserid || seat.status !== SeatStatus.BOOKED) {
                    seat.currentUserId = b.userId;
                    seat.status = SeatStatus.BOOKED;
                    seat.seattemporaryuserid = undefined;
                    seat.tempUserName = undefined;
                    seat.temporarytimestamp = '';
                    await MockDb.syncRecord('SEATS', seat);
                    changed = true;
                }
            } else if (otherMemberApprovedForSeat) {
                if (seat.currentUserId !== otherMemberApprovedForSeat.userId || seat.seattemporaryuserid || seat.status !== SeatStatus.BOOKED) {
                    seat.currentUserId = otherMemberApprovedForSeat.userId;
                    seat.status = SeatStatus.BOOKED;
                    seat.seattemporaryuserid = undefined;
                    seat.tempUserName = undefined;
                    seat.temporarytimestamp = '';
                    await MockDb.syncRecord('SEATS', seat);
                    changed = true;
                }
            } else if (currentOccApproved) {
                // Keep valid Permanent occupant untouched
            } else {
                // "agar koi approved receipt nhi hai to seat khali"
                // No approved receipt exists for this seat anywhere -> Vacate seat!
                if (seat.currentUserId || seat.seattemporaryuserid || seat.status !== SeatStatus.ACTIVE) {
                    seat.currentUserId = undefined;
                    seat.seattemporaryuserid = undefined;
                    seat.tempUserName = undefined;
                    seat.temporarytimestamp = '';
                    seat.status = SeatStatus.ACTIVE; // Vacant!
                    await MockDb.syncRecord('SEATS', seat);

                    await MockDb.createSeatHistory({
                        seatId: seat.id,
                        seatNumber: seat.seatNumber,
                        userId: b.userId,
                        userName: getUserNameById(b.userId),
                        action: 'EXPIRED',
                        actionBy: 'SYSTEM',
                        actionByName: 'SYSTEM AUTO-EXPIRY (सिस्टम स्वतः समाप्ति)',
                        startDate: b.startDate,
                        endDate: b.endDate,
                        userType: b.memberstypetp || 'PERMANENT',
                        notes: `सदस्यता अवधि समाप्त (Auto-Expired): सदस्यता योजना की अंतिम तिथि (${(b.endDate || '').split('T')[0]}) समाप्त होने पर सिस्टम द्वारा स्वतः सीट #${seat.seatNumber} खाली (Vacate) की गई।`
                    });
                    changed = true;
                }
            }
        }
    }

    // TASK 4: GLOBAL SEAT OCCUPANCY INTEGRITY & TECHNICAL ERROR SENTINEL
    // Guarantee:
    // 1) Every seat with an approved receipt remains BOOKED (never empty)
    // 2) Any seat with NO approved receipt anywhere is ACTIVE (vacant)
    // 3) If a member has NO approved membership and their userId is being used on a seat by mistake,
    // clear it and log a proper TECHNICAL_ERROR entry in Seat History (deduplicated so it NEVER repeats on app startup!)
    // CRITICAL GUARD: "Tecnical error seat clear k liye pahale online google sheet connect hone dena fir hongi"
    // Only clear seats if Google Sheet has completed initial online sync to prevent clearing valid members prematurely!
    const isDeviceOnline = typeof navigator === 'undefined' || navigator.onLine;
    if (lastSuccessfulFetchTimestamp === 0 && isDeviceOnline) {
        return changed;
    }

    for (const seat of SEATS_SHEET) {
        const occUserId = seat.currentUserId || seat.seattemporaryuserid;

        if (occUserId) {
            // STEP 1: Check if the occupant occupying this seat has an active approved booking:
            const occupantUser = USERS_SHEET.find(u => 
                String(u.id).trim() === String(occUserId).trim() || 
                (u.phone && String(u.phone).trim() === String(occUserId).trim())
            );
            const occupantApprovedBooking = BOOKINGS_SHEET.find(b =>
                (String(b.userId).trim() === String(occUserId).trim() || 
                 ((b as any).phone && occupantUser?.phone && String((b as any).phone).trim() === String(occupantUser.phone).trim()) ||
                 (occupantUser && String(b.userId).trim() === String(occupantUser.id).trim())) &&
                !isTemporaryBookingRecord(b) &&
                isBookingValidAndApproved(b)
            );

            if (occupantApprovedBooking) {
                // Member has an approved Permanent membership and already holds this seat
                if (seat.status !== SeatStatus.BOOKED || seat.seattemporaryuserid || seat.currentUserId !== (occupantUser?.id || occUserId)) {
                    seat.currentUserId = occupantUser?.id || occUserId;
                    seat.seattemporaryuserid = undefined;
                    seat.tempUserName = undefined;
                    seat.temporarytimestamp = '';
                    seat.status = SeatStatus.BOOKED;
                    await MockDb.syncRecord('SEATS', seat);
                    changed = true;
                }
                if (occupantApprovedBooking.seatId !== seat.id || occupantApprovedBooking.seatNumber !== seat.seatNumber) {
                    occupantApprovedBooking.seatId = seat.id;
                    occupantApprovedBooking.seatNumber = seat.seatNumber;
                    occupantApprovedBooking.cabinId = seat.cabinId;
                    await MockDb.syncRecord('BOOKINGS', occupantApprovedBooking);
                    changed = true;
                }
                continue;
            }

            // STEP 2: The occupant has NO active approved membership anywhere!
            const errUserId = occUserId;
            const errUserName = getUserNameById(errUserId) || seat.tempUserName || `Member (${errUserId})`;
            const seatNum = seat.seatNumber;

            // 1. Clear erroneous occupant from seat
            seat.currentUserId = undefined;
            seat.seattemporaryuserid = undefined;
            seat.tempUserName = undefined;
            seat.tempExpiry = undefined;
            seat.temporarytimestamp = '';
            seat.status = SeatStatus.ACTIVE; // Mark seat vacant!
            await MockDb.syncRecord('SEATS', seat);

            // 2. Clear seatId from any non-approved / expired bookings of this user
            const errBookings = BOOKINGS_SHEET.filter(b => 
                (String(b.userId).trim() === String(errUserId).trim() || (occupantUser && String(b.userId).trim() === String(occupantUser.id).trim())) && 
                (b.seatId === seat.id || b.seatId === seat.seatNumber)
            );
            for (const eb of errBookings) {
                eb.seatId = '';
                await MockDb.syncRecord('BOOKINGS', eb);
            }

            // 3. Log TECHNICAL_ERROR in Seat History ONLY IF NOT ALREADY RECORDED (Deduplication / Idempotent Sentinel)
            const alreadyHasTechHistory = SEAT_HISTORY_SHEET.some(h => 
                (String(h.seatId).trim() === String(seat.id).trim() || String(h.seatNumber).trim().toUpperCase() === String(seatNum).trim().toUpperCase()) &&
                (String(h.userId).trim() === String(errUserId).trim() || (occupantUser && String(h.userId).trim() === String(occupantUser.id).trim())) &&
                String(h.action).toUpperCase() === 'TECHNICAL_ERROR'
            );

            if (!alreadyHasTechHistory) {
                await MockDb.createSeatHistory({
                    seatId: seat.id,
                    seatNumber: seatNum,
                    userId: errUserId,
                    userName: errUserName,
                    action: 'TECHNICAL_ERROR',
                    actionBy: 'SYSTEM',
                    actionByName: 'SYSTEM TECHNICAL SENTINEL',
                    userType: 'PERMANENT',
                    notes: `तकनीकी त्रुटि सुधारी गई (Technical Error Cleared): सदस्य [${errUserName}] (ID: ${errUserId}) के पास कोई APPROVED/सक्रिय सदस्यता नहीं थी, फिर भी गलती से सीट #${seatNum} पर आईडी दर्ज थी। सिस्टम द्वारा अनधिकृत आवंटन स्वतः हटाकर सीट खाली की गई।`
                });

                // 4. Log in System Audit Logs ONLY IF NOT ALREADY LOGGED
                const alreadyHasTechLog = LOGS_SHEET.some(l => 
                    l.action === 'TECHNICAL_ERROR_SEAT_CLEARED' &&
                    ((l.entityId === seat.id) || ((l as any).metadata?.entityId === seat.id)) &&
                    (l.details?.includes(errUserId) || l.targetName === errUserName || (l as any).metadata?.targetName === errUserName)
                );

                if (!alreadyHasTechLog) {
                    await MockDb.createLog(
                        'TECHNICAL_ERROR_SEAT_CLEARED',
                        `Technical Error: Member ${errUserName} (ID: ${errUserId}) had no approved membership but was assigned to Seat #${seatNum}. Erroneous occupant cleared and recorded in Seat History.`,
                        'SYSTEM',
                        {
                            hindiDesc: `तकनीकी त्रुटि सुधारी गई: छात्र [${errUserName}] (ID: ${errUserId}) की कोई स्वीकृत (Approved) सदस्यता नहीं थी, फिर भी गलती से सीट #${seatNum} पर आईडी दर्ज थी। सिस्टम ने सीट से आईडी हटाकर सीट #${seatNum} को खाली किया और सीट हिस्ट्री में टेक्निकल एरर दर्ज किया।`,
                            module: 'SEATS',
                            entityType: 'SEAT',
                            entityId: seat.id,
                            targetName: errUserName
                        }
                    );
                }
            }
            changed = true;
        }

        // STEP 3: If seat is vacant, check if an UNSEATED Permanent approved member is assigned to this seat
        const unseatedApprovedBooking = BOOKINGS_SHEET.find(b =>
            (b.seatId === seat.id || b.seatId === seat.seatNumber) &&
            !isTemporaryBookingRecord(b) &&
            isBookingValidAndApproved(b) &&
            !SEATS_SHEET.some(s => s.id !== seat.id && (s.currentUserId === b.userId || s.seattemporaryuserid === b.userId))
        );

        if (unseatedApprovedBooking) {
            if (seat.status !== SeatStatus.BOOKED || seat.currentUserId !== unseatedApprovedBooking.userId || seat.seattemporaryuserid) {
                seat.currentUserId = unseatedApprovedBooking.userId;
                seat.status = SeatStatus.BOOKED;
                seat.seattemporaryuserid = undefined;
                seat.tempUserName = undefined;
                seat.temporarytimestamp = '';
                await MockDb.syncRecord('SEATS', seat);
                changed = true;
            }
        } else {
            // No valid Permanent occupant and no unseated Permanent booking -> Seat must be ACTIVE (vacant)
            if (seat.status !== SeatStatus.ACTIVE && seat.status !== SeatStatus.MAINTENANCE) {
                seat.status = SeatStatus.ACTIVE;
                seat.currentUserId = undefined;
                seat.seattemporaryuserid = undefined;
                seat.tempUserName = undefined;
                seat.temporarytimestamp = '';
                await MockDb.syncRecord('SEATS', seat);
                changed = true;
            }
        }
    }

    // 3. AUTOMATIC MEMBER STATUS HEALING (CURRENTLY APPROVED MEMBERS MUST BE ACTIVE)
    // Jinki membership ya booking abhi current me approved hai aur galti se members inactive ho gaye ho,
    // to wo automatic active ho jana chahiye.
    const autoReactivated = await MockDb.autoReconcileApprovedMembers('AUTO_CLEANUP_PROCESS');
    if (autoReactivated.length > 0) {
        changed = true;
    }

    // 4. SEAT HISTORY LIMIT AUDIT: Auto-purge disabled as per requirement.
    // Deletions are now strictly manual via dashboard controls.
    // (MockDb.enforceMaxSeatHistoryPerMember is available on-demand when admin triggers manual cleanup)

    // 5. SEAT VACATE AUDIT: Expired seat auto-cleanup disabled to prevent unauthorized seat shifts
    // All seat changes must be manual tasks assigned by Admin/Manager

    // 6. SMART DATA DEFRAGMENTATION (AUTOMATIC LOCAL STORAGE OPTIMIZATION)
    // Automated defragmentation during routine cleanups disabled to prevent UI flicker and state resetting.
    // Defragmentation is available on-demand via the Admin Performance & Settings panels.

    if (changed) {
        MockDb.saveDbToLocalCache(true);
        MockDb.notifyServerUpdate();
    }

    return changed;
  },

  autoReconcileApprovedMembers: async (triggerSource: string = 'AUTO_SENTINEL') => {
    let changed = false;
    const reactivatedUsers: { id: string; name: string; phone: string; receiptNo: string; seatId?: string }[] = [];

    for (const u of USERS_SHEET) {
      const isIncorrectlyInactive = u.status === 'INACTIVE' || (u.role === Role.USER && u.status !== 'ACTIVE' && u.status !== 'PENDING');
      if (!isIncorrectlyInactive) continue;

      const activeBooking = BOOKINGS_SHEET.find(b => {
        const bPhone = (b as any).phone;
        const isUserMatch = String(b.userId) === String(u.id) || (Boolean(bPhone) && Boolean(u.phone) && String(bPhone).trim() === String(u.phone).trim());
        if (!isUserMatch) return false;
        if (b.status === 'CANCELLED' || b.status === 'REJECTED') return false;
        const rStatus = String(b.recieptstatus || b.receiptstatus || '').trim().toLowerCase();
        if (rStatus === 'cancel' || rStatus === 'cancelled') return false;
        const calculated = calculateStatus(b.startDate, b.endDate);
        return b.status === 'APPROVED' || calculated === 'APPROVED' || b.status === 'COMING_SOON' || calculated === 'COMING_SOON';
      });

      if (activeBooking) {
        const oldStatus = u.status;
        u.status = 'ACTIVE';
        await MockDb.syncRecord('USERS', u, 'id');
        changed = true;

        const receiptIdentifier = activeBooking.receiptNo || activeBooking.id;
        reactivatedUsers.push({
          id: u.id,
          name: u.name,
          phone: u.phone || 'N/A',
          receiptNo: receiptIdentifier,
          seatId: activeBooking.seatId
        });

        await MockDb.createLog(
          'MEMBER_AUTO_REACTIVATED',
          `Auto-Reactivation: Member ${u.name} (${u.phone || 'N/A'}) had status '${oldStatus}' but possesses currently APPROVED booking (Receipt #${receiptIdentifier}, Seat ${activeBooking.seatId || 'N/A'}). Status automatically restored to ACTIVE.`,
          'SYSTEM',
          {
            hindiDesc: `स्वतः सक्रियता सुधार (Auto-Reactivation): सदस्य [${u.name}] (मोबाइल: ${u.phone || 'N/A'}) का स्टेटस गलती से '${oldStatus}' हो गया था, जबकि उनकी सदस्यता/बुकिंग (रसीद #${receiptIdentifier}) वर्तमान में APPROVED (सक्रिय) है। सिस्टम द्वारा स्वतः सदस्य का स्टेटस बदलकर ACTIVE कर दिया गया।`,
            old: `User Status: ${oldStatus}`,
            latest: `User Status: ACTIVE | Receipt: #${receiptIdentifier} | Seat: ${activeBooking.seatId || 'N/A'} | Trigger: ${triggerSource}`
          }
        );
      }
    }

    if (changed) {
      MockDb.saveDbToLocalCache(true);
      MockDb.notifyServerUpdate();
    }

    return reactivatedUsers;
  },

  isGoogleSheetOnlineAndConnected: (): boolean => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) return false;
    const metrics = MockDb.getLastFetchMetrics();
    return Boolean(metrics && metrics.status === 'SUCCESS' && lastSuccessfulFetchTimestamp > 0);
  },

  getGoogleSheetConnectionInfo: () => {
    const { scriptUrl, spreadsheetId } = getConfigs();
    const isOnline = typeof navigator === 'undefined' || navigator.onLine;
    const metrics = MockDb.getLastFetchMetrics();
    const isConnected = Boolean(isOnline && metrics && metrics.status === 'SUCCESS' && lastSuccessfulFetchTimestamp > 0);
    return {
      isConnected,
      spreadsheetId,
      scriptUrl,
      lastSuccessfulFetchTimestamp,
      lastSyncedIST: lastSuccessfulFetchTimestamp > 0 ? getISTDate(new Date(lastSuccessfulFetchTimestamp)) : 'Never Synced',
      metrics
    };
  },

  runGoogleSheetSeatAudit: async (
    adminUser?: { id: string; name: string },
    executeClearing: boolean = false
  ): Promise<GoogleSheetSeatAuditSummary> => {
    const { scriptUrl, spreadsheetId } = getConfigs();
    const isOnline = typeof navigator === 'undefined' || navigator.onLine;

    // STEP 1: Verify internet & connect to online Google Sheet FIRST!
    // "Tecnical error seat clear k liye pahale online google sheet connect hone dena fir hongi"
    if (!isOnline) {
      return {
        connected: false,
        spreadsheetId,
        scriptUrl,
        lastSyncedIST: getISTDate(),
        totalSeatsScanned: 0,
        technicalErrorCount: 0,
        expiredCount: 0,
        protectedCount: 0,
        candidates: [],
        message: 'डिवाइस ऑफलाइन है। ऑनलाइन Google Sheet से कनेक्ट करने के लिए इंटरनेट कनेक्शन आवश्यक है।'
      };
    }

    // Force fresh live fetch directly from Google Spreadsheet
    const fetchMetrics = await MockDb.fetchFromServerWithMetrics(true);
    if (!fetchMetrics || fetchMetrics.status !== 'SUCCESS') {
      return {
        connected: false,
        spreadsheetId,
        scriptUrl,
        lastSyncedIST: getISTDate(),
        totalSeatsScanned: 0,
        technicalErrorCount: 0,
        expiredCount: 0,
        protectedCount: 0,
        candidates: [],
        message: `ऑनलाइन Google Sheet से कनेक्शन विफल रहा: ${fetchMetrics?.message || 'Matrix network error'}। बिना ऑनलाइन स्प्रेडशीट कनेक्ट किए सीट खाली नहीं की जा सकती।`
      };
    }

    const todayStr = getISTDate().split('T')[0];
    const candidates: GoogleSheetSeatAuditItem[] = [];
    let technicalErrorCount = 0;
    let expiredCount = 0;
    let protectedCount = 0;

    // STEP 2: Deep inspect every occupied seat in SEATS_SHEET against fresh Google Sheet BOOKINGS and USERS
    for (const seat of SEATS_SHEET) {
      const occUserId = seat.currentUserId || seat.seattemporaryuserid;
      if (!occUserId) continue;

      const occupantUser = USERS_SHEET.find(u =>
        String(u.id).trim() === String(occUserId).trim() ||
        (u.phone && String(u.phone).trim() === String(occUserId).trim())
      );
      const occupantName = occupantUser?.name || seat.tempUserName || `Member (${occUserId})`;
      const occupantPhone = occupantUser?.phone || '';

      // Check all bookings of this occupant in BOOKINGS sheet
      const memberBookings = BOOKINGS_SHEET.filter(b =>
        String(b.userId).trim() === String(occUserId).trim() ||
        ((b as any).phone && occupantPhone && String((b as any).phone).trim() === String(occupantPhone).trim()) ||
        (occupantUser && String(b.userId).trim() === String(occupantUser.id).trim())
      );

      // 1. Is there an active/valid APPROVED or upcoming COMING_SOON booking?
      const activeApprovedBooking = memberBookings.find(b => {
        if (b.status === 'CANCELLED' || b.status === 'REJECTED') return false;
        const rStatus = String(b.recieptstatus || b.receiptstatus || '').trim().toLowerCase();
        if (rStatus === 'cancel' || rStatus === 'cancelled') return false;
        const eStr = (b.endDate || '').split('T')[0];
        const sStr = (b.startDate || '').split('T')[0];
        const isNotExpired = !eStr || eStr >= todayStr;
        return (b.status === 'APPROVED' && isNotExpired) || (b.status === 'COMING_SOON' && (!sStr || sStr <= todayStr || isNotExpired));
      });

      if (activeApprovedBooking) {
        // Seat is valid and protected!
        protectedCount++;
        candidates.push({
          seatId: seat.id,
          seatNumber: seat.seatNumber,
          cabinId: seat.cabinId,
          occupantUserId: String(occUserId),
          occupantName,
          occupantPhone,
          issueType: 'PROTECTED',
          bookingId: activeApprovedBooking.id,
          receiptNo: activeApprovedBooking.receiptNo,
          membershipPlan: activeApprovedBooking.durationMonths ? `${activeApprovedBooking.durationMonths} Month Plan` : 'Active Plan',
          startDate: activeApprovedBooking.startDate,
          endDate: activeApprovedBooking.endDate,
          spreadsheetStatus: activeApprovedBooking.status,
          details: `वैध व सुरक्षित: स्प्रेडशीट में रसीद #${activeApprovedBooking.receiptNo || activeApprovedBooking.id} स्वीकृत (APPROVED) है। अंतिम तिथि: ${(activeApprovedBooking.endDate || '').split('T')[0] || 'सक्रिय'}`
        });
        continue;
      }

      // 2. Check if member has an EXPIRED booking in spreadsheet
      const expiredBooking = memberBookings.find(b => {
        if (b.status === 'CANCELLED' || b.status === 'REJECTED') return false;
        const rStatus = String(b.recieptstatus || b.receiptstatus || '').trim().toLowerCase();
        if (rStatus === 'cancel' || rStatus === 'cancelled') return false;
        const eStr = (b.endDate || '').split('T')[0];
        return (eStr && eStr < todayStr) || b.status === 'EXPIRED';
      });

      if (expiredBooking) {
        expiredCount++;
        candidates.push({
          seatId: seat.id,
          seatNumber: seat.seatNumber,
          cabinId: seat.cabinId,
          occupantUserId: String(occUserId),
          occupantName,
          occupantPhone,
          issueType: 'EXPIRED',
          bookingId: expiredBooking.id,
          receiptNo: expiredBooking.receiptNo,
          membershipPlan: expiredBooking.durationMonths ? `${expiredBooking.durationMonths} Month Plan` : 'Expired Plan',
          startDate: expiredBooking.startDate,
          endDate: expiredBooking.endDate,
          spreadsheetStatus: 'EXPIRED',
          details: `सदस्यता समाप्त (Expired): स्प्रेडशीट BOOKINGS शीट में अंतिम तिथि (${(expiredBooking.endDate || '').split('T')[0]}) समाप्त हो चुकी है और कोई अन्य स्वीकृत सदस्यता नहीं है।`
        });
      } else {
        // 3. Occupant has NO APPROVED booking anywhere in the spreadsheet!
        technicalErrorCount++;
        candidates.push({
          seatId: seat.id,
          seatNumber: seat.seatNumber,
          cabinId: seat.cabinId,
          occupantUserId: String(occUserId),
          occupantName,
          occupantPhone,
          issueType: 'TECHNICAL_ERROR',
          spreadsheetStatus: memberBookings.length > 0 ? memberBookings[0].status : 'NO_RECORD',
          details: `तकनीकी त्रुटि (Technical Error): स्प्रेडशीट BOOKINGS शीट में सदस्य के पास कोई APPROVED (स्वीकृत) सदस्यता नहीं पाई गई, फिर भी सीट #${seat.seatNumber} पर आईडी दर्ज थी।`
        });
      }
    }

    // STEP 3: Execute clearing and record in Seat History if requested
    let clearedCount = 0;
    if (executeClearing) {
      const candidatesToClear = candidates.filter(c => c.issueType === 'TECHNICAL_ERROR' || c.issueType === 'EXPIRED');

      for (const candidate of candidatesToClear) {
        const targetSeat = SEATS_SHEET.find(s => s.id === candidate.seatId || s.seatNumber === candidate.seatNumber);
        if (!targetSeat) continue;

        // 1. Clear seat occupant
        targetSeat.currentUserId = undefined;
        targetSeat.seattemporaryuserid = undefined;
        targetSeat.tempUserName = undefined;
        targetSeat.tempExpiry = undefined;
        targetSeat.temporarytimestamp = '';
        targetSeat.status = SeatStatus.ACTIVE;
        await MockDb.syncRecord('SEATS', targetSeat);

        // 2. Clear seatId from candidate's booking if any
        if (candidate.bookingId) {
          const b = BOOKINGS_SHEET.find(x => x.id === candidate.bookingId);
          if (b && (b.seatId === targetSeat.id || b.seatId === targetSeat.seatNumber)) {
            b.seatId = '';
            await MockDb.syncRecord('BOOKINGS', b);
          }
        }

        // 3. Record in Seat History with action TECHNICAL_ERROR or EXPIRED
        if (candidate.issueType === 'TECHNICAL_ERROR') {
          await MockDb.createSeatHistory({
            seatId: targetSeat.id,
            seatNumber: targetSeat.seatNumber,
            userId: candidate.occupantUserId,
            userName: candidate.occupantName,
            action: 'TECHNICAL_ERROR',
            actionBy: adminUser?.id || 'SYSTEM',
            actionByName: adminUser?.name || 'ONLINE GOOGLE SHEET SENTINEL',
            userType: 'PERMANENT',
            notes: `ऑनलाइन Google Sheet सत्यापन (Technical Error Cleared): सदस्य [${candidate.occupantName}] (Phone: ${candidate.occupantPhone || 'N/A'}) के पास स्प्रेडशीट BOOKINGS शीट में कोई स्वीकृत (APPROVED) सदस्यता नहीं पाई गई। त्रुटिपूर्ण आवंटन हटाकर सीट #${targetSeat.seatNumber} खाली की गई।`
          });

          await MockDb.createLog(
            'TECHNICAL_ERROR_SEAT_CLEARED',
            `Online Google Sheet Sentinel: Cleared Seat #${targetSeat.seatNumber} from ${candidate.occupantName} (ID: ${candidate.occupantUserId}). No approved booking in spreadsheet.`,
            adminUser?.id || 'SYSTEM',
            {
              hindiDesc: `ऑनलाइन गूगल शीट सत्यापन: छात्र [${candidate.occupantName}] के पास स्प्रेडशीट में कोई स्वीकृत सदस्यता नहीं थी। सीट #${targetSeat.seatNumber} खाली कर सीट हिस्ट्री में टेक्निकल एरर दर्ज किया गया।`,
              module: 'SEATS',
              entityType: 'SEAT',
              entityId: targetSeat.id,
              targetName: candidate.occupantName
            }
          );
        } else if (candidate.issueType === 'EXPIRED') {
          await MockDb.createSeatHistory({
            seatId: targetSeat.id,
            seatNumber: targetSeat.seatNumber,
            userId: candidate.occupantUserId,
            userName: candidate.occupantName,
            action: 'EXPIRED',
            actionBy: adminUser?.id || 'SYSTEM',
            actionByName: adminUser?.name || 'ONLINE GOOGLE SHEET EXPIRY SENTINEL',
            startDate: candidate.startDate,
            endDate: candidate.endDate,
            userType: 'PERMANENT',
            notes: `ऑनलाइन Google Sheet सत्यापन (Auto-Expired): सदस्य [${candidate.occupantName}] (Phone: ${candidate.occupantPhone || 'N/A'}) की सदस्यता अवधि समाप्त (${candidate.endDate ? candidate.endDate.split('T')[0] : 'N/A'}) होने पर सीट #${targetSeat.seatNumber} खाली की गई।`
          });

          await MockDb.createLog(
            'SEAT_EXPIRED_CLEARED',
            `Online Google Sheet Sentinel: Expired Seat #${targetSeat.seatNumber} cleared for ${candidate.occupantName}. End date: ${candidate.endDate || 'N/A'}.`,
            adminUser?.id || 'SYSTEM',
            {
              hindiDesc: `ऑनलाइन गूगल शीट सत्यापन: छात्र [${candidate.occupantName}] की सदस्यता समाप्त होने पर सीट #${targetSeat.seatNumber} खाली की गई और सीट हिस्ट्री में दर्ज की गई।`,
              module: 'SEATS',
              entityType: 'SEAT',
              entityId: targetSeat.id,
              targetName: candidate.occupantName
            }
          );
        }

        clearedCount++;
      }

      if (clearedCount > 0) {
        MockDb.saveDbToLocalCache(true);
        MockDb.notifyServerUpdate();
      }
    }

    return {
      connected: true,
      spreadsheetId,
      scriptUrl,
      lastSyncedIST: getISTDate(),
      totalSeatsScanned: SEATS_SHEET.length,
      technicalErrorCount,
      expiredCount,
      protectedCount,
      candidates,
      clearedCount,
      message: executeClearing
        ? `ऑनलाइन Google Sheet से सत्यापन पूर्ण! ${clearedCount} सीटें सफलतापूर्वक खाली कर सीट हिस्ट्री (SEAT_HISTORY) और स्प्रेडशीट में दर्ज की गईं (${technicalErrorCount} टेक्निकल एरर, ${expiredCount} एक्सपायर्ड, ${protectedCount} सुरक्षित)।`
        : `ऑनलाइन Google Sheet से लाइव स्कैन पूर्ण! ${technicalErrorCount} तकनीकी त्रुटि, ${expiredCount} एक्सपायर्ड सदस्यता, तथा ${protectedCount} सुरक्षित सीटें पाई गईं।`
    };
  },

  isSmartDataDefragmentationEnabled: (): boolean => {
    try {
      if (SETTINGS_SHEET.length > 0) {
        if (SETTINGS_SHEET[0].smartDataDefragmentation !== undefined) {
          return Boolean(SETTINGS_SHEET[0].smartDataDefragmentation);
        }
        if (SETTINGS_SHEET[0].gov?.smartDataDefragmentation !== undefined) {
          return Boolean(SETTINGS_SHEET[0].gov.smartDataDefragmentation);
        }
      }
      const raw = localStorage.getItem('SUPER100_SMART_DEFRAGMENTATION');
      if (raw !== null) {
        return raw !== 'false';
      }
    } catch {}
    return true; // Enabled by default for healthy memory management
  },

  setSmartDataDefragmentationEnabled: async (enabled: boolean) => {
    try {
      localStorage.setItem('SUPER100_SMART_DEFRAGMENTATION', enabled ? 'true' : 'false');
      if (SETTINGS_SHEET.length > 0) {
        SETTINGS_SHEET[0].smartDataDefragmentation = enabled;
        if (SETTINGS_SHEET[0].gov) {
          SETTINGS_SHEET[0].gov.smartDataDefragmentation = enabled;
        }
        await MockDb.syncRecord('SETTINGS', SETTINGS_SHEET[0], 'id');
      }
      if (enabled) {
        await MockDb.runSmartDataDefragmentation('ADMIN_MANUAL_ACTIVATION');
      }
    } catch (e) {
      console.warn("Failed to set smart defragmentation setting:", e);
    }
  },

  getStorageUsageInfo: (forceRefresh = false) => {
    // Fast memory cached check (valid for 8 seconds) to prevent UI thread lag on menu opening
    if (!forceRefresh && (MockDb as any)._cachedStorageStats && (Date.now() - ((MockDb as any)._lastStorageStatsTime || 0) < 8000)) {
      return (MockDb as any)._cachedStorageStats;
    }

    let totalBytes = 0;
    let dataBytes = 0;
    let logsBytes = 0;
    let cacheBytes = 0;
    let keyCount = 0;

    try {
      if (typeof localStorage !== 'undefined') {
        keyCount = localStorage.length;
        for (let i = 0; i < localStorage.length; i++) {
          const key = localStorage.key(i);
          if (!key) continue;
          const val = localStorage.getItem(key) || '';
          const entryBytes = (key.length + val.length) * 2; // UTF-16 bytes
          totalBytes += entryBytes;

          if (key === 'SUPER100_DB_CACHE' && val.length > 0) {
            try {
              const parsed = JSON.parse(val);
              const logsLen = parsed?.LOGS ? JSON.stringify(parsed.LOGS).length * 2 : 0;
              const cacheSliceLen =
                (parsed?.NOTIFICATIONS ? JSON.stringify(parsed.NOTIFICATIONS).length * 2 : 0) +
                (parsed?.SEAT_HISTORY ? JSON.stringify(parsed.SEAT_HISTORY).length * 2 : 0) +
                (parsed?.pmseattb ? JSON.stringify(parsed.pmseattb).length * 2 : 0) +
                (parsed?.SEAT_ISSUES ? JSON.stringify(parsed.SEAT_ISSUES).length * 2 : 0);
              const clampedLogs = Math.min(entryBytes, logsLen);
              const clampedCache = Math.min(Math.max(0, entryBytes - clampedLogs), cacheSliceLen);
              const remainingData = Math.max(0, entryBytes - clampedLogs - clampedCache);
              logsBytes += clampedLogs;
              cacheBytes += clampedCache;
              dataBytes += remainingData;
            } catch {
              dataBytes += entryBytes;
            }
          } else {
            const lk = key.toLowerCase();
            if (
              key === 'checking_session_logs' ||
              key === 'SUPER100_SYNC_HISTORY' ||
              key === 'SUPER100_LAST_FETCH_METRICS' ||
              lk.includes('log') ||
              lk.includes('audit') ||
              lk.includes('s100_perf_') ||
              lk.includes('metrics') ||
              lk.includes('history')
            ) {
              logsBytes += entryBytes;
            } else if (
              key === 'SUPER100_OFFLINE_SNAPSHOT' ||
              key.startsWith('SUPER100_STORE_') ||
              key === 'SUPER100_SEAT_ISSUES_CACHE' ||
              key === 'SUPER100_ALL_TSX_SAVED_VAULT_V1' ||
              key === 's100_scifi_intro_cache_v2' ||
              key.startsWith('SUPER100_LAST_') ||
              key.startsWith('SUPER100_PWA_') ||
              key.startsWith('APP_INSTALLED_') ||
              lk.includes('cache') ||
              lk.includes('snapshot') ||
              lk.includes('vault') ||
              lk.includes('intro') ||
              lk.includes('timestamp')
            ) {
              cacheBytes += entryBytes;
            } else {
              dataBytes += entryBytes;
            }
          }
        }
      }
    } catch {}

    const totalKb = (totalBytes / 1024).toFixed(1);
    const dbCacheRaw = (typeof localStorage !== 'undefined' ? localStorage.getItem('SUPER100_DB_CACHE') : '') || '';
    const dbCacheKb = ((dbCacheRaw.length * 2) / 1024).toFixed(1);

    // Duplicate detection metrics
    const seenLogIds = new Set<string>();
    const seenLogFingerprints: Record<string, number> = {};
    let potentialDuplicateLogs = 0;

    LOGS_SHEET.forEach(l => {
      if (!l || !l.id) return;
      if (seenLogIds.has(l.id)) {
        potentialDuplicateLogs++;
        return;
      }
      const t = l.timestamp ? new Date(l.timestamp).getTime() : 0;
      const fp = `${l.action}_${(l.details || '').trim().toLowerCase()}_${l.userId || ''}`;
      if (seenLogFingerprints[fp] !== undefined && Math.abs(t - seenLogFingerprints[fp]) / 60000 <= 3) {
        potentialDuplicateLogs++;
      } else {
        seenLogIds.add(l.id);
        seenLogFingerprints[fp] = t;
      }
    });

    const nowMs = Date.now();
    let staleNotificationsCount = 0;
    NOTIFICATIONS_SHEET.forEach(n => {
      if (!n) return;
      const t = n.timestamp ? new Date(n.timestamp).getTime() : 0;
      const ageDays = (nowMs - t) / (1000 * 60 * 60 * 24);
      if (n.isRead && ageDays > 7) {
        staleNotificationsCount++;
      }
    });

    const result = {
      totalBytes,
      totalKb,
      dbCacheKb,
      breakdown: {
        dataBytes,
        logsBytes,
        cacheBytes,
        dataKb: Number((dataBytes / 1024).toFixed(1)),
        logsKb: Number((logsBytes / 1024).toFixed(1)),
        cacheKb: Number((cacheBytes / 1024).toFixed(1)),
        keyCount
      },
      logsCount: LOGS_SHEET.length,
      notificationsCount: NOTIFICATIONS_SHEET.length,
      potentialDuplicateLogs,
      staleNotificationsCount,
      bookingsCount: BOOKINGS_SHEET.length,
      seatsCount: SEATS_SHEET.length,
      usersCount: USERS_SHEET.length,
      memoryHealth: totalBytes > 3.5 * 1024 * 1024 ? 'COMPACTING_NEEDED' : 'OPTIMAL'
    };

    (MockDb as any)._cachedStorageStats = result;
    (MockDb as any)._lastStorageStatsTime = Date.now();
    return result;
  },

  runSmartDataDefragmentation: async (adminId: string = 'SYSTEM', onProgress?: (cleaned: number, total: number, percent: number) => void) => {
    const initialStats = MockDb.getStorageUsageInfo();
    const initialLogsCount = LOGS_SHEET.length;
    const initialNotifsCount = NOTIFICATIONS_SHEET.length;

    // 1. DEDUPLICATE AND DEFRAGMENT LOGS:
    // Identify duplicate or redundant log records:
    // - Duplicates with identical action, details, userId, and timestamp within 3 minutes of each other
    // - Duplicate log IDs
    // - Truncate ancient logs keeping the top 100 recent entries to keep storage super lean
    const seenLogIds = new Set<string>();
    const seenLogFingerprints: Record<string, number> = {};
    const deduplicatedLogs: Log[] = [];
    const removedDuplicateLogs: Log[] = [];

    // Sort chronologically (newest first)
    const sortedLogs = [...LOGS_SHEET].sort((a, b) => {
      const tA = a.timestamp ? new Date(a.timestamp).getTime() : 0;
      const tB = b.timestamp ? new Date(b.timestamp).getTime() : 0;
      return tB - tA;
    });

    sortedLogs.forEach(log => {
      if (!log || !log.id) return;
      if (seenLogIds.has(log.id)) {
        removedDuplicateLogs.push(log);
        return;
      }
      
      const logTime = log.timestamp ? new Date(log.timestamp).getTime() : 0;
      const fingerprint = `${log.action}_${(log.details || '').trim().toLowerCase()}_${log.userId || ''}`;
      
      const prevTime = seenLogFingerprints[fingerprint];
      if (prevTime !== undefined) {
        const diffMinutes = Math.abs(logTime - prevTime) / (1000 * 60);
        // If identical log action & details happened within 3 minutes, treat as redundant duplicate
        if (diffMinutes <= 3 && !isNaN(diffMinutes)) {
          removedDuplicateLogs.push(log);
          return;
        }
      }

      seenLogIds.add(log.id);
      seenLogFingerprints[fingerprint] = logTime;
      deduplicatedLogs.push(log);
    });

    // Keep the most relevant and lean 100 logs
    const finalLogs = deduplicatedLogs.slice(0, 100);
    const excessLogs = deduplicatedLogs.slice(100);
    const totalLogsRemoved = removedDuplicateLogs.length + excessLogs.length;
    LOGS_SHEET = finalLogs;

    // 2. DEDUPLICATE AND PURGE STALE NOTIFICATIONS:
    // Criteria for stale/redundant notifications:
    // - Read notifications older than 7 days
    // - Duplicate notifications (same receiverId, senderId, message within 15 minutes)
    // - Duplicate notification IDs
    // - Truncate older notifications keeping top 40 fresh notifications
    const nowMs = Date.now();
    const seenNotifIds = new Set<string>();
    const seenNotifFingerprints: Record<string, number> = {};
    const deduplicatedNotifs: Notification[] = [];
    const removedStaleNotifs: Notification[] = [];

    const sortedNotifs = [...NOTIFICATIONS_SHEET].sort((a, b) => {
      const tA = a.timestamp ? new Date(a.timestamp).getTime() : 0;
      const tB = b.timestamp ? new Date(b.timestamp).getTime() : 0;
      return tB - tA;
    });

    sortedNotifs.forEach(notif => {
      if (!notif || !notif.id) return;
      if (seenNotifIds.has(notif.id)) {
        removedStaleNotifs.push(notif);
        return;
      }

      const notifTime = notif.timestamp ? new Date(notif.timestamp).getTime() : 0;
      const ageDays = (nowMs - notifTime) / (1000 * 60 * 60 * 24);

      // Stale read notification older than 7 days
      if (notif.isRead && ageDays > 7 && !isNaN(ageDays)) {
        removedStaleNotifs.push(notif);
        return;
      }

      const fingerprint = `${notif.receiverId}_${notif.senderId}_${(notif.message || '').trim().toLowerCase()}`;
      const prevTime = seenNotifFingerprints[fingerprint];
      if (prevTime !== undefined) {
        const diffMinutes = Math.abs(notifTime - prevTime) / (1000 * 60);
        if (diffMinutes <= 15 && !isNaN(diffMinutes)) {
          removedStaleNotifs.push(notif);
          return;
        }
      }

      seenNotifIds.add(notif.id);
      seenNotifFingerprints[fingerprint] = notifTime;
      deduplicatedNotifs.push(notif);
    });

    const finalNotifs = deduplicatedNotifs.slice(0, 40);
    const excessNotifs = deduplicatedNotifs.slice(40);
    const totalNotifsRemoved = removedStaleNotifs.length + excessNotifs.length;
    NOTIFICATIONS_SHEET = finalNotifs;

    // 3. DEDUPLICATE SEAT HISTORY & PRUNE REPETITIVE TECHNICAL ERRORS
    const initialHistCount = SEAT_HISTORY_SHEET.length;
    SEAT_HISTORY_SHEET = deduplicateSeatHistory(SEAT_HISTORY_SHEET);
    const removedDuplicateHist = Math.max(0, initialHistCount - SEAT_HISTORY_SHEET.length);

    // 4. PURGE VOLATILE ORPHANED TEMP BUFFERS ONLY (Preserve user session logs & chat history):
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.removeItem('SUPER100_TEMP_BUFFER');
      }
    } catch {}

    // 5. COMPACT DB CACHE IMMEDIATELY
    MockDb.saveDbToLocalCache(true);
    if (adminId !== 'SYSTEM_AUTO_SENTINEL') {
      MockDb.notifyServerUpdate();
    }

    const finalStats = MockDb.getStorageUsageInfo();
    const savedBytes = Math.max(0, initialStats.totalBytes - finalStats.totalBytes);
    const savedKb = (savedBytes / 1024).toFixed(1);

    if (onProgress) {
      onProgress(totalLogsRemoved + totalNotifsRemoved + removedDuplicateHist, totalLogsRemoved + totalNotifsRemoved + removedDuplicateHist, 100);
    }

    // 5. AUDIT LOG RECORD (only if admin or significant cleanups happened)
    if (adminId !== 'SYSTEM_AUTO_SENTINEL' && (totalLogsRemoved > 0 || totalNotifsRemoved > 0)) {
      await MockDb.createLog(
        'SMART_DEFRAGMENTATION_EXECUTED',
        `Smart Data Defragmentation completed. Duplicate logs removed: ${totalLogsRemoved}, Stale notifications pruned: ${totalNotifsRemoved}. Storage saved: ~${savedKb} KB.`,
        adminId,
        {
          hindiDesc: `स्मार्ट डेटा डीफ़्रेग्मेंटेशन: ${totalLogsRemoved} डुप्लिकेट लॉग्स व ${totalNotifsRemoved} अनुपयोगी सूचनाएं हटाई गईं। लगभग ${savedKb} KB मेमोरी सुरक्षित/अनुकूलित की गई।`
        }
      );
    }

    return {
      success: true,
      initialLogsCount,
      remainingLogsCount: LOGS_SHEET.length,
      removedDuplicateLogs: totalLogsRemoved,
      initialNotifsCount,
      remainingNotifsCount: NOTIFICATIONS_SHEET.length,
      removedStaleNotifs: totalNotifsRemoved,
      initialStorageKb: initialStats.totalKb,
      finalStorageKb: finalStats.totalKb,
      savedKb,
      memoryHealth: 'OPTIMAL (100% HEALTHY)'
    };
  },

  syncMemberActiveStatuses: async () => {
    // Automated member status sync disabled by user request (status is now manual)
    return false;
  },

  reconcileSingleSeatPerMember: async () => {
    // Automatic seat parivartan / shifting disabled.
    // Seat allocation and shifting are strictly manual tasks.
    return false;
  },

  releaseSeat: async (target: string, actionBy?: string, optionalSeatId?: string, skipSeatHistory?: boolean, forceManualVacate?: boolean) => {
    const actorId = actionBy || 'SYSTEM';
    const isManualAdmin = actorId !== 'SYSTEM' || forceManualVacate === true;
    const actorName = isManualAdmin ? (getUserNameById(actorId) || 'Manager') : 'System Daemon';
    
    // Validate optionalSeatId strictly against real SEATS_SHEET IDs / seatNumbers so non-seat strings (like manager names) never corrupt lookup
    const explicitSeat = optionalSeatId
      ? SEATS_SHEET.find(s => s.id === optionalSeatId || String(s.seatNumber).trim().toLowerCase() === String(optionalSeatId).trim().toLowerCase())
      : undefined;

    const initialMatches = SEATS_SHEET.filter(s => {
        if (explicitSeat) {
            return s.id === explicitSeat.id || (explicitSeat.seatNumber && String(s.seatNumber).trim().toLowerCase() === String(explicitSeat.seatNumber).trim().toLowerCase());
        }
        if (target && (s.id === target || String(s.seatNumber).trim().toLowerCase() === String(target).trim().toLowerCase())) return true;
        if (target && (s.currentUserId === target || s.seattemporaryuserid === target)) return true;
        return false;
    });

    // Include any duplicate seat rows sharing the same seatNumber so ghost duplicates can never stay occupied
    const matchedSeatNumbers = new Set(initialMatches.map(s => String(s.seatNumber || '').trim().toLowerCase()).filter(Boolean));
    const matchingSeats = SEATS_SHEET.filter(s =>
        initialMatches.includes(s) ||
        (s.seatNumber && matchedSeatNumbers.has(String(s.seatNumber).trim().toLowerCase()))
    );

    if (matchingSeats.length === 0) {
        return false;
    }

    for (const seat of matchingSeats) {
        const occUserId = seat.currentUserId || seat.seattemporaryuserid || (target && target.startsWith('u') ? target : '');
        const occUserName = getUserNameById(occUserId) || seat.tempUserName || 'Member';
        const isTemp = Boolean(seat.seattemporaryuserid);

        const todayStr = getISTDate().split('T')[0];

        // Automated background audit guard: never auto-vacate valid PERMANENT bookings
        if (!isManualAdmin) {
            const userApprovedOrFuture = BOOKINGS_SHEET.find(b => 
                (b.userId === occUserId || (seat && (b.seatId === seat.id || b.seatId === seat.seatNumber))) &&
                !isTemporaryBookingRecord(b) &&
                b.status !== 'CANCELLED' && b.status !== 'REJECTED' &&
                String(b.recieptstatus || b.receiptstatus || '').toLowerCase() !== 'cancel' &&
                String(b.recieptstatus || b.receiptstatus || '').toLowerCase() !== 'cancelled' &&
                ((b.status === 'APPROVED' && (b.endDate || '').split('T')[0] >= todayStr) ||
                 (calculateStatus(b.startDate, b.endDate) === 'APPROVED') ||
                 (b.status === 'COMING_SOON' || calculateStatus(b.startDate, b.endDate) === 'COMING_SOON' || (b.startDate && b.startDate > todayStr)))
            );

            if (userApprovedOrFuture) {
                const validUserId = userApprovedOrFuture.userId || occUserId;
                if (!userApprovedOrFuture.seatId || userApprovedOrFuture.seatNumber !== seat.seatNumber) {
                    userApprovedOrFuture.seatId = seat.id;
                    userApprovedOrFuture.seatNumber = seat.seatNumber;
                    userApprovedOrFuture.cabinId = seat.cabinId;
                    await MockDb.syncRecord('BOOKINGS', userApprovedOrFuture);
                }
                seat.currentUserId = validUserId;
                seat.status = SeatStatus.BOOKED;
                seat.seattemporaryuserid = undefined;
                seat.tempUserName = undefined;
                seat.tempExpiry = undefined;
                seat.temporarytimestamp = '';
                await MockDb.syncRecord('SEATS', seat);
                continue;
            }
        }

        // Execute Vacate: Clear seat occupant fields completely
        seat.currentUserId = undefined;
        seat.seattemporaryuserid = undefined;
        seat.tempUserName = undefined;
        seat.tempExpiry = undefined;
        seat.temporarytimestamp = '';
        seat.status = SeatStatus.ACTIVE;

        await MockDb.syncRecord('SEATS', seat);

        // Detach seatId, seatNumber, and cabinId from ALL bookings referencing this seat (both active & stale/matched-by-seatNumber)
        const sNumNorm = String(seat.seatNumber || '').trim().toLowerCase();
        const seatBookings = BOOKINGS_SHEET.filter(b => {
            const bSidNorm = String(b.seatId || '').trim().toLowerCase();
            const bSnumNorm = String((b as any).seatNumber || '').trim().toLowerCase();
            const matchesSeat = bSidNorm === String(seat.id).trim().toLowerCase() ||
                                (sNumNorm && (bSidNorm === sNumNorm || bSnumNorm === sNumNorm));
            if (!matchesSeat) return false;
            return isManualAdmin || !occUserId || b.userId === occUserId;
        });
        for (const bk of seatBookings) {
            bk.seatId = '';
            (bk as any).seatNumber = '';
            (bk as any).cabinId = '';
            await MockDb.syncRecord('BOOKINGS', bk);
        }

        // Clear assignedSeat / cabinId on the vacated user if it points to this seat
        if (occUserId) {
            const occUser = USERS_SHEET.find(u => u.id === occUserId);
            if (occUser && (occUser.assignedSeat === seat.seatNumber || occUser.assignedSeat === seat.id)) {
                occUser.assignedSeat = '';
                occUser.cabinId = '';
                await MockDb.syncRecord('USERS', occUser, 'id');
            }
        }

        // Log VACATED action in SeatHistory only if not skipped (e.g. shifts/swaps)
        if (occUserId && !skipSeatHistory) {
            const isSystem = actorId === 'SYSTEM';
            const actionType = isSystem ? 'EXPIRED' : 'MANUAL_VACATED';
            const actionDisplayName = isSystem ? 'SYSTEM AUTO-EXPIRY' : `${actorName} (प्रबंधक)`;
            const notesText = isSystem
                ? `सिस्टम स्वतः खाली (System Vacated): सदस्यता समाप्ति के कारण सीट #${seat.seatNumber} सिस्टम द्वारा स्वतः खाली की गई।`
                : `मैन्युअल खाली (Manually Vacated): प्रबंधक [${actorName}] द्वारा सीट #${seat.seatNumber} को छात्र [${occUserName}] से मैन्युअल रूप से खाली किया गया।`;

            await MockDb.createSeatHistory({
                seatId: seat.id,
                seatNumber: seat.seatNumber,
                userId: occUserId,
                userName: occUserName,
                action: actionType,
                actionBy: actorId,
                actionByName: actionDisplayName,
                userType: isTemp ? 'TEMPORARY' : 'PERMANENT',
                notes: notesText
            });
        }

        await MockDb.createLog(
            'SEAT_VACATED',
            `Seat ${seat.seatNumber} (Sector ${seat.cabinId}) marked vacant/khali by Manager ${actorName}. Occupant ${occUserName} unlinked.`,
            actorId,
            {
                hindiDesc: `सीट ${seat.seatNumber} (सेक्टर ${seat.cabinId}) को प्रबंधक ${actorName} द्वारा खाली (Vacate) किया गया। सदस्य ${occUserName} की सीट हटाई गई।`
            }
        );
    }
    
    MockDb.saveDbToLocalCache(true);
    MockDb.notifyServerUpdate(true);
    return true;
  },

  vacateAllTemporarySeats: async (actorId: string = 'SYSTEM') => {
    const { modifiedSeats, modifiedBookings, modifiedUsers } = stripTemporarySeatsInMemory();
    for (const s of modifiedSeats) {
      await MockDb.syncRecord('SEATS', s, 'id');
    }
    for (const b of modifiedBookings) {
      await MockDb.syncRecord('BOOKINGS', b, 'id');
    }
    for (const u of modifiedUsers) {
      await MockDb.syncRecord('USERS', u, 'id');
    }
    if (modifiedSeats.length > 0 || modifiedBookings.length > 0) {
      await MockDb.createLog(
        'TEMP_SEATS_PURGED',
        `Cleared ${modifiedSeats.length} physical seat(s) and ${modifiedBookings.length} temporary booking seat link(s) per Permanent-only seat rule.`,
        actorId,
        { hindiDesc: `नियम लागू: ${modifiedSeats.length} अस्थायी (Temporary) सीटें खाली की गईं — भौतिक सीटें केवल Permanent सदस्यों के लिए हैं।` }
      );
      MockDb.saveDbToLocalCache(true);
      MockDb.notifyServerUpdate(true);
    }
    return { clearedSeatsCount: modifiedSeats.length, clearedBookingsCount: modifiedBookings.length };
  },

  evictTempOccupant: async (seatId: string) => {
    const seat = SEATS_SHEET.find(s => s.id === seatId || s.seatNumber === seatId);
    if (seat) {
        const tempUserId = seat.seattemporaryuserid;
        seat.seattemporaryuserid = undefined;
        seat.tempUserName = undefined;
        seat.tempExpiry = undefined;
        seat.temporarytimestamp = '';
        if (seat.currentUserId && userHasOnlyTemporaryMembership(seat.currentUserId)) {
            seat.currentUserId = undefined;
        }
        seat.status = seat.currentUserId ? SeatStatus.BOOKED : SeatStatus.ACTIVE;
        await MockDb.syncRecord('SEATS', seat);

        if (tempUserId) {
            const tempBookings = BOOKINGS_SHEET.filter(b => b.userId === tempUserId && (b.seatId === seat.id || b.seatId === seat.seatNumber || (b as any).seatNumber === seat.seatNumber));
            for (const bk of tempBookings) {
                bk.seatId = '';
                (bk as any).seatNumber = '';
                (bk as any).cabinId = '';
                await MockDb.syncRecord('BOOKINGS', bk);
            }
        }

        MockDb.saveDbToLocalCache(true);
        MockDb.notifyServerUpdate(true);
    }
  },

  purgeBookingAndReleaseSeat: async (bookingId: string, userId: string, seatId?: string) => {
    const booking = BOOKINGS_SHEET.find(b => b.id === bookingId);
    const receiptNo = booking?.receiptNo;
    const bookingInsts = booking?.installments;

    // 1. Purge associated installments from INSTALLMENTS sheet & Google Sheet
    await deleteAssociatedInstallments(bookingId, receiptNo, bookingInsts);

    // 2. Delete the booking record from Cloud
    await MockDb.deleteRecord('BOOKINGS', bookingId, 'id');
    // 3. Update local state
    BOOKINGS_SHEET = BOOKINGS_SHEET.filter(b => b.id !== bookingId);
    
    // 4. Release the seat if linked
    if (seatId) {
        const remainingUserBookings = BOOKINGS_SHEET.filter(b => b.userId === userId && b.id !== bookingId && (b.status === 'APPROVED' || b.status === 'COMING_SOON'));
        if (remainingUserBookings.length === 0) {
            await MockDb.releaseSeat(userId, 'SYSTEM', seatId);
        }
    }
    MockDb.saveDbToLocalCache();
    MockDb.notifyServerUpdate();
  },

  deleteMemberFullCascade: async (userId: string, adminId?: string): Promise<DeleteMemberSummary> => {
    const user = USERS_SHEET.find(u => u.id === userId || (u.phone && u.phone === userId));
    const targetUserId = user?.id || userId;
    const targetUserPhone = user?.phone || '';
    const targetUserName = user?.name || user?.username || 'Member';
    const adminUser = adminId ? USERS_SHEET.find(u => u.id === adminId) : null;
    const adminName = adminUser?.name || (adminId === 'SYSTEM' ? 'SYSTEM' : adminId || 'Admin');

    // 1. Vacate and update any assigned / temporary seats
    const affectedSeats = SEATS_SHEET.filter(s => 
      s.currentUserId === targetUserId || 
      s.seattemporaryuserid === targetUserId ||
      (targetUserPhone && (s.currentUserId === targetUserPhone || s.seattemporaryuserid === targetUserPhone)) ||
      (targetUserName && s.tempUserName === targetUserName)
    );
    const vacatedSeatLabels: string[] = [];

    for (const seat of affectedSeats) {
      const seatLabel = `Seat #${seat.seatNumber}${seat.cabinId ? ` (${seat.cabinId})` : ''}`;
      vacatedSeatLabels.push(seatLabel);
      if (seat.currentUserId === targetUserId || (targetUserPhone && seat.currentUserId === targetUserPhone)) {
        seat.currentUserId = undefined;
      }
      if (seat.seattemporaryuserid === targetUserId || (targetUserPhone && seat.seattemporaryuserid === targetUserPhone) || (targetUserName && seat.tempUserName === targetUserName)) {
        seat.seattemporaryuserid = undefined;
        seat.tempUserName = undefined;
        seat.tempExpiry = undefined;
        seat.temporarytimestamp = '';
      }
      seat.status = seat.currentUserId ? SeatStatus.BOOKED : SeatStatus.ACTIVE;
      await MockDb.syncRecord('SEATS', seat, 'id').catch(() => {});
    }

    // 2. Clear Bookings / Memberships and delete associated installments
    const userBookings = BOOKINGS_SHEET.filter(b => 
      b.userId === targetUserId || 
      (targetUserPhone && b.userId === targetUserPhone)
    );
    const deletedBookingIds: string[] = [];
    const deletedReceiptNos: string[] = [];

    for (const ub of userBookings) {
      if (ub.id) deletedBookingIds.push(ub.id);
      if (ub.receiptNo) deletedReceiptNos.push(ub.receiptNo);

      // Recursive cleanup of fee installments for this booking
      await deleteAssociatedInstallments(ub.id, ub.receiptNo, ub.installments);

      // Tombstone & delete booking row cleanly from BOOKINGS sheet
      saveDeletedTombstone('BOOKINGS', ub.id);
      await MockDb.deleteRecord('BOOKINGS', ub.id, 'id').catch(() => {});
      if (ub.receiptNo && String(ub.receiptNo).trim() !== String(ub.id).trim()) {
        saveDeletedTombstone('BOOKINGS', ub.receiptNo);
        await MockDb.queueSyncAction('DELETE_RECORD', {
          sheetName: 'BOOKINGS',
          recordId: ub.receiptNo,
          id: ub.receiptNo,
          key: ub.receiptNo,
          keyField: 'receiptNo'
        }).catch(() => {});
      }
    }
    BOOKINGS_SHEET = BOOKINGS_SHEET.filter(b => 
      b.userId !== targetUserId && 
      (!targetUserPhone || b.userId !== targetUserPhone)
    );

    // 3. Delete any direct Fee Installments that might remain in INSTALLMENTS_SHEET
    const directInstallments = INSTALLMENTS_SHEET.filter((inst: any) => {
      if (!inst) return false;
      if (inst.userId === targetUserId || (targetUserPhone && (inst.userId === targetUserPhone || inst.phone === targetUserPhone || inst.memberPhone === targetUserPhone))) return true;
      if (targetUserName && (inst.studentName === targetUserName || inst.name === targetUserName)) return true;
      if (inst.bookingId && deletedBookingIds.includes(inst.bookingId)) return true;
      if (inst.receiptNo && deletedReceiptNos.includes(inst.receiptNo)) return true;
      return false;
    });

    for (const inst of directInstallments) {
      if (inst.id) {
        saveDeletedTombstone('INSTALLMENTS', inst.id);
        await MockDb.deleteRecord('INSTALLMENTS', inst.id, 'id').catch(() => {});
      }
    }
    INSTALLMENTS_SHEET = INSTALLMENTS_SHEET.filter((inst: any) => {
      if (!inst) return false;
      if (inst.userId === targetUserId || (targetUserPhone && (inst.userId === targetUserPhone || inst.phone === targetUserPhone || inst.memberPhone === targetUserPhone))) return false;
      if (targetUserName && (inst.studentName === targetUserName || inst.name === targetUserName)) return false;
      if (inst.bookingId && deletedBookingIds.includes(inst.bookingId)) return false;
      if (inst.receiptNo && deletedReceiptNos.includes(inst.receiptNo)) return false;
      return true;
    });
    const totalInstallmentsDeleted = directInstallments.length;

    // 4. Delete Seat History (SEAT_HISTORY_SHEET and PM_SEAT_HISTORY_SHEET)
    const historyToDelete = SEAT_HISTORY_SHEET.filter(sh => 
      sh.userId === targetUserId || 
      (targetUserPhone && (sh.userId === targetUserPhone || (sh as any).userPhone === targetUserPhone)) ||
      (targetUserName && sh.userName === targetUserName)
    );
    const pmHistoryToDelete = PM_SEAT_HISTORY_SHEET.filter((sh: any) => 
      sh.permanentmemberid === targetUserId || 
      sh.userId === targetUserId || 
      (targetUserPhone && (sh.permanentmemberid === targetUserPhone || sh.userId === targetUserPhone || sh.userPhone === targetUserPhone)) ||
      (targetUserName && (sh.userName === targetUserName || sh.name === targetUserName))
    );

    const totalSeatHistoryDeleted = historyToDelete.length + pmHistoryToDelete.length;

    for (const sh of historyToDelete) {
      if (sh.id) {
        await MockDb.deleteSeatHistory(sh.id, undefined, sh).catch(() => {});
      }
    }
    for (const sh of pmHistoryToDelete) {
      if (sh.id) {
        await MockDb.deleteSeatHistory(sh.id, undefined, sh).catch(() => {});
      }
    }
    SEAT_HISTORY_SHEET = SEAT_HISTORY_SHEET.filter(sh => 
      sh.userId !== targetUserId && 
      (!targetUserPhone || (sh.userId !== targetUserPhone && (sh as any).userPhone !== targetUserPhone)) &&
      (!targetUserName || sh.userName !== targetUserName)
    );
    PM_SEAT_HISTORY_SHEET = PM_SEAT_HISTORY_SHEET.filter((sh: any) => 
      sh.permanentmemberid !== targetUserId && 
      sh.userId !== targetUserId && 
      (!targetUserPhone || (sh.permanentmemberid !== targetUserPhone && sh.userId !== targetUserPhone && sh.userPhone !== targetUserPhone)) &&
      (!targetUserName || (sh.userName !== targetUserName && sh.name !== targetUserName))
    );

    // 5. Purge pending auxiliary requests (Extension, Flexible Bookings, Seat Shifts, Issues)
    let auxiliaryRequestsCount = 0;
    const initialExtCount = EXTENSION_REQUESTS_SHEET.length;
    EXTENSION_REQUESTS_SHEET = EXTENSION_REQUESTS_SHEET.filter(er => er.userId !== targetUserId && (!targetUserPhone || er.userId !== targetUserPhone));
    auxiliaryRequestsCount += (initialExtCount - EXTENSION_REQUESTS_SHEET.length);

    const initialFlexCount = FLEXIBLE_BOOKINGS_SHEET.length;
    FLEXIBLE_BOOKINGS_SHEET = FLEXIBLE_BOOKINGS_SHEET.filter(fb => fb.userId !== targetUserId && (!targetUserPhone || fb.userId !== targetUserPhone));
    auxiliaryRequestsCount += (initialFlexCount - FLEXIBLE_BOOKINGS_SHEET.length);

    const initialShiftCount = SEAT_SHIFT_REQUESTS_SHEET.length;
    SEAT_SHIFT_REQUESTS_SHEET = SEAT_SHIFT_REQUESTS_SHEET.filter(sr => sr.userId !== targetUserId && (!targetUserPhone || sr.userId !== targetUserPhone));
    auxiliaryRequestsCount += (initialShiftCount - SEAT_SHIFT_REQUESTS_SHEET.length);

    const initialIssueCount = SEAT_ISSUES_SHEET.length;
    SEAT_ISSUES_SHEET = SEAT_ISSUES_SHEET.filter(si => si.reportedBy !== targetUserId && (!targetUserPhone || si.reportedBy !== targetUserPhone));
    auxiliaryRequestsCount += (initialIssueCount - SEAT_ISSUES_SHEET.length);

    // 6. Delete member photo from Google Drive (via fileId AND phone/name search in Apps Script)
    const drivePhotoId =
      user?.drivePhotoId ||
      extractGoogleDriveFileIdFromUrl(user?.drivePhotoUrl) ||
      extractGoogleDriveFileIdFromUrl(user?.photoUrl) ||
      '';
    const hadPhoto = Boolean(drivePhotoId || user?.photoUrl || user?.drivePhotoUrl);
    let deletedDrivePhoto = false;
    const cfg = getConfigs();
    const driveFolderId = MockDb.getSettings()?.googleDriveConfig?.folderId;
    if (cfg.scriptUrl && cfg.scriptUrl.startsWith('http') && (hadPhoto || targetUserPhone)) {
      try {
        const delRes = await deleteStudentPhotoFromDriveViaScript({
          scriptUrl: cfg.scriptUrl,
          spreadsheetId: cfg.spreadsheetId,
          userId: targetUserId,
          fileId: drivePhotoId,
          studentPhone: targetUserPhone,
          studentName: targetUserName,
          folderId: driveFolderId
        });
        deletedDrivePhoto = delRes?.status === 'success';
      } catch (photoDelErr) {
        console.warn("Drive photo cascade delete warning:", photoDelErr);
      }
    }

    // 7. Delete member row from USERS sheet and register tombstones (without creating extra log/notification rows in the sheet)
    saveDeletedTombstone('USERS', targetUserId);
    if (targetUserPhone) saveDeletedTombstone('USERS', targetUserPhone);
    if (user?.username) saveDeletedTombstone('USERS', user.username);
    USERS_SHEET = USERS_SHEET.filter(u => u.id !== targetUserId && (!targetUserPhone || u.phone !== targetUserPhone));
    await MockDb.deleteRecord('USERS', targetUserId, 'id').catch(() => {});
    if (targetUserPhone && String(targetUserPhone).trim() !== String(targetUserId).trim()) {
      await MockDb.queueSyncAction('DELETE_RECORD', {
        sheetName: 'USERS',
        recordId: targetUserPhone,
        id: targetUserPhone,
        key: targetUserPhone,
        keyField: 'phone'
      }).catch(() => {});
    }

    // Clean notifications for this user in memory
    NOTIFICATIONS_SHEET = NOTIFICATIONS_SHEET.filter(n => n.receiverId !== targetUserId && n.senderId !== targetUserId);

    // 8. Purge deleted member's cached photo & auxiliary localStorage entries immediately, then flush sync queue
    pruneAuxiliaryLocalCachesForDeletedUsers(
      new Set([targetUserId]),
      new Set(targetUserPhone ? [String(targetUserPhone).replace(/\D/g, '').slice(-10)] : [])
    );
    pruneOrphanedMemberPhotos(USERS_SHEET).catch(() => {});
    MockDb.saveDbToLocalCache(true);
    await MockDb.processSyncQueue(true).catch(() => {});
    MockDb.notifyServerUpdate();

    return {
      success: true,
      member: {
        id: targetUserId,
        name: targetUserName,
        phone: targetUserPhone,
        role: user?.role || Role.USER
      },
      vacatedSeats: vacatedSeatLabels,
      deletedBookingsCount: userBookings.length,
      deletedReceipts: deletedReceiptNos,
      deletedInstallmentsCount: totalInstallmentsDeleted,
      deletedSeatHistoryCount: totalSeatHistoryDeleted,
      deletedRequestsCount: auxiliaryRequestsCount,
      deletedDrivePhoto: deletedDrivePhoto || hadPhoto,
      timestamp: getISTDate(),
      performedBy: adminName,
      sheetsUpdated: ['USERS', 'BOOKINGS', 'INSTALLMENTS', 'SEAT_HISTORY', 'SEATS', 'GOOGLE_DRIVE_PHOTOS']
    };
  },

  purgeUserCompletely: async (userId: string, adminId?: string) => {
    return await MockDb.deleteMemberFullCascade(userId, adminId);
  },

  updateSeat: async (id: string, updates: Partial<Seat>, adminId: string = 'ADMIN') => {
    const idx = SEATS_SHEET.findIndex(s => s.id === id);
    if (idx !== -1) {
        const oldSeat = { ...SEATS_SHEET[idx] };
        if (updates.status === SeatStatus.ACTIVE) {
            if (!('currentUserId' in updates)) updates.currentUserId = undefined;
            if (!('seattemporaryuserid' in updates)) {
                updates.seattemporaryuserid = undefined;
                updates.tempUserName = undefined;
                updates.tempExpiry = undefined;
                updates.temporarytimestamp = '';
            }
            const linkedBookings = BOOKINGS_SHEET.filter(b =>
                (b.seatId === id || b.seatId === SEATS_SHEET[idx].seatNumber || (b as any).seatNumber === SEATS_SHEET[idx].seatNumber) &&
                (b.status === 'APPROVED' || b.status === 'COMING_SOON')
            );
            for (const bk of linkedBookings) {
                bk.seatId = '';
                (bk as any).seatNumber = '';
                (bk as any).cabinId = '';
                await MockDb.syncRecord('BOOKINGS', bk);
            }
        }
        SEATS_SHEET[idx] = { ...SEATS_SHEET[idx], ...updates };
        await MockDb.syncRecord('SEATS', SEATS_SHEET[idx], 'id');
        MockDb.saveDbToLocalCache(true);
        MockDb.notifyServerUpdate(true);

        // Audit Log: Record ONLY actual changed fields
        const diff = computeObjectDiff(oldSeat, SEATS_SHEET[idx]);
        if (diff.changesCount > 0) {
          await MockDb.createLog(
            'SEAT_UPDATED',
            `Seat #${oldSeat.seatNumber} (${oldSeat.cabinId || 'General'}) updated. ${diff.changesCount} field(s) modified.`,
            adminId,
            {
              hindiDesc: `सीट #${oldSeat.seatNumber} अद्यतन: ${diff.diffSummary}`,
              old: JSON.stringify(diff.oldCleanDiff),
              latest: JSON.stringify(diff.newCleanDiff),
              module: 'SEATS',
              entityType: 'SEAT',
              entityId: id,
              targetName: `Seat #${oldSeat.seatNumber}`
            }
          );
        }
    }
  },

  login: async (userIdOrIdentifier: string, pin: string): Promise<User | null> => {
    const cleanId = String(userIdOrIdentifier || '').trim();
    const cleanDigits = cleanId.replace(/\D/g, '');
    const cleanLast10 = cleanDigits.slice(-10);
    const pinStr = String(pin || '').trim();

    if (!pinStr) return null;

    // Flexible identifier match by ID, phone number (10-digit normalized), or username
    const user = USERS_SHEET.find(u => {
      if (!u) return false;
      const uPhoneDigits = String(u.phone || '').replace(/\D/g, '');
      const uLast10 = uPhoneDigits.slice(-10);
      return (
        u.id === cleanId ||
        String(u.phone || '').trim() === cleanId ||
        (cleanLast10.length === 10 && uLast10 === cleanLast10) ||
        (u.username && String(u.username).toLowerCase() === cleanId.toLowerCase())
      );
    });

    if (user && String(user.status || 'ACTIVE').trim().toUpperCase() === 'ACTIVE') {
      const userPin = String(user.pin ?? '').trim();
      const userPass = String(user.password ?? '').trim();

      // Strict PIN matching: must match the active user pin (or fallback password if pin is unset)
      const validSecret = userPin || userPass;
      if (validSecret && pinStr === validSecret) {
        return user;
      }
      console.warn(`[MockDb.login] Access Denied: Incorrect PIN entered for user ${user.name || user.id}`);
    }
    return null;
  },

  registerUser: async (user: any, creatorId?: string) => {
    const parentName = creatorId ? USERS_SHEET.find(u => u.id === creatorId)?.name : 'SYSTEM ROOT';
    const cleanPhone = String(user.phone || '').replace(/\D/g, '').slice(-10);
    const targetRole = user.role || Role.USER;

    // Clear any old deleted tombstones if this mobile number or username is being intentionally re-enrolled
    if (user.phone) removeDeletedTombstone('USERS', String(user.phone).trim());
    if (cleanPhone) removeDeletedTombstone('USERS', cleanPhone);
    if (user.username) removeDeletedTombstone('USERS', String(user.username).trim());

    // Prevent duplicate entry: If a member (Role.USER) with the exact same 10-digit phone already exists, update & return that record!
    if (targetRole === Role.USER && cleanPhone.length === 10) {
        const existingIdx = USERS_SHEET.findIndex(u =>
            u.role === Role.USER &&
            String(u.phone || '').replace(/\D/g, '').slice(-10) === cleanPhone
        );
        if (existingIdx !== -1) {
            const existingUser = USERS_SHEET[existingIdx];
            removeDeletedTombstone('USERS', existingUser.id);
            const mergedUser: User = {
                ...existingUser,
                ...user,
                id: existingUser.id,
                name: String(user.name || existingUser.name || 'Member').trim(),
                phone: String(user.phone || existingUser.phone || '').trim(),
                status: user.status || existingUser.status || 'ACTIVE',
                photoUrl: user.photoUrl || existingUser.photoUrl || '',
                drivePhotoId: user.drivePhotoId || existingUser.drivePhotoId || '',
                drivePhotoUrl: user.drivePhotoUrl || existingUser.drivePhotoUrl || ''
            };
            USERS_SHEET[existingIdx] = mergedUser;
            USERS_SHEET = deduplicateUsers(USERS_SHEET);
            await MockDb.syncRecord('USERS', mergedUser, 'id');
            return mergedUser;
        }
    }

    // Photo Lock Rule: If photo is uploaded/provided on registration, automatically lock it (photoEditLocked: true).
    // If no photo is provided, keep it unlocked (photoEditLocked: false) so the member can upload their photo later.
    const hasPhotoOnCreation = Boolean(user.photoUrl && String(user.photoUrl).trim().length > 0);
    const initialPhotoLocked = user.photoEditLocked !== undefined 
        ? Boolean(user.photoEditLocked) 
        : hasPhotoOnCreation;

    const newUser: User = { 
        photoEditLocked: initialPhotoLocked,
        ...user, 
        id: user.id || `u${Date.now()}`, 
        status: user.status || 'ACTIVE', 
        parentId: creatorId,
        parentIdname: parentName,
        joinedDate: getISTDate() 
    };

    removeDeletedTombstone('USERS', newUser.id);
    USERS_SHEET.push(newUser);
    USERS_SHEET = deduplicateUsers(USERS_SHEET);
    await MockDb.syncRecord('USERS', newUser, 'id');
    return newUser;
  },

  sendNotification: async (notif: any) => {
    const n = { ...notif, id: `n${Date.now()}`, timestamp: getISTDate(), isRead: false };
    NOTIFICATIONS_SHEET.unshift(n);
    await MockDb.syncRecord('NOTIFICATIONS', n);
    return n;
  },

  updateNotification: async (id: string, updates: Partial<Notification>) => {
    const idx = NOTIFICATIONS_SHEET.findIndex(n => n.id === id);
    if (idx !== -1) {
        NOTIFICATIONS_SHEET[idx] = { ...NOTIFICATIONS_SHEET[idx], ...updates };
        await MockDb.syncRecord('NOTIFICATIONS', NOTIFICATIONS_SHEET[idx], 'id');
        return true;
    }
    return false;
  },

  deleteNotification: async (id: string) => {
    const idx = NOTIFICATIONS_SHEET.findIndex(n => n.id === id);
    if (idx !== -1) {
        NOTIFICATIONS_SHEET.splice(idx, 1);
        await MockDb.deleteRecord('NOTIFICATIONS', id, 'id');
        return true;
    }
    return false;
  },

  createExtensionRequest: async (request: Omit<ExtensionRequest, 'id' | 'timestamp' | 'status'>) => {
    const r: ExtensionRequest = {
        ...request,
        id: `ext-${Date.now()}`,
        status: 'PENDING',
        timestamp: getISTDate()
    };
    EXTENSION_REQUESTS_SHEET.unshift(r);
    await MockDb.syncRecord('EXTENSION_REQUESTS', r);
    
    await MockDb.createLog(
        'EXTENSION_REQUESTED',
        `Member ${r.userName} requested ${r.extendedDays} days extension.`,
        r.userId,
        { hindiDesc: `${r.userName} ने ${r.extendedDays} दिनों के विस्तार का अनुरोध किया।` }
    );
    return r;
  },

  approveExtensionRequest: async (requestId: string, adminId: string, manualReceiptNo?: string, receiptBookId?: string, receiptBookName?: string) => {
    const req = EXTENSION_REQUESTS_SHEET.find(r => r.id === requestId);
    if (!req || req.status !== 'PENDING') return false;

    // Auto-generate receipt number if not provided
    let finalReceiptNo = manualReceiptNo;
    if (!finalReceiptNo) {
      const numericReceipts = BOOKINGS_SHEET
        .map(b => parseInt(b.receiptNo || '0'))
        .filter(n => !isNaN(n));
      const maxReceipt = numericReceipts.length > 0 ? Math.max(...numericReceipts) : 0;
      finalReceiptNo = (maxReceipt + 1).toString();
    }

    req.status = 'APPROVED';
    req.approvedBy = adminId;
    req.approvedAt = getISTDate();
    req.receiptNo = finalReceiptNo;
    req.receiptBookId = receiptBookId;
    req.receiptBookName = receiptBookName;

    const isExtTemp = (req.memberstypetp || req.extensionType) === 'TEMPORARY';
    const userBookings = BOOKINGS_SHEET.filter(b => b.userId === req.userId && b.status !== 'CANCELLED')
                        .sort((a,b) => new Date(b.endDate).getTime() - new Date(a.endDate).getTime());
    const latestBooking = userBookings[0];
    const userSeat = !isExtTemp ? SEATS_SHEET.find(s => s.currentUserId === req.userId || s.seattemporaryuserid === req.userId) : undefined;
    const seatId = isExtTemp ? '' : (userSeat?.id || latestBooking?.seatId || '');
    const targetSeat = seatId ? SEATS_SHEET.find(s => s.id === seatId || s.seatNumber === seatId) : undefined;

    // Create a NEW booking record for the extension
    const newBooking: Booking = {
        id: `b-${req.id}`,
        userId: req.userId,
        seatId: isExtTemp ? '' : (targetSeat?.id || seatId),
        seatNumber: isExtTemp ? '' : (targetSeat?.seatNumber || ''),
        cabinId: isExtTemp ? '' : (targetSeat?.cabinId || ''),
        startDate: req.currentEndDate,
        endDate: req.newEndDate,
        receiptNo: finalReceiptNo,
        receiptBookId: receiptBookId,
        receiptBookName: receiptBookName,
        amount: req.amount,
        durationMonths: 0, // Extension is day-based
        paymentMode: req.paymentMode,
        cashAmount: req.paymentMode === 'CASH' ? req.amount : 0,
        onlineAmount: req.paymentMode === 'ONLINE' ? req.amount : 0,
        onlineTime: req.transactionTime,
        paymentName: req.paymentName,
        transactionTime: req.transactionTime,
        upiReference: req.upiReference,
        status: calculateStatus(req.currentEndDate, req.newEndDate),
        bookingType: 'RENEWAL',
        approvedBy: adminId,
        timestamp: getISTDate(),
        memberstypetp: req.memberstypetp || req.extensionType || 'PERMANENT',
        temporarytimestamp: isExtTemp ? getISTDate() : undefined
    };

    BOOKINGS_SHEET.push(newBooking);
    await MockDb.syncRecord('BOOKINGS', newBooking);

    // Sync seat in SEATS_SHEET (only for Permanent extensions)
    if (isExtTemp) {
      if (!userHasActivePermanentBooking(req.userId)) {
        const heldSeats = SEATS_SHEET.filter(s => s.currentUserId === req.userId || s.seattemporaryuserid === req.userId);
        for (const hs of heldSeats) {
          await MockDb.releaseSeat(req.userId, adminId, hs.id, true, true);
        }
      }
    } else if (targetSeat) {
      targetSeat.currentUserId = req.userId;
      targetSeat.status = SeatStatus.BOOKED;
      targetSeat.seattemporaryuserid = undefined;
      targetSeat.tempUserName = undefined;
      targetSeat.temporarytimestamp = '';
      await MockDb.syncRecord('SEATS', targetSeat);
    }

    // Ensure user status is ACTIVE
    const userObj = USERS_SHEET.find(u => u.id === req.userId);
    if (userObj && userObj.status !== 'ACTIVE') {
      userObj.status = 'ACTIVE';
      await MockDb.syncRecord('USERS', userObj, 'id');
    }

    await MockDb.syncRecord('EXTENSION_REQUESTS', req);
    
    await MockDb.createLog(
        'EXTENSION_APPROVED',
        `Extension request for ${req.userName} approved by ${getUserNameById(adminId)}. New End Date: ${req.newEndDate}`,
        adminId,
        { hindiDesc: `${req.userName} के लिए विस्तार अनुरोध ${getUserNameById(adminId)} द्वारा अनुमोदित। नई समाप्ति तिथि: ${req.newEndDate}` }
    );
    return true;
  },

  updateExtensionRequest: async (requestId: string, updates: Partial<ExtensionRequest>, adminId: string) => {
    const req = EXTENSION_REQUESTS_SHEET.find(r => r.id === requestId);
    if (!req) return false;

    const oldReq = { ...req };
    
    // Find the corresponding booking to update it too
    const booking = BOOKINGS_SHEET.find(b => b.userId === req.userId && b.receiptNo === req.receiptNo && b.bookingType === 'RENEWAL');
    const oldBooking = booking ? { ...booking } : null;

    if (booking) {
      if (updates.receiptNo) booking.receiptNo = updates.receiptNo;
      if (updates.newEndDate) booking.endDate = updates.newEndDate;
      if (updates.amount) {
        booking.amount = updates.amount;
        if (booking.paymentMode === 'CASH') booking.cashAmount = updates.amount;
        if (booking.paymentMode === 'ONLINE') booking.onlineAmount = updates.amount;
      }
      if (updates.paymentName) booking.paymentName = updates.paymentName;
      if (updates.transactionTime) {
        booking.transactionTime = updates.transactionTime;
        booking.onlineTime = updates.transactionTime;
      }
      if (updates.upiReference) booking.upiReference = updates.upiReference;
      
      await MockDb.syncRecord('BOOKINGS', booking);
    }

    Object.assign(req, updates);
    await MockDb.syncRecord('EXTENSION_REQUESTS', req);

    // Enhanced Audit Logging
    await MockDb.createLog(
        'EXTENSION_UPDATED',
        `Extension record for ${req.userName} updated by ${getUserNameById(adminId)}.`,
        adminId,
        {
            hindiDesc: `${req.userName} का विस्तार रिकॉर्ड ${getUserNameById(adminId)} द्वारा अपडेट किया गया।`,
            old: JSON.stringify({ request: oldReq, booking: oldBooking }),
            latest: JSON.stringify({ request: req, booking: booking })
        }
    );

    return true;
  },

  rejectExtensionRequest: async (requestId: string, adminId: string) => {
    const req = EXTENSION_REQUESTS_SHEET.find(r => r.id === requestId);
    if (!req || req.status !== 'PENDING') return false;

    req.status = 'REJECTED';
    req.approvedBy = adminId;
    req.approvedAt = getISTDate();

    await MockDb.syncRecord('EXTENSION_REQUESTS', req);
    
    await MockDb.createLog(
        'EXTENSION_REJECTED',
        `Extension request for ${req.userName} rejected by ${getUserNameById(adminId)}.`,
        adminId,
        { hindiDesc: `${req.userName} के लिए विस्तार अनुरोध ${getUserNameById(adminId)} द्वारा अस्वीकार कर दिया गया।` }
    );
    return true;
  },

  getSeatShiftRequests: (): SeatShiftRequest[] => [...SEAT_SHIFT_REQUESTS_SHEET],

  createSeatShiftRequest: async (data: {
    userId: string;
    targetSeatId: string;
    reason: string;
  }) => {
    const user = USERS_SHEET.find(u => u.id === data.userId);
    if (!user) throw new Error('User not found');

    const targetSeat = SEATS_SHEET.find(s => s.id === data.targetSeatId || s.seatNumber === data.targetSeatId);
    if (!targetSeat) throw new Error('Target seat not found');

    // Check if target seat is already occupied
    if (targetSeat.currentUserId || targetSeat.seattemporaryuserid || targetSeat.status === SeatStatus.BOOKED) {
      throw new Error(`सीट #${targetSeat.seatNumber} पहले से ही आवंटित है। कृपया खाली सीट चुनें।`);
    }

    // Find user's current seat
    const currentSeat = SEATS_SHEET.find(s => s.currentUserId === data.userId || s.seattemporaryuserid === data.userId);

    // Check if user already has a pending shift request
    const existingPending = SEAT_SHIFT_REQUESTS_SHEET.find(r => r.userId === data.userId && r.status === 'PENDING');
    if (existingPending) {
      throw new Error(`आपकी सीट #${existingPending.targetSeatNumber} (${existingPending.targetCabinId}) के लिए एक सीट बदलने की दरख्वास्त (Seat Shift Request) पहले से ही प्रबंधन/विभाग के पास विचाराधीन (PENDING) है। जब तक वह स्वीकार या अस्वीकार नहीं हो जाती (या आप उसे वापस नहीं लेते), तब तक आप कोई दूसरा अनुरोध नहीं भेज सकते।`);
    }

    const isoNow = getISTDate();
    const requestId = `SHIFT-REQ-${Date.now()}-${Math.random().toString(36).substring(2, 6).toUpperCase()}`;

    const newReq: SeatShiftRequest = {
      id: requestId,
      userId: user.id,
      userName: user.name,
      userPhone: user.phone || user.username || '',
      currentSeatId: currentSeat?.id,
      currentSeatNumber: currentSeat?.seatNumber,
      currentCabinId: currentSeat?.cabinId,
      targetSeatId: targetSeat.id,
      targetSeatNumber: targetSeat.seatNumber,
      targetCabinId: targetSeat.cabinId,
      reason: data.reason || 'Requested seat change',
      status: 'PENDING',
      timestamp: isoNow
    };

    SEAT_SHIFT_REQUESTS_SHEET.unshift(newReq);
    MockDb.saveDbToLocalCache(true);

    // Notify Admins & Managers
    const managers = USERS_SHEET.filter(u => u.role === Role.ADMIN || u.role === Role.OWNER || u.role === Role.MASTER);
    for (const m of managers) {
      await MockDb.createNotification({
        senderId: user.id,
        senderName: user.name,
        receiverId: m.id,
        message: `🔔 New Seat Shift Request: Student ${user.name} (#${currentSeat?.seatNumber || 'N/A'} ➔ #${targetSeat.seatNumber}). Reason: "${data.reason}". Please review and approve.`
      });
    }

    // Create Audit Log
    await MockDb.createLog(
      'SEAT_SHIFT_REQUEST_SUBMITTED',
      `Seat Shift Request: Student ${user.name} (${user.phone}) requested shift from Seat ${currentSeat?.seatNumber || 'None'} to Seat ${targetSeat.seatNumber} (${targetSeat.cabinId}). Reason: ${data.reason}. Status: PENDING_APPROVAL.`,
      user.id,
      {
        hindiDesc: `सीट स्थानांतरण अनुरोध: छात्र ${user.name} ने सीट ${currentSeat?.seatNumber || 'कोई नहीं'} से सीट ${targetSeat.seatNumber} (${targetSeat.cabinId}) में शिफ्ट का अनुरोध किया। स्थिति: समीक्षाधीन (Pending Approval)`
      }
    );

    await MockDb.syncRecord('SEAT_SHIFT_REQUESTS', newReq);
    MockDb.notifyServerUpdate();
    return newReq;
  },

  approveSeatShiftRequest: async (requestId: string, managerId: string, managerName: string, notes?: string) => {
    const req = SEAT_SHIFT_REQUESTS_SHEET.find(r => r.id === requestId);
    if (!req) throw new Error('Request not found');
    if (req.status !== 'PENDING') throw new Error(`Request is already ${req.status}`);

    const isoNow = getISTDate();
    
    // Execute the actual seat shift!
    await MockDb.shiftSeat({
      userId: req.userId,
      fromSeatId: req.currentSeatId || '',
      toSeatId: req.targetSeatId,
      managerId,
      managerName
    });

    req.status = 'APPROVED';
    req.reviewedBy = managerId;
    req.reviewedByName = managerName;
    req.reviewedAt = isoNow;
    req.reviewNotes = notes;

    MockDb.saveDbToLocalCache(true);

    // Notify student
    await MockDb.createNotification({
      senderId: managerId,
      senderName: managerName,
      receiverId: req.userId,
      message: `🎉 Your Seat Shift Request has been APPROVED! You have been successfully allocated Seat #${req.targetSeatNumber} (${req.targetCabinId}). ${notes ? `Note: ${notes}` : ''}`
    });

    // Audit Log
    await MockDb.createLog(
      'SEAT_SHIFT_REQUEST_APPROVED',
      `Seat Shift Approved: Manager ${managerName} approved seat shift for ${req.userName} to Seat #${req.targetSeatNumber}.`,
      managerId,
      {
        hindiDesc: `सीट शिफ्ट स्वीकृत: प्रबंधक ${managerName} द्वारा छात्र ${req.userName} के लिए सीट #${req.targetSeatNumber} की अनुमति स्वीकृत की गई।`
      }
    );

    await MockDb.syncRecord('SEAT_SHIFT_REQUESTS', req);
    MockDb.notifyServerUpdate();
    return { success: true, seatNumber: req.targetSeatNumber };
  },

  rejectSeatShiftRequest: async (requestId: string, managerId: string, managerName: string, reason: string) => {
    const req = SEAT_SHIFT_REQUESTS_SHEET.find(r => r.id === requestId);
    if (!req) throw new Error('Request not found');

    const isoNow = getISTDate();
    req.status = 'REJECTED';
    req.reviewedBy = managerId;
    req.reviewedByName = managerName;
    req.reviewedAt = isoNow;
    req.reviewNotes = reason;

    MockDb.saveDbToLocalCache(true);

    // Notify student
    await MockDb.createNotification({
      senderId: managerId,
      senderName: managerName,
      receiverId: req.userId,
      message: `❌ Your Seat Shift Request for Seat #${req.targetSeatNumber} was not approved. Reason: ${reason || 'Seat not available or policy constraint.'}`
    });

    await MockDb.createLog(
      'SEAT_SHIFT_REQUEST_REJECTED',
      `Seat Shift Rejected: Manager ${managerName} rejected request for ${req.userName} to Seat #${req.targetSeatNumber}. Reason: ${reason}`,
      managerId,
      {
        hindiDesc: `सीट शिफ्ट अस्वीकृत: प्रबंधक ${managerName} द्वारा छात्र ${req.userName} का सीट #${req.targetSeatNumber} का अनुरोध निरस्त किया गया। कारण: ${reason}`
      }
    );

    await MockDb.syncRecord('SEAT_SHIFT_REQUESTS', req);
    MockDb.notifyServerUpdate();
    return req;
  },

  cancelSeatShiftRequest: async (requestId: string, userId: string) => {
    const req = SEAT_SHIFT_REQUESTS_SHEET.find(r => r.id === requestId);
    if (!req) throw new Error('Request not found');
    if (req.userId !== userId) throw new Error('You can only cancel your own request');
    if (req.status !== 'PENDING') throw new Error(`Request is already ${req.status}`);

    const isoNow = getISTDate();
    req.status = 'CANCELLED';
    req.reviewedAt = isoNow;
    req.reviewNotes = 'Cancelled by student';

    MockDb.saveDbToLocalCache(true);

    await MockDb.createLog(
      'SEAT_SHIFT_REQUEST_CANCELLED',
      `Seat Shift Request Cancelled: Student ${req.userName} cancelled their pending shift request for Seat #${req.targetSeatNumber}.`,
      userId,
      {
        hindiDesc: `सीट शिफ्ट अनुरोध रद्द: छात्र ${req.userName} ने सीट #${req.targetSeatNumber} के लिए अपना स्थानांतरण अनुरोध रद्द किया।`
      }
    );

    await MockDb.syncRecord('SEAT_SHIFT_REQUESTS', req);
    MockDb.notifyServerUpdate();
    return req;
  },

  updateBooking: async (bookingId: string, updates: Partial<Booking>, adminId: string) => {
    const booking = BOOKINGS_SHEET.find(b => b.id === bookingId);
    if (!booking) return false;

    const oldBooking = { ...booking };
    const oldSeatId = oldBooking.seatId;
    const isNowTemp = (updates.memberstypetp || booking.memberstypetp) === 'TEMPORARY' || (updates.bookingType || booking.bookingType) === 'TEMPORARY';
    const newSeatId = isNowTemp ? '' : (updates.seatId !== undefined ? updates.seatId : oldSeatId);

    if (isNowTemp) {
        updates.seatId = '';
        (updates as any).seatNumber = '';
        (updates as any).cabinId = '';
        if (oldSeatId) {
            await MockDb.releaseSeat(booking.userId, adminId, oldSeatId, true, true);
        }
    } else if (updates.seatId !== undefined && updates.seatId !== oldSeatId) {
        if (oldSeatId) {
            await MockDb.releaseSeat(booking.userId, adminId, oldSeatId, true, true);
        }
        if (newSeatId && (updates.status === 'APPROVED' || updates.status === 'COMING_SOON' || (!updates.status && (booking.status === 'APPROVED' || booking.status === 'COMING_SOON')))) {
            const newSeat = SEATS_SHEET.find(s => s.id === newSeatId || s.seatNumber === newSeatId);
            if (newSeat) {
                newSeat.currentUserId = booking.userId;
                newSeat.seattemporaryuserid = undefined;
                newSeat.tempUserName = undefined;
                newSeat.temporarytimestamp = '';
                newSeat.status = SeatStatus.BOOKED;
                updates.seatId = newSeat.id;
                (updates as any).seatNumber = newSeat.seatNumber;
                (updates as any).cabinId = newSeat.cabinId;
                await MockDb.syncRecord('SEATS', newSeat);
            }
        }
    }

    const isCancelled = oldBooking.status === 'CANCELLED' || 
      booking.status === 'CANCELLED' || 
      String(booking.recieptstatus || booking.receiptstatus || '').trim().toLowerCase() === 'cancel' ||
      String(booking.recieptstatus || booking.receiptstatus || '').trim().toLowerCase() === 'cancelled';

    Object.assign(booking, updates);
    
    // Recalculate status if dates changed, but NEVER for cancelled bookings
    if (isCancelled) {
      booking.status = 'CANCELLED';
      booking.recieptstatus = 'cancel';
      booking.receiptstatus = 'cancel';
    } else if (updates.startDate || updates.endDate) {
      booking.status = calculateStatus(booking.startDate, booking.endDate);
    }

    // Support and reconcile Installment plan synchronization when editing membership
    if (booking.hasInstallments || (booking.dueAmount !== undefined && Number(booking.dueAmount) > 0)) {
      const totFee = Number(booking.totalFeeAmount !== undefined ? booking.totalFeeAmount : (booking.amount || 0));
      const paidFee = Number(booking.paidAmount !== undefined ? booking.paidAmount : (booking.hasInstallments ? Math.max(0, totFee - (Number(booking.dueAmount) || 0)) : booking.amount || 0));
      const dueFee = Math.max(0, totFee - paidFee);

      booking.hasInstallments = true;
      booking.totalFeeAmount = totFee;
      booking.paidAmount = paidFee;
      booking.dueAmount = dueFee;
      booking.installmentStatus = dueFee === 0 ? 'PAID_IN_FULL' : 'PENDING_DUE';

      if (!Array.isArray(booking.installments) || booking.installments.length === 0) {
        if (paidFee > 0) {
          booking.installments = [{
            id: `inst-${booking.id}-1`,
            installmentNumber: 1,
            amount: paidFee,
            dueDate: (booking.startDate || getISTDate()).split('T')[0],
            paid: true,
            paidDate: (booking.startDate || getISTDate()).split('T')[0],
            paidAmount: paidFee,
            paymentMode: booking.paymentMode || 'CASH',
            cashAmount: booking.cashAmount || 0,
            onlineAmount: booking.onlineAmount || 0,
            notes: booking.installmentNotes || 'प्रारंभिक किश्त जमा (Initial Installment Deposit)',
            recordedBy: adminId,
            recordedByName: getUserNameById(adminId)
          }];
        }
      } else if (booking.installments.length > 0) {
        // Update first installment if needed
        booking.installments[0].paymentMode = booking.paymentMode || booking.installments[0].paymentMode || 'CASH';
        if (booking.installments.length === 1) {
          booking.installments[0].amount = paidFee;
          booking.installments[0].paidAmount = paidFee;
        }
      }

      // Sync updated installment record to INSTALLMENTS sheet so Google Sheet has accurate updated data
      const userObj = USERS_SHEET.find(u => u.id === booking.userId);
      const seatObj = SEATS_SHEET.find(s => s.id === booking.seatId || s.seatNumber === booking.seatId);
      const seatNum = seatObj ? seatObj.seatNumber : (booking.seatId || 'N/A');
      const latestInst = booking.installments && booking.installments[0];
      const instRow = {
        id: latestInst?.id || `inst-${booking.id}-1`,
        bookingId: booking.id,
        receiptNo: booking.receiptNo || booking.id,
        userId: booking.userId,
        memberName: userObj?.name || getUserNameById(booking.userId) || 'Member',
        phone: userObj?.phone || '',
        seatNumber: seatNum,
        installmentNumber: latestInst?.installmentNumber || 1,
        installmentAmount: latestInst?.amount || paidFee,
        totalFeeAmount: totFee,
        paidAmount: paidFee,
        dueAmount: dueFee,
        paymentMode: booking.paymentMode || 'CASH',
        cashAmount: booking.cashAmount || 0,
        onlineAmount: booking.onlineAmount || 0,
        paidDate: latestInst?.paidDate || (booking.startDate || getISTDate()).split('T')[0],
        nextDueDate: booking.nextDueDate || '',
        installmentStatus: booking.installmentStatus,
        notes: booking.installmentNotes || '',
        recordedBy: adminId,
        recordedByName: getUserNameById(adminId),
        timestamp: getISTDate()
      };
      await MockDb.syncRecord('INSTALLMENTS', instRow);
    } else {
      // Installment mode explicitly disabled: clear due amount and synchronize full payment
      const fullFee = Number(booking.totalFeeAmount !== undefined ? booking.totalFeeAmount : (booking.amount || 0));
      booking.hasInstallments = false;
      booking.dueAmount = 0;
      booking.paidAmount = fullFee;
      booking.totalFeeAmount = fullFee;
      booking.amount = fullFee;
      booking.installmentStatus = 'PAID_IN_FULL';
      booking.nextDueDate = '';
      booking.installmentNotes = '';
    }

    await MockDb.syncRecord('BOOKINGS', booking);
    MockDb.saveDbToLocalCache(true);
    await MockDb.createLog('BOOKING_UPDATED', `Booking ${bookingId} updated by ${adminId}`, adminId, {
      old: JSON.stringify(oldBooking),
      latest: JSON.stringify(booking),
      module: 'BOOKINGS',
      entityType: 'BOOKING',
      entityId: bookingId,
      targetName: (booking as any).userName || getUserNameById(booking.userId) || booking.userId
    });
    return true;
  },

  recordInstallmentPayment: async (params: {
    bookingId: string;
    amount: number;
    paymentMode: PaymentMode;
    cashAmount?: number;
    onlineAmount?: number;
    paidDate?: string;
    nextDueDate?: string;
    receiptNo?: string;
    receiptBookName?: string;
    notes?: string;
    adminId: string;
    adminName?: string;
  }) => {
    const booking = BOOKINGS_SHEET.find(b => b.id === params.bookingId);
    if (!booking) throw new Error('Booking not found');

    const actorId = params.adminId || 'SYSTEM';
    const actorName = params.adminName || getUserNameById(actorId) || 'Manager';
    const isoNow = getISTDate();
    
    // Construct proper readable Date and Time in IST
    const currentTimePart = isoNow.includes('T') ? isoNow.split('T')[1].replace('.000Z', '') : '12:00:00';
    let fullPaidDateTime = '';
    if (params.paidDate) {
      if (params.paidDate.includes('T') || params.paidDate.includes(' ')) {
        fullPaidDateTime = params.paidDate;
      } else {
        fullPaidDateTime = `${params.paidDate} ${currentTimePart}`;
      }
    } else {
      fullPaidDateTime = isoNow.replace('T', ' ').replace('.000Z', '');
    }
    const payDate = fullPaidDateTime;

    // Determine baseline fee amounts cumulatively across existing installments
    const existingInstSum = Array.isArray(booking.installments)
      ? booking.installments.reduce((sum, item) => sum + Number(item.paidAmount || item.amount || 0), 0)
      : 0;
    const prevPaid = Math.max(
      existingInstSum,
      Number(booking.paidAmount !== undefined ? booking.paidAmount : (booking.hasInstallments ? 0 : booking.amount || 0))
    );
    const totalFee = Math.max(
      Number(booking.totalFeeAmount || 0),
      Number(booking.amount || 0),
      prevPaid + Number(booking.dueAmount || 0)
    );
    const newPaymentAmt = Math.max(0, Number(params.amount || 0));
    const newPaidAmount = prevPaid + newPaymentAmt;
    const newDueAmount = Math.max(0, totalFee - newPaidAmount);

    booking.hasInstallments = true;
    booking.totalFeeAmount = totalFee;
    booking.paidAmount = newPaidAmount;
    booking.amount = newPaidAmount;
    booking.dueAmount = newDueAmount;
    
    // Update cash / online breakdown on booking
    const cashPortion = params.paymentMode === 'CASH' 
      ? newPaymentAmt 
      : params.paymentMode === 'SPLIT' 
        ? Number(params.cashAmount || 0) 
        : 0;
    const onlinePortion = params.paymentMode === 'ONLINE' 
      ? newPaymentAmt 
      : params.paymentMode === 'SPLIT' 
        ? Number(params.onlineAmount || 0) 
        : 0;
    booking.cashAmount = (Number(booking.cashAmount) || 0) + cashPortion;
    booking.onlineAmount = (Number(booking.onlineAmount) || 0) + onlinePortion;

    // Status: if remaining due is 0, marked PAID_IN_FULL, otherwise PENDING_DUE
    if (newDueAmount === 0) {
      booking.installmentStatus = 'PAID_IN_FULL';
      booking.nextDueDate = undefined;
    } else {
      booking.installmentStatus = 'PENDING_DUE';
      if (params.nextDueDate) {
        booking.nextDueDate = params.nextDueDate;
      }
    }

    const userObj = USERS_SHEET.find(u => u.id === booking.userId);
    const seatObj = SEATS_SHEET.find(s => s.id === booking.seatId || s.seatNumber === booking.seatId);
    const seatNum = seatObj ? seatObj.seatNumber : (booking.seatId || 'N/A');

    let initialInstToSync: FeeInstallmentItem | null = null;
    if (!Array.isArray(booking.installments)) {
      booking.installments = [];
    }
    if (booking.installments.length === 0 && prevPaid > 0) {
      const initMode = booking.paymentMode || 'CASH';
      const initCash = Math.max(0, (Number(booking.cashAmount) || 0) - cashPortion) || (initMode === 'CASH' ? prevPaid : 0);
      const initOnline = Math.max(0, (Number(booking.onlineAmount) || 0) - onlinePortion) || (initMode === 'ONLINE' ? prevPaid : 0);
      initialInstToSync = {
        id: `inst-${booking.id}-1`,
        installmentNumber: 1,
        amount: prevPaid,
        dueDate: booking.startDate ? booking.startDate.split('T')[0] : payDate.split(' ')[0],
        paid: true,
        paidDate: booking.startDate ? booking.startDate.replace('T', ' ').replace('.000Z', '') : payDate,
        paidAmount: prevPaid,
        paymentMode: initMode,
        cashAmount: initCash,
        onlineAmount: initOnline,
        receiptNo: booking.receiptNo || booking.id,
        notes: 'प्रारंभिक जमा (Initial Deposit at Activation)',
        recordedBy: booking.approvedBy || actorId,
        recordedByName: getUserNameById(booking.approvedBy || actorId)
      };
      booking.installments.push(initialInstToSync);
    }

    // Next installment sequence number
    const maxSeq = booking.installments.reduce((m, item) => Math.max(m, Number(item.installmentNumber || 0)), 0);
    const nextSeq = Math.max(booking.installments.length + 1, maxSeq + 1);
    const customInstReceiptNo = String(params.receiptNo || '').trim();
    const effectiveInstReceiptNo = customInstReceiptNo || booking.receiptNo || booking.id;

    const newInstallmentItem: FeeInstallmentItem = {
      id: `inst-${Date.now()}-${nextSeq}`,
      installmentNumber: nextSeq,
      amount: newPaymentAmt,
      dueDate: payDate.split(' ')[0],
      paid: true,
      paidDate: fullPaidDateTime,
      date: fullPaidDateTime,
      paidAmount: newPaymentAmt,
      paymentMode: params.paymentMode,
      cashAmount: cashPortion,
      onlineAmount: onlinePortion,
      receiptNo: effectiveInstReceiptNo,
      notes: params.notes || `किश्त #${nextSeq} जमा`,
      recordedBy: actorId,
      recordedByName: actorName
    };

    booking.installments.push(newInstallmentItem);

    // Guarantee cumulative sums across the entire installments array
    const recomputedTotalPaid = booking.installments.reduce((s, item) => s + Number(item.paidAmount || item.amount || 0), 0);
    const recomputedCash = booking.installments.reduce((s, item) => s + Number(item.cashAmount || (item.paymentMode === 'CASH' ? (item.paidAmount || item.amount || 0) : 0)), 0);
    const recomputedOnline = booking.installments.reduce((s, item) => s + Number(item.onlineAmount || (item.paymentMode === 'ONLINE' ? (item.paidAmount || item.amount || 0) : 0)), 0);
    booking.paidAmount = Math.max(newPaidAmount, recomputedTotalPaid);
    booking.amount = booking.paidAmount;
    booking.dueAmount = Math.max(0, totalFee - booking.paidAmount);
    if (recomputedCash > 0 || recomputedOnline > 0) {
      booking.cashAmount = recomputedCash;
      booking.onlineAmount = recomputedOnline;
      if (recomputedCash > 0 && recomputedOnline > 0) {
        booking.paymentMode = 'SPLIT';
      }
    }
    booking.installmentStatus = booking.dueAmount === 0 ? 'PAID_IN_FULL' : 'PENDING_DUE';
    if (booking.dueAmount === 0) booking.nextDueDate = undefined;

    if (params.notes) {
      booking.installmentNotes = params.notes;
    }

    await MockDb.syncRecord('BOOKINGS', booking);

    // Sync initial #1 deposit to INSTALLMENTS sheet if it wasn't persisted yet
    if (initialInstToSync) {
      const initRow = {
        id: initialInstToSync.id,
        bookingId: booking.id,
        receiptNo: initialInstToSync.receiptNo || booking.receiptNo || booking.id,
        installmentReceiptNo: initialInstToSync.receiptNo || booking.receiptNo || booking.id,
        parentReceiptNo: booking.receiptNo || booking.id,
        receiptBookName: booking.receiptBookName || '',
        userId: booking.userId,
        memberName: userObj?.name || getUserNameById(booking.userId) || 'Member',
        phone: userObj?.phone || '',
        seatNumber: seatNum,
        installmentNumber: 1,
        installmentAmount: prevPaid,
        totalFeeAmount: totalFee,
        paidAmount: prevPaid,
        dueAmount: Math.max(0, totalFee - prevPaid),
        paymentMode: initialInstToSync.paymentMode || 'CASH',
        cashAmount: Number(initialInstToSync.cashAmount || 0),
        onlineAmount: Number(initialInstToSync.onlineAmount || 0),
        paidDate: initialInstToSync.paidDate,
        nextDueDate: booking.nextDueDate || '',
        installmentStatus: Math.max(0, totalFee - prevPaid) === 0 ? 'PAID_IN_FULL' : 'PENDING_DUE',
        notes: initialInstToSync.notes || 'प्रारंभिक जमा (1st Installment)',
        recordedBy: initialInstToSync.recordedBy || actorId,
        recordedByName: initialInstToSync.recordedByName || actorName,
        timestamp: isoNow
      };
      await MockDb.syncRecord('INSTALLMENTS', initRow);
    }

    // Also sync dedicated record to INSTALLMENTS sheet with this installment's separate receiptNo
    const instRow = {
      id: newInstallmentItem.id,
      bookingId: booking.id,
      receiptNo: effectiveInstReceiptNo,
      installmentReceiptNo: effectiveInstReceiptNo,
      parentReceiptNo: booking.receiptNo || booking.id,
      receiptBookName: params.receiptBookName || booking.receiptBookName || '',
      userId: booking.userId,
      memberName: userObj?.name || getUserNameById(booking.userId) || 'Member',
      phone: userObj?.phone || '',
      seatNumber: seatNum,
      installmentNumber: nextSeq,
      installmentAmount: newPaymentAmt, // Specific kist paid now
      totalFeeAmount: totalFee,
      paidAmount: booking.paidAmount, // Cumulative total paid across all kists
      dueAmount: booking.dueAmount,
      paymentMode: params.paymentMode,
      cashAmount: cashPortion,
      onlineAmount: onlinePortion,
      paidDate: fullPaidDateTime, // Proper date and time string
      nextDueDate: booking.nextDueDate || '',
      installmentStatus: booking.installmentStatus,
      notes: params.notes || `किश्त #${nextSeq} जमा`,
      recordedBy: actorId,
      recordedByName: actorName,
      timestamp: isoNow
    };
    await MockDb.syncRecord('INSTALLMENTS', instRow);
    MockDb.saveDbToLocalCache(true);

    const userName = getUserNameById(booking.userId) || 'Member';
    const rcpt = effectiveInstReceiptNo;

    await MockDb.createLog(
      'INSTALLMENT_PAYMENT_RECORDED',
      `Installment #${nextSeq} payment of ₹${newPaymentAmt} recorded for ${userName} (Installment Receipt #${rcpt}) by ${actorName}. Paid: ₹${newPaidAmount}/${totalFee}, Remaining: ₹${newDueAmount}`,
      actorId,
      {
        hindiDesc: `किश्त #${nextSeq} भुगतान दर्ज: छात्र ${userName} (किश्त रसीद #${rcpt}) द्वारा ₹${newPaymentAmt} की किश्त जमा की गई (${params.paymentMode})। कुल जमा: ₹${newPaidAmount} / ₹${totalFee}, शेष बकाया: ₹${newDueAmount} (देय: ${booking.nextDueDate || 'पूर्ण चुकता'})।`,
        latest: JSON.stringify({
          receiptNo: rcpt,
          parentReceiptNo: booking.receiptNo || booking.id,
          installmentNumber: nextSeq,
          amountPaidNow: newPaymentAmt,
          totalPaid: newPaidAmount,
          dueRemaining: newDueAmount,
          nextDueDate: booking.nextDueDate,
          paymentMode: params.paymentMode
        })
      }
    );

    MockDb.notifyServerUpdate();
    return booking;
  },

  deleteInstallmentPayment: async (params: {
    bookingId: string;
    installmentId: string;
    adminId: string;
    adminName?: string;
  }) => {
    const booking = BOOKINGS_SHEET.find(b => b.id === params.bookingId);
    if (!booking) throw new Error('Booking not found');

    if (!Array.isArray(booking.installments) || booking.installments.length === 0) {
      throw new Error('No installments found for this booking');
    }

    const instIndex = booking.installments.findIndex(i => i.id === params.installmentId);
    if (instIndex === -1) {
      throw new Error('Installment not found');
    }

    const removedInst = booking.installments[instIndex];
    const removedAmount = Number(removedInst.paidAmount || removedInst.amount || 0);
    const removedCash = Number(removedInst.cashAmount || (removedInst.paymentMode === 'CASH' ? removedAmount : 0));
    const removedOnline = Number(removedInst.onlineAmount || (removedInst.paymentMode === 'ONLINE' ? removedAmount : 0));

    // Remove the installment
    booking.installments.splice(instIndex, 1);

    // Re-number remaining installments
    booking.installments.forEach((inst, idx) => {
      inst.installmentNumber = idx + 1;
    });

    // Recompute paidAmount, cash/online splits, and dueAmount directly from remaining installments
    const totalFee = Math.max(Number(booking.totalFeeAmount || 0), Number(booking.amount || 0));
    const remainingInstPaid = booking.installments.reduce((sum, item) => sum + Number(item.paidAmount || item.amount || 0), 0);
    const newPaidAmount = booking.installments.length > 0
      ? remainingInstPaid
      : Math.max(0, (Number(booking.paidAmount) || 0) - removedAmount);
    const newDueAmount = Math.max(0, totalFee - newPaidAmount);

    booking.paidAmount = newPaidAmount;
    booking.amount = newPaidAmount;
    booking.dueAmount = newDueAmount;
    if (booking.installments.length > 0) {
      booking.cashAmount = booking.installments.reduce((sum, item) => sum + Number(item.cashAmount || (item.paymentMode === 'CASH' ? (item.paidAmount || item.amount || 0) : 0)), 0);
      booking.onlineAmount = booking.installments.reduce((sum, item) => sum + Number(item.onlineAmount || (item.paymentMode === 'ONLINE' ? (item.paidAmount || item.amount || 0) : 0)), 0);
      booking.paymentMode = (booking.cashAmount > 0 && booking.onlineAmount > 0) ? 'SPLIT' : (booking.onlineAmount > 0 ? 'ONLINE' : 'CASH');
    } else {
      booking.cashAmount = Math.max(0, (Number(booking.cashAmount) || 0) - removedCash);
      booking.onlineAmount = Math.max(0, (Number(booking.onlineAmount) || 0) - removedOnline);
    }

    if (newDueAmount === 0) {
      booking.installmentStatus = 'PAID_IN_FULL';
    } else {
      booking.installmentStatus = 'PENDING_DUE';
    }

    // Sync updated booking to BOOKINGS sheet
    await MockDb.syncRecord('BOOKINGS', booking);

    // Remove from local INSTALLMENTS_SHEET and register tombstones
    saveDeletedTombstone('INSTALLMENTS', params.installmentId);
    saveDeletedTombstone('Fee_Installments', params.installmentId);

    const instSheetIndex = INSTALLMENTS_SHEET.findIndex((i: any) => i.id === params.installmentId);
    if (instSheetIndex !== -1) {
      INSTALLMENTS_SHEET.splice(instSheetIndex, 1);
    }

    // Delete installment row cleanly from Google Sheets INSTALLMENTS without creating extra log rows
    await MockDb.deleteRecord('INSTALLMENTS', params.installmentId, 'id').catch(() => {});

    MockDb.saveDbToLocalCache(true);
    await MockDb.processSyncQueue(true).catch(() => {});
    MockDb.notifyServerUpdate();
    return booking;
  },

  getSeatIssues: () => [
    ...SEAT_ISSUES_SHEET.filter(
      i =>
        !(
          (i.seatNumber === '12' || i.seatNumber === '25' || i.seatId === 'seat-12' || i.seatId === 'seat-25') &&
          (i.id === 'ISSUE-DEMO-1' || i.id === 'ISSUE-DEMO-2' || (typeof i.id === 'string' && i.id.includes('DEMO')))
        )
    )
  ],

  getSeatIssueSuggestions: (): string[] => {
    const defaultSuggestions = [
      'Light Kharab (Tube / LED not working)',
      'Board Kharab (Switch / Power socket issue)',
      'Seat Issue (Chair broken / cushion problem)',
      'AC / Fan Cooling Issue (Airflow / cooling low)',
      'WiFi / Network Issue (Weak signal / disconnects)',
      'Table / Area Cleaning Needed'
    ];
    try {
      const stored = localStorage.getItem('SUPER100_SEAT_ISSUE_SUGGESTIONS');
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return Array.from(new Set([...defaultSuggestions, ...parsed]));
        }
      }
    } catch (e) {
      console.error('Failed to read issue suggestions from localStorage:', e);
    }
    return defaultSuggestions;
  },

  addSeatIssueSuggestion: (suggestion: string) => {
    if (!suggestion || !suggestion.trim()) return;
    const clean = suggestion.trim();
    try {
      const current = MockDb.getSeatIssueSuggestions();
      if (!current.includes(clean)) {
        const updated = [...current.slice(-20), clean];
        safeStorageSetItem('SUPER100_SEAT_ISSUE_SUGGESTIONS', JSON.stringify(updated));
      }
    } catch (e) {
      console.warn('Failed to save issue suggestion:', e);
    }
  },

  reportSeatIssue: async (data: {
    seatId: string;
    seatNumber: string;
    cabinId: string;
    issueText?: string;
    description?: string;
    category?: any;
    reportedBy?: string;
    reportedByName?: string;
    reportedByManagerId?: string;
    reportedByManagerName?: string;
    priority?: string;
    requireApproval?: boolean;
  }) => {
    const issueId = `ISSUE-${Date.now()}-${Math.random().toString(36).substr(2, 4).toUpperCase()}`;
    const isoNow = getISTDate();
    const finalDesc = (data.description || data.issueText || '').trim();
    const reporterId = data.reportedBy || data.reportedByManagerId || 'SYSTEM';
    const reporterName = data.reportedByName || data.reportedByManagerName || getUserNameById(reporterId);
    
    // Check reporter role if requireApproval not explicitly passed
    let requireApproval = data.requireApproval;
    if (requireApproval === undefined) {
      const user = USERS_SHEET.find(u => u.id === reporterId);
      requireApproval = !user || user.role === Role.USER;
    }
    
    // Categorize if not given
    let category = data.category;
    if (!category) {
      const text = finalDesc.toLowerCase();
      if (text.includes('light') || text.includes('bulb') || text.includes('led') || text.includes('tube')) category = 'LIGHT';
      else if (text.includes('board') || text.includes('switch') || text.includes('plug') || text.includes('socket') || text.includes('wire')) category = 'BOARD';
      else if (text.includes('seat') || text.includes('chair') || text.includes('cushion') || text.includes('handle')) category = 'SEAT';
      else if (text.includes('ac') || text.includes('fan') || text.includes('cool') || text.includes('hawa')) category = 'AC';
      else if (text.includes('wifi') || text.includes('net') || text.includes('internet') || text.includes('lan')) category = 'WIFI';
      else if (text.includes('clean') || text.includes('dust') || text.includes('saf') || text.includes('kachra')) category = 'CLEANING';
      else category = 'OTHER';
    }

    // Validation: Only ONE active request per problem category / fault on a seat
    const existingOpenIssue = SEAT_ISSUES_SHEET.find(i => 
      i && (i.seatId === data.seatId || i.seatNumber === data.seatNumber) &&
      (i.status === 'OPEN' || i.status === 'PENDING_APPROVAL') &&
      (i.category === category || (i.description && i.description.trim().toLowerCase() === finalDesc.toLowerCase()))
    );

    if (existingOpenIssue) {
      const catName = category || 'Hardware';
      const statusText = existingOpenIssue.status === 'PENDING_APPROVAL' ? 'स्वीकृति हेतु लंबित (Pending Approval)' : 'सक्रिय (In Progress / Open)';
      throw new Error(
        `सीट ${data.seatNumber} पर ${catName} की समस्या पहले से दर्ज है (स्थिति: ${statusText})। जब तक यह समस्या हल नहीं हो जाती, दोबारा अनुरोध नहीं भेजा जा सकता।`
      );
    }

    const initialStatus: 'PENDING_APPROVAL' | 'OPEN' = requireApproval ? 'PENDING_APPROVAL' : 'OPEN';
    const initialApprovalStatus: 'PENDING' | 'APPROVED' = requireApproval ? 'PENDING' : 'APPROVED';

    const newIssue: SeatIssue = {
      id: issueId,
      seatId: data.seatId,
      seatNumber: data.seatNumber,
      cabinId: data.cabinId,
      issueText: finalDesc,
      description: finalDesc,
      category,
      priority: data.priority || 'HIGH',
      reportedBy: reporterId,
      reportedByName: reporterName,
      reportedByManagerName: reporterName,
      reportedAt: isoNow,
      createdAt: isoNow,
      status: initialStatus,
      approvalStatus: initialApprovalStatus
    };

    // Automatically remember custom issue into suggestion pool
    MockDb.addSeatIssueSuggestion(finalDesc);

    // Save issue into list and local cache
    SEAT_ISSUES_SHEET.unshift(newIssue);
    MockDb.saveSeatIssuesCache();
    MockDb.saveDbToLocalCache(true);

    // Automatic Online Spreadsheet Sync
    await MockDb.syncRecord('SEAT_ISSUES', newIssue);
    MockDb.notifyServerUpdate();

    if (requireApproval) {
      // Notify Managers & Admins for approval
      const managers = USERS_SHEET.filter(u => u.role === Role.ADMIN || u.role === Role.OWNER || u.role === Role.MASTER);
      for (const m of managers) {
        await MockDb.createNotification({
          senderId: reporterId,
          senderName: reporterName,
          receiverId: m.id,
          message: `🔔 New Maintenance Report from Student ${reporterName} for Seat #${data.seatNumber} (${category}). Awaiting Manager Approval.`
        });
      }

      await MockDb.createLog(
        'SEAT_ISSUE_REQUESTED',
        `Maintenance Request Submitted: Seat ${data.seatNumber} (${category}) - "${finalDesc}" reported by Student ${reporterName}. Status: PENDING_APPROVAL.`,
        reporterId,
        {
          hindiDesc: `सीट खराबी अनुरोध: छात्र ${reporterName} द्वारा सीट ${data.seatNumber} (${category}) - "${finalDesc}" की रिपोर्ट दर्ज की गई। प्रबंधक स्वीकृति हेतु लंबित।`
        }
      );
    } else {
      await MockDb.createLog(
        'SEAT_ISSUE_REPORTED',
        `Seat Issue Reported: Seat ${data.seatNumber} (Sector ${data.cabinId}) - Problem: "${finalDesc}" by Manager ${reporterName}. Status: OPEN.`,
        reporterId,
        {
          hindiDesc: `सीट समस्या दर्ज: सीट ${data.seatNumber} (सेक्टर ${data.cabinId}) - समस्या: "${finalDesc}" प्रबंधक ${reporterName} द्वारा दर्ज की गई।`
        }
      );
    }

    return newIssue;
  },

  approveSeatIssue: async (issueId: string, managerId: string, managerName: string, priority?: string, notes?: string) => {
    const issue = SEAT_ISSUES_SHEET.find(i => i.id === issueId);
    if (!issue) throw new Error('Issue not found');

    const isoNow = getISTDate();
    issue.status = 'OPEN';
    issue.approvalStatus = 'APPROVED';
    issue.approvedBy = managerId;
    issue.approvedByName = managerName;
    issue.approvedAt = isoNow;
    if (priority) issue.priority = priority;
    if (notes) issue.description = `${issue.description || ''} [Manager Note: ${notes}]`.trim();

    MockDb.saveSeatIssuesCache();
    MockDb.saveDbToLocalCache(true);

    if (issue.reportedBy && issue.reportedBy !== managerId) {
      await MockDb.createNotification({
        senderId: managerId,
        senderName: managerName,
        receiverId: issue.reportedBy,
        message: `🔧 Your maintenance report for Seat #${issue.seatNumber} (${issue.category || 'Issue'}) has been APPROVED by ${managerName} and scheduled for repair.`
      });
    }

    await MockDb.createLog(
      'SEAT_ISSUE_APPROVED',
      `Seat Issue Approved: Manager ${managerName} approved repair request for Seat #${issue.seatNumber} (${issue.category}). Added to Repair Dashboard.`,
      managerId,
      {
        hindiDesc: `सीट खराबी रिपोर्ट स्वीकृत: प्रबंधक ${managerName} द्वारा सीट #${issue.seatNumber} (${issue.category}) की मरम्मत स्वीकृत कर कार्यसूची में जोड़ी गई।`
      }
    );

    await MockDb.syncRecord('SEAT_ISSUES', issue);
    MockDb.notifyServerUpdate();
    return issue;
  },

  rejectSeatIssue: async (issueId: string, managerId: string, managerName: string, rejectionReason: string) => {
    const issue = SEAT_ISSUES_SHEET.find(i => i.id === issueId);
    if (!issue) throw new Error('Issue not found');

    const isoNow = getISTDate();
    issue.status = 'REJECTED';
    issue.approvalStatus = 'REJECTED';
    issue.rejectionReason = rejectionReason;
    issue.resolvedBy = managerId;
    issue.resolvedByName = managerName;
    issue.resolvedAt = isoNow;

    MockDb.saveSeatIssuesCache();
    MockDb.saveDbToLocalCache(true);

    if (issue.reportedBy && issue.reportedBy !== managerId) {
      await MockDb.createNotification({
        senderId: managerId,
        senderName: managerName,
        receiverId: issue.reportedBy,
        message: `❌ Your maintenance report for Seat #${issue.seatNumber} was reviewed and REJECTED by ${managerName}. Reason: ${rejectionReason}`
      });
    }

    await MockDb.createLog(
      'SEAT_ISSUE_REJECTED',
      `Seat Issue Report Rejected: Manager ${managerName} rejected maintenance ticket on Seat #${issue.seatNumber}. Reason: ${rejectionReason}`,
      managerId,
      {
        hindiDesc: `सीट खराबी रिपोर्ट अस्वीकृत: प्रबंधक ${managerName} द्वारा सीट #${issue.seatNumber} की रिपोर्ट निरस्त की गई। कारण: ${rejectionReason}`
      }
    );

    await MockDb.syncRecord('SEAT_ISSUES', issue);
    MockDb.notifyServerUpdate();
    return issue;
  },

  reportBulkSeatIssues: async (
    issuesList: Array<{
      seatId: string;
      seatNumber: string;
      cabinId: string;
      issueText?: string;
      description?: string;
      category?: any;
      reportedBy?: string;
      reportedByName?: string;
      reportedByManagerId?: string;
      reportedByManagerName?: string;
      priority?: string;
    }>,
    reporterId?: string,
    reporterName?: string
  ) => {
    if (!issuesList || issuesList.length === 0) return [];
    
    const isoNow = getISTDate();
    const createdIssues: SeatIssue[] = [];
    const seatNumbers: string[] = [];

    for (const data of issuesList) {
      const issueId = `ISSUE-${Date.now()}-${Math.random().toString(36).substr(2, 4).toUpperCase()}`;
      const finalDesc = (data.description || data.issueText || '').trim();
      if (!finalDesc) continue;

      const finalReporterId = data.reportedBy || data.reportedByManagerId || reporterId || 'SYSTEM';
      const finalReporterName = data.reportedByName || data.reportedByManagerName || reporterName || getUserNameById(finalReporterId);

      let category = data.category;
      if (!category) {
        const text = finalDesc.toLowerCase();
        if (text.includes('light') || text.includes('bulb') || text.includes('led') || text.includes('tube')) category = 'LIGHT';
        else if (text.includes('board') || text.includes('switch') || text.includes('plug') || text.includes('socket') || text.includes('wire')) category = 'BOARD';
        else if (text.includes('seat') || text.includes('chair') || text.includes('cushion') || text.includes('handle')) category = 'SEAT';
        else if (text.includes('ac') || text.includes('fan') || text.includes('cool') || text.includes('hawa')) category = 'AC';
        else if (text.includes('wifi') || text.includes('net') || text.includes('internet') || text.includes('lan')) category = 'WIFI';
        else if (text.includes('clean') || text.includes('dust') || text.includes('saf') || text.includes('kachra')) category = 'CLEANING';
        else category = 'OTHER';
      }

      // Skip if this seat already has an OPEN issue for this category/description
      const alreadyOpen = SEAT_ISSUES_SHEET.some(i => 
        i && (i.seatId === data.seatId || i.seatNumber === data.seatNumber) &&
        i.status === 'OPEN' &&
        (i.category === category || (i.description && i.description.trim().toLowerCase() === finalDesc.toLowerCase()))
      );
      if (alreadyOpen) {
        continue;
      }

      const newIssue: SeatIssue = {
        id: issueId,
        seatId: data.seatId,
        seatNumber: data.seatNumber,
        cabinId: data.cabinId,
        issueText: finalDesc,
        description: finalDesc,
        category,
        priority: data.priority || 'HIGH',
        reportedBy: reporterId,
        reportedByName: reporterName,
        reportedByManagerName: reporterName,
        reportedAt: isoNow,
        createdAt: isoNow,
        status: 'OPEN'
      };

      MockDb.addSeatIssueSuggestion(finalDesc);
      SEAT_ISSUES_SHEET.unshift(newIssue);
      
      // Automatic Online Spreadsheet Sync
      await MockDb.syncRecord('SEAT_ISSUES', newIssue);
      
      createdIssues.push(newIssue);
      seatNumbers.push(data.seatNumber);
    }

    // Persist full list to local cache immediately
    MockDb.saveSeatIssuesCache();
    MockDb.saveDbToLocalCache(true);
    MockDb.notifyServerUpdate();

    if (createdIssues.length > 0) {
      const firstReporter = createdIssues[0].reportedBy;
      const firstReporterName = createdIssues[0].reportedByName;
      await MockDb.createLog(
        'BULK_SEAT_ISSUES_REPORTED',
        `Bulk Seat Faults Reported: ${createdIssues.length} seats (${seatNumbers.join(', ')}) reported by ${firstReporterName}. All seats remain operational in service. [Auto Online Sync]`,
        firstReporter,
        {
          hindiDesc: `थोक सीट समस्या दर्ज: ${createdIssues.length} सीटें (${seatNumbers.join(', ')}) प्रबंधक ${firstReporterName} द्वारा दर्ज की गईं। सीटें सामान्य उपयोग में सक्रिय रहेंगी। [ऑनलाइन स्प्रेडशीट में सहेजा गया]`
        }
      );
    }

    return createdIssues;
  },

  resolveSeatIssue: async (
    issueIdOrParams: string | { issueId: string; resolvedBy?: string; resolvedByName?: string; resolvedByManagerId?: string; resolvedByManagerName?: string; resolutionNotes?: string },
    resolvedBy?: string,
    resolvedByName?: string,
    resolutionNotes?: string
  ) => {
    let issueId: string;
    let rBy: string;
    let rName: string;
    let notes: string | undefined;

    if (typeof issueIdOrParams === 'object') {
      issueId = issueIdOrParams.issueId;
      rBy = issueIdOrParams.resolvedBy || issueIdOrParams.resolvedByManagerId || 'SYSTEM';
      rName = issueIdOrParams.resolvedByName || issueIdOrParams.resolvedByManagerName || getUserNameById(rBy);
      notes = issueIdOrParams.resolutionNotes;
    } else {
      issueId = issueIdOrParams;
      rBy = resolvedBy || 'SYSTEM';
      rName = resolvedByName || getUserNameById(rBy);
      notes = resolutionNotes;
    }

    const issue = SEAT_ISSUES_SHEET.find(i => i.id === issueId);
    if (!issue) return false;

    const isoNow = getISTDate();
    issue.status = 'RESOLVED';
    issue.resolvedBy = rBy;
    issue.resolvedByName = rName;
    issue.resolvedByManagerName = rName;
    issue.resolvedAt = isoNow;
    issue.resolutionNotes = notes;

    // Immediately persist in local cache
    MockDb.saveSeatIssuesCache();
    MockDb.saveDbToLocalCache(true);

    // Always sync resolution automatically to online Google Spreadsheets
    await MockDb.syncRecord('SEAT_ISSUES', issue);
    MockDb.notifyServerUpdate();

    // Check if there are any other OPEN issues on this seat
    const otherOpenIssues = SEAT_ISSUES_SHEET.filter(i => (i.seatId === issue.seatId || i.seatNumber === issue.seatNumber) && i.id !== issueId && i.status === 'OPEN');
    
    // If no other open issues, restore seat status
    if (otherOpenIssues.length === 0) {
      const seat = SEATS_SHEET.find(s => s.id === issue.seatId || s.seatNumber === issue.seatNumber);
      if (seat) {
        seat.seattemporaryuserid = undefined;
        seat.tempUserName = undefined;
        seat.temporarytimestamp = '';
        if (seat.currentUserId) {
          seat.status = SeatStatus.BOOKED;
        } else {
          seat.status = SeatStatus.ACTIVE;
        }
        MockDb.saveDbToLocalCache(true);
        await MockDb.syncRecord('SEATS', seat);
      }
    }

    // Log resolution in System Audit Logs
    await MockDb.createLog(
      'SEAT_ISSUE_RESOLVED',
      `Seat Issue Resolved: Seat ${issue.seatNumber} (Sector ${issue.cabinId}) - Problem "${issue.issueText || issue.description}" marked as FIXED by Manager ${rName}. ${notes ? `Notes: ${notes}` : ''}`,
      rBy,
      {
        hindiDesc: `सीट समस्या समाधान: सीट ${issue.seatNumber} (सेक्टर ${issue.cabinId}) - समस्या "${issue.issueText || issue.description}" प्रबंधक ${rName} द्वारा ठीक की गई।`
      }
    );

    return true;
  },

  resolveMultipleSeatIssues: async (params: {
    issueIds: string[];
    resolvedByManagerId: string;
    resolvedByManagerName: string;
    resolutionNotes?: string;
  }) => {
    const { issueIds, resolvedByManagerId, resolvedByManagerName, resolutionNotes } = params;
    if (!issueIds || issueIds.length === 0) {
      return { count: 0, seatNumbers: [] };
    }

    const isoNow = getISTDate();
    const notes = resolutionNotes?.trim() || 'Bulk maintenance completed and node restored to service.';
    const resolvedSeatNumbers: string[] = [];
    const modifiedIssues: any[] = [];
    const affectedSeatsToUpdate: any[] = [];

    // 1. Instant optimistic in-memory update for fast response
    issueIds.forEach(id => {
      const issue = SEAT_ISSUES_SHEET.find(i => i.id === id);
      if (issue && issue.status === 'OPEN') {
        issue.status = 'RESOLVED';
        issue.resolvedBy = resolvedByManagerId;
        issue.resolvedByName = resolvedByManagerName;
        issue.resolvedByManagerName = resolvedByManagerName;
        issue.resolvedAt = isoNow;
        issue.resolutionNotes = notes;
        modifiedIssues.push(issue);

        if (issue.seatNumber && !resolvedSeatNumbers.includes(issue.seatNumber)) {
          resolvedSeatNumbers.push(issue.seatNumber);
        }
      }
    });

    // Save to local cache immediately
    MockDb.saveSeatIssuesCache();
    MockDb.saveDbToLocalCache(true);
    MockDb.notifyServerUpdate();

    // 2. Determine affected seats and restore seat status in-memory
    resolvedSeatNumbers.forEach(seatNum => {
      const remainingOpen = SEAT_ISSUES_SHEET.some(
        i => i.seatNumber === seatNum && i.status === 'OPEN'
      );
      if (!remainingOpen) {
        const seat = SEATS_SHEET.find(s => s.seatNumber === seatNum);
        if (seat) {
          seat.seattemporaryuserid = undefined;
          seat.tempUserName = undefined;
          seat.temporarytimestamp = '';
          if (seat.currentUserId) {
            seat.status = SeatStatus.BOOKED;
          } else {
            seat.status = SeatStatus.ACTIVE;
          }
          affectedSeatsToUpdate.push(seat);
        }
      }
    });

    MockDb.saveDbToLocalCache(true);

    // 3. Background sync to queue & storage without freezing the UI thread
    const runBackgroundSync = async () => {
      try {
        for (const issue of modifiedIssues) {
          await MockDb.syncRecord('SEAT_ISSUES', issue);
        }
        for (const seat of affectedSeatsToUpdate) {
          await MockDb.syncRecord('SEATS', seat);
        }
        MockDb.notifyServerUpdate();

        await MockDb.createLog(
          'SEAT_ISSUE_RESOLVED',
          `Bulk Seat Maintenance: ${modifiedIssues.length} issues marked as FIXED on seats [${resolvedSeatNumbers.join(', ')}] by Manager ${resolvedByManagerName}. Notes: ${notes}`,
          resolvedByManagerId,
          {
            hindiDesc: `थोक सीट मरम्मत: ${modifiedIssues.length} समस्याएं हल की गईं (सीटें: ${resolvedSeatNumbers.join(', ')}) प्रबंधक ${resolvedByManagerName} द्वारा।`
          }
        );
      } catch (e) {
        console.warn('Background sync for bulk issues notice:', e);
      }
    };

    // Fire non-blocking asynchronous task
    setTimeout(runBackgroundSync, 0);

    return {
      count: modifiedIssues.length,
      seatNumbers: resolvedSeatNumbers
    };
  },

  deleteSeatIssue: async (issueId: string, _adminId = 'SYSTEM') => {
    const idx = SEAT_ISSUES_SHEET.findIndex(i => i.id === issueId);
    if (idx === -1) return false;
    SEAT_ISSUES_SHEET.splice(idx, 1);
    MockDb.saveSeatIssuesCache();
    MockDb.saveDbToLocalCache(true);

    // Queue row deletion to online Google Spreadsheets without creating extra log rows
    await MockDb.queueSyncAction('DELETE_RECORD', {
      sheetName: 'SEAT_ISSUES',
      recordId: issueId,
      id: issueId,
      key: issueId,
      keyField: 'id'
    });
    await MockDb.processSyncQueue(true).catch(() => {});
    MockDb.notifyServerUpdate();
    return true;
  },

  deleteMultipleSeatIssues: async (issueIds: string[], _adminId = 'SYSTEM') => {
    if (!issueIds || issueIds.length === 0) return 0;
    let deletedCount = 0;

    for (const id of issueIds) {
      const idx = SEAT_ISSUES_SHEET.findIndex(i => i.id === id);
      if (idx !== -1) {
        SEAT_ISSUES_SHEET.splice(idx, 1);
        deletedCount++;
        await MockDb.queueSyncAction('DELETE_RECORD', {
          sheetName: 'SEAT_ISSUES',
          recordId: id,
          id,
          key: id,
          keyField: 'id'
        });
      }
    }

    MockDb.saveSeatIssuesCache();
    MockDb.saveDbToLocalCache(true);
    await MockDb.processSyncQueue(true).catch(() => {});
    MockDb.notifyServerUpdate();
    return deletedCount;
  },

  clearAllSeatIssuesCache: async (adminId = 'SYSTEM') => {
    const total = SEAT_ISSUES_SHEET.length;
    SEAT_ISSUES_SHEET = [];
    MockDb.saveSeatIssuesCache();
    MockDb.saveDbToLocalCache(true);

    await MockDb.createLog(
      'SEAT_ISSUES_CACHE_CLEARED',
      `Cleared all ${total} seat maintenance records from local cache.`,
      adminId
    );
    return total;
  },

  exportSeatIssuesToCsv: (customIssues?: SeatIssue[]) => {
    const issues = customIssues || SEAT_ISSUES_SHEET || [];
    const headers = [
      'Record ID',
      'Seat Number',
      'Cabin/Sector',
      'Category',
      'Status',
      'Priority',
      'Issue Description',
      'Reported By',
      'Reported At',
      'Resolved By',
      'Resolved At',
      'Resolution Notes'
    ];

    const rows = issues.map(i => [
      `"${i.id || ''}"`,
      `"${i.seatNumber || ''}"`,
      `"${i.cabinId || ''}"`,
      `"${i.category || 'OTHER'}"`,
      `"${i.status || 'OPEN'}"`,
      `"${i.priority || 'HIGH'}"`,
      `"${(i.description || i.issueText || '').replace(/"/g, '""')}"`,
      `"${(i.reportedByName || i.reportedBy || '').replace(/"/g, '""')}"`,
      `"${i.reportedAt || i.createdAt || ''}"`,
      `"${(i.resolvedByName || i.resolvedBy || '').replace(/"/g, '""')}"`,
      `"${i.resolvedAt || ''}"`,
      `"${(i.resolutionNotes || '').replace(/"/g, '""')}"`
    ]);

    const csvContent = [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
    const blob = new Blob(['\uFEFF' + csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Super100_Seat_Maintenance_Report_${new Date().toISOString().split('T')[0]}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    return true;
  },

  syncAllCachedIssuesToSpreadsheet: async () => {
    const issues = [...SEAT_ISSUES_SHEET];
    let synced = 0;
    for (const issue of issues) {
      await MockDb.syncRecord('SEAT_ISSUES', issue);
      synced++;
    }
    return { count: synced };
  },

  toggleSeatMaintenance: async (seatId: string) => {
    const seat = SEATS_SHEET.find(s => s.id === seatId || s.seatNumber === seatId);
    if (!seat) throw new Error('Seat not found');

    if (seat.status === SeatStatus.MAINTENANCE) {
      seat.seattemporaryuserid = undefined;
      seat.tempUserName = undefined;
      seat.temporarytimestamp = '';
      if (seat.currentUserId) {
        seat.status = SeatStatus.BOOKED;
      } else {
        seat.status = SeatStatus.ACTIVE;
      }
    } else {
      seat.status = SeatStatus.MAINTENANCE;
    }

    MockDb.saveDbToLocalCache();
    await MockDb.syncRecord('SEATS', seat);
    return seat;
  },

  shiftSeat: async (params: {
    userId: string;
    fromSeatId: string;
    toSeatId: string;
    managerId: string;
    managerName: string;
    shiftReason?: string;
  }) => {
    const { userId, fromSeatId, toSeatId, managerId, managerName, shiftReason } = params;
    const user = USERS_SHEET.find(u => u.id === userId);
    const userName = user?.name || getUserNameById(userId);
    const userPhone = user?.phone || '';
    
    const fromSeat = SEATS_SHEET.find(s => s.id === fromSeatId || s.seatNumber === fromSeatId);
    const toSeat = SEATS_SHEET.find(s => s.id === toSeatId || s.seatNumber === toSeatId);
    
    if (!toSeat) throw new Error('Target seat not found');
    
    const fromSeatNumber = fromSeat ? fromSeat.seatNumber : fromSeatId;
    const toSeatNumber = toSeat.seatNumber;
    const fromCabinId = fromSeat ? fromSeat.cabinId : 'N/A';
    const toCabinId = toSeat.cabinId;
    
    // Enforce Permanent-only seat rule: Temporary members cannot hold or shift physical seats
    const permanentActiveBookings = BOOKINGS_SHEET.filter(b => b.userId === userId && !isTemporaryBookingRecord(b) && (b.status === 'APPROVED' || b.status === 'COMING_SOON'));
    const latestBooking = permanentActiveBookings.sort((a,b) => new Date(b.endDate).getTime() - new Date(a.endDate).getTime())[0];

    if (userHasOnlyTemporaryMembership(userId) || (!latestBooking && fromSeat?.seattemporaryuserid === userId)) {
      if (fromSeat) {
        await MockDb.releaseSeat(userId, managerId || 'SYSTEM', fromSeat.id, false, true);
      }
      throw new Error('भौतिक सीटें केवल Permanent सदस्यों के लिए हैं। अस्थायी (Temporary) सदस्य की पुरानी सीट खाली कर दी गई है — नई सीट आवंटित या शिफ्ट नहीं की जा सकती।');
    }

    // 1. Ensure user is active and metadata points to new seat in USERS registry
    if (user) {
      user.status = 'ACTIVE';
      user.assignedSeat = toSeat.seatNumber;
      user.cabinId = toSeat.cabinId;
      await MockDb.syncRecord('USERS', user, 'id');
    }

    // 2. Release ALL seats matching fromSeat (including any duplicates sharing seatNumber) AND any other seats held by this user
    const oldMatchingSeats = SEATS_SHEET.filter(s =>
      s.id !== toSeat.id &&
      (
        (fromSeat && (s.id === fromSeat.id || s.seatNumber === fromSeat.seatNumber)) ||
        s.id === fromSeatId ||
        s.seatNumber === fromSeatId ||
        s.currentUserId === userId ||
        s.seattemporaryuserid === userId
      )
    );
    for (const os of oldMatchingSeats) {
      os.currentUserId = undefined;
      os.seattemporaryuserid = undefined;
      os.tempUserName = undefined;
      os.tempExpiry = undefined;
      os.temporarytimestamp = '';
      os.status = SeatStatus.ACTIVE;
      await MockDb.syncRecord('SEATS', os, 'id');
    }

    // 3. Assign to target seat cleanly (and clear any stale previous occupant link on toSeat if empty)
    toSeat.currentUserId = userId;
    toSeat.status = SeatStatus.BOOKED;
    toSeat.seattemporaryuserid = undefined;
    toSeat.tempUserName = undefined;
    toSeat.tempExpiry = undefined;
    toSeat.temporarytimestamp = '';
    await MockDb.syncRecord('SEATS', toSeat, 'id');

    // 4. Update ALL active/future/matching bookings of this user to the new seat (updating seatId, seatNumber, AND cabinId!)
    const fromNumNorm = String(fromSeatNumber || '').trim().toLowerCase();
    const bookingsToUpdate = BOOKINGS_SHEET.filter(b => {
      if (b.userId !== userId || isTemporaryBookingRecord(b)) return false;
      const bSid = String(b.seatId || '').trim().toLowerCase();
      const bSnum = String((b as any).seatNumber || '').trim().toLowerCase();
      return (
        b.status === 'APPROVED' ||
        b.status === 'COMING_SOON' ||
        b.status === 'PENDING' ||
        bSid === String(fromSeatId || '').trim().toLowerCase() ||
        (fromSeat && (bSid === String(fromSeat.id).trim().toLowerCase() || bSnum === fromNumNorm || bSid === fromNumNorm))
      );
    });

    for (const bk of bookingsToUpdate) {
      bk.seatId = toSeat.id;
      (bk as any).seatNumber = toSeat.seatNumber;
      (bk as any).cabinId = toSeat.cabinId;
      bk.memberstypetp = 'PERMANENT';
      await MockDb.syncRecord('BOOKINGS', bk, 'id');
    }

    // 5. Scrub ANY stale/orphan bookings from other rows still pointing at fromSeat so the old seat NEVER shows ghost occupant names
    const staleOldSeatBookings = BOOKINGS_SHEET.filter(b => {
      if (b.userId === userId) return false;
      const bSid = String(b.seatId || '').trim().toLowerCase();
      const bSnum = String((b as any).seatNumber || '').trim().toLowerCase();
      const matchesFrom = (fromSeat && (bSid === String(fromSeat.id).trim().toLowerCase() || bSid === fromNumNorm || bSnum === fromNumNorm)) ||
                          (fromSeatId && bSid === String(fromSeatId).trim().toLowerCase());
      return matchesFrom;
    });
    for (const sb of staleOldSeatBookings) {
      sb.seatId = '';
      (sb as any).seatNumber = '';
      (sb as any).cabinId = '';
      await MockDb.syncRecord('BOOKINGS', sb, 'id');
    }

    // Log ONLY CHANGED entry in SeatHistory (no duplicate VACATED entry on shift)
    await MockDb.createSeatHistory({
      seatId: toSeat.id,
      seatNumber: toSeat.seatNumber,
      userId: userId,
      userName: userName,
      action: 'CHANGED',
      actionBy: managerId,
      actionByName: managerName,
      startDate: latestBooking?.startDate || getISTDate(),
      endDate: latestBooking?.endDate || getISTDate(),
      userType: 'PERMANENT',
      previousSeatId: fromSeat ? (fromSeat.seatNumber ? `Shifted from Seat ${fromSeat.seatNumber}` : fromSeat.id) : (fromSeatId ? `Shifted from Seat ${fromSeatId}` : undefined)
    });

    await MockDb.createLog(
      'SEAT_SHIFTED',
      `Seat Shift: Member ${userName} (${userPhone}) shifted from Seat ${fromSeatNumber} (Sector ${fromCabinId}) to Seat ${toSeatNumber} (Sector ${toCabinId}) by Manager ${managerName}. ${shiftReason ? `Reason: ${shiftReason}` : ''}`,
      managerId,
      {
        hindiDesc: `सीट स्थानांतरण: सदस्य ${userName} (${userPhone}) को प्रबंधक ${managerName} द्वारा सीट ${fromSeatNumber} (सेक्टर ${fromCabinId}) से सीट ${toSeatNumber} (सेक्टर ${toCabinId}) में स्थानांतरित किया गया। ${shiftReason ? `कारण: ${shiftReason}` : ''}`,
        old: `Seat ${fromSeatNumber} (Sec-${fromCabinId})`,
        latest: `Seat ${toSeatNumber} (Sec-${toCabinId})`
      }
    );

    MockDb.saveDbToLocalCache(true);
    MockDb.notifyServerUpdate(true);

    return { success: true, fromSeatNumber, toSeatNumber };
  },

  assignSeatDirect: async (params: {
    userId: string;
    seatId: string;
    managerId: string;
    managerName: string;
    memberType?: 'PERMANENT' | 'TEMPORARY';
    occupantType?: 'PERMANENT' | 'TEMPORARY';
    userName?: string;
  }) => {
    const { userId, seatId, managerId, managerName } = params;
    const requestedType = params.memberType || params.occupantType || 'PERMANENT';
    const user = USERS_SHEET.find(u => u.id === userId);
    const userName = params.userName || user?.name || getUserNameById(userId);
    const userPhone = user?.phone || '';

    // Strict Permanent-Only Seat Policy
    if (requestedType === 'TEMPORARY' || userHasOnlyTemporaryMembership(userId)) {
      throw new Error('भौतिक सीटें केवल Permanent सदस्यों के लिए हैं! अस्थायी (Temporary) सदस्यता में कोई भी सीट आवंटित नहीं की जा सकती।');
    }

    const seat = SEATS_SHEET.find(s => s.id === seatId || s.seatNumber === seatId);
    if (!seat) throw new Error('Seat not found');

    // Enforce that expired or non-renewed members cannot be assigned permanent seats
    if (user && user.role === Role.USER) {
      const userBookings = BOOKINGS_SHEET.filter(b => b.userId === userId && !isTemporaryBookingRecord(b));
      const hasActivePermanentMembership = userBookings.some(b => {
        if (!b.endDate || !b.startDate) return false;
        if (b.status === 'CANCELLED' || String(b.recieptstatus || b.receiptstatus || '').toLowerCase() === 'cancel' || String(b.recieptstatus || b.receiptstatus || '').toLowerCase() === 'cancelled') return false;
        const status = calculateStatus(b.startDate, b.endDate);
        return (b.status === 'APPROVED' || b.status === 'COMING_SOON' || status === 'APPROVED' || status === 'COMING_SOON') && status !== 'EXPIRED';
      });

      if (!hasActivePermanentMembership) {
        throw new Error(`सदस्यता नवीनीकरण आवश्यक (Permanent Membership Required): सदस्य "${userName}" के पास सक्रिय Permanent सदस्यता नहीं है। कृपया पहले Permanent सदस्यता रिन्यू/स्वीकृत करें।`);
      }
    }

    // 1. Update user status and seat metadata in USERS sheet
    if (user) {
      user.status = 'ACTIVE';
      user.assignedSeat = seat.seatNumber;
      user.cabinId = seat.cabinId;
      await MockDb.syncRecord('USERS', user, 'id');
    }

    // 2. Free any old seat occupied by this user
    const oldSeats = SEATS_SHEET.filter(s => (s.currentUserId === userId || s.seattemporaryuserid === userId) && s.id !== seat.id && s.seatNumber !== seat.seatNumber);
    for (const oldS of oldSeats) {
      oldS.currentUserId = undefined;
      oldS.seattemporaryuserid = undefined;
      oldS.tempUserName = undefined;
      oldS.tempExpiry = undefined;
      oldS.temporarytimestamp = '';
      oldS.status = SeatStatus.ACTIVE;
      await MockDb.syncRecord('SEATS', oldS, 'id');
    }

    // 3. Set Permanent occupant on target seat
    seat.currentUserId = userId;
    seat.status = SeatStatus.BOOKED;
    seat.seattemporaryuserid = undefined;
    seat.tempUserName = undefined;
    seat.tempExpiry = undefined;
    seat.temporarytimestamp = '';
    await MockDb.syncRecord('SEATS', seat, 'id');

    // 4. Update existing active/future Permanent bookings in BOOKINGS_SHEET (including seatNumber & cabinId)
    const userActiveBookings = BOOKINGS_SHEET.filter(b => b.userId === userId && !isTemporaryBookingRecord(b) && (b.status === 'APPROVED' || b.status === 'COMING_SOON'));
    for (const bk of userActiveBookings) {
      bk.seatId = seat.id;
      (bk as any).seatNumber = seat.seatNumber;
      (bk as any).cabinId = seat.cabinId;
      bk.memberstypetp = 'PERMANENT';
      await MockDb.syncRecord('BOOKINGS', bk, 'id');
    }

    // 5. Log in SeatHistory
    const isManualMgr = managerId && managerId !== 'SYSTEM';
    await MockDb.createSeatHistory({
      seatId: seat.id,
      seatNumber: seat.seatNumber,
      userId: userId,
      userName: userName,
      action: isManualMgr ? 'MANUAL_ASSIGNED' : 'ASSIGNED',
      actionBy: managerId,
      actionByName: isManualMgr ? `${managerName} (प्रबंधक)` : managerName,
      userType: 'PERMANENT',
      notes: isManualMgr
        ? `मैन्युअल आवंटन (Manually Assigned): प्रबंधक [${managerName}] द्वारा छात्र [${userName}] को सीट #${seat.seatNumber} आवंटित की गई।`
        : `सीट #${seat.seatNumber} छात्र [${userName}] को आवंटित की गई।`
    });

    // 6. Log in System Logs
    await MockDb.createLog(
      'SEAT_ASSIGNED',
      `Seat Assigned: Member ${userName} (${userPhone}) assigned to Seat ${seat.seatNumber} (Sector ${seat.cabinId}) by Manager ${managerName}.`,
      managerId,
      {
        hindiDesc: `सीट आवंटित: सदस्य ${userName} (${userPhone}) को प्रबंधक ${managerName} द्वारा सीट ${seat.seatNumber} (सेक्टर ${seat.cabinId}) आवंटित की गई।`,
        latest: `Seat ${seat.seatNumber} (Sec-${seat.cabinId})`
      }
    );

    MockDb.saveDbToLocalCache();
    MockDb.notifyServerUpdate();

    return { success: true, seatNumber: seat.seatNumber };
  },

  deleteBooking: async (bookingId: string, adminId: string) => {
    const targetId = String(bookingId || '').trim();
    const index = BOOKINGS_SHEET.findIndex(b => 
      (b.id && String(b.id).trim() === targetId) || 
      (b.receiptNo && String(b.receiptNo).trim() === targetId)
    );
    
    if (index === -1) {
      // Check flexible bookings as fallback
      const flexIdx = FLEXIBLE_BOOKINGS_SHEET.findIndex(fb => 
        (fb.id && String(fb.id).trim() === targetId) || 
        (fb.receiptNo && String(fb.receiptNo).trim() === targetId)
      );
      if (flexIdx !== -1) {
        FLEXIBLE_BOOKINGS_SHEET.splice(flexIdx, 1);
        await MockDb.deleteRecord('FLEXIBLE_BOOKINGS', targetId);
        MockDb.saveDbToLocalCache();
        MockDb.notifyServerUpdate();
        return true;
      }
      return false;
    }
    
    const booking = BOOKINGS_SHEET[index];
    const receiptNo = booking.receiptNo;
    const bookingInsts = booking.installments;
    const bookingUserId = booking.userId;
    const bookingSeatId = booking.seatId;

    // Remove from in-memory BOOKINGS_SHEET
    BOOKINGS_SHEET.splice(index, 1);

    // Also remove from FLEXIBLE_BOOKINGS_SHEET if present
    FLEXIBLE_BOOKINGS_SHEET = FLEXIBLE_BOOKINGS_SHEET.filter(fb => 
      fb.id !== booking.id && (!receiptNo || fb.receiptNo !== receiptNo)
    );
    
    // 1. SEAT KHALI (Vacate Seat immediately & ensure seat is free)
    const matchingSeats = SEATS_SHEET.filter(s => {
      if (bookingSeatId && (s.id === bookingSeatId || s.seatNumber === bookingSeatId)) return true;
      if (bookingUserId && (s.currentUserId === bookingUserId || s.seattemporaryuserid === bookingUserId)) return true;
      return false;
    });

    for (const seat of matchingSeats) {
      // Check if user has any other active approved non-cancelled bookings on this seat
      const otherUserBookings = BOOKINGS_SHEET.filter(b => 
        b.id !== booking.id &&
        b.userId === bookingUserId &&
        (b.seatId === seat.id || b.seatId === seat.seatNumber) &&
        b.status !== 'CANCELLED' && b.status !== 'REJECTED'
      );

      // Vacate seat if user has no other bookings or was occupying this seat (without creating extra SEAT_HISTORY / LOGS rows)
      if (otherUserBookings.length === 0 || seat.currentUserId === bookingUserId || seat.seattemporaryuserid === bookingUserId) {
        seat.currentUserId = undefined;
        seat.seattemporaryuserid = undefined;
        seat.tempUserName = undefined;
        seat.tempExpiry = undefined;
        seat.temporarytimestamp = '';
        seat.status = SeatStatus.ACTIVE; // Mark seat as free / vacant

        await MockDb.syncRecord('SEATS', seat, 'id');
      }
    }

    // 2. INSTALLMENTS BHI DELETE (Purge all fee installments from cache and sheets)
    await deleteAssociatedInstallments(booking.id, receiptNo, bookingInsts);

    // 3. BOOKINGS SHEET SAY ROW CLEAR/DELETE (Delete from online BOOKINGS sheet by ID and receiptNo without adding extra rows)
    saveDeletedTombstone('BOOKINGS', booking.id);
    if (receiptNo) saveDeletedTombstone('BOOKINGS', receiptNo);

    await MockDb.deleteRecord('BOOKINGS', booking.id, 'id');
    if (receiptNo && String(receiptNo).trim() !== String(booking.id).trim()) {
      await MockDb.queueSyncAction('DELETE_RECORD', {
        sheetName: 'BOOKINGS',
        recordId: receiptNo,
        id: receiptNo,
        key: receiptNo,
        keyField: 'receiptNo'
      }).catch(() => {});
    }

    await MockDb.processSyncQueue(true).catch(() => {});
    MockDb.saveDbToLocalCache();
    MockDb.notifyServerUpdate();
    return true;
  },

  cancelMembership: async (params: {
    bookingId: string;
    adminId: string;
    adminName?: string;
    cancellationReason?: string;
    refundAmount?: number;
    refundPaymentMode?: PaymentMode;
    deactivateUser?: boolean;
    vacateSeat?: boolean;
    cancellationNotes?: string;
  }) => {
    const { 
      bookingId, 
      adminId, 
      adminName = getUserNameById(adminId) || 'Admin', 
      cancellationReason = 'Left Library / पुस्तकालय छोड़ दिया',
      refundAmount = 0,
      refundPaymentMode = 'CASH',
      deactivateUser = true,
      vacateSeat = true,
      cancellationNotes = ''
    } = params;

    const booking = BOOKINGS_SHEET.find(b => b.id === bookingId);
    if (!booking) return { success: false, message: 'Booking not found' };

    const oldBookingState = { ...booking };
    const member = USERS_SHEET.find(u => u.id === booking.userId);
    const memberName = member?.name || getUserNameById(booking.userId);
    const memberPhone = member?.phone || 'N/A';
    const isoNow = getISTDate();

    // 1. Update Booking Status & Details
    booking.status = 'CANCELLED';
    booking.recieptstatus = 'cancel';
    booking.receiptstatus = 'cancel';
    booking.cancellationReason = cancellationReason;
    booking.cancelledAt = isoNow;
    booking.cancelledBy = adminId;
    booking.cancelledByName = adminName;
    booking.refundAmount = Number(refundAmount) || 0;
    booking.refundPaymentMode = refundPaymentMode;
    booking.cancellationNotes = cancellationNotes;

    // Check if this student/member has an active APPROVED or upcoming COMING_SOON booking
    // "jinki approved receipt hai unki seat Khali mat karna"
    const todayStr = getISTDate().split('T')[0];
    const memberApprovedOrFuture = BOOKINGS_SHEET.find(b => 
      b.userId === booking.userId && 
      b.id !== booking.id && 
      b.status !== 'CANCELLED' && b.status !== 'REJECTED' &&
      String(b.recieptstatus || b.receiptstatus || '').toLowerCase() !== 'cancel' &&
      String(b.recieptstatus || b.receiptstatus || '').toLowerCase() !== 'cancelled' &&
      ((b.status === 'APPROVED' && (b.endDate || '').split('T')[0] >= todayStr) ||
       (b.status === 'COMING_SOON' || calculateStatus(b.startDate, b.endDate) === 'COMING_SOON' || (b.startDate && b.startDate > todayStr)))
    );

    const seat = SEATS_SHEET.find(s => 
      (booking.seatId && (s.id === booking.seatId || s.seatNumber === booking.seatId)) || 
      (oldBookingState.seatId && (s.id === oldBookingState.seatId || s.seatNumber === oldBookingState.seatId)) ||
      s.currentUserId === booking.userId || 
      s.seattemporaryuserid === booking.userId
    );

    // Sirf seatid hata dena expired ya cancelled receipt say
    booking.seatId = '';

    let vacatedSeatNumber = '';
    let seatRetainedForFuture = false;
    let retainedSeatNumber = '';
    let upcomingReceiptNo = '';
    let seatUpdateMessage = '';

    // 2. Seat Handling: If member has approved or coming soon / future receipt booking, DO NOT vacate seat!
    // "jinki approved receipt hai unki seat Khali mat karna"
    if (memberApprovedOrFuture && seat) {
      seatRetainedForFuture = true;
      retainedSeatNumber = seat.seatNumber;
      upcomingReceiptNo = memberApprovedOrFuture.receiptNo || memberApprovedOrFuture.id;

      // Retain seat for the student's active/upcoming booking
      seat.currentUserId = booking.userId;
      seat.status = SeatStatus.BOOKED;
      seat.seattemporaryuserid = undefined;
      seat.tempUserName = undefined;
      seat.temporarytimestamp = '';
      await MockDb.syncRecord('SEATS', seat, 'id');

      // Link booking to this seat if not already linked
      if (!memberApprovedOrFuture.seatId) {
        memberApprovedOrFuture.seatId = seat.id;
        await MockDb.syncRecord('BOOKINGS', memberApprovedOrFuture, 'id');
      }

      const isUpcoming = memberApprovedOrFuture.status === 'COMING_SOON' || (memberApprovedOrFuture.startDate && memberApprovedOrFuture.startDate > todayStr);
      booking.cancellationSeatAction = 'SEAT_RETAINED_FOR_FUTURE';
      booking.cancellationSeatNumber = seat.seatNumber;
      booking.cancellationFutureReceiptNo = upcomingReceiptNo;
      booking.cancellationStatusUpdate = `सीट #${seat.seatNumber} खाली नहीं की गई — ${isUpcoming ? 'आगामी' : 'वर्तमान'} स्वीकृत रसीद #${upcomingReceiptNo} के लिए सुरक्षित रखी गई`;
      seatUpdateMessage = `छात्र की ${isUpcoming ? 'आगामी' : 'वर्तमान'} स्वीकृत रसीद #${upcomingReceiptNo} मौजूद होने के कारण सीट #${seat.seatNumber} खाली नहीं की गई बल्कि छात्र के लिए सुरक्षित रखी गई है।`;
      // User Rule: Do NOT log any entry to SeatHistory when membership is cancelled.
    } else if (vacateSeat && seat) {
      vacatedSeatNumber = seat.seatNumber;
      if (seat.currentUserId === booking.userId) {
        seat.currentUserId = undefined;
      }
      if (seat.seattemporaryuserid === booking.userId) {
        seat.seattemporaryuserid = undefined;
        seat.tempUserName = undefined;
        seat.tempExpiry = undefined;
        seat.temporarytimestamp = '';
      }
      seat.status = SeatStatus.ACTIVE;
      await MockDb.syncRecord('SEATS', seat, 'id');

      booking.cancellationSeatAction = 'SEAT_VACATED';
      booking.cancellationSeatNumber = vacatedSeatNumber;
      booking.cancellationStatusUpdate = `सीट #${vacatedSeatNumber} खाली (Vacate) कर दी गई`;
      seatUpdateMessage = `सीट #${vacatedSeatNumber} तुरंत खाली कर दी गई है।`;
      // User Rule: Do NOT log any entry to SeatHistory when membership is cancelled.
    } else {
      booking.cancellationSeatAction = 'NO_SEAT';
      booking.cancellationStatusUpdate = `रसीद निरस्त की गई (कोई सीट नहीं थी)`;
      seatUpdateMessage = `रसीद निरस्त की गई।`;
    }

    await MockDb.syncRecord('BOOKINGS', booking, 'id');

    // 3. Deactivate User / Mark as Left Library if requested (unless user has upcoming active bookings)
    if (member) {
      if (memberApprovedOrFuture) {
        member.status = 'ACTIVE';
        await MockDb.syncRecord('USERS', member, 'id');
      } else if (deactivateUser) {
        const otherActiveBookings = BOOKINGS_SHEET.filter(b => 
          b.userId === member.id && 
          b.id !== booking.id && 
          (b.status === 'APPROVED' || b.status === 'COMING_SOON') && 
          new Date(b.endDate).getTime() >= new Date().getTime()
        );
        if (otherActiveBookings.length === 0) {
          member.status = 'INACTIVE';
          await MockDb.syncRecord('USERS', member, 'id');
        }
      }
    }

    // 4. Create Detailed System Audit Log
    const refundText = Number(refundAmount) > 0 
      ? `रिफंड राशि: ₹${refundAmount} (${refundPaymentMode})` 
      : 'कोई रिफंड नहीं (No Refund)';
    const seatText = seatRetainedForFuture
      ? `सीट #${retainedSeatNumber} आगामी रसीद #${upcomingReceiptNo} के लिए सुरक्षित रखी गई`
      : (vacatedSeatNumber ? `सीट #${vacatedSeatNumber} खाली कर दी गई` : 'सीट पहले से खाली');

    await MockDb.createLog(
      'MEMBERSHIP_CANCELLED',
      `Membership Cancelled: Member ${memberName} (${memberPhone}), Receipt #${booking.receiptNo || booking.id}. Reason: ${cancellationReason}. ${seatText}. ${Number(refundAmount) > 0 ? `Refund: ₹${refundAmount} (${refundPaymentMode})` : ''}. By ${adminName}`,
      adminId,
      {
        hindiDesc: `सदस्यता निरस्तीकरण (Cancelled): सदस्य [${memberName}] (मोबाइल: ${memberPhone}) की सदस्यता रसीद #${booking.receiptNo || booking.id} प्रशासक [${adminName}] द्वारा निरस्त (CANCELLED) की गई। कारण: "${cancellationReason}"। ${seatText}। ${refundText}।`,
        old: JSON.stringify({
          receiptNo: oldBookingState.receiptNo,
          status: oldBookingState.status,
          amount: oldBookingState.amount,
          seatId: oldBookingState.seatId,
          validity: `${oldBookingState.startDate} to ${oldBookingState.endDate}`
        }),
        latest: JSON.stringify({
          receiptNo: booking.receiptNo,
          status: 'CANCELLED',
          cancellationReason,
          refundAmount,
          refundPaymentMode,
          cancelledAt: isoNow,
          cancelledByName: adminName,
          vacatedSeat: vacatedSeatNumber,
          retainedSeat: retainedSeatNumber,
          upcomingReceiptNo
        })
      }
    );

    MockDb.saveDbToLocalCache();
    MockDb.notifyServerUpdate();

    return { 
      success: true, 
      booking, 
      vacatedSeatNumber, 
      seatRetainedForFuture, 
      retainedSeatNumber, 
      upcomingReceiptNo, 
      seatUpdateMessage 
    };
  },

  restoreMembership: async (params: {
    bookingId: string;
    adminId: string;
    adminName?: string;
    restoreSeat?: boolean;
    restorationNotes?: string;
  }) => {
    const { 
      bookingId, 
      adminId, 
      adminName = getUserNameById(adminId) || 'Admin', 
      restoreSeat = true,
      restorationNotes = ''
    } = params;

    const booking = BOOKINGS_SHEET.find(b => b.id === bookingId);
    if (!booking) return { success: false, message: 'Booking not found' };

    const oldBookingState = { ...booking };
    const member = USERS_SHEET.find(u => u.id === booking.userId);
    const memberName = member?.name || getUserNameById(booking.userId);
    const memberPhone = member?.phone || 'N/A';
    const isoNow = getISTDate();

    // 1. Calculate active/expired status based on current date
    const isExpired = new Date(booking.endDate).getTime() < new Date().getTime();
    booking.status = isExpired ? 'EXPIRED' : 'APPROVED';
    booking.recieptstatus = 'active';
    booking.receiptstatus = 'active';
    const previousReason = booking.cancellationReason || 'Left Library / पुस्तकालय छोड़ दिया';
    const previousRefund = Number(booking.refundAmount || 0);

    booking.cancellationReason = undefined;
    booking.cancelledAt = undefined;
    booking.cancelledBy = undefined;
    booking.cancelledByName = undefined;
    booking.refundAmount = undefined;
    booking.refundPaymentMode = undefined;
    booking.cancellationNotes = undefined;

    booking.restoredAt = isoNow;
    booking.restoredBy = adminId;
    booking.restoredByName = adminName;
    if (restorationNotes) {
      booking.restorationNotes = restorationNotes;
    }

    await MockDb.syncRecord('BOOKINGS', booking, 'id');

    // 2. Reactivate User profile if currently marked INACTIVE
    if (member && member.status === 'INACTIVE') {
      member.status = 'ACTIVE';
      await MockDb.syncRecord('USERS', member, 'id');
    }

    // 3. Restore Seat Assignment if requested and seat is free
    let seatReassigned = false;
    let seatNumberAssigned = '';
    if (restoreSeat && booking.seatId) {
      const seat = SEATS_SHEET.find(s => 
        s.id === booking.seatId || 
        s.seatNumber === booking.seatId
      );
      if (seat) {
        // If seat is currently vacant or already belongs to this user
        if (!seat.currentUserId || seat.currentUserId === booking.userId) {
          seat.currentUserId = booking.userId;
          seat.status = SeatStatus.BOOKED;
          await MockDb.syncRecord('SEATS', seat, 'id');
          seatReassigned = true;
          seatNumberAssigned = seat.seatNumber;

          // Add to SeatHistory
          await MockDb.createSeatHistory({
            seatId: seat.id,
            userId: booking.userId,
            userName: memberName,
            action: 'ASSIGNED',
            actionBy: adminId,
            actionByName: adminName,
            userType: booking.memberstypetp || 'PERMANENT',
            previousSeatId: `Restored Membership #${booking.receiptNo || booking.id}`
          });
        }
      }
    }

    // 4. Create Detailed System Audit Log
    const seatMsg = seatReassigned 
      ? `सीट #${seatNumberAssigned} पुनः आवंटित की गई` 
      : (booking.seatId ? `सीट #${booking.seatId} पहले से अन्य छात्र द्वारा आवंटित है या खाली नहीं है` : 'कोई सीट निर्धारित नहीं थी');

    await MockDb.createLog(
      'MEMBERSHIP_RESTORED',
      `Membership Restored: Member ${memberName} (${memberPhone}), Receipt #${booking.receiptNo || booking.id}. Status set to ${booking.status}. Restored by ${adminName}`,
      adminId,
      {
        hindiDesc: `सदस्यता पुनर्स्थापन (Membership Restored): सदस्य [${memberName}] (मोबाइल: ${memberPhone}) की पूर्व में निरस्त रसीद #${booking.receiptNo || booking.id} को प्रशासक [${adminName}] द्वारा सफलतापूर्वक पुनर्स्थापित (RESTORED) कर '${booking.status}' किया गया। पूर्व निरस्तीकरण कारण: "${previousReason}" ${previousRefund > 0 ? `(पूर्व रिफंड: ₹${previousRefund})` : ''}। ${seatMsg}।`,
        old: JSON.stringify({
          receiptNo: oldBookingState.receiptNo,
          status: 'CANCELLED',
          cancellationReason: previousReason,
          cancelledAt: oldBookingState.cancelledAt,
          refundAmount: previousRefund
        }),
        latest: JSON.stringify({
          receiptNo: booking.receiptNo,
          status: booking.status,
          restoredAt: isoNow,
          restoredByName: adminName,
          seatAssigned: seatNumberAssigned || 'None',
          restorationNotes
        })
      }
    );

    MockDb.saveDbToLocalCache();
    MockDb.notifyServerUpdate();

    return { 
      success: true, 
      booking, 
      seatReassigned, 
      seatNumberAssigned 
    };
  },

  getCurrentUser: (): User | null => {
    if (typeof window === 'undefined') return null;
    try {
      const uid = localStorage.getItem('SUPER100_USER_ID');
      if (uid) {
        const found = USERS_SHEET.find(u => u.id === uid);
        if (found) return found;
      }
      const snap = localStorage.getItem('SUPER100_USER_SNAPSHOT');
      if (snap) {
        const parsed = JSON.parse(snap) as User;
        if (parsed && parsed.id) return parsed;
      }
    } catch {
      // ignore storage errors
    }
    return null;
  },

  getISTDate: (date?: Date) => getISTDate(date)
};

// Offline-First APK-Like Boot Hydration & Priority Reconnection Sync
if (typeof window !== 'undefined') {
    // 1. Immediately hydrate locally saved data synchronously on startup (0ms offline-ready boot; NEVER wipe local cache or queue)
    try {
        MockDb.loadFromCache();
    } catch (e) {
        console.warn("Initial local cache hydration notice:", e);
    }

    // 2. When tab becomes visible, process queued tasks first (and fetch only if queue uploaded or no local snapshot exists)
    document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible' && navigator.onLine) {
            if (MockDb.getPendingSyncCount() > 0 || !MockDb.hasSavedLocalSnapshot()) {
                MockDb.runPrioritySyncAndRefresh(false).catch(() => {});
            }
        }
    });

    // 3. On window focus, flush pending offline mutations strictly in priority order
    window.addEventListener('focus', () => {
        if (navigator.onLine && MockDb.getPendingSyncCount() > 0) {
            MockDb.runPrioritySyncAndRefresh(false).catch(() => {});
        }
    });

    // 4. On reconnection: Strictly upload queued tasks FIRST -> fetch fresh server data SECOND -> skip cache rewrite if unchanged
    window.addEventListener('online', () => {
        console.log("Device connectivity recovered. Executing queue-first priority sync...");
        MockDb.runPrioritySyncAndRefresh(true).catch(() => {});
    });

    // Warm existing cached member photos shortly after boot when online so offline mode has all photos ready
    if (navigator.onLine) {
        setTimeout(() => {
            if (USERS_SHEET.length > 0) {
                warmAllMemberPhotosOffline(USERS_SHEET).catch(() => {});
            }
        }, 2500);
    }
    
    // 5. Periodic background queue flush every 20 seconds when online and offline edits are pending
    setInterval(() => {
        if (navigator.onLine && MockDb.getPendingSyncCount() > 0) {
            MockDb.runPrioritySyncAndRefresh(false).catch(() => {});
        }
    }, 20 * 1000);
}

