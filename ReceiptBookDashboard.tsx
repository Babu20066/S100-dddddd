
import React, { useState, useMemo, useRef, useEffect } from 'react';
import { 
  Receipt, Search, Calendar, X, Camera, 
  Smartphone, Loader2, CheckCircle, ShieldCheck, 
  AlertCircle, User as UserIcon, Clock,
  ArrowRight, IndianRupee, Hash, Ban, Scan, SortAsc, SortDesc, UserCog,
  Phone, Banknote, Edit3, Save, AlertTriangle, History, 
  ChevronRight, CalendarDays, Key, Info, Download, FileText, Eye, Zap,
  FileSpreadsheet, LayoutGrid, Table as TableIcon, Filter, Printer
} from 'lucide-react';
import { Card, Button, Badge, AppTheme, formatIST } from './UI';
import { FinancialLedgerSkeleton } from './src/components/SkeletonLoader';
import { useFastSearch } from './src/hooks/useFastSearch';
import { useIncrementalBatchList } from './src/hooks/useIncrementalBatchList';
import { LoadNextBatchBar } from './src/components/LoadNextBatchBar';
import { SearchSuggestionsPopover } from './src/components/SearchSuggestionsPopover';
import { Booking, User, Role, ExtensionRequest, AppSettings, Seat, PaymentMode } from './types';
import { MockDb } from './services/mockDb';
import ReceiptModal from './ReceiptModal';
import { safeHtml2Jpg } from './src/utils/pdfExportHelper';
import { printHtmlElementDirect } from './src/utils/directPrintHelper';
import { exportMultiSheetLedgerExcel, exportCancelledMembershipsExcel, exportFeeInstallmentsExcel } from './src/utils/spreadsheetExportHelper';
import { findMemberByIdOrPhone, findReceiptByQuery, getHtml5QrcodeClass, startHtml5Camera } from './src/utils/scannerHelper';
import { convertGoogleDriveUrlToDirect } from './src/utils/studentPhotoHelper';
import { openStudentPhotoLightbox } from './src/components/StudentPhotoLightboxModal';
import {
    getBookingPaidAmount,
    getBookingTotalFee,
    getBookingInstallmentBreakdown
} from './src/utils/bookingHelper';
import { useBackHandler } from './src/utils/navigationManager';

interface ReceiptBookDashboardProps {
    bookings: Booking[];
    users: User[];
    seats: Seat[];
    theme: AppTheme;
    currentUser: User;
    onRefresh?: () => void;
    extensionRequests?: ExtensionRequest[];
    appSettings: AppSettings | null;
}

interface VerificationResult {
    status: 'SUCCESS' | 'NOT_FOUND';
    booking?: Booking;
    user?: User;
    extensionData?: ExtensionRequest;
}

type ReceiptStatusFilter = 'ALL' | 'APPROVED' | 'EXPIRED' | 'COMING_SOON' | 'CANCELLED';

