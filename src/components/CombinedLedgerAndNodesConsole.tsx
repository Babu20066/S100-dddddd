import React, { useState, useMemo } from 'react';
import { 
    DollarSign, Users, Scan, UserCheck, ShieldCheck, ChevronDown, ChevronUp,
    Search, Filter, Sparkles, MessageCircle, Clock, Grid, Layers, 
    ArrowUpDown, UserRound, Check, RefreshCw, Smartphone, Hash,
    Award, CheckCircle2, ChevronRight, Eye, CheckCircle, ChevronDownSquare, FileText,
    Cpu, LayoutGrid, List
} from 'lucide-react';
import { Card, Button, Badge, AppTheme, formatIST } from '../../UI';
import { User, Seat, Booking, Role } from '../../types';
import { getBookingPaidAmount } from '../utils/bookingHelper';
import { formatCleanSeatNumber } from '../utils/seatHelper';
import StudentPhotoLightboxModal, { StudentPhotoLightboxData } from './StudentPhotoLightboxModal';
import { convertGoogleDriveUrlToDirect } from '../utils/studentPhotoHelper';

export interface EntryOperatorInfo {
    name: string;
    role: string;
    phone?: string;
    initials: string;
    source: string;
}

export interface CombinedLedgerAndNodesConsoleProps {
    theme: AppTheme;
    todayIncomeSplit: { normal: any[]; extensions: any[] };
    normalTotal: number;
    extensionTotal: number;
    liveOccupancy: any[];
    users?: User[];
    bookings?: Booking[];
    seats?: Seat[];
    currentUser?: User;
    isMinimized: boolean;
    setIsMinimized: (v: boolean) => void;
    setActiveTab?: (tab: any) => void;
    setSelectedSeatForModal?: (seat: Seat | null) => void;
    onAddMember?: () => void;
    onOpenReceipt?: (targetUser?: User | null, targetBooking?: Booking | null, seatNum?: string) => void;
    defaultViewMode?: 'COMBINED' | 'LEDGER' | 'NODES';
}

export interface UnifiedNodeLedgerItem {
    key: string;
    userId: string;
    user?: User;
    userName: string;
    userPhone?: string;
    
    // Node / Seat information
    seatNumberDisplay: string;
    cabinId?: string;
    seatObj?: Seat;
    isCurrentlySeated: boolean;
    isTemporary: boolean;
    scanOrCheckinTime?: string;
    
    // Financial / Ledger details
    hasPaidToday: boolean;
    todayPaidAmount: number;
    paymentMode?: string;
    receiptNo?: string;
    transactionType: 'NEW_ADMISSION' | 'EXTENSION' | 'ACTIVE_OCCUPANT';
    transactionLabel: string;
    bookingTimestamp?: string;
    booking?: Booking;

    // Operator ("Kisne ki entry")
    operator: EntryOperatorInfo;
}

/**
 * Resolves with high precision who made/approved the entry.
 */
export const resolveEntryOperator = (
    booking?: any,
    user?: User,
    usersList: User[] = []
): EntryOperatorInfo => {
    if (booking?.approvedBy) {
        const directVal = String(booking.approvedBy).trim();
        const matched = usersList.find(
            u => u.id === directVal || 
                 u.phone === directVal || 
                 (u.name && u.name.toLowerCase() === directVal.toLowerCase())
        );
        if (matched) {
            return {
                name: matched.name,
                role: matched.role || 'ADMIN',
                phone: matched.phone,
                initials: (matched.name || 'AD').slice(0, 2).toUpperCase(),
                source: 'DIRECT_APPROVED'
            };
        }
        return {
            name: directVal,
            role: 'ADMIN',
            initials: directVal.slice(0, 2).toUpperCase(),
            source: 'DIRECT_VALUE'
        };
    }

    if (booking?.installments && Array.isArray(booking.installments)) {
        const withRec = booking.installments.find((i: any) => i.recordedByName || i.recordedBy);
        if (withRec) {
            const recName = String(withRec.recordedByName || withRec.recordedBy).trim();
            const matched = usersList.find(
                u => u.id === recName || (u.name && u.name.toLowerCase() === recName.toLowerCase())
            );
            return {
                name: matched ? matched.name : recName,
                role: matched?.role || 'STAFF',
                phone: matched?.phone,
                initials: (matched?.name || recName).slice(0, 2).toUpperCase(),
                source: 'INSTALLMENT_RECORDER'
            };
        }
    }

    if (user?.parentIdname) {
        return {
            name: user.parentIdname,
            role: 'ADMIN',
            initials: user.parentIdname.slice(0, 2).toUpperCase(),
            source: 'PARENT_NAME'
        };
    }

    if (user?.parentId) {
        const parentUser = usersList.find(u => u.id === user.parentId);
        if (parentUser) {
            return {
                name: parentUser.name,
                role: parentUser.role || 'ADMIN',
                phone: parentUser.phone,
                initials: (parentUser.name || 'AD').slice(0, 2).toUpperCase(),
                source: 'PARENT_ID'
            };
        }
    }

    return {
        name: 'Desk Admin',
        role: 'ADMIN',
        initials: 'DA',
        source: 'DEFAULT'
    };
};