const ReceiptBookDashboard: React.FC<ReceiptBookDashboardProps> = ({ bookings, users, seats, theme, currentUser, onRefresh, extensionRequests = [], appSettings }) => {
    const { 
        inputValue: searchTerm, 
        debouncedQuery: debouncedSearchTerm, 
        isSearching, 
        setInputValue: setSearchTerm, 
        clearSearch,
        setDirectValue: setDirectSearchTerm
    } = useFastSearch('');
    const [showSuggestions, setShowSuggestions] = useState(false);
    const [filterBook, setFilterBook] = useState('ALL');
    const [filterStatus, setFilterStatus] = useState<ReceiptStatusFilter>(() => {
        try {
            const saved = localStorage.getItem('s100_receipt_ledger_status_v1');
            if (saved === 'ALL' || saved === 'APPROVED' || saved === 'EXPIRED' || saved === 'COMING_SOON' || saved === 'CANCELLED') return saved;
        } catch {}
        return 'ALL';
    });
    const [filterType, setFilterType] = useState<'ALL' | 'NEW' | 'EXTENSION'>('ALL');
    const [filterMembershipType, setFilterMembershipType] = useState<'ALL' | 'PERMANENT' | 'TEMPORARY'>(() => {
        try {
            const saved = localStorage.getItem('s100_receipt_ledger_memtype_v1');
            if (saved === 'ALL' || saved === 'PERMANENT' || saved === 'TEMPORARY') return saved;
        } catch {}
        return 'ALL';
    });
    const [managerFilter, setManagerFilter] = useState<string>('ALL');
    const [sortOrder, setSortOrder] = useState<'ASC' | 'DESC'>('DESC');
    const [layoutMode, setLayoutMode] = useState<'AUTO' | 'CARDS' | 'BIG_PHOTO' | 'TABLE'>(() => {
        try {
            const saved = localStorage.getItem('s100_receipt_ledger_layout_mode_v1');
            if (saved === 'AUTO' || saved === 'CARDS' || saved === 'BIG_PHOTO' || saved === 'TABLE') return saved;
        } catch {}
        return 'AUTO';
    });

    useEffect(() => {
        try { localStorage.setItem('s100_receipt_ledger_layout_mode_v1', layoutMode); } catch {}
    }, [layoutMode]);

    useEffect(() => {
        try { localStorage.setItem('s100_receipt_ledger_status_v1', filterStatus); } catch {}
    }, [filterStatus]);

    useEffect(() => {
        try { localStorage.setItem('s100_receipt_ledger_memtype_v1', filterMembershipType); } catch {}
    }, [filterMembershipType]);
    const [showAdvancedFilters, setShowAdvancedFilters] = useState(false);
    const [verificationResult, setVerificationResult] = useState<VerificationResult | null>(null);
    const [editingReceiptId, setEditingReceiptId] = useState<string | null>(null);
    const [editValue, setEditValue] = useState('');
    const [isSaving, setIsSaving] = useState(false);
    const [isGenerating, setIsGenerating] = useState(false);
    const [selectedReceipt, setSelectedReceipt] = useState<Booking | null>(null);
    const [isLoading, setIsLoading] = useState(false);
    const [ledgerToast, setLedgerToast] = useState<{ type: 'SUCCESS' | 'ERROR'; text: string } | null>(null);

    const showLedgerToast = (type: 'SUCCESS' | 'ERROR', text: string) => {
        setLedgerToast({ type, text });
        setTimeout(() => setLedgerToast(null), 5000);
    };

    const detailsRef = useRef<HTMLDivElement>(null);
    const ledgerTableRef = useRef<HTMLDivElement>(null);

    const isRoyal = theme === 'ROYAL';
    const isLuxury = theme === 'LUXURY';
    const isDark = theme === 'DARK';

    const canModifyRegistry = currentUser.role === Role.MASTER || currentUser.role === Role.OWNER;
    const canCancel = currentUser.role === Role.ADMIN || currentUser.role === Role.OWNER || currentUser.role === Role.MASTER;

    // RECEIPT CANCELLATION STATE & HANDLERS
    const [cancellingReceipt, setCancellingReceipt] = useState<Booking | null>(null);
    const [isCancelling, setIsCancelling] = useState(false);
    const [cancelData, setCancelData] = useState({
        presetReason: 'Left Library / पुस्तकालय छोड़ दिया (Course Complete / Exam Finished)',
        customReason: '',
        refundAmount: 0,
        refundPaymentMode: 'CASH' as PaymentMode,
        vacateSeat: true,
        deactivateUser: true,
        cancellationNotes: ''
    });

    const handleOpenCancelModal = (receipt: Booking) => {
        setCancellingReceipt(receipt);
        setCancelData({
            presetReason: 'Left Library / पुस्तकालय छोड़ दिया (Course Complete / Exam Finished)',
            customReason: '',
            refundAmount: 0,
            refundPaymentMode: (receipt.paymentMode === 'ONLINE' ? 'ONLINE' : 'CASH') as PaymentMode,
            vacateSeat: true,
            deactivateUser: true,
            cancellationNotes: ''
        });
    };

    const handleConfirmCancelReceipt = async () => {
        if (!cancellingReceipt) return;
        const finalReason = cancelData.presetReason === 'OTHER'
            ? (cancelData.customReason.trim() || 'Custom Cancellation')
            : (cancelData.customReason.trim() ? `${cancelData.presetReason} - ${cancelData.customReason.trim()}` : cancelData.presetReason);

        setIsCancelling(true);
        try {
            const result = await MockDb.cancelMembership({
                bookingId: cancellingReceipt.id,
                adminId: currentUser.id,
                adminName: currentUser.name,
                cancellationReason: finalReason,
                refundAmount: Number(cancelData.refundAmount) || 0,
                refundPaymentMode: cancelData.refundPaymentMode,
                vacateSeat: cancelData.vacateSeat,
                deactivateUser: cancelData.deactivateUser,
                cancellationNotes: cancelData.cancellationNotes
            });

            if (result.success) {
                if (onRefresh) {
                    await onRefresh();
                }
                const rcNo = cancellingReceipt.receiptNo || cancellingReceipt.id;
                setCancellingReceipt(null);
                if (selectedReceipt?.id === cancellingReceipt.id) {
                    setSelectedReceipt(null);
                }
                const seatNotice = result.seatRetainedForFuture
                    ? `• सीट #${result.retainedSeatNumber} आगामी रसीद #${result.upcomingReceiptNo} के लिए सुरक्षित है। `
                    : (result.vacatedSeatNumber ? `• सीट #${result.vacatedSeatNumber} खाली कर दी गई। ` : '');

                showLedgerToast(
                    'SUCCESS',
                    `रसीद #${rcNo} CANCELLED कर दी गई (${finalReason}). ${seatNotice}${Number(cancelData.refundAmount) > 0 ? `रिफंड: ₹${cancelData.refundAmount}` : ''}`
                );
            } else {
                showLedgerToast('ERROR', 'Cancellation Failed: ' + (result.message || 'Could not cancel receipt.'));
            }
        } catch (err: any) {
            showLedgerToast('ERROR', 'Error: ' + (err?.message || 'Cancellation failed'));
        } finally {
            setIsCancelling(false);
        }
    };

    const managers = useMemo(() => {
        return users.filter(u => u.role === Role.ADMIN || u.role === Role.OWNER || u.role === Role.MASTER);
    }, [users]);

    // DRAGGABLE SCAN BUTTON STATE
    const [buttonPos, setButtonPos] = useState({ x: window.innerWidth - 80, y: window.innerHeight - 150 });
    const [isDragging, setIsDragging] = useState(false);
    const dragStartOffset = useRef({ x: 0, y: 0 });
    const floatBtnRef = useRef<HTMLDivElement>(null);

    const [isScannerOpen, setIsScannerOpen] = useState(false);
    const [isAutoScan, setIsAutoScan] = useState(false);
    const [scanAlert, setScanAlert] = useState<{ type: 'SUCCESS' | 'ERROR' | 'WARNING', message: string, subtext?: string } | null>(null);
    const [isProcessingScan, setIsProcessingScan] = useState(false);
    const scannerRef = useRef<any>(null);
    const scannerContainerId = "receipt-omni-verify-qr";

    const onPointerDown = (e: React.PointerEvent) => {
        setIsDragging(true);
        dragStartOffset.current = { x: e.clientX - buttonPos.x, y: e.clientY - buttonPos.y };
        (e.currentTarget as HTMLDivElement).setPointerCapture(e.pointerId);
    };

    const onPointerMove = (e: React.PointerEvent) => {
        if (!isDragging) return;
        const newX = e.clientX - dragStartOffset.current.x;
        const newY = e.clientY - dragStartOffset.current.y;
        setButtonPos({ 
            x: Math.max(10, Math.min(window.innerWidth - 70, newX)), 
            y: Math.max(10, Math.min(window.innerHeight - 70, newY)) 
        });
    };

    const onPointerUp = (e: React.PointerEvent) => {
        setIsDragging(false);
        (e.currentTarget as HTMLDivElement).releasePointerCapture(e.pointerId);
        const targetX = buttonPos.x > window.innerWidth / 2 ? window.innerWidth - 85 : 15;
        setButtonPos(prev => ({ ...prev, x: targetX }));
    };

    const allReceipts = useMemo(() => {
        // Map approved extensions to Booking format
        const extensionBookings = extensionRequests
            .filter(req => req.status === 'APPROVED')
            .map(req => ({
                id: `b-ext-${req.id}`,
                userId: req.userId,
                seatId: 'EXTENSION',
                startDate: req.currentEndDate,
                endDate: req.newEndDate,
                amount: req.amount,
                receiptNo: req.receiptNo,
                receiptBookName: req.receiptBookName || 'Extension',
                status: 'APPROVED',
                bookingType: 'RENEWAL',
                timestamp: req.timestamp,
                approvedBy: req.approvedBy,
                // Enriched fields for display
                paymentName: req.paymentName,
                upiReference: req.upiReference,
                transactionTime: req.transactionTime,
                onlineTime: req.transactionTime,
                onlineAmount: req.paymentMode === 'ONLINE' ? req.amount : 0,
                cashAmount: req.paymentMode === 'CASH' ? req.amount : 0,
                paymentMode: req.paymentMode
            } as Booking));

        // Filter out any potential duplicates from bookings if they exist there
        const standardBookings = bookings.filter(b => !b.id.startsWith('b-ext-'));
        
        return [...standardBookings, ...extensionBookings];
    }, [bookings, extensionRequests]);

    const seatLookupMap = useMemo(() => {
        const map = new Map<string, Seat>();
        (seats || []).forEach(s => {
            if (s.id) map.set(s.id, s);
            if (s.seatNumber) map.set(String(s.seatNumber), s);
        });
        return map;
    }, [seats]);

    const userLookupMap = useMemo(() => {
        const map = new Map<string, User>();
        (users || []).forEach(u => {
            if (u.id) map.set(u.id, u);
        });
        return map;
    }, [users]);

    const matchingSuggestions = useMemo(() => {
        const q = String(debouncedSearchTerm || '').toLowerCase().trim();
        if (!q) return [];

        const results: Array<{
            key: string;
            type: 'MEMBER' | 'RECEIPT';
            title: string;
            subtitle: string;
            searchValue: string;
            badge: string;
            booking?: Booking;
        }> = [];
        const seenKeys = new Set<string>();

        // 1. Match members by Name, Phone, or Username
        (users || []).forEach(u => {
            if (results.length >= 6) return;
            const uName = String(u.name || '');
            const uPhone = String(u.phone || '');
            const uUsername = String(u.username || '');
            if (
                uName.toLowerCase().includes(q) ||
                uPhone.toLowerCase().includes(q) ||
                uUsername.toLowerCase().includes(q)
            ) {
                const k = `u-${u.id}`;
                if (!seenKeys.has(k)) {
                    seenKeys.add(k);
                    results.push({
                        key: k,
                        type: 'MEMBER',
                        title: uName || 'Member',
                        subtitle: `${uPhone || 'No phone'}${uUsername ? ` • @${uUsername}` : ''}`,
                        searchValue: uName || uPhone,
                        badge: 'MEMBER'
                    });
                }
            }
        });

        // 2. Match receipt nodes by Receipt #, Seat #, or Book Name
        allReceipts.forEach(b => {
            if (results.length >= 12) return;
            const rNo = String(b.receiptNo || '');
            const seatObj = b.seatId ? seatLookupMap.get(String(b.seatId)) : undefined;
            const seatNum = String(seatObj?.seatNumber || (b.seatId && b.seatId !== 'EXTENSION' ? b.seatId : '') || '');
            const bkName = String(b.receiptBookName || '');
            const member = userLookupMap.get(b.userId);
            const mName = String(member?.name || 'Member');

            if (
                (rNo && rNo.toLowerCase().includes(q)) ||
                (seatNum && seatNum.toLowerCase().includes(q)) ||
                (bkName && bkName.toLowerCase().includes(q))
            ) {
                const k = `r-${b.id}`;
                if (!seenKeys.has(k)) {
                    seenKeys.add(k);
                    results.push({
                        key: k,
                        type: 'RECEIPT',
                        title: `#${rNo || b.id.slice(0, 6)} • ${mName}`,
                        subtitle: `${seatNum ? `Seat ${seatNum} • ` : ''}${bkName || 'Receipt'} • ₹${b.amount}`,
                        searchValue: rNo || mName,
                        badge: b.status === 'CANCELLED' ? 'CANCELLED' : 'RECEIPT',
                        booking: b
                    });
                }
            }
        });

        return results.slice(0, 12);
    }, [users, allReceipts, debouncedSearchTerm, seatLookupMap, userLookupMap]);

    const books = useMemo(() => Array.from(new Set(allReceipts.map(b => b.receiptBookName).filter(Boolean))), [allReceipts]);

    const duplicateIds = useMemo(() => {
        const counts = new Map<string, number>();
        const dups = new Set<string>();
        allReceipts.filter(b => b.receiptNo && b.receiptBookId).forEach(b => {
            const key = `${b.receiptBookId}-${b.receiptNo}`;
            counts.set(key, (counts.get(key) || 0) + 1);
        });
        allReceipts.forEach(b => {
            const key = `${b.receiptBookId}-${b.receiptNo}`;
            if ((counts.get(key) || 0) > 1) dups.add(b.id);
        });
        return dups;
    }, [allReceipts]);

    const filtered = useMemo(() => {
        const q = String(debouncedSearchTerm || '').toLowerCase().trim();
        let result = allReceipts.filter(b => 
            (b.status === 'APPROVED' || b.status === 'EXPIRED' || b.status === 'COMING_SOON' || b.status === 'CANCELLED') && b.receiptNo
        ).filter(b => {
            const u = userLookupMap.get(b.userId);
            const userName = String(u?.name || '');
            const userPhone = String(u?.phone || '');
            const userUsername = String(u?.username || '');
            const receiptNoStr = String(b.receiptNo || '');
            const bookStr = String(b.receiptBookName || '');
            const upiStr = String(b.upiReference || '');
            const seatObj = b.seatId ? seatLookupMap.get(String(b.seatId)) : undefined;
            const seatStr = String(seatObj?.seatNumber || b.seatId || '');

            const matchesSearch = !q || (
                receiptNoStr.toLowerCase().includes(q) ||
                userName.toLowerCase().includes(q) ||
                userPhone.toLowerCase().includes(q) ||
                userUsername.toLowerCase().includes(q) ||
                seatStr.toLowerCase().includes(q) ||
                bookStr.toLowerCase().includes(q) ||
                upiStr.toLowerCase().includes(q)
            );
            const matchesBook = filterBook === 'ALL' || b.receiptBookName === filterBook;
            const matchesStatus = filterStatus === 'ALL' || b.status === filterStatus;
            const matchesManager = managerFilter === 'ALL' || b.approvedBy === managerFilter || u?.parentId === managerFilter;
            
            let matchesType = true;
            if (filterType === 'NEW') matchesType = !b.id.startsWith('b-ext-');
            if (filterType === 'EXTENSION') matchesType = b.id.startsWith('b-ext-');

            const isTemp = b.memberstypetp === 'TEMPORARY' || b.bookingType === 'TEMPORARY' || (b as any).membershipType === 'TEMPORARY' || (b as any).type === 'TEMPORARY';
            let matchesMembershipType = true;
            if (filterMembershipType === 'TEMPORARY') matchesMembershipType = isTemp;
            if (filterMembershipType === 'PERMANENT') matchesMembershipType = !isTemp;

            return matchesSearch && matchesBook && matchesStatus && matchesManager && matchesType && matchesMembershipType;
        });

        result.sort((a, b) => {
            const timeA = new Date(a.timestamp || a.startDate).getTime();
            const timeB = new Date(b.timestamp || b.startDate).getTime();
            
            if (sortOrder === 'DESC') return timeB - timeA;
            return timeA - timeB;
        });

        return result;
    }, [allReceipts, userLookupMap, seatLookupMap, debouncedSearchTerm, filterBook, filterStatus, sortOrder, managerFilter, filterType, filterMembershipType]);

    const receiptBatch = useIncrementalBatchList(filtered, {
        batchSize: 10,
        searchQuery: searchTerm || debouncedSearchTerm,
        resetKey: `${filterBook}|${filterStatus}|${filterType}|${filterMembershipType}|${managerFilter}|${sortOrder}|${layoutMode}`
    });
    const displayLimit = receiptBatch.shownCount;

    const registryStats = useMemo(() => {
        const totalCount = allReceipts.length;
        let activeCount = 0;
        let cancelledCount = 0;
        let totalRevenue = 0;
        let permCount = 0;
        let tempCount = 0;

        allReceipts.forEach(b => {
            const isCancel = b.status === 'CANCELLED';
            const isTemp = b.memberstypetp === 'TEMPORARY' || b.bookingType === 'TEMPORARY' || (b as any).membershipType === 'TEMPORARY' || (b as any).type === 'TEMPORARY';
            
            if (isCancel) {
                cancelledCount++;
            } else if (b.status === 'APPROVED') {
                activeCount++;
                totalRevenue += getBookingPaidAmount(b);
                if (isTemp) tempCount++; else permCount++;
            }
        });

        return {
            totalCount,
            activeCount,
            cancelledCount,
            totalRevenue,
            permCount,
            tempCount,
            filteredCount: filtered.length
        };
    }, [allReceipts, filtered]);

    const memberHistory = useMemo(() => {
        if (!verificationResult?.user) return [];
        return allReceipts.filter(b => b.userId === verificationResult.user?.id && b.id !== verificationResult.booking?.id)
            .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
    }, [verificationResult, allReceipts]);

    const stopScanner = async () => {
        if (scannerRef.current) {
            try {
                if (scannerRef.current.isScanning) await scannerRef.current.stop();
                await scannerRef.current.clear();
            } catch (e) {} finally { scannerRef.current = null; }
        }
        setIsScannerOpen(false);
        setScanAlert(null);
        setIsProcessingScan(false);
    };

    // Hierarchical Mobile Back Handlers for Receipt Ledger
    useBackHandler(!!selectedReceipt, () => setSelectedReceipt(null), 44, 'receipt-ledger-modal');
    useBackHandler(isScannerOpen, () => { stopScanner(); }, 42, 'receipt-ledger-scanner');
    useBackHandler(!!cancellingReceipt && !isCancelling, () => setCancellingReceipt(null), 40, 'receipt-ledger-cancel-modal');
    useBackHandler(showSuggestions, () => setShowSuggestions(false), 32, 'receipt-ledger-suggestions');
    useBackHandler(!!verificationResult, () => setVerificationResult(null), 18, 'receipt-ledger-verification');

    const handleIdSelect = (booking: Booking) => {
        const user = users.find(u => u.id === booking.userId);
        let extensionData: ExtensionRequest | undefined;
        if (booking.id.startsWith('b-ext-')) {
            const extId = booking.id.replace('b-', '');
            extensionData = extensionRequests.find(e => e.id === extId);
        }
        setVerificationResult({ status: 'SUCCESS', booking, user, extensionData });
        setTimeout(() => {
            detailsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }, 100);
    };

    const handleExportSpreadsheets = (onlyCancelled: boolean = false) => {
        try {
            if (onlyCancelled) {
                const cancelled = allReceipts.filter(b => b.status === 'CANCELLED');
                if (cancelled.length === 0) {
                    showLedgerToast('ERROR', 'No cancelled memberships found to export.');
                    return;
                }
                exportCancelledMembershipsExcel(cancelled, users, seats);
            } else {
                exportMultiSheetLedgerExcel(filtered.length > 0 ? filtered : allReceipts, users, seats, {
                    institutionName: appSettings?.app_name || 'Super 100 Library'
                });
            }
        } catch (e: any) {
            console.error("Spreadsheet export error:", e);
            showLedgerToast('ERROR', "Spreadsheet export failed: " + (e?.message || 'Unknown error'));
        }
    };

    const handleSuccessfulScan = async (text: string) => {
        if (isProcessingScan) return;
        setIsProcessingScan(true);

        // 1. Try finding receipt directly by receipt number / booking id / query
        let found = findReceiptByQuery(text, allReceipts, users);

        // 2. If not found as receipt, check if scanned text is Member ID or Phone Number
        if (!found) {
            const member = findMemberByIdOrPhone(text, users, allReceipts);
            if (member) {
                // Find latest receipt for this member
                const memberReceipts = allReceipts
                    .filter(b => b.userId === member.id)
                    .sort((a, b) => new Date(b.endDate).getTime() - new Date(a.endDate).getTime());
                if (memberReceipts.length > 0) {
                    found = memberReceipts[0];
                }
            }
        }
        
        // NOT FOUND
        if (!found) {
            if (isAutoScan) {
                setScanAlert({ type: 'ERROR', message: "NOT FOUND", subtext: `No Record for "${text}"` });
                setTimeout(() => {
                    setScanAlert(null);
                    setIsProcessingScan(false);
                }, 2000);
            } else {
                setVerificationResult({ status: 'NOT_FOUND' });
                await stopScanner();
            }
            return;
        }

        // EXPIRED
        if (found.status === 'EXPIRED') {
            if (isAutoScan) {
                setScanAlert({ type: 'WARNING', message: "MEMBERSHIP EXPIRED", subtext: `Ended: ${new Date(found.endDate).toLocaleDateString()}` });
                setTimeout(() => {
                    setScanAlert(null);
                    setIsProcessingScan(false);
                }, 3000);
            } else {
                handleIdSelect(found);
                await stopScanner();
            }
            return;
        }

        // SUCCESS
        if (isAutoScan) {
            const user = users.find(u => u.id === found.userId);
            setScanAlert({ type: 'SUCCESS', message: "VERIFIED ACTIVE", subtext: user?.name || "Authorized Member" });
            
            // Wait 3 seconds then reset for next scan
            setTimeout(() => {
                setScanAlert(null);
                setIsProcessingScan(false);
            }, 3000);
        } else {
            handleIdSelect(found);
            await stopScanner();
        }
    };

    const startScanner = async () => {
        setVerificationResult(null);
        setScanAlert(null);
        setIsProcessingScan(false);
        setIsScannerOpen(true);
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

                await startHtml5Camera(html5QrCode, async (text: string) => {
                    await handleSuccessfulScan(text);
                });
            } catch (err) {
                console.error("Receipt scanner start error:", err);
                await stopScanner();
            }
        }, 300);
    };

    const restartScanner = async () => {
        setScanAlert(null);
        setIsProcessingScan(false);
        if (scannerRef.current && !scannerRef.current.isScanning) {
             try {
                await scannerRef.current.start(
                    { facingMode: "environment" }, 
                    { fps: 30, qrbox: 250, aspectRatio: 1.0 }, 
                    (text: string) => handleSuccessfulScan(text), 
                    () => {}
                );
             } catch(e) {}
        }
    };

    const handleSaveEdit = async (booking: Booking) => {
        if (!editValue.trim() || isSaving || !canModifyRegistry) return;
        setIsSaving(true);
        try {
            await MockDb.syncRecord('BOOKINGS', { ...booking, receiptNo: editValue }, 'id');
            setEditingReceiptId(null);
            showLedgerToast('SUCCESS', `Receipt #${editValue} updated successfully.`);
            if (onRefresh) onRefresh();
        } catch (e) {
            showLedgerToast('ERROR', 'Registry Sync Failed.');
        } finally {
            setIsSaving(false);
        }
    };

    const handleDirectPrintReceipt = (booking: Booking) => {
        setSelectedReceipt(booking);
        setTimeout(() => {
            printHtmlElementDirect('receipt-printable-area', {
                title: `Receipt_${booking.receiptNo || booking.id.slice(-6).toUpperCase()}`,
                format: 'A4',
                inkSafe: true
            });
        }, 160);
    };

    const handleDownloadJpg = async (booking: Booking) => {
        const element = document.getElementById('receipt-printable-area');
        if (!element) return;

        setIsGenerating(true);
        try {
          await safeHtml2Jpg(element, {
            filename: `Receipt_${booking.receiptNo || booking.id.slice(-6).toUpperCase()}.jpg`,
            scale: 2,
            quality: 0.92,
            backgroundColor: '#ffffff'
          });
        } catch (err: any) {
          console.error("JPG Export Error:", err);
        } finally {
          setIsGenerating(false);
        }
    };

    const inputClasses = `w-full pl-10 pr-4 py-2 rounded-xl border text-xs font-semibold outline-none transition-all ${isRoyal ? 'bg-[#000d2b] border-[#D4AF37]/20 text-[#F5F5DC] focus:border-[#D4AF37]' : (isLuxury ? 'bg-zinc-900 border-zinc-800 text-amber-50 focus:border-amber-500' : 'bg-white border-slate-200 focus:border-brand-500/50')}`;

    const formatTime = (timeStr: string) => {
        if (!timeStr) return 'N/A';
        try {
            // Handle full ISO strings (e.g. 2023-10-27T20:30:00.000Z)
            // We treat the time part as already being in the desired timezone (IST) if it comes from our backend
            if (timeStr.includes('T')) {
                const timePart = timeStr.split('T')[1].split('.')[0]; // 20:30:00
                const [h, m] = timePart.split(':');
                const hour = parseInt(h);
                const ampm = hour >= 12 ? 'PM' : 'AM';
                const displayH = hour % 12 || 12;
                return `${displayH}:${m} ${ampm}`;
            }
            
            // Handle HH:mm format
            const parts = timeStr.split(':');
            if (parts.length >= 2) {
                const h = parseInt(parts[0]);
                const m = parts[1].substring(0, 2);
                const ampm = h >= 12 ? 'PM' : 'AM';
                const displayH = h % 12 || 12;
                return `${displayH}:${m} ${ampm}`;
            }
            return timeStr;
        } catch (e) { return timeStr; }
    };

    const formatDateTime = (dateStr: string) => {
        if (!dateStr) return 'N/A';
        try {
            return formatIST(dateStr);
        } catch (e) { return dateStr; }
    };


    return (
        <div className="w-full max-w-7xl mx-auto space-y-2 pad-20-9-compact animate-in fade-in duration-300 relative pb-10">
            {ledgerToast && (
                <div className={`p-3 rounded-2xl border flex items-center justify-between gap-2 text-xs font-black shadow-md ${
                    ledgerToast.type === 'SUCCESS'
                        ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-700 dark:text-emerald-300'
                        : 'bg-rose-500/15 border-rose-500/40 text-rose-700 dark:text-rose-300'
                }`}>
                    <span>{ledgerToast.text}</span>
                    <button type="button" onClick={() => setLedgerToast(null)} className="p-1 cursor-pointer shrink-0">
                        <X className="w-3.5 h-3.5" />
                    </button>
                </div>
            )}
            {isLoading && <FinancialLedgerSkeleton theme={theme} />}

            {!isLoading && (
              <>
            {/* EXECUTIVE REGISTRY KPI SUMMARY BANNER (ULTRA-COMPACT AUTO-ADJUSTING MOBILE) */}
            <div className="grid grid-cols-6 sm:grid-cols-3 lg:grid-cols-5 gap-1 sm:gap-2">
                {/* Total Receipts */}
                <div className={`col-span-3 sm:col-span-1 p-1.5 sm:p-2.5 rounded-lg sm:rounded-xl border flex items-center justify-between gap-1 min-w-0 transition-all ${
                    isRoyal ? 'bg-[#001f4d]/80 border-[#D4AF37]/30 text-white' : 
                    isLuxury ? 'bg-zinc-900 border-zinc-800 text-white' : 
                    'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800'
                }`}>
                    <div className="min-w-0">
                        <p className="text-[8.5px] sm:text-[9.5px] font-bold uppercase tracking-wide opacity-65 truncate leading-tight">Total Receipts</p>
                        <p className="text-sm sm:text-lg font-black font-mono tabular-nums mt-0.5 leading-tight truncate">{registryStats.totalCount}</p>
                    </div>
                    <div className="p-1 sm:p-1.5 rounded-md sm:rounded-lg bg-blue-500/10 text-blue-500 shrink-0">
                        <Receipt className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                    </div>
                </div>

                {/* Total Revenue */}
                <div className={`col-span-3 sm:col-span-1 p-1.5 sm:p-2.5 rounded-lg sm:rounded-xl border flex items-center justify-between gap-1 min-w-0 transition-all ${
                    isRoyal ? 'bg-[#001f4d]/80 border-[#D4AF37]/30 text-white' : 
                    isLuxury ? 'bg-zinc-900 border-zinc-800 text-white' : 
                    'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800'
                }`}>
                    <div className="min-w-0">
                        <p className="text-[8.5px] sm:text-[9.5px] font-bold uppercase tracking-wide opacity-65 truncate leading-tight">Collection</p>
                        <p className={`text-sm sm:text-lg font-black font-mono tabular-nums mt-0.5 leading-tight truncate ${isRoyal ? 'text-[#D4AF37]' : 'text-emerald-500'}`}>
                            ₹{registryStats.totalRevenue.toLocaleString()}
                        </p>
                    </div>
                    <div className="p-1 sm:p-1.5 rounded-md sm:rounded-lg bg-emerald-500/10 text-emerald-500 shrink-0">
                        <Banknote className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                    </div>
                </div>

                {/* Active Registries */}
                <div className={`col-span-2 sm:col-span-1 p-1.5 sm:p-2.5 rounded-lg sm:rounded-xl border flex items-center justify-between gap-1 min-w-0 transition-all ${
                    isRoyal ? 'bg-[#001f4d]/80 border-[#D4AF37]/30 text-white' : 
                    isLuxury ? 'bg-zinc-900 border-zinc-800 text-white' : 
                    'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800'
                }`}>
                    <div className="min-w-0">
                        <p className="text-[8px] sm:text-[9.5px] font-bold uppercase tracking-wide opacity-65 truncate leading-tight">Active</p>
                        <p className="text-[13px] sm:text-lg font-black font-mono tabular-nums mt-0.5 leading-tight text-blue-500 truncate">{registryStats.activeCount}</p>
                    </div>
                    <div className="p-1 sm:p-1.5 rounded-md sm:rounded-lg bg-blue-500/10 text-blue-500 shrink-0">
                        <ShieldCheck className="w-3 h-3 sm:w-4 sm:h-4" />
                    </div>
                </div>

                {/* Permanent vs Temporary */}
                <div className={`col-span-2 sm:col-span-1 p-1.5 sm:p-2.5 rounded-lg sm:rounded-xl border flex items-center justify-between gap-0.5 sm:gap-1 min-w-0 transition-all ${
                    isRoyal ? 'bg-[#001f4d]/80 border-[#D4AF37]/30 text-white' : 
                    isLuxury ? 'bg-zinc-900 border-zinc-800 text-white' : 
                    'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800'
                }`}>
                    <div className="min-w-0">
                        <p className="text-[8px] sm:text-[9.5px] font-bold uppercase tracking-wide opacity-65 truncate leading-tight">Seat / Temp</p>
                        <div className="flex items-center gap-1 mt-0.5 whitespace-nowrap">
                            <span className="text-[10px] sm:text-[11px] font-black font-mono tabular-nums text-blue-500">🪑{registryStats.permCount}</span>
                            <span className="text-[9px] opacity-40">|</span>
                            <span className="text-[10px] sm:text-[11px] font-black font-mono tabular-nums text-amber-500">⚡{registryStats.tempCount}</span>
                        </div>
                    </div>
                    <div className="hidden xs:flex sm:flex p-1 sm:p-1.5 rounded-md sm:rounded-lg bg-amber-500/10 text-amber-500 shrink-0">
                        <Zap className="w-3 h-3 sm:w-4 sm:h-4" />
                    </div>
                </div>

                {/* Cancelled Registries */}
                <div className={`col-span-2 sm:col-span-1 p-1.5 sm:p-2.5 rounded-lg sm:rounded-xl border flex items-center justify-between gap-1 min-w-0 transition-all ${
                    isRoyal ? 'bg-[#001f4d]/80 border-[#D4AF37]/30 text-white' : 
                    isLuxury ? 'bg-zinc-900 border-zinc-800 text-white' : 
                    'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800'
                }`}>
                    <div className="min-w-0">
                        <p className="text-[8px] sm:text-[9.5px] font-bold uppercase tracking-wide opacity-65 truncate leading-tight">Cancel</p>
                        <p className="text-[13px] sm:text-lg font-black font-mono tabular-nums mt-0.5 leading-tight text-rose-500 truncate">{registryStats.cancelledCount}</p>
                    </div>
                    <div className="p-1 sm:p-1.5 rounded-md sm:rounded-lg bg-rose-500/10 text-rose-500 shrink-0">
                        <Ban className="w-3 h-3 sm:w-4 sm:h-4" />
                    </div>
                </div>
            </div>

            {verificationResult && (
                <div ref={detailsRef} className="space-y-2.5 animate-in slide-in-from-top-2 duration-200 scroll-mt-24">
                    {verificationResult.status === 'SUCCESS' && verificationResult.booking ? (() => {
                        const b = verificationResult.booking;
                        const u = verificationResult.user;
                        const ext = verificationResult.extensionData;
                        const approver = users.find(adm => adm.id === b.approvedBy)?.name || 'System Master';
                        
                        // Use extension data if available, otherwise fallback to booking data
                        const finalOnlineAmount = ext?.amount || b.onlineAmount || 0;
                        const finalTxTime = ext?.transactionTime || b.onlineTime || b.transactionTime;
                        const finalPayerName = ext?.paymentName || b.paymentName;
                        const finalUpiRef = ext?.upiReference || b.upiReference;

                        const isDarkSurface = isRoyal || isLuxury || isDark;
                        const subCardClass = isRoyal
                            ? 'bg-[#001f4d]/75 border-[#D4AF37]/20 text-white'
                            : isLuxury
                                ? 'bg-zinc-900/90 border-amber-500/20 text-amber-50'
                                : isDark
                                    ? 'bg-slate-800/80 border-slate-700/80 text-slate-100'
                                    : 'bg-slate-50 border-slate-200/80 text-slate-800';
                        const extSubCardClass = isRoyal
                            ? 'bg-[#002366]/90 border-[#D4AF37]/40 text-white'
                            : isLuxury
                                ? 'bg-amber-950/35 border-amber-500/35 text-amber-50'
                                : isDark
                                    ? 'bg-amber-950/30 border-amber-500/30 text-amber-100'
                                    : 'bg-amber-50 border-amber-200 text-slate-800';
                        const subDividerClass = isRoyal
                            ? 'border-[#D4AF37]/15'
                            : isLuxury
                                ? 'border-amber-500/15'
                                : isDark
                                    ? 'border-slate-700/80'
                                    : 'border-slate-200/80';
                        const labelMutedClass = isRoyal
                            ? 'text-[#F5F5DC]/65'
                            : isLuxury
                                ? 'text-amber-200/60'
                                : isDark
                                    ? 'text-slate-400'
                                    : 'text-slate-500';
                        const accentTextClass = isRoyal
                            ? 'text-[#D4AF37]'
                            : isLuxury
                                ? 'text-amber-400'
                                : isDark
                                    ? 'text-blue-400'
                                    : 'text-brand-600';

                        return (
                        <div className="space-y-1.5 sm:space-y-2">
                        <Card
                            theme={theme}
                            className={`!p-0 overflow-hidden rounded-xl sm:rounded-2xl shadow-xl border ${
                                isRoyal
                                    ? 'border-[#D4AF37]/35 bg-[#001438]'
                                    : isLuxury
                                        ? 'border-amber-500/25 bg-zinc-950'
                                        : isDark
                                            ? 'border-slate-700/80 bg-slate-900'
                                            : 'border-slate-200 bg-white'
                            }`}
                        >
                            <div
                                id="admin-receipt-printable-area"
                                className={
                                    isRoyal
                                        ? 'bg-[#001438] text-white'
                                        : isLuxury
                                            ? 'bg-zinc-950 text-amber-50'
                                            : isDark
                                                ? 'bg-slate-900 text-slate-100'
                                                : 'bg-white text-slate-900'
                                }
                            >
                                <div
                                    className={`${
                                        isRoyal
                                            ? 'bg-gradient-to-r from-[#002366] to-[#001845] border-b border-[#D4AF37]/25'
                                            : isLuxury
                                                ? 'bg-gradient-to-r from-[#1c1917] to-[#0c0a09] border-b border-amber-500/20'
                                                : 'bg-slate-950 border-b border-slate-800'
                                    } p-2 sm:p-3 text-white flex items-center justify-between gap-2 relative overflow-hidden`}
                                >
                                    <div className="absolute -top-2 right-0 p-2 opacity-5 pointer-events-none"><ShieldCheck className="w-20 h-20 sm:w-28 sm:h-28" /></div>
                                    <div className="relative z-10 flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
                                        {u?.photoUrl ? (
                                            <div
                                                onClick={() => openStudentPhotoLightbox({
                                                    photoUrl: u.photoUrl!,
                                                    studentName: u.name,
                                                    studentPhone: u.phone,
                                                    seatNumber: seats.find(s => s.id === b.seatId || s.seatNumber === b.seatId)?.seatNumber || b.seatId,
                                                    expiryDate: b.endDate,
                                                    receiptNo: b.receiptNo,
                                                    user: u,
                                                    booking: b
                                                })}
                                                title="बड़ा फोटो देखें (Click to view full photo)"
                                                className="w-10 h-12 sm:w-14 sm:h-16 rounded-lg sm:rounded-xl overflow-hidden border border-[#D4AF37]/60 shadow-md cursor-pointer hover:scale-105 transition-transform shrink-0 bg-slate-900"
                                            >
                                                <img
                                                    src={convertGoogleDriveUrlToDirect(u.photoUrl)}
                                                    alt={u.name}
                                                    className="w-full h-full object-cover"
                                                />
                                            </div>
                                        ) : (
                                            <div className={`w-10 h-12 sm:w-14 sm:h-16 rounded-lg sm:rounded-xl flex items-center justify-center font-black text-base sm:text-xl shadow-md shrink-0 ${isRoyal ? 'bg-[#D4AF37] text-[#001A4D]' : isLuxury ? 'bg-amber-500 text-zinc-950' : 'bg-brand-600 text-white'}`}>{(u?.name || 'M').charAt(0).toUpperCase()}</div>
                                        )}
                                        <div className="min-w-0 flex-1 text-left">
                                            <h4 className="text-xs sm:text-base font-black uppercase tracking-tight truncate leading-tight">{u?.name}</h4>
                                            <div className="flex flex-wrap items-center gap-1 mt-0.5">
                                                <Badge status={b.status} />
                                                <span className="text-[8.5px] sm:text-[9.5px] font-bold uppercase tracking-wider opacity-70 truncate">PIN: {u?.pin}</span>
                                            </div>
                                        </div>
                                    </div>
                                    <div className="relative z-10 text-right flex items-center gap-1.5 sm:gap-2.5 shrink-0">
                                        {(() => {
                                            const paidAmt = getBookingPaidAmount(b);
                                            const totalFee = getBookingTotalFee(b);
                                            const breakdown = getBookingInstallmentBreakdown(b);
                                            return (
                                                <div className="min-w-0">
                                                    <p className="text-[7px] sm:text-[8px] font-black uppercase tracking-[0.14em] opacity-55 leading-none">Collection</p>
                                                    <p className={`text-lg sm:text-2xl font-black font-mono tabular-nums leading-tight ${isRoyal ? 'text-[#D4AF37]' : isLuxury ? 'text-amber-400' : 'text-emerald-400'}`}>₹{paidAmt}</p>
                                                    {breakdown.isMulti && (
                                                        <p className="text-[8.5px] sm:text-[10px] font-mono font-bold text-emerald-300 leading-tight">
                                                            ({breakdown.expression}) • ₹{totalFee}
                                                        </p>
                                                    )}
                                                </div>
                                            );
                                        })()}
                                        <button onClick={() => setVerificationResult(null)} className="p-1 sm:p-1.5 bg-white/10 rounded-lg hover:bg-white/20 transition-all cursor-pointer shrink-0"><X className="w-3.5 h-3.5 sm:w-4 sm:h-4 opacity-80" /></button>
                                    </div>
                                </div>

                                <div className="p-1.5 sm:p-3 grid grid-cols-2 lg:grid-cols-4 gap-1.5 sm:gap-2.5">
                                    {/* Identity & Node */}
                                    <div className="flex flex-col min-w-0">
                                        <h5 className={`text-[8px] sm:text-[9px] font-black uppercase tracking-[0.12em] flex items-center gap-1 mb-1 truncate ${labelMutedClass}`}><UserIcon className={`w-2.5 h-2.5 sm:w-3 sm:h-3 shrink-0 ${accentTextClass}`} /> Identity Hub</h5>
                                        <div className={`p-1.5 sm:p-2.5 rounded-lg sm:rounded-xl border flex-1 space-y-1 text-[10px] sm:text-xs min-w-0 ${subCardClass}`}>
                                            <div className="flex justify-between items-center gap-1 min-w-0">
                                                <span className={`text-[7.5px] sm:text-[8px] font-bold uppercase shrink-0 ${labelMutedClass}`}>User</span>
                                                <span className={`font-black truncate ${accentTextClass}`}>@{u?.username}</span>
                                            </div>
                                            <div className="flex justify-between items-center gap-1 min-w-0">
                                                <span className={`text-[7.5px] sm:text-[8px] font-bold uppercase shrink-0 ${labelMutedClass}`}>Phone</span>
                                                <span className="font-black font-mono tabular-nums truncate">{u?.phone}</span>
                                            </div>
                                            <div className={`pt-1 border-t ${subDividerClass}`}>
                                                {(b.memberstypetp === 'TEMPORARY' || b.bookingType === 'TEMPORARY' || (b as any).membershipType === 'TEMPORARY') ? (
                                                    <span className={`text-[7.5px] sm:text-[8.5px] font-black uppercase px-1.5 py-0.5 rounded border inline-flex items-center gap-0.5 max-w-full truncate ${isDarkSurface ? 'bg-amber-500/20 text-amber-300 border-amber-500/35' : 'bg-amber-500/15 text-amber-700 border-amber-500/35'}`}>
                                                        <Zap className="w-2.5 h-2.5 text-amber-400 shrink-0" />
                                                        <span className="truncate">TEMP (NO SEAT)</span>
                                                    </span>
                                                ) : (
                                                    <span className={`text-[7.5px] sm:text-[8.5px] font-black uppercase px-1.5 py-0.5 rounded border inline-flex items-center gap-0.5 max-w-full truncate ${isDarkSurface ? 'bg-blue-500/20 text-blue-300 border-blue-400/35' : 'bg-blue-500/15 text-blue-700 border-blue-500/35'}`}>
                                                        <span className="truncate">🪑 SEAT: {seats.find(s => s.id === b.seatId || s.seatNumber === b.seatId)?.seatNumber || b.seatId || 'N/A'}</span>
                                                    </span>
                                                )}
                                            </div>
                                        </div>
                                    </div>

                                    {/* Extension Specifics or Schedule */}
                                    {b.id.startsWith('b-ext-') ? (
                                        <div className="flex flex-col min-w-0">
                                            <h5 className={`text-[8px] sm:text-[9px] font-black uppercase tracking-[0.12em] flex items-center gap-1 mb-1 truncate ${labelMutedClass}`}><Zap className="w-2.5 h-2.5 sm:w-3 sm:h-3 text-amber-500 shrink-0" /> Extension</h5>
                                            <div className={`p-1.5 sm:p-2.5 rounded-lg sm:rounded-xl border flex-1 space-y-1 text-[10px] sm:text-xs min-w-0 ${extSubCardClass}`}>
                                                <div className="flex justify-between items-center gap-1 min-w-0">
                                                    <span className={`text-[7.5px] sm:text-[8px] font-bold uppercase shrink-0 ${labelMutedClass}`}>Prev</span>
                                                    <span className="font-black font-mono tabular-nums truncate">{new Date(b.startDate).toLocaleDateString()}</span>
                                                </div>
                                                <div className="flex justify-between items-center gap-1 min-w-0">
                                                    <span className={`text-[7.5px] sm:text-[8px] font-bold uppercase shrink-0 ${isDarkSurface ? 'text-amber-300' : 'text-amber-600'}`}>New Exp</span>
                                                    <span className={`font-black font-mono tabular-nums truncate ${isDarkSurface ? 'text-amber-300' : 'text-amber-700'}`}>{new Date(b.endDate).toLocaleDateString()}</span>
                                                </div>
                                                <div className={`pt-1 border-t flex justify-end ${subDividerClass}`}>
                                                    <Badge status="EXTENSION" />
                                                </div>
                                            </div>
                                        </div>
                                    ) : (
                                        <div className="flex flex-col min-w-0">
                                            <h5 className={`text-[8px] sm:text-[9px] font-black uppercase tracking-[0.12em] flex items-center gap-1 mb-1 truncate ${labelMutedClass}`}><CalendarDays className="w-2.5 h-2.5 sm:w-3 sm:h-3 text-blue-500 shrink-0" /> Schedule</h5>
                                            <div className={`p-1.5 sm:p-2.5 rounded-lg sm:rounded-xl border flex-1 space-y-1 text-[10px] sm:text-xs min-w-0 ${subCardClass}`}>
                                                <div className="flex justify-between items-center gap-1 min-w-0">
                                                    <span className={`text-[7.5px] sm:text-[8px] font-bold uppercase shrink-0 ${labelMutedClass}`}>Start</span>
                                                    <span className="font-black font-mono tabular-nums truncate">{new Date(b.startDate).toLocaleDateString()}</span>
                                                </div>
                                                <div className="flex justify-between items-center gap-1 min-w-0">
                                                    <span className={`text-[7.5px] sm:text-[8px] font-bold uppercase shrink-0 ${isDarkSurface ? 'text-rose-400' : 'text-red-500'}`}>Expiry</span>
                                                    <span className={`font-black font-mono tabular-nums truncate ${isDarkSurface ? 'text-rose-400' : 'text-red-600'}`}>{new Date(b.endDate).toLocaleDateString()}</span>
                                                </div>
                                                <div className={`text-[8px] sm:text-[8.5px] font-semibold pt-1 border-t truncate ${subDividerClass} ${labelMutedClass}`}>
                                                    Duration: {Math.ceil((new Date(b.endDate).getTime() - new Date(b.startDate).getTime()) / (1000 * 60 * 60 * 24))} Days
                                                </div>
                                            </div>
                                        </div>
                                    )}

                                    {/* Financial Trace */}
                                    <div className="flex flex-col min-w-0">
                                        <h5 className={`text-[8px] sm:text-[9px] font-black uppercase tracking-[0.12em] flex items-center gap-1 mb-1 truncate ${labelMutedClass}`}><Banknote className="w-2.5 h-2.5 sm:w-3 sm:h-3 text-emerald-500 shrink-0" /> Split</h5>
                                        <div className={`p-1.5 sm:p-2.5 rounded-lg sm:rounded-xl border flex-1 space-y-1 text-[10px] sm:text-xs min-w-0 ${subCardClass}`}>
                                            <div className="flex justify-between items-center gap-1 min-w-0">
                                                <span className={`text-[7.5px] sm:text-[8px] font-bold uppercase shrink-0 ${labelMutedClass}`}>Cash</span>
                                                <span className={`font-black font-mono tabular-nums truncate ${isDarkSurface ? 'text-emerald-400' : 'text-emerald-700'}`}>₹{b.cashAmount || 0}</span>
                                            </div>
                                            <div className="flex justify-between items-center gap-1 min-w-0">
                                                <span className={`text-[7.5px] sm:text-[8px] font-bold uppercase shrink-0 ${labelMutedClass}`}>Online</span>
                                                <span className={`font-black font-mono tabular-nums truncate ${isDarkSurface ? 'text-sky-400' : 'text-blue-700'}`}>₹{finalOnlineAmount}</span>
                                            </div>
                                            {(finalOnlineAmount > 0 || b.id.startsWith('b-ext-')) && (
                                                <div className={`pt-1 border-t text-[7.5px] sm:text-[8px] space-y-0.5 font-mono ${subDividerClass} ${labelMutedClass}`}>
                                                    <div className="flex justify-between gap-1 min-w-0">
                                                        <span className="shrink-0">TIME:</span>
                                                        <span className="font-bold truncate">{formatTime(finalTxTime) || 'N/A'}</span>
                                                    </div>
                                                    <div className="flex justify-between gap-1 min-w-0">
                                                        <span className="shrink-0">ID:</span>
                                                        <span className="font-bold truncate">{finalUpiRef || 'N/A'}</span>
                                                    </div>
                                                </div>
                                            )}
                                        </div>
                                    </div>

                                    {/* Audit & Signature */}
                                    <div className="flex flex-col min-w-0">
                                        <h5 className={`text-[8px] sm:text-[9px] font-black uppercase tracking-[0.12em] flex items-center gap-1 mb-1 truncate ${labelMutedClass}`}><ShieldCheck className="w-2.5 h-2.5 sm:w-3 sm:h-3 text-indigo-400 shrink-0" /> Signature</h5>
                                        <div className={`p-1.5 sm:p-2.5 rounded-lg sm:rounded-xl border flex-1 space-y-1 text-[10px] sm:text-xs min-w-0 ${subCardClass}`}>
                                            <div className="flex justify-between items-center gap-1 min-w-0">
                                                <span className={`text-[7.5px] sm:text-[8px] font-bold uppercase shrink-0 ${labelMutedClass}`}>Book</span>
                                                <span className="font-black text-[9px] sm:text-[10px] uppercase truncate">{b.receiptBookName}</span>
                                            </div>
                                            <div className="flex justify-between items-center gap-1 min-w-0">
                                                <span className={`text-[7.5px] sm:text-[8px] font-bold uppercase shrink-0 ${labelMutedClass}`}>Serial #</span>
                                                <span className={`font-mono font-black truncate ${accentTextClass}`}>#{b.receiptNo}</span>
                                            </div>
                                            <div className={`pt-1 border-t text-[7.5px] sm:text-[8px] flex justify-between items-center gap-1 min-w-0 ${subDividerClass}`}>
                                                <span className={`uppercase shrink-0 ${labelMutedClass}`}>By:</span>
                                                <span className={`font-bold uppercase truncate ${isRoyal ? 'text-[#D4AF37]' : isLuxury ? 'text-amber-300' : isDark ? 'text-indigo-300' : 'text-indigo-900'}`}>{approver}</span>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </div>
                            
                            <div
                                className={`p-1.5 sm:p-2.5 border-t flex flex-wrap items-center justify-between gap-1.5 sm:gap-2 ${
                                    isRoyal
                                        ? 'bg-[#001033]/90 border-[#D4AF37]/20'
                                        : isLuxury
                                            ? 'bg-zinc-900/90 border-amber-500/20'
                                            : isDark
                                                ? 'bg-slate-950/75 border-slate-800'
                                                : 'bg-slate-50 border-slate-200/80'
                                }`}
                            >
                                <div className="min-w-0">
                                    {b.status === 'CANCELLED' ? (
                                        <div className={`flex flex-col gap-0.5 p-1.5 sm:p-2 border rounded-lg text-[10px] sm:text-xs font-bold shadow-xs max-w-md ${
                                            isDarkSurface
                                                ? 'bg-rose-950/40 border-rose-500/35 text-rose-300'
                                                : 'bg-rose-50 border-rose-200 text-rose-700'
                                        }`}>
                                            <div className="flex items-center gap-1">
                                                <Ban className={`w-3 h-3 shrink-0 ${isDarkSurface ? 'text-rose-400' : 'text-rose-600'}`} />
                                                <span className="truncate">रसीद निरस्त (CANCELLED)</span>
                                            </div>
                                            {b.cancellationReason && (
                                                <p className={`text-[9.5px] font-medium ${isDarkSurface ? 'text-rose-200/90' : 'text-rose-800'}`}>कारण: {b.cancellationReason}</p>
                                            )}
                                            {b.cancellationSeatAction === 'SEAT_RETAINED_FOR_FUTURE' ? (
                                                <p className={`text-[9.5px] font-bold px-1.5 py-0.5 rounded border ${
                                                    isDarkSurface
                                                        ? 'bg-blue-500/15 text-blue-300 border-blue-400/30'
                                                        : 'bg-blue-100/80 text-blue-700 border-blue-200'
                                                }`}>
                                                    🛡️ सीट #{b.cancellationSeatNumber || 'N/A'} आगामी रसीद (#{b.cancellationFutureReceiptNo || 'Coming Soon'}) के लिए सुरक्षित
                                                </p>
                                            ) : b.cancellationSeatNumber ? (
                                                <p className={`text-[9.5px] font-semibold px-1.5 py-0.5 rounded ${
                                                    isDarkSurface
                                                        ? 'bg-rose-500/15 text-rose-300'
                                                        : 'bg-rose-100/60 text-rose-600'
                                                }`}>
                                                    🪑 सीट #{b.cancellationSeatNumber} खाली (Vacated)
                                                </p>
                                            ) : null}
                                        </div>
                                    ) : (
                                        canCancel && (
                                            <button 
                                                type="button"
                                                onClick={() => handleOpenCancelModal(b)}
                                                className={`px-2 sm:px-3 py-1 sm:py-1.5 rounded-lg border text-[10px] sm:text-xs font-bold flex items-center gap-1 transition-all cursor-pointer active:scale-95 ${
                                                    isDarkSurface
                                                        ? 'bg-rose-500/15 hover:bg-rose-600 text-rose-300 hover:text-white border-rose-500/35'
                                                        : 'bg-rose-50 hover:bg-rose-600 text-rose-600 hover:text-white border-rose-200'
                                                }`}
                                            >
                                                <Ban className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
                                                <span className="sm:hidden">Cancel Receipt</span>
                                                <span className="hidden sm:inline">रसीद निरस्त करें (Cancel Receipt)</span>
                                            </button>
                                        )
                                    )}
                                </div>
                                <div className="flex items-center gap-1.5 ml-auto">
                                    <Button 
                                        theme={theme} 
                                        onClick={() => handleDirectPrintReceipt(b)}
                                        className="rounded-lg px-2.5 sm:px-3.5 py-1 sm:py-1.5 text-[10px] sm:text-xs font-bold"
                                    >
                                        <Printer className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                                        Print
                                    </Button>
                                    <Button variant="secondary" theme={theme} onClick={() => setVerificationResult(null)} className="rounded-lg px-2.5 sm:px-3.5 py-1 sm:py-1.5 text-[10px] sm:text-xs">Close</Button>
                                </div>
                            </div>
                        </Card>

                        {/* HISTORICAL TIMELINE FOR THIS MEMBER */}
                        {memberHistory.length > 0 && (
                            <div className="space-y-1.5">
                                <h5 className="text-[9.5px] font-black uppercase tracking-[0.2em] opacity-40 px-1 flex items-center gap-1.5"><History className="w-3 h-3" /> Personnel Archival Trail</h5>
                                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
                                    {memberHistory.map(hist => (
                                        <Card 
                                            key={hist.id} 
                                            theme={theme} 
                                            onClick={() => handleIdSelect(hist)}
                                            className="p-2.5 border border-dashed border-gray-200 dark:border-white/10 hover:border-brand-500 transition-all cursor-pointer group bg-white/40 dark:bg-black/20 rounded-xl"
                                        >
                                            <div className="flex justify-between items-start mb-1.5">
                                                <Badge status={hist.status} />
                                                <ArrowRight className="w-3 h-3 opacity-0 group-hover:opacity-100 transition-all" />
                                            </div>
                                            <p className="text-xs font-black text-gray-800 dark:text-gray-200">#REC {hist.receiptNo}</p>
                                            <div className="flex justify-between items-end mt-1">
                                                <p className="text-[8px] font-bold opacity-40 uppercase">{new Date(hist.startDate).toLocaleDateString()} - {new Date(hist.endDate).toLocaleDateString()}</p>
                                                <p className="text-xs font-black text-brand-600">₹{hist.amount}</p>
                                            </div>
                                        </Card>
                                    ))}
                                </div>
                            </div>
                        )}
                        </div>
                    )})() : (
                        <Card theme={theme} className="p-6 text-center space-y-3 rounded-2xl border border-red-500/20 bg-red-500/5">
                            <AlertCircle className="w-10 h-10 mx-auto text-red-500" />
                            <div>
                                <h4 className="text-lg font-black uppercase tracking-tight text-red-600">Registry Not Found</h4>
                                <p className="text-xs font-bold opacity-60 uppercase mt-1">This document node does not exist in the Cloud Ledger.</p>
                            </div>
                            <Button variant="secondary" theme={theme} onClick={() => setVerificationResult(null)} className="rounded-xl px-6 py-1.5 text-xs">Dismiss Error</Button>
                        </Card>
                    )}
                </div>
            )}

            {/* MAIN LEDGER DATA INTERFACE */}
            <div ref={ledgerTableRef} className="scroll-mt-6" />
            <Card
                theme={theme}
                className={`!p-0 rounded-xl sm:rounded-2xl shadow-xl overflow-visible border ${
                    isRoyal
                        ? 'border-[#D4AF37]/30 bg-[#001438]'
                        : isLuxury
                            ? 'border-amber-500/20 bg-zinc-950'
                            : isDark
                                ? 'border-slate-800 bg-slate-900'
                                : 'border-slate-200 bg-white'
                }`}
            >
                <div
                    className={`flex flex-col gap-1.5 p-1.5 sm:p-2.5 border-b ${
                        isRoyal
                            ? 'bg-[#001f4d]/60 border-[#D4AF37]/20'
                            : isLuxury
                                ? 'bg-zinc-900/75 border-amber-500/15'
                                : isDark
                                    ? 'bg-slate-900/80 border-slate-800'
                                    : 'bg-slate-50/90 border-slate-200/80'
                    }`}
                >
                    {/* Row 1: Compact Mobile Search Node + QR Scanner + Filter Toggle */}
                    <div className="flex items-center gap-1 sm:gap-1.5 w-full min-w-0">
                        <div className="relative flex-1 min-w-0">
                            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 opacity-50 pointer-events-none" />
                            <input 
                                type="text" 
                                placeholder="Search Name, Phone, Receipt #, Seat..." 
                                className={inputClasses + " !rounded-lg pl-8 pr-7 h-8 sm:h-9 text-[11px] sm:text-xs shadow-xs w-full min-w-0"}
                                value={searchTerm}
                                onChange={(e) => {
                                    setSearchTerm(e.target.value);
                                    setShowSuggestions(true);
                                }}
                                onFocus={() => setShowSuggestions(true)}
                            />
                            {searchTerm && (
                                <button 
                                    type="button" 
                                    onClick={() => {
                                        clearSearch();
                                        setShowSuggestions(false);
                                    }} 
                                    className="absolute right-1.5 top-1/2 -translate-y-1/2 p-1 rounded-md text-gray-400 hover:text-red-500 hover:bg-red-500/10 active:scale-95 transition-all cursor-pointer z-10"
                                    title="Clear search"
                                    aria-label="Clear search"
                                >
                                    <X className="w-3.5 h-3.5" />
                                </button>
                            )}

                            {/* Upgraded Suggestions with Member + Receipt/Seat matching & full-width mobile popover */}
                            <SearchSuggestionsPopover
                                isOpen={showSuggestions && Boolean(searchTerm.trim())}
                                isLoading={isSearching}
                                theme={theme}
                                title="Registry Matches"
                                totalCount={matchingSuggestions.length}
                                onClose={() => setShowSuggestions(false)}
                                onViewDetailsBelow={() => {
                                    setShowSuggestions(false);
                                    ledgerTableRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                                }}
                            >
                                {matchingSuggestions.map(item => (
                                    <button
                                        key={item.key}
                                        type="button"
                                        onClick={() => {
                                            setDirectSearchTerm(item.searchValue);
                                            setShowSuggestions(false);
                                            if (item.booking) {
                                                handleIdSelect(item.booking);
                                            }
                                        }}
                                        className={`w-full text-left px-3 py-2 min-h-[40px] flex items-center justify-between gap-2 border-b last:border-b-0 transition-all hover:bg-brand-500/10 cursor-pointer ${
                                            (isDark || isRoyal || isLuxury)
                                                ? 'border-zinc-850 text-zinc-100 hover:text-brand-400' 
                                                : 'border-slate-100 text-slate-755 hover:bg-brand-50/50 hover:text-brand-600'
                                        }`}
                                    >
                                        <div className="flex items-center gap-2 min-w-0 flex-1">
                                            <div className={`w-6 h-6 sm:w-7 sm:h-7 rounded-lg flex items-center justify-center font-black text-[10px] text-white shrink-0 ${
                                                item.type === 'RECEIPT'
                                                    ? 'bg-emerald-600'
                                                    : (isDark || isRoyal || isLuxury) ? 'bg-zinc-800' : 'bg-brand-600'
                                            }`}>
                                                {item.type === 'RECEIPT' ? '#' : (item.title || 'M').charAt(0).toUpperCase()}
                                            </div>
                                            <div className="min-w-0 flex-1">
                                                <p className="font-extrabold text-[11px] truncate uppercase leading-tight">{item.title}</p>
                                                <p className="text-[9px] opacity-65 truncate">{item.subtitle}</p>
                                            </div>
                                        </div>
                                        <div className="flex items-center gap-1 shrink-0">
                                            <span className={`text-[8px] font-black uppercase px-1.5 py-0.5 rounded ${
                                                item.badge === 'CANCELLED'
                                                    ? 'bg-rose-500/20 text-rose-500'
                                                    : item.type === 'RECEIPT'
                                                        ? 'bg-emerald-500/15 text-emerald-500'
                                                        : 'bg-brand-500/15 text-brand-500'
                                            }`}>
                                                {item.badge}
                                            </span>
                                            <ChevronRight className="w-3.5 h-3.5 opacity-50" />
                                        </div>
                                    </button>
                                ))}
                            </SearchSuggestionsPopover>
                        </div>

                        {/* Scanner Button */}
                        <button
                            type="button"
                            onClick={() => startScanner()}
                            className={`h-8 sm:h-9 px-2.5 rounded-lg flex items-center justify-center gap-1 font-black uppercase text-[10px] tracking-wider transition-all border shrink-0 ${
                                isRoyal 
                                ? 'bg-gradient-to-r from-[#D4AF37] to-[#B3922E] border-[#D4AF37]/40 text-[#001033] hover:brightness-110' 
                                : (isLuxury ? 'bg-amber-500 border-amber-600/30 text-[#121212] hover:bg-amber-400' : 'bg-brand-600 hover:bg-brand-700 text-white border-brand-500/20')
                            } shadow-xs hover:scale-[1.01] active:scale-95 cursor-pointer`}
                            title="Scan QR Code"
                        >
                            <Scan className="w-3.5 h-3.5 shrink-0" />
                            <span className="hidden sm:inline">Scan</span>
                        </button>

                        {/* Mobile Filter Expand Toggle */}
                        <button
                            type="button"
                            onClick={() => setShowAdvancedFilters(!showAdvancedFilters)}
                            className={`lg:hidden px-2 h-8 sm:h-9 rounded-lg border text-[9.5px] font-bold uppercase tracking-wider flex items-center gap-1 shrink-0 transition-all cursor-pointer ${
                                showAdvancedFilters || filterBook !== 'ALL' || filterStatus !== 'ALL' || filterMembershipType !== 'ALL' || filterType !== 'ALL' || managerFilter !== 'ALL'
                                    ? (isRoyal ? 'bg-[#D4AF37] border-[#D4AF37] text-[#001033] shadow-xs' : isLuxury ? 'bg-amber-500 border-amber-400 text-zinc-950 shadow-xs' : 'bg-brand-600 border-brand-500 text-white shadow-xs')
                                    : (isRoyal
                                        ? 'bg-[#001033] border-[#D4AF37]/30 text-[#F5F5DC] hover:bg-[#001a4d]'
                                        : isLuxury
                                            ? 'bg-zinc-950 border-amber-500/25 text-amber-100 hover:bg-zinc-900'
                                            : isDark
                                                ? 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700'
                                                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100')
                            }`}
                        >
                            <Filter className="w-3 h-3" />
                            <span className="hidden xs:inline">Filters</span>
                        </button>
                    </div>

                    {/* Row 2: Compact Auto-Adjusting Layout Mode Switcher + Result Count */}
                    <div className="flex items-center justify-between gap-1.5 w-full min-w-0">
                        <div
                            className={`flex items-center rounded-lg border p-0.5 shadow-xs overflow-x-auto no-scrollbar max-w-full gap-0.5 min-w-0 ${
                                isRoyal
                                    ? 'bg-[#001033] border-[#D4AF37]/25'
                                    : isLuxury
                                        ? 'bg-zinc-950 border-amber-500/20'
                                        : isDark
                                            ? 'bg-slate-950 border-slate-700/80'
                                            : 'bg-white border-slate-200'
                            }`}
                        >
                            {([
                                { id: 'AUTO', label: 'Auto' },
                                { id: 'CARDS', label: '🪪 Cards' },
                                { id: 'BIG_PHOTO', label: '🖼️ Photo' },
                                { id: 'TABLE', label: '📊 Table' }
                            ] as const).map(mode => (
                                <button
                                    key={mode.id}
                                    type="button"
                                    onClick={() => setLayoutMode(mode.id)}
                                    className={`px-2 sm:px-2.5 py-1 rounded-md text-[9px] sm:text-[9.5px] font-black uppercase transition-all flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0 ${
                                        layoutMode === mode.id
                                            ? (isRoyal
                                                ? 'bg-[#D4AF37] text-[#001033] font-black shadow-xs'
                                                : isLuxury
                                                    ? 'bg-amber-500 text-zinc-950 font-black shadow-xs'
                                                    : 'bg-brand-600 text-white shadow-xs')
                                            : (isRoyal
                                                ? 'text-[#F5F5DC]/75 hover:text-white hover:bg-white/10'
                                                : isLuxury
                                                    ? 'text-amber-100/70 hover:text-amber-50 hover:bg-white/10'
                                                    : isDark
                                                        ? 'text-slate-300 hover:text-white hover:bg-slate-800'
                                                        : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100')
                                    }`}
                                    title={`Switch View Style: ${mode.label} (Auto-saved)`}
                                >
                                    <span>{mode.label}</span>
                                </button>
                            ))}
                        </div>

                        <div className="flex items-center gap-1 shrink-0 text-[9px] sm:text-[10px] font-black uppercase tabular-nums">
                            <span
                                className={`px-1.5 sm:px-2 py-1 rounded-lg border ${
                                    isRoyal
                                        ? 'bg-[#001033] border-[#D4AF37]/25 text-[#D4AF37]'
                                        : isLuxury
                                            ? 'bg-zinc-950 border-amber-500/20 text-amber-300'
                                            : isDark
                                                ? 'bg-slate-800 border-slate-700 text-slate-200'
                                                : 'bg-white border-slate-200 text-slate-700'
                                }`}
                            >
                                {filtered.length} Found
                            </span>
                            {(searchTerm || filterBook !== 'ALL' || filterStatus !== 'ALL' || filterMembershipType !== 'ALL' || filterType !== 'ALL' || managerFilter !== 'ALL') && (
                                <button
                                    type="button"
                                    onClick={() => {
                                        clearSearch();
                                        setFilterBook('ALL');
                                        setFilterStatus('ALL');
                                        setFilterMembershipType('ALL');
                                        setFilterType('ALL');
                                        setManagerFilter('ALL');
                                    }}
                                    className="px-1.5 sm:px-2 py-1 rounded-lg bg-rose-500/15 text-rose-500 border border-rose-500/25 hover:bg-rose-500/25 cursor-pointer"
                                    title="Reset all filters"
                                >
                                    Reset
                                </button>
                            )}
                        </div>
                    </div>
                    
                    {/* Collapsible Filter Bar on Mobile, Always Visible on Desktop */}
                    <div className={`${showAdvancedFilters ? 'flex' : 'hidden lg:flex'} flex-wrap items-center gap-1 sm:gap-1.5 pt-1 border-t border-white/5`}>
                        <select 
                            value={managerFilter}
                            onChange={(e) => setManagerFilter(e.target.value)}
                            className={`px-2 py-1 h-8 rounded-lg border text-[9px] font-bold outline-none appearance-none cursor-pointer uppercase ${isRoyal ? 'bg-[#001033] border-[#D4AF37]/20 text-[#D4AF37]' : (isLuxury ? 'bg-neutral-800 border-neutral-700 text-amber-50' : 'bg-white border-gray-200 text-slate-700')}`}
                        >
                            <option value="ALL">All Managers</option>
                            <option value={currentUser.id}>My Work</option>
                            {managers.filter(m => m.id !== currentUser.id).map(m => (
                                <option key={m.id} value={m.id}>{m.name}</option>
                            ))}
                        </select>

                        <select 
                            value={filterStatus}
                            onChange={(e) => setFilterStatus(e.target.value as ReceiptStatusFilter)}
                            className={`px-2 py-1 h-8 rounded-lg border text-[9px] font-bold outline-none appearance-none cursor-pointer uppercase ${isRoyal ? 'bg-[#001033] border-[#D4AF37]/20 text-[#D4AF37]' : (isLuxury ? 'bg-neutral-800 border-neutral-700 text-amber-50' : 'bg-white border-gray-200 text-slate-700')}`}
                        >
                            <option value="ALL">All Status</option>
                            <option value="APPROVED">Active</option>
                            <option value="EXPIRED">Expired</option>
                            <option value="COMING_SOON">Future</option>
                            <option value="CANCELLED">Cancelled (निरस्त)</option>
                        </select>

                        <select 
                            value={filterMembershipType}
                            onChange={(e) => setFilterMembershipType(e.target.value as any)}
                            className={`px-2 py-1 h-8 rounded-lg border text-[9px] font-bold outline-none appearance-none cursor-pointer uppercase ${isRoyal ? 'bg-[#001033] border-[#D4AF37]/20 text-[#D4AF37]' : (isLuxury ? 'bg-neutral-800 border-neutral-700 text-amber-50' : 'bg-white border-gray-200 text-slate-700')}`}
                            title="Filter by Membership Type"
                        >
                            <option value="ALL">All Memberships</option>
                            <option value="PERMANENT">🪑 Permanent (स्थायी)</option>
                            <option value="TEMPORARY">⚡ Temporary (अस्थायी)</option>
                        </select>

                        <select 
                            value={filterType}
                            onChange={(e) => setFilterType(e.target.value as any)}
                            className={`px-2 py-1 h-8 rounded-lg border text-[9px] font-bold outline-none appearance-none cursor-pointer uppercase ${isRoyal ? 'bg-[#001033] border-[#D4AF37]/20 text-[#D4AF37]' : (isLuxury ? 'bg-neutral-800 border-neutral-700 text-amber-50' : 'bg-white border-gray-200 text-slate-700')}`}
                        >
                            <option value="ALL">All Types</option>
                            <option value="NEW">New</option>
                            <option value="EXTENSION">Extension</option>
                        </select>

                        <select 
                            value={filterBook}
                            onChange={(e) => setFilterBook(e.target.value)}
                            className={`px-2 py-1 h-8 rounded-lg border text-[9px] font-bold outline-none appearance-none cursor-pointer uppercase ${isRoyal ? 'bg-[#001033] border-[#D4AF37]/20 text-[#F5F5DC]' : (isLuxury ? 'bg-neutral-800 border-neutral-700 text-amber-50' : 'bg-white border-gray-200 text-slate-700')}`}
                        >
                            <option value="ALL">All Ledgers</option>
                            {books.map(bk => <option key={bk} value={bk}>{bk}</option>)}
                        </select>

                        <button 
                            onClick={() => setSortOrder(sortOrder === 'DESC' ? 'ASC' : 'DESC')}
                            className={`flex items-center gap-1 px-2.5 h-8 rounded-lg border text-[9px] font-black uppercase tracking-wider transition-all ${isRoyal ? 'bg-[#001033] border-[#D4AF37]/20 text-[#D4AF37]' : (isLuxury ? 'bg-neutral-800 border-neutral-700 text-amber-50' : 'bg-gray-50 border-gray-250 text-brand-600')}`}
                        >
                            {sortOrder === 'DESC' ? <SortDesc className="w-3 h-3" /> : <SortAsc className="w-3 h-3" />}
                            {sortOrder}
                        </button>

                        <button 
                            onClick={() => handleExportSpreadsheets(false)}
                            className={`flex items-center gap-1 px-2.5 h-8 rounded-lg border text-[9px] font-black uppercase tracking-wider transition-all shadow-xs ${
                                isRoyal 
                                ? 'bg-emerald-950/80 border-emerald-500/40 text-emerald-300 hover:bg-emerald-900' 
                                : 'bg-emerald-600 hover:bg-emerald-700 text-white border-emerald-500/20'
                            }`}
                            title="Export Multi-Sheet Master Excel"
                        >
                            <FileSpreadsheet className="w-3 h-3 text-emerald-300" />
                            <span>Excel</span>
                        </button>

                        <button 
                            onClick={() => exportFeeInstallmentsExcel(filtered.length > 0 ? filtered : allReceipts, users, seats, { institutionName: appSettings?.app_name || 'Super 100 Library' })}
                            className={`flex items-center gap-1 px-2.5 h-8 rounded-lg border text-[9px] font-black uppercase tracking-wider transition-all shadow-xs ${
                                isRoyal 
                                ? 'bg-amber-950/80 border-amber-500/40 text-amber-300 hover:bg-amber-900' 
                                : 'bg-amber-600 hover:bg-amber-700 text-white border-amber-500/20'
                            }`}
                            title="Export Dedicated Fee Installments Register"
                        >
                            <FileSpreadsheet className="w-3 h-3 text-amber-300" />
                            <span>Installments</span>
                        </button>

                        <button 
                            onClick={() => handleExportSpreadsheets(true)}
                            className={`flex items-center gap-1 px-2.5 h-8 rounded-lg border text-[9px] font-black uppercase tracking-wider transition-all shadow-xs ${
                                isRoyal 
                                ? 'bg-rose-950/80 border-rose-500/40 text-rose-300 hover:bg-rose-900' 
                                : 'bg-rose-600 hover:bg-rose-700 text-white border-rose-500/20'
                            }`}
                            title="Export Dedicated Cancelled Memberships Excel Sheet"
                        >
                            <Ban className="w-3 h-3 text-rose-300" />
                            <span>Cancelled</span>
                        </button>
                    </div>
                </div>

                {/* 1. MOBILE RESPONSIVE CARDS & BIG PHOTO GALLERY VIEW */}
                <div className={`p-2 ${
                    layoutMode === 'TABLE'
                        ? 'hidden'
                        : layoutMode === 'BIG_PHOTO'
                            ? 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3'
                            : layoutMode === 'CARDS'
                                ? 'grid grid-cols-1 md:grid-cols-2 gap-2.5'
                                : 'space-y-2 block md:hidden'
                }`}>
                    {filtered.slice(0, displayLimit).map((entry) => {
                        const m = users.find(u => u.id === entry.userId);
                        const isDup = duplicateIds.has(entry.id);
                        const isEditing = editingReceiptId === entry.id;
                        const isToday = new Date().toDateString() === new Date(entry.timestamp || entry.startDate).toDateString();
                        const isActive = entry.status === 'APPROVED';
                        const isTemp = entry.memberstypetp === 'TEMPORARY' || entry.bookingType === 'TEMPORARY' || (entry as any).membershipType === 'TEMPORARY' || (entry as any).type === 'TEMPORARY';
                        const seatObj = seats.find(s => s.id === entry.seatId || s.seatNumber === entry.seatId);

                        const cardBg = isDup 
                            ? 'bg-red-500/10 border-red-500/30' 
                            : entry.status === 'CANCELLED'
                                ? 'bg-rose-950/20 border-rose-500/30'
                                : entry.id.startsWith('b-ext-') 
                                    ? 'bg-amber-500/10 border-amber-500/30' 
                                    : isTemp 
                                        ? 'bg-amber-500/10 border-amber-500/30' 
                                        : isRoyal 
                                            ? 'bg-[#001f4d]/80 border-[#D4AF37]/30 text-white' 
                                            : isLuxury 
                                                ? 'bg-zinc-900 border-zinc-800 text-white' 
                                                : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white';

                        const handleOpenStudentPhoto = (e: React.MouseEvent) => {
                            e.stopPropagation();
                            if (m?.photoUrl) {
                                openStudentPhotoLightbox({
                                    photoUrl: m.photoUrl,
                                    studentName: m.name,
                                    studentPhone: m.phone,
                                    seatNumber: seatObj?.seatNumber || entry.seatId,
                                    cabinId: seatObj?.cabinId,
                                    expiryDate: entry.endDate,
                                    receiptNo: entry.receiptNo,
                                    paidAmount: entry.amount,
                                    user: m,
                                    booking: entry
                                });
                            }
                        };

                        return (
                            <div 
                                key={`m-reg-${entry.id}`} 
                                className={`p-3.5 rounded-2xl border transition-all space-y-2.5 shadow-md flex flex-col justify-between ${cardBg}`}
                            >
                                {/* Top Header: Book Name & Receipt Number */}
                                <div className="flex items-center justify-between gap-1.5 pb-1.5 border-b border-black/5 dark:border-white/5">
                                    <div className="flex items-center gap-1.5">
                                        {isActive && <div className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse shadow-[0_0_6px_rgba(16,185,129,0.8)]" title="Active Node"></div>}
                                        <span className={`font-black text-xs uppercase tracking-tight ${entry.id.startsWith('b-ext-') ? 'text-amber-500' : isTemp ? 'text-amber-500' : isRoyal ? 'text-[#D4AF37]' : 'text-brand-600'}`}>
                                            {entry.receiptBookName}
                                        </span>
                                        {entry.id.startsWith('b-ext-') && (
                                            <span className="text-[7.5px] font-black bg-amber-500 text-white px-1.5 py-0.2 rounded uppercase">Ext</span>
                                        )}
                                        {isTemp && (
                                            <span className="text-[7.5px] font-black bg-amber-500 text-white px-1.5 py-0.2 rounded uppercase">Temp</span>
                                        )}
                                    </div>

                                    <div className="flex items-center gap-1">
                                        {isEditing ? (
                                            <div className="flex items-center gap-1">
                                                <input autoFocus type="text" className="w-16 px-1.5 py-0.5 rounded border border-brand-500 text-xs font-black uppercase text-center" value={editValue} onChange={e => setEditValue(e.target.value)} onKeyDown={e => e.key === 'Enter' && handleSaveEdit(entry)} />
                                                <button onClick={() => handleSaveEdit(entry)} className="p-1 bg-emerald-500 text-white rounded shadow-xs active:scale-90"><Save className="w-3 h-3" /></button>
                                                <button onClick={() => setEditingReceiptId(null)} className="p-1 bg-red-100 text-red-500 rounded"><X className="w-3 h-3" /></button>
                                            </div>
                                        ) : (
                                            <div className="flex items-center gap-1">
                                                <span className={`px-2 py-0.5 rounded text-[10px] font-black font-mono border ${isDup ? 'bg-red-600 border-red-700 text-white animate-pulse' : 'bg-brand-500/10 border-brand-500/30 text-brand-500 dark:text-brand-400'}`}>
                                                    #{entry.receiptNo}
                                                </span>
                                                {canModifyRegistry && (
                                                    <button onClick={() => { setEditingReceiptId(entry.id); setEditValue(entry.receiptNo || ''); }} className="p-1 text-slate-400 hover:text-brand-500 transition-all cursor-pointer">
                                                        <Edit3 className="w-3 h-3" />
                                                    </button>
                                                )}
                                            </div>
                                        )}
                                    </div>
                                </div>

                                {/* Member Info & Allocation Row (Supports Big Photo Mode & Standard Card Mode) */}
                                {layoutMode === 'BIG_PHOTO' ? (
                                    <div className="flex items-center gap-3.5 py-1">
                                        <div
                                            onClick={handleOpenStudentPhoto}
                                            title={m?.photoUrl ? "बड़ा फोटो देखें (Click to zoom)" : m?.name}
                                            className={`w-24 h-32 rounded-2xl overflow-hidden shrink-0 border-2 shadow-md relative ${
                                                m?.photoUrl ? 'cursor-pointer group/rphoto border-brand-500/50 hover:scale-105 transition-transform' : 'border-slate-300 dark:border-slate-700'
                                            }`}
                                        >
                                            {m?.photoUrl ? (
                                                <>
                                                    <img
                                                        src={convertGoogleDriveUrlToDirect(m.photoUrl)}
                                                        alt={m.name}
                                                        className="w-full h-full object-cover"
                                                        loading="lazy"
                                                    />
                                                    <div className="absolute inset-0 bg-black/35 opacity-0 group-hover/rphoto:opacity-100 transition-opacity flex items-center justify-center">
                                                        <Eye className="w-5 h-5 text-white drop-shadow" />
                                                    </div>
                                                </>
                                            ) : (
                                                <div className={`w-full h-full flex flex-col items-center justify-center font-black text-2xl ${isRoyal ? 'bg-[#D4AF37] text-[#001A4D]' : isTemp ? 'bg-amber-600 text-white' : 'bg-brand-600 text-white'}`}>
                                                    <span>{m?.name?.charAt(0) || '?'}</span>
                                                    <span className="text-[8px] uppercase opacity-75 mt-1">No Photo</span>
                                                </div>
                                            )}
                                        </div>

                                        <div className="min-w-0 flex-1 space-y-1.5">
                                            <p className="font-black text-sm uppercase truncate leading-tight">
                                                {m?.name || 'Unknown'}
                                            </p>
                                            <p className="text-[11px] opacity-75 font-mono font-bold">📞 {m?.phone || 'No phone'}</p>
                                            <div className="flex flex-wrap items-center gap-1.5">
                                                {isTemp ? (
                                                    <span className="text-[8.5px] font-black uppercase px-2 py-0.5 rounded-md bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-500/40">
                                                        ⚡ Temporary
                                                    </span>
                                                ) : (
                                                    <span className="text-[8.5px] font-black uppercase px-2 py-0.5 rounded-md bg-blue-500/20 text-blue-700 dark:text-blue-300 border border-blue-500/40">
                                                        🪑 Seat {seatObj?.seatNumber || entry.seatId || 'N/A'}
                                                    </span>
                                                )}
                                            </div>
                                            <div className="pt-1">
                                                <span className="text-[8px] font-black uppercase opacity-60 block tracking-wider">Collection Amount</span>
                                                <span className={`text-lg font-black font-mono leading-none ${isRoyal ? 'text-[#D4AF37]' : 'text-emerald-500'}`}>
                                                    ₹{entry.amount}
                                                </span>
                                            </div>
                                        </div>
                                    </div>
                                ) : (
                                    <div className="flex items-start justify-between gap-2">
                                        <div className="flex items-center gap-2.5 min-w-0 flex-1">
                                            {m?.photoUrl ? (
                                                <div
                                                    onClick={handleOpenStudentPhoto}
                                                    title="बड़ा फोटो देखें (Click to zoom)"
                                                    className="w-12 h-15 rounded-xl overflow-hidden border-2 border-brand-500/40 shrink-0 shadow-sm cursor-pointer group/rphoto relative hover:scale-105 transition-transform bg-slate-900"
                                                >
                                                    <img
                                                        src={convertGoogleDriveUrlToDirect(m.photoUrl)}
                                                        alt={m.name}
                                                        className="w-full h-full object-cover"
                                                        loading="lazy"
                                                    />
                                                </div>
                                            ) : (
                                                <div className={`w-12 h-15 rounded-xl flex items-center justify-center font-black text-sm shrink-0 ${isRoyal ? 'bg-[#D4AF37] text-[#001A4D]' : isTemp ? 'bg-amber-600 text-white' : 'bg-brand-600 text-white'} shadow-sm`}>
                                                    {m?.name?.charAt(0) || '?'}
                                                </div>
                                            )}
                                            <div className="min-w-0 flex-1">
                                                <div className="flex items-center gap-1.5 flex-wrap">
                                                    <p className="font-black text-xs uppercase truncate max-w-[170px] leading-tight">
                                                        {m?.name || 'Unknown'}
                                                    </p>
                                                    {isTemp ? (
                                                        <span className="text-[7.5px] font-black uppercase px-1.5 py-0.2 rounded bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-500/40">
                                                            ⚡ Temp
                                                        </span>
                                                    ) : (
                                                        <span className="text-[7.5px] font-black uppercase px-1.5 py-0.2 rounded bg-blue-500/20 text-blue-700 dark:text-blue-300 border border-blue-500/40">
                                                            🪑 Seat {seatObj?.seatNumber || entry.seatId || 'N/A'}
                                                        </span>
                                                    )}
                                                </div>
                                                <p className="text-[10px] opacity-60 font-mono mt-0.5">📞 {m?.phone || 'No phone'}</p>
                                            </div>
                                        </div>

                                        {/* Amount Badge */}
                                        <div className="text-right shrink-0">
                                            <span className="text-[8px] font-black uppercase opacity-60 block tracking-wider">Amount</span>
                                            <span className={`text-base font-black font-mono leading-none ${isRoyal ? 'text-[#D4AF37]' : 'text-emerald-500'}`}>
                                                ₹{entry.amount}
                                            </span>
                                        </div>
                                    </div>
                                )}

                                {/* Status, Date & Audit Row */}
                                <div className="flex flex-wrap items-center justify-between gap-1 text-[10px] pt-1 border-t border-black/5 dark:border-white/5">
                                    <div className="flex items-center gap-1.5">
                                        <Badge status={entry.status} />
                                        {entry.status === 'CANCELLED' && (
                                            <span className="text-[7.5px] font-black font-mono px-1 py-0.2 rounded bg-rose-600 text-white uppercase">
                                                Cancelled
                                            </span>
                                        )}
                                    </div>
                                    <span className="opacity-50 font-mono text-[9.5px]">
                                        {formatDateTime(entry.timestamp || entry.transactionTime || entry.onlineTime || entry.startDate)}
                                    </span>
                                </div>

                                {/* Touch Action Bar */}
                                <div className="pt-1.5 border-t border-black/5 dark:border-white/5 flex items-center justify-between gap-1.5">
                                    <button 
                                        type="button"
                                        onClick={() => setSelectedReceipt(entry)}
                                        className={`flex-1 py-1.5 px-2 rounded-xl text-xs font-black uppercase tracking-wider flex items-center justify-center gap-1 transition-all active:scale-95 cursor-pointer shadow-xs ${
                                            isRoyal ? 'bg-[#D4AF37] text-slate-950 hover:bg-[#FFE885]' : 'bg-brand-600 hover:bg-brand-700 text-white'
                                        }`}
                                    >
                                        <Eye className="w-3.5 h-3.5" />
                                        <span>रसीद देखें</span>
                                    </button>

                                    {entry.status !== 'CANCELLED' && canCancel && (
                                        <button 
                                            type="button"
                                            onClick={() => handleOpenCancelModal(entry)}
                                            className="py-1.5 px-2.5 rounded-xl bg-rose-500/10 hover:bg-rose-600 text-rose-500 hover:text-white border border-rose-500/30 text-xs font-bold transition-all active:scale-95 cursor-pointer flex items-center gap-1"
                                            title="Cancel Receipt"
                                        >
                                            <Ban className="w-3.5 h-3.5" />
                                            <span>निरस्त</span>
                                        </button>
                                    )}

                                    <button 
                                        type="button"
                                        onClick={() => handleIdSelect(entry)} 
                                        className="p-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-brand-600 hover:text-white transition-all active:scale-95 cursor-pointer"
                                        title="Forensic Details"
                                    >
                                        <ArrowRight className="w-3.5 h-3.5" />
                                    </button>
                                </div>
                            </div>
                        );
                    })}
                </div>

                {/* 2. DESKTOP TABLE VIEW */}
                <div className={`overflow-x-auto p-2 sm:p-2.5 ${layoutMode === 'CARDS' || layoutMode === 'BIG_PHOTO' ? 'hidden' : layoutMode === 'TABLE' ? 'block' : 'hidden md:block'}`}>
                    <table className="w-full text-left border-separate border-spacing-y-1">
                        <thead>
                            <tr className="text-[9.5px] font-black uppercase tracking-[0.15em] opacity-50">
                                <th className="px-3 pb-1">Registry Node</th>
                                <th className="px-3 pb-1">Identity</th>
                                <th className="px-3 pb-1 text-center">Seat / Type</th>
                                <th className="px-3 pb-1 text-center">Receipt Status</th>
                                <th className="px-3 pb-1 text-center">Serial #</th>
                                <th className="px-3 pb-1 text-right">Value</th>
                                <th className="px-3 pb-1 text-right">Audit</th>
                            </tr>
                        </thead>
                        <tbody>
                            {filtered.slice(0, displayLimit).map((entry) => {
                                const m = users.find(u => u.id === entry.userId);
                                const isDup = duplicateIds.has(entry.id);
                                const isEditing = editingReceiptId === entry.id;
                                const isToday = new Date().toDateString() === new Date(entry.timestamp || entry.startDate).toDateString();
                                const isActive = entry.status === 'APPROVED';
                                const isTemp = entry.memberstypetp === 'TEMPORARY' || entry.bookingType === 'TEMPORARY' || (entry as any).membershipType === 'TEMPORARY' || (entry as any).type === 'TEMPORARY';
                                const seatObj = seats.find(s => s.id === entry.seatId || s.seatNumber === entry.seatId);

                                const rowBg = isDup 
                                    ? 'bg-red-500/10 border-red-500/20' 
                                    : entry.id.startsWith('b-ext-') 
                                        ? 'bg-amber-100/80 dark:bg-amber-900/20 border-amber-200 dark:border-amber-800/30' 
                                        : isTemp 
                                            ? 'bg-amber-500/10 dark:bg-amber-950/20 border-amber-500/25' 
                                            : isToday 
                                                ? 'bg-brand-100/40 border-brand-200' 
                                                : isRoyal 
                                                    ? 'bg-[#002366]/40 border-white/5' 
                                                    : 'bg-gray-50/40 border-gray-100';

                                return (
                                    <tr key={entry.id} className={`group transition-all hover:translate-x-0.5 ${isToday ? 'bg-brand-50/30' : ''}`}>
                                        <td className={`px-3 py-1.5 rounded-l-lg border-y border-l transition-colors ${rowBg}`}>
                                            <div className="flex items-center gap-1.5">
                                                {isActive && <div className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse shadow-[0_0_6px_rgba(16,185,129,0.6)]" title="Active Node"></div>}
                                                <p className={`font-black text-xs uppercase tracking-tight ${entry.id.startsWith('b-ext-') ? 'text-amber-700 dark:text-amber-400' : (isTemp ? 'text-amber-600 dark:text-amber-400' : '')}`}>{entry.receiptBookName}</p>
                                                {entry.id.startsWith('b-ext-') && (
                                                    <span className="text-[7px] font-black bg-amber-500 text-white px-1 py-0.2 rounded uppercase">Ext</span>
                                                )}
                                                {isTemp && (
                                                    <span className="text-[7px] font-black bg-amber-500 text-white px-1 py-0.2 rounded uppercase">Temp</span>
                                                )}
                                            </div>
                                            <p className="text-[7.5px] font-bold opacity-40 uppercase">
                                                {(entry.timestamp || entry.transactionTime || entry.onlineTime) ? 'LOGGED' : 'STARTS'}: {formatDateTime(entry.timestamp || entry.transactionTime || entry.onlineTime || entry.startDate)}
                                            </p>
                                        </td>
                                        <td className={`px-3 py-1.5 border-y transition-colors ${rowBg}`}>
                                            <div className="flex items-center gap-2">
                                                {m?.photoUrl ? (
                                                    <div
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            openStudentPhotoLightbox({
                                                                photoUrl: m.photoUrl!,
                                                                studentName: m.name,
                                                                studentPhone: m.phone,
                                                                seatNumber: seatObj?.seatNumber || entry.seatId,
                                                                cabinId: seatObj?.cabinId,
                                                                expiryDate: entry.endDate,
                                                                receiptNo: entry.receiptNo,
                                                                paidAmount: entry.amount,
                                                                user: m,
                                                                booking: entry
                                                            });
                                                        }}
                                                        title="बड़ा फोटो देखें (Click to zoom)"
                                                        className="w-9 h-11 rounded-lg overflow-hidden border border-brand-500/40 shrink-0 cursor-pointer hover:scale-110 transition-transform shadow-xs bg-slate-900"
                                                    >
                                                        <img
                                                            src={convertGoogleDriveUrlToDirect(m.photoUrl)}
                                                            alt={m.name}
                                                            className="w-full h-full object-cover"
                                                            loading="lazy"
                                                        />
                                                    </div>
                                                ) : (
                                                    <div className={`w-9 h-11 rounded-lg flex items-center justify-center font-black text-xs shrink-0 ${isRoyal ? 'bg-[#D4AF37] text-[#001A4D]' : isTemp ? 'bg-amber-600 text-white' : 'bg-brand-600 text-white'}`}>{(m?.name || 'M').charAt(0).toUpperCase()}</div>
                                                )}
                                                <div className="min-w-0">
                                                    <div className="flex items-center gap-1">
                                                        <p className="font-bold text-xs uppercase truncate max-w-[100px] sm:max-w-[130px]">{m?.name || 'Unknown'}</p>
                                                        {isTemp ? (
                                                            <span className="text-[7px] font-black uppercase px-1 py-0.2 rounded bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-500/40">
                                                                ⚡ Temp
                                                            </span>
                                                        ) : (
                                                            <span className="text-[7px] font-black uppercase px-1 py-0.2 rounded bg-blue-500/20 text-blue-700 dark:text-blue-300 border border-blue-500/40">
                                                                🪑 Perm
                                                            </span>
                                                        )}
                                                    </div>
                                                    <p className="text-[7.5px] opacity-40 font-bold uppercase tracking-wider">ID: {m?.phone}</p>
                                                </div>
                                            </div>
                                        </td>
                                        <td className={`px-3 py-1.5 border-y text-center transition-colors ${rowBg}`}>
                                            {isTemp ? (
                                                <div className="flex flex-col items-center justify-center">
                                                    <span className="px-1.5 py-0.5 rounded text-[8.5px] font-black uppercase tracking-wider bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-500/40 shadow-xs flex items-center gap-1">
                                                        <Zap className="w-2.5 h-2.5 text-amber-500" />
                                                        <span>NO SEAT</span>
                                                    </span>
                                                    <span className="text-[6.5px] font-black uppercase text-amber-600 dark:text-amber-400">
                                                        अस्थायी
                                                    </span>
                                                </div>
                                            ) : (
                                                <div className="flex flex-col items-center justify-center">
                                                    <span className="px-1.5 py-0.5 rounded text-[9px] font-black bg-blue-500/15 text-blue-700 dark:text-blue-300 border border-blue-500/30 shadow-xs flex items-center gap-1">
                                                        <span>🪑 {seatObj?.seatNumber || entry.seatId || 'N/A'}</span>
                                                    </span>
                                                    <span className="text-[6.5px] font-black uppercase text-blue-600 dark:text-blue-400">
                                                        स्थायी
                                                    </span>
                                                </div>
                                            )}
                                        </td>
                                        <td className={`px-3 py-1.5 border-y text-center transition-colors ${rowBg}`}>
                                            <div className="flex flex-col items-center justify-center gap-0.5">
                                                <Badge status={entry.status} />
                                                {entry.status === 'CANCELLED' ? (
                                                    <div className="flex flex-col gap-0.5 items-center">
                                                        <span className="text-[7px] font-black font-mono px-1 py-0.2 rounded bg-rose-600 text-white shadow-xs uppercase tracking-tighter">
                                                            recieptstatus: cancel
                                                        </span>
                                                        {entry.cancellationSeatAction === 'SEAT_RETAINED_FOR_FUTURE' && (
                                                            <span className="text-[6.5px] font-bold text-blue-600 dark:text-blue-400 bg-blue-50 px-1 py-0.2 rounded border border-blue-200" title="Seat retained for upcoming booking">
                                                                🛡️ Preserved
                                                            </span>
                                                        )}
                                                    </div>
                                                ) : (
                                                    <span className="text-[6.5px] font-bold font-mono opacity-40 uppercase">
                                                        recieptstatus: active
                                                    </span>
                                                )}
                                            </div>
                                        </td>
                                        <td className={`px-3 py-1.5 border-y text-center transition-colors ${rowBg}`}>
                                            {isEditing ? (
                                                <div className="flex items-center justify-center gap-1 animate-in fade-in duration-200">
                                                    <input autoFocus type="text" className="w-16 px-1.5 py-0.5 rounded border border-brand-500 text-xs font-black uppercase text-center" value={editValue} onChange={e => setEditValue(e.target.value)} onKeyDown={e => e.key === 'Enter' && handleSaveEdit(entry)} />
                                                    <button onClick={() => handleSaveEdit(entry)} className="p-1 bg-emerald-500 text-white rounded shadow-xs active:scale-90 transition-all">{isSaving ? <Loader2 className="w-3 h-3 animate-spin" /> : <Save className="w-3 h-3" />}</button>
                                                    <button onClick={() => setEditingReceiptId(null)} className="p-1 bg-red-100 text-red-500 rounded"><X className="w-3 h-3" /></button>
                                                </div>
                                            ) : (
                                                <div className="flex items-center justify-center gap-1">
                                                    <span className={`px-2 py-0.5 rounded text-[9px] font-black border transition-all ${isDup ? 'bg-red-600 border-red-700 text-white animate-pulse' : 'bg-brand-50 border-brand-500/20 text-brand-600'}`}>#{entry.receiptNo}</span>
                                                    {canModifyRegistry && <button onClick={() => { setEditingReceiptId(entry.id); setEditValue(entry.receiptNo || ''); }} className="p-0.5 opacity-25 hover:opacity-100 hover:text-brand-600 transition-all"><Edit3 className="w-3 h-3" /></button>}
                                                </div>
                                            )}
                                        </td>
                                        <td className={`px-3 py-1.5 border-y text-right transition-colors ${rowBg}`}>
                                            <p className="font-black text-xs text-brand-600 tracking-tighter">₹{entry.amount}</p>
                                        </td>
                                        <td className={`px-3 py-1.5 rounded-r-lg border-y border-r text-right transition-colors ${rowBg}`}>
                                            <div className="flex justify-end items-center gap-1">
                                                <button 
                                                    type="button"
                                                    onClick={() => setSelectedReceipt(entry)}
                                                    title="View Official Receipt"
                                                    className={`p-1 rounded-md transition-all hover:scale-105 active:scale-95 ${isRoyal ? 'bg-[#D4AF37]/10 text-[#D4AF37]' : 'bg-gray-100 text-gray-500 hover:bg-brand-600 hover:text-white shadow-xs'}`}
                                                >
                                                    <Eye className="w-3.5 h-3.5" />
                                                </button>
                                                {entry.status === 'CANCELLED' ? (
                                                    <span 
                                                        title="यह रसीद निरस्त (CANCELLED) है • recieptstatus = cancel"
                                                        className="p-1 rounded-md bg-rose-500/10 text-rose-500 border border-rose-500/20 text-[8px] font-black flex items-center justify-center"
                                                    >
                                                        <Ban className="w-3.5 h-3.5" />
                                                    </span>
                                                ) : (
                                                    canCancel && (
                                                        <button 
                                                            type="button"
                                                            onClick={(e) => {
                                                                e.stopPropagation();
                                                                handleOpenCancelModal(entry);
                                                            }}
                                                            title="रसीद निरस्त करें (Cancel Receipt & Update Spreadsheet to 'cancel')"
                                                            className="p-1 rounded-md bg-rose-500/10 text-rose-600 hover:bg-rose-600 hover:text-white border border-rose-500/25 shadow-xs transition-all hover:scale-105 active:scale-95 cursor-pointer"
                                                        >
                                                            <Ban className="w-3.5 h-3.5" />
                                                        </button>
                                                    )
                                                )}
                                                <button 
                                                    type="button"
                                                    onClick={() => handleIdSelect(entry)} 
                                                    title="Registry Forensic Details"
                                                    className={`p-1 rounded-md transition-all hover:scale-105 active:scale-95 ${isRoyal ? 'bg-[#D4AF37]/10 text-[#D4AF37]' : 'bg-gray-100 text-gray-500 hover:bg-brand-600 hover:text-white shadow-xs'}`}
                                                >
                                                    <ArrowRight className="w-3.5 h-3.5" />
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                    
                    <LoadNextBatchBar
                        shownCount={receiptBatch.shownCount}
                        totalCount={receiptBatch.totalCount}
                        remainingCount={receiptBatch.remainingCount}
                        nextBatchSize={receiptBatch.nextBatchSize}
                        hasMore={receiptBatch.hasMore}
                        isSearchBypassActive={receiptBatch.isSearchBypassActive}
                        canCollapse={receiptBatch.canCollapse}
                        batchSize={receiptBatch.batchSize}
                        itemLabel="receipts"
                        theme={theme}
                        onLoadNext={receiptBatch.loadNextBatch}
                        onCollapse={receiptBatch.resetToInitial}
                        className="mx-3 mb-3"
                    />
                    {filtered.length === 0 && (
                        <div className="text-center py-12 opacity-40 flex flex-col items-center gap-3">
                            <Ban className="w-10 h-10 text-slate-400" />
                            <p className="font-black tracking-[0.2em] uppercase text-xs">Registry Ledger Nullified</p>
                        </div>
                    )}
                </div>
            </Card>

            {/* SCAN MODAL PORTAL */}
            {isScannerOpen && (
                <div className="fixed inset-0 bg-black/95 backdrop-blur-3xl z-[200] flex items-center justify-center p-6 animate-in fade-in duration-300">
                    <div className="w-full max-md space-y-8">
                        <div className="flex justify-between items-center text-white">
                            <div className="flex items-center gap-4">
                                <h2 className="font-black text-2xl flex items-center gap-3 uppercase tracking-tighter"><Camera className="w-8 h-8 text-brand-500" /> Omni-Token</h2>
                            </div>
                            <button onClick={stopScanner} className="p-4 bg-white/10 rounded-full hover:bg-white/20 transition-all active:scale-90"><X className="w-6 h-6" /></button>
                        </div>

                        {/* AUTO SCAN TOGGLE */}
                        <div className="flex items-center justify-between p-4 rounded-3xl bg-white/5 border border-white/10">
                            <div className="flex items-center gap-3">
                                <div className={`p-2 rounded-xl ${isAutoScan ? 'bg-brand-500 text-white' : 'bg-white/10 text-white/40'}`}>
                                    <Zap className="w-5 h-5 fill-current" />
                                </div>
                                <div>
                                    <p className="text-xs font-black uppercase tracking-widest text-white">Auto-Scan Mode</p>
                                    <p className="text-[9px] font-bold uppercase text-white/40">Continuous Verification</p>
                                </div>
                            </div>
                            <button 
                                onClick={() => setIsAutoScan(!isAutoScan)}
                                className={`w-16 h-9 rounded-full p-1 transition-all duration-300 ${isAutoScan ? 'bg-brand-500' : 'bg-white/10'}`}
                            >
                                <div className={`w-7 h-7 rounded-full bg-white shadow-lg transition-transform duration-300 ${isAutoScan ? 'translate-x-7' : 'translate-x-0'}`} />
                            </button>
                        </div>

                        <div className="relative aspect-square w-full rounded-[60px] overflow-hidden border-4 border-white/20 bg-black flex items-center justify-center shadow-[0_0_100px_rgba(13,148,136,0.3)]">
                            <div id={scannerContainerId} className="w-full h-full"></div>
                            
                            {/* SCAN ALERT OVERLAY */}
                            {scanAlert && (
                                <div className="absolute inset-0 z-50 flex flex-col items-center justify-center bg-black/90 backdrop-blur-md p-6 text-center animate-in fade-in zoom-in duration-300">
                                    <div className={`w-24 h-24 rounded-full flex items-center justify-center mb-6 shadow-2xl ${
                                        scanAlert.type === 'SUCCESS' ? 'bg-emerald-500 text-white' : 
                                        scanAlert.type === 'WARNING' ? 'bg-amber-500 text-white' : 
                                        'bg-red-500 text-white'
                                    }`}>
                                        {scanAlert.type === 'SUCCESS' ? <CheckCircle className="w-12 h-12" /> : 
                                         scanAlert.type === 'WARNING' ? <AlertTriangle className="w-12 h-12" /> : 
                                         <Ban className="w-12 h-12" />}
                                    </div>
                                    <h3 className={`text-3xl font-black uppercase tracking-tighter mb-2 ${
                                        scanAlert.type === 'SUCCESS' ? 'text-emerald-500' : 
                                        scanAlert.type === 'WARNING' ? 'text-amber-500' : 
                                        'text-red-500'
                                    }`}>
                                        {scanAlert.message}
                                    </h3>
                                    {scanAlert.subtext && <p className="text-white/60 font-bold uppercase tracking-widest text-sm">{scanAlert.subtext}</p>}
                                    
                                    {(scanAlert.type === 'ERROR' || scanAlert.type === 'WARNING') && (
                                        <button 
                                            onClick={restartScanner}
                                            className="mt-8 px-8 py-4 rounded-2xl bg-white/10 hover:bg-white/20 text-white font-black uppercase tracking-widest border border-white/10 transition-all active:scale-95"
                                        >
                                            Tap to Resume
                                        </button>
                                    )}
                                </div>
                            )}

                            {/* SCANNER GUIDE OVERLAY (Only when no alert) */}
                            {!scanAlert && (
                                <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
                                    <div className="w-64 h-64 border-2 border-white/30 rounded-[40px] relative">
                                        <div className="absolute top-0 left-0 w-6 h-6 border-t-4 border-l-4 border-brand-500 rounded-tl-2xl -mt-1 -ml-1"></div>
                                        <div className="absolute top-0 right-0 w-6 h-6 border-t-4 border-r-4 border-brand-500 rounded-tr-2xl -mt-1 -mr-1"></div>
                                        <div className="absolute bottom-0 left-0 w-6 h-6 border-b-4 border-l-4 border-brand-500 rounded-bl-2xl -mb-1 -ml-1"></div>
                                        <div className="absolute bottom-0 right-0 w-6 h-6 border-b-4 border-r-4 border-brand-500 rounded-br-2xl -mb-1 -mr-1"></div>
                                        {isProcessingScan && <div className="absolute inset-0 bg-brand-500/20 animate-pulse rounded-[35px]"></div>}
                                    </div>
                                </div>
                            )}
                        </div>

                        <div className="p-6 rounded-[30px] bg-white/5 border border-white/10 flex items-start gap-4 text-white/40 shadow-xl">
                            <Info className="w-5 h-5 text-brand-500 mt-0.5 shrink-0" />
                            <p className="text-[10px] font-bold uppercase tracking-tight leading-relaxed">
                                {isAutoScan 
                                    ? "System is running in continuous verification mode. Valid tokens will auto-clear after 3 seconds." 
                                    : "Align the physical receipt token or ID card with the sensors for instant registry forensic lookup."}
                            </p>
                        </div>
                    </div>
                </div>
            )}

            {selectedReceipt && (
                <ReceiptModal
                    isOpen={!!selectedReceipt}
                    onClose={() => setSelectedReceipt(null)}
                    booking={selectedReceipt}
                    user={users.find(u => u.id === selectedReceipt.userId) || ({
                        id: selectedReceipt.userId || 'unknown',
                        name: 'Member',
                        phone: '',
                        username: 'member',
                        pin: '1234',
                        password: '123',
                        role: Role.USER,
                        status: 'ACTIVE'
                    } as User)}
                    users={users}
                    seats={seats}
                    appSettings={appSettings}
                    theme={theme}
                    isGenerating={isGenerating}
                    onDownloadJpg={() => handleDownloadJpg(selectedReceipt)}
                    onCancelReceipt={handleOpenCancelModal}
                    canCancel={canCancel}
                />
            )}

            {/* DEDICATED RECEIPT CANCELLATION MODAL */}
            {cancellingReceipt && (() => {
                const targetMember = users.find(u => u.id === cancellingReceipt.userId);
                const targetSeat = seats.find(s => s.id === cancellingReceipt.seatId || s.seatNumber === cancellingReceipt.seatId);
                const seatLabel = targetSeat?.seatNumber || cancellingReceipt.seatId || 'N/A';
                const originalPaid = Number(cancellingReceipt.amount) || 0;

                return (
                    <div className="fixed inset-0 bg-black/85 backdrop-blur-md z-[250] flex items-center justify-center p-3 sm:p-6 animate-in fade-in duration-200">
                        <div className={`w-full max-w-xl max-h-[92vh] flex flex-col rounded-3xl sm:rounded-[36px] border shadow-2xl overflow-hidden ${
                            isRoyal ? 'bg-[#00143d] border-[#D4AF37]/30 text-white' : 
                            isLuxury ? 'bg-neutral-900 border-neutral-700 text-white' : 
                            'bg-white border-slate-200 text-slate-900'
                        }`}>
                            {/* Modal Header */}
                            <div className="p-4 sm:p-6 border-b border-rose-500/20 bg-rose-500/10 flex items-center justify-between shrink-0">
                                <div className="flex items-center gap-3">
                                    <div className="w-10 h-10 rounded-2xl bg-rose-600 text-white flex items-center justify-center shadow-lg shadow-rose-600/30 shrink-0">
                                        <Ban className="w-5 h-5" />
                                    </div>
                                    <div>
                                        <h3 className="text-base sm:text-lg font-black uppercase tracking-tight text-rose-600 dark:text-rose-400">
                                            रसीद निरस्त करें (Cancel Receipt)
                                        </h3>
                                        <p className="text-[10px] sm:text-[11px] font-bold opacity-60 uppercase tracking-widest">
                                            Google Sheets • 'recieptstatus' Column: cancel
                                        </p>
                                    </div>
                                </div>
                                <button 
                                    onClick={() => setCancellingReceipt(null)}
                                    disabled={isCancelling}
                                    className="p-2 rounded-xl hover:bg-black/10 dark:hover:bg-white/10 transition-all cursor-pointer opacity-60 hover:opacity-100"
                                >
                                    <X className="w-5 h-5" />
                                </button>
                            </div>

                            {/* Modal Body */}
                            <div className="p-4 sm:p-6 overflow-y-auto space-y-4 text-xs">
                                {/* Member & Receipt Info Card */}
                                <div className={`p-4 rounded-2xl border ${
                                    isRoyal ? 'bg-[#001033] border-[#D4AF37]/20' : 
                                    isLuxury ? 'bg-neutral-850 border-neutral-800' : 
                                    'bg-slate-50 border-slate-200'
                                } space-y-2.5`}>
                                    <div className="flex items-start justify-between">
                                        <div>
                                            <p className="text-[9px] font-black uppercase tracking-widest opacity-40">सदस्य (Member)</p>
                                            <p className="text-sm font-extrabold uppercase mt-0.5">{targetMember?.name || 'Unknown'}</p>
                                            <p className="text-[10px] opacity-60 font-mono">ID / Phone: {targetMember?.phone || 'N/A'}</p>
                                        </div>
                                        <div className="text-right">
                                            <span className="px-2.5 py-1 rounded-lg bg-brand-500/10 text-brand-600 font-mono font-black text-xs">
                                                #{cancellingReceipt.receiptNo || cancellingReceipt.id}
                                            </span>
                                            <p className="text-[9px] opacity-50 mt-1 font-bold">सीट: {seatLabel}</p>
                                        </div>
                                    </div>

                                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-2 border-t border-gray-100/10 text-[10px]">
                                        <div>
                                            <span className="opacity-40 block font-bold">मूल राशि (Paid):</span>
                                            <span className="font-extrabold text-xs text-emerald-600 dark:text-emerald-400">₹{originalPaid}</span>
                                        </div>
                                        <div>
                                            <span className="opacity-40 block font-bold">भुगतान माध्यम:</span>
                                            <span className="font-extrabold">{cancellingReceipt.paymentMode || 'CASH'}</span>
                                        </div>
                                        <div className="col-span-2 sm:col-span-1">
                                            <span className="opacity-40 block font-bold">अवधि (Validity):</span>
                                            <span className="font-bold opacity-80">
                                                {new Date(cancellingReceipt.startDate).toLocaleDateString()} - {new Date(cancellingReceipt.endDate).toLocaleDateString()}
                                            </span>
                                        </div>
                                    </div>
                                </div>

                                {/* Spreadsheet Sync Notification Banner */}
                                <div className="p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 flex items-start gap-2.5 text-emerald-700 dark:text-emerald-300">
                                    <FileSpreadsheet className="w-5 h-5 shrink-0 mt-0.5 text-emerald-600 dark:text-emerald-400" />
                                    <div className="text-[11px] leading-relaxed">
                                        <p className="font-black">स्प्रेडशीट ऑटो-अपडेट (Google Sheets Sync):</p>
                                        <p className="opacity-90 mt-0.5">
                                            रसीद निरस्त करने पर BOOKINGS शीट के <b>'recieptstatus'</b> कॉलम में स्वतः <b>'cancel'</b> दर्ज हो जाएगा, जिससे एक्सपोर्टेड एक्सेल व सीएसवी में कैंसल रसीद आसानी से समझ आ जाएगी।
                                        </p>
                                    </div>
                                </div>

                                {/* Reason Selector */}
                                <div className="space-y-1.5">
                                    <label className="text-[11px] font-black uppercase tracking-wider block opacity-70">
                                        निरस्तीकरण का कारण (Cancellation Reason) *
                                    </label>
                                    <select
                                        value={cancelData.presetReason}
                                        onChange={e => setCancelData({ ...cancelData, presetReason: e.target.value })}
                                        className={`w-full px-3.5 py-2.5 rounded-xl border text-xs font-bold outline-none cursor-pointer ${
                                            isRoyal ? 'bg-[#001033] border-[#D4AF37]/30 text-white' : 
                                            isLuxury ? 'bg-neutral-800 border-neutral-700 text-white' : 
                                            'bg-slate-50 border-slate-200 text-slate-800'
                                        }`}
                                    >
                                        <option value="Left Library / पुस्तकालय छोड़ दिया (Course Complete / Exam Finished)">Left Library / पुस्तकालय छोड़ दिया (Course Complete / Exam Finished)</option>
                                        <option value="Shift Change / समय परिवर्तन (Shift Adjustment / Time Inconvenience)">Shift Change / समय परिवर्तन (Shift Adjustment / Time Inconvenience)</option>
                                        <option value="Personal Emergency / व्यक्तिगत कारण (Family Emergency / Relocation)">Personal Emergency / व्यक्तिगत कारण (Family Emergency / Relocation)</option>
                                        <option value="Fees Refund / फीस वापसी अनुरोध (Requested Cancellation)">Fees Refund / फीस वापसी अनुरोध (Requested Cancellation)</option>
                                        <option value="Duplicate Entry / गलत प्रविष्टि (System Entry Correction)">Duplicate Entry / गलत प्रविष्टि (System Entry Correction)</option>
                                        <option value="OTHER">अन्य कारण (Custom Reason...)</option>
                                    </select>
                                </div>

                                {/* Custom Reason if selected */}
                                {(cancelData.presetReason === 'OTHER' || cancelData.customReason.trim().length > 0) && (
                                    <div className="space-y-1">
                                        <label className="text-[10px] font-bold opacity-60 uppercase">विस्तृत कारण (Specific Reason)</label>
                                        <input
                                            type="text"
                                            placeholder="कारण स्पष्ट रूप से लिखें..."
                                            value={cancelData.customReason}
                                            onChange={e => setCancelData({ ...cancelData, customReason: e.target.value })}
                                            className={`w-full px-3.5 py-2 rounded-xl border text-xs font-bold outline-none ${
                                                isRoyal ? 'bg-[#001033] border-[#D4AF37]/30 text-white' : 
                                                isLuxury ? 'bg-neutral-800 border-neutral-700 text-white' : 
                                                'bg-slate-50 border-slate-200 text-slate-800'
                                            }`}
                                        />
                                    </div>
                                )}

                                {/* Refund Controls */}
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                    <div className="space-y-1">
                                        <label className="text-[11px] font-black uppercase tracking-wider block opacity-70">
                                            रिफंड राशि (Refund Amount ₹)
                                        </label>
                                        <input
                                            type="number"
                                            min="0"
                                            max={originalPaid}
                                            value={cancelData.refundAmount}
                                            onChange={e => setCancelData({ ...cancelData, refundAmount: Math.max(0, Math.min(originalPaid, Number(e.target.value) || 0)) })}
                                            className={`w-full px-3.5 py-2.5 rounded-xl border text-xs font-black outline-none ${
                                                isRoyal ? 'bg-[#001033] border-[#D4AF37]/30 text-white' : 
                                                isLuxury ? 'bg-neutral-800 border-neutral-700 text-white' : 
                                                'bg-slate-50 border-slate-200 text-slate-800'
                                            }`}
                                        />
                                        <span className="text-[9px] opacity-40">अधिकतम ₹{originalPaid} (0 = कोई रिफंड नहीं)</span>
                                    </div>

                                    <div className="space-y-1">
                                        <label className="text-[11px] font-black uppercase tracking-wider block opacity-70">
                                            रिफंड माध्यम (Refund Mode)
                                        </label>
                                        <select
                                            value={cancelData.refundPaymentMode}
                                            onChange={e => setCancelData({ ...cancelData, refundPaymentMode: e.target.value as PaymentMode })}
                                            className={`w-full px-3.5 py-2.5 rounded-xl border text-xs font-bold outline-none cursor-pointer ${
                                                isRoyal ? 'bg-[#001033] border-[#D4AF37]/30 text-white' : 
                                                isLuxury ? 'bg-neutral-800 border-neutral-700 text-white' : 
                                                'bg-slate-50 border-slate-200 text-slate-800'
                                            }`}
                                        >
                                            <option value="CASH">नकद (CASH)</option>
                                            <option value="ONLINE">ऑनलाइन (UPI / Bank)</option>
                                        </select>
                                    </div>
                                </div>

                                {/* Seat & Status Toggles */}
                                <div className="space-y-2 pt-1">
                                    <label className="flex items-start gap-2.5 p-2.5 rounded-xl border border-gray-100/10 cursor-pointer hover:bg-black/5 dark:hover:bg-white/5 transition-all">
                                        <input
                                            type="checkbox"
                                            checked={cancelData.vacateSeat}
                                            onChange={e => setCancelData({ ...cancelData, vacateSeat: e.target.checked })}
                                            className="mt-0.5 w-4 h-4 rounded text-rose-600 focus:ring-rose-500 cursor-pointer"
                                        />
                                        <div>
                                            <span className="text-xs font-black block">सीट तुरंत खाली करें (Vacate Seat Immediately)</span>
                                            <span className="text-[10px] opacity-50 block">सीट #{seatLabel} को तुरंत 'AVAILABLE' कर दिया जाएगा</span>
                                        </div>
                                    </label>

                                    <label className="flex items-start gap-2.5 p-2.5 rounded-xl border border-gray-100/10 cursor-pointer hover:bg-black/5 dark:hover:bg-white/5 transition-all">
                                        <input
                                            type="checkbox"
                                            checked={cancelData.deactivateUser}
                                            onChange={e => setCancelData({ ...cancelData, deactivateUser: e.target.checked })}
                                            className="mt-0.5 w-4 h-4 rounded text-rose-600 focus:ring-rose-500 cursor-pointer"
                                        />
                                        <div>
                                            <span className="text-xs font-black block">सदस्य को 'Left Library' चिह्नित करें</span>
                                            <span className="text-[10px] opacity-50 block">रजिस्ट्री में छात्र की स्थिति पूर्व-सदस्य के रूप में दर्ज होगी</span>
                                        </div>
                                    </label>
                                </div>

                                {/* Admin Notes */}
                                <div className="space-y-1">
                                    <label className="text-[10px] font-bold opacity-60 uppercase">एडमिन टिप्पणी (Internal Notes - Optional)</label>
                                    <input
                                        type="text"
                                        placeholder="रसीद निरस्तीकरण संदर्भ या वाउचर विवरण..."
                                        value={cancelData.cancellationNotes}
                                        onChange={e => setCancelData({ ...cancelData, cancellationNotes: e.target.value })}
                                        className={`w-full px-3.5 py-2 rounded-xl border text-xs font-medium outline-none ${
                                            isRoyal ? 'bg-[#001033] border-[#D4AF37]/30 text-white' : 
                                            isLuxury ? 'bg-neutral-800 border-neutral-700 text-white' : 
                                            'bg-slate-50 border-slate-200 text-slate-800'
                                        }`}
                                    />
                                </div>
                            </div>

                            {/* Modal Footer */}
                            <div className="p-4 sm:p-5 border-t border-gray-100/10 flex items-center justify-end gap-3 shrink-0 bg-black/5 dark:bg-white/5">
                                <button
                                    type="button"
                                    onClick={() => setCancellingReceipt(null)}
                                    disabled={isCancelling}
                                    className="px-4 py-2.5 rounded-xl font-bold text-xs opacity-70 hover:opacity-100 transition-all cursor-pointer"
                                >
                                    रद्द न करें (Back)
                                </button>
                                <button
                                    type="button"
                                    onClick={handleConfirmCancelReceipt}
                                    disabled={isCancelling}
                                    className="px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-black text-xs uppercase tracking-wider flex items-center gap-2 shadow-lg shadow-rose-600/30 transition-all cursor-pointer active:scale-95 disabled:opacity-50"
                                >
                                    {isCancelling ? (
                                        <>
                                            <Loader2 className="w-4 h-4 animate-spin" />
                                            <span>निरस्त किया जा रहा है...</span>
                                        </>
                                    ) : (
                                        <>
                                            <Ban className="w-4 h-4" />
                                            <span>रसीद निरस्त करें (Confirm Cancel ❌)</span>
                                        </>
                                    )}
                                </button>
                            </div>
                        </div>
                    </div>
                );
            })()}
              </>
            )}
        </div>
    );
};

export default ReceiptBookDashboard;