export const CombinedLedgerAndNodesConsole: React.FC<CombinedLedgerAndNodesConsoleProps> = React.memo(({
    theme,
    todayIncomeSplit,
    normalTotal,
    extensionTotal,
    liveOccupancy,
    users = [],
    bookings = [],
    seats = [],
    currentUser,
    isMinimized,
    setIsMinimized,
    setActiveTab,
    setSelectedSeatForModal,
    onAddMember,
    onOpenReceipt
}) => {
    const isDark = theme === 'DARK' || theme === 'LUXURY' || theme === 'ROYAL';
    const isLuxury = theme === 'LUXURY';
    const isRoyal = theme === 'ROYAL';

    const [search, setSearch] = useState('');
    const [selectedOperator, setSelectedOperator] = useState<string>('ALL');
    
    // User requested: "Paid today ko default kar do view me"
    const [filterCategory, setFilterCategory] = useState<'ALL' | 'PAID_TODAY' | 'ACTIVE_SEATS'>('PAID_TODAY');
    const [viewLayout, setViewLayout] = useState<'CARDS' | 'MATRIX'>('CARDS');
    const [copiedReceipt, setCopiedReceipt] = useState<string | null>(null);
    const [visibleLimit, setVisibleLimit] = useState<number>(35);

    // Full photo lightbox & member details modal state
    const [lightboxData, setLightboxData] = useState<StudentPhotoLightboxData | null>(null);
    const [isLightboxOpen, setIsLightboxOpen] = useState(false);

    const handleOpenLightbox = (item: UnifiedNodeLedgerItem) => {
        const resolvedUser = item.user || (item.userId ? userById.get(item.userId) : undefined) || (item.userPhone ? userByPhone.get(item.userPhone) : undefined);
        const rawPhoto = resolvedUser?.photoUrl || item.user?.photoUrl || '';

        // Calculate Duration in months/days
        const startDate = item.booking?.startDate || resolvedUser?.joinedDate;
        const endDate = resolvedUser?.expiryDate || item.booking?.endDate;
        const calculateDurationStr = (): string => {
            if (startDate && endDate) {
                const s = new Date(startDate);
                const e = new Date(endDate);
                const diffDays = Math.max(1, Math.round((e.getTime() - s.getTime()) / (1000 * 60 * 60 * 24)));
                if (diffDays >= 28 && diffDays <= 32) return '1 Month (30 Days)';
                if (diffDays >= 58 && diffDays <= 63) return '2 Months (60 Days)';
                if (diffDays >= 88 && diffDays <= 93) return '3 Months (90 Days)';
                if (diffDays >= 175 && diffDays <= 185) return '6 Months (Half Yearly)';
                if (diffDays >= 355 && diffDays <= 370) return '12 Months (1 Year)';
                const approxMonths = Math.round(diffDays / 30);
                if (approxMonths > 0 && diffDays % 30 <= 3) return `${approxMonths} Months (${diffDays} Days)`;
                return `${diffDays} Days`;
            }
            return item.booking?.durationMonths ? `${item.booking.durationMonths} Month(s)` : '1 Month';
        };

        const totalAmt = item.hasPaidToday ? item.todayPaidAmount : (item.booking?.amount ? Number(item.booking.amount) : undefined);
        const approvedBy = item.operator?.name || (item.booking as any)?.approvedByName || 'Bhupendra Parte (प्रबंधक)';

        setLightboxData({
            photoUrl: rawPhoto,
            studentName: item.userName,
            studentPhone: item.userPhone,
            seatNumber: item.seatNumberDisplay,
            cabinId: item.cabinId,
            shiftName: resolvedUser?.shift || item.booking?.shift,
            timeSlot: resolvedUser?.timeSlot || item.booking?.timeSlot,
            status: item.isCurrentlySeated ? 'ACTIVE' : 'RECORD',
            planType: item.booking?.bookingType || 'Standard Plan',
            membershipType: item.booking?.bookingType || (item.transactionType === 'EXTENSION' ? 'Renewal Plan' : 'Standard Admission Plan'),
            startDate: item.booking?.startDate,
            entryDate: item.bookingTimestamp || item.booking?.startDate || resolvedUser?.joinedDate,
            expiryDate: resolvedUser?.expiryDate || item.booking?.endDate,
            durationMonths: item.booking?.durationMonths,
            durationFormatted: calculateDurationStr(),
            paidAmount: totalAmt,
            totalAmount: totalAmt,
            receiptNo: item.receiptNo,
            approvedBy: approvedBy,
            receiptBookName: item.booking?.receiptBookName,
            drivePhotoId: resolvedUser?.drivePhotoId,
            drivePhotoUrl: resolvedUser?.drivePhotoUrl,
            user: resolvedUser || item.user,
            booking: item.booking,
            seat: item.seatObj
        });
        setIsLightboxOpen(true);
    };

    // 1. Pre-index Lookups for Ultra-Fast O(1) Performance (Zero Lag)
    const { userById, userByPhone, userByName } = useMemo(() => {
        const byId = new Map<string, User>();
        const byPhone = new Map<string, User>();
        const byName = new Map<string, User>();
        (users || []).forEach(u => {
            if (!u) return;
            if (u.id) byId.set(u.id, u);
            if (u.phone) byPhone.set(u.phone, u);
            if (u.name) byName.set(u.name.toLowerCase().trim(), u);
        });
        return { userById: byId, userByPhone: byPhone, userByName: byName };
    }, [users]);

    const { seatByUserId, seatByTempUserId, seatById, seatByNumber } = useMemo(() => {
        const byUser = new Map<string, Seat>();
        const byTempUser = new Map<string, Seat>();
        const byId = new Map<string, Seat>();
        const byNum = new Map<string, Seat>();
        (seats || []).forEach(s => {
            if (!s) return;
            if (s.id) byId.set(s.id, s);
            if (s.seatNumber) byNum.set(s.seatNumber, s);
            if (s.currentUserId) byUser.set(s.currentUserId, s);
            if (s.seattemporaryuserid) byTempUser.set(s.seattemporaryuserid, s);
        });
        return { seatByUserId: byUser, seatByTempUserId: byTempUser, seatById: byId, seatByNumber: byNum };
    }, [seats]);

    const latestBookingByUser = useMemo(() => {
        const map = new Map<string, Booking>();
        (bookings || []).forEach(b => {
            if (!b || b.status !== 'APPROVED' || !b.userId) return;
            const prev = map.get(b.userId);
            if (!prev) {
                map.set(b.userId, b);
            } else {
                const timePrev = prev.timestamp ? new Date(prev.timestamp).getTime() : 0;
                const timeB = b.timestamp ? new Date(b.timestamp).getTime() : 0;
                if (timeB > timePrev) {
                    map.set(b.userId, b);
                }
            }
        });
        return map;
    }, [bookings]);

    const liveOccupancyByUser = useMemo(() => {
        const map = new Map<string, any>();
        (liveOccupancy || []).forEach(node => {
            if (node.user?.id) map.set(node.user.id, node);
            if (node.seat?.id) map.set(node.seat.id, node);
        });
        return map;
    }, [liveOccupancy]);

    // Fast O(1) Operator Resolution
    const resolveEntryOperatorFast = (booking?: any, user?: User): EntryOperatorInfo => {
        if (booking?.approvedBy) {
            const directVal = String(booking.approvedBy).trim();
            const matched = userById.get(directVal) || userByPhone.get(directVal) || userByName.get(directVal.toLowerCase());
            if (matched) {
                return {
                    name: matched.name,
                    role: matched.role || 'ADMIN',
                    phone: matched.phone,
                    initials: (matched.name || 'AD').slice(0, 2).toUpperCase(),
                    source: 'DIRECT_APPROVED'
                };
            }
            return {
                name: directVal,
                role: 'ADMIN',
                initials: directVal.slice(0, 2).toUpperCase(),
                source: 'DIRECT_VALUE'
            };
        }

        if (booking?.installments && Array.isArray(booking.installments)) {
            const withRec = booking.installments.find((i: any) => i.recordedByName || i.recordedBy);
            if (withRec) {
                const recName = String(withRec.recordedByName || withRec.recordedBy).trim();
                const matched = userById.get(recName) || userByName.get(recName.toLowerCase());
                return {
                    name: matched ? matched.name : recName,
                    role: matched?.role || 'STAFF',
                    phone: matched?.phone,
                    initials: (matched?.name || recName).slice(0, 2).toUpperCase(),
                    source: 'INSTALLMENT_RECORDER'
                };
            }
        }

        if (user?.parentIdname) {
            return {
                name: user.parentIdname,
                role: 'ADMIN',
                initials: user.parentIdname.slice(0, 2).toUpperCase(),
                source: 'PARENT_NAME'
            };
        }

        if (user?.parentId) {
            const parentUser = userById.get(user.parentId);
            if (parentUser) {
                return {
                    name: parentUser.name,
                    role: parentUser.role || 'ADMIN',
                    phone: parentUser.phone,
                    initials: (parentUser.name || 'AD').slice(0, 2).toUpperCase(),
                    source: 'PARENT_ID'
                };
            }
        }

        return {
            name: 'Desk Admin',
            role: 'ADMIN',
            initials: 'DA',
            source: 'DEFAULT'
        };
    };

    // BUILD SINGLE UNIFIED DETAILS STREAM (दोनों एक ही विवरण/कार्ड में)
    const unifiedItems = useMemo(() => {
        const itemMap = new Map<string, UnifiedNodeLedgerItem>();

        // 1. Process Today's Ledger items (New admissions and renewals/extensions)
        const processLedgerItem = (item: any, type: 'NEW_ADMISSION' | 'EXTENSION') => {
            if (!item?.booking) return;
            const user = item.user || (item.booking.userId ? userById.get(item.booking.userId) : undefined);
            const uId = user?.id || item.booking.userId || `b_${item.booking.id}`;
            
            // Fast O(1) seat matching
            const seatMatch = 
                (uId ? seatByUserId.get(uId) : undefined) ||
                (uId ? seatByTempUserId.get(uId) : undefined) ||
                (item.booking.seatId ? seatById.get(item.booking.seatId) : undefined) ||
                (item.booking.seatNumber ? seatByNumber.get(item.booking.seatNumber) : undefined);

            const activeNodeMatch = liveOccupancyByUser.get(uId) || (seatMatch ? liveOccupancyByUser.get(seatMatch.id) : undefined);
            const isTempMember = Boolean(
                seatMatch?.seattemporaryuserid ||
                item.booking?.memberstypetp === 'TEMPORARY' ||
                item.booking?.bookingType === 'TEMPORARY' ||
                (user as any)?.memberstypetp === 'TEMPORARY' ||
                (user as any)?.isTemporary
            );
            const rawCleanSeat = seatMatch?.seatNumber
                ? formatCleanSeatNumber(seatMatch.seatNumber)
                : (item.booking.seatNumber ? formatCleanSeatNumber(item.booking.seatNumber) : '');
            const hasRealSeat = Boolean(rawCleanSeat && rawCleanSeat !== '0' && rawCleanSeat !== 'NO_SEAT' && rawCleanSeat !== 'EXT-VIRTUAL');
            const seatNumberDisplay = hasRealSeat
                ? (isTempMember ? `Temp #${rawCleanSeat.replace(/^#/, '')}` : `#${rawCleanSeat.replace(/^#/, '')}`)
                : (isTempMember ? 'Temp (No Seat)' : (type === 'EXTENSION' ? 'Ext Virtual' : 'No Seat'));
            const operator = resolveEntryOperatorFast(item.booking, user);
            const paidAmount = getBookingPaidAmount(item.booking);

            const unifiedItem: UnifiedNodeLedgerItem = {
                key: `ledger_${item.booking.id || uId}`,
                userId: uId,
                user: user,
                userName: user?.name || 'Walk-in Member',
                userPhone: user?.phone,
                seatNumberDisplay,
                cabinId: seatMatch?.cabinId || (item.booking.cabinId ? String(item.booking.cabinId) : undefined),
                seatObj: seatMatch,
                isCurrentlySeated: Boolean(activeNodeMatch || (seatMatch && seatMatch.status !== 'ACTIVE' && seatMatch.status !== 'MAINTENANCE')),
                isTemporary: isTempMember,
                scanOrCheckinTime: activeNodeMatch?.scanTime || item.booking.timestamp,
                hasPaidToday: true,
                todayPaidAmount: paidAmount,
                paymentMode: item.booking.paymentMode || 'CASH',
                receiptNo: item.booking.receiptNo || 'N/A',
                transactionType: type,
                transactionLabel: type === 'NEW_ADMISSION' ? 'आज का लेजर (New Admission)' : 'आज का लेजर (Renewal / Extension)',
                bookingTimestamp: item.booking.timestamp || new Date().toISOString(),
                booking: item.booking,
                operator
            };

            itemMap.set(uId, unifiedItem);
        };

        (todayIncomeSplit?.normal || []).forEach(item => processLedgerItem(item, 'NEW_ADMISSION'));
        (todayIncomeSplit?.extensions || []).forEach(item => processLedgerItem(item, 'EXTENSION'));

        // 2. Process Active Workstation Nodes
        (liveOccupancy || []).forEach(node => {
            const uId = node.user?.id || (node.seat ? `seat_${node.seat.id}` : 'temp');
            
            // If already merged from today's ledger, update seat details if missing
            if (itemMap.has(uId)) {
                const existing = itemMap.get(uId)!;
                if (!existing.seatObj && node.seat) {
                    existing.seatObj = node.seat;
                    const cSeat = formatCleanSeatNumber(node.seat.seatNumber);
                    existing.seatNumberDisplay = existing.isTemporary ? `Temp #${cSeat.replace(/^#/, '')}` : `#${cSeat.replace(/^#/, '')}`;
                    existing.cabinId = node.seat.cabinId;
                }
                existing.isCurrentlySeated = true;
                existing.isTemporary = Boolean(existing.isTemporary || node.seat?.seattemporaryuserid);
                return;
            }

            // Otherwise, this is an active seated member from previous days
            const latestB = latestBookingByUser.get(uId);
            const operator = resolveEntryOperatorFast(latestB, node.user);
            const isTempNode = Boolean(
                node.seat?.seattemporaryuserid ||
                latestB?.memberstypetp === 'TEMPORARY' ||
                latestB?.bookingType === 'TEMPORARY' ||
                (node.user as any)?.memberstypetp === 'TEMPORARY' ||
                (node.user as any)?.isTemporary
            );
            const rawNodeSeat = node.seat?.seatNumber
                ? formatCleanSeatNumber(node.seat.seatNumber)
                : (latestB?.seatNumber ? formatCleanSeatNumber(latestB.seatNumber) : '');
            const hasNodeSeat = Boolean(rawNodeSeat && rawNodeSeat !== '0' && rawNodeSeat !== 'NO_SEAT');
            const seatNumberDisplay = hasNodeSeat
                ? (isTempNode ? `Temp #${rawNodeSeat.replace(/^#/, '')}` : `#${rawNodeSeat.replace(/^#/, '')}`)
                : (isTempNode ? 'Temp (No Seat)' : 'No Seat');

            const unifiedItem: UnifiedNodeLedgerItem = {
                key: `node_${node.seat?.id || uId}`,
                userId: uId,
                user: node.user,
                userName: node.user?.name || 'Seated Member',
                userPhone: node.user?.phone,
                seatNumberDisplay,
                cabinId: node.seat?.cabinId,
                seatObj: node.seat,
                isCurrentlySeated: true,
                isTemporary: isTempNode,
                scanOrCheckinTime: node.scanTime,
                hasPaidToday: false,
                todayPaidAmount: 0,
                paymentMode: latestB?.paymentMode || 'ACTIVE_DESK',
                receiptNo: latestB?.receiptNo || 'PREV',
                transactionType: 'ACTIVE_OCCUPANT',
                transactionLabel: 'सक्रिय नोड (Active Workstation Node)',
                bookingTimestamp: latestB?.timestamp || node.scanTime,
                booking: latestB,
                operator
            };

            itemMap.set(uId, unifiedItem);
        });

        // Convert map to array and sort: Paid today first, then by timestamp
        const list = Array.from(itemMap.values());
        return list.sort((a, b) => {
            if (a.hasPaidToday && !b.hasPaidToday) return -1;
            if (!a.hasPaidToday && b.hasPaidToday) return 1;
            const timeA = a.bookingTimestamp ? new Date(a.bookingTimestamp).getTime() : 0;
            const timeB = b.bookingTimestamp ? new Date(b.bookingTimestamp).getTime() : 0;
            return timeB - timeA;
        });
    }, [todayIncomeSplit, liveOccupancy, seatByUserId, seatByTempUserId, seatById, seatByNumber, userById, liveOccupancyByUser, latestBookingByUser]);

    // Compute operator summary statistics (Kisne kitni entries ki)
    const operatorStats = useMemo(() => {
        const map = new Map<string, { name: string; role: string; count: number; todayAmount: number }>();

        unifiedItems.forEach(item => {
            const opName = item.operator?.name || 'Desk Admin';
            if (!map.has(opName)) {
                map.set(opName, {
                    name: opName,
                    role: item.operator?.role || 'ADMIN',
                    count: 0,
                    todayAmount: 0
                });
            }
            const rec = map.get(opName)!;
            rec.count += 1;
            rec.todayAmount += item.todayPaidAmount;
        });

        return Array.from(map.values()).sort((a, b) => b.count - a.count);
    }, [unifiedItems]);

    // Filter items based on search, category and selected operator
    const filteredItems = useMemo(() => {
        const q = search.trim().toLowerCase();

        return unifiedItems.filter(item => {
            // Category filter
            if (filterCategory === 'PAID_TODAY' && !item.hasPaidToday) return false;
            if (filterCategory === 'ACTIVE_SEATS' && !item.isCurrentlySeated) return false;

            // Operator filter
            if (selectedOperator !== 'ALL') {
                if (item.operator?.name !== selectedOperator) return false;
            }

            // Search query
            if (q) {
                const nameMatch = String(item.userName || '').toLowerCase().includes(q);
                const phoneMatch = String(item.userPhone || '').toLowerCase().includes(q);
                const seatMatch = String(item.seatNumberDisplay || '').toLowerCase().includes(q);
                const cabinMatch = String(item.cabinId || '').toLowerCase().includes(q);
                const receiptMatch = String(item.receiptNo || '').toLowerCase().includes(q);
                const opMatch = String(item.operator?.name || '').toLowerCase().includes(q);
                if (!nameMatch && !phoneMatch && !seatMatch && !cabinMatch && !receiptMatch && !opMatch) {
                    return false;
                }
            }
            return true;
        });
    }, [unifiedItems, search, filterCategory, selectedOperator]);

    const handleCopyReceipt = (rNo: string) => {
        if (!rNo || rNo === 'N/A' || rNo === 'PREV') return;
        navigator.clipboard.writeText(rNo);
        setCopiedReceipt(rNo);
        setTimeout(() => setCopiedReceipt(null), 1500);
    };

    const handleSendWhatsApp = (item: UnifiedNodeLedgerItem) => {
        const phone = item.userPhone;
        if (!phone) return;
        const cleanPhone = phone.replace(/\D/g, '').slice(-10);
        
        let text = '';
        if (item.hasPaidToday) {
            text = encodeURIComponent(
                `*Super 100 Smart Library*\n` +
                `नमस्ते ${item.userName},\n` +
                `सीट / नोड: ${item.seatNumberDisplay} ${item.cabinId ? `(Cabin ${item.cabinId})` : ''}\n` +
                `रसीद संख्या: #${item.receiptNo}\n` +
                `आज जमा राशि: ₹${item.todayPaidAmount} (${item.paymentMode || 'CASH'})\n` +
                `दिनांक: ${formatIST(item.bookingTimestamp, { dateOnly: true, timeOnly: true })}\n` +
                `प्रविष्टि कर्ता (Entry By): ${item.operator.name} (${item.operator.role})\n` +
                `धन्यवाद!`
            );
        } else {
            text = encodeURIComponent(
                `*Super 100 Smart Library*\n` +
                `नमस्ते ${item.userName},\n` +
                `आपकी सक्रिय सीट: ${item.seatNumberDisplay} ${item.cabinId ? `(Cabin ${item.cabinId})` : ''}\n` +
                `आवंटन कर्ता (Allocated By): ${item.operator.name} (${item.operator.role})\n` +
                `Super 100 Smart Library से जुड़ने के लिए धन्यवाद!`
            );
        }
        window.open(`https://wa.me/91${cleanPhone}?text=${text}`, '_blank');
    };

    const totalCombinedRevenue = normalTotal + extensionTotal;
    const paidTodayCount = unifiedItems.filter(i => i.hasPaidToday).length;
    const activeSeatsCount = unifiedItems.filter(i => i.isCurrentlySeated).length;
    const normalSplitPct = totalCombinedRevenue > 0 ? Math.round((normalTotal / totalCombinedRevenue) * 100) : 50;
    const extSplitPct = totalCombinedRevenue > 0 ? 100 - normalSplitPct : 50;
    const accentHex = isLuxury ? '#f59e0b' : isRoyal ? '#10b981' : '#22d3ee';

    // Fast progressive rendering to prevent DOM bloat & UI freeze
    const displayedItems = useMemo(() => {
        return filteredItems.slice(0, visibleLimit);
    }, [filteredItems, visibleLimit]);

    return (
        <Card 
            theme={theme} 
            className={`relative overflow-hidden shadow-xl transition-all duration-200 pad-20-9-compact select-none border ${
                isLuxury
                    ? 'bg-gradient-to-br from-[#14110e] via-[#1b1713] to-[#0e0c0a] border-amber-500/35'
                    : isRoyal
                        ? 'bg-gradient-to-br from-[#001133] via-[#001a47] to-[#000b24] border-emerald-400/35'
                        : isDark
                            ? 'bg-gradient-to-br from-slate-950 via-[#071525] to-slate-950 border-cyan-500/30'
                            : 'bg-gradient-to-br from-white via-slate-50/80 to-cyan-50/30 border-slate-200'
            }`}
        >
            {/* Subtle Sci-Fi Blueprint HUD Grid & Top Optical Scanline */}
            <div className={`absolute inset-0 pointer-events-none opacity-30 ${isDark ? 'scifi-hud-grid' : 'scifi-hud-grid-light'}`} />
            <div className="absolute inset-x-0 top-0 h-[2px] scifi-scanline-beam pointer-events-none opacity-70" />

            {/* HEADER SECTION */}
            <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-3 pb-3 border-b border-slate-200/80 dark:border-cyan-500/20">
                <div className="flex items-center gap-3 min-w-0">
                    <div className={`p-2.5 rounded-xl border shadow-sm shrink-0 ${
                        isLuxury 
                            ? 'bg-amber-500/15 text-amber-400 border-amber-500/35' 
                            : isRoyal 
                                ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/35' 
                                : 'bg-cyan-500/15 text-cyan-500 dark:text-cyan-400 border-cyan-500/30'
                    }`}>
                        <Layers className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                            <h3 className="text-sm sm:text-base font-black uppercase tracking-tight text-slate-900 dark:text-white truncate">
                                Today&apos;s Ledger &amp; Active Node Matrix
                            </h3>
                            <span className="text-[10px] font-mono font-bold text-emerald-600 dark:text-emerald-400">
                                · Live Sync
                            </span>
                        </div>
                        <p className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 truncate">
                            सीट नोड, दैनिक लेजर व प्रविष्टि कर्ता (Entry Operator) एकीकृत कमांड व्यू
                        </p>
                    </div>
                </div>

                {/* METRICS SUMMARY PODS & MINIMIZE BUTTON */}
                <div className="flex items-center gap-2 flex-wrap justify-between sm:justify-end w-full md:w-auto">
                    <div className="grid grid-cols-3 sm:flex items-center gap-1.5 flex-1 sm:flex-initial min-w-0">
                        <div className={`px-2.5 py-1.5 rounded-xl border text-center sm:text-right min-w-0 ${
                            isDark ? 'bg-emerald-950/40 border-emerald-500/30 text-emerald-300' : 'bg-emerald-50 border-emerald-200 text-emerald-800'
                        }`}>
                            <p className="text-[8px] font-black uppercase opacity-75 truncate">आज का संग्रह</p>
                            <p className="text-xs sm:text-sm font-black font-mono tabular-nums truncate">₹{totalCombinedRevenue.toLocaleString()}</p>
                        </div>
                        <div className={`px-2.5 py-1.5 rounded-xl border text-center sm:text-right min-w-0 ${
                            isDark ? 'bg-cyan-950/40 border-cyan-500/30 text-cyan-300' : 'bg-cyan-50 border-cyan-200 text-cyan-800'
                        }`}>
                            <p className="text-[8px] font-black uppercase opacity-75 truncate">आज की रसीदें</p>
                            <p className="text-xs sm:text-sm font-black font-mono tabular-nums truncate">{paidTodayCount} Tx</p>
                        </div>
                        <div className={`px-2.5 py-1.5 rounded-xl border text-center sm:text-right min-w-0 ${
                            isDark ? 'bg-indigo-950/40 border-indigo-500/30 text-indigo-300' : 'bg-indigo-50 border-indigo-200 text-indigo-800'
                        }`}>
                            <p className="text-[8px] font-black uppercase opacity-75 truncate">सक्रिय नोड्स</p>
                            <p className="text-xs sm:text-sm font-black font-mono tabular-nums truncate">{activeSeatsCount} Seats</p>
                        </div>
                    </div>

                    <button
                        type="button"
                        onClick={() => setIsMinimized(!isMinimized)}
                        className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-white/5 dark:hover:bg-white/10 border border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300 cursor-pointer transition-colors shrink-0"
                        title={isMinimized ? 'Expand Console' : 'Collapse Console'}
                    >
                        {isMinimized ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
                    </button>
                </div>
            </div>

            {!isMinimized && (
                <div className="relative z-10 pt-3 space-y-3">
                    {/* GRAPHICAL TELEMETRY STRIP: ADMISSION vs RENEWAL SPLIT BAR */}
                    <div className={`p-2.5 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 ${
                        isDark ? 'bg-slate-900/75 border-cyan-500/20' : 'bg-white/90 border-slate-200'
                    }`}>
                        <div className="flex-1 min-w-0 space-y-1.5">
                            <div className="flex items-center justify-between text-[10px] font-mono tabular-nums gap-2 flex-wrap">
                                <span className="font-bold text-emerald-600 dark:text-emerald-400">
                                    New Admission: ₹{normalTotal.toLocaleString()} ({normalSplitPct}%)
                                </span>
                                <span className="font-bold text-cyan-600 dark:text-cyan-400">
                                    Renewal / Ext: ₹{extensionTotal.toLocaleString()} ({extSplitPct}%)
                                </span>
                            </div>
                            <div className="w-full h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden flex">
                                <div
                                    className="h-full bg-gradient-to-r from-emerald-500 to-teal-400 transition-all duration-700"
                                    style={{ width: `${normalSplitPct}%` }}
                                />
                                <div
                                    className="h-full bg-gradient-to-r from-cyan-500 to-indigo-500 transition-all duration-700"
                                    style={{ width: `${extSplitPct}%` }}
                                />
                            </div>
                        </div>

                        {/* Layout Switcher: Tactical Cards vs Compact Matrix */}
                        <div className={`flex items-center gap-1 p-1 rounded-xl border shrink-0 self-end sm:self-auto ${
                            isDark ? 'bg-slate-950/80 border-white/10' : 'bg-slate-100 border-slate-200'
                        }`}>
                            <button
                                type="button"
                                onClick={() => setViewLayout('CARDS')}
                                className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase flex items-center gap-1 cursor-pointer transition-all whitespace-nowrap ${
                                    viewLayout === 'CARDS'
                                        ? 'bg-cyan-600 text-white shadow-xs'
                                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                                }`}
                                title="Detailed Sci-Fi Dossier Cards"
                            >
                                <List className="w-3.5 h-3.5" />
                                <span>Cards</span>
                            </button>
                            <button
                                type="button"
                                onClick={() => setViewLayout('MATRIX')}
                                className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase flex items-center gap-1 cursor-pointer transition-all whitespace-nowrap ${
                                    viewLayout === 'MATRIX'
                                        ? 'bg-indigo-600 text-white shadow-xs'
                                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                                }`}
                                title="Compact 2-Column Tactical Matrix Grid"
                            >
                                <LayoutGrid className="w-3.5 h-3.5" />
                                <span>Matrix</span>
                            </button>
                        </div>
                    </div>

                    {/* FILTER & SEARCH CONTROLS */}
                    <div className={`flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5 p-2.5 rounded-2xl border ${
                        isDark ? 'bg-slate-900/60 border-white/10' : 'bg-slate-50 border-slate-200/80'
                    }`}>
                        {/* Quick Category Filter Tabs - PAID_TODAY is default */}
                        <div className="flex items-center gap-1 bg-slate-200/80 dark:bg-slate-950/70 p-1 rounded-xl shrink-0 overflow-x-auto">
                            <button
                                type="button"
                                onClick={() => { setFilterCategory('PAID_TODAY'); setVisibleLimit(35); }}
                                className={`px-2.5 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer whitespace-nowrap ${
                                    filterCategory === 'PAID_TODAY'
                                        ? 'bg-emerald-600 text-white shadow-xs'
                                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                                }`}
                            >
                                Paid Today ({paidTodayCount})
                            </button>
                            <button
                                type="button"
                                onClick={() => { setFilterCategory('ALL'); setVisibleLimit(35); }}
                                className={`px-2.5 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer whitespace-nowrap ${
                                    filterCategory === 'ALL'
                                        ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                                }`}
                            >
                                All Combined ({unifiedItems.length})
                            </button>
                            <button
                                type="button"
                                onClick={() => { setFilterCategory('ACTIVE_SEATS'); setVisibleLimit(35); }}
                                className={`px-2.5 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer whitespace-nowrap ${
                                    filterCategory === 'ACTIVE_SEATS'
                                        ? 'bg-indigo-600 text-white shadow-xs'
                                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                                }`}
                            >
                                Active Desks ({activeSeatsCount})
                            </button>
                        </div>

                        {/* Search Input */}
                        <div className="relative flex-1 max-w-md">
                            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-cyan-500/80" />
                            <input
                                type="text"
                                placeholder="Search member, seat #, receipt, phone, operator..."
                                value={search}
                                onChange={e => { setSearch(e.target.value); setVisibleLimit(35); }}
                                className="w-full pl-8 pr-7 py-1.5 text-xs font-semibold rounded-xl bg-white dark:bg-slate-950/90 border border-slate-200 dark:border-cyan-500/25 outline-none focus:border-cyan-400 dark:text-white"
                            />
                            {search && (
                                <button 
                                    type="button" 
                                    onClick={() => setSearch('')}
                                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 text-[10px] font-bold cursor-pointer"
                                >
                                    ✕
                                </button>
                            )}
                        </div>
                    </div>

                    {/* OPERATOR AUDIT ROW ("किसने की एंट्री" ऑपरेटर चयन) */}
                    {operatorStats.length > 0 && (
                        <div className="flex items-center gap-1.5 overflow-x-auto py-1 custom-scrollbar text-[9.5px] font-bold">
                            <span className="text-[9px] font-black uppercase text-slate-500 dark:text-cyan-400/80 shrink-0 flex items-center gap-1">
                                <Cpu className="w-3 h-3" />
                                <span>Entry Operator:</span>
                            </span>
                            <button
                                type="button"
                                onClick={() => { setSelectedOperator('ALL'); setVisibleLimit(35); }}
                                className={`px-2.5 py-1 rounded-lg uppercase font-extrabold transition-colors cursor-pointer shrink-0 ${
                                    selectedOperator === 'ALL'
                                        ? 'bg-cyan-600 text-white'
                                        : 'bg-slate-200/80 hover:bg-slate-300 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                                }`}
                            >
                                All Staff ({unifiedItems.length})
                            </button>
                            {operatorStats.map((op, idx) => {
                                const isSelected = selectedOperator === op.name;
                                return (
                                    <button
                                        key={idx}
                                        type="button"
                                        onClick={() => { setSelectedOperator(isSelected ? 'ALL' : op.name); setVisibleLimit(35); }}
                                        className={`px-2.5 py-1 rounded-lg uppercase flex items-center gap-1.5 transition-colors cursor-pointer shrink-0 border ${
                                            isSelected 
                                                ? 'bg-indigo-600 text-white border-indigo-500'
                                                : 'bg-white dark:bg-slate-900/90 border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-300 hover:border-cyan-500/40'
                                        }`}
                                    >
                                        <span className="font-extrabold">{op.name}</span>
                                        <span className="text-[8.5px] font-mono tabular-nums opacity-80">
                                            · {op.count}{op.todayAmount > 0 ? ` · ₹${op.todayAmount.toLocaleString()}` : ''}
                                        </span>
                                    </button>
                                );
                            })}
                        </div>
                    )}

                    {/* SINGLE CONSOLIDATED DETAILS STREAM (एक ही विवरण में सीट + लेजर + ऑपरेटर) */}
                    <div className={`${viewLayout === 'MATRIX' ? 'grid grid-cols-1 md:grid-cols-2 gap-2.5' : 'space-y-2.5'} max-h-[560px] overflow-y-auto pr-1 custom-scrollbar`}>
                        {filteredItems.length === 0 ? (
                            <div className="col-span-full py-12 text-center text-slate-400 dark:text-slate-500 flex flex-col items-center">
                                <Layers className="w-11 h-11 mb-2 opacity-30" />
                                <p className="text-xs font-black uppercase tracking-wider">No matching records found</p>
                                <p className="text-[10px] text-slate-400 mt-1">Try switching to &apos;All Combined&apos; or adjust search filters</p>
                            </div>
                        ) : (
                            <>
                                {displayedItems.map(item => {
                                    const resolvedUser = item.user || (item.userId ? userById.get(item.userId) : undefined) || (item.userPhone ? userByPhone.get(item.userPhone) : undefined);
                                    const photoUrl = resolvedUser?.photoUrl || item.user?.photoUrl || '';
                                    const directPhoto = photoUrl ? convertGoogleDriveUrlToDirect(photoUrl) : '';
                                    const sDate = item.booking?.startDate || resolvedUser?.joinedDate;
                                    const eDate = resolvedUser?.expiryDate || item.booking?.endDate;

                                    let durText = item.booking?.durationMonths ? `${item.booking.durationMonths} Month(s)` : '1 Month';
                                    let remainPct = 65;
                                    let daysLeftLabel = '';
                                    if (sDate && eDate) {
                                        const startMs = new Date(sDate).getTime();
                                        const endMs = new Date(eDate).getTime();
                                        const nowMs = Date.now();
                                        const totalD = Math.max(1, Math.round((endMs - startMs) / (1000 * 60 * 60 * 24)));
                                        const leftD = Math.max(0, Math.ceil((endMs - nowMs) / (1000 * 60 * 60 * 24)));
                                        remainPct = Math.max(4, Math.min(100, Math.round((leftD / totalD) * 100)));
                                        daysLeftLabel = leftD > 0 ? `${leftD}d left` : 'Due';
                                        if (totalD >= 28 && totalD <= 32) durText = '1 Month (30d)';
                                        else if (totalD >= 58 && totalD <= 63) durText = '2 Months (60d)';
                                        else if (totalD >= 88 && totalD <= 93) durText = '3 Months (90d)';
                                        else durText = `${totalD} Days`;
                                    }

                                    return (
                                        <div
                                            key={item.key}
                                            onClick={() => handleOpenLightbox(item)}
                                            className={`relative p-3 sm:p-3.5 rounded-2xl border transition-all shadow-xs space-y-2 cursor-pointer group overflow-hidden ${
                                                isDark
                                                    ? 'bg-slate-900/85 border-slate-800 hover:border-cyan-400/50 hover:bg-slate-900'
                                                    : 'bg-white border-slate-200 hover:border-cyan-500/50'
                                            }`}
                                        >
                                            {/* Tactical Corner Micro-Reticle */}
                                            <svg viewBox="0 0 16 16" className="absolute top-1.5 right-1.5 w-3 h-3 pointer-events-none opacity-45 group-hover:opacity-90 transition-opacity" aria-hidden="true">
                                                <path d="M4 2 L14 2 L14 12" fill="none" stroke={accentHex} strokeWidth="2" />
                                            </svg>

                                            {/* TOP ROW: PHOTO + SEAT NODE + MEMBER NAME + STATUS */}
                                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                                                {/* Left: Avatar + Seat Node + Occupant Info */}
                                                <div className="flex items-center gap-2.5 min-w-0">
                                                    <div
                                                        className="relative group/avatar shrink-0 rounded-xl focus:outline-none"
                                                        title="Click to view full photo and complete student details"
                                                    >
                                                        {directPhoto ? (
                                                            <div className="w-11 h-12 rounded-xl overflow-hidden border border-cyan-500/40 bg-slate-950 flex items-center justify-center">
                                                                <img 
                                                                    src={directPhoto} 
                                                                    alt={item.userName}
                                                                    referrerPolicy="no-referrer"
                                                                    className="w-full h-full object-cover select-none"
                                                                    loading="lazy"
                                                                />
                                                                <div className="absolute inset-0 bg-black/30 opacity-0 group-hover/avatar:opacity-100 transition-opacity flex items-center justify-center">
                                                                    <Eye className="w-3.5 h-3.5 text-white drop-shadow" />
                                                                </div>
                                                            </div>
                                                        ) : (
                                                            <div className="w-11 h-12 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800/80 flex flex-col items-center justify-center text-slate-400">
                                                                <UserRound className="w-4 h-4 opacity-70" />
                                                                <span className="text-[7px] font-black uppercase mt-0.5 tracking-tighter">ID</span>
                                                            </div>
                                                        )}
                                                    </div>

                                                    {/* Seat Node Module */}
                                                    <div className={`px-2.5 py-1.5 rounded-xl font-black text-xs shrink-0 flex items-center gap-1.5 shadow-xs ${
                                                        item.isTemporary 
                                                            ? 'bg-amber-500 text-slate-950 border border-amber-400' 
                                                            : item.isCurrentlySeated 
                                                                ? 'bg-gradient-to-br from-cyan-600 to-indigo-600 text-white' 
                                                                : 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                                                    }`}>
                                                        <Scan className="w-3.5 h-3.5 shrink-0" />
                                                        <span className="font-mono tracking-tight tabular-nums">{item.seatNumberDisplay}</span>
                                                    </div>

                                                    <div className="min-w-0 space-y-0.5">
                                                        <div className="flex items-center gap-1.5 flex-wrap">
                                                            <p className="text-xs sm:text-sm font-black uppercase text-slate-900 dark:text-white truncate">
                                                                {item.userName}
                                                            </p>
                                                            <span className={`text-[9.5px] font-mono font-bold ${
                                                                item.isTemporary
                                                                    ? 'text-amber-600 dark:text-amber-400'
                                                                    : 'text-cyan-600 dark:text-cyan-400'
                                                            }`}>
                                                                · {item.isTemporary ? 'Temporary' : 'Permanent'}
                                                            </span>
                                                        </div>
                                                        <div className="flex items-center gap-1.5 text-[10px] font-medium text-slate-500 dark:text-slate-400 flex-wrap font-mono tabular-nums">
                                                            {item.userPhone && <span>{item.userPhone}</span>}
                                                            {item.cabinId && <span>· Cabin {item.cabinId}</span>}
                                                            <span className={item.isCurrentlySeated ? 'text-emerald-600 dark:text-emerald-400 font-bold' : ''}>
                                                                · {item.isCurrentlySeated ? 'Active Node' : 'Ledger Record'}
                                                            </span>
                                                            <span>· {durText}</span>
                                                            {eDate && <span>· Valid: {formatIST(eDate, { dateOnly: true })}</span>}
                                                        </div>
                                                    </div>
                                                </div>

                                                {/* Right: Payment Highlight + Responsive Actions */}
                                                <div className="flex flex-col sm:flex-row sm:items-center justify-between sm:justify-end gap-2 w-full sm:w-auto pt-2 sm:pt-0 border-t sm:border-t-0 border-slate-100 dark:border-slate-800 shrink-0">
                                                    {item.hasPaidToday ? (
                                                        <div className="flex items-center justify-between sm:block text-left sm:text-right">
                                                            <div className="flex items-center sm:justify-end gap-1.5">
                                                                <span className="text-[9px] font-mono font-black uppercase text-emerald-600 dark:text-emerald-400">
                                                                    {item.transactionType === 'NEW_ADMISSION' ? 'New' : 'Renewal'}
                                                                </span>
                                                                <p className="text-sm sm:text-base font-black font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
                                                                    ₹{item.todayPaidAmount.toLocaleString()}
                                                                </p>
                                                            </div>
                                                            <p className="text-[9px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                                                                #{item.receiptNo} · {item.paymentMode || 'CASH'}
                                                            </p>
                                                        </div>
                                                    ) : (
                                                        <div className="flex items-center justify-between sm:block text-left sm:text-right">
                                                            <span className="text-[9px] font-mono font-bold uppercase text-indigo-600 dark:text-indigo-400 block">
                                                                Active Plan
                                                            </span>
                                                            {item.booking?.amount && (
                                                                <p className="text-xs sm:text-sm font-black font-mono tabular-nums text-slate-700 dark:text-slate-300">
                                                                    ₹{Number(item.booking.amount).toLocaleString()}
                                                                </p>
                                                            )}
                                                        </div>
                                                    )}

                                                    <div className="grid grid-cols-2 sm:flex items-center gap-1.5 w-full sm:w-auto">
                                                        {onOpenReceipt && (
                                                            <button
                                                                type="button"
                                                                onClick={(e) => {
                                                                    e.stopPropagation();
                                                                    onOpenReceipt(resolvedUser, item.booking, item.seatNumberDisplay);
                                                                }}
                                                                className="w-full sm:w-auto px-2.5 py-2 sm:py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 cursor-pointer shadow-xs text-[10px] font-black flex items-center justify-center gap-1 active:scale-95 transition-all min-w-0"
                                                                title="रसीद देखें (View Member Official Receipt)"
                                                            >
                                                                <FileText className="w-3.5 h-3.5 text-slate-950 shrink-0" />
                                                                <span className="truncate">Receipt</span>
                                                            </button>
                                                        )}

                                                        <button
                                                            type="button"
                                                            onClick={(e) => {
                                                                e.stopPropagation();
                                                                handleOpenLightbox(item);
                                                            }}
                                                            className="w-full sm:w-auto px-2.5 py-2 sm:py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white cursor-pointer shadow-xs text-[10px] font-bold flex items-center justify-center gap-1 active:scale-95 transition-all min-w-0"
                                                            title="Dabakar pura vivran dekhein (Click to view full details)"
                                                        >
                                                            <Eye className="w-3.5 h-3.5 shrink-0" />
                                                            <span className="truncate">Details</span>
                                                        </button>

                                                        {item.userPhone && (
                                                            <button
                                                                type="button"
                                                                onClick={(e) => {
                                                                    e.stopPropagation();
                                                                    handleSendWhatsApp(item);
                                                                }}
                                                                className="col-span-2 sm:col-span-1 w-full sm:w-auto px-2.5 py-2 sm:p-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer shadow-xs text-[10px] font-bold active:scale-95 transition-all flex items-center justify-center gap-1.5 min-w-0"
                                                                title="Send Details on WhatsApp"
                                                            >
                                                                <MessageCircle className="w-3.5 h-3.5 shrink-0" />
                                                                <span className="sm:hidden truncate">WhatsApp</span>
                                                            </button>
                                                        )}
                                                    </div>
                                                </div>
                                            </div>

                                            {/* VALIDITY TELEMETRY BAR + OPERATOR FOOTER */}
                                            <div className="pt-2 border-t border-slate-100 dark:border-slate-800/80 space-y-1.5">
                                                {eDate && (
                                                    <div className="flex items-center gap-2">
                                                        <div className="flex-1 h-1 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                                                            <div
                                                                className={`h-full rounded-full transition-all duration-500 ${
                                                                    remainPct > 35 ? 'bg-gradient-to-r from-cyan-500 to-emerald-400' : remainPct > 15 ? 'bg-amber-500' : 'bg-rose-500'
                                                                }`}
                                                                style={{ width: `${remainPct}%` }}
                                                            />
                                                        </div>
                                                        <span className="text-[9px] font-mono tabular-nums text-slate-500 dark:text-slate-400 shrink-0">
                                                            {daysLeftLabel}
                                                        </span>
                                                    </div>
                                                )}
                                                <div className="flex items-center justify-between text-[9.5px] text-slate-500 dark:text-slate-400 gap-2">
                                                    <div className="flex items-center gap-1.5 truncate">
                                                        <span className="opacity-70">Approved By:</span>
                                                        <span className="font-bold text-slate-800 dark:text-slate-200">{item.operator.name}</span>
                                                        <span className="font-mono text-[8.5px] text-cyan-600 dark:text-cyan-400">
                                                            · {item.operator.role}
                                                        </span>
                                                    </div>
                                                    <span className="text-[9px] opacity-70 font-mono shrink-0">Dossier →</span>
                                                </div>
                                            </div>
                                        </div>
                                    );
                                })}

                                {filteredItems.length > visibleLimit && (
                                    <div className="col-span-full pt-2 text-center">
                                        <button
                                            type="button"
                                            onClick={() => setVisibleLimit(prev => prev + 35)}
                                            className="px-4 py-2 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/30 text-cyan-700 dark:text-cyan-300 font-black text-xs uppercase tracking-wider cursor-pointer transition-all shadow-xs"
                                        >
                                            + Show More Records ({filteredItems.length - visibleLimit} remaining)
                                        </button>
                                    </div>
                                )}
                            </>
                        )}
                    </div>
                </div>
            )}

            {/* FULL-PAGE STUDENT PHOTO & DETAILS LIGHTBOX MODAL */}
            <StudentPhotoLightboxModal
                isOpen={isLightboxOpen}
                onClose={() => setIsLightboxOpen(false)}
                data={lightboxData}
                theme={theme}
                onOpenReceipt={onOpenReceipt ? (booking, user) => onOpenReceipt(user, booking, lightboxData?.seatNumber) : undefined}
            />
        </Card>
    );
});
